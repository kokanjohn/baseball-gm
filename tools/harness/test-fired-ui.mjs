// r436 §122.335 the dismissal screen: the owner has let the GM go, so on the next open a sheet says so, with the time as
// GM, and its one button deletes the save and opens setup for a new team.
//   node tools/harness/test-fired-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message + ' @ ' + (e.stack || '').split('\n').slice(1,3).join(' ')));
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  const SM = await import('/baseball-gm/store/StateManager.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#22C55E', region: 'east', gameMode: 'live' });
  SM.mutate(s => { s.seasonHistory = [{ seasonNum: 1, year: 2026, wins: 88, losses: 74, postseason: { result: 'Lost in the Division Series' } },
                                      { seasonNum: 2, year: 2027, wins: 97, losses: 65, postseason: { result: 'Champions' } }]; });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
});
await page.waitForTimeout(1200);
check('a club still on the job shows no dismissal', await page.locator('#fired-overlay').count() === 0);

await page.evaluate(async () => {   // (the owner lets the GM go: the state the catch-up leaves)
  const SM = await import('/baseball-gm/store/StateManager.js');
  document.documentElement.setAttribute('data-show-fired', '1');
  SM.world(() => SM.mutate(s => { s.ownerWatch = { ...(s.ownerWatch || {}), sinceMs: 1, warnedMs: 2, firedMs: 3, lapsed: [], strikes: 1 }; }));
});
await page.waitForSelector('#fired-overlay.open', { timeout: 15000 }).catch(() => {});
const shown = await page.locator('#fired-overlay.open').count();
check('the dismissal sheet opens on its own', shown === 1);
await page.screenshot({ path: `${out}/fired.png` });
const text = await page.locator('#fired-overlay').innerText().catch(() => '');
check('it says the job is gone', /let go/i.test(text) && /new team/i.test(text), text);
check('it shows the seasons, the record and the title', /2026/.test(text) && /88–74/.test(text) && /97–65/.test(text) && /1 title/.test(text) && /2 playoff trips/.test(text), text);
check('no gendered words', !/\b(he|she|his|her)\b/i.test(text), text);

await page.tap('#fd-go');
await page.waitForTimeout(1500);
const left = await page.evaluate(async () => (await (await import('/baseball-gm/store/StateManager.js')).listSlots()).length);
check('"Start a new team" deleted the save', left === 0, String(left));
check('...and the sheet is gone', await page.locator('#fired-overlay').count() === 0);
check('...and setup is open', await page.evaluate(() => !!document.querySelector('#screen-setup.active') && !!document.querySelector('#setup-content .archetype-card')));
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
