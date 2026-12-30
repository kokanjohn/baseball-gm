/**
 * tools/harness/multi-season.mjs
 * DEV/TEST ONLY — §112.6 Phase F: several seasons in a row, one franchise.
 *
 * Plays every game, the postseason and the whole offseason, season after
 * season, with a simple GM answering cards (yes, no, or leaving some for the
 * deadline), and checks what has to hold at every turn of the year: the
 * calendar's flip from the last out to March 14, the league year and ages,
 * the rosters, the staff, the books, the offseason's decisions all settled,
 * and the league's integrity.
 *
 *   node tools/harness/multi-season.mjs [seasons=3] [seed=1]     ARCH=ember|contender|empire|…
 *   RECORD=file: write the record of the run (recorder.mjs; check-record.mjs compares it with the kept one).
 *   GM=all: the GM answers every message (yes, no, a choice, or leaves it), not only roster and trade ones.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, tick, commitGame, advanceClock } from '../../engine/GameEngine.js';
import { releaseDueCards, resolve as resolveCard, getInbox } from '../../engine/CardEngine.js';
import * as Offseason from '../../engine/OffseasonEngine.js';
import * as Finance from '../../engine/FinanceEngine.js';
import * as Coach from '../../engine/CoachEngine.js';
import { eligibleSlotsFor } from '../../engine/RosterEngine.js';
import { pitchRoles } from '../../engine/Positions.js';   // r167 a starter is anyone with SP (a swingman too)
import { computeAge, baseballYear } from '../../engine/PlayerFactory.js';
import { baseballDateIso, springStartIso } from '../../engine/WeatherClimate.js';
import { writeFileSync } from 'node:fs';
import { voiceProblems, RULE_NAMES } from './voice-rules.mjs';
import { profile as gmProfile } from '../../engine/GMProfile.js';   // r219 §122.98
import { runAt, setClock } from '../../engine/Clock.js';
import * as Rec from './recorder.mjs';   // r289 §122.168 the record (RECORD=file)
import { watchEntry } from '../../engine/cards/Entry.js';
import { judgeCard, judgeAnswer, summarize } from './time-weather-rules.mjs';   // r442 §122.342 TW_OUT=file: the time/weather audit over every season        // r295 §122.178 every message as it comes…
import { watchTrim } from '../../engine/MessageHistory.js';      // …and as it leaves Messages (answered)
import { GAME_STATUS, PHASE, ROSTER_LIMITS, PLAYER_GROUP, OFFSEASON_DAYS } from '../../data/constants.js';
import { gameDay, nextGameOf, phaseOf } from '../../engine/GameDay.js';   // r357 §122.258

const SEASONS = parseInt(process.argv[2] || '3', 10);
const SEED = parseInt(process.argv[3] || '1', 10);
const ARCH = process.env.ARCH || 'contender';
let pass = 0, fail = 0;
const fails = [];
const check = (name, ok, info = '') => {
  if (ok) pass++; else { fail++; fails.push(name); }
  if (!ok || process.env.VERBOSE) console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${!ok && info ? ` — ${info}` : ''}`);
};
const say = (s) => console.log(s);

// ── A simple GM: answers most cards, leaves some for their deadline ──
const seen = new Set();
const tally = {};
const RECORD = !!process.env.RECORD, GM_ALL = process.env.GM === 'all';
// r296 §122.180 the record sees every message as it comes and as it goes, not only at the GM's looks
if (RECORD) {
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) Rec.arrived(c); });
  watchTrim((cards) => { for (const c of cards) Rec.left(c); });
}
const TW = process.env.TW_OUT, twRows = [];
if (process.env.TW_OUT) watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) { try { const r = judgeCard(SM.get(), c); if (r) twRows.push(r); } catch { /* */ } } });
function gmActs() {
  if (RECORD) Rec.note(SM.get());
  for (let guard = 0; guard < 60; guard++) {
    const c = getInbox().find(x => !seen.has(x.instanceId) && !(x._seed && x._tradeOffer)
      && (GM_ALL ? !x.resolved : (x.autoResolve === 'roster' || !!x._rosterKey || (!!x._tradeOffer && !x._seed))));
    if (!c) break;
    seen.add(c.instanceId);
    const r = Math.random();
    let ans = r < 0.45 ? 'yes' : r < 0.78 ? 'no' : null;   // ~1 in 5 left for the deadline
    let pick = null;
    // §114 a return card has no deadline: always answered (the recommended send-down, mostly).
    if (c.cardId === 'il_return') { ans = r < 0.9 ? 'yes' : 'no'; pick = c._choices?.[r < 0.7 ? 0 : Math.floor(Math.random() * c._choices.length)]?.key ?? null; }
    tally[c.cardId] = tally[c.cardId] || { yes: 0, no: 0, left: 0 };
    tally[c.cardId][ans || 'left']++;
    if (GM_ALL && ans === 'yes' && !pick && c._choices?.length) pick = c._choices[Math.floor(Math.random() * c._choices.length)].key;
    if (ans) { if (TW) { const a = judgeAnswer(SM.get(), c, ans, clock.get()); if (a) twRows.push(a); } resolveCard(c.instanceId, ans, { pick }); }
  }
  if (RECORD) Rec.note(SM.get());
}

