/**
 * engine/AroundGame.js
 * r297 §122.183 Around the game, the first set (§122.182): the situations that call for one of its messages
 * (data/cards-around.js), and each one's facts.
 *
 *   scout   the next game opens a regular-season series: the advance scout's report (every series, the user's choice)
 *   form    a player of ours on a run over his last games: a hot bat, a hot arm, a cold arm (a cold bat is the
 *           manager's slump message, Situations.js)
 *   crowd   a soft stretch of crowds, or a run of sellouts, at our park
 *   media   our last game was a big one: a walk-off, a shutout, a win in extra innings, a blowout either way
 *   memory  r298 §122.185 a warm party offers a favor, a cool or sour one pulls back (Memory.js)
 *   city    r299 §122.187 the city's offices (City.js, data/cards-city.js)
 *   r319 §122.217 the recurring game-day sets (the line, §122.214: each a GM decision):
 *   visitors   a home series' opener: the visiting club, late in, asks for field and cage time (our crew's overtime;
 *              rapport with that club)
 *   scoutStay  a road series' last game: the scout wants to stay an extra day on one of their regulars (a cost; the player goes on
 *              the list the trade desk works from)
 *   ilTravel   a road trip's first series: a player of ours on the IL wants to travel (a lift; a slower rehab)
 *   standing   tomorrow's home game sold out: standing room (revenue, a louder park)
 *   r322 §122.221 the four new sets (AroundSets.js): promotion nights (and their steps), road-city media, charity visits,
 *   sponsor hospitality. And Hardcore's pace (DayPlan.paceOf): every kind's gap divided by it, budget and chance
 *   multiplied, but the advance scout's (once a series) and a story's own steps.
 *
 *   aroundCandidates(state, context, atMs) → [{ id, kind, key, rank, facts: { values, amountsK }, preset, segment }]
 *     most timely first. `preset` names the player the message is about (the usual role tokens).
 *   aroundSegment(state, context) → 'spring' | 'season' | 'stretch' (the part of the year a budget is kept for)
 *   noteAround(draft, cand, atMs)  records a sent one (inside a mutate): its key, and the part of the year's count.
 *
 * The year is budgeted (AROUND.budget, the user's choice): each kind may take so many in spring, in the season and
 * in the stretch run, so the late season isn't bare. State: s.around = { season, done: { key: ms }, n: { kind:
 * { spring, season, stretch } } }, this season's only.
 * PURE: no StateManager.
 */
import { AROUND, PHASE, PLAYER_GROUP } from '../data/constants.js';
import { AFTER_POOL } from '../data/cards-aftergame.js';                             // r367 §122.268 (their own lane: Compose.deliverAfterGame)
import { AROUND_POOL } from '../data/cards-around.js';
import { CITY_POOL } from '../data/cards-city.js';                                  // r299 §122.187
import { RIVAL_POOL } from '../data/cards-rivals.js';                               // r302 §122.193
import { DECISIONS_POOL } from '../data/cards-pool.js';                             // r303 §122.195 (a pool message one of ours may be)
import { historyWith } from './MessageParts.js';
import { levelWith, worstLine } from './Rivals.js';
import { raceWith, gapWords } from './Situations.js';   // r307 §122.201 the race, when it's close
import { cityCandidate, cityPace } from './City.js';
import { sameOpponent } from './Opponents.js';
import { dice, diceSeed } from './Dice.js';
import { partiesWithRecord, standingOf, partyName, kindOf } from './Memory.js';   // r298 §122.185
import { MEMORY } from '../data/parties.js';
import { crowdFor } from './FinanceEngine.js';   // r319 §122.217 standing room: tomorrow's expected crowd
import { paceOf, pacedGap, pacedChance } from './DayPlan.js';   // r322 §122.221 Hardcore's pace
import { promoCandidate, promoStepCandidate, roadMediaCandidate, charityCandidate, sponsorHostCandidate,
         getawayCandidate, familyTripCandidate, roadTicketsCandidate, hostsCandidate, gkAwayCandidate, tcHomeCandidate } from './AroundSets.js';   // r322 §122.221 the four new sets; r327 §122.227 road days' four

const DAY = 86_400_000;
/**
 * r299 Days between two times, by the calendar (local midnights): a gap measured this way is the same whether a
 * delivery runs a few seconds sooner or later (the look-ahead's catch-up and live play), so the same messages come.
 */
