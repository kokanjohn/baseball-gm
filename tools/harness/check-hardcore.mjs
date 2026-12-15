/**
 * tools/harness/check-hardcore.mjs
 * DEV/TEST ONLY — r322 §122.221 Hardcore mode: more of the same messages, more often (the user's choice).
 *   node tools/harness/check-hardcore.mjs [days=120]
 *
 *   - The pace: 1 in Normal and Important only, 2 in Hardcore (DayPlan.paceOf); gaps halved, chances doubled (at most 1).
 *   - What it paces: around the game's budgets (not the advance scout's, not a promotion night's own steps); the city
 *     as before; a pool card that comes back and is written in versions (never a story, a requeued card or fixed words).
 *   - When: spring, the season and the postseason on Hardcore's ranges; the winter at Normal's pace.
 *   - Switching any time: the pace follows the setting at once; waiting messages stay with the GM.
 *   - Settings offers all three; nothing else changes (the deadlines, the effects).
 *   - The four new sets (shared with Normal): definitions in parts, each a named GM decision, optional; rd8 merged into
 *     the charity visit's road angle; the gates on states built by hand; the promotion night's actions and its crowd.
 *   - Live: a Hardcore club's first `days` days, the GM answering yes: the new sets come and do what they say, nothing
 *     unfilled, no two sends of a set in versions reading alike, and a versioned pool card coming back past Normal's max.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { resolve as resolveCard, getInbox } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { partsProblems, alike, wordRuns, READ_ALIKE } from '../../engine/MessageParts.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { tierOf } from '../../engine/MessageTiers.js';
import { paceOf, pacedGap, pacedChance, planRuns, dayTarget } from '../../engine/DayPlan.js';
import { cityPace } from '../../engine/City.js';
import { aroundCandidates } from '../../engine/AroundGame.js';
import { promoCandidate, promoStepCandidate, roadMediaCandidate, charityCandidate, sponsorHostCandidate } from '../../engine/AroundSets.js';
import { pacedRule, _repeatRule } from '../../engine/cards/CardLog.js';
import { crowdFor } from '../../engine/FinanceEngine.js';
import { AROUND_POOL } from '../../data/cards-around.js';
import { ROAD_POOL, OFFDAY_POOL } from '../../data/cards-away.js';
import { DAY_PLAN, AROUND, CITY, PHASE, MESSAGE_MODES_SHOWN, MESSAGE_MODE_ABOUT } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '120', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;
const mode = (m) => ({ settings: { messageMode: m } });
const NEW = ['ag_promo_night', 'ag_promo_order', 'ag_promo_left', 'ag_road_media', 'ag_charity_visit', 'ag_sponsor_host'];

console.log('The pace');
{
  check('1 in Normal and Important only, 2 in Hardcore', paceOf(mode('normal')) === 1 && paceOf(mode('important')) === 1 && paceOf(mode('hardcore')) === DAY_PLAN.hardcorePace && DAY_PLAN.hardcorePace === 2);
  check('gaps halved (whole days, at least one), chances doubled (at most 1)', pacedGap(mode('hardcore'), 18) === 9 && pacedGap(mode('hardcore'), 3) === 2 && pacedGap(mode('hardcore'), 1) === 1
    && pacedGap(mode('normal'), 18) === 18 && pacedChance(mode('hardcore'), 0.4) === 0.8 && pacedChance(mode('hardcore'), 0.7) === 1 && pacedChance(mode('normal'), 0.4) === 0.4);
  const n = cityPace(mode('normal')), h = cityPace(mode('hardcore'));
  check('the city as built (r299): Hardcore twice the budget, half the gaps, the winter\'s too', h.budget.season === CITY.budget.season * 2 && h.gapDays === CITY.gapDays / 2
    && h.winterGapDays === CITY.winterGapDays / 2 && n.budget === CITY.budget && n.gapDays === CITY.gapDays);
  const versioned = AROUND_POOL[0];
  const r = pacedRule({ gapDays: 14, max: 3 }, versioned, 2);
  check('a pool card that comes back, in versions: half the gap, twice a season\'s max', r.gapDays === 7 && r.max === 6 && r.paced === true);
  check('…nor one that read alike at Hardcore\'s pace (odn1: `_hardcorePace: false`)', pacedRule({ gapDays: 14, max: 3 }, { parts: {}, _hardcorePace: false }, 2).max === 3
    && [...ROAD_POOL, ...OFFDAY_POOL].find(d => d.id === 'odn1')?._hardcorePace === false);
  check('…not a story (once a season), a requeued card, or one in fixed words; nor in Normal',
    pacedRule({ once: true }, versioned, 2).once === true && pacedRule({ requeue: true, gapDays: 10, max: 2 }, versioned, 2).max === 2
    && pacedRule({ gapDays: 14, max: 3 }, { id: 'x', body: 'fixed' }, 2).max === 3 && pacedRule({ gapDays: 14, max: 3 }, versioned, 1).max === 3);
}

console.log('\nWhen');
{
  const ph = [PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.WILD_CARD, PHASE.FIRST_ROUND, PHASE.DIVISION_SERIES, PHASE.WORLD_SERIES];
  const t = (phase, kind) => dayTarget({ phase, settings: { messageMode: 'hardcore' }, weatherSeed: 3 }, kind, '2027-10-04').n;
  check('spring, the season and the postseason on Hardcore\'s ranges', ph.every(p => planRuns({ phase: p }))
    && ph.every(p => ['home', 'road', 'off'].every(k => t(p, k) >= DAY_PLAN.hardcore[k][0] && t(p, k) <= DAY_PLAN.hardcore[k][1] + DAY_PLAN.heavy.add[1])));
  check('the winter isn\'t in the plan (Normal\'s pace; the city\'s own winter pace as built)', !planRuns({ phase: PHASE.OFFSEASON }));
}

console.log('\nSettings');
check('offers Fantasy, Essentials, Full GM and Hardcore, with Hardcore\'s words', MESSAGE_MODES_SHOWN.join() === 'fantasy,important,normal,hardcore' && /more often/.test(MESSAGE_MODE_ABOUT.hardcore) && /winter/.test(MESSAGE_MODE_ABOUT.hardcore));

console.log('\nThe four new sets: the definitions');
{
  const defs = NEW.map(id => AROUND_POOL.find(d => d.id === id));
  check('all there', defs.every(Boolean), NEW.filter((id, i) => !defs[i]).join(', '));
  const bad = defs.filter(Boolean).flatMap(d => partsProblems(d).map(x => `${d.id}: ${x}`));
  check('each in parts, nothing wrong (its angles too)', bad.length === 0, bad.join('; '));
  check('each a decision with a named GM reason', defs.every(d => isDecision(d) && gmReason(d).how === 'named'), defs.filter(d => !(isDecision(d) && gmReason(d).how === 'named')).map(d => d.id).join());
  check('each optional (the staff\'s in Important only)', defs.every(d => d._tier === 'optional'));
  check('rd8 (a hospital visit on the road) retired, merged into the charity visit\'s road angle', ROAD_POOL.find(d => d.id === 'rd8')?._retired === true && !!AROUND_POOL.find(d => d.id === 'ag_charity_visit')._angles.road);
  check('no Hardcore-only message (the user\'s choice: shared)', !AROUND_POOL.some(d => d._hardcoreOnly));
}

seedRandom(53);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

/** A state in the regular season with the next game at index i committed up to it. */
const reg = () => S().schedule.filter(g => !g.isSpring && !g.isPlayoff);
const atGame = (i, m = 'normal') => {
  const st = structuredClone(S()); st.phase = PHASE.REGULAR_SEASON; st.settings.messageMode = m;
  const r = st.schedule.filter(g => !g.isSpring && !g.isPlayoff);
  for (const g of st.schedule) if (!g.isSpring && g.gameTime < r[i].gameTime) { g._committed = true; g.endedAt = g.gameTime + 3 * 3_600_000; }
  return { st, g: r[i], r, atMs: r[i].gameTime - 20 * 3_600_000 };
};
const emptyLog = { done: {}, n: {} };

