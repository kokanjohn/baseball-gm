// r364 §122.265 the GM's answers about who plays do what they say (engine/PlayPlans.js), and spring's regulars play less
// early in camp and more as it goes on.
//   1. The sim: spring's regulars come out by camp (about two times up early, full games the last week); a planned change
//      takes the named player out at the inning, for the named sub.
//   2. "Start the Kids": the kids start the opener (the Team screen's lineup), the regulars come in later, and the lineup
//      goes back after the game — unless the GM changed it, and then the GM's change stays.
//   3. "Change It for This Park": one or two bench bats who suit the park start the series; back after it.
//   4. The rest rotation: a regular sits each game, in turn (the lineup shows it the game before).
//   5. "Rest the Regulars" (the last week): each regular sits every other game and comes out early in the rest.
//   6. "Push the Regulars": no routine rest asks for the regulars.
//   node tools/harness/check-play-plans.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { dice } from '../../engine/Dice.js';
import { baseballYear } from '../../engine/PlayerFactory.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { generatePlays, leagueNorms } from '../../engine/SimEngine.js';
import { liveUntil } from './drive.mjs';
import * as PP from '../../engine/PlayPlans.js';
import { PLAY_PLANS } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const S = () => SM.get();
const DAY = 86_400_000;
const NOT_PA = new Set(['pinch_hit', 'defensive_sub', 'pitching_change', 'game_start', 'stolen_base', 'caught_stealing', 'wild_pitch', 'passed_ball', 'pickoff']);

seedRandom(364);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const st0 = S(), user = st0.userTeam, players = st0.players;
const norms = leagueNorms([user, ...st0.leagueTeams], players);
const T0 = st0.schedule.find(g => g.isSpring)?.gameTime;
const nine = user.lineupSlots.map(s => s.playerId);

// ── 1. The sim ──────────────────────────────────────────────────
console.log('Spring: the regulars by camp');
const paPer = (exit, camp, n = 160, extra = {}) => {
  let pa = 0, subs = 0;
  for (let i = 0; i < n; i++) {
    const g = { isHome: i % 2 === 0, gameTime: T0 + i * DAY, isSpring: true, weather: null, fieldCondition: null };
    const r = generatePlays(g, user, st0.leagueTeams[i % st0.leagueTeams.length], players,
      { phase: st0.phase, isSpring: true, norms, rand: dice('check-play-plans', exit ?? 'full', i), injuryYear: baseballYear(st0), camp, springExit: exit, ...extra });
    for (const p of r.plays) {
      if (p.batterId && nine.includes(p.batterId) && !NOT_PA.has(p.type)) pa++;
      if (p.type === 'pinch_hit' && nine.includes(p._for)) subs++;
    }
  }
  return { pa: pa / (n * nine.length), subs: subs / n };
};
const early = paPer(PP.campExit(0.1), 0.1), mid = paPer(PP.campExit(0.5), 0.5), last = paPer(PP.campExit(0.9), 0.9);
console.log(`    times up a regular: early camp ${early.pa.toFixed(2)} (${early.subs.toFixed(1)} subs a game), mid ${mid.pa.toFixed(2)}, the last week ${last.pa.toFixed(2)} (${last.subs.toFixed(1)} subs)`);
check('early in camp the regulars come out early (about two times up for those the bench can spell)', early.pa >= 1.7 && early.pa <= 3.0 && early.subs >= 3);
check('more as camp goes on, full games the last week', early.pa < mid.pa && mid.pa < last.pa && last.pa >= 3.7);
check('the camp stages: two times up early, the 6th mid-camp, full games the last week', PP.campExit(0.1) === 4 && PP.campExit(0.5) === 6 && PP.campExit(0.9) === null && PP.campExit(null) === null);

