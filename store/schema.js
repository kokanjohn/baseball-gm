/**
 * store/schema.js
 * Canonical state shape definition and migration versioning.
 *
 * Two exports:
 *   createGameState(config)  — returns a fresh, valid game state object
 *   migrate(state)           — upgrades a loaded state to current schema version
 *
 * Rules:
 *   - No logic beyond default values and migration transforms.
 *   - No imports from engines or UI modules.
 *   - Every field the rest of the codebase reads must be present here with a
 *     sensible default so nothing needs to guard against undefined.
 */

import { renameLeague, lastNameOnly } from '../engine/Names.js';
import { ensureAbilities, startingDirector, salaryFor } from '../engine/CoachEngine.js';
import { STAFF_NAMES } from '../data/player-names.js';
import { defenseFor, ovrFor } from '../engine/PlayerFactory.js';   // r205 §122.83
import { newWeatherSeed, calendarAnchor, offseasonAnchor, addCalendarEntry, springStartIso } from '../engine/WeatherClimate.js';
import {
  SCHEMA_VERSION,
  PHASE,
  NOTIFICATION_QUIET_START_DEFAULT,
  NOTIFICATION_QUIET_END_DEFAULT,
  GM_RELATIONSHIP_DEFAULT,
  SOFT_METRIC_MIN,
  SOFT_METRIC_MAX,
} from '../data/constants.js';

// ─────────────────────────────────────────────────────────────
// FRESH STATE FACTORY
// ─────────────────────────────────────────────────────────────

/**
 * createGameState(config)
 *
 * Returns a complete, valid game state object for a new save slot.
 * config shape:
 *   {
 *     archetype:  String,   // required — archetype id
 *     gmName:     String,   // required — GM display name
 *     city:       String,   // required — team city
 *     nickname:   String,   // required — team nickname
 *     abbr:       String,   // required — 2–3 letter abbreviation
 *     icon:       String,   // required — emoji
 *     bannerColor:String,   // required — hex color
 *   }
 *
 * Engines (Phase 2+) will populate players, schedule, leagueTeams, etc.
 * after calling createGameState. This factory only guarantees structural
 * validity — every key exists with the right type.
 */
