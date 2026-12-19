/**
 * tools/harness/check-deadlines.mjs — r421–r422 §122.319–320 a message is never due before it arrives.
 *   - A deadline counted in games counts from arrival (Entry.toInbox): a message made ahead has it moved by the
 *     games played since it was made.
 *   - On a new club, every message planned for the first weeks (the takeover's, the first day's, the other GMs'
 *     hellos) is due after it arrives.
 *   - A takeover message about the first game is due before its first pitch (`_beforeFirstGame`).
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { deadlineMs } from '../../engine/FollowUps.js';
import { toInbox, VIA } from '../../engine/cards/Entry.js';
import { MOMENT_CARDS } from '../../data/cards-moments.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };

console.log('\nCounted from arrival');
{
  const s = { currentGameIndex: 7, inbox: [], seasonNum: 1 };
  const made = { instanceId: 'a', cardId: 'gm_hello_notes', sender: 'x', subject: 'x', body: 'x', yesLabel: 'Y', noLabel: 'N', deliveredAt: 0, expiresAt: 4, expiresAtMs: null };
  const [c] = toInbox(s, [made], () => 1, VIA.RELEASE);
  check(`made at game 0, due at game 4, arriving at game 7: due at game ${c.expiresAt}`, c.expiresAt === 11);
  const [d] = toInbox({ currentGameIndex: 3, inbox: [] }, [{ ...made, instanceId: 'b', deliveredAt: 3, expiresAt: 6 }], () => 1, VIA.RELEASE);
  check('made and arriving at the same game: as it was', d.expiresAt === 6);
  const [e] = toInbox({ currentGameIndex: 9, inbox: [] }, [{ ...made, instanceId: 'c', expiresAtMs: 123 }], () => 1, VIA.RELEASE);
  check('a deadline set as a time: as it was', e.expiresAt === 4 && e.expiresAtMs === 123);
}

console.log('\nA new club: nothing planned arrives past due');
for (const seed of [7, 3, 11]) {
  seedRandom(seed);
  await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
  const st = SM.get(), sched = st.schedule || [];
  const late = [];
  for (const c of st.scheduledCards || []) {
    const idx = sched.filter(g => Number.isFinite(g.gameTime) && g.gameTime < c.deliverAtMs).length;   // games played by then
    const [landed] = toInbox({ currentGameIndex: idx, inbox: [], seasonNum: 1 }, [structuredClone(c)], () => c.deliverAtMs, VIA.RELEASE);   // (as it lands)
    const due = deadlineMs(landed, st);
    if (Number.isFinite(due) && due <= c.deliverAtMs) late.push(`${c.cardId} (arrives ${new Date(c.deliverAtMs).toISOString().slice(5, 16)}, due ${new Date(due).toISOString().slice(5, 16)})`);
  }
  check(`seed ${seed}: ${(st.scheduledCards || []).length} messages planned, each due after it arrives`, late.length === 0, late.join('; '));
}

console.log('\nAbout the first game: due before it');
{
  const ids = (MOMENT_CARDS.takeover || []).filter(c => !c._retired && /before the first game/i.test(JSON.stringify([c.parts, c.body]))).map(c => c.id);
  const missing = ids.filter(id => !MOMENT_CARDS.takeover.find(c => c.id === id)._beforeFirstGame);
  check(`takeover messages that say "before the first game" are due by it (${ids.join(', ')})`, ids.length > 0 && missing.length === 0, missing.join(', '));
}

console.log(fail ? `\n${fail} FAILED — ${pass} passed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
