/**
 * engine/CardTokens.js
 * Card {token} vocabulary — one token map per card instance (§60).
 *
 * Why one map per instance: every text field of a card (subject, preview, body,
 * sender, labels, outcome messages) must name the SAME player, the SAME sponsor
 * and the SAME dollar amount. Resolving each field separately re-rolled every
 * random pick, so a subject could name one player and the body another, and the
 * cost shown in the text differed from the cost charged on resolve.
 *
 * Money tokens are drawn once here and returned in `amountsK` so CardEngine
 * charges/credits exactly what the card says.
 *
 * PURE: takes state as input, never imports StateManager.
 */

import { clockNow } from './Clock.js';   // r443 §122.343
import { dayWord } from './ComposeFacts.js';
import { isRetiring } from './Retirement.js';   // r222 §122.101
import {
  PLAYER_GROUP,
  PITCHER_HAND_DISPLAY,
  CARD_COST_XS,
  CARD_COST_SM,
  CARD_COST_CAPPED,
  CARD_COST_LG,
  CARD_COST_EXT,
  CARD_MONEY_BASE_TARGET_K,
  REGULAR_SEASON_GAME_COUNT,
  SPRING_TRAINING_GAME_COUNT,
  PHASE,
} from '../data/constants.js';
import { STAFF_NAMES, PERSON_NAMES } from '../data/player-names.js';
import { isAvailable, computeAge, baseballYear } from './PlayerFactory.js';
// §118 phase 2 seeds card creation (the tokens' draws, the market players they name).
import { marketCandidate, signingTerms, rentalTarget, prospectToSend } from './MarketEngine.js';
import { eligibleSlotsFor } from './RosterEngine.js';
import { rosterIsFull } from './TransactionEngine.js';
import {
  CARD_TOKEN_POOLS,
  CARD_TOKEN_MONEY,
  BROADCAST_MARKET_MULTIPLIER,
  LEGEND_ROLES,
} from '../data/card-tokens.js';
import { eventRand, dice, diceSeed } from './Dice.js';
import { posLabel, primaryPos } from './Positions.js';   // r163 §122.35
import { hometownPlayer, parkQuirk } from './AwayDays.js';   // r217 §122.96
import { cpuGmName } from './FirstDay.js';   // r217 §122.96
import { seasonTotals } from './GMProfile.js';   // r219 §122.98
import { opponentOf } from './Opponents.js';   // r282 §122.161
import { partyName } from './Memory.js';   // r305 §122.198
import { gameDay, stretchWords } from './GameDay.js';   // r356 §122.257

// Matches any {token}. Digits are allowed (e.g. {sp2_items}, {bg11_team}).
export const TOKEN_PATTERN = /\{([a-z0-9_]+)\}/gi;

// ─────────────────────────────────────────────────────────────
// PUBLIC API
// ─────────────────────────────────────────────────────────────

/**
 * buildTokenMap(cardDef, context, state)
 * @returns {{ values: Object<string,string>, amountsK: Object<string,number> }}
 */