/**
 * MANAGER=1: the GM plays the best nine and the best five before every game
 * (what a real GM does by hand on the Team screen): healthy, active players
 * only, scarcest positions first. Without it, the lineup is only ever patched
 * by the engine (an injury's replacement keeps the job).
 */
const MANAGE = !!process.env.MANAGER;
function manage() {
  if (!MANAGE) return;
  SM.mutate(s => {
    const u = s.userTeam, P = (id) => s.players[id];
    const ok = (p) => p && !p.isInjured && p.group !== PLAYER_GROUP.IL && p.group !== PLAYER_GROUP.IN_TRANSIT && p.teamId === 'user';
    const hitters = u.rosterIds.map(P).filter(p => ok(p) && p.pos !== 'SP' && p.pos !== 'RP');
    const used = new Set();
    const slots = (u.lineupSlots || []).map(sl => ({ ...sl, playerId: null, emergency: false }));
    const order = [...slots.keys()].sort((a, b) => hitters.filter(p => eligibleSlotsFor(p).includes(slots[a].slot)).length
                                                 - hitters.filter(p => eligibleSlotsFor(p).includes(slots[b].slot)).length);
    for (const i of order) {
      const best = hitters.filter(p => !used.has(p.id) && eligibleSlotsFor(p).includes(slots[i].slot)).sort((a, b) => b.ovr - a.ovr)[0];
      if (best) { slots[i].playerId = best.id; used.add(best.id); }
    }
    if (slots.every(sl => sl.playerId)) {
      u.lineupSlots = slots;   // (lineupSlots is the source of truth; hitters stay in the bench-hitters group)
    }
    const sps = u.rosterIds.map(P).filter(p => ok(p) && p.pos === 'SP').sort((a, b) => b.ovr - a.ovr);
    if (sps.length >= 5) {
      const five = sps.slice(0, 5).map(p => p.id);
      u.rotation = { ...(u.rotation || {}), order: five, currentIndex: (u.rotation?.currentIndex || 0) % 5 };
      for (const p of sps) p.group = five.includes(p.id) ? PLAYER_GROUP.STARTING_PITCHERS : PLAYER_GROUP.PITCHER_BENCH;
    }
  });
}

function stepTo(t) {
  for (let guard = 0; guard < 400; guard++) {
    const next = (SM.get().scheduledCards || []).map(c => c.deliverAtMs).filter(x => x > clock.get() && x < t).sort((a, b) => a - b)[0];
    if (next === undefined) break;
    clock.set(next + 1000); advanceClock(clock.get()); releaseDueCards(); gmActs();
  }
}

function playToFinal(idx) {
  for (let guard = 0; guard < 6000; guard++) {
    const g = SM.get().schedule[idx];
    if (!g) return false;
    if (g.status === GAME_STATUS.FINAL) return true;
    if (g.status === GAME_STATUS.POSTPONED && g.cancelled) return true;
    if (g.status === GAME_STATUS.SCHEDULED || g.status === GAME_STATUS.PRE_GAME_WATCH
        || (g.status === GAME_STATUS.SUSPENDED && g.gameTime > clock.get())) {
      advanceClock(clock.get()); releaseDueCards(); gmActs();
      const id0 = g.id, t0 = g.gameTime;
      stepTo(t0 || clock.get());
      const now = SM.get().schedule[idx];
      if (!now || now.id !== id0 || now.gameTime !== t0) continue;
      clock.set((t0 || clock.get()) + 60_000);
    } else if (g.status === GAME_STATUS.LIVE) {
      const np = g.plays?.[g.livePlayIndex];
      if (np && np._timestamp) clock.set(np._timestamp + (g._tickOffset || 0) + 1_000);
      else clock.advance(60_000);
    } else clock.advance(60 * 60_000);
    tick(); releaseDueCards();
  }
  return false;
}

