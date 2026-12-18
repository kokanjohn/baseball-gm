#!/usr/bin/env node
/**
 * check-radar-view.mjs — r413 §122.311 the radar's free view (phase 1 of pinch and pan, §122.311's plan).
 *   1. the presets read exactly as before: a ballpark at a zoom is the same box (so the same frames) as a free view
 *      at that ballpark and width.
 *   2. a free view stays on the map: its width between the closest look (RADAR_SPAN_MIN_KM) and the whole map, its
 *      centre on the drawn map (±MAP_HALF_KM around our park); the presets always fit as they are.
 */
import { regionMap } from '../../engine/WeatherMap.js';
import { viewBox, viewAt, clampView, RADAR_SPANS_KM, RADAR_SPAN_MIN_KM, RADAR_SPAN_MAX_KM } from '../../engine/RadarFrames.js';
import { MAP_HALF_KM } from '../../data/region-maps.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };

console.log('The presets');
let same = true, fits = true;
for (const region of ['north', 'east', 'south', 'west']) {
  const map = regionMap(region);
  for (const [id, p] of Object.entries(map.parks)) for (const z of [0, 1, 2]) for (const aspect of [390 / 600, 0.8, 1.6]) {
    const a = viewBox(map, id, z, aspect), b = viewAt({ cx: p.x, cy: p.y, spanKm: RADAR_SPANS_KM[z] }, aspect);
    if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
    const c = clampView(map, { cx: p.x, cy: p.y, spanKm: RADAR_SPANS_KM[z] });
    if (c.cx !== p.x || c.cy !== p.y || c.spanKm !== RADAR_SPANS_KM[z]) fits = false;
  }
}
check('every ballpark at every zoom: the same box as before, so the same frames', same);
check('…and every preset fits on the map as it is', fits);

console.log('A free view stays on the map');
const map = regionMap('north'), u = map.parks.user;
check(`no closer than ${RADAR_SPAN_MIN_KM} km, no wider than the whole map (${RADAR_SPAN_MAX_KM} km)`,
  clampView(map, { cx: 0, cy: 0, spanKm: 1 }).spanKm === RADAR_SPAN_MIN_KM && clampView(map, { cx: 0, cy: 0, spanKm: 1e6 }).spanKm === RADAR_SPAN_MAX_KM
  && RADAR_SPAN_MAX_KM === 2 * MAP_HALF_KM && RADAR_SPAN_MIN_KM < Math.min(...RADAR_SPANS_KM));
const far = clampView(map, { cx: u.x + 5000, cy: u.y - 5000, spanKm: 100 });
check('the centre stops at the map\'s edge', far.cx === u.x + MAP_HALF_KM && far.cy === u.y - MAP_HALF_KM, JSON.stringify(far));
const inside = clampView(map, { cx: u.x + 100, cy: u.y + 50, spanKm: 100 });
check('…and anywhere inside it is left as it is', inside.cx === u.x + 100 && inside.cy === u.y + 50 && inside.spanKm === 100);
const g = viewAt({ cx: 37.5, cy: -12, spanKm: 31 }, 0.5).grid;
check('a free view\'s grid covers it (about 200 cells across)', g.x0 < 37.5 - 15.5 && g.x1 > 37.5 + 15.5 && g.nx >= 200 && g.nx <= 220 && g.ny > g.nx);

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