export function buildTokenMap(cardDef, context, state) {
  const ctx      = context || {};
  const userTeam = state.userTeam || {};
  const staff    = userTeam.coachingStaff || {};
  const values   = {};
  const amountsK = {};

  // ── Money (drawn once; text and effect share the number) ──────────────
  // §78.8 the money on a card is sized to the club's market: a deal or a bill
  // at an Empire club is bigger than the same one at an Ember club.
  const scale = Math.max(0.5, Math.min(1.6, (userTeam.finances?.payrollTarget || CARD_MONEY_BASE_TARGET_K) / CARD_MONEY_BASE_TARGET_K));
  const money = (key, range) => {
    const k = Math.max(5, Math.round(_randInt(range.min, range.max) * scale / 5) * 5);
    amountsK[key] = k;
    values[key]   = formatK(k);
    return k;
  };
  money('misc_cost_xs',      CARD_COST_XS);
  money('misc_cost_sm',      CARD_COST_SM);
  money('misc_cost_capped',  CARD_COST_CAPPED);
  money('misc_cost_lg',      CARD_COST_LG);
  money('ext_cost',          CARD_COST_EXT);
  money('grounds_crew_cost', CARD_COST_SM);
  money('nri_cost',          CARD_COST_XS);
  for (const [key, range] of Object.entries(CARD_TOKEN_MONEY)) money(key, range);
  // Broadcast renewal: market value and gap derive from the offered amount.
  const market = Math.round(amountsK.rev_amount *
    _randFloat(BROADCAST_MARKET_MULTIPLIER.min, BROADCAST_MARKET_MULTIPLIER.max));
  amountsK.broadcast_market = market;
  amountsK.broadcast_gap    = market - amountsK.rev_amount;
  values.broadcast_market   = formatK(market);
  values.broadcast_gap      = formatK(amountsK.broadcast_gap);
  values.payroll_count      = String(_randInt(2, 6));
  // Game counts a card's action uses (§71) — the text and the absence agree.
  const counts = { susp_hitter_games: _randInt(2, 5), susp_pitcher_games: _randInt(3, 7) };
  for (const [k, v] of Object.entries(counts)) values[k] = String(v);

  // ── Staff and front office ─────────────────────────────────────────────
  values.manager_name        = staff.manager?.name       || 'The manager';
  values.pitching_coach_name = staff.pitchingCoach?.name || 'The pitching coach';
  values.hitting_coach_name  = staff.hittingCoach?.name  || 'The hitting coach';
  values.bench_coach_name    = staff.benchCoach?.name    || 'The bench coach';
  values.physician_name      = 'The team physician';
  values.cfo_name            = 'The CFO';
  values.owner_name          = userTeam.ownerName || 'Ownership';
  // §80 the club itself (first-moment cards speak to the franchise by name).
  values.team_city     = userTeam.city || 'the city';
  values.team_nickname = userTeam.nickname || 'the club';
  values.team_name     = `${userTeam.city || ''} ${userTeam.nickname || ''}`.trim() || 'the club';
  values.gm_name       = state.gmName || userTeam.gmName || 'the new GM';
  const lastSeason     = (state.seasonHistory || [])[(state.seasonHistory || []).length - 1];
  values.last_record   = lastSeason ? `${lastSeason.wins}–${lastSeason.losses}` : '';
  // §83 the club's numbers, as a card quotes them.
  const fin = userTeam.finances;
  const homes = (state.schedule || []).filter(g => g._committed && g.isHome && !g.isSpring && g.attendance).slice(-5);
  const avgCrowd = homes.length ? Math.round(homes.reduce((a, g) => a + g.attendance, 0) / homes.length) : 0;
  values.attendance_avg = avgCrowd ? avgCrowd.toLocaleString('en-US') : 'a thin crowd';
  values.capacity       = (fin?.market?.capacity || 0).toLocaleString('en-US');
  values.empty_seats    = avgCrowd && fin?.market?.capacity ? Math.max(0, fin.market.capacity - avgCrowd).toLocaleString('en-US') : 'thousands of';
  values.sellouts_recent = String(homes.filter(g => g.sellout).length);
  values.funds_now      = formatK(fin?.funds || 0);
  values.payroll_target = formatK(fin?.payrollTarget || 0);
  values.record_now     = `${userTeam.wins || 0}–${userTeam.losses || 0}`;
  // r147 what ownership expects this season (the season-end review holds us to it).
  values.win_target     = String(userTeam._ownerWinTarget || 75);
  values.win_target_up  = String((userTeam._ownerWinTarget || 75) + 3);
  // A CPU club whose owner is cutting payroll, and its most expensive contract outside its core.
  const troubled = (state.leagueTeams || []).filter(t => ['cuts', 'concerned'].includes(t.finances?.owner?.stage))
    .sort((a, b) => (b.finances.owner.stage === 'cuts') - (a.finances.owner.stage === 'cuts'))[0];
  values.troubled_team = troubled?.name || 'one of the clubs in the league';
  values._troubledTeamId = troubled?.id || null;
  // r146 the scouting director, when the chair is filled (a card's scout is ours).
  const sd = userTeam.coachingStaff?.scoutingDirector;
  values.scout_name          = sd && !sd.vacant && sd.name ? sd.name : _pickPerson(state);

  // One-off outside people — distinct names within this card (never one of the club's legends).
  const legends = franchiseLegends(state);
  const legendNames = new Set(legends.map(l => l.name));
  const people = _shuffle(_outsideNames(state).filter(n => !legendNames.has(n)));
  values.coach_name     = people[0] || 'A veteran coach';
  values.attendant_name = people[1] || 'Our head attendant';

  // ── Schedule / league context ──────────────────────────────────────────
  const teams    = state.leagueTeams || [];
  const nextGame = ctx.nextGame || null;
  values.next_opponent    = nextGame?.opponent || 'the next opponent';
  values.road_trip_length = String(ctx.consecutiveRoadGames || 3);
  // r356 §122.257 the day's stretch, in words that fit it: 'today' (a one-off: every spring game), 'this series', 'this round'
  { const sw = stretchWords(gameDay(state, nextGame));
    values.this_stretch = sw.this; values.the_stretch = sw.the; values.for_stretch = sw.for; }
  values.rival_team       = _teamName(_pick(teams)) || 'a rival club';
  values.bg11_team        = _teamName(_pick(teams)) || 'A division rival';
  values.next_home_opp    = _nextHomeOpponent(state) || values.next_opponent;
  values.road_city        = _nextRoadCity(state, nextGame) || 'on the road';
  values.game_day         = nextGame && Number.isFinite(nextGame.gameTime) ? dayWord(nextGame.gameTime, clockNow()) : 'the next';   // r443 §122.343 'today', 'tonight', 'tomorrow' (never a day that isn't)
  // r217 §122.96 the road and the off day: how the park we're visiting plays, a player who grew up near it,
  // another club's GM (a round of golf), where the race stands.
  values.park_quirk       = parkQuirk(state, nextGame && !nextGame.isHome ? nextGame.opponent : '');
  const homeKid           = nextGame && !nextGame.isHome ? hometownPlayer(state, nextGame.opponentId) : null;
  if (homeKid) values.hometown_player_name = homeKid.name;
  // r355 §122.256 the captain who left (the successor's ask; its preset names them too)
  values.former_captain_name = state.players?.[state.userTeam?.formerCaptainId]?.name || 'our last captain';
  const otherClub         = _pick(teams);
  if (otherClub) {
    values.other_gm_name  = cpuGmName(state, otherClub.id);
    values.other_gm_club  = otherClub.name;
    values._otherGmTeamId = otherClub.id;
  }
  values.div_race_line    = _raceLine(state);
  // r219 §122.98 this season's record of the GM's answers (the club's people quote it)
  const tot = seasonTotals(state);
  values.spent_count  = String(tot.spentCount);
  values.spent_total  = formatK(tot.spentK);
  values.community_no = String(tot.communityNo);

  // ── Season / streak context ────────────────────────────────────────────
  values.streak_context_clause       = _streakClause(userTeam.streak || 0);
  values.season_context              = _seasonContext(state);
  values.prior_season_context_clause = _priorSeasonClause(state);

  // ── Players ────────────────────────────────────────────────────────────
  const used = new Set();
  const take = (p) => { if (p) used.add(p.id); return p; };

  // A card that only makes sense for certain players picks among them (§72):
  // an extension demand from a player in his contract year, a reliever with
  // a starter's stamina, a fielder who could DH, a starter with a bench option.
  const fit = _cardFit(cardDef, state);
  // §122.57 a card about a clubhouse leader picks them first (no other role takes them).
  const leaderFirst   = cardDef?._requiresLeaderTrait ? take(_pickLeader(state, used)) : null;
  const activeSP      = take(_pickActivePitcher(state, 'SP', used, fit.pitcher));
  const activeBP      = take(_pickActivePitcher(state, 'RP', used, fit.bp || fit.pitcher));
  const anyPitcher    = take(_pickAnyActivePitcher(state, used, fit.pitcher));
  const activeHitter  = take(_pickActiveHitter(state, used, fit.hitter));
  const secondHitter  = take(_pickActiveHitter(state, used));
  const thirdHitter   = take(_pickActiveHitter(state, used));
  const veteran       = take(_pickVeteranHitter(state, used));
  const leader        = leaderFirst || take(_pickLeader(state, used));
  const plPlayer      = take(_pickActivePlayer(state, used));
  const farmPitcher   = _pickFarm(state, true);
  const farmHitter    = _pickFarm(state, false);
  const activeCatcher = _pickActivePlayerByPos(state, 'C');

  _setPitcher(values, 'active_sp',      activeSP,   'our starter');
  _setPitcher(values, 'active_bp',      activeBP,   'a reliever');
  _setPitcher(values, 'active_pitcher', anyPitcher, 'one of our pitchers');
  _setPitcher(values, 'farm_pitcher',   farmPitcher, 'a farm pitcher');
  _setHitter(values,  'active_hitter',  activeHitter, 'one of our hitters');
  _setHitter(values,  'farm_hitter',    farmHitter,   'a farm hitter');
  _setHitter(values,  'leader_player',  leader,       'a clubhouse leader');
  values.act_hi               = values.active_hitter_name;
  values.active_catcher_name  = activeCatcher?.name || 'our catcher';
  values.active_catcher_pos   = 'C';
  values.active_farm_name     = farmHitter?.name || farmPitcher?.name || 'our top prospect';
  values.d4_second_player     = veteran?.name || secondHitter?.name || 'a veteran';
  values.bg9_player           = secondHitter?.name || 'one of the regulars';
  values.bg12_player          = thirdHitter?.name  || values.active_hitter_name;
  values.pl_player_name       = plPlayer?.name || 'One of our players';
  // r270 §122.149 a card about several of our players (`_group: { n, at }`): it names each one,
  // and its OVR effect lands on each one (never on a player the text doesn't name).
  const group = cardDef?._group ? _pickGroup(state, used, cardDef._group) : [];
  for (const p of group) used.add(p.id);
  values.group_players = group.length ? _andList(group.map(p => p.name)) : 'a few of our players';
  values.group_count   = String(group.length);

  // Roster-move roles (§72): the farm's best bat / arm, the bench bat who'd
  // lose his spot (drop), and the bench bat who could take the named
  // starter's place (audition).
  const prospectHitter = _bestFarm(state, false);
  const prospectPitcher = _bestFarm(state, true);
  const dropHitter     = _weakestBenchHitter(state, used);
  const auditionHitter = _benchAlternative(state, activeHitter, used);
  _setHitter(values,  'prospect_hitter',  prospectHitter,  'our top prospect');
  _setPitcher(values, 'prospect_pitcher', prospectPitcher, 'our top pitching prospect');
  _setHitter(values,  'drop_hitter',      dropHitter,      'our last bench bat');
  _setHitter(values,  'audition_hitter',  auditionHitter,  'a bench player');
  for (const [k, pl] of [['prospect_hitter', prospectHitter], ['drop_hitter', dropHitter], ['audition_hitter', auditionHitter]]) {
    values[`${k}_desc`] = pl ? `${pl.name} (${posLabel(pl)}, OVR ${pl.ovr})` : values[`${k}_name`];
  }
  // A signing with the hitters' side of the 28 full puts the last bench bat on waivers (signStarter).
  values.drop_hitter_note = dropHitter && rosterIsFull(state, 'user', 'hitter')
    ? ' The roster is full, so someone goes on waivers to make room; you pick who.' : '';

  // ── Phrase pools (one pick per token per card) ────────────────────────
  for (const [key, pool] of Object.entries(CARD_TOKEN_POOLS)) {
    if (key === 'person_name') continue;
    values[key] = _pick(pool) ?? '';
  }
  // r357 §122.258 the trip into the next game's city: a bus (and the truck with the gear), or a long leg's flight. The
  // vehicle and what went wrong go together (no "equipment truck grounded"); a missed departure is the bus's or the
  // flight's. (The club goes by bus, and flies only a long leg: GameDay.)
  // (only for a message that names them: a pick for every message would move every later draw)
  if (/\{(transport_mode|transport_issue|team_ride|d3_reason)\}/.test(JSON.stringify(cardDef || {}))) { const by = gameDay(state, nextGame)?.legIn?.by || 'bus';
    if (by === 'flight') { values.transport_mode = 'charter flight'; values.transport_issue = _pick(['was grounded with a mechanical issue', 'was cancelled at the last minute']); }
    else { values.transport_mode = _pick(['team bus', 'team bus', 'equipment truck']); values.transport_issue = _pick(['broke down', 'broke down on the highway', 'blew a tire on the highway']); }
    values.team_ride = by === 'flight' ? 'charter' : 'team bus';
    if (by !== 'flight' && /airport|boarding/.test(values.d3_reason)) values.d3_reason = 'lost track of time and watched the bus leave'; }
  // r305 §122.198 one TV network and one national outlet a save: the remembered parties' names (Memory), not a new
  // pick each message (one network offered the renewal, another renegotiated it)
  values.tv_network   = partyName(state, 'broadcaster') || values.tv_network;
  values.media_outlet = partyName(state, 'outlet') || values.media_outlet;
  values.golf_sponsor = partyName(state, 'bank') || 'our bank sponsor';   // r332 §122.233 the charity golf day's host

  // r146 a franchise legend: always the same person, described the same way.
  const legend = _pick(legends);
  values.legend_name = legend?.name || 'A franchise legend';
  values.legend_who  = legend?.who  || 'one of the best players in club history';
  values.legend_era  = legend?.era  || 'the club’s early years';

  // Outside players (§73): free agents, the waiver wire, a CPU club's player,
  // non-roster invitees, international / independent prospects — real ones.
  if (ctx._country) values.intl_country = ctx._country;   // a scouting trip's leads come from its country
  const outside = _marketRoles(cardDef, state, values, amountsK, activeHitter);
  values.era_10day = bullpenRecentERA(state).toFixed(2);
  const streak = userTeam.streak || 0;
  values.streak_context = streak <= -2 ? `we've lost ${-streak} straight`
    : streak >= 2 ? `even with ${streak} wins in a row` : `the last stretch has been rough`;

  // Which player each role token names (§71) — a card's action acts on the
  // same man its text is about.
  const players = {
    active_sp: activeSP?.id || null, active_bp: activeBP?.id || null,
    active_pitcher: anyPitcher?.id || null, active_hitter: activeHitter?.id || null,
    active_catcher: activeCatcher?.id || null, farm_pitcher: farmPitcher?.id || null,
    farm_hitter: farmHitter?.id || null, leader_player: leader?.id || null,
    pl_player: plPlayer?.id || null, hometown_player: homeKid?.id || null,
    bg12_player: thirdHitter?.id || activeHitter?.id || null,   // r270 §122.149
    prospect_hitter: prospectHitter?.id || null, prospect_pitcher: prospectPitcher?.id || null,
    drop_hitter: dropHitter?.id || null, audition_hitter: auditionHitter?.id || null,
    ...outside.players,
  };

  // A card about an outside player with nobody real to offer can't be sent.
  const helper = new Set(['drop_pitcher', 'replaced_starter', 'trade_prospect']);
  const missingPlayer = outside.needsPlayer && !Object.keys(outside.players).some(k => !helper.has(k));
  return { values, amountsK, players, group: group.map(p => p.id), counts, newPlayers: outside.newPlayers, offer: outside.offer, missingPlayer };
}