/** The season and the postseason, to the last out. */
async function playSeason() {
  let games = 0;
  for (let guard = 0; guard < 6000; guard++) {
    const st = SM.get();
    if (st.phase === PHASE.SEASON_SUMMARY || st.phase === PHASE.OFFSEASON) break;
    const idx = st.currentGameIndex;
    const g = st.schedule[idx];
    if (g && !g._committed) {
      if (g.status === GAME_STATUS.SCHEDULED) manage();
      if (!playToFinal(idx)) { check(`season ${st.seasonNum}: game ${idx} reaches FINAL`, false, SM.get().schedule[idx]?.status); return games; }
      await commitGame(idx); releaseDueCards(); gmActs(); games++;
      continue;
    }
    // Nothing of ours left today: live the league clock to its next event.
    let next = Infinity;
    for (const cg of Object.values(st.leagueSchedule?.dayMap || {}).flat()) {
      if (cg.played) continue;
      const t = cg.status === GAME_STATUS.LIVE && cg.plays?.length ? cg.plays[cg.plays.length - 1]._timestamp : cg.gameTime;
      if (t > clock.get() - 1 && t < next) next = t;
    }
    const sched = (st.scheduledCards || []).map(c => c.deliverAtMs).filter(t => t > clock.get());
    if (sched.length) next = Math.min(next, ...sched);
    if (!Number.isFinite(next)) clock.advance(6 * 3600_000); else clock.set(next + 1000);
    advanceClock(clock.get()); releaseDueCards(); gmActs();
  }
  return games;
}

/** The offseason, hour by hour, to spring training. Returns what happened on the way. */
function playOffseason() {
  const seen = { dates: new Set(), cards: new Map(), meetingsOn: false, days: new Set() };
  for (let guard = 0; guard < 24 * (OFFSEASON_DAYS + 4); guard++) {
    if (process.env.DUMP && SM.get().offseason?.springAt && clock.get() + 3600_000 >= SM.get().offseason.springAt && SM.get().phase === PHASE.OFFSEASON)
      writeFileSync(`${process.env.DUMP}/prespring-${ARCH}-${SEED}-${SM.get().seasonNum}.json`, JSON.stringify(SM.get()));
    clock.advance(3600_000); advanceClock(clock.get()); releaseDueCards();
    const st = SM.get();
    if (st.offseason) {
      seen.days.add(Offseason.offseasonDay(st, clock.get()));
      const d = baseballDateIso(st.weatherCalendar, clock.get());
      if (d && st.phase === PHASE.OFFSEASON) seen.dates.add(d);
      if (st.offseason.meetings) seen.meetingsOn = true;
    }
    for (const c of getInbox()) if (/^(os_|fo_|lt_)/.test(c.cardId || '')) seen.cards.set(c.instanceId, c);
    gmActs();
    if (st.phase === PHASE.SPRING_TRAINING) break;
  }
  return seen;
}

