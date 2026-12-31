/**
 * engine/GameEngine.js
 * The orchestrator. Owns the game loop, phase transitions, milestone checks,
 * and the offseason sequence. Every other engine is a pure function library;
 * GameEngine is the one module that calls them in the right order and tells
 * StateManager to apply the results.
 *
 * Responsibilities:
 *   - startNewGame(config)         — bootstraps a full game state from scratch
 *   - tick()                       — advances live game one play per GAME_TICK_MS
 *   - commitGame(gameIndex)        — finalizes a completed game end-to-end
 *   - getNextGame()                — returns the game the UI should be showing
 *   - checkMilestone()             — evaluates whether a milestone screen should fire
 *   - advancePhase()               — executes phase transitions
 *   - advanceClock()               — runs the league calendar: CPU games,
 *                                    roster moves, playoffs and the offseason (§70)
 *
 * Rules:
 *   - The only module that imports StateManager.
 *   - All other engines receive state as a parameter and return mutations.
 *   - GameEngine applies those mutations via StateManager.mutate().
 *   - GameEngine does NOT generate cards. CardEngine (Phase 9) does that.
 *     GameEngine assembles the context object CardEngine needs.
 *   - The weather's effect on the schedule is applied here (§102.3): every
 *     game's plan (GameWeather), postponements, suspensions and resumptions.
 */

import { changeAtmosphere, newSeasonAtmosphere } from './Atmosphere.js';   // r387 §122.288
import { campShare, campExit, exitsFor, applyPlans } from './PlayPlans.js';   // r364 §122.265
import { nextIndieNight, playIndieNight } from './IndieLeague.js';   // r361 §122.262
import { formDay } from './Form.js';   // r360 §122.261
import { seasonName, leagueSeason, seasonOfYear, seasonOfEntry } from './Seasons.js';   // r342 §122.243 the league's count
import * as Retirement from './Retirement.js';   // r222 §122.101
import * as StateManager from '../store/StateManager.js';
import { useCalendar } from './When.js';
import { ballDate as _ballDate } from './BallDate.js';
// r345 §122.246 the words for a day ahead read the season's calendar ("on March 16", "3/16"), never a weekday
useCalendar((ms) => _ballDate(StateManager.get(), ms));

import {
  buildFullLeague,
  LEAGUE_TEAMS,
} from './LeagueFactory.js';

import {
  generateLeagueCalendar,
  getNextPhase,
  buildActivityFeedEntry,
  pruneActivityFeed,
  _isoDate,
  _makeGameObject,
} from './SeasonEngine.js';

import {
  processCPURosterDecisions,
  computeFullStandings,
} from './LeagueEngine.js';

import {
  checkDepth,
  computePayroll,
  reconcileRoster,
  applyRosterMutation,
  settleRoster,
  defaultActiveGroup,
  pendingArrivals,
  teamRating, recordRating,
  openSpots, managerFillAt, managerFillDue, managerFillsNow, nextLineupGame, moveOptions, applyMove,
  promoteLineup, moveOptionsFor, applyMoveFor, setLineupFor,
} from './RosterEngine.js';

import { rosterClock, applyDue, hasDue, cpuSalaryMove, cpuFreeAgentLook, campCallAt } from './TransactionEngine.js';
import {
  seedDivision, buildBracket, prepareRound, recordGame, roundComplete, roundSeries,
  roundForPhase, nextRound, seriesGames, ROUND_PHASE, ROUND_LABEL,
} from './PlayoffEngine.js';
import { injuriesFromPlays, beginInjury, clearInjuryUpdate } from './InjuryEngine.js';

import { computeOVR, computeAge, baseballYear, isAvailable } from './PlayerFactory.js';
import { STAFF_NAMES } from '../data/player-names.js';
import * as Managers from './ManagerEngine.js';   // §122.64
import { settleOrder } from './Strategy.js';         // r318 §122.215
import {
  generatePlays,
  accumulateStats,
  computeWinProbability,
  leagueNorms,
  resumeTimeline,
  rotationStarter,
  generateResumption,
  resumeMinutesLeft,
} from './SimEngine.js';
import * as CardEngine from './CardEngine.js';
import { seasonReview } from './SeasonReview.js';
import { computeAllIMP, appendGameLog } from './IMPEngine.js';
import { markAvailable, exposeRatings } from './Diamonds.js';
import { computeSeasonPrestige, checkTurningPointEligibility, applyTurningPoint } from './PrestigeEngine.js';
import * as AllStar from './AllStarEngine.js';
import { recordOutings, starterRested, bullpenRoles, dayOf } from './PitchingEngine.js';
import { leaveIssues } from './RosterAdvice.js';
import * as LeaguePos from './LeaguePositions.js';   // r168 §122.35
import { cityOf } from './WeatherMap.js';
import * as Finance from './FinanceEngine.js';
import { formatK } from './CardTokens.js';
import * as Offseason from './OffseasonEngine.js';
import * as FreeAgency from './FreeAgency.js';
import * as FaWatch from './FaWatch.js';   // r204 §122.82
import * as LeagueTrades from './LeagueTrades.js';
import { regularIndex } from './TradeEngine.js';
import * as Development from './DevelopmentEngine.js';
import * as PlayEdges from './PlayEdges.js';   // r316 §122.211 decisions that change play
import * as Coach from './CoachEngine.js';
import * as People from './People.js';   // r281 §122.160
import { ensureSupportStaff } from './SupportStaff.js';   // r336 §122.237
import { opponentOf, sameOpponent } from './Opponents.js';   // r282 §122.161
import { newWeatherSeed, calendarAnchor, offseasonAnchor, addCalendarEntry, springStartIso, weatherContext } from './WeatherClimate.js';
import { gameWeatherPlan, gameConditions, gameRecord, resumptionPlan, forecastForGame, PLAN_OUTCOME, fieldKey, planKey } from './GameWeather.js';
import { gameStory } from './GameWeatherStory.js';
import { lastWeatherCall } from './LastTime.js';   // r408 §122.306
import { pickTold, crewMessage, postponedMessage, decisionWords, pickToldAway, awayMessage, awayPostponedMessage, mustTell } from './WeatherMessages.js';
import { fieldFor, drainageLevel, drainageCostK, roadWindow, prepCostK, wetHomeGames, settleDrainage } from './FieldCare.js';   // r170
import { rainTotal } from './WeatherConditions.js';   // r170
import * as OwnerJudge from './OwnerJudge.js';   // r448 §122.348
import { findMakeupSlot, seriesShift, gameTeams, clubFreeAt } from './WeatherSchedule.js';

import {
  PHASE,
  GAME_STATUS,
  GAME_TICK_MS,
  GAME_DURATION_FALLBACK_MS,
  GAME_TIMES_BY_DOW,
  MILESTONE_SCREENS,
  OFFSEASON_CARD_HOUR,
  OFFSEASON_FA_CARD_HOUR,
  OFFSEASON_REVIEW_HOUR,
  PLAYOFF_WILD_CARD_GAMES,
  PLAYOFF_FIRST_ROUND_BEST_OF,
  PLAYOFF_DIVISION_SERIES_BEST_OF,
  PLAYOFF_WORLD_SERIES_BEST_OF,
  REGULAR_SEASON_GAME_COUNT,
  ROSTER_ADVICE,
  SPRING_TRAINING_GAME_COUNT,
  FA_CPU_LOOK_HOUR,
  ALL_STAR_BREAK_AFTER_GAME,
  AGENT_ASK,   // r201
  ALLSTAR_SELECTION_AFTER_GAME,
  ALLSTAR_POST_GLOW_GAMES,
  ALLSTAR_GAME_BREAK_DAY,
  TRADE_DEADLINE_OPEN,
  TRADE_DEADLINE_CLOSE,
  STRETCH_RUN_FINAL_GAMES,
  ROSTER_LIMITS,
  PLAYER_GROUP,
  LINEUP_SLOTS,
  PRESTIGE_POINTS_PER_WIN,
  PRESTIGE_POINTS_WINNING_SEASON,
  PRESTIGE_WINNING_WIN_THRESHOLD,
  PRESTIGE_POINTS_PLAYOFF_APPEARANCE,
  PRESTIGE_POINTS_PER_PLAYOFF_ROUND_WON,
  PRESTIGE_POINTS_CHAMPIONSHIP,
  PRESTIGE_TIER_THRESHOLDS,
  WIN_TARGET_ADJ_MISS_10_PLUS,
  WIN_TARGET_ADJ_MISS_5_TO_9,
  WIN_TARGET_ADJ_MISS_1_TO_4,
  WIN_TARGET_ADJ_MET,
  WIN_TARGET_ADJ_EXCEED_3_TO_7,
  WIN_TARGET_ADJ_EXCEED_8_PLUS,
  WIN_TARGET_MET_WITHIN,
  AGE_DEVELOPMENT_WINDOWS,
  SUB_RATING_MIN,
  SUB_RATING_MAX,
  ACTIVITY_FEED_RETENTION_HOURS,
  NEW_TEAM_SEED_CARDS,
  ADVANCE_SCOUT,
  LEAGUE_TRADES,
  GAME_WEATHER,
  FIN_WEATHER,
  WAIVER_CLAIM_WINDOW_MS,
  FIELD_CARE,
} from '../data/constants.js';
import { clockNow, runAt } from './Clock.js';
import { dice, diceId, diceSeed, eventRand, inEvent, withDice } from './Dice.js';
import { gmTurnover, cpuGmName } from './FirstDay.js';   // r212 §122.90; r281 cpuGmName
import { planEmergencies, nextEmergencyAt } from './Emergencies.js';   // r213 §122.91
import { nextStepAt as nextDeadlineStep } from './DeadlineStory.js';   // r215 §122.94
import { nextStepAt as nextStretchStep } from './StretchStory.js';   // r216 §122.95
import { nextStepAt as nextWinterStep } from './WinterStory.js';   // r218 §122.97
import { cityTerms } from './City.js';                                // r299 §122.187
import { GM_RELATIONSHIP_DEFAULT, MESSAGE_MODES_SHOWN, ARCHETYPE } from '../data/constants.js';
import { naturalFor, seedSwingman } from './Positions.js';
import * as Teaching from './PlayerWork.js';   // r166 the Bench Coach's position work
import { nextRehabAt } from './Rehab.js';   // r305 §122.198
import { posLabel } from './Positions.js';   // r163 §122.35

// ─────────────────────────────────────────────────────────────
// DEV LIVE-SPEED (Developer Menu only)
// ─────────────────────────────────────────────────────────────
// Compresses the wall-clock game clock so a live game plays out faster for
// testing. Play timestamps span a real 3-hour window from game.gameTime; tick()
// scales the elapsed time since gameTime by this factor, so the whole game plays
// in (3 hours / _liveTimeScale). Defaults to 1 (bit-identical to real time) and
// is only ever raised by the Developer Menu — the harness and shipping players
// never touch it, so their behavior is unchanged.
let _liveTimeScale = 1;

/** DEV ONLY — set the live-speed multiplier (>= 1). Called by App.setDevTimeScale. */
export function setLiveTimeScale(n) {
  _liveTimeScale = Math.max(1, Number(n) || 1);
}

/** DEV ONLY — current live-speed multiplier. */
export function getLiveTimeScale() {
  return _liveTimeScale;
}


// ─────────────────────────────────────────────────────────────
// GAME INITIALIZATION
// ─────────────────────────────────────────────────────────────

/**
 * startNewGame(config)
 * Bootstraps a complete game state for a new save slot.
 * Creates the slot in StateManager, generates the full league,
 * builds the schedule, and saves.
 *
 * config: { archetypeId, gmName, city, nickname, abbr, icon, bannerColor }
 *
 * @param {Object} config
 * @returns {Promise<String>} slotId
 */
// ─────────────────────────────────────────────────────────────
// SPRING TRAINING INVITEES
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// LINEUP SLOT MIGRATION
// ─────────────────────────────────────────────────────────────

/**
 * migrateLineupSlots(state)
 * One-time migration: if a team (user or CPU) is missing lineupSlots,
 * builds them from players with group === STARTING_HITTERS, then
 * changes those players' group to BENCH_HITTERS.
 *
 * Safe to call on every app load — no-ops if lineupSlots already exists.
 * Called from StateManager on load, or can be called from GameEngine.
 *
 * @param {Object} state — full app state, mutated in place
 */
export function migrateLineupSlots(state) {
  if (!state) return;

  const _migrate = (team) => {
    if (!team) return;
    // Already migrated
    if (team.lineupSlots && team.lineupSlots.length === 9) return;

    const players   = state.players || {};
    const rosterIds = team.rosterIds || [];

    // Find current STARTING_HITTERS players in position order
    const starters = rosterIds
      .map(id => players[id])
      .filter(p => p && p.group === PLAYER_GROUP.STARTING_HITTERS);

    // Build lineupSlots
    const slots     = LINEUP_SLOTS.map(slot => ({ slot, playerId: null }));
    const used      = new Set();

    for (let i = 0; i < slots.length; i++) {
      const label = slots[i].slot;
      const match = starters.find(p =>
        !used.has(p.id) && naturalFor(p, label)   // r163 §122.35
      );
      if (match) { slots[i].playerId = match.id; used.add(match.id); }
    }

    // Overflow
    for (const p of starters) {
      if (used.has(p.id)) continue;
      const empty = slots.find(s => !s.playerId);
      if (empty) { empty.playerId = p.id; used.add(p.id); }
    }

    team.lineupSlots = slots;

    // Change group from STARTING_HITTERS → BENCH_HITTERS for migrated players
    for (const id of used) {
      if (players[id]) players[id].group = PLAYER_GROUP.BENCH_HITTERS;
    }
  };

  _migrate(state.userTeam);
  for (const team of state.leagueTeams || []) {
    _migrate(team);
  }
}

export async function startNewGame(config) {
  const slotId = await StateManager.createSlot({
    archetype:   config.archetypeId,
    gmName:      config.gmName,
    city:        config.city,
    nickname:    config.nickname,
    abbr:        config.abbr,
    icon:        config.icon,
    bannerColor: config.bannerColor,
  });

  // Build the full league — all 10 teams' rosters and the opening free-agent pool (§122)
  const state    = StateManager.get();
  const uuidFn   = () => crypto.randomUUID();
  // The league's year (§70): fixed now, advanced one per season.
  const baseYear = new Date().getFullYear();
  const league   = buildFullLeague({
    archetypeId: config.archetypeId,
    seasonNum:   1,
    seasonYear:  baseYear,
    uuidFn,
    userTeam:    state.userTeam,
    region:      config.region || 'north',
    leagueOffsetOverride: config.leagueOffsetOverride ?? null,   // harness calibration only
  });

  // Generate schedules
  // Anchor the first spring training game to the next upcoming 1:05 PM:
  //   - If it's currently before 1:05 PM today, schedule for today at 1:05 PM.
  //   - If it's after 1:05 PM today, schedule for tomorrow at 1:05 PM.
  // This gives the user a game as soon as possible — hours away, not a full day.
  const now          = new Date();
  const todayAt105   = new Date();
  todayAt105.setHours(13, 5, 0, 0); // 1:05 PM local time

  const scheduleAnchor = new Date();
  scheduleAnchor.setHours(0, 0, 0, 0); // midnight of the target day
  if (now >= todayAt105) {
    // Past 1:05 PM — move to tomorrow
    scheduleAnchor.setDate(scheduleAnchor.getDate() + 1);
  }
  // If before 1:05 PM — scheduleAnchor is already today's midnight,
  // _parseGameTime will set the time to 1:05 PM on today.

  // One calendar for the whole league (§67) — the user is one of ten teams.
  const { schedule, leagueSchedule } = generateLeagueCalendar(1, league.leagueTeams, scheduleAnchor, { year: baseYear });

  // Apply everything to state in one batch
  StateManager.mutate(s => {
    // r370 §122.271 the message mode chosen at team creation (set first: the first day's messages follow it)
    if (config.messageMode && MESSAGE_MODES_SHOWN.includes(config.messageMode)) s.settings.messageMode = config.messageMode;
    s.starNews = { at: clockNow() };   // r375 §122.276 Scouting's first look comes at the next of its hours, not before the club began
    // Players registry
    Object.assign(s.players, league.players);

    // User team
    s.userTeam.rosterIds   = league.rosterIds;
    s.userTeam.lineupSlots = league.lineupSlots;
    s.freeAgentPool        = league.freeAgentIds;   // §122 anyone can sign them
    for (const id of league.freeAgentIds) {
      s.players[id]._faSince = clockNow();   // unsigned since the league opened (their price eases from here)
      markAvailable(s.players[id], clockNow(), Math.random, league.leagueOffset ?? 0);   // §122.9 a diamond: when word gets around (setup is never replayed, §118)
    }
    s.leagueTalentOffset   = league.leagueOffset ?? 0;   // §69 — league talent level
    s.baseYear             = baseYear;                   // §70 — the league's year for season 1
    s.userTeam.finances.payroll = league.payroll;

    // Populate SP rotation order from the generated roster, sorted by OVR so the
    // rotation opens with the ace (order[0] starts game 1; currentIndex advances
    // +1 per game). The Team screen shows this same order, so what you see as the
    // top of the rotation is what the sim actually starts.
    const spIds = league.rosterIds
      .filter(id => {
        const p = s.players[id];
        return p && p.group === PLAYER_GROUP.STARTING_PITCHERS;
      })
      .sort((a, b) => (s.players[b].ovr || 0) - (s.players[a].ovr || 0));
    s.userTeam.rotation = {
      order:        spIds,
      currentIndex: 0,
    };

    // League teams
    s.leagueTeams = league.leagueTeams;

    // Generate coaching staff names from the staff name pool.
    // Names are drawn sequentially without replacement for this franchise.
    // Contracts are set from schema defaults (already in state from schema.js).
    const staffPool = [...STAFF_NAMES].sort(() => eventRand() - 0.5);
    let staffIdx = 0;
    const pickStaffName = () => staffPool[staffIdx++] || 'Coach';

    s.userTeam.coachingStaff = {
      manager: {
        ...s.userTeam.coachingStaff?.manager,
        name:              pickStaffName(),
        salary:            225,
        contractExpiry:    s.seasonNum + 2,
        relationship:      50,
        managerConfidence: 60,
      },
      pitchingCoach: {
        ...s.userTeam.coachingStaff?.pitchingCoach,
        name:           pickStaffName(),
        salary:         150,
        contractExpiry: s.seasonNum + 2,
        relationship:   50,
      },
      hittingCoach: {
        ...s.userTeam.coachingStaff?.hittingCoach,
        name:           pickStaffName(),
        salary:         125,
        contractExpiry: s.seasonNum + 2,
        relationship:   50,
      },
      benchCoach: {
        ...s.userTeam.coachingStaff?.benchCoach,
        name:           pickStaffName(),
        salary:         75,
        contractExpiry: s.seasonNum + 2,
        relationship:   50,
      },
      // §122.15 the scouting director: the archetype's (an analytics club starts with a good one).
      scoutingDirector: {
        name:           pickStaffName(),
        salary:         90,
        contractExpiry: s.seasonNum + 2,
        relationship:   50,
        ...Coach.startingDirector(config.archetypeId, eventRand),
      },
    };

    // §112.2 Each coach's quality and specialty, paid by quality; two of the
    // staff on one-year deals (a real staff decision the first winter).
    Coach.ensureAbilities(s.userTeam.coachingStaff);
    const oneYear = [...Coach.COACH_ROLES].sort(() => eventRand() - 0.5).slice(0, 2);
    for (const role of Coach.COACH_ROLES) {
      const c = s.userTeam.coachingStaff[role];
      c.salary = Coach.salaryFor(role, c.quality, eventRand);   // r196 the market's say: no two the same
      if (oneYear.includes(role)) c.contractExpiry = s.seasonNum + 1;
    }

    // Owner — named so ownership cards read "{owner_name} wants…" (§60).
    s.userTeam.ownerName = pickStaffName();

    // §122.64 every club's manager has a rating and a style; each club starts on its manager's style.
    Object.assign(s.userTeam.coachingStaff.manager, Managers.rollManager(eventRand));
    Managers.applyStyle(s.userTeam);
    // r281 §122.160 everyone named has an id and a record: our staff and owner, then every club's manager and GM
    for (const role of Object.keys(s.userTeam.coachingStaff)) People.enroll(s, s.userTeam.coachingStaff[role], { role, clubId: 'user', season: s.seasonNum || 1 });
    const owner = { name: s.userTeam.ownerName };
    s.userTeam.ownerId = People.enroll(s, owner, { role: 'owner', clubId: 'user', season: s.seasonNum || 1 });
    Managers.staffLeague(s, eventRand, new Set(staffPool.slice(0, staffIdx)));
    for (const t of s.leagueTeams || []) {
      if (!t.gm?.name) t.gm = { name: cpuGmName(s, t.id), since: s.seasonNum || 1 };
      People.enroll(s, t.gm, { role: 'gm', clubId: t.id, season: t.gm.since ?? s.seasonNum ?? 1 });
    }
    ensureSupportStaff(s);   // r336 §122.237 the other offices' people (names no one in the league goes by)

    // Schedule
    s.schedule       = schedule;
    s.leagueSchedule = leagueSchedule;
    s.allStar        = AllStar.createAllStarState(s, baseYear);   // §75

    // §100 The franchise's weather: its seed, the save's clock, and where real
    // time falls on the baseball calendar.
    s.weatherSeed     = newWeatherSeed([config.city, config.nickname, config.region, clockNow()]);
    s.weatherTzMin    = -new Date().getTimezoneOffset();
    s.weatherCalendar = [];
    addCalendarEntry(s, calendarAnchor(schedule, 1, s.weatherTzMin));

    // §78 Club Funds: the market (ballpark, local revenue, ticket yield) and the
    // opening funds, from the archetype — now that the staff's salaries exist.
    Finance.initFinances(s.userTeam, {
      payrollTarget:   s.userTeam.finances.payrollTarget,
      atmosphere:      s.userTeam.atmosphere,
      startFundsShare: Finance.startFundsShareFor(config.archetypeId),
      winPct:          (s.userTeam._ownerWinTarget || 66) / REGULAR_SEASON_GAME_COUNT,
    });
    s.userTeam.finances.payroll = Finance.payrollOf(s, 'user');
    recordRating(s, clockNow());   // §95 the rating the day the GM takes over
    // §78.5 every CPU club keeps books of its own.
    for (const t of s.leagueTeams || []) Finance.initClubBooks(s, t.id);

    // Geographic region — set from setup config, persists for lifetime of franchise
    if (config.region)        s.settings.region        = config.region;
    if (config.primaryColor)  s.settings.primaryColor  = config.primaryColor;
    if (config.secondaryColor) s.settings.secondaryColor = config.secondaryColor;

    // Phase
    s.phase = PHASE.SPRING_TRAINING;
    Development.freshSpring(s);   // r259 §122.138 a new club's spring starts fresh (as every spring does)

    // Initial standings
    s.standings = computeFullStandings(s);
  });

  // r162 §122.34 the roster the GM takes over isn't quite sorted: a few things the staff would change
  // (a better bat on the bench, a better arm on the pitcher bench) — for the GM to find, or to hear about.
  StateManager.mutate(s => {
    const [lo, hi] = ROSTER_ADVICE.startIssues;
    s.userTeam._takeoverAt = clockNow();
    s.userTeam._startIssues = leaveIssues(s, Math.random, lo + Math.floor(Math.random() * (hi - lo + 1)));
    seedSwingman(s, config.archetypeId, Math.random);   // r167 §122.35
    applyRosterMutation(s, reconcileRoster(s, 'user'));
  });

  // ── Seed the new-franchise inbox (§60) ────────────────────────────────────
  // Real card instances via the normal delivery builder (proper expiry, budget
  // cost, token context) — not the debug injector. Seeds never push-notify.
  try {
    const ctx = buildCardContext();
    CardEngine.deliverSeedCards(NEW_TEAM_SEED_CARDS, ctx);
    // One real, engine-generated trade proposal (actual players from both rosters).
    CardEngine.deliverSeedTradeOffer(ctx);
    // r211 §122.89 the first day: messages between now and the first pitch, other GMs through the spring.
    CardEngine.scheduleFirstDay(ctx);
    // r213 §122.91 this season's after-hours emergencies (the nights; which one, when the night comes)
    _planEmergencies(clockNow());
    // §86 the Recent list starts the day the club does.
    StateManager.mutate(s => {
      const at = clockNow();
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('milestone', s.userTeam.abbr, `${s.userTeam.gmName || 'A new GM'} takes over the ${s.userTeam.city} ${s.userTeam.nickname}`.trim(), at),
        buildActivityFeedEntry('milestone', s.userTeam.abbr, `Spring training opens — ${seasonName(s.seasonNum || 1)}`, at + 1)]);
    });
    // §80: the day the GM takes over is a moment of its own; then the first
    // game day's inbox is planned now — there is no game before it to plan it.
    CardEngine.deliverMomentCard('takeover', ctx, null, 'soon');
    planCardsForNextGame();
  } catch (err) {
    console.warn('[GameEngine.startNewGame] Card seeding failed:', err.message);
  }

  // Persist immediately (after seeding) so the caller's App.init reload sees the
  // seeded inbox. StateManager.load also flushes pending saves, but the new team
  // should never depend on a debounce to exist on disk.
  await StateManager.save();

  return slotId;
}

// ─────────────────────────────────────────────────────────────
// GAME LOOP — TICK
// ─────────────────────────────────────────────────────────────

/**
 * tick()
 * Called on a real-world interval (GAME_TICK_MS). Advances the live game
 * one play forward if conditions allow.
 *
 * Respects:
 *   - game.status — pauses on DELAYED, SUSPENDED, POSTPONED
 *   - the weather (§102.3): a start held up and then called off; a suspended
 *     game's turn to pick up; a suspension when its last play is revealed
 *     (delays inside a game are already on its plays' clock)
 *   - game.plays — null until SimEngine populates them (Phase 6)
 *
 * Returns the updated game object if a play was revealed, null otherwise.
 *
 * @returns {Object|null} updated game object
 */
export function tick() {
  // The roster clock runs first (§65): every trade, arrival, IL clearance and
  // roster deadline due before this moment — and never past the first pitch
  // of a game not yet played — so the game below starts with the roster it
  // really has.
  advanceClock(clockNow());
  // r262 §122.141 an off day rests the hitters that day (r386 §122.287: at 5 AM, a clock event, not the day's first tick)
  _wxReplanDue(clockNow());   // §122.51 a weather decision that changes our game
  // §80: a game day nobody planned yet (a save from before r74) gets its inbox.
  planCardsForNextGame();

  const state = StateManager.get();
  const game  = getNextGame();

  if (!game) return null;
  // §122.51 (phase 3b) a weather decision during our game reaches its deadline on the game's clock.
  if (game.gameTime <= clockNow() && CardEngine.expireGameWeatherDecisions(game.gameTime, clockNow())) _wxReplanDue(clockNow());

  // §102.3 the weather's say about our game. (The league clock holds at our
  // first pitch, so what happens at or after it is decided here.)
  {
    const now = clockNow();
    const ref = { user: true, i: game.index };
    // A start the weather is holding up — then calls off.
    if (_WX_OPEN.has(game.status) && game.wx?.outcome === PLAN_OUTCOME.POSTPONED && !game.wx.resumption) {
      if (now >= game.wx.decidedAt) {
        const at = game.wx.decidedAt;   // (the game object moves with the makeup, and its plan is cleared)
        _postponeGame(ref, at);
        // §122.56 the game that's next now has its day planned at the call's own moment — not whenever the app next
        // looks (an open app planned it at its next 5-minute look, a closed one at the reopen: open item 5, the
        // look-ahead's pool card on camp's first game day).
        runAt(at, () => planCardsForNextGame());
        return null;
      }
      if (now >= game.gameTime && game.status !== GAME_STATUS.DELAYED) {
        StateManager.mutate(s => { const g = s.schedule[game.index]; if (g) g.status = GAME_STATUS.DELAYED; });
        _wxStoryPark(game.index);   // §122.51 the crew's word while the start is held (§122.58 on the road, the traveling party's)
      }
      return null;
    }
    // A suspended game's turn to pick up.
    if (game.status === GAME_STATUS.SUSPENDED && now >= game.gameTime) {
      _resumeGame(ref, game.gameTime);
      return StateManager.get().schedule[game.index]?.status === GAME_STATUS.LIVE ? tick() : null;
    }
  }

  // Paused states — do not advance
  if ([GAME_STATUS.DELAYED, GAME_STATUS.SUSPENDED, GAME_STATUS.POSTPONED].includes(game.status)) {
    return null;
  }

  // Check if it's time to activate a scheduled game
  if (game.status === GAME_STATUS.SCHEDULED || game.status === GAME_STATUS.PRE_GAME_WATCH) {
    const now = clockNow();
    if (game.gameTime && now >= game.gameTime) {
      if (_wxHoldForClubs({ user: true, i: game.index }, game.gameTime)) return null;   // §102.3 game two waits for game one
      _activateGame(game);
      // Re-read game from state — _activateGame just mutated it
      // Without this, game.plays is still null on the local variable
      // and the first play would be skipped until next tick
      const freshGame = StateManager.get()?.schedule?.[game.index];
      if (!freshGame?.plays?.length) return null;
      // Fall through with fresh game reference
      return tick(); // recurse once to reveal first play with fresh state
    } else {
      return null;
    }
  }

  // No plays generated yet (shouldn't happen after _activateGame, but guard anyway)
  if (!game.plays || game.plays.length === 0) return null;

  const now          = clockNow();
  const nextPlayIdx  = game.livePlayIndex || 0;
  const nextPlay     = game.plays[nextPlayIdx];

  if (!nextPlay) {
    // All plays exhausted — game is over, pending commit
    return null;
  }

  // Reveal ALL plays whose (scaled) timestamp has passed — not just one. The
  // scaled clock compresses the 3-hour schedule by _liveTimeScale (dev speed);
  // at scale 1 this equals real time. Revealing every due play in a single tick
  // keeps the live view from lagging one play per interval at high speed (the
  // cause of the inning-batching). At scale 1 the caller's clock only advances to
  // the next play, so exactly one play reveals per call — identical to before,
  // and the harness is unaffected.
  const base      = game.gameTime || 0;
  const scaledNow = base + (now - base) * _liveTimeScale;

  let idx = game.livePlayIndex || 0;
  const startIdx = idx;
  let last = null;
  while (idx < game.plays.length) {
    const p = game.plays[idx];
    if (scaledNow < (p._timestamp || 0)) break;
    last = p;
    idx++;
  }
  if (idx === startIdx) return null; // nothing newly due

  StateManager.mutate(s => {
    const g = s.schedule[game.index];
    if (!g) return;
    g.livePlayIndex = idx;

    // Live score from the most recent revealed play carrying cumulative score.
    for (let i = idx - 1; i >= startIdx; i--) {
      const p = game.plays[i];
      if (p.cumOurScore !== undefined && p.cumOurScore !== null) {
        g.ourScore   = p.cumOurScore;
        g.theirScore = p.cumTheirScore;
        break;
      }
    }

    // Mark complete once the last play is revealed — unless the weather
    // suspended it (§102.3): then it waits for another day.
    if (idx >= game.plays.length && game.plays[game.plays.length - 1]?.type !== 'game_suspended') {
      g.status = GAME_STATUS.FINAL;
    }
  });
  if (idx >= game.plays.length && game.plays[game.plays.length - 1]?.type === 'game_suspended') {
    _suspendGame({ user: true, i: game.index }, game.plays[game.plays.length - 1]._timestamp);
  }

  // §118 a player hurt on a play just revealed: hurt as of that play's moment,
  // the roster brought in line, and the trainer's first message on its way.
  // (The roster clock holds at our first pitch until the final — §65 — so
  // nothing else in the world can happen in between: no ordering to get wrong.)
  const hurt = game.plays.slice(startIdx, idx).filter(p => p._injury);
  if (hurt.length) {
    const events = _applyOurInjuries(game.index, hurt, game);
    if (events.length) advanceClock(clockNow(), { events });
  }

  return last;
}

