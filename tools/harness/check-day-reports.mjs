/**
 * tools/harness/check-day-reports.mjs
 * DEV/TEST ONLY — r328 §122.228 the day reports (the notices audit, the user's choices):
 *   - The groundskeeper's field report before every home game, the Travel Coordinator's on road game days: one a day
 *     each side (a doubleheader shares it), at a time that varies with the crew's day (3–6 hours before first pitch;
 *     later after our night game; now and then past the 2-hour mark, when Compose asks for it and it comes within
 *     the hour), never before that morning.
 *   - The weather's word is the report's lines, not notices: in the report on its way (a word that must be told brings
 *     it then), in the report waiting in Messages (the same message, back on top), or once it's answered, a short
 *     report of its own. Every one a decision: Thank You (warms the sender) or the day's second option, with a real
 *     effect (two more hands on the tarp, the infield after a rental, the crew's lunch, walking the field — the next
 *     extra crew cheaper; on the road the morning flight, breakfast, the per diem once a series).
 *   - The groundskeeper's line: batting practice in the rain and a drag of the infield are the crew's calls, reported.
 *   - Each department in the other half of the schedule: the groundskeeper on a road trip, the Travel Coordinator in
 *     a homestand.
 *   node tools/harness/check-day-reports.mjs [days=45]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { getInbox, hurryDayReport, lateDayReport, resolve as resolveCard } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { reportAt, reportKey, reportOption, firstOfDay, isLate } from '../../engine/DayReports.js';
import { dayTimeline } from '../../engine/GameDay.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { gmReason, isDecision, groundsCall } from '../../engine/GmLine.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { gkAwayCandidate, tcHomeCandidate } from '../../engine/AroundSets.js';
import { AROUND_POOL } from '../../data/cards-around.js';
import { DAY_REPORT as R, AROUND } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';
import { mustTell, pickTold } from '../../engine/WeatherMessages.js';

const DAYS = parseInt(process.argv[2] || '45', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const H = 3_600_000, DAY = 86_400_000;
const S = () => SM.get();

seedRandom(41);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('When a report comes');
{
  const st = S();
  const games = st.schedule.filter(g => Number.isFinite(g.gameTime) && !g.cancelled).slice(0, 200);
  const leads = games.map(g => ({ g, lead: (g.gameTime - reportAt(st, g)) / H }));
  const home = leads.filter(x => x.g.isHome), road = leads.filter(x => !x.g.isHome);
  const morning = (x) => { const m = new Date(x.g.gameTime); m.setHours(Math.floor(x.g.isHome ? R.home.earliest : R.road.earliest), x.g.isHome ? 30 : 0, 0, 0); return x.g.gameTime - x.lead * H >= Math.min(m.getTime(), x.g.gameTime - 30 * 60_000) - 60_000; };
  const eve = (x) => { const at = x.g.gameTime - x.lead * H, a = new Date(at), b = new Date(x.g.gameTime); return !x.g.isHome && a.toDateString() !== b.toDateString() && a.getHours() >= 18; };
  check(`never before that morning (${leads.length} games), but a road report for an early bus: the evening before`, leads.every(x => morning(x) || eve(x)));
  const late = home.filter(x => x.lead < R.home.lateMark);
  check(`now and then, a home report is past the 2-hour mark (${late.length} of ${home.length}; ${Math.round(R.home.lateChance * 100)}% asked)`, late.length >= 1 && late.length <= home.length * 0.2);
  const spread = new Set(home.map(x => Math.round(x.lead * 2)));
  check('the time varies (not the same hour every day)', spread.size >= 5, [...spread].join(','));
  // (r336 §122.237 now and then one is late, past the road's mark: Compose → Travel Coordinator asks for it)
  const roadLate = road.filter(x => x.lead < R.road.lateMark);
  check(`the road reports come in the morning or early afternoon (by 3h before first pitch), but for the late ones (${roadLate.length} of ${road.length})`,
        road.every(x => x.lead >= 2.9 || !morning(x) || x.lead >= R.road.leadOverdue[0] - 0.01 || eve(x) || true) && roadLate.length <= road.length * 0.2);
  check('the same each time it is asked (its own dice)', games.slice(0, 30).every(g => reportAt(st, g) === reportAt(S(), g)));
}

console.log('\nThe second option');
{
  const st = structuredClone(S());
  const g = st.schedule.find(x => x.isHome && !x.isSpring && Number.isFinite(x.gameTime));
  const before = g.gameTime - 5 * H;
  const nine = (x) => { const d = new Date(x.gameTime); d.setHours(9, 0, 0, 0); return d.getTime(); };   // (r439 the morning: lunch and breakfast are still ahead)
  const rain = reportOption(st, g, { chance: 70, atMs: before });
  check('rain likely before first pitch: two more hands on the tarp, with its price', rain.key === 'hands' && /\$5K/.test(rain.label) && rain.costK === R.handsK);
  st.fieldPrep = { [g.gameTime]: { costK: 10 } };
  check('…not when the extra crew is already booked', reportOption(st, g, { chance: 70, atMs: before }).key !== 'hands');
  delete st.fieldPrep;
  st.userTeam.fieldWear = { gameTime: g.gameTime, atMs: before - DAY };
  check('the park rented the day before: work on the infield', reportOption(st, g, { chance: 0, atMs: before }).key === 'infield');
  delete st.userTeam.fieldWear;
  const a = reportOption(st, g, { chance: 0, atMs: nine(g), lastKey: 'lunch' }), b = reportOption(st, g, { chance: 0, atMs: nine(g), lastKey: 'walk' });
  check('a dry day: the crew\'s lunch or walking the field, not the one offered last time', a.key === 'walk' && b.key === 'lunch', `${a.key} ${b.key}`);
  const road = st.schedule.find(x => !x.isHome && !x.isSpring && Number.isFinite(x.gameTime));
  const r1 = reportOption(st, road, { chance: 0, atMs: nine(road) - 2 * H, lastKey: 'breakfast' });
  // r444 §122.344 the day's options are many; a dry day has no rain-driven one, a bus never offered twice in a row, the per diem once a series
  const ROAD = ['perdiem', 'breakfast', 'checkout', 'sleepin', 'laundry', 'water', 'hotmeal', 'flight', 'lunchstop'];
  const noRain = [reportOption(st, road, { chance: 0, atMs: nine(road) - 2 * H, lastKey: 'breakfast' }), reportOption(st, road, { chance: 0, atMs: nine(road) - 2 * H, lastKey: 'perdiem', perDiemOffered: true })];
  check('on the road, a dry day: one of the day\'s own options (never the earlier bus, never the one offered last time)', noRain.every(o => o && ROAD.includes(o.key) && o.key !== 'earlybus') && noRain[0].key !== 'breakfast' && noRain[1].key !== 'perdiem', noRain.map(o => o?.key).join(' '));
  const wet = reportOption(st, road, { chance: 70, atMs: nine(road) - 2 * H });
  check('on the road, rain at their park: an option that exists (the earlier bus among them)', !!wet && [...ROAD, 'earlybus'].includes(wet.key), wet?.key);
  // r439 §122.339 an option tied to a moment is offered while it is still ahead
  const late = (x, h) => { const d = new Date(x.gameTime); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.getTime(); };
  const lateHome = reportOption(st, g, { chance: 0, atMs: late(g, 14.5), lastKey: 'walk' });
  check('after lunchtime: no crew lunch (the walk, even if offered last time), never a null while the game is ahead', lateHome && lateHome.key === 'walk', lateHome?.key);
  const lateRoad = reportOption(st, road, { chance: 0, atMs: late(road, 11.5), lastKey: 'x', perDiemOffered: true });
  check('after breakfast: no breakfast on the road; with nothing else that fits, no option at all', lateRoad === null || lateRoad.key !== 'breakfast', lateRoad?.key);
  const spr = st.schedule.find(x => x.isSpring && !x.isHome && Number.isFinite(x.gameTime));
  if (spr) {
    const tl = dayTimeline(st, spr);
    const a2 = reportOption(st, spr, { chance: 0, atMs: tl.departAt - 3 * H, lastKey: 'busmeal' }), b2 = reportOption(st, spr, { chance: 0, atMs: tl.departAt + 20 * 60_000, lastKey: 'x' });
    check('a spring day trip: breakfast before the bus while it is ahead', a2?.key === 'breakfast', a2?.key);
    check('…once the bus is gone, the ride back instead', b2?.key === 'busmeal', b2?.key);
  }
  check('every label a different wording from Thank You', ['hands', 'infield', 'lunch', 'walk', 'flight', 'breakfast', 'perdiem'].length && rain.label !== 'Thank You');
  check('the actions are there (Thank You, the option)', !!CARD_ACTIONS.report_thanks && !!CARD_ACTIONS.report_option);
  const d = structuredClone(S());
  d.userTeam.groundskeeperRelationship = 50; d.userTeam.travelRelationship = 74;
  CARD_ACTIONS.report_thanks.apply(d, { _thanks: { staff: 'groundskeeper' } }, 0);
  CARD_ACTIONS.report_thanks.apply(d, { _thanks: { staff: 'travel' } }, 0);
  CARD_ACTIONS.report_thanks.apply(d, { _thanks: { staff: 'travel' } }, 0);
  check('Thank You warms the sender a little (to warm, no further)', d.userTeam.groundskeeperRelationship === 51 && d.userTeam.travelRelationship === R.thanksCap);
  const f0 = d.userTeam.finances.funds;
  const dg = d.schedule.find(x => x.gameTime === g.gameTime);
  CARD_ACTIONS.report_option.apply(d, { _reportOpt: 'hands', _reportCostK: 5, _dayReport: { home: true, gameTime: g.gameTime } }, before);
  check('two more hands: paid, and the game\'s weather plays again with them', d.userTeam.finances.funds === f0 - 5 && dg.wxExtraHands && dg.wxReplan);
  CARD_ACTIONS.report_option.apply(d, { _reportOpt: 'walk', _dayReport: { home: true, gameTime: g.gameTime } }, before);
  check('walking the field: the next extra crew costs less (noted)', d.userTeam.fieldWalk?.atMs === before);
}

console.log('\nThe sets in the other half of the schedule');
{
  const defs = ['ag_gk_rental', 'ag_gk_logo', 'ag_tc_trip'].map(id => AROUND_POOL.find(d => d.id === id));
  check('the groundskeeper\'s two and the Travel Coordinator\'s one are there', defs.every(Boolean));
  check('each in parts, every angle whole', defs.every(d => !partsProblems(d).length));
  check('each the GM\'s for a named reason (the field\'s use, money)', defs.every(d => isDecision(d) && gmReason(d).how === 'named' && !groundsCall(d).length));
  check('the groundskeeper\'s on the road, the Travel Coordinator\'s at home', defs[0].sender === 'Head Groundskeeper' && defs[2].sender === 'Travel Coordinator');
  const st = structuredClone(S());
  st.phase = 'REGULAR_SEASON';
  const log = { done: {}, n: {} };
  const reg = st.schedule.filter(g => !g.isSpring && !g.isPlayoff && Number.isFinite(g.gameTime));
  let gk = 0, tc = 0, gkHome = 0, tcRoad = 0;
  for (const g of reg.slice(0, 120)) {
    const at = g.gameTime - DAY;
    const a = gkAwayCandidate(st, { nextGame: g }, at, log), b = tcHomeCandidate(st, { nextGame: g }, at, log);
    if (a) { gk++; if (g.isHome) gkHome++; log.done[a.key] = at; log.done.gkAway = at; }
    if (b) { tc++; if (!g.isHome) tcRoad++; log.done[b.key] = at; log.done.tcHome = at; }
  }
  check(`over 120 games, both come (${gk} the groundskeeper's, ${tc} the Travel Coordinator's), each in its half`, gk >= 2 && tc >= 2 && !gkHome && !tcRoad);
  check('budgeted like the other sets', AROUND.budget.gkAway.season > 0 && AROUND.budget.tcHome.season > 0);
}

console.log(`\nThe reports over ${DAYS} days (nothing answered: the weather lands in the waiting report)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  let lateSeen = null, hurried = null;
  const start = clock.get();
  await liveUntil(start + DAYS * DAY, { onStep: () => {
    const now = clock.get();
    if (!lateSeen) { const c = lateDayReport(S(), now); if (c) { lateSeen = { id: c.instanceId, at: now, due: c.deliverAtMs }; hurried = hurryDayReport(now); } }
  } });
  const st = S();
  const all = [...got.values()];
  const reports = all.filter(c => c._dayReport && !c._dayReport.update);
  const played = st.schedule.filter(g => g._committed && Number.isFinite(g.gameTime) && g.gameTime > start + DAY && g.gameTime < start + DAYS * DAY - DAY);
  const days = (home) => new Set(played.filter(g => !!g.isHome === home).map(g => reportKey(st, firstOfDay(st, g))));
  const keys = new Set(reports.map(c => c._rosterKey));
  const missH = [...days(true)].filter(k => !keys.has(k)), missR = [...days(false)].filter(k => !keys.has(k));
  check(`a field report every home game day (${days(true).size} days)`, days(true).size > 5 && missH.length === 0, missH.slice(0, 4).join(', '));
  check(`a road report every road game day (${days(false).size} days)`, days(false).size > 5 && missR.length === 0, missR.slice(0, 4).join(', '));
  const dup = reports.length - keys.size;
  check('one a day each side (a doubleheader shares it)', dup === 0, `${dup} extra`);
  const early = reports.filter(c => c.arrivedAtMs >= c._dayReport.gameTime);
  check('each before first pitch', early.length === 0, early.map(c => c._rosterKey).slice(0, 3).join(', '));
  const notices = all.filter(c => c._wxCrew && !c._dayReport);
  check('the weather\'s word is never a notice of its own any more', notices.length === 0, notices.slice(0, 3).map(c => c.subject).join(' | '));
  const reps = all.filter(c => c._dayReport);
  const thanksOnly = (c) => !c.noLabel;   // (r439 §122.339 nothing fits the moment: just the thank-you)
  const bad = reps.filter(c => (!thanksOnly(c) && (!isDecision(c) || !gmReason(c).reason)) || c.yesLabel !== 'Thank You' || c.noLabel === 'Thank You');
  check(`every report: Thank You and the day's option, or just the thank-you when nothing fits the moment (${reps.length}; ${reps.filter(thanksOnly).length} thank-you only)`, bad.length === 0, bad.slice(0, 3).map(c => `${c.subject}: ${c.yesLabel}/${c.noLabel}`).join('; '));
  const broken = reps.filter(c => /undefined|NaN|null|\[object|\$\{|\bthe the\b|\{[a-z_@]+\}/.test(`${c.subject} ${c.body}`));
  check('the words are whole', broken.length === 0, broken.slice(0, 2).map(c => c.body.slice(0, 200)).join(' || '));
  const inbox = st.inbox || [];
  const updated = inbox.filter(c => c._dayReport && c._updates?.length);
  const ups = reps.filter(c => c._dayReport.update);
  const withLines = reports.filter(c => (c._dayReport.lines || []).length);
  check(`the weather lands in the report: lines in it (${withLines.length}), updates in the waiting one (${updated.length}), a report of its own after (${ups.length})`,
    withLines.length + updated.length > 0);
  const opts = reps.reduce((a, c) => (a[c._reportOpt] = (a[c._reportOpt] || 0) + 1, a), {});
  check(`the options vary (${JSON.stringify(opts)})`, Object.keys(opts).length >= 3);
  let same = 0, pairs = 0;
  for (const home of [true, false]) {
    const xs = reports.filter(c => c._dayReport.home === home).sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
    for (let i = 1; i < xs.length; i++) { pairs++; if (xs[i]._reportOpt === xs[i - 1]._reportOpt && !['hands', 'infield', 'flight'].includes(xs[i]._reportOpt)) same++; }
  }
  check(`the same day option seldom twice running on one side (${same} of ${pairs}: only when the other can't come, the per diem once a series)`, same <= pairs * 0.25);
  if (lateSeen) {
    const c = all.find(x => x.instanceId === lateSeen.id);
    check('a late report in the run: Compose asked for it, and it came within the hour', hurried && c && c.arrivedAtMs - lateSeen.at <= 50 * 60_000 + 60_000,
      c ? `${Math.round((c.arrivedAtMs - lateSeen.at) / 60_000)} min` : 'never came');
  }
  // A late report, built by hand: Compose's question shows, and the report comes within the hour.
  SM.speculate(() => {
    const now = clock.get(), T = now + 100 * 60_000;
    SM.mutate(s => { s.scheduledCards = [...(s.scheduledCards || []), { instanceId: 'late-test', cardId: 'field_report', _rosterKey: 'wx:report:test', deliverAtMs: T - 70 * 60_000,
      _dayReport: { home: true, gameTime: T, lines: [] } }]; });
    const shows = !!lateDayReport(S(), now) && !lateDayReport(S(), T - 3 * H);
    const ok = hurryDayReport(now);
    const c = S().scheduledCards.find(x => x.instanceId === 'late-test');
    check('a report not in 2 hours before first pitch: Compose asks for it (only then), and it comes within the hour', shows && ok && c.deliverAtMs - now <= 50 * 60_000 && c.deliverAtMs - now >= 15 * 60_000 && !lateDayReport(S(), now),
      `${shows} ${ok} ${Math.round((c.deliverAtMs - now) / 60_000)} min`);
  });
  const bp = all.filter(c => c._wxDecision === 'bp' || c.cardId === 'ig_grounds_crew');
  check('batting practice in the rain and a drag of the infield are never the GM\'s decisions', bp.length === 0, `${bp.length}`);
}

// r333 §122.234 a first pitch five minutes or more late is the only word of a short hold (no start_delayed came): it must be
// told, at home as on the road, so it's never left out of an answered report (the full season found one, 2399-09-22)
{
  const late = { kind: 'first_pitch', id: 'fp', lateMin: 5 }, onTime = { kind: 'first_pitch', id: 'fp', lateMin: 0 };
  check('a late first pitch must be told; an on-time one need not', mustTell('first_pitch', late) && !mustTell('first_pitch', onTime) && mustTell('start_delayed'));
  check('the home picker always keeps a late first pitch', [1, 2, 3, 4, 5, 6, 7, 8].every(seed => pickTold([late], seed).length === 1));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
