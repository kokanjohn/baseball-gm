// r361 §122.262 / r363 §122.264 an unsigned player's games on screen: their own line, never said where.
//   - League → Players (Available): the row reads the season line, marked just "FA";
//   - the player card: the ordinary Season Stats block with the line;
//   - nothing anywhere says "independent" or "Ind.".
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
  // the regular season, and an unsigned hitter with a hot month
  let id = null;
  SM.mutate(s => {
    s.phase = C.PHASE.REGULAR_SEASON;
    const p = (s.freeAgentPool || []).map(x => s.players[x]).filter(p => p && !['SP', 'RP'].includes(p.pos) && !p.isInjured).sort((a, b) => b.ovr - a.ovr)[0];
    id = p.id;
    p.stats = { g: 24, ab: 90, h: 31, doubles: 7, hr: 5, rbi: 19, r: 16, bb: 11, k: 18, sb: 3, cs: 1, hbp: 1, tb: 53, sf: 1 };
  });
  const App = await import('/baseball-gm/ui/App.js'); await App.init();
  return { id, name: SM.get().players[id].name };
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
check(`League → Players: the row marked just FA (${row?.sub})`, !!row && /^FA · /.test(row.sub));
check('…with the season line (.344, 5 HR)', !!row && /\.344/.test(row.text) && /\b5\b/.test(row.text), row?.text.replace(/\s+/g, ' '));
await page.screenshot({ path: `${out}/indie-league-row.png` });

await page.click(`.lp-row[data-player="${fa.id}"] .lp-td-name`);
await page.waitForTimeout(700);
const card = await page.evaluate(() => {
  const labels = [...document.querySelectorAll('.pc-section-label')].map(e => e.textContent.trim());
  const sec = [...document.querySelectorAll('.pc-section')].find(s => /Season Stats/.test(s.querySelector('.pc-section-label')?.textContent || ''));
  return { labels, season: sec?.innerText || '', all: document.body.innerText };
});
check(`the card: the ordinary Season Stats block (${card.labels.filter(l => /Stats|League/.test(l)).join(', ')})`, card.labels.includes('Season Stats'));
check('…with the line (.344 AVG, 5 HR)', /\.344/.test(card.season) && /\b5\b/.test(card.season), card.season.replace(/\s+/g, ' '));
check('nothing says "independent" or "Ind."', !/independent|\bInd\./i.test(card.all + ' ' + (row?.text || '') + ' ' + (row?.sub || '')));
await page.screenshot({ path: `${out}/indie-card.png`, fullPage: true });

check(`no page errors (${errors.length})`, errors.length === 0, errors.slice(0, 2).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
