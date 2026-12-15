/**
 * engine/Atmosphere.js — r387 §122.288 every change to the park's atmosphere, in one place (pure: works on the draft it
 * is given). The user's note (Dec 14): normal answers took the park to 99 by the third spring game. Every answer, event,
 * upgrade and night at the park that moves it comes through here, each with what moved it (`source`).
 *
 * r388 step 2, how much a change counts (ATMO): a gain counts less the higher the park already is (all of it under 70,
 * ¾ to 80, ½ to 90, ⅛ to 95, 1/16 above), climbing band by band; a loss counts in full; in spring every change counts
 * half. The park shows whole numbers; the fraction carries to the next change (`userTeam._atmoCarry`).
 *
 *   changeAtmosphere(draft, delta, { source, kind, card, atMs })  → the change made to the shown number
 *   gainAt(from, raw)                                             → what a raw gain is worth from a level
 */
import { ATMO, PHASE } from '../data/constants.js';

const clamp = (v) => Math.max(0, Math.min(100, v));

/** What a raw gain is worth, climbing from `from` band by band (ATMO.gainBands). */
export function gainAt(from, raw) {
  let a = from, g = raw;
  for (const [top, share] of ATMO.gainBands) {
    if (g <= 0) break;
    if (a >= top) continue;
    const need = (top - a) / share;
    if (g <= need) { a += g * share; g = 0; } else { a = top; g -= need; }
  }
  return Math.min(100, a) - from;
}

/**
 * Move the user's park atmosphere. Returns the change made to the shown (whole) number.
 * @param {object} draft   a state (a StateManager draft)
 * @param {number} delta   the change asked for (what the answer or event says)
 * @param {object} [o]     { source: what moved it ('answer', 'event', 'upgrade', …), kind: the boost's kind, card, atMs }
 */
export function changeAtmosphere(draft, delta, o = {}) {
  const u = draft?.userTeam;
  if (!u || !Number.isFinite(delta) || delta === 0) return 0;
  const before = u.atmosphere ?? 50;
  let d = delta * (draft.phase === PHASE.SPRING_TRAINING ? ATMO.spring : 1);
  const exact = before + (u._atmoCarry || 0);
  if (d > 0) d = gainAt(exact, d);
  const target = Math.max(0, Math.min(100, exact + d));
  const shown = clamp(Math.trunc(target + 1e-9));
  u.atmosphere = shown;
  u._atmoCarry = (shown >= 100 || shown <= 0) ? 0 : Math.round((target - shown) * 1000) / 1000;
  return shown - before;
}
