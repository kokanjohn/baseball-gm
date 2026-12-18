#!/usr/bin/env node
/**
 * check-radar-tiles.mjs — r414 §122.312 the radar's rain in tiles (phase 2 of pinch and pan, §122.311's plan).
 *   1. the levels: every width from the closest to the whole map gets enough cells across, and each level halves.
 *   2. the truth: a view put together from tiles is cell for cell what the weather says at those points (radarField
 *      over the same box) — across tile edges too, so no seams — at every level, now and in the forecast.
 *   3. the tiles cover the view, nearest first; a missing tile is filled from a coarser level (softer, never wrong
 *      about where it rains), else left empty, and the picture says it isn't complete.
 *   4. the cost: a phone-sized view at each preset's width, and at the closest, builds in a sensible time.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { weatherContext } from '../../engine/WeatherClimate.js';
import { radarField, forecastContext } from '../../engine/WeatherSystems.js';
import { frameTimes, packLevel, RADAR_SPANS_KM, RADAR_SPAN_MIN_KM, RADAR_SPAN_MAX_KM } from '../../engine/RadarFrames.js';
import { LEVELS_KM, TILE_CELLS, MIN_ACROSS, levelFor, tilesFor, tileBounds, buildTile, buildTiles, tileKey, composeTiles, viewBounds } from '../../engine/RadarTiles.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };

console.log('The levels');
const spans = []; for (let s = RADAR_SPAN_MIN_KM; s <= RADAR_SPAN_MAX_KM; s *= 1.07) spans.push(s);
const across = spans.map(s => s / LEVELS_KM[levelFor(s)]);
check(`every width from ${RADAR_SPAN_MIN_KM} to ${RADAR_SPAN_MAX_KM} km has ${MIN_ACROSS}+ cells across, and never more than twice that`,
  across.every(a => a >= MIN_ACROSS && a <= 2 * MIN_ACROSS + 1), across.map(a => Math.round(a)).join(' '));
check('each level is half the one before', LEVELS_KM.every((c, i) => i === 0 || Math.abs(LEVELS_KM[i - 1] / c - 2) < 1e-9));
check('the presets: Metro and Ballpark at least as sharp as before (200 across), Region at 150 (under 3 px a cell on a phone)', RADAR_SPANS_KM.every((s, z) => s / LEVELS_KM[levelFor(s)] >= (z === 0 ? 150 : 200)));

seedRandom(11);
clock.set(Date.UTC(2026, 5, 14, 20));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'normal' });
const base = weatherContext(SM.get());
const fr = frameTimes(clock.get(), 'next6h');
// A moment with rain about: the frame with the most wet cells over the whole map, now and in the forecast.
const wet = (f) => { const ctx = f.forecast ? forecastContext(base, f.issueMs) : base; const r = radarField(ctx, f.t, { x0: -420, y0: -420, x1: 420, y1: 420 }, 7); return r.dbz.filter(Number.isFinite).length; };
const now = fr[0], later = [...fr.slice(1)].sort((a, b) => wet(b) - wet(a))[0];
check(`there is rain to look at (now ${wet(now)} wet cells, the forecast ${wet(later)})`, wet(now) + wet(later) > 50);

console.log('The truth, and no seams');
const store = new Map();
const getter = (f) => (L, i, j) => store.get(tileKey(base, f, { level: L, i, j })) || null;
const fill = (f, tiles) => { const todo = tiles.filter(t => !store.has(tileKey(base, f, t))); buildTiles(base, f, todo).forEach((tile, n) => store.set(tileKey(base, f, todo[n]), tile)); };   // (r416 together, as the worker builds them)
let bad = 0, cells = 0, wetCells = 0, edges = 0;
for (const f of [now, later]) {
  const ctx = f.forecast ? forecastContext(base, f.issueMs) : base;
  for (const [cx, cy, spanKm] of [[0, 0, 720], [37, -55, 240], [-120, 80, 150], [5, 3, 64], [60, -20, 24], [0, 0, 840]]) {
    const view = { cx, cy, spanKm }, aspect = 0.55, L = levelFor(spanKm);
    fill(f, tilesFor(view, aspect, L));
    const pic = composeTiles(view, aspect, L, f, getter(f));
    const ref = radarField(ctx, f.t, { x0: pic.x0, y0: pic.y0, x1: pic.x1, y1: pic.y1 }, pic.cellKm);
    if (ref.nx !== pic.nx || ref.ny !== pic.ny) { bad++; continue; }
    for (let k = 0; k < pic.data.length; k++) {
      const want = packLevel(ref.dbz[k], ref.kind[k]);
      cells++; if (want) wetCells++;
      if (pic.data[k] !== want) bad++;
    }
    // (cells on a tile edge: a column or row where one tile ends and the next starts)
    const side = TILE_CELLS * LEVELS_KM[L];
    if (Math.floor(pic.x0 / side) !== Math.floor((pic.x1 - 1e-9) / side)) edges++;
    check(`${spanKm} km at (${cx}, ${cy}), ${f.forecast ? 'forecast' : 'now'}: complete from its own level`, pic.complete);
  }
}
check(`every cell is the weather's own answer (${cells} cells, ${wetCells} wet, ${edges} views across tile edges; ${bad} off)`, bad <= cells * 1e-4 && wetCells > 0 && edges > 0);

{ // r416 §122.314 built together or one at a time: the same tiles
  const ts = tilesFor({ cx: 33, cy: -41, spanKm: 150 }, 0.6, levelFor(150));
  const tog = buildTiles(base, later, ts), one = ts.map(t => buildTile(base, later, t));
  check(`a frame's tiles built together are the same as one at a time (${ts.length} tiles, ${tog.reduce((n, t) => n + t.data.filter(Boolean).length, 0)} wet cells)`,
    tog.every((t, n) => t.i === one[n].i && t.j === one[n].j && t.data.every((x, k) => x === one[n].data[k])));
}
console.log('Covering the view');
const v = { cx: 10, cy: -30, spanKm: 100 }, aspect = 390 / 700, L = levelFor(v.spanKm), ts = tilesFor(v, aspect, L), vb = viewBounds(v, aspect);
const covered = ts.reduce((a, t) => { const b = tileBounds(t); return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }; }, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
check(`the tiles cover the view (${ts.length} tiles at ${LEVELS_KM[L]} km cells)`, covered.x0 <= vb.x0 && covered.y0 <= vb.y0 && covered.x1 >= vb.x1 && covered.y1 >= vb.y1);
const d0 = (t) => { const b = tileBounds(t); return Math.hypot((b.x0 + b.x1) / 2 - v.cx, (b.y0 + b.y1) / 2 - v.cy); };
check('…the one under the centre first', d0(ts[0]) === Math.min(...ts.map(d0)));
// A view whose own tiles aren't built: the coarser level stands in, then nothing.
const f = later, ctxF = forecastContext(base, f.issueMs);
const wetAt = (() => { const r = radarField(ctxF, f.t, { x0: -400, y0: -400, x1: 400, y1: 400 }, 8); let best = -1, k0 = 0; r.dbz.forEach((d, k) => { if (d > best) { best = d; k0 = k; } }); return [-400 + ((k0 % r.nx) + 0.5) * 8, 400 - (Math.floor(k0 / r.nx) + 0.5) * 8]; })();
const fine = { cx: wetAt[0], cy: wetAt[1], spanKm: 60 }, Lf = levelFor(fine.spanKm);
fill(f, tilesFor(fine, aspect, Lf - 1));
const soft = composeTiles(fine, aspect, Lf, f, (L2, i, j) => (L2 === Lf ? null : getter(f)(L2, i, j)));
const sharp = (fill(f, tilesFor(fine, aspect, Lf)), composeTiles(fine, aspect, Lf, f, getter(f)));
const none = composeTiles(fine, aspect, Lf, f, () => null);
const wetOf = (p) => p.data.reduce((n, x) => n + (x ? 1 : 0), 0);
check(`missing tiles: a coarser level stands in (${wetOf(soft)} wet cells, the sharp picture ${wetOf(sharp)}), and it says it isn't complete`,
  !soft.complete && sharp.complete && wetOf(sharp) > 0 && wetOf(soft) > 0 && soft.sig !== sharp.sig);
// r415 §122.313 zooming out: only the closer look's tiles are built; they stand in, at their own cells, until the
// wider view's come
const wide = composeTiles({ ...fine, spanKm: fine.spanKm * 2 }, aspect, levelFor(fine.spanKm * 2), f, (L2, i, j) => (L2 === Lf ? getter(f)(L2, i, j) : null));
check(`zooming out: the closer look's tiles stand in (${wetOf(wide)} wet cells), and it says it isn't complete`, wetOf(wide) > 0 && !wide.complete && levelFor(fine.spanKm * 2) < Lf);
check('…with nothing built, nothing is drawn (never rain that isn\'t there)', wetOf(none) === 0 && !none.complete);
// The coarse picture never puts rain where the coarser level's own cell has none.
const cR = radarField(ctxF, f.t, { x0: soft.x0, y0: soft.y0, x1: soft.x1, y1: soft.y1 }, LEVELS_KM[Lf - 1]);
check('…the stand-in is the coarser level\'s own cells', soft.data.every((x, k) => {
  if (!x) return true;
  const xk = soft.x0 + ((k % soft.nx) + 0.5) * soft.cellKm, yk = soft.y1 - (Math.floor(k / soft.nx) + 0.5) * soft.cellKm;
  const c = LEVELS_KM[Lf - 1], q = Math.floor(xk / c) - Math.round(cR.x0 / c), r = Math.round(cR.y1 / c) - 1 - Math.floor(yk / c);
  return q < 0 || r < 0 || q >= cR.nx || r >= cR.ny || packLevel(cR.dbz[r * cR.nx + q], cR.kind[r * cR.nx + q]) === x;
}));

console.log('The cost');
for (const spanKm of [...RADAR_SPANS_KM, RADAR_SPAN_MIN_KM]) {
  const view = { cx: 0, cy: 0, spanKm }, L2 = levelFor(spanKm), tiles = tilesFor(view, 390 / 700, L2);
  const t0 = performance.now();
  buildTiles(base, { ...later, t: later.t + 60_000 * 7 }, tiles);   // (a moment not built yet, its tiles together)
  const ms = performance.now() - t0;
  check(`${spanKm} km across: ${tiles.length} tiles, ${Math.round(ms)} ms for the frame`, ms < 4000);
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
