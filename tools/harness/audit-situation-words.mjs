/**
 * tools/harness/audit-situation-words.mjs — r357 §122.258 the list: words that don't fit the day (step 2 of 3).
 *
 *   A. Every message written as data (the pools, around the game, the moments, the first day, the winter, the city,
 *      the rivals, the park's events, the emergencies), in every version, with its tokens, on the days it could come:
 *      a new game's year walked day by day (every spring day; the season every other day; a postseason series and a
 *      wild-card game; the winter), plus fixed cases (an off day mid-trip, a doubleheader, an elimination game).
 *      A version marked for another situation (`when: { phase | stretch | travel | getaway }`, an angle) isn't read
 *      where it can't come. History conditions (first, last…) are read as possible.
 *   B. Every message a played year sent (multi-season, 2 seasons: a year, its winter, the next spring), written in
 *      code too (the staff's replies, the trainers, the roster's messages), read against the day it arrived.
 *
 *   The rules: situation-words.mjs. The list (by message, then part) goes to the console and to OUT (a JSON).
 *   node tools/harness/audit-situation-words.mjs [OUT=/tmp/situation-words.json] [B=1]   (B=0: the data alone, quick)
 */
import { clock, seedRandom } from './shims.js';
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import { ALL_POOLS, PHASE_POOLS } from '../../engine/cards/Pools.js';
import { _filterEligible } from '../../engine/cards/CardLog.js';
import { aroundCandidates, AROUND_DEFS } from '../../engine/AroundGame.js';
import { buildTokenMap, applyTokens } from '../../engine/CardTokens.js';
import { withAngle } from '../../engine/MessageParts.js';
import { gameDay, nextGameOf } from '../../engine/GameDay.js';
import { MOMENT_CARDS } from '../../data/cards-moments.js';
import { FIRST_DAY_CORE, FIRST_DAY_SECONDARY } from '../../data/cards-first-day.js';
import { WINTER_POOL } from '../../data/cards-winter.js';
import { CITY_POOL } from '../../data/cards-city.js';
import { RIVAL_POOL } from '../../data/cards-rivals.js';
import { EMERGENCIES } from '../../data/cards-emergency.js';
import { PHASE } from '../../data/constants.js';
import { judge, sitName } from './situation-words.mjs';
import { judgeCard } from './time-weather-rules.mjs';   // r442 §122.342 the time/weather rules, on every version at sampled hours

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT || '/tmp/situation-words.json';
const DO_B = process.env.B !== '0';
const H = 3_600_000, DAY = 86_400_000;
const S = () => SM.get();
const dayOf = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const flat = (x) => { const out = [], seen = new Set();
  const walk = (v) => { if (!v || typeof v !== 'object' || seen.has(v)) return; seen.add(v);
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v.id === 'string' && (v.body || v.parts || v.subject)) { out.push(v); return; }
    if (v.card) return walk(v.card);
    Object.values(v).forEach(walk); };
  walk(x); return out.filter(d => !d._retired); };

/** The situation from what the played year recorded at a message's arrival (multi-season's `sit`). */
const sitFrom = (r, at) => { const today = (r.today || []).filter(Number.isFinite), w = r.phase === 'winter';
  return { phase: r.phase, sinceOpening: r.opening ? (at - dayOf(r.opening)) / DAY : 0, gameToday: today.length > 0 && !w,
    night: today.length ? new Date(today[0]).getHours() >= 17 : null, nightGame: today.some(t => new Date(t).getHours() >= 17), dayGame: today.some(t => new Date(t).getHours() < 17),
    next: w ? null : r.next, onTrip: !!r.onTrip }; };
