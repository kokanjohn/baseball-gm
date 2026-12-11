// r296 §122.180 the Messages mode in Settings: the row reads Normal; it opens to Important only, Normal and (r322
// §122.221) Hardcore; choosing Hardcore saves it with its words; choosing Important only saves it, the row says so,
// and it holds after a reload. Then an optional message that arrives is the staff's: not in Messages, not in
// Completed; an important one is in Messages.
//   node tools/harness/test-message-mode-ui.mjs outDir [theme]
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots', theme = 'dark'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.evaluate(async (theme) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  SM.mutate(s => { s.settings.theme = theme; });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
}, theme);
await page.waitForTimeout(800);

const openSettings = async () => { await page.tap('#settings-btn'); await page.waitForTimeout(300); };
await openSettings();
const row = async () => page.evaluate(() => document.getElementById('settings-mode-value')?.textContent.trim());
check(`Settings: the Messages row reads “${await row()}”`, (await row()) === 'Full GM');
await page.evaluate(() => document.getElementById('settings-mode-row')?.scrollIntoView({ block: 'center' }));
await page.tap('#settings-mode-row'); await page.waitForTimeout(250);
const opts = await page.evaluate(() => [...document.querySelectorAll('#settings-mode-options [data-mode]')].map(b => ({ m: b.dataset.mode, t: b.textContent.trim(), on: b.classList.contains('active') })));
check(`…it opens to ${opts.map(o => o.t).join(', ')} (Full GM chosen)`,
  opts.length === 4 && opts.map(o => o.t).join() === 'Fantasy,Essentials,Full GM,Hardcore' && opts[2].on);   // (r369 §122.270)
const fit = await page.evaluate(() => { const r = document.getElementById('settings-mode-options')?.getBoundingClientRect(); return [...document.querySelectorAll('#settings-mode-options [data-mode]')].every(b => { const x = b.getBoundingClientRect(); return x.right <= r.right + 1 && x.left >= r.left - 1 && b.scrollWidth <= b.clientWidth + 1; }); });
check('…the four choices fit the row', fit);
await page.screenshot({ path: `${out}/message-mode-${theme}.png` });
// r322 §122.221 Hardcore: saved, with its words
await page.tap('#settings-mode-options [data-mode="hardcore"]'); await page.waitForTimeout(300);
const hard = await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); return SM.get().settings.messageMode; });
const hardAbout = await page.evaluate(() => document.getElementById('settings-mode-about')?.textContent.trim());
check(`choosing Hardcore saves it (${hard}); the row says so (“${await row()}”) with its words (“${hardAbout}”)`, hard === 'hardcore' && (await row()) === 'Hardcore' && /more often/.test(hardAbout) && /winter/.test(hardAbout));
await page.screenshot({ path: `${out}/message-mode-hardcore-${theme}.png` });
// r369 §122.270 Fantasy: saved, with its words
await page.tap('#settings-mode-options [data-mode="fantasy"]'); await page.waitForTimeout(300);
const fan = await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); return SM.get().settings.messageMode; });
const fanAbout = await page.evaluate(() => document.getElementById('settings-mode-about')?.textContent.trim());
check(`choosing Fantasy saves it (${fan}); the row says so (“${await row()}”) with its words (“${fanAbout}”)`, fan === 'fantasy' && (await row()) === 'Fantasy' && /roster/.test(fanAbout));
await page.screenshot({ path: `${out}/message-mode-fantasy-${theme}.png` });
await page.tap('#settings-mode-options [data-mode="important"]'); await page.waitForTimeout(300);
const saved = await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); return SM.get().settings.messageMode; });
const about = await page.evaluate(() => document.getElementById('settings-mode-about')?.textContent.trim());
check(`choosing Essentials saves it (${saved}); the row says so (“${await row()}”) with its words (“${about}”)`, saved === 'important' && (await row()) === 'Essentials' && /staff answer the rest/.test(about));
await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); await SM.save(); });
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1200);
await openSettings();
check(`…and holds after a reload (“${await row()}”)`, (await row()) === 'Essentials');
await page.evaluate(() => document.getElementById('settings-close')?.click());

