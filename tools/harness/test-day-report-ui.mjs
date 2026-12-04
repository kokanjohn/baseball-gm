// r328 §122.228 the day reports on screen: the groundskeeper's field report in Messages (Thank You, or the day's
// option), the weather's later word in the same message (back on top, in the thread), Thank You warming the
// groundskeeper; the Travel Coordinator's road report; Compose's "Where's the field report?" only while it's late.
//   node tools/harness/test-day-report-ui.mjs outDir [theme]
// Needs a static server on :8765 serving the repo's parent (…/baseball-gm/).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';   // §122.69 the same moment and dice every run
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
const [out = '/tmp/tfo-shots', theme = 'dark'] = process.argv.slice(2);
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
await pinEnv(ctx);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
const now = Date.now();
await page.clock.setFixedTime(now);
await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const info = await page.evaluate(async ({ theme, now }) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const CE = await import('/baseball-gm/engine/CardEngine.js');
  const WM = await import('/baseball-gm/engine/WeatherMessages.js');
  SM.mutate(s => { s.settings.theme = theme; s.userTeam.groundskeeperRelationship = 50; });
  const M = 60_000;
  // Our next home game and our next road game, as if each were tomorrow's first pitch about 3 hours from now.
  const home = SM.get().schedule.find(x => x.isHome && !x.isSpring && x.gameTime > now + 86_400_000);
  const road = SM.get().schedule.find(x => !x.isHome && !x.isSpring && x.gameTime > now + 86_400_000);
  CE.planDayReport(home); CE.planDayReport(road);
  // (the reports arrive now, whatever their time: the screen's look)
  SM.mutate(s => { for (const c of s.scheduledCards || []) if (c._dayReport) c.deliverAtMs = now - 10 * M; });
  CE.releaseDueCards(now);
  const rep = SM.get().inbox.find(c => c._dayReport?.home);
  const trip = SM.get().inbox.find(c => c._dayReport && !c._dayReport.home);
  // The weather's word after it arrived: the tarp goes on (in the same message).
  const T = home.gameTime;
  const e = { kind: 'tarp_on', at: now - 2 * M, reason: 'rain', inGame: false, id: `tarp_on:${T}:x` };
  const m = WM.crewMessage(e, { gameTime: T, opp: home.opponent, seed: 'ui' });
  CE.deliverCrewMessage({ key: `wx:story:1:${T}:${e.id}`, gameTime: T, ...m, reportDay: rep?._rosterKey, must: true, home: true }, now - 2 * M);
  CE.releaseDueCards(now);
  const after = SM.get().inbox.find(c => c.instanceId === rep?.instanceId);
  return { rep: rep?.instanceId, trip: trip?.instanceId, subject: after?.subject, tarp: m.subject, updates: after?._updates?.length || 0,
           opt: rep?.noLabel, tripOpt: trip?.noLabel, standalone: SM.get().inbox.filter(c => c._wxCrew && !c._dayReport).length };
}, { theme, now });
check(`a field report and a road report arrived (${info.opt} / ${info.tripOpt})`, !!info.rep && !!info.trip);
check(`the tarp's word went into the field report (its subject now "${info.subject}"), not a message of its own`, info.updates === 1 && info.subject === info.tarp && info.standalone === 0);
await page.evaluate(async () => { const App = await import('/baseball-gm/ui/App.js'); await App.init(); });
await page.waitForTimeout(800);
const tap = async (sel) => { await page.tap(sel); await page.waitForTimeout(400); };

await tap('.nav-item[data-tab="decisions"]');
await page.waitForTimeout(600);
const order = await page.evaluate(async (rep) => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const ids = [...document.querySelectorAll('[data-open]')].map(el => el.dataset.open);
  const at = (id) => { const c = SM.get().inbox.find(x => x.instanceId === id); return c ? Math.max(c.arrivedAtMs || 0, c._updates?.at(-1)?.atMs || 0) : 0; };
  const i = ids.indexOf(rep), upd = at(rep), arrived = SM.get().inbox.find(x => x.instanceId === rep)?.arrivedAtMs;
  return { i, above: ids.slice(0, Math.max(0, i)).every(id => at(id) >= upd), passed: ids.slice(i + 1).filter(id => at(id) > arrived).length };
}, info.rep);
check(`the updated report sits in Messages by its newest word (row ${order.i + 1})`, order.i >= 0 && order.above, JSON.stringify(order));
await page.screenshot({ path: `${out}/day-report-list-${theme}.png` });
await tap(`[data-open="${info.rep}"]`);
await page.waitForTimeout(2600);
const read = await page.evaluate(() => ({ bodies: [...document.querySelectorAll('.mr-body')].map(b => b.innerText), btn: [...document.querySelectorAll('[data-resolve]')].map(b => b.textContent.trim()) }));
check(`opened: the report, then the tarp in the thread — ${read.btn.join(' / ')}`, read.bodies.length >= 2 && read.bodies.some(b => b.includes(info.tarp))
  && read.btn.includes('Thank You') && read.btn.includes(info.opt), JSON.stringify(read).slice(0, 300));
await page.screenshot({ path: `${out}/day-report-open-${theme}.png`, fullPage: true });
await tap(`[data-resolve="${info.rep}"][data-choice="yes"]`);
await page.waitForTimeout(800);
const rel = await page.evaluate(async (id) => { const SM = await import('/baseball-gm/store/StateManager.js'); return { r: SM.get().inbox.find(c => c.instanceId === id)?.resolved, rel: SM.get().userTeam.groundskeeperRelationship }; }, info.rep);
check(`Thank You: answered, and the groundskeeper a little warmer (${rel.rel})`, rel.r === true && rel.rel === 51);

await tap('.nav-item[data-tab="decisions"]');
await page.waitForTimeout(600);
await tap(`[data-open="${info.trip}"]`);
await page.waitForTimeout(2600);
const tr = await page.evaluate(() => ({ body: document.querySelector('.mr-body')?.innerText || '', btn: [...document.querySelectorAll('[data-resolve]')].map(b => b.textContent.trim()) }));
check(`the road report: the buses, the forecast — ${tr.btn.join(' / ')}`, /bus/i.test(tr.body) && /forecast/i.test(tr.body) && tr.btn.includes('Thank You') && tr.btn.length === 2);
await page.screenshot({ path: `${out}/day-report-road-${theme}.png`, fullPage: true });
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
