/**
 * ui/components/RadarRenderer.js
 * §100 (step 2b) Draws a radar frame: the flat base map, the precipitation in
 * real radar colours, place names on top (as radar apps do), and a scale bar.
 *
 *   const r = createRadarRenderer(canvas);
 *   r.setView({ map, focusId, zoomIdx, theme, userCity });   // when any of these change
 *   r.draw(frame);                                            // a packed frame (RadarFrames), or null
 *
 * The base map and the labels are drawn once per view and reused. The
 * precipitation is drawn by interpolating the reflectivity between grid
 * points before colouring — smooth edges, crisp colour bands — at about the
 * screen's resolution, and each frame's picture is kept, so a loop only
 * redraws what changes.
 *
 * Also here: the legend (radarLegendHTML) and frame times (formatFrameTime).
 */

import { shortDate } from '../../engine/When.js';   // r345 §122.246 the season's date
import { drawBaseMap, MAP_PALETTES, projector } from './RadarMap.js';
import { RAIN_SCALE, MIX_SCALE, SNOW_SCALE } from './RadarPrecip.js';
import { viewBox, viewAt, unpackDbz, unpackKind } from '../../engine/RadarFrames.js';

const EDGE_DBZ = 6;              // an empty grid point counts as this when blending, so edges fade out between points
const PRECIP_ALPHA = 0.86;
const PICTURE_CACHE = 30;        // frame pictures kept per renderer (a loop's worth)
const MI_PER_KM = 0.621371;

// ── Colours: a lookup per kind for every half-dBZ ────────────────────────────

