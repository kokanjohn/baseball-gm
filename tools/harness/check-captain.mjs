/**
 * tools/harness/check-captain.mjs — r355 §122.256 the club keeps its captain (the user's ask, Dec 9).
 *   - The first-game ask: a yes names the player it names (the C, the History) and nothing follows;
 *     "Wait and See" or no answer sends the manager back 3–6 weeks later.
 *   - That follow-up names the room's leader: a yes makes them captain, a no keeps it informal (no captain).
 *   - While there's a captain, the season's ask (x3) isn't dealt. An old save that named one before still has
 *     it settled; a club whose captain left may be asked again.
 *   - The captain on the injured list keeps the title. The captain leaving the club clears it, and the room asks about a new one (once), naming the former captain and the room's leader; a yes names them.
 *   - Every word resolves (no "{token}" left).
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { toInbox, VIA } from '../../engine/cards/Entry.js';
import { resolve } from '../../engine/cards/Resolution.js';
import { expire } from '../../engine/cards/Promises.js';
import { _captainWatch, captainOf } from '../../engine/cards/Captain.js';
import { _filterEligible } from '../../engine/cards/CardLog.js';
import { DECISIONS_POOL } from '../../data/cards-pool.js';
import { PLAYER_GROUP } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(355);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

const X3 = DECISIONS_POOL.map(e => e?.card || e).find(d => d?.id === 'x3');
const all = () => [...(S().inbox || []), ...(S().scheduledCards || [])];
const words = (c) => [c.subject, c.preview, c.body, c.yesLabel, c.noLabel].join(' ');
/** Send a message now (the first-game ask: its 'firstday' angle). */
const send = (def, ctx = {}) => { const inst = _createInstance(def, ctx, S()); SM.mutate(s => { toInbox(s, [inst], () => clock.get(), VIA.SEED); }); return inst; };
const firstDay = () => send({ ...X3, _useAngle: 'firstday' });
const followUps = (id) => (S().scheduledCards || []).filter(c => c.cardId === id);

// 1. The first-game ask, "Name a Captain": the player it names is captain; nothing follows.
let r = SM.speculate(() => {
  const inst = firstDay(); const named = inst._tokenPlayers.active_hitter;
  resolve(inst.instanceId, 'yes');
  return { named, cap: S().userTeam.captainId, log: (S().players[named].log || []).map(l => l.text), fu: followUps('x3_followup').length, name: S().players[named].name, w: words(inst) };
});
check(`the first-game ask, yes: ${r.name} is captain, in the History`, r.cap === r.named && r.log.includes('Named captain'));
check(`... and no follow-up (${r.fu})`, r.fu === 0);
check('the ask\'s words resolve', !/\{[a-z_@]+\}/.test(r.w), r.w);

// 2. "Wait and See": the manager comes back 3–6 weeks on; no captain.
r = SM.speculate(() => {
  const at = clock.get(); const inst = firstDay(); resolve(inst.instanceId, 'no');
  const f = followUps('x3_followup')[0];
  return { cap: S().userTeam.captainId ?? null, days: f ? (f.deliverAtMs - at) / DAY : null, f };
});
check(`"Wait and See": no captain, the follow-up in ${r.days?.toFixed(1)} days`, r.cap === null && r.days >= 21 && r.days <= 42);
// no answer: the same
const r2 = SM.speculate(() => { const at = clock.get(); const inst = firstDay(); expire(inst.instanceId, at); const f = followUps('x3_followup')[0]; return f ? (f.deliverAtMs - at) / DAY : null; });
check(`no answer: the follow-up too (${r2?.toFixed(1)} days)`, r2 >= 21 && r2 <= 42);

// 3. The follow-up: the manager, the room's leader, the bonus; yes names them, no keeps it informal.
const fu = r.f;
check(`the follow-up: the manager, about the room's leader: "${fu?.subject}" — ${fu?.body}`,
  !!fu && /Manager/.test(fu.sender) && !!fu._tokenPlayers?.leader_player && fu.body.includes(S().players[fu._tokenPlayers.leader_player]?.name)
  && !/\{[a-z_@]+\}/.test(words(fu)));
