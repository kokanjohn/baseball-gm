// r361 §122.262 the independent league on screen: an unsigned player's line there.
//   - League → Players (Available): the row reads the line there, marked "FA, Ind.";
//   - the player card: an "Independent League" block (no empty season block above it);
//   - a season there in the career table, marked Ind., kept out of the total.
//   node tools/harness/test-indie-ui.mjs outDir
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
const fa = await page.evaluate(async () => {
  const GE = await import('/baseball-gm/engine/GameEngine.js');
  await GE.startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Riverton', nickname: 'Rails', icon: '⚾',
                          primaryColor: '#1B2A4A', secondaryColor: '#3A1F1F', region: 'east', gameMode: 'live' });
  const SM = await import('/baseball-gm/store/StateManager.js');
  const C = await import('/baseball-gm/data/constants.js');
  // the regular season, and an unsigned hitter with a hot month there (and a season there last year)
  let id = null;
  SM.mutate(s => {
    s.phase = C.PHASE.REGULAR_SEASON;
    const p = (s.freeAgentPool || []).map(x => s.players[x]).filter(p => p && !['SP', 'RP'].includes(p.pos) && !p.isInjured).sort((a, b) => b.ovr - a.ovr)[0];
    id = p.id;
    p.stats = { g: 0, ab: 0, h: 0, doubles: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0, cs: 0, hbp: 0, tb: 0 };
    p.indStats = { g: 24, ab: 90, h: 31, doubles: 7, hr: 5, rbi: 19, r: 16, bb: 11, k: 18, sb: 3, cs: 1, hbp: 1, tb: 53, sf: 1 };
    p.seasonLog = [...(p.seasonLog || []), { season: 0, year: 2000, teamId: null, ind: true, ovr: p.ovr, stats: { g: 80, ab: 300, h: 90, doubles: 18, hr: 9, rbi: 44, r: 40, bb: 30, k: 60, sb: 6, cs: 2, hbp: 2, tb: 135, sf: 2 } }];
  });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  const p = SM.get().players[id];
  const lg = (p.seasonLog || []).filter(e => !e.ind && e.stats).reduce((a, e) => a + (e.stats.ab || 0), 0);
  return { id, name: p.name, lgAB: lg };
});
await page.waitForTimeout(800);
await page.evaluate(async () => { const App = await import('/baseball-gm/ui/App.js'); App.switchTab('league'); });
await page.waitForTimeout(500);
await page.selectOption('#lp-view-select', 'available').catch(() => {});
await page.waitForTimeout(400);
const row = await page.evaluate((id) => {
  const r = document.querySelector(`.lp-row[data-player="${id}"]`);
  return r ? { sub: r.querySelector('.lp-name-sub')?.textContent || '', text: r.innerText } : null;
}, fa.id);
check(`League → Players: the row marked "FA, Ind." (${row?.sub})`, !!row && /^FA, Ind\. · /.test(row.sub));
check('…with the line there (.344, 5 HR)', !!row && /\.344/.test(row.text) && /\b5\b/.test(row.text), row?.text.replace(/\s+/g, ' '));
await page.screenshot({ path: `${out}/indie-league-row.png` });

await page.click(`.lp-row[data-player="${fa.id}"] .lp-td-name`);
await page.waitForTimeout(700);
const card = await page.evaluate(() => {
  const labels = [...document.querySelectorAll('.pc-section-label')].map(e => e.textContent.trim());
  const sec = [...document.querySelectorAll('.pc-section')].find(s => /Independent League/.test(s.querySelector('.pc-section-label')?.textContent || ''));
  const car = [...document.querySelectorAll('.pc-career tbody tr')].map(r => [...r.querySelectorAll('td')].map(t => t.textContent));
  return { labels, ind: sec?.innerText || '', car, note: [...document.querySelectorAll('.pc-origin-note')].map(e => e.textContent).join(' | ') };
});
check(`the card: an "Independent League" block, no empty season block (${card.labels.filter(l => /Stats|League/.test(l)).join(', ')})`,
      card.labels.includes('Independent League') && !card.labels.includes('Season Stats'));
check('…with the line there (.344 AVG, 5 HR)', /\.344/.test(card.ind) && /\b5\b/.test(card.ind), card.ind.replace(/\s+/g, ' '));
const indRow = card.car.find(r => / Ind\.$/.test(r[0])), tot = card.car.find(r => r[0] === 'Total');
check(`career: last year there marked Ind. (${indRow?.join(' ')})`, !!indRow && indRow[2] === '300');
check(`…and not in the total (${tot?.[2]} AB, the league's ${fa.lgAB})`, !!tot && Number(tot[2]) === fa.lgAB);
check('…a note says so', /independent league/i.test(card.note));
await page.screenshot({ path: `${out}/indie-card.png`, fullPage: true });

check(`no page errors (${errors.length})`, errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
