/**
 * engine/CardActions.js
 * What a decision card actually does (§71–72).
 *
 * Every card action is one entry: { feasible(state, card), apply(draft, card, atMs) }.
 *   feasible — can it still happen? Checked when the card would be delivered
 *              (an impossible card is never sent) and on every clock step
 *              (a card that can no longer apply is withdrawn, never a ghost).
 *   apply    — carries it out on the draft through the engines that own the
 *              data (DevelopmentEngine, TransactionEngine, RosterEngine,
 *              OffseasonEngine). Returns events.
 *
 * A card names its players through tokens; `card._targetPlayerId` is the first
 * player its text names and `card._tokenPlayers` holds every role it named
 * (e.g. prospect_hitter, drop_hitter, audition_hitter).
 *
 * Pure: never imports StateManager. CardEngine applies inside mutate().
 */

import { changeAtmosphere } from './Atmosphere.js';   // r387 §122.288
import { addEdge } from './PlayEdges.js';   // r368 §122.269
import { AFTER as AFTER_C } from '../data/constants.js';
import { kidsPlan, startKids, parkPlan, parkLineup, restRotation, restRegulars } from './PlayPlans.js';   // r364 §122.265
import { recordGmPromise } from './GmMeetings.js';   // r338 §122.239
import { PLAYER_GROUP, PHASE, ROSTER_LIMITS } from '../data/constants.js';
import { isAvailable } from './PlayerFactory.js';
import { logMove } from './PlayerLog.js';   // r425 §122.323
import { setUnavailable, setCondition, startPlan } from './DevelopmentEngine.js';
import { rosterIsFull, sideOf } from './TransactionEngine.js';
import { applyRosterMutation, eligibleSlotsFor, defaultActiveGroup } from './RosterEngine.js';
import * as Finance from './FinanceEngine.js';
import { marketTerms, contractIsUp } from './OffseasonEngine.js';
import { signToClub, signingTerms } from './MarketEngine.js';
import { queueTrade, adjustRapport } from './TradeEngine.js';
import { eventRand, dice, diceSeed } from './Dice.js';
import { clockNow } from './Clock.js';
import { startWork, workable, isPitcher as pitcherPos, startTeaching, activeTeaching, teachablePositions, startSimGames, activeSimGames, stretchRead } from './PlayerWork.js';
import { activeWork, giveDayOff, givePitcherRest } from './DevelopmentEngine.js';
import { setPitchRole } from './Positions.js';   // r163
import { signBlocker, sign as signFA, claimBlocker, claim as claimWaiver, roomFor } from './FreeAgency.js';   // r168, §122.66
import { completeWatchClaim } from './TransactionEngine.js';   // r204 §122.82
import { reportSummary } from './FaWatch.js';   // r204 §122.82
import { setPenRole } from './Strategy.js';   // r169 (r318: the strategy is the manager's)
import { startPromo, post as postMoney, canSpend } from './FinanceEngine.js';   // r169
import { PROMOTIONS, PROFILE, AROUND as AROUND_C, HOMESTAND_PREP, DAY_REPORT, OWNER_ANSWER } from '../data/constants.js';
import { REL_FIELD } from './Say.js';   // r328 §122.228 (Thank You)
import { toggleStar, canAddStar } from './Starred.js';   // r329 §122.230   // r169, r219, r319, r320
import { drainageLevel, startDrainage } from './FieldCare.js';   // r170
import { homeMorning } from './AwayDays.js';   // r217 §122.96
import { isRetiring, oneMoreOdds, stayOneMore } from './Retirement.js';   // r222 §122.101

const isPitcher = (p) => ['SP', 'RP'].includes(p?.pos);
const ours = (st, id) => !!id && (st.userTeam.rosterIds || []).includes(id) && st.players[id]?.teamId === 'user';
const role = (card, r) => card._tokenPlayers?.[r] || null;
const starting = (st) => new Set((st.userTeam.lineupSlots || []).map(s => s.playerId).filter(Boolean));
const slotOf = (st, id) => (st.userTeam.lineupSlots || []).findIndex(s => s.playerId === id);
const REGULAR = new Set([PHASE.REGULAR_SEASON, PHASE.ALL_STAR_BREAK, PHASE.TRADE_DEADLINE]);

// ─────────────────────────────────────────────────────────────
// COVERAGE
// ─────────────────────────────────────────────────────────────

/**
 * canSpare(state, playerId)
 * Could the club play without him for a few games? A hitter needs a healthy
 * bench bat; a starter, five other healthy starters (rotation or bench); a
 * reliever, four other healthy arms.
 */
export function canSpare(state, playerId) {
  const u = state.userTeam;
  const p = state.players[playerId];
  if (!p) return false;
  const mine = (u.rosterIds || []).map(id => state.players[id]).filter(x => x && x.id !== playerId && isAvailable(x));
  if (!isPitcher(p)) {
    const st = starting(state);
    return mine.some(x => x.group === PLAYER_GROUP.BENCH_HITTERS && !st.has(x.id));
  }
  if (p.pos === 'SP' && p.group === PLAYER_GROUP.STARTING_PITCHERS) {
    return mine.filter(x => x.pos === 'SP' && [PLAYER_GROUP.STARTING_PITCHERS, PLAYER_GROUP.PITCHER_BENCH].includes(x.group)).length >= 5;
  }
  return mine.filter(x => [PLAYER_GROUP.BULLPEN, PLAYER_GROUP.PITCHER_BENCH].includes(x.group)).length >= 4;
}

const awayOk = (st, c) => {
  const p = st.players[c._targetPlayerId];
  return ours(st, c._targetPlayerId) && isAvailable(p) && canSpare(st, p.id);
};

// ─────────────────────────────────────────────────────────────
// ACTIONS
// ─────────────────────────────────────────────────────────────

const away = (reasonOf, defaultGames) => ({
  feasible: awayOk,
  apply(d, c, atMs) {
    const raw = c._raw || {};
    const reason = reasonOf(raw);
    const games = c._actionGames || raw._restGames || defaultGames;
    return [setUnavailable(d, c._targetPlayerId, { reason, games }, atMs)].filter(Boolean);
  },
});

const restReason = (raw) => raw.tag === 'DISCIPLINE' ? 'suspended' : raw.tag === 'HEALTH' ? 'illness' : 'rest';

const train = {
  feasible: awayOk,
  apply(d, c, atMs) {
    const raw = c._raw || {};
    const id = c._targetPlayerId;
    return [
      setUnavailable(d, id, { reason: 'training', games: raw._trainGames || 3 }, atMs),
      startPlan(d, id, { gain: raw._trainGain || 2, focus: raw._trainFocus || null, source: c.cardId }, atMs)
        && { type: 'DEV_STARTED', playerId: id },
    ].filter(Boolean);
  },
};

/**
 * r159 §122.31 work the GM asked for: a coach's (tweaks or days away) or Scouting/Dev's program.
 * Feasible while the player is ours and here, whoever does the work is free, the skill isn't already
 * being worked on, and — when it takes days away — the club can spare him.
 */
/** r166 §122.35 the Bench Coach teaches a position (free, in practice; one player at a time). */
const teach = {
  feasible(st, c) {
    const raw = c._raw || {}, p = st.players[c._targetPlayerId];
    return workable(st, p) && !activeTeaching(st) && teachablePositions(p).includes(raw._teachPos);
  },
  apply: (d, c, atMs) => startTeaching(d, { playerId: c._targetPlayerId, pos: c._raw?._teachPos, odds: c._raw?._teachOdds ?? 0.6 }, atMs),
};

/** r316 §122.211 the advance scout's full package (ag_scout): the report on this opponent covers the series (§90). */
const scoutSeries = {
  feasible: () => true,   // (the series is the delivery's: _scoutTeamId is set once the message is made)
  apply(d, c, atMs) {
    if (!c._scoutTeamId) return [];
    const prev = d.userTeam.advanceReports?.[c._scoutTeamId];
    d.userTeam.advanceReports = { ...(d.userTeam.advanceReports || {}),
      [c._scoutTeamId]: { coversThroughMs: Math.max(prev?.coversThroughMs || 0, c._scoutCoversMs || 0), boughtAtMs: atMs } };
    return [];
  },
};

// ── r319 §122.217 the new sets' actions ──────────────────────────────────────

