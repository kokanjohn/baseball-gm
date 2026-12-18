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
const notices = FOLLOWUP_POOL.filter(e => e?.card?._backfire && !Number.isFinite(e.p));
// r401 §122.299 luck both ways: entries with their own odds (`p`), a bad one (_backfire) or a good one (_goodLuck)
const lucky = FOLLOWUP_POOL.filter(e => Number.isFinite(e.p));
const withLuck = Object.values(defs).filter(d => d._followup && !d._retired && lucky.some(e => e.type === d.id));

console.log('\nThe pairs');
check(`every backfire has its one notice (${withBackfire.length})`, withBackfire.every(d => notices.filter(e => e.type === d.id).length === 1),
  withBackfire.filter(d => notices.filter(e => e.type === d.id).length !== 1).map(d => d.id).join(', '));
check(`every notice answers a backfire (${notices.length})`, notices.every(e => defs[e.type]?._followup?.backfire), notices.filter(e => !defs[e.type]?._followup?.backfire).map(e => e.type).join(', '));
check('all of them in the follow-up pool', BACKFIRE_FOLLOWUPS.every(e => FOLLOWUP_POOL.includes(e)));
check('the odds a chance, not a sure thing (10–40%)', withBackfire.every(d => d._followup.chance >= 0.1 && d._followup.chance <= 0.4));
check('on the answer that lifts the crowd', withBackfire.every(d => { const a = (e) => (e?.atmo || 0) + (e?.atmosphere || 0); const s = d._followup.on;
  return a(s === 'yes' ? d.yesEffect : d.noEffect) > 0; }), withBackfire.map(d => d.id).join(', '));

console.log('\nLuck both ways (r401)');
check(`every message with luck has its outcomes in the pool (${withLuck.length})`, withLuck.length >= 11 && withLuck.every(d => lucky.filter(e => e.type === d.id).every(e => e.card._backfire || e.card._goodLuck)));
check('the odds leave room for nothing to happen (at most half)', withLuck.every(d => lucky.filter(e => e.type === d.id).reduce((a, e) => a + e.p, 0) <= 0.5));
check('a good surprise is no likelier than a backfire, where there is one', withLuck.every(d => { const l = lucky.filter(e => e.type === d.id); const b = l.filter(e => e.card._backfire).reduce((a, e) => a + e.p, 0), g = l.filter(e => e.card._goodLuck).reduce((a, e) => a + e.p, 0); return !b || g <= b; }));
check('a good one brings something, a bad one costs (the result, `_fx`)', lucky.every(e => Object.values(e.card._fx || e.card.yesEffect).some(v => e.card._goodLuck ? v > 0 : v < 0)));
// r404 §122.302 a result is a decision: the result lands whichever answer; the first answer costs something and wins some
// back (or builds on it), the second is free and is what a lapsed message takes (Thank You, after a good one)
const dec = allLuck => allLuck.filter(e => !e.card._toastOnly);
check('…a decision: the result in both answers, the response on top', dec(lucky).every(e => ['yesEffect', 'noEffect'].every(f => Object.keys(e.card._fx).every(k => k in e.card[f]))) && dec(lucky).length >= 21);
check('…the first answer costs something (money, the room or the owner) and gives something', dec([...lucky, ...FOLLOWUP_POOL.filter(e => e.card?._backfire && !Number.isFinite(e.p))]).every(e => {
  const c = e.card, d = Object.fromEntries(Object.keys({ ...c.yesEffect, ...c.noEffect }).map(k => [k, (c.yesEffect[k] || 0) - (c.noEffect[k] || 0)]));
  return Object.values(d).some(v => v > 0) && (!!c._budgetCost || Object.values(d).some(v => v < 0)); }));
check('…the free one is what a lapsed message takes; after a good one it\'s Thank You', dec(lucky).every(e => e.card.autoResolve === 'no' && (!e.card._goodLuck || [].concat(e.card.noLabel).includes('Thank You'))));

