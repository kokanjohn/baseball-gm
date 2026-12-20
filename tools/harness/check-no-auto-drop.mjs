/**
 * tools/harness/check-no-auto-drop.mjs
 * DEV/TEST ONLY — r429 §122.327 nobody is ever dropped for the GM: a signing, a claim or a trade into a full side
 * needs the player the GM named, or it doesn't happen.
 *
 *   node tools/harness/check-no-auto-drop.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { signToClub } from '../../engine/MarketEngine.js';
import { dealOverfills, dealDropChoices, rosterIsFull } from '../../engine/TransactionEngine.js';
import { ourSideBlocker, queueTrade } from '../../engine/TradeEngine.js';
import { dropFor, reserveChoices } from '../../engine/CardActions.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(4290);
clock.set(Date.UTC(2026, 10, 16, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'hardcore' });
await liveUntil(S().schedule.find(g => !g.isSpring).gameTime + 2 * DAY);
const isP = (p) => p.pos === 'SP' || p.pos === 'RP';
const user = () => S().players && S().userTeam.rosterIds.map(id => S().players[id]).filter(p => p && p.group !== 'il');
const hitters = () => user().filter(p => !isP(p));
const at = clock.get();

console.log('A signing into a full side');
const fa = Object.values(S().players).find(p => p.group === 'freeAgent' && !isP(p));
check('the hitters are full (14) for the test', rosterIsFull(S(), 'user', 'hitter'), `${hitters().length}`);
const before = JSON.stringify(S().userTeam.rosterIds);
SM.mutate(d => { signToClub(d, fa.id, 'user', at); });
check('no player named: nobody is signed, nobody is dropped', JSON.stringify(S().userTeam.rosterIds) === before && S().players[fa.id].group === 'freeAgent');
check('dropFor names nobody without a pick', dropFor(S(), {}, 'hitter') === undefined);
const res = reserveChoices(S(), 'hitter', 3);
SM.mutate(d => { signToClub(d, fa.id, 'user', at, { displaceId: res[0].id }); });
check('a named player: the signing happens and that player goes', S().players[fa.id].teamId === 'user' && S().players[res[0].id].teamId !== 'user');

console.log('\nA trade that needs a spot');
const club = S().leagueTeams[0];
const two = club.rosterIds.map(id => S().players[id]).filter(p => p && !isP(p)).sort((a, b) => (a.contractSalary || 0) - (b.contractSalary || 0)).slice(0, 2);
const mine = [...hitters()].sort((a, b) => (b.contractSalary || 0) - (a.contractSalary || 0)).find(p => !S().userTeam.lineupSlots.some(s => s.playerId === p.id)) || hitters()[0];
const offer = { incomingIds: two.map(p => p.id), outgoingIds: [mine.id] };
const full = () => !!ourSideBlocker(S(), offer);
check('two bats for one on a full side overfills the hitters', dealOverfills(S(), offer.incomingIds, offer.outgoingIds) !== null || !rosterIsFull(S(), 'user', 'hitter'));
const choices = dealDropChoices(S(), offer.incomingIds, offer.outgoingIds);
check('…and names who could go (reserves, never a starter)', !choices.length || choices.every(p => !S().userTeam.lineupSlots.some(s => s.playerId === p.id) && !(S().userTeam.rotation?.order || []).includes(p.id)));
if (choices.length) {
  check('…the deal as it stands is blocked (no one picked for us)', !!ourSideBlocker(S(), offer));
  check('…with the GM\'s named player it is not', !ourSideBlocker(S(), { ...offer, dropIds: [choices[0].id] }), String(ourSideBlocker(S(), { ...offer, dropIds: [choices[0].id] })));
  check('…and it can be offered to us (a player could be named when we answer)', !ourSideBlocker(S(), offer, { canPick: true }));
  check('the queued trade carries who goes', JSON.stringify(queueTrade({ ...offer, dropIds: [choices[0].id] }, club.id, at).offer.dropIds) === JSON.stringify([choices[0].id]));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