/** The visiting club's favor: yes earns rapport with that club for trade talks; no costs a little. */
const visitorFavor = (yes) => ({
  feasible: () => true,
  apply(d, c) {
    const id = c._aroundClubId;
    if (id) adjustRapport(d, id, yes ? AROUND_C.visitors.rapportYes : AROUND_C.visitors.rapportNo);
    return [];
  },
});

/** r327 §122.227 the home club asked a favor on the road: rapport with them (as the visitors' at our park). */
/**
 * r328 §122.228 Thank You: the message's sender, a little warmer (a staff member's or a department's relationship; the
 * day reports' groundskeeper and Travel Coordinator). Letting it lapse costs nothing.
 */
const _relClamp = (v) => Math.max(0, Math.min(100, v));
export function warmSender(d, t, n, cap = 100) {
  if (!t || !n) return;
  const u = d.userTeam;
  const up = (v) => (v >= cap ? v : Math.min(cap, _relClamp(v + n)));   // (a thank-you warms; it doesn't make a friend by itself)
  if (t.staff && REL_FIELD[t.staff]) { u[REL_FIELD[t.staff]] = up(u[REL_FIELD[t.staff]] ?? 50); return; }
  const person = t.staff ? u.coachingStaff?.[t.staff] : null;
  if (person && !person.vacant) person.relationship = up(person.relationship ?? 50);
}
const thanks = { feasible: () => true, apply(d, c) { warmSender(d, c._thanks || c._raw?._thanks, DAY_REPORT.thanksRel, DAY_REPORT.thanksCap); return []; } };   // (r330 a data message names it in its definition)

/** r328 §122.228 the day report's second option (DayReports.reportOption): what it pays for, and what it does. */
const reportOption = {
  feasible: () => true,
  apply(d, c, atMs) {
    const u = d.userTeam, R = DAY_REPORT, gt = c._dayReport?.gameTime;
    const g = (d.schedule || []).find(x => x.gameTime === gt && !x._committed && !x.cancelled);
    const pay = (label) => { if (c._reportCostK) postMoney(u.finances, -c._reportCostK, c._dayReport?.home ? 'facilities' : 'travel', label, atMs); };
    const morale = (n) => { u.morale = Math.max(0, Math.min(100, (u.morale ?? 50) + n)); };
    switch (c._reportOpt) {
      case 'hands':   // (before first pitch: the game's weather plays again with them, as the crew's own extra hands)
        if (!g || (g.plays?.length && (g.livePlayIndex || 0) > 0) || g.wxExtraHands) return [];
        pay('Extra hands on the tarp'); g.wxExtraHands = true; g.wxSayAt = atMs; g.wxReplan = true; return [];
      case 'infield':
        if (u.fieldWear?.gameTime !== gt) return [];
        pay('Extra work on the infield'); delete u.fieldWear; return [];
      case 'lunch': pay('Lunch for the grounds crew'); warmSender(d, { staff: 'groundskeeper' }, R.lunchRel, R.treatCap); return [];
      case 'walk': u.fieldWalk = { atMs }; return [];   // (the next extra crew costs less: WeatherCards.deliverFieldPrepCard)
      case 'flight': pay('A hotel night, leaving in the morning'); morale(R.flightMorale); return [];
      case 'breakfast': pay('Team breakfast on the road'); warmSender(d, { staff: 'travel' }, R.breakfastRel, R.treatCap); return [];
      case 'perdiem': pay('A bigger per diem on the road'); morale(R.perDiemMorale); return [];
      case 'busmeal': pay('A meal on the bus home'); morale(R.busMealMorale); return [];   // r356 §122.257
      // r444 §122.344 the road's situations: a small cost and a little morale
      case 'earlybus': pay('An earlier bus, ahead of the rain'); morale(R.roadMorale); return [];
      case 'lunchstop': pay('A lunch stop on the ride'); morale(R.roadMorale); return [];
      case 'water': pay('Extra water and ice'); morale(R.roadMorale); return [];
      case 'sleepin': pay('Breakfast held for a late wake-up'); morale(R.roadMorale); return [];
      case 'laundry': pay('Laundry service on the road'); morale(R.roadMorale); return [];
      case 'hotmeal': pay('A hot meal after the game'); morale(R.roadMorale); return [];
      case 'checkout': pay('A late checkout on getaway day'); morale(R.checkoutMorale); return [];
      default: return [];
    }
  },
};

/**
 * r329 §122.230 a result's next step (Results.step): praise (its morale is the card's yesEffect), shop the player (the
 * scouting director calls around: a Compose reply), star a player who left (Starred).
 */
const resultOption = {
  feasible(st, c) {
    const p = st.players[c._targetPlayerId];
    if (c._resultOpt === 'shop') return !!p && p.teamId === 'user';
    if (c._resultOpt === 'star') return !!p && p.teamId !== 'user';
    return true;
  },
  apply(d, c, atMs) {
    const p = d.players[c._targetPlayerId];
    const u = d.userTeam, trust = (n) => { u.ownerTrust = Math.max(0, Math.min(100, (u.ownerTrust ?? 60) + n)); };
    // r331 §122.232 the owner's words (the no side names its own: _resultOptNo)
    const k = c.choice === 'no' ? c._resultOptNo : c._resultOpt;
    if (k === 'wx_standing') { u.wxStanding = true; return []; }
    if (k === 'owner_own') { trust(OWNER_ANSWER.own); return []; }
    if (k === 'owner_plan') { trust(OWNER_ANSWER.plan); return []; }
    if (k === 'owner_stand') { const w = u.wins || 0, l = u.losses || 0; trust(w >= l ? OWNER_ANSWER.standWin : OWNER_ANSWER.standLose); return []; }
    if (c._resultOpt === 'shop' && p) return [{ type: 'SCHEDULE_COMPOSE', topic: 'sc_shop', channel: 'scouting', label: `What could we get for ${p.name}?`, arg: { playerId: p.id }, atMs }];
    if (c._resultOpt === 'star' && p && !d.starred?.[p.id]) toggleStar(d, p.id, atMs);
    return [];
  },
};

/**
 * r330 §122.231 a word with a club we have history with (riv_new, riv_series): a call to their GM (warmer: rapport),
 * mending it after something that stung, or talking the series up with the press (the crowd, at a little cost with them).
 */
const rivalWord = {
  feasible: () => true,
  apply(d, c) {
    const id = c._aroundClubId, R = AROUND_C.rivalWord;
    if (!id) return [];
    const w = c._rivalWord || 'call';
    if (w === 'press') { changeAtmosphere(d, R.pressAtmo, { source: 'answer', card: c }); adjustRapport(d, id, R.pressRapport); }   // (r387 §122.288)
    else adjustRapport(d, id, w === 'mend' ? R.mend : w === 'wish' ? R.wish : R.call);
    return [];
  },
};

const hostsFavor = (yes) => ({
  feasible: () => true,
  apply(d, c) {
    const id = c._aroundClubId;
    if (id) adjustRapport(d, id, yes ? AROUND_C.hosts.rapportYes : AROUND_C.hosts.rapportNo);
    return [];
  },
});

/** The scout's extra day: the player goes on the list the trade desk works from (scouted, as a report would). */
const scoutStay = {
  feasible: () => true,   // (the player is the delivery's: _aroundPlayerId is set once the message is made; apply guards)
  apply(d, c, atMs) {
    const p = d.players[c._aroundPlayerId];
    if (p) p._scoutedAt = atMs;
    return [];
  },
};

/** An injured player travels with the team: the rehab away from the training room runs slower. */
const ilTravel = {
  feasible: () => true,   // (as above; apply guards: still on the IL)
  apply(d, c) {
    const p = d.players[c._aroundPlayerId];
    if (p?.injury?.status === 'il' && Number.isFinite(p.injury.eligibleAt)) {
      p.injury = { ...p.injury, eligibleAt: p.injury.eligibleAt + AROUND_C.ilTravel.slowerDays * 86_400_000, traveled: true };
    }
    return [];
  },
};

/** r332 §122.233 the groundskeeper's off-day project: the field ready for rain for less (the walk's discount, WeatherCards),
 *  a worn infield fixed, and the crew warmer. */
