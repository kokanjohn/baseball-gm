// r363 §122.264 the scouting director's free-agent report reads the numbers: none before the first spring day is played
// (the ratings and last year); then this spring's line (spring numbers, a small sample); in the season the season's
// line, said where it came from (the independent league, a club and then there), how much to make of it (a small
// sample, still early), the last couple of weeks when hot or cold, and the level there. A hot player can make the list.
//   node tools/harness/check-fa-report-numbers.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { deliverComposeCard, releaseDueCards, getInbox } from '../../engine/CardEngine.js';
import { liveUntil } from './drive.mjs';
import { firstSpringDayDone } from '../../engine/StatYears.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const S = () => SM.get();
const D = 86_400_000;
const GEN = /\b(he|him|his|she|her|hers|himself|herself)\b/i;

seedRandom(363);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
SM.mutate(s => { s.userTeam.finances.funds = 1e9; s.userTeam.finances.payrollTarget = 1e9; });

/** Ask for a report (this week's looks reset): → its body. */
function report() {
  SM.mutate(s => { s.composeLog = []; });
  const c = deliverComposeCard('sc_free_agents', 'scouting', { topicLabel: 'Free agents worth a look', nowMs: clock.get() });
  releaseDueCards(c.deliverAtMs);
  return getInbox().find(x => x.instanceId === c.instanceId)?.body || '';
}
const NUM = /This (spring|season): /;

console.log('Before the first spring day');
check('the first spring day isn\'t over yet', !firstSpringDayDone(S()));
let body = report();
check('the report goes by the ratings (no numbers yet)', /We looked at/.test(body) && !NUM.test(body), body.slice(0, 160));

console.log('Spring');
const springDays = [...new Set(S().schedule.filter(g => g.isSpring).map(g => g.gameTime))].sort((a, b) => a - b);
await liveUntil(springDays[4] + 6 * 3600_000);
body = report();
check('this spring\'s numbers, said as spring and a small sample', /This spring: /.test(body) && /(Spring numbers, and a small sample\.|It's spring, and a small sample\.)/.test(body), body.slice(0, 400));
check('…from the independent league', /in the independent league\./.test(body));

console.log('The season');
const first = S().schedule.find(g => !g.isSpring).gameTime;
await liveUntil(first + 9 * D);
body = report();
check('nine days in: this season\'s numbers, a small sample', /This season: /.test(body) && /(A small sample\.|Too small a sample to lean on\.|A small sample, so far\.)/.test(body), body.slice(0, 500));
await liveUntil(first + 45 * D);
const bodies = [];
for (let i = 0; i < 4; i++) { bodies.push(report()); await liveUntil(clock.get() + 2 * D); }
const all = bodies.join('\n');
console.log(`    e.g. ${bodies[0].split('\n').find(l => NUM.test(l))?.slice(0, 300)}`);
check('six weeks in: no small sample for a regular there (still early, or nothing)', bodies.some(b => /This season: [^\n]*(Still early\.|Still an early read\.)/.test(b) || (/This season: /.test(b) && !/small sample/i.test(b))));
check('the level there is said (a step below ours)', /a step below ours/.test(all), all.slice(0, 300));
check('a hitter\'s line: average, homers, at-bats, OPS', /This season: \.\d{3} with \d+ homers? in \d+ at-bats?, an OPS of \.\d{3}/.test(all) || /This season: 1\.\d{3}/.test(all));
check('a pitcher\'s line: ERA, innings, strikeouts, walks', /This season: a \d+\.\d{2} ERA in \d+(\.\d)? innings?, \d+ strikeouts? and \d+ walks?/.test(all), all.match(/This season: a [^\n]{0,80}/)?.[0]);
check('no gendered words', !GEN.test(all));

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
