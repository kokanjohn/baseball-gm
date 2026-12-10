// r361 §122.262 the independent league: the unsigned keep playing, off-screen, in spring and through the season.
// A new league lived through camp and six weeks of the season: every unsigned player's spring and season lines, the
// schedule's shape (off Mondays, a starter's turn, a reliever never two days running), the level (a step below ours),
// the streaks it shows, a player let go who starts playing there, Impact for the unsigned, the record kept apart.
//   node tools/harness/check-indie-league.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';
import { PLAYER_GROUP, INDIE } from '../../data/constants.js';
import { indiePlayers, closeIndieSeason } from '../../engine/IndieLeague.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const DAY = 86_400_000;
const isP = (p) => p.pos === 'SP' || p.pos === 'RP';
const avg = (h, ab) => ab ? (h / ab).toFixed(3).replace(/^0/, '') : '—';

seedRandom(361);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const first = S().schedule.find(g => !g.isSpring).gameTime;
const lastSpring = Math.max(...S().schedule.filter(g => g.isSpring).map(g => g.gameTime));

// ── Spring ──────────────────────────────────────────────────────
console.log('Spring');
await liveUntil(lastSpring + 6 * 3600_000);
const fas0 = indiePlayers(S());
const never = new Set(fas0.filter(p => !(p.springStats?.g) && !(p.stats?.g)).map(p => p.id));   // the unsigned all along (no club's game this year)
const springH = fas0.filter(p => !isP(p)), springP = fas0.filter(isP);
check(`the unsigned play in spring (${fas0.length} players)`, fas0.length >= 20 && springH.filter(p => (p.indSpringStats?.g || 0) > 0).length >= springH.length * 0.8,
      `${springH.filter(p => (p.indSpringStats?.g || 0) > 0).length} of ${springH.length} hitters`);
check('a spring line only: nothing yet in the season\'s', fas0.every(p => !(p.indStats?.g)) && springP.some(p => (p.indSpringStats?.ip || 0) > 0));
check(`the league's own lines untouched (${never.size} never signed)`, never.size >= fas0.length * 0.6 && fas0.filter(p => never.has(p.id)).every(p => !(p.stats?.g) && !(p.springStats?.g)));

// ── Six weeks of the season ─────────────────────────────────────
console.log('Six weeks of the season');
for (let t = first + DAY; t <= first + 42 * DAY; t += DAY) {
  await liveUntil(t);
}
const fas = indiePlayers(S());
for (const p of fas) if (p.stats?.g) never.delete(p.id);   // (signed since, and let go again: not all along)
const H = fas.filter(p => !isP(p) && p.indStats), SP = fas.filter(p => p.pos === 'SP' && p.indStats), RP = fas.filter(p => p.pos === 'RP' && p.indStats);

// the schedule (the nights the league played, from the players' own game logs: each night's date)
const nightDates = new Map();
for (const p of H) for (const e of p._impGameLog || []) if (e.ind) nightDates.set(e.date, e.atMs);
const played = [...nightDates.keys()].sort();
const weekdays = played.map(d => new Date(d + 'T12:00:00').getDay());
check(`off on Mondays (${played.length} nights, none a Monday)`, played.length >= 30 && weekdays.every(w => w !== INDIE.offDay));
const span = (new Date(played.at(-1)) - new Date(played[0])) / DAY + 1;
check(`six games a week (${played.length} in ${span} days)`, Math.abs(played.length - span * 6 / 7) <= 2);
const gameNights = played.length;
const hg = H.filter(p => never.has(p.id)).map(p => (p._impGameLog || []).filter(e => e.ind && nightDates.has(e.date)).length / gameNights);
const meanG = hg.reduce((a, b) => a + b, 0) / Math.max(1, hg.length);
check(`a hitter plays most games, not every one (${Math.round(meanG * 100)}%)`, meanG >= 0.8 && meanG <= 0.95);
const spAll = SP.filter(p => never.has(p.id)).map(p => p.indStats.gs || 0);
const onTurn = spAll.filter(n => Math.abs(n - gameNights / 5) <= 1.5);
check(`a starter takes every fifth game (${spAll.join(' ')} starts in ${gameNights})`, spAll.length > 0 && onTurn.length >= spAll.length * 0.8);
let backToBack = 0;
for (const p of RP) { const ts = (p._impGameLog || []).filter(e => e.ind).map(e => e.atMs); for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < 40 * 3600_000) backToBack++; }
check('a reliever never works two days running', backToBack === 0, `${backToBack}`);
check(`relievers work some days (${RP.filter(p => never.has(p.id)).map(p => p.indStats.g).join(' ')} games)`, RP.length > 0 && RP.every(p => p.indStats.g <= gameNights * 0.6) && RP.filter(p => never.has(p.id)).every(p => p.indStats.g >= gameNights * 0.12));