export function createGameState(config = {}) {
  const now = Date.now();

  return {
    // ── Schema versioning ──────────────────────────────────
    _version: SCHEMA_VERSION,
    _lastNamesOnly: true,   // §82: names are last names (a save without this is converted once)
    _savedAt:  now,

    // ── Season ────────────────────────────────────────────
    seasonNum: 1,
    phase:     PHASE.SETUP,

    // ── Archetype (immutable after creation) ──────────────
    archetype: config.archetype || '',

    // ── Prestige & franchise history ──────────────────────
    prestigeScore:          0,
    prestigeTier:           1,
    prestigeHistory:        [],   // [{ seasonNum, tier, score }]
    turningPointFired:      false,
    franchiseLegendFired:   false,
    // All-Star Game (§75): hosting score + history, this season's squads and
    // result. Built by AllStarEngine.createAllStarState at game creation.
    allStar:                null,
    seenMilestones:         [],   // 'MILESTONE_ID@season' keys — serialized as Array (not Set)
    milestoneQueue:         [],   // milestones queued by league events, shown in order (§68)
    seasonHistory:          [],   // season summary objects added each offseason
    ratingHistory:          [],   // §95 { t, r, s }: the club's Rating each time it changed, for the life of the franchise

    // ── Impact Rating (IMP) scores — cached per player ────
    // { [playerId]: { imp7, imp15, imp30, impS, updatedAtGame } }
    // Null = insufficient sample. Recomputed by IMPEngine each game.
    impScores:              {},

    // ── Win target tracking ────────────────────────────────
    ownerWinTarget:         68,   // set properly by archetype at game creation

    // ── Player registry ────────────────────────────────────
    // { [playerId: String]: PlayerObject }
    // Single source of truth for every player in this slot.
    // Full shape defined in engine/PlayerFactory.js createPlayer().
    // Key fields for cross-engine reference:
    //   id: String, name: String, pos: String, nativePos: String,
    //   group: PLAYER_GROUP value — for hitters: BENCH_HITTERS, PRACTICE_SQUAD, or IL.
    //          STARTING_HITTERS is kept in constants for backward compat but is no longer
    //          assigned to user or CPU hitters — use lineupSlots to identify starters.
    //   dob: String (YYYY-MM-DD), ovr: Number,
    //   tier: 'active'|'waivers'|'farm'|'retired',
    //   subRatings: { contact, power, speed, stuff, control, stamina },
    //   injuryPenalty: { subRating: String, amount: Number } | null,
    //   gmRelationship: Number (0-100),
    //   contractSalary: Number ($K), contractYears: Number, contractExpiry: Number,
    //   isInjured: Boolean, isSuspended: Boolean, onWaivers: Boolean,
    //   waiverStartTime: Number|null, _farmArc: String|null,
    //   _isSpringInvitee: Boolean,  // true while on spring roster; cleared after Opening Day
    //   _isKeeper: Boolean,         // GM-tagged during spring; determines Opening Day roster
    //   _pendingILReturn: Boolean,
    //   injury: null | { status: 'evaluating'|'dtd'|'il', typeId, label, severity,
    //                    days, injuredAt, returnAt|null, eligibleAt|null } (§65)
    //   trait: String, _act2Variance: String|null,
    //   stats: Object, springStats: Object, careerStats: Object,
    //   injuryReport: Object|null, teamId: String|null
    players: {},

    // ── Waiver pool (data model present from Phase 1) ──────
    waiverPool: [],      // array of playerIds currently on waivers
    ilReturnQueue: [],   // playerIds flagged _pendingILReturn — awaiting GM decision card (Phase 9)

    // ── Free agent pool ────────────────────────────────────
    freeAgentPool: [], // array of playerIds

    // ── User team ──────────────────────────────────────────
    userTeam: createUserTeamObject(config),

    // ── League teams ───────────────────────────────────────
    // LeagueTeamObject[] — populated by LeagueEngine in Phase 4
    leagueTeams: [],
    leagueTalentOffset: 0,      // §69 — league talent level around the user's archetype
    baseYear: null,             // §70 — the league's year in season 1 (seasons advance it by one)

    // ── Schedule ───────────────────────────────────────────
    // GameObject[] — user team's full season schedule.
    // The game object IS the live game state — no separate state.liveGame (Section 8.7).
    //
    // Live tracking fields on each game object (updated as game progresses):
    //   livePlayIndex: Number   — index of next play to reveal (0 = nothing shown)
    //   ourScore:      Number   — current user team score
    //   theirScore:    Number   — current opponent score
    //   currentInning: Number   — 1-based
    //   currentHalf:   'TOP'|'BOT'
    //   outs:          Number   — 0, 1, or 2
    //   bases:         { first, second, third } — playerId or null
    //   status:        GAME_STATUS — single source of truth for all systems
    //   _tickOffset:   Number   — ms offset for delay handling
    //   _committed:    Boolean  — true after GameEngine.commitGame()
    schedule:       [],   // GameObject[] — user team's games
    leagueSchedule: {     // CPU game results keyed by date string
      dayMap: {},         // { [dateStr: 'YYYY-MM-DD']: GameResult[] }
    },
    currentGameIndex: 0,  // index into schedule[]

    // ── Weather (§100) ─────────────────────────────────────
    // weatherSeed: fixed for the life of the franchise — every place and
    //   moment's weather is a pure function of it (engine/WeatherClimate.js).
    // weatherTzMin: the save's clock (minutes east of UTC) for time of day.
    // weatherCalendar: where real time falls on the baseball calendar —
    //   { kind:'season', season, realStartMs, dispIso } per season and
    //   { kind:'offseason', season, fromMs, toMs, nextDispIso } per offseason.
    //   Append-only: an entry is never changed once written.
    weatherSeed:     null,
    weatherTzMin:    null,
    weatherCalendar: [],
    // Legacy hourly buffer (§8.8) — unused since §100; removed when step 4 lands.
    weatherBuffer: {
      generatedAt:  0,
      hourlyFrames: [],
    },

    // ── Inbox ──────────────────────────────────────────────
    // CardInstance shape (Section 10 — LOCKED):
    // {
    //   instanceId:   String,       // UUID — unique per delivery
    //   cardId:       String,       // matches card definition id (e.g. 'sp1', 'i1')
    //   deliveredAt:  Number,       // gameIndex when delivered
    //   expiresAt:    Number|null,  // gameIndex when it expires (null = no expiry)
    //   expiresAtMs:  Number|null,  // real-world Unix ms expiry (weather cards only)
    //   resolved:     Boolean,      // true once GM has responded
    //   resolvedAt:   Number|null,  // gameIndex when resolved
    //   choice:       String|null,  // 'yes'|'no'|'auto'
    //   type:         String,       // 'urgent'|'normal'|'good'
    //   tag:          String,       // 'INJURY'|'ROSTER'|'TRADE'|etc.
    //   sender:       String,       // resolved sender name
    //   subject:      String,       // resolved subject text
    //   preview:      String,       // resolved preview text
    //   body:         String,       // resolved body text
    //   yesLabel:     String,
    //   noLabel:      String,
    //   yesEffect:    Object,       // { morale, atmo, ovr, ... }
    //   noEffect:     Object,
    //   autoResolve:  String|null,  // 'yes'|'no'|'skip'
    //   autoResolveTax: Object|null,
    //   _playerRelationshipEffect: Object|null, // { playerId, amount }
    //   _budgetCost:  Number|null,  // $K deducted on yes
    //   _raw:         Object,       // original card definition (for followup chaining)
    // }
    inbox: [],   // CardInstance[]
    scheduledCards: [],  // CardInstance[] with deliverAtMs — released into inbox when due (§61)
    messageHistory: [],  // r292 §122.174 notes left by answered messages that dropped off (engine/MessageHistory.js)
    partsUsed: {},       // r294 §122.177 the versions of each message in parts used, by send (engine/MessageParts.js)

    // ── Follow-up queue ────────────────────────────────────
    // Cards scheduled to fire at a future game index
    followupQueue: [],   // [{ type, atGame, payload }]

    // ── Narrative flags (Phase 13.6 — Section 34 — LOCKED) ────────────────
    // Append-only log of significant GM decisions and outcomes.
    // Never modified after appending — only new entries are added.
    // Read by NarrativeEngine to derive GM profile and select card variants.
    //
    // Each entry shape:
    // {
    //   key:     String,   // e.g. 'extension_declined', 'player_rushed_back'
    //   subject: String,   // playerId, staffId, or null for org-level flags
    //   gameIdx: Number,   // schedule index when it happened
    //   season:  Number,   // which season
    //   choice:  String,   // 'yes'|'no'|'auto'|null
    //   context: Object,   // optional flag-specific metadata { amount, role, reason }
    // }
    narrativeFlags: [],

    // ── Franchise history (Phase 13.8 — Section 35 — LOCKED) ──────────────
    // Append-only log of significant franchise events, organized by season.
    // Never modified after appending — only new entries are added.
    // Read by HistoryScreen to render the franchise story.
    //
    // Each entry shape:
    // {
    //   id:       String,   // UUID — unique per entry
    //   type:     String,   // 'trade'|'injury'|'retirement'|'coaching'|'playoff'|
    //                       //  'milestone'|'prestige'|'record'|'championship'
    //   season:   Number,   // seasonNum when it happened
    //   gameIdx:  Number,   // schedule index when it happened
    //   headline: String,   // short display label e.g. "Rodriguez traded to Boston"
    //   detail:   String,   // fuller description shown on expand
    //   playerId: String|null, // optional — links to player data
    //   icon:     String,   // emoji for entry type
    //   userNote: String,   // optional user-added note (saved on edit)
    // }
    history: [],

    // ── Activity feed ──────────────────────────────────────
    activityFeed: [],   // [{ type, text, timestamp, teamAbbr }]

    // ── Standings (recomputed after each game, cached in state) ───
    standings: null,    // { divA, divB, wildcard, all } — null until first game commits

    // ── Playoff bracket ────────────────────────────────────────────
    playoffBracket: null,  // built at PLAYOFF_BRACKET_BUILD phase

    // ── Offseason on the league calendar (§70) ──────────────────────
    // null during a season. From the last out of the World Series to the
    // opening of spring training:
    //   { seasonNum, endedAt, dayStarts: [day1…day6 local midnights],
    //     springAt (day-7 midnight), done: ['day1', …] }
    // OffseasonEngine owns the steps; GameEngine.advanceClock runs them.
    offseason: null,

    // ── Waiver priority (Section 20.2) ─────────────────────────────
    // Array of teamIds in priority order (index 0 = highest priority)
    // Reset at season start by inverse standings; cycles on each claim
    waiverPriority: [],

    // ── Compose cooldowns ────────────────────────────────
    // { [composeTopicId]: gameIndex } — prevents repeated compose use
    composeCooldowns: {},
    composeLog: [],          // §106 what the staff told the GM (topic, when, what to remember)

    // ── Roster transactions on a real clock (§65) ─────────────
    // One record per move, for EVERY team:
    //   { id, kind: 'trade'|'arrival', teamId, playerId?, fromTeamId?,
    //     toGroup?, reason?, offer?, createdAt, effectiveAt,
    //     status: 'pending'|'done'|'cancelled', doneAt?, note? }
    // A 'trade' executes when the roster clock reaches effectiveAt (never in
    // the middle of a game); each player then becomes IN_TRANSIT with an
    // 'arrival' due the next calendar day. TransactionEngine.applyDue() is the
    // only code that carries them out.
    transactions: [],

    // ── Player development plans (§71) ─────────────────────────
    // { id, playerId, source, keys, profile: 'quick'|'gradual'|'slow'|'flop',
    //   planned, realized, applied, steps: [{ atMs, amount, done }], status }
    // DevelopmentEngine.applyDevelopment lands increments on the clock.
    developmentPlans: [],

    // ── Trade cooldowns ────────────────────────────────────
    // { [teamId]: gameIndex } — 15-game cooldown after declined offer
    _tradeDeclinedAt: {},

    // ── Notifications (per-slot) ───────────────────────────
    push: {
      enabled:    false,
      quietStart: NOTIFICATION_QUIET_START_DEFAULT,
      quietEnd:   NOTIFICATION_QUIET_END_DEFAULT,
      gameReminder: true,   // §99 a push 30 minutes before each of our first pitches
      // r138 §120 which pushes this GM wants (GamePushes.PUSH_ALERTS); a kind
      // missing here is on (saves from before r138 have none).
      alerts: { messages: true, weather: true, calledOff: true, injury: true, final: true },
    },

    // ── Settings (per-slot) ────────────────────────────────
    settings: {
      theme:           'dark',    // 'dark'|'light'|'auto'
      // Team colors — COLOR_PALETTE id strings (e.g. 'gold', 'blue')
      // Both independent — any combination allowed including matching
      primaryColor:    'gold',    // → --accent, --accent-bar, --chip-accent-bg, --accent-txt
      secondaryColor:  'green',   // → --accent2, --accent2-txt
      // Geographic region — set during Setup Step 2 (Phase 13.5)
      // Affects weather behavior, travel fatigue, facilities cards, groundskeeper cards.
      // 'north'|'south'|'east'|'west' — matches REGIONS keys in constants.js
      region:          'north',
      messageMode:     'normal',  // r295 §122.178 'fantasy'|'important'|'normal'|'hardcore' (MESSAGE_MODES; r369 Fantasy); hidden until Important only works
      soundEnabled:    true,
      soundVolume:     0.7,
      hapticEnabled:   true,
      hapticIntensity: 'medium',
    },
  };
}

