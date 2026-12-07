/**
 * engine/City.js
 * r299 §122.187 The city (the design: §122.186): a lasting relationship with the mayor's office, the council, the
 * Chamber of Commerce, the police, transit, the visitors bureau and the schools, built on memory (Memory.js).
 *
 *   cityCandidate(state, context, atMs, log)   the season's city message now, if one is due (the day plan draws it,
 *                                              AroundGame's `city` kind): the situation that fits, its party, its facts
 *   cityWinterCandidate(state, atMs, log)      a winter one (WinterStory's quiet days): two or three a month
 *   cityTerms(state, atMs)                     the lasting effects, following the standing: { nightFill, policeK }
 *     - transit warm: night home crowds +3% (sour −2%, cool −1%): the late trains run, or don't
 *     - police cool: overtime on each home game $3K (sour $6K)
 *   cityPace(state)                            Normal about one a week; Hardcore about two (the user's choice)
 *
 * Each message (data/cards-city.js) names its party; the answer is remembered there. The person in office is named
 * (`{person}`: Memory.personOf), and changes with an election or a retirement.
 * PURE: no StateManager.
 */
import { PHASE, CITY, AROUND } from '../data/constants.js';
import { standingOf, partyName, personOf } from './Memory.js';
import { paceOf } from './DayPlan.js';
import { dice, diceSeed } from './Dice.js';
import { ballDate } from './BallDate.js';   // r300 the baseball calendar's months and weekdays (not the real clock's)