// ─────────────────────────────────────────────────────────────
// GAME ACTIVATION — called by tick() at first pitch time
// ─────────────────────────────────────────────────────────────

/**
 * _activateGame(game)
 * Called the first time tick() fires after game.gameTime has passed.
 * Generates the full play array via SimEngine and sets status to LIVE.
 *
 * Opponent lookup: game.opponent is the team name string (e.g. "New York Empire").
 * We find the matching leagueTeam object so SimEngine has its rosterIds.
 *
 * @param {Object} game — game object from state.schedule
 */
function _activateGame(game) {
  return withDice(_gameDice(StateManager.get(), game, true, 'start'), () => _activateGameNow(game));
}
function _activateGameNow(game) {
  // r153 first pitch is past the roster deadline: the manager fills any spot the GM left open
  // (through the roster step, so Recent says so), and the game never starts short of a bench
  // that could fill it.
  if (managerFillDue(StateManager.get(), game.gameTime)) _rosterStep(game.gameTime);
  const state       = StateManager.get();
  const now         = clockNow();
  const MAX_LIVE_WINDOW_MS = 4 * 60 * 60 * 1000; // 4 hours

  // r139 §121 a game first seen more than 4 hours after first pitch happens
  // exactly as it would have live (the same plays, the same crowd at first
  // pitch); tick() then reveals it to its final and it's committed like any
  // other. Only the screens are told the GM didn't watch (`_silentlyCommitted`).
  // (Before, it took a separate path that skipped first pitch's crowd, so the
  // club's books — and the cards that read them — depended on whether the app
  // was open.)
  const unwatched = now > (game.gameTime || 0) + MAX_LIVE_WINDOW_MS;

  const { wx, isSpring, plays, boxScore, liveLineups, resumeState, weather, edges } = _simOurGame(state, game);

  // Write plays to state and transition to LIVE
  StateManager.mutate(s => {
    const g = s.schedule[game.index];
    if (!g) return;
    g.plays         = plays;
    g.livePlayIndex = 0;
    g.status        = GAME_STATUS.LIVE;
    g.lineupTaken   = (state.userTeam.lineupSlots || []).map(sl => ({ ...sl }));   // r240 §122.119
    // r316 §122.211 our answers' effects: this game played with them, and they have one game fewer
    if (!isSpring && g._edges === undefined) { g._edges = edges; PlayEdges.spend(s); }
    if (wx) { Object.assign(g, wx.record); g.wx = wx.plan; g.wxResult = weather; }
    if (resumeState) g.resumeState = resumeState;   // §109 suspended: where it stands, finished when it resumes
    // Pre-computed full-game box (promoted to g.boxScore at commit) + seed lineups.
    g._precomputedBoxScore = boxScore;
    g.liveLineups          = liveLineups;
    if (unwatched) g._silentlyCommitted = true;   // the screens: a result the GM didn't watch
    // §78: the crowd is in the seats at first pitch (the gate is banked at the final).
    if (g.isHome && !isSpring && !g.attendance) {
      const crowd = Finance.crowdFor(s, 'user', { atMs: g.gameTime || clockNow(), playoff: !!g.isPlayoff, weather: _gateWeather(s, g, true) });
      if (crowd) { g.attendance = crowd.attendance; g.gateK = crowd.gateK; g.sellout = crowd.sellout; }
    }
  });
  // r240 §122.119 the game after this one is the next now: the lineup the GM set for it, if any, is the lineup.
  StateManager.mutate(s => { if (promoteLineup(s)) applyRosterMutation(s, reconcileRoster(s, 'user', { atMs: game.gameTime })); });
  // §122.51 the crew's word through the game, now that its weather is settled: each at its moment.
  _wxStoryPark(game.index);   // (§122.58 home and road)
  // r383 §122.284 the moments in the game that call for a quick decision, each as its play is shown
  CardEngine.deliverLiveMoments(game.index, buildCardContext());
}

/**
 * _simOurGame(state, game) — our game, played: its weather (the plan and the park through it) and every play.
 * Deterministic (the game's own dice): §122.51 a held start is played again this way when a decision
 * changes its weather before anything but the hold has been shown.
 */
function _simOurGame(state, game) {
  // r240 §122.119 the lineup this game took at first pitch (a held start played again keeps it: by then
  // lineupSlots is the next game's)
  const userTeam    = game.lineupTaken ? { ...state.userTeam, lineupSlots: game.lineupTaken } : state.userTeam;
  const players     = state.players;

  // Find the opponent's league team object by name
  const opponentTeam = opponentOf(state, game);

  // Compute win probability for context (used by SimEngine for variance tuning)
  const healthyRosterIds = (userTeam.rosterIds || []).filter(id => {
    const p = players[id];
    return p && isAvailable(p);
  });

  const winProb = computeWinProbability(
    healthyRosterIds,
    opponentTeam,
    players,
    {
      morale:     userTeam.morale     || 50,
      atmosphere: userTeam.atmosphere || 50,
      game,
      phase:      state.phase,
      region:     state.settings?.region,
    }
  );

  const isSpring = game.isSpring || state.phase === PHASE.SPRING_TRAINING;
  const wx = _wxAtFirstPitch(state, game, true);   // §102.3

  const out = generatePlays(
    wx ? { ...game, ...wx.record } : game,
    userTeam,
    opponentTeam,
    players,
    { phase: state.phase, isSpring, winProb, scout: _scoutFor(state, game, opponentTeam, isSpring), edges: _edgesFor(state, game, isSpring),
      norms: leagueNorms([userTeam, ...(state.leagueTeams || [])], players, { atMs: game.gameTime }), weather: wx?.sim || null,   // r321 §122.220 as of first pitch
      staff: Coach.staffEffects(state.userTeam?.coachingStaff), rand: _gameDice(state, game, true), injuryYear: baseballYear(state),
      holdIds: _savedForLater(state, game), formDay: formDay(state, game.gameTime),   // r360 §122.261
      ..._playPlanCtx(state, game.gameTime, game.index) }   // r364 §122.265 who comes out when
  );

  return { wx, isSpring, edges: _edgesFor(state, game, isSpring), ...out };
}

/** r316 §122.211 what our game plays with from our answers (PlayEdges): kept on the game from its first pitch, so a
 *  game played again (a held start) or resumed plays with the same; a spring game with none. */
function _edgesFor(state, game, isSpring) {
  if (isSpring) return null;
  return game._edges !== undefined ? game._edges : PlayEdges.forGame(state);
}

/**
 * commitGame(gameIndex)
 * Finalizes a completed game. Strict execution order:
 *
 *  1. Guard — game must be FINAL or POSTPONED
 *  2. Record update — wins/losses/streak
 *  3. Stat accumulation — player stats from box score (Phase 6+)
 *  4. Drain pending trades
 *  5. CPU day processing — simulate CPU games, update standings
 *  6. CPU roster decisions
 *  7. Waiver processing
 *  8. IL return checks
 *  9. Depth check — auto-resolve CRITICAL gaps
 * 10. Payroll recalculation
 * 11. Metric history snapshot
 * 12. Phase transition check
 * 13. Milestone check
 * 14. Save
 *
 * @param {Number} gameIndex  — index in state.schedule
 * @returns {Promise<Object>} { phaseChanged, newPhase, milestone }
 */
/** r164 §122.35 our players' new positions from the commit's count, handed to CardEngine after it. */
const _pendingPos = [];

export async function commitGame(gameIndex) {
  const result = commitGameNow(gameIndex);
  await StateManager.save();
  return result;
}

/**
 * commitGameNow(gameIndex) — r139 §121 the commit itself, synchronous, so the
 * look-ahead can play a game day through its final on a scratch copy. It runs
 * at the moment the game ended (Clock.runAt): whatever it starts — the clock
 * up to the final out, the next day's cards — is dated then, whether the GM
 * watched the last out or the app caught the game up hours later. That is what
 * lets the look-ahead and the real commit agree.
 */
export function commitGameNow(gameIndex) {
  const game = StateManager.get().schedule[gameIndex];
  if (!game) throw new Error(`GameEngine.commitGame: no game at index ${gameIndex}`);
  const st = StateManager.get();
  return runAt(Math.min(clockNow(), _gameEndMs(game)),
               () => withDice(_gameDice(st, game, true, 'commit'), () => _commitAt(gameIndex)));
}

function _commitAt(gameIndex) {
  CardEngine.releaseDueCards(clockNow());   // r139 §121 what was due by the final out arrived before it
  const state = StateManager.get();
  const game  = state.schedule[gameIndex];

  if (!game) throw new Error(`GameEngine.commitGame: no game at index ${gameIndex}`);
  // §118 the game's injuries (plays are dropped below): any not applied as they were revealed.
  const hurtPlays = (game.plays || []).filter(p => p._injury);
  // r174 who started for us (the rotation turns over from that pitcher: see Step 2b)
  const ourStarterId = (game.plays || []).find(p => p.pitcherId && state.players[p.pitcherId]?.teamId === 'user')?.pitcherId || null;
  const theirStarterId = (game.plays || []).find(p => p.pitcherId && state.players[p.pitcherId] && state.players[p.pitcherId].teamId !== 'user')?.pitcherId || null;

  const result = { phaseChanged: false, newPhase: null, milestone: null };

  // Guard — only commit FINAL or POSTPONED games
  // Return silently rather than throwing — startTick catches errors but a throw
  // would stop the tick loop from retrying on the next cycle.
  if (![GAME_STATUS.FINAL, GAME_STATUS.POSTPONED, GAME_STATUS.MAKEUP].includes(game.status)) {
    console.warn(`GameEngine.commitGame: game ${gameIndex} not in committable state (${game.status}) — skipping`);
    return result;
  }

  // Guard — don't double-commit (silentlyCommitGame already wrote _committed)
  // Still run CPU/standings/card processing even for silent commits.
  const alreadyCommitted = game._committed && game.result && game.score;

  // The moment this game ended on the real clock (§65). For a game the GM
  // watched it is ~now; for one simulated while the app was closed it is in
  // the past, so everything it triggers is dated when it really happened.
  const endMs = Math.min(clockNow(), _gameEndMs(game));

  StateManager.mutate(s => {
    const g = s.schedule[gameIndex];

    // ── Step 0: Promote the precomputed box to the committed box ──
    // Single source of truth (SimEngine.accumulateBox). Kept after commit;
    // plays are stripped in Phase 2 once all readers use g.boxScore.
    if (g._precomputedBoxScore) g.boxScore = g._precomputedBoxScore;
    if (g.status !== GAME_STATUS.POSTPONED) g.endedAt = endMs;   // §102.3 (as the league's games keep it)

    // ── Step 1: Write final game result fields ─────────────
    // Skip if already written by _silentlyCommitGame.
    if (g.status === GAME_STATUS.POSTPONED) {
      // §102.3 a spring game the weather cancelled: closed, never played.
      g._committed = true;
      g.result     = 'postponed';
      g.score      = null;
    } else if (!alreadyCommitted) {
      const finalOurScore   = g.ourScore   ?? 0;
      const finalTheirScore = g.theirScore ?? 0;

      g._committed = true;
      g.result     = finalOurScore > finalTheirScore ? 'win'
                   : finalOurScore < finalTheirScore ? 'loss'
                   : 'tie';
      g.score      = { us: finalOurScore, them: finalTheirScore };
    }
    const wasPlayed = g.status !== GAME_STATUS.POSTPONED;

    // ── Step 1b: Win/loss record (user + opponent) ─────────
    // Gated on _recordApplied (not alreadyCommitted) so it runs exactly once for
    // BOTH watched and silently-committed games. Silent commits set _committed
    // before commitGame runs, which previously skipped this block entirely —
    // leaving both the user's and the opponent's records short a game.
    if (!g._recordApplied && (g.status === GAME_STATUS.FINAL || g.status === GAME_STATUS.MAKEUP)) {
      const us = g.ourScore ?? 0, them = g.theirScore ?? 0;
      const outcome = us > them ? 'win' : us < them ? 'loss' : 'tie'; // ties only in spring

      // Spring results go to the separate spring record (Spring Training
      // Rules — LOCKED); playoff results to the postseason record and the
      // series. Only regular-season games count in the standings.
      const kind = g.isPlayoff ? 'playoff' : g.isSpring ? 'spring' : 'regular';
      _creditResult(s.userTeam, outcome, kind);
      // r318 §122.215 the manager keeps the order style he used for the nine the GM played (the next pick sticks to it)
      settleOrder(s.userTeam, (s.userTeam.lineupSlots || []).map(x => x?.playerId && s.players[x.playerId]).filter(p => p && isAvailable(p)));

      // The opponent's record gets the mirror result — this game IS their
      // game for the date (one league calendar, §67).
      const oppRecordTeam = opponentOf(s, g);
      if (oppRecordTeam) {
        _creditResult(oppRecordTeam, outcome === 'win' ? 'loss' : outcome === 'loss' ? 'win' : 'tie', kind);
      }
      if (g.isPlayoff && s.playoffBracket) {
        (s.pendingSeriesResults ||= []).push({ seriesId: g.seriesId, gameId: `u-${g.index}`,
          homeId: g.isHome ? 'user' : g.opponentId, awayId: g.isHome ? g.opponentId : 'user',
          homeScore: g.isHome ? us : them, awayScore: g.isHome ? them : us, atMs: endMs });
      }

      g._recordApplied = true;
      // §86 our result goes on the Recent list (spring included).
      if (outcome !== 'tie' || g.isSpring) {
        const ua = s.userTeam.abbr, oa = oppRecordTeam?.abbr || String(g.opponent || 'OPP').slice(0, 3).toUpperCase();
        const tag = g.isPlayoff ? 'Playoffs: ' : g.isSpring ? 'Spring: ' : '';
        const line = us === them ? `${tag}${ua} and ${oa} tie ${us}–${them}`
          : us > them ? `${tag}${ua} def. ${oa} ${us}–${them}` : `${tag}${oa} def. ${ua} ${them}–${us}`;
        s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('result', ua, line, endMs)]);
      }
    }

    // ── Step 1b: the gate (§78) — a home game's crowd pays (not in spring).
    if (!g.isSpring && !g._gateApplied && g.status !== GAME_STATUS.POSTPONED) {
      g._gateApplied = true;
      if (g.isHome) {
        const crowd = g.attendance ? { attendance: g.attendance, gateK: g.gateK, sellout: !!g.sellout } : null;
        const gate = Finance.homeGate(s, 'user', { atMs: _gameEndMs(g), dayMs: g.gameTime, playoff: !!g.isPlayoff, crowd, weather: _gateWeather(s, g, true), noTicket: g.makeup?.ticket === 'one' });
        if (gate) { g.attendance = gate.attendance; g.gateK = gate.gateK; g.sellout = gate.sellout; }
        // r299 §122.187 the police's overtime at a home game while the department is cool on the club
        const ot = !g.isPlayoff ? cityTerms(s, g.gameTime).policeK : 0;
        if (ot) Finance.post(s.userTeam.finances, -ot, 'operations', 'Police overtime', _gameEndMs(g));   // ($K)
      } else {
        // §78.5 on the road, the home club's crowd pays the home club.
        const host = opponentOf(s, g);
        if (host?.finances) Finance.homeGate(s, host.id, { atMs: _gameEndMs(g), dayMs: g.gameTime, playoff: !!g.isPlayoff, weather: _gateWeather(s, g, true), noTicket: g.makeup?.ticket === 'one' });
      }
    }

    // ── Step 1c: Stat accumulation from plays ──────────────
    // Gated on its own flag (like _recordApplied): a silently committed game
    // arrives here with _committed already set and must still credit stats.
    if (!g._statsApplied && g.plays && g.plays.length > 0) {
      g._statsApplied = true;
      const opponentTeam = opponentOf(s, g);
      const statKey = g.isPlayoff ? 'postseasonStats' : g.isSpring ? 'springStats' : 'stats';
      const statMutations = accumulateStats(
        g.plays, s.userTeam, opponentTeam, s.players, statKey
      );

      // Apply merged stat lines to each player.
      // accumulateStats already merged current + delta — assign directly.
      for (const [playerId, mutation] of Object.entries(statMutations.players || {})) {
        if (!s.players[playerId]) continue;
        s.players[playerId][statKey] = mutation[statKey];
      }
      // §76: each pitcher's outing goes on his arm's record (rest for the next games).
      // (r167 §122.35 and toward SP / RP: our earned designations become news)
      _pendingPos.push(...recordOutings(s, g.plays, _playsEndMs(g), g.isPlayoff ? 'playoff' : g.isSpring ? 'spring' : 'regular').filter(e => e.teamId === 'user'));

      // IMP game log — append this game's stat delta (not lifetime totals)
      // to each player's rolling log for hot/cold calculation.
      // We need just the per-game delta, so collect it before merging above.
      const perGameDeltas = {}; // { [playerId]: { [stat]: delta } }
      for (const play of g.plays) {
        if (!play._statDeltas || play._reverted || play.type === 'pinch_hit') continue;
        for (const [playerId, statList] of Object.entries(play._statDeltas)) {
          if (!perGameDeltas[playerId]) perGameDeltas[playerId] = {};
          for (const { stat, delta } of statList) {
            perGameDeltas[playerId][stat] = (perGameDeltas[playerId][stat] || 0) + delta;
          }
        }
      }
      // §122.9 every game he plays shows what he really is (spring too).
      for (const [playerId, gameStats] of Object.entries(perGameDeltas)) _expose(s, playerId, gameStats);
      // §122.9 Impact's windows are regular-season form: spring and playoff games stay out.
      if (statKey === 'stats') for (const [playerId, gameStats] of Object.entries(perGameDeltas)) {
        const player = s.players[playerId];
        if (!player) continue;
        const logResult = appendGameLog(player, gameIndex, g.date || '', gameStats, g.gameTime);
        s.players[playerId]._impGameLog = logResult._impGameLog;
      }
    }

    // ── Step 2: Advance game index ─────────────────────────
    s.currentGameIndex = gameIndex + 1;

    // ── Step 2b: Advance SP rotation ──────────────────────
    // Rotate to next SP so each game uses the correct starter in order.
    // (A rained-out game was never played: nobody's turn passes, nobody's absence counts down.)
    // (§102.5 a bullpen game the GM chose keeps the rotation on schedule.)
    // (r174 by who started: still in the order, the turn passes to the one after; hurt in the start and
    //  out of the order already, the next pitcher has moved up into that turn — it stays.)
    if (wasPlayed && !g.keepRotation && s.userTeam.rotation?.order?.length > 0) {
      _turnOver(s.userTeam.rotation, ourStarterId, s.players);
    }
    // The opponent's rotation turns over too (it used to stand still, so the
    // user always faced the same starter).
    if (wasPlayed) _advanceRotation(opponentOf(s, g), theirStarterId, s.players);
    // §71: players away (rest, illness, training, benched) and playing-hurt
    // conditions count down one game; whoever is back gets his spot back.
    // (r160 §122.32 wear too: ours never sits anyone on the manager's say — the staff's rest
    //  messages come from CardEngine's rest watch on the roster clock.)
    // r164 §122.35 and starts by position (regular season: toward eligibility; spring and postseason: familiarity)
    const kind = g.isPlayoff ? 'playoff' : g.isSpring ? 'spring' : 'regular';
    if (wasPlayed) _pendingPos.push(...Development.countGame(s, 'user', g.gameTime, { kind }).filter(e => e.type === 'POS_GAINED'));
    const oppTeam = opponentOf(s, g);
    if (oppTeam && wasPlayed) Development.countGame(s, oppTeam.id, g.gameTime, { kind });
    applyPlans(s, g.endedAt || g.gameTime);   // r364 §122.265 the GM's plans: what goes back, the next game's days off

    // (Trades, arrivals and IL clearances are no longer tied to a commit —
    //  they run on the real-time roster clock: advanceClock(), §65.)

    // ── Step 5: Reconcile roster invariants ────────────────
    // After trades/IL returns, restore lineup + rotation integrity: pull any
    // injured/departed player out of a lineup slot or the rotation and backfill
    // from the active roster (bench → slot, pitcher-bench → rotation). Call-ups
    // and waivers are GM decisions, so for the user reconcile only REPORTS the
    // need (pendingCallups/pendingSurplus) — it does not auto-move farm players.
    // (CPU teams are reconciled with autoManage inside processCPURosterDecisions.)
    const reconcileMut = reconcileRoster(s, 'user');
    applyRosterMutation(s, reconcileMut);

    // ── Step 6: Payroll recalculation ──────────────────────
    s.userTeam.finances.payroll = computePayroll(s);

    // ── Step 6b: IMP game log — append this game's stats ───
    // Append stat increments for each player who appeared in this game
    // (play._statDeltas handles this via accumulateStats — log appended here)
    // IMPEngine.appendGameLog called per player by accumulateStats caller
    // Full IMP recompute happens below after all mutations are applied.    // ── Step 7: the rating's history (§95) ────────────────
    recordRating(s, clockNow());

    // ── Step 8: Strip per-game play data (§8.1) ────────────
    // All play-dependent processing is done; game.boxScore holds the
    // self-contained committed box. Drop the heavy fields so state does
    // not grow across the season.
    const gCommitted = s.schedule[gameIndex];
    if (gCommitted && gCommitted.boxScore) {
      delete gCommitted.plays;
      delete gCommitted._precomputedBoxScore;
      _settleFinished(gCommitted);
    }
  });

  // r164 §122.35 one of ours became eligible somewhere new: the news.
  if (_pendingPos.length) CardEngine.syncRosterCards(_pendingPos.splice(0), endMs);

  // ── CPU processing (outside main mutate for clarity) ────
  const dateStr = game.date;

  // (CPU games are real games on the league clock — advanceClock, §67.)
  const cpuRosterMutations = processCPURosterDecisions(StateManager.get(), dateStr, endMs);
  StateManager.mutate(s => _applyMutations(s, cpuRosterMutations));

  // (Waivers run on the roster clock: 72-hour claim window, §65 / §20.2.)

  // ── Update standings ──────────────────────────────────────
  StateManager.mutate(s => {
    s.standings = computeFullStandings(s);
  });


  // ── Recompute IMP scores for all active players ────────────
  const impMutations = computeAllIMP(StateManager.get(), gameIndex, _gameEndMs(game));   // the game's own time: the same however the clock got here (look-ahead, §118)
  StateManager.mutate(s => {
    s.impScores = impMutations.impScores;
  });

  // ── Phase transition check ────────────────────────────────
  const state2      = StateManager.get();
  // getNextPhase takes the RAW schedule index and derives the regular-relative
  // index internally. (Previously the caller pre-subtracted the spring count and
  // getNextPhase subtracted again — a double-subtraction that fired spring→regular
  // ~10 games late and never reached the playoffs.)
  // All teams always qualify — userInPlayoffs always true (Section 26)
  const currentPhase = state2.phase;
  let newPhase = null;

  // Spring → season, All-Star break, trade deadline follow the user's game
  // count. The end of the regular season and every playoff round are LEAGUE
  // events (all teams' games), driven by the clock in _seasonProgress (§68).
  newPhase = getNextPhase(currentPhase, gameIndex, state2.standings, true);

  if (newPhase) {
    _applyPhase(newPhase);
    result.phaseChanged = true;
    result.newPhase     = newPhase;
  }

  // ── Injuries (all ten teams) + the roster clock up to the final out (§65) ──
  // The players who took the field today risk injury; then every roster move
  // due by the end of this game happens, and the inbox is brought in line.
  // Runs AFTER the phase transition so Opening Day rosters are reconciled
  // under the 28-man rule on the day they become legal rosters.
  let injuryEvents = [];
  if (game.status !== GAME_STATUS.POSTPONED) {
    // §118 the injuries happened on their plays: those revealed live were
    // applied then (tick); the rest happen here, at their own moments (a game
    // played with the app closed).
    injuryEvents = _applyOurInjuries(gameIndex, hurtPlays, game);
  }
  advanceClock(endMs, { events: injuryEvents, reconcileAll: true });

  // ── All-Star Game (§75): host, rosters, the host's week ────
  if (game.status !== GAME_STATUS.POSTPONED) _allStarProgress(StateManager.get().schedule[gameIndex], endMs);
  // r201 §122.78 an agent asks to redo a deal after a breakout (the All-Star break, the season's end)
  if (game.status !== GAME_STATUS.POSTPONED) _agentAsks(StateManager.get().schedule[gameIndex], endMs);

  // ── Milestone check ───────────────────────────────────────
  const milestone = checkMilestone();
  if (milestone) result.milestone = milestone;

  // ── CardEngine — process followups, then deliver new cards ────
  // processFollowupQueue fires any queued follow-up cards whose atGame was reached.
  // checkAndDeliver selects and delivers new cards based on current context.
  CardEngine.processFollowupQueue();
  // r218 §122.97 what's happening (a milestone, a hot rookie, a run of injuries, a slump, a rival): a word next morning.
  if (game.status !== GAME_STATUS.POSTPONED && !game.isSpring && !game.isPlayoff) {
    withDice(dice(diceSeed(StateManager.get()), 'situation', game.index ?? gameIndex, endMs), () => CardEngine.deliverSituation(endMs, buildCardContext()));
  }
  // r222 §122.101 the plans to retire: one of ours tells the manager at their tell game.
  if (game.status !== GAME_STATUS.POSTPONED && !game.isPlayoff) CardEngine.deliverRetirePlans(endMs, buildCardContext());
  // r367 §122.268 what happened in the game: a word or two the next morning (its own lane)
  if (game.status !== GAME_STATUS.POSTPONED) CardEngine.deliverAfterGame(endMs, buildCardContext());   // (r382 spring too: its own kinds)
  // r220 §122.99 now and then, a word back about a decision the GM made (spring and the season).
  if (game.status !== GAME_STATUS.POSTPONED && !game.isPlayoff) CardEngine.deliverCallback(endMs, buildCardContext());
  // r221 §122.100 the story arcs: the next step of one running, or a new one when its situation is real.
  if (game.status !== GAME_STATUS.POSTPONED && !game.isSpring && !game.isPlayoff) CardEngine.advanceArcs(endMs, buildCardContext());
  planCardsForNextGame();

  // (Rainouts are made up when they're called — §102.3 _postponeGame.)

  return result;
}

// ─────────────────────────────────────────────────────────────
// NEXT GAME
// ─────────────────────────────────────────────────────────────