export const daysApart = (a, b) => { const x = new Date(a); x.setHours(0, 0, 0, 0); const y = new Date(b); y.setHours(0, 0, 0, 0); return Math.round((y - x) / DAY); };
const gapOk = (done, atMs, days) => done == null || daysApart(done, atMs) >= days;
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const ACTIVE = new Set([PLAYER_GROUP.STARTING_HITTERS, PLAYER_GROUP.BENCH_HITTERS, PLAYER_GROUP.STARTING_PITCHERS, PLAYER_GROUP.BULLPEN]);
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n) => WORDS[n] ?? String(n);
const plural = (n, w) => `${word(n)} ${w}${n === 1 ? '' : 's'}`;
const avg3 = (h, ab) => (ab ? (h / ab).toFixed(3).replace(/^0/, '') : '.000');
const eraOf = (er, ip) => (ip ? (er * 9) / ip : 0);
const ipText = (ip) => { const outs = Math.round(ip * 3), w = Math.floor(outs / 3), f = outs % 3; return f ? `${w} ${f}/3` : String(w); };
const an = (x) => (/^(8|11|18)(\.|$)/.test(x) ? `an ${x}` : `a ${x}`);
const kFmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M` : `$${k}K`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * r303 §122.195 Pool messages one of ours may be, by an angle (the duplicates merged): a warm outlet's feature is the
 * long-form feature's `favor` angle.
 */
const MERGED_IN = ['tier_media_feature'];
/** The definitions, by id. */
export const AROUND_DEFS = Object.freeze(Object.fromEntries([...AROUND_POOL, ...AFTER_POOL, ...CITY_POOL, ...RIVAL_POOL.filter(d => d._around),
  ...DECISIONS_POOL.map(e => e?.card || e).filter(d => MERGED_IN.includes(d?.id))].map(d => [d.id, d])));
/** The kinds a definition can come as (its own, and any angle's). */
const kindsOf = (d) => [d._around, ...Object.values(d._angles || {}).map(a => a._around)].filter(Boolean);

/** A player's last `n` log entries, summed. */
function recent(p, n) {
  const log = (p?._impGameLog || []).slice(-n);
  const sum = { games: log.length };
  for (const e of log) for (const [k, v] of Object.entries(e.stats || {})) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v;
  return sum;
}

/** The part of the year a budget is kept for. */
export function aroundSegment(state, context = {}) {
  if (state?.phase === PHASE.SPRING_TRAINING) return 'spring';
  return context?.nextGame?.isStretchRun ? 'stretch' : 'season';
}

/** This season's record of what was sent (read-only). */
function logOf(state) {
  const a = state?.around;
  return a && a.season === (state.seasonNum || 1) ? a : { done: {}, n: {} };
}

/** Record a sent one (inside a mutate). */
export function noteAround(draft, cand, atMs) {
  const season = draft.seasonNum || 1;
  if (!draft.around || draft.around.season !== season) draft.around = { season, done: {}, n: {} };
  for (const k of [cand.key, ...(cand.also || [])]) draft.around.done[k] = atMs;
  const n = (draft.around.n[cand.kind] ||= { spring: 0, season: 0, stretch: 0, winter: 0 });
  n[cand.segment] = (n[cand.segment] || 0) + 1;
}

/** Is one of this kind waiting (unanswered or on its way)? */
function waiting(state, kind) {
  const ids = new Set(Object.values(AROUND_DEFS).filter(d => kindsOf(d).includes(kind)).map(d => d.id));
  return [...(state.inbox || []).filter(c => !c.resolved), ...(state.scheduledCards || [])].some(c => ids.has(c.cardId));
}

/** The opponent's hot bat and arm (their last week), or null. */
function opponentForm(state, teamId) {
  const team = (state.leagueTeams || []).find(t => t.id === teamId);
  if (!team) return null;
  const players = (team.rosterIds || []).map(id => state.players?.[id]).filter(Boolean);
  let bat = null, arm = null;
  for (const p of players) {
    if (isP(p)) {
      const r = recent(p, p.pos === 'SP' ? 3 : 6);
      if ((r.ip || 0) < 6) continue;
      const e = eraOf(r.er || 0, r.ip);
      if (!arm || e < arm.era) arm = { p, era: e, ip: r.ip };
    } else {
      const r = recent(p, AROUND.formGames);
      if ((r.ab || 0) < 15) continue;
      const a = (r.h || 0) / r.ab + (r.hr || 0) * 0.01;
      if (!bat || a > bat.score) bat = { p, score: a, h: r.h || 0, ab: r.ab, hr: r.hr || 0, games: r.games };
    }
  }
  if (!bat || !arm) return null;
  return { team, bat, arm };
}

/** The scouting report: the next game opens a regular-season series. */
export function scoutCandidate(state, context, atMs, log) {   // (r316 exported for its check)
  const g = context?.nextGame;
  if (!g || g.isSpring || g.isPlayoff || state.phase === PHASE.SPRING_TRAINING) return null;
  const sched = state.schedule || [];
  const i = sched.indexOf(g);
  const prev = i > 0 ? sched[i - 1] : null;
  const opener = !prev || prev.isSpring || !sameOpponent(prev, g) || !!prev.isHome !== !!g.isHome;
  if (!opener) return null;
  const key = `scout:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null) return null;
  const f = opponentForm(state, g.opponentId);
  if (!f) return null;
  const rand = dice(diceSeed(state), 'around', key);
  const [lo, hi] = AROUND.scoutCostK;
  const costK = Math.max(5, Math.round((lo + rand() * (hi - lo)) / 5) * 5);
  const len = g.seriesLength || 3;
  const values = {
    opp_club: `the ${f.team.name}`,
    opp_club_cap: `The ${f.team.name}`,
    opp_record: `${f.team.wins || 0}–${f.team.losses || 0}`,
    series_len: word(len),
    series_where: g.isHome ? 'here' : 'in their park',
    opp_bat: f.bat.p.name,
    opp_bat_line: `${f.bat.h}-for-${f.bat.ab}${f.bat.hr ? ` with ${plural(f.bat.hr, 'homer')}` : ''} over the last ${word(f.bat.games)} games`,
    opp_arm: f.arm.p.name,
    opp_arm_line: `${an(f.arm.era.toFixed(2))} ERA over the last ${ipText(f.arm.ip)} innings`,
    scout_cost: kFmt(costK),
  };
  // r316 §122.211 the full package is a real edge for the series (the advance report, §90): through its last game
  let last = g;
  for (let j = i + 1; j < sched.length && sameOpponent(sched[j], g) && !!sched[j].isHome === !!g.isHome && !sched[j].isSpring; j++) last = sched[j];
  return { id: 'ag_scout', kind: 'scout', key, rank: 0, facts: { values, amountsK: { scout_cost: costK } }, preset: null,
    scout: { teamId: g.opponentId, coversMs: (last.gameTime || g.gameTime || 0) + 6 * 3_600_000 } };
}

