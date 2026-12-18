/**
 * r408 §122.306 LastTime — what came of the last answer to a situation that comes up again and again, read from
 * the game's own records (the radar's rain at our park, the game's weather plan), never made up. Pure: it reads
 * state and returns facts; the words are the message's own.
 *
 *   lastFieldPrep(state, atMs)       → 'rained' | 'dry' | null   (the last rain-prep message's game, once it's past)
 *   lastWeatherCall(state, kind, atMs) → { choice, pick, went } | null   (the last home weather call of that kind)
 *       calloff, called:  went 'rained' | 'cleared'   (the sky over the game's window)
 *       calloff, waited:  went 'got_in' | 'long_delay' | 'shortened' | 'lost'   (the game's weather plan)
 *       comps, sth, raincheck: went null (the answer alone: free food, the credit, the rain checks)
 */
import { withHistory } from './MessageHistory.js';
import { weatherContext } from './WeatherClimate.js';
import { rainTotal } from './WeatherConditions.js';

const HOUR = 3_600_000;
export const LAST_TIME = Object.freeze({ wetIn: 0.1, gameH: 3, beforeH: 12, longDelayMin: 30 });

/** Inches of rain at our park between t0 and t1, as the radar had it (0 when there's no map). */
function rainAtHome(state, t0, t1) {
  try {
    const ctx = weatherContext(state), park = ctx.map?.parks?.user;
    return park && t1 > t0 ? rainTotal(ctx, park.x, park.y, t0, t1, 30) : 0;
  } catch { return 0; }
}

/** The last rain-prep message before atMs: did the rain come for its game? (null: none, or its game isn't over) */
export function lastFieldPrep(state, atMs) {
  const mine = withHistory(state).filter(c => c.cardId === 'field_prep' && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs)
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const last = mine[mine.length - 1];
  const gt = last?._fieldGameTime;
  if (!Number.isFinite(gt) || gt + LAST_TIME.gameH * HOUR > atMs) return null;
  return rainAtHome(state, gt - LAST_TIME.beforeH * HOUR, gt + LAST_TIME.gameH * HOUR) >= LAST_TIME.wetIn ? 'rained' : 'dry';
}

/** The game a weather call was about (our park, at that time), or null. */
const _gameAt = (state, gt) => (state.schedule || []).find(g => g.isHome && g.gameTime === gt) || null;

/** The last home weather call of `kind` before atMs, with what came of it (null: none yet, or not known yet). */
export function lastWeatherCall(state, kind, atMs) {
  const calls = (state.userTeam?.wxCalls || []).filter(c => c.kind === kind && Number.isFinite(c.atMs) && c.atMs < atMs);
  const c = calls[calls.length - 1];
  if (!c) return null;
  const out = { choice: c.choice === 'yes' ? 'yes' : 'no', pick: c.pick ?? null, went: null };
  if (kind !== 'calloff') return out;
  const gt = c.gameTime;
  if (!Number.isFinite(gt) || gt + LAST_TIME.gameH * HOUR > atMs) return null;   // (older saves kept no game time; or it isn't over)
  if (out.choice === 'yes') {
    out.went = rainAtHome(state, gt, gt + LAST_TIME.gameH * HOUR) >= LAST_TIME.wetIn ? 'rained' : 'cleared';
    return out;
  }
  const g = _gameAt(state, gt), plan = g?.wx;
  if (!plan?.outcome) return null;
  if (plan.outcome === 'postponed') out.went = 'lost';
  else if (plan.outcome === 'called') out.went = 'shortened';
  else {
    const waitMin = (plan.delays || []).reduce((n, d) => n + Math.max(0, ((d.endT ?? d.startT) - d.startT) / 60_000), 0)
      + (Number.isFinite(plan.startAt) ? Math.max(0, (plan.startAt - gt) / 60_000) : 0);
    out.went = waitMin >= LAST_TIME.longDelayMin ? 'long_delay' : 'got_in';
  }
  return out;
}