console.log('\nThe four new sets: the gates (states built by hand)');
{
  const R = reg();
  const iHome = R.findIndex((g, i) => i > 10 && g.isHome && !R[i - 1].isHome);
  const iRoad = R.findIndex((g, i) => i > 10 && !g.isHome && R[i - 1].isHome);
  // the promotion night: a home date 10–20 days out, a weekend first
  { const { st, g, atMs } = atGame(iHome);
    const c = promoCandidate(st, { nextGame: g }, atMs, emptyLog);
    const days = c ? Math.round((c.extra._promoGameTime - atMs) / DAY) : null;
    check(`a promotion night pitched for a home date ${days} days out`, !!c && days >= AROUND.promo.leadDays[0] - 1 && days <= AROUND.promo.leadDays[1] + 1 && st.schedule.find(x => x.gameTime === c.extra._promoGameTime)?.isHome);
    check('…not again within its gap', !promoCandidate(st, { nextGame: g }, atMs, { done: { promo: atMs - DAY }, n: {} }));
    // its actions: the night planned, its crowd
    const d = structuredClone(st), night = c.extra._promoGameTime;
    const before = crowdFor(d, 'user', { atMs: night, expected: true }).attendance;
    CARD_ACTIONS.promo_night.apply(d, { ...c.extra }, atMs);
    const after = crowdFor(d, 'user', { atMs: night, expected: true }).attendance;
    check(`yes: the night planned, its crowd up (${before} → ${after})`, d.userTeam.finances.promoNights[night]?.kind === c.extra._promoKind && (after > before || after >= d.userTeam.finances.market.capacity * 0.99));
    check('…the other home games unchanged', crowdFor(d, 'user', { atMs: night + 7 * DAY, expected: true }).attendance === crowdFor(st, 'user', { atMs: night + 7 * DAY, expected: true }).attendance);
    // the order step, 3–5 days before; the bobblehead's player gone → the `gone` angle
    const d2 = structuredClone(d);
    d2.userTeam.finances.promoNights[night] = { season: d2.seasonNum || 1, kind: 'bobblehead', playerId: d2.userTeam.rosterIds[0], playerName: 'Test Player', fill: 0.12, costK: 30 };
    const at4 = night - 4 * DAY;
    const step = promoStepCandidate(d2, {}, at4, emptyLog);
    check('the order a few days before (more stock: its cost)', step?.id === 'ag_promo_order' && !step.angle && step.facts.amountsK.order_cost > 0);
    const d3 = structuredClone(d2); d3.userTeam.rosterIds = d3.userTeam.rosterIds.slice(1);
    const gone = promoStepCandidate(d3, {}, at4, emptyLog);
    check('the player on the bobblehead gone: the `gone` angle (swap, or run it anyway)', gone?.angle === 'gone');
    CARD_ACTIONS.promo_more.apply(d2, { _promoGameTime: night }, at4);
    check('more stock: more of a crowd', Math.abs(d2.userTeam.finances.promoNights[night].fill - (0.12 + AROUND.promo.moreFill)) < 1e-9);
    const d4 = structuredClone(d3); CARD_ACTIONS.promo_run_anyway.apply(d4, { _promoGameTime: night }, at4);
    const d5 = structuredClone(d3); CARD_ACTIONS.promo_swap.apply(d5, { _promoGameTime: night }, at4);
    check('run anyway: half the crowd; swapped: youth gloves', Math.abs(d4.userTeam.finances.promoNights[night].fill - 0.06) < 1e-9 && d5.userTeam.finances.promoNights[night].kind === 'kids');
    // the leftovers, the day after the night
    const d6 = structuredClone(d2); const gN = d6.schedule.find(x => x.gameTime === night); gN._committed = true; gN.endedAt = night + 3 * 3_600_000;
    const left = promoStepCandidate(d6, {}, night + 14 * 3_600_000, emptyLog);
    check('after the night: the leftovers (the team store, or the remembered charity)', left?.id === 'ag_promo_left' && left.party === 'charity' && left.facts.amountsK.left_amt > 0);
  }
  // road media: a road series' opener only
  { const { st, g, atMs } = atGame(iRoad, 'hardcore');   // (Hardcore: chance 0.7, so the dice nearly always let it through)
    let c = null; for (let k = 0; k < 8 && !c; k++) { const s2 = structuredClone(st); s2.weatherSeed = `${st.weatherSeed}:${k}`; c = roadMediaCandidate(s2, { nextGame: g }, atMs, emptyLog); }
    check(`the local press on a road series' opener (${c?.angle || 'a player'}: ${c?.facts.values.media_outlet_local})`, !!c && !!c.facts.values.media_city);
    const { st: sh, g: gh, atMs: ah } = atGame(iHome, 'hardcore');
    check('…never at home', !roadMediaCandidate(sh, { nextGame: gh }, ah, emptyLog));
  }
  // charity: at home a party; on the road the hospital (no party, no cost)
  { const h = atGame(iHome), r = atGame(iRoad);
    const ch = charityCandidate(h.st, { nextGame: h.g }, h.atMs, emptyLog), cr = charityCandidate(r.st, { nextGame: r.g }, r.atMs, emptyLog);
    check(`a charity visit at home (${ch?.party}), its cost`, ['charity', 'youth_league'].includes(ch?.party) && ch.facts.amountsK.charity_cost > 0);
    check('…on the road, the city\'s hospital (rd8\'s angle: no party)', cr?.angle === 'road' && !cr.party && !!cr.facts.values.road_city);
    check('…once a season in each road city', !charityCandidate(r.st, { nextGame: r.g }, r.atMs, { done: { [`charity:road:${r.g.opponentId}`]: r.atMs - 30 * DAY }, n: {} }));
  }
  // sponsor hospitality: a sponsor party; the road angle
  { const h = atGame(iHome), r = atGame(iRoad);
    const sh = sponsorHostCandidate(h.st, { nextGame: h.g }, h.atMs, emptyLog), sr = sponsorHostCandidate(r.st, { nextGame: r.g }, r.atMs, emptyLog);
    check(`a sponsor's suite at home (${sh?.party}: ${sh?.facts.values.host_amt})`, !!sh && !sh.angle && sh.facts.amountsK.host_amt > 0);
    check('…a client dinner on the road', sr?.angle === 'road' && !!sr.facts.values.road_city);
  }
  // the budgets at the mode's pace: a kind at Normal's season budget is done in Normal, not in Hardcore
  { const mk = (m) => { const x = atGame(iHome, m); x.st.around = { season: x.st.seasonNum || 1, done: {}, n: { charity: { spring: 0, season: AROUND.budget.charity.season, stretch: 0 } } }; return x; };
    const n = mk('normal'), h = mk('hardcore');
    const kinds = (x) => aroundCandidates(x.st, { nextGame: x.g }, x.atMs).map(c => c.kind);
    check('a kind at Normal\'s budget: done in Normal, not yet in Hardcore', !kinds(n).includes('charity') && kinds(h).includes('charity'));
  }
}