/**
 * getNextGame()
 * Returns the next game the UI should be showing.
 * Priority: LIVE > SUSPENDED > PRE_GAME_WATCH > SCHEDULED
 *
 * @returns {Object|null} game object
 */
/**
 * planCardsForNextGame()
 * §80: plans the inbox for the next game day exactly once — its pre-game,
 * in-game and between-games cards (CardEngine.checkAndDeliver). Called at the
 * final of the game before, at team creation, and on every tick (a no-op once
 * that game is planned), so no game day — the very first included — goes by
 * with an empty inbox.
 */
export function planCardsForNextGame() {
  const state = StateManager.get();
  if (!state?.schedule?.length || state.offseason) return;
  const g = getNextGame();
  if (!g || g._committed) return;
  const key = `${state.seasonNum ?? 1}|${g.index ?? ''}|${g.date ?? ''}`;
  if (state.cardPlanKey === key) return;
  // r139 §121 the game day's plan draws from its own stream, whenever it's made.
  withDice(dice(diceSeed(state), 'plan', key), () => _planCardsFor(state, g, key));
}

function _planCardsFor(state, g, key) {
  StateManager.mutate(s => { s.cardPlanKey = key; });
  const ctx = buildCardContext();
  // r328 §122.228 the groundskeeper's field report (home), the Travel Coordinator's (road): first, so the day plan counts it
  CardEngine.planDayReport(g);
  CardEngine.checkAndDeliver(ctx);

  // §80 First moments: the season's first spring game (and, after the first
  // season, the day camp opens) and Opening Day each bring a card of their own.
  const played = (pred) => (state.schedule || []).some(x => x._committed && pred(x));
  if (g.isSpring && !played(x => x.isSpring)) {
    if ((state.seasonNum || 1) > 1) CardEngine.deliverMomentCard('camp_open', ctx, g, 'soon');
    CardEngine.deliverMomentCard('spring_opener', ctx, g, 'pregame');
  } else if (!g.isSpring && !g.isPlayoff && !played(x => !x.isSpring && !x.isPlayoff)) {
    CardEngine.deliverMomentCard('opening_day', ctx, g, 'pregame');
  }
}

export function getNextGame() {
  const state = StateManager.get();
  if (!state.schedule || state.schedule.length === 0) return null;

  const idx   = state.currentGameIndex || 0;
  const game  = state.schedule[idx];
  if (!game) return null;

  // Return the game at currentGameIndex unless it's already final
  if (game.status === GAME_STATUS.FINAL || game.status === GAME_STATUS.MAKEUP) {
    // Look for the next non-final game
    for (let i = idx; i < state.schedule.length; i++) {
      if (![GAME_STATUS.FINAL, GAME_STATUS.MAKEUP].includes(state.schedule[i].status)) {
        return state.schedule[i];
      }
    }
    return null;
  }

  return game;
}

// ─────────────────────────────────────────────────────────────
// PHASE TRANSITION
// ─────────────────────────────────────────────────────────────

/**
 * advancePhase(newPhase)
 * Executes all side effects of a phase transition.
 *
 * @param {String} newPhase
 * @returns {Promise<void>}
 */
export async function advancePhase(newPhase) {
  _applyPhase(newPhase);
  await StateManager.save();
}

/**
 * _applyPhase(newPhase)
 * The side effects of entering a phase — synchronous, so the league clock
 * (advanceClock) can move the season forward in time order (§68). Phase
 * milestones with no game trigger are queued for the App to show.
 */
function _applyPhase(newPhase) {
  const state = StateManager.get();
  const fromPhase = state.phase;

  StateManager.mutate(s => {
    s.phase = newPhase;
  });

  switch (newPhase) {
    // §122 spring is the 28 (no camp invitees, no cut-down): a club short of
    // 28 fills it from the free agents through the roster clock like any time.

    case PHASE.ALL_STAR_BREAK:
      // Activity feed entry
      StateManager.mutate(s => {
        s.activityFeed = pruneActivityFeed([
          ...s.activityFeed,
          buildActivityFeedEntry('milestone', s.userTeam.abbr, 'All-Star Break begins'),
        ]);
      });
      break;

    case PHASE.OFFSEASON:
      // The offseason's work runs on the clock (§70, _runOffseasonStep).
      break;

    case PHASE.SEASON_SUMMARY: {
      // Compute prestige for the completed season
      const state3 = StateManager.get();
      const bracket = state3.playoffBracket;
      const wonChampionship = bracket?.champion?.id === 'user';
      const playoffRoundsWon = _countPlayoffRoundsWon(state3);
      const winTarget = state3.userTeam._ownerWinTarget || 75;
      const wins      = state3.userTeam.wins || 0;
      const winTargetMet = Math.abs(wins - winTarget) <= (WIN_TARGET_MET_WITHIN || 5);
      const winTargetExceededBy = Math.max(0, wins - winTarget);

      const { mutations: prestigeMutations, events: prestigeEvents } =
        computeSeasonPrestige(state3, {
          wins,
          losses:              state3.userTeam.losses || 0,
          playoffRoundsWon,
          wonChampionship,
          hostedAllStar:       !!state3.userTeam._hostedAllStarThisSeason,
          turningPointAchieved: false,
          winTargetMet,
          winTargetExceededBy,
        });

      StateManager.mutate(s => {
        s.userTeam._seasonWinTarget = winTarget;   // r448 §122.348 the target this season was played for (a promotion below raises next season's)
        s.prestigeScore   = prestigeMutations.prestigeScore;
        s.prestigeTier    = prestigeMutations.prestigeTier;
        s.prestigeHistory = prestigeMutations.prestigeHistory;
        if (prestigeMutations.franchiseLegendFired) s.franchiseLegendFired = true;
        if (prestigeMutations.userTeam?._ownerWinTarget) {
          s.userTeam._ownerWinTarget = prestigeMutations.userTeam._ownerWinTarget;
        }
        s.userTeam._hostedAllStarThisSeason = false;
        s.activityFeed = pruneActivityFeed([
          ...s.activityFeed,
          buildActivityFeedEntry('milestone', s.userTeam.abbr, 'Season complete'),
        ]);

        // ── Franchise history: season final record ─────────────────────────
        const losses    = s.userTeam.losses || 0;
        const aboveBelow = wins > losses
          ? `${wins - losses} games above .500`
          : wins < losses
            ? `${losses - wins} games below .500`
            : 'exactly .500';
        s.history = [...(s.history || []), {
          id:       _worldId(),
          type:     'record',
          season:   s.seasonNum || 1,
          gameIdx:  s.currentGameIndex || 0,
          headline: `${seasonName(s.seasonNum || 1)} final: ${wins}–${losses}`,
          detail:   `Finished ${wins}–${losses} (${aboveBelow}). Win target was ${winTarget} wins.`,
          playerId: null,
          icon:     '📊',
          userNote: '',
        }];

        // ── Franchise history: championship ────────────────────────────────
        if (wonChampionship) {
          s.history = [...s.history, {
            id:       _worldId(),
            type:     'championship',
            season:   s.seasonNum || 1,
            gameIdx:  s.currentGameIndex || 0,
            headline: `World Series Champions — ${seasonName(s.seasonNum || 1)}`,
            detail:   `The ${s.userTeam.city} ${s.userTeam.nickname} won the World Series in ${seasonName(s.seasonNum || 1)} with a ${wins}–${losses} record.`,
            playerId: null,
            icon:     '🏆',
            userNote: '',
          }];
        }
      });

      // Check Franchise Turning Point
      if (checkTurningPointEligibility(StateManager.get())) {
        const tpMutations = applyTurningPoint(StateManager.get());
        StateManager.mutate(s => { s.turningPointFired = tpMutations.turningPointFired; });
      }

      // Queue prestige advancement and Franchise Legend cards
      prestigeEvents.forEach(event => {
        if (event.type === 'PRESTIGE_TIER_ADVANCED' || event.type === 'FRANCHISE_LEGEND') {
          StateManager.mutate(s => {
            s.followupQueue = [...(s.followupQueue || []), {
              type:    event.type,
              atGame:  s.currentGameIndex || 0,
              payload: event,
            }];

            // ── Franchise history: prestige tier advancement ───────────────
            if (event.type === 'PRESTIGE_TIER_ADVANCED') {
              s.history = [...(s.history || []), {
                id:       _worldId(),
                type:     'prestige',
                season:   s.seasonNum || 1,
                gameIdx:  s.currentGameIndex || 0,
                headline: `Reached ${event.toName} — Tier ${event.toTier}`,
                detail:   `Franchise advanced from ${event.fromName} (Tier ${event.fromTier}) to ${event.toName} (Tier ${event.toTier}) after ${seasonName(s.seasonNum || 1)}.`,
                playerId: null,
                icon:     '⭐',
                userNote: '',
              }];
            }

            // ── Franchise history: Franchise Legend ───────────────────────
            if (event.type === 'FRANCHISE_LEGEND') {
              // r340 §122.241 its screen, now that it's earned (once)
              const key = `FRANCHISE_LEGEND@${s.seasonNum || 1}`;
              if (!(s.seenMilestones || []).includes(key) && MILESTONE_SCREENS.FRANCHISE_LEGEND) {
                s.seenMilestones = [...(s.seenMilestones || []), key];
                s.milestoneQueue = [...(s.milestoneQueue || []), { ...MILESTONE_SCREENS.FRANCHISE_LEGEND }];
              }
              s.history = [...(s.history || []), {
                id:       _worldId(),
                type:     'milestone',
                season:   s.seasonNum || 1,
                gameIdx:  s.currentGameIndex || 0,
                headline: 'Franchise Legend achieved',
                detail:   `The franchise reached Dynasty status and won the championship in ${seasonName(s.seasonNum || 1)}. A legacy complete.`,
                playerId: null,
                icon:     '🌟',
                userNote: '',
              }];
            }
          });
        }
      });
      break;
    }

    default:
      break;
  }

  _queuePhaseMilestones(newPhase);
}

// ─────────────────────────────────────────────────────────────
// MILESTONE CHECK
// ─────────────────────────────────────────────────────────────

/**
 * checkMilestone()
 * Evaluates whether a milestone screen should fire at the current
 * phase and game index. Returns the milestone definition if it should
 * fire and hasn't been seen, null otherwise.
 *
 * @returns {Object|null} milestone definition from MILESTONE_SCREENS
 */
/**
 * _checkSeriesMilestone(state)
 * Returns a SERIES_WON / SERIES_LOST / SERIES_SPLIT milestone when the most
 * recently committed game is the FINAL game of a multi-game series, with the
 * outcome derived from the user's record across that series. Otherwise null.
 * Fires once per series (guarded by _seriesMilestoneFired on the last game).
 */
function _checkSeriesMilestone(state) {
  const schedule = state.schedule || [];
  const idx = (state.currentGameIndex || 0) - 1; // the game that just committed
  const g   = schedule[idx];
  if (!g || !g._committed || g._seriesMilestoneFired) return null;

  const opp = g.opponent;
  if (!opp || !g.opponentId) return null;

  // Last game of the series? (next scheduled game is a different opponent, or
  // the schedule ends / crosses the spring↔regular boundary). r282 §122.161 the same club by id.
  const next = schedule[idx + 1];
  if (next && sameOpponent(next, g) && !!next.isSpring === !!g.isSpring) return null;

  // Walk back over the consecutive same-opponent block to tally the series.
  let wins = 0, losses = 0, count = 0;
  for (let j = idx; j >= 0; j--) {
    const gj = schedule[j];
    if (!gj || !gj._committed || !sameOpponent(gj, g) || !!gj.isSpring !== !!g.isSpring) break;
    // §122.58 only games played count: a series rained out (spring cancellations) isn't a "0–0 split".
    if (gj.cancelled || !['win', 'loss', 'tie'].includes(gj.result)) continue;
    count++;
    if (gj.result === 'win')  wins++;
    else if (gj.result === 'loss') losses++;
  }
  if (count < 2) return null; // a single game played isn't a series

  const id = wins > losses ? 'SERIES_WON'
           : wins < losses ? 'SERIES_LOST'
           : 'SERIES_SPLIT';

  // Fire once for this series.
  StateManager.mutate(s => {
    const sg = s.schedule[idx];
    if (sg) sg._seriesMilestoneFired = true;
  });

  const base = MILESTONE_SCREENS[id];
  return {
    ...base,
    subtitle: `${wins}–${losses} vs ${opp}. ${base.subtitle}`,
  };
}

export function checkMilestone() {
  // Milestones queued by league events (playoff rounds, series results,
  // season over, champions — §68) come first, one per call.
  if ((StateManager.get().milestoneQueue || []).length) {
    let m = null;
    StateManager.mutate(s => { m = s.milestoneQueue.shift(); });
    // r340 §122.241 a save from before r340 can hold the legend screen queued at a season's end without it earned
    if (m?.id === 'FRANCHISE_LEGEND' && !StateManager.get().franchiseLegendFired) return checkMilestone();
    return m;
  }
  const state       = StateManager.get();
  const phase       = state.phase;
  const gameIndex   = (state.currentGameIndex || 0) - SPRING_TRAINING_GAME_COUNT;
  const seasonNum   = state.seasonNum;
  // Seen per season: Opening Day, the deadline etc. happen every year.
  const seenSet     = new Set((state.seenMilestones || []).filter(k => k.endsWith(`@${seasonNum}`)).map(k => k.split('@')[0]));

  // Series-result screens fire at the end of each series (recurring — NOT
  // seen-gated), with the correct Won/Lost/Split outcome. Handled before the
  // generic loop, which skips them (isSeries).
  const seriesMilestone = _checkSeriesMilestone(state);
  if (seriesMilestone) return seriesMilestone;

  for (const milestone of Object.values(MILESTONE_SCREENS)) {
    if (milestone.isSeries) continue; // series screens handled above, not seen-gated
    // A milestone with neither a phase nor a game trigger has no defined "when",
    // so it must be fired explicitly by game logic — never by this generic scan.
    // (Previously these fired on game 1: SERIES_WON, then SEASON_OVER, etc.)
    // Only game-index milestones are polled here. Phase milestones without a
    // game trigger are queued once, when the phase is entered
    // (_queuePhaseMilestones, §68) — polling them re-fired them on every load.
    if (milestone.triggerGame === null || milestone.triggerGame === undefined) continue;
    if (seenSet.has(milestone.id)) continue;
    if (milestone.triggerPhase && milestone.triggerPhase !== phase) continue;
    if (milestone.triggerGame !== null && milestone.triggerGame !== undefined
        && milestone.triggerGame !== gameIndex) continue;
    if (milestone.minSeason && seasonNum < milestone.minSeason) continue;
    if (milestone.requiresHosting && !state.userTeam?._hostedAllStar) continue;

    // Milestone fires — mark as seen
    StateManager.mutate(s => {
      if (!s.seenMilestones.includes(`${milestone.id}@${seasonNum}`)) {
        s.seenMilestones.push(`${milestone.id}@${seasonNum}`);
      }
    });

    // Resolve template strings
    const resolved = { ...milestone };
    if (resolved.title?.includes('{N}')) {
      resolved.title = resolved.title.replace('{N}', String(seasonNum));
    }

    return resolved;
  }

  return null;
}

// ─────────────────────────────────────────────────────────────
// CARD CONTEXT ASSEMBLY
// ─────────────────────────────────────────────────────────────

/**
 * buildCardContext()
 * Assembles the situational context object CardEngine needs to
 * select which cards fire and resolve their tokens.
 *
 * CardEngine (Phase 9) calls this before checkAndDeliver().
 * GameEngine does not generate cards — it just provides the context.
 *
 * @returns {Object} context
 */
export function buildCardContext() {
  const state    = StateManager.get();
  const userTeam = state.userTeam;
  const game     = getNextGame();

  const regularIdx = Math.max(0, (state.currentGameIndex || 0) - SPRING_TRAINING_GAME_COUNT);

  // ── Series / schedule context ─────────────────────────────────────────────
  const schedule      = state.schedule || [];
  const currentIdx    = state.currentGameIndex || 0;
  const nextGame      = getNextGame();
  const prevGame      = schedule[currentIdx - 1] || null;

  // Series position — count consecutive games vs same opponent/home/away
  let seriesPosition = 1;
  let seriesLength   = 1;
  for (let i = currentIdx - 1; i >= 0; i--) {
    const g = schedule[i];
    if (!g || !sameOpponent(g, nextGame) || g.isHome !== nextGame?.isHome) break;
    seriesPosition++;
  }
  for (let i = currentIdx + 1; i < schedule.length; i++) {
    const g = schedule[i];
    if (!g || !sameOpponent(g, nextGame) || g.isHome !== nextGame?.isHome) break;
    seriesLength++;
  }
  seriesLength += seriesPosition - 1;

  // Home stand / road trip tracking
  let consecutiveHomeGames = 0;
  let consecutiveRoadGames = 0;
  for (let i = currentIdx - 1; i >= 0; i--) {
    const g = schedule[i];
    if (!g || g.isSpring) break;
    if (nextGame?.isHome && g.isHome) consecutiveHomeGames++;
    else if (!nextGame?.isHome && !g.isHome) consecutiveRoadGames++;
    else break;
  }
  const isHomeStandOpener = consecutiveHomeGames === 0 && nextGame?.isHome && !nextGame?.isSpring;
  const isHomeStandCloser = nextGame?.isHome && !nextGame?.isSpring &&
    schedule[currentIdx + 1] && !schedule[currentIdx + 1].isHome;
  const isRoadTripOpener  = consecutiveRoadGames === 0 && !nextGame?.isHome && !nextGame?.isSpring;
  const isRoadTripCloser  = !nextGame?.isHome && !nextGame?.isSpring &&
    schedule[currentIdx + 1] && schedule[currentIdx + 1].isHome;

  // Travel day — gap in schedule with no game
  const isTravelDay = !!prevGame && !!nextGame && !sameOpponent(prevGame, nextGame) &&
    prevGame.isHome !== nextGame.isHome;

  const daysUntilNextGame = nextGame
    ? Math.max(0, Math.round((nextGame.gameTime - clockNow()) / 86_400_000))
    : 0;
  const daysSinceLastGame = prevGame
    ? Math.max(0, Math.round((clockNow() - prevGame.gameTime) / 86_400_000))
    : 0;

  // Division opponent check
  // (r282 §122.161 by the club's id, not its name: a renamed club is still a division rival)
  const isDivisionOpponent = opponentOf(state, nextGame)?.divisionId === state.userTeam?.divisionId && !!nextGame?.opponentId;

  // Standings context
  const standings    = state.standings || {};
  const divStandings = state.userTeam?.divisionId === 'B' ? standings.divB : standings.divA;
  const userSeed     = (divStandings || []).find(t => t.id === 'user')?.seed || 3;
  const gamesBack    = (divStandings || []).find(t => t.id === 'user')?.gb || '-';
  const playoffPosition = userSeed === 1 ? 'leading'
    : userSeed <= 3 ? 'wildcard' : 'out';

  const daysUntilDeadline = regularIdx < TRADE_DEADLINE_OPEN
    ? TRADE_DEADLINE_OPEN - regularIdx
    : null;

  return {
    // Phase & timing
    phase:              state.phase,
    seasonNum:          state.seasonNum,
    gameIndex:          state.currentGameIndex || 0,
    regularSeasonIndex: regularIdx,
    isSpringTraining:   state.phase === PHASE.SPRING_TRAINING,
    // r254 §122.133 which spring game is next (0-based): `_minSpringGame` / `_maxSpringGame` read it. It was never
    // set, so a maximum never held (sp6's late jerseys could come after the early home games they were for).
    springGameIndex:    state.phase === PHASE.SPRING_TRAINING ? currentIdx : undefined,
    isTradeDeadline:    regularIdx >= TRADE_DEADLINE_OPEN && regularIdx <= TRADE_DEADLINE_CLOSE,
    isStretchRun:       regularIdx >= (REGULAR_SEASON_GAME_COUNT - STRETCH_RUN_FINAL_GAMES),
    isOffseason:        state.phase === PHASE.OFFSEASON,

    // Series context
    seriesPosition,
    seriesLength,
    isDivisionOpponent,
    upcomingOpponent:   nextGame?.opponent || null,

    // Home stand / road trip
    isHomeStandOpener,
    isHomeStandCloser,
    isRoadTripOpener,
    isRoadTripCloser,
    consecutiveHomeGames,
    consecutiveRoadGames,
    isTravelDay,

    // Between-games timing
    daysUntilNextGame,
    daysSinceLastGame,

    // Recent performance
    streak:             state.userTeam?.streak || 0,
    lastGameResult:     prevGame?.result || null,

    // Season context
    gamesBack,
    playoffPosition,
    userSeed,
    daysUntilDeadline,

    // Team soft metrics
    morale:             userTeam.morale,
    atmosphere:         userTeam.atmosphere,
    ownerTrust:         userTeam.ownerTrust,
    managerConfidence:  userTeam.managerConfidence,
    groundskeeperRel:   userTeam.groundskeeperRelationship,

    // Finances
    payroll:            userTeam.finances.payroll,
    payrollTarget:      Finance.seasonTarget(userTeam.finances),
    funds:              userTeam.finances.funds,                        // §78 Club Funds
    payrollHeadroom:    Finance.seasonTarget(userTeam.finances) - (userTeam.finances.payroll || 0),
    ownerStage:         userTeam.finances.owner?.stage || 'content',

    // Record
    wins:               userTeam.wins,
    losses:             userTeam.losses,
    winTarget:          userTeam._ownerWinTarget || 75,
    gamesAboveTarget:   userTeam.wins - (userTeam._ownerWinTarget || 75),

    // Roster
    rosterIds:          userTeam.rosterIds,
    depthIssues:        checkDepth(state),
    ilReturnQueue:      state.ilReturnQueue || [],

    // Upcoming game
    nextGame:           game,
    nextGameDate:       game?.date || null,
    nextGameOpponent:   game?.opponent || null,
    nextGameIsHome:     game?.isHome  || false,

    // Standings
    standings:          state.standings || {},

    // Prestige
    prestigeScore:      state.prestigeScore || 0,
    prestigeTier:       state.prestigeTier  || 1,

    // League
    leagueTeams:        state.leagueTeams,
    gmRelationships:    userTeam.gmRelationships || {},
    waiverPool:         state.waiverPool || [],

    // Inbox
    inboxCount:         (state.inbox || []).length,
    pendingFollowups:   (state.followupQueue || []).filter(f => f.atGame <= (state.currentGameIndex || 0)),

    // Full state reference (read-only — CardEngine must not mutate directly)
    _state: state,
  };
}

// ─────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────

/**
 * _applyMutations(state, mutations)
 * Merges a mutations object returned by a pure engine function
 * into the live state object inside a mutate() call.
 */
function _applyMutations(state, mutations) {
  if (!mutations) return;

  for (const [key, value] of Object.entries(mutations)) {
    if (key === 'players' && value && typeof value === 'object') {
      // Merge player updates rather than replace the whole registry
      for (const [playerId, updates] of Object.entries(value)) {
        if (state.players[playerId]) {
          Object.assign(state.players[playerId], updates);
        } else {
          state.players[playerId] = updates;
        }
      }
    } else if (key === 'userTeam' && value && typeof value === 'object') {
      Object.assign(state.userTeam, value);
      // Handle nested objects
      if (value.finances) Object.assign(state.userTeam.finances, value.finances);
    } else {
      state[key] = value;
    }
  }
}

// ─────────────────────────────────────────────────────────────
// RESULTS + CPU GAMES ON THE LEAGUE CLOCK (§67)
// ─────────────────────────────────────────────────────────────

/**
 * Credit a W/L/T to a team. kind: 'regular' (standings), 'spring' (separate
 * spring record), 'playoff' (postseason record).
 */
function _creditResult(team, outcome, kind) {
  if (!team) return;
  if (kind === 'playoff') {
    if (outcome === 'win') team.postseasonWins   = (team.postseasonWins   || 0) + 1;
    else                   team.postseasonLosses = (team.postseasonLosses || 0) + 1;
    return;
  }
  if (kind === 'spring') {
    if (outcome === 'win')       team.springWins   = (team.springWins   || 0) + 1;
    else if (outcome === 'loss') team.springLosses = (team.springLosses || 0) + 1;
    else                         team.springTies   = (team.springTies   || 0) + 1;
    return;
  }
  if (outcome === 'win') {
    team.wins   = (team.wins || 0) + 1;
    team.streak = Math.max(0, team.streak || 0) + 1;
  } else if (outcome === 'loss') {
    team.losses = (team.losses || 0) + 1;
    team.streak = Math.min(0, team.streak || 0) - 1;
  } else {
    team.ties = (team.ties || 0) + 1;
  }
}

function _advanceRotation(team, starterId = null, players = null) {
  const r = team?.rotation;
  if (r?.order?.length) _turnOver(r, starterId, players);
}

/**
 * r174 the rotation turns over from the pitcher who started: still in the order, the turn passes to
 * the one after; hurt in the start and out of the order already, the next pitcher has moved up into
 * that turn and it stays; anyone else (a spot starter, or nobody known) passes the turn as before.
 */
function _turnOver(r, starterId, players) {
  const n = r.order.length;
  const at = starterId ? r.order.indexOf(starterId) : -1;
  if (at >= 0) r.currentIndex = (at + 1) % n;
  else if (starterId && players?.[starterId]?.isInjured) r.currentIndex = (r.currentIndex || 0) % n;
  else r.currentIndex = ((r.currentIndex || 0) + 1) % n;
}

/** The moment a game with generated plays ends (its last play). */
function _playsEndMs(game) {
  const last = game?.plays?.[game.plays.length - 1];
  return last && Number.isFinite(last._timestamp)
    ? last._timestamp
    : (game.gameTime || 0) + GAME_DURATION_FALLBACK_MS;
}

// ─────────────────────────────────────────────────────────────
// WEATHER ON THE SCHEDULE (§102.3) — every game's weather plan, and
// what the schedule does when the weather stops a game
// ─────────────────────────────────────────────────────────────

const _WX_PLAN_AHEAD_MS = GAME_WEATHER.PLAN_AHEAD_MIN * 60_000;
/** r139 an id for something the world records (inside an event: from its stream). */
function _worldId() { return inEvent() ? diceId(eventRand) : crypto.randomUUID(); }

const _WX_OPEN = new Set([GAME_STATUS.SCHEDULED, GAME_STATUS.PRE_GAME_WATCH, GAME_STATUS.DELAYED]);

/** A game ref: ours by schedule position, the league's by id. → { g, isUser, date, i } */
function _wxResolve(s, ref) {
  if (ref.user) return { g: s.schedule[ref.i], isUser: true, i: ref.i };
  for (const [date, games] of Object.entries(s.leagueSchedule?.dayMap || {})) {
    const i = games.findIndex(x => x.id === ref.id);
    if (i >= 0) return { g: games[i], isUser: false, date, i };
  }
  return { g: null };
}
const _wxRefOf = (g, isUser) => (isUser ? { user: true, i: g.index } : { user: false, id: g.id });

/**
 * r203 §122.81 _settleFinished(g) — a game that's over keeps what's read after it: the box, the score, the
 * weather's delays and ruling, and the conditions at first pitch (the gate's). The batting orders the live
 * box was built from and the weather every 20 minutes of play go (about a third of a season's save), so
 * every copy of the state — each look-ahead's, each save — is that much smaller.
 */
export function _settleFinished(g) {
  if (!g) return g;
  delete g.liveLineups;
  if (g.wxResult?.conditions?.length > 1) g.wxResult = { ...g.wxResult, conditions: g.wxResult.conditions.slice(0, 1) };
  return g;
}

/**
 * _gateWeather(state, g, isUser) — §110 the weather a home crowd decides on: the forecast fans saw on
 * game day (the GM's own, FIN_WEATHER.forecastLeadH before first pitch), whether it was raining at the
 * gate or the start was held, and the temperature at first pitch. → { chance, wet, tempF } or null.
 */
function _gateWeather(state, g, isUser) {
  if (!g || !Number.isFinite(g.gameTime)) return null;
  const res = g.wxResult, c0 = res?.conditions?.[0];
  const held = Number.isFinite(res?.startAt) && res.startAt - g.gameTime > 10 * 60_000;
  const wet = held || (c0?.rateMmH ?? 0) > 0.5 || (res?.delays || []).some(d => d.startT <= g.gameTime + 15 * 60_000 && d.endT >= g.gameTime - 30 * 60_000);
  let chance = null;
  try { chance = forecastForGame(weatherContext(state), g.gameTime - FIN_WEATHER.forecastLeadH * 3_600_000, _wxVenueGame(state, g, isUser)).chance; } catch { chance = null; }
  const tempF = g.weather?.tempF ?? c0?.tempF ?? null;
  return { chance, wet, tempF };
}

/**
 * §122.51 _wxPatienceFor(state, g, vg) — how long a club waits for this game
 * (GAME_WEATHER.PATIENCE): spring games are let go quickly; the league runs
 * the postseason and the All-Star Game; otherwise it's how hard the game would
 * be to make up — a doubleheader later in the same series is easy; an off day
 * or the next meeting is the usual; no good date (only after the season), or
 * a game that's already a makeup, and the club waits as long as it can.
 */