/**
 * applyTokens(text, values)
 * Substitutes every known {token}. Unknown tokens are left in place so callers
 * can detect them with hasUnresolvedTokens().
 */
export function applyTokens(text, values) {
  if (!text) return '';
  return String(text).replace(TOKEN_PATTERN, (match, key) =>
    values[key] !== undefined ? values[key] : match);
}

/** True when the text still contains a {token}. */
export function hasUnresolvedTokens(text) {
  if (!text) return false;
  return new RegExp(TOKEN_PATTERN.source, 'i').test(String(text));
}

/** $K → display string ("$45K", "$1.2M"). */
export function formatK(amountK) {
  const k = Math.round(amountK || 0);
  return k >= 1000
    ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M`
    : `$${k}K`;
}

// ─────────────────────────────────────────────────────────────
// TEXT HELPERS
// ─────────────────────────────────────────────────────────────

function _streakClause(streak) {
  if (streak >= 5)  return ` — riding a ${streak}-game win streak`;
  if (streak >= 3)  return ` — off a ${streak}-game win streak`;
  if (streak <= -5) return ` — in the middle of a ${Math.abs(streak)}-game losing skid`;
  if (streak <= -3) return ` — after dropping ${Math.abs(streak)} straight`;
  return '';
}

function _traitNote(trait) {
  const notes = {
    veteran:          ' The veteran has seen this before.',
    youngGun:         ' Young player — this kind of clarity matters early.',
    clubhouseLeader:  ' As a clubhouse leader, the message carries weight.',
    volatile:         ' Worth noting: this player can be unpredictable.',
    consistent:       ' Reliable player — should handle it professionally.',
  };
  return notes[trait] || '';
}

// Reads as a sentence opener: "With the club at 34–28 and 70 games left, …"
function _seasonContext(state) {
  const w = state.userTeam?.wins   || 0;
  const l = state.userTeam?.losses || 0;
  if (state.phase === PHASE.SPRING_TRAINING) return 'With spring camp in full swing';
  const played    = Math.max(0, (state.currentGameIndex || 0) - SPRING_TRAINING_GAME_COUNT);
  const remaining = Math.max(0, REGULAR_SEASON_GAME_COUNT - played);
  return remaining > 0
    ? `With the club at ${w}–${l} and ${remaining} games left`
    : `With the club at ${w}–${l}`;
}

function _priorSeasonClause(state) {
  const hist = state.seasonHistory || [];
  const last = hist[hist.length - 1];
  if (!last) return '';
  return ` after last season's ${last.wins}–${last.losses} finish`;
}

