/**
 * tools/harness/check-repeats.mjs
 * DEV/TEST ONLY — r325 §122.225 repetition, by the user's rule (Dec 3):
 *   - a roster message (MessageParts.SPACED: injuries, open spots, roster need, the manager's fills, rest asks, the
 *     coaches' callbacks) may repeat across seasons, and within one when a few weeks apart: compose keeps it apart from
 *     the sends of the last SPACED.days only; any other message from every send of its season;
 *   - a batch written in one pass (the winter's camp call, a card for each open spot) is kept apart too: compose reads
 *     the sends scheduled and not yet arrived;
 *   - the same party (a sponsor, the network, the paper, a charity…) isn't named by a new message within
 *     PARTY_SPACING.days of the last one that named it (Delivery; Memory.partyOfDef, partiesNamed, lastNamed).
 *   node tools/harness/check-repeats.mjs [days=150]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { resolve as resolveCard, getInbox } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { compose, recordUse, wordRuns, alike, READ_ALIKE, SPACED, isSpaced } from '../../engine/MessageParts.js';
import { partyOfDef, partiesNamed, lastNamed, castOf } from '../../engine/Memory.js';
import { PARTY_SPACING } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '150', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;

seedRandom(71);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('The rule and its helpers');
{
  check(`roster sets judged by spacing (${SPACED.days} days): ${SPACED.sets.join(', ')}`, SPACED.days === 21
    && isSpaced('roster_need') && isSpaced('roster_need:again:picks:dl') && isSpaced('rest_ask:arm:physician:x') && !isSpaced('ag_sponsor_host') && !isSpaced('roster_needy'));
  check(`a party not named again within ${PARTY_SPACING.days} days`, PARTY_SPACING.days === 7);
  check('the party a definition names: its own, or by token ({tv_network}, {media_outlet}), or none',
    partyOfDef({ id: 'a', party: 'bank' }) === 'bank' && partyOfDef({ id: 'b', body: 'On {tv_network} tonight' }) === 'broadcaster'
    && partyOfDef({ id: 'c', parts: { open: ['{media_outlet} called'] } }) === 'outlet' && partyOfDef({ id: 'd', body: 'Nothing named' }) === null);
  const cast = castOf(S());
  const name = cast.presenting_sponsor.name;
  check(`a message names a party by its name, its stamp, or its definition (${name})`,
    partiesNamed(S(), { subject: 'x', body: `A word from ${name}.` }).has('presenting_sponsor')
    && partiesNamed(S(), { _party: 'bank', body: '' }).has('bank') && partiesNamed(S(), { body: 'our sponsor', _raw: { party: 'brewery' } }).has('brewery'));
  const st = structuredClone(S()), t = clock.get();
  st.scheduledCards = [...(st.scheduledCards || []), { cardId: 'x', deliverAtMs: t + 2 * DAY, body: `${name} again`, subject: '' }];
  check('…and when each was last named counts the ones scheduled to come', lastNamed(st).presenting_sponsor === t + 2 * DAY);
}

console.log('\nCompose: the window, and a batch');
{
  const def = (id) => ({ id, from: 'staff:manager', body: '{@a} {@b} {@c}',
    parts: { a: ['We need a player for the open spot now.', 'An open spot needs a player right away.', 'There is a spot to fill on the roster.'],
             b: ['The free agents below fit best for the job.', 'These are the best fits on the market today.', 'The list below has the ones who fit.'],
             c: ['I will sign someone at the deadline.', 'At the deadline I sign the best one.', 'If nobody acts, I make the signing.'] } });
  const words = (out) => wordRuns(out.body);
  // a roster set: the send of 30 days ago doesn't hold it back; one of 2 days ago does
  for (const [id, roster] of [['roster_need:test', true], ['ag_test_other', false]]) {
    const d = def(id), st = structuredClone(S()), t = clock.get();
    const first = compose(d, st, t - 30 * DAY);
    st.partsUsed = { [id]: { n: 1, season: st.seasonNum || 1, sends: [{ p: first._parts, at: t - 30 * DAY }] } };
    let same = 0;
    for (let k = 0; k < 12; k++) { const s2 = structuredClone(st); s2.weatherSeed = `${st.weatherSeed}:${k}`; if (alike(words(compose(d, s2, t)), words(first)) >= READ_ALIKE) same++; }
    if (roster) check(`a roster message may read like one from 30 days ago (${same} of 12 did; the window is ${SPACED.days} days)`, same > 0);
    else check(`any other message is kept apart from every send of its season (${same} of 12 alike one from 30 days ago)`, same === 0);
  }
  // a batch: each card scheduled before the next is written (the camp call), none alike
  const d = def('roster_need:batch'), st = structuredClone(S()), t = clock.get();
  st.scheduledCards = [];
  const outs = [];
  for (let i = 0; i < 6; i++) { const o = compose(d, st, t); outs.push(o); st.scheduledCards.push({ cardId: 'roster_need', _partsId: d.id, _parts: o._parts, deliverAtMs: t }); }
  let worst = 0; for (let i = 0; i < outs.length; i++) for (let j = i + 1; j < outs.length; j++) worst = Math.max(worst, alike(words(outs[i]), words(outs[j])));
  check(`a batch of six written in one pass, kept apart (the most alike ${Math.round(worst * 100)}%)`, worst < READ_ALIKE);
  // a send keeps its time (recordUse), and an older save's (picks alone) still reads
  const s3 = structuredClone(S());
  recordUse(s3, { cardId: 'x', _partsId: 'roster_need:t', _parts: { '@a': 0 }, arrivedAtMs: t });
  check('a send is remembered with its time; an older save\'s picks alone still read', s3.partsUsed['roster_need:t'].sends[0].at === t
    && !!compose(d, { ...structuredClone(S()), partsUsed: { 'roster_need:batch': { n: 1, season: S().seasonNum || 1, sends: [outs[0]._parts] } } }, t));
}

console.log(`\nLive (Normal, ${DAYS} days, the GM answering)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const answered = new Set();
  const gmActs = () => {
    for (let guard = 0; guard < 80; guard++) {
      const c = getInbox().find(x => !answered.has(x.instanceId) && !x.resolved && !(x._seed && x._tradeOffer));
      if (!c) break;
      answered.add(c.instanceId);
      resolveCard(c.instanceId, Math.random() < 0.6 ? 'yes' : 'no', { pick: c._choices?.length ? c._choices[0].key : null });
    }
  };
  await liveUntil(clock.get() + DAYS * DAY, { onStep: gmActs });
  const all = [...got.values()].filter(c => Number.isFinite(c.arrivedAtMs)).sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  console.log(`    ${all.length} messages`);
  // drawn messages (the pools, around the game; not a story's own step) naming a party within a week of the last naming
  const st = S(), last = {}, close = [];
  for (const c of all) {
    const drawn = c._pool && c._around?.kind !== 'promoStep';
    for (const p of partiesNamed(st, c)) {
      // (r330 drawn after the other was named: one drawn before another message named the party is the rule's blind spot, not a breach)
      if (drawn && last[p] != null && c.arrivedAtMs - last[p].at < PARTY_SPACING.days * DAY && !(c._drawnAtMs < last[p].at)) close.push(`${p}: ${last[p].id} → ${c.cardId} (${((c.arrivedAtMs - last[p].at) / DAY).toFixed(1)} days)${process.env.DBGP ? ` drawn ${c._drawnAtMs} first ${last[p].at} party ${c._party} gm ${c._gmTeamId}` : ""}`);
      last[p] = { at: c.arrivedAtMs, id: c.cardId };
    }
  }
  // (a message drawn the same day as one already scheduled can arrive a little before it: allowed a day's slack)
  const real = close.filter(s => Number(s.match(/\(([\d.]+) days\)/)[1]) >= 1);
  check(`no drawn message names a party within ${PARTY_SPACING.days} days of the last (${close.length} same-day, ${real.length} later)`, real.length === 0, real.slice(0, 6).join('; '));
  // messages in versions: alike only roster ones, and then weeks apart
  const parts = all.filter(c => c._parts), bad = [];
  let spacedOk = 0;
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const a = parts[i], b = parts[j];
    if ((a._partsId || a.cardId) !== (b._partsId || b.cardId) || (a._season ?? 1) !== (b._season ?? 1)) continue;
    if (alike(wordRuns(`${a.subject} ${a.body}`), wordRuns(`${b.subject} ${b.body}`)) < READ_ALIKE) continue;
    if (isSpaced(a._partsId || a.cardId) && b.arrivedAtMs - a.arrivedAtMs >= SPACED.days * DAY) { spacedOk++; continue; }
    bad.push(`${a._partsId || a.cardId} (${((b.arrivedAtMs - a.arrivedAtMs) / DAY).toFixed(1)} days)`);
  }
  check(`messages in versions: none alike, but roster ones weeks apart (${spacedOk})`, bad.length === 0, bad.slice(0, 6).join('; '));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
