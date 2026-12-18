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
import { BACKFIRE_FOLLOWUPS } from '../../data/cards-backfire.js';
import { weatherContext } from '../../engine/WeatherClimate.js';
import { rainTotal } from '../../engine/WeatherConditions.js';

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
check('the sender is the one that asked (a coach by name)', users.every(u => { const O = OUTCOMES[u.p.params.key]; return O.sender === u.d.sender || (O.staff && u.d.from === 'staff:' + O.staff.role) || (!O.staff && /\{/.test(u.d.sender || '')); }), users.filter(u => OUTCOMES[u.p.params.key].sender !== u.d.sender && !/\{/.test(u.d.sender || '')).map(u => u.d.id).join(', '));
const all = Object.values(OUTCOMES).flatMap(O => O.outcomes).filter(o => !o.none);   // (r401 `none`: nothing to say)
const texts = (o) => [o.subject, o.open, o.more].flat();
check('three ways to tell it, two subjects', all.every(o => o.open.length >= 3 && o.more.length >= 3 && o.subject.length >= 2));
check('a price only where money moves, and always there', all.every(o => texts(o).some(t => t.includes('{amount}')) === !!o.money));
const named = new Set(Object.values(OUTCOMES).filter(O => O.about === 'player').flatMap(O => O.outcomes));
check('no other tokens (nothing to name), but the player and their club where it\'s about one', all.every(o => texts(o).every(t => !(named.has(o) ? /\{(?!amount\}|player\}|club\})/ : /\{(?!amount\})/).test(t))));
check('…and one about a player says who', [...named].every(o => o.open.every(t => t.includes('{player}'))));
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
    if (O.about || O.weather) continue;   // (about a player, or the weather's: below)
    const band = O.outcomes.some(o => o.record) ? 'good' : null;
    const st = band ? { ...S(), userTeam: { ...S().userTeam, wins: 60, losses: 40 } } : S();
    const fits = O.outcomes.filter(o => !o.record || o.record === 'good');
    const seen = new Map(), N = 600;
    for (let i = 0; i < N; i++) {
      const rec = { id: `chk-${key}-${i}`, kind: 'outcome', params: { key }, costK: 40, revenueK: 200 };
      const r = resolvePromise(st, rec, Date.now());
      const o = !r.card ? fits.find(x => x.none) : fits.find(x => x.subject?.includes(r.card.subject.replace(/\$[\d.,]+[KM]?/g, '{amount}'))) || fits.find(x => x.subject?.some(s => s === r.card.subject));
      const i2 = fits.indexOf(o); seen.set(i2, (seen.get(i2) || 0) + 1);
      if (!r.card && r.land?.fundsK) money = false;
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

{
  // about a player: where they are now decides it, and the words name them and the club
  const fa = Object.values(S().players).find(p => p.group === 'freeAgent');
  const other = Object.values(S().players).find(p => p.teamId && p.teamId !== 'user' && p.group !== 'freeAgent' && (S().leagueTeams || []).some(t => t.id === p.teamId));
  const r1 = resolvePromise(S(), { id: 'pf', kind: 'outcome', params: { key: 'sc3_prospect' }, playerId: fa?.id }, 0);
  const r2 = resolvePromise(S(), { id: 'ps', kind: 'outcome', params: { key: 'sc3_prospect' }, playerId: other?.id }, 0);
  const t2 = (S().leagueTeams || []).find(t => t.id === other?.teamId);
  check('a prospect still out there: still unsigned, by name', !!r1 && r1.card.body.includes(fa.name) && /unsigned|yet|still/i.test(r1.card.subject + r1.card.body) && r1.card._targetPlayerId === fa.id);
  check('one signed elsewhere: by name, with the club', !!r2 && r2.card.body.includes(other.name) && r2.card.body.includes(t2.name));
  const ours = Object.values(S().players).find(p => p.teamId === 'user');
  check('one we signed after all: nothing to say', resolvePromise(S(), { id: 'po', kind: 'outcome', params: { key: 'sc3_prospect' }, playerId: ours.id }, 0) === null);
  const coach = S().userTeam.coachingStaff?.hittingCoach;
  const r3 = resolvePromise(S(), { id: 'pc', kind: 'outcome', params: { key: 'bg12_swing' } }, 0);
  check('a coach\'s word comes under the coach\'s name', r3.card.sender === (coach?.name ? `${coach.name} (Hitting Coach)` : 'Hitting Coach'), r3.card.sender);
}

console.log('\nThe weather is the radar\'s (r402)');
{
  // the user (Dec 17): the radar is the one word on the weather. An outcome that tells the weather tells the weather there
  // was, at our park in its window, from the same model; and no other outcome mentions the weather at all.
  const WX = /\b(rain|rained|storms?|snow\w*|weather|clouds?|cloudy|lightning|thunder\w*|drizzle|downpour|showers?|wet|dry stretch|sleet|hail|wind)\b/i;
  const told = [];
  for (const [key, O] of Object.entries(OUTCOMES)) for (const o of O.outcomes.filter(x => !x.none))
    if (texts(o).some(t => WX.test(t)) && !(O.weather && o.weather)) told.push(key);
  for (const e of BACKFIRE_FOLLOWUPS) if ([e.card.parts.open, e.card.parts.more, e.card.subject, e.card.preview].flat().some(t => WX.test(t))) told.push(e.card.id);
  check('no outcome tells the weather unless the weather decides it', !told.length, [...new Set(told)].join(', '));
  check('…and where it does, every kind of sky has its outcome', Object.values(OUTCOMES).filter(O => O.weather).every(O => ['wet', 'dry', 'mixed'].every(b => O.outcomes.some(o => [].concat(o.weather || []).includes(b)))));
  const ctx = weatherContext(S()), park = ctx.map.parks.user;
  let agree = true, n = 0, wet = 0;
  for (const key of Object.keys(OUTCOMES).filter(k => OUTCOMES[k].weather)) {
    const O = OUTCOMES[key];
    for (let d = 0; d < 360; d += 9) {
      const due = Date.UTC(2026, 0, 1) + d * 864e5 + 15 * 36e5, made = due - 12 * 864e5;
      const r = resolvePromise(S(), { id: `w-${key}-${d}`, kind: 'outcome', params: { key }, cardId: key, madeAtMs: made, costK: 40 }, due);
      const t0 = O.weather.from === 'made' ? made : due - (O.weather.hoursBefore || 24) * 36e5;
      const inch = rainTotal(ctx, park.x, park.y, t0, due, 30);
      const sky = inch >= O.weather.wet ? 'wet' : inch <= O.weather.dry ? 'dry' : 'mixed';
      const o = O.outcomes.find(x => x.subject?.includes(r?.card?.subject));
      if (!o || ![].concat(o.weather).includes(sky)) agree = false;
      n++; if (sky === 'wet') wet++;
    }
  }
  check(`what it tells agrees with the rain at our park (${n} through the year, ${wet} wet)`, agree && wet > 0 && wet < n);
}

console.log('\nA result is a decision (r406)');
{
  const told = Object.values(OUTCOMES).flatMap(O => O.outcomes.filter(o => !o.none));
  check(`every outcome asks how to respond (${told.length})`, told.every(o => o.ask?.yes?.label?.length && (o.ask.no?.label?.length || o.ask.no?.thanks)));
  check('…the first answer gives something, and after a bad one costs something too (a word of praise after a good one may be free)', told.every(o => { const y = o.ask.yes, f = y.fx || {};
    const gives = Object.values(f).some(v => v > 0) || !!y.money || !!y.luck || !!y.onYes;
    const costs = !!y.cost || Object.values(f).some(v => v < 0) || !!y.onYes; return gives && (costs || o.type === 'good'); }),
    told.filter(o => { const y = o.ask.yes, f = y.fx || {}; return !(Object.values(f).some(v => v > 0) || y.money || y.luck || y.onYes) || !(y.cost || Object.values(f).some(v => v < 0) || y.onYes || o.type === 'good'); }).map(o => o.subject[0]).join(', '));
  check('…after a good one, the free answer may be Thank You; the free one says what happens', told.every(o => o.ask.no.thanks || o.ask.no.msg?.length));
  const st = S();
  const r1 = resolvePromise(st, { id: 'ask1', kind: 'outcome', params: { key: 'sp7_lights' }, cardId: 'sp7', costK: 40 }, Date.now());
  check('the price is on the answer, from the original; each button one wording', !!r1.card._budgetCost && typeof r1.card.yesLabel === 'string' && typeof r1.card.noLabel === 'string' && r1.card.yesLabel.includes('$') && r1.card._decision);
  const appeals = Array.from({ length: 60 }, (_, i) => resolvePromise(st, { id: 'ap' + i, kind: 'outcome', params: { key: 'f3_pipe' }, cardId: 'f3', costK: 50 }, Date.now()).card).filter(c => /Appeal|Fight/.test(c.yesLabel));
  check(`an appeal is a gamble the words keep (${appeals.filter(c => c.yesEffect.funds > 0).length} of ${appeals.length} won)`, appeals.length > 10 && appeals.every(c => (c.yesEffect.funds > 0) === /cut/.test(c.yesMsg)) && appeals.some(c => c.yesEffect.funds > 0) && appeals.some(c => !c.yesEffect.funds));
  const fa = Object.values(st.players).find(p => p.group === 'freeAgent');
  const r2 = resolvePromise(st, { id: 'sc', kind: 'outcome', params: { key: 'sc3_prospect' }, cardId: 'sc3', playerId: fa.id, costK: 30 }, Date.now());
  check('a prospect still unsigned: a real second chance (the workout, for that player)', r2.card._raw.onYes === 'intl_workout' && r2.card._tokenPlayers?.intl_player === fa.id);
  const r3 = resolvePromise(st, { id: 'ty', kind: 'outcome', params: { key: 'bg12_swing' }, cardId: 'bg12' }, Date.now());
  check('Thank You thanks the one who wrote', r3.card.noLabel !== 'Thank You' || (r3.card._raw.onNo === 'report_thanks' && r3.card._raw._thanks?.staff === 'hittingCoach'));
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
  check('on the day, the word arrives as a decision: how to respond (r406)', !!c && !!c.noLabel && c.yesLabel !== c.noLabel && c.autoResolve === 'no' && c.sender === 'Stadium Ops.');
  check('…with what it cost', S().userTeam.finances.funds < funds0, `${funds0} → ${S().userTeam.finances.funds}`);
  check('…said in words, not numbers of the game', !!c && !/\{/.test(c.body) && /\$/.test(c.body));
  _makePromise({ instanceId: 'chk-fn3', cardId: 'fn3', _raw: defs.fn3, _revenueK: 200, _tokenPlayers: {} }, 'no', clock.get());
  check('a deal held out on waits for the season\'s end', (S().promises || []).some(r => r.params?.key === 'fn3_tv' && r.when === 'season_end' && r.revenueK === 200));
}

console.log('\nThe captain');
{
  const { _maybeChainFollowup } = await import('../../engine/cards/Promises.js');
  const x3 = defs.x3, gone = defs.captain_gone || null;
  SM.mutate(s => { s.scheduledCards = []; s.userTeam.captainId = null; });
  _maybeChainFollowup({ instanceId: 'cx', cardId: 'x3', _raw: x3, _tokenPlayers: {} }, 'no', clock.get());
  check('"let the clubhouse decide": the manager comes back about it', (S().scheduledCards || []).some(c => c.cardId === 'x3_followup'));
  SM.mutate(s => { s.scheduledCards = []; });
  const capGone = (await import('../../data/cards-pool.js')).FOLLOWUP_POOL.find(e => e.card?.id === 'captain_gone').card;
  _maybeChainFollowup({ instanceId: 'cg', cardId: 'captain_gone', _raw: capGone, _tokenPlayers: {} }, 'no', clock.get());
  const sent = (S().scheduledCards || []).find(c => c.cardId === 'x3_followup');
  check('the captaincy left open: the same', !!sent);
  const mine = Object.values(S().players).find(p => p.teamId === 'user');
  SM.mutate(s => { s.userTeam.captainId = mine.id; });
  clock.set((sent?.deliverAtMs || clock.get()) + 60_000);
  releaseDueCards(clock.get());
  check('…and not if a captain was named since', !S().inbox.some(c => c.cardId === 'x3_followup') && !(S().scheduledCards || []).some(c => c.cardId === 'x3_followup'));
}

console.log('\nThe guard');
{
  // A decision whose own answer puts something off has something behind it. Waiting for the next batch (§122.297):
  const NEXT = new Set([]);   // (r400 batch 2 done: none waiting)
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
  check('none left waiting', NEXT.size === 0);
}

console.log(fail ? `\nFAILED — ${pass} passed, ${fail} failed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
