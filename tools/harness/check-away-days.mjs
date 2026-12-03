/**
 * tools/harness/check-away-days.mjs — r217 §122.96 off days and road trips (message plan, release 4).
 *   - the off day: the first whole day with no game before the next one; its messages come that day, 9am–7pm;
 *   - a road game day: one more message this often; never before a home game;
 *   - every off-day and road message reads right with real tokens (voice, no raw tokens, gender-neutral);
 *   - a player's hometown series names a player from there, and a yes moves the player's view of the GM;
 *   - golf with another club's GM moves our rapport with that club; an off-day session starts real work
 *     with no games away;
 *   - r300 the ballpark's bookings are the calendar's now (check-calendar): none offered as a single message.
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import * as CE from '../../engine/CardEngine.js';
import { offDayWindow, hometownOf, hometownPlayer, PARK_EVENT_IDS } from '../../engine/AwayDays.js';
import { OFFDAY_POOL, ROAD_POOL, AWAY_FOLLOWUPS } from '../../data/cards-away.js';
import { senderLabel } from '../../engine/Senders.js';
import { voiceProblems } from './voice-rules.mjs';
import { PHASE, SPRING_TRAINING_GAME_COUNT } from '../../data/constants.js';
import { rapportOf } from '../../engine/TradeEngine.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;
const GEN = /\b(he|him|his|she|her|hers|himself|herself)\b/i;
const hr = (ms) => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60; };
const dayOf = (ms) => new Date(ms).toDateString();
const say = (c) => console.log(`    ${senderLabel(c, S())} — ${c.subject}\n      ${c.body}\n      [${c.yesLabel}${c.noLabel ? ` / ${c.noLabel}` : ''}]`);
const personOf = (s) => (String(s).match(/^(.+?) \(/) || [])[1] || (Object.values(S().userTeam.coachingStaff).some(x => x?.name === s) ? s : null);
const readsRight = (c) => voiceProblems(c, personOf).length === 0 && !GEN.test(`${c.body} ${c.preview} ${c.yesMsg || ''} ${c.noMsg || ''}`)
  && !/\{[a-z0-9_]+\}|undefined|NaN/.test(`${c.subject} ${c.preview} ${c.body} ${c.yesMsg || ''} ${c.noMsg || ''}`);

seedRandom(61);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
SM.mutate(s => { s.phase = PHASE.REGULAR_SEASON; });
const sched = S().schedule;
const reg = (i) => sched[i] && !sched[i].isSpring && !sched[i].isPlayoff;
/** Put the season at game `i` (the games before it played), the clock `afterMs` after the game before ended. */
const at = (i, afterMs = 4 * HOUR) => {
  SM.mutate(s => { s.currentGameIndex = i; s.schedule.forEach((g, k) => { g._committed = k < i; }); s.inbox = []; s.scheduledCards = []; s.cardPlanKey = null; });
  clock.set(sched[i - 1].gameTime + afterMs);
  return buildCardContext();
};
// A day off: game i is two or more days after game i-1 (after the first 40 regular-season games).
const offIdx = sched.findIndex((g, i) => i > SPRING_TRAINING_GAME_COUNT + 40 && reg(i) && reg(i - 1)
  && new Date(g.gameTime).setHours(0, 0, 0, 0) - new Date(sched[i - 1].gameTime).setHours(0, 0, 0, 0) >= 2 * DAY);
// A road game the day after a road game (no day off), and a home game the day after a home game.
const nextDay = (i) => new Date(sched[i].gameTime).setHours(0, 0, 0, 0) - new Date(sched[i - 1].gameTime).setHours(0, 0, 0, 0) === DAY;
const roadIdx = sched.findIndex((g, i) => i > SPRING_TRAINING_GAME_COUNT + 40 && reg(i) && reg(i - 1) && !g.isHome && !sched[i - 1].isHome && nextDay(i));
const homeIdx = sched.findIndex((g, i) => i > SPRING_TRAINING_GAME_COUNT + 40 && reg(i) && reg(i - 1) && g.isHome && sched[i - 1].isHome && nextDay(i));

/** Plan the next game day `n` times (each on a scratch copy): the cards each plan made. */
const plans = (i, n) => Array.from({ length: n }, (_, k) => SM.speculate(() => {
  seedRandom(1000 + k);
  const ctx = at(i);
  CE.checkAndDeliver(ctx);
  return { cards: [...(SM.get().scheduledCards || [])], win: offDayWindow(SM.get(), clock.get(), sched[i].gameTime) };
}));