const fieldProject = {
  feasible: () => true,
  apply(d, c, atMs) {
    d.userTeam.fieldWalk = { atMs };
    delete d.userTeam.fieldWear;
    warmSender(d, { staff: 'groundskeeper' }, 2, DAY_REPORT.treatCap);
    return [];
  },
};

/** The empty park rented out on an off day: the next home game's infield takes the wear (FieldCare.fieldFor). */
const rentPark = {
  feasible: () => true,
  apply(d, c, atMs) {
    const next = (d.schedule || []).find(g => g && g.isHome && !g._committed && g.gameTime > atMs && !g.isSpring);
    if (next) d.userTeam.fieldWear = { gameTime: next.gameTime, atMs };
    return [];
  },
};

/**
 * r320 §122.219 a local vendor's stand for the homestand on a share of its sales (the flat fee declined): its cut of each
 * home game's crowd (FinanceEngine.homeGate), set to beat the flat fee by HOMESTAND_PREP.vendorEdge at the forecast.
 */
const vendorShare = {
  feasible: () => true,
  apply(d, c, atMs) {
    const fin = d.userTeam?.finances, sched = d.schedule || [];
    const i = sched.findIndex(g => g && !g._committed && g.gameTime > atMs && !g.isSpring);
    if (!fin?.market || i < 0 || !sched[i].isHome) return [];
    let games = 0;
    for (let j = i; j < sched.length && sched[j]?.isHome && !sched[j].isPlayoff; j++) games++;
    const crowd = Finance.crowdFor(d, 'user', { atMs: sched[i].gameTime, expected: true })?.attendance || fin.market.capacity * 0.7;
    const flatK = c._revenueK || 30;
    fin.vendorShare = { gamesLeft: games, perFanUsd: Math.round(flatK * 1000 * HOMESTAND_PREP.vendorEdge / (crowd * games) * 100) / 100, flatK, atMs };
    return [];
  },
};

/** Playoff merchandise ordered for a round: paid now (the card's cost); it sells if we advance (StretchStory). */
const postMerch = {
  feasible: () => true,
  apply(d, c) {
    const season = d.seasonNum || 1;
    if (c._merchRound) d.postMerch = { ...(d.postMerch || {}), [`${season}:${c._merchRound}`]: { season, round: c._merchRound, costK: c._budgetCost || 0 } };
    return [];
  },
};

/** How the round's merchandise sold (the news's money is the card's): the order is settled. */
const merchSettled = {
  feasible: () => true,
  apply(d, c) {
    const k = `${d.seasonNum || 1}:${c._merchRound}`;
    if (d.postMerch?.[k]) d.postMerch = { ...d.postMerch, [k]: { ...d.postMerch[k], settled: true } };
    return [];
  },
};

// ── r322 §122.221 promotion nights (AroundSets.js) ───────────────────────────

/** The night is on: finances.promoNights[gameTime] (FinanceEngine.crowdFor adds its crowd that night). */
const promoNight = {
  feasible: () => true,   // (the night is the delivery's: _promoGameTime is set once the message is made; apply guards)
  apply(d, c) {
    const fin = d.userTeam?.finances, t = c._promoGameTime;
    if (!fin || !Number.isFinite(t)) return [];
    const nights = {};
    for (const [k, v] of Object.entries(fin.promoNights || {})) if (v?.season === (d.seasonNum || 1)) nights[k] = v;   // (this season's only)
    const p = c._promoPlayerId ? d.players[c._promoPlayerId] : null;
    nights[t] = { season: d.seasonNum || 1, kind: c._promoKind, playerId: c._promoPlayerId || null, playerName: p?.name || null,
                  fill: c._promoFill || 0, costK: c._promoCostK || c._budgetCost || 0 };
    fin.promoNights = nights;
    return [];
  },
};
/** A change to a planned night (the order step): `fn(night)`. */
const promoChange = (fn) => ({
  feasible: () => true,
  apply(d, c) {
    const n = d.userTeam?.finances?.promoNights?.[c._promoGameTime];
    if (n) fn(n);
    return [];
  },
});

/** r167 §122.35 the pitching coach's sim games: a reliever stretched out (one at a time). */
const simGames = {
  feasible(st, c) { const r = stretchRead(st, c._targetPlayerId); return !!r && r.need > 0 && !activeSimGames(st); },
  apply: (d, c, atMs) => startSimGames(d, { playerId: c._targetPlayerId }, atMs),
};

/** r168 §122.35 a free agent working out at a spot we need: sign (the card names who'd make room). */
const faPosSign = {
  feasible: (st, c) => !signBlocker(st, c._targetPlayerId, c._pick || null) || (!!roomFor(st, st.players[c._targetPlayerId]).needsDrop && !c._pick && !signBlocker(st, c._targetPlayerId, roomFor(st, st.players[c._targetPlayerId]).candidates[0]?.player.id || null)),
  apply: (d, c, atMs) => signFA(d, c._targetPlayerId, atMs, c._pick || null),
};

/** §122.66 a claim on the next-best player on waivers (after another club won the one we wanted). */
const claimNext = {
  feasible: (st, c) => !st.players[c._targetPlayerId]?._userClaim && (!claimBlocker(st, c._targetPlayerId, c._pick || null)
    || (!!roomFor(st, st.players[c._targetPlayerId]).needsDrop && !c._pick && !claimBlocker(st, c._targetPlayerId, roomFor(st, st.players[c._targetPlayerId]).candidates[0]?.player.id || null))),
  apply: (d, c) => { claimWaiver(d, c._targetPlayerId, c._pick || null); return [{ type: 'WAIVER_CLAIM_ENTERED', playerId: c._targetPlayerId }]; },
};

/**
 * r169 how the club plays (the batting order, the running game, the hook): the choice the GM tapped.
 * r318 §122.214–215 the line: these are the manager's (his style, his order), so the GM no longer sets them. Kept as
 * a no-op so a reply already in a save from before r318 still resolves; no new message asks it.
 */
const pickOf = (c) => c._pick || c._choices?.[0]?.key || '';
const strategy = {
  feasible: (st) => !!st.userTeam,
  apply: () => [],
};

/** r169 a bullpen role the GM gives one pitcher (or hands back to the manager). */
const penRole = {
  feasible: (st, c) => { const p = st.players[c._targetPlayerId]; return !!p && p.teamId === 'user' && ['SP', 'RP'].includes(p.pos); },
  apply: (d, c) => { setPenRole(d.userTeam, c._targetPlayerId, c._raw?._penRole); return []; },
};

/** r169 the Ticket Office's promotion for the next homestand. */
const promoOf = (c) => { const k = pickOf(c).replace(/^promo:/, ''); return PROMOTIONS[k] ? { k, ...PROMOTIONS[k] } : null; };
const ticketPromo = {
  feasible: (st, c) => {
    const pr = promoOf(c), fin = st.userTeam?.finances;
    return !!pr && !!fin && !(fin.promo?.gamesLeft > 0) && canSpend(st, pr.costPerGameK * pr.games);
  },
  apply: (d, c, atMs) => {
    const pr = promoOf(c), u = d.userTeam, fin = u.finances;
    startPromo(fin, { price: pr.price, fill: pr.fill, homeGames: pr.games });
    if (pr.costPerGameK) postMoney(fin, -pr.costPerGameK * pr.games, 'events', `${pr.label} promotion`, atMs);
    changeAtmosphere(d, pr.atmo || 0, { source: 'answer', card: c, kind: 'deals', atMs });   // (r387 §122.288)
    return [];
  },
};

/** r170 the extra grounds crew for one home game (the groundskeeper's message, or Compose). */
const fieldPrep = {
  feasible: (st, c) => {
    const gt = c._fieldGameTime, g = (st.schedule || []).find(x => x.gameTime === gt && x.isHome && !x._committed && !x.cancelled);
    return !!g && !st.fieldPrep?.[gt] && canSpend(st, c._fieldCostK || 0);
  },
  apply: (d, c, atMs) => {
    const gt = c._fieldGameTime;
    d.fieldPrep = { ...(d.fieldPrep || {}), [gt]: { costK: c._fieldCostK || 0, atMs } };
    if (c._fieldCostK) postMoney(d.userTeam.finances, -c._fieldCostK, 'facilities', 'Extra grounds crew', atMs);
    // (the game's weather is worked out again with the crew, if it already was)
    const g = (d.schedule || []).find(x => x.gameTime === gt);
    if (g?.wx && !g.plays?.length) g.wx = null;
    return [];
  },
};

