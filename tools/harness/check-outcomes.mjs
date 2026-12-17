#!/usr/bin/env node
/**
 * check-outcomes.mjs — r399 §122.297 an answer that puts something off comes to something.
 *
 * The user (Dec 17): no decision in a vacuum. A "wait", "defer" or "hold off" answer gets a later message
 * (data/outcomes.js through the promise system, a follow-up, a callback, or the party's memory).
 *   1. the outcomes: every key used and every one used exists; the words (versions, no names, no game numbers,
 *      gender-neutral, a price only where money moves); each record band has a way out (fn3).
 *   2. the dice: every outcome can come, about as often as its weight says; the money is the original's.
 *   3. end to end: a deferred answer leaves a promise, and on its day a notice arrives with what it cost.
 *   4. the guard: a decision whose own words put something off has something behind it (the known ones waiting for
 *      the next batch are listed, and the list only shrinks).
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { resolvePromise } from '../../engine/Promises.js';
import { _makePromise } from '../../engine/cards/Promises.js';
import { releaseDueCards } from '../../engine/cards/FirstMoments.js';
import { OUTCOMES } from '../../data/outcomes.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };

const files = ['cards-pool', 'cards-around', 'cards-aftergame', 'cards-live', 'cards-city', 'cards-away', 'cards-moments', 'cards-winter', 'cards-profile'];
const defs = {};
for (const f of files) { let m; try { m = await import('../../data/' + f + '.js'); } catch { continue; }
  for (const v of Object.values(m)) if (Array.isArray(v)) for (const e of v) { const d = e?.card && e.type ? e.card : e; if (d?.id && !defs[d.id]) defs[d.id] = d; } }
const live = Object.values(defs).filter(d => !d._retired);
const users = live.flatMap(d => ['yes', 'no'].filter(s => d._promise?.[s]?.kind === 'outcome').map(s => ({ d, side: s, p: d._promise[s] })));

console.log('\nThe outcomes');
check(`every key used exists (${users.length})`, users.every(u => OUTCOMES[u.p.params?.key]), users.filter(u => !OUTCOMES[u.p.params?.key]).map(u => u.d.id).join(', '));
check(`every outcome is used (${Object.keys(OUTCOMES).length})`, Object.keys(OUTCOMES).every(k => users.some(u => u.p.params.key === k)));
check('each has a time: a range of days or a moment of the year', users.every(u => (Array.isArray(u.p.afterDays) && u.p.afterDays[0] < u.p.afterDays[1]) || ['season_end', 'winter', 'fa_opens', 'spring'].includes(u.p.when)));
check('the sender is the one that asked', users.every(u => OUTCOMES[u.p.params.key].sender === u.d.sender || /\{/.test(u.d.sender || '')), users.filter(u => OUTCOMES[u.p.params.key].sender !== u.d.sender).map(u => u.d.id).join(', '));
const all = Object.values(OUTCOMES).flatMap(O => O.outcomes);
const texts = (o) => [o.subject, o.open, o.more].flat();
check('three ways to tell it, two subjects', all.every(o => o.open.length >= 3 && o.more.length >= 3 && o.subject.length >= 2));
check('a price only where money moves, and always there', all.every(o => texts(o).some(t => t.includes('{amount}')) === !!o.money));
check('no other tokens (nothing to name)', all.every(o => texts(o).every(t => !/\{(?!amount\})/.test(t))));
check('no game numbers', all.every(o => texts(o).every(t => !/\b(atmosphere|morale|trust)\b/i.test(t))));
check('gender-neutral', all.every(o => texts(o).every(t => !/\b(he|she|his|her|him|hers)\b/i.test(t))));
check('some good, some bad: never a sure thing', Object.values(OUTCOMES).every(O => O.outcomes.length >= 2));
check('the broadcast deal has a way out for every kind of season', ['good', 'fair', 'poor'].every(b => OUTCOMES.fn3_tv.outcomes.some(o => o.record === b)));

console.log('\nThe dice');
seedRandom(5);
clock.set(Date.UTC(2026, 4, 10, 16));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'normal' });
const S = () => SM.get();
{
  let reach = true, near = true, money = true;
  for (const [key, O] of Object.entries(OUTCOMES)) {
    const band = O.outcomes.some(o => o.record) ? 'good' : null;
    const st = band ? { ...S(), userTeam: { ...S().userTeam, wins: 60, losses: 40 } } : S();
    const fits = O.outcomes.filter(o => !o.record || o.record === 'good');
    const seen = new Map(), N = 600;
    for (let i = 0; i < N; i++) {
      const rec = { id: `chk-${key}-${i}`, kind: 'outcome', params: { key }, costK: 40, revenueK: 200 };
      const r = resolvePromise(st, rec, Date.now());
      const o = fits.find(x => x.subject.includes(r.card.subject.replace(/\$[\d.,]+[KM]?/g, '{amount}'))) || fits.find(x => x.subject.some(s => s === r.card.subject));
      const i2 = fits.indexOf(o); seen.set(i2, (seen.get(i2) || 0) + 1);
      if (o?.money) { const want = o.money.fixed ?? (o.money.of === 'revenue' ? 200 : 40) * (o.money.times ?? 1); if (Math.abs(Math.abs(r.land.fundsK) - want) > 5 || (r.land.fundsK > 0) !== !!o.money.gain) money = false; }
      else if (o && r.land.fundsK) money = false;
    }
    const tot = fits.reduce((a, o) => a + (o.weight || 1), 0);
    fits.forEach((o, i) => { const got = (seen.get(i) || 0) / N, want = (o.weight || 1) / tot; if (!got) reach = false; if (Math.abs(got - want) > 0.08) near = false; });
  }
  check('every outcome can come', reach);
  check('about as often as its weight says', near);
  check('the money is the original\'s, the right way round', money);
  const poor = { ...S(), userTeam: { ...S().userTeam, wins: 35, losses: 65 } };
  const subs = new Set(); for (let i = 0; i < 200; i++) subs.add(resolvePromise(poor, { id: 'p' + i, kind: 'outcome', params: { key: 'fn3_tv' }, revenueK: 200 }, 0).card.subject);
  check('a losing club gets the losing club\'s outcomes', [...subs].every(t => OUTCOMES.fn3_tv.outcomes.filter(o => o.record === 'poor').some(o => o.subject.some(x => x.replace('{amount}', '') && t.startsWith(x.split('{')[0])))));
}

console.log('\nEnd to end');
{
  const d = defs.f3, now = clock.get();
  SM.mutate(s => { s.scheduledCards = []; });
  const funds0 = S().userTeam.finances.funds;
  _makePromise({ instanceId: 'chk-f3', cardId: 'f3', _raw: d, _budgetCost: 60, _tokenPlayers: {} }, 'no', now);
  const parked = (S().scheduledCards || []).find(c => c._promiseRec?.params?.key === 'f3_pipe');
  check('the deferred answer leaves a promise', !!parked);
  const at = parked?.deliverAtMs ?? 0;
  check('…for between five and twelve days later', at >= now + 5 * 864e5 - 6e4 && at <= now + 12 * 864e5 + 6e4);
  clock.set(at + 60_000);
  releaseDueCards(clock.get());
  const c = S().inbox.find(x => x._promiseKind === 'outcome');
  check('on the day, a notice arrives', !!c && c.yesLabel === 'Understood' && !c.noLabel && c.sender === 'Stadium Ops.');
  check('…with what it cost', S().userTeam.finances.funds < funds0, `${funds0} → ${S().userTeam.finances.funds}`);
  check('…said in words, not numbers of the game', !!c && !/\{/.test(c.body) && /\$/.test(c.body));
  _makePromise({ instanceId: 'chk-fn3', cardId: 'fn3', _raw: defs.fn3, _revenueK: 200, _tokenPlayers: {} }, 'no', clock.get());
  check('a deal held out on waits for the season\'s end', (S().promises || []).some(r => r.params?.key === 'fn3_tv' && r.when === 'season_end' && r.revenueK === 200));
}

console.log('\nThe guard');
{
  // A decision whose own answer puts something off has something behind it. Waiting for the next batch (§122.297):
  const NEXT = new Set(['f1', 'f4', 'sc3', 'bg12', 'od_hs_clubhouse', 'tier_fa_interest', 'wt_fanfest', 'x3', 'captain_gone']);
  // Polite closings, or the outcome comes anyway (the message returns next year; spring comes; resting is the point):
  const FINE = new Set(['m2', 'wt_studio', 'wt_party', 'wt_clinic', 'wt_mentor', 'wt_minicamp', 'wt_winterball', 'mem_favor_city',
    'o1_followup', 'ig_sp_tv_crew', 'ev_wx_move']);
  const RX = /\b(wait(ing)? for|hold off|buy(ing)? time|for now|revisit|come(s)? back|next (season|year|spring|winter|time)|down the road|re-?evaluat|keep an eye|monitor|we'll see|check back|circle back|put (it )?off|defer|another (season|year)|try again|holding (out|off)|won't hold|priced higher|cost more (next|when|later)|reopen|in the winter|this winter|at renewal)\b/i;
  const txt = (x) => (Array.isArray(x) ? x : [x]).flat().map(v => typeof v === 'string' ? v : v?.text || '').join(' | ');
  const bare = [];
  for (const d of live) {
    if (!d.noLabel || d.noLabel === d.yesLabel || NEXT.has(d.id) || FINE.has(d.id)) continue;
    for (const side of ['yes', 'no']) {
      if (!RX.test(txt([d[side + 'Label'], d[side + 'Msg']]))) continue;
      const f = [].concat(d._followup || []).some(x => !x.on || x.on === side);
      if (!(d._promise?.[side] || f || d.partyMoment?.[side] || d[side === 'yes' ? 'onYes' : 'onNo'])) bare.push(`${d.id}:${side}`);
    }
  }
  check('no answer puts something off with nothing behind it', !bare.length, bare.join(', '));
  check('the waiting list only shrinks (9)', NEXT.size <= 9);
}

console.log(fail ? `\nFAILED — ${pass} passed, ${fail} failed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
