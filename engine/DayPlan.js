/**
 * engine/DayPlan.js
 * r297 §122.183 The day plan (the design: §122.182): how many messages a day brings.
 *
 *   - Each day draws its count from a range by the kind of day (DAY_PLAN): a home game day, a road game day, an off
 *     day. The count is everything that day (injuries, trades and the weather count toward it), so a busy day of
 *     those gets fewer of the rest.
 *   - Now and then a day comes in heavy (DAY_PLAN.heavy), so the count can't be guessed.
 *   - The draw is the save's dice on the day itself: the same day always plans the same count (the look-ahead and the
 *     record agree with play).
 *   - Spring, the regular season (the trade deadline is the season) and, from r319 (§122.217), the postseason; the
 *     winter keeps its own pace. Important only plays the Normal plan (the staff take the optional ones); Hardcore its own.
 *   - A short day sends fewer (the user's choice): the plan is a ceiling for what's drawn, never filler.
 *
 * PURE: no StateManager.
 */
import { DAY_PLAN, PHASE, MESSAGE_MODES } from '../data/constants.js';
import { dice, diceSeed } from './Dice.js';

const IN_PLAN = new Set([PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE,
  PHASE.WILD_CARD, PHASE.FIRST_ROUND, PHASE.DIVISION_SERIES, PHASE.WORLD_SERIES]);   // r319 §122.217 the postseason too

/** The local calendar day of a time ('2027-04-09'). */
export function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Does the plan run now? */
export const planRuns = (state) => IN_PLAN.has(state?.phase);

/** Whose ranges: Hardcore's, or Normal's (Normal and Important only). */
export const planOf = (state) => (state?.settings?.messageMode === MESSAGE_MODES.HARDCORE ? 'hardcore' : 'normal');

/**
 * r322 §122.221 Hardcore's pace: how much more often the messages that come by choice come (1 in Normal and Important
 * only). Their gaps are divided by it, their budgets and chances multiplied. Real events aren't paced.
 */
export const paceOf = (state) => (planOf(state) === 'hardcore' ? DAY_PLAN.hardcorePace : 1);
/** A gap in days at the mode's pace (whole days, at least one). */
export const pacedGap = (state, days) => (days > 0 ? Math.max(1, Math.round(days / paceOf(state))) : days);
/** A chance at the mode's pace (at most 1). */
export const pacedChance = (state, p) => Math.min(1, p * paceOf(state));

/**
 * The count a day plans: { n, heavy }. `kind`: 'home' | 'road' | 'off'; `key`: the day (dayKey).
 */
export function dayTarget(state, kind, key) {
  const range = DAY_PLAN[planOf(state)][kind] || DAY_PLAN.normal[kind];
  const rand = dice(diceSeed(state), 'day-plan', key);
  let n = range[0] + Math.floor(rand() * (range[1] - range[0] + 1));
  const heavy = rand() < DAY_PLAN.heavy.chance;
  if (heavy) n += DAY_PLAN.heavy.add[0] + Math.floor(rand() * (DAY_PLAN.heavy.add[1] - DAY_PLAN.heavy.add[0] + 1));
  return { n, heavy };
}

/**
 * The messages a day already has: those that came that day and those waiting to come that day. Every one counts
 * (the user's choice), the staff's in Important only too (they're the same day as Normal's).
 */
export function onDay(state, key) {
  let n = 0;
  for (const c of state?.inbox || []) if (Number.isFinite(c?.arrivedAtMs) && dayKey(c.arrivedAtMs) === key && !isOutcomeWord(c)) n++;
  for (const c of state?.scheduledCards || []) if (Number.isFinite(c?.deliverAtMs) && dayKey(c.deliverAtMs) === key && !isOutcomeWord(c)) n++;
  return n;
}

/**
 * r403 §122.301 the word of how something turned out (a backfire, a good surprise, an outcome promise): not counted
 * toward the day (the user's choice, Dec 17: it adds to the day rather than taking a set's place; more messages are
 * welcome). A new decision still counts.
 */
export function isOutcomeWord(c) {
  return !!(c?._backfire || c?._goodLuck || c?._raw?._backfire || c?._raw?._goodLuck
    || c?._promiseKind === 'outcome' || c?._promiseRec?.kind === 'outcome'
    || /^owner_(reach|warn|fire)$/.test(c?._promiseKind || c?._promiseRec?.kind || ''));   // (r434 §122.333 the owner's notes to a GM who isn't there: they add to the day, they don't take a set's place)
}

/**
 * Room left on a day: { key, target, heavy, already, room }.
 */
export function roomOn(state, kind, atMs) {
  const key = dayKey(atMs);
  const { n, heavy } = dayTarget(state, kind, key);
  const already = onDay(state, key);
  return { key, kind, target: n, heavy, already, room: Math.max(0, n - already) };
}