// ── What has to hold when a new season opens ──
function checkTurn(prev, os, label) {
  const st = SM.get();
  if (process.env.DUMP) writeFileSync(`${process.env.DUMP}/turn-${ARCH}-${SEED}-${st.seasonNum}.json`, JSON.stringify(st));
  const N = st.seasonNum;
  const year = baseballYear(st);
  check(`${label}: season ${N} opens in spring training (phase ${st.phase})`, st.phase === PHASE.SPRING_TRAINING && N === prev.seasonNum + 1);
  check(`${label}: the league year moves on one (${prev.year} → ${year})`, year === prev.year + 1);

  // The calendar: last out (Sept/Oct) → no date through the offseason → March 14.
  const first = st.schedule[0];
  check(`${label}: the new schedule opens on March 14 (${first?.date})`, first?.date === springStartIso(year));
  check(`${label}: the calendar reads March 14 at the first pitch of spring (${baseballDateIso(st.weatherCalendar, first.gameTime)})`,
        baseballDateIso(st.weatherCalendar, first.gameTime) === springStartIso(year));
  check(`${label}: the last game was played in ${prev.lastDate?.slice(5, 7) === '10' ? 'October' : 'September'} (${prev.lastDate})`,
        /^(\d{4})-(09|10)-/.test(prev.lastDate || '') && prev.lastDate.slice(0, 4) === String(prev.year));
  check(`${label}: no baseball date during the offseason (${[...os.dates].slice(0, 3).join(',') || 'none'})`, os.dates.size === 0);
  check(`${label}: every offseason day came (${[...os.days].sort((a, b) => a - b).join(',')})`,
        Array.from({ length: OFFSEASON_DAYS }, (_, i) => i + 1).every(d => os.days.has(d)));
  const cal = st.weatherCalendar || [];
  const starts = cal.map(a => (a.kind === 'season' ? a.realStartMs : a.fromMs));
  check(`${label}: the calendar's entries run forward, one season and one offseason each (${cal.map(a => `${a.kind}:${a.season}`).join(' ')})`,
        starts.every((t, i) => i === 0 || t > starts[i - 1])
        && cal.filter(a => a.kind === 'season').length === N && cal.filter(a => a.kind === 'offseason').length === N - 1);
  check(`${label}: the schedule's dates run forward`, st.schedule.every((g, i) => i === 0 || g.date >= st.schedule[i - 1].date));

  // Ages: everyone one year older (baseball age, July 1).
  const older = Object.values(st.players).filter(p => prev.ages[p.id] != null);
  const wrong = older.filter(p => computeAge(p.dob, year) !== prev.ages[p.id] + 1);
  check(`${label}: every player is a year older (${older.length} players)`, wrong.length === 0, wrong.slice(0, 3).map(p => p.name).join(','));

  // The offseason is over and settled.
  check(`${label}: the offseason is closed (no offseason state, meetings over)`, !st.offseason);
  check(`${label}: the winter meetings ran`, os.meetingsOn);
  const open = getInbox().filter(c => /^(os_|fo_)/.test(c.cardId || '') && !c.resolved);
  check(`${label}: every offseason decision is settled (${open.length} open)`, open.length === 0, open.map(c => c.cardId).join(','));

  // Our club: a legal roster, a lineup, a rotation, a full staff, live contracts.
  const u = st.userTeam;
  const active = (u.rosterIds || []).map(id => st.players[id]).filter(p => p && p.group !== PLAYER_GROUP.IL);
  // §122 the open spots are the GM's (the open-spot card, then the manager at its deadline): by
  // the first spring game the club holds 28 (on a scratch copy: the clock run to that first pitch).
  const firstPitch = st.schedule.find(g => Number.isFinite(g.gameTime))?.gameTime;
  const heldAt = SM.speculate(() => runAt(firstPitch, () => {
    setClock(firstPitch); advanceClock(firstPitch);
    const s2 = SM.get(), u2 = s2.userTeam;
    return { held: u2.rosterIds.filter(id => s2.players[id]?.group !== PLAYER_GROUP.IL).length
         + (s2.transactions || []).filter(t => t.kind === 'arrival' && t.status === 'pending' && t.teamId === 'user').length,
             nine: (u2.lineupSlots || []).filter(sl => s2.players[sl.playerId]).length,
             rot: (u2.rotation?.order || []).filter(id => s2.players[id]).length,
             sp: (u2.rosterIds || []).map(id => s2.players[id]).filter(p => p && pitchRoles(p).includes('SP') && !p.isInjured && p.group !== PLAYER_GROUP.IL).length,
             offRole: (u2.rotation?.order || []).filter(id => s2.players[id] && !pitchRoles(s2.players[id]).includes('SP')).length,
             outSP: (u2.rosterIds || []).map(id => s2.players[id]).filter(p => p && pitchRoles(p).includes('SP') && !p.isInjured && p.group !== PLAYER_GROUP.IL && !(u2.rotation?.order || []).includes(p.id))
               .map(p => `${p.name} pos=${p.pos} group=${p.group} unav=${JSON.stringify(p.unavailable || null)} leave=${!!p.onPersonalLeave} susp=${!!p.isSuspended} roles=${pitchRoles(p).join('/')}`).join(' | '),
             cards: [...(s2.inbox || []), ...(s2.scheduledCards || [])].filter(c => /open_spots|manager_fill|roster_need|advice/.test(c.cardId || '')).map(c => `${c.cardId}:${c.resolved ? 'r' : 'o'}:${c.choice || ''}:${c.expiresAtMs ? new Date(c.expiresAtMs).toISOString().slice(5, 16) : ''}`).join(','),
             first: new Date(firstPitch).toISOString().slice(5, 16),
             // (who, when there is one: the record, and the transactions about them)
             offWho: (u2.rotation?.order || []).map(id => s2.players[id]).filter(p => p && !pitchRoles(p).includes('SP'))
               .map(p => `${p.name} pos=${p.pos} group=${p.group} rec=${JSON.stringify(p.positions)} lostSlot=${JSON.stringify(p._lostSlot || null)} `
                 + `gs=${p.stats?.gs ?? '-'} tx=${(s2.transactions || []).filter(t => JSON.stringify(t).includes(p.id)).map(t => t.kind + ':' + (t.status || '')).join(',')} `
                 + `wasRot=${(u.rotation?.order || []).includes(p.id)} wasGroup=${st.players[p.id]?.group} wasRec=${JSON.stringify(st.players[p.id]?.positions)}`).join(' | ') };
  }));
  check(`${label}: our roster is legal (${active.length} active at the turn; ${heldAt.held} held by the first spring game)`,
        (u.rosterIds || []).length <= ROSTER_LIMITS.ACTIVE_TOTAL + 8 && heldAt.held === ROSTER_LIMITS.ACTIVE_TOTAL);
  check(`${label}: nine in the lineup by the first spring game (${(u.lineupSlots || []).filter(sl => st.players[sl.playerId]).length} at the turn)`, heldAt.nine === 9);
  // Five turns — or every healthy starter we have, when the GM let it get thinner than five.
  // r153 an open turn waits for the GM until the roster deadline: counted at the first spring game.
  const rotTurn = (u.rotation?.order || []).filter(id => st.players[id]).length;
  check(`${label}: five in the rotation by the first spring game (or every healthy starter: ${heldAt.rot} of ${heldAt.sp}; ${rotTurn} at the turn)`, heldAt.rot === Math.min(5, heldAt.sp) && heldAt.offRole === 0, `${heldAt.offRole} without SP in the rotation: ${heldAt.offWho}; SP outside it: ${heldAt.outSP}; cards ${heldAt.cards}; first pitch ${heldAt.first}`);
  const expired = (u.rosterIds || []).map(id => st.players[id]).filter(p => p && (p.contractExpiry ?? 99) <= N);
  check(`${label}: nobody on our roster is playing on an expired deal`, expired.length === 0, expired.map(p => `${p.name} ${p.contractExpiry}`).join(','));
  const staff = u.coachingStaff || {};
  check(`${label}: every coaching chair is filled, every deal runs into season ${N}`,
        Coach.COACH_ROLES.every(r => staff[r] && !staff[r].vacant && staff[r].name && Number.isFinite(staff[r].quality) && staff[r].contractExpiry > N)
        && staff.manager?.name && (staff.manager.contractExpiry ?? 99) > N,
        JSON.stringify(Coach.COACH_ROLES.map(r => [r, staff[r]?.name, staff[r]?.contractExpiry, staff[r]?.vacant])));

  // The books.
  const fin = u.finances;
  check(`${label}: the books are sound (funds ${Math.round(fin.funds)}K, payroll ${fin.payroll}K, target ${Finance.seasonTarget(fin)}K)`,
        Number.isFinite(fin.funds) && fin.payroll > 0 && Finance.seasonTarget(fin) > 0 && fin.cal?.seasonNum === N);
  check(`${label}: no dead money anywhere (§122)`, !('dead' in fin) && !('deadFuture' in fin));
  check(`${label}: ticket price and facilities in range (price ×${fin.ticketPrice || 1}, ${JSON.stringify(u.facilities || {})})`,
        (fin.ticketPrice || 1) >= 0.5 && (fin.ticketPrice || 1) <= 2 && Object.values(u.facilities || {}).every(v => v >= 0 && v <= 3));
  check(`${label}: last season's campaign is done`, !fin.campaign || fin.campaign.season >= N);

  // The league: every player in one place.
  const where = new Map();
  let dup = 0;
  for (const t of [u, ...st.leagueTeams]) for (const id of t.rosterIds || []) { if (where.has(id)) dup++; where.set(id, t.id || 'user'); }
  check(`${label}: every player belongs to one club at most (${where.size} rostered)`, dup === 0);
  const fa = new Set(st.freeAgentPool || []);
  const both = [...fa].filter(id => where.has(id));
  check(`${label}: free agents aren't on rosters`, both.length === 0, both.slice(0, 3).join(','));
  const badCpu = st.leagueTeams.filter(t => (t.rosterIds || []).length > ROSTER_LIMITS.ACTIVE_TOTAL + 8 || (t.rosterIds || []).length < 24
    || (t.lineupSlots || []).filter(sl => st.players[sl.playerId]).length !== 9);
  check(`${label}: every league club has a legal roster and a lineup`, badCpu.length === 0, badCpu.map(t => `${t.abbr} ${(t.rosterIds || []).length}`).join(','));
}