function _teamName(team) {
  if (!team) return null;
  return team.name || [team.city, team.nickname].filter(Boolean).join(' ') || null;
}

function _nextHomeOpponent(state) {
  const sched = state.schedule || [];
  for (let i = state.currentGameIndex || 0; i < sched.length; i++) {
    if (sched[i]?.isHome) return sched[i].opponent || null;
  }
  return null;
}

/** r217 §122.96 where the division race stands, in a sentence ("We're 41–35, two games behind the Herons."). */
function _raceLine(state) {
  const u = state.userTeam || {};
  const div = u.divisionId === 'B' ? state.standings?.divB : state.standings?.divA;
  const me = (div || []).find(t => t.id === 'user');
  const rec = `${u.wins || 0}–${u.losses || 0}`;
  if (!me || !div?.length) return `We're ${rec}.`;
  const gb = parseFloat(me.gb);
  const games = (n) => (n === 1 ? 'one game' : Number.isInteger(n) ? `${n} games` : `${n} games`);
  if (me.seed === 1) {
    const second = div[1], lead = second ? parseFloat(second.gb) : 0;
    return lead > 0 ? `We're ${rec}, first in the division by ${games(lead)} over the ${second.name}.` : `We're ${rec}, tied for first in the division.`;
  }
  return gb > 0 ? `We're ${rec}, ${games(gb)} behind the ${div[0].name}.` : `We're ${rec}, tied with the ${div[0].name} for first.`;
}

