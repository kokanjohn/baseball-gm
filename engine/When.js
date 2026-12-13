/**
 * engine/When.js — r149: every moment the app shows is relative.
 *
 * The game has two calendars: the real one (when things happen — a message
 * arrives, a payday, a player reports) and the season's (the Schedule's game
 * dates). A real calendar date next to the Schedule reads as a contradiction,
 * so real moments are never shown as dates: "Today at 8:40 PM", "Yesterday",
 * "3 days ago", "tomorrow", "Saturday", "in 9 days". (Game dates on the
 * Schedule, and a makeup date from the weather, are the season's calendar
 * and stay as they are.)
 *
 * Every function takes the moment it is relative to (`fromMs`): the UI passes
 * now; the engine passes the moment its text is written (a card's delivery),
 * so the words are right when they arrive. Pure: no clock of its own.
 */

const DAY = 86_400_000;
const _midnight = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/*
 * r345 §122.246 no weekdays: a day ahead is a date on the season's calendar (the schedule's), a count of days, or
 * both, in turn so the words vary ("on March 16", "in two days", "in two days, on March 16"). On a screen it's
 * the short date ("3/16"). The calendar comes from the game (`useCalendar`: a real moment to its baseball day,
 * BallDate); without one (a tool), the count of days alone.
 */
let _cal = null;
/** The game's calendar: `fn(ms)` → a Date for the baseball day of a real moment. */
export function useCalendar(fn) { _cal = typeof fn === 'function' ? fn : null; }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
             'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const _num = (n) => NUM[n] || String(n);
const _bd = (ms) => { try { return _cal ? _cal(ms) : null; } catch { return null; } };
/** "March 16" (the season's calendar; null without one). */
export function dateWords(ms) { const d = _bd(ms); return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : null; }
/** "3/16" (the season's calendar; null without one). */
export function shortDate(ms) { const d = _bd(ms); return d ? `${d.getMonth() + 1}/${d.getDate()}` : null; }
/** The form for a day ahead, in turn (by the day it is and the day it's said). */
const _turn = (ms, fromMs) => (Math.floor(_midnight(ms) / DAY) + Math.floor(_midnight(fromMs) / DAY)) % 3;

/** Calendar days from `fromMs` to `ms` (local days; negative = in the past). */
export function dayDiff(ms, fromMs) {
  return Math.round((_midnight(ms) - _midnight(fromMs)) / DAY);
}

/** "8:40 PM" */
export function clockText(ms) {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** How long ago, as a day: "Today", "Yesterday", "3 days ago", "1 week ago", "2 weeks ago", "1 month ago", "2 months ago", "1 year ago". */
export function agoDay(ms, fromMs) {
  const days = -dayDiff(ms, fromMs);
  if (days <= 0)  return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7)   return `${days} days ago`;
  if (days < 14)  return '1 week ago';
  if (days < 30)  return `${Math.floor(days / 7)} weeks ago`;
  if (days < 60)  return '1 month ago';
  if (days < 365) return `${Math.floor(days / 30)} months ago`;
  const y = Math.floor(days / 365);
  return `${y} year${y === 1 ? '' : 's'} ago`;
}

/** A list's stamp: the time today, else the day ("Yesterday", "3 days ago"). */
export function agoShort(ms, fromMs) {
  return dayDiff(ms, fromMs) >= 0 ? clockText(ms) : agoDay(ms, fromMs);
}

/** In full: "Today at 8:40 PM", "Yesterday at 8:40 PM", "3 days ago at 8:40 PM", then "2 weeks ago". */
export function agoFull(ms, fromMs) {
  const days = -dayDiff(ms, fromMs);
  if (days >= 7) return agoDay(ms, fromMs);
  return `${agoDay(ms, fromMs)} at ${clockText(ms)}`;
}

/**
 * A day ahead: "today", "tomorrow", then (r345) "on March 16" / "in two days" / "in two days, on March 16" in turn
 * (`{ ui: true }`: "3/16"), "in 3 weeks". Past: "already".
 */
export function untilDay(ms, fromMs, { ui = false } = {}) {
  const days = dayDiff(ms, fromMs);
  if (days < 0)   return 'already';
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 21) {
    if (ui) return shortDate(ms) || `in ${days} days`;
    const date = dateWords(ms), count = `in ${_num(days)} days`;
    if (!date) return count;
    return [`on ${date}`, count, `${count}, on ${date}`][_turn(ms, fromMs)];
  }
  if (days < 60)  return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

/**
 * A moment ahead, with the time when it is within the week: "tonight at 7:05 PM", "tomorrow at 7:05 PM", then (r345)
 * "March 16 at 7:05 PM" / "March 16 at 7:05 PM, two days from now" in turn (`{ ui: true }`: "3/16 at 7:05 PM");
 * past the week, as `untilDay`. (Every form reads after "until", "by", "for" or a verb.)
 */
export function untilFull(ms, fromMs, { ui = false } = {}) {
  const days = dayDiff(ms, fromMs);
  if (days < 0) return agoFull(ms, fromMs);
  if (days >= 7) return untilDay(ms, fromMs, { ui });
  if (days <= 1) return `${days === 0 ? (new Date(ms).getHours() >= 17 ? 'tonight' : 'today') : 'tomorrow'} at ${clockText(ms)}`;
  const date = ui ? shortDate(ms) : dateWords(ms);
  if (!date) return `in ${_num(days)} days, at ${clockText(ms)}`;
  if (ui) return `${date} at ${clockText(ms)}`;
  return _turn(ms, fromMs) === 1 ? `${date} at ${clockText(ms)}, ${_num(days)} days from now` : `${date} at ${clockText(ms)}`;
}

/** r345 §122.246 a screen's moment: the time today, else "3/16 7:05 PM" (the season's date; never a weekday). */
export function dateTimeShort(ms, fromMs) {
  if (dayDiff(ms, fromMs) === 0) return clockText(ms);
  return `${shortDate(ms) || untilDay(ms, fromMs)} ${clockText(ms)}`;
}

/**
 * r372 §122.273 a deadline on a screen: the time today ("7:05 PM"), else how many days off ("in 3d"), never the
 * season's date (the user's choice: a game date near the real one confuses). r376: "in 3 Days", "in 1 Day".
 */
export function dueShort(ms, fromMs) {
  const days = dayDiff(ms, fromMs);
  const mins = Math.ceil((ms - fromMs) / 60_000);   // (r383 §122.284 within the hour: the minutes, for the live messages)
  if (mins > 0 && mins < 60) return `in ${mins} min`;
  return days <= 0 ? clockText(ms) : `in ${days} ${days === 1 ? 'Day' : 'Days'}`;   // (r376 §122.277 "in 3 Days", the user's wording)
}

/** Either way, as a day (a list's date heading): "Today", "Yesterday", "3 days ago", "Tomorrow", then (r345) "3/16", "In 3 weeks". */
export function relDay(ms, fromMs) {
  const days = dayDiff(ms, fromMs);
  if (days <= 0) return agoDay(ms, fromMs);
  const u = untilDay(ms, fromMs, { ui: true });
  return u[0].toUpperCase() + u.slice(1);
}

/** A span of time: "3 days", "2 weeks", "4 months", "1 year". */
export function spanText(ms) {
  const days = Math.max(0, Math.round(ms / DAY));
  if (days < 14)  return `${days} day${days === 1 ? '' : 's'}`;
  if (days < 60)  return `${Math.round(days / 7)} weeks`;
  if (days < 365) return `${Math.round(days / 30)} months`;
  const y = Math.round(days / 365);
  return `${y} year${y === 1 ? '' : 's'}`;
}
