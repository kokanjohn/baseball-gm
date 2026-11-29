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
import { compose, partsProblems } from '../../engine/MessageParts.js';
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

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
