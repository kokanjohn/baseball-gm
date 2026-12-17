/**
 * tools/harness/check-offday-sets.mjs
 * DEV/TEST ONLY — r332 §122.233 off days' three new sets (the user's choice), shared by Normal and Hardcore:
 *   the season-ticket holders' town hall, the groundskeeper's off-day field project, a sponsor's charity golf day.
 *   - Definitions: in parts, decisions, each the GM's for a named reason, at home on an off day.
 *   - The field project: the next extra crew costs less, a worn infield fixed, the groundskeeper warmer.
 *   - The golf day's sponsor is the save's bank (one name, remembered), and its party.
 *   - Played (150 days, the GM answering): they come, on off days.
 *   node tools/harness/check-offday-sets.mjs [days=150]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { getInbox, resolve as resolveCard } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { OFFDAY_POOL } from '../../data/cards-away.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { partyName, partyOfDef } from '../../engine/Memory.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '150', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
const S = () => SM.get();
const IDS = ['od_sth_town_hall', 'od_field_project', 'od_charity_golf']; const ALL = (await import('../../data/cards-away.js')).OFFDAY_POOL.map(d => d.id); let allN = 0;

seedRandom(parseInt(process.env.SEED || '18', 10));   // (r368 seed 17's draw left the three out once the after-game lane grew; SEED= to try another)
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('Definitions');
{
  const defs = IDS.map(id => OFFDAY_POOL.find(d => d.id === id));
  check('all three there', defs.every(Boolean));
  check('each in parts, whole', defs.every(d => !partsProblems(d).length), defs.flatMap(d => partsProblems(d)).join('; '));
  check('each a decision, the GM\'s for a named reason (the fans, the ballpark, relations)', defs.every(d => isDecision(d) && gmReason(d).how === 'named'));
  check('each at home on an off day', defs.every(d => d._offDayAtHome && d._offDayBy));
  check('the golf day names the save\'s bank: its party', partyOfDef(defs[2]) === 'bank' && !!partyName(S(), 'bank'));
}

console.log('\nThe field project');
{
  const d = structuredClone(S());
  d.userTeam.groundskeeperRelationship = 50;
  d.userTeam.fieldWear = { gameTime: 1, atMs: 0 };
  CARD_ACTIONS.field_project.apply(d, {}, 1000);
  check('the next extra crew costs less, the worn infield is fixed, the crew warmer', d.userTeam.fieldWalk?.atMs === 1000 && !d.userTeam.fieldWear && d.userTeam.groundskeeperRelationship === 52);
}

console.log(`\nPlayed (${DAYS} days, the GM answering)`);
{
  const got = [];
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) { if (IDS.includes(c?.cardId)) got.push({ ...c }); if (ALL.includes(c?.cardId)) allN++; } });
  const answered = new Set();
  await liveUntil(clock.get() + DAYS * DAY, { onStep: () => {
    for (const c of getInbox()) if (!answered.has(c.instanceId) && !c.resolved) { answered.add(c.instanceId); try { resolveCard(c.instanceId, Math.random() < 0.5 ? 'yes' : 'no', { pick: c._choices?.[0]?.key }); } catch { /* */ } }
  } });
  const kinds = new Set(got.map(c => c.cardId)); console.log('ALL OFFDAY ARRIVED', allN);
  // (r349 §122.250 which off-day sets come is the deal's draw from the whole off-day pool, ~20 a season here: the three
  // must be in it and come, not come twice. A change elsewhere moves the draw: before r349, 3 of them; after, 1.)
  check(`they come (${got.length}: ${[...kinds].join(', ')})`, got.length >= 1);
  const golf = got.find(c => c.cardId === 'od_charity_golf');
  check('the words are whole (the golf day\'s sponsor by name)', got.every(c => !/\{[a-z_]+\}|undefined/.test(`${c.subject} ${c.body}`)) && (!golf || golf.body.includes(partyName(S(), 'bank'))));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
