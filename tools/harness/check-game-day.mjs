/**
 * tools/harness/check-game-day.mjs — r356 §122.257 the shape of a game day, for every message (the user's report, Dec 9).
 *   - GameDay: a spring game is a one-off (home, or a bus day trip from the complex); the season's games come in series
 *     (which game, of how many; the opener and the finale), its road by air, a getaway day before a move; the
 *     postseason's rounds (the wild card's one game a single); the time of year from the phase.
 *   - The words for the stretch: 'today', 'this series', 'this round'; the tokens {this_stretch} {the_stretch} {for_stretch}.
 *   - Message parts may name the day (`phase`, `stretch`, `travel`, `getaway`), and the right version is picked.
 *   - The Travel Coordinator's report: a spring road game is a bus from the complex (no hotel, no flight, no series, no
 *     bags, no per diem); the season's road leaves from the hotel; the per diem only for a series or a round, worded
 *     for it; nobody's bags (after the game: only a getaway day's offer).
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { gameDay, stretchWords, phaseOf } from '../../engine/GameDay.js';
import { buildTokenMap } from '../../engine/CardTokens.js';
import { compose } from '../../engine/MessageParts.js';
import { reportOption } from '../../engine/DayReports.js';
import { writeDayReport } from '../../engine/cards/DayReportCards.js';
import { kmBetween, legBy } from '../../engine/GameDay.js';
import { pickEmergency } from '../../engine/Emergencies.js';
import { TRAVEL } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const H = 3_600_000;

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(356);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

const games = S().schedule.filter(g => Number.isFinite(g.gameTime) && !g.cancelled);
const springHome = games.find(g => g.isSpring && g.isHome), springRoad = games.find(g => g.isSpring && !g.isHome);
const season = games.filter(g => !g.isSpring);
const days = season.map(g => ({ g, d: gameDay(S(), g) }));
const opener = days.find(x => x.d.stretch === 'series' && x.d.opener && x.d.of >= 3);
const middle = days.find(x => x.d.stretch === 'series' && !x.d.opener && !x.d.finale);
const roadSeries = days.find(x => x.d.stretch === 'series' && x.d.travel === 'road');
const getawayDay = days.find(x => x.d.getaway);

// 1. GameDay
let d = gameDay(S(), springRoad);
check(`a spring road game: a one-off, a bus from the complex, never a getaway (${JSON.stringify(d)})`,
  d.phase === 'spring' && d.stretch === 'single' && d.travel === 'daytrip' && d.of === 1 && !d.legIn && !d.legOut && !d.getaway && !d.home);
d = gameDay(S(), springHome);
check('a spring home game: a one-off at home', d.phase === 'spring' && d.stretch === 'single' && d.travel === 'home' && d.home);
check(`the season: a series opener (game 1 of ${opener?.d.of}), a middle game (${middle?.d.game} of ${middle?.d.of})`,
  !!opener && opener.d.game === 1 && opener.d.opener && !opener.d.finale && !!middle && !middle.d.opener && !middle.d.finale);
check('every season game knows its place: game ≤ of; opener is game 1; finale is the last',
  days.every(x => x.d.game >= 1 && x.d.game <= x.d.of && x.d.opener === (x.d.game === 1) && x.d.finale === (x.d.game === x.d.of)));
check(`the season's road: a hotel in their city (${roadSeries?.g.opponent})`, !!roadSeries && roadSeries.d.travel === 'road');
check(`a getaway day: the series' last game, the next somewhere else the next day (${getawayDay?.g.date})`,
  !!getawayDay && getawayDay.d.finale && days.filter(x => x.d.getaway).every(x => x.d.finale));
check('no getaway day in spring', games.filter(g => g.isSpring).every(g => !gameDay(S(), g).getaway));
const po = { ...season[0], isPlayoff: true, isSpring: false, seriesGame: 2, seriesLength: 5, gameTime: season.at(-1).gameTime + 9 * 86_400_000 };
const wc = { ...po, seriesGame: 1, seriesLength: 1 };
check('the postseason: a round (game 2 of 5); the wild card a single', gameDay(S(), po).stretch === 'round' && gameDay(S(), po).game === 2 && gameDay(S(), wc).stretch === 'single');
check('the time of year', phaseOf({ phase: 'SPRING_TRAINING' }) === 'spring' && phaseOf({ phase: 'TRADE_DEADLINE' }) === 'season'
  && phaseOf({ phase: 'DIVISION_SERIES' }) === 'postseason' && phaseOf({ phase: 'OFFSEASON' }) === 'winter');

// 1b. r357 §122.258 the legs: the club goes by bus, and flies only a long leg (the user's choice)
{
  const legs = days.flatMap(x => [x.d.legIn, x.d.legOut]).filter(Boolean);
  const fly = legs.filter(l => l.by === 'flight');
  check(`the legs: ${legs.length} in the season, ${fly.length} by air (${Math.round(fly.length / legs.length * 100)}%), each by its distance (flights ${TRAVEL.flyKm} km or more)`,
    legs.length > 40 && fly.length > 0 && fly.length < legs.length * 0.4 && legs.every(l => l.by === legBy(l.km)) && fly.every(l => l.km >= TRAVEL.flyKm));
  check('no legs in spring (day trips from the complex)', games.filter(g => g.isSpring).every(g => !gameDay(S(), g).legIn && !gameDay(S(), g).legOut));
  check('a leg only when the city changes (mid-series: none)', days.filter(x => !x.d.opener).every(x => !x.d.legIn));
  check('the distances: the same both ways, zero for no move', kmBetween(S(), 'user', season.find(g => !g.isHome).opponentId) === kmBetween(S(), season.find(g => !g.isHome).opponentId, 'user'));
  // the travel emergencies: the flight ones only before a flight leg, the bus ones only before a bus leg
  const nights = days.filter(x => !x.g.isHome && x.d.legIn).slice(0, 40);
  let wrong = 0, seen = new Set();
  for (const x of nights) {
    for (let k = 0; k < 6; k++) {
      const e = pickEmergency(S(), x.g.gameTime - 20 * H, (() => { let n = k * 7 + 1; return () => ((n = (n * 9301 + 49297) % 233280) / 233280); })());
      if (!e || e._situation !== 'flight') continue;
      seen.add(e.id);
      if (e._needsLeg && e._needsLeg !== x.d.legIn.by) wrong++;
    }
  }
  check(`the travel emergencies follow the leg (${[...seen].join(', ')}; wrong ${wrong})`, wrong === 0 && seen.size >= 1);
}

// 2. Words and tokens
check('the words: today / this series / this round',
  stretchWords(gameDay(S(), springRoad)).this === 'today' && stretchWords(opener.d).this === 'this series' && stretchWords(gameDay(S(), po)).this === 'this round');
const tok = (g) => buildTokenMap({ id: 't', body: '{this_stretch}' }, { nextGame: g }, S()).values;
check(`the tokens: spring "${tok(springRoad).this_stretch}", the season "${tok(opener.g).this_stretch}", "${tok(opener.g).for_stretch}"`,
  tok(springRoad).this_stretch === 'today' && tok(opener.g).this_stretch === 'this series' && tok(opener.g).for_stretch === 'for the series');

// 3. Message parts name the day
const def = (id) => ({ id, from: `test:${id}`, body: '{@open}', subject: ['s1', 's2', 's3'], preview: ['p1', 'p2', 'p3'],
  parts: { open: [{ text: 'A bus day.', when: { travel: 'daytrip' } }, { text: 'A series day.', when: { stretch: 'series' } }, { text: 'Winter.', when: { phase: 'winter' } }, 'Any day.'] } });
const at = (g) => SM.speculate(() => { SM.mutate(s => { s.phase = g.isSpring ? 'SPRING_TRAINING' : 'REGULAR_SEASON'; }); return compose(def('gd-' + g.gameTime), S(), g.gameTime - 5 * H)?.body; });
check(`a version for the day: spring road "${at(springRoad)}", a season series "${at(opener.g)}"`, at(springRoad) === 'A bus day.' && at(opener.g) === 'A series day.');
const winter = SM.speculate(() => { SM.mutate(s => { s.phase = 'OFFSEASON'; }); return compose(def('gd-w'), S(), season.at(-1).gameTime + 30 * 86_400_000)?.body; });
check(`... and the winter "${winter}"`, winter === 'Winter.');

// 4. The Travel Coordinator's report
const report = (g) => SM.speculate(() => {
  SM.mutate(s => { s.phase = g.isSpring ? 'SPRING_TRAINING' : 'REGULAR_SEASON'; });
  const card = { cardId: 'road_report', _rosterKey: `tc:report:test:${g.gameTime}`, deliverAtMs: g.gameTime - 5 * H,
    _dayReport: { home: false, gameTime: g.gameTime, date: g.date, lines: [] } };
  const w = writeDayReport(S(), card);
  return { body: w.body, label: w.noLabel, opt: w._reportOpt };
});
const BAD_SPRING = /\b(hotel|fly|flight|series|lobby|bags?|per diem|checkout|homestand|road trip)\b/i;
let spr = [];
for (let k = 0; k < 6; k++) { const g = games.filter(x => x.isSpring && !x.isHome)[k]; if (g) spr.push({ g, ...report(g) }); }
check(`spring road reports (${spr.length}): a bus from the complex, nothing of a stay or a series`,
  spr.length >= 3 && spr.every(r => /complex|bus/i.test(r.body) && !BAD_SPRING.test(r.body) && !BAD_SPRING.test(r.label) && ['breakfast', 'busmeal'].includes(r.opt)),
  spr.map(r => `${r.label} | ${r.body}`).find(t => BAD_SPRING.test(t)) || '');
console.log(`    e.g. "${spr[0]?.body.replace(/\n+/g, ' ')}" [${spr[0]?.label}]`);
const sea = days.filter(x => x.d.travel === 'road').slice(0, 40).map(x => ({ ...x, ...report(x.g) }));
check(`season road reports (${sea.length}): from the hotel; nobody's bags (after the game only in a getaway offer)`,
  sea.every(r => /hotel|bus/i.test(r.body) && !/\bbags?\b/i.test(r.body)), JSON.stringify(sea.map(r => r.body).find(b => !/hotel|bus/i.test(b) || /\bbags?\b/i.test(b))));
const pd = sea.filter(r => r.opt === 'perdiem');
check(`the per diem only for a series, worded for it (${pd.length}: "${pd[0]?.label}")`,
  pd.every(r => r.d.stretch !== 'single' && /This Series|Here/.test(r.label)));
const lone = { ...roadSeries.g, seriesGame: 1, seriesLength: 1 };
const loneOpts = new Set(Array.from({ length: 12 }, (_, k) => reportOption(S(), lone, { chance: 0, atMs: lone.gameTime - (5 + k) * H, lastKey: k % 2 ? 'breakfast' : null })?.key));
check(`a lone road game (a makeup): no per diem (${[...loneOpts].join(', ')})`, !loneOpts.has('perdiem'));

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
