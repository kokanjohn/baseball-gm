// r361 §122.262 / r363 §122.264 where the unsigned keep playing, off-screen (engine/IndieLeague.js), in spring and through
// the season. A new league lived through camp and six weeks of the season: their games go in their own spring and season
// lines (one line, wherever played); the nights follow our league's days (no fixed off day); a hitter sits now and then,
// a starter takes a turn, a reliever never works two days running; the level is close to ours (their numbers near what
// they'd do against our clubs); a player let go plays from then on, never the same day as for a club; Impact; an old
// save's separate lines folded in.
//   node tools/harness/check-indie-league.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';
import { indiePlayers, leagueDay, playIndieNight } from '../../engine/IndieLeague.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const DAY = 86_400_000;
const isP = (p) => p.pos === 'SP' || p.pos === 'RP';
const f3 = (x) => x.toFixed(3).replace(/^0/, '');

seedRandom(361);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const first = S().schedule.find(g => !g.isSpring).gameTime;
const lastSpring = Math.max(...S().schedule.filter(g => g.isSpring).map(g => g.gameTime));
// the unsigned all along: never with a club this year (no arrival anywhere)
const arrived = () => new Set((S().transactions || []).map(t => t.playerId));
const allAlong = () => { const a = arrived(); return indiePlayers(S()).filter(p => !a.has(p.id)); };

// ── Spring ──────────────────────────────────────────────────────
console.log('Spring');
// r365 §122.266 as the clubs' regulars: fewer times up early in camp, more by the end; starters built up
const firstSpring = Math.min(...S().schedule.filter(g => g.isSpring).map(g => g.gameTime));
const pa = (x) => (x?.ab || 0) + (x?.bb || 0) + (x?.hbp || 0) + (x?.sf || 0);
const snapSpring = () => new Map(indiePlayers(S()).map(p => [p.id, { g: p.springStats?.g || 0, pa: pa(p.springStats), gs: p.springStats?.gs || 0, ip: p.springStats?.ip || 0 }]));
await liveUntil(firstSpring + (lastSpring - firstSpring) * 0.3);
const early = snapSpring();
await liveUntil(lastSpring + 6 * 3600_000);
const late = snapSpring();
const rate = (m, f) => { let a = 0, b = 0; for (const [id, v] of m) { const r = f(id, v); if (r) { a += r[0]; b += r[1]; } } return b ? a / b : 0; };
const ePA = rate(early, (id, v) => v.g && !v.gs && !v.ip ? [v.pa, v.g] : null);
const lPA = rate(late, (id, v) => { const e = early.get(id); return e && v.g > e.g && !v.gs && !v.ip ? [v.pa - e.pa, v.g - e.g] : null; });
const eIP = rate(early, (id, v) => v.gs ? [v.ip, v.gs] : null);
const lIP = rate(late, (id, v) => { const e = early.get(id); return e && v.gs > e.gs ? [v.ip - e.ip, v.gs - e.gs] : null; });
console.log(`    times up a game: early camp ${ePA.toFixed(2)}, later ${lPA.toFixed(2)}; innings a start: early ${eIP.toFixed(1)}, later ${lIP.toFixed(1)}`);
check('spring as the clubs\' regulars: fewer times up early in camp, more later', ePA >= 1.6 && ePA <= 2.8 && lPA > ePA + 0.4);
check('…and starters built up through camp', lIP > eIP && eIP >= 2 && eIP <= 5);
const sp = allAlong(), spH = sp.filter(p => !isP(p)), spP = sp.filter(isP);
check(`the unsigned play in spring: a spring line (${spH.filter(p => (p.springStats?.g || 0) > 0).length} of ${spH.length} hitters)`,
      spH.length >= 15 && spH.filter(p => (p.springStats?.g || 0) > 0).length >= spH.length * 0.8 && spP.some(p => (p.springStats?.ip || 0) > 0));
check('nothing yet in the season\'s line', sp.every(p => !(p.stats?.g)));

// ── Six weeks of the season ─────────────────────────────────────
console.log('Six weeks of the season');
await liveUntil(first + 42 * DAY);
const fas = allAlong(), H = fas.filter(p => !isP(p) && p.stats?.g), SP = fas.filter(p => p.pos === 'SP' && p.stats?.g), RP = fas.filter(p => p.pos === 'RP' && p.stats?.g);

// the nights: our league's days, no fixed off day
const nightDates = new Set();
for (const p of fas) for (const e of p._impGameLog || []) if (e.ind) nightDates.add(e.date);
const played = [...nightDates].sort();
const days = [];
for (let d = new Date(played[0] + 'T12:00:00'); d <= new Date(played.at(-1) + 'T12:00:00'); d.setDate(d.getDate() + 1))
  days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
