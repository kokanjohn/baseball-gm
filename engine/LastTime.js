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

// ── Who plays: the last time we were asked to sit a player (r408 §122.306, batch 2) ─────────────────────────────

const DAY = 24 * HOUR;
export const SIT_LAST = Object.freeze({ hurtDays: 14, slumpGames: 10, slumpAb: 25, outAvg: 0.27, coldAvg: 0.21 });

/** An answer as the history reads it: 'yes' | 'no' | 'ignored' | null (not answered yet). */
const _answer = (c) => (!c.resolved ? null : c._staffHandled ? (c.autoChoice === 'no' ? 'no' : 'yes')
  : ['auto', 'skip', 'expired'].includes(c.choice) ? 'ignored' : c.choice === 'no' ? 'no' : 'yes');

/** Did the answer to a rest or trainer message sit the player, or keep them in? ('sat' | 'played') */
function _satOrPlayed(c, a) {
  if (c.cardId === 'rest_ask') return a === 'yes' || (a === 'ignored' && c._restWorn) ? 'sat' : 'played';
  const k = c._trainerKind;
  if (k === 'october' || k === 'armcare') return a === 'no' ? 'sat' : 'played';   // (yes: the treatment, and they play)
  return a === 'yes' ? 'sat' : 'played';   // nag, summer
}
const SIT_KINDS = new Set(['nag', 'october', 'summer', 'armcare']);

/**
 * lastSitAsk(state, playerId, atMs) → 'sat_fine' | 'sat_hurt' | 'played_fine' | 'played_hurt' | null — the last rest
 * or trainer message about this player (rest_ask, trainer_flag), what we did, and whether they were hurt in the two
 * weeks after that game (p.injuryLog). Null: none answered, or two weeks haven't passed and they're not hurt.
 */
export function lastSitAsk(state, playerId, atMs) {
  const p = state.players?.[playerId];
  if (!p) return null;
  const mine = withHistory(state).filter(c => c._targetPlayerId === playerId && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs
      && (c.cardId === 'rest_ask' || (c.cardId === 'trainer_flag' && SIT_KINDS.has(c._trainerKind))) && _answer(c))
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const c = mine[mine.length - 1];
  if (!c) return null;
  const gt = c._restGame?.gameTime ?? c.arrivedAtMs;
  const did = _satOrPlayed(c, _answer(c));
  const hurt = (p.injuryLog || []).some(x => Number.isFinite(x.atMs) && x.atMs >= gt - 6 * HOUR && x.atMs <= gt + SIT_LAST.hurtDays * DAY && x.atMs < atMs);
  if (hurt) return `${did}_hurt`;
  return atMs >= gt + SIT_LAST.hurtDays * DAY ? `${did}_fine` : null;
}

/** The words: a line on the last time, for the rest and trainer messages (every version says "we"). */
export function sitLastPart(X) {
  return [
    { when: { againWas: 'played_hurt' }, text: ` Last time we didn't rest ${X}, ${X} was hurt inside of two weeks. We'd rather not see that again.` },
    { when: { againWas: 'played_hurt' }, text: ` The last time we let ${X} go without the rest, ${X} ended up hurt. Please don't let us make it twice.` },
    { when: { againWas: 'played_fine' }, text: ` Last time we didn't rest ${X}, it held up, but we wouldn't count on that twice.` },
    { when: { againWas: 'played_fine' }, text: ` ${X} got through it the last time we let it ride. We can't promise that again.` },
    { when: { againWas: 'sat_fine' }, text: ` The last rest we gave ${X} did the job.` },
    { when: { againWas: 'sat_fine' }, text: ` Last time we rested ${X}, ${X} came back fine.` },
    { when: { againWas: 'sat_hurt' }, text: ` Even after the last rest we gave ${X}, ${X} got hurt, so we'd like to get further ahead of it this time.` },
    { when: { againWas: 'sat_hurt' }, text: ` We rested ${X} last time and ${X} still got hurt. We're not taking chances.` },
  ];
}

/**
 * lastSlump(state, playerId, atMs) → 'sat_out' | 'sat_cold' | 'sat_better' | 'kept_out' | 'kept_cold' | 'kept_better' | null
 * — the last slump talk about this player (sit_slump), what we did, and how they hit in the games after it (their game
 * log). Null: none answered, or not enough games after it on record.
 */
export function lastSlump(state, playerId, atMs) {
  const p = state.players?.[playerId];
  if (!p) return null;
  const mine = withHistory(state).filter(c => c.cardId === 'sit_slump' && c._targetPlayerId === playerId && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs && _answer(c))
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const c = mine[mine.length - 1];
  if (!c) return null;
  const games = (p._impGameLog || []).filter(e => Number.isFinite(e.atMs) && e.atMs > c.arrivedAtMs && e.atMs < atMs).slice(0, SIT_LAST.slumpGames);
  const ab = games.reduce((n, e) => n + (e.stats?.ab || 0), 0), h = games.reduce((n, e) => n + (e.stats?.h || 0), 0);
  if (games.length < SIT_LAST.slumpGames || ab < SIT_LAST.slumpAb) return null;
  const did = _answer(c) === 'yes' ? 'sat' : 'kept';
  return `${did}_${h / ab >= SIT_LAST.outAvg ? 'out' : h / ab < SIT_LAST.coldAvg ? 'cold' : 'better'}`;
}

