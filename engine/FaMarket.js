/**
 * engine/FaMarket.js
 * r424 §122.322 What the scouting director's free-agent report says about each player, besides the player:
 *
 *   marketRead(state, p, { flagged }, atMs) → { key, any, next }   the market's read, from the outside: which clubs
 *        are thin where the player plays and have the money, by the rule the clubs sign by (in season
 *        TransactionEngine.cpuInterest, in the winter OffseasonEngine.cpuWinterInterest). Never what another club
 *        intends: a scouting director can't know that, but can see who needs what and who can pay.
 *          fast    "Won't last": a club would sign this player next (its best upgrade, or its next winter signing)
 *          some    "Some interest likely": most of the other clubs would sign them (SOME_SHARE), though none first
 *                  (in a test spring, two in three of these went within ten days; with fewer clubs, about one in ten)
 *          little  "Little demand": fewer would, as things stand
 *          radar   "Under the radar": a player our scouts rate higher than the league does (`flagged`), before word
 *                  gets around (p._buzzAt), when no club is about to sign them anyway
 *   moneyRead(state, p) → { key, salary }   where the price leaves our payroll, by the rule ownership approves by
 *        (FinanceEngine.canAddSalary: the payroll now, every move made included, the target, the owner's stretch):
 *          fits       under the target
 *          stretch    over the target, within what ownership allows
 *          salaryOut  only if a salary goes out (one of the players who could make room)
 *          no         ownership won't approve it
 *   payrollLine(state) → "We're at $18.9M, over our $18M target, and ownership would go to $19.4M."
 *
 * PURE: no StateManager.
 */
import { PHASE } from '../data/constants.js';
import { cpuInterest } from './TransactionEngine.js';
import { cpuWinterInterest } from './OffseasonEngine.js';
import { termsFor, roomFor } from './FreeAgency.js';
import * as Finance from './FinanceEngine.js';
import { formatK } from './CardTokens.js';

/** "Some interest likely": this share of the other clubs (at least three) would sign the player. */
export const SOME_SHARE = 0.6;

const offseason = (state) => state.phase === PHASE.OFFSEASON || state.phase === PHASE.SEASON_SUMMARY;

export const MARKET_WORDS = Object.freeze({ fast: 'Won\'t last', some: 'Some interest likely', little: 'Little demand', radar: 'Under the radar' });
export const MONEY_WORDS = Object.freeze({ fits: 'Fits the budget', stretch: 'Over the target; ownership would allow it', salaryOut: 'Only if a salary goes out', no: 'Ownership won\'t approve' });

export function marketRead(state, p, { flagged = false } = {}, atMs) {
  const { any, next } = offseason(state) ? cpuWinterInterest(state, p, atMs) : cpuInterest(state, p, atMs);
  const quiet = flagged && Number.isFinite(p._buzzAt) && p._buzzAt > atMs;
  const key = quiet && !next.length && any.length < 2 ? 'radar'
    : next.length ? 'fast' : any.length >= Math.max(3, Math.ceil(SOME_SHARE * (state.leagueTeams || []).length)) ? 'some' : 'little';
  return { key, any: any.length, next: next.length };
}

export function moneyRead(state, p) {
  const salary = termsFor(state, p).salary || 0;
  const fin = state.userTeam?.finances;
  if (!fin) return { key: 'fits', salary };
  const target = Finance.seasonTarget(fin), payroll = Finance.payrollOf(state, 'user');
  if (payroll + salary <= target) return { key: 'fits', salary };
  if (Finance.canAddSalary(state, salary)) return { key: 'stretch', salary };
  const out = roomFor(state, p).candidates.some(c => Finance.canAddSalary(state, salary, c.player.contractSalary || 0));
  return { key: out ? 'salaryOut' : 'no', salary };
}

export function payrollLine(state) {
  const fin = state.userTeam?.finances;
  if (!fin) return '';
  const target = Finance.seasonTarget(fin), payroll = Finance.payrollOf(state, 'user');
  const limit = payroll + Finance.payrollRoom(state, 'user');   // (the target and the owner's stretch past it)
  const stretch = limit - target >= 50;
  const where = payroll > target ? `We're at ${formatK(payroll)}, over our ${formatK(target)} target` : `We're at ${formatK(payroll)} against our ${formatK(target)} target`;
  return `${where}${stretch ? `, and ownership would go to ${formatK(limit)}` : payroll >= target ? ', and ownership won\'t go further' : ''}.`;
}