/** r170 new drainage for the field: done over a road trip, it counts from the day it's ready. */
const fieldDrainage = {
  feasible: (st, c) => !!c._drainage && drainageLevel(st) < c._drainage.level && !st.userTeam?.fieldWork && canSpend(st, c._drainage.costK || 0),
  apply: (d, c, atMs) => {
    const w = c._drainage;
    startDrainage(d, { level: w.level, startAt: w.startAt, readyAt: w.readyAt });
    postMoney(d.userTeam.finances, -(w.costK || 0), 'facilities', 'Field drainage', atMs);
    return [];
  },
};

const work = {
  feasible(st, c) {
    const raw = c._raw || {}, p = st.players[c._targetPlayerId];
    if (!workable(st, p) || p.isInjured || !isAvailable(p)) return false;
    const busy = activeWork(st, raw._workOwner);
    if (busy) return false;
    if ((st.developmentPlans || []).some(x => x.status === 'active' && x.playerId === p.id && x.keys.includes(raw._workSkill))) return false;
    return !(raw._workDays > 0) || canSpare(st, p.id);
  },
  apply(d, c, atMs) {
    const raw = c._raw || {};
    return startWork(d, { playerId: c._targetPlayerId, skill: raw._workSkill, owner: raw._workOwner, days: raw._workDays || 0,
                          gain: raw._workGain, source: raw._workSource || c.cardId }, atMs);
  },
};

/**
 * r251 §122.130 the Bench Coach's "who should we work on": the player the GM picked from the list, with the work
 * the reply described for them (the coach's or the complex's), its cost out of club funds.
 */
const whoWork = {
  feasible(st, c) {
    const id = pickOf(c), w = c._whoWorks?.[id], p = st.players[id];
    if (!w || !workable(st, p) || p.isInjured || !isAvailable(p)) return false;
    if (activeWork(st, w.owner)) return false;
    if ((st.developmentPlans || []).some(x => x.status === 'active' && x.playerId === p.id && x.keys.includes(w.skill))) return false;
    return !(w.days > 0) || canSpare(st, p.id);
  },
  apply(d, c, atMs) {
    const id = pickOf(c), w = c._whoWorks[id];
    if (w.costK) postMoney(d.userTeam.finances, -w.costK, 'cards', `${w.owner === 'program' ? 'Development program' : 'Focused work'}: ${d.players[id]?.name || ''}`, atMs);
    return startWork(d, { playerId: id, skill: w.skill, owner: w.owner, days: w.days || 0, gain: w.gain, source: w.source }, atMs);
  },
};

/** r159 §122.31 a day off the GM asked for: the hitter sits the next game (his wear clears). */
/** r161 §122.33 rest for one of our arms: a starter skips his next turn, a reliever is down two days. */
const armRest = {
  feasible: (st, c) => { const p = st.players[c._targetPlayerId]; return workable(st, p) && pitcherPos(p) && isAvailable(p); },
  apply: (d, c, atMs) => [givePitcherRest(d, c._targetPlayerId, atMs)].filter(Boolean),
};

const dayOff = {
  feasible: (st, c) => { const p = st.players[c._targetPlayerId]; return workable(st, p) && !pitcherPos(p) && isAvailable(p) && canSpare(st, p.id); },
  apply: (d, c, atMs) => [giveDayOff(d, c._targetPlayerId, atMs)].filter(Boolean),
};

/** In-season extension: the new deal starts when the current one ends. */
const extend = {
  feasible: (st, c) => {
    const p = st.players[c._targetPlayerId];
    // §78: no fee — the extension's cost is the raise, and ownership has to tolerate it.
    return ours(st, c._targetPlayerId) && contractIsUp(p, st.seasonNum || 1) && !p.pendingContract && !p._willWalk
      && !isRetiring(st, p)   // r222 §122.101 a player planning to retire isn't asking for a deal (the veteran arc is the way)
      && Finance.canAddSalary(st, Math.max(0, marketTerms(st, p).salary - (p.contractSalary || 0)));
  },
  apply(d, c, atMs) {
    const p = d.players[c._targetPlayerId];
    const t = marketTerms(d, p);
    p.pendingContract = { salary: t.salary, years: t.years, signedSeason: d.seasonNum || 1 };
    logMove(d, p.id, 'extended', { to: 'user', years: t.years }, atMs ?? clockNow());   // r425 §122.323
    return [{ type: 'EXTENDED', playerId: p.id, terms: t }];
  },
};

/** No extension: he plays out the season and leaves as a free agent. */
const letWalk = {
  feasible: extend.feasible,
  apply(d, c) {
    const p = d.players[c._targetPlayerId];
    p._willWalk = true;
    return [{ type: 'WILL_WALK', playerId: p.id }];
  },
};

/** §122 retired with the farm (spring keepers, farm call-ups): never feasible, so their cards never go out. */
const springFlag = () => ({ feasible: () => false, apply: () => [] });
const callupHitter = { feasible: () => false, apply: () => [] };

/** A bench bat takes the named starter's lineup spot (the starter sits). */
const audition = {
  feasible: (st, c) => {
    const s = c._targetPlayerId, b = role(c, 'audition_hitter');
    const i = slotOf(st, s);
    return ours(st, s) && ours(st, b) && i >= 0 && isAvailable(st.players[b]) && !starting(st).has(b)
      && eligibleSlotsFor(st.players[b]).includes(st.userTeam.lineupSlots[i].slot);
  },
  apply(d, c) {
    const i = slotOf(d, c._targetPlayerId);
    d.userTeam.lineupSlots[i].playerId = role(c, 'audition_hitter');
    delete d.userTeam.lineupSlots[i].emergency;
    return [{ type: 'LINEUP_CHANGE', playerId: role(c, 'audition_hitter'), replaced: c._targetPlayerId }];
  },
};

/** The named fielder becomes the DH; the DH (or the best bench option) takes his spot. */
const moveToDH = {
  feasible: (st, c) => {
    const id = c._targetPlayerId;
    const i = slotOf(st, id);
    const slots = st.userTeam.lineupSlots || [];
    if (!ours(st, id) || i < 0 || slots[i].slot === 'DH') return false;
    return !!_dhReplacement(st, slots[i].slot);
  },
  apply(d, c) {
    const slots = d.userTeam.lineupSlots;
    const id = c._targetPlayerId;
    const i = slotOf(d, id);
    const dhI = slots.findIndex(s => s.slot === 'DH');
    const rep = _dhReplacement(d, slots[i].slot);
    slots[dhI].playerId = id;
    slots[i].playerId = rep.id;
    delete slots[i].emergency; delete slots[dhI].emergency;
    return [{ type: 'LINEUP_CHANGE', playerId: id, slot: 'DH' }];
  },
};
function _dhReplacement(st, slot) {
  const dh = (st.userTeam.lineupSlots || []).find(s => s.slot === 'DH')?.playerId;
  const cur = st.players[dh];
  if (cur && isAvailable(cur) && eligibleSlotsFor(cur).includes(slot)) return cur;
  const sts = starting(st);
  return (st.userTeam.rosterIds || []).map(id => st.players[id])
    .filter(p => p && p.group === PLAYER_GROUP.BENCH_HITTERS && !sts.has(p.id) && isAvailable(p) && eligibleSlotsFor(p).includes(slot))
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0] || null;
}

/** A reliever with a starter's stamina joins the rotation; the weakest starter goes to the pen. */
const bpToRotation = {
  feasible: (st, c) => {
    const p = st.players[c._targetPlayerId];
    return ours(st, p?.id) && isAvailable(p) && p.group === PLAYER_GROUP.BULLPEN
      && (p.subRatings?.stamina || 0) >= 55 && (st.userTeam.rotation?.order || []).length >= 1;
  },
  apply(d, c) {
    const p = d.players[c._targetPlayerId];
    const order = d.userTeam.rotation.order;
    const out = order.map(id => d.players[id]).filter(Boolean).sort((a, b) => (a.ovr || 0) - (b.ovr || 0))[0];
    if (out) {
      order[order.indexOf(out.id)] = p.id;
      out.group = PLAYER_GROUP.BULLPEN; setPitchRole(out, 'RP');
    } else order.push(p.id);
    p.group = PLAYER_GROUP.STARTING_PITCHERS; setPitchRole(p, 'SP');
    return [{ type: 'ROLE_CHANGE', playerId: p.id, to: 'SP', replaced: out?.id || null }];
  },
};

