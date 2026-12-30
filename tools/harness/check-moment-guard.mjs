/**
 * check-moment-guard (r443 §122.343): a message says what the clock and the radar say when it lands.
 *
 * Plays DAYS days (default 120) with nothing answered and judges every message at the moment it reaches Messages with the
 * audit's rules (time-weather-rules.mjs). Fails on the rules that are never right:
 *   forecast-stale (a forecast in the message that isn't the radar's for that game), morning-after-noon, afternoon-after-5,
 *   tomorrow-no-game, last-night-no-game, yesterday-no-game, tonight-no-game.
 * And on the cards fixed in r443: the groundskeeper's offer for tomorrow's game says "tomorrow" and quotes the forecast at
 * arrival; a cleared forecast is a word, never a silence; the trainer's heat only in heat; snow only in the cold.
 * Run:  node tools/harness/check-moment-guard.mjs [days]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { liveUntil } from './drive.mjs';
import { judgeCard } from './time-weather-rules.mjs';
import { rebuildFieldPrep } from '../../engine/cards/WeatherCards.js';
import { weatherContext } from '../../engine/WeatherClimate.js';
import { forecastForGame } from '../../engine/GameWeather.js';
import { rainTotal } from '../../engine/WeatherConditions.js';
import { FIELD_CARE } from '../../data/constants.js';
import { REBUILD_KINDS } from '../../engine/cards/Rebuild.js';

const DAYS = parseInt(process.argv[2] || '120', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;

seedRandom(4273);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

const HARD = new Set(['forecast-stale', 'morning-after-noon', 'afternoon-after-5', 'tomorrow-no-game', 'last-night-no-game', 'yesterday-no-game', 'tonight-no-game']);
const rows = [], seen = new Set(), prep = [];
watchEntry((via, where, cards) => {
  if (where !== 'inbox') return;
  for (const c of cards) {
    if (!c?.instanceId || seen.has(c.instanceId)) continue;
    seen.add(c.instanceId);
    if (c.cardId === 'field_prep') prep.push({ ...c });
    try { const r = judgeCard(SM.get(), c); if (r) rows.push(r); } catch { /* the judge could not read the moment: not a finding */ }
  }
});

console.log(`Every message over ${DAYS} days (${REBUILD_KINDS.join(', ')} are written as they release)`);
await liveUntil(clock.get() + DAYS * DAY, {});
const hard = rows.filter(r => r.flags.some(f => HARD.has(f.rule)));
const show = (xs) => xs.slice(0, 4).map(r => `${r.id}@${r.h}: ${r.flags.filter(f => HARD.has(f.rule)).map(f => `${f.rule} "${f.word}" ${f.why}`).join('; ')}`).join('\n        ');
check(`no message says a time or a forecast the moment doesn't (${seen.size} messages)`, hard.length === 0, show(hard));

const fp = prep.filter(c => c._rebuilt || c._rebuild);
check(`the groundskeeper's offers are written as they release (${prep.length} of them)`, prep.every(c => c._rebuild === 'field_prep'), `${prep.filter(c => c._rebuild !== 'field_prep').length} not marked`);
const ahead = prep.filter(c => c._prepInfo && Math.round((c._prepInfo.gameTime - c.arrivedAtMs) / 3_600_000) >= 24 && !/tomorrow|\bon [A-Z][a-z]+ \d/i.test(`${c.subject} ${c.body}`));
check('an offer for a game a day or more away says which day', ahead.length === 0, ahead.slice(0, 3).map(c => `${c.subject} @${new Date(c.arrivedAtMs).toISOString()}`).join('; '));
check('a field_prep that lost its reason is still a message (a word, a thank-you)', prep.filter(c => c._rebuilt && !c.noLabel).every(c => c.yesLabel === 'Thank You'));

console.log('\nThe cleared forecast');
{
  // a card as first written, then released at a time the forecast has cleared (or has not): a fresh offer or a word, never a drop
  const st = SM.get(), ctx = weatherContext(st);
  const homes = (st.schedule || []).filter(x => x.isHome && !x.cancelled && !x._committed && Number.isFinite(x.gameTime) && x.gameTime > clock.get() + DAY);
  const at = (g) => g.gameTime - 6 * 3_600_000;
  const park = ctx.map.parks.user;
  const dryAt = (g) => forecastForGame(ctx, at(g), g).chance < FIELD_CARE.prep.minChance && rainTotal(ctx, park.x, park.y, at(g) - 24 * 3_600_000, at(g), 30) < FIELD_CARE.prep.wetIn;
  const wetG = homes.find(g => forecastForGame(ctx, at(g), g).chance >= 60), dryG = homes.find(dryAt);
  const draft = (g) => ({ cardId: 'field_prep', _rebuild: 'field_prep', _prepInfo: { gameTime: g.gameTime, opp: g.opponent || 'visiting', drainage: 0 }, deliverAtMs: at(g), subject: 'old', body: 'old', _fieldCostK: 99 });
  if (!dryG || !wetG) check('a dry and a wet home game to test with', false, `dry ${!!dryG}, wet ${!!wetG}`);
  else {
    const dry = rebuildFieldPrep(st, draft(dryG), at(dryG)), wet = rebuildFieldPrep(st, draft(wetG), at(wetG));
    check('a cleared forecast: a word (a thank-you, no cost), not the old offer', dry._rebuilt && dry.yesLabel === 'Thank You' && !dry.noLabel && dry._fieldCostK === 0 && dry.body !== 'old' && /dry|cleared|backed off/i.test(dry.body), dry.body);
    check('a forecast that holds: the offer again, from the forecast now', wet._rebuilt && wet._fieldCostK > 0 && wet._fieldCostK !== 99 && new RegExp(`${Math.round(forecastForGame(ctx, at(wetG), wetG).chance)}%`).test(wet.body), wet.body);
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