/** A player of ours on a run. */
function formCandidate(state, context, atMs, log) {
  const since = (k, days) => gapOk(log.done[k], atMs, days);
  if (!since('form', pacedGap(state, AROUND.formTeamGapDays))) return null;
  const starting = new Set((state.userTeam?.lineupSlots || []).map(s => s?.playerId).filter(Boolean));
  let best = null;
  for (const id of state.userTeam?.rosterIds || []) {
    const p = state.players?.[id];
    if (!p || !ACTIVE.has(p.group) || p.isInjured || !since(`form:${p.id}`, pacedGap(state, AROUND.formGapDays))) continue;
    if (isP(p)) {
      const r = recent(p, p.pos === 'SP' ? 3 : 7);
      if ((r.ip || 0) < AROUND.minIp) continue;
      const e = eraOf(r.er || 0, r.ip);
      const line = `${an(e.toFixed(2))} ERA over the last ${ipText(r.ip)} innings`;
      if (e <= AROUND.hotEra) { const s = (AROUND.hotEra - e) + 1; if (!best || s > best.s) best = { s, id: 'ag_form_arm_hot', p, line, role: 'active_pitcher' }; }
      else if (e >= AROUND.coldEra) { const s = (e - AROUND.coldEra) / 3 + 1; if (!best || s > best.s) best = { s, id: 'ag_form_arm_cold', p, line, role: 'active_pitcher' }; }
    } else if (starting.has(p.id)) {
      const r = recent(p, AROUND.formGames);
      if ((r.ab || 0) < AROUND.minAb) continue;
      const a = (r.h || 0) / r.ab;
      if (a < AROUND.hotAvg) continue;
      const s = (a - AROUND.hotAvg) * 10 + 1;
      const line = `${r.h}-for-${r.ab}${r.hr ? ` with ${plural(r.hr, 'homer')}` : ''} (${avg3(r.h, r.ab)}) over the last ${word(r.games)} games`;
      if (!best || s > best.s) best = { s, id: 'ag_form_bat', p, line, role: 'active_hitter' };
    }
  }
  if (!best) return null;
  return { id: best.id, kind: 'form', key: `form:${best.p.id}`, also: ['form'], rank: 2, facts: { values: { form_line: best.line, form_line_cap: cap(best.line) }, amountsK: {} }, preset: { [best.role]: best.p.id },
           ...(best.id === 'ag_form_arm_cold' ? { offAngle: 'offday' } : {}) };   // (r303 §122.195 on an off day, today's session: od3 merged in)
}

