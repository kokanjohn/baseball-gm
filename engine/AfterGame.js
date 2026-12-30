/**
 * engine/AfterGame.js — r367 §122.268 after the game: what happened in our last game, read the next morning, and the
 * message it calls for (data/cards-aftergame.js). Each finder takes the around-the-game shape (AroundGame.aroundCandidates
 * runs them with its budgets and gaps), reads only the real game (its box score, its weather, its crowd), and comes at
 * most once for a game (a key per game, per player or per series).
 *
 *   bigNight     one of ours: two homers, four hits, three hits and a homer, five RBI; nine strikeouts, seven scoreless innings
 *   firsts       one of ours: a debut, a first hit, homer, win or save (the league's games: not spring, not off-screen)
 *   lateFinish   at home, the last out past 11:30 p.m. (extra innings, a delay); not once the late-night orders are in
 *   rainCheck    at home, a rain delay of AFTER.delayMin minutes or more
 *   foulBall     at home, a fan hurt by a foul ball (AFTER.foulChance a home game, by the game's own dice)
 *   hbp          one of ours hit by the same club twice or more in a series (this game one of them)
 *   torched      a player of theirs: as a big night (two homers, four hits, three and a homer, five RBI; nine strikeouts or
 *                seven scoreless innings)
 *   errors       three errors or more by us
 *   crowdRecord  at home, our biggest crowd of the season (after AFTER.recordAfter home games), or the first sellout
 *
 * PURE: no StateManager.
 */
import { dayWord } from './ComposeFacts.js';   // r443 §122.343
import { AFTER } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';
import { clubLine } from './IndieLeague.js';
import { crowdFor } from './FinanceEngine.js';   // r368
import { dayWords } from './Calendar.js';
import { partyName } from './Memory.js';

const DAY = 86_400_000, MIN = 60_000;
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
const word = (n) => WORDS[n] ?? String(n);
const times = (n) => n === 1 ? 'once' : n === 2 ? 'twice' : `${word(n)} times`;
const gapOk = (at, atMs, days) => at == null || atMs - at >= days * DAY;

/** Our last game, if it ended in the last AFTER.freshHours (the regular season or the postseason), with its box. */
export function lastGame(state, atMs, spring = false) {
  const g = (state.schedule || []).filter(x => x._committed && x.boxScore && !!x.isSpring === spring && Number.isFinite(x.endedAt) && x.endedAt <= atMs + 3_600_000).at(-1);   // (planned at the commit: its clock may trail the last out)
  if (!g || atMs - g.endedAt > AFTER.freshHours * 3_600_000) return null;
  const b = g.boxScore;
  return { g, ours: b.userIsHome ? b.home : b.away, theirs: b.userIsHome ? b.away : b.home, b };
}
const _played = (x, state) => x && state.players?.[x.id];

/** A line of ours a player had: for the night (homers, hits, strikeouts). */
export function bigNightCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !gapOk(log.done.bigNight, atMs, AFTER.gapDays.bigNight)) return null;
  const key = `bigNight:${L.g.gameTime}`;
  if (log.done[key] != null) return null;
  let best = null;
  for (const h of L.ours.hitters || []) {
    const p = _played(h, state); if (!p) continue;
    const s = (h.hr >= 2 ? 3 + h.hr : 0) + (h.h >= 4 ? 2 + h.h : 0) + (h.h >= 3 && h.hr >= 1 ? 3 : 0) + (h.rbi >= 5 ? 3 : 0);
    const line = h.hr >= 2 ? `${p.name}'s ${word(h.hr)}-homer night` : h.h >= 4 ? `${p.name}'s ${word(h.h)}-hit night`
      : h.rbi >= 5 ? `${p.name}'s ${word(h.rbi)}-RBI night` : `${p.name}'s ${word(h.h)} hits and a homer`;
    if (s > (best?.s || 0)) best = { s, p, role: 'active_hitter', line };
  }
  for (const x of L.ours.pitchers || []) {
    const p = _played(x, state); if (!p) continue;
    const ip = `${Math.floor(x.ipOuts / 3)}${x.ipOuts % 3 ? `.${x.ipOuts % 3}` : ''}`;
    const s = (x.k >= 9 ? x.k - 4 : 0) + (x.ipOuts >= 27 && x.er === 0 ? 8 : x.ipOuts >= 21 && x.er === 0 ? 5 : 0);
    const line = x.ipOuts >= 27 && x.er === 0 ? `${p.name}'s shutout` : x.ipOuts >= 21 && x.er === 0 ? `${p.name}'s ${ip} scoreless innings` : `${p.name}'s ${x.k} strikeouts`;
    if (s > (best?.s || 0)) best = { s, p, role: 'active_pitcher', line };
  }
  if (!best) return null;
  return { id: 'ag_big_night', kind: 'bigNight', key, also: ['bigNight', `bigNight:${best.p.id}`], rank: 1.1, preset: { [best.role]: best.p.id },
           facts: { values: { night_player: best.p.name, night_line: best.line, night_line_cap: cap(best.line) }, amountsK: {} }, extra: { _aroundPlayerId: best.p.id } };
}

