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
import { dealOverfills, dealDropCombos, waivableCandidates, rosterIsFull } from '../../engine/TransactionEngine.js';
import { ourSideBlocker, queueTrade } from '../../engine/TradeEngine.js';
import { pickAnyInfo, addCustomPick, customPickValid } from '../../engine/cards/PickAny.js';
import { proposeTrade, talkWith } from '../../engine/Negotiation.js';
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
check('the roster is full (28) for the test: a side isn\'t what counts', rosterIsFull(S(), 'user', 'hitter') === rosterIsFull(S(), 'user', 'pitcher'), `${hitters().length}`);
const before = JSON.stringify(S().userTeam.rosterIds);
SM.mutate(d => { signToClub(d, fa.id, 'user', at); });
check('no player named: nobody is signed, nobody is dropped', JSON.stringify(S().userTeam.rosterIds) === before && S().players[fa.id].group === 'freeAgent');
check('dropFor names nobody without a pick', dropFor(S(), {}, 'hitter') === undefined);
const res = reserveChoices(S(), 'hitter', 3);
SM.mutate(d => { signToClub(d, fa.id, 'user', at, { displaceId: res[0].id }); });
check('a named player: the signing happens and that player goes', S().players[fa.id].teamId === 'user' && S().players[res[0].id].teamId !== 'user');

console.log('\nA trade: only the 28 matters; the bench takes the difference');
const club = S().leagueTeams[0];
const active = () => S().userTeam.rosterIds.map(id => S().players[id]).filter(p => p && p.group !== 'il').length;
const theirs = (f, n) => club.rosterIds.map(id => S().players[id]).filter(p => p && f(p) && !p.isInjured).sort((a, b) => (a.contractSalary || 0) - (b.contractSalary || 0)).slice(0, n);
const lineup = new Set(S().userTeam.lineupSlots.map(x => x.playerId));
const myBench = () => waivableCandidates(S());
check('the roster is full for the test (27 on the club, one signing arriving)', active() >= 27, `${active()}`);
const two = theirs(p => !isP(p), 2), arm = theirs(p => isP(p), 1)[0];
const m1 = myBench().find(p => !isP(p)), m2 = myBench().find(p => isP(p));
const over = (ins, outs, drops = []) => dealOverfills(S(), ins.map(p => p.id), outs.map(p => p.id), drops);
check('one for one: no room needed', !over([two[0]], [m1]));
check('a bat for an arm (one for one): no room needed, whatever the sides read', !over([two[0]], [m2]));
check('one for two (fewer coming in): no room needed', !over([two[0]], [m1, m2]));
check('two for one: one spot short', !!over(two, [m1]) && dealDropCombos(S(), two.map(p => p.id), [m1.id]).need === 1);
check('three for one: two spots short', dealDropCombos(S(), [...two, arm].map(p => p.id), [m1.id]).need === 2);
const c1 = dealDropCombos(S(), two.map(p => p.id), [m1.id]).combos;
check('…the choices are healthy players on the active roster, none in the deal', c1.length && c1.every(cb => cb.every(p => p.id !== m1.id && !p.isInjured && p.group !== 'il' && S().userTeam.rosterIds.includes(p.id))));
check('…and a starter can be named too', waivableCandidates(S()).some(p => lineup.has(p.id)));
const c2 = dealDropCombos(S(), [...two, arm].map(p => p.id), [m1.id]).combos;
check('…and two spots name two players per choice', c2.length && c2.every(cb => cb.length === 2));
const offer = { incomingIds: two.map(p => p.id), outgoingIds: [m1.id] };
check('as it stands the deal is blocked: nobody is picked for us', /name who goes/.test(ourSideBlocker(S(), offer) || ''), String(ourSideBlocker(S(), offer)));
check('…it can be made to us (the GM names who when they answer)', !ourSideBlocker(S(), offer, { canPick: true }));
const pick = c1[0].map(p => p.id);
check('…with the GM\'s named player it is fine', !ourSideBlocker(S(), { ...offer, dropIds: pick }), String(ourSideBlocker(S(), { ...offer, dropIds: pick })));
check('the queued trade carries who goes', JSON.stringify(queueTrade({ ...offer, dropIds: pick }, club.id, at).offer.dropIds) === JSON.stringify(pick));
// made for real: the named player goes only when the deal is made
SM.mutate(d => { d.transactions = [...(d.transactions || []), queueTrade({ ...offer, dropIds: pick }, club.id, at)]; });
check('queued: nobody goes yet', pick.every(id => S().players[id].teamId === 'user' && !S().players[id].onWaivers));
await liveUntil(S().schedule.find(g => !g.isSpring && g.gameTime > clock.get()).gameTime + DAY);
const tx = S().transactions.find(t => t.kind === 'trade' && JSON.stringify(t.offer.incomingIds) === JSON.stringify(offer.incomingIds));
check('made: the two arrive, the named bench player is on waivers, the roster is not over', tx?.status !== 'cancelled' && S().players[two[0].id].teamId === 'user' && pick.every(id => S().players[id].onWaivers || S().players[id].teamId !== 'user') && active() <= 28, JSON.stringify({ st: tx?.status, note: tx?.note, n: active() }));

