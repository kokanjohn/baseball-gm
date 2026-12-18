/**
 * ui/components/radar-worker.js
 * §100 (step 2a) Builds radar frames off the main thread (a module worker).
 * Messages in:
 *   { type: 'context', ctx: { seed, region, cal, tzMin } }
 *   { type: 'frames', gen, items: [{ key, frame, grid }] }   — newest gen wins
 * Messages out:
 *   { type: 'frame', gen, key, frame }   (frame.data transferred)
 *   { type: 'frames', gen, items: [{ key, frame }] }   (r416 a frame's tiles, built together)
 *   { type: 'done', gen } | { type: 'error', gen, key, message }
 * Frames are built one at a time, yielding between them so a newer request
 * (a zoom or loop change) cancels the rest of an older one.
 */

import { regionMap } from '../../engine/WeatherMap.js';
import { buildFrame } from '../../engine/RadarFrames.js';
import { buildTiles } from '../../engine/RadarTiles.js';   // r414 §122.312 a tile ({ key, frame, tile }) as well as a frame

let base = null;
let latestGen = 0;

const tick = () => new Promise(r => setTimeout(r, 0));

self.onmessage = async (e) => {
  const m = e.data || {};
  if (m.type === 'context') {
    base = { ...m.ctx, map: regionMap(m.ctx.region) };
    return;
  }
  if (m.type !== 'frames' || !base) return;
  latestGen = m.gen;
  // (r414 §122.312 a yield every few milliseconds of work, not between every item: a loop in tiles is many small
  //  items, and each setTimeout(0) costs a few milliseconds of nothing)
  let since = -Infinity;
  // (r416 §122.314 a frame's tiles in a row are built together: one pass over the weather for all of them)
  const groups = [];
  for (const it of m.items) {
    const g = groups[groups.length - 1];
    if (it.tile && g && g[0].tile && g[0].frame.t === it.frame.t && g[0].frame.issueMs === it.frame.issueMs && g[0].tile.level === it.tile.level) g.push(it);
    else groups.push([it]);
  }
  for (const g of groups) {
    if (performance.now() - since > 12) { await tick(); since = performance.now(); }
    if (m.gen !== latestGen) return;          // superseded
    try {
      const built = g[0].tile ? buildTiles(base, g[0].frame, g.map(it => it.tile)) : [buildFrame(base, g[0].frame, g[0].grid)];
      // (one message for the lot: a frame's tiles arrive together)
      if (built.length === 1) self.postMessage({ type: 'frame', gen: m.gen, key: g[0].key, frame: built[0] }, [built[0].data.buffer]);
      else self.postMessage({ type: 'frames', gen: m.gen, items: built.map((frame, n) => ({ key: g[n].key, frame })) }, built.map(f => f.data.buffer));
    } catch (err) {
      for (const it of g) self.postMessage({ type: 'error', gen: m.gen, key: it.key, message: String(err?.message || err) });
    }
  }
  if (m.gen === latestGen) self.postMessage({ type: 'done', gen: m.gen });
};