const answerFu = (choice) => SM.speculate(() => {
  const inst = firstDay(); resolve(inst.instanceId, 'no');
  const f = followUps('x3_followup')[0];
  SM.mutate(s => { s.scheduledCards = s.scheduledCards.filter(c => c.instanceId !== f.instanceId); toInbox(s, [f], () => clock.get(), VIA.SEED); });
  const mc0 = S().userTeam.managerConfidence ?? S().manConf;
  resolve(f.instanceId, choice);
  return { cap: S().userTeam.captainId ?? null, leader: f._tokenPlayers.leader_player };
});
const fy = answerFu('yes'), fn = answerFu('no');
check('the follow-up, yes: the room\'s leader is captain', fy.cap === fy.leader);
check('the follow-up, no: kept informal (no captain)', fn.cap === null);

// 4. The season's ask (x3) only while there's no captain; an old save that named one keeps it settled.
const dealt = (setup) => SM.speculate(() => { SM.mutate(setup); return _filterEligible([X3], {}, S()).length > 0; });
const lead = S().userTeam.rosterIds.find(id => ['clubhouseLeader', 'veteran'].includes(S().players[id].trait));
const withLeader = (s) => { if (!lead) s.players[s.userTeam.rosterIds[0]].trait = 'veteran'; };
check('the season\'s ask, no captain: may be dealt', dealt(s => { withLeader(s); s.userTeam.captainId = null; }));
check('the season\'s ask, with a captain: not dealt', !dealt(s => { withLeader(s); s.userTeam.captainId = s.userTeam.rosterIds[0]; }));
check('an old save that named one (no captainId, x3 answered yes): not dealt',
  !dealt(s => { withLeader(s); delete s.userTeam.captainId; s.cardLog = { ...(s.cardLog || {}), x3: { ...(s.cardLog?.x3 || {}), choice: 'yes' } }; }));
check('a captain who left (captainId cleared), x3 answered yes before: may be dealt again',
  dealt(s => { withLeader(s); s.userTeam.captainId = null; s.cardLog = { ...(s.cardLog || {}), x3: { ...(s.cardLog?.x3 || {}), choice: 'yes' } }; }));

// 5. On the injured list: still captain. Leaving the club: the title goes, and the room asks about a new one.
const cap = S().userTeam.rosterIds.find(id => !['SP', 'RP'].includes(S().players[id].pos));
r = SM.speculate(() => {
  SM.mutate(s => { s.userTeam.captainId = cap; s.players[cap].group = PLAYER_GROUP.IL; });
  const n = _captainWatch(clock.get());
  return { n, cap: captainOf(S()) };
});
check('on the injured list: still captain, nothing sent', r.n === 0 && r.cap === cap);
r = SM.speculate(() => {
  SM.mutate(s => { s.userTeam.captainId = cap; s.userTeam.rosterIds = s.userTeam.rosterIds.filter(id => id !== cap); s.players[cap].teamId = null; });
  const at = clock.get();
  const n = _captainWatch(at), cleared = S().userTeam.captainId, again = _captainWatch(at + 60_000);
  const c = all().find(x => x.cardId === 'captain_gone');
  let named = null;
  if (c) { SM.mutate(s => { s.scheduledCards = (s.scheduledCards || []).filter(x => x.instanceId !== c.instanceId); if (!s.inbox.some(x => x.instanceId === c.instanceId)) toInbox(s, [c], () => at, VIA.SEED); }); resolve(c.instanceId, 'yes'); named = S().userTeam.captainId; }
  return { n, again, c, named, cleared };
});
const capName = S().players[cap].name;
check(`the captain left: the title goes (${r.cleared})`, r.cleared === null);
check(`... one message from the room: "${r.c?.subject}" — ${r.c?.body}`,
  r.n === 1 && r.again === 0 && !!r.c && r.c.sender === 'Player Rep.' && r.c.body.includes(capName)
  && r.c.body.includes(S().players[r.c._tokenPlayers?.leader_player]?.name || '§') && !/\{[a-z_@]+\}/.test(words(r.c)));
check('... a yes names the new captain', !!r.named && r.named === r.c?._tokenPlayers?.leader_player && r.named !== cap);

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
