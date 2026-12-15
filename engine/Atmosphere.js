/**
 * engine/Atmosphere.js — r387 §122.288 every change to the park's atmosphere, in one place (pure: works on the draft it
 * is given). The user's note (Dec 14): normal answers took the park to 99 by the third spring game. Every answer, event,
 * upgrade and night at the park that moves it comes through here, each with what moved it (`source`), so how much a
 * change counts can be judged in one place (the steps of §122.288 build on this).
 *
 *   changeAtmosphere(draft, delta, { source, kind, atMs })  → the change made (a number)
 */

const clamp = (v) => Math.max(0, Math.min(100, v));

/**
 * Move the user's park atmosphere by `delta`, kept within 0–100. Returns the change made.
 * @param {object} draft   a state (a StateManager draft)
 * @param {number} delta   the change asked for
 * @param {object} [o]     { source: what moved it ('answer', 'event', 'upgrade', …), kind: the boost's kind, atMs }
 */
export function changeAtmosphere(draft, delta, o = {}) {
  const u = draft?.userTeam;
  if (!u || !Number.isFinite(delta) || delta === 0) return 0;
  const before = u.atmosphere ?? 50;
  u.atmosphere = clamp(before + delta);
  return u.atmosphere - before;
}