console.log('The off day');
{
  check('found a day off in the schedule, a road game the day after a road game, a home game the day after a home game', offIdx > 0 && roadIdx > 0 && homeIdx > 0, `${offIdx} ${roadIdx} ${homeIdx}`);
  at(offIdx);
  const w = offDayWindow(S(), clock.get(), sched[offIdx].gameTime);
  check(`the window is the day after the last game, 9am–7pm (${w && new Date(w.startMs).toString().slice(0, 21)} → ${w && new Date(w.endMs).toString().slice(16, 21)})`,
    !!w && dayOf(w.startMs) === dayOf(sched[offIdx - 1].gameTime + DAY) && hr(w.startMs) === 9 && hr(w.endMs) === 19);
  check('no game of ours that day', !sched.some(g => !g.cancelled && dayOf(g.gameTime) === dayOf(w.startMs)));
  at(roadIdx);
  check('no window when the next game is tomorrow', offDayWindow(S(), clock.get(), sched[roadIdx].gameTime) == null);

  const P = plans(offIdx, 30);
  // (r320 §122.219 the off day's draw: the off-day messages and the ballpark's business marked for off days; one to
  // three a day, the plan's room the cap)
  const offOf = (p) => p.cards.filter(c => c._moment === 'offday');
  const off = P.flatMap(p => offOf(p).map(c => ({ c, w: p.win })));
  const days = P.filter(p => offOf(p).length).length;
  check(`an off-day message on most off days (${days}/30), one to two a day on average (${off.length} in 30)`, days >= 18 && off.length >= 25 && off.length <= 60);
  check('each on the off day itself, 9am–7pm', off.length > 0 && off.every(({ c, w }) => c.deliverAtMs >= w.startMs && c.deliverAtMs <= w.endMs && dayOf(c.deliverAtMs) === dayOf(w.startMs)),
    off.filter(({ c, w }) => !(c.deliverAtMs >= w.startMs && c.deliverAtMs <= w.endMs)).map(({ c }) => `${c.cardId} ${new Date(c.deliverAtMs)}`).join('; '));
  // r254 §122.133 a message with a time of day in it arrives by its hour (the golf at one: by 11).
  const timed = off.filter(({ c }) => Number.isFinite(c._raw?._offDayBy));
  check(`one with a time of day in it arrives by its hour (${timed.length}: ${[...new Set(timed.map(({ c }) => `${c.cardId} by ${c._raw._offDayBy}`))].join(', ')})`,
    timed.length > 0 && timed.every(({ c }) => hr(c.deliverAtMs) <= c._raw._offDayBy),
    timed.filter(({ c }) => hr(c.deliverAtMs) > c._raw._offDayBy).map(({ c }) => `${c.cardId} ${new Date(c.deliverAtMs).toString().slice(16, 21)}`).join('; '));
  check('the golf invitation says one o\'clock, and the off-day messages with a clock time all carry their hour',
    OFFDAY_POOL.filter(c => /\b(today|tonight|this afternoon|at (ten|noon|one))\b/i.test(`${c.body} ${c.yesMsg}`) && !c._toastOnly).every(c => Number.isFinite(c._offDayBy)),
    OFFDAY_POOL.filter(c => /\b(today|tonight|this afternoon|at (ten|noon|one))\b/i.test(`${c.body} ${c.yesMsg}`) && !c._toastOnly && !Number.isFinite(c._offDayBy)).map(c => c.id).join(', '));
  {
    // Late in the day (the app opened at 2pm): the golf at one can't come any more; the rest still can.
    const late = Array.from({ length: 20 }, (_, k) => SM.speculate(() => {
      seedRandom(3000 + k);
      at(offIdx);
      const w = offDayWindow(S(), clock.get(), sched[offIdx].gameTime);
      clock.set(new Date(w.startMs).setHours(14, 0, 0, 0));
      SM.mutate(s => { s.cardPlanKey = null; });
      CE.checkAndDeliver(buildCardContext());
      return (SM.get().scheduledCards || []).filter(c => c._pool === 'OFFDAY_POOL');
    })).flat();
    check(`opened at 2pm: no message whose hour has passed (${late.map(c => c.cardId).join(', ') || 'none'})`,
      late.every(c => !Number.isFinite(c._raw?._offDayBy) || c._raw._offDayBy > 14));
  }
  const kinds = new Set(off.map(({ c }) => c.cardId));
  check(`a range of them (${[...kinds].join(', ')})`, kinds.size >= 5);
  check('none on a day with a game', plans(roadIdx, 10).every(p => !p.cards.some(c => c._pool === 'OFFDAY_POOL')));
}

console.log('\nThe road');
{
  const R = plans(roadIdx, 40);
  const n = R.filter(p => p.cards.some(c => c._pool === 'ROAD_POOL')).length;
  check(`a road game day brings one more message about half the time (${n}/40)`, n >= 12 && n <= 32);
  const H = plans(homeIdx, 20);
  check('never before a home game', H.every(p => !p.cards.some(c => c._pool === 'ROAD_POOL')));
}

