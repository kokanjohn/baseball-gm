/**
 * tools/harness/check-trainer-watch.mjs — r350 §122.251 the head trainer through the season and the postseason.
 *   - Played (90 days, the GM answering): the trainer writes in the season, spaced (one open at a time, the gap), never
 *     about the same player within the window, and never within half a day of a rest or lineup message.
 *   - Each kind (nag, summer, armcare, stretch, october): the GM's for a named reason, whole words (no tokens, no
 *     "a oblique"), the department's "we", and each answer does what it says:
 *       nag yes: the player rests the game; no: tired, and the strain promise is kept for later;
 *       summer yes: the game off and a speed plan logged as conditioning; no: tired;
 *       armcare yes: paid, fresher, a stamina conditioning plan; no: the start pushed back (rest);
 *       stretch yes: paid, the club fresher; no: the club tired;
 *       october yes: paid, fresher; no: the game off.
 */
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as CE from '../../engine/CardEngine.js';
import { liveUntil } from './drive.mjs';
import { _trainerFor, TRAINER_KINDS } from '../../engine/cards/TrainerWatch.js';
import { _deliverAt } from '../../engine/cards/Delivery.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { TRAINER_WATCH, PHASE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(350);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

console.log('Played (90 days)');
const seen = new Set();
await liveUntil(clock.get() + 90 * DAY, { onStep: () => {
  for (const c of CE.getInbox()) if (!seen.has(c.instanceId) && !c.resolved) { seen.add(c.instanceId); try { CE.resolve(c.instanceId, Math.random() < 0.5 ? 'yes' : 'no', { pick: c._choices?.[0]?.key }); } catch {} }
} });
const all = [...(S().messageHistory || []), ...(S().inbox || [])];
const flags = all.filter(c => c.cardId === 'trainer_flag').sort((a, b) => (a.arrivedAtMs ?? 0) - (b.arrivedAtMs ?? 0));
check(`the trainer writes in the season (${flags.length}: ${flags.map(c => String(c._rosterKey).split(':')[1]).join(', ')})`, flags.length >= 5);
const gaps = flags.slice(1).map((c, i) => (c.arrivedAtMs - flags[i].arrivedAtMs) / DAY);
check(`spaced: at least the gap between any two (closest ${gaps.length ? Math.min(...gaps).toFixed(1) : '—'} days)`, gaps.every(g => g >= TRAINER_WATCH.gapMs / DAY - 0.01));
const byP = {};
const again = flags.filter(c => { const p = c._targetPlayerId; if (!p) return false; const last = byP[p]; byP[p] = c.arrivedAtMs; return last != null && c.arrivedAtMs - last < TRAINER_WATCH.samePlayerMs; });
check('the same player not again within three weeks', again.length === 0, again.map(c => c.subject).join(' | '));
const rests = all.filter(c => ['rest_ask', 'lineup_return', 'roster_advice'].includes(c.cardId));
const close = flags.filter(f => rests.some(r => Math.abs((r.arrivedAtMs ?? 0) - f.arrivedAtMs) < 12 * 3600_000 && (r.arrivedAtMs ?? 0) <= f.arrivedAtMs));
check('never within half a day after a rest, lineup or roster message', close.length === 0,
  close.map(c => { const r = rests.filter(r => Math.abs((r.arrivedAtMs ?? 0) - c.arrivedAtMs) < 12 * 3600_000 && (r.arrivedAtMs ?? 0) <= c.arrivedAtMs);
    return `${c.subject} @${new Date(c.arrivedAtMs).toISOString().slice(5, 16)} after ${r.map(x => `${x.cardId} @${new Date(x.arrivedAtMs).toISOString().slice(5, 16)} res ${x.resolvedAtMs ? new Date(x.resolvedAtMs).toISOString().slice(5, 16) : '-'}`).join(', ')}`; }).join(' | '));