/** Our crowds: soft, or selling out. */
function crowdCandidate(state, context, atMs, log) {
  if (state.phase === PHASE.SPRING_TRAINING) return null;
  if (!gapOk(log.done.crowd, atMs, pacedGap(state, AROUND.crowdGapDays))) return null;
  const homes = (state.schedule || []).filter(g => g._committed && g.isHome && !g.isSpring && !g.isPlayoff && g.attendance);
  const last = homes.slice(-AROUND.crowdGames);
  if (last.length < AROUND.crowdGames) return null;
  const newest = last[last.length - 1];
  if (!Number.isFinite(newest.endedAt) || atMs - newest.endedAt > 2 * DAY) return null;   // (fresh: the homestand just played)
  const capacity = state.userTeam?.finances?.market?.capacity || 0;
  if (!capacity) return null;
  const avg = Math.round(last.reduce((a, g) => a + g.attendance, 0) / last.length);
  const sellouts = last.filter(g => g.sellout).length;
  const values = { crowd_games: word(last.length), crowd_avg: avg.toLocaleString('en-US'), capacity: capacity.toLocaleString('en-US'), sellouts: cap(word(sellouts)) };
  if (sellouts >= AROUND.sellouts) return { id: 'ag_crowd_hot', kind: 'crowd', key: `crowd:${newest.gameTime}`, also: ['crowd'], rank: 3, facts: { values, amountsK: {} }, preset: null };
  if (avg / capacity <= AROUND.softFill) {
    // r303 §122.195 the owner's discount (o4, merged in): in a rebuild, once the ticket office has been told no, once a season
    const owner = (state.prestigeTier || 1) <= 2 && log.done['crowd:owner'] == null && historyWith(state, 'dept:ticket_office', atMs).last === 'no';
    return { id: 'ag_crowd_soft', kind: 'crowd', key: `crowd:${newest.gameTime}`, also: ['crowd', ...(owner ? ['crowd:owner'] : [])], rank: 3,
             angle: owner ? 'owner' : null, facts: { values, amountsK: {} }, preset: null };
  }
  return null;
}

