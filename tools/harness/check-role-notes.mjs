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
import { roleNoteSpec, roleNote, liveBody, situationOf, gamesOut, FORM, newSituationOf, RECENT } from '../../engine/RoleNotes.js';
import { bullpenRoles } from '../../engine/PitchingEngine.js';
import { PLAYER_GROUP } from '../../data/constants.js';
import * as POOLS from '../../data/cards-pool.js';
import * as EMERGENCY from '../../data/cards-emergency.js';
import * as FIRST from '../../data/cards-first-day.js';
import { clearInjuryUpdate } from '../../engine/InjuryEngine.js';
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
    const want = roleNote(situationOf(S(), p.id, gamesOut(d, inst._actionGames), clock.get()), p.name, `${d.id}|${p.id}`).trim();   // (r419 the situation, not just the place)
    const n = want ? inst.body.split(want).length - 1 : 0;
    const okPlace = !want || inst.body.indexOf(want) === inst._roleNote.at + 1;
    const okRole = role === 'starter' || role === 'bench' ? true : inst._roleNote?.key?.split(':')[0] !== 'starter';
    if (want ? n !== 1 || !okPlace || !okRole : /isn't in the lineup right now|bat short on the bench|in the rotation, so|our closer|arm fewer/.test(inst.body)) wrong.push(`${d.id}/${role}`);
  }
}
check(`each, for a starter and a bench bat (or a starter, the closer and a reliever): the line for that place, once, where it belongs (${made} written)`, !wrong.length && made >= outDefs.length, wrong.join(' '));

