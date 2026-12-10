/**
 * engine/StatYears.js — r339 §122.240 which season's numbers League → Players shows (the user's ask, Dec 5).
 *
 * A picker at the right of the Batters / Pitchers row switches between this season, this spring and the past seasons
 * on the record. Left on its own, it follows the calendar:
 *   - spring, before the first spring day is over: last season (nothing to show yet);
 *   - from the moment every game of the first spring day is final: this spring's numbers, marked Spring;
 *   - the regular season (and the postseason): this season's numbers, from zero on opening day;
 *   - the winter: the season just finished, from the record.
 * Choosing a season holds it until the GM picks Auto again (or Reset).
 *
 * Keys: 'season' (this season's line, `p.stats`), 'spring' (`p.springStats`), 'y:<year>' (that season's line in
 * `p.seasonLog`). PURE: no StateManager.
 */
import { PHASE, GAME_STATUS } from '../data/constants.js';
import { baseballYear } from './PlayerFactory.js';
import { seasonOfYear } from './Seasons.js';   // r342 §122.243 the league's count

const _played = (s) => (s?.g || 0) > 0 || (s?.ab || 0) > 0 || (s?.outs || 0) > 0 || (s?.ip || 0) > 0;

/** The league's players (every roster and the free agents) once, for the season list. */
function _everyone(state) {
  return Object.values(state?.players || {});
}

/**
 * The seasons on the record the picker offers, latest first: from the one before the GM's first on (r342 §122.243:
 * one more each time a season ends; never back through the league's history, which reached 15 seasons).
 */
export function pastYears(state) {
  const first = (Number.isFinite(state?.baseYear) ? state.baseYear : baseballYear(state)) - 1;
  const ys = new Set();
  for (const p of _everyone(state)) for (const e of p?.seasonLog || []) if (e?.stats && Number.isFinite(e.year) && e.year >= first) ys.add(e.year);
  return [...ys].sort((a, b) => b - a);
}

/** Every game of the first spring day is final (ours, and every club's). */
export function firstSpringDayDone(state) {
  const ours = (state?.schedule || []).filter(g => g?.isSpring && g.date);
  const dayMap = state?.leagueSchedule?.dayMap || {};
  const theirs = Object.entries(dayMap).flatMap(([d, gs]) => (gs || []).filter(g => g?.isSpring).map(g => ({ ...g, date: g.date || d })));
  const dates = [...ours, ...theirs].map(g => g.date).sort();
  if (!dates.length) return false;
  const first = dates[0];
  const done = (g) => g.cancelled || g.played || g._committed || g.status === GAME_STATUS.FINAL;
  return ours.filter(g => g.date === first && !g.cancelled).every(done)
      && (dayMap[first] || []).filter(g => !g.cancelled).every(done);
}

/** The picker: its choices (key, label) and the one the calendar picks. */
export function statSources(state) {
  const year = baseballYear(state);
  const phase = state?.phase;
  const spring = phase === PHASE.SPRING_TRAINING;
  // the season itself: the regular season through the postseason and its summary (every phase between)
  const inSeason = !!phase && ![PHASE.SETUP, PHASE.SPRING_TRAINING, PHASE.OFFSEASON].includes(phase);
  const past = pastYears(state).filter(y => !inSeason || y < year);
  const options = [];
  const name = (y) => `Season ${seasonOfYear(state, y)}`;   // r342 §122.243 "Season 21", never a calendar year
  if (inSeason) options.push({ key: 'season', label: name(year) });
  if (inSeason || (spring && firstSpringDayDone(state))) options.push({ key: 'spring', label: `${name(year)} Spring` });
  for (const y of past) if (!(inSeason && y === year)) options.push({ key: `y:${y}`, label: name(y) });
  let auto;
  if (inSeason) auto = 'season';
  else if (spring) auto = firstSpringDayDone(state) ? 'spring' : (past[0] != null ? `y:${past[0]}` : null);
  else {   // the winter: this season's line until it's on the record, then the record
    const live = _everyone(state).some(p => _played(p?.stats));
    if (live && !options.some(o => o.key === 'season')) options.unshift({ key: 'season', label: name(year) });
    auto = live ? 'season' : (past[0] != null ? `y:${past[0]}` : null);
  }
  if (!options.length && auto == null) { options.push({ key: 'season', label: name(year) }); auto = 'season'; }
  return { options, auto: auto ?? options[0].key };
}

/** A player's line for a key ({} when there's none for that season). */
export function statsFor(p, key) {
  if (!p) return {};
  if (key === 'spring') return p.springStats || {};
  if (key?.startsWith('y:')) {
    const y = Number(key.slice(2));
    const es = (p.seasonLog || []).filter(e => e?.year === y && e.stats && !e.ind);   // (r361 the league's: not the independent league's)
    if (es.length <= 1) return es[0]?.stats || {};
    const sum = {};   // (two lines in one year: add them up)
    for (const e of es) for (const [k, v] of Object.entries(e.stats)) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v;
    return sum;
  }
  return p.stats || {};
}

/** Is the key one of today's choices (a held choice can age out: last spring, in the winter)? */
export function validSource(state, key) {
  return !!key && statSources(state).options.some(o => o.key === key);
}

/**
 * r361 §122.262 the line League → Players shows for a player: the chosen season's, and for a player no club has, this
 * season's (or spring's) games in the independent league added in, so the unsigned can be read beside everyone else.
 * → { stats, ind } (ind: how many of the games were there). The leaders and the club tables read statsFor alone.
 */
export function listLine(p, key) {
  const st = statsFor(p, key);
  if (p?.group !== 'freeAgent' || (key !== 'season' && key !== 'spring')) return { stats: st, ind: 0 };
  const ind = key === 'spring' ? p.indSpringStats : p.indStats;
  if (!(ind?.g > 0)) return { stats: st, ind: 0 };
  const sum = { ...st };
  for (const [k, v] of Object.entries(ind)) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v;
  return { stats: sum, ind: ind.g };
}
