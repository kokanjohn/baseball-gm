/**
 * tools/harness/check-lookahead-pure.mjs
 * DEV/TEST ONLY — r321 §122.220 The look-ahead never changes the world, and the world doesn't depend on what was
 * simulated before.
 *   node tools/harness/check-lookahead-pure.mjs [games=40]
 *
 *   The cause found in r320's push check: SimEngine.leagueNorms read the arms' workload through the module's `_simAt`,
 *   left at whatever game the sim ran last, a look-ahead's included. A game's norms (and so its plays) depended on the
 *   history of the process, so the morning's foreseen final could differ from the game played.
 *
 *   - The norms are the same whatever was simulated before them (a far-off sim in between changes nothing), and read
 *     the workload as of the moment they're given.
 *   - Two runs of the same club, one taking a look-ahead every half hour before each game and one not: every game ends
 *     the same, with the same messages (each run in its own process, so nothing is shared but the code).
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, tick, commitGame } from '../../engine/GameEngine.js';
import { releaseDueCards } from '../../engine/CardEngine.js';
import { lookAhead } from '../../engine/LookAhead.js';
import { leagueNorms, generatePlays } from '../../engine/SimEngine.js';
import { GAME_STATUS } from '../../data/constants.js';
import { dice } from '../../engine/Dice.js';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROLE = process.env.LOOK_ROLE || '';
const N = parseInt(process.argv[2] || '40', 10);
const DAY = 86_400_000;

async function newClub() {
  seedRandom(7);
  await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
  clock.set(SM.get().schedule[0].gameTime - 20 * 3600_000); tick(); releaseDueCards();
}

// Play n games, looking ahead every half hour before each (or not); one line per game's end
async function play(n, look) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const g0 = SM.get().schedule[SM.get().currentGameIndex];
    if (!g0) break;
    const T0 = g0.gameTime;
    for (let t = Math.max(clock.get(), T0 - 10 * 3600_000); t < T0; t += 30 * 60_000) {
      clock.set(t); tick(); releaseDueCards();
      if (look) lookAhead(clock.get());
    }
    for (let guard = 0; guard < 4000; guard++) {
      const g = SM.get().schedule[SM.get().currentGameIndex];
      if (!g || g._committed || g.status === GAME_STATUS.FINAL || g.status === GAME_STATUS.POSTPONED) break;
      clock.set(clock.get() + (g.status === GAME_STATUS.LIVE ? 60_000 : 10 * 60_000)); tick(); releaseDueCards();
    }
    const cur = SM.get().schedule[SM.get().currentGameIndex];
    const end = (cur?.plays || []).find(p => p.type === 'game_end');
    out.push(`${g0.index}:${cur?.status}:${end ? `${end.cumOurScore}-${end.cumTheirScore}` : ''}:${(SM.get().inbox || []).map(c => c.cardId).sort().join(',')}`);
    if (cur && (cur.status === GAME_STATUS.FINAL || cur.status === GAME_STATUS.POSTPONED) && !cur._committed) await commitGame(cur.index);
    clock.set(clock.get() + 60_000); tick(); releaseDueCards();
  }
  return out;
}

// ── A child run ──
if (ROLE) {
  await newClub();
  console.log('RUN ' + JSON.stringify(await play(N, ROLE === 'look')));
  process.exit(0);
}

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

console.log('The norms');
{
  await newClub();
  await play(6, false);                                   // arms with work on them, so the workload matters
  const st = SM.get(), teams = [st.userTeam, ...st.leagueTeams];
  const g = st.schedule[st.currentGameIndex];
  const before = JSON.stringify(leagueNorms(teams, st.players, { atMs: g.gameTime }));
  // a sim of another game, far off, in between (the module's last sim moves)
  const other = st.leagueTeams[2], opp = st.leagueTeams[3];
  generatePlays({ ...g, gameTime: g.gameTime + 200 * DAY, isHome: true, weather: null, fieldCondition: null }, other, opp, structuredClone(st.players),
                { phase: st.phase, isSpring: false, norms: null, atMs: g.gameTime + 200 * DAY, rand: dice(1, 'pure-check'), injuryYear: 2099 });
  const after = JSON.stringify(leagueNorms(teams, st.players, { atMs: g.gameTime }));
  check('the same norms whatever was simulated before them', before === after);
  check('…and without a moment, the same every time too', JSON.stringify(leagueNorms(teams, st.players)) === JSON.stringify(leagueNorms(teams, st.players)));
}

console.log(`\nTwo runs of ${N} games, one looking ahead every half hour (each in its own process)`);
{
  const me = fileURLToPath(import.meta.url);
  const run = (role) => {
    const txt = execFileSync(process.execPath, [me, String(N)], { env: { ...process.env, LOOK_ROLE: role }, encoding: 'utf8', maxBuffer: 64 << 20 });
    return JSON.parse((txt.split('\n').find(l => l.startsWith('RUN ')) || 'RUN []').slice(4));
  };
  const plain = run('plain'), look = run('look');
  const first = plain.findIndex((x, i) => x !== look[i]);
  check(`every game ends the same, with the same messages (${plain.length} games)`, plain.length >= N * 0.9 && first === -1,
    first >= 0 ? `game ${first}: ${plain[first]} vs ${look[first]}` : '');
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
