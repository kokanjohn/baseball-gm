/**
 * tools/harness/check-condition-notes.mjs — r352 §122.253 a player left Limited is told (the user's report, Dec 9).
 *   - Each live answer that leaves a player Limited (a negative ovr: a dip for a few games) names its hurt (`_dip`).
 *     Its dip is on the skill the hurt touches. The player card's status says why, and the History logs it.
 *     One note goes out: the Head Trainer's ("we") for the body, the manager's for the mind (he never names
 *     himself). It names the player, the skill and the games, and isn't sent twice.
 *   - The weather delay's fun on the tarp: a leg (speed), and the trainers' note.
 *   - A promise's "step slow" (its own message tells it): speed, no second note.
 *   - What Changed covers a group message's players.
 *   - The rule: every live message whose answer dips a player names its hurt.
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _applySoftEffects } from '../../engine/cards/Resolution.js';
import { tellConditions } from '../../engine/cards/ConditionNotes.js';
import { _applyWeatherAction } from '../../engine/cards/WeatherCards.js';
import { _landPromises } from '../../engine/cards/Promises.js';
import { statusOf } from '../../engine/PlayerStatus.js';
import * as Impact from '../../engine/DecisionImpact.js';
import { FIRST_DAY_CORE, FIRST_DAY_SECONDARY } from '../../data/cards-first-day.js';
import * as POOL from '../../data/cards-pool.js';
import * as MOMENTS from '../../data/cards-moments.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(351);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

const cards = [];
const seen = new Set();
const walk = (v) => { if (!v || typeof v !== 'object' || seen.has(v)) return; seen.add(v);
  if (Array.isArray(v)) return v.forEach(walk);
  if (typeof v.id === 'string' && (v.yesEffect || v.noEffect)) cards.push(v);
  Object.values(v).forEach(walk); };
walk([FIRST_DAY_CORE, FIRST_DAY_SECONDARY, Object.values(POOL), Object.values(MOMENTS)]);
const live = cards.filter(c => !c._retired);
const byId = (id) => live.find(c => c.id === id);

const ours = () => S().userTeam.rosterIds.map(id => S().players[id]);
const hitter = ours().find(p => !['SP', 'RP'].includes(p.pos) && !p.condition);
const mgrName = S().userTeam.coachingStaff?.manager?.name || '';
const notes = () => [...(S().inbox || []), ...(S().scheduledCards || [])].filter(c => c.cardId === 'condition_note');

/** Answer `card` with `choice` for `p` (its target, or its group), then tell; what came of it. */
const answer = (card, choice, p, { group = false } = {}) => SM.speculate(() => {
  const at = clock.get();
  const eff = card[choice === 'yes' ? 'yesEffect' : 'noEffect'] || {};
  const n0 = notes().length, log0 = (S().players[p.id].log || []).length;
  SM.mutate(d => _applySoftEffects(d, eff, choice, { cardId: card.id, instanceId: `t-${card.id}-${choice}`, _raw: card,
    ...(group ? { _groupPlayerIds: [p.id] } : { _targetPlayerId: p.id }) }));
  const sent = tellConditions(at), again = tellConditions(at + 60_000);
  const q = S().players[p.id];
  return { c: q.condition ? { ...q.condition } : null, status: statusOf(S(), q)?.full || '', log: (q.log || []).slice(log0).map(x => x.text),
           sent, again, notes: notes().slice(n0).map(n => ({ sender: n.sender, subject: n.subject, body: n.body, target: n._targetPlayerId, tag: n.tag, no: n.noLabel })) };
});