/** The first-pitch times on today's schedule (a game postponed later still had today's time). */
const todayTimes = (today, atMs) => today.flatMap(g => [g.gameTime, ...(g.postponed || []), ...(g.postponements || []).map(p => p.gameTime)]).filter(t => Number.isFinite(t) && dayOf(t) === dayOf(atMs));
/** The situation at `atMs`, from a schedule (ours) and the time of year. */
export function situationAt(sched, phase, atMs, region = null) {
  const st = { schedule: sched, settings: { region: region || SM.get()?.settings?.region } };   // (the region: the legs' distances)
  // (a game on today's schedule counts, postponed or not: "Today's game is postponed" fits the day)
  const today = sched.filter(g => Number.isFinite(g.gameTime) && (dayOf(g.gameTime) === dayOf(atMs) || (g.postponed || []).some(t => dayOf(t) === dayOf(atMs))
    || (g.postponements || []).some(p => dayOf(p.gameTime) === dayOf(atMs))));
  const opening = sched.find(g => !g.isSpring && !g.isPlayoff && Number.isFinite(g.gameTime));
  const next = sched.find(g => !g.cancelled && Number.isFinite(g.gameTime) && g.gameTime >= atMs - 6 * H) || null;
  const prev = [...sched].reverse().find(g => !g.cancelled && Number.isFinite(g.gameTime) && g.gameTime < atMs - 6 * H) || null;
  const nd = next ? gameDay(st, next) : null;
  return { phase, sinceOpening: opening ? (atMs - dayOf(opening.gameTime)) / DAY : 0, gameToday: today.length > 0 && phase !== 'winter',
    night: today.length ? new Date(today[0].gameTime).getHours() >= 17 : null,
    // (a doubleheader: an afternoon game and a night one; either word fits)
    nightGame: todayTimes(today, atMs).some(t => new Date(t).getHours() >= 17), dayGame: todayTimes(today, atMs).some(t => new Date(t).getHours() < 17), next: phase === 'winter' ? null : nd,
    onTrip: !!prev && !prev.isHome && !!next && !next.isHome && !next.isSpring };
}

// ── the findings ──
const found = new Map();   // key → { id, where, rule, word, why, example, sits:Set, n }
// r442 §122.342 every version that speaks of a time or the weather, judged at four hours of the day (9, 1, 6, 9) on the day it could come
const TW_WORDS = /\b(tonight|tomorrow|today|this (morning|afternoon|evening)|last night|yesterday|overnight|breakfast|lunch|dinner|first pitch|\d{1,2}:\d\d|rain|storm|shower|drizzle|tarp|mud|snow|heat|hot|humid|cold|chill|freez|wind|sunny|forecast)\w*/i;
const twFound = new Map();
const twNote = (src, id, where, text) => {
  if (src === 'played' || typeof text !== 'string' || !TW_WORDS.test(text)) return;
  const base = dayOf(clock.get());
  for (const h of [9, 13, 18, 21]) {
    let r = null; try { r = judgeCard(S(), { cardId: id, sender: src }, { at: base + h * H, text, kind: where }); } catch { /* a text that needs its own facts */ }
    for (const f of r?.flags || []) {
      const key = `${id}|${where}|${f.rule}`;
      const e = twFound.get(key) || { src, id, where, rule: f.rule, word: f.word, why: f.why, example: text.slice(0, 220), hours: new Set(), n: 0 };
      e.hours.add(h); e.n++; twFound.set(key, e);
    }
  }
};
const note = (src, id, where, text, sit) => {
  twNote(src, id, where, text);
  for (const f of judge(text, sit)) {
    const key = `${src}|${id}|${where}|${f.id}`;
    const e = found.get(key) || { src, id, where, rule: f.id, word: f.word, why: f.why, example: String(text).slice(0, 220), sits: new Set(), n: 0 };
    e.sits.add(sitName(sit)); e.n++; found.set(key, e);
  }
};

