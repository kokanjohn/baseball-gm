// r353 §122.254 (the user's report, Dec 9): a win shows green, a loss red, whatever the club's colors.
//   With a red second color, Schedule's "W 2–1" was red like "L 2–3" (wins used the club's second color).
//   Both themes: the win reads green and at 4.5:1 on the page, the loss red, and the two differ; the "green"
//   chip behind a series' wins is green too.
//   node tools/harness/test-win-color-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const green = ([r, g, b]) => g > r * 1.3 && g > b * 1.2;
const red = ([r, g, b]) => r > g * 1.5 && r > b * 1.5;

const browser = await chromium.launch();
for (const theme of ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await pinEnv(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
  await page.evaluate(async (theme) => {
    const GE = await import('/baseball-gm/engine/GameEngine.js');
    await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                            primaryColor: '#1B2A4A', secondaryColor: '#C8102E', region: 'east', gameMode: 'live' });
    const SM = await import('/baseball-gm/store/StateManager.js');
    // the first two spring games: a 2–1 win, then a 2–3 loss
    SM.mutate(s => {
      s.settings.theme = theme;
      const two = s.schedule.filter(g => g.isSpring).sort((a, b) => (a.date < b.date ? -1 : 1)).slice(0, 2);
      Object.assign(two[0], { _committed: true, status: 'final', result: 'win',  score: { us: 2, them: 1 } });
      Object.assign(two[1], { _committed: true, status: 'final', result: 'loss', score: { us: 2, them: 3 } });
    });
    const App = await import('/baseball-gm/ui/App.js'); await App.init();
  }, theme);
  await page.waitForTimeout(800);
  await page.tap('.nav-item[data-tab="schedule"]'); await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const cs = (el) => el && getComputedStyle(el);
    const w = document.querySelector('.game-result.win'), l = document.querySelector('.game-result.loss');
    const bg = (el) => { for (let e = el; e; e = e.parentElement) { const c = cs(e).backgroundColor, al = /rgba/.test(c) ? parseFloat(c.split(',')[3]) : 1; if (c && al >= 0.9) return c; } return cs(document.body).backgroundColor; };
    const root = getComputedStyle(document.documentElement);
    return { win: w && { text: w.textContent.trim(), color: cs(w).color, bg: bg(w) }, loss: l && { text: l.textContent.trim(), color: cs(l).color },
             chip: root.getPropertyValue('--chip-green-bg').trim(), accent2: root.getPropertyValue('--accent2').trim() };
  });
  check(`${theme}: the rows (${m.win?.text} / ${m.loss?.text}), the club's second color ${m.accent2}`, m.win?.text === 'W 2–1' && m.loss?.text === 'L 2–3');
  const W = rgb(m.win?.color || ''), L = rgb(m.loss?.color || ''), B = rgb(m.win?.bg || '');
  check(`${theme}: the win is green (${m.win?.color}), reads at ${contrast(W, B).toFixed(1)}:1`, green(W) && contrast(W, B) >= 4.5);
  check(`${theme}: the loss is red (${m.loss?.color})`, red(L));
  check(`${theme}: the "green" chip is green (${m.chip})`, green(rgb(m.chip)));
  await page.screenshot({ path: `${out}/win-color-${theme}.png` });
  check(`${theme}: no page errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
