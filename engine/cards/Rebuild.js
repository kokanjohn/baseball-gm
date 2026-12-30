/**
 * r443 §122.343 A message is written when it is planned and delivered when it is due, and the world moves between. A card
 * that quotes the world (a forecast, a price from it, a time) carries `_rebuild: <kind>` and is written again as it is
 * released, from the world then, so what it says is what the radar and the clock say when the GM reads it.
 *
 * Never a drop: a rebuilder returns a card (the offer again with fresh numbers, or, when the reason for it has passed,
 * a word saying so). `rebuildDue(state, cards)` is called from the release funnel (FirstMoments._releaseDue).
 */
import { rebuildFieldPrep } from './WeatherCards.js';

const REBUILDERS = { field_prep: rebuildFieldPrep };

export const REBUILD_KINDS = Object.keys(REBUILDERS);

export function rebuildDue(state, due) {
  return due.map(c => {
    const f = c?._rebuild && REBUILDERS[c._rebuild];
    if (!f || c._rebuilt) return c;
    try { return f(state, c, c.deliverAtMs) || c; } catch (e) { if (globalThis.__REBUILD_DEBUG) console.error("rebuild", c._rebuild, e); return c; }   // (a rebuilder that can't read the world: the first draft stands)
  });
}
