/**
 * tools/harness/check-owner-watch.mjs
 * DEV/TEST ONLY — r433 §122.332, r434 §122.333 the owner's neglect clock (§122.330): what starts it, what clears it,
 * the strikes and the leash, what ends the job, and the owner's two notes.
 *
 *   node tools/harness/check-owner-watch.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { tenureOf } from '../../engine/OwnerNotes.js';
import * as OW from '../../engine/OwnerWatch.js';
import { OWNER_NOTE_RESOLVERS, itemsText, standingOf } from '../../engine/OwnerNotes.js';
import { OWNER_WATCH } from '../../data/constants.js';
import { patience } from '../../engine/FinanceEngine.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const DAY = 86_400_000, HOUR = 3_600_000;
const S = () => SM.get();

// ── the pure engine ──
const dec = { cardId: 'x', _gmReason: 'roster', yesLabel: 'Yes', noLabel: 'No', decision: true, sender: 'Hartmann', subject: 'Salas belongs in the bullpen' };
const notice = { cardId: 'n', yesLabel: 'OK', noLabel: null, sender: 'Hal' };
const staffCard = { cardId: 's', yesLabel: 'Do it', noLabel: 'Skip it', sender: 'Manager', _raw: {} };
check('a decision with a GM reason counts', OW.isGmDecision(dec));
check('a notice does not', !OW.isGmDecision(notice));
check('a live message does not', !OW.isGmDecision({ ...dec, _live: true }));
check('a manager call with no GM reason does not', !OW.isGmDecision(staffCard));

const T0 = Date.UTC(2026, 5, 1, 12);
let d = {};
OW.touch(d, T0);
check('a lapse an hour after the app was touched is not neglect', OW.noteLapse(d, dec, T0 + HOUR) === false && !d.ownerWatch.sinceMs);
const T1 = T0 + OWNER_WATCH.idleMs + HOUR;
check('a lapse after the idle time starts the clock', OW.noteLapse(d, dec, T1) === 'started' && d.ownerWatch.sinceMs === T1);
check('...and keeps who and what', d.ownerWatch.lapsed[0].from === 'Hartmann' && d.ownerWatch.lapsed[0].subject === 'Salas belongs in the bullpen');
OW.noteLapse(d, { ...dec, sender: 'Kellerman', subject: 'B' }, T1 + DAY);
check('a second lapse keeps the first one\'s start and counts', d.ownerWatch.sinceMs === T1 && d.ownerWatch.lapses === 2 && d.ownerWatch.lapsed.length === 2);
[1, 2, 3].forEach(i => OW.noteLapse(d, { ...dec, subject: 'C' + i }, T1 + (i + 1) * DAY));
check('the list keeps the last three', d.ownerWatch.lapsed.length === OWNER_WATCH.listMax && d.ownerWatch.lapsed.at(-1).subject === 'C3');
check('a notice\'s lapse does nothing', OW.noteLapse(d, notice, T1 + 9 * DAY) === false);
check('answering a notice does not clear it', OW.noteAnswer(d, notice, T1 + 9 * DAY) === false && d.ownerWatch.sinceMs === T1);
check('answering a decision clears it', OW.noteAnswer(d, dec, T1 + 9 * DAY) === true && d.ownerWatch.sinceMs === null && d.ownerWatch.lapses === 0 && !d.ownerWatch.lapsed.length);
check('touching never moves the last visit back', (OW.touch(d, T0 - DAY), d.ownerWatch.lastActiveMs === T0));
check('a lapse with no visit on record counts (a headless run, a new save)', OW.noteLapse({}, dec, T0) === 'started');

// the owner's days
const sp = OWNER_WATCH.speakDays;
check('days to the first note: impatient 2, patient 4, in between linear', OW.speakAfterDays(0) === sp.min && OW.speakAfterDays(100) === sp.max && Math.abs(OW.speakAfterDays(50) - 3) < 1e-9);
check('the leash: 1, 0.75, 0.5 of the days, each stage at least a day', (() => {
  const a = OW.waits(50, 0), b = OW.waits(50, 1), c = OW.waits(50, 2), e = OW.waits(50, 9), f = OW.waits(0, 2);
  return a.speak === 3 && a.warn === 3 && Math.abs(b.speak - 2.25) < 1e-9 && Math.abs(b.warn - 2.25) < 1e-9 && c.speak === 1.5 && c.warn === 1.5 && e.speak === 1.5 && f.speak === 1 && f.warn === 1.5;
})());
check('tiers: 0, 1, 2 and more', OW.tierOf(0) === 0 && OW.tierOf(1) === 1 && OW.tierOf(2) === 2 && OW.tierOf(7) === 2);

// the ladder
d = {}; OW.noteLapse(d, dec, T0);
const st0 = () => OW.status(d, T0 + 1 * DAY, 50);
check('not running: none', OW.status({}, T0, 50).phase === 'none');
check('day 1: quiet', st0().phase === 'quiet' && Math.abs(st0().speakAtMs - (T0 + 3 * DAY)) < 1 && Math.abs(st0().warnAtMs - (T0 + 6 * DAY)) < 1);
OW.noteSent(d, 'reach', T0 + 3 * DAY);
check('after the first note: reached', OW.status(d, T0 + 4 * DAY, 50).phase === 'reached');
OW.noteSent(d, 'warn', T0 + 6 * DAY);
check('after the warning: warned, one strike', OW.status(d, T0 + 7 * DAY, 50).phase === 'warned' && d.ownerWatch.strikes === 1);
check('the calendar alone never fires', OW.status(d, T0 + 400 * DAY, 50).phase === 'warned' && !Number.isFinite(d.ownerWatch.firedMs));
OW.touch(d, T0 + 40 * DAY);
check('after the warning a lapse counts even with the app in use, and it ends the job', OW.noteLapse(d, dec, T0 + 40 * DAY + HOUR) === 'fired' && OW.status(d, T0 + 41 * DAY, 50).phase === 'fire');
check('a lapse before the warning was sent is not "after" it', (() => { const x = {}; OW.noteLapse(x, dec, T0); OW.noteSent(x, 'warn', T0 + 6 * DAY); return OW.noteLapse(x, dec, T0 + 5 * DAY) === true && !Number.isFinite(x.ownerWatch.firedMs); })());
check('answering after the warning clears it (the strike stays)', (() => { const x = {}; OW.noteLapse(x, dec, T0); OW.noteSent(x, 'warn', T0 + 6 * DAY); OW.noteAnswer(x, dec, T0 + 7 * DAY); return x.ownerWatch.warnedMs === null && x.ownerWatch.strikes === 1 && OW.status(x, T0 + 8 * DAY, 50).phase === 'none'; })());
// strikes fade
check('a real month with the clock off forgives a strike when the next one starts', (() => {
  const x = {}; OW.noteLapse(x, dec, T0); OW.noteSent(x, 'warn', T0 + 6 * DAY); OW.noteSent(x, 'warn', T0 + 7 * DAY); OW.noteAnswer(x, dec, T0 + 8 * DAY);
  const a = JSON.parse(JSON.stringify(x)); OW.noteLapse(a, dec, T0 + 8 * DAY + 29 * DAY);          // under a month: both stay
  const b = JSON.parse(JSON.stringify(x)); OW.noteLapse(b, dec, T0 + 8 * DAY + 31 * DAY);          // one month: one fades
  const c = JSON.parse(JSON.stringify(x)); OW.noteLapse(c, dec, T0 + 8 * DAY + 61 * DAY);          // two: none left
  return a.ownerWatch.strikes === 2 && b.ownerWatch.strikes === 1 && c.ownerWatch.strikes === 0;
})());

// the words
check('the list in words', itemsText([{ from: 'Hartmann', subject: 'A' }]) === 'Hartmann\'s "A"' && itemsText([{ from: 'H', subject: 'A' }, { from: 'K, Scouting Director', subject: 'B' }, { from: 'G', subject: 'C' }]) === 'H\'s "A", K\'s "B" and G\'s "C"');

// ── in the game: a GM who is away ──
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(4340);
clock.set(Date.UTC(2026, 10, 16, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'hardcore' });
const first = S().schedule.find(g => !g.isSpring).gameTime;
const seen = [];   // what the owner wrote, as it landed (the inbox lets a read notice go)
CE.onRelease((st, cards) => { for (const c of cards) if (c._promiseKind === 'owner_reach' || c._promiseKind === 'owner_warn' || c._promiseKind === 'owner_fire') seen.push(c); });
const notes = (kind) => seen.filter(c => c._promiseKind === kind);
// the app is never touched; nobody answers: decisions lapse, the clock starts, the notes come
await liveUntil(first + 2 * DAY);
const w = S().ownerWatch;
check('days away: the clock is running', !!w && Number.isFinite(w.sinceMs) && w.lapses > 0, JSON.stringify(w));
check('both notes came when they were due (queued once each)', notes('owner_reach').length + notes('owner_warn').length >= 2 && S().ownerWatch.reachQueued && S().ownerWatch.warnQueued);
await liveUntil(clock.get() + 10 * DAY);
const w2 = S().ownerWatch, reach = notes('owner_reach')[0], warn = notes('owner_warn')[0];
check('the owner wrote (reaching out)', !!reach && Number.isFinite(w2.reachedMs));
check('...and sent the formal warning (a strike)', !!warn && Number.isFinite(w2.warnedMs) && w2.strikes === 1, JSON.stringify(w2));
check('the first note came before the warning, after the start', reach && warn && reach.deliverAtMs >= w2.sinceMs && reach.deliverAtMs < warn.deliverAtMs);
const wait = OW.waits(patience(S()), 0);
check('...at the owner\'s days', reach && Math.abs(reach.deliverAtMs - (w2.sinceMs + wait.speak * DAY)) < 2 * HOUR || (reach && reach.deliverAtMs >= w2.sinceMs + 1.9 * DAY), `${reach && (reach.deliverAtMs - w2.sinceMs) / DAY}`);
check('the next lapse after the warning ended the job', Number.isFinite(w2.firedMs) && w2.firedMs >= w2.warnedMs, JSON.stringify(w2));
// r436 §122.335 the dismissal: the owner's last word lands when the job ends, and the screen's summary is ready
const fireNote = notes('owner_fire')[0];
check('the owner\'s dismissal landed at the moment the job ended', !!fireNote && Math.abs(fireNote.deliverAtMs - w2.firedMs) < HOUR, JSON.stringify(fireNote && { at: fireNote.deliverAtMs, fired: w2.firedMs }));
check('...a notice from the owner, no decision, no weekday or gendered word', fireNote && fireNote.sender === S().userTeam.ownerName && !fireNote.noLabel && !OW.isGmDecision(fireNote) && !/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|he|she|his|her)\b/i.test(fireNote.body), fireNote?.body);
check('...and it says the job is over', fireNote && /(over|no longer|dismissal|out)/i.test(fireNote.body + ' ' + fireNote.subject), fireNote?.body);
console.log(`      fire: "${fireNote?.subject}" — ${fireNote?.body}`);
const tn = tenureOf(S());
check('the tenure overview adds up (seasons, record)', tn.wins === tn.seasons.reduce((n, h) => n + h.wins, 0) + (tn.current?.wins || 0) && tn.titles <= tn.playoffs, JSON.stringify(tn));
// r437 §122.336 optional scouting news is no neglect
{
  const ln = { cardId: 'ln_signed', sender: 'Scouting Desk', _leagueNews: true, _gmReason: 'deal', yesLabel: 'Ask', noLabel: 'Noted', autoResolve: 'roster', _raw: { onYes: 'lt_ask_player' } };
  const sn = { ...ln, cardId: 'star_x', _leagueNews: false, _starNews: true };
  const x = {};
  check('league news and starred news never count as neglect', OW.noteLapse(x, ln, T0 + 40 * DAY) === false && OW.noteLapse(x, sn, T0 + 40 * DAY) === false && !x.ownerWatch?.sinceMs);
  const y = { ownerWatch: { sinceMs: T0, lapses: 1, lapsed: [{ from: 'Scouting Desk', subject: 'x', atMs: T0 }], lastActiveMs: T0, strikes: 0, warnedMs: null, firedMs: null, reachedMs: null } };
  OW.touch(y, T0 + DAY);
  check('a save with only scouting lapses on the clock: it stops', y.ownerWatch.sinceMs == null && y.ownerWatch.lapsed.length === 0);
  const z = { ownerWatch: { sinceMs: T0, lapses: 2, lapsed: [{ from: 'Scouting Desk', subject: 'x', atMs: T0 }, { from: 'Hartmann', subject: 'y', atMs: T0 }], lastActiveMs: T0, strikes: 0, warnedMs: null, firedMs: null, reachedMs: null } };
  OW.touch(z, T0 + DAY);
  check('...with another lapse on it, the clock runs on without the scouting one', Number.isFinite(z.ownerWatch.sinceMs) && z.ownerWatch.lapsed.length === 1);
}
// what they say
const all = [reach, warn].filter(Boolean);
check('both are notices from the owner', all.every(c => c.sender === S().userTeam.ownerName && c.tag === 'OWNERSHIP' && !c.noLabel));
check('neither is a decision (so neither can lapse into neglect)', all.every(c => !OW.isGmDecision(c)));
check('the warning says what one more missed decision means', warn && /(one more|next decision|miss one more)/i.test(warn.body) && /out|finished|last/i.test(warn.body), warn?.body);
check('they name what went unanswered', all.every(c => /'s "/.test(c.body)), all.map(c => c.body).join(' | '));
const BAD = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\bhe\b|\bshe\b|\bhis\b|\bher\b/i;
check('no weekday names, no gendered words', all.every(c => !BAD.test(c.body) && !BAD.test(c.subject)), all.map(c => c.body).join(' | '));
check('the owner never names himself', all.every(c => !c.body.includes(S().userTeam.ownerName)));
console.log(`      reach: "${reach?.subject}" — ${reach?.body}\n      warn:  "${warn?.subject}" — ${warn?.body}`);

// answering clears it
const open = () => (S().inbox || []).filter(c => !c.resolved && OW.isGmDecision(c));
let target = open()[0];
if (!target) { await liveUntil(clock.get() + 2 * DAY); target = open()[0]; }
if (target) {
  const ans = target.noLabel ? 'no' : 'yes';
  CE.resolve(target.instanceId, ans, target._needsPick && target._choices?.[0] ? { pick: target._choices[0].key } : {});
  const done = S().inbox.find(c => c.instanceId === target.instanceId)?.resolved;
  check('answering an open decision clears the clock (the strike stays)', !done || (S().ownerWatch.sinceMs == null && S().ownerWatch.lapses === 0 && S().ownerWatch.strikes >= 1), JSON.stringify(S().ownerWatch));
} else check('(an open decision was there to answer)', false, 'none open');

// the second cycle: a shorter leash, and its own words
{
  const before = S().ownerWatch.strikes;
  SM.mutate(s => { s.ownerWatch.lastActiveMs = 0; s.ownerWatch.firedMs = null; });   // (a fired GM's save ends, step 4; the test carries on)
  await liveUntil(clock.get() + 12 * DAY);
  const w3 = S().ownerWatch, r2 = notes('owner_reach').at(-1), n2 = notes('owner_warn').at(-1);
  check('a second cycle: the owner writes again, and the warning is another strike', notes('owner_reach').length >= 2 && notes('owner_warn').length >= 2 && w3.strikes === before + 1, `${notes('owner_reach').length}/${notes('owner_warn').length} strikes ${w3.strikes}`);
  check('its words are not the first cycle\'s', r2 && reach && r2.subject !== reach.subject && r2.body !== reach.body, `${r2?.subject} / ${reach?.subject}`);
  check('it says they\'ve been here before', r2 && /(before|already|more than once|again)/i.test(r2.body), r2?.body);
  console.log(`      reach#2: "${r2?.subject}" — ${r2?.body}\n      warn#2:  "${n2?.subject}" — ${n2?.body}`);
}

// the app in use: a touch right before a lapse keeps the clock off
{
  SM.mutate(s => { s.ownerWatch = { sinceMs: null, lapses: 0, lapsed: [], lastActiveMs: null, strikes: 0, cleanSinceMs: null, reachedMs: null, warnedMs: null, firedMs: null }; });
  const t = clock.get();
  SM.mutate(s => OW.touch(s, t));
  SM.mutate(s => { OW.noteLapse(s, { ...dec, instanceId: 'probe' }, t + HOUR); });
  check('a lapse an hour after the app was in use does not start it', S().ownerWatch.sinceMs == null);
  SM.mutate(s => { OW.noteLapse(s, { ...dec, instanceId: 'probe' }, t + OWNER_WATCH.idleMs + HOUR); });
  check('and one half a day later does', Number.isFinite(S().ownerWatch.sinceMs));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