function _wxPatienceFor(state, g, vg) {
  if (g.isSpring) return 'spring';
  if (g.isPlayoff || g.isAllStar) return 'post';
  if (g.isMakeup || g.postponements?.length) return 'hard';
  const isUser = (state.schedule || []).includes(g);
  let how = null;
  try { how = findMakeupSlot(state, g, isUser, g.gameTime - GAME_WEATHER.PREGAME_CALLS_MIN[0] * 60_000)?.how || null; } catch { how = null; }
  return how === 'series-dh' ? 'easy' : how === 'off-day' || how === 'meeting-dh' ? 'normal' : 'hard';
}

/** Is a game's plan made under its terms now (r170 the field, §122.51 the GM's calls)? A plan with no key (one a check made by hand) is taken as given. */
const _wxPlanFits = (plan, vg) => plan.planKey == null ? (plan.fieldKey || '') === fieldKey(vg.field || null) : plan.planKey === planKey(vg);

/** Where a game is played and when, for its weather (the All-Star Game: the host's park). */
function _wxVenueGame(state, g, isUser) {
  if (g.isAllStar) return { gameTime: g.gameTime, homeId: state.allStar?.season?.hostId || 'user', patience: 'post' };
  const t = gameTeams(g, isUser);
  // r170 our park's field: its drainage, and the crew's prep for this game
  const field = isUser && !g.isSpring ? fieldFor(state, t.venueId, g.gameTime) : null;
  // §122.51 (phase 3b) at our park the GM has a say: calling it off before first pitch (regular season — the
  // league runs the postseason), batting practice, extra hands, going ahead in light rain.
  const ours = isUser && t.venueId === 'user' && !g.isSpring;
  const say = ours ? { ...(!g.isPlayoff ? { gmCalls: true } : {}), ...(g.wxGmCallAt != null ? { gmCallAt: g.wxGmCallAt } : {}),
                       ...(g.wxBp ? { bp: g.wxBp } : {}), ...(g.wxExtraHands ? { extraHands: true } : {}), ...(g.wxStartInRain ? { startInRain: true } : {}),
                       ...(g.wxSayAt != null ? { sayAt: g.wxSayAt } : {}) } : {};
  return { gameTime: g.gameTime, ...t, ...(field ? { field } : {}), ...(g.wxPatience ? { patience: g.wxPatience } : {}), ...(g.isSpring ? { isSpring: true } : {}), ...(g.isPlayoff ? { isPlayoff: true } : {}), ...say };
}

/**
 * _ensureWeatherPlans(clockMs)
 * Every game starting within PLAN_AHEAD of the clock gets its weather plan
 * (GameWeather.gameWeatherPlan) — ours and the league's, the same way. A
 * suspended game due to pick up gets the plan for its resumption. A plan is
 * worked out again only if the game moved.
 */
function _ensureWeatherPlans(clockMs) {
  const st = StateManager.get();
  if (!st?.schedule) return;
  const horizon = clockMs + _WX_PLAN_AHEAD_MS;
  const todo = [];
  const consider = (g, isUser) => {
    if (!Number.isFinite(g.gameTime) || g.gameTime > horizon || g._committed || g.played || g.cancelled) return;
    const susp = g.status === GAME_STATUS.SUSPENDED;
    if (!susp && !_WX_OPEN.has(g.status)) return;
    const vg = _wxVenueGame(st, g, isUser);
    const venueId = vg.venueId ?? vg.homeId;
    if (g.wx && g.wx.gameTime === g.gameTime && g.wx.venueId === venueId && !!g.wx.resumption === susp
        && _wxPlanFits(g.wx, vg)) return;   // (r170 the field, §122.51 the GM's calls)
    todo.push({ ref: _wxRefOf(g, isUser), vg, susp, g });
  };
  st.schedule.forEach(g => consider(g, true));
  for (const games of Object.values(st.leagueSchedule?.dayMap || {})) for (const g of games) consider(g, false);
  if (!todo.length) return;
  const ctx = weatherContext(st);
  // §122.51 how long the club will wait for this one: by how hard it would be to make up (set once, when first planned).
  for (const t of todo) if (!t.susp) { t.patience = t.g.wxPatience || _wxPatienceFor(st, t.g, t.vg); t.vg = { ...t.vg, patience: t.patience }; }
  const plans = todo.map(t => {
    if (!t.susp) return gameWeatherPlan(ctx, t.vg);
    // (How long the rest will take: about the halves still to come — §109 it's played when it resumes.)
    const rest = t.g.resumePlays || [];
    const left = t.g.resumeState ? resumeMinutesLeft(t.g.resumeState) : rest.length ? rest[rest.length - 1]._resumeMin ?? 0 : 0;
    const r = resumptionPlan(ctx, t.vg, t.g.gameTime, left);
    return { ...r.plan, resumption: true, resumeOk: r.ok };
  });
  StateManager.mutate(s => {
    todo.forEach((t, k) => { const { g } = _wxResolve(s, t.ref); if (g) { g.wx = plans[k]; if (t.patience) g.wxPatience = t.patience; } });
  });
}

/**
 * _wxUserCards(clockMs) — §102.5 the manager reads the forecast three hours
 * before each of our games (the same forecast the GM sees then). If rain is
 * likely during the game, the manager asks about the starter: the one in turn
 * as planned, or hold that pitcher a day and start the next one who's rested.
 */
/**
 * _nextFaLook(st, uptoMs) — §122 the next daily moment (FA_CPU_LOOK_HOUR,
 * local) after the last look, by `uptoMs`, while clubs sign players (spring
 * and the regular season — postseason rosters are set; the offseason has its
 * own free-agency days). The first look counts from when the clock first runs.
 */
const _FA_LOOK_PHASES = new Set([PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.ALL_STAR_BREAK, PHASE.TRADE_DEADLINE]);
function _nextFaLook(st, uptoMs) {
  if (!_FA_LOOK_PHASES.has(st.phase) || st.faLookAt == null) return null;
  const d = new Date(st.faLookAt);
  d.setHours(FA_CPU_LOOK_HOUR, 0, 0, 0);
  let t = d.getTime();
  if (t <= st.faLookAt) { d.setDate(d.getDate() + 1); d.setHours(FA_CPU_LOOK_HOUR, 0, 0, 0); t = d.getTime(); }
  return t <= uptoMs ? t : null;
}

/** r139 §121 when the manager next asks about rain (first pitch minus the lead), if by `uptoMs`. */
function _wxNextAsk(st, uptoMs) {
  const sched = st.schedule || [];
  const lead = GAME_WEATHER.START_CARD_LEAD_MIN * 60_000;
  for (let i = st.currentGameIndex || 0; i < sched.length; i++) {
    const g = sched[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - lead > uptoMs) return null;
    if (g._committed || g.isSpring || g.cancelled || g.wxStartAsked === g.gameTime || g.status !== GAME_STATUS.SCHEDULED || g.plays?.length) continue;
    return g.gameTime - lead;
  }
  return null;
}

function _wxUserCards(clockMs) {
  const st = StateManager.get();
  const sched = st.schedule || [];
  const lead = GAME_WEATHER.START_CARD_LEAD_MIN * 60_000;
  for (let i = st.currentGameIndex || 0; i < sched.length; i++) {
    const g = sched[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - lead > clockMs) break;
    if (g._committed || g.isSpring || g.cancelled || g.wxStartAsked === g.gameTime || g.status !== GAME_STATUS.SCHEDULED || g.plays?.length) continue;
    const at = g.gameTime - lead;
    StateManager.mutate(s => { const x = s.schedule[i]; if (x) x.wxStartAsked = x.gameTime; });
    if (clockMs > g.gameTime - 30 * 60_000) continue;                                       // too late to ask
    if (g.wx?.outcome === PLAN_OUTCOME.POSTPONED && g.wx.decidedAt <= at) continue;          // called off before anyone asks
    const ctx = weatherContext(st);
    const venueId = gameTeams(g, true).venueId;
    // (The game's forecast as every screen shows it at that hour — §102.7.)
    const ch = forecastForGame(ctx, at, g);
    if (!(ch.chance >= GAME_WEATHER.START_CARD_CHANCE)) continue;
    const starterId = rotationStarter(st.userTeam, st.players, g.gameTime);
    const order = st.userTeam.rotation?.order || [];
    const k = order.indexOf(starterId);
    if (k < 0) continue;
    let altId = null;
    for (let j = 1; j < order.length; j++) {
      const id = order[(k + j) % order.length], p = st.players[id];
      if (p && isAvailable(p) && starterRested(p, g.gameTime)) { altId = id; break; }
    }
    if (!altId) continue;
    CardEngine.deliverRainStartCard({ key: `wx:start:${st.seasonNum || 1}:${g.gameTime}`, gameTime: g.gameTime, starterId, altId,
                                      chance: ch.chance, kind: ch.kind, city: cityOf(ctx.map, venueId, st.userTeam.city) }, at);
  }
}

/** r170 when the groundskeeper next reads the forecast for one of our home games (first pitch minus the lead). */
function _fieldNextAsk(st, uptoMs) {
  const lead = FIELD_CARE.prep.leadH * 3_600_000;
  for (let i = st.currentGameIndex || 0; i < (st.schedule || []).length; i++) {
    const g = st.schedule[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - lead > uptoMs) return null;
    if (g._committed || g.isSpring || g.cancelled || !g.isHome || g.fieldAsked === g.gameTime || g.status !== GAME_STATUS.SCHEDULED) continue;
    return g.gameTime - lead;
  }
  return null;
}

/**
 * r170 the groundskeeper reads the forecast for a home game a day and a bit ahead: rain likely (or the
 * park already soaked), the extra crew and the full tarp setup for that game — answered before the
 * game's weather is settled (FIELD_CARE.prep.closeH before first pitch).
 */
function _fieldPrepCards(clockMs) {
  const st = StateManager.get();
  const lead = FIELD_CARE.prep.leadH * 3_600_000, close = FIELD_CARE.prep.closeH * 3_600_000;
  for (let i = st.currentGameIndex || 0; i < (st.schedule || []).length; i++) {
    const g = st.schedule[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - lead > clockMs) break;
    if (g._committed || g.isSpring || g.cancelled || !g.isHome || g.fieldAsked === g.gameTime || g.status !== GAME_STATUS.SCHEDULED) continue;
    // r238 §122.117 the GM asked the crew in Compose and the reply is on its way: wait for it (it may be about this game)
    if ((st.scheduledCards || []).some(c => c.isCompose && c._composeTopic === 'gk_prep')) continue;
    StateManager.mutate(s => { const x = s.schedule[i]; if (x) x.fieldAsked = x.gameTime; });
    if (clockMs > g.gameTime - close || st.fieldPrep?.[g.gameTime]) continue;
    // r238 the reply's decision about this game is already in Messages
    if ((st.inbox || []).some(c => c._fieldGameTime === g.gameTime)) continue;
    const ctx = weatherContext(st);
    const at = g.gameTime - lead;
    const fc = forecastForGame(ctx, at, g);
    const park = ctx.map.parks.user;
    const wetIn = park ? rainTotal(ctx, park.x, park.y, at - 24 * 3_600_000, at, 30) : 0;
    if (!(fc.chance >= FIELD_CARE.prep.minChance) && wetIn < FIELD_CARE.prep.wetIn) continue;
    CardEngine.deliverFieldPrepCard({ gameTime: g.gameTime, opp: g.opponent || '', chance: fc.chance, kind: fc.kind, label: fc.label,
                                      wetIn, costK: prepCostK(fc.chance, wetIn), drainage: drainageLevel(st) }, Math.max(at, clockMs));
  }
}

/**
 * r170 the groundskeeper's pitch for the drainage, mid-season: after a wet stretch at home (games
 * postponed, delayed or started late for the weather), when a road trip is long enough for the work.
 * At most once a month; the work counts from the day it's done.
 */
function _drainagePitch(atMs) {
  const st = StateManager.get();
  if (st.phase !== PHASE.REGULAR_SEASON && st.phase !== PHASE.TRADE_DEADLINE) return;
  if (st.userTeam.fieldWork?.readyAt <= atMs) StateManager.mutate(s => { settleDrainage(s, atMs); });   // (a finished job is the park's)
  const u = StateManager.get().userTeam;
  const level = drainageLevel(StateManager.get());
  if (level >= FIELD_CARE.drainage.max || u.fieldWork || atMs - (u.fieldPitchAt ?? -Infinity) < 30 * 86_400_000) return;
  const wet = wetHomeGames(st, atMs - 42 * 86_400_000, atMs);
  if (wet < 3) return;
  const w = roadWindow(st, atMs);
  if (!w || w.startAt - atMs > 30 * 86_400_000) return;
  StateManager.mutate(s => { s.userTeam.fieldPitchAt = atMs; });
  CardEngine.deliverDrainageCard({ level: level + 1, costK: drainageCostK(level), wet, ...w }, atMs);
}

/** §102.5 a makeup made our day a doubleheader: who starts game two? */
function _wxDoubleheaderCard(date, makeupOf, atMs) {
  const st = StateManager.get();
  const games = (st.schedule || []).filter(g => g.date === date && !g.cancelled).sort((a, b) => a.gameTime - b.gameTime);
  if (games.length !== 2 || games.some(g => g._committed || g.status === GAME_STATUS.SUSPENDED || g.plays?.length || g.isSpring)) return;
  const g2 = games[1];
  const before = (st.schedule || []).filter(g => !g._committed && g.gameTime < g2.gameTime).length;
  const order = st.userTeam.rotation?.order || [];
  const nextId = order.length ? order[((st.userTeam.rotation.currentIndex || 0) + before) % order.length] : null;
  const longId = bullpenRoles(st.userTeam, st.players).long[0] || null;
  if (!longId) return;
  CardEngine.deliverDoubleheaderCard({ key: `wx:dh:${st.seasonNum || 1}:${date}`, date, firstPitch: games[0].gameTime,
                                       dayLabel: _wxDay(date),
                                       nextId, longId, opp: g2.opponent || '', makeupOf: _wxDay(makeupOf) }, atMs);
}

/** Our games the weather acts on now (a plan's postponement; a suspended game's turn). */
function _userWeatherEvents(state, clockMs) {
  const out = [];
  (state.schedule || []).forEach((g, i) => {
    if (g._committed || !g.wx) return;
    if (_WX_OPEN.has(g.status) && g.wx.outcome === PLAN_OUTCOME.POSTPONED && g.wx.decidedAt <= clockMs) {
      out.push({ kind: 'ppd', ref: { user: true, i }, at: g.wx.decidedAt });
    }
  });
  return out;
}

/**
 * _applyOurInjuries(i, plays, game) — §118 our players hurt on these plays,
 * as of each play's moment: 'evaluating' (the two-act flow), the roster brought
 * in line, and the INJURY events dated then (the trainer's first message follows).
 * Applied once per player per game (game._hurtApplied).
 */
function _applyOurInjuries(i, plays, game) {
  const st = StateManager.get();
  const g  = st.schedule[i];
  if (!g || !plays?.length) return [];
  const inj = injuriesFromPlays(st, plays, _gameKey(st, game || g, true), { skip: new Set(g._hurtApplied || []) });
  const ids = plays.map(p => p._injury?.playerId).filter(Boolean);
  StateManager.mutate(s => {
    for (const [id, upd] of Object.entries(inj.players)) Object.assign(s.players[id], upd);
    const x = s.schedule[i];
    if (x) x._hurtApplied = [...new Set([...(x._hurtApplied || []), ...ids])];
    for (const teamId of new Set(inj.events.map(e => e.teamId))) {
      if (teamId !== 'user') applyRosterMutation(s, reconcileRoster(s, teamId, { autoManage: true, atMs: inj.events[0].atMs }));
    }
  });
  if (inj.events.some(e => e.teamId === 'user')) {
    StateManager.mutate(s => applyRosterMutation(s, reconcileRoster(s, 'user', { atMs: inj.events[0].atMs })));
  }
  return inj.events;
}

/** Our schedule in playing order after a game moved: unplayed games by first pitch, indexes and regular-season numbers renewed. */
function _wxSortSchedule(s) {
  const split = Math.min(s.currentGameIndex || 0, s.schedule.length);
  const head = s.schedule.slice(0, split);
  const tail = s.schedule.slice(split).map((g, k) => ({ g, k })).sort((a, b) => (a.g.gameTime - b.g.gameTime) || (a.k - b.k)).map(x => x.g);
  s.schedule = [...head, ...tail];
  let ri = 0;
  s.schedule.forEach((g, i) => {
    g.index = i;
    if (g.isSpring || g.isPlayoff) return;
    if (!g._committed) {
      g.regularSeasonIndex = ri;
      g.isDeadlineWindow = ri >= TRADE_DEADLINE_OPEN && ri <= TRADE_DEADLINE_CLOSE;
      g.isStretchRun = ri >= REGULAR_SEASON_GAME_COUNT - STRETCH_RUN_FINAL_GAMES;
    }
    ri++;
  });
}

/** Move one game (ours or the league's) to a new date and first pitch. Its plan is worked out again. */
function _wxMove(s, g, isUser, { date, gameTime, venueId }) {
  const home = gameTeams(g, isUser).homeId;
  // §122.71 where and when it was before the move (a game moved to make room for a makeup has no postponement of its
  // own; what was said about it at its old time stays tied to it)
  if (g.gameTime !== gameTime) g.movedFrom = [...(g.movedFrom || []), { gameTime: g.gameTime, venueId: gameTeams(g, isUser).venueId }];
  if (!isUser && g.date !== date) {
    const list = s.leagueSchedule.dayMap[g.date] || [];
    const i = list.indexOf(g);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) delete s.leagueSchedule.dayMap[g.date];
    (s.leagueSchedule.dayMap[date] = s.leagueSchedule.dayMap[date] || []).push(g);
  }
  g.date = date;
  g.gameTime = gameTime;
  if (venueId && venueId !== home) g.venueId = venueId; else delete g.venueId;
  g.wx = null;
  delete g.wxPatience;   // §122.51 (worked out again where it now sits)
  for (const k of ['wxWaited', 'wxGmCallAt', 'wxBp', 'wxExtraHands', 'wxStartInRain', 'wxSayAt', 'wxReplan']) delete g[k];   // §122.51 the GM's calls were for the old date
}

const _wxReasonWord = (r) => (r === 'lightning' ? 'storms' : r === 'snow' ? 'snow' : r === 'wet field' ? 'a wet field' : 'rain');
function _wxTeamAbbr(s, id) { return id === 'user' ? s.userTeam.abbr : (s.leagueTeams.find(t => t.id === id)?.abbr || id); }
function _wxMatchup(s, g, isUser) { const t = gameTeams(g, isUser); return `${_wxTeamAbbr(s, t.awayId)} at ${_wxTeamAbbr(s, t.homeId)}`; }
const _wxDay = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

// ── §122.51 (phase 3) The grounds crew's word about our home games ─────────
// Each home game's weather story (GameWeatherStory) — what the crew knows,
// moment by moment — becomes the crew's messages (WeatherMessages). Before
// first pitch the clock delivers each at its own moment ('wxtell'); the league
// clock holds at our first pitch, so what comes after (a held start, the game
// itself) is parked then, each at its moment, once the game's weather is
// settled. Both run inside the look-ahead, so push has them with the app
// closed. A game's record of what's been told: g.wxTold = { gameTime, at }.

const _wxStories = new Map();
const _WX_TELL_AHEAD_MS = 16 * 3_600_000;   // (the morning look comes 4–10 hours before first pitch)

/** Our home game's story, as messages to tell: { events, ctx } (cached by what it depends on). */
function _wxStoryOf(st, g, { persist = true } = {}) {
  if (!g || g.isAllStar || !Number.isFinite(g.gameTime) || g.wx?.resumption || g.status === GAME_STATUS.SUSPENDED) return null;
  const ctx = weatherContext(st);
  let vg = _wxVenueGame(st, g, true);
  if (!vg.patience) {
    const p = _wxPatienceFor(st, g, vg);
    if (persist) StateManager.mutate(s => { const x = s.schedule[g.index]; if (x && x.gameTime === g.gameTime) x.wxPatience = p; });
    vg = { ...vg, patience: p };
  }
  const res = g.wxResult && g.plays?.length ? g.wxResult : null;
  const key = `${ctx.seed}|${g.gameTime}|${vg.venueId ?? vg.homeId}|${planKey(vg)}|${vg.patience}|${res ? (res.delays || []).map(d => d.startT).join(',') + ':' + (res.ruling?.outcome || '') : '-'}`;
  let x = _wxStories.get(key);
  if (!x) {
    const plan = g.wx && g.wx.gameTime === g.gameTime && !g.wx.resumption && _wxPlanFits(g.wx, vg) ? g.wx : gameWeatherPlan(ctx, vg);
    const story = gameStory(ctx, vg, plan, res ? { result: res } : {});
    // §122.51 (phase 3b) at home the GM calls it: the moment the club would have called it off ahead (or, failing
    // that, the crew first sees no window before first pitch) is a question for the GM.
    if (vg.gmCalls && vg.gmCallAt == null) {
      const club = gameWeatherPlan(ctx, { ...vg, gmCalls: false });
      const doubt = story.find(e => e.kind === 'start_doubt' && e.at < g.gameTime - 15 * 60_000);
      const askAt = club.outcome === PLAN_OUTCOME.POSTPONED && club.calledBy === 'forecast' && club.decidedAt < g.gameTime ? club.decidedAt : doubt?.at ?? null;
      if (askAt != null) story.push({ id: `calloff_ask:${g.gameTime}:${Math.round(askAt / 60_000)}`, at: askAt, kind: 'calloff_ask' });
      story.sort((a, b) => a.at - b.at);
    }
    // §122.58 on the road: the traveling party hears the host club's word (updates only; GameWeather's story of their park).
    const home = (vg.venueId ?? vg.homeId) === 'user';
    x = { events: home ? pickTold(story, ctx.seed) : pickToldAway(story, ctx.seed), seed: ctx.seed, home,
          city: home ? null : cityOf(ctx.map, vg.venueId ?? vg.homeId, null), gm: !!vg.gmCalls || (vg.venueId === 'user' && !vg.isSpring) };
    _wxStories.set(key, x);
    if (_wxStories.size > 40) _wxStories.delete(_wxStories.keys().next().value);
  }
  return x;
}

const _wxToldAt = (g) => (g.wxTold?.gameTime === g.gameTime ? g.wxTold.at : -Infinity);
const _wxOpenForTell = (g) => !g._committed && !g.cancelled && (g.status === GAME_STATUS.SCHEDULED || g.status === GAME_STATUS.PRE_GAME_WATCH);

/** The next moment (by `uptoMs`) the crew has something to say before one of our home games' first pitch. */
function _wxStoryNext(st, uptoMs) {
  let best = null;
  for (let i = st.currentGameIndex || 0; i < (st.schedule || []).length; i++) {
    const g = st.schedule[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - _WX_TELL_AHEAD_MS > uptoMs) break;
    if (!_wxOpenForTell(g)) continue;
    const s = _wxStoryOf(st, g);
    if (!s) continue;
    const told = _wxToldAt(g);
    const e = s.events.find(x => x.at > told && x.at < g.gameTime);
    if (e && e.at <= uptoMs && (best == null || e.at < best)) best = e.at;
  }
  return best;
}

const WX_DECIDE = Object.freeze({ bpDeadlineLeadMin: 180, bpMinTimeMin: 30, calloffMin: 45, calloffLastMin: 10, compsMin: 20, compsWaitMin: 45,
                                   compsPerFanK: 0.00035, compsMinK: 4, handsMin: 10, handsK: 5, rainMin: 15, overtimeK: 8, lateAtmo: -2,
                                   // §122.56 the crowd during a delay
                                   crowdWaitMin: 30, crowdPerDelay: 2, sellPerFanK: 0.00015, sthChance: 0.35, sthPerPoor: 0.2, sthK: 2,
                                   boothChance: 0.5, boothK: 2, anticsChance: 0.4, raincheckShare: 0.4, raincheckMinK: 5 });