/** Was our last game a big one? */
function mediaCandidate(state, context, atMs, log) {
  if (!gapOk(log.done.media, atMs, pacedGap(state, AROUND.mediaGapDays))) return null;
  // r319 §122.217 a playoff game too (the postseason is in the day plan now): the press after a big October night
  const played = (state.schedule || []).filter(g => g._committed && g.result && g.result !== 'postponed' && g.score);
  const g = played[played.length - 1];
  if (!g || !Number.isFinite(g.endedAt) || atMs - g.endedAt > 18 * 3_600_000) return null;
  const key = `media:${g.gameTime}`;
  if (log.done[key] != null) return null;
  const us = g.score.us, them = g.score.them;
  const opp = g.opponent || 'them';
  let id = null, line = null;
  const ls = g.boxScore?.linescore || {};
  const lastInn = Math.max(0, ...Object.keys(ls).map(Number).filter(Number.isFinite));
  const walkoff = g.isHome && us > them && lastInn >= 9 && (us - (ls[lastInn]?.bot || 0)) <= them;
  if (walkoff) { id = 'ag_media_win'; line = `the walk-off win over the ${opp}`; }
  else if (us > them && them === 0) { id = 'ag_media_win'; line = `the ${us}–0 shutout of the ${opp}`; }
  else if (AROUND.extras && us > them && lastInn >= 10) { id = 'ag_media_win'; line = `the ${lastInn}-inning win over the ${opp}`; }
  else if (us - them >= AROUND.blowout) { id = 'ag_media_win'; line = `the ${us}–${them} win over the ${opp}`; }
  else if (them - us >= AROUND.blowout) { id = 'ag_media_loss'; line = `the ${them}–${us} loss to the ${opp}`; }
  if (!id) return null;
  // r303 §122.195 the angles of a big win: the owner wants the GM on the air the first time each season (o2, merged in);
  // with the next game on the road, it's that city's morning show (rd2, merged in)
  const next = context?.nextGame;
  const angle = id !== 'ag_media_win' ? null
    : log.done['media:owner'] == null ? 'owner'
    : next && !next.isHome && !next.isSpring && !next.isPlayoff ? 'road' : null;
  return { id, kind: 'media', key, also: ['media', ...(angle === 'owner' ? ['media:owner'] : [])], rank: 1, angle,
           facts: { values: { game_line: line, game_line_cap: cap(line) }, amountsK: {} }, preset: null };
}

/**
 * r298 §122.185 Memory: a warm party offers a favor; a cool or sour one pulls back. The most strongly felt party, not
 * heard from this way in `MEMORY.partyGapDays`; clubs wait for the rivals release.
 */
function memoryCandidate(state, context, atMs, log) {
  if (!gapOk(log.done.memory, atMs, pacedGap(state, AROUND.memoryGapDays))) return null;
  let best = null;
  for (const party of partiesWithRecord(state)) {
    const kind = kindOf(party);
    if (!kind || kind === 'club') continue;
    const k = `mem:${party}`;
    if (!gapOk(log.done[k], atMs, MEMORY.partyGapDays)) continue;
    const st = standingOf(state, party, atMs);
    if (st.standing === 'neutral') continue;
    if (!best || Math.abs(st.score) > Math.abs(best.st.score)) best = { party, kind, st };
  }
  if (!best) return null;
  const warm = best.st.standing === 'warm';
  // r303 §122.195 a warm outlet's feature is the long-form feature's `favor` angle (mem_favor_media merged in)
  const merged = warm && best.kind === 'media';
  const id = merged ? 'tier_media_feature' : `mem_${warm ? 'favor' : 'cold'}_${best.kind}`;
  const name = partyName(state, best.party);
  const rand = dice(diceSeed(state), 'around', 'mem', best.party, String(log.done[`mem:${best.party}`] || 0));
  const range = warm ? AROUND.favorK : AROUND.mendK[best.kind] || [0, 0];
  const k = range[1] ? Math.max(5, Math.round((range[0] + rand() * (range[1] - range[0])) / 5) * 5) : 0;
  const values = { party_name: name, party_name_cap: cap(name), ...(best.st.moment ? { party_moment: best.st.moment } : {}), ...(warm ? { favor_amt: kFmt(k) } : { mend_cost: kFmt(k) }) };
  return { id, kind: 'memory', key: `mem:${best.party}`, also: ['memory'], rank: 4, party: best.party, angle: merged ? 'favor' : null,
           facts: { values, amountsK: warm ? { favor_amt: k } : { mend_cost: k } }, preset: null };
}

/**
 * r302 §122.193 A series against a club with history: the manager's reminder, before the opener. Not for a neutral
 * club; the same club again after RIVAL_SERIES_GAP_DAYS.
 */
