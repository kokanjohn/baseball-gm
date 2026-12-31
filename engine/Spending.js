/**
 * engine/Spending.js — r393 §122.291 money that isn't there (pure). The user's note (Dec 15): costs only make the GM
 * pick and choose if running low bites. Two parts (the user's choice: both):
 *   - past the owner's small overdraft (FinanceEngine.canSpend), a spending answer can't be chosen (the button says
 *     the funds won't cover it), and a default doesn't take it either (the other answer, when there is one);
 *   - in the red but within the overdraft, each spending answer costs a little of the owner's trust, and the first one
 *     of a stretch in the red brings a word from the owner (Resolution).
 * Only a decision with another answer is ever held back: a bill with one answer is paid.
 *
 *   spendOf(card, choice)          → $K the answer would spend (0 if none)
 *   cantAfford(state, card, choice) → true when the funds can't cover it (and there's another answer)
 */
import { canSpend } from './FinanceEngine.js';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** What this answer spends ($K): its price, and any money its effects take out. */
export function spendOf(card, choice) {
  if (!card || (choice !== 'yes' && choice !== 'no')) return 0;
  const e = (choice === 'yes' ? card.yesEffect : card.noEffect) || {};
  const out = (choice === 'yes' ? num(card._budgetCost) : num(card._budgetCostNo))
    - Math.min(0, num(e.funds)) - Math.min(0, num(e.budget) * 1000);
  return Math.max(0, Math.round(out * 10) / 10);
}

/** The funds can't cover this answer, and the decision has another one. */
export function cantAfford(state, card, choice) {
  if (!card?.noLabel || card.noLabel === card.yesLabel) return false;
  const k = spendOf(card, choice);
  if (!k) return false;
  const other = spendOf(card, choice === 'yes' ? 'no' : 'yes');
  if (other >= k) return false;   // (the other answer costs as much: no way out by choosing it)
  return !canSpend(state, k);
}

/**
 * r450 §122.350 the red note: the club is in the red and this decision has an answer that spends, so the GM is told
 * before choosing (spending in the red costs the owner's trust: Resolution, SPEND.redTrust). Read when the message is
 * shown, so it is never stale.
 */
export function redSpendNote(state, card) {
  if (!card || card.resolved) return false;
  if ((state?.userTeam?.finances?.funds ?? 0) >= 0) return false;
  return spendOf(card, 'yes') > 0 || spendOf(card, 'no') > 0;
}
