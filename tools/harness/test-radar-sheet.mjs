// §100 (2c) The full-screen radar in Chromium at a phone's size: loads, plays, switches loops / zooms / parks,
// pauses and scrubs, closes cleanly. Screenshots to the given folder.
//   node tools/harness/test-radar-sheet.mjs outDir [throttle]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots', throttle = '1'] = process.argv.slice(2);
const browser = await chromium.launch();
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
if (+throttle > 1) { const cdp = await page.context().newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +throttle }); }
const st = () => page.evaluate(() => window.sheet.state);
const waitLoaded = async (ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await st(); if (s.loaded === s.frames) return Date.now() - t0; await page.waitForTimeout(100); } return -1; };
await page.goto('http://localhost:8765/baseball-gm/tools/harness/radar-sheet-test.html?region=north&day=101&hour=23&loop=past2h&zoom=1');
await page.waitForFunction(() => window.sheet && window.sheet.state.frames > 0);
let t = await waitLoaded();
let s = await st();
check(`past 2 hrs loads all ${s.frames} frames through the worker (${t} ms)`, t >= 0 && s.usesWorker);
const i0 = s.index; await page.waitForTimeout(2400); s = await st();   // (it holds on Now 1.6 s before starting over)
check(`it plays (frame ${i0} → ${s.index})`, s.playing && s.index !== i0);
await page.screenshot({ path: `${out}/sheet-past-metro.png` });
await page.click('[data-loop="next6h"]'); t = await waitLoaded(); s = await st();
check(`next 6 hrs: ${s.frames} frames load (${t} ms)`, t >= 0 && s.loop === 'next6h' && s.frames === 25);
await page.click('.rs-play'); s = await st();
check('Pause stops the loop', !s.playing && (await page.textContent('.rs-play')) === 'Play');
await page.$eval('.rs-scrub', (el) => { el.value = '12'; el.dispatchEvent(new Event('input', { bubbles: true })); });
s = await st();
const tag = await page.textContent('.rs-tag');
check(`scrubbing shows frame 12, a FORECAST (${tag}, ${await page.textContent('.rs-time')})`, s.index === 12 && tag === 'FORECAST');
await page.screenshot({ path: `${out}/sheet-next6-metro-forecast.png` });
await page.click('[data-zoom="0"]'); await page.waitForTimeout(500); t = await waitLoaded(); s = await st();
check(`zooming out (it glides there) keeps the time shown (frame ${s.index}) and loads (${t} ms)`, s.zoomIdx === 0 && s.index === 12 && t >= 0);
await page.screenshot({ path: `${out}/sheet-next6-region.png` });
await page.selectOption('.rs-park', 'FBG'); t = await waitLoaded(); s = await st();
check(`centring on another park (${s.focusId}) loads (${t} ms)`, s.focusId === 'FBG' && t >= 0);
await page.click('[data-loop="next24h"]'); await page.click('[data-zoom="2"]'); await page.waitForTimeout(500); t = await waitLoaded(); s = await st();
check(`next 24 hrs at Ballpark loads (${t} ms)`, s.loop === 'next24h' && s.zoomIdx === 2 && t >= 0);
await page.screenshot({ path: `${out}/sheet-next24-ballpark.png` });
// r413 §122.311 (the radar, phase 1) a free view: any centre and width, kept on the map; the presets let go and come back
let v = await page.evaluate(() => window.sheet.lookAt({ spanKm: 30 })); t = await waitLoaded(); s = await st();
check(`a free view 30 km across loads (${t} ms), and no preset is lit`, s.zoomIdx === null && Math.abs(s.view.spanKm - 30) < 1e-9 && t >= 0 && !(await page.$('[data-zoom].on')));
await page.screenshot({ path: `${out}/sheet-free-30km.png` });
v = await page.evaluate(() => window.sheet.lookAt({ cx: 99999, cy: -99999, spanKm: 5 }));
check(`it stays on the map: not past the map's edge, not closer than 24 km (${Math.round(v.cx)}, ${Math.round(v.cy)}, ${v.spanKm} km)`, Math.abs(v.cx) <= 420 + 1e-6 && Math.abs(v.cy) <= 420 + 1e-6 && v.spanKm === 24);
v = await page.evaluate(() => window.sheet.lookAt({ spanKm: 5000 }));
check(`…and not wider than the whole map (${v.spanKm} km)`, v.spanKm === 840);
await page.click('[data-zoom="1"]'); await page.waitForTimeout(500); t = await waitLoaded(); s = await st();
check(`a preset brings it back to the ballpark at Metro (${t} ms)`, s.zoomIdx === 1 && s.view.spanKm === 240 && (await page.$$('[data-zoom].on')).length === 1);
// r415 §122.313 (the radar, phase 3) the gestures: real touches (Chrome makes them pointer events, as on a phone)
const cdp = await page.context().newCDPSession(page);
const R = await page.$eval('.rs-map canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
const C = { x: R.x + R.w / 2, y: R.y + R.h / 2 };
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
async function gesture(from, to, steps = 8, holdMs = 0) {
  await touch('touchStart', from);
  for (let k = 1; k <= steps; k++) { await touch('touchMove', from.map(([x, y], n) => [x + (to[n][0] - x) * k / steps, y + (to[n][1] - y) * k / steps])); await page.waitForTimeout(16); }
  if (holdMs) await page.waitForTimeout(holdMs);
  await touch('touchEnd', []);
}
let s0 = await st();
const i0g = s0.index;
await page.evaluate(() => { if (!window.sheet.state.playing) document.querySelector('.rs-play').click(); });
await gesture([[C.x - 40, C.y], [C.x + 40, C.y]], [[C.x - 120, C.y], [C.x + 120, C.y]], 10, 1500);
t = await waitLoaded(); s = await st();
check(`a pinch apart, three times as wide, zooms in three times (${Math.round(s0.view.spanKm)} → ${Math.round(s.view.spanKm)} km) about the fingers, and the loop played on through it`,
  Math.abs(s.view.spanKm - s0.view.spanKm / 3) < s0.view.spanKm * 0.05 && Math.hypot(s.view.cx - s0.view.cx, s.view.cy - s0.view.cy) < s.view.spanKm * 0.03 && s.zoomIdx === null && s.index !== i0g && t >= 0);
await page.screenshot({ path: `${out}/sheet-pinched.png` });
s0 = s;
{ // r417 §122.315 a pinch out shows the map past what was drawn at once: the whole map behind, not bare land
  await page.waitForTimeout(1500);   // (the padded view and the whole map, drawn when the screen is idle)
  const strip = () => page.evaluate(() => {
    const c = document.querySelector('.rs-map canvas'), g = c.getContext('2d');
    const d = g.getImageData(0, 0, c.width, Math.round(c.height * 0.06)).data, seen = new Set();
    for (let k = 0; k < d.length; k += 16) seen.add((d[k] >> 3) << 10 | (d[k + 1] >> 3) << 5 | (d[k + 2] >> 3));
    return seen.size;
  });
  await touch('touchStart', [[C.x - 150, C.y], [C.x + 150, C.y]]);
  for (let k = 1; k <= 8; k++) { await touch('touchMove', [[C.x - 150 + 16 * k, C.y], [C.x + 150 - 16 * k, C.y]]); await page.waitForTimeout(16); }
  const mid = await strip();
  await page.screenshot({ path: `${out}/sheet-pinching-out.png` });
  await touch('touchEnd', []); await page.waitForTimeout(300);
  check(`pinching out, the map is already there past the old edges (${mid} colours along the top, not bare land)`, mid > 12);
  s0 = await st();
}
await gesture([[C.x, C.y]], [[C.x + 100, C.y + 50]], 8, 200);   // (held a moment before lifting: no flick)
s = await st();
const kmPx = s0.view.spanKm / R.w;
check(`a drag moves the map with the finger (${Math.round(s0.view.cx)} → ${Math.round(s.view.cx)} km east, ${Math.round(s0.view.cy)} → ${Math.round(s.view.cy)} north)`,
  Math.abs((s0.view.cx - s.view.cx) - 100 * kmPx) < 1 && Math.abs((s.view.cy - s0.view.cy) - 50 * kmPx) < 1 && Math.abs(s.view.spanKm - s0.view.spanKm) < 1e-6);
check('…and Recenter shows', !(await page.$eval('.rs-recenter', b => b.hidden)));
{ // r416 §122.314 a flick: let go while moving, and the map glides on past the finger, slows and stops
  // (from the ballpark at Metro, well inside the map's edge, which would stop it short)
  await page.evaluate(() => { const p = window.sheet.state.park; window.sheet.lookAt({ cx: p.x, cy: p.y, spanKm: 240 }); }); await page.waitForTimeout(600);
  const a = await st();
  await gesture([[C.x, C.y]], [[C.x - 120, C.y]], 3);   // (three quick steps: a flick however slow the test machine draws)
  await page.waitForTimeout(1500);
  const b = await st(), moved = (b.view.cx - a.view.cx) / (a.view.spanKm / R.w);
  check(`a flick glides on past the finger and stops (${Math.round(moved)} px for a 120 px flick)`, moved > 140 && b.zoomIdx === null);
}
const beforeRc = await st();
await page.click('.rs-recenter'); await page.waitForTimeout(500); s = await st();
check(`Recenter glides back to the ballpark, at the same width (${Math.round(s.view.cx)}, ${Math.round(s.view.cy)})`, Math.abs(s.view.cx - s.park.x) < 1e-6 && Math.abs(s.view.cy - s.park.y) < 1e-6 && Math.abs(s.view.spanKm - beforeRc.view.spanKm) < 1e-6 && (await page.$eval('.rs-recenter', b => b.hidden)));
for (let k = 0; k < 6; k++) await gesture([[C.x - 140, C.y], [C.x + 140, C.y]], [[C.x - 20, C.y], [C.x + 20, C.y]], 6);
s = await st();
check(`pinching closed zooms out only as far as the whole map (${Math.round(s.view.spanKm)} km)`, s.view.spanKm === 840);
for (let k = 0; k < 6; k++) await gesture([[R.x + 10, C.y]], [[R.x + R.w - 10, C.y + 200]], 6);
s = await st();
check(`dragging keeps the centre on the map (${Math.round(s.view.cx)}, ${Math.round(s.view.cy)})`, Math.abs(s.view.cx) <= 420 + 1e-6 && Math.abs(s.view.cy) <= 420 + 1e-6);
s0 = s;
await touch('touchStart', [[C.x, C.y]]); await touch('touchEnd', []); await page.waitForTimeout(80);
await touch('touchStart', [[C.x, C.y]]); await touch('touchEnd', []); await page.waitForTimeout(600);
s = await st();
check(`a double-tap zooms in twice as close (${Math.round(s0.view.spanKm)} → ${Math.round(s.view.spanKm)} km)`, Math.abs(s.view.spanKm - s0.view.spanKm / 2) < 1);
await page.click('[data-zoom="0"]'); await page.waitForTimeout(600); t = await waitLoaded(); s = await st();
check(`a preset glides to its zoom on the ballpark (${s.zoomIdx}, ${s.view.spanKm} km) and loads (${t} ms)`, t >= 0 && s.zoomIdx === 0 && s.view.spanKm === 720 && (await page.$eval('.rs-recenter', b => b.hidden)));
check('no page errors through the gestures', errors.length === 0, errors.join(' | '));
await page.click('.rs-done'); await page.waitForTimeout(400);
check('Done closes it and removes it', (await page.$('#radar-sheet')) === null);
check('no page errors', errors.length === 0, errors.join(' | '));
// Light theme, snow.
const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
await p2.goto('http://localhost:8765/baseball-gm/tools/harness/radar-sheet-test.html?theme=light&region=north&day=14&hour=6&loop=past2h&zoom=1');
await p2.waitForFunction(() => window.sheet && window.sheet.state.loaded === window.sheet.state.frames, null, { timeout: 60000 });
await p2.click('.rs-play');
{ // r415 §122.313 a computer: the wheel zooms about the pointer, a mouse drag pans
  const st2 = () => p2.evaluate(() => window.sheet.state);
  const R2 = await p2.$eval('.rs-map canvas', c => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const a = await st2();
  await p2.mouse.move(R2.x + R2.w / 2, R2.y + R2.h / 2);
  for (let k = 0; k < 5; k++) { await p2.mouse.wheel(0, -100); await p2.waitForTimeout(20); }
  await p2.waitForTimeout(500);
  const b = await st2();
  check(`the wheel zooms in about the pointer (${Math.round(a.view.spanKm)} → ${Math.round(b.view.spanKm)} km)`, b.view.spanKm < a.view.spanKm * 0.85 && Math.hypot(b.view.cx - a.view.cx, b.view.cy - a.view.cy) < b.view.spanKm * 0.02);
  await p2.mouse.down(); await p2.mouse.move(R2.x + R2.w / 2 - 80, R2.y + R2.h / 2, { steps: 6 }); await p2.waitForTimeout(200); await p2.mouse.up(); await p2.waitForTimeout(200);
  const c = await st2();
  check(`a mouse drag pans (${Math.round(b.view.cx)} → ${Math.round(c.view.cx)} km)`, c.view.cx > b.view.cx);
}
await p2.screenshot({ path: `${out}/sheet-light-snow.png` });
await browser.close();
process.exit(ok ? 0 : 1);
