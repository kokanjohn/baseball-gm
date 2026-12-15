/**
 * engine/Atmosphere.js — r387 §122.288 every change to the park's atmosphere, in one place (pure: works on the draft it
 * is given). The user's note (Dec 14): normal answers took the park to 99 by the third spring game. Every answer, event,
 * upgrade and night at the park that moves it comes through here, each with what moved it (`source`).
 *
 * r388 step 2, how much a change counts (ATMO): a gain counts less the higher the park already is (all of it under 70,
 * ¾ to 80, ½ to 90, ⅛ to 95, 1/16 above), climbing band by band; a loss counts in full; in spring every change counts
 * half. The park shows whole numbers; the fraction carries to the next change (`userTeam._atmoCarry`).
 *
 * r389 step 3, a repeat boost wears off (ATMO_KINDS): a gain of the same kind as one in the last 7 days counts half,
 * a third or more a quarter. Six kinds, by who brings it: deals (tickets, marketing, sponsors), fans, community,
 * comfort (the park's operations, food, the field), press, and the club's own (the owner, the manager, the players).
 * Kept per kind: when each gain came (`userTeam._atmoBoosts`).
 *
 *   changeAtmosphere(draft, delta, { source, kind, card, atMs })  → the change made to the shown number
 *   gainAt(from, raw)                                             → what a raw gain is worth from a level
 *   kindOf(card)                                                  → a message's boost kind
 *   newSeasonAtmosphere(draft, start)                             → { from, to } (r390: a new season's crowd)
 *
 * r390 step 4, a new season: the park moves ATMO.newSeason of the way back toward the club's starting level (a new
 * year's crowd; last year's buzz fades a little, or last year's gloom). The Ticket Office says so in a message the same
 * day (GameEngine): the atmosphere never moves without one (the user's rule, Dec 15).
 */
import { ATMO, ATMO_KINDS, PHASE } from '../data/constants.js';
import { clockNow } from './Clock.js';

const SENDER_KIND = new Map(Object.entries(ATMO_KINDS.bySender).flatMap(([k, xs]) => xs.map(x => [x, k])));
/** A message's boost kind: by who brings it (its department or party); the club's own otherwise. */
export function kindOf(card) {
  const raw = card?._raw || card || {};
  if (raw._atmoKind) return raw._atmoKind;
  const from = card?._from || raw.from || card?.from || '';
  return SENDER_KIND.get(from) || ATMO_KINDS.other;
}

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
  if (d > 0) {
    // r389 a repeat of the same kind within the week counts less (only a gain; a gain with no kind counts in full)
    const kind = o.kind || (o.card ? kindOf(o.card) : null);
    if (kind) {
      const at = Number.isFinite(o.atMs) ? o.atMs : clockNow();
      const since = at - ATMO_KINDS.days * 86_400_000;
      const seen = (u._atmoBoosts?.[kind] || []).filter(t => t > since && t <= at);
      d *= ATMO_KINDS.repeat[Math.min(seen.length, ATMO_KINDS.repeat.length - 1)];
      u._atmoBoosts = { ...(u._atmoBoosts || {}), [kind]: [...seen, at].slice(-5) };
    }
    d = gainAt(exact, d);
  }
  const target = Math.max(0, Math.min(100, exact + d));
  const shown = clamp(Math.trunc(target + 1e-9));
  u.atmosphere = shown;
  u._atmoCarry = (shown >= 100 || shown <= 0) ? 0 : Math.round((target - shown) * 1000) / 1000;
  return shown - before;
}

/** r390 a new season: ATMO.newSeason of the way back toward `start` (the club's starting level). */
export function newSeasonAtmosphere(draft, start) {
  const u = draft?.userTeam;
  if (!u || !Number.isFinite(start)) return null;
  const from = u.atmosphere ?? 50;
  const exact = from + (u._atmoCarry || 0);
  const target = Math.max(0, Math.min(100, exact + (start - exact) * ATMO.newSeason));
  u.atmosphere = Math.max(0, Math.min(100, Math.round(target)));
  u._atmoCarry = 0;
  u._atmoBoosts = {};
  return { from, to: u.atmosphere };
}