const sickStart = {
  feasible: (st, c) => ours(st, c._targetPlayerId) && isAvailable(st.players[c._targetPlayerId]),
  apply: (d, c) => [setCondition(d, c._targetPlayerId, { subRating: 'stuff', amount: 5, games: 1, reason: 'sick', lead: 'Pitching sick', what: 'pitching sick' })].filter(Boolean),
};

// ─────────────────────────────────────────────────────────────
// OUTSIDE PLAYERS (§73)
// ─────────────────────────────────────────────────────────────

const DAY = 86_400_000;
const TRIP_FOLLOW_THROUGH_K = 300;   // a workout plus a typical international bonus
const isFA = (st, id) => st.players[id]?.group === PLAYER_GROUP.FREE_AGENT;

// Money is the real limit on adding players (§74): salaries must fit under the
// payroll cap (a player optioned to make room comes off it), bonuses under the
// operating budget that's left.
// §78 Club Funds: added salary must fit what the owner will tolerate over his
// payroll target (FinanceEngine.canAddSalary); money spent now must fit the
// funds (canSpend — a happy owner lets them dip a little).
const salaryOf = (st, id) => st.players[id]?.contractSalary || 0;
// Room on the incoming player's side (§76). A player who goes down to make it
// frees his salary only on a minor-league deal — a major-league contract is
// paid in the farm too (§78).
const affords = (st, addK, outId = null, side = null) => Finance.canAddSalary(st, addK,
  outId && fullFor(st, side) ? salaryOf(st, outId) : 0);
const spends = (st, k) => Finance.canSpend(st, k);
const payBonus = (d, k, label, atMs) => { if (k) Finance.post(d.userTeam.finances, -k, 'bonus', label, atMs); };
const fullFor = (st, side = null) => rosterIsFull(st, 'user', side);
const between = (lo, hi) => lo + eventRand() * (hi - lo);

/** A veteran who wants to start: signs and reports to the bench (r153), for the GM to move in; the weakest bench bat goes down. */
const signStarter = {
  feasible: (st, c) => isFA(st, role(c, 'acq_hitter')) && REGULAR_OR_SPRING.has(st.phase)
    && (!fullFor(st, 'hitter') || reserveChoices(st, 'hitter', 99).some(x => !c._pick || x.id === c._pick))   // r429 §122.327 the GM names who goes
    && affords(st, signingTerms(st, st.players[role(c, 'acq_hitter')]).salary, fullFor(st, 'hitter') ? (c._pick || reserveChoices(st, 'hitter', 1)[0]?.id) : null, 'hitter'),
  apply(d, c, atMs) {
    const id = role(c, 'acq_hitter');
    const p = d.players[id];
    if (p?._startAt) p._startAt = undefined;   // r153 no longer set; cleared on older saves
    // r153 they report to the bench; the GM moves them into the lineup.
    return signToClub(d, id, 'user', atMs, { displaceId: dropFor(d, c, 'hitter') });
  },
};

/**
 * A young find signs (bonus) and joins our roster (§122 — there's no farm).
 * With his side of the 28 full, our lowest-rated reserve there (not in the
 * lineup or the rotation) goes on waivers to make room.
 */
const signProspect = (r) => ({
  feasible: (st, c) => isFA(st, role(c, r))
    && (!rosterIsFull(st, 'user', sideOf(st.players[role(c, r)])) || !!weakestReserve(st, sideOf(st.players[role(c, r)])))
    && (c.cardId === 'sc3_fail' || spends(st, signingTerms(st, st.players[role(c, r)]).bonus || 0)),
  apply(d, c, atMs) {
    const id = role(c, r);
    const t = signingTerms(d, d.players[id]);
    const displaceId = dropFor(d, c, sideOf(d.players[id]));
    const ev = signToClub(d, id, 'user', atMs, { terms: t, displaceId });
    if (ev.length && c.cardId !== 'sc3_fail') payBonus(d, t.bonus || 0, `Signing bonus — ${d.players[id]?.name}`, atMs);
    return ev;
  },
});

/**
 * weakestReserve(st, side) — §122 our lowest-rated healthy active player on
 * one side of the roster who isn't in the lineup or the rotation: who goes
 * when a signing needs his spot. null when every one of them plays.
 */
export function weakestReserve(st, side) {
  return reserveChoices(st, side, 1)[0] || null;
}

/** r431 §122.329 our lowest-rated healthy players (any side, starters too: the GM's call, the spot opens), lowest first. */
export function reserveChoices(st, side, n = 3) {
  const u = st.userTeam;
  return (u.rosterIds || []).map(id => st.players[id])
    .filter(p => p && !p.isInjured && p.group !== PLAYER_GROUP.IL && p.group !== PLAYER_GROUP.IN_TRANSIT)
    .sort((a, b) => (a.ovr || 0) - (b.ovr || 0) || String(a.id).localeCompare(String(b.id))).slice(0, n);
}

/** §122 who goes when a signing needs his side's spot: the GM's pick from the sign sheet, else the weakest reserve. */
export function dropFor(st, c, side) {
  if (!rosterIsFull(st, 'user', side)) return undefined;
  // r429 §122.327 only the player the GM picked: nobody is dropped for us
  const pick = c?._pick && reserveChoices(st, side, 99).find(p => p.id === c._pick);
  return pick?.id;
}

/** A released veteran signs a short deal and joins the active roster. */
const signReleased = {
  feasible: (st, c) => isFA(st, role(c, 'dfa_player')) && REGULAR_OR_SPRING.has(st.phase)
    && affords(st, signingTerms(st, st.players[role(c, 'dfa_player')]).salary),
  apply: (d, c, atMs) => signToClub(d, role(c, 'dfa_player'), 'user', atMs, { displaceId: dropFor(d, c, sideOf(d.players[role(c, 'dfa_player')])) }),
};

/** A waiver claim: resolved when the 72-hour window closes, by claiming order (§20.2). */
const claimWaivers = {
  feasible: (st, c) => {
    const p = st.players[role(c, 'dfa_player')];
    return !!p && (st.waiverPool || []).includes(p.id) && p._waivedBy !== 'user' && !p._userClaim
      && affords(st, p.contractSalary || 0);
  },
  apply(d, c) {
    d.players[role(c, 'dfa_player')]._userClaim = true;
    d.players[role(c, 'dfa_player')]._userClaimDrop = dropFor(d, c, sideOf(d.players[role(c, 'dfa_player')])) || null;   // r429 §122.327 the one the GM named
    return [{ type: 'WAIVER_CLAIM_ENTERED', playerId: role(c, 'dfa_player') }];
  },
};

/** A CPU club's player for one of our prospects — through the trade ledger (§65). */
const tradeFor = {
  feasible: (st, c) => {
    const o = c._offer;
    if (!o || st.phase === PHASE.SPRING_TRAINING) return false;
    const team = (st.leagueTeams || []).find(t => t.id === o.proposingTeamId);
    const inK  = o.incomingIds.reduce((a, id) => a + salaryOf(st, id), 0);
    const outK = o.outgoingIds.filter(id => ours(st, id)).reduce((a, id) => a + salaryOf(st, id), 0);
    return !!team && o.incomingIds.every(id => team.rosterIds.includes(id) && isAvailable(st.players[id]))
      && o.outgoingIds.every(id => ours(st, id))
      && affords(st, inK - outK);
  },
  apply(d, c, atMs) {
    d.transactions = [...(d.transactions || []), queueTrade(c._offer, c._offer.proposingTeamId, atMs)];
    return [{ type: 'TRADE_QUEUED', offer: c._offer }];
  },
};

/** Spring: a free agent signs to compete for a job (§122 a roster spot — there's no camp roster; full, someone goes on waivers). */
const inviteNRI = {
  feasible: (st, c) => st.phase === PHASE.SPRING_TRAINING && isFA(st, role(c, 'nri'))
    && (!rosterIsFull(st, 'user', sideOf(st.players[role(c, 'nri')])) || !!weakestReserve(st, sideOf(st.players[role(c, 'nri')]))),
  apply: (d, c, atMs) => signToClub(d, role(c, 'nri'), 'user', atMs,
    { terms: { salary: 75, years: 1 }, displaceId: dropFor(d, c, sideOf(d.players[role(c, 'nri')])) }),
};

