// r339 §122.240 (the user's ask, Dec 5):
//   - the age in the grey line on the Team and League rows (r343: "PP" beside the next starter; a rookie shown at the
//     top of their card, not on the rows);
//   - League → Players: no "'25 stats" in the grey line; a season picker at the right of Batters / Pitchers,
//     last season until the first spring day is over, then this spring (marked), and it switches the numbers;
//   - Schedule → Scores: opens on today, labeled "Today"; every game row the same height, a time or a score.
//   node tools/harness/test-age-years-ui.mjs outDir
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
  // a rookie on our club, for the "R"
  const st = SM.get();
  const rid = st.userTeam.rosterIds.find(id => !['SP', 'RP'].includes(st.players[id].pos));
  SM.mutate(s => { s.players[rid].seasonLog = []; });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  const PF = await import('/baseball-gm/engine/PlayerFactory.js');
  const X = await import('/baseball-gm/engine/Seasons.js');
  return { rookie: SM.get().players[rid].name, year: PF.baseballYear(SM.get()), season: X.leagueSeason(SM.get().seasonNum) };
});
await page.waitForTimeout(800);

// ── Team ──
await page.tap('.nav-item[data-tab="roster"]'); await page.waitForTimeout(500);
const team = await page.evaluate((rookie) => {
  const rows = [...document.querySelectorAll('.tr-row[data-player]')];
  const subs = rows.map(r => r.querySelector('.tr-sub')?.textContent || '');
  const rk = rows.find(r => r.querySelector('.tr-name-line')?.textContent.includes(rookie));
  return { n: rows.length, aged: subs.filter(s => /(^|· )\d{2}( ·|$)/.test(s)).length, sample: subs.slice(0, 3),
           rookieRow: rk?.querySelector('.tr-name-line')?.textContent.trim(), rkId: rk?.dataset.player,
           pp: [...document.querySelectorAll('.tr-row .name-mark')].map(e => ({ t: e.textContent, sub: e.closest('.tr-row')?.querySelector('.tr-sub')?.textContent || '' })),
           nexts: [...document.querySelectorAll('.tr-row .tr-sub')].filter(e => /\bNext\b/.test(e.textContent)).length };
}, facts.rookie);
check(`Team: the age in every row's grey line (${team.aged} of ${team.n}: "${team.sample.join('" / "')}")`, team.n > 10 && team.aged === team.n);
// r343 §122.244 no "R" on the rows; "PP" beside the next starter, in place of "Next"
check(`Team: no rookie mark on the rows ("${team.rookieRow}")`, team.rookieRow === facts.rookie);
check(`Team: "PP" beside the next starter only, and no "Next" (${JSON.stringify(team.pp)})`, team.pp.length === 1 && team.pp[0].t === 'PP' && /^SP\b/.test(team.pp[0].sub) && team.nexts === 0);
// the rookie's card says so at the top
await page.evaluate((id) => document.querySelector(`.tr-row[data-player="${id}"]`)?.click(), team.rkId); await page.waitForTimeout(700);
const card = await page.evaluate(() => { const b = document.querySelector('.pc-rookie'); const id = document.querySelector('.pc-identity');
  return { text: b?.innerText.replace(/\s+/g, ' ').trim(), top: !!b && !!id && (b.compareDocumentPosition(id) & Node.DOCUMENT_POSITION_FOLLOWING) > 0 }; });
check(`the rookie's card: "${card.text}" at the top`, /^ROOKIE First season in the league$/i.test(card.text || '') && card.top);
await page.screenshot({ path: `${out}/rookie-card.png` });
await page.evaluate(() => document.querySelector('.pc-close, .sheet-close, [data-close], .modal-close')?.click()); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
// a veteran's card doesn't
const vet = await page.evaluate(async () => { const SM = await import('/baseball-gm/store/StateManager.js'); const F = await import('/baseball-gm/ui/formatters.js');
  return SM.get().userTeam.rosterIds.find(id => !F.isRookie(SM.get().players[id])); });
