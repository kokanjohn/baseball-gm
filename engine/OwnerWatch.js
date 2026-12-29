/**
 * engine/OwnerWatch.js — r433 §122.332, r434 §122.333 (§122.330) the owner notices a GM who isn't there.
 *
 * What starts the clock: a decision that was the GM's to make (it has a GM reason, §122.214) and that lapsed, or that
 * the staff or the manager covered, while the app sat untouched: the app counts as "in use" if it was touched within
 * `OWNER_WATCH.idleMs` of the moment the decision lapsed. What clears it: the GM answers any decision of that kind.
 * Real days, the same all year. The ladder: the owner writes (reaching out), then warns, then the next decision to
 * lapse after the warning (it always counts) ends it. Each warning is a strike; strikes shorten the leash and fade.
 *
 * state.ownerWatch = { sinceMs, lapses, lapsed: [{ from, subject, atMs }], lastActiveMs, strikes, cleanSinceMs,
 *                      reachedMs, warnedMs, firedMs }
 *
 * PURE: no StateManager. Each writer takes a draft (inside a mutate); `status` takes the state.
 */
import { OWNER_WATCH } from '../data/constants.js';
import { isDecision, gmReason } from './GmLine.js';

const DAY = 86_400_000;

/** Is it a decision the GM had to make (so that leaving it counts)? */
export function isGmDecision(card) {
  if (!card || card._live || card.isCompose) return false;
  if (card._leagueNews || card._starNews) return false;   // r437 §122.336 optional scouting news the GM switched on or starred: ignoring it is no neglect
  return isDecision(card) && !!gmReason(card).reason;
}

const _w = (draft) => (draft.ownerWatch ||= { sinceMs: null, lapses: 0, lapsed: [], lastActiveMs: null, strikes: 0, cleanSinceMs: null, reachedMs: null, warnedMs: null, firedMs: null, reachQueued: false, warnQueued: false });

/** The app is in use (the page is open and showing). Call after the catch-up, never before it. */
export function touch(draft, atMs) {
  const w = _w(draft);
  // r437 §122.336 a save from before: scouting items that lapsed (r433-r436) don't count. With nothing else on the list and
  // no warning sent, the clock was theirs alone: it stops.
  if (w.lapsed?.some(e => /scouting/i.test(String(e.from || '')))) {
    w.lapsed = w.lapsed.filter(e => !/scouting/i.test(String(e.from || '')));
    if (!w.lapsed.length && Number.isFinite(w.sinceMs) && !Number.isFinite(w.warnedMs) && !Number.isFinite(w.firedMs)) {
      w.sinceMs = null; w.lapses = 0; w.reachedMs = null; w.reachQueued = false; w.warnQueued = false;
    }
  }
  if (!Number.isFinite(w.lastActiveMs) || atMs > w.lastActiveMs) w.lastActiveMs = atMs;
}

/** A line of the owner's notes about a decision: who was waiting and what about. */
const _entry = (card, atMs) => ({ from: String(card.sender || 'Front Office'), subject: String(card.subject || '').slice(0, 70), atMs });

/**
 * A decision lapsed at `atMs` (unanswered, or covered by someone). Before a warning it counts only while the app sat
 * untouched; after one it always counts, and it ends the job. Returns false (it didn't count), true (it counted),
 * 'started' (it counted and started the clock) or 'fired' (it ended the job).
 */
export function noteLapse(draft, card, atMs) {
  if (!isGmDecision(card)) return false;
  const w = _w(draft);
  // after the warning: a decision that reached the GM after it (delivered after it) and lapsed
  const warned = Number.isFinite(w.warnedMs) && atMs > w.warnedMs && (card.deliverAtMs == null || card.deliverAtMs > w.warnedMs);
  if (!warned && Number.isFinite(w.lastActiveMs) && atMs - w.lastActiveMs < OWNER_WATCH.idleMs) return false;   // the GM was around
  w.lapses++;
  w.lapsed = [...(w.lapsed || []), _entry(card, atMs)].slice(-OWNER_WATCH.listMax);
  if (warned) { if (!Number.isFinite(w.firedMs)) { w.firedMs = atMs; return 'fired'; } return true; }
  if (!Number.isFinite(w.sinceMs)) {
    // the clock starts: a strike fades for each real month with it not running
    if (w.strikes > 0 && Number.isFinite(w.cleanSinceMs)) w.strikes = Math.max(0, w.strikes - Math.floor((atMs - w.cleanSinceMs) / (OWNER_WATCH.forgiveDays * DAY)));
    w.sinceMs = atMs; w.reachedMs = null; w.warnedMs = null; w.cleanSinceMs = null; w.reachQueued = false; w.warnQueued = false;
    w.lapses = 1; w.lapsed = [_entry(card, atMs)];
    return 'started';
  }
  return true;
}

/** The GM answered a decision: the clock, the warning and the list clear (the strikes stay, and start to fade). */
export function noteAnswer(draft, card, atMs) {
  if (!isGmDecision(card)) return false;
  const w = _w(draft);
  if (w.sinceMs == null && !w.lapses) return false;
  w.sinceMs = null; w.lapses = 0; w.lapsed = []; w.reachedMs = null; w.warnedMs = null; w.reachQueued = false; w.warnQueued = false;
  w.cleanSinceMs = Number.isFinite(atMs) ? atMs : w.cleanSinceMs;
  return true;
}

/** The owner's note went out: reaching out, or the formal warning (a strike). */
export function noteSent(draft, kind, atMs) {
  const w = _w(draft);
  if (kind === 'reach') w.reachedMs = atMs;
  else if (kind === 'warn') { w.warnedMs = atMs; w.strikes = (w.strikes || 0) + 1; }
}

/** Days until the owner writes: an impatient owner sooner, a patient one later (the owner's patience, §78.4). */
export function speakAfterDays(patience) {
  const { min, max, patienceLow, patienceHigh } = OWNER_WATCH.speakDays;
  const t = Math.min(1, Math.max(0, (patience - patienceLow) / (patienceHigh - patienceLow)));
  return min + (max - min) * t;
}

/** How tight the leash is: 0 (no strike so far), 1 (one), 2 (two or more). */
export const tierOf = (strikes) => Math.min(2, Math.max(0, strikes || 0));
const _leash = (strikes) => OWNER_WATCH.leash[tierOf(strikes)];

/** When the clock started now would have the owner write, and warn: [days, days after that]. */
export function waits(patience, strikes) {
  const f = _leash(strikes), min = OWNER_WATCH.minDays;
  return { speak: Math.max(min, speakAfterDays(patience) * f), warn: Math.max(min, OWNER_WATCH.warnDays * f) };
}

/**
 * Where the clock stands at `nowMs`: phase 'none' (not running) | 'quiet' (running; the owner hasn't spoken yet) |
 * 'reached' (he has written) | 'warned' (the warning is out: the next lapse ends it) | 'fire' (it has).
 */
export function status(state, nowMs, patience) {
  const w = state?.ownerWatch;
  if (!w || !Number.isFinite(w.sinceMs)) return { phase: 'none', days: 0, speakAtMs: null, warnAtMs: null };
  const { speak, warn } = waits(patience, w.strikes);
  const speakAtMs = w.sinceMs + speak * DAY, warnAtMs = speakAtMs + warn * DAY;
  const days = (nowMs - w.sinceMs) / DAY;
  const phase = Number.isFinite(w.firedMs) ? 'fire' : Number.isFinite(w.warnedMs) ? 'warned' : Number.isFinite(w.reachedMs) ? 'reached' : 'quiet';
  return { phase, days, speakAtMs, warnAtMs };
}
