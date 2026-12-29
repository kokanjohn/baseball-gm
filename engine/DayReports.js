/**
 * engine/DayReports.js
 * r328 §122.228 The day reports (the user's choice in the notices audit): the Head Groundskeeper's field report before
 * every home game, and the Travel Coordinator's report on road game days. The weather's play-by-play, which used to
 * come as notices with nothing to decide, becomes the report's lines, in the same message as the day goes on
 * (DayReportCards). Each report is a decision: Thank You (it warms the sender), or a second option suited to the day.
 *
 *   reportKey(state, g)            one report a day per side: `wx:report:<season>:<date>` at home, `tc:report:…` away
 *   reportAt(state, g)             when it comes: DAY_REPORT's lead before first pitch, later the day after our night
 *                                  game or a doubleheader, now and then (at home) past the 2-hour mark; never before
 *                                  that morning's `earliest`. Its own dice: the look-ahead and the clock agree.
 *   firstOfDay(state, g)           the day's first game of ours (a doubleheader's second game shares its report)
 *   reportOption(state, g, facts)  the second option: a real situation first (rain likely: two more hands on the tarp;
 *                                  the park rented out the day before: work on the infield; on the road, weather on a
 *                                  getaway day: the morning flight), else one suited to the day (the crew's lunch,
 *                                  walking the field; breakfast at the hotel, the per diem once a series, a late
 *                                  checkout on getaway day; r356 a spring road day trip: breakfast before the bus,
 *                                  food for the ride back), not the same as last time.
 *                                  → { key, label, costK, line } (`line`: the sender's offer, in the report)
 *   isLate(state, card, nowMs)     a home report still on its way past the 2-hour mark (Compose: "Where's the field
 *                                  report?")
 *
 * The groundskeeper's line (§122.228, approved): the crew's own calls (the tarp, batting practice in the rain, a drag of
 * the infield) are reported, not asked; the GM decides money, who uses the field, the start, and lasting changes.
 *
 * PURE: no StateManager.
 */
import { DAY_REPORT as R, TRAVEL } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';
import { gameDay, stretchWords, dayTimeline } from './GameDay.js';   // r356 §122.257 the day's shape

const H = 3_600_000, DAY = 86_400_000;
const k = (n) => `$${n}K`;
const rand = (state, ...key) => dice(diceSeed(state), 'day-report', ...key)();
const between = (r, [lo, hi]) => lo + r * (hi - lo);

const ours = (state) => (state.schedule || []).filter(x => x && Number.isFinite(x.gameTime) && !x.cancelled);

export function reportKey(state, g) {
  return `${g.isHome ? 'wx' : 'tc'}:report:${state.seasonNum || 1}:${g.date || new Date(g.gameTime).toDateString()}`;
}

export function firstOfDay(state, g) {
  return ours(state).filter(x => x.date === g.date && !!x.isHome === !!g.isHome).sort((a, b) => a.gameTime - b.gameTime)[0] || g;
}

/** Our game before this one (any side), for the crew's long night. */
function prevGame(state, g) {
  return ours(state).filter(x => x.gameTime < g.gameTime).sort((a, b) => b.gameTime - a.gameTime)[0] || null;
}

export function reportAt(state, g) {
  const V = g.isHome ? R.home : R.road, T = g.gameTime, key = reportKey(state, g);
  const prev = prevGame(state, g);
  const night = prev && T - prev.gameTime < 20 * H && new Date(prev.gameTime).getHours() >= 17;
  const dh = prev && ours(state).filter(x => x.date === prev.date).length > 1 && T - prev.gameTime < 30 * H;
  let lead = between(rand(state, key, 'lead'), night || dh ? V.leadLate : V.lead);
  if (V.lateChance && rand(state, key, 'late') < V.lateChance) lead = between(rand(state, key, 'overdue'), V.leadOverdue);   // (r336 §122.237 on the road too)
  const morning = new Date(T); morning.setHours(Math.floor(V.earliest), Math.round((V.earliest % 1) * 60), 0, 0);
  let at = Math.max(T - lead * H, Math.min(morning.getTime(), T - 30 * 60_000));
  // r439 §122.339 a road report lands before we leave (the day's clock): never after the bus, and when the bus goes before
  // the morning's earliest hour, the evening before ("tomorrow we leave at ...")
  const dep = !g.isHome ? dayTimeline(state, g)?.departAt : null;
  if (Number.isFinite(dep)) {
    const latest = dep - TRAVEL.noticeH * H;
    if (at > latest) at = latest;
    if (at < morning.getTime()) {
      const d0 = new Date(dep); d0.setHours(0, 0, 0, 0);
      let eve = d0.getTime() - DAY + between(rand(state, key, 'eve'), [18.5, 21]) * H;
      if (prev) eve = Math.max(eve, prev.gameTime + 2.5 * H);
      at = eve < d0.getTime() - 2 * H ? eve : Math.max(at, morning.getTime());   // (no evening to send it: the morning, as late as it is)
    }
  }
  return Math.round(at / 60_000) * 60_000;
}