// ─────────────────────────────────────────────────────────────
// USER TEAM FACTORY
// ─────────────────────────────────────────────────────────────

/**
 * createUserTeamObject(config)
 * Returns the userTeam sub-object with all fields initialized to safe defaults.
 * Archetype-specific values (payrollCap, morale, etc.) are applied
 * by GameEngine during game creation — not here.
 */
export function createUserTeamObject(config = {}) {
  // Setup collects city + nickname but no abbreviation, so derive one when it's
  // missing. Every screen reads userTeam.abbr, so populating it here is the
  // single source fix for the "Us"/"US" placeholder.
  const _deriveAbbr = (nick, city) => {
    const src = String(nick || city || '').replace(/[^A-Za-z]/g, '');
    return (src.slice(0, 3) || 'TM').toUpperCase();
  };
  return {
    id: 'user',

    // Identity
    city:        config.city        || '',
    nickname:    config.nickname    || '',
    abbr:        config.abbr        || _deriveAbbr(config.nickname, config.city),
    icon:        config.icon        || '⚾',
    bannerColor: config.bannerColor || '#1a3a5c',
    gmName:      config.gmName      || '',

    // Roster — player IDs only; looked up in state.players
    rosterIds: [],

    // Fixed 9-slot batting lineup — always C/1B/2B/3B/SS/OF/OF/OF/DH order.
    // Each entry: { slot: String, playerId: String|null }
    // playerId null = vacant slot. Source of truth for who is "starting".
    // player.group is NOT used to identify starters — use lineupSlots instead.
    lineupSlots: [],

    // Division (always 'A' for user team — stored explicitly to avoid hardcoding in standings logic)
    divisionId: 'A',

    // Record
    wins:   0,
    losses: 0,
    ties:   0,   // spring-training ties (regular season never ties)
    streak: 0,   // positive = win streak, negative = loss streak

    // Spring training record (separate from regular season)
    springWins:   0,
    springLosses: 0,

    // Soft metrics (0–100)
    morale:           50,
    atmosphere:       50,
    ownerTrust:       60,
    ownerName:        '',   // set at team creation from the staff name pool (§60)
    managerConfidence:60,

    // Department relationships (0–100)
    groundskeeperRelationship:  50,
    facilitiesRelationship:     50,
    ticketOfficeRelationship:   50,

    // GM relationships with other teams — { [teamId]: Number (0–100) }
    gmRelationships: {},

    // Finances
    finances: {
      // Club Funds (§78) — all values in $K. Set at game creation by
      // FinanceEngine.initFinances (market, opening funds) from the archetype.
      funds:             0,         // the club's one account
      payrollTarget:     8000,      // the owner's soft payroll target (was the payroll cap)
      payroll:           0,         // annual payroll of everyone the club is paying (computed)
      payrollTargetHistory: [],
      market:            null,      // { capacity, perFan, localAnnual }
      ledger:            [],        // this season's money in and out
      season:            { income: {}, spend: {} },
      history:           [],        // one summary per season
      cal:               null,      // this season's pay calendar
      owner:             { stage: 'content', mood: 0, order: null, targetPenalty: 0, lastReviewAt: null },
    },

    // Coaching staff
    coachingStaff: {
      // Coaching staff salaries in $K
      manager: {
        name:            '',
        salary:          225,   // $225K
        contractExpiry:  2,
        relationship:    50,
        background:      '',
        managerConfidence: 60,
      },
      pitchingCoach: {
        name:           '',
        salary:         150,   // $150K (r196 the whole staff, the bullpen included)
        contractExpiry: 2,
        relationship:   50,
      },
      hittingCoach: {
        name:           '',
        salary:         125,   // $125K
        contractExpiry: 2,
        relationship:   50,
      },
      benchCoach: {
        name:           '',
        salary:         75,    // $75K
        contractExpiry: 2,
        relationship:   50,
      },
    },

    // Roster-decision deadline (§65): set when the active roster first falls
    // short of 28 (counting players already on their way); cleared when it is
    // whole again. If it passes, the field manager fills the spot himself.
    vacancyDeadlineAt: null,

    // Watchlist — playerIds the user is watching
    watchlist: [],

    // SP rotation (Section 7.3 — manager-owned, not a GM decision)
    // order: SP playerIds in rotation order (manager sets, events mutate)
    // currentIndex: which slot starts the next game (0-based, wraps at order.length)
    rotation: {
      order:        [],   // populated by GameEngine at season/roster setup
      currentIndex: 0,
    },
  };
}

