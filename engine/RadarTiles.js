/**
 * engine/RadarTiles.js
 * r414 §122.312 (the radar, phase 2) The rain in tiles, as real radar apps keep it: a fixed grid over the map at a
 * few levels of detail, so any view (any centre, any width: phase 1's free view) is made of tiles already built, and
 * a pinch (phase 3) only asks for the ones it hasn't got.
 *
 *   LEVELS_KM          the cell size of each level, coarse to fine (each half the one before)
 *   levelFor(spanKm)   the level a view that wide is drawn at: the coarsest with at least MIN_ACROSS cells across
 *   tilesFor(view, aspect, level) → [{ level, i, j }] the tiles that cover a view (with a margin), nearest first
 *   tileBounds(t)      its box in km: TILE_CELLS cells a side, on a grid with a tile centred on our park (0, 0) (r416:
 *                      a view centred on a ballpark then needs an odd number of tiles across, not one more)
 *   buildTile(base, frame, t) → a tile: the frame's packed cells for that box (RadarFrames' one byte a cell)
 *   buildTiles(base, frame, tiles) → (r416) several of one frame, worked out together
 *   tileKey(base, frame, t)
 *   composeTiles(view, aspect, level, frame, get) → a frame-shaped picture of the view (RadarFrames.buildFrame's
 *       shape: x0, y0, x1, y1, cellKm, nx, ny, data, and `sig`), from the tiles there are: a missing one is filled
 *       from the nearest coarser level that has it (a softer picture until the sharp one comes), then (r415) a finer
 *       one's (zooming out: the closer look just seen), else left empty.
 *
 * Every cell is the same radarField answer at the same point whichever tile or box asks (the systems are chosen by
 * their reach, WeatherSystems.activeSystems), so tiles meet without seams and the radar stays the one truth. Pure.
 */

import { radarField, forecastContext } from './WeatherSystems.js';
import { packLevel } from './RadarFrames.js';

export const TILE_CELLS = 32;   // (r416 §122.314 small and even: little is built past the view's edges, a frame's tiles built together, buildTiles)
export const LEVELS_KM = Object.freeze([4.8, 2.4, 1.2, 0.6, 0.3, 0.15]);
export const MIN_ACROSS = 150;   // cells across the view at least (Metro and Ballpark get 200 and more, as before; Region 150)
const MARGIN = 0.06;             // a little past each edge, as the frames had

/** The level a view `spanKm` wide is drawn at. */
export function levelFor(spanKm) {
  for (let L = 0; L < LEVELS_KM.length; L++) if (spanKm / LEVELS_KM[L] >= MIN_ACROSS) return L;
  return LEVELS_KM.length - 1;
}

export function tileBounds({ level, i, j }) {
  const side = TILE_CELLS * LEVELS_KM[level];
  return { x0: (i - 0.5) * side, y0: (j - 0.5) * side, x1: (i + 0.5) * side, y1: (j + 0.5) * side };
}
const _tileAt = (km, side) => Math.floor(km / side + 0.5);   // the tile index along an axis for a point (km)
const HALF = TILE_CELLS / 2;

/** The view's box in km, with the margin: { x0, y0, x1, y1 }. aspect = width ÷ height. */
export function viewBounds(view, aspect) {
  const hw = view.spanKm * (0.5 + MARGIN), hh = (view.spanKm / Math.max(0.3, aspect)) * (0.5 + MARGIN);
  return { x0: view.cx - hw, y0: view.cy - hh, x1: view.cx + hw, y1: view.cy + hh };
}

/** The tiles covering a view at a level, the one under the centre first, then outward. */
export function tilesFor(view, aspect, level) {
  const b = viewBounds(view, aspect), side = TILE_CELLS * LEVELS_KM[level];
  const i0 = _tileAt(b.x0, side), i1 = _tileAt(b.x1 - 1e-9, side);
  const j0 = _tileAt(b.y0, side), j1 = _tileAt(b.y1 - 1e-9, side);
  const out = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out.push({ level, i, j });
  const d = (t) => { const tb = tileBounds(t); return Math.hypot((tb.x0 + tb.x1) / 2 - view.cx, (tb.y0 + tb.y1) / 2 - view.cy); };
  return out.sort((a, b2) => d(a) - d(b2));
}