/**
 * r382 §122.283 a standout spring game (the user's note: two homers and 5 RBI in the first spring game, and no word):
 * the beat writers want the player. Same marks as a big night (2 homers, 4 hits, 3 hits with a homer, 5 RBI; a pitcher's
 * 9 strikeouts or 7 scoreless innings). PR, the morning after; spring only.
 */
export function springStarCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs, true);
  if (!L || !gapOk(log.done.springStar, atMs, AFTER.gapDays.springStar)) return null;
  const key = `springStar:${L.g.gameTime}`;
  if (log.done[key] != null) return null;
  let best = null;
  const n = (k, one, many) => k === 1 ? one : `${word(k)} ${many}`;
  for (const h of L.ours.hitters || []) {
    const p = _played(h, state); if (!p) continue;
    const s = (h.hr >= 2 ? 3 + h.hr : 0) + (h.h >= 4 ? 2 + h.h : 0) + (h.h >= 3 && h.hr >= 1 ? 3 : 0) + (h.rbi >= 5 ? 3 : 0);
    const bits = [h.hr ? n(h.hr, 'a home run', 'home runs') : h.h ? n(h.h, 'a hit', 'hits') : null, h.rbi ? `${word(h.rbi)} RBI` : null].filter(Boolean);
    if (s > (best?.s || 0)) best = { s, p, role: 'active_hitter', line: bits.join(' and ') };
  }
  for (const x of L.ours.pitchers || []) {
    const p = _played(x, state); if (!p) continue;
    const s = (x.k >= 9 ? x.k - 4 : 0) + (x.ipOuts >= 21 && x.er === 0 ? 5 : 0);
    const line = x.ipOuts >= 21 && x.er === 0 ? `${word(Math.floor(x.ipOuts / 3))} scoreless innings` : `${x.k} strikeouts`;
    if (s > (best?.s || 0)) best = { s, p, role: 'active_pitcher', line };
  }
  if (!best) return null;
  return { id: 'ag_spring_star', kind: 'springStar', key, also: ['springStar', `springStar:${best.p.id}`], rank: 1.0, preset: { [best.role]: best.p.id },
           facts: { values: { star_player: best.p.name, star_line: best.line, star_line_cap: cap(best.line) }, amountsK: {} }, extra: { _aroundPlayerId: best.p.id } };
}

/**
 * r383 §122.284 the rest of a spring home game's morning after (the user's note: no quiet mornings after a home game in
 * spring): fans at the fence, a packed lawn, the heat or the cold, a complaint about the spring park, the new caps sold
 * out, and the local radio. Each one a spring home game's chance (AFTER.spring.chance), its own gap, and the spring's
 * limit (AROUND.budget). Only the next spring home game is offered (none left: nothing).
 */
const _nextSpringHome = (state, after) => (state.schedule || []).find(g => g.isSpring && g.isHome && !g._committed && g.gameTime > after);
const _springRoll = (state, L, kind) => dice(diceSeed(state), 'spring-after', kind, L.g.gameTime)() < (AFTER.spring.chance[kind] ?? 0);
function _springHome(state, atMs, log, kind) {
  const L = lastGame(state, atMs, true);
  if (!L || !L.g.isHome || !gapOk(log.done[kind], atMs, AFTER.gapDays[kind] ?? 3) || log.done[`${kind}:${L.g.gameTime}`] != null) return null;
  if (Object.keys(log.done).some(k => k.endsWith(`:${L.g.gameTime}`) && k.startsWith('spring'))) return null;   // (one of these a game)
  return _springRoll(state, L, kind) ? L : null;
}
const _base = (kind, L, id, rank, values, extra = {}) => ({ id, kind, key: `${kind}:${L.g.gameTime}`, also: [kind], rank, preset: null, facts: { values, amountsK: {} }, ...extra });