/** A workout: the result comes in 3–5 days — good or a disappointment. */
const workout = {
  // Don't fly a player in we couldn't afford to sign afterwards.
  feasible: (st, c) => isFA(st, role(c, 'intl_player'))
    && spends(st, (signingTerms(st, st.players[role(c, 'intl_player')]).bonus || 0) + (c._budgetCost || 0)),
  apply(d, c, atMs) {
    const id = role(c, 'intl_player');
    const p = d.players[id];
    const rel = (p.ovr || 45) - (d.leagueTalentOffset || 0);
    const good = eventRand() < (rel >= 44 ? 0.7 : 0.35);
    p._workout = good ? 'impressed' : 'disappointed';
    return [{ type: 'SCHEDULE_CARD', defId: good ? 'sc3_sign' : 'sc3_fail', preset: { intl_player: id }, atMs: atMs + between(3, 5) * DAY }];
  },
};

/** An international scouting trip: 1–2 workout leads over the next week. */
const intlTrip = {
  // A trip only makes sense if there'd be money left to fly a lead in and sign him.
  feasible: (st, c) => spends(st, (c._budgetCost || 0) + TRIP_FOLLOW_THROUGH_K),
  apply(d, c, atMs) {
    const n = 1 + (eventRand() < 0.5 ? 1 : 0);
    return Array.from({ length: n }, (_, i) => ({ type: 'SCHEDULE_CARD', defId: 'sc3', preset: { _country: c._intlCountry },
                                                  atMs: atMs + between(2 + i * 2, 4 + i * 2) * DAY }));
  },
};

/** An independent-league tip: the scout's report arrives in 2–4 days. */
const indieTip = {
  feasible: (st, c) => isFA(st, role(c, 'indie_player')),
  apply: (d, c, atMs) => [{ type: 'SCHEDULE_INDIE', playerId: role(c, 'indie_player'), atMs: atMs + between(2, 4) * DAY }],
};

const indieSign = {
  feasible: (st, c) => isFA(st, c._targetPlayerId)
    && (!rosterIsFull(st, 'user', sideOf(st.players[c._targetPlayerId])) || !!weakestReserve(st, sideOf(st.players[c._targetPlayerId])))
    && spends(st, signingTerms(st, st.players[c._targetPlayerId]).bonus || 0),
  apply(d, c, atMs) {
    const t = signingTerms(d, d.players[c._targetPlayerId]);
    const ev = signToClub(d, c._targetPlayerId, 'user', atMs, { terms: t, displaceId: dropFor(d, c, sideOf(d.players[c._targetPlayerId])) });
    if (ev.length) payBonus(d, t.bonus || 0, `Signing bonus — ${d.players[c._targetPlayerId]?.name}`, atMs);   // (r429 nothing paid for a signing that didn't happen)
    return ev;
  },
};

const REGULAR_OR_SPRING = new Set([...REGULAR, PHASE.SPRING_TRAINING]);

/**
 * §122.15 a free agent the scouting director tipped us to: sign at the asking
 * terms (a bonus is paid now). With the player's side of the 28 full, the
 * reserve the GM picked (or the weakest) goes on waivers.
 */
const signTarget = {
  feasible(st, c) {
    const p = st.players[c._targetPlayerId];
    if (!p || !isFA(st, p.id) || !REGULAR_OR_SPRING.has(st.phase)) return false;
    const side = sideOf(p), out = dropFor(st, c, side);
    if (rosterIsFull(st, 'user', side) && !out) return false;
    const t = signingTerms(st, p);
    return Finance.canAddSalary(st, t.salary, out ? salaryOf(st, out) : 0) && spends(st, t.bonus || 0);
  },
  apply(d, c, atMs) {
    const id = c._targetPlayerId;
    const t = signingTerms(d, d.players[id]);
    const ev = signToClub(d, id, 'user', atMs, { terms: t, displaceId: dropFor(d, c, sideOf(d.players[id])) });
    if (ev.length) payBonus(d, t.bonus || 0, `Signing bonus — ${d.players[id]?.name}`, atMs);   // (r429 nothing paid for a signing that didn't happen)
    return ev;
  },
};

// r204 §122.82 a player we watch, and a club moving to sign: we sign first (the player the GM picked to make
// room, else our weakest there), or let the club have the player. And the free-agent report, closed.
const watchDrop = (st, c, p) => {
  const room = roomFor(st, p);
  if (!room.needsDrop) return null;
  return room.candidates.find(x => x.player.id === c._pick)?.player.id || null;   // r429 only the one the GM picked
};
const watchSign = {
  feasible(st, c) {
    const p = st.players[c._targetPlayerId];
    return !!p && !signBlocker(st, p.id, watchDrop(st, c, p));
  },
  apply: (d, c, atMs) => signFA(d, c._targetPlayerId, atMs, watchDrop(d, c, d.players[c._targetPlayerId])),
};
// r428 §122.326 league news: a message about several players; the GM picked one. r429 §122.327 with the roster
// full the pick is the player AND who goes ("playerId|dropId"): nobody is dropped for us.
const lnPick = (c) => { const [id, drop] = String(c._pick || c._targetPlayerId || '').split('|'); return { id, drop: drop || null }; };
const lnSign = {
  feasible(st, c) { const { id, drop } = lnPick(c); const p = st.players[id]; return !!p && !signBlocker(st, p.id, drop); },
  apply: (d, c, atMs) => { const { id, drop } = lnPick(c); return signFA(d, id, atMs, drop); },
};
const lnClaim = {
  feasible(st, c) { const { id, drop } = lnPick(c); const p = st.players[id]; return !!p && !p._userClaim && !claimBlocker(st, p.id, drop); },
  apply: (d, c) => { const { id, drop } = lnPick(c); claimWaiver(d, id, drop); return [{ type: 'WAIVER_CLAIM_ENTERED', playerId: id }]; },
};
// r438 §122.337 a digest's pick: "claim:id|drop", "sign:id|drop", "star:id" or "ask:id" (the ask is Scouting's call to a club: ScoutingTips)
const lnDigestPick = (c) => { const k = String(c._pick || ''), i = k.indexOf(':'); return { mode: k.slice(0, i), rest: k.slice(i + 1) }; };
const lnDigest = {
  feasible(st, c) {
    const { mode, rest } = lnDigestPick(c), id = rest.split('|')[0], sub = { ...c, _pick: rest, _targetPlayerId: id };
    return mode === 'claim' ? lnClaim.feasible(st, sub) : mode === 'sign' ? lnSign.feasible(st, sub) : mode === 'star' ? canAddStar(st, id) : mode === 'ask' ? !!st.players[id] : false;
  },
  apply(d, c, atMs) {
    const { mode, rest } = lnDigestPick(c), id = rest.split('|')[0], sub = { ...c, _pick: rest, _targetPlayerId: id };
    if (mode === 'claim') return lnClaim.apply(d, sub, atMs);
    if (mode === 'sign') return lnSign.apply(d, sub, atMs);
    if (mode === 'star') { toggleStar(d, id, atMs); return []; }
    return [];
  },
};
const watchLetGo = { feasible: () => true, apply: (d, c, atMs) => completeWatchClaim(d, c._targetPlayerId, atMs) };
const faReportClose = {
  feasible: () => true,
  apply(d, c, atMs) {
    const card = (d.inbox || []).find(x => x.instanceId === c.instanceId);
    if (card) card._summary = reportSummary(d, card, atMs);
    return [];
  },
};

// ─────────────────────────────────────────────────────────────
// LIFE, THE BALLPARK AND THE FRONT OFFICE (§74)
// ─────────────────────────────────────────────────────────────

/** Personal leave: he goes either way — the choice sets how long and how it lands. */
const personalLeave = {
  // (r196 a player sitting a game for rest can still be given the leave: the family comes first)
  feasible: (st, c) => { const p = st.players[c._targetPlayerId];
    return ours(st, c._targetPlayerId) && (isAvailable(p) || (p?.unavailable?.reason === 'rest' && !p.isInjured && !p.isSuspended && !p.onPersonalLeave)); },
  apply(d, c, atMs) {
    const raw = c._raw || {};
    const games = (c.choice === 'no' ? raw._leaveGamesNo : raw._leaveGamesYes) || raw.leaveGames || 3;
    return [setUnavailable(d, c._targetPlayerId, { reason: 'leave', games }, atMs)].filter(Boolean);
  },
};

