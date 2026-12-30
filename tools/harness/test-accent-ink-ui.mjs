// r346 (§122.x): with a dark (and a light) team color, the Dashboard's team-colored text reads on both themes —
// the banner title, the Wins and Rating numbers — at 4.5:1 or better against the card it sits on.
//   node tools/harness/test-accent-ink-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const browser = await chromium.launch();

for (const [primary, theme] of [['#1B2A4A', 'dark'], ['#E8D52A', 'light'], ['#F5D253', 'dark']]) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await pinEnv(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
  await page.evaluate(async ([primary, theme]) => {
    const GE = await import('/baseball-gm/engine/GameEngine.js');
    await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: primary, secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
    const SM = await import('/baseball-gm/store/StateManager.js');
    SM.mutate(s => { s.settings.theme = theme; });
    const App = await import('/baseball-gm/ui/App.js'); await App.init();
  }, [primary, theme]);
  await page.waitForTimeout(900);
  const res = await page.evaluate(() => {
    const rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 4).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; })
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c; } return rgb(getComputedStyle(document.body).backgroundColor); };
    const ratio = (el) => { const a = lum(rgb(getComputedStyle(el).color)), b = lum(bgOf(el)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
    // (r446 §122.346 the Rating card is gone; the Record card's wins are the team's second color)
    const els = [...document.querySelectorAll('.week-text, .stat-card.c-accent .stat-value, .stat-record .rec-w')].filter((e) => e.offsetParent);
    return { accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
      ink: getComputedStyle(document.documentElement).getPropertyValue('--accent-ink').trim(),
      items: els.map((e) => ({ t: e.textContent.trim().slice(0, 20), r: +ratio(e).toFixed(2) })) };
  });
  await page.screenshot({ path: `${out}/accent-ink-${theme}-${primary.slice(1)}.png` });
  check(`${primary} on ${theme}: accent ${res.accent} → text ${res.ink}; ${res.items.length} team-colored texts`, res.items.length >= 2);
  for (const it of res.items) check(`  "${it.t}" reads at ${it.r}:1`, it.r >= 4.5);
  if (primary === '#F5D253') check('a team color that already reads is kept as is', res.ink.toUpperCase() === '#F5D253', res.ink);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
