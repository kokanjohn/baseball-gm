/**
 * engine/OwnerJudge.js — r448 §122.348 the owner judges the results and the money (§122.330's neglect is OwnerWatch).
 *
 * Two strike counts, kept apart (the user, Dec 30), each with a warning before the end:
 *   Results, once a year as the season closes (`judgeSeason`): a miss of more than the owner's margin under the win target
 *     is a strike, unless the club won a postseason series. The first: the hot seat for the next season. A second strike
 *     the next season ends it. Meeting the target, or winning a series, clears the hot seat. A GM's first season counts
 *     only for a really bad miss (OWNER_JUDGE.firstSeason).
 *   Money, at the paydays (`judgeMoney`): a missed cut order is a warning. After it, another missed order, or a payday
 *     deeper in the red than at the warning with the owner ordering cuts, ends it. Clean paydays forgive the warning.
 *
 * state.ownerJudge = { hotSeat: { season, target, missedBy } | null, money: { warnedMs, warnFunds, cleanSinceMs } | null }
 * The end itself is OwnerWatch's (`ownerWatch.firedMs`, `firedFor`), so the dismissal screen and note are one path.
 *
 * PURE: no StateManager. The writers take a draft (inside a mutate).
 */
import { OWNER_JUDGE as J } from '../data/constants.js';

const DAY = 86_400_000;
const _j = (draft) => (draft.ownerJudge ||= { hotSeat: null, money: null });

/** The owner's margin (wins under the target that he lets go) for a season. */
export function marginFor(state, seasonNum) {
  const arch = state.archetype;
  let m = J.margin[arch] ?? J.margin.contender;
  if (arch === 'gambler') m += (state.userTeam?.finances?.owner?.mood || 0) / J.gamblerMoodPer;
  m = Math.max(2, Math.round(m));
  const first = !(state.seasonHistory || []).some(h => (h.seasonNum ?? 0) < seasonNum);   // (a GM's first season: no season before it)
  return first ? Math.max(m, J.firstSeason) : m;
}

/** The end: the same as neglect's (OwnerWatch), with why. */
function _fire(draft, atMs, why, detail) {
  const w = (draft.ownerWatch ||= { sinceMs: null, lapses: 0, lapsed: [], strikes: 0 });
  if (Number.isFinite(w.firedMs)) return false;
  w.firedMs = atMs; w.firedFor = why; w.firedDetail = detail;
  return true;
}

/**
 * The season just locked (the last seasonHistory entry): → { verdict: 'fired' | 'hotseat' | 'cleared' | 'still' | 'ok',
 * target, wins, missedBy, margin, saved (a series won) }.
 */
export function judgeSeason(draft, atMs) {
  const h = (draft.seasonHistory || [])[draft.seasonHistory.length - 1];
  if (!h || !Number.isFinite(h.winTarget)) return { verdict: 'ok' };
  const j = _j(draft);
  const target = h.winTarget, wins = h.wins || 0, missedBy = target - wins;
  const margin = marginFor(draft, h.seasonNum);
  const saved = (h.postseason?.roundsWon || 0) > 0;
  const out = { target, wins, missedBy, margin, saved, seasonNum: h.seasonNum };
  if (saved || missedBy <= 0) {
    const had = !!j.hotSeat; j.hotSeat = null;
    return { ...out, verdict: had ? 'cleared' : 'ok' };
  }
  if (missedBy <= margin) return { ...out, verdict: j.hotSeat ? 'still' : 'ok' };   // (under the target, inside his margin: no new strike)
  if (j.hotSeat) { _fire(draft, atMs, 'results', { ...out, hotTarget: j.hotSeat.target }); return { ...out, verdict: 'fired' }; }
  j.hotSeat = { season: (h.seasonNum || 1) + 1, target: draft.userTeam?._ownerWinTarget ?? target, missedBy };
  return { ...out, verdict: 'hotseat' };
}

/**
 * After a payday's owner review: → 'warned' (a missed order, the first), 'fired', 'forgiven', or null.
 * `review` is FinanceEngine.ownerReview's result; `funds` the club's funds after the payday.
 */
export function judgeMoney(draft, review, atMs) {
  const j = _j(draft), m = j.money;
  const funds = draft.userTeam?.finances?.funds || 0;
  const missed = review?.orderResult && !review.orderResult.met;
  if (missed) {
    if (m?.warnedMs) { _fire(draft, atMs, 'money', { kind: 'order', amountK: review.orderResult.amountK }); return 'fired'; }
    j.money = { warnedMs: atMs, warnFunds: funds, cleanSinceMs: null };
    return 'warned';
  }
  if (!m?.warnedMs) return null;
  if (review?.stage === 'cuts' && funds < Math.min(0, m.warnFunds)) { _fire(draft, atMs, 'money', { kind: 'red', funds, warnFunds: m.warnFunds }); return 'fired'; }
  const clean = funds >= 0 && review?.stage !== 'cuts' && review?.stage !== 'concerned';
  if (!clean) { m.cleanSinceMs = null; return null; }
  if (!Number.isFinite(m.cleanSinceMs)) m.cleanSinceMs = atMs;
  if (atMs - m.cleanSinceMs >= J.forgiveDays * DAY) { j.money = null; return 'forgiven'; }
  return null;
}

/** For the screens: the owner's warnings now in force. */
export function judgeStatus(state) {
  const j = state?.ownerJudge || {};
  return { hotSeat: j.hotSeat || null, moneyWarned: !!j.money?.warnedMs };
}
