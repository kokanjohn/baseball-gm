// r149 every real moment the app shows is relative ("Today at 8:40 PM",
// "3 days ago", "tomorrow", "in 9 days"), never a calendar date: the real and
// the season's calendars differ, and a date would contradict the Schedule.
//   node tools/harness/check-relative-times.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import * as W from '../../engine/When.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${!ok && info ? ` — ${info}` : ''}`);
};
const ROOT = new URL('../../', import.meta.url).pathname;

console.log('The words');
const now = new Date(2026, 10, 11, 16, 30).getTime(), D = 86_400_000;
check('the past', ['Today at 3:30 PM', 'Yesterday at 3:30 PM', '3 days ago at 3:30 PM', '1 week ago', '2 weeks ago', '1 month ago', '3 months ago', '1 year ago']
  .join('|') === [0, -1, -3, -8, -20, -45, -100, -400].map(d => W.agoFull(now + d * D - 3600_000, now)).join('|'));
// r345 §122.246 no weekdays: past tomorrow, the season's date, a count of days, or both, in turn; on a screen "3/16"
check('the future, without a calendar: a count of days', ['tonight at 7:00 PM', 'tomorrow at 7:00 PM', 'in three days, at 7:00 PM', 'in nine days', 'in 4 weeks', 'in 3 months']
  .join('|') === [0, 1, 3, 9, 30, 90].map(d => W.untilFull(now + d * D + 2.5 * 3600_000, now)).join('|'), [0, 1, 3, 9, 30, 90].map(d => W.untilFull(now + d * D + 2.5 * 3600_000, now)).join('|'));
// the season's calendar: here, 120 days ahead of the real one (as a save's would be)
W.useCalendar((ms) => new Date(ms + 120 * D));
{
  const days = [2, 3, 4, 5, 6, 8, 12];
  const said = days.map(d => W.untilDay(now + d * D, now));
  const forms = new Set(said.map(x => /^on \w+ \d+$/.test(x) ? 'date' : /^in \w+ days$/.test(x) ? 'count' : /^in \w+ days, on \w+ \d+$/.test(x) ? 'both' : 'other'));
  check(`a day ahead: a date, a count, or both, in turn (${said.join(' / ')})`, forms.size === 3 && !forms.has('other') && !said.some(x => /day\b.*(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day/.test(x)));
  const d3 = new Date(now + 3 * D + 120 * D);
  const full = [2, 3, 4, 5].map(d => W.untilFull(now + d * D + 2.5 * 3600_000, now));
  check(`with the time: "March 16 at 7:00 PM", now and then with how far off (${full.join(' / ')})`, full.every(x => /^[A-Z][a-z]+ \d+ at 7:00 PM(, \w+ days from now)?$/.test(x)) && full.some(x => /from now/.test(x)));
  check(`on a screen: "3/16" and "3/16 7:00 PM" (${W.untilDay(now + 3 * D, now, { ui: true })}, ${W.dateTimeShort(now + 3 * D + 2.5 * 3600_000, now)})`,
        W.untilDay(now + 3 * D, now, { ui: true }) === `${d3.getMonth() + 1}/${d3.getDate()}` && W.dateTimeShort(now + 3 * D + 2.5 * 3600_000, now) === `${d3.getMonth() + 1}/${d3.getDate()} 7:00 PM`
        && W.dateTimeShort(now + 2.5 * 3600_000, now) === '7:00 PM' && W.relDay(now + 3 * D, now) === `${d3.getMonth() + 1}/${d3.getDate()}`);
  // r372 §122.273 a deadline: the time today, else the days off, never the date
  check(`a deadline: "7:00 PM" today, "in 8 min" within the hour, "in 1 Day" tomorrow, "in 3 Days" (${W.dueShort(now + 2.5 * 3600_000, now)}, ${W.dueShort(now + D, now)}, ${W.dueShort(now + 3 * D + 2.5 * 3600_000, now)})`,
        W.dueShort(now + 2.5 * 3600_000, now) === '7:00 PM' && W.dueShort(now + D, now) === 'in 1 Day' && W.dueShort(now + 8 * 60_000, now) === 'in 8 min' && W.dueShort(now + 3 * D + 2.5 * 3600_000, now) === 'in 3 Days');
  check('today and tomorrow stay words', W.untilDay(now, now) === 'today' && W.untilDay(now + D, now) === 'tomorrow' && W.relDay(now + D, now) === 'Tomorrow');
}
W.useCalendar(null);

console.log('No weekday names on the screens or in the messages');
{
  // (r345: a weekday name written into text a player reads; the game-time tables and comments aside)
  const WD = /(['"`][^'"`\n]*\b(Monday|Tuesday|Wednesday|Thursday|Saturday)\b[^'"`\n]*['"`])|weekday:\s*'(short|long)'|\['(Sun|SUN)', ?'(Mon|MON)'/;
  const okLine = /^\s*(\*|\/\/|\/\*\*)|^const DOW = |GAME_TIMES_BY_DOW|NameRules|DOW_NAMES|isWeekend|Friday nights?|Fridays|for a Sunday|a Friday or Saturday/;
  const roots = ['ui', 'engine', 'data'].map(d => join(ROOT, d));
  const fs2 = []; const walk2 = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk2(p); else if (p.endsWith('.js')) fs2.push(p); } };
  roots.forEach(walk2);
  const wd = [];
  for (const f of fs2) readFileSync(f, 'utf8').split('\n').forEach((line, i) => { if (WD.test(line) && !okLine.test(line)) wd.push(`${f.replace(ROOT, '')}:${i + 1}`); });
  check(`${fs2.length} files: no weekday a player reads`, wd.length === 0, wd.join(', '));
}
check('a list: the time today, else the day', W.agoShort(now - 3600_000, now) === '3:30 PM' && W.agoShort(now - 2 * D, now) === '2 days ago');

console.log('No calendar dates in the app');
// A real moment formatted with a month or a day of the month. Allowed: When.js itself, and the
// weather's makeup date (the season's calendar, as on the Schedule).
const ALLOW = [/engine\/When\.js$/, /_wxDay = \(iso\)/];
const DATE = /toLocale(Date)?String\([^)]*\b(month|day)\s*:/;
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) { if (!/node_modules|tools|\.git/.test(f)) walk(p); } else if (p.endsWith('.js')) files.push(p); } };
walk(join(ROOT, 'ui')); walk(join(ROOT, 'engine'));
const hits = [];
for (const f of files) {
  if (ALLOW.some(a => a.test(f))) continue;
  readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (DATE.test(line) && !ALLOW.some(a => a.test(line))) hits.push(`${f.replace(ROOT, '')}:${i + 1}`);
  });
}
check(`${files.length} files: no real moment shown as a calendar date`, hits.length === 0, hits.join(', '));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