export function springFenceCandidate(state, context, atMs, log) {
  const L = _springHome(state, atMs, log, 'springFence'); if (!L) return null;
  const next = _nextSpringHome(state, L.g.gameTime); if (!next) return null;
  const n = 40 + Math.floor(dice(diceSeed(state), 'spring-fence', L.g.gameTime)() * 120);
  return _base('springFence', L, 'ag_spring_fence', 1.6, { fence_n: String(n), next_home: `the ${dayWords(state, next.gameTime)} game` });
}
export function springPackedCandidate(state, context, atMs, log) {
  const L = _springHome(state, atMs, log, 'springPacked'); if (!L) return null;
  const next = _nextSpringHome(state, L.g.gameTime); if (!next) return null;
  return _base('springPacked', L, 'ag_spring_packed', 1.7, { next_home: `the ${dayWords(state, next.gameTime)} game` }, { extra: { _flashAt: next.gameTime } });
}
export function springWeatherCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs, true);
  if (!L || !L.g.isHome || !gapOk(log.done.springWeather, atMs, AFTER.gapDays.springWeather)) return null;
  const t = _temp(L.g); if (!Number.isFinite(t)) return null;
  const angle = t >= AFTER.spring.hotF ? 'hot' : t <= AFTER.spring.coldF ? 'cold' : null;
  if (!angle || log.done[`springWeather:${L.g.gameTime}`] != null) return null;
  const next = _nextSpringHome(state, L.g.gameTime); if (!next) return null;
  return _base('springWeather', L, 'ag_spring_weather', 1.8, { temp_f: String(Math.round(t)), next_home: `the ${dayWords(state, next.gameTime)} game` }, { angle });
}
const SPRING_COMPLAINTS = Object.freeze([
  { complaint: 'parking on the grass lot', short: 'the grass lot', fix: 'gravel and a few more attendants in the grass lot' },
  { complaint: 'no shade on the berm', short: 'the berm', fix: 'a row of shade tents along the berm' },
  { complaint: 'one beer stand for the whole park', short: 'the beer stand', fix: 'a second beer cart down the left-field line' },
  { complaint: 'the restrooms behind the bleachers', short: 'the restrooms', fix: 'two more restroom trailers behind the bleachers' },
  { complaint: 'not hearing the PA on the lawn', short: 'the PA', fix: 'a pair of speakers out on the lawn' },
  { complaint: 'the long walk from the back lot', short: 'the walk', fix: 'a golf-cart shuttle from the back lot' },
  { complaint: 'the cash-only stands', short: 'cash only', fix: 'card readers at every stand' },
]);
export function springComplaintsCandidate(state, context, atMs, log) {
  const L = _springHome(state, atMs, log, 'springComplaints'); if (!L) return null;
  const r = dice(diceSeed(state), 'spring-complaints', L.g.gameTime);
  const used = new Set(Object.keys(log.done).filter(k => k.startsWith('springComplaint:')).map(k => k.slice(16)));
  const left = SPRING_COMPLAINTS.filter(c => !used.has(c.short));
  const c = (left.length ? left : SPRING_COMPLAINTS)[Math.floor(r() * (left.length || SPRING_COMPLAINTS.length))];
  return { ..._base('springComplaints', L, 'ag_spring_complaints', 1.9, { complaint: c.complaint, complaint_short: c.short, fix: c.fix, fix_cap: cap(c.fix) }),
           also: ['springComplaints', `springComplaint:${c.short}`] };
}
export function springCapsCandidate(state, context, atMs, log) {
  const L = _springHome(state, atMs, log, 'springCaps'); if (!L) return null;
  return _base('springCaps', L, 'ag_spring_caps', 2.0, {});
}
export function springRadioCandidate(state, context, atMs, log) {
  const L = _springHome(state, atMs, log, 'springRadio'); if (!L) return null;
  const next = _nextSpringHome(state, L.g.gameTime); if (!next) return null;
  return _base('springRadio', L, 'ag_spring_radio', 2.1, { next_home: `the ${dayWords(state, next.gameTime)} game` });
}

/** The spring's after-game kinds (the rest are the season's). */
export const SPRING_FINDERS = Object.freeze([springStarCandidate, springFenceCandidate, springPackedCandidate, springWeatherCandidate,
  springComplaintsCandidate, springCapsCandidate, springRadioCandidate]);

