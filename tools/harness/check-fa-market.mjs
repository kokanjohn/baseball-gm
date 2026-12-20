/**
 * tools/harness/check-fa-market.mjs — r424 §122.322 the free-agent report's read of the market and of our money
 * (FaMarket):
 *   - the market's read is what the clubs then do: within ten days, "Won't last" mostly signed, "Some interest"
 *     often, "Little demand" seldom (the clubs' own rule, read from the outside);
 *   - the money read follows the rule ownership approves by, the payroll as it is now (every move made included):
 *     fits under the target, over it within the owner's stretch, only with a salary going out, or not at all;
 *   - going over the target (a signing) changes the read at once;
 *   - the report says where the payroll stands, and the player most likely to go, in words; no "No other clubs yet".
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { marketRead, moneyRead, payrollLine, MARKET_WORDS } from '../../engine/FaMarket.js';
import { cpuFreeAgentLook } from '../../engine/TransactionEngine.js';
import { writeComposeReply } from '../../engine/ComposeReplies.js';
import { termsFor, signBlocker, roomFor } from '../../engine/FreeAgency.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { PHASE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const DAY = 86_400_000;

seedRandom(424);
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const fas = () => (S().freeAgentPool || []).map(id => S().players[id]).filter(p => p && p.group === 'freeAgent' && !p.isInjured);

console.log('\nThe market\'s read is what the clubs do');
const t0 = clock.get();
const read = new Map(fas().map(p => [p.id, marketRead(S(), p, {}, t0).key]));
const counts = {};
for (const k of read.values()) counts[k] = (counts[k] || 0) + 1;
for (let d = 0; d < 10; d++) SM.mutate(s => { cpuFreeAgentLook(s, t0 + d * DAY); });
const gone = (k) => { const ids = [...read].filter(([, v]) => v === k).map(([id]) => id); const n = ids.filter(id => S().players[id]?.group !== 'freeAgent').length; return { n, of: ids.length }; };
const fast = gone('fast'), little = gone('little'), some = gone('some');
check(`reads: ${JSON.stringify(counts)}`, (counts.fast || 0) > 0 && (counts.little || 0) > 0);
check(`"Won't last": ${fast.n} of ${fast.of} signed within ten days; "Some interest": ${some.n} of ${some.of}; "Little demand": ${little.n} of ${little.of}`,
  fast.of > 0 && fast.n / fast.of >= 0.6 && (some.of === 0 || some.n / some.of >= 0.4) && (little.of === 0 || little.n / little.of <= 0.15));

{
  // the winter: the clubs sign by their needs (OffseasonEngine._winterPick); the read follows that rule
  const was = S().phase;
  SM.mutate(s => { s.phase = PHASE.OFFSEASON; });
  const w = fas().slice(0, 40).map(p => marketRead(S(), p, {}, clock.get()).key);
  SM.mutate(s => { s.phase = was; });
  check(`the winter's read, by the winter's rule (${['fast', 'some', 'little'].map(k => `${k} ${w.filter(x => x === k).length}`).join(', ')})`, w.length > 0 && w.every(k => k in MARKET_WORDS));
}

console.log('\nThe money, as ownership reads it');
const pool = fas();
const consistent = pool.every(p => {
  const m = moneyRead(S(), p), s = termsFor(S(), p).salary || 0, fin = S().userTeam.finances;
  const payroll = Finance.payrollOf(S(), 'user'), target = Finance.seasonTarget(fin);
  if (m.key === 'fits') return payroll + s <= target;
  if (m.key === 'stretch') return payroll + s > target && Finance.canAddSalary(S(), s);
  if (m.key === 'salaryOut') return !Finance.canAddSalary(S(), s) && roomFor(S(), p).candidates.some(c => !signBlocker(S(), p.id, c.player.id) || !/payroll/.test(signBlocker(S(), p.id, c.player.id)));
  return roomFor(S(), p).candidates.every(c => /payroll/.test(signBlocker(S(), p.id, c.player.id) || 'payroll'));
});
check('each player\'s money read matches what ownership approves (with or without a salary going out)', consistent);
const priced = pool.filter(p => (termsFor(S(), p).salary || 0) > 300).sort((a, b) => termsFor(S(), b).salary - termsFor(S(), a).salary)[0];
const before = moneyRead(S(), priced).key, lineBefore = payrollLine(S());
// a signing of ours takes us over the target: the next read knows it
const ours = S().userTeam.rosterIds.map(id => S().players[id]).find(p => p && !['SP', 'RP'].includes(p.position));
SM.mutate(s => { const fin = s.userTeam.finances; s.players[ours.id].contractSalary = (s.players[ours.id].contractSalary || 0) + Math.max(0, Finance.seasonTarget(fin) - Finance.payrollOf(s, 'user')) + 900; });
const after = moneyRead(S(), priced).key, lineAfter = payrollLine(S());
check(`over the target after a move of ours: ${priced.name} (${termsFor(S(), priced).salary}K) ${before} → ${after}`, after !== 'fits');
check(`where the payroll stands: "${lineBefore}" → "${lineAfter}"`, /^We're at \$/.test(lineBefore) && /over our \$/.test(lineAfter));

console.log('\nThe report');
const rep = writeComposeReply(S(), { topicId: 'sc_free_agents', channelId: 'scouting', atMs: clock.get() + 1000 });
const body = [].concat(rep?.body || []).join(' ');
check(`it says where the payroll stands ("${(body.match(/We're at .*?target[^.]*(\.\d)?[^.]*\./) || [''])[0]}")`, /We're at \$[\d.]+[MK]/.test(body));
check('no "No other clubs yet", no "Other clubs asking"', !/No other clubs yet|Other clubs asking/.test(body));
check(`the words for each read (${Object.values(MARKET_WORDS).join(', ')})`, Object.keys(MARKET_WORDS).length === 4);

console.log(fail ? `\n${fail} FAILED — ${pass} passed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
