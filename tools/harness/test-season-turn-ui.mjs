// r340 §122.241 three things the season's turn showed (the user's audit, Dec 5):
//   - "A Legacy Complete" only when it's earned (Dynasty tier and a championship), never at every season's end,
//     and one a save from before r340 left queued is skipped;
//   - the Dashboard's meters are whole numbers (Owner Trust read "11.825");
//   - the Division box reads "–" until a regular-season game is played, every season (the first read "5th").
//   node tools/harness/test-season-turn-ui.mjs outDir
// Needs a static server on :8765 serving the repo's parent (…/baseball-gm/).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';   // §122.69 the same moment and dice every run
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
await page.waitForTimeout(400);
const ms = await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const { MILESTONE_SCREENS } = await import('/baseball-gm/data/constants.js');
  // a save from before r340: the legend screen queued at a season's end, not earned
  SM.mutate(s => { s.franchiseLegendFired = false; s.milestoneQueue = [{ ...MILESTONE_SCREENS.FRANCHISE_LEGEND }, { ...MILESTONE_SCREENS.OFFSEASON }]; });
  const first = GE.checkMilestone();
  // earned: it shows
  SM.mutate(s => { s.franchiseLegendFired = true; s.milestoneQueue = [{ ...MILESTONE_SCREENS.FRANCHISE_LEGEND }]; });
  const earned = GE.checkMilestone();
  SM.mutate(s => { s.milestoneQueue = []; s.userTeam.ownerTrust = 11.825; s.userTeam.morale = 64.6; s.userTeam.atmosphere = 40.4; });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  return { phase: MILESTONE_SCREENS.FRANCHISE_LEGEND.triggerPhase, first: first?.id, earned: earned?.id };
});
await page.waitForTimeout(1000);
check(`the legend screen has no phase of its own (${ms.phase}): only its event queues it`, ms.phase == null);
check(`one left queued from an old save, not earned, is skipped (next: ${ms.first})`, ms.first === 'OFFSEASON');
check(`earned, it shows (${ms.earned})`, ms.earned === 'FRANCHISE_LEGEND');

const dash = async () => page.evaluate(() => ({
  // (r446 §122.346 Owner Trust is a card now, beside the Record card)
  meters: [...document.querySelectorAll('.morale-val, #dash-trust-card .stat-value')].map(e => e.textContent.trim()),
  div: document.querySelector('.div-pos-value')?.textContent.trim(),
}));
const d0 = await dash();
check(`the meters are whole numbers (${d0.meters.join(', ')})`, d0.meters.length >= 3 && d0.meters.every(v => /^\d+$/.test(v)) && d0.meters.includes('12'));
check(`before a regular-season game: Division "–" (${d0.div})`, d0.div === '–');
// r345 §122.246 today's date, a small card left of the game banner; the banner's title on one line
const dc = await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js'); const { ballDate } = await import('/baseball-gm/engine/BallDate.js');
  const b = ballDate(SM.get(), Date.now()), card = document.querySelector('#dash-date'), ban = document.querySelector('.banner-row .week-banner');
  const t = document.querySelector('.banner-row .week-text');
  return { text: card?.innerText.replace(/\s+/g, ' ').trim(), want: `${['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][b.getMonth()]} ${b.getDate()}`,
           left: card && ban ? card.getBoundingClientRect().right <= ban.getBoundingClientRect().left : false,
           oneLine: t ? t.scrollHeight <= t.clientHeight + 2 && t.getBoundingClientRect().height < 34 : false };
});
check(`today's date card, left of the banner ("${dc.text}")`, dc.text?.toUpperCase() === dc.want && dc.left);
check('the banner title on one line', dc.oneLine);
await page.screenshot({ path: `${out}/turn-dash.png` });
await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  SM.mutate(s => { s.userTeam.wins = 3; s.userTeam.losses = 1; });
  const App = await import('/baseball-gm/ui/App.js'); App.switchTab('schedule'); App.switchTab('dashboard');
});
await page.waitForTimeout(600);
const d1 = await dash();
check(`after games: the place (${d1.div})`, /^\d+(st|nd|rd|th)$/.test(d1.div || ''));
check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
