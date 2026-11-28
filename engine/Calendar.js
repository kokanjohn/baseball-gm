/**
 * engine/Calendar.js
 * r300 §122.189 The calendar and events (the design: §122.188): what happens at the ballpark besides our games.
 *
 *   layoutSeason(state)          the season's events, from the save's dice and the season's schedule: four yearly
 *                                ones (the save keeps four, the county fair always one; the same week each year), four
 *                                new ones (none of last season's), two once-only ones (each once in the save). An event
 *                                on the field never shares a day with a home game; one in the lot or on the plaza may
 *                                (the parking). Two events never share a day. [{ id, def, start, days, … }]
 *   stepPlan(state, ev)          the story's messages and when: first contact weeks ahead (big 8, small 4), then, once
 *                                the club says yes, the terms, the parking, the field, security, a sponsor, the eve
 *                                (big events 6–8 messages, small 2–3), the weather on each day, and how it went
 *   answerOf(state, ev, step)    the GM's answer to a step ('yes' | 'no' | null), from the history (Memory reads the same way)
 *   dayVerdict(state, ev, day)   the weather on an event's day, read at 7 AM from the forecast the GM can see:
 *                                { chance, off } — off when the chance reaches the event's own line (`wx`)
 *   reschedule(state, ev, from)  a single-day event called off: the next open day (no other event; on the field, no
 *                                home game) within two weeks, and the nearer game day the organizer may ask for instead
 *   outcome(state, ev)           how it went: the club's take, the words, trouble or not (the answers and the weather)
 *   calendarTerms(state, atMs)   the lasting effect: a home game's crowd with an event in the lot (or on the plaza)
 *                                that day: down 6%, or 1.5% with the shuttles
 *   hosted(state)                what the Schedule shows: the events the club agreed to, with their dates as they stand
 *
 * State (written by engine/cards/EventCards.js): s.calendar = { season, events: [{ id, defId, start, days, moved?,
 * lost?: [day], cancelled?, done? }] }. PURE: no StateManager.
 */
import { EVENTS, PLACE_WORDS } from '../data/cards-events.js';
import { PARTIES } from '../data/parties.js';
import { CALENDAR, PHASE } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';
import { partyName } from './Memory.js';
import { withHistory } from './MessageHistory.js';
import { weatherContext } from './WeatherClimate.js';
import { forecastForGame } from './GameWeather.js';
import { ballDate, realDay } from './BallDate.js';   // (the baseball calendar's months and weekends)

