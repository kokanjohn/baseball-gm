// r367 §122.268 after the game: what happened in our last game calls for a word the next morning (engine/AfterGame.js,
// data/cards-aftergame.js, Compose.deliverAfterGame). Each finder on a game made to order: it fires on the real thing and
// not without it; the lane: the next morning, at most two a night, never twice for one game, budgets and gaps; the
// answers do what they say; and two new seasons: most nights after a game have something from it.
//   node tools/harness/check-after-game.mjs
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame, buildCardContext } from '../../engine/GameEngine.js';
import * as AG from '../../engine/AfterGame.js';
import * as CE from '../../engine/CardEngine.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { AFTER_POOL } from '../../data/cards-aftergame.js';
import { liveUntil } from './drive.mjs';
import { withHistory } from '../../engine/MessageHistory.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => {
  if (ok) pass++; else fail++;
  console.log(`  ${ok ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}  ${name}${info ? ` — ${info}` : ''}`);
};
const DAY = 86_400_000, H = 3_600_000;
const GEN = /\b(he|him|his|she|her|hers|himself|herself)\b/i;

seedRandom(367);
clock.set(Date.UTC(2026, 10, 13, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const S = () => SM.get();
const ours = S().userTeam.lineupSlots.map(s => S().players[s.playerId]);
const arm = S().players[S().userTeam.rotation?.order?.[0] || S().userTeam.rosterIds.find(id => S().players[id].pos === 'SP')];
const opp = S().leagueTeams[0], theirBat = S().players[opp.rosterIds.find(id => !['SP', 'RP'].includes(S().players[id].pos))];
const empty = { done: {}, n: {} };
const hit = (p, o = {}) => ({ id: p.id, name: p.name, ab: 4, h: 1, hr: 0, rbi: 0, hbp: 0, ...o });
const pit = (p, o = {}) => ({ id: p.id, name: p.name, ipOuts: 18, er: 2, k: 5, dec: null, ...o });
/** A game made to order, our last one: ended at `end`. */
function game({ home = true, us = {}, them = {}, end, delays = [], inn = 9, attendance = null, sellout = false, opponent = opp.name } = {}) {
  const ourSide = { hitters: us.hitters || ours.map(p => hit(p)), pitchers: us.pitchers || [pit(arm)], errors: us.errors || 0 };
  const theirSide = { hitters: them.hitters || [hit(theirBat)], pitchers: them.pitchers || [], errors: 0 };
  const linescore = Object.fromEntries(Array.from({ length: inn }, (_, i) => [i + 1, { top: 0, bot: 0 }]));
  return { _committed: true, isSpring: false, isHome: home, opponent, opponentId: opp.id, gameTime: end - 3 * H, endedAt: end, attendance, sellout,
           wx: { delays }, boxScore: { userIsHome: home, linescore, home: home ? ourSide : theirSide, away: home ? theirSide : ourSide } };
}
const T = S().schedule.find(g => !g.isSpring).gameTime + 30 * DAY;
const at = (g) => ({ ...S(), schedule: [g] });
const find = (f, g, extra = {}) => f({ ...at(g), ...extra }, {}, g.endedAt + 60_000, empty);

console.log('The finders');
check('a big night: two homers', find(AG.bigNightCandidate, game({ end: T, us: { hitters: [hit(ours[0], { hr: 2, h: 2 })] } }))?.facts.values.night_line === `${ours[0].name}'s two-homer night`);
check('…ten strikeouts', /10 strikeouts/.test(find(AG.bigNightCandidate, game({ end: T, us: { hitters: [], pitchers: [pit(arm, { k: 10 })] } }))?.facts.values.night_line || ''));
check('…not an ordinary night', !find(AG.bigNightCandidate, game({ end: T })));
check('…not a day and a half later', !AG.bigNightCandidate(at(game({ end: T, us: { hitters: [hit(ours[0], { hr: 2, h: 2 })] } })), {}, T + 30 * H, empty));
const rookie = { ...ours[1], careerStats: {}, stats: { g: 1, ab: 4, h: 1, hr: 1 } };
check('a first: a first homer', find(AG.firstsCandidate, game({ end: T, us: { hitters: [hit(rookie, { h: 1, hr: 1 })] } }), { players: { ...S().players, [rookie.id]: rookie } })?.facts.values.first_line === `${rookie.name}'s first big-league home run`);
check('…not a veteran\'s', !find(AG.firstsCandidate, game({ end: T, us: { hitters: [hit({ ...ours[2], careerStats: { g: 400, h: 300, hr: 40 } }, { h: 1, hr: 1 })] } }), { players: { ...S().players, [ours[2].id]: { ...ours[2], careerStats: { g: 400, h: 300, hr: 40 }, stats: { g: 30, h: 30, hr: 5 } } } }));
const late = new Date(T); late.setHours(23, 50, 0, 0);
check('a late finish at home (extra innings)', /twelve innings/.test(find(AG.lateFinishCandidate, game({ end: late.getTime(), inn: 12 }))?.facts.values.late_why || ''));
check('…not on the road, nor once the late-night orders are in', !find(AG.lateFinishCandidate, game({ end: late.getTime(), home: false, inn: 12 }))
      && !find(AG.lateFinishCandidate, game({ end: late.getTime(), inn: 12 }), { afterGame: { lateOrders: S().seasonNum || 1 } }));
const rain = [{ startT: T - 2 * H, endT: T - H }];
check('a rain check after a long delay at home', /60-minute rain delay/.test(find(AG.rainCheckCandidate, game({ end: T, delays: rain }))?.facts.values.delay_line || ''));
check('…not after a short one', !find(AG.rainCheckCandidate, game({ end: T, delays: [{ startT: T - 2 * H, endT: T - 2 * H + 20 * 60_000 }] })));
let fouls = 0; for (let i = 0; i < 400; i++) if (find(AG.foulBallCandidate, game({ end: T + i * DAY }))) fouls++;
check(`a foul ball in about one home game in twenty (${fouls} of 400)`, fouls >= 8 && fouls <= 36);
const series = [game({ end: T - DAY, us: { hitters: [hit(ours[3], { hbp: 1 })] } }), game({ end: T, us: { hitters: [hit(ours[3], { hbp: 1 })] } })];
const hb = AG.hbpCandidate({ ...S(), schedule: series }, {}, T + 60_000, empty);
check(`hit twice in a series by the same club (${hb?.facts.values.hbp_times})`, hb?.facts.values.hbp_times === 'twice' && hb.extra._aroundClubId === opp.id);
check('…not once', !find(AG.hbpCandidate, game({ end: T, us: { hitters: [hit(ours[3], { hbp: 1 })] } })));
check('torched by one of theirs (four hits)', find(AG.torchedCandidate, game({ end: T, them: { hitters: [hit(theirBat, { h: 4, ab: 5 })] } }))?.extra._aroundPlayerId === theirBat.id);
check('three errors: early work, the weakest glove first', !!find(AG.errorsCandidate, game({ end: T, us: { errors: 3 } }))?.facts.values.glove_player && !find(AG.errorsCandidate, game({ end: T, us: { errors: 2 } })));
const homes = Array.from({ length: 6 }, (_, i) => ({ ...game({ end: T - (6 - i) * DAY, attendance: 20000 + i }), isPlayoff: false }));
const big = { ...game({ end: T, attendance: 31000 }) };
check('our biggest crowd of the season', /31,000 people/.test(AG.crowdRecordCandidate({ ...S(), schedule: [...homes, big] }, {}, T + 60_000, empty)?.facts.values.crowd_line || ''));

// r382 §122.283 a standout spring game: the beat writers (spring only; the season's big night is Marketing's)
const springG = (o) => ({ ...game(o), isSpring: true });
const ss = find(AG.springStarCandidate, springG({ end: T, us: { hitters: [hit(ours[0], { hr: 2, h: 2, rbi: 5 })] } }));
check(`a spring game's two homers and five RBI: the beat writers ("${ss?.facts.values.star_line}")`, ss?.id === 'ag_spring_star' && ss.facts.values.star_line === 'two home runs and five RBI');
check('…not an ordinary spring game, nor a season game', !find(AG.springStarCandidate, springG({ end: T }))
  && !find(AG.springStarCandidate, game({ end: T, us: { hitters: [hit(ours[0], { hr: 2, h: 2, rbi: 5 })] } })));
check('…and the season\'s big night skips a spring game', !find(AG.bigNightCandidate, springG({ end: T, us: { hitters: [hit(ours[0], { hr: 2, h: 2, rbi: 5 })] } })));


// r368 §122.269 ordinary games, and the morning after a home game
const won = (g, us, them, line) => ({ ...g, isPlayoff: false, score: { us, them }, result: us > them ? 'win' : 'loss', ...(line ? { boxScore: { ...g.boxScore, linescore: line } } : {}) });
check('a solid start: six innings, three runs or fewer', /six innings and two runs/.test(find(AG.recoveryCandidate, game({ end: T }))?.facts.values.rec_line || ''));
check('…not five innings, nor four runs', !find(AG.recoveryCandidate, game({ end: T, us: { pitchers: [pit(arm, { ipOuts: 15 })] } })) && !find(AG.recoveryCandidate, game({ end: T, us: { pitchers: [pit(arm, { er: 4 })] } })));
const run = (n, win) => Array.from({ length: n }, (_, i) => won(game({ end: T - (n - 1 - i) * DAY }), win ? 5 : 1, win ? 1 : 5));
const sw = AG.streakCandidate({ ...S(), schedule: [won(game({ end: T - 9 * DAY }), 1, 3), ...run(4, true)] }, {}, T + 60_000, empty);
check('four wins in a row: Marketing', sw?.id === 'ag_streak_win' && sw.facts.values.streak_n === 'four');
check('four losses in a row: the press', AG.streakCandidate({ ...S(), schedule: run(4, false) }, {}, T + 60_000, empty)?.id === 'ag_streak_loss');
check('…not at five', !AG.streakCandidate({ ...S(), schedule: run(5, true) }, {}, T + 60_000, empty));
const ls = { 1: { top: 4, bot: 0 }, 2: { top: 0, bot: 0 }, 3: { top: 0, bot: 2 }, 4: { top: 0, bot: 3 } };
check('a comeback from four down', find(AG.comebackCandidate, won(game({ end: T }), 5, 4, ls))?.facts.values.down_by === 'four');
check('…not a win from two down', !find(AG.comebackCandidate, won(game({ end: T }), 3, 2, { 1: { top: 2, bot: 0 }, 2: { top: 0, bot: 3 } })));
const quietRun = [0, 1, 0].map((r, i) => won(game({ end: T - (2 - i) * DAY }), r, 4));
check('three games of a run or none: the hitting coach', /one run in our last three/.test(AG.quietBatsCandidate({ ...S(), schedule: quietRun }, {}, T + 60_000, empty)?.facts.values.quiet_line || ''));
check('…not when one of them had two', !AG.quietBatsCandidate({ ...S(), schedule: [...quietRun.slice(0, 2), won(game({ end: T }), 2, 4)] }, {}, T + 60_000, empty));
const { crowdFor } = await import('../../engine/FinanceEngine.js');
const fc = crowdFor(S(), 'user', { atMs: T - 3 * H, expected: true }).attendance;
const nextHome = { ...S().schedule.find(g => g.isHome && !g.isSpring), gameTime: T + 2 * DAY, _committed: false, isPlayoff: false };
const fs = AG.flashSaleCandidate({ ...S(), schedule: [game({ end: T, attendance: Math.round(fc * 0.7) }), nextHome] }, {}, T + 60_000, empty);
check('a crowd well under the forecast: a flash sale for the next home game', fs?.extra._flashAt === nextHome.gameTime);
check('…not at the forecast', !AG.flashSaleCandidate({ ...S(), schedule: [game({ end: T, attendance: fc }), nextHome] }, {}, T + 60_000, empty));
check('a hot night (91°F) and a cold one (44°F)', find(AG.weatherNightCandidate, { ...game({ end: T }), weather: { tempF: 91 } })?.angle === 'hot' && find(AG.weatherNightCandidate, { ...game({ end: T }), weather: { tempF: 44 } })?.angle === 'cold');
check('…not a mild one, nor once that kind is set for the season', !find(AG.weatherNightCandidate, { ...game({ end: T }), weather: { tempF: 70 } })
      && !find(AG.weatherNightCandidate, { ...game({ end: T }), weather: { tempF: 91 } }, { afterGame: { hot: S().seasonNum || 1 } }));
check('ten strikeouts at home: the sponsor', /^10$/.test(find(AG.sponsorKsCandidate, game({ end: T, us: { pitchers: [pit(arm, { k: 7 }), pit(arm, { k: 3 })] } }))?.facts.values.k_n || '')
      && !find(AG.sponsorKsCandidate, game({ end: T, home: false, us: { pitchers: [pit(arm, { k: 12 })] } })));
const cap = S().userTeam.finances.market.capacity;
let fullC = 0, thinC = 0; for (let i = 0; i < 300; i++) { if (find(AG.complaintsCandidate, game({ end: T + i * DAY, attendance: cap }))) fullC++; if (find(AG.complaintsCandidate, game({ end: T + i * DAY, attendance: Math.round(cap * 0.5) }))) thinC++; }
check(`complaints likelier with a full house (${fullC} vs ${thinC} of 300)`, fullC > thinC * 2 && thinC > 5 && fullC < 100);
let up = 0; for (let i = 0; i < 100; i++) if (find(AG.tvRatingCandidate, won(game({ end: T + i * DAY }), 9, 1))?.angle === 'up') up++;
check(`the rating up after a big win, often not always (${up} of 100)`, up > 35 && up < 85);
check('…and nothing after a close loss', !find(AG.tvRatingCandidate, won(game({ end: T }), 3, 4)));

console.log('The words');
const parts = AFTER_POOL.flatMap(d => [d.subject, d.preview, ...Object.values(d.parts)].flat()).map(v => typeof v === 'string' ? v : v.text).join(' ');
check(`twenty-seven messages, every one the GM's for a reason, no gendered words (${AFTER_POOL.length})`, AFTER_POOL.length === 27 && AFTER_POOL.every(d => d._gmReason) && !GEN.test(parts));
check('every part has two versions or more (an optional line, as how it went last time, may have one)', AFTER_POOL.every(d => Object.entries(d.parts).every(([k, v]) => k === 'last' || v.length >= 2)));   // (r401 §122.299)

console.log('The answers');
SM.mutate(s => { s.tradeRapport = s.tradeRapport || {}; });
const { rapportOf } = await import('../../engine/TradeEngine.js');
const r0 = rapportOf(S(), opp.id);
SM.mutate(d => { CARD_ACTIONS.club_rapport_down.apply(d, { _aroundClubId: opp.id }, clock.get()); });
check('speaking up about the hit batter costs rapport with that club', rapportOf(S(), opp.id) < r0);
SM.mutate(d => { CARD_ACTIONS.glove_work.apply(d, { _aroundPlayerId: ours[0].id, cardId: 'ag_errors' }, clock.get()); });
check('early work starts a glove plan for the player', (S().developmentPlans || []).some(p => p.playerId === ours[0].id && p.keys.includes('defense')));
SM.mutate(d => { CARD_ACTIONS.scout_stay.apply(d, { _aroundPlayerId: theirBat.id }, clock.get()); });
check('a look at their player puts them on the trade desk\'s list', Number.isFinite(S().players[theirBat.id]._scoutedAt));
SM.mutate(d => { CARD_ACTIONS.late_orders.apply(d, {}, clock.get()); });
check('the late-night orders hold for the season', S().afterGame?.lateOrders === (S().seasonNum || 1));
const { edgesFor } = await import('../../engine/PlayEdges.js').then(m => ({ edgesFor: (st, who) => (st.playEdges || st.edges || []).filter(e => e.who === who) }));
const edgeCount = () => JSON.stringify(S()).split('"fresh"').length;
const e0 = edgeCount();
SM.mutate(d => { CARD_ACTIONS.fresh_arm.apply(d, { _aroundPlayerId: arm.id, cardId: 'ag_recovery' }, clock.get()); });
const e1 = edgeCount();
check('the recovery program gives the starter an edge', e1 > e0);
SM.mutate(d => { CARD_ACTIONS.bat_edge.apply(d, { cardId: 'ag_quiet_bats' }, clock.get()); });
check('the pitch-tracking service gives the lineup an edge', edgeCount() - e1 >= 8);
SM.mutate(d => { CARD_ACTIONS.flash_sale.apply(d, { _flashAt: T + 2 * DAY }, clock.get()); });
const fin = S().userTeam.finances; const saveF = fin.flashSales;
const withSale = crowdFor(S(), 'user', { atMs: T + 2 * DAY, expected: true }).attendance;
SM.mutate(d => { d.userTeam.finances.flashSales = {}; });
const without = crowdFor(S(), 'user', { atMs: T + 2 * DAY, expected: true }).attendance;
SM.mutate(d => { d.userTeam.finances.flashSales = saveF; });
check(`a flash sale brings more people that night (${without} → ${withSale})`, withSale > without || withSale >= cap * 0.99);
SM.mutate(d => { CARD_ACTIONS.weather_comfort.apply(d, { _weatherKind: 'cold' }, clock.get()); });
check('cold-night comforts hold for the season', S().afterGame?.cold === (S().seasonNum || 1));

console.log('Two seasons\' first 60 days');
let games = 0, quiet = 0, homeQuiet = 0, homes2 = 0, perNight = 0, sameGame = 0, spring = 0, springStars = 0, springHomes = 0, springHomeWords = 0;
for (const seed of [3671, 3672]) {
  seedRandom(seed); clock.set(Date.UTC(2026, 10, 13, 15));
  await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
  const first = S().schedule.find(g => !g.isSpring).gameTime;
  await liveUntil(first + 60 * DAY);
  const mail = withHistory(S()).filter(c => c._afterGame || /^ag_(big_night|first|late_finish|rain_check|foul_ball|hbp|torched|errors|crowd_record|recovery|streak_win|streak_loss|comeback|quiet_bats|flash_sale|weather_night|sponsor_ks|complaints|tv_rating|spring_[a-z]+|home_blowout)$/.test(c.cardId));
  spring += mail.filter(c => c.arrivedAtMs < first && !/^ag_spring_/.test(c.cardId)).length;   // (r382 the spring's own; r383 six more)
  springStars += mail.filter(c => /^ag_spring_/.test(c.cardId)).length;
  for (const g of S().schedule.filter(g => g.isSpring && g.isHome && g._committed && g.endedAt)) {
    springHomes++;
    const next = new Date(g.endedAt - 4 * H); next.setDate(next.getDate() + 1); next.setHours(23, 0, 0, 0);
    if (mail.some(c => c.arrivedAtMs > g.endedAt && c.arrivedAtMs < next.getTime())) springHomeWords++;
  }
  const keys = mail.map(c => c._around?.key).filter(Boolean);
  sameGame += keys.length - new Set(keys).size;
  for (const g of S().schedule.filter(g => !g.isSpring && g._committed && g.endedAt && g.gameTime >= first)) {
    const next = new Date(g.endedAt - 4 * H); next.setDate(next.getDate() + 1); next.setHours(23, 0, 0, 0);
    const got = mail.filter(c => c.arrivedAtMs > g.endedAt && c.arrivedAtMs < next.getTime() && (c._around?.key || '').includes(String(g.gameTime)) || (c.arrivedAtMs > g.endedAt && c.arrivedAtMs < next.getTime()));
    games++; if (!got.length) quiet++;
    if (g.isHome) { homes2++; if (!got.length) homeQuiet++; }
    perNight = Math.max(perNight, got.length);
  }
}
console.log(`    ${games} games; after ${games - quiet} of them a word from the game (home: ${homes2 - homeQuiet} of ${homes2})`);
check(`in spring only the spring's own (${springStars} over two springs)`, spring === 0);
check(`after most spring home games, a word (${springHomeWords} of ${springHomes})`, springHomeWords >= springHomes * 0.5);
check('never twice for the same thing', sameGame === 0, `${sameGame}`);
check(`at most two a night (${perNight})`, perNight <= 2);
check('after a good share of games, a word from the game', (games - quiet) / games >= 0.3);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
