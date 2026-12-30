/**
 * check-one-clock (r441 §122.341): the GM reads one clock, the device's (civil time, with daylight saving); the weather's
 * physics keeps its own (the save's SUN clock, fixed on the day the save began). The audit found them disagreeing for
 * 72% of a year's messages: a 7:05 PM first pitch was 6:05 on the save's clock.
 *   1. no file outside the weather's physics reads the sun clock (localHour, localDayStart, tzMin);
 *   2. what a message says (clockWord, dayWord), the radar's frame times and the card arrival hour agree with the
 *      device's clock across a daylight-saving change, in the zone the GM is in.
 */
process.env.TZ = 'America/New_York';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { clockWord, dayWord } from '../../engine/ComposeFacts.js';
import { civilHour, civilDayStart, civilDaysBetween } from '../../engine/WeatherClimate.js';
import { dayParts } from '../../engine/DayParts.js';
import { formatFrameTime } from '../../ui/components/RadarRenderer.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

console.log('The sun clock stays in the weather');
{
  // (the weather's physics, and the radar's and forecast's workers that carry its context)
  const SUN = new Set(['engine/WeatherClimate.js', 'engine/WeatherSystems.js', 'engine/WeatherConditions.js', 'engine/WeatherForecast.js',
    'engine/GameWeatherStory.js', 'engine/RadarTiles.js', 'engine/RadarFrames.js', 'engine/GameWeather.js', 'ui/components/RadarFrameSource.js',
    'ui/components/radar-worker.js', 'ui/components/ForecastSource.js', 'ui/components/forecast-worker.js', 'ui/components/RadarSheet.js', 'ui/components/RadarCard.js',
    'engine/RoleNotes.js']);   // (the last four carry the context through; RoleNotes passes it to dayWord, which ignores it)
  const walk = (d) => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
  const root = new URL('../../', import.meta.url).pathname;
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const bad = [];
  for (const dir of ['engine', 'ui', 'store']) for (const p of walk(join(root, dir))) {
    const rel = p.slice(root.length);
    if (SUN.has(rel)) continue;
    if (/\b(localHour|localDayStart)\(|\btzMin\b/.test(strip(readFileSync(p, 'utf8')))) bad.push(rel);
  }
  check('nothing the GM reads uses the sun clock', bad.length === 0, bad.join(', '));
  const gw = strip(readFileSync(join(root, 'engine/GameWeather.js'), 'utf8'));
  check('the curfew is by the clock on the wall', /civilHour\(/.test(gw) && !/localHour\(/.test(gw));
}

console.log('\nThe words follow the device across daylight saving');
{
  // The 2400s run on this machine's rules; take a spring and a fall change and a day either side.
  const at = (y, m, d, h, mi = 0) => new Date(y, m, d, h, mi).getTime();
  const days = [[2400, 2, 8], [2400, 2, 9], [2400, 2, 10], [2400, 10, 1], [2400, 10, 2], [2400, 10, 3], [2400, 6, 15]];
  let okClock = true, okDay = true, okHour = true, why = '';
  for (const [y, m, d] of days) {
    const gt = at(y, m, d, 19, 5), now = at(y, m, d - 1, 20, 0);
    const word = clockWord(gt);
    if (word !== '7:05') { okClock = false; why += ` clock ${y}-${m + 1}-${d}: ${word};`; }
    if (civilHour(gt) !== 19 + 5 / 60) { okHour = false; why += ` hour ${civilHour(gt)};`; }
    if (dayWord(gt, now, 0, null) !== 'tomorrow night') { okDay = false; why += ` day ${dayWord(gt, now, 0, null)};`; }
  }
  check('a 7:05 PM first pitch reads 7:05 on every day, either side of a change', okClock && okHour, why);
  check('"tomorrow night" is the next calendar day, a 23- or 25-hour day or not', okDay, why);
  check('a day is a day across the change', civilDaysBetween(at(2400, 2, 9, 20), at(2400, 2, 10, 19)) === 1 && civilDaysBetween(at(2400, 10, 1, 20), at(2400, 10, 2, 19)) === 1
    && civilDayStart(at(2400, 2, 10, 13)) === at(2400, 2, 10, 0));
  const ft = formatFrameTime(at(2400, 6, 15, 19, 5), -300, at(2400, 6, 15, 12));
  check('the radar says 7:05 PM for that first pitch in July (not 6:05)', ft === '7:05 PM', ft);
  check('"this morning" turns at noon on the wall clock in July too', dayParts('came by this morning', civilHour(at(2400, 6, 15, 12, 10))) === 'came by today');
}

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