/** Stadium staff out sick and nobody hired: how the night goes. */
const staffShort = (what) => ({
  feasible: () => true,
  apply(d) {
    const u = d.userTeam;
    const roll = eventRand();
    const clamp = (v) => Math.max(0, Math.min(100, v));
    if (what === 'crew') {
      if (roll < 0.55) { u.groundskeeperRelationship = clamp((u.groundskeeperRelationship || 50) + 2); return [{ type: 'STAFF_NIGHT', what, ok: true }]; }
      changeAtmosphere(d, -2, { source: 'night' }); return [{ type: 'STAFF_NIGHT', what, ok: false }];
    }
    if (what === 'pa' && roll < 0.2) { changeAtmosphere(d, 2, { source: 'night' }); return [{ type: 'STAFF_NIGHT', what, ok: true }]; }
    changeAtmosphere(d, -(what === 'mascot' ? 2 : 1), { source: 'night' });
    return [{ type: 'STAFF_NIGHT', what, ok: false }];
  },
});

/** The media tour (or a scouting budget cut) costs scouting leads for a while. */
const scoutingQuiet = (days, refund = false) => ({
  feasible: () => true,
  apply(d, c, atMs) {
    d.userTeam.scoutingQuietUntil = Math.max(d.userTeam.scoutingQuietUntil || 0, atMs + days * DAY);
    if (refund) {
      const saved = c._amountsK?.misc_cost_lg || 0;
      if (saved) Finance.post(d.userTeam.finances, saved, 'cards', 'Scouting travel cut — savings', atMs);
    }
    return [{ type: 'SCOUTING_QUIET', untilMs: d.userTeam.scoutingQuietUntil }];
  },
});

/** r211 §122.89 another club's GM said hello: our answer moves our standing with that front office. */
const gmRapport = (choice) => ({
  feasible: (st, c) => { const id = c._gmTeamId || c._raw?._gmTeamId; return !!id && (st.leagueTeams || []).some(t => t.id === id); },
  apply(d, c, atMs) {
    const delta = c._raw?._rapport?.[choice] || 0;
    const teamId = c._gmTeamId || c._raw?._gmTeamId;
    adjustRapport(d, teamId, delta);
    // r338 §122.239 a yes that promises something keeps it: the notes shared, or the club's call to come
    const kind = choice === 'yes' ? c._raw?._gmPromise : null;
    if (kind) recordGmPromise(d, teamId, kind, atMs ?? clockNow(), dice(diceSeed(d), 'gm-promise', teamId, kind, d.seasonNum || 1));
    return [];
  },
});

/**
 * r217 §122.96 an off-day session (a bullpen, an early workout): a little development work on the player the card
 * names, with no games away — he's here and healthy.
 */
const offdaySession = {
  feasible: (st, c) => { const p = st.players[c._targetPlayerId]; return workable(st, p) && isAvailable(p) && !p.isInjured; },
  apply: (d, c, atMs) => [startPlan(d, c._targetPlayerId, { gain: c._raw?._trainGain || 1, source: c.cardId }, atMs)
    && { type: 'DEV_STARTED', playerId: c._targetPlayerId }].filter(Boolean),
};

/**
 * r217 §122.96 the ballpark booked while we're away: how it went comes the morning of our first home game back —
 * one of the booking's outcomes (`_outcomes`: [[cardId, weight], …]), each a message of its own (a repair to
 * approve, a bonus, a complaint).
 */
const parkEvent = {
  feasible: () => true,
  apply(d, c, atMs) {
    const outs = c._raw?._outcomes || [];
    const total = outs.reduce((a, [, w]) => a + w, 0);
    const rand = dice(diceSeed(d), 'park-event', c.instanceId);   // (the booking's own draw: how it goes, and when we hear)
    const at = homeMorning(d, atMs, rand);
    if (!total || !Number.isFinite(at)) return [];
    let r = rand() * total, pick = outs[outs.length - 1][0];
    for (const [id, w] of outs) { if (r < w) { pick = id; break; } r -= w; }
    return [{ type: 'SCHEDULE_CARD', defId: pick, preset: {}, atMs: at }];
  },
};

/** r221 §122.100 a veteran goes out on top. r222 §122.101 their plan to retire stands (it already says so). */
const arcRetire = {
  feasible: (st, c) => ours(st, c._targetPlayerId),
  apply() { return []; },
};

/**
 * r222 §122.101 the veteran arc's "one more year": the player answers (their own dice, at RETIRE_PLAN.oneMore odds).
 * Yes: the plan is cancelled — on an expiring deal, a one-year extension at market terms (settled on contract day);
 * with years left, the deal they have. No: they retire as planned. The answer comes in the arc's next step.
 */
const arcOneMore = {
  feasible: (st, c) => {
    const p = st.players[c._targetPlayerId];
    if (!ours(st, c._targetPlayerId) || !isRetiring(st, p)) return false;
    if (!contractIsUp(p, st.seasonNum || 1)) return true;
    return !p.pendingContract && Finance.canAddSalary(st, Math.max(0, marketTerms(st, p).salary - (p.contractSalary || 0)));
  },
  apply(d, c) {
    const p = d.players[c._targetPlayerId];
    const season = d.seasonNum || 1;
    const yes = dice(diceSeed(d), 'one-more', p.id, season)() < oneMoreOdds(d, p);
    p._oneMore = { season, yes };
    if (!yes) return [];
    stayOneMore(d, p);
    if (!contractIsUp(p, season)) return [];
    const t = { ...marketTerms(d, p), years: 1 };
    p.pendingContract = { salary: t.salary, years: 1, signedSeason: season };
    logMove(d, p.id, 'extended', { to: 'user', years: 1 }, clockNow());   // r425 §122.323
    return [{ type: 'EXTENDED', playerId: p.id, terms: t }];
  },
};

/** r219 §122.98 hold back the small asks for a month (fewer of them come: CardEngine._profileWeight). */
const spendFreeze = {
  feasible: () => true,
  apply(d, c, atMs) { d.userTeam.spendFreezeUntil = atMs + PROFILE.freezeDays * 86_400_000; return []; },
};

/** r211 §122.89 the scouting director's first look at the market: the Compose answer, on Scouting's clock. */
const faLook = {
  feasible: (st) => { const dir = st.userTeam?.coachingStaff?.scoutingDirector; return !!dir && !dir.vacant; },
  apply: (d, c, atMs) => [{ type: 'SCHEDULE_COMPOSE', topic: 'sc_free_agents', channel: 'scouting', label: 'Free agents worth a look', atMs }],
};

/** r215 §122.94 the deadline story: what the GM decided, for the steps after it. */
const dlSet = (fn) => ({ feasible: () => true, apply(d, c) { d.deadline = { ...(d.deadline || {}) }; fn(d.deadline, c, d); return []; } });

