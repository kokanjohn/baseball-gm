/**
 * tools/harness/check-play-edges.mjs — r316 §122.211 decisions that change play (the user's choices, §122.210).
 *   node tools/harness/check-play-edges.mjs [games=1500]
 *
 *   - PlayEdges: an answer leaves the club or a player tired or rested for our next games (at most PLAY_EDGE.maxGames);
 *     tired and rested cancel (the newer stands); a game played spends one; the mood comes from morale.
 *   - The sim: the same schedule played with the club tired, as it is, and rested: our hit rate moves about ±4% (never
 *     more than the size), runs follow; theirs the other way. The mood touches only late, close at-bats: the first six
 *     innings are play for play the same.
 *   - The answers: travel left to the players leaves the club tired for a game; a hitter with a fever who plays is
 *     tired two; a rested day leaves the club fresh; nothing in the text says so (quiet).
 *   - Scouting: the advance report is ±4%; the scout's full package covers the series to its last game.
 *   - A game at first pitch keeps what it played with (`_edges`) and spends them; a spring game has none.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import { generatePlays, leagueNorms } from '../../engine/SimEngine.js';
import * as PE from '../../engine/PlayEdges.js';
import { scoutCandidate } from '../../engine/AroundGame.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { dice } from '../../engine/Dice.js';
import { baseballYear } from '../../engine/PlayerFactory.js';
import { PLAY_EDGE, ADVANCE_SCOUT, PHASE } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';

const N = parseInt(process.argv[2] || '1500', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const S = () => SM.get();

seedRandom(4);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('The effects');
{
  const st = structuredClone(S());
  const roster = st.userTeam.rosterIds, p = roster[0];
  PE.addEdge(st, { kind: 'tired', who: 'team', games: 1 });
  let e = PE.forGame(st);
  check('the club tired: every one of ours hits a little worse and is hit a little more', roster.every(id => e.bat[id] === 1 - PLAY_EDGE.size && e.pitch[id] === 1 + PLAY_EDGE.size));
  PE.addEdge(st, { kind: 'fresh', who: p, games: 2 });
  e = PE.forGame(st);
  check('…a player rested over it: theirs is their own', e.bat[p] === 1 + PLAY_EDGE.size && e.bat[roster[1]] === 1 - PLAY_EDGE.size);
  PE.addEdge(st, { kind: 'tired', who: p, games: 9 });
  check('tired and rested cancel (the newer stands), and no effect lasts past the most', st.userTeam.playEdges.filter(x => x.who === p).length === 1
        && st.userTeam.playEdges.find(x => x.who === p).kind === 'tired' && st.userTeam.playEdges.find(x => x.who === p).games === PLAY_EDGE.maxGames);
  PE.spend(st);
  check('a game played spends one (the club\'s one-game effect is gone)', !st.userTeam.playEdges.some(x => x.who === 'team') && st.userTeam.playEdges.find(x => x.who === p).games === PLAY_EDGE.maxGames - 1);
  st.userTeam.morale = 80; const hi = PE.forGame(st).mood;
  st.userTeam.morale = 50; const mid = PE.forGame(st).mood;
  st.userTeam.morale = 5; const lo = PE.forGame(st).mood;
  check(`the mood from morale (80 → ${hi}, 50 → ${mid}, 5 → ${lo})`, hi === 1 && mid === 0 && lo === -1);
  check('one at-bat\'s factor: our batter\'s own, and the mood only when late and close',
    PE.atBatFactor({ bat: { a: 0.96 }, pitch: {}, mood: 1 }, { userBatting: true, batterId: 'a', lateClose: false }) === 0.96
    && Math.abs(PE.atBatFactor({ bat: { a: 0.96 }, pitch: {}, mood: 1 }, { userBatting: true, batterId: 'a', lateClose: true }) - 0.96 * 1.04) < 1e-9
    && PE.atBatFactor({ bat: {}, pitch: { q: 1.04 }, mood: 0 }, { userBatting: false, pitcherId: 'q', lateClose: true }) === 1.04);
}

console.log(`\nThe same ${N} games, played with the club tired, as it is, and rested`);
{
  const st = S(), players = st.players, user = st.userTeam;
  const norms = leagueNorms([user, ...st.leagueTeams], players);
  const T0 = st.schedule.find(g => !g.isSpring)?.gameTime;
  const all = (f) => Object.fromEntries((user.rosterIds || []).map(id => [id, f]));
  const play = (edges, label) => {
    const t = { h: 0, ab: 0, oh: 0, oab: 0, us: 0, them: 0, w: 0 };
    for (let i = 0; i < N; i++) {
      const opp = st.leagueTeams[i % st.leagueTeams.length];
      const g = { isHome: i % 2 === 0, gameTime: T0 + i * 86_400_000, weather: null, fieldCondition: null };
      const r = generatePlays(g, user, opp, players, { phase: st.phase, isSpring: false, norms, staff: null, edges, rand: dice('check-play-edges', i), injuryYear: baseballYear(st) });
      const end = r.plays.filter(p => p.cumOurScore != null).pop();
      t.us += end.cumOurScore; t.them += end.cumTheirScore; if (end.cumOurScore > end.cumTheirScore) t.w++;
      for (const pl of r.plays) {
        if (!pl.batterId || !['single', 'double', 'triple', 'home_run', 'strikeout', 'groundout', 'flyout', 'lineout', 'popout', 'error', 'fielders_choice', 'double_play'].includes(pl.type)) continue;
        const ours = (user.rosterIds || []).includes(pl.batterId);
        const hit = ['single', 'double', 'triple', 'home_run'].includes(pl.type);
        if (ours) { t.ab++; if (hit) t.h++; } else { t.oab++; if (hit) t.oh++; }
      }
    }
    console.log(`    ${label.padEnd(8)} our hits ${(t.h / t.ab).toFixed(3)}, theirs ${(t.oh / t.oab).toFixed(3)}, runs ${(t.us / N).toFixed(2)}–${(t.them / N).toFixed(2)}, wins ${t.w}`);
    return t;
  };
  const tired = play({ bat: all(1 - PLAY_EDGE.size), pitch: all(1 + PLAY_EDGE.size), mood: 0 }, 'tired');
  const base = play(null, 'as is');
  const fresh = play({ bat: all(1 + PLAY_EDGE.size), pitch: all(1 - PLAY_EDGE.size), mood: 0 }, 'rested');
  const rate = (t) => t.h / t.ab, orate = (t) => t.oh / t.oab;
  const dT = rate(tired) / rate(base) - 1, dF = rate(fresh) / rate(base) - 1;
  check(`tired: our hit rate down (${(dT * 100).toFixed(1)}%), theirs up; rested the other way (${(dF * 100).toFixed(1)}%)`,
    dT < -0.01 && orate(tired) > orate(base) && dF > 0.01 && orate(fresh) < orate(base));
  check('moderate: never more than the size (±4%, with room for the dice)', Math.abs(dT) <= PLAY_EDGE.size + 0.015 && Math.abs(dF) <= PLAY_EDGE.size + 0.015);
  check('runs and wins follow (tired < as is < rested)', tired.us < base.us && base.us < fresh.us && tired.w < fresh.w);

  // The mood: only the late, close at-bats.
  const first6 = (r) => JSON.stringify(r.plays.filter(p => (p.inning || 0) <= 6).map(p => [p.type, p.batterId, p.pitcherId]));
  let same = 0, differ = 0;
  for (let i = 0; i < 60; i++) {
    const opp = st.leagueTeams[i % st.leagueTeams.length];
    const g = { isHome: i % 2 === 0, gameTime: T0 + i * 86_400_000, weather: null, fieldCondition: null };
    const ctx = (mood) => ({ phase: st.phase, isSpring: false, norms, staff: null, edges: { bat: {}, pitch: {}, mood }, rand: dice('check-play-edges-mood', i), injuryYear: baseballYear(st) });
    const a = generatePlays(g, user, opp, players, ctx(1)), b = generatePlays(g, user, opp, players, ctx(-1));
    if (first6(a) === first6(b)) same++;
    if (JSON.stringify(a.plays.map(p => p.type)) !== JSON.stringify(b.plays.map(p => p.type))) differ++;
  }
  check(`the mood touches only late, close at-bats: the first six innings play the same (${same} of 60), and some games end differently (${differ})`, same === 60 && differ > 0);
}

console.log('\nThe answers');
{
  const before = (S().userTeam.playEdges || []).length;
  const fl = CE.deliverCardById('op1', buildCardContext());
  CE.resolve(fl.instanceId, 'no');
  const team = (S().userTeam.playEdges || []).find(e => e.who === 'team');
  check(`our travel broke down and the players got there on their own: the club tired for our next game (${JSON.stringify(team)})`, before === 0 && team?.kind === 'tired' && team.games === 1 && team.source === 'op1');
  const text = [fl.subject, fl.body, fl.noMsg].join(' ');
  check('quiet: nothing in the message says it changes play', !/\b(tired|fatigue[sd]?|hit rate|edge)\b/i.test(fl.noMsg || ''), text);
  const sick = CE.deliverCardById('ill1', buildCardContext());
  CE.resolve(sick.instanceId, 'no');
  const me = (S().userTeam.playEdges || []).find(e => e.who === sick._targetPlayerId);
  check(`a hitter with a fever who plays: tired for two games (${S().players[sick._targetPlayerId]?.name})`, !!sick._targetPlayerId && me?.kind === 'tired' && me.games === 2);
  const od = CE.deliverCardById('od7', buildCardContext());
  CE.resolve(od.instanceId, 'yes');
  check('a real day of rest: the club rested for the next game (it replaces the tired)', (S().userTeam.playEdges || []).find(e => e.who === 'team')?.kind === 'fresh');
}

console.log('\nAt first pitch');
{
  SM.mutate(s => { s.userTeam.playEdges = []; });
  SM.mutate(s => { PE.addEdge(s, { kind: 'tired', who: 'team', games: 2, source: 'check' }); });
  const first = S().schedule.find(g => !g.isSpring);
  const springPlayed = S().schedule.filter(g => g.isSpring && g.gameTime < first.gameTime);
  await liveUntil(first.gameTime + 60_000);
  const g = S().schedule[first.index];
  check('a spring game plays with none, and spends none', springPlayed.every(x => S().schedule[x.index]._edges === undefined));
  check('our game keeps what it played with, and it\'s spent by one', !!g._edges && Object.values(g._edges.bat).every(f => f === 1 - PLAY_EDGE.size)
        && (S().userTeam.playEdges || []).find(e => e.who === 'team')?.games === 1);
}

console.log('\nScouting');
{
  check(`the advance report is moderate: ours ${ADVANCE_SCOUT.batHit}, theirs ${ADVANCE_SCOUT.pitchHit}`, ADVANCE_SCOUT.batHit === 1 + PLAY_EDGE.size && ADVANCE_SCOUT.pitchHit === 1 - PLAY_EDGE.size);
  await liveUntil(S().schedule.find(x => !x.isSpring).gameTime + 20 * 86_400_000);
  const sched = S().schedule;
  const k = sched.findIndex((g, i) => !g.isSpring && g.gameTime > clock.get() + 86_400_000 && i > 0 && (sched[i - 1].isSpring || sched[i - 1].opponentId !== g.opponentId || !!sched[i - 1].isHome !== !!g.isHome) && sched[i + 1]?.opponentId === g.opponentId);
  const g = sched[k];
  let j = k; while (sched[j + 1] && sched[j + 1].opponentId === g.opponentId && !!sched[j + 1].isHome === !!g.isHome) j++;
  const cand = scoutCandidate(S(), { nextGame: g }, g.gameTime - 86_400_000, { done: {}, n: {} });
  check(`the scout's package covers the series to its last game (${j - k + 1} games)`, !!cand?.scout && cand.scout.teamId === g.opponentId && cand.scout.coversMs >= sched[j].gameTime && (!sched[j + 1] || cand.scout.coversMs < sched[j + 1].gameTime),
    JSON.stringify(cand?.scout));
  SM.mutate(d => { CARD_ACTIONS.scout_series.apply(d, { _scoutTeamId: cand.scout.teamId, _scoutCoversMs: cand.scout.coversMs }, clock.get()); });
  check('…and yes buys the report on them', S().userTeam.advanceReports?.[g.opponentId]?.coversThroughMs === cand.scout.coversMs);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