// the level: a step below ours, so the numbers run a little hot; the spread of a real league
const tot = H.reduce((a, p) => { for (const k of ['ab', 'h', 'bb', 'hbp', 'tb', 'hr', 'sf']) a[k] = (a[k] || 0) + (p.indStats[k] || 0); return a; }, {});
const lgAvg = tot.h / tot.ab, lgObp = (tot.h + tot.bb + tot.hbp) / (tot.ab + tot.bb + tot.hbp + tot.sf), lgSlg = tot.tb / tot.ab;
console.log(`    the league's hitters: ${avg(tot.h, tot.ab)}/${lgObp.toFixed(3).replace(/^0/, '')}/${lgSlg.toFixed(3).replace(/^0/, '')}, ${tot.hr} HR in ${tot.ab} AB`);
check('its hitters hit like a real league (.230–.290, OBP .290–.360)', lgAvg >= 0.23 && lgAvg <= 0.29 && lgObp >= 0.29 && lgObp <= 0.36);
const pt = [...SP, ...RP].reduce((a, p) => { a.ip += p.indStats.ip || 0; a.er += p.indStats.er || 0; a.k += p.indStats.k || 0; a.bb += p.indStats.bb || 0; return a; }, { ip: 0, er: 0, k: 0, bb: 0 });
const era = pt.er / pt.ip * 9;
console.log(`    its pitchers: ${era.toFixed(2)} ERA, ${(pt.k / pt.ip * 9).toFixed(1)} K/9, ${(pt.bb / pt.ip * 9).toFixed(1)} BB/9 in ${Math.round(pt.ip)} IP`);
check('its pitchers pitch like a real league (2.8–5.5 ERA)', era >= 2.8 && era <= 5.5);
const regulars = H.filter(p => p.indStats.ab >= 80).map(p => p.indStats.h / p.indStats.ab).sort((a, b) => a - b);
check(`a spread: some hit, some don't (${regulars.length} regulars: ${avg(regulars[0] * 1000, 1000)} to ${avg(regulars.at(-1) * 1000, 1000)})`,
      regulars.length >= 5 && regulars.at(-1) - regulars[0] >= 0.08);
const best = [...H].sort((a, b) => (b.indStats.h / b.indStats.ab) - (a.indStats.h / a.indStats.ab)).filter(p => p.indStats.ab >= 80).slice(0, 3);
for (const p of best) console.log(`      ${p.name} (${p.pos}, OVR ${p.ovr}): ${avg(p.indStats.h, p.indStats.ab)}, ${p.indStats.hr} HR in ${p.indStats.ab} AB`);

// players let go this season (by any club): their club games first, then games there, the club's line kept
const letGo = fas.filter(p => (p.stats?.g || 0) > 0 && (p.indStats?.g || 0) > 0);
// (never there and with a club the same day; the latest games there, now that no club has them. Some went there, were
// signed from there, and let go again: games there between club games are theirs too.)
const sameDay = letGo.filter(p => { const log = (p._impGameLog || []).filter(e => e.atMs); const clubDays = new Set(log.filter(e => !e.ind).map(e => e.date));
  return log.some(e => e.ind && clubDays.has(e.date)); });
const after = letGo.filter(p => (p._impGameLog || []).at(-1)?.ind);   // (one let go in the last few days may not have played there yet: waivers, an off day)
check(`players let go play there, never the same day as for a club (${letGo.length}: ${letGo.slice(0, 3).map(p => `${p.name} ${p.stats.g} + ${p.indStats.g}`).join(', ')})`,
      letGo.length > 0 && sameDay.length === 0 && after.length >= letGo.length * 0.7, `${sameDay.length} the same day; ${after.length} playing there now`);
const sumG = (p) => (p._impGameLog || []).filter(e => !e.ind).length;
check('…their club line kept apart from it', letGo.every(p => p.stats.g >= Math.min(sumG(p), 45) - 0 && p.indStats.g > 0));

// Impact and the game log
const withImp = fas.filter(p => S().impScores?.[p.id]?.imp15 != null);
check(`Impact for the unsigned: 7/15/30-day windows (${withImp.length} of ${fas.length})`, withImp.length >= fas.length * 0.6);
check('their games in the log, marked as there', H.filter(p => never.has(p.id)).every(p => (p._impGameLog || []).every(e => e.ind)) && H.some(p => (p._impGameLog || []).length >= 20));
check('the league\'s lines untouched (the unsigned all along)', fas.filter(p => never.has(p.id)).every(p => !(p.stats?.g)));

// the season's end: a line of its own
const p0 = { ...structuredClone(H[0]) };
closeIndieSeason(p0, { season: 1, year: 2026 });
const e = p0.seasonLog.at(-1);
check('at the season\'s end its line goes in the log on its own (no club), and starts again', e?.ind === true && e.teamId === null && e.stats.ab === H[0].indStats.ab && !p0.indStats && !p0.indSpringStats);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