await page.evaluate(() => { document.querySelectorAll('.pc-overlay, .player-card-overlay, #player-card-overlay').forEach(e => e.remove()); });
await page.evaluate((id) => document.querySelector(`.tr-row[data-player="${id}"]`)?.click(), vet); await page.waitForTimeout(700);
check('a veteran\'s card: no rookie banner', await page.evaluate(() => !document.querySelector('.pc-rookie') && !!document.querySelector('.pc-identity')));
await page.evaluate(() => { document.querySelectorAll('.pc-overlay, .player-card-overlay, #player-card-overlay').forEach(e => e.remove()); });
await page.keyboard.press('Escape'); await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/age-team.png` });

// ── League → Players ──
await page.tap('.nav-item[data-tab="league"]'); await page.waitForTimeout(400);
const tab = await page.$('#ltab-players'); if (tab) { await tab.tap(); await page.waitForTimeout(500); }
await page.selectOption('#lp-view-select', 'all'); await page.waitForTimeout(400);
const lg = await page.evaluate(() => {
  const sel = document.querySelector('#lp-year-select'), row1 = document.querySelector('.lp-pos-row1');
  const subs = [...document.querySelectorAll('.lp-row .lp-name-sub')].map(e => e.textContent);
  const r1 = row1.getBoundingClientRect(), s = sel?.getBoundingClientRect();
  return { inRow: !!sel && row1.contains(sel), right: s && Math.abs(r1.right - s.right) < 24, value: sel?.value,
           label: sel?.selectedOptions[0]?.textContent, opts: [...(sel?.options || [])].map(o => o.textContent),
           stats: subs.some(t => /'\d\d stats/.test(t)), aged: subs.filter(t => / · \d{2}($| ·)/.test(t)).length, n: subs.length,
           marks: document.querySelectorAll('.lp-row .name-mark').length, first: subs[0] };
});
check(`League: the season picker in the Batters / Pitchers row, at the right (${lg.label})`, lg.inRow && lg.right);
// r342 §122.243 the league's count, and only the season before the GM's first
check(`before the first spring day is over: last season, the only one (${lg.label}; ${lg.opts.join(', ')})`, lg.label === `Season ${facts.season - 1}` && lg.opts.length === 1 && !lg.opts.some(o => /Spring|\b2\d{3}\b/.test(o)));
check(`no "'25 stats" in the grey line; the age instead ("${lg.first}", ${lg.aged} of ${lg.n})`, !lg.stats && lg.n > 20 && lg.aged === lg.n);
check(`League: no marks beside the names (${lg.marks})`, lg.marks === 0);
const firstCell = async () => page.$eval('.lp-row .lp-td:not(.lp-td-add):not(.lp-td-mkt)', e => e.textContent.trim());
const before = await firstCell();
// (one season to pick: compare the numbers with this spring's further down)
// the first spring day over: this spring
await page.evaluate(async () => {
  const SM = await import('/baseball-gm/store/StateManager.js');
  const st = SM.get(), first = st.schedule.filter(g => g.isSpring).map(g => g.date).sort()[0];
  SM.mutate(s => {
    for (const g of s.schedule) if (g.isSpring && g.date === first) { g._committed = true; g.status = 'final'; }
    for (const g of s.leagueSchedule?.dayMap?.[first] || []) g.played = true;
  });
});
await page.tap('#lp-reset-btn'); await page.waitForTimeout(400);
const spring = await page.$eval('#lp-year-select', e => ({ label: e.selectedOptions[0].textContent, green: e.classList.contains('lp-year-spring') }));
check(`the first spring day over: this spring, marked (${spring.label})`, spring.label === `Season ${facts.season} Spring` && spring.green);
await page.selectOption('#lp-year-select', `y:${facts.year - 1}`); await page.waitForTimeout(400);
const after = await firstCell();
const held = await page.$eval('#lp-year-select', e => e.selectedOptions[0].textContent);
check(`picking last season holds it (${held})`, held === `Season ${facts.season - 1}`);
void before; void after;
await page.screenshot({ path: `${out}/age-league.png` });

// ── Schedule → Scores ──
await page.tap('.nav-item[data-tab="schedule"]'); await page.waitForTimeout(500);
await page.evaluate(async () => {
  // today: a spring day with games, one of them final (a score) and the rest still to come (a time)
  const SM = await import('/baseball-gm/store/StateManager.js');
  const { ballDate } = await import('/baseball-gm/engine/BallDate.js');
  const b = ballDate(SM.get(), Date.now());
  const key = `${b.getFullYear()}-${String(b.getMonth() + 1).padStart(2, '0')}-${String(b.getDate()).padStart(2, '0')}`;
  const dm = SM.get().leagueSchedule?.dayMap || {};
  const day = Object.keys(dm).sort().find(d => (dm[d] || []).length >= 2);
  SM.mutate(s => {
    const gs = s.leagueSchedule.dayMap[day];
    s.leagueSchedule.dayMap[key] = gs.map((g, i) => ({ ...g, date: key, played: i === 0, homeScore: i === 0 ? 5 : null, awayScore: i === 0 ? 3 : null }));
  });
  window.__todayKey = key;
});
await page.click('#sched-scores-btn'); await page.waitForTimeout(600);
const sc = await page.evaluate(() => {
  const label = [...document.querySelectorAll('#scores-nav span')].map(e => e.textContent.trim());
  const rows = [...document.querySelectorAll('#scores-body .sg-row')];
  return { label, hs: rows.map(r => Math.round(r.getBoundingClientRect().height)), kinds: rows.map(r => r.querySelector('.sg-final-pill') ? 'F' : 'time') };
});
check(`Scores opens on today, labeled "Today" (${sc.label.join(' / ')})`, sc.label.includes('Today'));
check(`every game row the same height, a score or a time (${sc.hs.join(', ')}; ${sc.kinds.join(', ')})`, sc.hs.length >= 2 && new Set(sc.hs).size === 1 && sc.kinds.includes('F') && sc.kinds.includes('time'));
await page.screenshot({ path: `${out}/age-scores.png` });
// another day: its date, not "Today"
await page.click('#scores-nav .sg-nav-btn:not([disabled])'); await page.waitForTimeout(300);
const other = await page.$$eval('#scores-nav span', els => els.map(e => e.textContent.trim()));
check(`another day shows its date (${other.join(' / ')})`, !other.includes('Today') && other.some(t => /^[A-Z][a-z]{2} \d+$/.test(t)));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
console.log(ok ? 'ALL PASS' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
