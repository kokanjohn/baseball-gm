// r347 (§122.248): one team at a time. Settings offers only Delete Team. The sheet names the club, "Keep My Team"
// keeps it, and "Delete Forever" clears every save and opens setup. A new team is the only save. A save from before r347
// that holds two teams opens the most recently played one, even with no active team remembered. Deleting removes both.
//   node tools/harness/test-delete-team-ui.mjs outDir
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
const URL = 'http://localhost:8765/baseball-gm/';
const newTeam = (city, nickname, archetypeId = 'contender') => page.evaluate(async ([city, nickname, archetypeId]) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId, gmName: 'GM', city, nickname, icon: '⚾', primaryColor: '#F5D253', secondaryColor: '#34C97A', region: 'east', gameMode: 'live' });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
}, [city, nickname, archetypeId]);
const slots = () => page.evaluate(async () => (await (await import('/baseball-gm/store/StateManager.js')).listSlots()).map(s => s.teamName));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); await SM.deleteAllSlots(); });
await newTeam('Riverton', 'Rails');
await page.waitForTimeout(800);

// Settings: one row about teams, and it deletes.
await page.click('#settings-btn');
await page.waitForTimeout(400);
const row = await page.evaluate(() => {
  const r = document.getElementById('settings-reset-row');
  const sec = r?.closest('.settings-section');
  return { text: r?.textContent.replace(/\s+/g, ' ').trim(), label: sec?.querySelector('.settings-section-label')?.textContent.trim(),
    rows: sec ? sec.querySelectorAll('.settings-row').length : 0 };
});
check(`Settings has one Team row: "${row.text}" under "${row.label}"`, /^Delete Team/.test(row.text || '') && row.label === 'Team' && row.rows === 1, JSON.stringify(row));
check(`r348 with push notifications not on (permission ${await page.evaluate(() => Notification.permission)}), the individual alerts are hidden`,
  await page.evaluate(() => document.getElementById('notif-options')?.offsetParent === null && Notification.permission !== 'granted'));
check('…nothing offers switching or a second team', await page.evaluate(() => !/Switch Team|New \/ Switch|Manage your saves/i.test(document.getElementById('settings-modal')?.textContent || '')));

await page.click('#settings-reset-row');
await page.waitForTimeout(500);
const sheet = await page.evaluate(() => ({ open: !!document.querySelector('#dt-overlay.open'),
  title: document.querySelector('.dt-title')?.textContent, where: document.querySelector('.dt-where')?.textContent,
  settingsOpen: document.getElementById('settings-modal')?.classList.contains('open') }));
await page.screenshot({ path: `${out}/delete-team-sheet.png` });
check(`the sheet names the club: "${sheet.title}" (${sheet.where})`, sheet.open && sheet.title === 'Delete Riverton Rails?' && /Season \d+/.test(sheet.where || '') && !sheet.settingsOpen, JSON.stringify(sheet));

await page.click('#dt-cancel');
await page.waitForTimeout(300);
check('"Keep My Team" keeps it', !(await page.evaluate(() => !!document.getElementById('dt-overlay'))) && (await slots()).join() === 'Riverton Rails');

await page.click('#settings-btn'); await page.waitForTimeout(400);
await page.click('#settings-reset-row'); await page.waitForTimeout(400);
await page.click('#dt-delete');
await page.waitForTimeout(1200);
const after = await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  let state = null; try { state = SM.get(); } catch { state = null; }
  return { state, active: localStorage.getItem('bgm_activeSlotId'),
    setup: !!document.querySelector('#screen-setup.active') && !!document.querySelector('#setup-content .archetype-card'),
    archUsed: document.querySelectorAll('.archetype-card.used, .arch-used-badge').length };
});
await page.screenshot({ path: `${out}/delete-team-setup.png` });
check('"Delete Forever" deletes the save and opens setup', after.state === null && !after.active && after.setup && (await slots()).length === 0, JSON.stringify({ ...after, state: !!after.state }));
check('…every archetype is open in setup', after.archUsed === 0);

// A new team is the only save; a second new team replaces the first.
await newTeam('Lakeport', 'Larks', 'ember');
await page.waitForTimeout(600);
check(`the new team is the only save (${(await slots()).join()})`, (await slots()).join() === 'Lakeport Larks');
await newTeam('Lakeport', 'Loons', 'ember');
check(`a new team replaces the saved one, even with the same archetype (${(await slots()).join()})`, (await slots()).join() === 'Lakeport Loons');

// A save from before r347 with two teams: the most recent opens, even with no active team remembered; Delete clears both.
await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const DB = await import('/baseball-gm/store/DB.js');
  const st = JSON.parse(JSON.stringify(SM.get()));
  st.userTeam.city = 'Old'; st.userTeam.nickname = 'Club';
  await DB.saveSlot({ slotId: 'pre-r347-second', teamName: 'Old Club', archetype: st.archetype, seasonNum: 1, lastPlayed: Date.now() - 86400000, state: st });
  localStorage.removeItem('bgm_activeSlotId');
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const reopened = await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const t = SM.get()?.userTeam;
  return { name: t ? `${t.city} ${t.nickname}` : null, active: !!localStorage.getItem('bgm_activeSlotId') };
});
check(`with no active team remembered, the most recently played team opens (${reopened.name})`, reopened.name === 'Lakeport Loons' && reopened.active, JSON.stringify(reopened));
await page.click('#settings-btn'); await page.waitForTimeout(400);
await page.click('#settings-reset-row'); await page.waitForTimeout(400);
await page.click('#dt-delete'); await page.waitForTimeout(1200);
check('Delete clears every saved team', (await slots()).length === 0);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