// ─────────────────────────────────────────────────────────────
// SAVE SLOT ENVELOPE
// ─────────────────────────────────────────────────────────────

/**
 * createSlotEnvelope(slotId, state)
 * Wraps a game state in the save slot envelope that IndexedDB stores.
 */
export function createSlotEnvelope(slotId, state) {
  return {
    slotId,
    teamName:   `${state.userTeam.city} ${state.userTeam.nickname}`.trim(),
    archetype:  state.archetype,
    seasonNum:  state.seasonNum,
    lastPlayed: Date.now(),
    state,
  };
}

// ─────────────────────────────────────────────────────────────
// MIGRATION
// ─────────────────────────────────────────────────────────────

/**
 * migrate(state)
 *
 * Accepts a loaded state object (any version) and returns a state
 * object that matches the current schema. Runs transforms in order.
 *
 * Rules:
 *   - Every migration step is additive or transformative — never destructive.
 *   - Missing fields are filled with safe defaults.
 *   - After migration, state._version === SCHEMA_VERSION.
 *
 * To add a migration: append a new entry to MIGRATIONS.
 */
/**
 * ensureScoutingDirector(state) — §122.15 a save from before r143 hires its
 * scouting director once: the archetype's, on a two-year deal (the winter's
 * staff step handles the rest). Run on every load (StateManager.load): saves
 * stay at the same schema version, so migrate() alone wouldn't reach them.
 * @returns {Boolean} whether one was hired
 */
