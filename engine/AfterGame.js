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
import { AFTER } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';
import { clubLine } from './IndieLeague.js';

const DAY = 86_400_000, MIN = 60_000;
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen'];
const word = (n) => WORDS[n] ?? String(n);
const times = (n) => n === 1 ? 'once' : n === 2 ? 'twice' : `${word(n)} times`;
const gapOk = (at, atMs, days) => at == null || atMs - at >= days * DAY;

/** Our last game, if it ended in the last AFTER.freshHours (the regular season or the postseason), with its box. */
export function lastGame(state, atMs) {
  const g = (state.schedule || []).filter(x => x._committed && x.boxScore && !x.isSpring && Number.isFinite(x.endedAt) && x.endedAt <= atMs + 3_600_000).at(-1);   // (planned at the commit: its clock may trail the last out)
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

export const AFTER_FINDERS = Object.freeze([bigNightCandidate, firstsCandidate, hbpCandidate, rainCheckCandidate, lateFinishCandidate,
  foulBallCandidate, torchedCandidate, errorsCandidate, crowdRecordCandidate]);
export const AFTER_KINDS = Object.freeze(new Set(['bigNight', 'firsts', 'lateFinish', 'rainCheck', 'foulBall', 'hbp', 'torched', 'errors', 'crowdRecord']));
