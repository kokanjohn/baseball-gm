// r391 §122.289 In the real app: ask before deciding. A sponsor deal shows "Ask Marketing" and "Ask the Owner" side by
// side; asking sends the question (a toast says who), both buttons give way to "Asked Marketing", and the answer comes
// as a message a little later, in words. Not on a live message; none in Essentials.
//   node tools/harness/test-ask-ui.mjs outDir [theme]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots', theme = 'dark'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block', timezoneId: 'America/New_York' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
const id = await page.evaluate(async ({ theme }) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'lab', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  SM.mutate(s => { s.settings.theme = theme; s.push = { ...(s.push || {}), quietStart: '23:59', quietEnd: '00:00' }; });
  const POOLS = await import('/baseball-gm/data/cards-pool.js');
  const { _createInstance } = await import('/baseball-gm/engine/cards/Selection.js');
  const def = Object.values(POOLS).filter(Array.isArray).flat().map(e => e?.card || e).find(d => d?.id === 'ad1');
  const inst = _createInstance(def, GE.buildCardContext(), SM.get());
  SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: Date.now(), expiresAtMs: Date.now() + 2 * 86_400_000 }); });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  App.switchTab('decisions');
  return inst.instanceId;
}, { theme });
await page.waitForTimeout(400);
await page.click(`[data-open="${id}"]`); await page.waitForTimeout(300);
const btns = await page.$$eval('.ask-row button', bs => bs.map(b => ({ t: b.textContent.trim(), d: b.disabled })));
check(`a sponsor deal: ${btns.map(b => `"${b.t}"`).join(' and ')}`, btns.length === 2 && btns[0].t === 'Ask Marketing' && btns[1].t === 'Ask the Owner' && !btns[0].d);
const row = await page.$eval('.ask-row', el => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; });
check(`side by side on one line (${Math.round(row.w)}×${Math.round(row.h)})`, row.h < 60);
await page.screenshot({ path: `${out}/ask-${theme}.png` });
await page.click('[data-ask-who="staff"]'); await page.waitForTimeout(500);
const toast = await page.evaluate(() => document.querySelector('.toast, #toast, .app-toast')?.textContent || '');
const after = await page.$$eval('.ask-row button', bs => bs.map(b => ({ t: b.textContent.trim(), d: b.disabled })));
check(`asked: "${after.map(b => b.t).join(', ')}" (${toast.trim()})`, after.length === 1 && after[0].t === 'Asked Marketing' && after[0].d && /Marketing/.test(toast));
const answer = await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const c = SM.get().inbox.find(x => x._asked);
  return { asked: !!c?._asked, at: c?._asked?.answerAt };
});
check('the answer is on its way, later', answer.asked && answer.at > Date.now());
await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  SM.mutate(s => { s.settings.messageMode = 'important'; s.inbox.forEach(c => { delete c._asked; }); });
  const EB = await import('/baseball-gm/ui/EventBus.js'); EB.emit('inbox:changed');
});
await page.waitForTimeout(300);
check('none in Essentials', (await page.$$('.ask-row')).length === 0);
check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