const DAY = 86_400_000, HOUR = 3_600_000;
export const EVENT_DEFS = Object.freeze(Object.fromEntries(EVENTS.map(e => [e.id, e])));
const day0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kFmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M` : `$${k}K`);
const shuffle = (arr, rand) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "Saturday, July 12" (the baseball calendar's date, as the schedule shows it). */
export const dayWords = (state, ms) => { const d = ballDate(state, ms); return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`; };
/** "the weekend of July 11" / "Saturday, July 12" / "July 11–13". */
function whenWords(state, start, days) {
  const d = ballDate(state, start);
  if (days === 1) return dayWords(state, start);
  if (d.getDay() === 5 || d.getDay() === 6) return `the weekend of ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  const e = ballDate(state, addDays(start, days - 1));
  return `${MONTHS[d.getMonth()]} ${d.getDate()}–${e.getMonth() === d.getMonth() ? e.getDate() : `${MONTHS[e.getMonth()]} ${e.getDate()}`}`;
}

// ── The layout ──────────────────────────────────────────────────────────────

/** The days our park has a home game, and the season's year and span. */
function seasonFrame(state) {
  const sched = (state.schedule || []).filter(g => Number.isFinite(g.gameTime) && !g.cancelled);
  const reg = sched.filter(g => !g.isSpring && !g.isPlayoff);
  if (!reg.length) return null;
  const homeDays = new Set(sched.filter(g => g.isHome && !g.isSpring).map(g => day0(g.gameTime)));
  const first = Math.min(...sched.map(g => g.gameTime)), last = Math.max(...reg.map(g => g.gameTime));
  return { homeDays, year: ballDate(state, reg[0].gameTime).getFullYear(), first: day0(first), last: day0(last), openDay: day0(Math.min(...reg.map(g => g.gameTime))) };
}

/** The save's four yearly events (the fair always), the same every season. */
export function yearlyOf(state) {
  const pool = EVENTS.filter(e => e.kind === 'yearly' && e.id !== 'county_fair');
  return ['county_fair', ...shuffle(pool, dice(diceSeed(state), 'cal-yearly')).slice(0, CALENDAR.yearly - 1).map(e => e.id)];
}

/** A season's new events: four, none of last season's. */
export function newOf(state, season) {
  const pool = EVENTS.filter(e => e.kind === 'new').map(e => e.id);
  let last = [];
  for (let y = 1; y <= season; y++) {
    const pick = shuffle(pool.filter(id => !last.includes(id)), dice(diceSeed(state), 'cal-new', y)).slice(0, CALENDAR.fresh);
    if (y === season) return pick;
    last = pick;
  }
  return [];
}

/** A season's once-only events: the save's order, two a season, until they're gone. */
export function onceOf(state, season) {
  const order = shuffle(EVENTS.filter(e => e.kind === 'once').map(e => e.id), dice(diceSeed(state), 'cal-once'));
  return order.slice((season - 1) * CALENDAR.once, season * CALENDAR.once);
}

/** Can an event run from `start` for its days? (no other event; on the field, no home game) */
function fits(def, start, frame, taken) {
  for (let i = 0; i < def.days; i++) {
    const d = day0(addDays(start, i));
    if (taken.has(d)) return false;
    if (def.place === 'field' && frame.homeDays.has(d)) return false;
    if (d < frame.openDay || d > frame.last) return false;
  }
  return true;
}

/** The day to try first, by the event's kind: its week each year, or a day the season's dice draw. */
function target(state, def, frame, rand) {
  if (def.kind === 'yearly' || Number.isFinite(def.month)) return realDay(state, frame.year, def.month ?? 6, 1 + ((def.week || 2) - 1) * 7);
  return realDay(state, frame.year, 3 + Math.floor(rand() * 6), 1 + Math.floor(rand() * 26));   // April to September
}

/** Move a day to the weekday the event wants (a Friday or Saturday for a weekend; a Sunday). */
function onItsDay(state, def, ms) {
  const d = ballDate(state, ms);
  const want = def.sunday ? 0 : def.weekend ? (def.days >= 3 ? 5 : 6) : null;
  if (want == null) return ms;
  return addDays(ms, (want - d.getDay() + 7) % 7);
}

let _memo = { key: null, events: null };
/** The season's events, laid out. */
export function layoutSeason(state) {
  const season = state?.seasonNum || 1;
  const frame = seasonFrame(state);
  if (!frame) return [];
  const key = `${diceSeed(state)}|${season}|${frame.year}|${frame.homeDays.size}|${frame.first}`;
  if (_memo.key === key) return _memo.events;
  const taken = new Set();
  const out = [];
  const ids = [...yearlyOf(state).map(id => ['yearly', id]), ...onceOf(state, season).map(id => ['once', id]), ...newOf(state, season).map(id => ['new', id])];
  for (const [, id] of ids) {
    const def = EVENT_DEFS[id];
    const rand = dice(diceSeed(state), 'cal-date', season, id);
    const t0 = onItsDay(state, def, target(state, def, frame, rand));
    // the nearest week (a weekend event) or day that fits, within five weeks either side
    const stepDays = def.weekend || def.sunday ? 7 : 1;
    let start = null;
    for (let k = 0; k <= 35 && start == null; k += stepDays) {
      for (const s of k === 0 ? [t0] : [addDays(t0, k), addDays(t0, -k)]) if (start == null && fits(def, s, frame, taken)) start = s;
    }
    if (start == null) continue;   // (no day fits this season)
    for (let i = 0; i < def.days; i++) taken.add(day0(addDays(start, i)));
    out.push({ id: `${season}:${id}`, defId: id, start, days: def.days });
  }
  out.sort((a, b) => a.start - b.start);
  _memo = { key, events: out };
  return out;
}

// ── The story ───────────────────────────────────────────────────────────────

/** The GM's answer to an event's step: 'yes' | 'no' | null (unanswered). The staff's (Important only) count here. */
export function answerOf(state, ev, step) {
  const all = withHistory(state).filter(c => c?._eventId === ev.id && c._eventStep === step);
  const c = all[all.length - 1];
  if (!c || !c.resolved) return null;
  const a = c.choice === 'auto' || c.choice === 'expired' || c.choice === 'skip' ? (c.autoChoice || c._raw?.autoResolve || 'no') : c.choice;
  return a === 'no' ? 'no' : 'yes';
}

/** Was a step's message made? */
export const stepMade = (state, ev, step) => withHistory(state).some(c => c?._eventId === ev.id && c._eventStep === step)
  || (state.scheduledCards || []).some(c => c?._eventId === ev.id && c._eventStep === step);

/** The event's days as they stand (moved by the weather, or not). */
export const startOf = (ev) => ev.moved?.to ?? ev.start;
export const eventDays = (ev) => Array.from({ length: ev.days }, (_, i) => day0(addDays(startOf(ev), i)));

/** Our home games on an event's days. */
function clashes(state, ev) {
  const days = new Set(eventDays(ev));
  return (state.schedule || []).filter(g => g.isHome && !g.cancelled && !g.isSpring && Number.isFinite(g.gameTime) && days.has(day0(g.gameTime)));
}

/** A sponsor for a tie-in: the save's dice among the sponsors. */
const SPONSORS = ['presenting_sponsor', 'beverage', 'brewery', 'bank', 'restaurants'];

/**
 * The facts every step carries: { values, amountsK }.
 */
export function eventFacts(state, ev, extra = {}) {
  const def = EVENT_DEFS[ev.defId];
  const rand = dice(diceSeed(state), 'cal-fee', ev.id);
  const feeK = Math.round((def.feeK[0] + rand() * (def.feeK[1] - def.feeK[0])) / 5) * 5;
  const organizer = def.party ? partyName(state, def.party) : (def.dept === 'Partnerships' ? 'the organizer' : 'the organizers');
  const sponsor = SPONSORS[Math.floor(rand() * SPONSORS.length)];
  const city = state?.userTeam?.city || '';
  const name = def.name.replace('{city}', city);
  const worry = def.worry;
  return {
    values: {
      event: name, event_cap: cap(name), organizer, organizer_cap: cap(organizer), dept: def.dept,
      when: whenWords(state, startOf(ev), ev.days), place_words: PLACE_WORDS[def.place], days_words: ev.days === 1 ? 'one day' : `${WORDS[ev.days]} days`,
      fee: feeK ? kFmt(feeK) : 'nothing but the goodwill', hook: def.hook, worry, worry_lc: worry.charAt(0).toLowerCase() + worry.slice(1),
      sponsor: partyName(state, sponsor), sponsor_cap: cap(partyName(state, sponsor)), ...extra.values,
    },
    amountsK: { fee: feeK, ...extra.amountsK },
    feeK, sponsor,
  };
}

/**
 * The story's steps and when they come: [{ step, dueAt }]. Each after the one before it is answered (the first contact
 * yes); the weather and the end are EventCards'.
 */
export function stepPlan(state, ev) {
  const def = EVENT_DEFS[ev.defId];
  const big = def.size === 'big';
  const start = startOf(ev) + (def.hour || 12) * HOUR;
  const frame = seasonFrame(state);
  const floor = frame ? frame.first + DAY : 0;
  const at = (daysBefore, hour = 10) => { const d = new Date(addDays(day0(start), -daysBefore)); d.setHours(hour, 0, 0, 0); return Math.max(d.getTime(), floor); };
  // the first contact: its lead; one due before the season opens to the club comes in turn, two days apart
  // (the season's early events don't all ask on its first day)
  let askAt = at(big ? CALENDAR.leadBig : CALENDAR.leadSmall);
  if (askAt <= floor + 2 * DAY) {   // (after the first days' welcomes)
    const order = (state.calendar?.events || layoutSeason(state)).map(e => e.id).indexOf(ev.id);
    askAt = day0(floor + 2 * DAY) + Math.max(0, order) * 2 * DAY + 10 * HOUR;
  }
  const out = [{ step: 'ask', dueAt: askAt }];
  if (answerOf(state, ev, 'ask') !== 'yes') return out;
  if (big) out.push({ step: 'terms', dueAt: at(35) });
  if (big) out.push({ step: 'tiein', dueAt: at(18, 14) });
  if (def.place !== 'field' && clashes(state, ev).length) out.push({ step: 'parking', dueAt: at(21, 11) });
  if (big) out.push({ step: 'security', dueAt: at(14, 11) });
  if (def.place === 'field') out.push({ step: 'field', dueAt: at(10, 9) });
  if (big) out.push({ step: 'eve', dueAt: at(1, 11) });
  return out.sort((a, b) => a.dueAt - b.dueAt);
}

/** The weather on an event's day, read at 7 AM from the forecast (the GM's). */
export function dayVerdict(state, ev, day) {
  const def = EVENT_DEFS[ev.defId];
  const startAt = day0(day) + (def.hour || 12) * HOUR;
  const readAt = Math.min(day0(day) + 7 * HOUR, startAt - 2 * HOUR);
  const f = forecastForGame(weatherContext(state), readAt, { gameTime: startAt, venueId: 'user', isHome: true });
  const chance = Math.round(f?.chance ?? 0);
  return { chance, off: chance >= def.wx, readAt, startAt, label: f?.label || '' };
}

/**
 * A single-day event called off on `from`: { to, ask } — `to` the next open day within two weeks (no other event; on
 * the field, no home game); `ask` the nearer home game's day the organizer would rather have (lot or plaza events), or
 * null. Both null: no day left (cancelled).
 */
export function reschedule(state, ev, from, others = []) {
  const def = EVENT_DEFS[ev.defId];
  const taken = new Set(others.filter(o => o.id !== ev.id && !o.cancelled).flatMap(o => eventDays(o)));
  const homeDays = new Set((state.schedule || []).filter(g => g.isHome && !g.cancelled && Number.isFinite(g.gameTime)).map(g => day0(g.gameTime)));
  let to = null, ask = null;
  for (let k = 1; k <= 14 && to == null; k++) {
    const d = day0(addDays(from, k));
    if (taken.has(d)) continue;
    if (homeDays.has(d)) { if (def.place !== 'field' && ask == null) ask = d; continue; }
    to = d;
  }
  if (ask != null && to != null && (to - ask) / DAY < 3) ask = null;   // (the open day is close enough)
  return { to, ask };
}

/** How it went: { takeK, line, trouble, good, atmo, repairK } — from the answers, the weather and the event's dice. */
export function outcome(state, ev) {
  const def = EVENT_DEFS[ev.defId];
  const f = eventFacts(state, ev);
  const rand = dice(diceSeed(state), 'cal-outcome', ev.id);
  const lostShare = (ev.lost?.length || 0) / ev.days;
  const share = def.size === 'big' && answerOf(state, ev, 'terms') === 'no';
  let turnout = 0.75 + rand() * 0.6;                       // 0.75–1.35 of what was planned
  if (def.size === 'big' && answerOf(state, ev, 'eve') === 'no') turnout -= 0.1;
  const trouble = def.size === 'big' && answerOf(state, ev, 'security') === 'no' && rand() < CALENDAR.troubleChance;
  const takeK = Math.max(0, Math.round((share ? f.feeK * turnout * (1 - lostShare) : f.feeK * (1 - 0.5 * lostShare)) / 5) * 5);
  const worn = def.place === 'field' && answerOf(state, ev, 'field') === 'no';
  const repairK = worn ? Math.round(f.feeK * CALENDAR.repairShare / 5) * 5 + 10 : 0;
  const good = !trouble && turnout >= 0.95 && lostShare < 0.5;
  const parts = [];
  parts.push(turnout >= 1.15 ? 'a bigger crowd than anyone planned for' : turnout >= 0.95 ? 'a full crowd' : 'a smaller crowd than hoped');
  if (lostShare) parts.push('a day lost to the rain');
  if (trouble) parts.push('a scuffle near the gates that made the evening news');
  if (worn) parts.push('a field that needs a week of patching');
  if (answerOf(state, ev, 'eve') === 'no') parts.push('a late opening of the gates');
  const line = `${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}.${good ? ` ${f.values.organizer_cap} wants to come back.` : ''}`;
  return { takeK, line, lineCap: cap(line), trouble, good, worn, repairK, atmo: trouble ? -2 : good ? (def.size === 'big' ? 2 : 1) : 0 };
}

/** The lasting effect on a home game's crowd: an event in the lot or on the plaza that day. */
export function calendarTerms(state, atMs) {
  const cal = state?.calendar;
  if (!cal?.events?.length) return { fill: 0 };
  const d = day0(atMs);
  for (const ev of cal.events) {
    const def = EVENT_DEFS[ev.defId];
    if (!def || def.place === 'field' || def.place === 'concourse' || ev.cancelled || answerOf(state, ev, 'ask') !== 'yes') continue;
    if (!eventDays(ev).includes(d) || (ev.lost || []).includes(d)) continue;
    return { fill: answerOf(state, ev, 'parking') === 'yes' ? CALENDAR.parkingShuttle : CALENDAR.parkingHit };
  }
  return { fill: 0 };
}

/** What the Schedule shows: the events agreed to, with their days as they stand. */
export function hosted(state) {
  const cal = state?.calendar;
  if (!cal?.events?.length || cal.season !== (state.seasonNum || 1)) return [];
  return cal.events.filter(ev => answerOf(state, ev, 'ask') === 'yes').map(ev => {
    const def = EVENT_DEFS[ev.defId];
    const f = eventFacts(state, ev);
    return { id: ev.id, name: f.values.event_cap, place: def.place, placeWords: PLACE_WORDS[def.place], start: startOf(ev), days: ev.days, hour: def.hour,
             moved: ev.moved || null, lost: ev.lost || [], cancelled: !!ev.cancelled, done: !!ev.done, size: def.size };
  });
}

/** Does the calendar run now? (spring and the season, not the winter or the postseason) */
export const calendarRuns = (state) => [PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK].includes(state?.phase);

export { PARTIES };
