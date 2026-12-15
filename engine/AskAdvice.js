/**
 * engine/AskAdvice.js — r391 §122.289 asking before deciding (pure). The user's idea (Dec 15): once yes stops being free,
 * ask someone first, the way Ask Scouting works on a deal. A department answers for free (Marketing for deals, Operations
 * for the park, PR for the press, Fan Relations for fan gestures, Community Relations, Finance for the club's own and
 * whenever the money is short); the owner can be asked too, free on the owner's own kind of call (big money, or the
 * owner's trust at stake) and at a little trust on anything smaller. Full GM and Hardcore only.
 *
 * The read comes from what the game knows, in words (never a number): what each answer would do to the crowd (the
 * atmosphere's own rules: how high the park already is, spring, the same kind lately), the money against the funds
 * left, the owner, the players. It leans one way, or calls it close.
 *
 *   askable(state, card, nowMs)          → { staff: {from, name}, owner: {ownerOwn}, late } or null
 *   readOf(state, card, nowMs)           → { yes, no, lean, notes } (each side's read)
 */
import { ASK, PHASE } from '../data/constants.js';
import { changeAtmosphere, kindOf } from './Atmosphere.js';
import { canSpend } from './FinanceEngine.js';
import { importantOnly, fantasyMode } from './MessageTiers.js';
import { deadlineMs } from './FollowUps.js';

const SKIP_TAGS = new Set(['ROSTER', 'TRADE', 'INJURY', 'CONTRACT', 'HEALTH', 'DRAFT', 'SCOUTING']);
const A = (e) => (e?.atmo ?? 0) + (e?.atmosphere ?? 0);
const moneyK = (card, side) => {
  const e = (side === 'yes' ? card.yesEffect : card.noEffect) || {};
  let k = (e.funds ?? 0) + (e.budget !== undefined ? e.budget * 1000 : 0);
  if (side === 'yes') { if (card._budgetCost) k -= card._budgetCost; if (card._revenueK) k += card._revenueK; }
  else if (card._budgetCostNo) k -= card._budgetCostNo;
  return k;
};
const stakesOf = (card) => A(card.yesEffect) || A(card.noEffect) || moneyK(card, 'yes') || moneyK(card, 'no')
  || card.yesEffect?.ownerTrust || card.noEffect?.ownerTrust || card.yesEffect?.local || card.noEffect?.local;

/** A question about this decision can be asked: who would answer, and whether the answer can come in time. */
export function askable(state, card, nowMs = Date.now()) {
  if (!card || card.resolved || card._live || card._asked || importantOnly(state) || fantasyMode(state)) return null;
  if (!card.yesLabel || !card.noLabel || card.noLabel === card.yesLabel || card._choices?.length || SKIP_TAGS.has(card.tag)) return null;
  if (!stakesOf(card) || state?.phase === PHASE.SETUP) return null;
  const kind = kindOf(card);
  const short = ASK.financeWhenShort && moneyK(card, 'yes') < 0 && !canSpend(state, -moneyK(card, 'yes'));
  const staff = short ? ASK.advisors.club : (ASK.advisors[kind] || ASK.advisors.club);
  const big = Math.max(Math.abs(moneyK(card, 'yes')), Math.abs(moneyK(card, 'no'))) >= ASK.ownerMinK;
  const ownerOwn = big || !!(card.yesEffect?.ownerTrust || card.noEffect?.ownerTrust);
  const due = deadlineMs(card, state);
  const late = Number.isFinite(due) && due - nowMs < ASK.tooLateMin * 60_000;
  return { staff, owner: { ownerOwn }, late, due };
}

/** What each answer would do, as the staff would read it. */
export function readOf(state, card, nowMs = Date.now()) {
  const u = state.userTeam || {};
  const funds = u.finances?.funds ?? 0;
  const side = (s) => {
    const e = (s === 'yes' ? card.yesEffect : card.noEffect) || {};
    const t = { phase: state.phase, userTeam: { atmosphere: u.atmosphere ?? 50, _atmoCarry: u._atmoCarry || 0, _atmoBoosts: u._atmoBoosts || {} } };
    const raw = A(e);
    if (raw) changeAtmosphere(t, raw, { card, atMs: nowMs });
    const crowd = t.userTeam.atmosphere + (t.userTeam._atmoCarry || 0) - ((u.atmosphere ?? 50) + (u._atmoCarry || 0));
    const k = moneyK(card, s);
    const cantPay = k < 0 && !canSpend(state, -k);
    const short = funds > 0 && -k > funds * ASK.tightShare;
    const pts = crowd + k / (ASK.kPerPoint * (short || cantPay ? 0.5 : 1)) + (e.ownerTrust || 0) + (e.morale || 0) * 0.5 + (e.local || 0) * 40 - (cantPay ? 50 : 0);
    return { raw, crowd, k, cantPay, short, trust: e.ownerTrust || 0, morale: e.morale || 0, local: e.local || 0, pts };
  };
  const yes = side('yes'), no = side('no');
  const d = yes.pts - no.pts;
  const lean = d > 0.5 ? 'yes' : d < -0.5 ? 'no' : 'either';
  const kind = kindOf(card);
  const lately = (u._atmoBoosts?.[kind] || []).filter(t => t > nowMs - 7 * 86_400_000 && t <= nowMs).length;
  const notes = {
    tiredOf: lately >= 1 && Math.max(yes.raw, no.raw) > 0, lately,
    topped: (u.atmosphere ?? 50) >= 85 && Math.max(yes.raw, no.raw) > 0,
    spring: state.phase === PHASE.SPRING_TRAINING,
  };
  return { yes, no, lean, notes };
}