/** A first in the league: a debut, a first hit, homer, win or save. */
export function firstsCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || L.g.isPlayoff || !gapOk(log.done.firsts, atMs, AFTER.gapDays.firsts)) return null;
  const before = (p, k, tonight) => (p.careerStats?.[k] || 0) + (clubLine(p)[k] || 0) - tonight;
  let best = null;
  const take = (rank, p, line, role) => { if (log.done[`firsts:${p.id}:${line.kind}`] == null && (!best || rank > best.rank)) best = { rank, p, line, role }; };
  for (const h of L.ours.hitters || []) {
    const p = _played(h, state); if (!p) continue;
    if (h.hr > 0 && before(p, 'hr', h.hr) === 0) take(5, p, { kind: 'hr', text: `${p.name}'s first big-league home run` }, 'active_hitter');
    else if (h.h > 0 && before(p, 'h', h.h) === 0) take(3, p, { kind: 'h', text: `${p.name}'s first big-league hit` }, 'active_hitter');
    else if (before(p, 'g', 1) === 0) take(1, p, { kind: 'debut', text: `${p.name}'s big-league debut` }, 'active_hitter');
  }
  for (const x of L.ours.pitchers || []) {
    const p = _played(x, state); if (!p) continue;
    if (x.dec === 'W' && before(p, 'w', 1) === 0) take(4, p, { kind: 'w', text: `${p.name}'s first big-league win` }, 'active_pitcher');
    else if (x.dec === 'S' && before(p, 'sv', 1) === 0) take(4, p, { kind: 'sv', text: `${p.name}'s first big-league save` }, 'active_pitcher');
    else if (before(p, 'g', 1) === 0) take(1, p, { kind: 'debut', text: `${p.name}'s big-league debut` }, 'active_pitcher');
  }
  if (!best) return null;
  return { id: 'ag_first', kind: 'firsts', key: `firsts:${best.p.id}:${best.line.kind}`, also: ['firsts'], rank: 1.2, preset: { [best.role]: best.p.id },
           facts: { values: { first_player: best.p.name, first_line: best.line.text, first_line_cap: cap(best.line.text) }, amountsK: {} }, extra: { _aroundPlayerId: best.p.id } };
}