/** The cache key for a tile of a frame: the save's weather, the moment, the run, the tile. */
export function tileKey(base, frame, t) {
  return ['T', base.seed, base.region, base.tzMin, base.cal.length, frame.forecast ? frame.issueMs : 'T', frame.t, t.level, t.i, t.j].join('|');
}

/** One tile of one frame: { level, i, j, t, nx, ny, data } (row 0 = north, RadarFrames' packing). */
export function buildTile(base, frame, t) {
  const ctx = frame.forecast ? forecastContext(base, frame.issueMs) : base;
  const b = tileBounds(t);
  const f = radarField(ctx, frame.t, b, LEVELS_KM[t.level]);
  const data = new Uint8Array(f.nx * f.ny);
  for (let k = 0; k < data.length; k++) data[k] = packLevel(f.dbz[k], f.kind[k]);
  return { level: t.level, i: t.i, j: t.j, t: frame.t, nx: f.nx, ny: f.ny, data };
}

/**
 * r416 §122.314 several tiles of one frame at one level, built together: the weather worked out once over the box
 * that holds them all, then cut into tiles — the same cells as one at a time (each cell is the weather's answer at
 * its own point), for one pass over the systems instead of one a tile.
 */
export function buildTiles(base, frame, tiles) {
  if (!tiles.length) return [];
  const level = tiles[0].level, c = LEVELS_KM[level];
  if (tiles.some(t => t.level !== level)) return tiles.map(t => buildTile(base, frame, t));
  const bs = tiles.map(tileBounds);
  const box = { x0: Math.min(...bs.map(b => b.x0)), y0: Math.min(...bs.map(b => b.y0)), x1: Math.max(...bs.map(b => b.x1)), y1: Math.max(...bs.map(b => b.y1)) };
  const ctx = frame.forecast ? forecastContext(base, frame.issueMs) : base;
  const f = radarField(ctx, frame.t, box, c);
  return tiles.map((t, n) => {
    const b = bs[n], q0 = Math.round((b.x0 - box.x0) / c), r0 = Math.round((box.y1 - b.y1) / c);
    const data = new Uint8Array(TILE_CELLS * TILE_CELLS);
    for (let r = 0; r < TILE_CELLS; r++) for (let q = 0; q < TILE_CELLS; q++) {
      const k = (r0 + r) * f.nx + q0 + q;
      data[r * TILE_CELLS + q] = packLevel(f.dbz[k], f.kind[k]);
    }
    return { level, i: t.i, j: t.j, t: frame.t, nx: TILE_CELLS, ny: TILE_CELLS, data };
  });
}

/**
 * The view's picture from the tiles there are. `get(level, i, j)` → a built tile of this frame, or null.
 * `sig` says how complete it is (which level filled each tile), so a renderer can tell a sharper one has come.
 */
