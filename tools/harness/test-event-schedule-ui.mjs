// r300 §122.189 an event the club hosts on the Schedule, like a game (the user's choice): its card in its month with
// the games, its place and time, its forecast within ten days (tap: the forecast sheet); a moved one says from when,
// a cancelled one is struck through; one declined isn't there.
//   node tools/harness/test-event-schedule-ui.mjs outDir [theme]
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
const setup = await page.evaluate(async (theme) => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾', primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const DAY = 86_400_000;
  const d0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
  // three events: one hosted in three days (the lot), one moved by the rain, one cancelled, one declined
  const soon = d0(Date.now() + 3 * DAY), later = d0(Date.now() + 6 * DAY), off = d0(Date.now() + 8 * DAY), no = d0(Date.now() + 9 * DAY);
  const season = SM.get().seasonNum || 1;
  const ev = (defId, start, extra = {}) => ({ id: `${season}:${defId}`, defId, start, days: 1, ...extra });
  const events = [ev('car_show', soon), ev('fireworks', later, { moved: { from: d0(Date.now() + 2 * DAY), to: later, n: 1 } }), ev('drone_show', off, { cancelled: true }), ev('wedding', no)];
  const note = (e, choice) => ({ _note: true, instanceId: `ask-${e.defId}`, cardId: 'ev_ask', resolved: true, choice, arrivedAtMs: Date.now() - DAY, _eventId: e.id, _eventStep: 'ask' });
  SM.mutate(s => {
    s.settings.theme = theme;
    s.calendar = { season, events };
    s.messageHistory = [...(s.messageHistory || []), note(events[0], 'yes'), note(events[1], 'yes'), note(events[2], 'yes'), note(events[3], 'no')];
  });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  return { soon };
}, theme);
await page.waitForTimeout(800);
await page.tap('.nav-item[data-tab="schedule"]'); await page.waitForTimeout(600);
// open every month so the events are drawn
await page.evaluate(() => document.querySelectorAll('#schedule-content .month-header').forEach(h => { if (!h.nextElementSibling?.classList.contains('open')) h.click(); }));
await page.waitForTimeout(500);
const rows = await page.evaluate(() => [...document.querySelectorAll('#schedule-content .event-item')].map(r => ({ text: r.innerText.replace(/\s+/g, ' '), off: r.classList.contains('event-off'), fc: !!r.querySelector('[data-ev-fc]') })));
check(`the hosted events are on the Schedule (${rows.length})`, rows.length === 3, JSON.stringify(rows));
const car = rows.find(r => /Classic Car Show/.test(r.text));
check(`…like a game: its date, title, place and time (“${car?.text.slice(0, 90)}”)`, !!car && !/\bA classic car show/i.test(car.text) && /Hosting · in the parking lot/.test(car.text) && /\d{1,2}:\d{2}/.test(car.text) && /event/i.test(car.text));
check('…with its forecast within ten days', !!car?.fc);
await page.waitForTimeout(2500);
const fcText = await page.evaluate(() => document.querySelector('#schedule-content [data-ev-fc]')?.textContent.trim());
check(`…the forecast filled in (“${fcText}”)`, !!fcText && fcText !== 'Forecast…' && /°/.test(fcText));
const fire = rows.find(r => /fireworks/i.test(r.text)), drone = rows.find(r => /drone/i.test(r.text));
check(`a moved one says from when (“${fire?.text.match(/Moved from [^·]+/)?.[0] || ''}”); a cancelled one is struck through`, !!fire && /Moved from .+\(rain\)/.test(fire.text) && !!drone && drone.off && /cancelled/i.test(drone.text));
check('one declined isn\'t there', !rows.some(r => /wedding/i.test(r.text)));
// the order: among the games by time
const ordered = await page.evaluate(() => {
  const items = [...document.querySelectorAll('#schedule-content .month-body.open > .game-item')];
  return items.map(r => r.classList.contains('event-item') ? 'E' : 'G').join('');
});
check('…among the games, by time', /G.*E|E.*G/.test(ordered));
await page.evaluate(() => document.querySelector('#schedule-content .event-item')?.scrollIntoView({ block: 'center' }));
await page.screenshot({ path: `${out}/event-schedule-${theme}.png` });
await page.tap('#schedule-content [data-ev-fc]'); await page.waitForTimeout(800);
check('tapping the forecast opens the forecast sheet', await page.evaluate(() => !!document.getElementById('fc-sheet')));
check('no errors on the page', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