export function ensureScoutingDirector(state) {
  const staff = state?.userTeam?.coachingStaff;
  if (!staff || staff.scoutingDirector) return false;
  const taken = new Set(Object.values(staff).map(x => x?.name).concat(state.userTeam.ownerName).filter(Boolean));
  const name = STAFF_NAMES.find(n => !taken.has(lastNameOnly(n))) || 'Scout';
  const d = startingDirector(state.archetype, Math.random);
  staff.scoutingDirector = { name: lastNameOnly(name), relationship: 50, contractExpiry: (state.seasonNum || 1) + 2,
                             ...d, salary: salaryFor('scoutingDirector', d.quality) };
  return true;
}

export function migrate(state) {
  if (!state || typeof state !== 'object') {
    throw new Error('migrate: received non-object state');
  }

  for (const { from, to, transform } of MIGRATIONS) {
    if (state._version === from) {
      state = transform(state);
      state._version = to;
    }
  }

  // Final pass: fill any fields missing from the current schema
  // (handles saves created before a new field was added without a migration)
  state = _fillDefaults(state);

  return state;
}

/**
 * needsMigration(state)
 * Returns true if the state is not at the current schema version.
 */
export function needsMigration(state) {
  return !state || state._version !== SCHEMA_VERSION;
}

// ── Migration table ────────────────────────────────────────────
// Each entry: { from: String, to: String, transform: Function }
// transform receives a state object and returns the updated object.