function _nextRoadCity(state, nextGame) {
  const sched = state.schedule || [];
  let g = nextGame && !nextGame.isHome ? nextGame : null;
  for (let i = state.currentGameIndex || 0; !g && i < sched.length; i++) {
    if (sched[i] && !sched[i].isHome) g = sched[i];
  }
  if (!g) return null;
  const team = opponentOf(state, g);   // r282 §122.161
  // r217 §122.96 a club's city is its name less the nickname (clubs carry no city of their own).
  return team?.city || (team?.name || g.opponent || '').split(' ').slice(0, -1).join(' ') || null;
}

/**
 * r146 the club's three franchise legends, fixed for the save (from its seed —
 * nothing stored): a name from PERSON_NAMES (never a staff member's) and who
 * they were (LEGEND_ROLES). A card that names one introduces them.
 */
export function franchiseLegends(state) {
  const r = dice(diceSeed(state), 'legends');
  const names = PERSON_NAMES.filter(n => n !== state.userTeam?.ownerName);   // never a staff name (STAFF_NAMES is another list)
  const roles = LEGEND_ROLES.slice();
  const out = [];
  for (let i = 0; i < 3 && names.length && roles.length; i++) {
    const name = names.splice(Math.floor(r() * names.length), 1)[0];
    const role = roles.splice(Math.floor(r() * roles.length), 1)[0];
    out.push({ name, ...role });
  }
  return out;
}

function _outsideNames(state) {
  const taken = new Set(Object.values(state.userTeam?.coachingStaff || {}).map(s => s?.name));
  if (state.userTeam?.ownerName) taken.add(state.userTeam.ownerName);
  return PERSON_NAMES.filter(n => !taken.has(n));
}

function _pickPerson(state) {
  const taken = new Set(Object.values(state.userTeam?.coachingStaff || {}).map(s => s?.name));
  for (const t of state.leagueTeams || []) if (t.manager?.name) taken.add(t.manager.name);   // §122.64 never another club's manager
  const pool  = STAFF_NAMES.filter(n => !taken.has(n));
  return _pick(pool) || 'Our lead scout';
}

// ─────────────────────────────────────────────────────────────
// PLAYER PICKERS (healthy, rostered, not already used on this card)
// ─────────────────────────────────────────────────────────────

const PITCHER_GROUPS = [PLAYER_GROUP.STARTING_PITCHERS, PLAYER_GROUP.BULLPEN, PLAYER_GROUP.PITCHER_BENCH];
const HITTER_GROUPS  = [PLAYER_GROUP.STARTING_HITTERS, PLAYER_GROUP.BENCH_HITTERS];

function _roster(state, used) {
  return (state.userTeam?.rosterIds || [])
    .map(id => state.players?.[id])
    .filter(p => p && isAvailable(p) && !used?.has(p.id));
}

const _all = () => true;
function _pickActivePitcher(state, role, used, ok = _all) {
  return _pick(_roster(state, used).filter(p => p.pos === role && PITCHER_GROUPS.includes(p.group) && ok(p)));
}
function _pickAnyActivePitcher(state, used, ok = _all) {
  return _pick(_roster(state, used).filter(p => PITCHER_GROUPS.includes(p.group) && ok(p)));
}
function _pickActiveHitter(state, used, ok = _all) {
  return _pick(_roster(state, used).filter(p => HITTER_GROUPS.includes(p.group) && ok(p)));
}

/**
 * bullpenRecentERA(state)
 * Our relievers' ERA over their last 10 game-log entries (the card that says
 * "the past 10 days" shows the real number).
 */
export function bullpenRecentERA(state) {
  const pen = (state.userTeam?.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p && [PLAYER_GROUP.BULLPEN, PLAYER_GROUP.PITCHER_BENCH].includes(p.group));
  const cut = (state.currentGameIndex || 0) - 10;
  let er = 0, ip = 0;
  for (const p of pen) for (const e of p._impGameLog || []) {
    if ((e.gameIndex ?? -1) < cut) continue;
    er += e.stats?.er || 0; ip += e.stats?.ip || 0;
  }
  return ip > 0 ? (er * 9) / ip : 0;
}

