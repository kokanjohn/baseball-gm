/**
 * engine/Form.js — r360 §122.261 a player's form: the ups and downs of a season, for every player alike (ours, the
 * other clubs', the unsigned). Hidden: it shows only in what the player does (the stats, Impact's 7/15/30-day windows).
 *
 *   formPoints(player, day) → { bat, arm }   rating points added to contact/power (bat) and stuff/control (arm)
 *   formDay(state, atMs)    → day            what formPoints needs to know about a moment (no state inside the sim)
 *
 * Three parts, each a pure function of the save's seed, the player and the day (no draw from any stream, so adding
 * form moves no other roll):
 *   - streaks: a smooth drift, a two- to four-week swell over a one-week ripple, sized by the player's own
 *     volatility (some players are streaky, some steady; the young a little more so);
 *   - the start: a few players come out of camp cold (or hot) and settle by mid-May;
 *   - the finish: past thirty, a September fade grows more likely and deeper with age.
 * The drift is centred on zero and the starts come both ways, so the league's level stays where the ratings put it.
 * PURE: no StateManager.
 */
import { FORM } from '../data/constants.js';
import { computeAge, baseballYear } from './PlayerFactory.js';
import { ballDate } from './BallDate.js';
import { diceSeed } from './Dice.js';

const DAY = 86_400_000;

// A number in [0, 1) from a string (cyrb53-style): the same key, the same number.
function _h(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0) * 4294967296 + (h1 >>> 0)) / 2 ** 64;
}
const _u = (...k) => _h(k.join('|'));          // [0, 1)
const _s = (...k) => 2 * _u(...k) - 1;         // [-1, 1)

// Smooth noise: knots every `span` days, eased between them. In [-1, 1].
function _wave(seed, id, part, dayN, span) {
  const k = Math.floor(dayN / span), t = (dayN - k * span) / span, e = t * t * (3 - 2 * t);
  const a = _s(seed, id, part, k), b = _s(seed, id, part, k + 1);
  return a + (b - a) * e;
}

/**
 * The moment's facts that form needs, read once per game (the sim has no state).
 * → { seed, dayN, year, month, date } (month 0-based, the baseball calendar's)
 */
export function formDay(state, atMs) {
  if (!atMs) return null;
  const d = ballDate(state, atMs);
  return { seed: diceSeed(state), dayN: Math.floor(atMs / DAY), year: baseballYear(state), month: d.getMonth(), date: d.getDate() };
}

/** How streaky this player is: FORM.volMin..volMax points, a little more for the young. */
export function volatility(seed, p, age) {
  const base = FORM.volMin + (FORM.volMax - FORM.volMin) * _u(seed, p.id, 'vol');
  return base * (age <= 24 ? 1.15 : age >= 33 ? 0.9 : 1);
}

/** The season's start: a cold (−) or hot (+) April for a few players, gone by mid-May. Points, by year. */
function _start(seed, p, day) {
  const r = _u(seed, p.id, 'start', day.year);
  const sign = r < FORM.slowStart ? -1 : r > 1 - FORM.fastStart ? 1 : 0;
  if (!sign) return 0;
  // full through April 20, easing to nothing by May 15 (the baseball calendar)
  const doy = day.month === 3 ? day.date : day.month === 4 ? 30 + day.date : day.month < 3 ? 0 : 99;
  const w = doy <= 20 ? 1 : doy >= 45 ? 0 : 1 - (doy - 20) / 25;
  const size = FORM.startMin + (FORM.startMax - FORM.startMin) * _u(seed, p.id, 'startsize', day.year);
  return sign * size * w;
}

/** The season's finish: past thirty, a fade from late August, likelier and deeper with age. Points (≤ 0). */
function _finish(seed, p, day, age) {
  if (age < FORM.fadeAge) return 0;
  const over = age - FORM.fadeAge + 1;
  if (_u(seed, p.id, 'fade', day.year) >= Math.min(0.85, FORM.fadeChance * over)) return 0;
  // grows from August 20 to the end of September (the postseason keeps the end's level)
  const since = day.month === 7 ? day.date - 20 : day.month >= 8 ? 11 + (day.month === 8 ? day.date : 30) : -1;
  if (since <= 0) return 0;
  const deep = Math.min(FORM.fadeMax, FORM.fadePerYear * over);
  return -deep * Math.min(1, since / 41);
}

/**
 * The player's form on a day, in rating points: { bat, arm }. Spring: the streaks only (camp has no start or finish).
 */
export function formPoints(p, day, { isSpring = false } = {}) {
  if (!p?.id || !day) return { bat: 0, arm: 0 };
  const age = computeAge(p.dob, day.year);
  const v = volatility(day.seed, p, age);
  const drift = 0.65 * _wave(day.seed, p.id, 'swell', day.dayN, FORM.swellDays)
              + 0.35 * _wave(day.seed, p.id, 'ripple', day.dayN, FORM.rippleDays);
  let pts = v * drift;
  if (!isSpring) pts += _start(day.seed, p, day) + _finish(day.seed, p, day, age);
  pts = Math.max(-FORM.cap, Math.min(FORM.cap, pts));
  return { bat: pts, arm: pts };
}