console.log('\nEach kind, answered');
const at = clock.get();
const game = S().schedule.find(g => !g._committed && !g.cancelled && g.gameTime > at + 3 * 3600_000);
const build = (kind) => SM.speculate(() => {
  SM.mutate(s => {
    s.trainerWatch = {};
    for (const c of s.inbox || []) if (!c.resolved) { c.resolved = true; c.resolvedAtMs = at - 60_000; }   // (nothing open about anyone)
    s.scheduledCards = [];
    if (kind === 'october') s.phase = PHASE.POSTSEASON;
    for (const sl of s.userTeam.lineupSlots || []) { const p = s.players[sl.playerId]; if (p && !['SP', 'RP'].includes(p.pos)) { p.wear = 8; p.unavailable = null; } }
    if (kind === 'armcare') for (const id of s.userTeam.rotation?.order || []) {
      const p = s.players[id]; p.unavailable = null;
      // (two deep starts in the window, the arm not worn down by game time: the trainer's case, not the physician's)
      p.arm = [{ at: game.gameTime - 7 * DAY, outs: 16, start: true }, { at: game.gameTime - 13 * DAY, outs: 16, start: true }];
      p.load = 4; p.loadAt = game.gameTime - 7 * DAY;
    }
  });
  let n = 0;
  const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  return _trainerFor(S(), kind, game, at, rand);
});
for (const kind of TRAINER_KINDS) {
  const card = build(kind);
  if (!card) { check(`${kind}: a message`, false); continue; }
  const words = `${card.subject} ${card.preview} ${card.body} ${card.yesLabel} ${card.noLabel} ${card.yesMsg} ${card.noMsg}`;
  const why = gmReason(card);
  check(`${kind}: "${card.subject}" — a decision, the GM's for ${why.reason} (${why.how})`, isDecision(card) && why.how === 'named' && !!why.reason);
  check(`${kind}: whole words, the department's "we"`, !/\{[a-z_@]+\}|undefined|NaN|\ba [aeiou]/i.test(words) && /\bwe\b|\bWe\b|\bwe'/.test(card.body) && !/\bI\b/.test(card.body), words.slice(0, 300));

  for (const choice of ['yes', 'no']) {
    const r = SM.speculate(() => {
      const funds0 = S().userTeam.finances.funds;
      SM.mutate(s => { if (kind === 'october') s.phase = PHASE.POSTSEASON; });
      const parked = _deliverAt({ ...card }, at);
      CE.releaseDueCards(at + 1000);
      const inst = S().inbox.find(c => c.instanceId === parked?.instanceId);
      if (!inst) return { err: 'not delivered' };
      const plans0 = (S().developmentPlans || []).length;
      CE.resolve(inst.instanceId, choice);
      const p = card._targetPlayerId ? S().players[card._targetPlayerId] : null;
      const plans = (S().developmentPlans || []).slice(plans0);
      const edges = S().userTeam.playEdges || [];
      return {
        paid: funds0 - S().userTeam.finances.funds,
        resting: p?.unavailable?.reason === 'rest',
        plan: plans.map(x => `${x.kind || 'training'}:${x.keys}`).join(','),
        mine: edges.filter(e => e.who === card._targetPlayerId).map(e => e.kind).join(','),
        team: edges.filter(e => e.who === 'team').map(e => e.kind).join(','),
        promise: (S().scheduledCards || []).some(c => c._promiseRec?.kind === 'strain'),
      };
    });
    if (r.err) { check(`${kind}/${choice}: ${r.err}`, false); continue; }
    const want = {
      'nag/yes': r.resting && r.mine === 'fresh', 'nag/no': !r.resting && r.mine === 'tired' && r.promise,
      'summer/yes': r.resting && r.plan === 'conditioning:speed', 'summer/no': !r.resting && r.mine === 'tired' && !r.plan,
      'armcare/yes': r.paid > 0 && r.mine === 'fresh' && r.plan === 'conditioning:stamina', 'armcare/no': r.paid === 0 && r.resting,
      'stretch/yes': r.paid > 0 && r.team === 'fresh', 'stretch/no': r.paid === 0 && r.team === 'tired',
      'october/yes': r.paid > 0 && r.mine === 'fresh' && !r.resting, 'october/no': r.paid === 0 && r.resting,
    }[`${kind}/${choice}`];
    check(`${kind}/${choice}: ${JSON.stringify(r)}`, want);
  }
}

console.log(`\n${fail ? `${fail} FAILED — ` : 'ALL PASSED — '}${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