/** A club's strength: the average OVR of its best 26. */
function strength(st, t) {
  const ovrs = (t.rosterIds || []).map(id => st.players[id]?.ovr || 0).sort((a, b) => b - a).slice(0, 26);
  return ovrs.length ? ovrs.reduce((a, b) => a + b, 0) / ovrs.length : 0;
}
const trend = [];
function logStrength(label) {
  const st = SM.get();
  const lg = st.leagueTeams.map(t => strength(st, t));
  const avg = lg.reduce((a, b) => a + b, 0) / lg.length;
  trend.push({ label, user: strength(st, st.userTeam), avg, min: Math.min(...lg), max: Math.max(...lg),
               n: st.leagueTeams.map(t => (t.rosterIds || []).length) });
}

function snapshot() {
  const st = SM.get();
  const last = st.schedule.filter(g => g._committed && !g.cancelled).map(g => g.date).sort().pop();
  return { seasonNum: st.seasonNum, year: baseballYear(st), lastDate: last,
           ages: Object.fromEntries(Object.values(st.players).map(p => [p.id, computeAge(p.dob, baseballYear(st))])) };
}

// ── Main ──
seedRandom(SEED);
await startNewGame({ archetypeId: ARCH, gmName: 'Test GM', city: 'Testville', nickname: 'Testers',
                     abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: process.env.REGION || 'north' });
