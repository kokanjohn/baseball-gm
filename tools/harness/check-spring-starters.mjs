/**
 * tools/harness/check-spring-starters.mjs
 * DEV/TEST ONLY — r326 §122.226 spring pitching judged over many games (r272 §122.151, r278): a spring game seldom
 * uses three starters, a quarter of sides at most; starters go about 3–5 innings. The season harness sees one club's
 * nine spring games (18 sides), too few to judge a quarter by: here, several new clubs' springs.
 *   node tools/harness/check-spring-starters.mjs [clubs=8]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';

const N = parseInt(process.argv[2] || '8', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

const per = [];   // per club: [sides with 3+ starters, sides]
let outs = 0, starts = 0;
for (let s = 0; s < N; s++) {
  for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
  seedRandom(3260 + s);
  await startNewGame({ archetypeId: ['contender', 'ember', 'lab', 'institution'][s % 4], gmName: 'T', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: 'x', bannerColor: '#333', region: ['east', 'north', 'west', 'south'][s % 4] });
  const first = SM.get().schedule.find(g => !g.isSpring && !g.isPlayoff);
  await liveUntil(first.gameTime - 3_600_000, {});
  const st = SM.get();
  const sp = st.schedule.filter(g => g.isSpring && g._committed && g.boxScore);
  const sides = sp.flatMap(g => ['away', 'home'].map(k => g.boxScore[k].pitchers));
  per.push([sides.filter(ps => ps.filter(p => st.players[p.id]?.pos === 'SP').length >= 3).length, sides.length]);
  for (const ps of sides) if (ps[0]) { outs += ps[0].ipOuts || 0; starts++; }
}
const three = per.reduce((a, [t]) => a + t, 0), sides = per.reduce((a, [, n]) => a + n, 0);
console.log(`    ${N} springs: 3+ starters by club ${per.map(([t, n]) => `${t}/${n}`).join(' ')}`);
check(`${sides} spring sides played`, sides >= N * 14);
check(`a side uses three starters a quarter of the time at most (${three} of ${sides}, ${Math.round(100 * three / Math.max(1, sides))}%)`, three <= sides * 0.25);
const avg = outs / Math.max(1, starts) / 3;
check(`starters go about 3–5 innings (${avg.toFixed(1)} on average)`, avg >= 3 && avg <= 5.5);

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
