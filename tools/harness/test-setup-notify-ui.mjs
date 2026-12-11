// r337 §122.238 notifications on by default for a new team: "Take the Job" asks for the browser's permission on the
// tap itself (a prompt shows only from a tap), and once the club is running turns the alerts on (enablePush).
// Already allowed: no prompt, turned back on. Blocked: no prompt, nothing turned on.
//   node tools/harness/test-setup-notify-ui.mjs outDir
// Needs a static server on :8765 serving the repo's parent (…/baseball-gm/).
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { pinEnv } from './ui-env.mjs';   // §122.69 the same moment and dice every run
const require = createRequire(execSync('npm root -g').toString().trim() + '/');
const { chromium } = require('playwright');
let ok = true;
const check = (name, cond, info = '') => { ok = ok && cond; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && info ? ' — ' + info : ''}`); };

const browser = await chromium.launch();
for (const [perm, answer] of [['default', 'granted'], ['default', 'denied'], ['granted', null], ['denied', null]]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
  await pinEnv(ctx);
  // a stand-in for the browser's prompt: records when it's asked, and whether a tap was on at the time
  await ctx.addInitScript(([perm, answer]) => {
    window.__asked = [];
    let state = perm;
    class FakeNotification { static get permission() { return state; }
      static requestPermission() { window.__asked.push({ active: !!navigator.userActivation?.isActive }); if (state === 'default') state = answer; return Promise.resolve(state); /* once answered, the same answer without a prompt */ } }
    Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true });
    if (!('PushManager' in window)) window.PushManager = function () {};
    localStorage.setItem('bgm_notif_enabled', 'false');   // a pause left from another club
  }, [perm, answer]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://localhost:8765/baseball-gm/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.tap('.archetype-card[data-archetype="lab"]'); await page.tap('#arch-next-btn'); await page.waitForTimeout(250);
  await page.tap('.region-card[data-region="south"]'); await page.tap('#region-next-btn'); await page.waitForTimeout(250);
  await page.tap('#start-btn'); await page.waitForTimeout(250);
  await page.keyboard.type('Harbor City'); await page.keyboard.press('Enter');
  await page.keyboard.type('Nighthawks'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  await page.tap('#start-btn'); await page.waitForTimeout(250);   // (r370 §122.271 on to the messages step)
  await page.tap('#mode-start-btn');
  await page.waitForFunction(() => !!document.querySelector('.nav-item[data-tab="dashboard"]'), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => ({ asked: window.__asked, pref: localStorage.getItem('bgm_notif_enabled'), club: !!document.querySelector('.nav-item[data-tab="dashboard"]') }));
  const label = `${perm}${answer ? ` → ${answer}` : ''}`;
  if (perm === 'default') {
    check(`${label}: "Take the Job" asks on the tap (${JSON.stringify(r.asked)})`, r.asked.length >= 1 && r.asked[0].active);
    check(`${label}: ${answer === 'granted' ? 'notifications turned on' : 'nothing turned on'} (pref ${r.pref})`, answer === 'granted' ? r.pref === 'true' : r.pref === 'false');
  } else {
    check(`${label}: no prompt (${perm === 'granted' ? 'already allowed' : 'blocked: never asked'}; ${r.asked.length} call${r.asked.length === 1 ? '' : 's'})`, perm === 'granted' || r.asked.length === 0);
    check(`${label}: ${perm === 'granted' ? 'turned back on' : 'nothing turned on'} (pref ${r.pref})`, perm === 'granted' ? r.pref === 'true' : r.pref === 'false');
  }
  check(`${label}: the club starts; no page errors`, r.club && errors.length === 0, errors.join(' | '));
  await ctx.close();
}
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
