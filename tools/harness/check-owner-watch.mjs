/**
 * tools/harness/check-owner-watch.mjs
 * DEV/TEST ONLY — r433 §122.332 the owner's neglect clock (step 1 of §122.330): what starts it, what clears it,
 * and that the app being in use keeps it from starting.
 *
 *   node tools/harness/check-owner-watch.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as OW from '../../engine/OwnerWatch.js';
import { OWNER_WATCH } from '../../data/constants.js';
import { patience } from '../../engine/FinanceEngine.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const DAY = 86_400_000, HOUR = 3_600_000;
const S = () => SM.get();

// ── the pure engine ──
const dec = { cardId: 'x', _gmReason: 'roster', yesLabel: 'Yes', noLabel: 'No', decision: true, sender: 'Hal' };
const notice = { cardId: 'n', yesLabel: 'OK', noLabel: null, sender: 'Hal' };
const staffCard = { cardId: 's', yesLabel: 'Do it', noLabel: 'Skip it', sender: 'Manager', _raw: {} };
check('a decision with a GM reason counts', OW.isGmDecision(dec));
check('a notice does not', !OW.isGmDecision(notice));
check('a live message does not', !OW.isGmDecision({ ...dec, _live: true }));
check('a manager call with no GM reason does not', !OW.isGmDecision(staffCard));

const d = {};
const T0 = Date.UTC(2026, 5, 1, 12);
OW.touch(d, T0);
check('a lapse an hour after the app was touched is not neglect', OW.noteLapse(d, dec, T0 + HOUR) === false && !d.ownerWatch.sinceMs);
check('a lapse after the idle time starts the clock', OW.noteLapse(d, dec, T0 + OWNER_WATCH.idleMs + HOUR) === true && d.ownerWatch.sinceMs === T0 + OWNER_WATCH.idleMs + HOUR);
const since = d.ownerWatch.sinceMs;
OW.noteLapse(d, dec, since + DAY);
check('a second lapse keeps the first one\'s start and counts', d.ownerWatch.sinceMs === since && d.ownerWatch.lapses === 2);
check('a notice\'s lapse does nothing', OW.noteLapse(d, notice, since + 2 * DAY) === false && d.ownerWatch.lapses === 2);
check('answering a notice does not clear it', OW.noteAnswer(d, notice) === false && d.ownerWatch.sinceMs === since);
check('answering a decision clears it', OW.noteAnswer(d, dec) === true && d.ownerWatch.sinceMs === null && d.ownerWatch.lapses === 0);
check('touching never moves the last visit back', (OW.touch(d, T0 - DAY), d.ownerWatch.lastActiveMs === T0));
check('a lapse with no visit on record counts (a headless run, a new save)', OW.noteLapse({}, dec, T0) === true);

const sp = OWNER_WATCH.speakDays;
check('the owner\'s days: impatient 2, patient 4, in between linear', OW.speakAfterDays(0) === sp.min && OW.speakAfterDays(100) === sp.max && Math.abs(OW.speakAfterDays(50) - 3) < 1e-9);
const st = { ownerWatch: { sinceMs: T0, lapses: 1 } };
const P = 50;   // → 3 days
check('not running: none', OW.status({}, T0, P).phase === 'none');
check('day 1: quiet', OW.status(st, T0 + DAY, P).phase === 'quiet');
check('day 3: the owner has spoken (warn)', OW.status(st, T0 + 3 * DAY, P).phase === 'warn');
check('day 5.9: still warn', OW.status(st, T0 + 5.9 * DAY, P).phase === 'warn');
check('day 6: fire', OW.status(st, T0 + 6 * DAY, P).phase === 'fire');
check('an impatient owner fires at 2 + 3 days', OW.status(st, T0 + 5 * DAY, 0).phase === 'fire' && OW.status(st, T0 + 4.9 * DAY, 0).phase === 'warn');
check('a patient owner fires at 4 + 3 days', OW.status(st, T0 + 6.9 * DAY, 100).phase === 'warn' && OW.status(st, T0 + 7 * DAY, 100).phase === 'fire');

// ── in the game: a GM who is away, then answers ──
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(4330);
clock.set(Date.UTC(2026, 10, 16, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'hardcore' });
const first = S().schedule.find(g => !g.isSpring).gameTime;
const open = () => (S().inbox || []).filter(c => !c.resolved && OW.isGmDecision(c));
// the app is never touched; nobody answers: decisions lapse
await liveUntil(first + 6 * DAY);
const w = S().ownerWatch;
check('days away: decisions lapsed and the clock is running', !!w && Number.isFinite(w.sinceMs) && w.lapses > 0, JSON.stringify(w));
check('it started at a real moment inside the run', w && w.sinceMs <= clock.get() && w.sinceMs >= first - 20 * DAY);
const phase = OW.status(S(), clock.get(), patience(S())).phase;
console.log(`      (since ${w && new Date(w.sinceMs).toISOString()}, lapses ${w && w.lapses}, now ${new Date(clock.get()).toISOString()}, phase ${phase})`);

// the GM comes back and answers a decision: it clears
let target = open()[0];
if (!target) { await liveUntil(clock.get() + 2 * DAY); target = open()[0]; }
if (target) {
  const lapsesBefore = S().ownerWatch.lapses;
  const ans = target.noLabel ? 'no' : 'yes';
  CE.resolve(target.instanceId, ans, target._needsPick && target._choices?.[0] ? { pick: target._choices[0].key } : {});
  const done = S().inbox.find(c => c.instanceId === target.instanceId)?.resolved;
  check('answering an open decision clears the clock', !done || (S().ownerWatch.sinceMs == null && S().ownerWatch.lapses === 0), `${lapsesBefore} → ${JSON.stringify(S().ownerWatch)}`);
} else check('(an open decision was there to answer)', false, 'none open after 8 days');

// the app in use: a touch right before a lapse keeps the clock off
{
  const before = JSON.stringify(S().ownerWatch);
  const t = clock.get();
  SM.mutate(s => OW.touch(s, t));
  const later = { ...dec, instanceId: 'probe' };
  SM.mutate(s => { OW.noteLapse(s, later, t + HOUR); });
  check('a lapse an hour after the app was in use does not start it', S().ownerWatch.sinceMs == null, before + ' → ' + JSON.stringify(S().ownerWatch));
  SM.mutate(s => { OW.noteLapse(s, later, t + OWNER_WATCH.idleMs + HOUR); });
  check('and one half a day later does', Number.isFinite(S().ownerWatch.sinceMs));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
