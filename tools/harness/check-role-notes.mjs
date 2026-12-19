#!/usr/bin/env node
/**
 * check-role-notes.mjs — r418 §122.316 a message that would take a player out of games knows the player's place now.
 *
 * The user (Dec 19): the camp message said a player "sits the first game" when the GM had already put him on the
 * bench — "I see he may not be starting, but that would mean he's not available off the bench". And messages in
 * general should be that aware.
 *   1. a player's place (PlayerRole.roleOf): starter, bench, rotation, closer, pen, spare, injured.
 *   2. every message whose answer takes its player out (a rest, an illness, a benching, a leave) says what it costs for
 *      the place the player has: nothing more for a starter, the bench's loss for a bench bat, a start, the ninth, an
 *      arm for a pitcher — after the ask, once.
 *   3. it's written again when read (liveBody): a lineup changed after the message was made is the one it talks about;
 *      an answered message stays as it was.
 *   4. every such message (and any new one) has the line's place in each of its asks; messages about a hitter's
 *      place in the batting order, or that sit a hitter, pick a starter.
 *   5. the words: gender-neutral, no game numbers, three versions each.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { roleOf } from '../../engine/PlayerRole.js';
import { roleNoteSpec, roleNote, liveBody } from '../../engine/RoleNotes.js';
import { bullpenRoles } from '../../engine/PitchingEngine.js';
import { PLAYER_GROUP } from '../../data/constants.js';
import * as POOLS from '../../data/cards-pool.js';
import * as EMERGENCY from '../../data/cards-emergency.js';
import * as FIRST from '../../data/cards-first-day.js';
import { readFileSync } from 'fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };

seedRandom(418);
clock.set(Date.UTC(2026, 5, 2, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const P = (id) => S().players[id];
const u = () => S().userTeam;
const mine = () => u().rosterIds.map(P).filter(Boolean);

console.log('A player\'s place');
const starters = new Set(u().lineupSlots.map(sl => sl.playerId));
const starter = mine().find(p => starters.has(p.id));
const bench = mine().find(p => p.group === PLAYER_GROUP.BENCH_HITTERS && !starters.has(p.id));
const ace = P(u().rotation.order[0]);
const closerId = bullpenRoles(u(), S().players).closer;
const pen = mine().find(p => p.group === PLAYER_GROUP.BULLPEN && p.id !== closerId);
const spare = mine().find(p => p.group === PLAYER_GROUP.PITCHER_BENCH);
check(`starter, bench, rotation, closer, pen, spare (${[starter, bench, ace, P(closerId), pen, spare].map(p => p && roleOf(S(), p.id)).join(', ')})`,
  roleOf(S(), starter.id) === 'starter' && roleOf(S(), bench.id) === 'bench' && roleOf(S(), ace.id) === 'rotation'
  && roleOf(S(), closerId) === 'closer' && roleOf(S(), pen.id) === 'pen' && (!spare || roleOf(S(), spare.id) === 'spare'));
check('someone else\'s player has no place with us', roleOf(S(), Object.values(S().players).find(p => p.teamId && p.teamId !== 'user').id) === null);

// The messages whose answer takes their player out, from the pools they live in.
const flat = (v) => (Array.isArray(v) ? v.flatMap(flat) : v && typeof v === 'object' && !v.id ? Object.values(v).flatMap(flat) : [v]);   // (first-day messages are kept by sender)
const defsOf = (mod) => flat(Object.values(mod)).map(e => e?.card || e).filter(d => d && typeof d === 'object' && d.id);
const all = [...defsOf(POOLS), ...defsOf(EMERGENCY), ...defsOf(FIRST)];
const outDefs = [...new Map(all.filter(d => roleNoteSpec(d) && !d._retired).map(d => [d.id, d])).values()];
check(`messages that take a player out (${outDefs.length}: ${outDefs.map(d => d.id).join(' ')})`, outDefs.length >= 20 && outDefs.some(d => d.id === 'fd_trainer_heavy'));

console.log('\nEvery one says what it costs for the place the player has');
const make = (d, preset) => _createInstance(d, { ...buildCardContext(), _preset: preset }, S());
let wrong = [], made = 0;
for (const d of outDefs) {
  const spec = roleNoteSpec(d), js = JSON.stringify(d);
  const tok = spec.token || ['pl_player', 'active_sp', 'active_bp', 'active_pitcher', 'active_hitter'].find(t => js.includes(`{${t}_`)) || 'active_hitter';
  if (['active_sp', 'active_bp'].includes(tok)) continue;   // (about the rotation's starter or a reliever: written for that place)
  const cases = tok === 'active_pitcher' ? [[ace, 'rotation'], [P(closerId), 'closer'], [pen, 'pen']] : [[starter, 'starter'], [bench, 'bench']];
  for (const [p, role] of cases) {
    const inst = make(d, { [tok]: p.id });
    if (!inst) continue;
    made++;
    const want = roleNote(role, p.name, `${d.id}|${p.id}`).trim();
    const n = want ? inst.body.split(want).length - 1 : 0;
    const okPlace = !want || (inst._roleNote?.role === role && inst.body.indexOf(want) === inst._roleNote.at + 1);
    if (want ? n !== 1 || !okPlace : /isn't in the lineup right now|bat short on the bench|in the rotation, so|our closer|arm fewer/.test(inst.body)) wrong.push(`${d.id}/${role}`);
  }
}
check(`each, for a starter and a bench bat (or a starter, the closer and a reliever): the line for that place, once, where it belongs (${made} written)`, !wrong.length && made >= outDefs.length, wrong.join(' '));

console.log('\nWritten again when read');
const heavy = all.find(d => d.id === 'fd_trainer_heavy');
const inst = make(heavy, { active_hitter: starter.id });
SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: clock.get() }); });
const card = () => S().inbox.find(c => c.instanceId === inst.instanceId);
check('made for a starter: nothing more to say', liveBody(card(), S()) === inst.body && !/isn't in the lineup|off the bench|on the bench right now|bat short/.test(inst.body));
// The GM puts the player on the bench: the bench bat at the end of the bench takes the spot.
const slotOf = u().lineupSlots.findIndex(sl => sl.playerId === starter.id);
SM.mutate(s => { s.userTeam.lineupSlots[slotOf] = { ...s.userTeam.lineupSlots[slotOf], playerId: bench.id }; });
const benched = liveBody(card(), S());
check(`benched after it was made: the message now says what it costs ("${roleNote('bench', starter.name, `fd_trainer_heavy|${starter.id}`).trim().slice(0, 60)}…")`,
  benched.includes(roleNote('bench', starter.name, `fd_trainer_heavy|${starter.id}`).trim()) && benched.startsWith(inst.body.slice(0, inst._roleNote.at)));
SM.mutate(s => { s.inbox.find(c => c.instanceId === inst.instanceId).resolved = true; });
check('…an answered message stays as it was', liveBody(card(), S()) === inst.body);
SM.mutate(s => { s.inbox.find(c => c.instanceId === inst.instanceId).resolved = false; s.userTeam.lineupSlots[slotOf] = { ...s.userTeam.lineupSlots[slotOf], playerId: starter.id }; });
check('back in the lineup: as written', liveBody(card(), S()) === inst.body);

console.log('\nThe rules for new messages');
const askVersions = (d) => {
  const a = d.parts?.ask;
  return a ? (Array.isArray(a) ? a : [a]).map(v => (typeof v === 'string' ? v : v.text)) : [d.body];
};
const missing = outDefs.filter(d => !askVersions(d).every(t => String(t).includes('{role_note}'))).map(d => d.id);
check('every message that takes a player out has the line\'s place in each ask', !missing.length, missing.join(' '));
const orderDefs = all.filter(d => d._starterHitter);
let notStarter = 0;
for (const d of orderDefs) for (let k = 0; k < 12; k++) { const i = _createInstance(d, buildCardContext(), S()); const id = i?._tokenPlayers?.active_hitter; if (id && roleOf(S(), id) !== 'starter') notStarter++; }
check(`the batting-order messages (${orderDefs.map(d => d.id).join(', ')}) and those that sit a hitter pick a starter`, orderDefs.length >= 2 && notStarter === 0);
let leaveBench = 0;
const leave = all.find(d => d.id === 'em_labor_b');
for (let k = 0; k < 12; k++) { const i = _createInstance(leave, buildCardContext(), S()); const id = i?._tokenPlayers?.active_hitter; if (id && roleOf(S(), id) !== 'starter') leaveBench++; }
check('…a leave too ("the lineup takes a hit")', leaveBench === 0);

console.log('\nThe words');
const src = readFileSync(new URL('../../engine/RoleNotes.js', import.meta.url), 'utf8');
const lines = ['bench', 'rotation', 'closer', 'pen', 'spare', 'injured'].flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(k => roleNote(r, 'Kim Park', `s${k}`).trim()));
const distinct = ['bench', 'rotation', 'closer', 'pen', 'spare', 'injured'].map(r => new Set([...Array(40)].map((_, k) => roleNote(r, 'Kim Park', `x${k}`))).size);
check(`three versions for each place (${distinct.join(' ')})`, distinct.every(n => n === 3));
check('gender-neutral, no game numbers, sentences', lines.every(t => !/\b(he|she|his|her|him)\b/i.test(t) && !/\b(morale|trust|atmosphere|ovr)\b/i.test(t) && /[.]$/.test(t)) && /they|them|their/.test(src));
check('a starter: nothing added', roleNote('starter', 'Kim Park', 'a') === '');

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
