/**
 * engine/OwnerWatch.js — r433 §122.332 (§122.330) the owner notices a GM who isn't there. STEP 1: the clock only.
 *
 * What starts it: a decision that was the GM's to make (it has a GM reason, §122.214) and that lapsed, or that the
 * staff or the manager covered, while the app sat untouched: the app counts as "in use" if it was touched within
 * `OWNER_WATCH.idleMs` of the moment the decision lapsed. What clears it: the GM answers any decision of that kind.
 * Real days, the same all year.
 *
 * state.ownerWatch = { sinceMs: number|null, lapses: number, lastActiveMs: number|null }
 *
 * PURE: no StateManager. Each writer takes a draft (inside a mutate); `status` takes the state.
 */
import { OWNER_WATCH } from '../data/constants.js';
import { isDecision, gmReason } from './GmLine.js';

const DAY = 86_400_000;

/** Is it a decision the GM had to make (so that leaving it counts)? */
export function isGmDecision(card) {
  if (!card || card._live || card.isCompose) return false;
  return isDecision(card) && !!gmReason(card).reason;
}

const _w = (draft) => (draft.ownerWatch ||= { sinceMs: null, lapses: 0, lastActiveMs: null });

/** The app is in use (the page is open and showing). Call after the catch-up, never before it. */
export function touch(draft, atMs) {
  const w = _w(draft);
  if (!Number.isFinite(w.lastActiveMs) || atMs > w.lastActiveMs) w.lastActiveMs = atMs;
}

/** A decision lapsed at `atMs` (unanswered, or covered by someone). Counts only while the app sat untouched. */
export function noteLapse(draft, card, atMs) {
  if (!isGmDecision(card)) return false;
  const w = _w(draft);
  if (Number.isFinite(w.lastActiveMs) && atMs - w.lastActiveMs < OWNER_WATCH.idleMs) return false;   // the GM was around
  w.lapses++;
  if (!Number.isFinite(w.sinceMs)) w.sinceMs = atMs;
  return true;
}

/** The GM answered a decision: the clock clears. */
export function noteAnswer(draft, card) {
  if (!isGmDecision(card)) return false;
  const w = _w(draft);
  if (w.sinceMs == null && !w.lapses) return false;
  w.sinceMs = null; w.lapses = 0;
  return true;
}

/** Days until the owner writes: an impatient owner sooner, a patient one later (the owner's patience, §78.4). */
export function speakAfterDays(patience) {
  const { min, max, patienceLow, patienceHigh } = OWNER_WATCH.speakDays;
  const t = Math.min(1, Math.max(0, (patience - patienceLow) / (patienceHigh - patienceLow)));
  return min + (max - min) * t;
}

/**
 * Where the clock stands at `nowMs`: phase 'none' (not running) | 'quiet' (running; the owner hasn't spoken yet) |
 * 'warn' (he has spoken: from `speakAtMs` until `fireAtMs`) | 'fire'. Step 2 writes his notes inside 'warn'.
 */
export function status(state, nowMs, patience) {
  const w = state?.ownerWatch;
  if (!w || !Number.isFinite(w.sinceMs)) return { phase: 'none', days: 0, speakAtMs: null, fireAtMs: null };
  const speakDays = speakAfterDays(patience);
  const speakAtMs = w.sinceMs + speakDays * DAY;
  const fireAtMs = speakAtMs + OWNER_WATCH.warnDays * DAY;
  const days = (nowMs - w.sinceMs) / DAY;
  const phase = nowMs >= fireAtMs ? 'fire' : nowMs >= speakAtMs ? 'warn' : 'quiet';
  return { phase, days, speakAtMs, fireAtMs };
}
