/**
 * tools/harness/check-road-sets.mjs
 * DEV/TEST ONLY — r327 §122.227 road days' own sets (the user's choice), shared by Normal and Hardcore:
 *   getaway-day travel, the family road trip, the players' guests in a road city, the home club asks a favor.
 *   - Definitions: in parts (every angle whole), a named GM reason, optional; the GM's under the line.
 *   - Gates on states built by hand; the hosts' favor moves rapport with that club; one of the four a delivery
 *     (two in Hardcore); the family trip once a season in either mode.
 *   node tools/harness/check-road-sets.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { aroundCandidates } from '../../engine/AroundGame.js';
import { getawayCandidate, familyTripCandidate, roadTicketsCandidate, hostsCandidate, sponsorHostCandidate } from '../../engine/AroundSets.js';
import { sameOpponent } from '../../engine/Opponents.js';
import { hometownPlayer } from '../../engine/AwayDays.js';
import { ballDate } from '../../engine/BallDate.js';
import { AROUND_POOL } from '../../data/cards-around.js';
import { AROUND, PHASE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
const IDS = ['ag_getaway', 'ag_family_trip', 'ag_road_tickets', 'ag_hosts_favor'];
const empty = () => ({ done: {}, n: {} });

console.log('Definitions');
{
  const defs = IDS.map(id => AROUND_POOL.find(d => d.id === id));
  check('all four there', defs.every(Boolean));
  const bad = defs.filter(Boolean).flatMap(d => partsProblems(d).map(x => `${d.id}: ${x}`));
  check('each in parts, every angle whole', bad.length === 0, bad.slice(0, 4).join('; '));
  check('each a decision with a named GM reason (money, or relations for the hosts)', defs.every(d => isDecision(d) && gmReason(d).how === 'named')
    && defs.find(d => d.id === 'ag_hosts_favor')._gmReason === 'relations');
  check('each optional (the staff\'s in Important only)', defs.every(d => d._tier === 'optional'));
}

seedRandom(31);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const base = (m = 'normal') => { const st = structuredClone(SM.get()); st.phase = PHASE.REGULAR_SEASON; st.settings.messageMode = m; return st; };
const R = base().schedule.filter(g => !g.isSpring && !g.isPlayoff);
const dayOf = (a, b) => Math.round((new Date(b).setHours(0, 0, 0, 0) - new Date(a).setHours(0, 0, 0, 0)) / DAY);
// (the game handed over is the state's own, as delivery's is: the candidates find the next game in the schedule)
const tries = (fn, st, g, at) => { for (let k = 0; k < 24; k++) { const s = structuredClone(st); s.weatherSeed = `${st.weatherSeed}:${k}`; const c = fn(s, { nextGame: s.schedule.find(x => x.gameTime === g.gameTime) }, at, empty()); if (c) return c; } return null; };
const rapportOf = (st, id) => st.userTeam.gmRelationships?.[id] ?? null;

console.log('\nGetaway day');
{
  const ends = R.slice(0, -1).map((g, i) => ({ g, n: R[i + 1] })).filter(({ g, n }) => !(sameOpponent(n, g) && !!n.isHome === !!g.isHome));
  const trip = ends.find(({ g, n }) => !(g.isHome && n.isHome) && dayOf(g.gameTime, n.gameTime) === 1);
  const homeHome = ends.find(({ g, n }) => g.isHome && n.isHome);
  const offBetween = ends.find(({ g, n }) => !(g.isHome && n.isHome) && dayOf(g.gameTime, n.gameTime) > 1);
  const c = trip && tries(getawayCandidate, base(), trip.g, trip.g.gameTime - 20 * 3600e3);
  check(`a series' last game, the next one tomorrow somewhere else: ${c ? c.facts.values.getaway_leg : 'none'} (${c?.facts.values.getaway_cost})`, !!c && c.facts.amountsK.getaway_cost > 0);
  check(`…its angle by the next game's first pitch (${c?.angle || 'night'})`, !!c && (c.angle === 'day') === (ballDate(base(), trip.n.gameTime).getHours() < AROUND.getaway.dayHour));
  check('…not home to home', !homeHome || !tries(getawayCandidate, base(), homeHome.g, homeHome.g.gameTime - 20 * 3600e3));
  check('…not with an off day between', !offBetween || !tries(getawayCandidate, base(), offBetween.g, offBetween.g.gameTime - 20 * 3600e3));
  const mid = R.findIndex((g, i) => i > 0 && i < R.length - 1 && sameOpponent(R[i + 1], g) && !!R[i + 1].isHome === !!g.isHome);
  check('…not in the middle of a series', !tries(getawayCandidate, base(), R[mid], R[mid].gameTime - 20 * 3600e3));
}

console.log('\nThe family road trip');
{
  // the first game of a road trip of six or more, after the first 30 games
  let at = null, first = null;
  for (let i = 31; i < R.length && !first; i++) {
    if (R[i].isHome || R[i - 1].isHome === false) continue;
    let j = i; while (j < R.length && !R[j].isHome) j++;
    if (j - i >= AROUND.familyTrip.minGames) { first = R[i]; at = R[i].gameTime - 10 * DAY; }
  }
  const mk = (played) => { const st = base(); let k = 0; for (const g of st.schedule) if (!g.isSpring && !g.isPlayoff && g.gameTime < at && k++ < played) { g._committed = true; } return st; };
  const g0 = R.find(g => g.gameTime > at);
  const c = first && familyTripCandidate(mk(40), { nextGame: g0 }, at, empty());
  check(`before a road trip of ${AROUND.familyTrip.minGames}+ games: the families (${c?.facts.values.trip_games} games, ${c?.facts.values.trip_cities}; ${c?.facts.values.family_cost})`, !!c && c.facts.amountsK.family_cost <= AROUND.familyTrip.maxK);
  check('…not before the first 30 games', !familyTripCandidate(mk(10), { nextGame: g0 }, at, empty()));
  check('…once a season', !familyTripCandidate(mk(40), { nextGame: g0 }, at, { done: { [`familyTrip:${base().seasonNum || 1}`]: at - 30 * DAY }, n: {} }));
}

console.log('\nThe players\' guests');
{
  const openers = R.filter((g, i) => !g.isHome && (i === 0 || !sameOpponent(R[i - 1], g) || R[i - 1].isHome));
  const series = (g) => { const i = R.indexOf(g); let j = i; while (j < R.length && sameOpponent(R[j], g) && !R[j].isHome) j++; return R.slice(i, j); };
  const wk = openers.find(g => series(g).some(x => [0, 6].includes(ballDate(base(), x.gameTime).getDay())) && !hometownPlayer(base(), g.opponentId));
  const midweek = openers.find(g => !series(g).some(x => [0, 6].includes(ballDate(base(), x.gameTime).getDay())));
  const c = wk && tries(roadTicketsCandidate, base(), wk, wk.gameTime - 20 * 3600e3);
  check(`a road series with a weekend game: ${c?.facts.values.tickets_asks} requests in ${c?.facts.values.road_city} (${c?.facts.values.tickets_cost})`, !!c);
  check('…not a midweek series', !midweek || !tries(roadTicketsCandidate, base(), midweek, midweek.gameTime - 20 * 3600e3));
  check('…never at home', !tries(roadTicketsCandidate, base(), R.find(g => g.isHome), R.find(g => g.isHome).gameTime - 20 * 3600e3));
}

console.log('\nThe home club asks a favor');
{
  const op = R.find((g, i) => i > 3 && !g.isHome && (!sameOpponent(R[i - 1], g) || R[i - 1].isHome));
  const c = tries(hostsCandidate, base(), op, op.gameTime - 20 * 3600e3);
  check(`a road series' opener: ${c?.facts.values.host_club} (${c?.angle || 'their community night'})`, !!c && c.extra._aroundClubId === op.opponentId);
  const d = base();
  CARD_ACTIONS.hosts_favor_yes.apply(d, { _aroundClubId: op.opponentId });
  const e = base(); CARD_ACTIONS.hosts_favor_no.apply(e, { _aroundClubId: op.opponentId });
  const after = rapportOf(d, op.opponentId), no = rapportOf(e, op.opponentId);
  const before = (after - AROUND.hosts.rapportYes);
  check(`yes: rapport with them up (${before} → ${after})`, after != null && after > before && after - before === AROUND.hosts.rapportYes);
  check(`no: rapport down (${before} → ${no})`, no != null && no < before);
}

console.log('\nThe four together');
{
  // a road opener that is also a getaway or the like: count the four in one delivery's candidates
  let most = { normal: 0, hardcore: 0 };
  for (const m of ['normal', 'hardcore']) for (const g of R.slice(30, 120)) {
    const st = base(m);
    const n = aroundCandidates(st, { nextGame: st.schedule.find(x => x.gameTime === g.gameTime) }, g.gameTime - 20 * 3600e3).filter(c => ['getaway', 'familyTrip', 'roadTickets', 'hosts'].includes(c.kind)).length;
    most[m] = Math.max(most[m], n);
  }
  check(`at most one a delivery in Normal, two in Hardcore (most seen: ${most.normal}, ${most.hardcore})`, most.normal <= 1 && most.hardcore <= 2);
  const at = R[60].gameTime;
  const st = base('hardcore'); st.around = { season: st.seasonNum || 1, done: {}, n: { familyTrip: { spring: 0, season: 1, stretch: 0 } } };
  check('the family trip once a season in Hardcore too (its budget isn\'t paced)', !aroundCandidates(st, { nextGame: st.schedule.find(x => x.gameTime === R[61].gameTime) }, at).some(c => c.kind === 'familyTrip'));
}

// r384 §122.285 the sponsor's suite (the user's report, Dec 13: asked on a spring road day): home, its road version on a
// road series, none on a spring road day
{
  const st = base(); st.phase = PHASE.SPRING_TRAINING;
  const sp = st.schedule.find(g => g.isSpring && !g.isHome), sh = st.schedule.find(g => g.isSpring && g.isHome);
  const rh = st.schedule.find(g => !g.isSpring && g.isHome), rr = st.schedule.find(g => !g.isSpring && !g.isHome);
  const at = (g) => g.gameTime - 20 * 3600e3;
  check('the sponsor\'s suite: none on a spring road day', !!sp && !tries(sponsorHostCandidate, st, sp, at(sp)));
  const h = sh && tries(sponsorHostCandidate, st, sh, at(sh));
  check('…the suite at a spring home game', !!h && h.angle == null);
  const st2 = base();
  check('…the suite at home in the season', tries(sponsorHostCandidate, st2, rh, at(rh))?.angle == null);
  check('…the client dinner on the road', tries(sponsorHostCandidate, st2, rr, at(rr))?.angle === 'road');
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