// ─────────────────────────────────────────────────────────────
// OUTSIDE PLAYERS (§73)
// ─────────────────────────────────────────────────────────────

const MARKET_ACTIONS = Object.freeze({
  sign_acquire_hitter:   { kind: 'veteran',  side: 'hitter',  starter: true },
  sign_veteran_hitter:   { kind: 'veteran',  side: 'hitter',  starter: true },
  sr2_shakeup:           { kind: 'veteran',  side: 'hitter',  starter: true },
  sign_acquire_pitcher:  { kind: 'prospect', side: 'pitcher' },
  sign_prospect_pitcher: { kind: 'prospect', side: 'pitcher' },
  sign_dfa:              { pool: 'released' },
  waiver_dfa:            { pool: 'waivers' },
  trade_acquire_pitcher: { trade: 'pitcher' },
  trade_acquire_hitter:  { trade: 'hitter' },
  dl3_acquire:           { trade: 'hitter' },
  sp15_callup:           { kind: 'veteran', side: 'any', nri: true },
  intl_workout:          { kind: 'intl', side: 'any', intl: true },
  scouting_intl_trip:    { intlTrip: true },
  scouting_indie_tip:    { kind: 'indie', side: 'any', indie: true },
});

/** Token values ({prefix}_name/_pos/_hand/_age/_ovr/_desc) for a real player. */
export function playerTokenValues(state, prefix, p) {
  const v = {};
  _playerTokens(v, prefix, p, state);
  return v;
}