/** A seeded draw in [0, 1) for one of a moment's questions. */
function _wxHash(seed, id, k) { let h = 2166136261; for (const ch of `${seed}|${id}|${k}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; }

function _wxTellOne(st, g, s, e) {
  const info = { gameTime: g.gameTime, opp: g.opponent || '', seed: s.seed, delays: g.wxResult?.delays, ruling: g.wxResult?.ruling };
  const season = st.seasonNum || 1, T = g.gameTime, M = 60_000;
  // §122.58 on the road: the traveling party's word, nothing to decide. r328 §122.228 a line in the Travel
  // Coordinator's report for the day (every one told on the road must be).
  if (!s.home) {
    const m = awayMessage(e, { ...info, city: s.city });
    if (m) CardEngine.deliverCrewMessage({ key: `wx:story:${season}:${T}:${e.id}`, gameTime: T, ...m, calledOff: e.kind === 'called',
                                           reportDay: CardEngine.reportDayOf(st, T, false), must: true, home: false, chance: e.chance ?? null }, e.at);
    return;
  }
  const report = { reportDay: CardEngine.reportDayOf(st, T, true), home: true };
  const decide = (kind, d, expiresAtMs, extra = {}) => {
    const w = decisionWords(kind, d, { ...info, ...extra, last: lastWeatherCall(st, kind, d.at) });   // (r408 §122.306 the last call of its kind)
    return CardEngine.deliverWeatherDecision({ key: `wx:dec:${season}:${T}:${kind}`, kind, gameTime: T, ...w, expiresAtMs,
                                               urgent: d.at >= T - 120 * M, ...extra }, d.at);
  };
  // §122.51 (phase 3b) at our park, some moments are the GM's to decide (they stand in for that moment's message).
  if (s.gm) {
    // r328 §122.228 the groundskeeper's line: batting practice in the rain is the crew's call (the tarp at the first
    // drop when the rain is likely, the field open when it's a maybe), told in the day's report, not asked.
    if (e.kind === 'outlook' && e.rainAt != null && e.rainAt >= T - 240 * M && e.rainAt <= T - 90 * M
        && e.at <= T - (WX_DECIDE.bpDeadlineLeadMin + WX_DECIDE.bpMinTimeMin) * M) {
      const i = st.schedule.indexOf(g);
      if (i >= 0 && !g.wxBp) {
        const tarp = (e.chance ?? 100) >= 50;
        StateManager.mutate(x => { const y = x.schedule[i]; if (y) { y.wxBp = tarp ? 'cages' : 'field'; y.wxReplan = true; } });
        const w = decisionWords('bp', e, info);
        CardEngine.deliverCrewMessage({ key: `wx:story:${season}:${T}:bp`, gameTime: T, subject: w.callSubject, body: w.call[tarp ? 'yes' : 'no'],
                                        ...report, must: false, chance: e.chance ?? null }, e.at + 60_000);
      }
    }
    if (e.kind === 'calloff_ask') {
      const f = (() => { try { return forecastForGame(weatherContext(st), e.at, _wxVenueGame(st, g, true)); } catch { return null; } })();
      decide('calloff', { ...e, chance: f?.chance ?? null }, Math.min(e.at + WX_DECIDE.calloffMin * M, T - WX_DECIDE.calloffLastMin * M), { chance: f?.chance ?? null });
      return;
    }
    if (e.kind === 'crew_trouble' && !e.inGame && e.estStart != null && !g.wxExtraHands) {   // (r328 not when the report's extra hands are already here)
      if (decide('hands', e, e.at + WX_DECIDE.handsMin * M, { costK: WX_DECIDE.handsK })) return;
    }
    if (e.kind === 'gap') { decide('rain', e, Math.min(e.at + WX_DECIDE.rainMin * M, e.gapStart - 10 * M)); return; }
    // §122.56 a long wait for the crowd: one or two of the crowd's questions a delay (each once a game) — the crowd
    // (food and drink), an upset season-ticket holder, the TV booth, the players wanting to entertain the crowd. None
    // when a like question from the game day's other messages is already coming (one about season-ticket holders,
    // the broadcast).
    const wait = e.kind === 'start_delayed' ? (e.estStart - T) / M : e.kind === 'delay' ? (e.estResume ? (e.estResume - e.at) / M : 60) : 0;
    if (wait >= WX_DECIDE.crowdWaitMin) {
      const fans = g.attendance || 25_000;
      const day = [...(st.inbox || []), ...(st.scheduledCards || [])].filter(c => { const t = c.deliverAtMs ?? c.arrivedAtMs; return t >= T - 6 * 3_600_000 && t <= T + 6 * 3_600_000; });
      const coming = (ids) => day.some(c => ids.includes(c.cardId));
      const roll = (k) => _wxHash(s.seed, e.id, k);
      const poor = CardEngine.recentPoorCalls(st, e.at);
      const cands = [];
      if (wait >= WX_DECIDE.compsWaitMin) cands.push('comps');
      if (!coming(CardEngine.STH_CARD_IDS) && roll('sth') < WX_DECIDE.sthChance + WX_DECIDE.sthPerPoor * poor) cands.push('sth');
      if (!coming(['ig_broadcast_feed']) && roll('booth') < WX_DECIDE.boothChance) cands.push('booth');
      if (wait >= WX_DECIDE.compsWaitMin && roll('antics') < WX_DECIDE.anticsChance) cands.push('antics');
      const order = [...cands.filter(k => k === 'comps'), ...cands.filter(k => k !== 'comps').sort((a, b) => roll(a) - roll(b))];
      let asked = 0;
      for (const kind of order) {
        if (asked >= WX_DECIDE.crowdPerDelay) break;
        const at = e.at + (5 + asked * 12) * M;
        const base = { ...e, at, waitMin: Math.round(wait / 5) * 5, inGame: e.kind === 'delay' };
        let card = null;
        if (kind === 'comps') card = decide('comps', base, at + WX_DECIDE.compsMin * M, { costK: Math.max(WX_DECIDE.compsMinK, Math.round(fans * WX_DECIDE.compsPerFanK)), revenueK: Math.max(2, Math.round(fans * WX_DECIDE.sellPerFanK)) });
        if (kind === 'sth') card = decide('sth', base, at + WX_DECIDE.compsMin * M, { costK: WX_DECIDE.sthK });
        if (kind === 'booth') {
          const ids = (st.userTeam.lineupSlots || []).map(x => x?.playerId).filter(id => st.players[id]);
          const pid = ids.length ? ids[Math.floor(roll('booth-who') * ids.length)] : null;
          if (pid) card = decide('booth', { ...base, player: st.players[pid].name }, at + WX_DECIDE.compsMin * M, { revenueK: WX_DECIDE.boothK, playerId: pid });
        }
        if (kind === 'antics') card = decide('antics', base, at + WX_DECIDE.compsMin * M);
        if (card) asked++;
      }
    }
    // §122.56 a game called official before nine: rain checks for the crowd?
    const ruling = g.wxResult?.ruling;
    if (e.kind === 'called' && ruling?.outcome === 'final' && ruling.innings < 9) {
      decide('raincheck', { ...e, at: e.at + 5 * M, innings: ruling.innings }, e.at + 35 * M, { costK: Math.max(WX_DECIDE.raincheckMinK, Math.round((g.gateK || 0) * WX_DECIDE.raincheckShare)) });
    }
  }
  if (e.kind === 'gap' || e.kind === 'calloff_ask') return;   // (decisions only)
  const m = crewMessage(e, info);
  if (m) CardEngine.deliverCrewMessage({ key: `wx:story:${season}:${T}:${e.id}`, gameTime: T, ...m, calledOff: e.kind === 'called',
                                         ...report, must: mustTell(e.kind, e) || e.kind === 'called',
                                         chance: e.chance ?? (['tarp_on', 'start_delayed', 'start_doubt', 'delay', 'crew_trouble'].includes(e.kind) ? 100 : null) }, e.at);
}

/**
 * §122.51 (phase 3b) a decision changed our game's weather (g.wxReplan): plan it again. Before first pitch that's
 * all (the crew's word carries on from the new story). In a held start — its plays already worked out, nothing
 * but the hold shown — the game is played again under the new plan, and the crew's word still to come is redone.
 */
function _wxReplanDue(nowMs) {
  const st = StateManager.get();
  for (let i = st.currentGameIndex || 0; i < (st.schedule || []).length && i < (st.currentGameIndex || 0) + 3; i++) {
    const g = st.schedule[i];
    if (!g?.wxReplan) continue;
    StateManager.mutate(s => { const x = s.schedule[i]; x.wxReplan = false; if (!x.plays?.length) x.wx = null; });
    if (!g.plays?.length) continue;
    const shown = (g.plays || []).slice(0, g.livePlayIndex || 0);
    if (g._committed || shown.some(p => !(p._wx?.pre))) continue;   // (under way: too late to change it)
    const season = st.seasonNum || 1;
    CardEngine.withdrawScheduledWeather(`wx:story:${season}:${g.gameTime}:`, nowMs);
    CardEngine.withdrawScheduledWeather(`wx:dec:${season}:${g.gameTime}:`, nowMs);
    withDice(_gameDice(StateManager.get(), g, true, 'start'), () => {
      StateManager.mutate(s => { s.schedule[i].wx = null; });
      const sim = _simOurGame(StateManager.get(), StateManager.get().schedule[i]);
      StateManager.mutate(s => {
        const x = s.schedule[i];
        x.plays = sim.plays; x._precomputedBoxScore = sim.boxScore; x.liveLineups = sim.liveLineups;
        if (sim.wx) { Object.assign(x, sim.wx.record); x.wx = sim.wx.plan; x.wxResult = sim.weather; }
        if (sim.resumeState) x.resumeState = sim.resumeState; else delete x.resumeState;
        x.wxTold = { gameTime: x.gameTime, at: nowMs };
      });
    });
    _wxStoryPark(i);
  }
}

/** The crew's word due by `atMs`, before first pitch. */
function _wxStoryTell(atMs) {
  const st = StateManager.get();
  for (let i = st.currentGameIndex || 0; i < (st.schedule || []).length; i++) {
    const g = st.schedule[i];
    if (!Number.isFinite(g.gameTime) || g.gameTime - _WX_TELL_AHEAD_MS > atMs) break;
    if (!_wxOpenForTell(g)) continue;
    const s = _wxStoryOf(st, g);
    if (!s) continue;
    const told = _wxToldAt(g);
    const due = s.events.filter(x => x.at > told && x.at <= atMs && x.at < g.gameTime);
    if (!due.length) continue;
    // §122.57 the tarp is on, the start in doubt: no anthem, ceremony or sponsor on the field (the card is withdrawn).
    if (due.some(x => _WX_HOLD_KINDS.has(x.kind))) CardEngine.withdrawNoWeatherHold(g.gameTime);
    for (const e of due) _wxTellOne(st, g, s, e);
    StateManager.mutate(x => { const y = x.schedule[i]; if (y) y.wxTold = { gameTime: y.gameTime, at: due[due.length - 1].at }; });
  }
}

/** The rest of the crew's word for our home game (its weather settled: a held start, the game itself), each parked at its moment. */
const _WX_HOLD_KINDS = new Set(['tarp_on', 'start_delayed', 'start_doubt', 'delay']);

function _wxStoryPark(i) {
  const st = StateManager.get();
  const g = st.schedule?.[i];
  if (!g) return;
  // §122.57 the game's in-game cards: onto the game as it's played — or, a start held until it's called off, none.
  if (g.wx?.outcome === PLAN_OUTCOME.POSTPONED) CardEngine.withdrawGameDayCards(g.gameTime);
  else if (g.wx) CardEngine.retimeGameCards(g.gameTime, g.wx);
  const s = _wxStoryOf(st, g);
  if (!s) return;
  const told = _wxToldAt(g);
  const rest = s.events.filter(x => x.at > told);
  // §122.56 "drag the infield?" has no place in a game the weather holds up (the crew has its hands full).
  if (s.events.some(x => _WX_HOLD_KINDS.has(x.kind))) CardEngine.withdrawNoWeatherHold(g.gameTime);
  for (const e of rest) _wxTellOne(st, g, s, e);
  if (rest.length) StateManager.mutate(x => { const y = x.schedule[i]; if (y) y.wxTold = { gameTime: y.gameTime, at: rest[rest.length - 1].at }; });
}

/** §122.51 for the checks: our game's weather terms (the park, the field, the GM's calls), and its story as the crew will tell it. */
export function weatherGameOf(state, g) { return _wxVenueGame(state, g, true); }
export function weatherStoryOf(g) { return _wxStoryOf(StateManager.get(), g)?.events || []; }
/**
 * §122.58 (phase 5) for Scores: a league game's weather story so far (its park's crew, as announced), for a game whose
 * start the weather holds up — the estimate a fan would see. Read only; [] for a game the weather leaves alone.
 */
const _lgStories = new Map();
export function leagueWeatherToldOf(cg, nowMs) {
  try {
    if (!cg?.wx || cg.wx.resumption || cg.isAllStar || !Number.isFinite(cg.gameTime)) return [];
    const held = cg.wx.outcome === PLAN_OUTCOME.POSTPONED || (cg.wx.startAt ?? cg.gameTime) > cg.gameTime;
    if (!held) return [];
    const st = StateManager.get();
    const ctx = weatherContext(st);
    const vg = { ..._wxVenueGame(st, cg, false), ...(cg.wxPatience ? { patience: cg.wxPatience } : {}) };
    const key = `${ctx.seed}|${cg.id}|${cg.gameTime}|${cg.wx.decidedAt ?? ''}|${cg.wx.startAt ?? ''}`;
    if (!_lgStories.has(key)) {
      _lgStories.set(key, gameStory(ctx, vg, cg.wx));
      if (_lgStories.size > 30) _lgStories.delete(_lgStories.keys().next().value);
    }
    return _lgStories.get(key).filter(e => e.at <= nowMs);
  } catch { return []; }
}

/** §122.58 (phase 5) for the screens: what's been told about our game's weather by `nowMs` (the crew's or the traveling
 *  party's word — the same moments as the messages), read only. */
export function weatherToldOf(g, nowMs) {
  try { return (_wxStoryOf(StateManager.get(), g, { persist: false })?.events || []).filter(e => e.at <= nowMs); } catch { return []; }
}

/** Our game postponed: the crew says so (§122.58 on the road, the traveling party, `hostCity`), and where it went. */
function _wxTellPostponed(ref, entry, atMs, hostCity = null) {
  const st = StateManager.get();
  const x = _wxResolve(st, ref).g;
  if (!x) return;
  const atOurs = hostCity && gameTeams(x, true).venueId === 'user' ? ', at our park' : '';
  const makeup = x.cancelled ? null : `${_wxDay(x.date)}${x.makeup?.how?.endsWith('dh') ? ', as part of a doubleheader' : ''}${atOurs}`;
  const m = hostCity
    ? awayPostponedMessage({ city: hostCity, reason: entry.reason, makeup, spring: !!x.isSpring, cancelled: !!x.cancelled, seed: weatherContext(st).seed, id: entry.gameTime })
    : postponedMessage({ reason: entry.reason, calledBy: entry.calledBy, makeup, spring: !!x.isSpring, cancelled: !!x.cancelled });
  CardEngine.deliverCrewMessage({ key: `wx:story:${st.seasonNum || 1}:${entry.gameTime}:ppd`, gameTime: entry.gameTime, ...m, preview: m.body, calledOff: true,
                                  reportDay: CardEngine.reportDayOf(st, entry.gameTime, !hostCity), must: true, home: !hostCity }, atMs);   // r328 §122.228 (the day's report)
}

/**
 * _postponeGame(ref, atMs) — the weather called a game off before it started
 * (its plan's decision, at the moment it was made). Spring: cancelled. Regular
 * season: made up (WeatherSchedule.findMakeupSlot). Playoffs and the All-Star
 * Game: back a day, with the rest of the series.
 */
function _postponeGame(ref, atMs) {
  const st = StateManager.get();
  const { g, isUser } = _wxResolve(st, ref);
  if (!g || !g.wx) return;
  const plan = g.wx;
  // (§122.71 and where it was to be played: a makeup can move it to the other park)
  const entry = { date: g.date, gameTime: g.gameTime, decidedAt: plan.decidedAt, reason: plan.reason, calledBy: plan.calledBy, venueId: gameTeams(g, isUser).venueId };
  const waited = g.wxWaited ? { ...g.wxWaited } : null;   // §122.51 (read before the game moves: a move clears it)
  const why = _wxReasonWord(plan.reason);
  const hostCity = isUser && !g.isHome || isUser && gameTeams(g, true).venueId !== 'user' ? cityOf(weatherContext(st).map, gameTeams(g, true).venueId, null) : null;   // §122.58 (before it moves)
  let dhFor = null;
  // §122.57 the called-off game's own messages (the half hour before first pitch, the game itself) don't come.
  if (isUser) CardEngine.withdrawGameDayCards(entry.gameTime);
  if (g.isSpring) {
    StateManager.mutate(s => {
      const x = _wxResolve(s, ref).g;
      x.postponements = [...(x.postponements || []), entry];
      x.status = GAME_STATUS.POSTPONED;
      x.cancelled = true;
      x.wx = { ...plan };
      if (!isUser) x.played = true;   // spring rainouts aren't made up
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('weather', isUser ? s.userTeam.abbr : _wxTeamAbbr(s, x.homeId),
        `Spring: ${_wxMatchup(s, x, isUser)} rained out (${why}) — not made up`, atMs)]);
    });
    if (isUser) _wxTellPostponed(ref, entry, atMs, hostCity);
    return;
  }
  const moves = g.isPlayoff || g.isAllStar ? seriesShift(st, g, isUser).map(m => ({ ...m, venueId: null })) : null;
  const slot = moves ? null : findMakeupSlot(st, g, isUser, atMs);
  // §102.5 a question about this game's start is moot now (and any doubleheader that date is undone).
  if (isUser) { CardEngine.withdrawWeatherCards(`wx:start:${st.seasonNum || 1}:${g.gameTime}`); CardEngine.withdrawWeatherCards(`wx:dh:${st.seasonNum || 1}:${g.date}`); CardEngine.withdrawWeatherCards(`wx:field:${st.seasonNum || 1}:${g.gameTime}`); }
  StateManager.mutate(s => {
    const x = _wxResolve(s, ref).g;
    x.postponements = [...(x.postponements || []), entry];
    x.status = GAME_STATUS.SCHEDULED;
    x.isMakeup = true;
    // §122.70 a starter named for that day's game (a bullpen game in a doubleheader) was for that day: the makeup
    // starts whoever is in turn then. (Left on, a makeup months later started a pitcher long gone from the club.)
    delete x.userStarterId; delete x.keepRotation;
    delete x.lineupPlan;   // r240 §122.119 a lineup the GM set for that day was for that day: the makeup takes the one before it
    if (moves) {
      for (const m of moves) _wxMove(s, m.g, m.isUser, { date: m.date, gameTime: m.gameTime, venueId: m.g.venueId });
    } else if (slot) {
      if (slot.moveOther) _wxMove(s, slot.moveOther.g, slot.moveOther.isUser, { date: slot.date, gameTime: slot.moveOther.gameTime, venueId: slot.moveOther.g.venueId });
      _wxMove(s, x, isUser, slot);
      x.makeup = { how: slot.how, ...(slot.ticket ? { ticket: slot.ticket } : {}) };
    } else {
      // (No date at all — can't happen inside a season; the game is cancelled rather than lost.)
      x.status = GAME_STATUS.POSTPONED; x.cancelled = true; if (!isUser) x.played = true;
    }
    const when = x.cancelled ? 'cancelled' : `${x.isAllStar ? 'moved to' : 'makeup'} ${_wxDay(x.date)}${slot?.how?.endsWith('dh') ? ' (doubleheader)' : ''}`;
    if (isUser && slot?.how?.endsWith('dh')) dhFor = x.date;
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('weather', isUser ? s.userTeam.abbr : _wxTeamAbbr(s, gameTeams(x, isUser).homeId),
      `${x.isPlayoff ? 'Playoffs: ' : ''}${x.isAllStar ? 'The All-Star Game' : _wxMatchup(s, x, isUser)} postponed (${why}) — ${when}`, atMs)]);
    _wxSortSchedule(s);
  });
  if (dhFor) _wxDoubleheaderCard(dhFor, entry.date, atMs);
  if (isUser && hostCity) _wxTellPostponed(ref, entry, atMs, hostCity);   // §122.58 on the road
  if (isUser && !hostCity) {
    // §122.51 (phase 3b) the GM chose to wait it out (or left it), and it was lost late anyway: the crew's overtime
    // and an unhappy crowd. Waiting out a forecast that showed no game is a poor call.
    // (entry.gameTime: the game as scheduled — the game itself has moved to its makeup by now)
    if (waited && entry.decidedAt >= entry.gameTime - 15 * 60_000) {
      StateManager.mutate(s => {
        const u = s.userTeam;
        if (u.finances) Finance.post(u.finances, -WX_DECIDE.overtimeK, 'facilities', 'Grounds crew overtime', atMs);
        changeAtmosphere(s, WX_DECIDE.lateAtmo, { source: 'weather', atMs });   // r387 §122.288
      });
      if (!waited.auto) CardEngine.noteWeatherCall({ kind: 'calloff', choice: 'no', poor: (waited.chance ?? 0) >= 80 }, atMs);
    }
    _wxTellPostponed(ref, entry, atMs);
  }
}

/**
 * _suspendGame(ref, atMs) — the weather stopped a game before it could be
 * finished (SimEngine's ruling: suspended). It stays as it stands and picks
 * up on another day — found like a makeup (playoffs: the next day) — at
 * exactly the inning, outs and runners where it stopped.
 */
function _suspendGame(ref, atMs) {
  const st = StateManager.get();
  const { g, isUser } = _wxResolve(st, ref);
  if (!g) return;
  const moves = g.isPlayoff ? seriesShift(st, g, isUser) : null;
  const slot = moves ? null : findMakeupSlot(st, g, isUser, atMs);
  const sp = g.plays?.[g.plays.length - 1];
  StateManager.mutate(s => {
    const x = _wxResolve(s, ref).g;
    x.status = GAME_STATUS.SUSPENDED;
    x.suspension = { date: x.date, gameTime: x.gameTime, atMs, ...(sp?._suspended || {}),
                     cumOurScore: sp?.cumOurScore ?? 0, cumTheirScore: sp?.cumTheirScore ?? 0, text: sp?.description || 'Suspended' };
    if (moves) for (const m of moves) _wxMove(s, m.g, m.isUser, { date: m.date, gameTime: m.gameTime, venueId: m.g.venueId });
    else if (slot) {
      if (slot.moveOther) _wxMove(s, slot.moveOther.g, slot.moveOther.isUser, { date: slot.date, gameTime: slot.moveOther.gameTime, venueId: slot.moveOther.g.venueId });
      _wxMove(s, x, isUser, slot);
    }
    x.resumeAt = x.gameTime;
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('weather', isUser ? s.userTeam.abbr : _wxTeamAbbr(s, gameTeams(x, isUser).homeId),
      `${x.isPlayoff ? 'Playoffs: ' : ''}${_wxMatchup(s, x, isUser)} suspended (${_wxReasonWord(sp?._suspended?.reason)}) — resumes ${_wxDay(x.date)}`, atMs)]);
    _wxSortSchedule(s);
  });
}

/**
 * _resumeGame(ref, atMs) — a suspended game's turn. Its resumption has its
 * own weather: if that rains it out (or would stop it again), it waits for
 * another day; otherwise the rest of the game goes on the clock
 * (SimEngine.resumeTimeline) and it's live again.
 */
function _resumeGame(ref, atMs) {
  _ensureWeatherPlans(atMs);
  const st = StateManager.get();
  const { g, isUser } = _wxResolve(st, ref);
  if (!g || g.status !== GAME_STATUS.SUSPENDED) return;
  const plan = g.wx;
  if (!plan || !plan.resumeOk) {
    const moves = g.isPlayoff ? seriesShift(st, g, isUser) : null;
    const slot = moves ? null : findMakeupSlot(st, g, isUser, atMs);
    StateManager.mutate(s => {
      const x = _wxResolve(s, ref).g;
      x.postponements = [...(x.postponements || []), { date: x.date, gameTime: x.gameTime, decidedAt: atMs, reason: plan?.reason || 'rain', calledBy: plan?.calledBy || 'forecast', resumption: true }];
      if (moves) for (const m of moves) _wxMove(s, m.g, m.isUser, { date: m.date, gameTime: m.gameTime, venueId: m.g.venueId });
      else if (slot) {
        if (slot.moveOther) _wxMove(s, slot.moveOther.g, slot.moveOther.isUser, { date: slot.date, gameTime: slot.moveOther.gameTime, venueId: slot.moveOther.g.venueId });
        _wxMove(s, x, isUser, slot);
      }
      x.resumeAt = x.gameTime;
      _wxSortSchedule(s);
    });
    return;
  }
  const sp = g.plays[g.plays.length - 1];
  // §109 the rest of the game, simulated now — from where it stopped, with each club's roster
  // as it is today. (A save from before r122 carries the rest already played: it's used as it is.)
  let rest = g.resumePlays || [], box = null, lineups = null;
  if (g.resumeState) {
    const t = gameTeams(g, isUser);
    const club = (id) => id === 'user' ? st.userTeam : (st.leagueTeams || []).find(x => x.id === id) || null;
    const [first, second] = isUser ? [st.userTeam, club(g.opponentId)] : [club(t.homeId), club(t.awayId)];
    const sim = generateResumption(isUser ? g : { ...g, isHome: true }, first, second, st.players, {
      resumeState: g.resumeState, partOne: g.plays, liveLineups: g.liveLineups || {}, phase: st.phase, isSpring: !!g.isSpring,
      norms: leagueNorms([st.userTeam, ...(st.leagueTeams || [])], st.players, { atMs: g.gameTime }),   // r321 §122.220
      staff: Coach.staffEffects(st.userTeam?.coachingStaff),
      rand: _gameDice(st, g, isUser, 'resume'), injuryYear: baseballYear(st),
      edges: isUser ? (g._edges || null) : null,   // r316 §122.211 the game's own, from its first pitch
      formDay: formDay(st, g.gameTime),   // r360 §122.261
    });
    rest = sim.plays; box = sim.boxScore; lineups = sim.liveLineups;
  }
  const more = resumeTimeline(rest, plan, sp);
  StateManager.mutate(s => {
    const x = _wxResolve(s, ref).g;
    const base = x.plays.length;
    x.plays = [...x.plays, ...more.map((p, k) => ({ ...p, playIndex: base + k }))];
    if (box) x._precomputedBoxScore = box;
    if (lineups) x.liveLineups = lineups;
    delete x.resumePlays;
    delete x.resumeState;
    x.status = GAME_STATUS.LIVE;
    x.resumedAt = plan.startAt;
  });
}

/**
 * _wxHoldForClubs(ref, atMs) — a doubleheader's second game waits for the
 * first (§102.3, §107): if either club's previous game — still going, or
 * finished after this one's first pitch (a long delay, extra innings) — ends
 * too late, this game's first pitch moves to DH_BREAK_MIN after it (its
 * weather plan is worked out again). → true if it waits.
 */
function _wxHoldForClubs(ref, atMs) {
  const st = StateManager.get();
  const { g, isUser } = _wxResolve(st, ref);
  if (!g) return false;
  const t = gameTeams(g, isUser);
  // §107 both clubs through with the game before this one — still going, or finished after this one's
  // first pitch (our game two is looked at only once game one is committed, so "still live" alone missed it).
  const free = Math.max(clubFreeAt(st, t.homeId, g.gameTime, g), clubFreeAt(st, t.awayId, g.gameTime, g));
  const need = free ? free + GAME_WEATHER.DH_BREAK_MIN * 60_000 : 0;
  if (!need || need <= g.gameTime) return false;
  StateManager.mutate(s => {
    const x = _wxResolve(s, ref).g;
    // §122.71 the first pitch it was scheduled for (the crew's word and the GM's calls before the wait were about it)
    x.heldFrom ??= x.gameTime;
    x.gameTime = need;
    x.wx = null;
    if (isUser) _wxSortSchedule(s);
  });
  return true;
}

/** r200 a pitcher named to start a later game today (a doubleheader's bullpen game) isn't used in relief before it. */
function _savedForLater(state, game) {
  return (state.schedule || [])
    .filter(g => g !== game && g.date === game.date && (g.gameTime || 0) > (game.gameTime || 0)
      && g.userStarterId && g.status !== GAME_STATUS.FINAL)
    .map(g => g.userStarterId);
}

/**
 * _wxAtFirstPitch(state, g, isUser) — the weather a game is played in:
 * its plan, the park report through it, and the record kept on the game
 * (the weather at first pitch, the field after any rain before it).
 * → { sim: { plan, conditions }, record } — null for a game without a plan.
 */
function _wxAtFirstPitch(state, g, isUser) {
  const ctx = weatherContext(state);
  const vg = _wxVenueGame(state, g, isUser);
  const plan = g.wx && g.wx.gameTime === g.gameTime && !g.wx.resumption && _wxPlanFits(g.wx, vg) ? g.wx : gameWeatherPlan(ctx, vg);
  if (plan.outcome === PLAN_OUTCOME.POSTPONED) return null;
  const conditions = gameConditions(ctx, plan);
  return { plan, sim: { plan, conditions }, record: gameRecord(ctx, plan, conditions) };
}

/**
 * _leagueGameEvents(state, clockMs)
 * CPU games due on the clock: first pitch reached (simulate with the rosters
 * of that moment) or final out reached (commit). Sorted by time.
 */
function _leagueGameEvents(state, clockMs) {
  const out = [];
  for (const [date, games] of Object.entries(state.leagueSchedule?.dayMap || {})) {
    games.forEach((cg, i) => {
      if (cg.played) return;
      const ref = { user: false, id: cg.id };
      // §102.3 the weather: a postponement at the moment it's decided; a start
      // that waits on the weather; a suspension at the moment play stops; a
      // suspended game's turn.
      const ppd = cg.wx?.outcome === PLAN_OUTCOME.POSTPONED && !cg.wx.resumption;
      if (_WX_OPEN.has(cg.status) && ppd && cg.wx.decidedAt <= clockMs) {
        out.push({ kind: 'ppd', ref, at: cg.wx.decidedAt });
      } else if (cg.status === GAME_STATUS.SCHEDULED && Number.isFinite(cg.gameTime) && cg.gameTime <= clockMs) {
        out.push({ kind: ppd ? 'wait' : 'start', date, i, ref, at: cg.gameTime });
      } else if (cg.status === GAME_STATUS.LIVE && _playsEndMs(cg) <= clockMs) {
        const suspended = cg.plays?.[cg.plays.length - 1]?.type === 'game_suspended';
        out.push({ kind: suspended ? 'suspend' : 'final', date, i, ref, at: _playsEndMs(cg) });
      } else if (cg.status === GAME_STATUS.SUSPENDED && Number.isFinite(cg.gameTime) && cg.gameTime <= clockMs) {
        out.push({ kind: 'resume', ref, at: cg.gameTime });
      }
    });
  }
  return out.sort((a, b) => a.at - b.at || (a.kind === 'final' ? -1 : 1));
}

/**
 * _startLeagueGame(date, i)
 * First pitch of a CPU game: the full SimEngine pipeline (same as the user's
 * game) with both clubs' rosters as they are right now. Plays reveal on the
 * real clock for anyone watching (§28.4).
 */
/** r364 §122.265 a game's planned changes: spring's (how far through camp) and, for ours, the GM's plan for it. */
function _playPlanCtx(state, gameTime, gameIndex) {
  const camp = campShare(state, gameTime);
  return { camp, springExit: camp == null ? undefined : campExit(camp),
           exits: gameIndex == null ? null : exitsFor(state, gameIndex) };
}

function _startLeagueGame(date, i) {
  const state = StateManager.get();
  const cg    = state.leagueSchedule.dayMap[date][i];
  if (cg.isAllStar) return _startAllStarGame(date, i);
  const home  = state.leagueTeams.find(t => t.id === cg.homeId);
  const away  = state.leagueTeams.find(t => t.id === cg.awayId);
  if (!home || !away) {
    StateManager.mutate(s => { const g = s.leagueSchedule.dayMap[date][i]; g.status = GAME_STATUS.FINAL; g.played = true; g._void = true; });
    return;
  }
  const wx = _wxAtFirstPitch(state, cg, false);   // §102.3 the same weather as everyone's
  const sim = generatePlays(
    { ...cg, isHome: true, weather: null, fieldCondition: null, ...(wx?.record || {}) },
    home, away, state.players,
    { phase: state.phase, isSpring: !!cg.isSpring,
      norms: leagueNorms([state.userTeam, ...state.leagueTeams], state.players, { atMs: cg.gameTime }), weather: wx?.sim || null,   // r321 §122.220
      staff: Coach.staffEffects(state.userTeam?.coachingStaff), rand: _gameDice(state, cg, false), injuryYear: baseballYear(state),
      formDay: formDay(state, cg.gameTime),   // r360 §122.261
      ..._playPlanCtx(state, cg.gameTime, null) }   // r364 §122.265
  );
  StateManager.mutate(s => {
    const g = s.leagueSchedule.dayMap[date][i];
    g.plays                = sim.plays;
    g._precomputedBoxScore = sim.boxScore;
    g.liveLineups          = sim.liveLineups;
    g.status               = GAME_STATUS.LIVE;
    if (wx) { Object.assign(g, wx.record); g.wx = wx.plan; g.wxResult = sim.weather; }
    if (sim.resumeState) g.resumeState = sim.resumeState;   // §109
  });
}

/**
 * _finishLeagueGame(date, i)
 * Final out of a CPU game: result, standings, player stats + hot/cold log,
 * both rotations turn over, injuries for the players who actually played,
 * play data stripped (box score kept).
 * @returns {Object[]} injury events
 */
function _finishLeagueGame(date, i) {
  const st0 = StateManager.get();
  const cg0 = st0.leagueSchedule.dayMap[date][i];
  if (cg0.isAllStar) return _finishAllStarGame(date, i);
  const endMs = _playsEndMs(cg0);
  const hurtPlays = cg0.plays.filter(p => p._injury);   // §118 (the plays are dropped below)
  const last  = cg0.plays[cg0.plays.length - 1];
  const homeScore = last?.cumOurScore ?? 0, awayScore = last?.cumTheirScore ?? 0;
  const statKey = cg0.isPlayoff ? 'postseasonStats' : cg0.isSpring ? 'springStats' : 'stats';
  const stats = accumulateStats(cg0.plays, null, null, st0.players, statKey);
  const perGame = {};
  for (const play of cg0.plays) {
    if (!play._statDeltas || play._reverted || play.type === 'pinch_hit') continue;
    for (const [pid, list] of Object.entries(play._statDeltas)) {
      perGame[pid] = perGame[pid] || {};
      for (const { stat, delta } of list) perGame[pid][stat] = (perGame[pid][stat] || 0) + delta;
    }
  }

  StateManager.mutate(s => {
    const g    = s.leagueSchedule.dayMap[date][i];
    const home = s.leagueTeams.find(t => t.id === g.homeId);
    const away = s.leagueTeams.find(t => t.id === g.awayId);
    const outcome = homeScore > awayScore ? 'win' : homeScore < awayScore ? 'loss' : 'tie';
    const kind = g.isPlayoff ? 'playoff' : g.isSpring ? 'spring' : 'regular';
    _creditResult(home, outcome, kind);
    _creditResult(away, outcome === 'win' ? 'loss' : outcome === 'loss' ? 'win' : 'tie', kind);
    if (g.isPlayoff) {
      (s.pendingSeriesResults ||= []).push({ seriesId: g.seriesId, gameId: g.id, homeId: g.homeId, awayId: g.awayId,
                                   homeScore, awayScore, atMs: endMs });
    }
    _advanceRotation(home);
    _advanceRotation(away);
    // §78.5 the home club's gate (not in spring).
    if (!g.isSpring && home?.finances) {
      const gate = Finance.homeGate(s, home.id, { atMs: endMs, dayMs: g.gameTime, playoff: !!g.isPlayoff, weather: _gateWeather(s, g, false), noTicket: g.makeup?.ticket === 'one' });
      if (gate) { g.attendance = gate.attendance; g.gateK = gate.gateK; g.sellout = gate.sellout; }
    }
    const posKind = g.isPlayoff ? 'playoff' : g.isSpring ? 'spring' : 'regular';   // r164
    if (home) Development.countGame(s, home.id, g.gameTime, { kind: posKind });
    if (away) Development.countGame(s, away.id, g.gameTime, { kind: posKind });
    for (const [pid, m] of Object.entries(stats.players || {})) if (s.players[pid]) s.players[pid][statKey] = m[statKey];
    recordOutings(s, g.plays, endMs, posKind);   // §76: the arms' record (r167 and toward SP / RP)
    for (const [pid, d] of Object.entries(perGame)) _expose(s, pid, d);   // §122.9
    if (statKey === 'stats') for (const [pid, d] of Object.entries(perGame)) {
      if (s.players[pid]) s.players[pid]._impGameLog = appendGameLog(s.players[pid], s.currentGameIndex || 0, date, d, g.gameTime)._impGameLog;
    }
    g.homeScore = homeScore;
    g.awayScore = awayScore;
    g.played    = true;
    g.status    = GAME_STATUS.FINAL;
    g.endedAt   = endMs;
    g.boxScore  = g._precomputedBoxScore;
    delete g.plays;
    delete g._precomputedBoxScore;
    delete g.resumePlays;
    delete g.resumeState;
    _settleFinished(g);   // (the gate was read from the weather above)
    if (home && away) {
      const [w, l, ws, ls] = homeScore > awayScore ? [home, away, homeScore, awayScore] : [away, home, awayScore, homeScore];
      const tag = g.isPlayoff ? 'Playoffs: ' : g.isSpring ? 'Spring: ' : '';
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('result', w.abbr, homeScore === awayScore
          ? `${tag}${home.abbr} and ${away.abbr} tie ${homeScore}–${awayScore}`
          : `${tag}${w.abbr} def. ${l.abbr} ${ws}–${ls}`, endMs)]);
    }
    s.standings = computeFullStandings(s);
  });

  // §118 injuries: the players who left hurt, at their plays' moments. The
  // CPU GMs react at the final (IL / call-up through the ledger).
  const st  = StateManager.get();
  const g   = st.leagueSchedule.dayMap[date][i];
  const inj = injuriesFromPlays(st, hurtPlays, _gameKey(st, g, false));
  if (Object.keys(inj.players).length) {
    StateManager.mutate(s => {
      for (const [id, upd] of Object.entries(inj.players)) Object.assign(s.players[id], upd);
      // The CPU GMs react at once (IL / call-up through the ledger).
      for (const teamId of new Set(inj.events.map(e => e.teamId))) {
        applyRosterMutation(s, reconcileRoster(s, teamId, { autoManage: true, atMs: endMs }));
      }
    });
  }
  return inj.events.map(e => ({ ...e, atMs: endMs }));
}

// ─────────────────────────────────────────────────────────────
// CLUB FUNDS ON THE CLOCK (§78)
// ─────────────────────────────────────────────────────────────

/**
 * _payday(i, atMs) — the 1st / 15th (and once after the last game): salaries
 * and staff are paid, the media and local installments come in, and the
 * owner looks at the books. A worse mood (or an order) reaches the inbox.
 */
function _payday(i, atMs) {
  let res = null, review = null, amountK = 0, playerId = null, judged = null;
  StateManager.mutate(s => {
    res = Finance.payday(s, i, atMs, 'user');
    if (!res) return;
    s.userTeam.finances.payroll = Finance.payrollOf(s, 'user');
    review = Finance.ownerReview(s, atMs);
    judged = OwnerJudge.judgeMoney(s, review, atMs);   // r448 §122.348 a missed order warns; after the warning, the end
    const sign = res.total >= 0 ? '+' : '−';
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
      buildActivityFeedEntry('payday', s.userTeam.abbr,
        `Payday: ${formatK(res.paid.payroll)} in salaries${res.paid.staff ? `, ${formatK(res.paid.staff)} staff` : ''}`
        + ` · `
        + `${formatK(res.received.media + res.received.local)} media & sponsors (${sign}${formatK(Math.abs(res.total))})`, atMs)]);
    // The owner orders cuts: name the contract to move, due the next payday.
    if (judged !== 'fired' && review.stage === 'cuts' && !s.userTeam.finances.owner.order) {
      amountK = Finance.cutOrderAmount(s);
      const p = amountK > 0 ? Finance.contractToMove(s, amountK) : null;
      const cal = s.userTeam.finances.cal;
      const dueAt = cal?.paydays?.[cal.paid] ?? atMs + 14 * 86_400_000;
      if (p) {
        playerId = p.id;
        s.userTeam.finances.owner.order = { amountK, fromPayroll: Finance.payrollOf(s, 'user'), dueAt, playerId };
      }
    }
  });
  if (!res) return [];
  const rank = (st) => FinanceStages.indexOf(st);
  if (judged === 'fired') { CardEngine._queueFireNote(atMs + _rng(30, 90) * 60_000); return [{ type: 'PAYDAY', atMs, ...res }]; }   // r448 §122.348
  if (review.orderResult) CardEngine.deliverOwnerOrderResult({ ...review.orderResult, warned: judged === 'warned' }, atMs + _rng(30, 90) * 60_000);
  if (review.stage === 'cuts' && playerId) {
    CardEngine.deliverOwnerCutOrder(playerId, amountK, atMs + _rng(30, 120) * 60_000);
  } else if (review.lateCut) {   // r334 §122.235 too late for a cut: next season's target instead
    CardEngine.deliverOwnerLateCut(review.strain, atMs + _rng(30, 120) * 60_000);
  } else if (rank(review.stage) > rank(review.prev) && review.stage !== 'content') {
    CardEngine.deliverOwnerFinanceCard(review.stage, review.strain, atMs + _rng(30, 120) * 60_000);
  } else if (review.stage === 'concerned' && review.prev === 'concerned') {   // r449 §122.349 still concerned: Finance says so, and what eases it
    CardEngine.deliverOwnerStillConcerned(review.strain, atMs + _rng(30, 120) * 60_000);
  }
  return [{ type: 'PAYDAY', atMs, ...res }];
}
const FinanceStages = Finance.STAGES;

/**
 * _cpuPayday(teamId, i, atMs) — §78.5 a CPU club's payday: salaries and staff
 * paid, media and local money in, and its owner looks at the books. An owner
 * who orders cuts gets them before the trade deadline: the club moves a
 * contract to the club with the most room (a salary dump). After the
 * deadline he can only wait for the winter.
 */
function _cpuPayday(teamId, i, atMs) {
  let move = null;
  StateManager.mutate(s => {
    const res = Finance.payday(s, i, atMs, teamId);
    if (!res) return;
    const t = s.leagueTeams.find(x => x.id === teamId);
    t.finances.payroll = Finance.payrollOf(s, teamId);
    const review = Finance.ownerReview(s, atMs, teamId);
    const regPlayed = (s.schedule || []).filter(g => g._committed && !g.isSpring && !g.isPlayoff).length;
    if (review.stage === 'cuts' && regPlayed <= TRADE_DEADLINE_CLOSE) {
      move = cpuSalaryMove(s, teamId, atMs);
      if (move) {
        const name = s.players[move.playerId]?.name || 'A player';
        const to = s.leagueTeams.find(x => x.id === move.toId);
        const line = `${t.name} send ${name} (${formatK(move.salaryK)}) to ${to?.name || move.toId} — a salary move`;
        s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('trade', t.abbr, line, atMs)]);
        _wireAdd(s, [{ atMs, kind: 'trade', teamIds: [t.id, move.toId], text: line }]);
      }
    }
  });
  return move ? [{ type: 'CPU_SALARY_MOVE', ...move, atMs }] : [];
}

// ─────────────────────────────────────────────────────────────
// THE ALL-STAR GAME (§75)
// ─────────────────────────────────────────────────────────────

/**
 * r201 §122.78 _agentAsks(game, endMs) — after our last game before the All-Star break, and after our
 * last regular-season game: the agent of our biggest breakout under contract may ask to redo the deal.
 */
function _agentAsks(game, endMs) {
  if (!game || game.isSpring || game.isPlayoff || game.isAllStar || game.regularSeasonIndex == null) return;
  const st = StateManager.get();
  const season = st.seasonNum || 1;
  const done = st._agentAskMoments?.season === season ? st._agentAskMoments : { season };
  const played = game.regularSeasonIndex + 1;
  const last = !(st.schedule || []).some(g => g.regularSeasonIndex != null && !g.isSpring && !g.isPlayoff
    && g.regularSeasonIndex > game.regularSeasonIndex);
  const moment = last && !done.end ? 'end' : played >= ALL_STAR_BREAK_AFTER_GAME && !done.break && !last ? 'break' : null;
  if (!moment) return;
  StateManager.mutate(s => { s._agentAskMoments = { ...done, [moment]: true, ...(moment === 'end' ? { break: true } : {}) }; });
  const r = dice(diceSeed(st), 'agent-ask', season, moment);
  for (const c of Offseason.breakoutAsks(StateManager.get(), 1)) {
    CardEngine.deliverAgentAsk(c, endMs + (AGENT_ASK.waitHours * 60 + Math.floor(r() * 120)) * 60_000, moment);
  }
}

/**
 * _allStarProgress(game, endMs)
 * After each of the user's regular-season games: the home crowd feeds the
 * hosting score; the league names the host (games 45–55); the host may lobby
 * for a bubble player; the rosters are named (after game 58) — and the host's
 * All-Star week is put on the calendar; after the break, the glow.
 */
function _allStarProgress(game, endMs) {
  if (!game || game.isSpring || game.isPlayoff || game.regularSeasonIndex == null) return;
  if (!StateManager.get().allStar) {
    StateManager.mutate(s => { s.allStar = AllStar.createAllStarState(s, s.baseYear || baseballYear(s)); });
  }
  const entry = AllStar.gameEntry(StateManager.get());
  if (!entry) return;   // a calendar from before §75 (a fresh team adds the game)
  const played = game.regularSeasonIndex + 1;

  StateManager.mutate(s => {
    const season = AllStar.seasonOf(s);
    if (game.isHome) {
      AllStar.accrueHomeGame(s);
      // Post-break glow for the host: the buzz fills the park.
      if (season.hostId === 'user' && played > ALL_STAR_BREAK_AFTER_GAME
          && played <= ALL_STAR_BREAK_AFTER_GAME + ALLSTAR_POST_GLOW_GAMES) {
        changeAtmosphere(s, 1, { source: 'allstar' });
      }
    }
  });

  let season = StateManager.get().allStar.season;

  // 1. The league names the host.
  if (!season.hostId && played >= season.announceAfterGame) {
    let named = null;
    StateManager.mutate(s => { named = AllStar.nameHost(s, endMs); });
    const st = StateManager.get();
    const host = named.hostId === 'user' ? st.userTeam : st.leagueTeams.find(t => t.id === named.hostId);
    StateManager.mutate(s => {
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('milestone', host?.abbr || 'LG', `${host?.name || 'A club'} will host the All-Star Game`)]);
      if (named.hostId === 'user') {
        // A post-break trade target who fell for the place during the week.
        AllStar.seasonOf(s).glowTradeAfterGame = ALL_STAR_BREAK_AFTER_GAME + 1 + Math.floor(eventRand() * 10);
      }
    });
    CardEngine.deliverAllStarHostCard(named, endMs + _rng(10, 40) * 60_000);
    season = StateManager.get().allStar.season;
  }

  // 2. The host's GM can lobby for a player on the bubble before rosters are set.
  if (season.hostId === 'user' && !season.influence && !season.squads
      && played >= ALLSTAR_SELECTION_AFTER_GAME - 3) {
    const pid = AllStar.bubblePlayer(StateManager.get());
    StateManager.mutate(s => { AllStar.seasonOf(s).influence = { playerId: pid, choice: null }; });
    if (pid) CardEngine.deliverAllStarLobbyCard(pid, endMs + _rng(20, 90) * 60_000, endMs + 2 * 86_400_000);
    season = StateManager.get().allStar.season;
  }

  // 3. The rosters.
  if (!season.squads && played >= ALLSTAR_SELECTION_AFTER_GAME) {
    CardEngine.withdrawAllStarLobbyCard();
    let mine = [];
    StateManager.mutate(s => {
      mine = AllStar.selectSquads(s, endMs);
      s.userTeam.morale = Math.min(100, (s.userTeam.morale ?? 50) + Math.min(4, mine.length));
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('milestone', s.userTeam.abbr, `All-Star rosters announced — ${mine.length} ${s.userTeam.abbr} All-Star${mine.length === 1 ? '' : 's'}`)]);
    });
    CardEngine.deliverAllStarSelectionCard(mine, endMs + _rng(30, 120) * 60_000);
    // All-Star week in our ballpark: the day before the game.
    const st = StateManager.get();
    if (st.allStar.season.hostId === 'user') {
      const day = new Date(entry.game.gameTime); day.setHours(0, 0, 0, 0);
      day.setDate(day.getDate() - Math.max(1, ALLSTAR_GAME_BREAK_DAY - 1));
      CardEngine.scheduleAllStarWeekCards(day.getTime(), entry.game.gameTime);
    }
    season = StateManager.get().allStar.season;
  }

  // 4. After the break, the host's trade suitor.
  if (season.glowTradeAfterGame && !season.glowTradeSent && played >= season.glowTradeAfterGame) {
    StateManager.mutate(s => { AllStar.seasonOf(s).glowTradeSent = true; });
    CardEngine.deliverAllStarTradeOffer(buildCardContext());
  }
}

/** First pitch of the All-Star Game: replacements named, then a live game. */
function _startAllStarGame(date, i) {
  let repl = [];
  StateManager.mutate(s => { repl = AllStar.prepareForGame(s); });
  const state = StateManager.get();
  const cg    = state.leagueSchedule.dayMap[date][i];
  const home  = AllStar.clubFor(state, cg.homeId);
  const away  = AllStar.clubFor(state, cg.awayId);
  const wx = _wxAtFirstPitch(state, cg, false);   // §102.3 the host park's weather
  const sim = generatePlays(
    { ...cg, isHome: true, weather: null, fieldCondition: null, ...(wx?.record || {}) },
    home, away, state.players,
    { phase: state.phase, isSpring: false, exhibition: true,
      norms: leagueNorms([state.userTeam, ...state.leagueTeams], state.players, { atMs: cg.gameTime }), weather: wx?.sim || null,   // r321 §122.220
      staff: Coach.staffEffects(state.userTeam?.coachingStaff), rand: _gameDice(state, cg, false) }
  );
  StateManager.mutate(s => {
    const g = s.leagueSchedule.dayMap[date][i];
    if (wx) { Object.assign(g, wx.record); g.wx = wx.plan; g.wxResult = sim.weather; }
    g.plays                = sim.plays;
    g._precomputedBoxScore = sim.boxScore;
    g.liveLineups          = sim.liveLineups;
    g.status               = GAME_STATUS.LIVE;
    for (const r of repl) {
      const out = s.players[r.outId], inn = s.players[r.inId];
      if (out && inn) s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('allstar', AllStar.clubFor(s, r.squadId)?.abbr || r.squadId, `All-Star replacement: ${inn.name} for ${out.name}`)]);
    }
  });
}

/** Final out of the All-Star Game: the result and the MVP. An exhibition —
 *  no standings, stats, rotations or injuries. */
function _finishAllStarGame(date, i) {
  const st0 = StateManager.get();
  const cg0 = st0.leagueSchedule.dayMap[date][i];
  const endMs = _playsEndMs(cg0);
  const last  = cg0.plays[cg0.plays.length - 1];
  let res = null;
  StateManager.mutate(s => {
    const g = s.leagueSchedule.dayMap[date][i];
    g.homeScore = last?.cumOurScore ?? 0;
    g.awayScore = last?.cumTheirScore ?? 0;
    g.played    = true;
    g.status    = GAME_STATUS.FINAL;
    g.endedAt   = endMs;
    g.boxScore  = g._precomputedBoxScore;
    delete g.plays;
    delete g._precomputedBoxScore;
    _settleFinished(g);
    res = AllStar.recordResult(s, g);
    const name = (id) => AllStar.clubFor(s, id)?.name || id;
    const [w, l, ws, ls] = g.homeScore > g.awayScore ? [g.homeId, g.awayId, g.homeScore, g.awayScore]
                                                     : [g.awayId, g.homeId, g.awayScore, g.homeScore];
    const mvp = res.mvpId && s.players[res.mvpId];
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
      buildActivityFeedEntry('result', w, `All-Star Game: ${name(w)} def. ${name(l)} ${ws}–${ls}${mvp ? ` · MVP ${mvp.name}` : ''}`)]);
    if (mvp && mvp.teamId === 'user') s.userTeam.morale = Math.min(100, (s.userTeam.morale ?? 50) + 2);
  });
  const mvp = res?.mvpId && StateManager.get().players[res.mvpId];
  if (mvp && mvp.teamId === 'user') CardEngine.deliverAllStarMvpCard(mvp.id, endMs + _rng(5, 20) * 60_000);
  return [];
}

// ─────────────────────────────────────────────────────────────
// SEASON PROGRESS — end of season + playoffs on the league clock (§68)
// ─────────────────────────────────────────────────────────────

// Playoff finals waiting to be applied to the bracket (filled inside commit /
// CPU-finish mutations, drained by _seasonProgress in time order) live in the
// save, `state.pendingSeriesResults` — r139 §121: a module-level queue would
// carry a look-ahead's results into the real season.

const REGULAR_PHASES = new Set([PHASE.REGULAR_SEASON, PHASE.ALL_STAR_BREAK, PHASE.TRADE_DEADLINE]);

function _regularSeasonDone(state) {
  const userDone = (state.schedule || []).filter(g => !g.isSpring && !g.isPlayoff).every(g => g._committed);
  if (!userDone) return false;
  for (const games of Object.values(state.leagueSchedule?.dayMap || {})) {
    for (const g of games) if (!g.isSpring && !g.isPlayoff && !g.played) return false;
  }
  return true;
}

/**
 * _seasonProgress(atMs)
 * Moves the league's season forward when its games say so — not when the
 * user's game index does. Applies playoff finals to the bracket (cancelling a
 * clinched series' remaining games), builds the bracket when the last
 * regular-season game in the league is final, starts each round when the
 * previous one is complete, and closes the season after the World Series.
 * @returns {Object[]} events ({ type: 'PHASE', to } …)
 */
function _seasonProgress(atMs) {
  const events = [];

  // 1. Playoff results → bracket.
  while (StateManager.get().pendingSeriesResults?.length) {
    let r = null;
    StateManager.mutate(s => { r = s.pendingSeriesResults.shift(); });
    let res = null;
    StateManager.mutate(s => { if (s.playoffBracket) res = recordGame(s.playoffBracket, r.seriesId, r); });
    if (res?.clinched) {
      _cancelSeriesGames(r.seriesId);
      _queueSeriesMilestone(res);
      events.push({ type: 'SERIES_FINAL', seriesId: r.seriesId, winnerId: res.winnerId, loserId: res.loserId });
    }
  }

  // 2. End of the regular season → bracket → Wild Card.
  let st = StateManager.get();
  if (REGULAR_PHASES.has(st.phase) && _regularSeasonDone(st)) {
    const standings = computeFullStandings(st);
    const results = _regularSeasonResults(st);
    const bracket = buildBracket(seedDivision(standings.divA, results), seedDivision(standings.divB, results));
    StateManager.mutate(s => { s.standings = standings; s.playoffBracket = bracket; });
    // §111 our season ends here when we're not in the bracket: the Season Over screen says how it ended.
    // (A division's seeds are its whole standings, in the tiebreak order; the first five play.)
    const seeded = [bracket.divA.seeds || [], bracket.divB.seeds || []];
    if (!seeded.some(d => d.slice(0, 5).some(t => t?.id === 'user'))) _queueMissedPlayoffs(StateManager.get(), seeded.find(d => d.some(t => t?.id === 'user')) || []);
    _applyPhase(PHASE.PLAYOFF_BRACKET_BUILD);
    events.push({ type: 'PHASE', to: PHASE.PLAYOFF_BRACKET_BUILD });
    _startRound('WILD_CARD', atMs);
    events.push({ type: 'PHASE', to: PHASE.WILD_CARD });
    return events;
  }

  // 3. A round finished → the next one, or the season is over.
  const round = roundForPhase(st.phase);
  if (round && st.playoffBracket && roundComplete(st.playoffBracket, round)) {
    const nr = nextRound(round);
    if (nr) {
      _startRound(nr, atMs);
      events.push({ type: 'PHASE', to: ROUND_PHASE[nr] });
    } else {
      _applyPhase(PHASE.SEASON_SUMMARY);
      events.push({ type: 'PHASE', to: PHASE.SEASON_SUMMARY });
      // The offseason calendar starts the midnight after the last out (§70).
      StateManager.mutate(s => { s.offseason = Offseason.createOffseason(atMs, s.seasonNum || 1); });
    }
  }
  return events;
}

/** Every regular-season final in the league (for head-to-head tiebreaks). */
function _regularSeasonResults(state) {
  const out = [];
  for (const g of state.schedule || []) {
    if (g.isSpring || g.isPlayoff || !g._committed || !g.score) continue;
    const [hs, as] = g.isHome ? [g.score.us, g.score.them] : [g.score.them, g.score.us];
    out.push({ homeId: g.isHome ? 'user' : g.opponentId, awayId: g.isHome ? g.opponentId : 'user', homeScore: hs, awayScore: as });
  }
  for (const games of Object.values(state.leagueSchedule?.dayMap || {})) {
    for (const g of games) if (!g.isSpring && !g.isPlayoff && !g.isAllStar && g.played) out.push(g);
  }
  return out;
}

/**
 * _startRound(round, atMs)
 * Places last round's winners and schedules every series of `round` on the
 * real calendar: one off day, then a game a day (World Series: travel days
 * after games 2 and 5), evening first pitch. The user's games join
 * state.schedule (the live pipeline); the rest join the league day map.
 */
function _startRound(round, atMs) {
  StateManager.mutate(s => { prepareRound(s.playoffBracket, round); });
  const st = StateManager.get();
  const first = new Date(atMs); first.setHours(0, 0, 0, 0); first.setDate(first.getDate() + 2);
  const nameOf = (id) => (st.leagueTeams.find(t => t.id === id)?.name || id);

  StateManager.mutate(s => {
    for (const series of roundSeries(s.playoffBracket, round)) {
      if (!series.teamA || !series.teamB) continue;
      let dayOffset = 0;
      for (const g of seriesGames(series)) {
        const real = new Date(first); real.setDate(real.getDate() + dayOffset);
        const times = GAME_TIMES_BY_DOW[['SUN','MON','TUE','WED','THU','FRI','SAT'][real.getDay()]] || ['7:05 PM'];
        const gameTime = _timeOn(real, times[times.length - 1]);
        const date = _displayDateFor(s, real.getTime());
        const common = { isPlayoff: true, playoffRound: round, seriesId: series.id,
                         seriesGame: g.gameNo, seriesLength: series.bestOf };
        if (g.homeId === 'user' || g.awayId === 'user') {
          const isHome = g.homeId === 'user';
          const oppId  = isHome ? g.awayId : g.homeId;
          const game = _makeGameObject({ index: s.schedule.length, opponent: nameOf(oppId), isHome,
            date, gameTime, isSpring: false, phase: ROUND_PHASE[round] });
          Object.assign(game, common, { opponentId: oppId });
          s.schedule.push(game);
        } else {
          (s.leagueSchedule.dayMap[date] = s.leagueSchedule.dayMap[date] || []).push({
            id: `po-${s.seasonNum || 1}-${series.id}-${g.gameNo}`, homeId: g.homeId, awayId: g.awayId,
            date, gameTime, isSpring: false, ...common,
            status: GAME_STATUS.SCHEDULED, played: false, homeScore: null, awayScore: null,
          });
        }
        dayOffset += 1 + (round === 'WORLD_SERIES' && (g.gameNo === 2 || g.gameNo === 5) ? 1 : 0);
      }
    }
  });
  _applyPhase(ROUND_PHASE[round]);
}

/** Remove a clinched series' games that will never be played. */
function _cancelSeriesGames(seriesId) {
  StateManager.mutate(s => {
    const before = s.schedule.length;
    s.schedule = s.schedule.filter(g => !(g.seriesId === seriesId && g.isPlayoff && !g._committed
                                         && g.status === GAME_STATUS.SCHEDULED));
    if (s.schedule.length !== before) s.schedule.forEach((g, i) => { g.index = i; });
    for (const [d, games] of Object.entries(s.leagueSchedule.dayMap)) {
      const kept = games.filter(g => !(g.seriesId === seriesId && g.isPlayoff && !g.played
                                       && g.status === GAME_STATUS.SCHEDULED));
      if (kept.length !== games.length) {
        if (kept.length) s.leagueSchedule.dayMap[d] = kept; else delete s.leagueSchedule.dayMap[d];
      }
    }
  });
}

function _timeOn(day, timeStr) {
  const [hm, mer] = timeStr.split(' ');
  let [h, m] = hm.split(':').map(Number);
  if (mer === 'PM' && h !== 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  const d = new Date(day); d.setHours(h, m, 0, 0);
  return d.getTime();
}

/** The baseball-calendar date shown for a real day (one offset for the season). */
/** §122.9 how much of him a game showed: plate appearances, or batters faced. */
/** §122.9 a game shows what a player really is; §122.15 ours faster (or slower) by the scouting director. */
function _expose(s, id, d) {
  const p = s.players[id];
  if (!p?._ratingGap) return;
  const k = p.teamId === 'user' ? Coach.scoutExposure(s.userTeam?.coachingStaff, p) : 1;
  exposeRatings(p, _faced(p, d) * k);
}

function _faced(p, d) {
  if (!p || !d) return 0;
  if (p.pos === 'SP' || p.pos === 'RP') return Math.round((d.ip || 0) * 3) + (d.h_allowed || 0) + (d.bb || 0) + (d.hbp || 0);
  return (d.ab || 0) + (d.bb || 0) + (d.hbp || 0) + (d.sf || 0);
}

function _displayDateFor(state, realMs) {
  const base = state.schedule[0];
  const baseReal = new Date(base.gameTime); baseReal.setHours(0, 0, 0, 0);
  const real = new Date(realMs); real.setHours(0, 0, 0, 0);
  const days = Math.round((real - baseReal) / 86_400_000);
  const [y, mo, d] = base.date.split('-').map(Number);
  return _isoDate(new Date(y, mo - 1, d + days));
}

/** Queue phase milestones (no game trigger) — playoff rounds only while the user is in them. */
function _queuePhaseMilestones(phase) {
  const st = StateManager.get();
  const round = roundForPhase(phase);
  if (round) {
    const inRound = roundSeries(st.playoffBracket, round)
      .some(sr => sr.teamA?.id === 'user' || sr.teamB?.id === 'user');
    if (!inRound) return;
  }
  const season = st.seasonNum || 1;
  for (const m of Object.values(MILESTONE_SCREENS)) {
    if (m.triggerPhase !== phase || (m.triggerGame !== null && m.triggerGame !== undefined)) continue;
    if (m.requiresHosting && !st.userTeam?._hostedAllStar) continue;
    if (m.minSeason && season < m.minSeason) continue;
    const key = `${m.id}@${season}`;
    if ((st.seenMilestones || []).includes(key)) continue;
    StateManager.mutate(s => {
      s.seenMilestones = [...(s.seenMilestones || []), key];
      s.milestoneQueue = [...(s.milestoneQueue || []), { ...m }];
    });
  }
}

/** §111 We missed the playoffs: Season Over, with the record and how far out we finished. */
function _queueMissedPlayoffs(st, rows = []) {
  const base = MILESTONE_SCREENS.SEASON_OVER;
  if (!base) return;
  const key = `SEASON_OVER@${st.seasonNum || 1}`;
  if ((st.seenMilestones || []).includes(key)) return;
  const u = st.userTeam, w = u.wins || 0, l = u.losses || 0;
  const i = rows.findIndex(x => x.id === 'user');
  const place = i >= 0 ? ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'][i] || `${i + 1}th` : null;
  const cut = rows[4];   // the last playoff spot in the division (five clubs go)
  const out = cut && i > 4 ? ((cut.wins - w) + (l - cut.losses)) / 2 : null;   // (0: tied, lost the tiebreak)
  const where = place ? `${place} in the division` : 'Out of the race';
  const behind = out == null ? '' : out > 0 ? `, ${out % 1 ? out.toFixed(1) : out} game${out === 1 ? '' : 's'} out of the last playoff spot` : ', out on the tiebreaker';
  StateManager.mutate(s => {
    s.seenMilestones = [...(s.seenMilestones || []), key];
    s.milestoneQueue = [...(s.milestoneQueue || []), { ...base, subtitle: `Finished ${w}–${l}. ${where}${behind}. ${base.subtitle}` }];
  });
}

/** The user's series ended: Series Won / Champions / Season Over. */
function _queueSeriesMilestone(res) {
  const sr = res.series;
  if (!sr || (sr.teamA?.id !== 'user' && sr.teamB?.id !== 'user')) return;
  const won = res.winnerId === 'user';
  const opp = won ? (sr.teamA.id === 'user' ? sr.teamB : sr.teamA) : (sr.teamA.id === 'user' ? sr.teamB : sr.teamA);
  const label = ROUND_LABEL[sr.round];
  const record = sr.teamA.id === 'user' ? `${sr.winsA}–${sr.winsB}` : `${sr.winsB}–${sr.winsA}`;
  const id = won ? (sr.round === 'WORLD_SERIES' ? 'CHAMPIONS' : 'SERIES_WON') : 'SEASON_OVER';
  const base = MILESTONE_SCREENS[id];
  if (!base) return;
  const subtitle = won
    ? (sr.round === 'WORLD_SERIES' ? `World Series won ${record} over the ${opp?.name}. ${base.subtitle}`
                                   : `${label} won ${record} over the ${opp?.name}. ${base.subtitle}`)
    : `Eliminated ${record} by the ${opp?.name} in the ${label}. ${base.subtitle}`;
  StateManager.mutate(s => { s.milestoneQueue = [...(s.milestoneQueue || []), { ...base, subtitle }]; });
}

// ─────────────────────────────────────────────────────────────
// ROSTER CLOCK (§65)
// ─────────────────────────────────────────────────────────────

/**
 * advanceClock(nowMs = clockNow(), { events, reconcileAll })
 * Moves the league's roster clock forward to min(nowMs, first pitch of the
 * next unplayed game) and makes everything due by then happen, in order:
 *   1. roster cards past their deadline auto-resolve (at their deadline);
 *   2. TransactionEngine.applyDue — trades, arrivals, IL clearances,
 *      day-to-day returns, the GM's vacancy deadline / manager call-up;
 *   3. the inbox is synced to the roster (new cards, withdrawn ghosts).
 * Cheap and write-free when nothing is due (called every app tick).
 *
 * @param {Number} [nowMs]
 * @param {Object} [opts]
 * @param {Object[]} [opts.events]       extra events for the card sync (injuries)
 * @param {Boolean}  [opts.reconcileAll] reconcile every team (commit)
 * @returns {{ changed: Boolean, events: Object[], clockMs: Number }}
 */
export function advanceClock(nowMs = clockNow(), opts = {}) {
  const state = StateManager.get();
  if (!state?.userTeam) return { changed: false, events: [], clockMs: nowMs };
  const clockMs = rosterClock(state, nowMs);

  // League games and roster moves interleave in real-time order: before each
  // CPU first pitch / final out, everything due by that moment happens first.
  const events = [...(opts.events || [])];
  let changed = false;
  // §78: every club's books (a save from before r76 opens the CPU clubs'),
  // and this season's pay calendar (built once per season from the schedule).
  const season = state.seasonNum || 1;
  const clubIds = ['user', ...(state.leagueTeams || []).map(t => t.id)];
  if ((state.leagueTeams || []).some(t => !t.finances)
      || [state.userTeam, ...(state.leagueTeams || [])].some(t => t.finances?.cal?.seasonNum !== season)) {
    StateManager.mutate(s => {
      for (const t of s.leagueTeams || []) if (!t.finances) Finance.initClubBooks(s, t.id);
      for (const id of clubIds) Finance.ensureSeason(s, id);
    });
  }
  // §90 the league's trade desk: one moment a day when CPU clubs make deals.
  if (!state.tradeDesk?.nextAtMs) StateManager.mutate(s => { s.tradeDesk = { ...(s.tradeDesk || {}), nextAtMs: LeagueTrades.nextDeskAt(clockMs, diceSeed(state)) }; });
  // r139 a save from before r139 has no roster-step mark: its roster clock counts from now on
  // (rather than replaying every due moment since the save began as a new event).
  if (state.rosterStepAt == null) StateManager.mutate(s => { s.rosterStepAt = clockMs; });
  if (state.faLookAt == null) StateManager.mutate(s => { s.faLookAt = clockMs; });   // §122 daily looks count from here
  if (!Number.isFinite(state._wearDay)) StateManager.mutate(s => { s._wearDay = dayOf(clockMs); });   // r386 §122.287 the 5 AM rest counts from tomorrow
  if (state.indie?.at == null) StateManager.mutate(s => { s.indie = { ...(s.indie || {}), at: clockMs }; });   // r361 §122.262 its nights count from here
  if (state.staffLookAt == null) StateManager.mutate(s => { s.staffLookAt = clockMs; });   // r196 the staff's looks count from here
  // r336 §122.237 the other offices' people (a new game, or a save from before r336): named once the league is staffed
  if (!state.userTeam.supportStaff?.ticketOffice?.id) StateManager.mutate(s => { ensureSupportStaff(s); });
  // r213 §122.91 a save from before r213: this season's emergency nights, from here on
  if (state.emergencies?.season == null && state.userTeam) _planEmergencies(clockMs);
  // r222 §122.101 every player's plan for after the season (a new season, a new team, or a save from before r222)
  if (state.userTeam && state.retirePlans?.season !== (state.seasonNum || 1)) {
    StateManager.mutate(s => { Retirement.settlePlans(s); s.retirePlans = { season: s.seasonNum || 1 }; });
  }
  let overdueRun = false;
  for (let guard = 0; guard < 12000; guard++) {
    _wxReplanDue(clockMs);           // §122.51 a weather decision that changes our game
    _ensureWeatherPlans(clockMs);   // §102.3 every game's weather, a few hours ahead
    const st   = StateManager.get();
    const game = [..._leagueGameEvents(st, clockMs), ..._userWeatherEvents(st, clockMs)].sort((a, b) => a.at - b.at)[0];
    const os   = Offseason.dueSteps(st, clockMs)[0];
    const fin  = clubIds.flatMap(id => Finance.dueSteps(st, clockMs, id)).sort((a, b) => a.at - b.at)[0];
    const desk = st.tradeDesk?.nextAtMs <= clockMs ? { kind: 'desk', at: st.tradeDesk.nextAtMs } : null;
    // r139 §121 a roster change due (a move, a return, a deadline) is an event at its own moment.
    const rAt = _nextRosterDue(st, clockMs, { overdue: !overdueRun });
    const roster = rAt != null ? { kind: 'roster', at: rAt } : null;
    if (rAt != null && rAt <= (st.rosterStepAt ?? -Infinity)) overdueRun = true;
    // §102.5 the manager's question when rain threatens our game — at its own moment (r139: was
    // asked only if the app happened to be open then; reopened later, "too late to ask").
    const askAt = _wxNextAsk(st, clockMs);
    const ask = askAt != null ? { kind: 'wxask', at: askAt } : null;
    // r170 the groundskeeper reads the forecast for our next home game: the extra crew?
    const prepAt = _fieldNextAsk(st, clockMs);
    const prep = prepAt != null ? { kind: 'fieldask', at: prepAt } : null;
    // §122.51 the grounds crew's word about our next home games' weather, each moment at its own time.
    const tellAt = _wxStoryNext(st, clockMs);
    const tell = tellAt != null ? { kind: 'wxtell', at: tellAt } : null;
    // r361 §122.262 each night, the unsigned's games (they keep playing, off-screen; engine/IndieLeague.js)
    const indAt = nextIndieNight(st, clockMs);
    const indie = indAt != null ? { kind: 'indie', at: indAt } : null;
    // r375 §122.276 Scouting's look at our starred players and the games since (a few times a day)
    const starAt = CardEngine.nextStarredSweep(st, clockMs);
    const starLook = starAt != null ? { kind: 'starred', at: starAt } : null;
    // §122 each day, the CPU clubs look at the free agents.
    const lookAt = _nextFaLook(st, clockMs);
    const look = lookAt != null ? { kind: 'falook', at: lookAt } : null;
    // r196 §122.73 the staff's look at the roster after each of our games: the rest and advice watches decide then.
    const sAt = CardEngine.staffLookAt(st);
    const staff = Number.isFinite(sAt) && sAt > (st.staffLookAt ?? -Infinity) && sAt <= clockMs ? { kind: 'staff', at: sAt } : null;
    // r213 §122.91 an emergency in the night, at its moment.
    const emAt = nextEmergencyAt(st, clockMs);
    const emergency = emAt != null ? { kind: 'emergency', at: emAt } : null;
    // r215 §122.94 the deadline story, a step at its moment.
    const dlStep = nextDeadlineStep(st, clockMs);
    const deadline = dlStep ? { kind: 'deadline', at: dlStep.atMs } : null;
    // r216 §122.95 the stretch run and October, a step at its moment.
    const srStep = nextStretchStep(st, clockMs);
    const stretch = srStep ? { kind: 'stretch', at: srStep.atMs } : null;
    // r218 §122.97 the winter, a day at a time.
    const wtStep = nextWinterStep(st, clockMs);
    const winter = wtStep ? { kind: 'winter', at: wtStep.atMs } : null;
    // r383 §122.284 a live message's few minutes up: the staff take the cautious side, at that moment
    const lvAt = (st.inbox || []).reduce((m, c) => (c._live && !c.resolved && Number.isFinite(c.expiresAtMs) && c.expiresAtMs <= clockMs && c.expiresAtMs < m) ? c.expiresAtMs : m, Infinity);
    const liveDue = lvAt < Infinity ? { kind: 'livedue', at: lvAt } : null;
    // r386 §122.287 the hitters' off-day rest, each day at 5 AM (no game under way then): the same moment however the
    // clock is run (the day's first tick came at a different moment in a look-ahead than in the app, and a late game
    // past midnight came before it or after; every day crossed is its own step, not one at the end)
    const wdBase = st._wearDay;
    const wdDate = new Date(wdBase * 86_400_000);
    const wdAt = new Date(wdDate.getUTCFullYear(), wdDate.getUTCMonth(), wdDate.getUTCDate() + 1, 5, 0, 0, 0).getTime();
    const wearDay = st.phase !== PHASE.SETUP && wdAt <= clockMs ? { kind: 'wearday', at: wdAt } : null;
    const cands = [game, os && { kind: 'offseason', ...os }, fin && { ...fin, kind: `fin:${fin.kind}` }, desk, roster, ask, prep, tell, indie, starLook, liveDue, wearDay, look, staff, emergency, deadline, stretch, winter].filter(Boolean);
    const next = cands.sort((a, b) => a.at - b.at)[0] || null;
    if (!next) break;
    // r139 §121 the cards due by this moment arrive before it (a card the event withdraws, after it, never does).
    CardEngine.releaseDueCards(next.at);
    const step = _rosterStep(next.at, {});
    events.push(...step.events);
    // r139 §121 each event draws from its own stream (named for the event, never the moment it's computed).
    withDice(dice(diceSeed(st), 'clock', next.kind, next.at, next.date ?? '', next.i ?? '', next.teamId ?? '', next.step ?? '',
                  next.ref ? `${next.ref.user ? 'u' : next.ref.date}:${next.ref.i}` : ''), () => {
    if (next.kind === 'start') { if (!_wxHoldForClubs(next.ref, next.at)) _startLeagueGame(next.date, next.i); }
    else if (next.kind === 'final') events.push(..._finishLeagueGame(next.date, next.i));
    else if (next.kind === 'ppd') _postponeGame(next.ref, next.at);
    else if (next.kind === 'wait') StateManager.mutate(s => { const x = _wxResolve(s, next.ref).g; if (x) x.status = GAME_STATUS.DELAYED; });
    else if (next.kind === 'suspend') _suspendGame(next.ref, next.at);
    else if (next.kind === 'resume') _resumeGame(next.ref, next.at);
    else if (next.kind === 'fin:accrue') StateManager.mutate(s => { Finance.accrueDay(s, next.day, next.teamId); });
    else if (next.kind === 'fin:payday') events.push(...(next.teamId === 'user' ? _payday(next.i, next.at) : _cpuPayday(next.teamId, next.i, next.at)));
    else if (next.kind === 'desk') { events.push(..._runTradeDesk(next.at)); _leaguePositions(next.at); _drainagePitch(next.at); }
    else if (next.kind === 'roster') { /* the roster step above was the event */ }
    else if (next.kind === 'staff') StateManager.mutate(s => { s.staffLookAt = next.at; });   // (the roster step above looked)
    else if (next.kind === 'wxask') _wxUserCards(next.at);
    else if (next.kind === 'fieldask') _fieldPrepCards(next.at);
    else if (next.kind === 'wxtell') _wxStoryTell(next.at);
    else if (next.kind === 'deadline') CardEngine.deliverDeadlineStep(next.at, buildCardContext());
    else if (next.kind === 'stretch') CardEngine.deliverStretchStep(next.at, buildCardContext());
    else if (next.kind === 'winter') CardEngine.deliverWinterStep(next.at, buildCardContext());
    else if (next.kind === 'emergency') {
      StateManager.mutate(s => { const p = (s.emergencies?.plan || []).find(x => !x.done && x.atMs === next.at); if (p) p.done = true; });
      CardEngine.deliverEmergency(next.at, buildCardContext());
    }
    else if (next.kind === 'indie') StateManager.mutate(s => { playIndieNight(s, next.at); });   // r361 §122.262
    else if (next.kind === 'starred') { CardEngine.starredSweep(next.at); CardEngine.leagueNewsSweep(next.at); }   // r375 §122.276; r427 §122.325 the league's moves at the same look
    else if (next.kind === 'wearday') StateManager.mutate(s => { Development.creditOffDays(s, next.at); });   // r386 §122.287
    else if (next.kind === 'livedue') for (const c of StateManager.get().inbox || []) { if (c._live && !c.resolved && c.expiresAtMs <= next.at) CardEngine.expire(c.instanceId, c.expiresAtMs); }   // r383 §122.284
    else if (next.kind === 'falook') {
      CardEngine.directorTips(next.at);   // §122.15 our scouting director hears first (or doesn't)
      StateManager.mutate(s => { s.faLookAt = next.at; events.push(...cpuFreeAgentLook(s, next.at)); });
    }
    else events.push(..._runOffseasonStep(next.step, next.at));
    events.push(..._seasonProgress(next.at));
    });
    // r139 what the event changed on the rosters is handled at its moment, not at the next computation.
    if (next.kind !== 'roster') events.push(..._rosterStep(next.at, {}).events);
    // r139 §121 an event that makes another game our next one (a postponement, a suspension, a new
    // season's first game) plans that game day then — dated at the event, not when the app next looks.
    runAt(next.at, () => planCardsForNextGame());
    _ratingPoint(next.at);   // r139 dated at the event that changed it, not when the pass ends
    changed = true;
  }
  events.push(..._seasonProgress(clockMs));
  const step = _rosterStep(clockMs, { reconcileAll: !!opts.reconcileAll, events });
  _ratingPoint(clockMs);
  return { changed: changed || step.changed || events.some(e => e.type === 'PHASE'),
           events: [...events, ...step.events], clockMs };
}

// ─────────────────────────────────────────────────────────────
// THE OFFSEASON ON THE CLOCK (§70)
// ─────────────────────────────────────────────────────────────

/**
 * _runOffseasonStep(step, atMs)
 * One step of the six-day offseason (OffseasonEngine has the work; this runs
 * it at its moment, delivers the GM's cards and records the league's moves).
 * Steps run once each, in order — catch-up after the app was closed replays
 * them at their own times.
 */
function _runOffseasonStep(step, atMs) {
  const events = [];
  let st = StateManager.get();
  const os = st.offseason;
  if (!os) return events;
  const done = () => StateManager.mutate(s => { if (s.offseason) s.offseason.done = [...(s.offseason.done || []), step]; });
  const cardAt = (n, hour) => Offseason._atHour(Offseason.dayStart(os, n), hour);
  const springAt = os.springAt;

  if (step === 'day1') {
    _applyPhase(PHASE.OFFSEASON);
    events.push({ type: 'PHASE', to: PHASE.OFFSEASON });
    let ev = [];
    StateManager.mutate(s => {
      ev = Offseason.beginOffseason(s, atMs);
      // §100 the offseason on the weather calendar: the climate blends from
      // where the season ended to the next spring's first day.
      addCalendarEntry(s, offseasonAnchor(os.dayStarts[0], springAt, springStartIso(baseballYear(s) + 1), s.seasonNum || 1));
    });
    _feedLeagueMoves(ev);
    // §112 the season, looked back on: every offseason message reads from it.
    StateManager.mutate(s => { if (s.offseason) s.offseason.review = seasonReview(s); });
    // r448 §122.348 the owner judges the season against his target: the hot seat, cleared, or the end
    let verdict = null;
    StateManager.mutate(s => { verdict = OwnerJudge.judgeSeason(s, atMs); });
    if (verdict?.verdict === 'fired') { CardEngine._queueFireNote(cardAt(1, OFFSEASON_CARD_HOUR)); done(); return events; }
    if (verdict && ['hotseat', 'cleared', 'still'].includes(verdict.verdict)) CardEngine.deliverOwnerJudgeNote(verdict, cardAt(1, OFFSEASON_CARD_HOUR) - 30 * 60_000);
    const offer = Offseason.ownershipOffer(StateManager.get());
    CardEngine.deliverOwnershipCard(offer, cardAt(1, OFFSEASON_CARD_HOUR), springAt);
    for (const e of ev.filter(e => e.type === 'RETIRED' && e.teamId === 'user')) {
      CardEngine.deliverRetirementNotice(e.playerId, e.age, cardAt(1, OFFSEASON_CARD_HOUR), e.owedYears, e.owedK);
    }
    // r164 §122.35 who kept and lost which positions over the season.
    const posTurn = ev.find(e => e.type === 'POSITIONS_TURN');
    if (posTurn) CardEngine.deliverPositionsTurnNotice(posTurn.changes, cardAt(1, OFFSEASON_CARD_HOUR + 1));
    // The manager's look back, and the winter's priority (due before free agency opens).
    CardEngine.deliverPriorityCard(cardAt(1, OFFSEASON_REVIEW_HOUR), Offseason.dayStart(os, 5));
    // §112.4 a champion's city wants its parade now, not on day 9.
    if (StateManager.get().offseason?.review?.outcome === 'champion') CardEngine.deliverFanEventCard(cardAt(1, 15), Offseason.dayStart(os, 4));
    // r147 promises judged on the season's record (a podium promise, a roster called set).
    CardEngine.keepPromises('season_end', cardAt(1, 14));
    done();
    return events;
  }

  // §112 the ten days: the staff (2), hiring (3), contracts (4), free agency (5–10),
  // the winter meetings (6–7), the front office (9).
  if (step === 'day2') {
    if (Offseason.managerContractIsUp(StateManager.get())) {
      CardEngine.deliverManagerContractCard(cardAt(2, OFFSEASON_CARD_HOUR), springAt);
    }
    // §112.2 each coach, evaluated on their side of the game: a deal that's
    // up (renew or let go) or a hard year under contract (keep or fire) is a
    // card from the manager; the rest is a line in the Recent feed.
    st = StateManager.get();
    const up = new Set(Offseason.coachesUp(st));
    const U = st.offseason?.review?.units;
    let k = 0;
    for (const role of Coach.COACH_ROLES) {
      const c = st.userTeam.coachingStaff?.[role];
      if (!c || c.vacant) continue;
      // r221 §122.100 a coach who took another club's manager job (the story arc) leaves now: the chair is open for day 3.
      if (c._leaving?.season === (st.seasonNum || 1)) {
        const club = (st.leagueTeams || []).find(t => t.id === c._leaving.clubId);
        StateManager.mutate(s => {
          Coach.vacate(s.userTeam.coachingStaff, role, s);
          s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('coaching', s.userTeam.abbr,
            `${c.name} leaves to manage the ${club?.name || 'another club'}. The ${Coach.ROLE_INFO[role].title.toLowerCase()} job is open.`, atMs)]);
        });
        st = StateManager.get();
        continue;
      }
      const ev = Coach.evaluate(role, U);
      const at = atMs + (25 + 40 * k + Math.floor(eventRand() * 20)) * 60_000;
      if (up.has(role) || ev.verdict === 'poor') {
        if (CardEngine.deliverCoachReviewCard(role, up.has(role) ? 'up' : 'poor', at, Offseason.dayStart(os, 5))) k++;
      } else if (ev.facts.length) {
        StateManager.mutate(s => {
          s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('coaching', s.userTeam.abbr,
            `Staff review — ${c.name}, ${Coach.ROLE_INFO[role].title}: ${ev.facts[0]}. Signed through ${seasonName((c.contractExpiry || 2) - 1)}.`, atMs)]);
        });
      }
    }
    // r147 the bills put off until the winter come due (decide before spring); a sponsor who didn't renew.
    CardEngine.keepPromises('winter', cardAt(2, 16), springAt);
    done();
    return events;
  }

  if (step === 'day3') {
    // §112.2 candidates for every empty chair (a coach let go on day 2).
    for (const role of Offseason.coachVacancies(StateManager.get())) {
      CardEngine.deliverCoachHireCard(role, atMs + Math.floor(eventRand() * 90) * 60_000, springAt);
    }
    done();
    return events;
  }

  if (step === 'day4') {
    let ev = [];
    StateManager.mutate(s => { ev = Offseason.contractDay(s, atMs); });
    _feedLeagueMoves(ev);
    for (const { player } of Offseason.userExpiring(StateManager.get())) {
      CardEngine.deliverResignCard(player.id, cardAt(4, OFFSEASON_CARD_HOUR), springAt);
    }
    // §112.3 the young core (lock them up?) and the overpaid (keep or release?),
    // through the afternoon; due when free agency opens.
    const faOpens = Offseason.dayStart(os, 5);
    Offseason.extensionCandidates(StateManager.get()).forEach((c, i) =>
      CardEngine.deliverExtensionCard(c, cardAt(4, 12) + (i * 50 + Math.floor(eventRand() * 30)) * 60_000, faOpens));
    Offseason.releaseCandidates(StateManager.get()).forEach((c, i) =>
      CardEngine.deliverReleaseCard(c, cardAt(4, 15) + (i * 50 + Math.floor(eventRand() * 30)) * 60_000, faOpens));
    done();
    return events;
  }

  if (/^day([5-9]|10)$/.test(step)) {
    // §122 free agency opens with this year's class: the only time new players join the league.
    if (step === 'day5') {
      StateManager.mutate(s => {
        const ev = Offseason.newFreeAgentClass(s, atMs)[0];
        const n = ev?.playerIds?.length || 0;
        if (!n) return;
        const line = `Free agency opens — this year's class: ${n} new players join the market`;
        s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('milestone', 'LEAGUE', line, atMs)]);
        _wireAdd(s, [{ atMs, kind: 'signing', teamIds: [], text: line }]);
      });
      // r147 a player the scouts saw at our ballpark is in the class.
      CardEngine.keepPromises('fa_opens', atMs + 2 * 3600_000);
    }
    _cpuFreeAgencyRound(atMs);
    // §112.5 the winter meetings (days 6–7): every club in one hotel — the
    // trade desk opens twice a day, busier, with more calls to us; Pro
    // Scouting brings its targets for the winter's priority on day 6.
    if (step === 'day6') {
      StateManager.mutate(s => { if (s.offseason) { s.offseason.meetings = true; s.offseason.meetingsAt = atMs; } });
      CardEngine.deliverMeetingsTargets(atMs);
    }
    if (step === 'day6' || step === 'day7') events.push(..._runTradeDesk(atMs + Math.floor(eventRand() * 90) * 60_000, { extra: true }));
    if (step === 'day8') _meetingsWrap(atMs);
    if (step === 'day5') CardEngine.deliverFreeAgentCards(cardAt(5, OFFSEASON_FA_CARD_HOUR), springAt);
    if (step === 'day8') CardEngine.deliverFreeAgentCards(cardAt(8, OFFSEASON_FA_CARD_HOUR), springAt);
    if (step === 'day9') {
      CardEngine.deliverGateReminder(cardAt(9, OFFSEASON_CARD_HOUR), springAt);
      // §112.4 the front office: next season's tickets, a campaign, the ballpark, the fans.
      const jit = () => Math.floor(eventRand() * 25) * 60_000;
      CardEngine.deliverTicketCard(cardAt(9, 10) + jit(), springAt);
      CardEngine.deliverCampaignCard(cardAt(9, 11) + jit(), springAt);
      CardEngine.deliverFacilityCard(cardAt(9, 13) + jit(), springAt);
      if (StateManager.get().offseason?.review?.outcome !== 'champion') CardEngine.deliverFanEventCard(cardAt(9, 15) + jit(), springAt);
    }
    done();
    return events;
  }

  if (step === 'spring') {
    // Required decisions still open were auto-resolved by the roster step at
    // this same moment (their deadline is spring). Now the new season.
    let ev = [], gmChanges = [], crowd = null;
    StateManager.mutate(s => {
      const records = Object.fromEntries((s.leagueTeams || []).map(t => [t.id, { wins: t.wins || 0, losses: t.losses || 0 }]));
      ev = Offseason.openNewSeason(s, atMs);
      // r390 §122.288 a new year's crowd: the park a little of the way back toward the club's own level (a message says so)
      crowd = newSeasonAtmosphere(s, ARCHETYPE[s.archetype]?.atmosphereStart);
      // r212 §122.90 a club or two has a new GM this spring
      gmChanges = gmTurnover(s, dice(diceSeed(s), 'gm-turnover', s.seasonNum), { records, rapportDefault: GM_RELATIONSHIP_DEFAULT });
      // §112.6 settled: a club rebuilt over the winter puts its call-ups in the lineup and the rotation.
      for (const t of s.leagueTeams || []) settleRoster(s, t.id, { autoManage: true });
      settleRoster(s, 'user');
      const { schedule, leagueSchedule } = generateLeagueCalendar(s.seasonNum, s.leagueTeams, new Date(springAt),
        { year: baseballYear(s), userDivisionId: s.userTeam.divisionId || 'A' });
      s.schedule       = schedule;
      s.leagueSchedule = leagueSchedule;
      addCalendarEntry(s, calendarAnchor(schedule, s.seasonNum, s.weatherTzMin));   // §100
      s.userTeam.finances.payroll = computePayroll(s);
    });
    _feedLeagueMoves(ev);
    _applyPhase(PHASE.SPRING_TRAINING);
    events.push({ type: 'PHASE', to: PHASE.SPRING_TRAINING });
    StateManager.mutate(s => {
      s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
        buildActivityFeedEntry('milestone', s.userTeam.abbr, `Spring training opens — ${seasonName(s.seasonNum)}`, atMs)]);
    });
    if (crowd && crowd.to !== crowd.from) CardEngine.tellNewSeasonCrowd(crowd, atMs + 9 * 3600_000);   // r390 §122.288 (the Ticket Office says so)
    // r147 promises for "next spring": the staff remembers, the boosters come back.
    CardEngine.keepPromises('spring', atMs + 10 * 3600_000);
    // r212 §122.90 the new GMs, in the feed; they (and a club we've never traded with) reach out this spring.
    StateManager.mutate(s => {
      const lines = gmChanges.map(c => buildActivityFeedEntry('milestone', (s.leagueTeams || []).find(t => t.id === c.teamId)?.abbr || '',
        `The ${(s.leagueTeams || []).find(t => t.id === c.teamId)?.name} have a new GM: ${c.name} takes over from ${c.prev}.`, atMs));
      if (lines.length) s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), ...lines]);
    });
    CardEngine.scheduleSpringGms(atMs, buildCardContext());
    _planEmergencies(atMs);   // r213 §122.91
    StateManager.mutate(s => { Retirement.settlePlans(s); s.retirePlans = { season: s.seasonNum || 1 }; });   // r222 §122.101
    return events;
  }
  return events;
}

