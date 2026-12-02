/**
 * tools/harness/check-varied-wording.mjs
 * DEV/TEST ONLY — r306 §122.200 Varied wording for the messages written in code, and the staff's tone (§122.199).
 *
 *   - Say: a tone's own versions take over when there are some; otherwise the plain ones. toneOf reads a
 *     relationship as the Compose replies do (68 or more warm, 35 or less cool).
 *   - The words come from each message's own dice (wordsFor): the same key, the same words; and choosing them never
 *     draws from the world's stream (the builders no longer call eventRand for wording).
 *   - MessageParts' `tone` condition: a staff sender's versions in a tone, by the relationship.
 *   (sim-season.js checks the variety over a real season: each converted message in more than one wording.)
 *
 *   node tools/harness/check-varied-wording.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { say, toneOf, staffTone, wordsFor, STAFF_CLOSE } from '../../engine/Say.js';
import { compose, partsProblems, composeText, recordUse, wordRuns, alike, READ_ALIKE } from '../../engine/MessageParts.js';
import { RIVAL_POOL } from '../../data/cards-rivals.js';
import { findSituations, raceWith } from '../../engine/Situations.js';
import { levelWith, worstLine } from '../../engine/Rivals.js';
import { CALLBACKS } from '../../engine/Callbacks.js';
import { ballDate } from '../../engine/BallDate.js';
import { readFileSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };

// ── Say ──
check('toneOf: 68 warm, 35 cool, between neutral, none neutral', toneOf(68) === 'warm' && toneOf(35) === 'cool' && toneOf(50) === 'neutral' && toneOf(undefined) === 'neutral');
const V = ['a', 'b', { tone: 'warm', text: 'W1' }, { tone: 'warm', text: 'W2' }, { tone: 'cool', text: 'C1' }];
const draws = (tone) => new Set(Array.from({ length: 200 }, (_, i) => say(V, tone, () => (i % 10) / 10)));
check('a warm sender: only the warm versions', [...draws('warm')].every(x => /^W/.test(x)) && draws('warm').size === 2);
check('a cool sender: the cool one', [...draws('cool')].every(x => x === 'C1'));
check('neutral: only the plain versions', [...draws('neutral')].every(x => x === 'a' || x === 'b') && draws('neutral').size === 2);
check('a tone with no versions of its own: the plain ones', say(['x', 'y'], 'warm', () => 0.6) === 'y');
check('the staff sign-offs have warm and cool versions (two or more each) and plain ones',
  STAFF_CLOSE.filter(v => v.tone === 'warm').length >= 2 && STAFF_CLOSE.filter(v => v.tone === 'cool').length >= 2 && STAFF_CLOSE.filter(v => typeof v === 'string').length >= 3);

// ── The words' own dice ──
seedRandom(306);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const a = wordsFor(S(), 'k1'), b = wordsFor(S(), 'k1'), c = wordsFor(S(), 'k2');
const seqA = [a(), a(), a()], seqB = [b(), b(), b()], seqC = [c(), c(), c()];
check('the same message: the same words (its key, its dice)', seqA.every((x, i) => x === seqB[i]));
check('another message: other draws', seqA.some((x, i) => x !== seqC[i]));
const src = (f) => readFileSync(new URL(`../../engine/${f}`, import.meta.url), 'utf8');
const la = src('cards/LineupAdvice.js');
check('the lineup messages draw no words from the world\'s stream (no eventRand for wording)', !/eventRand\(\)/.test(la));
check('each converted builder uses its own dice', ['cards/LineupAdvice.js', 'cards/RosterCards.js'].every(f => (src(f).match(/wordsFor\(/g) || []).length >= 3));

// ── Staff tone, and the tone condition in parts ──
const mgr = () => S().userTeam.coachingStaff.manager;
SM.mutate(s => { s.userTeam.coachingStaff.manager.relationship = 80; });
check(`the manager at 80: warm (${staffTone(S(), 'manager')})`, staffTone(S(), 'manager') === 'warm');
SM.mutate(s => { s.userTeam.coachingStaff.manager.relationship = 20; });
check(`…at 20: cool (${staffTone(S(), 'manager')})`, staffTone(S(), 'manager') === 'cool');
SM.mutate(s => { s.userTeam.ticketOfficeRelationship = 75; });
check('the ticket office reads its own relationship', staffTone(S(), 'ticketOffice') === 'warm');
const def = { id: 'tone_test', from: 'staff:manager', sender: '{manager_name} (Manager)', tag: 'CULTURE', type: 'normal',
  parts: { open: ['A plain open one.', 'A plain open two.', 'A plain open three.', { text: 'Warm open one.', when: { tone: 'warm' } }, { text: 'Warm open two.', when: { tone: 'warm' } }],
           ask: ['Ask one.', 'Ask two.', 'Ask three.'], stakes: ['Stakes one.', 'Stakes two.', 'Stakes three.'], close: ['Close one.', 'Close two.', 'Close three.'] },
  subject: ['S1', 'S2'], preview: ['P1', 'P2'], body: '{@open} {@ask} {@stakes} {@close}', yesLabel: 'Y', noLabel: 'N' };
check('a message with tone versions is right in parts', partsProblems(def).length === 0, partsProblems(def).join('; '));
SM.mutate(s => { s.userTeam.coachingStaff.manager.relationship = 80; });
check('a warm manager: the warm opening', /^Warm open/.test(compose(def, S(), clock.get()).body));
SM.mutate(s => { s.userTeam.coachingStaff.manager.relationship = 50; });
check('a neutral manager: a plain opening', /^A plain open/.test(compose(def, S(), clock.get()).body));

// ── r307 §122.201 one message per rival series: a club we have history with gets the history's message (with the race) ──
{
  const div = S().userTeam.divisionId === 'B' ? 'divB' : 'divA';
  const clubs = (S().standings?.[div] || []).filter(t => t.id !== 'user');
  const hist = S().leagueTeams.find(t => levelWith(S(), t.id, clock.get()) !== 'neutral' && worstLine(S(), t.id, clock.get()) && clubs.some(c => c.id === t.id));
  const plain = S().leagueTeams.find(t => levelWith(S(), t.id, clock.get()) === 'neutral' && clubs.some(c => c.id === t.id));
  const regBefore = (k) => S().schedule.slice(0, k).filter(g => !g.isSpring && !g.isPlayoff).length;
  const openerVs = (id) => S().schedule.findIndex((g, k) => g.opponentId === id && !g.isSpring && !g.isPlayoff && !(k > 0 && S().schedule[k - 1].opponentId === id) && regBefore(k) >= 20);   // (situations wait for 15 games)
  const tryClub = (t) => {
    if (!t) return null;
    const i = openerVs(t.id); if (i < 0) return null;
    // the club right beside us in the standings, and the series next
    SM.mutate(s => {
      s.phase = 'REGULAR_SEASON'; s.currentGameIndex = i; s.situations = {};
      s.schedule.forEach((g, k) => { g._committed = k < i; });   // (the games before it played: situations wait for a few)
      const rec = (id) => (id === 'user' || id === t.id ? [30, 20] : [10, 40]);
      for (const r of s.standings[div]) [r.wins, r.losses] = rec(r.id);
      for (const x of s.leagueTeams) [x.wins, x.losses] = rec(x.id);
      [s.userTeam.wins, s.userTeam.losses] = rec('user');
    });
    return findSituations(S(), S().schedule[i].gameTime - 20 * 3_600_000).filter(x => x.kind === 'rival');
  };
  const h = tryClub(hist), hRace = hist && raceWith(S(), hist.id);
  const n = tryClub(plain);
  check(`a close race with a club we have history with: no standings message (${hist?.name}: ${h?.length ?? 'n/a'})`, !hist || (h && h.length === 0));
  check(`…with a club we don't: the standings message (${plain?.name}: ${n?.length ?? 'n/a'})`, !plain || (n && n.length === 1));
  check('…the race reads for the history message (raceWith: the closest, near)', !hist || (hRace?.closest && hRace?.near));
}

// ── r307 the callbacks' months are the baseball calendar's ──
{
  const flight = CALLBACKS.find(c => c.key === 'flight');
  const p = S().userTeam.rosterIds.map(id => S().players[id]).find(Boolean);
  const at = clock.get() - 30 * 86_400_000;
  const card = flight.build(S(), { id: 'od1', p: p.id, at, c: 'yes', s: 1 }, {});
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][ballDate(S(), at).getMonth()];
  check(`a callback names the baseball calendar's month (${month})`, card.body.includes(month), card.body);
}

// r317 §122.212 the most frequent code-written messages go through the season's memory (composeText): ten sends in a
// row, each recorded as Entry does, and none reads alike an earlier one; the memory is keyed by the set's own id
{
  const spec = (n) => ({ id: 'check_vw', from: 'staff:manager', body: '{@a} {@b}', subject: ['One', 'Two', 'Three', 'Four'],
    parts: { a: [`Player ${n} needs a day off after a long run of games.`, `We should rest player ${n} before the legs go.`, `It's time to give player ${n} a breather.`, `Player ${n} has carried a heavy load lately.`, `I'd sit player ${n} for one game soon.`],
             b: ['The bench can cover it without trouble.', 'Anyone on the bench can step in for a game.', 'We have the depth to handle it.', 'The others will pick it up.', 'It costs us very little.'] } });
  const outs = [];
  for (let i = 0; i < 10; i++) {
    const w = composeText(SM.get(), clock.get(), spec('Kim'));
    outs.push(w);
    SM.mutate(d => recordUse(d, { cardId: 'not_the_key', ...w }));
  }
  const runs = outs.map(w => wordRuns(`${w.subject} ${w.body}`));
  let worst = 0;
  for (let i = 1; i < runs.length; i++) for (let j = 0; j < i; j++) worst = Math.max(worst, alike(runs[i], runs[j]));
  check(`composeText: ten sends, none reading alike an earlier one (the most alike ${Math.round(worst * 100)}%), remembered under the set's id`,
    worst < READ_ALIKE && SM.get().partsUsed?.check_vw?.n === 10 && !SM.get().partsUsed?.not_the_key && outs.every(w => w._partsId === 'check_vw'));
  const riv = RIVAL_POOL.find(d => d.id === 'riv_series');
  check('a later series with a rival this season says how this season has gone, not the history again (riv_series `again`)',
    !!riv._angles?.again && JSON.stringify(riv._angles.again.parts).includes('{season_line') && !JSON.stringify(riv._angles.again.parts).includes('{history_line'));
}

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
