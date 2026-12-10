/**
 * tools/harness/situation-words.mjs — r357 §122.258 words that only fit part of the year (the user's report, Dec 9).
 *
 *   A message's words must fit the day it's read: no "series" in spring (every spring game is a one-off), no
 *   "tonight's game" in the winter or on an off day, no camp in August, no trade deadline in October.
 *
 *   situation:  { phase: 'spring' | 'season' | 'postseason' | 'winter', sinceOpening (days since opening day), gameToday (a game
 *                 was on today's schedule, postponed or not), night (today's game at
 *                 night; null with none), next (GameDay of our next game, or null), onTrip (our last game and our next
 *                 both on the road) }
 *   RULES:      [{ id, re, fits(sit) → true when the word is wrong here, why }]
 *   judge(text, sit) → the rules a text breaks, [{ id, word, why }]
 *
 * Shared by audit-situation-words.mjs (every message's every version across a year, and every message a played
 * year sent). Pure.
 */
const any = (...xs) => (v) => xs.includes(v);
// (spring, while the next game is a spring game: the last spring day may speak of the season's first series)
const inSpring = (s) => s.phase === 'spring' && (!s.next || s.next.phase === 'spring');

// Words that look like the day's but aren't: a documentary series, a fishing charter, a scout's "flying under the radar",
// flying a prospect over, the franchise's first pennant team, the dugout railing (a sponsor's sign).
const NOT_THE_DAY = /\bdocumentary series\b|\bfishing charter\b|\bflying under the radar\b|\bfly(ing)? (them|him|her) (over|in)\b|\bfly them over\b|\bpennant team\b|\bpennant[- ]winning\b|\bdugout railing\b|\bspring training complex we shared\b|\bfly(ing)? (home|out and back)\b|\b(first )?flights? home\b|\bfly (him|her|them) home\b|\bin hotels and at the airport\b|\bone more start and fly out\b|\bone more start, then the flight\b|\bflight back lands\b|\bBook the Flight\b|\bcharter (coaches|bus(es)?)\b/gi;

export const RULES = Object.freeze([
  { id: 'spring-series', re: /\b(?<!World |[Dd]ivision |postseason |playoff )series\b/i, fits: inSpring,
    why: 'a spring game is a one-off: spring has no series' },
  { id: 'single-this-series', re: /\bthis series\b/i, fits: (s) => s.phase !== 'spring' && s.next?.stretch === 'single',
    why: 'the next game is a one-off (a makeup, the wild card)' },
  { id: 'spring-stand-trip', re: /\bhome ?stands?\b|\broad trips?\b|\broad swing\b/i, fits: inSpring,
    why: 'spring has no homestands or road trips (day trips from the complex)' },
  { id: 'spring-travel', re: /\bhotels?\b|\bflights?\b|\bfly(ing)?\b|\bcharters?\b/i, fits: inSpring,
    why: 'spring road games are bus day trips from the complex' },
  { id: 'spring-standings', re: /\bstandings\b|\bpennant\b|\bgames? back\b|\bdivision lead\b|\bthe race\b|\bwild[- ]card race\b|\bplayoff race\b/i,
    fits: inSpring, why: 'spring games don\'t count: no standings, no race' },
  { id: 'winter-gameday', re: /\btonight'?s game\b|\btoday'?s game\b|\bfirst pitch\b|\bbatting practice\b|\bpregame\b|\b(in|from) the dugout\b|\bthe dugout's\b|\bbefore the game\b|\bafter the game\b/i,
    fits: (s) => s.phase === 'winter', why: 'no games in the winter' },
  { id: 'winter-stretch', re: /\bthis series\b|\bthis home ?stand\b|\bthis road trip\b/i, fits: (s) => s.phase === 'winter',
    why: 'no series, homestand or road trip in the winter' },
  { id: 'offday-game', re: /\btonight'?s game\b|\btoday'?s game\b/i, fits: (s) => s.phase !== 'winter' && !s.gameToday,
    why: 'no game today' },
  { id: 'day-tonight', re: /\btonight'?s game\b|\bthe game tonight\b/i, fits: (s) => s.gameToday && !s.nightGame,
    why: 'today\'s game is in the afternoon' },
  { id: 'night-afternoon', re: /\bthis afternoon'?s game\b|\bthe game this afternoon\b/i, fits: (s) => s.gameToday && !s.dayGame,
    why: 'today\'s game is at night' },
  { id: 'late-camp', re: /\b(in|at|from|since|out of) camp\b|\bspring training\b|\bthis spring\b/i,
    fits: (s) => (s.phase === 'season' && s.sinceOpening >= 30) || s.phase === 'postseason', why: 'camp is long over (a month or more into the season)' },
  { id: 'past-deadline', re: /\btrade deadline\b|(?<!roster spot )\bbefore the deadline\b/i, fits: (s) => any('postseason', 'winter')(s.phase),
    why: 'the trade deadline has passed' },
  // r357 §122.258 the club goes by bus; it flies only a long leg (GameDay legIn / legOut 'flight')
  { id: 'flight-by-bus', re: /\b(we|we'll|we're|we'd|the club|the team|the players|everyone) (fly|flies|flying|fly out|land)\b|\bour (charter )?flights?\b|\bthe flight\b|\bcharter flights?\b|\bairports?\b|\bplanes?\b|\bin the air\b|\bmorning flight\b|\bflight (out|to)\b|\bfly (out|to)\b|\bwe fly\b/i,
    fits: (s) => s.phase === 'winter' || (s.phase === 'spring' && (!s.next || s.next.phase === 'spring')) || (!!s.next && s.next.legIn?.by !== 'flight' && s.next.legOut?.by !== 'flight'),
    why: 'the club goes by bus here (it flies only a long leg)' },
  { id: 'stand-on-road', re: /\bthis home ?stand\b/i, fits: (s) => !!s.next && s.next.travel !== 'home', why: 'our next game is on the road' },
  { id: 'trip-at-home', re: /\bthis road trip\b/i, fits: (s) => !!s.next && s.next.travel === 'home' && !s.onTrip, why: 'we\'re home' },
]);

/** The rules `text` breaks in situation `sit`. */
export function judge(text, sit) {
  if (!text || !sit) return [];
  const out = [];
  const t = String(text).replace(NOT_THE_DAY, ' ');
  for (const r of RULES) {
    if (!r.fits(sit)) continue;
    const m = t.match(r.re);
    if (m) out.push({ id: r.id, word: m[0], why: r.why });
  }
  return out;
}

/** A short name for a situation (for the report). */
export function sitName(s) {
  if (!s) return '?';
  const n = s.next;
  const game = !s.gameToday ? 'off day' : `${s.night ? 'night' : 'day'} game`;
  const where = n ? `${n.travel}${n.stretch !== 'single' ? `, ${n.stretch} ${n.game}/${n.of}` : ', one-off'}${n.getaway ? ', getaway' : ''}` : 'no game ahead';
  return `${s.phase}${s.phase === 'season' ? ` (day ${Math.round(s.sinceOpening)})` : ''}, ${game}; next: ${where}`;
}