/** r213 §122.91 this season's emergency nights (2–4), from its own dice. */
function _planEmergencies(atMs) {
  const st = StateManager.get();
  const season = st.seasonNum || 1;
  const plan = planEmergencies(st, atMs, dice(diceSeed(st), 'emergency-plan', season));
  StateManager.mutate(s => { s.emergencies = { ...(s.emergencies || {}), season, plan, situations: [] }; });
}

/** One CPU free-agency round, recorded in the activity feed. */
/** §112.5 the meetings are over: the busier desk closes; a line in Recent on what the league did there. */
function _meetingsWrap(atMs) {
  const st = StateManager.get();
  const from = st.offseason?.meetingsAt;
  if (!from) return;
  const deals = (st.transactions || []).filter(t => t.kind === 'trade' && t.status !== 'cancelled' && (t.createdAt || 0) >= from && (t.createdAt || 0) <= atMs);
  const ours = deals.filter(t => !t.league).length, league = deals.length - ours;
  StateManager.mutate(s => {
    s.offseason.meetings = false;
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('trade', s.userTeam.abbr,
      `The winter meetings wrap up: ${league} trade${league === 1 ? '' : 's'} around the league${ours ? `, and ${ours} of ours` : ''}.`, atMs)]);
  });
}

function _cpuFreeAgencyRound(atMs) {
  let ev = [];
  StateManager.mutate(s => { ev = Offseason.cpuFreeAgencyRound(s, atMs); });
  _feedLeagueMoves(ev);
}