const ours = days.filter(d => leagueDay(S(), d));
const offs = days.filter(d => !nightDates.has(d));
const offWeekdays = new Set(offs.map(d => new Date(d + 'T12:00:00').getDay()));
check(`they play on our league's days, and only then (${played.length} nights; our league ${ours.length} of ${days.length} days)`,
      played.length >= 25 && played.every(d => leagueDay(S(), d)) && ours.every(d => nightDates.has(d)));
check(`no fixed off day (${offs.length} off days, on ${offWeekdays.size} different weekdays)`, offs.length >= 1 && (offs.length < 2 || offWeekdays.size >= 2));
const gameNights = played.length;
// r365 §122.266 regulars and bench, by rating within a position
const { _roles } = await import('../../engine/IndieLeague.js');
const roles = _roles(indiePlayers(S()));
const share = (xs) => xs.reduce((a, p) => a + p.stats.g, 0) / Math.max(1, xs.length) / gameNights;
const regG = share(H.filter(p => roles.get(p.id) === 'regular')), benchG = share(H.filter(p => roles.get(p.id) === 'bench'));
check(`a regular plays most games, not every one (${Math.round(regG * 100)}%); a bench player about half (${Math.round(benchG * 100)}%)`,
      regG >= 0.75 && regG <= 0.95 && benchG >= 0.3 && benchG <= 0.65);
const regs = H.filter(p => roles.get(p.id) === 'regular'), bench = H.filter(p => roles.get(p.id) === 'bench');
const ovr = (xs) => xs.reduce((a, p) => a + (p.ovr || 0), 0) / Math.max(1, xs.length);
check(`the regulars are the better players (OVR ${ovr(regs).toFixed(1)} vs ${ovr(bench).toFixed(1)}), with bigger samples`, ovr(regs) > ovr(bench)
      && regs.reduce((a, p) => a + p.stats.ab, 0) / Math.max(1, regs.length) > 1.6 * bench.reduce((a, p) => a + p.stats.ab, 0) / Math.max(1, bench.length));
const starts = SP.map(p => p.stats.gs || 0);
check(`a starter takes every fifth game (${starts.join(' ')} starts in ${gameNights})`, starts.length > 0 && starts.filter(n => Math.abs(n - gameNights / 5) <= 1.5).length >= starts.length * 0.8);
let backToBack = 0;
for (const p of RP) { const ts = (p._impGameLog || []).filter(e => e.ind).map(e => e.atMs); for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] < 40 * 3600_000) backToBack++; }
check('a reliever never works two days running', backToBack === 0, `${backToBack}`);
check(`relievers work some days, the better ones more (${RP.map(p => p.stats.g).join(' ')} games)`, RP.length > 0 && RP.every(p => p.stats.g <= gameNights * 0.6 && p.stats.g >= gameNights * 0.06)
      && share(RP.filter(p => roles.get(p.id) === 'regular')) > share(RP.filter(p => roles.get(p.id) === 'bench')));

// the level: close to ours (what they'd do against our clubs, most of the way)
const tot = H.reduce((a, p) => { for (const k of ['ab', 'h', 'bb', 'hbp', 'tb', 'hr', 'sf']) a[k] = (a[k] || 0) + (p.stats[k] || 0); return a; }, {});
const avg = tot.h / tot.ab, obp = (tot.h + tot.bb + tot.hbp) / (tot.ab + tot.bb + tot.hbp + (tot.sf || 0)), slg = tot.tb / tot.ab;
console.log(`    the unsigned hitters: ${f3(avg)}/${f3(obp)}/${f3(slg)}, ${tot.hr} HR in ${tot.ab} AB`);
// (the unsigned are weaker players than the clubs': compare like with like, by rating)
const band = (xs) => { const t = xs.reduce((a, p) => { for (const k of ['ab', 'h', 'bb', 'hbp', 'tb', 'sf']) a[k] = (a[k] || 0) + (p.stats[k] || 0); return a; }, {});
  return { n: xs.length, ab: t.ab, avg: t.h / Math.max(1, t.ab), ops: (t.h + t.bb + t.hbp) / Math.max(1, t.ab + t.bb + t.hbp + (t.sf || 0)) + t.tb / Math.max(1, t.ab) }; };