export const CARD_ACTIONS = Object.freeze({
  dl_stance:     dlSet((dl, c) => { dl.stance = pickOf(c) === 'sell' ? 'sell' : 'buy'; }),
  dl_hold:       dlSet((dl) => { dl.stance = 'hold'; }),
  dl_ahead:      dlSet((dl) => { dl.ahead = true; }),
  dl_reassure:   dlSet((dl, c) => { dl.reassured = c._targetPlayerId || null; }),
  dl_focus:      dlSet((dl, c) => { dl.focus = pickOf(c) === 'arm' ? 'arm' : 'bat'; }),
  dl_focus_none: dlSet((dl) => { dl.focus = 'none'; }),
  dl_rival_back: dlSet((dl, c, d) => { dl.rival = 'back'; adjustRapport(d, c._dlTeamId, 5); }),
  dl_rival_on:   dlSet((dl, c, d) => { dl.rival = 'on'; adjustRapport(d, c._dlTeamId, -4); }),
  dl_room:       dlSet((dl, c, d) => { const k = c._dlMoneyK || 0; dl.room = k; if (d.userTeam.finances) d.userTeam.finances.payrollTarget = (d.userTeam.finances.payrollTarget || 0) + k; }),
  dl_shed:       dlSet((dl) => { dl.shed = true; }),
  st_push:       { feasible: () => true, apply(d) { d.stretch = { ...(d.stretch || {}), push: true }; return []; } },   // r216 §122.95 (r364: the rest watch stops asking: PlayPlans.pushing)
  // r367 §122.268 after the game
  club_rapport_down: { feasible: () => true, apply(d, c) { if (c._aroundClubId) adjustRapport(d, c._aroundClubId, -3); return []; } },
  // r375 §122.276 star a player the news named (room permitting), or take one off the list
  star_on:       { feasible: (st, c) => canAddStar(st, c._targetPlayerId), apply(d, c, atMs) { toggleStar(d, c._targetPlayerId, atMs); return []; } },
  star_off:      { feasible: () => true, apply(d, c) { if (d.starred?.[c._targetPlayerId]) delete d.starred[c._targetPlayerId]; return []; } },
  glove_work:    { feasible: () => true, apply(d, c, atMs) { const e = startPlan(d, c._aroundPlayerId, { gain: 1, focus: ['defense'], source: c.cardId }, atMs); return e ? [{ type: 'DEV_STARTED', playerId: c._aroundPlayerId }] : []; } },
  late_orders:   { feasible: () => true, apply(d) { d.afterGame = { ...(d.afterGame || {}), lateOrders: d.seasonNum || 1 }; return []; } },
  // r368 §122.269
  fresh_arm:     { feasible: () => true, apply(d, c, atMs) { if (c._aroundPlayerId) addEdge(d, { kind: 'fresh', who: c._aroundPlayerId, games: AFTER_C.freshArmGames, source: c.cardId, atMs }); return []; } },
  bat_edge:      { feasible: () => true, apply(d, c, atMs) { for (const s of d.userTeam.lineupSlots || []) if (s.playerId) addEdge(d, { kind: 'fresh', who: s.playerId, games: AFTER_C.batEdgeGames, source: c.cardId, atMs }); return []; } },
  flash_sale:    { feasible: () => true, apply(d, c) { const f = d.userTeam.finances; if (f && Number.isFinite(c._flashAt)) f.flashSales = { ...(f.flashSales || {}), [c._flashAt]: AFTER_C.flashFill }; return []; } },
  weather_comfort: { feasible: () => true, apply(d, c) { if (c._weatherKind) d.afterGame = { ...(d.afterGame || {}), [c._weatherKind]: d.seasonNum || 1 }; return []; } },
  lineup_kids:   { feasible: (st) => !!kidsPlan(st), apply: (d, c, atMs) => startKids(d, atMs) },        // r364 §122.265
  park_lineup:   { feasible: (st) => !!parkPlan(st), apply: (d, c, atMs) => parkLineup(d, atMs) },
  rest_rotation: { feasible: (st) => (st.userTeam?.lineupSlots || []).length > 0, apply: (d, c, atMs) => restRotation(d, atMs) },
  rest_regulars: { feasible: (st) => (st.userTeam?.lineupSlots || []).length > 0, apply: (d, c, atMs) => restRegulars(d, atMs) },
  gm_rapport_yes:        gmRapport('yes'),   // r211 §122.89
  gm_rapport_no:         gmRapport('no'),
  fd_fa_look:            faLook,
  offday_session:        offdaySession,   // r217 §122.96
  park_event:            parkEvent,       // r217 §122.96
  spend_freeze:          spendFreeze,     // r219 §122.98
  arc_retire:            arcRetire,       // r221 §122.100
  arc_one_more:          arcOneMore,      // r222 §122.101
  sign_acquire_hitter:   signStarter,
  sign_veteran_hitter:   signStarter,
  sign_acquire_pitcher:  signProspect('acq_pitcher'),
  sign_prospect_pitcher: signProspect('acq_pitcher'),
  sign_intl_player:      signProspect('intl_player'),
  sign_intl_flyer:       signProspect('intl_player'),
  sign_dfa:              signReleased,
  waiver_dfa:            claimWaivers,
  trade_acquire_pitcher: tradeFor,
  trade_acquire_hitter:  tradeFor,
  dl3_acquire:           tradeFor,
  sp15_callup:           inviteNRI,
  intl_workout:          workout,
  scouting_intl_trip:    intlTrip,
  scouting_indie_tip:    indieTip,
  indie_sign:            indieSign,
  sr2_shakeup:           signStarter,   // §122 the shake-up: a veteran free agent who'd start
  scout_tip_sign:        signTarget,    // §122.15 the scouting director's tip
  watch_sign:            watchSign,     // r204 §122.82
  ln_sign:               lnSign,        // r428 §122.326
  ln_claim:              lnClaim,       // r428 §122.326
  ln_digest:             lnDigest,      // r438 §122.337
  watch_let_go:          watchLetGo,
  fa_report_close:       faReportClose,
  personal_leave:        personalLeave,
  ill5a_crew:            staffShort('crew'),
  ill5b_mascot:          staffShort('mascot'),
  ill5c_pa:              staffShort('pa'),
  media_boost:           scoutingQuiet(2),
  media_suppress:        { feasible: () => true, apply: () => [] },
  scouting_suppress:     scoutingQuiet(8, true),
  rest_active_hitter:   away(restReason, 1),
  bench_active_pitcher: away(restReason, 1),
  bench_active_hitter:  away((raw) => raw.tag === 'DISCIPLINE' ? 'suspended' : raw.tag === 'HEALTH' ? 'illness' : 'benched', 2),
  train_hitter:         train,
  coach_work:           work,      // r159 §122.31
  who_work:             whoWork,   // r251 §122.130
  teach_position:       teach,     // r166 §122.35
  fa_pos_sign:          faPosSign, // r168 §122.35
  claim_next:           claimNext, // §122.66
  set_strategy:         strategy,  // r169
  pen_role:             penRole,   // r169
  ticket_promo:         ticketPromo, // r169
  field_prep:           fieldPrep,   // r170
  field_drainage:       fieldDrainage, // r170
  sim_games:            simGames,  // r167 §122.35
  dev_program:          work,
  day_off:              dayOff,
  arm_rest:             armRest,   // r161
  train_pitcher_sp:     train,
  train_pitcher_bp:     train,
  ill2_sick_start:      sickStart,
  retain_active_pitcher: extend,
  retain_active_hitter:  extend,
  release_active_pitcher: letWalk,
  release_active_hitter:  letWalk,
  sp11_callup:          springFlag('farm_pitcher'),
  sp11b_callup:         springFlag('farm_hitter'),
  callup_hitter:        callupHitter,
  audition_promote:     audition,
  move_to_dh:           moveToDH,
  move_bp_to_rotation:  bpToRotation,
  scout_series:         scoutSeries,   // r316 §122.211
  visitor_favor_yes:    visitorFavor(true),    // r319 §122.217
  visitor_favor_no:     visitorFavor(false),
  scout_stay:           scoutStay,
  il_travel:            ilTravel,
  rent_park:            rentPark,
  post_merch:           postMerch,
  vendor_share:         vendorShare,   // r320
  merch_settled:        merchSettled,
  promo_night:          promoNight,   // r322 §122.221
  report_thanks:        thanks,          // r328 §122.228 the day reports (and, from r329, any message's Thank You)
  report_option:        reportOption,
  result_option:        resultOption,
  rival_word:           rivalWord,       // r330 §122.231
  field_project:        fieldProject,    // r332 §122.233    // r329 §122.230 a result's next step
  hosts_favor_yes:      hostsFavor(true),    // r327 §122.227 the home club's favor: rapport with them
  hosts_favor_no:       hostsFavor(false),
  promo_more:           promoChange((n) => { n.fill += AROUND_C.promo.moreFill; n.more = true; }),
  promo_swap:           promoChange((n) => { n.kind = 'kids'; n.playerId = null; n.playerName = null; n.swapped = true; }),
  promo_run_anyway:     promoChange((n) => { n.fill *= AROUND_C.promo.goneFill; n.gone = true; }),
});

/** Can this card's choices all still happen? (no handler = not ours to judge) */
export function cardFeasible(state, card) {
  const raw = card._raw || card;
  return [raw.onYes].filter(a => a && CARD_ACTIONS[a]).every(a => CARD_ACTIONS[a].feasible(state, card));
}