// An optional message and an important one arrive.
const ids = await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const CE = await import('/baseball-gm/engine/CardEngine.js');
  const { _createInstance } = await import('/baseball-gm/engine/cards/Selection.js');
  const { toInbox, VIA } = await import('/baseball-gm/engine/cards/Entry.js');
  const mk = (id, tag, subject) => _createInstance({ id, tag, sender: 'Community Relations', avatar: '🎈', type: 'normal', subject, body: 'Test.', yesLabel: 'Yes', noLabel: 'No', autoResolve: 'no', yesEffect: {}, noEffect: {} }, {}, SM.get());
  const opt = mk('test_ui_optional', 'CULTURE', 'A mural for the concourse'), imp = mk('test_ui_important', 'OPERATIONS', 'The scoreboard is out');
  SM.mutate(s => { toInbox(s, [opt, imp], () => Date.now(), VIA.SEED); });
  CE.releaseDueCards(Date.now());
  return { opt: opt.instanceId, imp: imp.instanceId };
});
await page.tap('.nav-item[data-tab="decisions"]'); await page.waitForTimeout(500);
const shown = await page.evaluate(() => document.body.innerText);
check('an optional message is the staff\'s: not in Messages', !shown.includes('A mural for the concourse'));
check('…an important one is', shown.includes('The scoreboard is out'));
// answer the important one: Completed shows it, and not the staff's
await page.evaluate(async (id) => { const CE = await import('/baseball-gm/engine/CardEngine.js'); CE.resolve(id, 'yes'); const EB = await import('/baseball-gm/ui/EventBus.js'); EB.emit('inbox:changed'); }, ids.imp);
await page.tap('#itab-completed'); await page.waitForTimeout(500);
const done = await page.evaluate(() => document.body.innerText);
check('…Completed shows the one answered, and not the staff\'s', done.includes('The scoreboard is out') && !done.includes('A mural for the concourse'));
// r371 §122.272 Compose: every recipient in Essentials; in Fantasy, none about the staff's jobs
const people = () => page.evaluate(() => [...document.querySelectorAll('.compose-person')].map(b => b.dataset.channel || b.textContent.trim().split('\n')[0]));
const topicsOf = async (ch) => { await page.click(`.compose-person[data-channel="${ch}"]`); await page.waitForSelector('.compose-to', { timeout: 5000 });
  const t = await page.evaluate(() => [...document.querySelectorAll('.compose-topic-btn')].map(b => b.textContent.replace(/\s+/g, ' ').trim()));
  await page.tap('#itab-completed'); await page.waitForTimeout(200); await page.tap('#itab-compose'); await page.waitForTimeout(300); return t; };
await page.tap('#itab-compose'); await page.waitForTimeout(400);
const essPeople = await people();
check(`Compose in Essentials: everyone (${essPeople.length})`, essPeople.includes('groundskeeper') && essPeople.includes('ticket_office'));
await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); SM.mutate(s => { s.settings.messageMode = 'fantasy'; }); });
await page.tap('#itab-completed'); await page.waitForTimeout(200); await page.tap('#itab-compose'); await page.waitForTimeout(400);
const fanPeople = await people();
await page.screenshot({ path: `${out}/compose-fantasy-${theme}.png` });
check(`Compose in Fantasy: no Head Groundskeeper or Ticket Office (${fanPeople.join(', ')})`, !fanPeople.includes('groundskeeper') && !fanPeople.includes('ticket_office')
  && ['other_gms', 'manager', 'scouting', 'travel'].every(c => fanPeople.some(x => x.startsWith(c.slice(0, 5)))));
const gms = await topicsOf('other_gms');
check(`…Other GMs: trade talk, no welcome (${gms.join(' / ').slice(0, 80)})`, gms.some(t => /Talk trade/.test(t)) && !gms.some(t => /Welcome a new GM/.test(t)));
const trip = await topicsOf(fanPeople.find(x => x.startsWith('travel')));
check(`…Travel Coordinator: the road trip, no road-report ask (${trip.join(' / ').slice(0, 80)})`, trip.some(t => /road trip/.test(t)) && !trip.some(t => /road report/.test(t)));
check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