const MIGRATIONS = [
  // Example — uncomment and fill when the first schema change is made:
  // {
  //   from: '1.0.0',
  //   to:   '1.1.0',
  //   transform(state) {
  //     // e.g. add a new field that didn't exist in 1.0.0
  //     if (state.userTeam && state.userTeam.hostingScore === undefined) {
  //       state.userTeam.hostingScore = 0;
  //     }
  //     return state;
  //   },
  // },
];

// ── Default-fill pass ──────────────────────────────────────────
// Ensures every top-level key exists after migration.
// Does NOT overwrite existing values.
function _fillDefaults(state) {
  const defaults = createGameState();

  // §82 last names only: a save from before r77 drops every first name once
  // (players kept unique with an initial where two share a last name; the
  // coaching staff by last name). The GM's own name is left as typed.
  if (state.players && state._lastNamesOnly !== true) {
    renameLeague(state.players);
    for (const m of Object.values(state.userTeam?.coachingStaff || {})) if (m?.name) m.name = lastNameOnly(m.name);
    state._lastNamesOnly = true;
  }

  // §112.2 coaches with real abilities: a save from before r126 gives each of
  // its coaches a quality and a specialty once.
  if (state.userTeam?.coachingStaff && state._coachAbilities !== true) {
    ensureAbilities(state.userTeam.coachingStaff);
    state._coachAbilities = true;
  }

  ensureScoutingDirector(state);

  // r196 §122.73 no bullpen coach: the pitching coach has the whole staff. A save from before
  // drops the bullpen coach (and the salary with them) once; a message asked of the bullpen coach
  // is the pitching coach's now; an offseason review or hire for the job is withdrawn.
  if (state._bullpenCoachFolded !== true) {
    if (state.userTeam?.coachingStaff) delete state.userTeam.coachingStaff.bullpenCoach;
    const TOPIC = { bpc_health: 'pc_bullpen', bpc_roles: 'pc_roles' };
    for (const list of [state.scheduledCards, state.inbox]) for (const c of list || []) {
      if (TOPIC[c._composeTopic]) c._composeTopic = TOPIC[c._composeTopic];
      if (c._composeChannel === 'bullpen_coach') c._composeChannel = 'pitching_coach';
    }
    const gone = (c) => c?._coachRole === 'bullpenCoach' && !c.resolved;
    if (state.scheduledCards) state.scheduledCards = state.scheduledCards.filter(c => !gone(c));
    if (state.inbox) state.inbox = state.inbox.filter(c => !gone(c));
    state._bullpenCoachFolded = true;
  }

  // r203 §122.81 games already over keep only what's read after them (GameEngine._settleFinished): no
  // batting orders for a live box, and the weather's conditions at first pitch only. Once.
  if (state._finishedGamesSettled !== true) {
    const settle = (g) => {
      delete g.liveLineups;
      if (g.wxResult?.conditions?.length > 1) g.wxResult = { ...g.wxResult, conditions: g.wxResult.conditions.slice(0, 1) };
    };
    for (const g of state.schedule || []) if (g?._committed && g.boxScore) settle(g);
    for (const games of Object.values(state.leagueSchedule?.dayMap || {})) {
      for (const g of games || []) if (g?.played && g.boxScore && !g.plays) settle(g);
    }
    state._finishedGamesSettled = true;
  }

  // r205 §122.83 Defense: every hitter gets a glove (from the player's own stream, around the current OVR,
  // by position), and the OVR counts it by the primary position. Once.
  if (state._defenseSeeded !== true) {
    for (const p of Object.values(state.players || {})) {
      const sr = p?.subRatings;
      if (!sr || sr.stuff != null || p.pos === 'SP' || p.pos === 'RP') continue;
      const pos = p.positions?.primary || p.pos;
      if (sr.defense == null) sr.defense = defenseFor(p.id, pos, p.ovr || 50, sr.speed);
      p.ovr = ovrFor(p);
    }
    state._defenseSeeded = true;
  }

  for (const key of Object.keys(defaults)) {
    if (state[key] === undefined) {
      state[key] = defaults[key];
    }
  }

  // Deep fill nested objects that must always be complete
  if (state.userTeam) {
    const teamDefaults = createUserTeamObject();
    for (const key of Object.keys(teamDefaults)) {
      if (state.userTeam[key] === undefined) {
        state.userTeam[key] = teamDefaults[key];
      }
    }
    if (state.userTeam.rotation === undefined) {
      state.userTeam.rotation = { order: [], currentIndex: 0 };
    }
    if (state.userTeam.finances) {
      const f = state.userTeam.finances;
      // §78: saves from before Club Funds — the cap becomes the target, the
      // unspent operating budget the opening funds.
      if (f.payrollTarget === undefined && f.payrollCap !== undefined) f.payrollTarget = f.payrollCap;
      if (f.funds === undefined && f.operatingBudget !== undefined) f.funds = (f.operatingBudget || 0) - (f.operatingSpent || 0);
      if (f.payrollTargetHistory === undefined && f.payrollCapHistory) f.payrollTargetHistory = f.payrollCapHistory;
      for (const k of ['payrollCap', 'payrollCapHistory', 'operatingBudget', 'operatingSpent', 'revenue', 'revenueHistory']) delete f[k];
      const finDefaults = createUserTeamObject().finances;
      for (const key of Object.keys(finDefaults)) {
        if (f[key] === undefined) f[key] = finDefaults[key];
      }
    }
  }

  // §70: saves from before the baseball calendar take season 1's year from
  // its first scheduled game (the year its calendar was built for).
  if (state.baseYear == null) {
    const y = parseInt(String(state.schedule?.[0]?.date || '').slice(0, 4), 10);
    state.baseYear = Number.isFinite(y) ? y - ((state.seasonNum || 1) - 1) : new Date().getFullYear();
  }

  // §75: legacy hosting fields (never written) give way to state.allStar,
  // which GameEngine builds on first use for saves from before it existed.
  delete state.allStarHostingScore; delete state.allStarHostedCount; delete state.allStarLastHostedSeason;
  if (state.userTeam) delete state.userTeam.hostingScore;

  // §95 the per-game metricHistory (this season only, never read) becomes
  // the franchise's ratingHistory: each game's rating at its first pitch.
  if (state.ratingHistory === undefined) {
    state.ratingHistory = [];
    for (const m of state.metricHistory || []) {
      const t = state.schedule?.[m.gameIndex]?.gameTime;
      const last = state.ratingHistory[state.ratingHistory.length - 1];
      if (Number.isFinite(t) && Number.isFinite(m.ovr) && !(last && last.r === m.ovr))
        state.ratingHistory.push({ t, r: m.ovr, s: state.seasonNum || 1 });
    }
  }
  delete state.metricHistory;

  // §100 weather: a seed, the save's clock and the baseball calendar for
  // saves from before them. The seed comes from things that never change in
  // the save, so running this twice gives the same weather.
  if (!state.weatherSeed) {
    state.weatherSeed = newWeatherSeed([state.userTeam?.id, state.userTeam?.city, state.userTeam?.nickname,
                                        state.baseYear, state.schedule?.[0]?.gameTime]);
  }
  if (!Number.isFinite(state.weatherTzMin)) state.weatherTzMin = -new Date().getTimezoneOffset();
  if (!Array.isArray(state.weatherCalendar)) state.weatherCalendar = [];
  if (!state.weatherCalendar.length) {
    addCalendarEntry(state, calendarAnchor(state.schedule, state.seasonNum || 1, state.weatherTzMin));
    const os = state.offseason;
    if (os?.dayStarts?.length && os.springAt) {
      addCalendarEntry(state, offseasonAnchor(os.dayStarts[0], os.springAt,
        springStartIso((state.baseYear || new Date().getFullYear()) + (state.seasonNum || 1)), state.seasonNum || 1));
    }
  }

  // Fill new top-level fields
  const newTopLevel = {
    standings: null, playoffBracket: null, offseason: null, waiverPriority: [],
    scheduledCards: [],
  };
  for (const key of Object.keys(newTopLevel)) {
    if (state[key] === undefined) state[key] = newTopLevel[key];
  }

  if (state.push) {
    if (state.push.quietStart === undefined) state.push.quietStart = NOTIFICATION_QUIET_START_DEFAULT;
    if (state.push.quietEnd   === undefined) state.push.quietEnd   = NOTIFICATION_QUIET_END_DEFAULT;
    if (state.push.enabled    === undefined) state.push.enabled    = false;
  }

  if (state.settings) {
    const sDefaults = createGameState().settings;
    for (const key of Object.keys(sDefaults)) {
      if (state.settings[key] === undefined) state.settings[key] = sDefaults[key];
    }
  }

  // ── lineupSlots migration ─────────────────────────────────────────────────
  // If any team is missing lineupSlots (old save), build from STARTING_HITTERS
  // players and change their group to BENCH_HITTERS. Safe to run every load.
  const _migrateSlots = (team) => {
    if (!team || (team.lineupSlots && team.lineupSlots.length === 9)) return;
    const SLOTS   = ['C','1B','2B','3B','SS','OF','OF','OF','DH'];
    const players = state.players || {};
    const starters = (team.rosterIds || [])
      .map(id => players[id])
      .filter(p => p && p.group === 'sh'); // STARTING_HITTERS = 'sh'
    const slots = SLOTS.map(slot => ({ slot, playerId: null }));
    const used  = new Set();
    for (let i = 0; i < slots.length; i++) {
      const label = slots[i].slot;
      const match = starters.find(p =>
        !used.has(p.id) && (
          p.pos === label ||
          (p.pos?.includes('/') && p.pos.split('/').includes(label))
        )
      );
      if (match) { slots[i].playerId = match.id; used.add(match.id); }
    }
    for (const p of starters) {
      if (used.has(p.id)) continue;
      const empty = slots.find(s => !s.playerId);
      if (empty) { empty.playerId = p.id; used.add(p.id); }
    }
    team.lineupSlots = slots;
    for (const id of used) {
      if (players[id]) players[id].group = 'bh'; // BENCH_HITTERS = 'bh'
    }
  };
  if (state.userTeam) _migrateSlots(state.userTeam);
  for (const team of state.leagueTeams || []) _migrateSlots(team);

  return state;
}
