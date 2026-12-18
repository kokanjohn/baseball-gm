/**
 * ui/components/RadarFrameSource.js
 * §100 (step 2a) Where the radar screen gets its frames: asks the radar worker
 * to build them (off the main thread), keeps the ones built in a cache, and
 * hands them over as they arrive. Falls back to building on the main thread
 * in small slices when workers aren't available.
 *
 *   const src = createFrameSource({ onFrame: (key, frame) => …, onDone: () => … });
 *   src.setContext(state);                         // the save's weather
 *   src.request(frames, grid, { first: index });   // a loop at a zoom; returns keys
 *   src.get(key);                                  // a built frame, or null
 *   src.dispose();
 *
 * r414 §122.312 (the radar, phase 2) a view in tiles: the frames of a loop for any view, put together from tiles
 * (engine/RadarTiles.js) — only the tiles not built yet are asked for, the frame on screen first, the tile under the
 * centre first. The keys are one per frame, as before; onFrame says a frame is complete, onPartial that a tile of it
 * came (so the one on screen can fill in), and get(key) is the frame from the tiles there are (a coarser level's
 * standing in for one still to come).
 *   src.requestView(frames, { cx, cy, spanKm }, aspect, { first });   // returns keys
 */

import { weatherContext } from '../../engine/WeatherClimate.js';
import { buildFrame, frameKey } from '../../engine/RadarFrames.js';
import { levelFor, tilesFor, tileKey, composeTiles, buildTiles } from '../../engine/RadarTiles.js';   // r414 §122.312
import { regionMap } from '../../engine/WeatherMap.js';

const CACHE_BYTES = 24 * 1024 * 1024;   // ~200 frames at 200×260 (r416 or some 24,000 tiles of 32×32: a loop at several levels)
const _cache = new Map();                // key → frame (shared by every source: frames don't depend on who asked)
let _cacheBytes = 0;

function _remember(key, frame) {
  if (_cache.has(key)) return;
  _cache.set(key, frame);
  _cacheBytes += frame.data.byteLength;
  while (_cacheBytes > CACHE_BYTES && _cache.size > 1) {
    const [k, f] = _cache.entries().next().value;
    _cache.delete(k); _cacheBytes -= f.data.byteLength;
  }
}

