/**
 * engine/GameDay.js — r356 §122.257 the shape of a game day, for every message (the user's ask, Dec 9).
 *
 *   A message written for the regular season read wrong in spring: the Travel Coordinator's first spring road game
 *   had a hotel, a flight home, bags in the lobby and a per diem "for the series" (a spring game is a one-off). Each
 *   message guessed the day for itself (three gameWords, two seriesOpeners, a getaway of its own). This says it once.
 *
 *   gameDay(state, g) → {
 *     phase:     'spring' | 'season' | 'postseason'
 *     home:      at our park
 *     stretch:   'single' (a one-off: every spring game, a lone makeup) | 'series' (two or more in a row against one
 *                club, home or away) | 'round' (a postseason series; the wild card's one game is a single)
 *     game, of:  which game of the stretch, of how many (1 of 1 for a single)
 *     opener, finale
 *     travel:    'home' | 'daytrip' (a spring road game: a bus from our spring complex and back the same day) |
 *                'road' (the season's and the postseason's: a hotel in their city)
 *     legIn:     how we came to this game's city, when it's a new one: { from, km, by: 'bus' | 'flight' } (else null)
 *     legOut:    how we leave it after the game, when the next game is somewhere else (or we go home): { to, km, by }
 *                r357 §122.258 (the user's choice, Dec 9): the parks are 150–185 miles apart, 360 at most, so the
 *                club goes by bus, and flies only the long legs (TRAVEL.flyKm, about 250 miles). Spring: none.
 *     getaway:   the last game in a city before the next is somewhere else the next day (never in spring)
 *     doubleheader, dayGame (first pitch before 5pm)
 *   }
 *   stretchWords(day) → { this: 'today' | 'this series' | 'this round', the: "today's game" | 'the series' | 'the round' }
 *   nextGameOf(state, atMs) → our next game not yet played (or null)
 *
 * PURE: no StateManager.
 */
import { REGION_MAPS } from '../data/region-maps.js';
import { TRAVEL } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';

const DAY = 86_400_000;

/** Where game `g` is played: the home club's park (a makeup moved to another park: its venue). */
export const venueId = (g) => g?.venueId ?? (g?.isHome ? 'user' : g?.opponentId) ?? null;

/** The road between two parks (km), on our region's map; null when either isn't on it. */
export function kmBetween(state, a, b) {
  const parks = (REGION_MAPS[state?.settings?.region] || REGION_MAPS.north).parks;
  const p = parks[a], q = parks[b];
  return p && q ? Math.round(Math.hypot(p.x - q.x, p.y - q.y)) : null;
}
/** A leg's way: a bus, or a flight for the long ones. */
export const legBy = (km) => (km != null && km >= TRAVEL.flyKm ? 'flight' : 'bus');
const leg = (state, from, to, key) => { if (!from || !to || from === to) return null; const km = kmBetween(state, from, to); return { [key]: key === 'from' ? from : to, km, by: legBy(km) }; };

const ours = (state) => (state?.schedule || []).filter(x => x && Number.isFinite(x.gameTime) && !x.cancelled);
const dayOf = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Our next game not yet played, at or after `atMs` (null: none). */
export function nextGameOf(state, atMs) {
  return ours(state).find(g => !g._committed && g.gameTime >= (atMs ?? 0) - 6 * 3_600_000) || null;
}

