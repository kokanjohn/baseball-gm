// r362 §122.263 each CPU club's style with the free agents: patient … a hawk. A new league through camp and eight weeks of
// the season: the styles spread over the clubs; hawks sign more than patient clubs; the clubs chase players whose numbers
// run above their ratings (some of them hot in the independent league); a newcomer isn't let go before it's had time;
// the churn stays a few moves a week.
//   node tools/harness/check-club-style.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { liveUntil } from './drive.mjs';
import { clubStyle, statPoints, trust, upgradeMargin } from '../../engine/ClubStyle.js';
import { indiePlayers } from '../../engine/IndieLeague.js';
import { CLUB_STYLE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const DAY = 86_400_000;
const mean = (xs) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;

// ── The pure parts ──────────────────────────────────────────────
console.log('The rules');
check('a patient club wants a clearer upgrade than a hawk', upgradeMargin(0, 5) > upgradeMargin(1, 5) && upgradeMargin(0.5, 5) === 5);
check('a hawk goes by the numbers more, and by the last couple of weeks', trust(1).stats > trust(0).stats && trust(1).recent > trust(0).recent);
const stub = { impScores: { a: { imp15: 3, imp30: 2, impS: 1 } } };
const pA = { id: 'a', pos: 'LF', ovr: 63, stats: { ab: 140, bb: 10 } }, pSmall = { ...pA, stats: { ab: 14, bb: 1 } };
check('numbers above the rating count up, shrunk by a small sample', statPoints(stub, pA).recent > 0 && statPoints(stub, pSmall).recent < statPoints(stub, pA).recent / 3);
check('no numbers, no points', statPoints({ impScores: {} }, pA).recent === 0);

// ── A league ────────────────────────────────────────────────────
seedRandom(362);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const styles = S().leagueTeams.map(t => clubStyle(S(), t));
console.log(`    styles: ${S().leagueTeams.map((t, i) => `${t.abbr} ${styles[i].toFixed(2)}`).join(', ')}`);
check('the styles spread over the clubs (a hawk or two, a patient club or two)', Math.min(...styles) < 0.3 && Math.max(...styles) > 0.7);
check('a club keeps its style', S().leagueTeams.every(t => clubStyle(S(), t) === clubStyle(S(), t)));

const first = S().schedule.find(g => !g.isSpring).gameTime;
await liveUntil(first - DAY);
const t0 = clock.get();
// each day: the free agents' points before the clubs look (they look in the morning)
const before = new Map();   // playerId → recent points the day before a club signed them
let snap = new Map();
for (let t = t0 + DAY; t <= first + 56 * DAY; t += DAY) {
  snap = new Map(indiePlayers(S()).map(p => [p.id, statPoints(S(), p).recent]));
  await liveUntil(t);
  for (const tx of S().transactions || []) if (tx.reason === 'signing' && tx.by === 'cpu' && tx.createdAt > t - DAY && tx.createdAt <= t && snap.has(tx.playerId)) before.set(tx.playerId, { pts: snap.get(tx.playerId), teamId: tx.teamId, at: tx.createdAt });
}
const signs = (S().transactions || []).filter(tx => tx.reason === 'signing' && tx.by === 'cpu' && tx.createdAt >= first && tx.createdAt <= first + 56 * DAY);
const weeks = 8;
console.log(`    ${signs.length} CPU signings in ${weeks} weeks`);
check(`a few moves a week league-wide (${(signs.length / weeks).toFixed(1)})`, signs.length / weeks >= 1.5 && signs.length / weeks <= 12);
const per = S().leagueTeams.map(t => ({ abbr: t.abbr, style: clubStyle(S(), t), n: signs.filter(x => x.teamId === t.id).length })).sort((a, b) => a.style - b.style);
console.log(`    by club (patient → hawk): ${per.map(x => `${x.abbr} ${x.n}`).join(', ')}`);
const third = Math.max(1, Math.floor(per.length / 3));
const patientN = mean(per.slice(0, third).map(x => x.n)), hawkN = mean(per.slice(-third).map(x => x.n));
check(`hawks sign more than patient clubs (${hawkN.toFixed(1)} vs ${patientN.toFixed(1)} a club)`, hawkN > patientN * 1.3 && hawkN >= 1);
const chased = [...before.values()];
const pool = [...snap.values()];
check(`the clubs chase numbers above the rating (signed: ${mean(chased.map(x => x.pts)).toFixed(1)} points; the pool: ${mean(pool).toFixed(1)})`,
      chased.length >= 3 && mean(chased.map(x => x.pts)) > mean(pool));   // (r364 the margin moves with the world: above the pool's)

// a newcomer gets time: no club lets a player go it signed less than settleDays before
const joined = new Map();
let early = 0;
for (const tx of [...(S().transactions || [])].sort((a, b) => a.createdAt - b.createdAt)) {
  if (tx.reason === 'signing') joined.set(tx.playerId + tx.teamId, tx.createdAt);
}
for (const p of Object.values(S().players)) {
  for (const e of p.waiverLog || []) { const j = joined.get(p.id + e.teamId); if (j && e.atMs - j < CLUB_STYLE.settleDays * DAY && e.reason === 'upgrade') early++; }
}
check('a club doesn\'t let a newcomer go for an upgrade within two weeks', early === 0, `${early}`);

// no ping-pong: a player isn't passed back and forth on waivers (a club doesn't claim back one it let go lately)
const moves = new Map();
for (const tx of S().transactions || []) if (tx.reason === 'waiver' && tx.by === 'cpu') moves.set(tx.playerId, [...(moves.get(tx.playerId) || []), tx.teamId]);
// (r390: within CLUB_STYLE.reclaimDays of letting the player go, the engine's rule; a club may claim a player back a
// month or more later: LSH → RMD → LSH, weeks apart, in one run. The club let the player go by the time the next club
// claimed them, so that claim's time stands for it, a day or three late.)
const back = [...moves.keys()].map(pid => [pid, (S().transactions || []).filter(t => t.reason === 'waiver' && t.by === 'cpu' && t.playerId === pid)])
  .filter(([, txs]) => txs.some((t, i) => txs.slice(0, i).some((p, k) => p.teamId === t.teamId
    && txs.slice(k + 1, i).some(o => o.teamId !== t.teamId && t.atMs - o.atMs < CLUB_STYLE.reclaimDays * DAY))))
  .map(([pid, txs]) => [pid, txs.map(t => t.teamId)]);
check(`no player claimed back by a club that let them go (${moves.size} claimed)`, back.length === 0, back.slice(0, 2).map(([id, ts]) => `${S().players[id]?.name}: ${ts.join('→')}`).join('; '));
check('no player claimed more than three times in eight weeks (a newcomer gets two weeks)', [...moves.values()].every(ts => ts.length <= 3), Math.max(0, ...[...moves.values()].map(t => t.length)) + ' at most');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