await SM.init();
// r296 §122.180 MODE=important: the season in Important only (the staff answer the optional messages)
if (process.env.MODE) SM.mutate(s => { s.settings.messageMode = process.env.MODE; });
// r448 §122.348 OWNER_HOT=1: the GM starts on the owner's hot seat with a target out of reach (the season's end judges it)
if (process.env.OWNER_HOT) SM.mutate(s => { s.ownerJudge = { hotSeat: { season: s.seasonNum || 1, target: 130 }, money: null }; s.userTeam._ownerWinTarget = 130; });
// The day plan's measure (§122.181): DAYPLAN=normal|hardcore asks the pools for more each day, the existing
// messages only, to see how far they reach before they run dry. (Measure only; the game is unchanged without it.)
const DAYPLAN = process.env.DAYPLAN || null;
const planStat = { want: {}, made: {}, short: {}, full: 0, days: 0 };
if (DAYPLAN) {
  const { cardDebug } = await import('../../engine/CardEngine.js');
  const EXTRA = { normal: { home: 3.6, road: 2.3, off: 1.5, springHome: 3.5, springRoad: 3.8 },
                  hardcore: { home: 6.6, road: 7.3, off: 8.5, springHome: 6.5, springRoad: 8.8 } }[DAYPLAN];
  const draw = (x) => Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);
  cardDebug.want = (want, { offDay, nextGame, phase }) => {
    if (phase !== PHASE.REGULAR_SEASON && phase !== PHASE.SPRING_TRAINING && phase !== PHASE.TRADE_DEADLINE) return;
    planStat.days++;
    const spring = phase === PHASE.SPRING_TRAINING;
    const home = !!nextGame?.isHome;
    want.between += draw(spring ? (home ? EXTRA.springHome : EXTRA.springRoad) : home ? EXTRA.home : EXTRA.road);
    if (offDay) want.offday += draw(EXTRA.off);
  };
}
// r322 §122.221 PLANSTAT=1: the same measure of what each moment asked and made, without asking for more (the mode's own draws)
if (DAYPLAN || process.env.PLANSTAT) {
  const { cardDebug } = await import('../../engine/CardEngine.js');
  if (!DAYPLAN) cardDebug.want = (want, { phase }) => { if ([PHASE.REGULAR_SEASON, PHASE.SPRING_TRAINING, PHASE.TRADE_DEADLINE].includes(phase)) planStat.days++; };
  cardDebug.onMade = (m, w, made) => {
    planStat.want[m] = (planStat.want[m] || 0) + w; planStat.made[m] = (planStat.made[m] || 0) + made;
    if (made < w) planStat.short[m] = (planStat.short[m] || 0) + 1;
  };
  cardDebug.onFull = () => { planStat.full++; };
}
const story = [];
// r158 §122.30 every message over the seasons and winters, and everyone who signed one (staff change).
const mail = new Map(), persons = new Set();
// r214 §122.92 the message audit (AUDIT=file.json): every message that came, and each season's schedule.
const auditSched = new Map();
const noteMail = () => {
  const st = SM.get();
  if (process.env.AUDIT) auditSched.set(st.seasonNum, (st.schedule || []).map(g => ({ gameTime: g.gameTime, isHome: !!g.isHome, isSpring: !!g.isSpring, isPlayoff: !!g.isPlayoff,
    status: g.status, postponed: [...(g.postponements || []).map(p => p.gameTime), ...(g.suspension ? [g.suspension.gameTime] : [])],   // (a game suspended by rain had today's first pitch too, and plays on another day)
    // r357 §122.258 (the situation-words audit: GameDay reads these)
    opponentId: g.opponentId || null, seriesGame: g.seriesGame ?? null, seriesLength: g.seriesLength ?? null, cancelled: !!g.cancelled, date: g.date || null })));
  for (const x of Object.values(st.userTeam?.coachingStaff || {})) if (x?.name && !x.vacant) persons.add(x.name);
  for (const c of st.inbox || []) if (c?.instanceId && c.body && !mail.has(c.instanceId)) mail.set(c.instanceId, { ...c });
};
// r295 §122.178 since r292 Messages keeps the newest 100 answered, so reading the inbox at a season's turn missed
// most of a season: every message is kept as it reaches Messages, and in its answered form as it's trimmed.
// r357 §122.258 (the situation-words audit) the day as it stood when each message arrived: the time of year, today's
// first pitches (before any postponement), our next game's shape, whether we're mid-trip
const sitNow = (at) => {
  if (!process.env.AUDIT) return null;
  const st = SM.get(), day = (t) => new Date(t).toDateString();
  const sched = (st.schedule || []).filter(g => Number.isFinite(g.gameTime) && !g.cancelled);
  const next = nextGameOf(st, at), prev = [...sched].reverse().find(g => g._committed && g.gameTime < at) || null;
  const opening = sched.find(g => !g.isSpring && !g.isPlayoff);
  // (a game just postponed still had today's time: "Today's game is postponed")
  const today = (st.schedule || []).flatMap(g => [g.gameTime, ...(g.postponements || []).map(p => p.gameTime), ...(g.suspension ? [g.suspension.gameTime] : [])]).filter(t => Number.isFinite(t) && day(t) === day(at));
  return { phase: phaseOf(st), today, next: next ? gameDay(st, next) : null,
    onTrip: !!prev && !prev.isHome && !!next && !next.isHome && !next.isSpring, opening: opening?.gameTime ?? null };
};
watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && c.body && !mail.has(c.instanceId)) mail.set(c.instanceId, { ...c, _sitAt: sitNow(c.arrivedAtMs ?? clock.get()) }); });
watchTrim((cards) => { for (const c of cards) if (c?.instanceId && c.body) mail.set(c.instanceId, { ...c, _sitAt: mail.get(c.instanceId)?._sitAt ?? null }); });
const auditStart = clock.get();
logStrength('start');
for (let n = 1; n <= SEASONS; n++) {
  const games = await playSeason();
  noteMail();
  // (A season that ends in the World Series' last out still needs the league's clock to the summary.)
  for (let g = 0; g < 200 && SM.get().phase !== PHASE.SEASON_SUMMARY && SM.get().phase !== PHASE.OFFSEASON; g++) { clock.advance(3600_000); advanceClock(clock.get()); releaseDueCards(); gmActs(); }
  if (RECORD) Rec.season(SM.get());
  const prev = snapshot();
  const rec = `${SM.get().userTeam.wins}–${SM.get().userTeam.losses}`;
  if (n === SEASONS) { story.push(`season ${n}: ${rec}; ${games} games`); break; }
  const os = playOffseason();
  advanceClock(clock.get()); releaseDueCards();   // (the app's next tick: the new season's books open)
  noteMail();
  const R = os.cards.size ? [...os.cards.values()] : [];
  const h = (SM.get().seasonHistory || []).filter(x => x.seasonNum === n).pop() || {};
  const outcome = [...(os.cards.values())].find(c => c.cardId === 'fo_event')?._foOffer?.kind;
  const kinds = [...new Set(R.map(c => c.cardId))].sort();
  story.push(`season ${n}: ${rec}, ${h.postseason?.result || '—'}; ${games} games; offseason cards: ${kinds.join(' ')}; fan event ${outcome || '—'}`);
  if (process.env.OWNER_HOT) story.push(`  the owner: fired ${SM.get().ownerWatch?.firedFor || 'no'}; hot seat ${JSON.stringify(SM.get().ownerJudge?.hotSeat || null)}; rounds won ${h.postseason?.roundsWon ?? '—'}; his notes ${[...(SM.get().inbox || [])].filter(c => /owner_(hot|fire)|promise_owner_fire/.test(c.cardId || '')).map(c => `${c.cardId}: ${c.subject} — ${(c.body || '').slice(0, 140)}`).join(' | ') || 'none'}`);
  checkTurn(prev, os, `season ${n}→${n + 1}`);
  logStrength(`spring ${n + 1}`);
}