export function createFrameSource({ onFrame = () => {}, onDone = () => {}, onPartial = () => {}, useWorker = true } = {}) {
  let worker = null, base = null, gen = 0, disposed = false, fallbackTimer = null, pending = null;
  let vw = null;   // r414 the view asked for: { gen, view, aspect, level, frames, tiles: [[tileKey]], byTile: Map(tileKey → [frame index]), done: Set }
  // r414 §122.312 a small pool of workers (two where the phone has the cores), the tiles shared out between them, so a
  // loop in tiles comes in at least as fast as the one-box frames did. `worker` stands for the pool: a context goes
  // to each; a request's items are dealt out, and it's done when every one of them says so.
  if (useWorker && typeof Worker !== 'undefined') {
    try {
      const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
      const pool = Array.from({ length: cores >= 4 ? 2 : 1 }, () => new Worker(new URL('./radar-worker.js', import.meta.url), { type: 'module' }));
      const dones = new Map();   // gen → workers finished
      const onmessage = (e) => {
        const m = e.data || {};
        if (disposed || m.gen !== gen) return;
        if (m.type === 'frame' || m.type === 'frames') {
          const items = m.type === 'frame' ? [{ key: m.key, frame: m.frame }] : m.items;
          for (const it of items) _remember(it.key, it.frame);
          if (pending) { const got = new Set(items.map(it => it.key)); pending.todo = pending.todo.filter(it => !got.has(it.key)); }
          _arrivedAll(items.map(it => it.key));
        } else if (m.type === 'done') {
          const n = (dones.get(m.gen) || 0) + 1;
          dones.set(m.gen, n);
          if (n >= pool.length) { dones.delete(m.gen); pending = null; onDone(); }
        }
        else if (m.type === 'error') console.warn('[radar] frame failed:', m.message);
      };
      const onerror = (e) => {
        if (!worker) return;
        console.warn('[radar] worker unavailable, building on the main thread', e?.message || '');
        worker = null;
        pool.forEach(w => { try { w.terminate(); } catch { /* gone */ } });
        // Whatever it hadn't finished is built here instead.
        if (pending && pending.gen === gen && !disposed) _fallback(gen, pending.todo);
      };
      pool.forEach(w => { w.onmessage = onmessage; w.onerror = onerror; });
      worker = {
        size: pool.length,
        postMessage(msg) {
          if (msg.type !== 'frames') { pool.forEach(w => w.postMessage(msg)); return; }
          // (dealt out a frame at a time, so each worker builds a frame's tiles together)
          const fk = (it) => `${it.frame.t}|${it.frame.issueMs ?? ''}`;
          const order = [...new Set(msg.items.map(fk))];
          pool.forEach((w, n) => w.postMessage({ ...msg, items: msg.items.filter(it => order.indexOf(fk(it)) % pool.length === n) }));
        },
        terminate() { pool.forEach(w => w.terminate()); },
      };
    } catch { worker = null; }
  }

  const api = {
    get usesWorker() { return !!worker; },

    setContext(state) {
      const ctx = weatherContext(state);
      const params = { seed: ctx.seed, region: ctx.region, cal: ctx.cal, tzMin: ctx.tzMin };
      if (base && JSON.stringify(params) === JSON.stringify({ seed: base.seed, region: base.region, cal: base.cal, tzMin: base.tzMin })) return;
      base = { ...params, map: regionMap(params.region) };
      if (worker) worker.postMessage({ type: 'context', ctx: params });
    },

    /** Build the frames of a loop at a zoom; the one being shown (`first`) first, then outward. */
    request(frames, grid, { first = 0 } = {}) {
      if (!base) throw new Error('RadarFrameSource: setContext first');
      gen++;
      const keys = frames.map(f => frameKey(base, f, grid));
      const order = frames.map((_, i) => i).sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
      const todo = order.filter(i => !_cache.has(keys[i])).map(i => ({ key: keys[i], frame: frames[i], grid }));
      // Already built ones are handed over at once — just after this returns,
      // so the caller knows the keys before any frame arrives.
      const ready = order.filter(i => _cache.has(keys[i])).map(i => keys[i]);
      const g0 = gen;
      queueMicrotask(() => {
        if (disposed || g0 !== gen) return;
        for (const k of ready) if (_cache.has(k)) onFrame(k, _cache.get(k));
        if (!todo.length) onDone();
      });
      if (!todo.length) return keys;
      pending = { gen, todo };
      if (worker) worker.postMessage({ type: 'frames', gen, items: todo });
      else _fallback(gen, todo);
      return keys;
    },

    /** r414 §122.312 a loop for any view, from tiles: one key a frame (see the top). */
    requestView(frames, view, aspect, { first = 0, extra = [] } = {}) {
      if (!base) throw new Error('RadarFrameSource: setContext first');
      gen++;
      const level = levelFor(view.spanKm), tiles = tilesFor(view, aspect, level);
      const keys = frames.map((_, i) => `V|${gen}|${i}`);
      const tk = frames.map(f => tiles.map(t => tileKey(base, f, t)));
      const byTile = new Map();
      tk.forEach((ks, i) => ks.forEach(k => { if (!byTile.has(k)) byTile.set(k, []); byTile.get(k).push(i); }));
      // (`got`: the tiles this view has had, present when asked or arrived since — a frame is complete by these, so a
      //  tile the cache lets go of later doesn't leave its frame waiting forever)
      vw = { gen, view: { ...view }, aspect, level, frames, keys, tiles: tk, byTile, done: new Set(), got: new Set([...byTile.keys()].filter(k => _cache.has(k))) };
      const order = frames.map((_, i) => i).sort((a, b) => Math.abs(a - first) - Math.abs(b - first));
      const todo = [], seen = new Set();
      for (const i of order) tiles.forEach((t, n) => { const k = tk[i][n]; if (!_cache.has(k) && !seen.has(k)) { seen.add(k); todo.push({ key: k, frame: frames[i], tile: t }); } });
      // (r417 §122.315 then, when the view's own are done, the tiles of `extra` views — the padded view around it, so a
      //  drag or a pinch out has rain there already — the frame on screen first; they don't count toward the frames)
      for (const x of extra) {
        const xt = tilesFor(x.view, x.aspect, x.level ?? levelFor(x.view.spanKm));
        for (const i of order) for (const t of xt) { const k = tileKey(base, frames[i], t); if (!_cache.has(k) && !seen.has(k)) { seen.add(k); todo.push({ key: k, frame: frames[i], tile: t }); } }
      }
      const g0 = gen;
      queueMicrotask(() => {
        if (disposed || g0 !== gen) return;
        for (const i of order) if (tk[i].every(k => vw.got.has(k))) { vw.done.add(i); onFrame(keys[i], null); }
        if (!todo.length) onDone();
      });
      if (!todo.length) return keys;
      pending = { gen, todo };
      if (worker) worker.postMessage({ type: 'frames', gen, items: todo });
      else _fallback(gen, todo);
      return keys;
    },

    /** r417 §122.315 a frame of the view (its key) put together for another view (the padded one) from the tiles there are. */
    getAt(key, view2, aspect2, level2 = null) {
      const [, g, i] = String(key).split('|');
      if (!vw || +g !== vw.gen) return null;
      const f = vw.frames[+i];
      return f ? composeTiles(view2, aspect2, level2 ?? levelFor(view2.spanKm), f, (L, ti, tj) => _cache.get(tileKey(base, f, { level: L, i: ti, j: tj })) || null) : null;
    },

    get(key) {
      if (String(key).startsWith('V|')) {   // (r414 a frame of the view, from its tiles)
        const [, g, i] = String(key).split('|');
        if (!vw || +g !== vw.gen) return null;
        const f = vw.frames[+i];
        return f ? composeTiles(vw.view, vw.aspect, vw.level, f, (L, ti, tj) => _cache.get(tileKey(base, f, { level: L, i: ti, j: tj })) || null) : null;
      }
      return _cache.get(key) || null;
    },

    dispose() {
      disposed = true;
      if (worker) worker.terminate();
      if (fallbackTimer) clearTimeout(fallbackTimer);
    },
  };

  /** A frame or a tile came: a frame of the old kind goes on as it is; a tile tells the frames of the view it's in. */
  function _arrived(key, frame) { if (!String(key).startsWith('T|')) onFrame(key, frame); else _arrivedAll([key]); }
  /** r416 §122.314 tiles came (a frame's, together): each frame of the view they're in hears once, not once a tile. */
  function _arrivedAll(keys) {
    const touched = new Set();
    for (const key of keys) {
      if (!String(key).startsWith('T|')) { onFrame(key, _cache.get(key)); continue; }
      if (!vw || !vw.byTile.has(key)) continue;
      vw.got.add(key);
      for (const i of vw.byTile.get(key)) touched.add(i);
    }
    for (const i of touched) {
      onPartial(vw.keys[i]);
      if (!vw.done.has(i) && vw.tiles[i].every(k => vw.got.has(k))) { vw.done.add(i); onFrame(vw.keys[i], null); }
    }
  }

  function _fallback(g, todo) {
    let i = 0;
    const step = () => {
      if (disposed || g !== gen) return;
      if (i >= todo.length) { onDone(); return; }
      // (r416 a frame's tiles together, as the worker does)
      // (`grp`, not `g`: the request's generation is `g` here)
      const it = todo[i++], grp = [it];
      while (it.tile && i < todo.length && todo[i].tile && todo[i].frame.t === it.frame.t && todo[i].frame.issueMs === it.frame.issueMs && todo[i].tile.level === it.tile.level) grp.push(todo[i++]);
      const built = it.tile ? buildTiles(base, it.frame, grp.map(x => x.tile)) : [buildFrame(base, it.frame, it.grid)];
      built.forEach((frame, n) => _remember(grp[n].key, frame));
      if (it.tile) _arrivedAll(grp.map(x => x.key)); else _arrived(it.key, built[0]);
      fallbackTimer = setTimeout(step, 0);
    };
    fallbackTimer = setTimeout(step, 0);
  }

  return api;
}

/** For tests: forget every built frame. */
export function clearFrameCache() { _cache.clear(); _cacheBytes = 0; }