// ── A. every data message's every version, on the days it could come ──
// (as the game picks: of the versions that fit, the ones marked for a situation win; MessageParts._pick)
const versionsFit = (list, sit, angle) => { const fit = _fitting(list, sit, angle); const named = fit.filter(v => v.when && Object.keys(v.when).length); return named.length ? named : fit; };
const _fitting = (list, sit, angle) => (Array.isArray(list) ? list : [list]).map(v => typeof v === 'string' ? { text: v } : v).filter(v => v && typeof v.text === 'string')
  .filter(v => { const w = v.when || {};
    const is = (want, have) => want == null || (Array.isArray(want) ? want : [want]).includes(have);
    return is(w.angle, angle ?? null) && is(w.phase, sit.phase) && is(w.stretch, sit.next?.stretch ?? null) && is(w.travel, sit.next?.travel ?? null)
      && (w.getaway == null || !!w.getaway === !!sit.next?.getaway)
      && is(w.legIn, sit.next?.legIn?.by ?? null) && is(w.legOut, sit.next?.legOut?.by ?? null); });
function readDef(src, def0, angle, sit, ctx) {
  const def = withAngle(def0, angle);
  let values = {};
  try { values = buildTokenMap(def, ctx, S()).values; } catch { /* a def whose tokens need its own situation: read raw */ }
  const id = def0.id + (angle ? `@${angle}` : '');
  const say = (where, t) => note(src, id, where, applyTokens(t, values), sit);
  for (const f of ['subject', 'preview', 'yesLabel', 'noLabel']) {
    if (def[f] == null) continue;
    versionsFit(def[f], sit, angle).forEach((v, i) => say(`${f}[${i}]`, v.text));
  }
  if (def.parts) for (const [p, list] of Object.entries(def.parts)) versionsFit(list, sit, angle).forEach((v, i) => say(`${p}[${i}]`, v.text));
  else if (typeof def.body === 'string') say('body', def.body);
  for (const [i, v] of (def.variants || def._variants || []).entries()) if (v?.body) say(`variant[${i}]`, v.body);
}

seedRandom(357);
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

const sched0 = S().schedule.filter(g => Number.isFinite(g.gameTime) && !g.cancelled);
const firstSpring = sched0.find(g => g.isSpring), firstReg = sched0.find(g => !g.isSpring), lastReg = sched0.at(-1);
const days = [];
for (let t = dayOf(firstSpring.gameTime) - 2 * DAY; t < dayOf(firstReg.gameTime); t += DAY) days.push(t);
for (let t = dayOf(firstReg.gameTime), k = 0; t <= dayOf(lastReg.gameTime); t += DAY, k++) if (k % 2 === 0 || k < 3) days.push(t);
const FIRST_DAY = flat([FIRST_DAY_CORE, FIRST_DAY_SECONDARY]);
const WINTER = flat(WINTER_POOL), CITY_W = flat(CITY_POOL).filter(d => d._winterCity), RIVALS = flat(RIVAL_POOL).filter(d => !d._around), EMERG = flat(EMERGENCIES);
const momentsFor = (t) => t < dayOf(firstSpring.gameTime) + 2 * DAY ? ['takeover', 'camp_open', 'spring_opener'] : dayOf(t) === dayOf(firstReg.gameTime) ? ['opening_day'] : [];