const RIVAL_SERIES_GAP_DAYS = 14;
// r317 §122.212 three wordings each (one line every time read alike across a season)
const SERIES_LINE = {
  bitter:   ['It\'ll be loud, and it\'ll be personal.', 'Nobody on either side will be holding back.', 'Expect some edge to it.'],
  rival:    ['Expect a loud crowd and a long series.', 'These are never quiet.', 'It\'s always a battle with them.'],
  friendly: ['It\'s always a friendly series between us.', 'There\'s no bad blood with this club.', 'We get along with them, and it shows.'],
};
const _w = (n) => ['no wins', 'one win', 'two wins', 'three wins', 'four wins', 'five wins', 'six wins', 'seven wins'][n] || `${n} wins`;
/** r317 §122.212 this season's meetings with a club so far, in words (null before the first). */
function seasonLine(state, oppId) {
  const met = (state.schedule || []).filter(x => x._committed && !x.isSpring && !x.isPlayoff && x.opponentId === oppId && !x.cancelled);
  if (!met.length) return null;
  const w = met.filter(x => (x.ourScore ?? 0) > (x.theirScore ?? 0)).length, l = met.length - w;
  return w > l ? `We've taken ${w} of ${met.length} from them this season.` : w < l ? `They've won ${l} of the ${met.length} we've played this season.` : `We're ${w}–${l} with them this season.`;
}
function rivalSeriesCandidate(state, context, atMs, log) {
  const g = context?.nextGame;
  if (!g || g.isSpring || g.isPlayoff || state.phase === PHASE.SPRING_TRAINING) return null;
  const sched = state.schedule || [];
  const i = sched.indexOf(g), prev = i > 0 ? sched[i - 1] : null;
  if (prev && sameOpponent(prev, g) && !!prev.isHome === !!g.isHome) return null;   // (the opener only)
  const level = levelWith(state, g.opponentId, atMs);
  if (level === 'neutral') return null;
  const key = `rivalSeries:${g.opponentId}`;
  if (!gapOk(log.done[key], atMs, pacedGap(state, RIVAL_SERIES_GAP_DAYS))) return null;
  const line = worstLine(state, g.opponentId, atMs);
  if (!line) return null;
  const club = `the ${(state.leagueTeams || []).find(t => t.id === g.opponentId)?.name || g.opponent || 'visitors'}`;
  // r303 §122.195 a rival or bitter club in our park: rivalry night (mon_pg_rival, merged in: by the real history now)
  const angle = g.isHome && (level === 'rival' || level === 'bitter') ? 'home' : null;
  // r307 §122.201 a close race too (the standings' rival series stays quiet for a club with history): one line on it
  const race = raceWith(state, g.opponentId);
  const raceLine = race?.closest && race.near ? ` And we're ${gapWords(race.gap)} in the standings.` : '';
  // r317 §122.212 the history once a season: a later series with them talks about this season's meetings instead
  // (its `again` angle), and the line on the series is one of three
  const so_far = seasonLine(state, g.opponentId);
  const pick = SERIES_LINE[level][Math.floor(dice(diceSeed(state), 'around', 'rivalLine', g.opponentId, String(atMs))() * SERIES_LINE[level].length)];
  // r330 §122.231 the GM's word before it: a call to their GM (a friendly club), or the press (a rival or bitter one)
  const hostile = level === 'rival' || level === 'bitter';
  const wr = dice(diceSeed(state), 'around', 'rivalWord', g.opponentId, String(atMs));
  const word = angle === 'home' ? {} : hostile
    ? { _rivalWord: 'press', yesLabel: ['Talk It Up With the Press', 'Give the Writers Something', 'Let the Press Play It Up'][Math.floor(wr() * 3)],
        yesMsg: ['The writers have their angle. The crowd will be loud.', 'The press ran with it.'][Math.floor(wr() * 2)] }
    : { _rivalWord: 'call' };
  return { id: 'riv_series', kind: 'rivalSeries', key, rank: 0.5, preset: null, angle: angle || (so_far ? 'again' : null), extra: { _aroundClubId: g.opponentId, _rivalLevel: level, _rivalAt: atMs, ...word },
           facts: { values: { club, club_cap: cap(club), come_words: g.isHome ? 'are in town' : 'are next, at their place', where_short: g.isHome ? 'at home' : 'at their place', history_line: line, history_line_cap: cap(line), series_line: pick + raceLine, series_line_lc: (pick + raceLine).charAt(0).toLowerCase() + (pick + raceLine).slice(1), season_line: so_far || '', season_line_lc: so_far ? so_far.charAt(0).toLowerCase() + so_far.slice(1) : '' }, amountsK: {} } };
}

// ── r319 §122.217 the recurring game-day sets ─────────────────────────────────

