// r355 §122.256 (the user's ask, Dec 9): the captain's "C", on the player card only (not the Team screen).
//   The captain's card: a C beside the name, on the header's line; another player's: none; the Team screen: none.
//   The longest name on the club fits beside the C at 360px. A captain who has left: no C.
//   node tools/harness/test-captain-ui.mjs outDir
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
const ids = await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#22C55E', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  const r = SM.get().userTeam.rosterIds;
  const longest = [...r].sort((a, b) => SM.get().players[b].name.length - SM.get().players[a].name.length)[0];
  const other = r.find(id => id !== longest);
  SM.mutate(s => { s.userTeam.captainId = longest; });
  return { cap: longest, other };
});
await page.waitForTimeout(600);
const card = (id) => page.evaluate(async (id) => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const PC = await import('/baseball-gm/ui/components/PlayerCard.js');
  PC.openPlayerCard(id, SM.get());
  await new Promise(r => setTimeout(r, 400));
  const t = document.querySelector('#player-card-sheet .modal-title'), c = t?.querySelector('.pc-captain');
  const head = document.querySelector('#player-card-sheet .modal-header');
  const tr = t?.getBoundingClientRect(), cr = c?.getBoundingClientRect(), hr = head?.getBoundingClientRect();
  const res = { name: t?.textContent, c: !!c, text: c?.textContent, sameLine: !!c && Math.abs((cr.top + cr.bottom) / 2 - (tr.top + tr.bottom) / 2) < 10,
                inside: !!c && cr.right <= hr.right + 0.5 };
  PC.closePlayerCard();
  return res;
}, id);
let v = await card(ids.cap);
check(`the captain's card: a C beside the name (${v.name})`, v.c && v.text === 'C' && v.sameLine && v.inside);
await page.evaluate(async (id) => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const PC = await import('/baseball-gm/ui/components/PlayerCard.js'); PC.openPlayerCard(id, SM.get());
}, ids.cap);
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/captain-card.png` });
await page.evaluate(async () => { const PC = await import('/baseball-gm/ui/components/PlayerCard.js'); PC.closePlayerCard(); });
v = await card(ids.other);
check(`another player's card: no C (${v.name})`, !v.c);
await page.tap('.nav-item[data-tab="roster"]'); await page.waitForTimeout(500);
check('the Team screen: no C', await page.evaluate(() => !document.querySelector('#screen-roster .pc-captain, .tr-row .pc-captain') && ![...document.querySelectorAll('.tr-row')].some(r => /\bC\b/.test(r.querySelector('.tr-name, .tr-sub')?.textContent || '') && r.querySelector('.tr-captain'))));
await page.evaluate(async (id) => { const SM = await import('/baseball-gm/store/StateManager.js'); SM.mutate(s => { s.userTeam.rosterIds = s.userTeam.rosterIds.filter(x => x !== id); }); }, ids.cap);
v = await card(ids.cap);
check('a captain who has left: no C', !v.c);
check('the page doesn\'t scroll sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