const _rgb = (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
const LUT_MIN = 12, LUT_STEPS = 140;   // 12 … 82 dBZ by 0.5
const _luts = [RAIN_SCALE, MIX_SCALE, SNOW_SCALE].map((scale, kind) => {
  const lut = new Uint8ClampedArray(LUT_STEPS * 4);
  for (let i = 0; i < LUT_STEPS; i++) {
    const d = LUT_MIN + i * 0.5;
    let c = scale[0][1];
    for (const [min, hex] of scale) if (d >= min) c = hex;
    const [r, g, b] = _rgb(c);
    // The faintest echoes fade in rather than starting at full strength.
    // (Snow fades in less: pale blue at low strength reads as grey fog on the dark map.)
    const floor = kind === 2 ? 0.7 : 0.45;
    const a = Math.round(255 * PRECIP_ALPHA * (d < 16 ? floor + (1 - floor) * (d - 12) / 4 : 1));
    lut.set([r, g, b, a], i * 4);
  }
  return lut;
});

// ── r417 §122.315 the whole map, drawn once ─────────────────────────────────
// Behind a pinch or a drag, so a view zoomed out or moved past what was drawn has the map there at once (softer, until
// the view is drawn sharp when the fingers lift). One a region and theme, kept for the session; the dashboard's radar
// draws it early (warmRadarWorld), so it's ready before the full radar opens.
export const WORLD_VIEW = Object.freeze({ cx: 0, cy: 0, spanKm: 2600, w: 1300, h: 1300 });   // (CSS px = canvas px)
const _worlds = new Map();
export function radarWorld(map, theme, userCity) {
  const key = `${map.region}|${theme}|${userCity}`;
  if (_worlds.has(key)) return _worlds.get(key);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = WORLD_VIEW.w; c.height = WORLD_VIEW.h;
  drawBaseMap(c.getContext('2d'), map, WORLD_VIEW, { theme, userCity, labels: false });
  _worlds.set(key, c);
  return c;
}
export const warmRadarWorld = radarWorld;

// ── The renderer ────────────────────────────────────────────────────────────

export function createRadarRenderer(canvas) {
  let opts = null, view = null, cssW = 0, cssH = 0, dpr = 1;
  let baseLayer = null, labelLayer = null;
  let fade = null;   // r416 §122.314 { canvas, t0 }: what was on screen before the view changed, fading out over the new
  const FADE_MS = 220;
  const pictures = new Map();   // frame key → canvas (the precipitation, at view size)
  // r417 §122.315 the view three times as wide all round, drawn when the screen is idle after the view is set (map and
  // labels at one canvas px a CSS px), behind a drag or a pinch out; and its rain pictures (half that resolution)
  let pad = null, padTimer = 0;
  const padPictures = new Map();
  const PAD = 3;

  function _size() {
    dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    cssW = Math.max(1, Math.round(canvas.clientWidth || canvas.width / dpr));
    cssH = Math.max(1, Math.round(canvas.clientHeight || canvas.height / dpr));
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) { canvas.width = cssW * dpr; canvas.height = cssH * dpr; }
  }

  function _layer(draw) {
    const c = document.createElement('canvas');
    c.width = cssW * dpr; c.height = cssH * dpr;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    draw(g);
    return c;
  }

  function _rebuild() {
    _size();
    // r413 §122.311 a free view ({ cx, cy, spanKm }) when one is set; otherwise the preset (a ballpark at a zoom)
    const vb = opts.view ? viewAt(opts.view, cssW / cssH) : viewBox(opts.map, opts.focusId, opts.zoomIdx, cssW / cssH);
    view = { cx: vb.cx, cy: vb.cy, spanKm: vb.spanKm, w: cssW, h: cssH, grid: vb.grid };
    const mapOpts = { theme: opts.theme, userCity: opts.userCity, focusId: opts.focusId };
    baseLayer = _layer(g => drawBaseMap(g, opts.map, view, { ...mapOpts, labels: false }));
    // The scale bar's corner is kept clear of labels.
    const reserve = [{ x: 0, y: cssH - 30, w: 150, h: 30 }];
    labelLayer = _layer(g => { drawBaseMap(g, opts.map, view, { ...mapOpts, labelsOnly: true, reserve }); _scaleBar(g); });
    pictures.clear();
    // (r417 the padded view, later: it's for the next gesture, not this draw)
    pad = null; padPictures.clear();
    clearTimeout(padTimer);
    const pv = { cx: view.cx, cy: view.cy, spanKm: view.spanKm * PAD, w: cssW * PAD, h: cssH * PAD };
    const build = () => {
      if (!opts || view.cx !== pv.cx || view.cy !== pv.cy || view.spanKm * PAD !== pv.spanKm) return;
      const mk = (draw) => { const c = document.createElement('canvas'); c.width = pv.w; c.height = pv.h; draw(c.getContext('2d')); return c; };
      pad = { view: pv, base: mk(g => drawBaseMap(g, opts.map, pv, { ...mapOpts, labels: false })),
              labels: mk(g => drawBaseMap(g, opts.map, pv, { ...mapOpts, labelsOnly: true })) };
      radarWorld(opts.map, opts.theme, opts.userCity);
    };
    padTimer = setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback(build, { timeout: 1500 }) : build()), 120);
  }

  function _scaleBar(g) {
    const C = MAP_PALETTES[opts.theme === 'light' ? 'light' : 'dark'];
    const pxPerMi = cssW / (view.spanKm * MI_PER_KM);
    const target = 80 / pxPerMi;   // about 80 px long
    const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200].reduce((b, n) => (Math.abs(n - target) < Math.abs(b - target) ? n : b), 1);
    const len = nice * pxPerMi, x = 12, y = cssH - 14;
    g.save();
    g.strokeStyle = C.labelHalo; g.lineWidth = 4; g.lineCap = 'butt';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y); g.stroke();
    g.strokeStyle = C.label; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x, y); g.lineTo(x + len, y); g.lineTo(x + len, y - 4); g.stroke();
    g.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    g.fillStyle = C.label; g.lineWidth = 3; g.strokeStyle = C.labelHalo;
    const text = `${nice} mi`;
    g.lineJoin = 'round'; g.strokeText(text, x + len + 5, y + 3); g.fillText(text, x + len + 5, y + 3);
    g.restore();
  }

  /** The precipitation of one frame as a picture the size of the view (cached per frame). */
  function _picture(frame) {
    // Drawn at up to 1.25× the CSS size: the smoothness comes from blending
    // the reflectivity, so more pixels add nothing you can see.
    const scale = Math.min(dpr, 1.25);
    return _pictureFor(frame, view, Math.round(cssW * scale), Math.round(cssH * scale), pictures);
  }
  /** r417 the same for any view (the padded one), into its own cache. */
  function _pictureFor(frame, pv, W, H, cache) {
    const key = `${frame.t}|${frame.issueMs ?? 'T'}|${frame.x0}|${frame.y0}|${frame.nx}|${frame.ny}|${frame.cellKm}|${frame.sig ?? ''}`;   // (r414 sig: a picture from tiles, redrawn as sharper ones come)
    const hit = cache.get(key);
    if (hit) return hit;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    const px = img.data;
    const P = projector({ ...pv, w: W, h: H });
    const { x0, y1, cellKm, nx, ny, data } = frame;
    // The frame unpacked once into a grid with a one-cell border of "nothing":
    // reflectivity (empty = EDGE_DBZ) and the kind of the nearest wet cell.
    const PW = nx + 2, PH = ny + 2;
    const zg = new Float32Array(PW * PH).fill(EDGE_DBZ);
    const kg = new Uint8Array(PW * PH);
    for (let r = 0; r < ny; r++) for (let q = 0; q < nx; q++) {
      const v = data[r * nx + q];
      if (v) { zg[(r + 1) * PW + q + 1] = unpackDbz(v); kg[(r + 1) * PW + q + 1] = unpackKind(v); }
    }
    // Grid position of each pixel column / row (padded grid; cell centres at +0.5).
    const colF = new Float32Array(W), rowF = new Float32Array(H);
    for (let i = 0; i < W; i++) colF[i] = (P.km(i + 0.5, 0)[0] - x0) / cellKm + 0.5;
    for (let j = 0; j < H; j++) rowF[j] = (y1 - P.km(0, j + 0.5)[1]) / cellKm + 0.5;
    for (let j = 0; j < H; j++) {
      const rf = rowF[j], r0 = Math.floor(rf);
      if (r0 < 0 || r0 >= PH - 1) continue;
      const fy = rf - r0, row0 = r0 * PW, row1 = row0 + PW;
      let o = j * W * 4;
      for (let i = 0; i < W; i++, o += 4) {
        const cf = colF[i], c0 = Math.floor(cf);
        if (c0 < 0 || c0 >= PW - 1) continue;
        const a = zg[row0 + c0], b = zg[row0 + c0 + 1], cc = zg[row1 + c0], d = zg[row1 + c0 + 1];
        if (a + b + cc + d === 4 * EDGE_DBZ) continue;
        const fx = cf - c0;
        const z = (a + (b - a) * fx) * (1 - fy) + (cc + (d - cc) * fx) * fy;
        if (z < LUT_MIN) continue;
        // Rain / mix / snow: the strongest of the four grid points around.
        let k = kg[row0 + c0], best = a;
        if (b > best) { best = b; k = kg[row0 + c0 + 1]; }
        if (cc > best) { best = cc; k = kg[row1 + c0]; }
        if (d > best) { k = kg[row1 + c0 + 1]; }
        const lut = _luts[k];
        const li = (((z - LUT_MIN) * 2 + 0.5) | 0) * 4;
        const L = li < LUT_STEPS * 4 ? li : (LUT_STEPS - 1) * 4;
        px[o] = lut[L]; px[o + 1] = lut[L + 1]; px[o + 2] = lut[L + 2]; px[o + 3] = lut[L + 3];
      }
    }
    g.putImageData(img, 0, 0);
    cache.set(key, c);
    if (cache.size > PICTURE_CACHE) cache.delete(cache.keys().next().value);
    return c;
  }

  return {
    /** Set what the radar looks at: { map, focusId, zoomIdx, theme, userCity }, or (r413) a free view: { view: { cx, cy, spanKm } }. */
    setView(next) {
      const same = (a, b) => a === b || (a && b && a.cx === b.cx && a.cy === b.cy && a.spanKm === b.spanKm);
      const changed = !opts || ['map', 'focusId', 'zoomIdx', 'theme', 'userCity'].some(k => k in next && next[k] !== opts[k]) || ('view' in next && !same(next.view, opts.view));
      opts = { ...opts, ...next };
      if (changed) _rebuild();
    },
    /** r416 §122.314 keep what's on screen to fade out over the next view drawn (call before the view changes). */
    crossfade() {
      if (!opts || !canvas.width || !canvas.height) return;
      const c = document.createElement('canvas');
      c.width = canvas.width; c.height = canvas.height;
      c.getContext('2d').drawImage(canvas, 0, 0);
      fade = { canvas: c, t0: performance.now() };
    },
    /** r417 §122.315 the padded view (three times as wide all round), for its rain's tiles: { cx, cy, spanKm, w, h }. */
    get padView() { return view ? { cx: view.cx, cy: view.cy, spanKm: view.spanKm * PAD, w: cssW * PAD, h: cssH * PAD } : null; },
    /** r416 a fade is under way (the caller draws again until it's done). */
    get fading() { return !!fade; },
    /** After the canvas changes size. */
    resize() { if (opts) _rebuild(); },
    /** r413 §122.311 the view shown: { cx, cy, spanKm } (km), and the canvas size. */
    get view() { return view ? { cx: view.cx, cy: view.cy, spanKm: view.spanKm, w: view.w, h: view.h } : null; },
    /** The view in km (for the frame grid to request). */
    get grid() { return view?.grid || null; },
    /**
     * Draw a frame (or just the map, with null). Returns ms spent.
     * r415 §122.313 / r417 §122.315 `xf` = { to, pad }: a gesture's view ({ cx, cy, spanKm }) as the fingers have made
     * it, drawn from what's already drawn (the whole map, the padded view, the view), before the view is drawn again
     * sharp; `pad` is the padded view's rain from the tiles there are (a frame, or null). What nothing covers is the
     * map's land colour.
     */
    draw(frame, xf = null) {
      const t0 = performance.now();
      if (!opts) return 0;
      const g = canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (xf?.to) {
        // r417 §122.315 a gesture: every layer placed for the view the fingers have made (`to`) — the whole map behind
        // (drawn once), the padded view's map over it, the view's own map, then the rain (the padded view's from the
        // tiles there are, `xf.pad`, then the view's own), then the labels (the padded view's, or the view's).
        const to = xf.to, kt = cssW / to.spanKm;
        const place = (L, ps) => {
          const kL = L.w / L.spanKm, a = dpr * kt / (kL * ps);
          g.setTransform(a, 0, 0, a, dpr * (cssW / 2 + (L.cx - to.cx) * kt - (L.w / 2) * kt / kL), dpr * (cssH / 2 - (L.cy - to.cy) * kt - (L.h / 2) * kt / kL));
        };
        g.fillStyle = MAP_PALETTES[opts.theme === 'light' ? 'light' : 'dark'].land;
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        // (only the layers the fingers' view reaches past: a pinch in or a small drag stays on the view's own)
        const hw = to.spanKm / 2, hh = hw * cssH / cssW;
        const covers = (L) => { const lw = L.spanKm / 2, lh = lw * L.h / L.w; return to.cx - hw >= L.cx - lw && to.cx + hw <= L.cx + lw && to.cy - hh >= L.cy - lh && to.cy + hh <= L.cy + lh; };
        const usePad = !!pad && !covers(view), useWorld = !covers(pad ? pad.view : view);
        const world = useWorld ? radarWorld(opts.map, opts.theme, opts.userCity) : null;
        if (world) { place(WORLD_VIEW, 1); g.drawImage(world, 0, 0); }
        if (usePad) { place(pad.view, 1); g.drawImage(pad.base, 0, 0); }
        place(view, dpr); g.drawImage(baseLayer, 0, 0);
        if (usePad && xf.pad) { place(pad.view, 1); g.drawImage(_pictureFor(xf.pad, pad.view, Math.round(pad.view.w / 2), Math.round(pad.view.h / 2), padPictures), 0, 0, pad.view.w, pad.view.h); }
        if (frame) { place(view, dpr); g.drawImage(_picture(frame), 0, 0, canvas.width, canvas.height); }
        if (usePad) { place(pad.view, 1); g.drawImage(pad.labels, 0, 0); } else { place(view, dpr); g.drawImage(labelLayer, 0, 0); }
      } else {
        g.drawImage(baseLayer, 0, 0);
        if (frame) {
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
          g.drawImage(_picture(frame), 0, 0, canvas.width, canvas.height);
        }
        g.drawImage(labelLayer, 0, 0);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (fade) {
        const a = (performance.now() - fade.t0) / FADE_MS;
        if (a >= 1 || xf || fade.canvas.width !== canvas.width || fade.canvas.height !== canvas.height) fade = null;
        else { g.globalAlpha = 1 - a * a; g.drawImage(fade.canvas, 0, 0); g.globalAlpha = 1; }
      }
      return performance.now() - t0;
    },
    /** A frame's precipitation picture and its scale (for tests: what colour is over a place). */
    pictureOf(frame) { const c = _picture(frame); return { canvas: c, px: (x, y) => projector({ ...view, w: c.width, h: c.height }).x(x), py: (y) => projector({ ...view, w: c.width, h: c.height }).y(y) }; },
    /** Pre-draw a frame's picture (e.g. while the loop's frames arrive). */
    prepare(frame) { if (opts && frame) _picture(frame); },
    dispose() { pictures.clear(); padPictures.clear(); clearTimeout(padTimer); pad = null; baseLayer = labelLayer = null; },
  };
}

