#!/usr/bin/env node
/**
 * check-forecast-source.mjs — r414 §122.312 a forecast asked for while the same one is under way gets every part.
 * The dashboard warms the 10-day outlook ahead of time (OutlookSheet.warmOutlook); the forecast sheet opened while it
 * was coming joined it and got only the days still to come, so its first rows never filled (test-forecast-ui timed
 * out in CI now and then). A joiner now gets the days already given, then the rest.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { outlookFor } from '../../ui/components/ForecastSource.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };
seedRandom(4);
clock.set(Date.UTC(2026, 4, 10, 16));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'normal' });
const st = SM.get(), now = clock.get();
const early = [];
const first = outlookFor(st, 'user', now, (i) => early.push(i));   // (the warm-up: on the main thread here, a day a slice)
while (early.length < 4) await new Promise(r => setTimeout(r, 0));
const had = early.length;
const joined = [];
const second = outlookFor(st, 'user', now, (i) => joined.push(i));
const [a, b] = await Promise.all([first, second]);
check(`joining after ${had} days had come: all ten days reach the joiner`, [...new Set(joined)].sort((x, y) => x - y).join() === '0,1,2,3,4,5,6,7,8,9', joined.join());
check('…each once', joined.length === 10);
check('…and both get the same ten days', a.length === 10 && JSON.stringify(a) === JSON.stringify(b));
const after = [];
await outlookFor(st, 'user', now, (i) => after.push(i));
check('asked again once done: every day at once', after.length === 10);
console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
