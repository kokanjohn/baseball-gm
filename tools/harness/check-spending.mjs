// r393 §122.291 money that isn't there (engine/Spending.js; Resolution, Promises, the message view). Past the owner's
// small overdraft a spending answer can't be chosen, and a default doesn't take it; in the red but within the overdraft,
// each spending answer costs a little of the owner's trust, and the first of a stretch brings a word from the owner.
//   node tools/harness/check-spending.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import { spendOf, cantAfford } from '../../engine/Spending.js';
import { canSpend } from '../../engine/FinanceEngine.js';
import { resolve } from '../../engine/cards/Resolution.js';
import { expire } from '../../engine/cards/Promises.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import * as POOLS from '../../data/cards-pool.js';
import { SPEND } from '../../data/constants.js';
import { readFileSync } from 'fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const DAY = 86_400_000;

seedRandom(393);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const pool = Object.values(POOLS).filter(Array.isArray).flat().map(e => e?.card || e).filter(d => d?.id);
const deliver = (id, extra = {}) => {
  const inst = _createInstance(pool.find(d => d.id === id), buildCardContext(), S());
  SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: Date.now(), expiresAtMs: Date.now() + 2 * DAY, ...extra }); });
  return S().inbox.find(x => x.instanceId === inst.instanceId);
};
const funds = (k) => SM.mutate(s => { s.userTeam.finances.funds = k; });
const card = (id) => S().inbox.find(x => x.instanceId === id);

console.log('\nWhat an answer spends');
const elev = deliver('pg30_elevator');
check(`a fix's price on yes (${spendOf(elev, 'yes')}K), nothing on no`, spendOf(elev, 'yes') === elev._budgetCost && spendOf(elev, 'no') === 0);
check('money an effect takes out counts too', spendOf({ yesEffect: { funds: -12, budget: -0.003 } }, 'yes') === 15);

console.log('\nPast the overdraft: no');
funds(-1_000_000);
check('the funds can\'t cover the fix', !canSpend(S(), elev._budgetCost) && cantAfford(S(), elev, 'yes'));
check('…passing on it still can be chosen', !cantAfford(S(), elev, 'no'));
check('a bill with one answer is paid anyway (never held back)', !cantAfford(S(), { ...elev, noLabel: null }, 'yes'));
const r = resolve(elev.instanceId, 'yes');
check('choosing it: held back, the message still open, no money gone', r?.blocked === 'funds' && !card(elev.instanceId).resolved && S().userTeam.finances.funds === -1_000_000);
const auto = deliver('pg30_sth_seats', { autoResolve: 'yes' });
expire(auto.instanceId, Date.now());
check(`a default that would spend it: the other answer (${card(auto.instanceId)?.autoChoice})`, card(auto.instanceId)?.autoChoice === 'no' && S().userTeam.finances.funds === -1_000_000);

console.log('\nIn the red, within the overdraft: the owner');
funds(-5);
const t0 = S().userTeam.ownerTrust;
const a = deliver('pg30_sth_medical');
check('the funds can cover it (a small overdraft)', !cantAfford(S(), a, 'yes'));
resolve(a.instanceId, 'yes');
const notes = () => { const j = JSON.stringify(S()); const n = (j.match(/"cardId":"owner_red_spend"/g) || []).length; const c = S().inbox.find(x => x.cardId === 'owner_red_spend') || (S().scheduledCards || S().cardQueue || []).find?.(x => x.cardId === 'owner_red_spend'); return { length: n, 0: c || { body: (j.match(/"owner_red_spend"[^}]*?"body":"([^"]*)"/) || [])[1] } }; };   // (in the inbox, or parked for its moment)
check(`spending in the red: a little trust (${t0} → ${S().userTeam.ownerTrust})`, S().userTeam.ownerTrust === t0 + SPEND.redTrust);
check(`…and a word from the owner (${notes().length}): "${notes()[0]?.body}"`, notes().length === 1 && !/\b(he|she|him|her|his|hers)\b/i.test(notes()[0].body) && !/\d/.test(notes()[0].body));
const b = deliver('pg30_sth_seats');
resolve(b.instanceId, 'yes');
check('a second spend: the trust again, no second word', S().userTeam.ownerTrust === t0 + 2 * SPEND.redTrust && notes().length === 1);
const c0 = deliver('pg30_elevator');
resolve(c0.instanceId, 'no');
check('passing (no spend): nothing from the owner', S().userTeam.ownerTrust === t0 + 2 * SPEND.redTrust);
funds(500);
const c = deliver('pg30_sth_medical');
resolve(c.instanceId, 'yes');
check('back in the black: spending is just spending', S().userTeam.ownerTrust === t0 + 2 * SPEND.redTrust && !S().userTeam.finances._redSpendTold);

console.log('\nThe message view');
const src = readFileSync(new URL('../../ui/screens/InboxScreen.js', import.meta.url), 'utf8');
check('an answer the funds can\'t cover is shown disabled, with a line saying why', /cantAfford\(state, card, 'yes'\)/.test(src) && /The funds won\\'t cover that right now/.test(src) && /r\?\.blocked === 'funds'/.test(src));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
