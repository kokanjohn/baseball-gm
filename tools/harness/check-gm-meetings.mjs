/**
 * check-gm-meetings.mjs — r338 §122.239 a spring hello from another GM delivers what it promises (the user's audit,
 * Dec 5):
 *   - the lunch about our manager: the result is what we learned at the table (the manager's real style, order and
 *     handling of a clubhouse);
 *   - the dinner on the league: the result is a real read (the clubs with the biggest holes, as they stand);
 *   - shared notes: our scouts' read on other clubs' players is sharper this season (not on free agents);
 *   - "the first call" on their veterans, and pitching for a bat: that club makes a real offer weeks later;
 *   - no line promises pictures, and no reply promises "you'll hear it from me first".
 *
 *   TZ=America/New_York node tools/harness/check-gm-meetings.mjs
 */
import { seedRandom } from './shims.js';            // MUST be first (installs globals)
import { readFileSync } from 'node:fs';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _gmHelloDef } from '../../engine/cards/Compose.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { GM_HELLOS, LATER_HELLOS, NEW_GM_HELLOS } from '../../data/cards-first-day.js';
import { notesBonus, notesCover, GM_PROMISE, SHARED_NOTES, managerRead, leagueRead } from '../../engine/GmMeetings.js';
import { scoutEye } from '../../engine/CoachEngine.js';
import { readError } from '../../engine/TradeAdvice.js';
import { dropPlayer } from '../../engine/TransactionEngine.js';
import { deliverPromisedTalks } from '../../engine/cards/PromisedTalks.js';
import { MANAGER_STYLES } from '../../engine/Strategy.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
const ALL = [...GM_HELLOS, ...LATER_HELLOS, ...NEW_GM_HELLOS];
const def = (id) => ALL.find(d => d.id === id);
const gendered = /\b(he|she|him|her|his|hers|himself|herself)\b/i;

seedRandom(21);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
const st0 = SM.get();
const club = st0.leagueTeams[0], club2 = st0.leagueTeams[1];
const now = Date.now();
const card = (d, t) => { const inst = _createInstance(_gmHelloDef(SM.get(), t, d), {}, SM.get()); return { ...inst, _gmTeamId: t.id }; };
const yes = (c, at = now) => SM.mutate(d => { CARD_ACTIONS.gm_rapport_yes.apply(d, c, at); });