export function composeTiles(view, aspect, level, frame, get) {
  const c = LEVELS_KM[level], b = viewBounds(view, aspect);
  const x0 = Math.floor(b.x0 / c) * c, y1 = Math.ceil(b.y1 / c) * c;
  const nx = Math.ceil((b.x1 - x0) / c), ny = Math.ceil((y1 - b.y0) / c);
  const data = new Uint8Array(nx * ny);
  const side = TILE_CELLS * c;
  // The grid's first column and row on the level's own cell grid (cell index from 0 at our park).
  const gx0 = Math.round(x0 / c), gyTop = Math.round(y1 / c);   // gyTop: the cell row just above the top edge
  const sig = [];
  const i0 = _tileAt(x0, side), i1 = _tileAt(x0 + nx * c - 1e-9, side);
  const j0 = _tileAt(y1 - ny * c, side), j1 = _tileAt(y1 - 1e-9, side);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    // This tile's cells that fall in the picture: columns qa..qb, rows (from the north) ra..rb, in picture cells.
    const tx0 = i * TILE_CELLS - HALF, tyTop = (j + 1) * TILE_CELLS - HALF;   // tile's first column, and the row above its top
    const qa = Math.max(0, tx0 - gx0), qb = Math.min(nx - 1, tx0 + TILE_CELLS - 1 - gx0);
    const ra = Math.max(0, gyTop - tyTop), rb = Math.min(ny - 1, gyTop - tyTop + TILE_CELLS - 1);
    if (qa > qb || ra > rb) continue;
    let used = -1;
    const own = get(level, i, j);
    if (own) {
      used = level;
      for (let r = ra; r <= rb; r++) {
        const tr = r - (gyTop - tyTop), tq = qa + gx0 - tx0;
        data.set(own.data.subarray(tr * TILE_CELLS + tq, tr * TILE_CELLS + tq + (qb - qa + 1)), r * nx + qa);
      }
    } else {
      // A coarser level's cells, nearest, until this one is built.
      for (let L = level - 1; L >= 0 && used < 0; L--) {
        const cc = LEVELS_KM[L], cside = TILE_CELLS * cc;
        const cache = new Map();
        const tileOf = (ci, cj) => { const k = `${ci},${cj}`; if (!cache.has(k)) cache.set(k, get(L, ci, cj)); return cache.get(k); };
        let any = false;
        for (let r = ra; r <= rb; r++) {
          const y = y1 - (r + 0.5) * c, cj = _tileAt(y, cside);
          const rr = (cj + 1) * TILE_CELLS - HALF - 1 - Math.floor(y / cc);   // row in that tile, from its north edge
          for (let q = qa; q <= qb; q++) {
            const x = x0 + (q + 0.5) * c, ci = _tileAt(x, cside);
            const ct = tileOf(ci, cj);
            if (!ct) continue;
            any = true;
            data[r * nx + q] = ct.data[rr * TILE_CELLS + (Math.floor(x / cc) - (ci * TILE_CELLS - HALF))];
          }
        }
        if (any) used = L;
      }
      // r415 §122.313 then a finer level's cells (zooming out: the closer look just seen covers part of the wider
      // one until its own tiles come), the cell at each cell's centre
      for (let L = level + 1; L < LEVELS_KM.length && used < 0; L++) {
        const cc = LEVELS_KM[L], cside = TILE_CELLS * cc;
        const cache = new Map();
        const tileOf = (ci, cj) => { const k = `${ci},${cj}`; if (!cache.has(k)) cache.set(k, get(L, ci, cj)); return cache.get(k); };
        let any = false;
        for (let r = ra; r <= rb; r++) {
          const y = y1 - (r + 0.5) * c, cj = _tileAt(y, cside);
          const rr = (cj + 1) * TILE_CELLS - HALF - 1 - Math.floor(y / cc);
          for (let q = qa; q <= qb; q++) {
            const x = x0 + (q + 0.5) * c, ci = _tileAt(x, cside);
            const ct = tileOf(ci, cj);
            if (!ct) continue;
            any = true;
            data[r * nx + q] = ct.data[rr * TILE_CELLS + (Math.floor(x / cc) - (ci * TILE_CELLS - HALF))];
          }
        }
        if (any) used = 100 + L;   // (a finer level standing in: not complete)
      }
    }
    sig.push(used);
  }
  return { t: frame.t, forecast: !!frame.forecast, issueMs: frame.issueMs ?? null, isNow: !!frame.isNow,
           x0, y0: y1 - ny * c, x1: x0 + nx * c, y1, cellKm: c, nx, ny, data, sig: sig.join(','),
           complete: sig.every(u => u === level) };
}