/** League moves worth a line in the activity feed. */
function _feedLeagueMoves(events) {
  const st = StateManager.get();
  const level = st.leagueTalentOffset || 0;
  const abbrOf = (id) => id === 'user' ? st.userTeam.abbr : (st.leagueTeams.find(t => t.id === id)?.abbr || '');
  const lines = [];
  // §122.64 a CPU club's new manager.
  const mgrText = (e) => `${e.fired ? `${_clubName(st, e.teamId)} let manager ${e.out} go after a ${e.record} season` : `Manager ${e.out} leaves ${_clubName(st, e.teamId)}`}; ${e.in} takes over`;
  for (const e of events || []) if (e.type === 'MANAGER_CHANGE') lines.push([abbrOf(e.teamId), mgrText(e), e.atMs]);
  for (const e of events || []) {
    const p = st.players[e.playerId];
    if (!p) continue;
    const notable = (p.ovr || 0) - level >= 58 || e.teamId === 'user' || e.fromTeamId === 'user';
    const who = `${p.name} (${posLabel(p)}, OVR ${p.ovr})`;
    const at = e.atMs;
    if (e.type === 'FA_SIGNED') lines.push([abbrOf(e.teamId), `${abbrOf(e.teamId)} sign free agent ${who}`, at]);
    else if (e.type === 'RETIRED' && notable) lines.push([abbrOf(e.teamId), `${who} retires`, at]);
    else if (e.type === 'DEPARTED' && e.reason === 'abroad' && notable) lines.push([abbrOf(e.fromTeamId), `${who} signs with a club in another league`, at]);
    else if (e.type === 'FREE_AGENT' && notable) lines.push([abbrOf(e.fromTeamId), `${who} becomes a free agent`, at]);
  }
  // §90 the League wire keeps every signing, and the notable departures.
  const wire = [];
  for (const e of events || []) if (e.type === 'MANAGER_CHANGE') wire.push({ atMs: e.atMs, kind: 'manager', teamIds: [e.teamId], text: mgrText(e) });
  for (const e of events || []) {
    const p = st.players[e.playerId];
    if (!p) continue;
    const who = `${p.name} (${posLabel(p)}, OVR ${p.ovr})`;
    const nm = (id) => _clubName(st, id);
    if (e.type === 'FA_SIGNED') wire.push({ atMs: e.atMs, kind: 'signing', teamIds: [e.teamId], text: `${nm(e.teamId)} sign free agent ${who}` });
    else if (e.type === 'FREE_AGENT' && e.fromTeamId) wire.push({ atMs: e.atMs, kind: 'release', teamIds: [e.fromTeamId], text: `${who} leaves ${nm(e.fromTeamId)} as a free agent` });
    else if (e.type === 'RETIRED') wire.push({ atMs: e.atMs, kind: 'retire', teamIds: [e.teamId].filter(Boolean), text: `${who} retires${e.teamId ? ` (${nm(e.teamId)})` : ''}` });
  }
  if (wire.length) StateManager.mutate(s => _wireAdd(s, wire));
  if (!lines.length) return;
  StateManager.mutate(s => {
    s.activityFeed = pruneActivityFeed([...(s.activityFeed || []),
      ...lines.map(([abbr, text, at]) => buildActivityFeedEntry('signing', abbr, text, at))]);
  });
}