console.log('\nSwitching mid-season');
{
  const before = getInbox().filter(c => !c.resolved).length;
  SM.mutate(s => { s.settings.messageMode = 'hardcore'; });
  check('the pace follows the setting at once', paceOf(S()) === 2);
  SM.mutate(s => { s.settings.messageMode = 'normal'; });
  check('…and back', paceOf(S()) === 1);
  check('waiting messages stay with the GM either way', getInbox().filter(c => !c.resolved).length === before);
  SM.mutate(s => { s.settings.messageMode = 'hardcore'; });
}

console.log(`\nLive (a Hardcore club, ${DAYS} days, the GM saying yes)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const answered = new Set(), effects = [];
  const gmActs = () => {
    for (let guard = 0; guard < 80; guard++) {
      const c = getInbox().find(x => !answered.has(x.instanceId) && !x.resolved && !(x._seed && x._tradeOffer));
      if (!c) break;
      answered.add(c.instanceId);
      const mine = NEW.includes(c.cardId);
      const pre = mine ? { funds: S().userTeam.finances?.funds } : null;
      const pick = c._choices?.length ? c._choices[0].key : null;
      const r = resolveCard(c.instanceId, mine ? 'yes' : (Math.random() < 0.5 ? 'yes' : 'no'), { pick });
      // (r393 §122.291 a yes the funds can't cover is held back: this GM says yes to everything, and runs out)
      if (mine && r?.blocked !== 'funds') effects.push({ c, pre, post: { funds: S().userTeam.finances?.funds, nights: structuredClone(S().userTeam.finances?.promoNights || {}) } });
    }
  };
  await liveUntil(clock.get() + DAYS * DAY, { onStep: gmActs });
  const all = [...got.values()];
  const seen = new Map();
  for (const c of all) if (NEW.includes(c.cardId)) seen.set(c.cardId, (seen.get(c.cardId) || 0) + 1);
  console.log(`    came: ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  check('the new sets come (at least four of the six messages)', NEW.filter(id => seen.has(id)).length >= 4);
  const mine = all.filter(c => NEW.includes(c.cardId));
  check('every one the GM\'s for a reason, and optional', mine.every(c => gmReason(c).reason && tierOf(c) === 'optional'));
  check('nothing unfilled', mine.every(c => !/\{[a-z_@]+\}/.test(`${c.subject} ${c.body} ${c.yesLabel} ${c.noLabel}`)), mine.filter(c => /\{[a-z_@]+\}/.test(`${c.subject} ${c.body}`)).map(c => c.cardId).join(', '));
  const pn = effects.filter(e => e.c.cardId === 'ag_promo_night');
  check(`a promotion night answered yes: paid, and on the calendar (${pn.length})`, pn.every(e => e.post.funds < e.pre.funds && e.post.nights[e.c._promoGameTime]));
  // no two sends of one set reading alike (the per-save memory, at Hardcore's pace)
  let worst = 0, pair = '';
  // (what Hardcore paces: the drawn messages, around the game and the pools; the roster clock's own come with real events)
  const bySet = new Map(); for (const c of all) if (c._parts && c._pool) (bySet.get(c.cardId) || bySet.set(c.cardId, []).get(c.cardId)).push(c);
  for (const [id, list] of bySet) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = alike(wordRuns(`${list[i].subject} ${list[i].body}`), wordRuns(`${list[j].subject} ${list[j].body}`)); if (a > worst) { worst = a; pair = id; }
  }
  check(`no two sends of a drawn set in versions read alike (the most alike ${Math.round(worst * 100)}%, ${pair})`, worst < READ_ALIKE);
  // a versioned pool card came back past Normal's max (the pace at work)
  const log = S().cardLog || {}, season = S().seasonNum || 1;
  const past = Object.entries(log).filter(([id, e]) => { const n = e?.n?.[season] || 0; return n > 0 && all.some(c => c.cardId === id && c._parts && c._pool && c._pool !== 'AROUND_POOL'); })
    .map(([id, e]) => ({ id, n: e.n[season] }));
  console.log(`    versioned pool cards sent: ${past.length}; most sent: ${past.sort((a, b) => b.n - a.n).slice(0, 3).map(x => `${x.id} ${x.n}`).join(', ')}`);
  check('the pools draw more often in Hardcore: a versioned pool card sent more than once', past.some(x => x.n >= 2));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
