// r351 §122.252 (the user's ask, Dec 9): Team → Players has League's stats season picker.
//   - one on each table's title (Hitters, Pitchers), both on the same choice, at the right;
//   - before the first spring day is over: last season; from then on, this spring (green) with spring's numbers;
//   - picking last season holds it and shows that line (both tables); picking the calendar's own goes back to it;
//   - the regular season: this season, the first choice; no "S20" marks on the rows.
//   node tools/harness/test-team-years-ui.mjs outDir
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
const facts = await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  const PF = await import('/baseball-gm/engine/PlayerFactory.js');
  const X = await import('/baseball-gm/engine/Seasons.js');
  return { year: PF.baseballYear(SM.get()), season: X.leagueSeason(SM.get().seasonNum) };
});
await page.waitForTimeout(800);
await page.tap('.nav-item[data-tab="roster"]'); await page.waitForTimeout(500);

// the first hitter's and the first pitcher's H/AB and IP, the pickers, and any "S20" mark
const read = () => page.evaluate(() => {
  const blocks = [...document.querySelectorAll('.tr-block')];
  const sels = blocks.map(b => b.querySelector('.tr-title .tr-year-sel'));
  const t = blocks[0]?.querySelector('.tr-title')?.getBoundingClientRect(), s = sels[0]?.getBoundingClientRect();
  const cell = (b, k) => b?.querySelector(`.tr-row[data-player] .tr-c-${k}`)?.textContent.trim();
  const ids = (b) => b?.querySelector('.tr-row[data-player]')?.dataset.player;
  return { n: sels.filter(Boolean).length, values: sels.map(x => x?.value), labels: sels.map(x => x?.selectedOptions[0]?.textContent),
           opts: [...(sels[0]?.options || [])].map(o => o.textContent), green: sels.map(x => !!x?.classList.contains('tr-year-spring')),
           right: !!t && !!s && Math.abs(t.right - s.right) < 24, hab: cell(blocks[0], 'hab'), ip: cell(blocks[1], 'ip'),
           hitter: ids(blocks[0]), pitcher: ids(blocks[1]),
           marks: [...document.querySelectorAll('.tr-row .tr-sub')].filter(e => /\bS\d{1,2}\b/.test(e.textContent)).length };
});
let v = await read();
check(`a picker on each table's title, at the right (${v.n})`, v.n === 2 && v.right);
check(`before the first spring day is over: last season (${v.labels.join(' / ')}; ${v.opts.join(', ')})`,
      v.labels.every(l => l === `Season ${facts.season - 1}`) && !v.green.some(Boolean));
// last season's line, as the record has it
const last = await page.evaluate(async ({ h, p, y }) => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const line = (id) => (SM.get().players[id].seasonLog || []).filter(e => e.year === y && e.stats).at(-1)?.stats || {};
  const hs = line(h), ps = line(p), outs = ps.outs || Math.round((ps.ip || 0) * 3);
  return { hab: hs.ab ? `${hs.h || 0}/${hs.ab}` : '--/--', ip: outs ? `${Math.floor(outs / 3)}.${outs % 3}` : '--' };
}, { h: v.hitter, p: v.pitcher, y: facts.year - 1 });
check(`last season's numbers (${v.hab}, ${v.ip} IP)`, v.hab === last.hab && v.ip === last.ip, JSON.stringify(last));
check(`no season marks on the rows (${v.marks})`, v.marks === 0);

// The first spring day over, with spring numbers: this spring, green, its numbers.
await page.evaluate(async ({ h, p }) => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const first = SM.get().schedule.filter(g => g.isSpring).map(g => g.date).sort()[0];
  SM.mutate(s => {
    for (const g of s.schedule) if (g.isSpring && g.date === first) { g._committed = true; g.status = 'final'; }
    for (const g of s.leagueSchedule?.dayMap?.[first] || []) g.played = true;
    Object.assign(s.players[h].springStats, { g: 2, ab: 7, h: 3, hr: 1 });
    Object.assign(s.players[p].springStats, { g: 1, gs: 1, outs: 8, er: 1, h_allowed: 2, bb: 1, k: 3 });
  });
  const TS = await import('/baseball-gm/ui/screens/TeamScreen.js'); TS.refresh();
}, { h: v.hitter, p: v.pitcher });
await page.waitForTimeout(300);
v = await read();
check(`the first spring day over: this spring, green, on both (${v.labels.join(' / ')})`,
      v.labels.every(l => l === `Season ${facts.season} Spring`) && v.green.every(Boolean));
check(`this spring's numbers (${v.hab}, ${v.ip} IP)`, v.hab === '3/7' && v.ip === '2.2');
await page.screenshot({ path: `${out}/team-years-spring.png` });

// Pick last season on the Pitchers table: both tables follow, and it holds.
await page.selectOption('.tr-block:nth-of-type(2) .tr-year-sel', `y:${facts.year - 1}`).catch(async () => {
  await page.locator('.tr-year-sel').nth(1).selectOption(`y:${facts.year - 1}`);
});
await page.waitForTimeout(300);
v = await read();
check(`picking last season: both tables on it (${v.labels.join(' / ')}), its numbers (${v.hab}, ${v.ip})`,
      v.values.every(x => x === `y:${facts.year - 1}`) && v.hab === last.hab && v.ip === last.ip && !v.green.some(Boolean));
await page.evaluate(async () => { const TS = await import('/baseball-gm/ui/screens/TeamScreen.js'); TS.refresh(); });
await page.waitForTimeout(200);
check('it holds through a redraw', (await read()).values.every(x => x === `y:${facts.year - 1}`));
// Back to the calendar's own: spring again.
await page.locator('.tr-year-sel').first().selectOption('spring'); await page.waitForTimeout(300);
v = await read();
check(`picking this spring again: both back on it (${v.labels.join(' / ')})`, v.values.every(x => x === 'spring'));

// The regular season: this season first, from zero.
await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  SM.mutate(s => { s.phase = 'REGULAR_SEASON'; });
  const TS = await import('/baseball-gm/ui/screens/TeamScreen.js'); TS.refresh();
});
await page.waitForTimeout(300);
v = await read();
check(`the regular season: this season, first (${v.labels.join(' / ')}; ${v.opts.join(', ')})`,
      v.values.every(x => x === 'season') && v.opts[0] === `Season ${facts.season}` && v.opts.includes(`Season ${facts.season} Spring`) && v.hab === '--/--');
check(`no season marks on the rows (${v.marks})`, v.marks === 0);
check('the page doesn\'t scroll sideways', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
await page.screenshot({ path: `${out}/team-years-season.png` });

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