console.log('\nWritten again when read');
const heavy = all.find(d => d.id === 'fd_trainer_heavy');
const inst = make(heavy, { active_hitter: starter.id });
SM.mutate(s => { s.inbox.push({ ...inst, arrivedAtMs: clock.get() }); });
const card = () => S().inbox.find(c => c.instanceId === inst.instanceId);
check('made for a starter: nothing about the bench', liveBody(card(), S(), clock.get()) === inst.body && !/isn't in the lineup|off the bench|on the bench right now|bat short/.test(inst.body));
// The GM puts the player on the bench: the bench bat at the end of the bench takes the spot.
const slotOf = u().lineupSlots.findIndex(sl => sl.playerId === starter.id);
SM.mutate(s => { s.userTeam.lineupSlots[slotOf] = { ...s.userTeam.lineupSlots[slotOf], playerId: bench.id }; });
const benched = liveBody(card(), S(), clock.get());
check(`benched after it was made: the message now says what it costs ("${roleNote('bench', starter.name, `fd_trainer_heavy|${starter.id}`).trim().slice(0, 60)}…")`,
  benched.includes(roleNote('bench', starter.name, `fd_trainer_heavy|${starter.id}`).trim()) && benched.startsWith(inst.body.slice(0, inst._roleNote.at)));
SM.mutate(s => { s.inbox.find(c => c.instanceId === inst.instanceId).resolved = true; });
check('…an answered message stays as it was', liveBody(card(), S(), clock.get()) === inst.body);
SM.mutate(s => { s.inbox.find(c => c.instanceId === inst.instanceId).resolved = false; s.userTeam.lineupSlots[slotOf] = { ...s.userTeam.lineupSlots[slotOf], playerId: starter.id }; });
check('back in the lineup: as written', liveBody(card(), S(), clock.get()) === inst.body);

console.log('\nThe situation (r419 §122.317)');
{
  const now = clock.get();
  // a starter's form: the last ten games
  const logOf = (h10) => h10.map((h, k) => ({ atMs: now - (10 - k) * 86_400_000, stats: { ab: 3, h } }));
  const keep = P(starter.id)._impGameLog;
  SM.mutate(s => { s.players[starter.id]._impGameLog = logOf([2, 1, 2, 1, 1, 2, 1, 1, 1, 1]); });   // 13 for 30
  const hot = situationOf(S(), starter.id, 1, now);
  SM.mutate(s => { s.players[starter.id]._impGameLog = logOf([0, 1, 0, 0, 1, 0, 0, 1, 0, 1]); });   // 4 for 30
  const cold = situationOf(S(), starter.id, 1, now);
  SM.mutate(s => { s.players[starter.id]._impGameLog = logOf([1, 1, 1, 1, 1, 1, 0, 1, 1, 0]); });   // 8 for 30
  const neither = situationOf(S(), starter.id, 1, now);
  check(`a starter's form: hot (${hot.key}), cold (${cold.key}), neither (${neither.key}: nothing added)`,
    hot.key === 'hot:13/30' && /13 for (their last )?30/.test(roleNote(hot, 'Kim', 'a')) && cold.key === 'cold:4/30' && /4 for (their last )?30/.test(roleNote(cold, 'Kim', 'a')) && roleNote(neither, 'Kim', 'a') === '');
  SM.mutate(s => { s.players[starter.id]._impGameLog = keep; });
  // the rotation: the next start in the time out, or not
  const order = u().rotation.order, n = order.length;
  const at = (idx) => { SM.mutate(s => { s.userTeam.rotation.currentIndex = idx; }); };
  const ci = u().rotation.currentIndex || 0, aceAt = order.indexOf(ace.id);
  at(aceAt);   // the ace starts the next game
  const lost = situationOf(S(), ace.id, 2, now);
  at((aceAt + 1) % n);   // the ace's turn is a full turn away
  const safe = situationOf(S(), ace.id, 2, now);
  at(ci);
  check(`a starting pitcher: their start in the time out costs it (${lost.key}); one after it doesn't (${safe.key})`,
    /^startLost:/.test(lost.key) && /^startSafe:/.test(safe.key) && /due to start|start (tonight|today|tomorrow)|turn comes/.test(roleNote(lost, 'Kim', 'b'))
    && !/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(roleNote(lost, 'Kim', 'b') + roleNote(safe, 'Kim', 'b')));
  // already out: a message written before, read once they're away
  const inst2 = make(heavy, { active_hitter: starter.id });
  SM.mutate(s => { s.inbox.push({ ...inst2, arrivedAtMs: now }); s.players[starter.id].unavailable = { reason: 'training', since: now, gamesLeft: 2, untilMs: null, slot: null, rotationIndex: null }; });
  const awayBody = liveBody(S().inbox.find(c => c.instanceId === inst2.instanceId), S(), now);
  SM.mutate(s => { s.players[starter.id].unavailable = null; });
  check(`already out when it's read: "${(awayBody.match(/[^.]*away for training[^.]*\./) || [''])[0].trim()}"`, /already away for training, 2 more games|away for training for 2 more games|away for training already, with 2 more games/.test(awayBody));
  check('…and back: as written', liveBody(S().inbox.find(c => c.instanceId === inst2.instanceId), S(), now) === inst2.body);
}

console.log('\nJust back, and new to the club (r420 §122.318)');
{
  const now = clock.get(), DAY = 86_400_000;
  const keepLog = P(starter.id)._impGameLog;
  SM.mutate(s => { s.players[starter.id]._impGameLog = []; Object.assign(s.players[starter.id], clearInjuryUpdate({ atMs: now - 3 * DAY, label: 'Hamstring Strain', il: true })); });
  const back = situationOf(S(), starter.id, 1, now);
  const line = roleNote(back, 'Kim', 'c');
  check(`just back: "${line.trim()}"`, /\+back:/.test(back.key) && /hamstring strain|injured list/.test(line) && !/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(line));
  const inst3 = make(heavy, { active_hitter: starter.id });
  check('…in the message that takes them out', /hamstring strain|injured list/.test(inst3.body) && inst3.body.indexOf(inst3._roleNote.text) === inst3._roleNote.at);
  const later = situationOf(S(), starter.id, 1, now + (RECENT.days + 1) * DAY);
  SM.mutate(s => { s.players[starter.id]._back = null; s.players[starter.id]._impGameLog = keepLog; });
  check(`…and not after ${RECENT.days} days`, !/back/.test(later.key));

  const d3 = all.find(d => d.id === 'd3');
  const before = make(d3, { active_hitter: starter.id });
  check('a discipline message for a player who has been here: nothing added', !before._newNote?.text && !/joined us|new here|new to the club/.test(before.body));
  SM.mutate(s => { s.players[starter.id]._joinedAtMs = now - 5 * DAY; });
  const fresh = make(d3, { active_hitter: starter.id });
  check(`…for one who joined 5 days ago: "${(fresh._newNote?.text || '').trim()}"`, /joined us|new here|new to the club/.test(fresh._newNote?.text || '') && fresh.body.indexOf(fresh._newNote.text) === fresh._newNote.at);
  const x3 = all.find(d => d.id === 'x3'), cap = mine().find(p => p.id !== starter.id && starters.has(p.id));
  SM.mutate(s => { s.players[cap.id]._acquiredAtMs = now; });
  const capMsg = make(x3, { leader_player: cap.id, active_hitter: starter.id });
  check(`a captaincy for a player traded for today: "${(capMsg._newNote?.text || '').trim()}"`, capMsg._newNote?.playerId === cap.id && /today/.test(capMsg._newNote.text));
  SM.mutate(s => { s.inbox.push({ ...capMsg, arrivedAtMs: now }); });
  const read = liveBody(S().inbox.find(c => c.instanceId === capMsg.instanceId), S(), now + DAY + 3_600_000);
  check('…read the next day, it says yesterday', /yesterday/.test(read) && !/today/.test(read.slice(capMsg._newNote.at, capMsg._newNote.at + 120)));
  const em = all.find(d => d.id === 'em_bar');
  SM.mutate(s => { s.players[bench.id]._joinedAtMs = now - DAY; });
  const both = make(em, { active_hitter: bench.id });
  SM.mutate(s => { s.players[bench.id]._joinedAtMs = null; });
  check('both lines in one message, each where it is kept', both._roleNote?.text && both._newNote?.text && both.body.indexOf(both._roleNote.text) === both._roleNote.at && both.body.indexOf(both._newNote.text) === both._newNote.at);
  SM.mutate(s => { s.players[starter.id]._joinedAtMs = null; s.players[cap.id]._acquiredAtMs = null; });
  check('none of the new lines name a weekday or a number of the club\'s measures', [0, 1, 2, 3, 4, 5].every(k => !/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|morale|trust)\b/i.test(roleNote({ key: 'new:June 2', vars: { bare: 'June 2' } }, 'Kim', `n${k}`) + roleNote({ key: 'starter+back:June 2', vars: { back: { bare: 'June 2', what: 'back tightness', il: false } } }, 'Kim', `n${k}`))));
}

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
const SITS = [...['bench', 'rotation', 'closer', 'pen', 'spare', 'injured'].map(k => ({ key: k, vars: {} })), { key: 'hot:12/25', vars: { h: 12, ab: 25 } }, { key: 'cold:3/28', vars: { h: 3, ab: 28 } },
  { key: 'startLost:tomorrow', vars: { when: 'tomorrow' } }, { key: 'startSafe:June 12', vars: { when: 'June 12' } }, { key: 'away:leave:1', vars: { why: 'on leave', left: 1 } }];
const lines = SITS.flatMap(r => [0, 1, 2, 3, 4, 5, 6, 7].map(k => roleNote(r, 'Kim Park', `s${k}`).trim()));
const distinct = SITS.map(r => new Set([...Array(40)].map((_, k) => roleNote(r, 'Kim Park', `x${k}`))).size);
check(`three versions for each place (${distinct.join(' ')})`, distinct.every(n => n === 3));
check('gender-neutral, no game numbers, sentences', lines.every(t => !/\b(he|she|his|her|him)\b/i.test(t) && !/\b(morale|trust|atmosphere|ovr)\b/i.test(t) && /[.]$/.test(t)) && /they|them|their/.test(src) && lines.some(t => /1 more game\b/.test(t)));
check('a starter: nothing added', roleNote('starter', 'Kim Park', 'a') === '');

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
