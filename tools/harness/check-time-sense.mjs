/**
 * check-time-sense (r440 §122.340): a message's time words fit the moment it lands.
 *
 * Plays DAYS days (default 120: spring, then the season's first weeks) with nothing answered, and reads every message as it
 * reaches Messages. Fails on:
 *   - "this morning" / "late this morning" at noon or later, "this afternoon" at 5 PM or later (DayParts);
 *   - a meal in the day's option (breakfast after 10:15, the crew's lunch after 13:15) or a bus that has already gone
 *     being spoken of in the future ("leaves ... at");
 *   - a road report that arrives after its own bus;
 *   - a time stated for the bus that is not the day's clock's (GameDay.dayTimeline).
 * Run:  node tools/harness/check-time-sense.mjs [days]      (prints the counts, so a before/after can be shown)
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { dayTimeline, gameDay } from '../../engine/GameDay.js';
import { weatherContext, localHour } from '../../engine/WeatherClimate.js';
import { clockWord } from '../../engine/ComposeFacts.js';
import { liveUntil } from './drive.mjs';
import { dayParts } from '../../engine/DayParts.js';

const DAYS = parseInt(process.argv[2] || '120', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
const S = () => SM.get();

seedRandom(4273);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('The words of the day (DayParts)');
{
  check('morning stays a morning before noon', dayParts('Barrios came to me this morning.', 9) === 'Barrios came to me this morning.');
  check('…is "today" from noon', dayParts('Barrios came to me this morning.', 13) === 'Barrios came to me today.' && dayParts('This morning\'s papers.', 14) === 'Today\'s papers.');
  check('"late this morning" from 11', dayParts('The cages late this morning.', 11.5) === 'The cages today.' && dayParts('The cages late this morning.', 9) === 'The cages late this morning.');
  check('"this afternoon" from 5 PM', dayParts('A press conference this afternoon.', 18) === 'A press conference today.' && dayParts('A press conference this afternoon.', 15) === 'A press conference this afternoon.');
}

console.log(`\nEvery message over ${DAYS} days`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const start = clock.get();
  await liveUntil(start + DAYS * DAY, {});
  const st = S();
  const tz = weatherContext(st).tzMin ?? 0;
  const hr = (c) => localHour(c.arrivedAtMs, tz);
  const all = [...got.values()].filter(c => Number.isFinite(c.arrivedAtMs));
  const text = (c) => `${c.subject || ''}\n${c.body || ''}\n${c.preview || ''}`;
  const show = (xs) => xs.slice(0, 4).map(c => `${c.cardId}@${hr(c).toFixed(1)}`).join(', ');

  const mor = all.filter(c => /\b(late |early )?this morning/i.test(text(c)) && hr(c) >= 12);
  check(`no "this morning" at noon or later (${all.length} messages)`, mor.length === 0, show(mor));
  const aft = all.filter(c => /\bthis afternoon/i.test(text(c)) && hr(c) >= 17);
  check('no "this afternoon" at 5 PM or later', aft.length === 0, show(aft));

  const reps = all.filter(c => c._dayReport && !c._dayReport.update);
  const road = reps.filter(c => !c._dayReport.home);
  const games = new Map((st.schedule || []).map(g => [g.gameTime, g]));
  const tl = (c) => { const g = games.get(c._dayReport.gameTime); return g ? dayTimeline(st, g) : null; };
  const afterBus = road.filter(c => { const t = tl(c); return t?.departAt && c.arrivedAtMs > t.departAt - 30 * 60_000; });
  check(`a road report arrives before its bus (${road.length} road reports)`, afterBus.length === 0, show(afterBus));
  const wrongBus = road.filter(c => { const t = tl(c); if (!t?.departAt) return false; const w = clockWord(t.departAt, tz); return !new RegExp(`\\b${w}\\b`).test(c.body || ''); });
  check('the bus time said is the day\'s clock\'s', wrongBus.length === 0, show(wrongBus));
  const spring = road.filter(c => tl(c)?.by === 'complex');
  const tooLate = spring.filter(c => { const t = tl(c), g = games.get(c._dayReport.gameTime); return g.gameTime - t.departAt < t.rideMs + 2 * 3_600_000; });
  check(`a spring bus leaves the ride and two hours before first pitch (${spring.length} of them)`, tooLate.length === 0, show(tooLate));
  const sameDay = (c) => new Date(c.arrivedAtMs + tz * 60_000).toISOString().slice(0, 10) === new Date(c._dayReport.gameTime + tz * 60_000).toISOString().slice(0, 10);   // (the evening before is for tomorrow's breakfast)
  const bf = reps.filter(c => sameDay(c) && /breakfast/i.test(`${c.noLabel || ''}`) && hr(c) >= 10.25);
  check('no breakfast offered after 10:15', bf.length === 0, show(bf));
  const lu = reps.filter(c => /lunch/i.test(`${c.noLabel || ''}`) && hr(c) >= 13.25);
  check('no crew lunch offered after 1:15 PM', lu.length === 0, show(lu));
  const bm = reps.filter(c => /breakfast/i.test(`${c.noLabel || ''}`) && (() => { const t = tl(c); return t?.departAt && c.arrivedAtMs > t.departAt - 45 * 60_000; })());
  check('no breakfast "before the bus" within 45 minutes of the bus', bm.length === 0, show(bm));
  console.log(`    ${all.length} messages; ${reps.length} reports (${road.length} on the road, ${reps.filter(c => !c.noLabel).length} thank-you only: ${road.filter(c => !c.noLabel).length} road, ${reps.filter(c => !c.noLabel && c._dayReport.home).length} home)`);
}

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
