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
 *     travel:    'home' | 'bus' (a spring road game: a day trip from our spring complex and back) | 'flight' (the
 *                season's and the postseason's road: a hotel, the next city by air)
 *     getaway:   the last game in a city before the next is somewhere else the next day (never in spring)
 *     doubleheader, dayGame (first pitch before 5pm)
 *   }
 *   stretchWords(day) → { this: 'today' | 'this series' | 'this round', the: "today's game" | 'the series' | 'the round' }
 *   nextGameOf(state, atMs) → our next game not yet played (or null)
 *
 * PURE: no StateManager.
 */
const DAY = 86_400_000;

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
  const travel = home ? 'home' : phase === 'spring' ? 'bus' : 'flight';
  const moving = !!next && (!sameSet(next, g) || next.opponentId !== g.opponentId || !!next.isHome !== !!g.isHome);
  const getaway = phase !== 'spring' && moving && !next.isSpring && Math.round((dayOf(next.gameTime) - dayOf(g.gameTime)) / DAY) === 1;
  const doubleheader = [prev, next].some(x => x && dayOf(x.gameTime) === dayOf(g.gameTime));
  return {
    phase, home, stretch, game, of, opener: game === 1, finale: game === of, travel, getaway, doubleheader,
    dayGame: new Date(g.gameTime).getHours() < 17,
  };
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
