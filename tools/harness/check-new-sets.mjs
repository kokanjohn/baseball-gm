/**
 * tools/harness/check-new-sets.mjs
 * DEV/TEST ONLY — r319 §122.217 Step 2: the new message sets (the user's choices), each a GM decision under the line.
 *   node tools/harness/check-new-sets.mjs [days=150]
 *
 *   - The definitions: the four recurring game-day sets (around the game) and the three off-day ones, in parts, each
 *     with its GM reason.
 *   - The postseason operations (StretchStory, on a series built by hand): the scouts' preview a decision with the
 *     series' edge; on the road a quiet hotel (the club rested); media day (the club a little tired); the family seats at
 *     home (game 2's morning); after a round won, the merchandise order for the next; after that round, how it sold.
 *   - The actions: the visitors' favor moves rapport with that club; the scout's extra day puts their player on the
 *     trade desk's list; an injured player who travels heals two days slower; the park rented out leaves the next home
 *     game's field worn (soft); the merchandise order is kept by round and settled.
 *   - The plan: the targets lowered; the postseason in the plan.
 *   - Live: a new club's first `days` days, the GM saying yes: the new sets come, and do what they say.
 *   - r320 §122.219 the off day away from home: the homestand's prep (extra staff for a big crowd, a local vendor's
 *     fee or share, the clubhouse freshened while empty) only on the off day before a homestand; the open house on any
 *     off day; the ballpark's business (`_offDayToo`) on off days too; the vendor's share paid from each home game's
 *     crowd, the homestand through.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { resolve as resolveCard, getInbox } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import * as Stretch from '../../engine/StretchStory.js';
import { planRuns, dayTarget } from '../../engine/DayPlan.js';
import { fieldFor } from '../../engine/FieldCare.js';
import { fieldKey } from '../../engine/GameWeather.js';
import { rapportOf } from '../../engine/TradeEngine.js';
import { AROUND_POOL } from '../../data/cards-around.js';
import { OFFDAY_POOL } from '../../data/cards-away.js';
import { DAY_PLAN, AROUND, STRETCH_STORY, PHASE } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';
import { _filterEligible } from '../../engine/cards/CardLog.js';
import { homeGate, crowdFor } from '../../engine/FinanceEngine.js';
import { DECISIONS_POOL } from '../../data/cards-pool.js';
import { HOMESTAND_PREP } from '../../data/constants.js';

const DAYS = parseInt(process.argv[2] || '150', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;

console.log('The definitions');
const AROUND_NEW = ['ag_visitors_favor', 'ag_scout_stay', 'ag_il_travel', 'ag_standing_room'];
const OFF_NEW = ['od_family_day', 'od_rent_field', 'od_open_house'];
const PREP_IDS = ['od_hs_staffing', 'od_hs_vendor', 'od_hs_clubhouse'];
{
  const defs = [...AROUND_NEW.map(id => AROUND_POOL.find(d => d.id === id)), ...OFF_NEW.map(id => OFFDAY_POOL.find(d => d.id === id))];
  check('all seven are there', defs.every(Boolean), [...AROUND_NEW, ...OFF_NEW].filter((id, i) => !defs[i]).join(', '));
  const bad = defs.filter(Boolean).flatMap(d => partsProblems(d).map(x => `${d.id}: ${x}`));
  check('each in parts, nothing wrong', bad.length === 0, bad.join('; '));
  check('each a decision with a named GM reason', defs.filter(Boolean).every(d => isDecision(d) && gmReason(d).how === 'named'));
  check('the family day and the field rental only on an off day at home (r320: the open house on any)', ['od_family_day', 'od_rent_field'].every(id => OFFDAY_POOL.find(d => d.id === id)?._offDayAtHome));
}

seedRandom(41);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('\nThe plan');
{
  check('the targets lowered (Normal home 6–8, road 5–6, off 3–4; Hardcore 8–10, 6–7, 3–5 from r323)',
    JSON.stringify(DAY_PLAN.normal) === JSON.stringify({ home: [6, 8], road: [5, 6], off: [3, 4] })
    && JSON.stringify(DAY_PLAN.hardcore) === JSON.stringify({ home: [8, 10], road: [6, 7], off: [3, 5] }));
  check('the postseason is in the plan; the winter isn\'t',
    [PHASE.WILD_CARD, PHASE.FIRST_ROUND, PHASE.DIVISION_SERIES, PHASE.WORLD_SERIES].every(phase => planRuns({ phase })) && !planRuns({ phase: PHASE.OFFSEASON }));
  const n = dayTarget(S(), 'home', '2027-05-01').n;
  check(`a home day's count is in the range (${n})`, n >= 6 && n <= 8 + DAY_PLAN.heavy.add[1]);
}

console.log('\nThe postseason operations (a series built by hand)');
{
  const st = structuredClone(S());
  const opp = st.leagueTeams[0];
  const t0 = clock.get() + 3 * DAY;
  const games = (id, home, n) => Array.from({ length: n }, (_, i) => ({ isPlayoff: true, seriesId: id, isHome: home, gameTime: t0 + i * DAY, opponentId: opp.id, opponent: opp.name }));
  const ser = (id, round, weA, status = 'active', winner = null) => ({ id, round, bestOf: 3, status, winner,
    teamA: weA ? { id: 'user', name: 'Testers', wins: 95, losses: 67 } : { id: opp.id, name: opp.name, wins: 99, losses: 63 },
    teamB: weA ? { id: opp.id, name: opp.name, wins: 88, losses: 74 } : { id: 'user', name: 'Testers', wins: 95, losses: 67 } });
  const build = (series, sched, key) => {
    const s2 = { ...st, schedule: [...st.schedule, ...sched], playoffBracket: { divA: { [series.round]: { series: [series] } }, divB: {}, WORLD_SERIES: { series: series.round === 'WORLD_SERIES' ? [series] : [] } } };
    const r = Stretch.buildStep({ key: `${key}:${series.id}`, series: series.id }, s2, {}, clock.get());
    return { out: Array.isArray(r) ? r : r ? [r] : [], s2 };
  };
  const home = ser('H1', 'FIRST_ROUND', true), road = ser('R1', 'FIRST_ROUND', false);
  const ph = build(home, games('H1', true, 3), 'preview').out, pr = build(road, games('R1', false, 3), 'preview').out;
  const sc = ph.find(c => c.cardId === 'stretch_preview_scout');
  check('the scouts\' preview is a decision: the full package, a cost, the series\' edge through its last game',
    !!sc && sc.noLabel && sc._raw.onYes === 'scout_series' && sc._scoutTeamId === opp.id && sc._budgetCost >= STRETCH_STORY.scoutK[0] && sc._scoutCoversMs >= t0 + 2 * DAY);
  check('at home: the scouts and the ticket office (no hotel)', ph.map(c => c.cardId).join() === 'stretch_preview_scout,stretch_preview_gate');
  const hotel = pr.find(c => c.cardId === 'stretch_preview_hotel');
  check('on the road: the scouts, the families on the trip, and a quiet hotel (money; the club rested for game one)',
    pr.map(c => c.cardId).join() === 'stretch_preview_scout,stretch_preview_trip,stretch_preview_hotel' && hotel._budgetCost > 0 && hotel.yesEffect.teamFresh === 1);
  const md = build(home, games('H1', true, 3), 'media').out[0];
  check('media day: the full afternoon (the club a little tired for game one, the coverage warmer) or short', md?.cardId === 'stretch_media_day' && md.yesEffect.teamTired === 1 && md.noEffect.atmo < 0 && gmReason(md).reason === 'press');
  const fam = build(home, games('H1', true, 3), 'ops').out[0], famRoad = build(road, games('R1', false, 3), 'ops').out;
  check('the family seats at home (the seats not sold: money against morale); none on the road', fam?.cardId === 'stretch_family_seats' && fam._budgetCost > 0 && fam.yesEffect.morale > 0 && famRoad.length === 0);
  const won = build(ser('H1', 'FIRST_ROUND', true, 'final', 'A'), games('H1', true, 2), 'after').out;
  const merch = won.find(c => c.cardId === 'stretch_merch');
  check('a round won: the celebration, and the merchandise order for the next round', won[0]?.cardId === 'stretch_won' && merch?._merchRound === 'DIVISION_SERIES' && merch._raw.onYes === 'post_merch' && merch._budgetCost > 0);
  const ws = build(ser('W1', 'WORLD_SERIES', true, 'final', 'A'), games('W1', true, 2), 'after').out;
  check('the title: the parade, no order for a round after it', ws[0]?.cardId === 'stretch_parade' && !ws.some(c => c.cardId === 'stretch_merch'));
  // an order for the division series, then that round won / lost
  st.postMerch = { '1:DIVISION_SERIES': { season: st.seasonNum || 1, round: 'DIVISION_SERIES', costK: 100 } };
  const dsW = build(ser('D1', 'DIVISION_SERIES', true, 'final', 'A'), games('D1', true, 3), 'after').out.find(c => c.cardId === 'stretch_merch_sold');
  const dsL = build(ser('D1', 'DIVISION_SERIES', true, 'final', 'B'), games('D1', true, 3), 'after').out.find(c => c.cardId === 'stretch_merch_sold');
  check(`the order's round won: it sold (${dsW?._revenueK}K back on 100K); lost: most of it didn't (${dsL?._revenueK}K)`,
    dsW?._revenueK === Math.round(100 * STRETCH_STORY.merchWin / 5) * 5 && dsL?._revenueK === Math.round(100 * STRETCH_STORY.merchLose / 5) * 5 && dsW._raw.onYes === 'merch_settled');
}

console.log('\nThe actions');
{
  const d = structuredClone(S());
  const club = d.leagueTeams[1].id, before = rapportOf(d, club);
  CARD_ACTIONS.visitor_favor_yes.apply(d, { _aroundClubId: club }, clock.get());
  const up = rapportOf(d, club);
  CARD_ACTIONS.visitor_favor_no.apply(d, { _aroundClubId: club }, clock.get());
  check(`the visitors' favor: rapport with that club ${before} → ${up} (yes), then ${rapportOf(d, club)} (no)`, up === before + AROUND.visitors.rapportYes && rapportOf(d, club) === up + AROUND.visitors.rapportNo);
  const theirs = d.leagueTeams[1].rosterIds[0];
  CARD_ACTIONS.scout_stay.apply(d, { _aroundPlayerId: theirs }, clock.get());
  check('the scout\'s extra day: their player is scouted (the trade desk\'s list)', d.players[theirs]._scoutedAt === clock.get());
  const ours = d.userTeam.rosterIds[0];
  d.players[ours].injury = { status: 'il', eligibleAt: clock.get() + 10 * DAY, injuredAt: clock.get() - DAY };
  CARD_ACTIONS.il_travel.apply(d, { _aroundPlayerId: ours }, clock.get());
  check('an injured player who travels: back two days later', d.players[ours].injury.eligibleAt === clock.get() + (10 + AROUND.ilTravel.slowerDays) * DAY);
  CARD_ACTIONS.rent_park.apply(d, {}, clock.get());
  const nextHome = d.schedule.find(g => g.isHome && !g._committed && g.gameTime > clock.get() && !g.isSpring);
  const f = fieldFor(d, 'user', nextHome.gameTime);
  check('the park rented out: the next home game\'s field is worn (its weather plan made again)', !!f?.worn && /w$/.test(fieldKey(f)) && !fieldFor(d, 'user', nextHome.gameTime + 99 * DAY)?.worn);
  CARD_ACTIONS.post_merch.apply(d, { _merchRound: 'DIVISION_SERIES', _budgetCost: 80 }, clock.get());
  const k = `${d.seasonNum || 1}:DIVISION_SERIES`;
  CARD_ACTIONS.merch_settled.apply(d, { _merchRound: 'DIVISION_SERIES' }, clock.get());
  check('the merchandise order: kept by round, then settled', d.postMerch[k]?.costK === 80 && d.postMerch[k].settled === true);
}

console.log('\nThe off day away from home (r320)');
const PREP = ['od_hs_staffing', 'od_hs_vendor', 'od_hs_clubhouse'];
{
  check('the homestand prep is there, in parts, each a named GM decision', PREP.every(id => { const d = OFFDAY_POOL.find(x => x.id === id); return d && !partsProblems(d).length && isDecision(d) && gmReason(d).how === 'named' && d._offDayBeforeHomestand; }));
  check('the open house on any off day; the family day and the field rental still at home', !OFFDAY_POOL.find(d => d.id === 'od_open_house')._offDayAtHome
    && OFFDAY_POOL.find(d => d.id === 'od_family_day')._offDayAtHome && OFFDAY_POOL.find(d => d.id === 'od_rent_field')._offDayAtHome);
  check(`the ballpark's business marked for off days too (${DECISIONS_POOL.filter(c => c._offDayToo).length} in the decisions)`, DECISIONS_POOL.filter(c => c._offDayToo).length >= 15);
  // the gates, on a state built by hand: the last game away, the next at home (the off day before a homestand) …
  const st = structuredClone(S());
  st.phase = PHASE.REGULAR_SEASON;
  const reg = st.schedule.filter(g => !g.isSpring);
  const iAway = reg.findIndex((g, i) => i > 5 && !g.isHome && reg[i + 1]?.isHome);
  const iHome = reg.findIndex((g, i) => i > 5 && g.isHome && reg[i + 1]?.isHome);
  const at = (i) => { const s2 = structuredClone(st); for (const g of s2.schedule) if (!g.isSpring && g.gameTime <= reg[i].gameTime) g._committed = true; return s2; };
  const defs = PREP.map(id => ({ ...OFFDAY_POOL.find(x => x.id === id), _minGames: 0, _bigHomestand: undefined }));
  const okBefore = _filterEligible(defs, { nextGame: reg[iAway + 1] }, at(iAway), 'OFFDAY_POOL').length;
  const okHome = _filterEligible(defs, { nextGame: reg[iHome + 1] }, at(iHome), 'OFFDAY_POOL').length;
  check(`the prep only on the off day before a homestand (${okBefore} there, ${okHome} at home)`, okBefore === 3 && okHome === 0);
  const big = [{ ...OFFDAY_POOL.find(x => x.id === 'od_hs_staffing'), _minGames: 0 }];
  const s2 = at(iAway), cap = s2.userTeam.finances.market.capacity;
  const fc = crowdFor(s2, 'user', { atMs: reg[iAway + 1].gameTime, expected: true }).attendance;
  const bigOk = _filterEligible(big, { nextGame: reg[iAway + 1] }, s2, 'OFFDAY_POOL').length === 1;
  check(`the extra staff only for a big crowd (forecast ${Math.round(fc / cap * 100)}% of capacity; the line ${HOMESTAND_PREP.bigFill * 100}%)`, bigOk === (fc >= cap * HOMESTAND_PREP.bigFill));
  // the vendor's share: set at the forecast, paid from each home game's crowd
  const d = at(iAway);
  CARD_ACTIONS.vendor_share.apply(d, { _revenueK: 40 }, reg[iAway].gameTime + 6 * HOUR);
  const vs = d.userTeam.finances.vendorShare;
  let games = 0; for (let j = iAway + 1; reg[j]?.isHome; j++) games++;
  check(`the share: the homestand's ${games} home games, set to beat the fee at the forecast (${vs?.perFanUsd} a fan)`, vs?.gamesLeft === games && vs.perFanUsd > 0
    && Math.abs(vs.perFanUsd * fc * games / 1000 - 40 * HOMESTAND_PREP.vendorEdge) < 2);
  const f0 = d.userTeam.finances.funds;
  const g1 = homeGate(d, 'user', { atMs: reg[iAway + 1].gameTime });
  const paid = d.userTeam.finances.funds - f0 - g1.gateK;
  check(`…paid from the crowd at each home game (${g1.attendance} fans → $${paid}K)`, paid === Math.round(g1.attendance * vs.perFanUsd / 1000) && d.userTeam.finances.vendorShare.gamesLeft === games - 1);
}

console.log(`\nLive (${DAYS} days, the GM saying yes)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const answered = new Set(), effects = [];
  const gmActs = () => {
    for (let guard = 0; guard < 60; guard++) {
      const c = getInbox().find(x => !answered.has(x.instanceId) && !x.resolved && !(x._seed && x._tradeOffer));
      if (!c) break;
      answered.add(c.instanceId);
      const mine = [...AROUND_NEW, ...OFF_NEW].includes(c.cardId);
      const pre = mine ? { rap: c._aroundClubId ? rapportOf(S(), c._aroundClubId) : null, elig: S().players[c._aroundPlayerId]?.injury?.eligibleAt ?? null, funds: S().userTeam.finances?.funds } : null;
      const pick = c._choices?.length ? c._choices[0].key : null;
      const r = resolveCard(c.instanceId, mine ? 'yes' : (Math.random() < 0.5 ? 'yes' : 'no'), { pick });
      // (r393 §122.291 a yes the funds can't cover is held back: this GM says yes to everything, and runs out)
      if (mine && r?.blocked !== 'funds') effects.push({ c, pre, post: { rap: c._aroundClubId ? rapportOf(S(), c._aroundClubId) : null, elig: S().players[c._aroundPlayerId]?.injury?.eligibleAt ?? null, scouted: S().players[c._aroundPlayerId]?._scoutedAt, wear: S().userTeam.fieldWear, funds: S().userTeam.finances?.funds } });
    }
  };
  await liveUntil(clock.get() + DAYS * DAY, { onStep: gmActs });
  const seen = new Map();
  for (const c of got.values()) if ([...AROUND_NEW, ...OFF_NEW].includes(c.cardId)) seen.set(c.cardId, (seen.get(c.cardId) || 0) + 1);
  console.log(`    came: ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`);
  check('the recurring game-day sets come (the visitors, the scout, standing room: at least two of them)', ['ag_visitors_favor', 'ag_scout_stay', 'ag_standing_room'].filter(id => seen.has(id)).length >= 2);
  check('the off-day set comes (at least one of the three)', OFF_NEW.some(id => seen.has(id)));
  const offDays = [...got.values()].filter(c => c._moment === 'offday' || c._offDay);
  const prepSeen = [...got.values()].filter(c => PREP.includes(c.cardId)).length, biz = offDays.filter(c => DECISIONS_POOL.some(d => d.id === c.cardId && d._offDayToo)).length;
  console.log(`    off-day messages ${offDays.length}: the homestand's prep ${prepSeen}, the ballpark's business ${biz}`);
  check('the homestand prep and the ballpark\'s business come on off days', prepSeen > 0 && biz > 0);
  const byId = (id) => effects.filter(e => e.c.cardId === id);
  const vis = byId('ag_visitors_favor');
  check(`…the visitors' favor answered yes: rapport up (${vis.length})`, vis.every(e => e.post.rap === e.pre.rap + AROUND.visitors.rapportYes));
  const sc = byId('ag_scout_stay');
  check(`…the scout stayed: their player scouted (${sc.length})`, sc.every(e => Number.isFinite(e.post.scouted)));
  const il = byId('ag_il_travel');
  check(`…an injured player traveled: two days slower (${il.length})`, il.every(e => e.post.elig === e.pre.elig + AROUND.ilTravel.slowerDays * DAY));
  const rent = byId('od_rent_field');
  check(`…the field rented: the next home game's field worn (${rent.length})`, rent.every(e => Number.isFinite(e.post.wear?.gameTime)));
  const all = [...got.values()].filter(c => [...AROUND_NEW, ...OFF_NEW].includes(c.cardId));
  check('every one is the GM\'s for a reason', all.every(c => gmReason(c).reason));
  check('nothing about them reads unfilled', all.every(c => !/\{[a-z_@]+\}/.test(`${c.subject} ${c.body}`)), all.filter(c => /\{[a-z_@]+\}/.test(`${c.subject} ${c.body}`)).map(c => c.cardId).join(', '));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