/** The next game opens a series (home or road, against a new opponent). */
function seriesOpener(state, g) {
  const sched = state.schedule || [];
  const i = sched.indexOf(g), prev = i > 0 ? sched[i - 1] : null;
  return !prev || prev.isSpring || !sameOpponent(prev, g) || !!prev.isHome !== !!g.isHome;
}
const inSeason = (state, g) => g && !g.isSpring && !g.isPlayoff && state.phase !== PHASE.SPRING_TRAINING;
const clubOf = (state, id) => (state.leagueTeams || []).find(t => t.id === id) || null;
const roll = (state, ...k) => dice(diceSeed(state), 'around', ...k)();
const costIn = (state, [lo, hi], ...k) => Math.max(lo, Math.round((lo + roll(state, 'cost', ...k) * (hi - lo))));

/** The visiting club asks a favor: a home series' opener, now and then. */
function visitorsCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.visitors;
  if (!inSeason(state, g) || !g.isHome || !seriesOpener(state, g)) return null;
  const key = `visitors:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.visitors, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, g.opponentId);
  if (!club) return null;
  const costK = costIn(state, V.costK, key);
  return { id: 'ag_visitors_favor', kind: 'visitors', key, also: ['visitors'], rank: 2.5, preset: null,
           facts: { values: { visitor_club: `the ${club.name}`, visitor_club_cap: `The ${club.name}`, favor_cost: kFmt(costK) }, amountsK: { favor_cost: costK } },
           extra: { _aroundClubId: club.id } };
}

/** The scout stays behind for one of their regulars: a road series' last game, now and then (after the series). */
function scoutStayCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.scoutStay;
  if (!inSeason(state, g) || g.isHome) return null;
  const sched = state.schedule || [], after = sched[sched.indexOf(g) + 1];
  if (after && !after.isSpring && sameOpponent(after, g) && !after.isHome) return null;   // (the series' last game)
  const key = `scoutStay:${g.seriesId || g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.scoutStay, atMs, pacedGap(state, V.gapDays))) return null;
  if (roll(state, key) >= pacedChance(state, V.chance)) return null;
  const club = clubOf(state, g.opponentId);
  if (!club) return null;
  const starred = new Set(Object.keys(state.starred || {}));
  const fresh = (p) => !(Number.isFinite(p._scoutedAt) && atMs - p._scoutedAt < 60 * DAY);
  const pool = (club.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p && !p.isInjured && (p.ovr || 0) >= V.minOvr && fresh(p) && !starred.has(p.id) && ACTIVE.has(p.group));
  if (!pool.length) return null;
  const p = pool[Math.floor(roll(state, key, 'who') * pool.length)];
  const costK = costIn(state, V.costK, key);
  const pos = isP(p) ? (p.pos === 'SP' ? 'starter' : 'reliever') : 'regular';
  return { id: 'ag_scout_stay', kind: 'scoutStay', key, also: ['scoutStay'], rank: 1.5, preset: null,
           facts: { values: { their_club: `the ${club.name}`, their_player: p.name, their_player_role: `${pos} (${p.pos}, OVR ${p.ovr})`, stay_cost: kFmt(costK) }, amountsK: { stay_cost: costK } },
           extra: { _aroundPlayerId: p.id, _aroundClubId: club.id } };
}

/** An injured player of ours wants to travel: a road trip's first series. */
function ilTravelCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.ilTravel;
  if (!inSeason(state, g) || g.isHome || !seriesOpener(state, g)) return null;
  const sched = state.schedule || [], i = sched.indexOf(g), prev = i > 0 ? sched[i - 1] : null;
  if (prev && !prev.isHome) return null;   // (the trip's first series: the last game was at home)
  if (!gapOk(log.done.ilTravel, atMs, pacedGap(state, V.gapDays))) return null;
  const who = (state.userTeam?.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p?.injury?.status === 'il' && Number.isFinite(p.injury.eligibleAt) && p.injury.eligibleAt - atMs >= V.minDays * DAY && p.injury.eligibleAt - atMs <= 45 * DAY)   // (not a season-ender)
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
  if (!who) return null;
  const key = `ilTravel:${who.id}:${g.seriesId || g.gameTime}`;
  if (log.done[`ilTravel:${who.id}`] != null) return null;   // (once a stay)
  return { id: 'ag_il_travel', kind: 'ilTravel', key, also: ['ilTravel', `ilTravel:${who.id}`], rank: 2.7, preset: null,
           facts: { values: { il_player: who.name, il_days: word(V.slowerDays) }, amountsK: {} },
           extra: { _aroundPlayerId: who.id } };
}