let read = 0;
function readDay(t, phaseName) {
  clock.set(t + 11 * H);
  const atMs = clock.get();
  const sit = situationAt(S().schedule, phaseName, atMs);
  let ctx = {}; try { ctx = buildCardContext(); } catch { /* */ }
  const defs = [];
  for (const pn of PHASE_POOLS[S().phase] || []) {
    if ((pn === 'PREGAME_POOL' || pn === 'INGAME_POOL') && !sit.gameToday) continue;
    if (pn === 'OFFDAY_POOL' && sit.gameToday) continue;
    if (pn === 'ROAD_POOL' && !(sit.next && sit.next.travel !== 'home')) continue;
    let el = []; try { el = _filterEligible(ALL_POOLS[pn] || [], ctx, S(), pn); } catch { el = []; }
    for (const e of el) { const d = e.card || e; if (d?.id) defs.push(['pool:' + pn, d, null]); }
  }
  try { for (const c of aroundCandidates(S(), ctx, atMs) || []) { const d = AROUND_DEFS[c.id] || AROUND_DEFS[c.cardId]; if (d) defs.push(['around', d, c.angle ?? null]); } } catch { /* */ }
  for (const m of momentsFor(t)) for (const d of MOMENT_CARDS[m] || []) defs.push(['moment:' + m, d, null]);
  if (t < dayOf(firstSpring.gameTime) + DAY) for (const d of FIRST_DAY) defs.push(['first-day', d, d._useAngle ?? null]);
  if (phaseName === 'season') for (const d of RIVALS) defs.push(['rivals', d, null]);
  // (an emergency comes the night before a regular-season game, home or road as it needs: Emergencies.js)
  if (phaseName === 'season' && sit.next) for (const d of EMERG) if ((!d._needs || (d._needs === 'home') === (sit.next.travel === 'home')) && (!d._needsLeg || d._needsLeg === (sit.next.legIn?.by ?? null))) defs.push(['emergency', d, null]);
  for (const [src, d, angle] of defs) { readDef(src, d, angle, sit, ctx); read++; }
}
const markPast = (t) => SM.mutate(s => {
  s.schedule.forEach((g, i) => { if (Number.isFinite(g.gameTime) && g.gameTime < t && !g._committed) { g._committed = true; g.status = 'final'; } });
  const i = s.schedule.findIndex(g => !g._committed && !g.cancelled); s.currentGameIndex = i < 0 ? s.schedule.length : i;
});
for (const t of days) {
  markPast(t);
  SM.mutate(s => { s.phase = t < dayOf(firstReg.gameTime) ? PHASE.SPRING_TRAINING : PHASE.REGULAR_SEASON; });
  readDay(t, t < dayOf(firstReg.gameTime) ? 'spring' : 'season');
}
// the postseason: a wild-card game, then a division series (game 1 at home at night; game 5 on the road, elimination)
{
  const base = dayOf(lastReg.gameTime) + 3 * DAY, opp = sched0.find(g => g.opponentId)?.opponentId;
  const pg = (n, of, home, dayN, hour) => ({ id: `po-${of}-${n}`, gameTime: base + dayN * DAY + hour * H, date: null, isHome: home, isSpring: false, isPlayoff: true,
    opponentId: opp, opponent: 'Playoff Opp', seriesGame: n, seriesLength: of, status: 'scheduled' });
  const games = [pg(1, 1, true, 0, 19), pg(1, 5, true, 2, 19), pg(2, 5, true, 3, 16), pg(3, 5, false, 5, 19), pg(4, 5, false, 6, 19), pg(5, 5, true, 8, 19)];
  markPast(base);
  SM.mutate(s => { s.schedule.push(...games); const i = s.schedule.findIndex(g => !g._committed && !g.cancelled); s.currentGameIndex = i; });
  for (const [k, ph] of [[0, PHASE.WILD_CARD], [2, PHASE.DIVISION_SERIES], [3, PHASE.DIVISION_SERIES], [4, PHASE.DIVISION_SERIES], [5, PHASE.DIVISION_SERIES], [7, PHASE.DIVISION_SERIES], [8, PHASE.DIVISION_SERIES]]) {
    markPast(base + k * DAY); SM.mutate(s => { s.phase = ph; });
    readDay(base + k * DAY, 'postseason');
    for (const d of WINTER.filter(x => x._winter === 'out')) readDef('winter', d, null, situationAt(S().schedule, 'postseason', clock.get()), {});
  }
}
// the winter
{
  const w0 = dayOf(lastReg.gameTime) + 20 * DAY;
  SM.mutate(s => { s.schedule.forEach(g => { g._committed = true; g.status = 'final'; }); s.phase = PHASE.OFFSEASON; s.currentGameIndex = s.schedule.length; });
  for (let k = 0; k < 10; k++) {
    const t = w0 + k * 9 * DAY;
    readDay(t, 'winter');
    const sit = situationAt([], 'winter', clock.get());
    for (const d of [...WINTER.filter(x => x._winter !== 'out'), ...CITY_W]) readDef('winter', d, null, sit, {});
  }
}
const aFound = found.size;
console.log(`A. ${days.length + 17} days read, ${read} message readings: ${aFound} findings`);

