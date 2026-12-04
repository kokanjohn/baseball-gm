/**
 * tools/harness/check-gm-line.mjs
 * DEV/TEST ONLY — r318 §122.214–215 The line between the GM and the manager, held for every message.
 *   node tools/harness/check-gm-line.mjs [days=170]
 *
 *   - Every live decision in data/cards-*.js is the GM's for a reason (engine/GmLine.js: named with `_gmReason`, or
 *     derived from its money, its roster action or the department it comes from). A decision from the manager or a
 *     coach with none fails: it's asking the GM to do the staff's job.
 *   - A staff decision that talks practice or strategy (the hook, a pitch count, batting practice, drills, a curfew,
 *     the music, a video session…) names its reason itself.
 *   - The code-written decisions too: every one that arrives over the first `days` days of a new club's season (spring
 *     and the season's start; the GM answering them), held to the same rule.
 *   - The strategy is the manager's: no decision sets it (no `set_strategy`), the sim orders our nine by the
 *     manager's pick, and the run and the hook follow the manager's style.
 *   - Retired messages stay out of every pool: the moments and the first day too.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { resolve as resolveCard, getInbox } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { gmReason, isDecision, practiceWords, wordsOf, fromStaff, GM_REASONS, groundsCall } from '../../engine/GmLine.js';
import { strategyOf, managerOrder, recommendOrder, MANAGER_STYLES } from '../../engine/Strategy.js';
import * as Managers from '../../engine/ManagerEngine.js';
import { MOMENT_CARDS } from '../../data/cards-moments.js';
import { COMPOSE_TOPICS } from '../../engine/ComposeReplies.js';
import { liveUntil } from './drive.mjs';
import { readdirSync } from 'node:fs';

const DAYS = parseInt(process.argv[2] || '170', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;

// ── Every message definition ──
const defs = [];
{
  const root = new URL('../../data/', import.meta.url), seen = new Set();
  const walk = (x) => {
    if (Array.isArray(x)) return x.forEach(walk);
    if (!x || typeof x !== 'object') return;
    if (x.id && (x.body || x.parts)) {
      if (!seen.has(x)) { seen.add(x); defs.push(x); }
      for (const [k, v] of Object.entries(x)) if (k !== 'parts' && v && typeof v === 'object') walk(v);
      return;
    }
    if (x.card && x.type) return walk(x.card);
    Object.values(x).forEach(walk);
  };
  for (const f of readdirSync(root).filter(f => /^cards-.*\.js$/.test(f))) Object.values(await import(new URL(f, root))).forEach(walk);
}

console.log('The data messages');
{
  const live = defs.filter(d => !d._retired && isDecision(d));
  const none = live.filter(d => !gmReason(d).reason);
  check(`every decision is the GM's for a reason (${live.length} decisions)`, live.length > 200 && none.length === 0,
    none.map(d => `${d.id}: ${gmReason(d).why}`).join('\n        '));
  const unnamed = live.filter(d => fromStaff(d) && practiceWords(wordsOf(d)).length && gmReason(d).how !== 'named');
  check('a staff decision about practice or strategy names its reason', unnamed.length === 0,
    unnamed.map(d => `${d.id}: ${practiceWords(wordsOf(d)).join(', ')}`).join('; '));
  const badName = defs.filter(d => d._gmReason && !GM_REASONS.includes(d._gmReason));
  check('every named reason is one of the line\'s', badName.length === 0, badName.map(d => `${d.id}: ${d._gmReason}`).join(', '));
  const strat = defs.filter(d => !d._retired && [d.onYes, d.onNo].includes('set_strategy'));
  check('no message sets the strategy', strat.length === 0, strat.map(d => d.id).join(', '));
  // r328 §122.228 the groundskeeper's line: the crew's own calls are reported, not asked
  const crew = live.filter(d => groundsCall(d).length);
  check('no decision asks the GM to make the grounds crew\'s own call (batting practice in the rain, a drag of the infield)', crew.length === 0,
    crew.map(d => `${d.id}: ${groundsCall(d).join(', ')}`).join('; '));
  check('ig_grounds_crew (the drag) is retired: the crew\'s call, in the next field report', defs.some(d => d.id === 'ig_grounds_crew' && d._retired));
  const gone = ['rd7', 'bg2', 'bg10', 'coach_bench_mediator', 'x4', 'sp14', 'mo_camp_win_hangover', 'mo_spo_starter_pitch_count'];
  const still = gone.filter(id => defs.some(d => d.id === id && !d._retired));
  check('the messages over the line with no GM angle are retired', still.length === 0, still.join(', '));
  const momentIds = Object.values(MOMENT_CARDS).flat().filter(Boolean).map(c => c.id);
  check('the retired moments are still on file (for reference), marked', ['mo_camp_win_hangover', 'mo_spo_starter_pitch_count'].every(id => momentIds.includes(id)
    && Object.values(MOMENT_CARDS).flat().find(c => c?.id === id)._retired));
}

console.log('\nThe manager\'s strategy');
seedRandom(31);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
{
  const st = structuredClone(S()), u = st.userTeam, m = u.coachingStaff.manager;
  for (const [k, s] of Object.entries(MANAGER_STYLES)) {
    m.style = k;
    const g = strategyOf(u);
    check(`a ${s.label} manager: the club plays ${s.part} ${s.setting}, the other part normal`, g[s.part] === s.setting && g[s.part === 'run' ? 'hook' : 'run'] === 'normal');
  }
  u.strategy = { order: 'classic', run: 'more', hook: 'quick' }; m.style = 'station';
  check('a stored strategy the GM set before r318 doesn\'t count: the manager\'s style does', strategyOf(u).run === 'less' && strategyOf(u).hook === 'normal');
  const nine = u.lineupSlots.map(x => st.players[x.playerId]).filter(Boolean);
  check('the order: the manager\'s pick for the nine', managerOrder(u, nine) === recommendOrder(nine, strategyOf(u).order));
  check('the late, close edge has no overrule (none to halve)', typeof Managers.overruled === 'undefined' && typeof Managers.afterGame === 'undefined');
  check('Compose still has the manager\'s and bench coach\'s words on it', ['mgr_lineup', 'mgr_hook', 'bc_tactics'].every(t => COMPOSE_TOPICS.includes(t)));
}

console.log(`\nThe code-written decisions (${DAYS} days, the GM answering)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const answered = new Set();
  const gmActs = () => {
    for (let guard = 0; guard < 60; guard++) {
      const c = getInbox().find(x => !answered.has(x.instanceId) && !x.resolved && !(x._seed && x._tradeOffer));
      if (!c) break;
      answered.add(c.instanceId);
      const r = Math.random();
      const pick = c._choices?.length ? c._choices[Math.floor(r * c._choices.length)].key : null;
      resolveCard(c.instanceId, r < 0.5 ? 'yes' : 'no', { pick });
    }
  };
  const start = clock.get();
  await liveUntil(start + DAYS * DAY, { onStep: gmActs });
  const dataIds = new Set(defs.map(d => d.id));
  const coded = [...got.values()].filter(c => !dataIds.has(c.cardId) && !c.isCompose && isDecision(c));
  const none = coded.filter(c => !gmReason(c).reason);
  const kinds = new Set(coded.map(c => String(c.cardId).replace(/[:#].*$/, '')));
  check(`every code-written decision is the GM's for a reason (${coded.length} of ${kinds.size} kinds)`, coded.length > 20 && none.length === 0,
    [...new Map(none.map(c => [c.cardId, `${c.cardId} (${c.sender}): ${gmReason(c).why}`])).values()].join('\n        '));
  const talk = coded.filter(c => fromStaff(c) && practiceWords(wordsOf(c)).length && gmReason(c).how !== 'named');
  check('…and a staff one about practice or strategy names its reason', talk.length === 0,
    [...new Set(talk.map(c => `${c.cardId}: ${practiceWords(wordsOf(c)).join(', ')}`))].join('; '));
  const crewCoded = coded.filter(c => groundsCall(c).length);
  check('…and none of them asks the GM to make the grounds crew\'s own call', crewCoded.length === 0,
    [...new Set(crewCoded.map(c => `${c.cardId || c._wxDecision}: ${groundsCall(c).join(', ')}`))].join('; '));
  const bp = coded.filter(c => c._wxDecision === 'bp');
  check('batting practice in the rain is never the GM\'s decision (r328)', bp.length === 0, `${bp.length} sent`);
  check(`the club kept the manager\'s order (${S().userTeam.strategy?.order})`, ['classic', 'onbase', 'best'].includes(S().userTeam.strategy?.order || 'classic'));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