console.log('A planned change in a game');
{
  const who = nine[0], sub = user.rosterIds.map(id => players[id]).find(p => !['SP', 'RP'].includes(p.pos) && !nine.includes(p.id));
  let outBy = 0, inFor = 0, n = 60;
  for (let i = 0; i < n; i++) {
    const g = { isHome: true, gameTime: T0 + 90 * DAY + i * DAY, weather: null, fieldCondition: null };
    const r = generatePlays(g, user, st0.leagueTeams[i % st0.leagueTeams.length], players,
      { phase: st0.phase, isSpring: false, norms, rand: dice('check-play-plans-exit', i), injuryYear: baseballYear(st0), exits: { [who]: { inning: 6, subId: sub.id } } });
    const ph = r.plays.find(p => p.type === 'pinch_hit' && p._for === who);
    if (ph && ph.batterId === sub.id) inFor++;
    if (!r.plays.some(p => p.batterId === who && !NOT_PA.has(p.type) && (p.inning || 0) > 7)) outBy++;
  }
  check(`the player comes out at the 6th for the named sub (${inFor} of ${n} games; never up after the 7th in ${outBy})`, inFor >= n * 0.9 && outBy === n);
}

// ── 2. Start the Kids ───────────────────────────────────────────
console.log('Start the Kids (the spring opener)');
const plan = PP.kidsPlan(S());
check(`there are kids to start (${plan?.slots.map(s => `${S().players[s.inId].name} for ${S().players[s.outId].name} at ${s.slot}`).join(', ')})`, !!plan && plan.slots.length >= 1 && plan.slots.length <= PLAY_PLANS.kidsMax);
SM.mutate(d => { PP.startKids(d, clock.get()); });
const slotOf = (i) => S().userTeam.lineupSlots[i]?.playerId;
check('the lineup (the Team screen\'s) has the kids in the regulars\' spots', plan.slots.every(s => slotOf(s.i) === s.inId));
// the GM changes one spot back by hand after answering: that change stays
const gmSlot = plan.slots.length > 1 ? plan.slots[1] : null;
let gmPick = null;
if (gmSlot) {
  gmPick = S().userTeam.rosterIds.map(id => S().players[id]).find(p => !['SP', 'RP'].includes(p.pos) && !S().userTeam.lineupSlots.some(s => s.playerId === p.id) && p.id !== gmSlot.outId);
  if (gmPick) SM.mutate(d => { d.userTeam.lineupSlots[gmSlot.i].playerId = gmPick.id; });
}
const opener = S().schedule[plan.gameIndex];
await liveUntil(opener.gameTime + 8 * 3600_000);
const og = S().schedule[plan.gameIndex];
const ids = (side) => [...(side?.hitters || [])].map(h => h.id);
const ourBox = og.boxScore ? (og.boxScore.userIsHome ? og.boxScore.home : og.boxScore.away) : null;
const kidSlots = plan.slots.filter(s => s !== gmSlot);
check('the opener was played with the kids, and the regulars came in later', !!ourBox && kidSlots.every(s => ids(ourBox).includes(s.inId) && ids(ourBox).includes(s.outId)),
      ourBox ? ids(ourBox).map(id => S().players[id]?.name).join(', ') : 'no box');
check('after the opener, the lineup goes back to the regulars', kidSlots.every(s => slotOf(s.i) === s.outId));
if (gmSlot && gmPick) check(`…except the spot the GM changed by hand (${S().players[slotOf(gmSlot.i)]?.name})`, slotOf(gmSlot.i) === gmPick.id);
check('the plan is done', !(S().userTeam.playPlan || []).some(e => e.gameIndex === plan.gameIndex));

