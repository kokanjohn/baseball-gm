// r358 §122.259 (the user's ask, Dec 10): Settings opens at the top, not where it was left. So does the developer menu
// (the other sheet that kept its place). The player card and the Franchise Story already started at the top.
//   node tools/harness/test-settings-scroll-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#22C55E', region: 'east', gameMode: 'live' });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
});
await page.waitForTimeout(800);

// every scrolling element under a root, and where it sits
const scrolls = (sel) => page.evaluate((sel) => [...document.querySelectorAll(`${sel}, ${sel} *`)]
  .filter(e => e.scrollHeight > e.clientHeight + 4 && getComputedStyle(e).overflowY !== 'visible').map(e => e.scrollTop), sel);
const scrollDown = (sel) => page.evaluate((sel) => { for (const e of document.querySelectorAll(`${sel}, ${sel} *`)) if (e.scrollHeight > e.clientHeight + 4) e.scrollTop = 400; }, sel);
async function reopen(name, open, close, sel) {
  await open(); await page.waitForTimeout(500);
  await scrollDown(sel); const down = await scrolls(sel);
  await close(); await page.waitForTimeout(500);
  await open(); await page.waitForTimeout(500);
  const again = await scrolls(sel);
  check(`${name}: scrolled down (${down.join(', ')}), closed and opened again: at the top (${again.join(', ')})`, down.some(v => v > 100) && again.length > 0 && again.every(v => v === 0));
  await close(); await page.waitForTimeout(300);
}
await reopen('Settings (the ×)', () => page.tap('#settings-btn'), () => page.tap('#settings-close'), '#settings-modal');
await reopen('Settings (a tap outside)', () => page.tap('#settings-btn'), () => page.mouse.click(195, 20), '#settings-modal');
await reopen('the developer menu', () => page.evaluate(async () => (await import('/baseball-gm/ui/screens/DebugScreen.js')).openDebug()),
  () => page.evaluate(async () => (await import('/baseball-gm/ui/screens/DebugScreen.js')).closeDebug()), '#debug-overlay');
const pid = await page.evaluate(async () => (await import('/baseball-gm/store/StateManager.js')).get().userTeam.rosterIds[0]);
await reopen('the player card', () => page.evaluate(async (id) => { const S = await import('/baseball-gm/store/StateManager.js'); (await import('/baseball-gm/ui/components/PlayerCard.js')).openPlayerCard(id, S.get()); }, pid),
  () => page.evaluate(async () => (await import('/baseball-gm/ui/components/PlayerCard.js')).closePlayerCard()), '#player-card-overlay');
await page.tap('#settings-btn'); await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/settings-top.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
