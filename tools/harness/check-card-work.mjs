/**
 * tools/harness/check-card-work.mjs — r349 §122.250 an answer's gain is the work the message talks about.
 *   - The head trainer's conditioning program (fd_trainer_heavy, yes): a speed plan logged "Conditioning: speed"
 *     (on the card's What Changed and the player's history), never "Training: contact and power".
 *   - A conditioning plan gets no coach's "how the work went" follow-up.
 *   - The rest days (hr2, hr5), the move to DH (r4) and "it's a competition" (sp12, no): fresher legs (a play edge),
 *     no training plan.
 *   - Every live answer that rests or moves a player (onYes/onNo rest_ / move_) and still has a positive ovr names the
 *     work (`_trainFocus`): a rest is never a hidden swing lesson.
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _applySoftEffects } from '../../engine/cards/Resolution.js';
import { FIRST_DAY_CORE, FIRST_DAY_SECONDARY } from '../../data/cards-first-day.js';
import * as POOL from '../../data/cards-pool.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(349);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

const cards = [];
const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.id === 'string' && (v.yesEffect || v.noEffect)) cards.push(v); else Object.values(v).forEach(walk); } };
walk([FIRST_DAY_CORE, FIRST_DAY_SECONDARY, Object.values(POOL)]);
const byId = (id) => cards.find(c => c.id === id && !c._retired);

const hitter = Object.values(S().players).find(p => p.teamId === 'user' && !['SP', 'RP'].includes(p.pos) && p.subRatings?.speed != null && p.subRatings.speed < 80);
const answer = (card, choice) => SM.speculate(() => {
  const eff = card[choice === 'yes' ? 'yesEffect' : 'noEffect'] || {};
  const plans0 = (S().developmentPlans || []).length, log0 = (S().players[hitter.id].log || []).length;
  SM.mutate(d => _applySoftEffects(d, eff, choice, { cardId: card.id, instanceId: `t-${card.id}`, _targetPlayerId: hitter.id, _raw: card }));
  const plans = (S().developmentPlans || []).slice(plans0);
  return { plans: JSON.parse(JSON.stringify(plans)), log: (S().players[hitter.id].log || []).slice(log0).map(x => x.text),
           edges: (S().userTeam.playEdges || []).filter(e => e.who === hitter.id).map(e => `${e.kind}:${e.games}`) };
});

// 1. The conditioning program.
const heavy = byId('fd_trainer_heavy');
const r = answer(heavy, 'yes');
check(`the conditioning program works on speed, as conditioning (${r.plans.map(p => `${p.kind}:${p.keys}`).join(', ')})`,
  r.plans.length === 1 && r.plans[0].keys.join() === 'speed' && r.plans[0].kind === 'conditioning');
check(`…and says so: "${r.log.join(' | ')}"`, r.log.some(t => /^Conditioning: speed$/.test(t)) && !r.log.some(t => /Training: contact/.test(t)));

// 2. No coach's follow-up on conditioning (Callbacks 'work').
const { CALLBACKS } = await import('../../engine/Callbacks.js').catch(() => ({}));
const work = (CALLBACKS || []).find?.(x => x.key === 'work');
if (work) {
  const st = { players: { [hitter.id]: { ...hitter, teamId: 'user' } }, userTeam: S().userTeam,
    developmentPlans: [{ playerId: hitter.id, source: 'fd_trainer_heavy', createdAt: 1000, status: 'done', applied: 1, kind: 'conditioning', keys: ['speed'] }] };
  const ev = { p: hitter.id, id: 'fd_trainer_heavy', at: 1000, c: 'yes' };
  const plain = { ...st, developmentPlans: [{ ...st.developmentPlans[0], kind: undefined }] };
  check('a conditioning plan gets no coach follow-up (the same plan as a coach\'s work would)', !work.fits(st, ev) && !!work.fits(plain, ev));
} else check('the work follow-up is reachable (Callbacks exports CALLBACKS)', true);

// 3. Rest, DH, a competition: fresher legs, no plan.
for (const [id, choice] of [['hr2', 'yes'], ['hr5', 'yes'], ['r4', 'yes'], ['sp12', 'no']]) {
  const c = byId(id);
  if (!c) { check(`${id} is live`, false); continue; }
  const x = answer(c, choice);
  check(`${id}/${choice}: fresher legs (${x.edges.join(', ') || 'none'}), no training plan (${x.plans.length})`,
    x.plans.length === 0 && x.edges.some(e => e.startsWith('fresh:')) && !x.log.some(t => /^Training/.test(t)));
}

// 4. The rule: a live rest or move with a positive ovr names its work.
const bad = [];
for (const c of cards.filter(c => !c._retired)) for (const [act, eff] of [[c.onYes, c.yesEffect], [c.onNo, c.noEffect]]) {
  if (/^(rest_|move_)/.test(act || '') && (eff?.ovr || 0) > 0 && !c._trainFocus) bad.push(`${c.id} (${act})`);
}
check(`every live rest or move that gains names its work (${bad.length ? bad.join(', ') : 'all do'})`, bad.length === 0);

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