/** "shortstop", "left-hander"… for an international prospect. */
export function intlTypeOf(pl) {
  return ['SP', 'RP'].includes(pl.pos) ? (pl.hand === 'L' ? 'left-hander' : 'right-hander')
    : ({ C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', OF: 'outfielder' }[primaryPos(pl)] || 'infielder');
}

function _playerTokens(values, prefix, p, state) {
  if (!p) return;
  const isP = ['SP', 'RP'].includes(p.pos);
  values[`${prefix}_name`] = p.name;
  values[`${prefix}_pos`]  = isP ? p.pos : posLabel(p);
  values[`${prefix}_hand`] = isP ? (PITCHER_HAND_DISPLAY[p.hand] || '(R)') : '';
  values[`${prefix}_age`]  = String(computeAge(p.dob, baseballYear(state)));
  values[`${prefix}_ovr`]  = String(p.ovr);
  values[`${prefix}_desc`] = `${p.name} (${values[`${prefix}_pos`]}, OVR ${p.ovr})`;
}

/**
 * _marketRoles(cardDef, state, values, amountsK, activeHitter)
 * Binds a card's outside-player tokens to real players. Returns their ids,
 * any newly generated players (added to the world only if the card is
 * delivered) and, for a trade card, the offer.
 */
function _marketRoles(cardDef, state, values, amountsK, activeHitter) {
  const out = { players: {}, newPlayers: [], offer: null };
  const spec = MARKET_ACTIONS[cardDef?.onYes];
  // Weakest active pitcher — the arm a card says could be replaced.
  const dropPitcher = (state.userTeam?.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p && isAvailable(p) && PITCHER_GROUPS.includes(p.group))
    .sort((a, b) => (a.ovr || 0) - (b.ovr || 0))[0] || null;
  if (dropPitcher) { _playerTokens(values, 'drop_pitcher', dropPitcher, state); out.players.drop_pitcher = dropPitcher.id; }
  if (!spec) return out;
  out.needsPlayer = !spec.intlTrip;
  const u = state.userTeam || {};
  const side = spec.side === 'any' ? (eventRand() < 0.5 ? 'pitcher' : 'hitter') : spec.side;
  const take = (prefix, cand) => {
    if (!cand?.player) return null;
    _playerTokens(values, prefix, cand.player, state);
    out.players[prefix] = cand.player.id;
    if (cand.generated) out.newPlayers.push(cand.player);
    return cand.player;
  };
  const money = (key, k) => { amountsK[key] = k; values[key] = formatK(k); };

  if (spec.kind && spec.starter) {
    // A veteran who'd start: at the spot where our starter is weakest.
    const weakest = (u.lineupSlots || []).filter(sl => sl.slot !== 'DH' && sl.playerId)
      .map(sl => ({ slot: sl.slot, p: state.players?.[sl.playerId] })).filter(x => x.p)
      .sort((a, b) => (a.p.ovr || 0) - (b.p.ovr || 0))[0];
    if (weakest) {
      const vet = take('acq_hitter', marketCandidate(state, { kind: spec.kind, side: 'hitter', pos: weakest.slot, minOvr: (weakest.p.ovr || 0) + 2, rand: eventRand }));
      if (vet) money('sign_cost', signingTerms(state, vet).salary);
      out.players.replaced_starter = weakest.p.id;
      _playerTokens(values, 'replaced_starter', weakest.p, state);   // (sr2 names who'd sit)
    }
  } else if (spec.kind && !spec.nri && !spec.intl && !spec.indie) {
    const pros = take(side === 'pitcher' ? 'acq_pitcher' : 'acq_hitter', marketCandidate(state, { kind: spec.kind, side, rand: eventRand }));
    if (pros) money('sign_cost', signingTerms(state, pros).bonus || signingTerms(state, pros).salary);
  } else if (spec.pool === 'waivers') {
    const w = (state.waiverPool || []).map(id => state.players?.[id])
      .filter(p => p && p._waivedBy && p._waivedBy !== 'user' && !p._userClaim)
      .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
    if (w) {
      take('dfa_player', { player: w });
      const isP = ['SP', 'RP'].includes(w.pos);
      values.dfa_dest = isP ? 'the bullpen' : 'the bench';
      values.dfa_preview_dest = values.dfa_dest;
      values.dfa_yes_msg = 'Claim is in. The player reports to us unless a club ahead of us in the claiming order puts in a claim.';
    }
  } else if (spec.pool === 'released') {
    const f = (state.freeAgentPool || []).map(id => state.players?.[id])
      .filter(p => p && p._faFrom && p._faFrom !== 'user')
      .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
    if (f) {
      take('dfa_player', { player: f });
      const isP = ['SP', 'RP'].includes(f.pos);
      values.dfa_dest = isP ? 'the bullpen' : 'the bench';
      values.dfa_preview_dest = `open to a deal with us`;
      values.dfa_yes_msg = 'Signed — straight onto the active roster.';
      money('sign_cost', signingTerms(state, f).salary);
    }
  } else if (spec.trade) {
    // A CPU club's player who's an upgrade, for one of our prospects (§9.1: no cash).
    const isP = spec.trade === 'pitcher';
    const floor = isP ? (dropPitcher?.ovr || 0) + 3
      : Math.min(...(u.lineupSlots || []).map(sl => state.players?.[sl.playerId]?.ovr).filter(Number.isFinite)) + 2;
    const target = rentalTarget(state, spec.trade, Number.isFinite(floor) ? floor : 0);
    const prospect = target && prospectToSend(state, (target.player.ovr || 0) - 8);
    if (target && prospect) {
      take(isP ? 'acq_pitcher' : 'acq_hitter', { player: target.player });
      values.rival_team = target.team.name;
      _playerTokens(values, 'trade_prospect', prospect, state);
      out.players.trade_prospect = prospect.id;
      out.offer = { incomingIds: [target.player.id], outgoingIds: [prospect.id], proposingTeamId: target.team.id };
    }
  } else if (spec.nri) {
    const vet = take('nri', marketCandidate(state, { kind: 'veteran', side, rand: eventRand }));
    if (vet) {
      const pos = values.nri_pos;
      values.nri_subject = `Unsigned veteran ${vet.name} is turning heads`;
      values.nri_preview = `${vet.name} (${pos}, ${values.nri_age}) has been working out at our complex, still unsigned — and is making noise…`;
      values.nri_body = `${vet.name} (${pos}, ${values.nri_age}, OVR ${vet.ovr}) has been working out at our complex, still a free agent, and has been one of the stories of the spring. `
        + `A one-year deal at ${values.nri_cost} puts ${vet.name} on our roster, with a real shot at an Opening Day job.`;
    }
  } else if (spec.intl) {
    const pl = take('intl_player', marketCandidate(state, { kind: 'intl', side, rand: eventRand }, new Set(state.freeAgentPool || [])));
    if (pl) {
      values.intl_player_type = ['SP', 'RP'].includes(pl.pos) ? (pl.hand === 'L' ? 'left-hander' : 'right-hander')
        : ({ C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', OF: 'outfielder' }[primaryPos(pl)] || 'infielder');
      values.intl_player_age = values.intl_player_age;
      pl._marketKind = 'intl';
      pl._intlCountry = values.intl_country;
      money('sign_cost', signingTerms(state, pl).bonus);
    }
  } else if (spec.indie) {
    const pl = take('indie_player', marketCandidate(state, { kind: 'indie', side, rand: eventRand }, new Set(state.freeAgentPool || [])));
    if (pl) {
      values.college_pos = ['SP', 'RP'].includes(pl.pos) ? (pl.hand === 'L' ? 'left-handed pitcher' : 'right-handed pitcher')
        : `${({ C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', OF: 'outfielder' }[primaryPos(pl)] || 'infielder')}`;
      pl._marketKind = 'indie';
      pl._indieLeague = values.indie_league_name;
    }
  }
  return out;
}

/** Which players a card can be about (§72). Unflagged cards: anyone. */
function _cardFit(cardDef, state) {
  const d = cardDef || {};
  const u = state.userTeam || {};
  const season = state.seasonNum || 1;
  const starting = new Set((u.lineupSlots || []).map(s => s.playerId).filter(Boolean));
  const out = {};
  if (d._requiresContractYear) {
    const ok = (p) => (p.contractExpiry ?? season + 2) - season <= 1 && !p.pendingContract && !p._willWalk
      && !isRetiring(state, p)   // r222 §122.101 (a player planning to retire isn't asking for a deal)
      && (!d._minRating || (p.ovr || 0) - (state.leagueTalentOffset || 0) >= d._minRating);
    out.hitter = ok; out.pitcher = ok;
  }
  if (d._requiresBPtoSP) out.bp = (p) => p.group === PLAYER_GROUP.BULLPEN && (p.subRatings?.stamina || 0) >= 55;
  if (d._requiresDHSwap) {
    const dh = (u.lineupSlots || []).find(s => s.slot === 'DH');
    out.hitter = (p) => starting.has(p.id) && dh?.playerId !== p.id;
  }
  // §122.57 a veteran (or a steady hand) off the bench who wants to know where they stand.
  if (d._needsBenchVet) out.hitter = (p) => !starting.has(p.id) && ['veteran', 'consistent'].includes(p.trait);
  if (d._requiresPositionMatch) {
    out.hitter = (p) => starting.has(p.id) && !!_benchAlternative(state, p, new Set());
  }
  // r289 §122.170 a card whose answer sits its hitter ("hold them out", "keep them away", a suspension) is about
  // someone who'd play: a starter (lineupSlots). The group can't tell a starter from a bench bat.
  // r418 §122.316 and a card about a hitter's place in the batting order (`_starterHitter`): a bench bat doesn't bat
  if (_SITS_HITTER.has(d.onYes) || _SITS_HITTER.has(d.onNo) || d._starterHitter) {
    const also = out.hitter;
    out.hitter = (p) => starting.has(p.id) && (!also || also(p));
  }
  return out;
}
const _SITS_HITTER = new Set(['rest_active_hitter', 'bench_active_hitter', 'personal_leave']);   // (r418 a leave too)

/** §122 our young reserves on one side (25 or younger, healthy, not starting) — where the farm used to be. */
function _youngReserves(state, pitchers) {
  const u = state.userTeam || {};
  const year = baseballYear(state);
  const starting = new Set([...(u.lineupSlots || []).map(s => s.playerId), ...(u.rotation?.order || [])]);
  return (u.rosterIds || []).map(id => state.players?.[id])
    .filter(p => p && isAvailable(p) && !starting.has(p.id) && p.group !== PLAYER_GROUP.IL
              && ['SP', 'RP'].includes(p.pos) === pitchers && computeAge(p.dob, year) <= 25);
}
/** The best of them. */
function _bestFarm(state, pitchers) {
  return _youngReserves(state, pitchers).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0] || null;
}

/** The weakest healthy bench bat (not in the lineup). */
function _weakestBenchHitter(state, used) {
  const starting = new Set((state.userTeam?.lineupSlots || []).map(s => s.playerId));
  return _roster(state, used).filter(p => HITTER_GROUPS.includes(p.group) && !starting.has(p.id))
    .sort((a, b) => (a.ovr || 0) - (b.ovr || 0))[0] || null;
}

/** The best healthy bench bat who can play `starter`'s lineup spot. */
function _benchAlternative(state, starter, used) {
  if (!starter) return null;
  const u = state.userTeam || {};
  const slot = (u.lineupSlots || []).find(s => s.playerId === starter.id)?.slot;
  if (!slot) return null;
  const starting = new Set((u.lineupSlots || []).map(s => s.playerId));
  return _roster(state, used).filter(p => HITTER_GROUPS.includes(p.group) && !starting.has(p.id)
      && p.id !== starter.id && eligibleSlotsFor(p).includes(slot))
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0] || null;
}
function _pickActivePlayer(state, used) {
  return _pick(_roster(state, used).filter(p =>
    PITCHER_GROUPS.includes(p.group) || HITTER_GROUPS.includes(p.group)));
}
function _pickVeteranHitter(state, used) {
  const hitters = _roster(state, used).filter(p => HITTER_GROUPS.includes(p.group));
  return _pick(hitters.filter(p => p.trait === 'veteran'))
      || hitters.sort((a, b) => (a.dob || '').localeCompare(b.dob || ''))[0] || null; // oldest
}
function _pickLeader(state, used) {
  const all = _roster(state, used).filter(p =>
    PITCHER_GROUPS.includes(p.group) || HITTER_GROUPS.includes(p.group));
  return _pick(all.filter(p => p.trait === 'clubhouseLeader'))
      || _pick(all.filter(p => p.trait === 'veteran'))
      || all.sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0] || null;
}
function _pickActivePlayerByPos(state, pos) {
  return _roster(state).find(p => primaryPos(p) === pos) || null;   // r163 Positions
}
function _pickFarm(state, pitchers) {
  return _pick(_youngReserves(state, pitchers));
}

function _setPitcher(values, prefix, p, fallback) {
  const hand = p ? (PITCHER_HAND_DISPLAY[p.hand] || '(R)') : '';
  values[`${prefix}_name`]       = p ? `${p.name} ${hand}` : fallback;
  values[`${prefix}_who`]        = p ? p.name : fallback;   // r213 §122.91 the name alone (in a sentence about the person)
  values[`${prefix}_pos`]        = p?.pos || 'P';
  values[`${prefix}_trait_note`] = p ? _traitNote(p.trait) : '';
  values[`${prefix}_name_tr`]    = values[`${prefix}_name`];
  values[`${prefix}_pos_tr`]     = values[`${prefix}_pos`];
}
function _setHitter(values, prefix, p, fallback) {
  values[`${prefix}_name`]       = p?.name || fallback;
  values[`${prefix}_who`]        = p?.name || fallback;   // r213 §122.91
  values[`${prefix}_pos`]        = p ? posLabel(p) : 'position player';
  values[`${prefix}_trait_note`] = p ? _traitNote(p.trait) : '';
  values[`${prefix}_name_tr`]    = values[`${prefix}_name`];
  values[`${prefix}_pos_tr`]     = values[`${prefix}_pos`];
}

// ─────────────────────────────────────────────────────────────
// RANDOM HELPERS
// ─────────────────────────────────────────────────────────────

/** r270 §122.149 `n` available players of ours (`at`: only these positions), each different. */
function _pickGroup(state, used, { n = 1, at = null } = {}) {
  const pool = _roster(state, used).filter(p => (PITCHER_GROUPS.includes(p.group) || HITTER_GROUPS.includes(p.group))
    && (!at || at.includes(primaryPos(p))));
  return _shuffle(pool).slice(0, n);
}
function _andList(names) {
  return names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function _pick(arr) {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(eventRand() * arr.length)];
}
function _shuffle(arr) {
  return arr.map(v => [eventRand(), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
function _randInt(min, max) {
  return min + Math.floor(eventRand() * (max - min + 1));
}
function _randFloat(min, max) {
  return min + eventRand() * (max - min);
}