// ── Legend and time ─────────────────────────────────────────────────────────

/** The colour legend: Rain, Mix, Snow, light → heavy. (CSS: radarLegendCSS.) */
export function radarLegendHTML() {
  const bar = (scale) => `<span class="rl-bar" style="background:linear-gradient(90deg,${scale.map(([, c], i) => `${c} ${(i / (scale.length - 1) * 100).toFixed(0)}%`).join(',')})"></span>`;
  return `<div class="radar-legend">
    <span class="rl-item"><span class="rl-name">Rain</span>${bar(RAIN_SCALE)}</span>
    <span class="rl-item"><span class="rl-name">Mix</span>${bar(MIX_SCALE)}</span>
    <span class="rl-item"><span class="rl-name">Snow</span>${bar(SNOW_SCALE)}</span>
    <span class="rl-ends"><span>Light</span><span>Heavy</span></span>
  </div>`;
}

export const radarLegendCSS = `
  .radar-legend{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;font-size:11px;font-weight:600;color:var(--soft);}
  .radar-legend .rl-item{display:flex;align-items:center;gap:6px;}
  .radar-legend .rl-bar{display:inline-block;height:8px;border-radius:4px;width:64px;}
  .radar-legend .rl-item:first-child .rl-bar{width:96px;}
  .radar-legend .rl-ends{display:flex;gap:8px;color:var(--muted);font-weight:500;margin-left:auto;}
  .radar-legend .rl-ends span:first-child::after{content:'→';margin-left:8px;}
`;

/**
 * formatFrameTime(t, tzMin, nowMs) — "2:30 PM", with the day when it isn't
 * today ("Tomorrow 1:00 AM", r345 "3/16 4:00 PM"); in the save's clock.
 */
export function formatFrameTime(t, _tzMin, nowMs) {   // (r441 §122.341 the civil clock: the device's, as the schedule's first pitch is)
  const d = new Date(t), n = new Date(nowMs);
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  const dayDiff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 86_400_000);
  // r345 §122.246 a day past tomorrow (or before yesterday) by the season's date ("3/16"), never a weekday
  const day = dayDiff === 0 ? '' : dayDiff === 1 ? 'Tomorrow ' : dayDiff === -1 ? 'Yesterday ' : `${shortDate(t) || `${d.getMonth() + 1}/${d.getDate()}`} `;
  return `${day}${h}:${m} ${ampm}`;
}
