#!/usr/bin/env node
/**
 * check-backfire.mjs — r397 §122.295 when a yes goes wrong.
 *
 * A message whose crowd-lifting answer can backfire carries `_followup: { on, chance, backfire: true }`, and a notice
 * in data/cards-backfire.js (spread into FOLLOWUP_POOL) says what happened. Checks: every backfire has its notice and
 * every notice its message; the notice decides nothing, costs something and names no one (its tokens aren't the
 * original's); the roll sends it, after the delay, only for the answer named; once it's read or lapses, the cost lands.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _maybeChainFollowup, expire } from '../../engine/cards/Promises.js';
import { releaseDueCards } from '../../engine/cards/FirstMoments.js';
import { FOLLOWUP_POOL } from '../../data/cards-pool.js';
import { BACKFIRE_FOLLOWUPS } from '../../data/cards-backfire.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };

const files = ['cards-pool', 'cards-around', 'cards-aftergame', 'cards-live', 'cards-city', 'cards-away', 'cards-moments', 'cards-winter'];
const defs = {};
for (const f of files) { const m = await import('../../data/' + f + '.js'); for (const v of Object.values(m)) if (Array.isArray(v)) for (const d of v) if (d?.id && !defs[d.id]) defs[d.id] = d; }
const withBackfire = Object.values(defs).filter(d => d._followup?.backfire && !d._retired);
const notices = FOLLOWUP_POOL.filter(e => e?.card?._backfire);

console.log('\nThe pairs');
check(`every backfire has its one notice (${withBackfire.length})`, withBackfire.every(d => notices.filter(e => e.type === d.id).length === 1),
  withBackfire.filter(d => notices.filter(e => e.type === d.id).length !== 1).map(d => d.id).join(', '));
check(`every notice answers a backfire (${notices.length})`, notices.every(e => defs[e.type]?._followup?.backfire), notices.filter(e => !defs[e.type]?._followup?.backfire).map(e => e.type).join(', '));
check('all of them in the follow-up pool', BACKFIRE_FOLLOWUPS.every(e => FOLLOWUP_POOL.includes(e)));
check('the odds a chance, not a sure thing (10–40%)', withBackfire.every(d => d._followup.chance >= 0.1 && d._followup.chance <= 0.4));
check('on the answer that lifts the crowd', withBackfire.every(d => { const a = (e) => (e?.atmo || 0) + (e?.atmosphere || 0); const s = d._followup.on;
  return a(s === 'yes' ? d.yesEffect : d.noEffect) > 0; }), withBackfire.map(d => d.id).join(', '));

console.log('\nThe notice');
const words = (c) => [...Object.values(c.parts || {}).flat(), ...[c.subject, c.preview].flat()].map(x => typeof x === 'string' ? x : x?.text || '');
check('a notice: nothing to decide', notices.every(e => e.card._toastOnly && e.card.yesLabel === e.card.noLabel && e.card.autoResolve === 'yes'));
check('the same cost read or not, and a cost', notices.every(e => JSON.stringify(e.card.yesEffect) === JSON.stringify(e.card.noEffect) && Object.values(e.card.yesEffect).some(v => v < 0)));
check('it names no one (no tokens)', notices.every(e => words(e.card).every(w => !/\{(?!@)/.test(w))), notices.filter(e => words(e.card).some(w => /\{(?!@)/.test(w))).map(e => e.card.id).join(', '));
check('gender-neutral', notices.every(e => words(e.card).every(w => !/\b(he|she|his|her|him|hers)\b/i.test(w))));
check('no game numbers in it', notices.every(e => words(e.card).every(w => !/\b(atmosphere|morale)\b/i.test(w))));
check('three ways to say each part', notices.every(e => ['open', 'more'].every(k => (e.card.parts[k] || []).length >= 3)));
check('a GM reason', notices.every(e => !!e.card._gmReason));

console.log('\nThe roll');
seedRandom(3);
clock.set(Date.UTC(2026, 3, 10, 16));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'normal' });
const S = () => SM.get();
const sent = (id) => [...(S().scheduledCards || []), ...(S().inbox || [])].filter(c => c.cardId === id);
let timed = true, only = true, never = true;
for (const d of withBackfire) {
  const now = clock.get(), f = d._followup, id = notices.find(e => e.type === d.id).card.id;
  const other = f.on === 'yes' ? 'no' : 'yes';
  _maybeChainFollowup({ instanceId: 'x-' + d.id, cardId: d.id, _raw: { ...d, _followup: { ...f, chance: 0 } }, _tokenPlayers: {} }, f.on, now);
  _maybeChainFollowup({ instanceId: 'y-' + d.id, cardId: d.id, _raw: { ...d, _followup: { ...f, chance: 1 } }, _tokenPlayers: {} }, other, now);
  if (sent(id).length) never = false;
  _maybeChainFollowup({ instanceId: 'z-' + d.id, cardId: d.id, _raw: { ...d, _followup: { ...f, chance: 1 } }, _tokenPlayers: {} }, f.on, now);
  const c = sent(id)[0];
  if (!c) { only = false; continue; }
  const at = c.deliverAtMs ?? c.arrivedAtMs;
  if (!(at >= now + f.delayMin * 864e5 - 6e4 && at <= now + f.delayMax * 864e5 + 6e4)) timed = false;
}
check('a miss sends nothing, and neither does the other answer', never);
check('a hit sends the notice', only);
check('after the delay the message names', timed);

console.log('\nThe cost lands with the word');
{
  SM.mutate(s => { s.userTeam.atmosphere = 60; s.userTeam._atmoCarry = 0; s.scheduledCards = []; });
  const d = defs.pg30_anthem, now = clock.get();
  _maybeChainFollowup({ instanceId: 'w', cardId: d.id, _raw: { ...d, _followup: { ...d._followup, chance: 1 } }, _tokenPlayers: {} }, 'no', now);
  const before = S().userTeam.atmosphere;
  check('nothing yet while it waits', S().userTeam.atmosphere === before && sent('pg30_anthem_bf')[0]?.resolved !== true);
  clock.set(now + 0.06 * 864e5);
  releaseDueCards(clock.get());
  const c = S().inbox.find(x => x.cardId === 'pg30_anthem_bf');
  check('it arrives in the inbox', !!c && !c.resolved);
  check('…still nothing until it\'s read or lapses', S().userTeam.atmosphere === before);
  expire(c.instanceId, clock.get());
  check('then the crowd feels it', S().userTeam.atmosphere < before, `${before} → ${S().userTeam.atmosphere}`);
}

console.log(fail ? `\nFAILED — ${pass} passed, ${fail} failed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