console.log('\nThe notice');
const words = (c) => [...Object.values(c.parts || {}).flat(), ...[c.subject, c.preview].flat()].map(x => typeof x === 'string' ? x : x?.text || '');
const allN = [...notices, ...lucky];
check('every one a decision now (r405: no Understood-only result left)', allN.every(e => !e.card._toastOnly && e.card.yesLabel !== e.card.noLabel), allN.filter(e => e.card._toastOnly).map(e => e.card.id).join(', '));
check('the result costs, whichever the answer', notices.every(e => Object.values(e.card._fx || e.card.yesEffect).some(v => v < 0) && ['yesEffect', 'noEffect'].every(f => Object.keys(e.card._fx || {}).every(k => k in e.card[f]))));
check('it names no one (no tokens)', allN.every(e => words(e.card).every(w => !/\{(?!@)/.test(w))), allN.filter(e => words(e.card).some(w => /\{(?!@)/.test(w))).map(e => e.card.id).join(', '));
check('gender-neutral', allN.every(e => words(e.card).every(w => !/\b(he|she|his|her|him|hers)\b/i.test(w))));
check('no game numbers in it', allN.every(e => words(e.card).every(w => !/\b(atmosphere|morale)\b/i.test(w))));
check('three ways to say each part', allN.every(e => ['open', 'more'].every(k => (e.card.parts[k] || []).length >= 3)));
check('a GM reason', allN.every(e => !!e.card._gmReason));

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

console.log('\nRemembered, and learned from (r401)');
{
  const { _maybeChainFollowup } = await import('../../engine/cards/Promises.js');
  const { compose } = await import('../../engine/MessageParts.js');
  const d = defs.ag_spring_fence, now = clock.get();
  const roll = (n, burned) => { let bad = 0, good = 0;
    for (let i = 0; i < n; i++) {
      SM.mutate(s => { s.scheduledCards = []; s.outcomeLog = burned ? { ag_spring_fence: { went: 'bad', atMs: now - 864e5, season: 1 } } : {}; });
      _maybeChainFollowup({ instanceId: 'f' + i, cardId: d.id, _raw: d, _tokenPlayers: {} }, 'yes', now);
      const c = (S().scheduledCards || []).find(x => /^ag_spring_fence_/.test(x.cardId));
      if (c?.cardId === 'ag_spring_fence_bad') bad++; else if (c) good++;
    } return { bad: bad / n, good: good / n }; };
  const fresh = roll(600, false), after = roll(600, true);
  check(`about as often as the odds say (bad ${fresh.bad.toFixed(2)}, good ${fresh.good.toFixed(2)})`, Math.abs(fresh.bad - 0.2) < 0.06 && Math.abs(fresh.good - 0.15) < 0.06);
  check(`after a bad one, the lesson: less likely to go wrong again (${after.bad.toFixed(2)})`, after.bad < fresh.bad * 0.75 && Math.abs(after.good - fresh.good) < 0.07);
  SM.mutate(s => { s.outcomeLog = {}; });
  _maybeChainFollowup({ instanceId: 'q', cardId: d.id, _raw: { ...d, _followup: { ...d._followup } }, _tokenPlayers: {} }, 'yes', now);
  check('how it went is remembered', ['bad', 'good', 'quiet'].includes(S().outcomeLog?.ag_spring_fence?.went));
  // the next time it comes, it says so (once the word of it arrived), and says nothing when nothing came of it
  const said = (went) => { SM.mutate(s => { s.outcomeLog = went ? { ag_spring_fence: { went, atMs: now - 864e5, season: 1 } } : {}; });
    return compose({ ...d, _angle: null }, S(), now)?.body || ''; };
  check('a bad last time: the line about it, and the lesson', /dealers crowded the kids out last time/.test(said('bad')));
  check('a good last time: the line about it', /went everywhere/.test(said('good')));
  check('nothing came of it, or never before: no line', !/last time|went everywhere/.test(said('quiet')) && !/last time|went everywhere/.test(said(null)));
  SM.mutate(s => { s.outcomeLog = { ag_spring_fence: { went: 'bad', atMs: now + 864e5, season: 1 } }; });
  check('…not before the word of it arrived', !/last time/.test(compose({ ...d, _angle: null }, S(), now)?.body || ''));
}

console.log('\nOff the day\'s count (r403)');
{
  const { isOutcomeWord, onDay, dayKey } = await import('../../engine/DayPlan.js');
  const { _deliverFollowupDef } = await import('../../engine/cards/PlayerCards.js');
  const at = clock.get() + 3 * 864e5, key = dayKey(at);
  SM.mutate(s => { s.scheduledCards = []; });
  const before = onDay(S(), key);
  _deliverFollowupDef('x1_bad', {}, at); _deliverFollowupDef('ag_spring_fence_good', {}, at);
  check('the word of how it went doesn\'t take a place in the day (the user\'s choice)', onDay(S(), key) === before && (S().scheduledCards || []).filter(isOutcomeWord).length === 2);
}

console.log(fail ? `\nFAILED — ${pass} passed, ${fail} failed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