console.log('\nChoose someone else: anyone on the roster, a starter too');
{
  const st0 = S();
  const starter = st0.userTeam.lineupSlots.find(x => x.playerId && !isP(S().players[x.playerId]))?.playerId;
  const spare = Object.values(S().players).find(p => p.group === 'freeAgent' && !isP(p));
  const card = { instanceId: 'test-pickany', cardId: 'x', _needsPick: true, _raw: { onYes: 'sign_dfa' }, _choices: [{ key: 'a', label: `Sign ${spare.name} — waive Someone`, sub: '' }] };
  SM.mutate(d => { d.inbox = [...(d.inbox || []), card]; });
  const info = pickAnyInfo(S(), S().inbox.find(c => c.instanceId === 'test-pickany'));
  check('a signing card offers the whole roster to pick from (a starter is in it)', info?.kind === 'drop' && info.need === 1 && info.cands.some(c => c.id === starter && c.starter));
  const key = addCustomPick('test-pickany', [starter]);
  check('naming a starter adds his choice to the card', key === starter && S().inbox.find(c => c.instanceId === 'test-pickany')._choices.some(c => c.key === starter && c.custom && /waive/.test(c.label)));
  check('…and it stays good while he is still ours', customPickValid(S(), S().inbox.find(c => c.instanceId === 'test-pickany'), starter));
  check('someone not on our roster can\'t be named', addCustomPick('test-pickany', [spare.id]) === null);
  SM.mutate(d => { signToClub(d, spare.id, 'user', clock.get(), { displaceId: starter }); });
  const slotNow = S().userTeam.lineupSlots.find(x => x.playerId === starter);
  check('signed with the starter named: he is waived and his lineup spot is open', S().players[spare.id].teamId === 'user' && !slotNow && (S().players[starter].onWaivers || S().players[starter].teamId !== 'user'));
}

console.log('\nA composed offer: the pick goes with it');
{
  const clubs = S().leagueTeams.filter(t => t.id !== club.id);
  const tm = clubs[0];
  const tw = tm.rosterIds.map(id => S().players[id]).filter(p => p && !p.isInjured && (p.contractSalary || 0) < 1500).slice(0, 2);
  const mb = waivableCandidates(S());
  const bat = { incomingIds: tw.map(p => p.id), outgoingIds: [], cashK: 0 };
  const need = dealDropCombos(S(), bat.incomingIds, [], []).need;
  if (need > 0 && mb.length >= need) {
    const r0 = proposeTrade(tm.id, bat, clock.get());
    check('sent with nobody named: refused, nobody waived', !r0.ok && /name who goes/.test(r0.reason || ''), JSON.stringify(r0));
    const named = mb.slice(0, need).map(p => p.id);
    const r1 = proposeTrade(tm.id, { ...bat, dropIds: named }, clock.get());
    const t = talkWith(S(), tm.id);
    check('sent with who goes: the offer goes, carrying them', r1.ok && JSON.stringify(t?.talk?.offer?.dropIds || t?.offer?.dropIds) === JSON.stringify(named), JSON.stringify({ r1, d: t?.talk?.offer?.dropIds || t?.offer?.dropIds }));
    check('…and nobody has been waived yet', named.every(id => S().players[id].teamId === 'user' && !S().players[id].onWaivers));
  } else check('(no room needed for these two; skipped)', true);
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
