/**
 * check-owner-cut.mjs — r334 §122.235 the owner's payroll cut order: never drastic, and by archetype.
 *   - an order is never more than the archetype's share of the payroll (OWNER_PROFILE.cutCapPct: Ember and Institution
 *     15%, Contender and Lab 10%, Gambler 8%, Empire 5%);
 *   - no order with less than a quarter of the season left (OWNER_CUT_LATE_SHARE): next season's payroll target comes
 *     down instead, once a season, and the owner says so (owner_late_cut, a money decision: a plan, or stand by the roster).
 *
 *   node tools/harness/check-owner-cut.mjs
 */
import { seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { deliverOwnerLateCut, getInbox } from '../../engine/CardEngine.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { OWNER_PROFILE, OWNER_CUT_LATE_SHARE, OWNER_ORDER_TARGET_PENALTY } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

const CAPS = { ember: 0.15, institution: 0.15, contender: 0.10, lab: 0.10, gambler: 0.08, empire: 0.05 };
check('each archetype has its cap (the user\'s numbers)', Object.entries(CAPS).every(([a, c]) => OWNER_PROFILE[a]?.cutCapPct === c));
check('no order in the last quarter of the season', OWNER_CUT_LATE_SHARE === 0.25);

for (const arch of Object.keys(CAPS)) {
  seedRandom(7);
  await startNewGame({ archetypeId: arch, gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
  SM.mutate(s => Finance.ensureSeason(s, 'user'));
  const cal = SM.get().userTeam.finances.cal;
  // (deep in the red, at mid-season and then late: the books as a loss would leave them)
  const at = (share) => SM.mutate(s => {
    const c = s.userTeam.finances.cal; c.accruedThrough = Math.round(c.endDay - share * c.days);
    s.userTeam.finances.funds = -50_000; s.userTeam.finances.payrollTarget = Math.round(Finance.payrollOf(s, 'user') * 0.6);
  });
  at(0.5);
  const payroll = Finance.payrollOf(SM.get(), 'user');
  const mid = Finance.cutOrderAmount(SM.get());
  check(`${arch}: a big loss at mid-season orders at most ${CAPS[arch] * 100}% of the payroll (${mid}K of ${Math.round(payroll)}K)`,
        mid > 0 && mid <= payroll * CAPS[arch] + 1);
  at(0.2);
  check(`${arch}: with a fifth of the season left, no order`, Finance.cutOrderAmount(SM.get()) === 0 && Finance.cutOrderLate(SM.get()));
  void cal;
}

console.log('Late in the season: next season\'s target instead');
{
  SM.mutate(s => { const o = s.userTeam.finances.owner; o.stage = 'concerned'; o.order = null; o.targetPenalty = 0; o.lateCutSeason = null; });
  const now = Date.now();
  let r1, r2;
  SM.mutate(d => { r1 = Finance.ownerReview(d, now); });
  SM.mutate(d => { r2 = Finance.ownerReview(d, now + 14 * 86_400_000); });
  const o = SM.get().userTeam.finances.owner;
  check(`the owner at cuts late: the target comes down ${OWNER_ORDER_TARGET_PENALTY * 100}%, once a season (stage ${r1.stage})`,
        r1.stage === 'cuts' && r1.lateCut && !r2.lateCut && Math.abs(o.targetPenalty - OWNER_ORDER_TARGET_PENALTY) < 1e-9 && !o.order);
  deliverOwnerLateCut(r1.strain, now);
  const c = getInbox().find(x => x.cardId === 'owner_late_cut') || (SM.get().scheduledCards || []).find(x => x.cardId === 'owner_late_cut');
  check('the owner says so: a money decision, a plan or stand by the roster', !!c && gmReason(c).reason === 'money' && isDecision(c), c ? `${c.subject} / ${gmReason(c).reason}` : 'none');
  check('its words name the smaller target', !!c && /5% smaller|5% off/.test(c.body || ''), c?.body);
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