// ── B. every message a played year sent, against the day it came ──
if (DO_B) {
  const tmp = mkdtempSync(join(tmpdir(), 'tfo-sw-')), audit = join(tmp, 'audit.json');
  const r = spawnSync(process.execPath, [join(HERE, 'multi-season.mjs'), '2', '1'],
    { env: { ...process.env, AUDIT: audit, ARCH: 'contender', GM: 'all', TZ: 'America/New_York', VERBOSE: '' }, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0 && !r.stdout?.includes('audit:')) console.log(`B: the played year didn't finish:\n${(r.stdout || '').slice(-800)}${(r.stderr || '').slice(-800)}`);
  else {
    const A = JSON.parse(readFileSync(audit, 'utf8'));
    const seasons = Object.entries(A.schedules).map(([n, sch]) => ({ n: +n, sch: sch.filter(g => Number.isFinite(g.gameTime)).sort((a, b) => a.gameTime - b.gameTime) }));
    const phaseOfT = (t) => {
      for (const { n, sch } of seasons) {
        const fs = sch.find(g => g.isSpring), fr = sch.find(g => !g.isSpring && !g.isPlayoff), lr = [...sch].reverse().find(g => !g.isSpring && !g.isPlayoff), lp = [...sch].reverse().find(g => g.isPlayoff);
        if (!fs || !fr || !lr) continue;
        if (t >= dayOf(fs.gameTime) - 4 * DAY && t < dayOf(fr.gameTime)) return { n, sch, phase: 'spring' };
        if (t >= dayOf(fr.gameTime) && t <= lr.gameTime + 5 * H) return { n, sch, phase: 'season' };
        if (lp && t > lr.gameTime && t <= lp.gameTime + 5 * H) return { n, sch, phase: 'postseason' };
      }
      return { n: null, sch: [], phase: 'winter' };
    };
    let n = 0;
    for (const c of A.cards) {
      if (!Number.isFinite(c.at)) continue;
      const p = phaseOfT(c.at);
      // (the day as it stood when the message arrived, when the run recorded it; else rebuilt from the schedule)
      const sit = c.sit ? sitFrom(c.sit, c.at) : situationAt(p.sch, p.phase, c.at, A.region);
      for (const t of [c.text, ...(c.labels || [])]) note('played', c.cardId || '(none)', c.subject?.slice(0, 50) || '', t, sit);
      n++;
    }
    console.log(`B. a played year (2 seasons, the GM answering all): ${n} messages read: ${found.size - aFound} findings`);
  }
}

// ── the list ──
const list = [...found.values()].map(e => ({ ...e, sits: [...e.sits] })).sort((a, b) => a.rule.localeCompare(b.rule) || a.id.localeCompare(b.id));
writeFileSync(OUT, JSON.stringify(list, null, 1));
writeFileSync(process.env.TW_OUT || '/tmp/time-weather-versions.json', JSON.stringify([...twFound.values()].map(e => ({ ...e, hours: [...e.hours] })), null, 1));
console.log(`time/weather rules on every version: ${twFound.size} findings → ${process.env.TW_OUT || '/tmp/time-weather-versions.json'}`);
const byRule = {};
for (const e of list) (byRule[e.rule] ||= []).push(e);
for (const [rule, es] of Object.entries(byRule)) {
  const ids = new Set(es.map(e => e.id));
  console.log(`\n${rule} — ${es[0].why} (${ids.size} messages, ${es.length} versions)`);
  for (const e of es.slice(0, 400)) console.log(`  [${e.src}] ${e.id} ${e.where}: "${e.word}" — ${e.example.replace(/\s+/g, ' ').slice(0, 140)}`);
}
console.log(`\n${list.length} findings, ${new Set(list.map(e => e.id)).size} messages → ${OUT}`);
// (check-situation-words runs this with CHECK=1: any finding fails)
if (process.env.CHECK) { console.log(list.length ? `FAIL  ${list.length} words don't fit their day` : 'ALL PASSED — every message fits its day'); process.exit(list.length ? 1 : 0); }
