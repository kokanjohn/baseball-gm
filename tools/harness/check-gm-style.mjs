/**
 * tools/harness/check-gm-style.mjs — r423 §122.321 the GM's style, public or quiet (GMProfile `outgoing`), shown only
 * through messages:
 *   - the answers that say it lean it (`_style`), a lapsed one doesn't; it settles after a few (gmStyleOf);
 *   - the messages that carry it: every marked choice exists and is a decision;
 *   - a settled style picks the versions written for it (MessageParts `gmStyle`); unsettled, none of them;
 *   - the press asks more of an outgoing GM, less of a quiet one;
 *   - each style has its own message from the people who'd notice (pf_outgoing, pf_quiet), only once it's settled;
 *   - nothing shows it: no screen reads it, no message names it.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { decisionLean, profile, gmStyleOf, isDecision } from '../../engine/GMProfile.js';
import { compose } from '../../engine/MessageParts.js';
import { profileWeightForChecks, _profileFits } from '../../engine/cards/Selection.js';
import { PROFILE_POOL } from '../../data/cards-profile.js';
import { readFileSync, readdirSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };

seedRandom(4231);
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

// every definition in the data
const defs = [];
for (const f of readdirSync(new URL('../../data/', import.meta.url)).filter(f => /^cards-.*\.js$/.test(f))) {
  const m = await import(`../../data/${f}`);
  const seen = new Set();
  const walk = (v) => { if (!v || typeof v !== 'object' || seen.has(v)) return; seen.add(v); if (v.id && (v.parts || v.body)) defs.push(v); for (const x of Object.values(v)) walk(x); };
  walk(m);
}
const marked = [...new Map(defs.filter(d => d._style).map(d => [d.id, d])).values()];

console.log('\nThe answers that say it');
const card = (d, extra = {}) => ({ cardId: d.id, yesLabel: [].concat(d.yesLabel)[0], noLabel: [].concat(d.noLabel)[0], tag: d.tag, _raw: d, ...extra });
const room = marked.find(d => d.id === 'mo_take_clubhouse');
check(`${marked.length} choices say it, each a decision`, marked.length >= 20 && marked.every(d => isDecision(card(d))), marked.filter(d => !isDecision(card(d))).map(d => d.id).join(', '));
check('a yes in front of people leans outgoing, a no leans quiet, a lapsed one says nothing',
  decisionLean(card(room), 'yes').outgoing === 1 && decisionLean(card(room), 'no').outgoing === -1 && decisionLean(card(room), 'auto').outgoing === undefined);

const setLog = (choices) => SM.mutate(s => {
  s.gmRecord = { log: choices.map((c, i) => ({ s: s.seasonNum || 1, at: i, id: 'x', c, d: { ...decisionLean(card(room), c) } })), seasons: {} };
  // (and the rest of a GM's answers, which say nothing of it: the style is read over its own answers)
  for (let i = 0; i < 200; i++) s.gmRecord.log.push({ s: s.seasonNum || 1, at: 1000 + i, id: 'y', c: 'yes', d: { handsOn: 0.2 } });
});
setLog(['yes', 'yes', 'yes']);
const three = gmStyleOf(SM.get());
setLog(['yes', 'yes', 'yes', 'yes', 'no']);
const out = gmStyleOf(SM.get()), outProf = profile(SM.get());
setLog(['no', 'no', 'no', 'yes', 'no', 'no']);
const quiet = gmStyleOf(SM.get());
setLog(['yes', 'no', 'yes', 'no', 'yes', 'no']);
const mixed = gmStyleOf(SM.get());
check(`settles after a few answers, among 200 others (3: ${three}; 4 of 5: ${out}, ${outProf.outgoing}; 5 of 6 quiet: ${quiet}; both ways: ${mixed})`,
  three === null && out === 'outgoing' && quiet === 'quiet' && mixed === null);

console.log('\nIt comes through in messages');
const sp9 = defs.find(d => d.id === 'sp9');
const closes = (style) => {
  setLog(style === 'outgoing' ? ['yes', 'yes', 'yes', 'yes', 'yes'] : style === 'quiet' ? ['no', 'no', 'no', 'no', 'no'] : []);
  const seen = new Set();
  for (let i = 0; i < 12; i++) { const c = compose({ ...sp9, id: `sp9_${i}` }, SM.get(), clock.get() + i); seen.add(String(c.body)); }
  return [...seen].join(' | ');
};
const sOut = closes('outgoing'), sQuiet = closes('quiet'), sNone = closes(null);
check('outgoing: the press messages say so ("You\'ve always been good with the press")', /good with the press|count on you/.test(sOut) && !/arm's length|rather skip/.test(sOut));
check('quiet: they say so ("You usually keep the press at arm\'s length")', /arm's length|rather skip/.test(sQuiet) && !/good with the press|count on you/.test(sQuiet));
check('unsettled: neither', !/arm's length|rather skip|good with the press|count on you/.test(sNone));

setLog(['yes', 'yes', 'yes', 'yes', 'yes']);
const wOut = profileWeightForChecks(sp9, SM.get());
setLog(['no', 'no', 'no', 'no', 'no']);
const wQuiet = profileWeightForChecks(sp9, SM.get());
check(`the press asks more of an outgoing GM (×${wOut.toFixed(2)}) than a quiet one (×${wQuiet.toFixed(2)})`, wOut > 1.2 && wQuiet < 0.8);

const pfO = PROFILE_POOL.find(d => d.id === 'pf_outgoing'), pfQ = PROFILE_POOL.find(d => d.id === 'pf_quiet');
const fits = (log) => { setLog(log); const p = profile(SM.get()); return [_profileFits(pfO._profile, p), _profileFits(pfQ._profile, p)]; };
const [oo, oq] = fits(['yes', 'yes', 'yes', 'yes', 'yes']), [qo, qq] = fits(['no', 'no', 'no', 'no', 'no']), [no, nq] = fits(['yes', 'no']);
check('the profile messages: the writers for an outgoing GM, the manager for a quiet one, neither before it settles', oo && !oq && !qo && qq && !no && !nq);

console.log('\nNothing shows it');
const ui = readdirSync(new URL('../../ui/screens/', import.meta.url)).map(f => readFileSync(new URL(`../../ui/screens/${f}`, import.meta.url), 'utf8')).join('\n');
check('no screen reads the style', !/gmStyleOf|\.outgoing\b/.test(ui));
const text = defs.flatMap(d => JSON.stringify([d.parts, d.body, d.subject, d.preview, d.yesLabel, d.noLabel])).join(' ');
check('no message names it ("outgoing", "your style", "your profile")', !/\boutgoing\b|your style|(your|gm.s) profile/i.test(text.replace(/"gmStyle":\s*"(outgoing|quiet)"/g, '')));

console.log(fail ? `\n${fail} FAILED — ${pass} passed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