console.log('The lunch');
{
  const m = st0.userTeam.coachingStaff.manager;
  const c = card(def('gm_hello_manager'), club);
  const msg = [].concat(c.yesMsg)[0] || '';
  const style = MANAGER_STYLES[m.style];
  check(`the result is the lunch: ${m.name}, their style (${style?.label}), the order and the clubhouse`, msg.includes(m.name) && msg.length > 120 && !/\{|undefined|good stories first/.test(msg), msg);
  check('…in gender-neutral words, every version', [1, 2, 3, 4, 5, 6].every(k => !gendered.test(managerRead(st0, () => (k * 0.161) % 1) || '')));
  console.log(`        “${msg}”`);
}

console.log('The dinner');
{
  const c = card(def('gm_hello_dinner'), club);
  const msg = [].concat(c.yesMsg)[0] || '';
  const others = st0.leagueTeams.filter(t => t.id !== club.id).map(t => t.name);
  check('the result is a read on the league: clubs by name, what they need, and the rules', others.some(n => msg.includes(n)) && /need/.test(msg) && /deadline/.test(msg) && !/bullpen came up|\{|undefined/.test(msg), msg);
  check('…never about the host\'s own club', !leagueRead(st0, () => 0.3, club.id).includes(`${club.name} need`));
  console.log(`        “${msg}”`);
}

console.log('Shared notes');
{
  const staff = SM.get().userTeam.coachingStaff;
  const before = notesBonus(SM.get());
  for (const id of ['gm_hello_notes', 'gm_later_notes', 'gm_new_scouts']) check(`${id}: a yes shares notes`, def(id)?._gmPromise === 'notes');
  yes(card(def('gm_hello_notes'), club));
  const after = notesBonus(SM.get());
  check(`one club's notes: the read sharper by ${SHARED_NOTES.bonus * 100}% this season (${before} → ${after})`, before === 0 && after === SHARED_NOTES.bonus);
  yes(card(def('gm_later_notes'), club2)); yes(card(def('gm_new_scouts'), SM.get().leagueTeams[2]));
  check(`several: at most ${SHARED_NOTES.max * 100}%`, notesBonus(SM.get()) === SHARED_NOTES.max);
  check('the director\'s read in trade talks has less error', readError(staff, notesBonus(SM.get())) < readError(staff, 0));
  const other = SM.get().players[club.rosterIds[0]], fa = { teamId: null, group: 'freeAgent' };
  check('it covers other clubs\' players, not free agents or ours', notesCover(other) && !notesCover(fa) && !notesCover({ teamId: 'user', group: 'lineup' })
        && scoutEye(staff, other, notesBonus(SM.get())) > scoutEye(staff, other, 0));
  SM.mutate(s => { s.seasonNum = (s.seasonNum || 1) + 1; });
  check('a season later, the notes are old', notesBonus(SM.get()) === 0);
  SM.mutate(s => { s.seasonNum -= 1; });
}

console.log('The promised calls');
{
  check('"the first call" and "pitching for a bat" keep their promise', def('gm_hello_heads_up')?._gmPromise === 'veterans' && def('gm_later_needs')?._gmPromise === 'pitching');
  yes(card(def('gm_hello_heads_up'), club));
  const pr = (SM.get().gmPromises || []).find(x => x.teamId === club.id && x.kind === 'veterans');
  const [lo, hi] = GM_PROMISE.veterans.days;
  check(`the call is set ${lo}–${hi} days out`, !!pr && pr.dueAt >= now + lo * DAY - 1 && pr.dueAt <= now + hi * DAY + 1, JSON.stringify(pr));
  check('not before its day', deliverPromisedTalks(pr.dueAt - DAY).length === 0);
  // its day: an offer from that club (or, if nothing fits today, it keeps trying)
  let got = [];
  for (let d = 0; d <= GM_PROMISE.veterans.tryDays && !got.length; d++) got = deliverPromisedTalks(pr.dueAt + d * DAY);
  const offer = got[0];
  check(`on its day, ${club.name} make a real offer (${offer?.subject})`, !!offer && offer._proposingTeamId === club.id && !!offer._tradeOffer && /first call/i.test(offer.body || ''), offer?.body);
  check('…and the promise is kept once', !(SM.get().gmPromises || []).some(x => x.teamId === club.id && x.kind === 'veterans'));
  if (offer) console.log(`        “${offer.body.slice(0, 220)}…”`);
  // r429 §122.327 a club can only offer us several players for one when we have the spots: nobody is dropped for us
  SM.mutate(s => { const spare = (s.userTeam.rosterIds || []).map(id => s.players[id]).filter(p => p && !['SP', 'RP'].includes(p.pos)).slice(-2); spare.forEach(p => dropPlayer(s, p.id, 'user', Date.now())); });
  yes(card(def('gm_later_needs'), club2));
  const pr2 = (SM.get().gmPromises || []).find(x => x.teamId === club2.id && x.kind === 'pitching');
  let got2 = [];
  for (let d = 0; d <= GM_PROMISE.pitching.tryDays && !got2.length; d++) got2 = deliverPromisedTalks(pr2.dueAt + d * DAY);
  const o2 = got2[0];
  const ours = (o2?._tradeOffer?.outgoingIds || []).map(id => SM.get().players[id]);
  check(`pitching: ${club2.name} call for one of our pitchers (${o2?.subject})`, !!o2 && ours.some(p => p?.pos === 'SP' || p?.pos === 'RP'), o2?.body);
  // one that never fits lets go when its time runs out
  SM.mutate(s => { s.gmPromises = [{ teamId: 'nobody', kind: 'veterans', season: s.seasonNum || 1, dueAt: now, until: now + DAY }]; });
  deliverPromisedTalks(now + 2 * DAY);
  check('a promise whose time ran out is let go', !(SM.get().gmPromises || []).length);
}

console.log('No promise left hanging');
{
  const src = ['../../data/cards-away.js', '../../data/cards-around.js', '../../engine/ComposeReplies.js', '../../data/cards-pool.js', '../../data/cards-first-day.js']
    .map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  check('no "we\'ll send pictures", "pictures to follow", "you\'ll hear it from me first" or "will report back"',
        !/send pictures|Pictures to follow|you'll hear it from me first|will report back|good stories first|bullpen came up/i.test(src));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