export function isLate(state, card, nowMs) {
  const d = card?._dayReport, V = d?.home ? R.home : R.road;   // r336 §122.237 the Travel Coordinator's can be late too
  return !!(d && V.lateMark && !d.update && !d.asked && card.deliverAtMs > nowMs && nowMs >= d.gameTime - V.lateMark * H && nowMs < d.gameTime);
}

/** Tomorrow's game is in another city (a getaway day). r356 §122.257 GameDay says it (never in spring). */
const getaway = (state, g) => !!gameDay(state, g)?.getaway;

/** A pick from versions, by the report's own dice (`n` its slot). */
const pick = (state, key, n, xs) => xs[Math.floor(rand(state, key, 'say', n) * xs.length) % xs.length];

/**
 * facts: { chance (the game's rain chance, %), lastKey (the option offered last time), atMs, getawayAsked (the
 *          getaway card already came for this game), update (a word after the report: the moment's own) }
 */
export function reportOption(state, g, facts = {}) {
  const key = reportKey(state, g) + (facts.update ? `:${facts.atMs}` : '');
  // r439 §122.339 an option tied to a moment (breakfast, the crew's lunch, the late checkout) is offered only while that
  // moment is still ahead by the notice it takes; the rest of the day's options stand in
  const tl = dayTimeline(state, g);
  const ahead = (ms) => !Number.isFinite(facts.atMs) || !Number.isFinite(ms) || ms - facts.atMs >= TRAVEL.optionNoticeMin * 60_000;
  const hasTime = (o) => !o.by || o.by.every(ahead);
  const meal = (h) => tl?.at ? tl.at(h) : NaN;
  const u = state.userTeam || {};
  const chance = facts.chance ?? 0;
  const before = Number.isFinite(g?.gameTime) && facts.atMs < g.gameTime && !g._committed && !g.cancelled;
  if (g?.isHome) {
    if (before && chance >= R.handsChance && !state.fieldPrep?.[g.gameTime] && !g.wxExtraHands) {
      return { key: 'hands', costK: R.handsK,
        label: pick(state, key, 'hl', [`Two More Hands on the Tarp (${k(R.handsK)})`, `Add Two to the Tarp Crew (${k(R.handsK)})`, `Bring In Two More Hands (${k(R.handsK)})`]),
        line: pick(state, key, 'h', [`If you want them, two more hands on the tarp today are ${k(R.handsK)}: we'd get it on faster and off sooner.`,
          `For ${k(R.handsK)} I can add two people to the tarp crew today. If it rains, we're covered and uncovered quicker.`,
          `Two more hands on the tarp would run ${k(R.handsK)} and cut the time it takes us on and off the field.`]) };
    }
    if (before && u.fieldWear?.gameTime === g.gameTime) {
      return { key: 'infield', costK: R.infieldK,
        label: pick(state, key, 'il', [`Extra Work on the Infield (${k(R.infieldK)})`, `Firm Up the Infield (${k(R.infieldK)})`]),
        line: pick(state, key, 'i', [`The infield is still soft from the rental. ${k(R.infieldK)} in extra hours today would firm it up before first pitch.`,
          `The rental left the infield soft. With ${k(R.infieldK)} of extra work today we can have it playing true again.`]) };
    }
    const day = [
      { key: 'lunch', costK: R.lunchK, by: [meal(TRAVEL.lunchEnd)],
        label: pick(state, key, 'll', [`Lunch for the Crew (${k(R.lunchK)})`, `Buy the Crew Lunch (${k(R.lunchK)})`, `Feed the Crew Today (${k(R.lunchK)})`]), line: null },
      { key: 'walk', costK: 0,
        label: pick(state, key, 'wl', ['Walk the Field With Them', 'Take a Look at the Field Myself', 'Walk the Infield Before the Game']),
        line: pick(state, key, 'w', [`If you have time before the game, walk the field with me. What we catch early makes the next extra crew cheaper.`,
          `Come walk the field with me sometime today if you can. Whatever we spot now saves us money the next time it rains.`,
          null]) },
    ];
    return _rotate(state, key, day.filter(hasTime), facts.lastKey);
  }
  if (before && chance >= R.handsChance && getaway(state, g) && !facts.getawayAsked) {
    const costK = Math.round(between(rand(state, key, 'flight'), R.flightK));
    // r357 §122.258 the leg out: by bus (most), or a long leg's flight
    if (gameDay(state, g)?.legOut?.by === 'flight') return { key: 'flight', costK,
      label: pick(state, key, 'fl', [`Fly Out in the Morning (${k(costK)})`, `A Hotel Night, Morning Flight (${k(costK)})`]),
      line: pick(state, key, 'f', [`With the rain, we could be flying out at 2 or 3 in the morning. Another hotel night and a morning flight would be ${k(costK)}.`,
        `If the rain holds this one up, we'd land in the middle of the night. A hotel night and a morning flight instead: ${k(costK)}.`]) };
    return { key: 'flight', costK,
      label: pick(state, key, 'fl', [`Leave in the Morning (${k(costK)})`, `A Hotel Night, Morning Bus (${k(costK)})`]),
      line: pick(state, key, 'f', [`With the rain, the bus could be leaving at 2 or 3 in the morning. Another hotel night and the road after breakfast would be ${k(costK)}.`,
        `If the rain holds this one up, we'd pull in somewhere around dawn. A hotel night and a morning bus instead: ${k(costK)}.`]) };
  }
  // r356 §122.257 a spring road game is a bus day trip from our complex: no hotel, no series, no per diem for a stay
  const gd = gameDay(state, g);
  if (gd?.travel === 'daytrip') {
    const spring = [
      { key: 'breakfast', costK: R.breakfastK, by: [meal(TRAVEL.breakfastEnd), tl?.departAt],
        label: pick(state, key, 'sbl', [`Breakfast Before the Bus (${k(R.breakfastK)})`, `Cover Breakfast at the Complex (${k(R.breakfastK)})`]), line: null },
      { key: 'busmeal', costK: R.busMealK,
        label: pick(state, key, 'bml', [`Food for the Ride Back (${k(R.busMealK)})`, `A Real Spread on the Bus (${k(R.busMealK)})`]),
        line: pick(state, key, 'bm', [`It's a long ride back after the game. ${k(R.busMealK)} would put a real meal on the bus instead of sandwiches.`,
          `For ${k(R.busMealK)} the players get a proper meal for the ride home, not a cooler of sandwiches.`, null]) },
    ];
    return _rotate(state, key, spring.filter(hasTime), facts.lastKey);
  }
  const sw = stretchWords(gd);
  const day = [
    { key: 'breakfast', costK: R.breakfastK, by: [meal(TRAVEL.breakfastEnd)],
      label: pick(state, key, 'bl', [`Breakfast at the Hotel (${k(R.breakfastK)})`, `Cover the Team Breakfast (${k(R.breakfastK)})`]), line: null },
    // (the per diem is for a stay: a series or a round, never a lone game)
    ...(gd?.stretch !== 'single' ? [{ key: 'perdiem', costK: R.perDiemK,
      label: pick(state, key, 'pl', [`Raise the Per Diem ${sw.this.replace(/^this/, 'This').replace(/ (\w)/, (m, c) => ' ' + c.toUpperCase())} (${k(R.perDiemK)})`, `A Bigger Per Diem Here (${k(R.perDiemK)})`]),
      line: pick(state, key, 'p', [`This is a pricey city. A bigger per diem ${sw.for} would be ${k(R.perDiemK)}, and the players notice.`,
        `Meals here cost more than most stops. ${k(R.perDiemK)} would raise the per diem ${sw.for}.`, null]) }] : []),
    ...(getaway(state, g) ? [{ key: 'checkout', costK: R.checkoutK, by: [meal(TRAVEL.checkoutBy)],
      label: pick(state, key, 'cl', [`Late Checkout for the Players (${k(R.checkoutK)})`, `Keep the Rooms Until the Bus (${k(R.checkoutK)})`]),
      line: pick(state, key, 'c', [`We leave town after the game. A late checkout keeps the players' rooms until the bus, for ${k(R.checkoutK)}.`,
        `It's getaway day. For ${k(R.checkoutK)} the hotel holds our rooms until the bus leaves, instead of everyone in the lobby by noon.`]) }] : []),
  ].filter(o => !(o.key === 'perdiem' && facts.perDiemOffered) && hasTime(o));   // (once a series or a round)
  return _rotate(state, key, day, facts.lastKey);
}

/** One of the day's options, by the dice, not the one offered last time. */
function _rotate(state, key, list, lastKey) {
  if (!list.length) return null;   // (nothing fits the moment: the report is a thank-you)
  const fresh = list.filter(o => o.key !== lastKey);
  const pool = fresh.length ? fresh : list;
  return pool[Math.floor(rand(state, key, 'opt') * pool.length) % pool.length];
}