const clubH = [S().userTeam, ...S().leagueTeams].flatMap(t => t.rosterIds).map(id => S().players[id]).filter(p => p && !isP(p) && (p.stats?.ab || 0) >= 30);
for (const [lo, hi] of [[48, 54], [55, 62]]) {
  const a = band(H.filter(p => p.ovr >= lo && p.ovr <= hi)), b = band(clubH.filter(p => p.ovr >= lo && p.ovr <= hi));
  console.log(`    OVR ${lo}–${hi}: unsigned ${f3(a.avg)} / ${f3(a.ops)} OPS (${a.n}, ${a.ab} AB); with clubs ${f3(b.avg)} / ${f3(b.ops)} OPS (${b.n}, ${b.ab} AB)`);
  if (a.n >= 8 && b.n >= 8 && a.ab >= 1000 && b.ab >= 1000) check(   // (r383 a fair sample: five players and 516 AB swung it by .19)
    `OVR ${lo}–${hi}: about what clubs' players of that rating hit, a little more (${f3(a.ops - b.ops)} OPS)`, a.ops - b.ops >= -0.07 && a.ops - b.ops <= 0.10);
}
const pt = [...SP, ...RP].reduce((a, p) => { a.ip += p.stats.ip || 0; a.er += p.stats.er || 0; a.k += p.stats.k || 0; a.bb += p.stats.bb || 0; return a; }, { ip: 0, er: 0, k: 0, bb: 0 });
const era = pt.er / pt.ip * 9;
console.log(`    their pitchers: ${era.toFixed(2)} ERA, ${(pt.k / pt.ip * 9).toFixed(1)} K/9, ${(pt.bb / pt.ip * 9).toFixed(1)} BB/9 in ${Math.round(pt.ip)} IP`);

const regulars = H.filter(p => p.stats.ab >= 80).map(p => p.stats.h / p.stats.ab).sort((a, b) => a - b);
check(`a spread: some hit, some don't (${regulars.length} regulars: ${f3(regulars[0])} to ${f3(regulars.at(-1))})`, regulars.length >= 5 && regulars.at(-1) - regulars[0] >= 0.08);
const best = [...H].filter(p => p.stats.ab >= 80).sort((a, b) => (b.stats.h / b.stats.ab) - (a.stats.h / a.stats.ab)).slice(0, 3);
for (const p of best) console.log(`      ${p.name} (${p.pos}, OVR ${p.ovr}): ${f3(p.stats.h / p.stats.ab)}, ${p.stats.hr} HR in ${p.stats.ab} AB`);

// players let go this season (by any club): one line, their club's games and the games since together
const letGo = indiePlayers(S()).filter(p => (p._impGameLog || []).some(e => !e.ind) && (p._impGameLog || []).some(e => e.ind));
const sameDay = letGo.filter(p => { const log = p._impGameLog || []; const club = new Set(log.filter(e => !e.ind).map(e => e.date)); return log.some(e => e.ind && club.has(e.date)); });
const after = letGo.filter(p => (p._impGameLog || []).at(-1)?.ind);
check(`players let go play from then on, never the same day as for a club (${letGo.length}; ${after.length} playing now)`, letGo.length > 0 && sameDay.length === 0 && after.length >= letGo.length * 0.7);
const logged = (p) => (p._impGameLog || []).length;
check('…one line: their games for a club and since, together', letGo.every(p => (p.stats.g || 0) >= Math.min(logged(p), 45)));

// Impact
const withImp = fas.filter(p => S().impScores?.[p.id]?.imp15 != null);
check(`Impact for the unsigned: 7/15/30-day windows (${withImp.length} of ${fas.length})`, withImp.length >= fas.length * 0.6);

// a save from r361–r362: the separate lines folded in, once
const d = structuredClone(S());
const x = Object.values(d.players).find(p => d.freeAgentPool.includes(p.id) && !isP(p) && p.stats?.ab > 20);
const was = { ab: x.stats.ab, n: (x.seasonLog || []).length };
x.indStats = { g: 3, ab: 10, h: 4 }; x.indSpringStats = { g: 2, ab: 5, h: 1 };
const lastYear = (x.seasonLog || []).filter(e => e.stats).at(-1);
x.seasonLog = [...(x.seasonLog || []), ...(lastYear ? [{ ...lastYear, ind: true, teamId: null, stats: { g: 9, ab: 30, h: 8 } }] : [])];
d.indie.merged = false;
playIndieNight(d, d.indie.at + DAY);
const y = d.players[x.id];
check('an old save\'s separate lines are folded into the player\'s own', !y.indStats && !y.indSpringStats && y.stats.ab >= was.ab + 10
      && !(y.seasonLog || []).some(e => e.ind) && (y.seasonLog || []).length === was.n && d.indie.merged);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
