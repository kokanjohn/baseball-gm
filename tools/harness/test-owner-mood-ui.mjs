// r450 §122.350 The owner's mood on his card and what moved his trust lately on his sheet; the red note on a message that spends.
//   node tools/harness/test-owner-mood-ui.mjs outDir [theme]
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
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.evaluate(async ({ theme }) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const now = Date.now();
  SM.mutate(s => {
    s.settings.theme = theme;
    s.userTeam.ownerTrust = 33;
    s.userTeam.finances.funds = -5;   // ($K: a small shortfall, inside the owner's overdraft)
    s.userTeam._trustLog = [{ t: now - 3 * 86400000, d: -4, why: 'Paydays with the books strained', n: 2 }];
    s.inbox = [...(s.inbox || []), { instanceId: 'tst-sponsor', cardId: 'tst_sponsor', sender: 'Partnerships', avatar: '🤝', tag: 'SPONSORS', type: 'normal',
      subject: 'A sponsor wants a bigger sign', preview: 'They will pay for it.', body: 'They want a bigger sign, and we would put up the frame.', yesLabel: 'Build It ($2K)', noLabel: 'Pass', _budgetCost: 2,
      deliveredAtMs: now - 60000, arrivedAtMs: now - 60000, expiresAtMs: now + 86400000 },
      { instanceId: 'tst-done', cardId: 'tst_done', sender: 'Media Relations', subject: 'The radio interview', body: 'Done.', yesLabel: 'Do It', noLabel: 'Pass', resolved: true, choice: 'yes', resolvedAtMs: now - 3600000, _impact: [{ label: 'Owner trust', delta: 2, from: 31, to: 33, unit: 'pts' }] }];
  });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
}, { theme });
await page.waitForTimeout(1000);
// the owner's card and sheet
await page.click('.nav-item:nth-child(3)'); await page.waitForTimeout(600);
await page.click('#tsubtab-staff'); await page.waitForTimeout(400);
const role = await page.evaluate(() => document.querySelector('[data-staff="owner"] .staff-card-role')?.textContent.trim() || '');
check(`the owner's card says his mood (“${role}”)`, role === 'Owner · Losing patience');
await page.click('[data-staff="owner"]'); await page.waitForTimeout(500);
const lately = await page.evaluate(() => [...document.querySelectorAll('.owner-lately')].map(e => e.textContent.trim()));
check(`his sheet: what moved it lately, newest first (${lately.join(' | ')})`, lately.length === 2 && /radio interview/.test(lately[0]) && /^▲/.test(lately[0]) && /Paydays/.test(lately[1]) && /^▼/.test(lately[1]));
check('no number in the lately lines', lately.every(t => !/\d/.test(t)));
await page.screenshot({ path: `${out}/owner-sheet-${theme}.png` });
await page.keyboard.press('Escape').catch(() => {}); await page.evaluate(() => document.querySelectorAll('.swap-overlay, .sheet-overlay, .modal-overlay').forEach(e => e.remove()));
// the red note on a message that spends (trust back up: a low-trust owner leaves almost no overdraft, and the answer can't be chosen)
await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); SM.mutate(s => { s.userTeam.ownerTrust = 65; }); });
await page.click('.nav-item:nth-child(2)'); await page.waitForTimeout(600);
await page.evaluate(() => document.querySelector('[data-open="tst-sponsor"]')?.click()); await page.waitForTimeout(500);
const note = await page.evaluate(() => document.getElementById('red-spend-note')?.textContent.trim() || '');
check(`in the red, a message that spends says so (“${note}”)`, /in the red/i.test(note) && /owner/i.test(note));
await page.screenshot({ path: `${out}/red-note-${theme}.png` });
await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); SM.mutate(s => { s.userTeam.finances.funds = 900; }); });
await page.evaluate(() => document.getElementById('mr-back')?.click()); await page.waitForTimeout(300);
await page.evaluate(() => document.querySelector('[data-open="tst-sponsor"]')?.click()); await page.waitForTimeout(500);
check('in the black: no note', !(await page.$('#red-spend-note')));
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