console.log('\nEvery message, with real tokens');
{
  // A road series against a club one of our players grew up near (for the hometown message).
  const kid = S().userTeam.rosterIds.map(id => S().players[id]).find(p => hometownOf(S(), p) && ['sh', 'bh', 'sp', 'bp'].includes(p.group));
  const kidClub = kid && S().leagueTeams.find(t => t.id === hometownOf(S(), kid));
  const kidIdx = kidClub ? sched.findIndex((g, i) => i > SPRING_TRAINING_GAME_COUNT + 40 && reg(i) && !g.isHome && g.opponent === kidClub.name) : -1;
  check(`one of ours grew up near a league city (${kid?.name} — ${kidClub?.name})`, kidIdx > 0);
  const ctx = at(kidIdx);
  check('…and the hometown pick finds them when we visit', hometownPlayer(S(), sched[kidIdx].opponentId)?.id === kid.id);
  const bad = [];
  const sent = [...OFFDAY_POOL, ...ROAD_POOL, ...AWAY_FOLLOWUPS.map(e => e.card)].filter(d => !d._retired);   // (r303 the merged-away aren't sent)
  for (const d of sent) {
    const c = CE.deliverCardById(d.id, ctx);
    if (!c) { bad.push(`${d.id}: not made`); continue; }
    if (!readsRight(c)) bad.push(`${d.id}: ${c.subject} / ${c.body}`);
  }
  check(`all ${sent.length} read right (voice, tokens, neutral)`, bad.length === 0, bad.join('\n      '));
  const sample = ['od1', 'od6', 'odn1', 'rd1', 'rd3', 'rv6', 'rv6_damage'].map(id => S().inbox.find(c => c.cardId === id)).filter(Boolean);
  sample.forEach(say);

  const rd3 = S().inbox.find(c => c.cardId === 'rd3');
  check('the hometown message names our player, in the city we visit', rd3 && rd3.body.includes(kid.name) && rd3.body.includes(kidClub.city || kidClub.name.split(' ')[0]));
  const before = S().players[kid.id].gmRelationship ?? 50;
  CE.resolve(rd3.instanceId, 'yes');
  check(`…holding the seats: the player thinks better of the GM (${before} → ${S().players[kid.id].gmRelationship})`, S().players[kid.id].gmRelationship > before);

  const golf = S().inbox.find(c => c.cardId === 'od6');
  const r0 = rapportOf(S(), golf._gmTeamId);
  CE.resolve(golf.instanceId, 'yes');
  check(`golf with another club's GM: our rapport with that club goes up (${r0} → ${rapportOf(S(), golf._gmTeamId)})`, !!golf._gmTeamId && rapportOf(S(), golf._gmTeamId) === r0 + 4
    && golf.sender.includes(S().leagueTeams.find(t => t.id === golf._gmTeamId).name));

  // r303 §122.195 the off-day bullpen session is the cold arm's off-day angle now (od3 merged in)
  const arm = S().userTeam.rosterIds.map(id => S().players[id]).find(p => p.group === 'bp' && !p.isInjured);
  const pen = CE.deliverCardById('ag_form_arm_cold', { ...ctx, _angle: 'offday', _preset: { active_pitcher: arm.id }, _facts: { values: { form_line: 'a 7.20 ERA over the last 5 innings' }, amountsK: {} } });
  const plans0 = (S().developmentPlans || []).length;
  CE.resolve(pen.instanceId, 'yes');
  const p = S().players[pen._targetPlayerId];
  check('an off-day bullpen session: real work on the pitcher it names, no games away', (S().developmentPlans || []).length === plans0 + 1
    && S().developmentPlans.at(-1).playerId === p.id && !p.unavailable);
}

console.log('\nThe ballpark while we\'re away');
{
  // r300 §122.189 the ballpark's bookings are the calendar's now (planned weeks ahead, check-calendar): the single
  // messages are retired, so none is offered at a road trip's start.
  const tripIdx = sched.findIndex((g, i) => i > SPRING_TRAINING_GAME_COUNT + 40 && reg(i) && sched[i - 1].isHome && [0, 1, 2].every(k => reg(i + k) && !sched[i + k].isHome));
  let elig = [];
  CE.cardDebug.onEligible = (moment, ids) => { if (moment === 'road') elig = ids; };
  SM.speculate(() => { at(tripIdx); CE.checkAndDeliver(buildCardContext()); });
  CE.cardDebug.onEligible = null;
  const offered = elig.filter(id => PARK_EVENT_IDS.includes(id));
  check(`the ballpark's bookings are the calendar's now: none offered at a road trip's start (${offered.length}); each retired`,
    offered.length === 0 && ROAD_POOL.map(e => e?.card || e).filter(d => PARK_EVENT_IDS.includes(d?.id)).every(d => d._retired));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
