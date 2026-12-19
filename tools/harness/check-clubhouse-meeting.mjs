/**
 * tools/harness/check-clubhouse-meeting.mjs — r423 §122.321 the players' meeting with a new GM has consequences the
 * GM sees (ClubhouseMeeting.js):
 *   - "Address the Whole Room": a day or two on, the bench coach on how it landed, the beat writers too;
 *   - "One at a Time": two notes over the first week, each a decision about a real player (who plays, a day off, an
 *     extension), and the two are about different things;
 *   - left unanswered: the manager held it;
 *   - none of it says "knock", a number of the club's measures, or a weekday.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext, tick } from '../../engine/GameEngine.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { resolve as resolveCard, releaseDueCards } from '../../engine/CardEngine.js';
import { expire } from '../../engine/cards/Promises.js';
import { MOMENT_CARDS } from '../../data/cards-moments.js';
import { gmReason } from '../../engine/GmLine.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const BAD = /\bknock|\b(morale|trust|atmosphere|ovr)\b|\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i;
const DAY = 86_400_000;

seedRandom(423);
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const def = MOMENT_CARDS.takeover.find(c => c.id === 'mo_take_clubhouse');
const t0 = clock.get();
const put = () => {
  const inst = _createInstance({ ...def, autoResolve: 'skip' }, buildCardContext(), SM.get());
  SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: clock.get(), expiresAtMs: clock.get() + DAY / 2 }); });
  return inst;
};
const placed = (inst) => (SM.get().scheduledCards || []).filter(c => c._promiseRec?.cardId === 'mo_take_clubhouse' && c._promiseRec.madeAtMs >= t0 && !seen.has(c.instanceId));
const seen = new Set();

console.log('\nThe three answers each lead somewhere');
const a = put(); resolveCard(a.instanceId, 'yes');
const yesP = placed(a); yesP.forEach(c => seen.add(c.instanceId));
const b = put(); resolveCard(b.instanceId, 'no');
const noP = placed(b); noP.forEach(c => seen.add(c.instanceId));
const c = put(); expire(c.instanceId, clock.get() + DAY / 2);
const skipP = placed(c); skipP.forEach(x => seen.add(x.instanceId));
check(`the whole room: one word later (${yesP.map(x => x._promiseRec.kind)})`, yesP.length === 1 && yesP[0]._promiseRec.kind === 'room_address');
check(`one at a time: two notes over the week (${noP.map(x => `${x._promiseRec.kind} in ${((x.deliverAtMs - t0) / DAY).toFixed(1)} days`)})`,
  noP.length === 2 && noP.every(x => x._promiseRec.kind === 'one_on_one') && noP.every(x => x.deliverAtMs - t0 >= 2 * DAY && x.deliverAtMs - t0 <= 7 * DAY));
check(`left unanswered: the manager held it (${skipP.map(x => x._promiseRec.kind)})`, skipP.length === 1 && skipP[0]._promiseRec.kind === 'manager_meeting');

console.log('\nWhat arrives');
// (the days go by: the club's games and the promised words with them)
const until = t0 + 7 * DAY;
for (let t = clock.get(); t < until; t += 1_800_000) { clock.set(t); tick(); releaseDueCards(t); }
const arrived = (SM.get().inbox || []).filter(x => x._promiseKind && ['room_address', 'one_on_one', 'manager_meeting'].includes(x._promiseKind));
const byKind = (k) => arrived.filter(x => x._promiseKind === k);
const room = byKind('room_address')[0], mgr = byKind('manager_meeting')[0], notes = byKind('one_on_one');
check(`the bench coach on the talk: "${(room?.body || '').slice(0, 140)}…"`, !!room && /Bench Coach/.test(room.sender) && /beat writers/.test(room.body));
check(`the manager: "${(mgr?.body || '').slice(0, 110)}…"`, !!mgr && /Manager/.test(mgr.sender));
for (const n of notes) check(`a note: "${n.body.slice(0, 160)}" [${n.yesLabel} / ${n.noLabel}]`,
  !!n._targetPlayerId && !!CARD_ACTIONS[n._raw?.onYes] && gmReason(n).reason === 'roster');
check('the two notes are about different things', notes.length < 2 || notes[0].body !== notes[1].body && notes[0]._targetPlayerId + notes[0]._raw.onYes !== notes[1]._targetPlayerId + notes[1]._raw.onYes);
check(`at least one note came (${notes.length})`, notes.length >= 1);
check('no "knock", no measures, no weekdays', arrived.every(x => !BAD.test(`${x.subject} ${x.body} ${x.yesLabel || ''} ${x.noLabel || ''}`)), arrived.filter(x => BAD.test(x.body)).map(x => x.body).join(' | '));

console.log(fail ? `\n${fail} FAILED — ${pass} passed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