// ── 3. The park ─────────────────────────────────────────────────
console.log('Change It for This Park');
const firstReg = S().schedule.findIndex(g => !g.isSpring);
await liveUntil(S().schedule[firstReg].gameTime - DAY);
// on to a road series, and a bench bat strong in what that park rewards
let road = null;
for (let i = S().currentGameIndex; i < S().schedule.length && !road; i++) { const g = S().schedule[i]; if (!g.isHome && !g.isSpring && (i === 0 || S().schedule[i - 1].opponent !== g.opponent || S().schedule[i - 1].isHome)) road = i; }
await liveUntil(S().schedule[road].gameTime - 6 * 3600_000);
const { parkFavors } = await import('../../engine/AwayDays.js');
const fav = parkFavors(S(), S().schedule[road].opponent);
SM.mutate(d => {
  const inL = new Set(d.userTeam.lineupSlots.map(s => s.playerId));
  const b = d.userTeam.rosterIds.map(id => d.players[id]).find(p => !['SP', 'RP'].includes(p.pos) && !inL.has(p.id) && !p.isInjured);
  b.subRatings[fav] = 95; b.subRatings.contact = Math.max(b.subRatings.contact, 75); b.subRatings.power = Math.max(b.subRatings.power, 75);
});
const pk = PP.parkPlan(S());
check(`a bat who suits the park (${fav}): ${pk?.slots.map(s => `${S().players[s.inId].name} for ${S().players[s.outId].name}`).join(', ')}`, !!pk && pk.slots.length >= 1 && pk.slots.length <= 2);
SM.mutate(d => { PP.parkLineup(d, clock.get()); });
check('the lineup has the park\'s bats for the series', pk.slots.every(s => slotOf(s.i) === s.inId));
await liveUntil(S().schedule[pk.gameIndex].gameTime + 8 * 3600_000);
const lastBox = S().schedule[pk.gameIndex].boxScore, lb = lastBox ? (lastBox.userIsHome ? lastBox.home : lastBox.away) : null;
check('they played the series', !!lb && pk.slots.every(s => ids(lb).includes(s.inId)));
check('after the series, the lineup goes back', pk.slots.every(s => slotOf(s.i) === s.outId), pk.slots.map(s => S().players[slotOf(s.i)]?.name).join(', '));

// ── 4. The rest rotation ────────────────────────────────────────
console.log('The rest rotation');
const before = S().userTeam.lineupSlots.map(s => s.playerId);
SM.mutate(d => { PP.restRotation(d, clock.get()); });
const sat = [];
for (let k = 0; k < 4; k++) {
  const i = S().currentGameIndex, g = S().schedule[i];
  const off = Object.values(S().players).filter(p => p.teamId === 'user' && p.unavailable?.reason === 'rest').map(p => p.id);
  sat.push(off);
  await liveUntil(g.gameTime + 8 * 3600_000);
}
check(`a regular sits each game, in turn — the lineup shows it before the game (${sat.map(x => x.length).join(' ')})`,
      sat.every(x => x.length >= 1) && new Set(sat.flat()).size >= 3 && sat.flat().every(id => before.includes(id)));

// ── 5. Rest the Regulars (the last week) ────────────────────────
console.log('Rest the Regulars');
SM.mutate(d => { d.userTeam.playPlan = []; });
const left = S().schedule.filter(g => !g.isSpring && !g.isPlayoff && !g._committed).length;
SM.mutate(d => { PP.restRegulars(d, clock.get()); });
const pl = S().userTeam.playPlan || [];
const regs = S().userTeam.lineupSlots.length;
check(`each regular sits every other game and comes out early in the rest (${pl.filter(e => e.kind === 'rest').length} days off, ${pl.filter(e => e.kind === 'exit').length} early exits over ${left} games)`,
      Math.abs(pl.filter(e => e.kind === 'rest').length - left * regs / 2) <= regs && pl.filter(e => e.kind === 'exit').every(e => e.inning === PLAY_PLANS.restOutInning));
const nextI = S().currentGameIndex;
check('…the next game\'s exits reach the sim', Object.keys(PP.exitsFor(S(), nextI)).length >= Math.floor(regs / 2) - 1);

// ── 6. Push the Regulars ────────────────────────────────────────
console.log('Push the Regulars');
check('not pushing by default', !PP.pushing(S()));
SM.mutate(d => { d.stretch = { ...(d.stretch || {}), season: d.seasonNum || 1, push: true }; });
check('pushing once chosen: the rest watch stops asking for the regulars\' routine days off', PP.pushing(S()));

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