// 1. Each live answer that dips a player.
const dips = [];
for (const c of live) for (const ch of ['yes', 'no']) if ((c[`${ch}Effect`]?.ovr || 0) < 0) dips.push([c, ch]);
check(`the live answers that leave a player Limited (${dips.map(([c, ch]) => `${c.id}/${ch}`).join(', ')})`, dips.length >= 6);
for (const [c, ch] of dips) {
  const d = c._dip || {};
  const x = answer(c, ch, hitter, { group: !!c._group });
  const skill = d.skill || 'contact';
  const n = x.c?.gamesLeft;
  check(`${c.id}/${ch}: ${skill} down for ${n} games, "${x.status}"`,
    !!x.c && x.c.subRating === skill && n >= 2 && n <= 5 && !!d.lead && x.status.startsWith(`${d.lead}: ${skill} down a little`));
  check(`${c.id}/${ch}: the History: "${x.log.join(' | ')}"`, x.log.some(t => t.startsWith(`Limited: ${skill} (${n} games)`) && t.includes(d.what)));
  const note = x.notes[0] || {};
  const mgr = d.by === 'manager';
  check(`${c.id}/${ch}: one note from ${mgr ? 'the manager' : 'the Head Trainer'}, about the player, not a decision: "${note.subject}" — ${note.body}`,
    x.sent === 1 && x.again === 0 && x.notes.length === 1 && note.target === hitter.id && !note.no
    && note.sender === (mgr ? mgrName : 'Head Trainer') && note.body.includes(hitter.name) && note.body.includes(skill)
    && new RegExp(`\\b${n} games\\b`).test(note.body) && note.body.includes(d.what));
  check(`${c.id}/${ch}: ${mgr ? 'the manager never names himself' : 'the department writes "we", never "I"'}`,
    mgr ? !note.body.includes(mgrName) && !note.body.includes(mgrName.split(' ').pop()) : !/\bI\b|\bI'/.test(note.body));
}

// 2. The weather delay's fun on the tarp (a 10% chance: the first draw that hurts someone).
const tarp = (() => {
  for (let i = 0; i < 200; i++) {
    const r = SM.speculate(() => {
      const at = clock.get();
      const before = new Set(ours().filter(p => p.condition).map(p => p.id));
      _applyWeatherAction('wx_antics_yes', { instanceId: `tarp-${i}`, _wxGameTime: 0, _raw: {} }, at);
      const hurt = ours().find(p => p.condition && !before.has(p.id));
      if (!hurt) return null;
      const n0 = notes().length;
      tellConditions(at);
      return { c: { ...hurt.condition }, status: statusOf(S(), S().players[hurt.id])?.full, notes: notes().slice(n0), name: hurt.name };
    });
    if (r) return r;
  }
  return null;
})();
check(`the tarp: a leg (speed), "${tarp?.status}"`, tarp?.c?.subRating === 'speed' && /^Playing through a tweak/.test(tarp?.status || ''));
check(`the tarp: the Head Trainer's note: ${tarp?.notes?.[0]?.body}`, tarp?.notes?.length === 1 && tarp.notes[0].sender === 'Head Trainer' && tarp.notes[0].body.includes(tarp.name));

// 3. A promise's "step slow": speed, and no second note (its own message tells it).
const promise = SM.speculate(() => {
  _landPromises(S(), [{ land: { dip: hitter.id }, card: null }], clock.get());
  const n0 = notes().length; const sent = tellConditions(clock.get());
  return { c: { ...S().players[hitter.id].condition }, sent, n: notes().length - n0 };
});
check(`a promise's step slow: speed, "${promise.c.lead}", no note (${promise.sent})`, promise.c.subRating === 'speed' && promise.c.lead === 'Running on fumes' && promise.sent === 0 && promise.n === 0);

// 4. What Changed covers a group message's players.
const snap = Impact.snapshot(S(), { _groupPlayerIds: [hitter.id] });
check('What Changed covers a group message\'s players', !!snap.players[hitter.id]);

// 5. The rule.
const bare = dips.filter(([c]) => !c._dip?.what || !c._dip?.lead).map(([c, ch]) => `${c.id}/${ch}`);
check(`every live answer that dips a player names its hurt (${bare.length ? bare.join(', ') : 'all do'})`, bare.length === 0);

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