const DAY = 86_400_000;
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];   // r345 §122.246 a game by its date, never a weekday
const _dateOf = (st, ms) => { const d = ballDate(st, ms); return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kFmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M` : `$${k}K`);

/** How often: { budget (spring/season/stretch), gapDays, winterGapDays } for the mode. */
export function cityPace(state) {
  const k = paceOf(state);   // r322 §122.221 the one pace for the mode (2 in Hardcore: the same numbers as before)
  const b = CITY.budget;
  return {
    budget: k === 1 ? b : { spring: b.spring * k, season: b.season * k, stretch: b.stretch * k },
    gapDays: CITY.gapDays / k,
    winterGapDays: CITY.winterGapDays / k,
  };
}

/** The lasting effects, from the standing. */
export function cityTerms(state, atMs) {
  const transit = standingOf(state, 'transit', atMs).standing;
  const police = standingOf(state, 'police', atMs).standing;
  return {
    nightFill: CITY.nightFill[transit] || 0,
    policeK: CITY.policeK[police] || 0,
  };
}

// (by the calendar: the same whether a delivery runs a few seconds sooner or later, AroundGame.daysApart)
const daysApart = (a, b) => { const x = new Date(a); x.setHours(0, 0, 0, 0); const y = new Date(b); y.setHours(0, 0, 0, 0); return Math.round((y - x) / DAY); };
const since = (log, k, days, atMs) => log.done[k] == null || daysApart(log.done[k], atMs) >= days;

/** The facts every city message carries: its party's name, the person in office, a cost from the range. */
function facts(state, party, key, range, extra = {}) {
  const name = partyName(state, party);
  const person = personOf(state, party);
  const r = dice(diceSeed(state), 'city', key);
  const k = range ? Math.max(5, Math.round((range[0] + r() * (range[1] - range[0])) / 5) * 5) : 0;
  return {
    values: { party_name: name, party_name_cap: cap(name), person: person?.name || cap(name), person_last: person?.last || '', ...(range ? { city_cost: kFmt(k) } : {}), ...extra },
    amountsK: range ? { city_cost: k } : {},
  };
}

/** The game's words: "the March 16 game against the Hartford Mariners" (r345: by its date). */
const gameDay = (state, g) => `the ${_dateOf(state, g.gameTime)} game against the ${g.opponent || 'visitors'}`;

/**
 * The season's situations, most timely first: [{ id, party, key, gap }]. `gap`: days before the same situation again.
 */
function seasonSituations(state, context, atMs) {
  const g = context?.nextGame;
  if (!g || g.isPlayoff) return [];
  const sched = state.schedule || [];
  const i = sched.indexOf(g);
  const season = state.seasonNum || 1;
  const b = ballDate(state, g.gameTime), dow = b.getDay(), month = b.getMonth(), date = b.getDate();
  const hour = new Date(g.gameTime).getHours();
  const out = [];
  const spring = state.phase === PHASE.SPRING_TRAINING;
  const homes = sched.filter(x => x._committed && x.isHome && !x.isSpring && !x.isPlayoff && x.attendance);
  const capacity = state.userTeam?.finances?.market?.capacity || 0;
  const prev = i > 0 ? sched[i - 1] : null;
  const opener = !prev || prev.opponentId !== g.opponentId || !!prev.isHome !== !!g.isHome;
  if (g.isHome && !spring) {
    // r303 §122.195 the mayor's first pitch: the second homestand's first game, never Opening Day (the user's choice)
    const reg = sched.filter(x => !x.isSpring && !x.isPlayoff);
    const stands = reg.filter((x, k) => x.isHome && !(k > 0 && reg[k - 1].isHome));
    if (stands[1] === g) out.push({ id: 'city_first_pitch', party: 'city', key: `city:pitch:${season}`, gap: 365 });
    if ((month === 6 && date <= 6) || (month === 5 && date >= 28)) out.push({ id: 'city_celebration', party: 'city', key: `city:celebrate:${season}`, gap: 365 });
    const sellouts = homes.slice(-4).filter(x => x.sellout).length;
    if (dow === 6 || dow === 0 || dow === 5 || sellouts >= 2) out.push({ id: 'city_police_crowd', party: 'police', key: 'city:police', gap: 20 });
    if (hour >= 18) out.push({ id: 'city_late_trains', party: 'transit', key: 'city:trains', gap: 30 });
    if (opener && (dow === 5 || dow === 6)) out.push({ id: 'city_street_closure', party: 'council', key: 'city:street', gap: 30 });
    const last3 = homes.slice(-3);
    if (capacity && last3.length === 3 && last3.reduce((a, x) => a + x.attendance, 0) / 3 >= capacity * 0.85
        && atMs - (last3[2].endedAt || 0) < 2 * DAY) out.push({ id: 'city_parking', party: 'council', key: 'city:parking', gap: 30 });
    const next8 = sched.slice(i, i + 8);
    if (opener && next8.length === 8 && next8.filter(x => x.isHome).length >= 6) out.push({ id: 'city_visitors_push', party: 'visitors', key: 'city:visitors', gap: 30 });
  }
  if (!spring && dow >= 1 && dow <= 4) out.push({ id: 'city_chamber_lunch', party: 'chamber', key: 'city:chamber', gap: 35 });
  // r303 §122.195 in a losing year with soft crowds, the seats are the schools' ask for the upper deck (mon_soft_community)
  const recent = homes.slice(-AROUND.crowdGames), ut = state.userTeam || {};
  const soft = capacity && recent.length === AROUND.crowdGames && recent.reduce((a, x) => a + x.attendance, 0) / recent.length <= capacity * AROUND.softFill
    && (ut.wins || 0) < (ut.losses || 0);
  if (!spring) out.push(soft ? { id: 'city_council_seats', party: 'schools', key: 'city:seats', gap: 35, angle: 'soft' }
                             : { id: 'city_council_seats', party: 'council', key: 'city:seats', gap: 35 });
  // the schools: the reading program in April to June; a career day in March and September (x5, merged in)
  if (month >= 3 && month <= 5) out.push({ id: 'city_reading', party: 'schools', key: 'city:reading', gap: 45 });
  else if (month === 2 || month === 8) out.push({ id: 'city_reading', party: 'schools', key: 'city:reading', gap: 45, angle: 'career' });
  return out;
}

/** For the checks: the season's situations for a next game (r303). */
export const citySituations = (state, context, atMs) => seasonSituations(state, context, atMs);

/** The season's city message now, if one is due. */
export function cityCandidate(state, context, atMs, log) {
  const pace = cityPace(state);
  if (!since(log, 'city', pace.gapDays, atMs)) return null;
  const fits = seasonSituations(state, context, atMs).filter(x => since(log, x.key, x.gap, atMs));
  if (!fits.length) return null;
  // the timely ones (the first pitch, the celebration) first; otherwise the day's dice among the rest
  const timely = fits.find(x => x.gap >= 365);
  const r = dice(diceSeed(state), 'city-pick', String(context?.nextGame?.gameTime || atMs));
  const sit = timely || fits[Math.floor(r() * fits.length)];
  const g = context.nextGame;
  const range = CITY.cost[sit.id] || null;
  return { id: sit.id, kind: 'city', key: sit.key, also: ['city'], rank: 1.5, party: sit.party, angle: sit.angle || null,
           facts: facts(state, sit.party, `${sit.key}:${g.gameTime}`, range, { game_day: gameDay(state, g), game_day_cap: (w => w[0].toUpperCase() + w.slice(1))(gameDay(state, g)), opp_club: `the ${g.opponent || 'visitors'}` }), preset: null };
}

/** A winter one (a quiet winter day): two or three a month. */
export function cityWinterCandidate(state, atMs, log) {
  const pace = cityPace(state);
  if (!since(log, 'cityWinter', pace.winterGapDays, atMs)) return null;
  // (the winter is a short span of real days with no baseball date: each of the winter's asks once a winter, in any order)
  const fits = [
    { id: 'city_budget_hearing', party: 'council', key: 'city:budget', gap: 120 },
    { id: 'city_holiday_drive', party: 'city', key: 'city:holiday', gap: 120 },
    { id: 'city_season_planning', party: 'police', key: 'city:planning', gap: 120 },
    { id: 'city_chamber_dinner', party: 'chamber', key: 'city:dinner', gap: 120 },
    { id: 'city_transit_winter', party: 'transit', key: 'city:transitWinter', gap: 120 },
    { id: 'city_council_seats', party: 'council', key: 'city:seatsWinter', gap: 45 },
  ];
  const open = fits.filter(x => since(log, x.key, x.gap, atMs));
  if (!open.length) return null;
  const sit = open[Math.floor(dice(diceSeed(state), 'city-winter', String(atMs))() * open.length)];
  return { id: sit.id, kind: 'city', key: sit.key, also: ['cityWinter'], rank: 1.5, party: sit.party, winter: true,
           facts: facts(state, sit.party, `${sit.key}:${atMs}`, CITY.cost[sit.id] || null), preset: null };
}
