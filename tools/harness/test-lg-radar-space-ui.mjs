// r354 §122.255 (the user's report, Dec 9): a league game's sheet (Scores → a game between two other clubs).
//   The Radar button sat on the header's bottom line. It has room now: at least 8px below the line, and room
//   before what follows.
//   node tools/harness/test-lg-radar-space-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
const picked = await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#22C55E', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  // the first day's first league game not yet final (the Radar button shows until the final)
  const dm = SM.get().leagueSchedule?.dayMap || {};
  for (const date of Object.keys(dm).sort()) {
    const g = dm[date].find(x => !x.played && x.homeId !== 'user' && x.awayId !== 'user');
    if (g) { const LG = await import('/baseball-gm/ui/components/LiveGame.js'); LG.openLeagueGame(date, g.id); return { date, id: g.id }; }
  }
  return null;
});
await page.waitForTimeout(700);
const m = await page.evaluate(() => {
  const head = document.querySelector('#lg-viewer .lg-head'), row = document.querySelector('#lg-viewer .lg-wx'), btn = row?.querySelector('.lg-radar-btn');
  const next = row?.nextElementSibling;
  if (!head || !btn) return null;
  const h = head.getBoundingClientRect(), b = btn.getBoundingClientRect(), n = next?.getBoundingClientRect();
  return { above: Math.round(b.top - h.bottom), below: n ? Math.round(n.top - b.bottom) : null };
});
check(`a league game's sheet with a Radar button (${picked?.date})`, !!picked && !!m);
check(`room above the Radar button, under the header's line (${m?.above}px)`, m && m.above >= 8);
check(`room below it (${m?.below}px)`, m && (m.below == null || m.below >= 6));
await page.screenshot({ path: `${out}/lg-radar-space.png` });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