/** The words for the slump talk (the hitting coach; "they", as the talk says it). */
export const SLUMP_LAST = Object.freeze({
  sat_out: (n) => [`Last time we sat ${n} in a slump, they came out of it.`, `The last day off worked: ${n} came out of it.`],
  sat_cold: (n) => [`Last time we sat ${n}, it didn't take; they stayed cold.`, `The last day off didn't do it for ${n}.`],
  sat_better: (n) => [`The last day off helped ${n} some.`, `Last time we sat ${n}, they came around some.`],
  kept_out: (n) => [`Last time we left ${n} in, they hit their way out of it.`, `${n} played out of the last one.`],
  kept_cold: (n) => [`Last time we left ${n} in, they stayed cold.`, `Leaving ${n} in didn't fix the last one.`],
  kept_better: (n) => [`Last time we left ${n} in, they came around some.`, `${n} worked partway out of the last one by playing.`],
});

// ── Crowds and prices (r408 §122.306, batch 3) ──────────────────────────────────────────────────────────────────

export const CROWD_LAST = Object.freeze({ games: 6, promoGames: 6, moved: 0.05, fillMoved: 0.03 });

const _homeGames = (state) => (state.schedule || []).filter(g => g.isHome && !g.isSpring && !g.isPlayoff && g._committed && g.attendance > 0)
  .sort((a, b) => a.gameTime - b.gameTime);
const _avg = (gs) => gs.reduce((n, g) => n + g.attendance, 0) / gs.length;

/**
 * lastCrowdPromo(state, atMs) → 'yes_up' | 'yes_same' | 'yes_down' | 'no_up' | 'no_same' | 'no_down' | null — the last
 * soft-crowd message (ag_crowd_soft): whether we ran the promotion, and the crowds in the home games after it (after
 * the promotion's own games, when we ran it) against the ones before it. Null: none answered, or not enough games.
 */
export function lastCrowdPromo(state, atMs) {
  const mine = withHistory(state).filter(c => c.cardId === 'ag_crowd_soft' && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs && _answer(c))
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const c = mine[mine.length - 1];
  if (!c) return null;
  const ran = _answer(c) === 'yes';
  const home = _homeGames(state).filter(g => g.gameTime < atMs);
  const before = home.filter(g => g.gameTime < c.arrivedAtMs).slice(-CROWD_LAST.games);
  const after = home.filter(g => g.gameTime > c.arrivedAtMs).slice(ran ? CROWD_LAST.promoGames : 0).slice(0, CROWD_LAST.games);
  if (before.length < CROWD_LAST.games || after.length < CROWD_LAST.games) return null;
  const r = _avg(after) / _avg(before);
  return `${ran ? 'yes' : 'no'}_${r >= 1 + CROWD_LAST.moved ? 'up' : r <= 1 - CROWD_LAST.moved ? 'down' : 'same'}`;
}

/**
 * lastTickets(state) → 'raise_down' | 'raise_held' | 'cut_up' | 'cut_flat' | 'held_down' | 'held_up' | null — last
 * winter's ticket-price decision (fo_tickets: its offer kept the season's fill it was made on) against the season just
 * played (the winter review's gate). Null: no decision last winter, or no gate to compare.
 */
export function lastTickets(state, atMs) {
  const season = state.seasonNum || 1;
  const fill = state.offseason?.review?.gate?.fill;
  if (!Number.isFinite(fill)) return null;
  const mine = withHistory(state).filter(c => c.cardId === 'fo_tickets' && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs && _answer(c)
      && Number.isFinite(c._foOffer?.fill) && !String(c._rosterKey || '').endsWith(`:${season}`))
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const c = mine[mine.length - 1];
  if (!c || c._rosterKey !== `fo:tickets:${season - 1}`) return null;   // (last winter's, not an older one)
  const d = fill - c._foOffer.fill, up = d >= CROWD_LAST.fillMoved, down = d <= -CROWD_LAST.fillMoved;
  const did = _answer(c) === 'yes' ? (c._foOffer.pct > 0 ? 'raise' : 'cut') : 'held';
  if (did === 'raise') return down ? 'raise_down' : 'raise_held';
  if (did === 'cut') return up ? 'cut_up' : 'cut_flat';
  return down ? 'held_down' : 'held_up';
}

/** The ticket message's line, and the lesson: after a raise the crowds came down, a smaller raise. */
export const TICKETS_LAST = Object.freeze({
  raise_down: ['After last winter\'s raise, the crowds came down.', 'Last winter\'s raise cost us some crowd.'],
  raise_held: ['Last winter\'s raise didn\'t cost us any crowd.', 'The crowds held up after last winter\'s raise.'],
  cut_up: ['Last winter\'s cut brought more fans in.', 'The crowds grew after last winter\'s cut.'],
  cut_flat: ['Last winter\'s cut didn\'t bring many more fans in.', 'The crowds didn\'t grow much after last winter\'s cut.'],
  held_down: ['We held prices last winter, and the crowds still came down.', 'Even with prices held last winter, the crowds came down.'],
  held_up: ['We held prices last winter, and the crowds held up.', 'With prices held last winter, the crowds held up.'],
  smaller: ['So we\'re asking for a smaller raise this time.', 'That\'s why this raise is smaller.'],
});

/** Readers a message definition can name for its `againWas` (`_was`). */
export const WAS_READERS = Object.freeze({ crowdPromo: lastCrowdPromo });