/** Standing room: tomorrow's home game is sold out. */
function standingCandidate(state, context, atMs, log) {
  const g = context?.nextGame, V = AROUND.standing;
  if (!inSeason(state, g) || !g.isHome) return null;
  const key = `standing:${g.gameTime}`;
  if (log.done[key] != null || !gapOk(log.done.standing, atMs, pacedGap(state, V.gapDays))) return null;
  const capacity = state.userTeam?.finances?.market?.capacity || 0;
  if (!capacity) return null;
  const c = crowdFor(state, 'user', { atMs: g.gameTime, expected: true });
  if (!c || c.attendance < capacity * V.fill) return null;
  const n = Math.round(capacity * V.share / 50) * 50;
  const revK = Math.max(5, Math.round(n * V.priceUsd / 1000));
  return { id: 'ag_standing_room', kind: 'standing', key, also: ['standing'], rank: 2.8, preset: null,
           facts: { values: { sro_n: n.toLocaleString('en-US'), sro_amt: kFmt(revK), sro_opp: `the ${g.opponent || 'visitors'}` }, amountsK: { sro_amt: revK } } };
}

/**
 * The situations calling for one of the set now, most timely first; each within its part of the year's budget and
 * with none of its kind waiting.
 */
export const aroundLog = (state) => logOf(state);   // r299 (the winter's city reads it)

/** r322 §122.221 kinds Hardcore doesn't pace: once a series (the advance scout), a story's own steps. */
const UNPACED = new Set(['scout', 'promoStep', 'familyTrip']);   // (r327 the family trip: once a season)
/** r322 §122.221 the four new sets (a promotion night's own steps aren't one of them: the night's story). */
const NEW_SETS = new Set(['promo', 'roadMedia', 'charity', 'sponsorHost', 'tcHome']);   // (r328 the Travel Coordinator at home: with them)
/** r327 §122.227 road days' four (the family trip, getaway day, the players' guests, the hosts' favor): one a delivery. */
const ROAD_SETS = new Set(['familyTrip', 'getaway', 'roadTickets', 'hosts', 'gkAway']);   // (r328 the groundskeeper on the road: with them)

export function aroundCandidates(state, context = {}, atMs) {
  const log = logOf(state);
  const segment = aroundSegment(state, context);
  const out = [];
  const pace = paceOf(state);   // r322 §122.221 Hardcore: the budgets at its pace (the city's has its own, cityPace)
  let newN = 0, roadN = 0;
  for (const find of [rivalSeriesCandidate, scoutCandidate, mediaCandidate, cityCandidate, formCandidate, crowdCandidate, memoryCandidate,
                      visitorsCandidate, scoutStayCandidate, ilTravelCandidate, standingCandidate,   // r319 §122.217
                      promoStepCandidate, promoCandidate, roadMediaCandidate, charityCandidate, sponsorHostCandidate,   // r322 §122.221
                      familyTripCandidate, getawayCandidate, roadTicketsCandidate, hostsCandidate,   // r327 §122.227
                      gkAwayCandidate, tcHomeCandidate]) {   // r328 §122.228 each department in the other half of the schedule
    const c = find(state, context, atMs, log);
    if (!c) continue;
    const budget = c.kind === 'city' ? cityPace(state).budget?.[segment] ?? 0   // (r299 the city's by the mode)
      : (AROUND.budget[c.kind]?.[segment] ?? 0) * (UNPACED.has(c.kind) ? 1 : pace);
    if ((log.n[c.kind]?.[segment] || 0) >= budget) continue;
    if (waiting(state, c.kind)) continue;
    // r322 §122.221 the four new sets take at most one a day between them (Hardcore: its pace), so they spread out and
    // don't crowd out the day's own messages (a fresh season, when all of them are due at once)
    if (NEW_SETS.has(c.kind) && newN++ >= pace) continue;
    if (ROAD_SETS.has(c.kind) && roadN++ >= pace) continue;   // (r327 road days' four: likewise, a group of their own)
    out.push({ ...c, segment });
  }
  return out.sort((a, b) => a.rank - b.rank);
}
