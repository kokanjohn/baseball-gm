// r447 §122.347 The live game card folds to its scoreboard and the latest play, and opens again; it opens expanded.
//   node tools/harness/test-live-fold-ui.mjs outDir [theme]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots', theme = 'dark'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block', timezoneId: 'America/New_York' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const MIN = 60_000;
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const start = async () => page.evaluate(async ({ theme, MIN }) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const now = Date.now();
  SM.mutate(s => {
    s.settings.theme = theme;
    const g = s.schedule[s.currentGameIndex || 0];
    g.gameTime = now - 40 * MIN;
    const venueId = g.isHome ? 'user' : g.opponentId;
    g.wx = { v: 1, venueId, gameTime: g.gameTime, playMin: 180, outcome: 'played', calledBy: null, reason: null, decidedAt: null, startAt: g.gameTime, delays: [], endT: null, stopAtPlayMin: null };
  });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
}, { theme, MIN });
await start();
await page.waitForSelector('#live-game-wrap #lgv-fold', { timeout: 30000 });
await page.waitForTimeout(800);
const look = () => page.evaluate(() => {
  const w = document.getElementById('live-game-wrap'), vis = (sel) => { const e = w.querySelector(sel); return !!e && e.offsetParent !== null; };
  const c = document.getElementById('tab-dashboard');
  return { collapsed: w.classList.contains('collapsed'), h: Math.round(w.getBoundingClientRect().height), score: vis('.live-score-header'), lastplay: vis('#lgv-lastplay'),
    lastText: document.getElementById('lgv-lastplay')?.textContent.trim() || '', tabs: vis('.live-tabs'), feed: vis('#lgv-pbp-feed'), linescore: vis('#lgv-linescore'),
    scroll: c ? c.scrollHeight - c.clientHeight : null };
});
const a = await look();
check(`opens expanded: the linescore and the play-by-play show (${a.h}px)`, !a.collapsed && a.linescore && a.tabs && a.feed && !a.lastplay);
await page.screenshot({ path: `${out}/live-open-${theme}.png` });
await page.tap('#lgv-fold'); await page.waitForTimeout(400);
const b = await look();
check(`folded: the scoreboard and the latest play only (${b.h}px, was ${a.h}px)`, b.collapsed && b.score && b.lastplay && !b.tabs && !b.feed && !b.linescore && b.h < a.h - 150, JSON.stringify(b));
check(`the latest play reads (“${b.lastText.slice(0, 60)}”)`, b.lastText.length > 3);
await page.screenshot({ path: `${out}/live-folded-${theme}.png` });
await page.waitForTimeout(6000);   // (plays keep coming while folded)
await page.tap('#lgv-fold'); await page.waitForTimeout(400);
const c = await look();
check('open again: everything shows', !c.collapsed && c.linescore && c.tabs && c.feed && !c.lastplay);
await page.tap('#lgv-fold'); await page.waitForTimeout(300);
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(500);
await page.evaluate(async () => { const App = await import('/baseball-gm/ui/App.js'); await App.init(); });
await page.waitForSelector('#live-game-wrap #lgv-fold', { timeout: 30000 });
const d = await look();
check('the app opened again: expanded', !d.collapsed && d.feed);
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
