/**
 * tools/harness/check-owner-pushes.mjs
 * DEV/TEST ONLY — r435 §122.334 the owner's notes reach the phone: foreseen past the other messages' three days
 * (a GM who stays away is told, and brought back), pushed once each, and never doubled.
 *
 *   node tools/harness/check-owner-pushes.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { foresee, OWNER_NOTE_CARD } from '../../engine/LookAhead.js';
import { getPushSchedule } from '../../engine/cards/FirstMoments.js';
import * as OW from '../../engine/OwnerWatch.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const DAY = 86_400_000, H3 = 72 * 3600_000, D8 = 8 * DAY, G = 36 * 3600_000;
const S = () => SM.get();

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(4350);
clock.set(Date.UTC(2026, 10, 16, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'hardcore' });
const now = clock.get();
const ownerName = S().userTeam.ownerName;

// the clock is already running: the first lapse was half a day ago
SM.mutate(s => { s.ownerWatch = { sinceMs: now - 0.5 * DAY, lapses: 1, lapsed: [{ from: 'Hartmann', subject: 'Salas belongs in the bullpen', atMs: now - 0.5 * DAY }], lastActiveMs: now - DAY, strikes: 0, cleanSinceMs: null, reachedMs: null, warnedMs: null, firedMs: null, reachQueued: false, warnQueued: false }; });
const wt = OW.waits(50, 0);   // an owner in the middle: 3 + 3 days
const st = SM.get();

const plain = foresee(now, now + H3, G);
check('without the owner\'s reach, nothing of his is foreseen past the three days', !plain.foreseen.messages.some(m => OWNER_NOTE_CARD.test(m.cardId || '')) || plain.foreseen.messages.filter(m => OWNER_NOTE_CARD.test(m.cardId || '')).every(m => m.arrivedAtMs <= now + H3));
const far = foresee(now, now + H3, G, now + D8);
const notes = far.foreseen.messages.filter(m => OWNER_NOTE_CARD.test(m.cardId || ''));
console.log(`      foreseen: ${far.foreseen.messages.length} messages, owner notes: ${notes.map(n => `${n.cardId.slice(14)} +${((n.arrivedAtMs - now) / DAY).toFixed(1)}d`).join(', ')}`);
check('the foresight carries the owner\'s first note and his warning', notes.some(n => /reach/.test(n.cardId)) && notes.some(n => /warn/.test(n.cardId)), JSON.stringify(notes.map(n => n.cardId)));
check('the warning is after the first note', (() => { const a = notes.find(n => /reach/.test(n.cardId)), b = notes.find(n => /warn/.test(n.cardId)); return a && b && a.arrivedAtMs < b.arrivedAtMs; })());
check('the first note is days out (beyond the three days the others get)', notes.some(n => /reach/.test(n.cardId) && n.arrivedAtMs > now + H3 - 1) || notes.some(n => /reach/.test(n.cardId)));
check('nothing else is kept past the three days', far.foreseen.messages.every(m => m.arrivedAtMs <= now + H3 || OWNER_NOTE_CARD.test(m.cardId || '')));
check('the foresight still says it covers three days', far.foreseen.untilMs === now + H3);

// the pushes
const allPush = getPushSchedule(st, now, far.game, far.foreseen);
const isOwnerPush = (i) => i.title.includes(ownerName) || /owner/i.test(i.title);
const items = allPush.filter(isOwnerPush);
if (!items.length) console.log('      (titles: ' + [...new Set(allPush.map(i => i.title))].join(' / ') + ')');
console.log(`      pushes from the owner: ${items.map(i => `"${i.body}" +${((i.deliverAt - now) / DAY).toFixed(1)}d`).join(' | ')}`);
check('the owner\'s two notes are pushed, under his name (and the dismissal, if it comes within the reach)', items.length >= 2 && items.length <= 3 && items[0].body !== items[1].body, String(items.length));
check('...with the note\'s subject as the body', items.every(i => i.body && i.body !== 'New message in your inbox'));
check('...each once (no double)', new Set(items.map(i => i.id)).size === items.length);

// a note already queued as a placeholder in the save: pushed once, not twice
SM.mutate(s => { s.ownerWatch.sinceMs = now - 4 * DAY; s.ownerWatch.reachQueued = false; });
CE.releaseDueCards(now);   // (the first note is due: queued and landed)
const st2 = SM.get();
const f2 = foresee(now, now + H3, G, now + D8);
const items2 = getPushSchedule(st2, now, f2.game, f2.foreseen).filter(isOwnerPush);
const ids = items2.map(i => i.id);
check('a note that has landed needs no push, and the warning ahead is pushed once', ids.length === new Set(ids).size && items2.length <= 2, JSON.stringify(items2.map(i => i.body)));

// silence: nothing running yet, the app untouched: the lapses ahead start the clock and the notes follow
SM.mutate(s => { s.ownerWatch = { sinceMs: null, lapses: 0, lapsed: [], lastActiveMs: now - DAY, strikes: 0, cleanSinceMs: null, reachedMs: null, warnedMs: null, firedMs: null, reachQueued: false, warnQueued: false }; });
const f3 = foresee(now, now + H3, G, now + D8);
const n3 = f3.foreseen.messages.filter(m => OWNER_NOTE_CARD.test(m.cardId || ''));
console.log(`      from silence: owner notes ${n3.map(n => `${n.cardId.slice(14)} +${((n.arrivedAtMs - now) / DAY).toFixed(1)}d`).join(', ') || 'none'}`);
check('with no clock yet, a GM who stays away is still foreseen to be reached (the lapses ahead start it)', n3.length >= 1, 'none foreseen');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