/** The shape of game `g`'s day (null for no game). */
export function gameDay(state, g) {
  if (!g) return null;
  const s = ours(state), i = s.findIndex(x => x === g || (x.gameTime === g.gameTime && x.opponentId === g.opponentId));   // (a copy finds its game)
  const prev = i > 0 ? s[i - 1] : null, next = i >= 0 ? s[i + 1] || null : null;
  const phase = g.isPlayoff ? 'postseason' : g.isSpring ? 'spring' : 'season';
  const home = !!g.isHome;
  const sameSet = (a, b) => !!a && !!b && a.opponentId && a.opponentId === b.opponentId && !!a.isHome === !!b.isHome
    && !!a.isSpring === !!b.isSpring && !!a.isPlayoff === !!b.isPlayoff;
  // the stretch: the schedule's series where it has one (spring: 1 of 1), else the run of games against this club here
  // (a postseason game: its round's game number, of the best-of)
  let game, of;
  if (Number.isFinite(g.seriesLength) && g.seriesLength > 0) { game = g.seriesGame || 1; of = g.seriesLength; }
  else {
    let a = i, b = i;
    while (a > 0 && sameSet(s[a - 1], g)) a--;
    while (b >= 0 && b < s.length - 1 && sameSet(s[b + 1], g)) b++;
    game = i < 0 ? 1 : i - a + 1; of = i < 0 ? 1 : b - a + 1;
  }
  const stretch = phase === 'spring' || of < 2 ? 'single' : phase === 'postseason' ? 'round' : 'series';   // (the wild card: best of 1)
  const travel = home ? 'home' : phase === 'spring' ? 'daytrip' : 'road';
  // the legs (not in spring: day trips from the complex): from the last game's city (or home), to the next's (or home)
  const here = venueId(g);
  const prevAt = prev && !prev.isSpring ? venueId(prev) : 'user', nextAt = next && !next.isSpring ? venueId(next) : 'user';
  const legIn = phase === 'spring' ? null : leg(state, prevAt, here, 'from');
  const legOut = phase === 'spring' ? null : leg(state, here, nextAt, 'to');
  const moving = !!next && (!sameSet(next, g) || next.opponentId !== g.opponentId || !!next.isHome !== !!g.isHome);
  const getaway = phase !== 'spring' && moving && !next.isSpring && Math.round((dayOf(next.gameTime) - dayOf(g.gameTime)) / DAY) === 1;
  const doubleheader = [prev, next].some(x => x && dayOf(x.gameTime) === dayOf(g.gameTime));
  return {
    phase, home, stretch, game, of, opener: game === 1, finale: game === of, travel, legIn, legOut, getaway, doubleheader,
    dayGame: new Date(g.gameTime).getHours() < 17,
  };
}

/**
 * r439 §122.339 the day's clock (the user's report: a bus "at 4:20" for a 7:05 game, in a message that came at 1:42, with
 * breakfast to buy before it). Every time a message states, and every option tied to a moment, comes from here, so what
 * a message says and when it lands can't disagree.
 *
 *   departAt   when we leave for the park on a road game day: a spring day trip's bus (first pitch less the ride, at our
 *              bus's speed, less a pregame buffer: 150-185 miles is about three hours), the season's first bus from the
 *              hotel; null at home
 *   by         'complex' | 'hotel' (where we leave from)
 *   rideMs     the ride (day trip), else 0
 *   at(h)      the local clock hour `h` on game day (a meal's end, checkout)
 */
export function dayTimeline(state, g) {
  if (!g || !Number.isFinite(g.gameTime)) return null;
  const T = g.gameTime, H = 3_600_000;
  const day = gameDay(state, g);
  const r = dice(diceSeed(state), 'day-clock', g.gameTime)();
  const at = (h) => { const d = new Date(T); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.getTime(); };
  const five = (ms) => Math.round(ms / 300_000) * 300_000;
  if (!day || day.travel === 'home') return { departAt: null, by: null, rideMs: 0, at, day };
  if (day.travel === 'daytrip') {
    const km = (g.opponentId ? kmBetween(state, 'user', g.opponentId) : null) ?? TRAVEL.fallbackKm;
    const rideMs = Math.round(km / TRAVEL.busKmh * H);
    const buf = TRAVEL.dayTripBufferH[Math.floor(r * TRAVEL.dayTripBufferH.length) % TRAVEL.dayTripBufferH.length];
    return { departAt: five(T - rideMs - buf * H), by: 'complex', rideMs, at, day };
  }
  const lead = TRAVEL.hotelBusH[Math.floor(r * TRAVEL.hotelBusH.length) % TRAVEL.hotelBusH.length];
  return { departAt: five(T - lead * H), by: 'hotel', rideMs: 0, at, day };
}

/** How a message says "this stretch" (a per diem "for the series", a visit "this series"): it fits the day. */
export function stretchWords(day) {
  if (!day || day.stretch === 'single') return { this: 'today', the: 'today\'s game', for: 'for the day' };
  if (day.stretch === 'round') return { this: 'this round', the: 'the round', for: 'for the round' };
  return { this: 'this series', the: 'the series', for: 'for the series' };
}

/** The time of year: 'spring', 'season' (the All-Star break and the deadline too), 'postseason' or 'winter'. */
export function phaseOf(state) {
  switch (state?.phase) {
    case 'SPRING_TRAINING': return 'spring';
    case 'REGULAR_SEASON': case 'ALL_STAR_BREAK': case 'TRADE_DEADLINE': return 'season';
    case 'PLAYOFF_BRACKET_BUILD': case 'WILD_CARD': case 'FIRST_ROUND': case 'DIVISION_SERIES': case 'WORLD_SERIES': return 'postseason';
    default: return 'winter';
  }
}