if (TW) {
  const sum = summarize(twRows);
  writeFileSync(TW, JSON.stringify({ arch: ARCH, seed: SEED, seasons: SEASONS, mode: process.env.MODE || 'normal', ...sum }));
  say(`time/weather audit: ${sum.total} messages and answers, ${sum.bad} with a finding → ${TW}`);
}
say(`\n${ARCH} seed ${SEED}, ${SEASONS} seasons`);
if (process.env.AUDIT) {
  noteMail();
  const st = SM.get();
  for (const c of st.inbox || []) if (c?.instanceId && c.body) mail.set(c.instanceId, { ...c });   // (as they stand now)
  const cards = [...mail.values()].map(c => ({
    id: c.instanceId, cardId: c.cardId, at: c.arrivedAtMs, sender: c.sender, subject: c.subject, pool: c._pool || null, seed: !!c._seed,
    compose: !!c.isCompose, emergency: !!c._emergency, firstDay: !!c._firstDay, gm: !!c._gmTeamId,
    decision: !c.autoResolved && !!((c.yesLabel && c.noLabel) || c._choices?.length || c._faRows?.length || c.onYes || c._raw?.onYes),
    choice: c.choice || null, season: c._season || null,
    // r295 §122.178 for the tiers: what it's about, what it's worth, where it came from
    tag: c.tag || null, cost: c._budgetCost ?? null, costNo: c._budgetCostNo ?? null, revenue: c._revenueK ?? null,
    roster: !!c._rosterKey, auto: c.autoResolve || null, trade: !!(c._tradeOffer || c._talkId || c._tradeKind), injury: !!(c._injury || /injur/i.test(c.cardId || '')),
    // r295 §122.178 the tier (stamped at Entry), the words (for the repeat flag), and whether it was written in parts
    tier: c._tier || null, text: `${c.subject || ''} ${c.body || ''}`, parts: !!c._parts,
    labels: [c.yesLabel, c.noLabel, ...(c._choices || []).map(x => x?.label)].filter(x => typeof x === 'string'),   // r357 §122.258 (shown too)
    sit: c._sitAt || null,   // r357 §122.258 the day as it stood when it arrived
    partsId: c._partsId || null, party: c._party || null,   // r325 §122.225 (the spacing rule; who it's from)
    cardId: c.cardId || null, toast: !!(c._toastOnly || c._raw?._toastOnly), via: c._via || null,   // r328 §122.228 the notices audit
    staff: !!c._staffHandle, staffAnswered: !!c._staffHandled, autoChoice: c.autoChoice || null }));   // r296 §122.180
  // r325 §122.225 the save's names for the parties (the named-party measure: a station, a sponsor, an outlet)
  const { castOf } = await import('../../engine/Memory.js');
  const cast = Object.fromEntries(Object.values(castOf(st)).map(p => [p.id, { name: p.name, kind: p.kind }]));
  writeFileSync(process.env.AUDIT, JSON.stringify({ arch: ARCH, seed: SEED, region: st.settings?.region || null, createdAt: auditStart, schedules: Object.fromEntries(auditSched), cast, cards }));
  say(`audit: ${cards.length} messages → ${process.env.AUDIT}`);
}
for (const s of story) say(`  ${s}`);
if (DAYPLAN || process.env.PLANSTAT) say(`  day plan (${DAYPLAN || 'as played'}): ${planStat.days} deliveries; inbox full ${planStat.full}×; by moment, asked/made (days short): ${Object.keys(planStat.want).map(m => `${m} ${planStat.want[m]}/${planStat.made[m]} (${planStat.short[m] || 0})`).join(', ')}`);
const st = SM.get();
say(`  staff now: ${Coach.COACH_ROLES.map(r => `${st.userTeam.coachingStaff[r].name} ${st.userTeam.coachingStaff[r].quality}`).join(', ')}`);
say(`  books: funds ${Math.round(st.userTeam.finances.funds)}K, price ×${st.userTeam.finances.ticketPrice || 1}, facilities ${JSON.stringify(st.userTeam.facilities || {})}, atmosphere ${st.userTeam.atmosphere}`);
say(`  strength (best 26): ${trend.map(t => `${t.label}: us ${t.user.toFixed(1)} · league ${t.avg.toFixed(1)} (${t.min.toFixed(1)}–${t.max.toFixed(1)})`).join(' | ')}`);
{
  const a = trend[0], z = trend[trend.length - 1];
  check(`the league's talent holds across ${SEASONS} seasons (league ${a.avg.toFixed(1)} → ${z.avg.toFixed(1)})`, Math.abs(z.avg - a.avg) <= 4);
  check(`no league club falls apart (weakest ${z.min.toFixed(1)}, league ${z.avg.toFixed(1)})`, z.avg - z.min <= 8);
}
noteMail();
{
  const owner = SM.get().userTeam?.ownerName;
  const personOf = (sender) => { const base = String(sender).replace(/\s*\([^)]*\)\s*$/, '').trim();
    return base === owner ? { name: base, owner: true } : persons.has(base) ? base : null; };
  const bad = {};
  for (const c of mail.values()) for (const [rule, f] of voiceProblems(c, personOf)) (bad[rule] ||= new Set()).add(`${c.cardId}${f ? '.' + f : ''} [${c.sender}]`);
  const kinds = new Set([...mail.values()].map(c => c.cardId)).size;
  for (const [rule, name] of Object.entries(RULE_NAMES)) check(`messages over ${SEASONS} seasons: ${name} (${mail.size} delivered, ${kinds} kinds)`, !bad[rule], [...(bad[rule] || [])].slice(0, 6).join(', '));
}
say(`  the GM's profile (felt, not shown): ${Object.entries(gmProfile(SM.get())).map(([k, v]) => `${k} ${v}`).join(', ')}`);
say(`  card answers: ${Object.entries(tally).filter(([k]) => /^(os_|fo_|il_return|lineup_return)/.test(k)).map(([k, v]) => `${k} ${v.yes}/${v.no}/${v.left}`).join(', ')}`);
if (RECORD) { Rec.note(SM.get()); writeFileSync(process.env.RECORD, JSON.stringify(Rec.record({ arch: ARCH, seed: SEED, seasons: SEASONS, gm: GM_ALL ? 'all' : 'roster' }))); say(`record → ${process.env.RECORD}`); }
// (a saved game at the end, for tools that read a real state: STATE_DUMP=file)
if (process.env.STATE_DUMP) { const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.STATE_DUMP, JSON.stringify({ state: SM.get(), clockMs: clock.get() })); }
say(`\n${pass}/${pass + fail} checks passed${fail ? ` — FAILED: ${[...new Set(fails)].join(' | ')}` : ''}`);
process.exit(fail ? 1 : 0);