const _delayMin = (g) => Math.round((g.wx?.delays || g.wxResult?.delays || []).reduce((a, d) => a + Math.max(0, ((d.endT ?? d.startT) - (d.startT ?? d.endT)) / MIN), 0));
const _lastInning = (b) => Math.max(0, ...Object.keys(b.linescore || {}).map(Number).filter(Number.isFinite));
const _clock = (ms) => { const d = new Date(ms); const h = d.getHours(), m = d.getMinutes(); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`; };

/** A home game past 11:30 p.m. */
export function lateFinishCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || state.afterGame?.lateOrders === (state.seasonNum || 1)) return null;
  if (!gapOk(log.done.lateFinish, atMs, AFTER.gapDays.lateFinish)) return null;
  const d = new Date(L.g.endedAt), h = d.getHours() + d.getMinutes() / 60;
  if (!(h >= AFTER.lateHour || h < 5)) return null;
  const inn = _lastInning(L.b), del = _delayMin(L.g);
  const why = inn >= 10 && del >= 30 ? `${word(inn)} innings and a rain delay` : inn >= 10 ? `${word(inn)} innings` : del >= 30 ? `a ${del}-minute rain delay` : 'a long game';
  return { id: 'ag_late_finish', kind: 'lateFinish', key: `lateFinish:${L.g.gameTime}`, also: ['lateFinish'], rank: 1.5, preset: null,
           facts: { values: { late_end: _clock(L.g.endedAt), late_why: why, late_why_cap: cap(why) }, amountsK: {} } };
}

/** A long rain delay at home. */
export function rainCheckCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || !gapOk(log.done.rainCheck, atMs, AFTER.gapDays.rainCheck)) return null;
  const del = _delayMin(L.g), n = (L.g.wx?.delays || L.g.wxResult?.delays || []).length;
  if (del < AFTER.delayMin) return null;
  const line = n > 1 ? `${word(n)} rain delays (${del} minutes in all)` : `${del}-minute rain delay`;
  return { id: 'ag_rain_check', kind: 'rainCheck', key: `rainCheck:${L.g.gameTime}`, also: ['rainCheck'], rank: 1.4, preset: null,
           facts: { values: { delay_line: line }, amountsK: {} } };
}

/** A fan hurt by a foul ball at our park (the game's own dice). */
export function foulBallCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || !gapOk(log.done.foulBall, atMs, AFTER.gapDays.foulBall)) return null;
  const r = dice(diceSeed(state), 'foul-ball', L.g.gameTime);
  if (r() >= AFTER.foulChance) return null;
  const section = 100 + Math.floor(r() * 3) * 100 + 1 + Math.floor(r() * 30);
  return { id: 'ag_foul_ball', kind: 'foulBall', key: `foulBall:${L.g.gameTime}`, also: ['foulBall'], rank: 1.6, preset: null,
           facts: { values: { section: String(section) }, amountsK: {} } };
}

/** One of ours hit twice or more by the same club this series (tonight one of them). */
export function hbpCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !gapOk(log.done.hbp, atMs, AFTER.gapDays.hbp)) return null;
  const s = state.schedule || [], i = s.indexOf(L.g);
  const series = [];
  for (let j = i; j >= 0 && s[j].opponent === L.g.opponent && s[j].isHome === L.g.isHome; j--) if (s[j]._committed && s[j].boxScore) series.push(s[j]);
  let best = null;
  for (const h of L.ours.hitters || []) {
    if (!(h.hbp > 0)) continue;
    const n = series.reduce((a, g) => a + ((g.boxScore.userIsHome ? g.boxScore.home : g.boxScore.away).hitters || []).filter(x => x.id === h.id).reduce((b, x) => b + (x.hbp || 0), 0), 0);
    if (n >= 2 && (!best || n > best.n) && state.players?.[h.id]) best = { p: state.players[h.id], n };
  }
  if (!best) return null;
  const key = `hbp:${L.g.opponent}:${series.at(-1)?.gameTime}:${best.p.id}`;
  if (log.done[key] != null) return null;
  return { id: 'ag_hbp', kind: 'hbp', key, also: ['hbp'], rank: 1.3, preset: { active_hitter: best.p.id },
           facts: { values: { hbp_player: best.p.name, hbp_times: times(best.n), hbp_club: L.g.opponent }, amountsK: {} },
           extra: { _aroundPlayerId: best.p.id, _aroundClubId: L.g.opponentId } };
}

/** A player of theirs who beat us nearly alone. */
export function torchedCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !gapOk(log.done.torched, atMs, AFTER.gapDays.torched)) return null;
  let best = null;
  for (const h of L.theirs.hitters || []) {
    const p = state.players?.[h.id]; if (!p || p.teamId === 'user') continue;
    const s = (h.hr >= 2 ? 3 + h.hr : 0) + (h.h >= 4 ? 2 + h.h : 0) + (h.h >= 3 && h.hr >= 1 ? 3 : 0) + (h.rbi >= 5 ? 3 : 0);
    if (s > (best?.s || 0)) best = { s, p, line: `${h.h}-for-${h.ab}${h.hr ? ` with ${h.hr === 1 ? 'a homer' : `${word(h.hr)} homers`}` : ''}${h.rbi >= 4 ? ` and ${h.rbi} RBI` : ''}` };
  }
  for (const x of L.theirs.pitchers || []) {
    const p = state.players?.[x.id]; if (!p || p.teamId === 'user') continue;
    const s = (x.k >= 9 ? x.k - 4 : 0) + (x.ipOuts >= 21 && x.er === 0 ? 6 : 0);
    const ip = `${Math.floor(x.ipOuts / 3)}${x.ipOuts % 3 ? `.${x.ipOuts % 3}` : ''}`;
    if (s > (best?.s || 0)) best = { s, p, line: x.er === 0 ? `${ip} scoreless innings and ${x.k} strikeouts` : `${x.k} strikeouts in ${ip} innings` };
  }
  if (!best || log.done[`torched:${best.p.id}`] != null) return null;
  return { id: 'ag_torched', kind: 'torched', key: `torched:${best.p.id}`, also: ['torched'], rank: 1.7, preset: null,
           facts: { values: { torch_player: best.p.name, torch_club: L.g.opponent, torch_line: best.line }, amountsK: {} },
           extra: { _aroundPlayerId: best.p.id, _aroundClubId: L.g.opponentId } };
}

/** Three errors or more by us: early work on the main field (the weakest glove in the infield first). */
export function errorsCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || (L.ours.errors || 0) < AFTER.errorsMin || !gapOk(log.done.errors, atMs, AFTER.gapDays.errors)) return null;
  const inf = (state.userTeam?.lineupSlots || []).filter(s => ['SS', '2B', '3B', '1B', 'C'].includes(s.slot)).map(s => state.players?.[s.playerId]).filter(p => p && !isP(p));
  const glove = inf.sort((a, b) => (a.subRatings?.defense ?? 99) - (b.subRatings?.defense ?? 99))[0];
  if (!glove) return null;
  const n = L.ours.errors, line = `${word(n)} errors`;
  return { id: 'ag_errors', kind: 'errors', key: `errors:${L.g.gameTime}`, also: ['errors'], rank: 1.8, preset: { active_hitter: glove.id },
           facts: { values: { errors_line: line, errors_line_cap: cap(line), glove_player: glove.name }, amountsK: {} }, extra: { _aroundPlayerId: glove.id } };
}

/** Our biggest crowd of the season, or the first sellout. */
export function crowdRecordCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || L.g.isPlayoff || !L.g.attendance || !gapOk(log.done.crowdRecord, atMs, AFTER.gapDays.crowdRecord)) return null;
  const homes = (state.schedule || []).filter(g => g._committed && g.isHome && !g.isSpring && !g.isPlayoff && g.attendance && g !== L.g && g.gameTime < L.g.gameTime);
  const n = L.g.attendance.toLocaleString('en-US');
  let line = null;
  if (L.g.sellout && !homes.some(g => g.sellout)) line = `our first sellout of the season (${n})`;
  else if (homes.length >= AFTER.recordAfter && L.g.attendance > Math.max(...homes.map(g => g.attendance))) line = `${n} people, our biggest crowd of the season`;
  if (!line) return null;
  return { id: 'ag_crowd_record', kind: 'crowdRecord', key: `crowdRecord:${L.g.gameTime}`, also: ['crowdRecord'], rank: 1.9, preset: null,
           facts: { values: { crowd_line: line, crowd_line_cap: cap(line) }, amountsK: {} } };
}

// ── r368 §122.269 ordinary games, and the morning after a home game ─────────────────────────────

const _ip = (outs) => `${word(Math.floor(outs / 3))}${outs % 3 ? ` and ${outs % 3 === 1 ? 'a third' : 'two thirds'}` : ''} ${Math.floor(outs / 3) === 1 && !(outs % 3) ? 'inning' : 'innings'}`;
const _runs = (n) => n === 0 ? 'no runs' : n === 1 ? 'one run' : `${word(n)} runs`;

/** Our starter's solid start (6+ innings, 3 runs or fewer): the trainer's recovery program. */
export function recoveryCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !gapOk(log.done.recovery, atMs, AFTER.gapDays.recovery)) return null;
  const x = (L.ours.pitchers || [])[0], p = x && state.players?.[x.id];
  if (!p || p.teamId !== 'user' || !(x.ipOuts >= 18 && x.er <= 3)) return null;
  const line = `${_ip(x.ipOuts)} and ${_runs(x.er)}`;
  return { id: 'ag_recovery', kind: 'recovery', key: `recovery:${L.g.gameTime}`, also: ['recovery'], rank: 2.5, preset: { active_pitcher: p.id },
           facts: { values: { rec_player: p.name, rec_line: line, rec_line_cap: cap(line) }, amountsK: {} }, extra: { _aroundPlayerId: p.id } };
}

/** Our current run of wins or losses (the regular season's games, in order): { n, win, from } */
export function currentStreak(state) {
  const gs = (state.schedule || []).filter(g => g._committed && !g.isSpring && !g.isPlayoff && g.score && g.result !== 'postponed');
  if (!gs.length) return null;
  const win = gs.at(-1).result === 'win';
  let n = 0;
  for (let i = gs.length - 1; i >= 0 && (gs[i].result === 'win') === win && gs[i].result !== 'tie'; i--) n++;
  return { n, win, from: gs[gs.length - n].gameTime };
}

/** Four in a row (or seven, ten), either way. */
export function streakCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || L.g.isPlayoff || !gapOk(log.done.streak, atMs, AFTER.gapDays.streak)) return null;
  const s = currentStreak(state);
  if (!s || !AFTER.streakAt.includes(s.n)) return null;
  const key = `streak:${s.win ? 'w' : 'l'}:${s.from}:${s.n}`;
  if (log.done[key] != null) return null;
  return { id: s.win ? 'ag_streak_win' : 'ag_streak_loss', kind: 'streak', key, also: ['streak'], rank: 2, preset: null,
           facts: { values: { streak_n: word(s.n), streak_n_cap: cap(word(s.n)) }, amountsK: {} } };
}

/** How far we were down at our worst, by the half-innings of the line score. */
function _worstDeficit(b) {
  const ls = b.linescore || {}, home = b.userIsHome;
  let us = 0, them = 0, worst = 0;
  for (const k of Object.keys(ls).map(Number).filter(Number.isFinite).sort((a, c) => a - c)) {
    const top = ls[k].top || 0, bot = ls[k].bot || 0;
    if (home) them += top; else us += top;
    worst = Math.max(worst, them - us);
    if (home) us += bot; else them += bot;
    worst = Math.max(worst, them - us);
  }
  return worst;
}

/** A win from three runs down or more. */
export function comebackCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || L.g.result !== 'win' || !gapOk(log.done.comeback, atMs, AFTER.gapDays.comeback)) return null;
  const down = _worstDeficit(L.b);
  if (down < AFTER.comebackFrom) return null;
  return { id: 'ag_comeback', kind: 'comeback', key: `comeback:${L.g.gameTime}`, also: ['comeback'], rank: 1.6, preset: null,
           facts: { values: { down_by: word(down) }, amountsK: {} } };
}

/**
 * r390 §122.288 step 4, a bad night at home: lost by AFTER.blowoutBy or more in our park. The Ticket Office offers the
 * crowd a make-good (a ticket for another game); passing costs the park's goodwill (the user's rule: the atmosphere
 * drops only with a message saying why).
 */
export function homeBlowoutCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || L.g.isPlayoff || L.g.result !== 'loss' || !L.g.score || !gapOk(log.done.homeBlowout, atMs, AFTER.gapDays.homeBlowout)) return null;
  const by = L.g.score.them - L.g.score.us;
  if (by < AFTER.blowoutBy) return null;
  return { id: 'ag_home_blowout', kind: 'homeBlowout', key: `homeBlowout:${L.g.gameTime}`, also: ['homeBlowout'], rank: 1.7, preset: null,
           facts: { values: { blowout_score: `${L.g.score.them}–${L.g.score.us}`, blowout_by: word(by), blowout_when: dayWord(L.g.gameTime, atMs) }, amountsK: {} } };   // (r443 §122.343 "last night" after a night game, "yesterday" after a day one)
}

/** Three games of a run or none. */
export function quietBatsCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || L.g.isPlayoff || !gapOk(log.done.quietBats, atMs, AFTER.gapDays.quietBats)) return null;
  const gs = (state.schedule || []).filter(g => g._committed && !g.isSpring && !g.isPlayoff && g.score).slice(-3);
  if (gs.length < 3 || gs.at(-1) !== L.g || gs.some(g => g.score.us > 1)) return null;
  const runs = gs.reduce((a, g) => a + g.score.us, 0);
  const line = runs === 0 ? 'no runs in our last three games' : `${_runs(runs)} in our last three games`;
  return { id: 'ag_quiet_bats', kind: 'quietBats', key: `quietBats:${L.g.gameTime}`, also: ['quietBats'], rank: 2.2, preset: null,
           facts: { values: { quiet_line: line, quiet_line_cap: cap(line) }, amountsK: {} } };
}

/** A home crowd well under the forecast, with a home game coming: a flash sale for it. */
export function flashSaleCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || L.g.isPlayoff || !L.g.attendance || !gapOk(log.done.flashSale, atMs, AFTER.gapDays.flashSale)) return null;
  const fc = crowdFor(state, 'user', { atMs: L.g.gameTime, expected: true })?.attendance;
  if (!fc || L.g.attendance >= fc * AFTER.underForecast) return null;
  const next = (state.schedule || []).find(g => g.isHome && !g._committed && !g.isPlayoff && g.gameTime > L.g.gameTime);
  if (!next) return null;
  const f = (n) => Math.round(n).toLocaleString('en-US');
  return { id: 'ag_flash_sale', kind: 'flashSale', key: `flashSale:${L.g.gameTime}`, also: ['flashSale'], rank: 2.1, preset: null,
           facts: { values: { gate_now: f(L.g.attendance), gate_fc: f(fc), gate_short: f(fc - L.g.attendance), next_home: `the ${dayWords(state, next.gameTime)} game` }, amountsK: {} },
           extra: { _flashAt: next.gameTime } };
}

const _temp = (g) => g.weather?.tempF ?? g.wxResult?.conditions?.[0]?.tempF ?? null;

/** A hot or cold night at home (once set up for the season, that kind no more). */
export function weatherNightCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || !gapOk(log.done.weatherNight, atMs, AFTER.gapDays.weatherNight)) return null;
  const t = _temp(L.g);
  if (!Number.isFinite(t)) return null;
  const angle = t >= AFTER.hotF ? 'hot' : t <= AFTER.coldF ? 'cold' : null;
  if (!angle || state.afterGame?.[angle] === (state.seasonNum || 1)) return null;
  const r = dice(diceSeed(state), 'weather-night', L.g.gameTime);
  return { id: 'ag_weather_night', kind: 'weatherNight', key: `weatherNight:${L.g.gameTime}`, also: ['weatherNight'], rank: 2.3, preset: null, angle,
           facts: { values: { temp_f: String(Math.round(t)), aid_n: word(3 + Math.floor(r() * 6)) }, amountsK: {} }, extra: { _weatherKind: angle } };
}

const PROMO_ITEMS = Object.freeze(['a free taco', 'a free order of fries', 'half-price wings', 'a free burger', 'a free milkshake']);
/** Ten strikeouts at home set off the sponsor's promotion. */
export function sponsorKsCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || !gapOk(log.done.sponsorKs, atMs, AFTER.gapDays.sponsorKs)) return null;
  const k = (L.ours.pitchers || []).reduce((a, x) => a + (x.k || 0), 0);
  if (k < AFTER.sponsorK) return null;
  const r = dice(diceSeed(state), 'sponsor-ks', state.seasonNum || 1);
  return { id: 'ag_sponsor_ks', kind: 'sponsorKs', key: `sponsorKs:${L.g.gameTime}`, also: ['sponsorKs'], rank: 2.4, preset: null,
           facts: { values: { k_n: String(k), sponsor: partyName(state, 'restaurants') || 'our restaurant partner', promo_item: PROMO_ITEMS[Math.floor(r() * PROMO_ITEMS.length)] }, amountsK: {} } };
}

const COMPLAINTS = Object.freeze([
  { complaint: 'the restroom lines on the upper deck', short: 'the restrooms', fix: 'two more restroom trailers on the upper concourse' },
  { complaint: 'the sound system in the outfield seats', short: 'the sound', fix: 'new speakers in the outfield sections' },
  { complaint: 'the exits from the parking garage', short: 'parking', fix: 'two more attendants and a second exit lane after the game' },
  { complaint: 'the Wi-Fi going down in the seventh', short: 'the Wi-Fi', fix: 'a second network on the concourse' },
  { complaint: 'the lines at the gates before first pitch', short: 'the gates', fix: 'two more scanners at the main gate' },
  { complaint: 'the beer lines on the main concourse', short: 'the beer lines', fix: 'a portable bar on the main concourse' },
  { complaint: 'the seats in the sun with no shade', short: 'the sun seats', fix: 'shade sails over the worst rows' },
]);
/** Fans' complaints from a home game: likelier with a big crowd. */
export function complaintsCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || !L.g.isHome || !L.g.attendance || !gapOk(log.done.complaints, atMs, AFTER.gapDays.complaints)) return null;
  const capacity = state.userTeam?.finances?.market?.capacity || 0;
  const fill = capacity ? L.g.attendance / capacity : 0.6;
  const r = dice(diceSeed(state), 'complaints', L.g.gameTime);
  if (r() >= AFTER.complaintBase + AFTER.complaintPerFill * Math.max(0, fill - 0.7)) return null;
  const used = new Set(Object.keys(log.done).filter(k => k.startsWith('complaint:')).map(k => k.slice(10)));
  const left = COMPLAINTS.filter(c => !used.has(c.short));
  const c = (left.length ? left : COMPLAINTS)[Math.floor(r() * (left.length || COMPLAINTS.length))];
  return { id: 'ag_complaints', kind: 'complaints', key: `complaints:${L.g.gameTime}`, also: ['complaints', `complaint:${c.short}`], rank: 2.2, preset: null,
           facts: { values: { complaint: c.complaint, complaint_short: c.short, fix: c.fix, fix_cap: cap(c.fix) }, amountsK: {} } };
}

/** The broadcast's rating: up after a big win or a big crowd, down in a losing run. */
export function tvRatingCandidate(state, context, atMs, log) {
  const L = lastGame(state, atMs);
  if (!L || L.g.isPlayoff || !gapOk(log.done.tvRating, atMs, AFTER.gapDays.tvRating)) return null;
  const s = currentStreak(state), sc = L.g.score || { us: 0, them: 0 };
  const angle = L.g.result === 'win' && (sc.us - sc.them >= 5 || L.g.sellout || _worstDeficit(L.b) >= 3) ? 'up'
    : L.g.result === 'loss' && s && !s.win && s.n >= 3 ? 'down' : null;
  if (!angle) return null;
  if (dice(diceSeed(state), 'tv-rating', L.g.gameTime)() >= AFTER.tvChance) return null;
  return { id: 'ag_tv_rating', kind: 'tvRating', key: `tvRating:${L.g.gameTime}`, also: ['tvRating'], rank: 2.6, preset: null, angle,
           facts: { values: {}, amountsK: {} } };
}

export const AFTER_FINDERS = Object.freeze([bigNightCandidate, firstsCandidate, hbpCandidate, rainCheckCandidate, lateFinishCandidate,
  foulBallCandidate, torchedCandidate, errorsCandidate, crowdRecordCandidate,
  comebackCandidate, streakCandidate, flashSaleCandidate, quietBatsCandidate, complaintsCandidate, weatherNightCandidate,   // r368 §122.269
  sponsorKsCandidate, recoveryCandidate, tvRatingCandidate, homeBlowoutCandidate]);   // (r390 a bad night at home)
export const AFTER_KINDS = Object.freeze(new Set(['bigNight', 'firsts', 'lateFinish', 'rainCheck', 'foulBall', 'hbp', 'torched', 'errors', 'crowdRecord',
  'recovery', 'streak', 'comeback', 'quietBats', 'flashSale', 'weatherNight', 'sponsorKs', 'complaints', 'tvRating', 'springStar',
  'springFence', 'springPacked', 'springWeather', 'springComplaints', 'springCaps', 'springRadio', 'homeBlowout']));