// ─────────────────────────────────────────────────────────────
// THE TRADE DESK AND THE LEAGUE WIRE (§90 Phase 4c)
// ─────────────────────────────────────────────────────────────

const _clubName = (st, id) => id === 'user'
  ? (st.userTeam.name || [st.userTeam.city, st.userTeam.nickname].filter(Boolean).join(' ') || 'Our club')
  : ((st.leagueTeams || []).find(t => t.id === id)?.name || id);
const _clubAbbr = (st, id) => id === 'user' ? st.userTeam.abbr : ((st.leagueTeams || []).find(t => t.id === id)?.abbr || id);

/**
 * _runTradeDesk(atMs) — the day's moment for CPU clubs to deal: every trade a
 * club with a need can make with a club that has the player (LeagueTrades),
 * carried out at once through the ledger. A club that wants one of OUR
 * players calls instead (§91): its opening offer reaches the inbox, and it
 * waits for our answer. The next desk is tomorrow.
 */
function _runTradeDesk(atMs, { extra = false } = {}) {
  const found = LeagueTrades.findLeagueTrades(StateManager.get(), atMs, dice(diceSeed(StateManager.get()), 'desk', atMs));
  const deals = found.filter(d => !d.call);
  for (const d of found.filter(x => x.call)) CardEngine.deliverTradeCall(d, atMs);
  CardEngine.deliverPromisedTalks(atMs);   // r338 §122.239 a GM's spring promise: the club calls
  CardEngine.runWatches(atMs);   // §99 searches Pro Scouting is keeping an eye on
  StateManager.mutate(s => {
    const last = { ...(s.tradeDesk?.lastTradeMs || {}) };
    for (const d of deals) {
      // (A club in the middle of a game finishes it first — the ledger holds
      // the deal until the final out: TransactionEngine._executeTrade.)
      s.transactions = [...(s.transactions || []), LeagueTrades.leagueTradeTx(d, atMs)];
      last[d.a] = atMs; last[d.b] = atMs;
    }
    // (extra: §112.5 a second desk at the winter meetings — the day's own desk still opens.)
    s.tradeDesk = { ...(s.tradeDesk || {}), nextAtMs: extra ? s.tradeDesk?.nextAtMs : LeagueTrades.nextDeskAt(atMs, diceSeed(s)), lastTradeMs: last };
  });
  // §90 as the deadline nears, Pro Scouting's best target for our biggest need.
  const g = regularIndex(StateManager.get());
  if (StateManager.get().phase !== PHASE.SPRING_TRAINING && g >= TRADE_DEADLINE_OPEN - 6 && g <= TRADE_DEADLINE_CLOSE - 1) CardEngine.deliverDeadlineIdea(atMs);
  return deals.length ? _rosterStep(atMs).events : [];
}

/** A trade in a line: who got whom, for whom, and the money. */
function _tradeLine(st, tx, { short = false } = {}) {
  const P = (id) => st.players[id];
  const ref = (id) => { const p = P(id); return p ? (short ? p.name : `${p.name} (${posLabel(p)}, OVR ${p.ovr})`) : 'a player'; };
  const list = (ids) => {
    const xs = (ids || []).map(ref);
    return xs.length <= 1 ? (xs[0] || 'nothing') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
  };
  const a = tx.teamId || 'user', b = tx.fromTeamId;
  const nm = short ? (id) => _clubAbbr(st, id) : (id) => _clubName(st, id);
  const got = tx.offer?.incomingIds || [], sent = tx.offer?.outgoingIds || [];
  let line = got.length
    ? `${nm(a)} acquire ${list(got)} from ${nm(b)}${sent.length ? ` for ${list(sent)}` : ''}`
    : `${nm(b)} acquire ${list(sent)} from ${nm(a)}`;
  if (short) return line;
  const cash = tx.offer?.cashK || 0;
  if (cash > 0) line += `, with ${formatK(cash)} from ${nm(b)}`;
  if (cash < 0) line += `, with ${formatK(-cash)} from ${nm(a)}`;
  for (const [id, pct] of Object.entries(tx.offer?.retain || {})) {
    const payer = got.includes(id) ? b : a;
    line += `; ${nm(payer)} keep paying ${Math.round(pct * 100)}% of ${P(id) ? `${P(id).name}'s` : 'a'} salary this season`;
  }
  return line;
}

/** Add entries to the League wire (this season and last, newest kept). */
function _wireAdd(draft, entries) {
  const season = draft.seasonNum || 1;
  const add = entries.map((e, i) => ({ id: `w-${e.atMs}-${(draft.leagueWire || []).length + i}`, season, ...e }));
  draft.leagueWire = [...(draft.leagueWire || []), ...add]
    .filter(e => e.season >= season - 1)
    .slice(-LEAGUE_TRADES.wireKeep);
}

/**
 * r168 §122.35 phase 6 — at the day's desk: a club somewhere moves a player to a new spot, a free
 * agent works out at one. On the wire; Pro Scouting tells us when it matters (CardEngine), Recent otherwise.
 */
function _leaguePositions(atMs) {
  if (!LeaguePos.leaguePositionsDue(StateManager.get(), atMs)) return;
  let ev = [];
  StateManager.mutate(s => { ev = LeaguePos.leaguePositionSteps(s, atMs, dice(diceSeed(s), 'leaguepos', atMs)); });
  if (!ev.length) return;
  const st = StateManager.get();
  StateManager.mutate(s => _wireAdd(s, ev.map(e => ({ atMs: e.atMs, kind: 'position', teamIds: e.teamId ? [e.teamId] : [],
                                                       text: _leaguePosLine(st, e) })).filter(e => e.text)));
  CardEngine.leaguePositionNews(ev.map(e => ({ ...e, text: _leaguePosLine(st, e, { short: true }) })), atMs);
}

/** "Portland have Ruiz playing 2B too (SS/2B)", "Free agent Ruiz is working out at 2B". */
function _leaguePosLine(st, e, { short = false } = {}) {
  const p = st.players[e.playerId];
  if (!p) return '';
  const who = short ? p.name : `${p.name} (OVR ${p.ovr})`;
  const label = posLabel(p);
  if (e.kind === 'fa') {
    return e.pos === 'SP' ? `Free agent ${who} is working out as a starter (${label})`
         : e.pos === 'RP' ? `Free agent ${who} is working out in relief (${label})`
         : `Free agent ${who} is working out at ${e.pos} (${label})`;
  }
  const club = short ? _clubAbbr(st, e.teamId) : _clubName(st, e.teamId);
  return e.pos === 'SP' ? `${club} are stretching ${who} out to start (${label})`
       : e.pos === 'RP' ? `${club} have ${who} pitching in relief too (${label})`
       : `${club} have ${who} playing ${e.pos} too (${label})`;
}

/** §90 the roster clock's moves on the wire, and CPU trades in Recent. */
function _recordMoves(events) {
  const trades = (events || []).filter(e => e.type === 'TRADE_EXECUTED');
  const claims = (events || []).filter(e => e.type === 'WAIVER_CLAIMED');
  if (!trades.length && !claims.length) return;
  const st = StateManager.get();
  const wire = [], feed = [];
  for (const e of trades) {
    const tx = e.tx;
    wire.push({ atMs: e.atMs, kind: 'trade', teamIds: [tx.teamId || 'user', tx.fromTeamId], text: _tradeLine(st, tx) });
    feed.push(buildActivityFeedEntry('trade', _clubAbbr(st, tx.teamId || 'user'), _tradeLine(st, tx, { short: true }), e.atMs));
  }
  for (const e of claims) {
    const p = st.players[e.playerId];
    if (!p) continue;
    wire.push({ atMs: e.atMs, kind: 'claim', teamIds: [e.teamId],
      text: `${_clubName(st, e.teamId)} claim ${p.name} (${posLabel(p)}, OVR ${p.ovr}) off waivers` });
  }
  StateManager.mutate(s => {
    _wireAdd(s, wire);
    if (feed.length) s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), ...feed]);
  });
}

/**
 * §90 an advance scouting report on tonight's opponent (bought from a card
 * when a rival got better) covers our games against them through the series
 * it was made for: our hitters see a little more, theirs a little less.
 */
function _scoutFor(state, game, opp, isSpring) {
  const r = opp && state.userTeam?.advanceReports?.[opp.id];
  if (!r || isSpring || !((game.gameTime || 0) <= r.coversThroughMs)) return null;
  return { bat: ADVANCE_SCOUT.batHit, pitch: ADVANCE_SCOUT.pitchHit };
}

/** One roster-clock step at `atMs`: deadlines, ledger, card sync. */
/**
 * _ratingPoint(atMs) — §95 any move, injury, development or offseason step that
 * changed the club's rating is a point on its history, dated at that moment.
 */
function _ratingPoint(atMs) {
  const st = StateManager.get(), last = (st.ratingHistory || []).slice(-1)[0];
  if (teamRating(st, 'user') !== last?.r || last?.s !== (st.seasonNum || 1)) StateManager.mutate(s => { recordRating(s, atMs); });
}

/**
 * _nextRosterDue(state, uptoMs) — r139 §121 the earliest moment after the
 * last roster step (state.rosterStepAt) and by `uptoMs` when something on the
 * rosters is due: a transaction, a waiver window closing, a player's return or
 * IL clearance (and the IL card's next ask), a roster card's deadline, a
 * development step, the open-spot deadline. Each is a clock event, so what it
 * changes is handled — and its cards dated — at that moment, however the clock
 * is stepped (5-second ticks with the app open, one jump when it reopens).
 */
function _nextRosterDue(state, uptoMs, { overdue = true } = {}) {
  const after = state.rosterStepAt ?? -Infinity;
  let best = null;
  const take = (t) => { if (Number.isFinite(t) && t > after && t <= uptoMs && (best == null || t < best)) best = t; };
  // A move already due but not yet made (the GM accepted a trade a moment ago): now, dated
  // when it took effect. (Moves always happen once due, so this can't repeat — and it's
  // offered once per pass of the clock in any case.)
  const overdueAt = (t) => { if (overdue && Number.isFinite(t) && t <= after && t <= uptoMs && (best == null || t < best)) best = t; };
  for (const t of state.transactions || []) if (t.status === 'pending') { take(t.effectiveAt); overdueAt(t.effectiveAt); }
  for (const id of state.waiverPool || []) {
    const p = state.players?.[id];
    if (p?.onWaivers) { take(p.waiverStartTime + WAIVER_CLAIM_WINDOW_MS); overdueAt(p.waiverStartTime + WAIVER_CLAIM_WINDOW_MS); }
  }
  for (const p of Object.values(state.players || {})) {
    const inj = p?.injury;
    if (inj?.status === 'dtd') take(inj.returnAt);
    if (inj?.status === 'il') take(inj.eligibleAt);
    if (p?._ilAskAfter) take(p._ilAskAfter);
    if (inj?.status === 'il' && p.teamId === 'user') take(nextRehabAt(p));   // r305 §122.198 the physician's rehab moments
  }
  for (const c of [...(state.inbox || []).filter(c => !c.resolved), ...(state.scheduledCards || [])]) {
    if (c.autoResolve === 'roster' || c._pool === 'PREGAME_POOL' || c._pool === 'INGAME_POOL' || c.tag === 'WEATHER') take(c.expiresAtMs);
  }
  for (const x of state.developmentPlans || []) if (x.status === 'active') for (const st of x.steps || []) if (!st.done) take(st.atMs);
  for (const x of state.teaching || []) if (x.status === 'active') for (const st of x.steps || []) if (!st.done) take(st.atMs);   // r166
  for (const x of state.simGames || []) if (x.status === 'active') for (const st of x.steps || []) if (!st.done) take(st.atMs);   // r167
  take(state.userTeam?.vacancyDeadlineAt);
  take(state.userTeam?.batsDeadlineAt);   // r196 §122.73 the manager's move when we can't field nine
  // r153 the manager fills what the GM left open, at the roster deadline — or at once when that has
  // already passed (the second game of a doubleheader: its deadline fell during the first).
  if (openSpots(state).any) { take(managerFillAt(state)); overdueAt(managerFillAt(state)); }
  if (state.phase === PHASE.OFFSEASON && state.offseason?.springAt && !state.offseason.campCall) take(campCallAt(state.offseason));   // §122 the winter roster call
  return best;
}

function _rosterStep(atMs, { reconcileAll = false, events: extra = [] } = {}) {
  if (!((StateManager.get().rosterStepAt ?? 0) >= atMs)) StateManager.mutate(s => { s.rosterStepAt = atMs; });
  const expired = CardEngine.expireDueRosterCards(atMs);
  let applied = { changed: false, events: [] };
  if (expired || reconcileAll || extra.length || hasDue(StateManager.get(), atMs)) {
    StateManager.mutate(s => {
      applied = applyDue(s, atMs, { reconcileAll });
      if (applied.changed || reconcileAll) s.userTeam.finances.payroll = computePayroll(s);
    });
  }
  // r159 §122.31 back from days away (focused work, a program): on the clock.
  if (Development.availabilityDue(StateManager.get(), atMs)) {
    let back = [];
    StateManager.mutate(s => { back = Development.releaseDue(s, atMs); });
    applied = { changed: true, events: [...applied.events, ...back] };
  }
  // r166 §122.35 a day of the Bench Coach's position work.
  if (Teaching.teachingDue(StateManager.get(), atMs)) {
    let ev = [];
    StateManager.mutate(s => { ev = Teaching.teachSteps(s, atMs); });
    applied = { changed: true, events: [...applied.events, ...ev] };
  }
  // r167 §122.35 a sim game (the pitching coach stretching a reliever out).
  if (Teaching.simGamesDue(StateManager.get(), atMs)) {
    let ev = [];
    StateManager.mutate(s => { ev = Teaching.simGameSteps(s, atMs); });
    applied = { changed: true, events: [...applied.events, ...ev] };
  }
  // §71: development increments due on the clock.
  if (Development.developmentDue(StateManager.get(), atMs)) {
    let dev = [];
    StateManager.mutate(s => { dev = Development.applyDevelopment(s, atMs); });
    applied = { changed: true, events: [...applied.events, ...dev] };
  }
  _recordMoves(applied.events);
  const cards = CardEngine.syncRosterCards([...extra, ...applied.events], atMs);
  return {
    changed: expired > 0 || applied.changed || cards.delivered > 0 || cards.withdrawn > 0,
    events:  applied.events,
  };
}

/**
 * gmMove(playerId, key, nowMs) — r153 the Team screen's MOVE: one of
 * RosterEngine.moveOptions, carried out and reconciled at `nowMs` (an open
 * spot waits for the GM until the roster deadline), then the roster cards
 * catch up (the open-spots message comes or goes). Returns { ok, reason }.
 */
export function gmMove(playerId, key, nowMs = clockNow()) {
  const st = StateManager.get();
  if (!st?.userTeam) return { ok: false, reason: 'no team loaded' };
  if (!moveOptions(st, playerId).some(o => o.key === key)) return { ok: false, reason: 'That move is no longer possible.' };
  // r239 §122.118 a move after the roster deadline: whatever it leaves open stays open until first pitch.
  const held = managerFillsNow(st, nowMs) ? nextLineupGame(st)?.gameTime : null;
  // r243 §122.122 the starter who was next up, taken out of the rotation (to the bench or the bullpen): the
  // pitching coach says who starts now. (A swap that puts someone in that turn — in:, turn: — is the GM's pick.)
  const ng = nextLineupGame(st);
  const upNext = ng ? CardEngine.nextStarterId(st, ng.gameTime) : null;
  StateManager.mutate(s => {
    if (Number.isFinite(held)) s.userTeam.fillHeldFor = held;
    applyMove(s, playerId, key);
    applyRosterMutation(s, reconcileRoster(s, 'user', { atMs: nowMs }));
  });
  if (upNext === playerId && (key === 'bench' || key.startsWith('pen:')) && !(StateManager.get().userTeam.rotation?.order || []).includes(playerId)) {
    CardEngine.deliverNextStarterCard(playerId, ng.gameTime, nowMs + 60_000);
  }
  CardEngine.syncRosterCards([], nowMs);
  return { ok: true };
}

/**
 * r242 §122.121 gmMoveFor(playerId, key, gameTime, nowMs) — MOVE for a game set ahead (the Team screen's day
 * strip): that game's lineup becomes its own; the games after it without their own take it. The next game
 * (or no game named), or a pitcher, is gmMove. Returns { ok, reason }.
 */
export function gmMoveFor(playerId, key, gameTime = null, nowMs = clockNow()) {
  const st = StateManager.get();
  if (!st?.userTeam) return { ok: false, reason: 'no team loaded' };
  const game = Number.isFinite(gameTime) ? (st.schedule || []).find(g => g.gameTime === gameTime) : null;
  const next = nextLineupGame(st);
  if (!game || game === next || ['SP', 'RP'].includes(st.players[playerId]?.pos)) return gmMove(playerId, key, nowMs);
  if (!moveOptionsFor(st, playerId, game).some(o => o.key === key)) return { ok: false, reason: 'That move is no longer possible.' };
  let ok = false;
  StateManager.mutate(s => { ok = applyMoveFor(s, playerId, key, s.schedule.find(g => g.gameTime === gameTime)); });
  if (!ok) return { ok: false, reason: 'That move is no longer possible.' };
  CardEngine.syncRosterCards([], nowMs);
  return { ok: true };
}

/** r242 §122.121 a game set ahead takes the lineup of the game before it again. */
export function gmSameAsBefore(gameTime, nowMs = clockNow()) {
  const st = StateManager.get();
  const game = (st?.schedule || []).find(g => g.gameTime === gameTime);
  if (!game || game === nextLineupGame(st)) return { ok: false, reason: 'That game takes the lineup as it is.' };
  StateManager.mutate(s => { setLineupFor(s, s.schedule.find(g => g.gameTime === gameTime), null); });
  CardEngine.syncRosterCards([], nowMs);
  return { ok: true };
}

/**
 * gmSignFreeAgent(playerId, dropId, nowMs) — §96 the GM signs a free agent
 * from the League screen. If his side of the 28 is full, `dropId` (the GM's
 * choice) goes down first. With games on he reports the next day.
 * Returns { ok, reason }.
 */
export function gmSignFreeAgent(playerId, dropId = null, nowMs = clockNow()) {
  const st = StateManager.get();
  if (!st?.userTeam) return { ok: false, reason: 'no team loaded' };
  const why = FreeAgency.signBlocker(st, playerId, dropId);
  if (why) return { ok: false, reason: why };
  StateManager.mutate(s => {
    FreeAgency.sign(s, playerId, nowMs, dropId);
    applyRosterMutation(s, reconcileRoster(s, 'user'));
    s.userTeam.finances.payroll = computePayroll(s);
    const p = s.players[playerId];
    _wireAdd(s, [{ atMs: nowMs, kind: 'signing', teamIds: ['user'],
      text: `${_clubName(s, 'user')} sign free agent ${p.name} (${posLabel(p)}, OVR ${p.ovr})` }]);
  });
  advanceClock(nowMs);
  return { ok: true };
}

/**
 * r204 §122.82 gmWatchFreeAgent(playerId, nowMs) — the scouting director keeps an eye on a free agent for
 * us (up to FA_WATCH.max at once): a club moving to sign the player, we hear first. → { ok, reason }
 */
export function gmWatchFreeAgent(playerId, nowMs = clockNow()) {
  const st = StateManager.get();
  if (!st?.userTeam) return { ok: false, reason: 'no team loaded' };
  let r = null;
  StateManager.mutate(s => { r = FaWatch.addWatch(s, playerId, nowMs); });
  if (r !== true) return { ok: false, reason: r };
  advanceClock(nowMs);   // (a report with nothing left to decide closes)
  return { ok: true };
}

/**
 * gmClaimOffWaivers(playerId, dropId, nowMs) — §96 the GM puts in a waiver
 * claim. It is decided when the 72-hour window closes, in claiming order; if
 * it's ours and his side is full then, `dropId` goes down. Returns { ok, reason }.
 */
export function gmClaimOffWaivers(playerId, dropId = null, nowMs = clockNow()) {
  const st = StateManager.get();
  if (!st?.userTeam) return { ok: false, reason: 'no team loaded' };
  const why = FreeAgency.claimBlocker(st, playerId, dropId, nowMs);
  if (why) return { ok: false, reason: why };
  StateManager.mutate(s => { FreeAgency.claim(s, playerId, dropId); });
  return { ok: true };
}

/** §96 the GM takes back a waiver claim before the window closes. */
export function gmWithdrawClaim(playerId) {
  StateManager.mutate(s => { FreeAgency.withdrawClaim(s, playerId); });
  return { ok: true };
}

/**
 * debugInjure(playerId, nowMs) — DEV ONLY (Developer Menu).
 * Injures a user player through the real path: 'evaluating' now, Act 1 in
 * the inbox right away, then the normal two-act flow and roster clock.
 */
export function debugInjure(playerId, nowMs = clockNow()) {
  const st = StateManager.get();
  const p  = st?.players?.[playerId];
  if (!p || p.injury || p.teamId !== 'user') return false;
  StateManager.mutate(s => Object.assign(s.players[playerId], beginInjury(p, nowMs, null, dice(diceSeed(st), 'debug-injury', playerId, nowMs))));
  const rec = reconcileRoster(StateManager.get(), 'user');
  StateManager.mutate(s => applyRosterMutation(s, rec));
  // Event dated 20 minutes back so Act 1 (5–20 min after the injury) is due now.
  CardEngine.syncRosterCards([{ type: 'INJURY', teamId: 'user', playerId, atMs: nowMs - 20 * 60_000 }], nowMs);
  return true;
}

/** When a game ended on the real clock: its last play, else first pitch + 3h. */
function _gameEndMs(game) {
  const last = game?.plays?.[game.plays.length - 1];
  if (last && Number.isFinite(last._timestamp)) return last._timestamp;
  // §122.56 a game called off before it started ends when it was called off (not first pitch plus a game's length:
  // a reopen committed it hours later than an open app did, and planned the next game day differently — open item 5).
  const ppd = (game?.postponements || []).filter(p => Number.isFinite(p.decidedAt)).at(-1);
  if (game?.cancelled && ppd) return ppd.decidedAt;
  return (game?.gameTime || clockNow()) + GAME_DURATION_FALLBACK_MS;
}

/**
 * _gameKey(state, g, isUser) — §118 a game's identity for its dice: ours by
 * season and schedule slot, the league's by id; with its first pitch, so a
 * game moved to another day is a new event with its own dice.
 */
function _gameKey(state, g, isUser) {
  return `${isUser ? `u${state.seasonNum || 1}:${g.index}` : g.id}@${g.gameTime}`;
}
/** The dice a game is played with (`part`: 'play', or 'resume' for the rest of a suspended game). */
function _gameDice(state, g, isUser, part = 'play') {
  return dice(diceSeed(state), 'game', _gameKey(state, g, isUser), part);
}

function _userQualifiedForPlayoffs(state) {
  // All 5 teams per division qualify (Section 26 — LOCKED).
  // 4th and 5th seeds play the Wild Card single-elimination game.
  // This function always returns true — kept for structural consistency
  // and to allow future changes without touching callsites.
  return true;
}

/**
 * _getUserPlayoffSeed(state)
 * Returns the user team's seed (1-5) within their division.
 * Used to determine Wild Card eligibility and bracket placement.
 */
function _getUserPlayoffSeed(state) {
  const standings = state.standings;
  if (!standings) return 3; // safe fallback
  const divUser = state.userTeam.divisionId === 'B' ? standings.divB : standings.divA;
  const entry   = (divUser || []).find(t => t.id === 'user');
  return entry?.seed || 3;
}

function _countPlayoffRoundsWon(state) {
  const b = state.playoffBracket;
  if (!b) return 0;
  return ['WILD_CARD', 'FIRST_ROUND', 'DIVISION_SERIES', 'WORLD_SERIES']
    .flatMap(r => roundSeries(b, r))
    .filter(sr => sr.status === 'final'
      && (sr.winner === 'A' ? sr.teamA : sr.teamB)?.id === 'user').length;
}

function _rng(lo, hi) {
  return lo + Math.floor(eventRand() * (hi - lo + 1));
}

// ─────────────────────────────────────────────────────────────
// PLAYOFF HELPERS
// ─────────────────────────────────────────────────────────────

function _clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
