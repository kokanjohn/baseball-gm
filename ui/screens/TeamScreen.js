/**
 * ui/screens/TeamScreen.js
 * Team tab rendered into #team-content.
 *
 * Two internal tabs (Section 1.14 — LOCKED):
 *   Players — active roster + IL + pending transactions (§122: no farm)
 *   Staff   — coaching staff with contracts and relationships
 *
 * Players (r153, ESPN-fantasy style — no collapsible groups):
 *   Hitters table  — the nine by slot (lineupSlots), the bench, players
 *                    reporting (Pending), open roster spots, the IL.
 *   Pitchers table — SP1–SP5, the bullpen by role, the pitcher bench,
 *                    players reporting, open roster spots, the IL.
 * Slot, name and MOVE are frozen; the line scrolls; IMP and OVR on the right.
 * MOVE carries out RosterEngine.moveOptions through GameEngine.gmMove.
 * Open roster spots (TransactionEngine.getRosterNeeds — the same source the
 * inbox uses) open League → Players with everyone who fits (§122.4).
 *
 * Screen label is "Team" not "Roster" (Section 1.14 — LOCKED).
 */

import { seasonName, seasonShort, leagueSeason, seasonOfYear } from '../../engine/Seasons.js';   // r342 §122.243 the league's count
import { drainageAt, drainageLevel } from '../../engine/FieldCare.js';   // r170
import * as App          from '../App.js';
import * as EventBus     from '../EventBus.js';
import * as StateManager from '../../store/StateManager.js';
import { baseballYear, isAvailable } from '../../engine/PlayerFactory.js';
import { contractIsUp } from '../../engine/OffseasonEngine.js';
import { wearToday } from '../../engine/DevelopmentEngine.js';
import { statusOf } from '../../engine/PlayerStatus.js';   // r252 §122.131
import { impOfStats } from '../../engine/IMPEngine.js';
import { statSources, statsFor, validSource } from '../../engine/StatYears.js';   // r351 §122.252 the stats season, as League's
import * as Finance from '../../engine/FinanceEngine.js';
import { formatMoney, formatOVR, formatAge, formatSalary, formatOPS, ppMark, winTargetInfo } from '../formatters.js';
import { PLAYER_GROUP, ROSTER_LIMITS, PHASE, POSITION_RULES, LINEUP_PLAN } from '../../data/constants.js';
import { clockNow } from '../../engine/Clock.js';   // r239 §122.118
import { eligibleSlotsFor, moveOptions, tradedAway, managerFillAt, managerFillsNow, nextLineupGame,
         lineupGames, lineupFor, hasOwnLineup, moveOptionsFor, availableFor, teamRating }
  from '../../engine/RosterEngine.js';
import { recentTrust, ownerMoodWord } from '../../engine/TrustLog.js';   // r450 §122.350
import * as GameEngine from '../../engine/GameEngine.js';
import { getRosterNeeds } from '../../engine/TransactionEngine.js';
import { openPlayerCard } from '../components/PlayerCard.js';
import * as Coach from '../../engine/CoachEngine.js';
import * as Managers from '../../engine/ManagerEngine.js';   // §122.64
import * as When from '../../engine/When.js';
import { renamePerson, nameOf, liveText } from '../../engine/People.js';   // r284 §122.163
import { SUPPORT_STAFF, supportPerson, supportRelationship } from '../../engine/SupportStaff.js';   // r336 §122.237
import { nameProblem, cleanName } from '../../engine/NameRules.js';
import { posLabel, eligibleAt, pitchRoles } from '../../engine/Positions.js';   // r163 §122.35

// ─────────────────────────────────────────────────────────────
// MODULE STATE
// ─────────────────────────────────────────────────────────────

let _activeTab   = 'players';
let _dayAt       = null;
let _stripScroll = 0;      // r245 §122.124 the day strip's scroll, kept across redraws   // r242 §122.121 the game whose lineup the Players tab shows (first pitch; null: the next game)
let _mounted     = false;
let _statYear    = null;   // r351 §122.252 the season the tables show: null follows the calendar (StatYears), as League's
let _src         = 'season';   // (the key this draw uses)
let _listeners   = [];

// ─────────────────────────────────────────────────────────────
// SLOT MODEL
// ─────────────────────────────────────────────────────────────
// userTeam.lineupSlots (from schema) is the source of truth for
// who is starting. It's a 9-entry array in fixed order:
// C / 1B / 2B / 3B / SS / OF / OF / OF / DH
// Each entry: { slot: String, playerId: String|null }
// Slot index (0–8) uniquely identifies each position.
// player.group is NOT used to identify starters — BENCH_HITTERS
// means "available but not currently in a lineup slot".

// Which slots a bench player is eligible to fill (Positions — r163 §122.35).
// Slot labels match lineupSlots entries: 'C','1B','2B','3B','SS','OF','DH'.
// 'OF' covers all three OF positions — no LF/CF/RF distinction.
// Every hitter is eligible for 'DH'.
// Eligibility is defined once in RosterEngine (eligibleSlotsFor) so the swap UI
// and reconcileRoster can never disagree about which slots a player can fill.
function _eligibleSlots(player) {
  return eligibleSlotsFor(player);
}

// ─────────────────────────────────────────────────────────────
// ROSTER OPTIMIZATION
// ─────────────────────────────────────────────────────────────

/**
 * _calcRopt(state)
 * Returns { hitterScore, pitcherScore, moves, teamOvr }
 * Two separate scores — one for hitters, one for pitchers.
 * Reads active hitters from lineupSlots (source of truth).
 */
function _calcRopt(state) {
  const players    = state.players || {};
  const rosterIds  = state.userTeam?.rosterIds || [];
  const lineupSlots = state.userTeam?.lineupSlots || [];

  // Active hitters from lineupSlots
  const starters   = lineupSlots
    .map(s => s.playerId ? players[s.playerId] : null)
    .filter(Boolean);

  // True bench = BENCH_HITTERS NOT seated in a lineup slot. All active hitters
  // (starters + bench) share the BENCH_HITTERS group under the lineupSlots model,
  // so without excluding the seated starters the bench pool would contain other
  // starters — producing bogus "start X over Y" moves between two players who are
  // both already starting.
  const starterIdSet = new Set(lineupSlots.map(s => s.playerId).filter(Boolean));
  const benchH     = rosterIds.map(id => players[id]).filter(p =>
    p && p.group === PLAYER_GROUP.BENCH_HITTERS && isAvailable(p)
    && !starterIdSet.has(p.id));
  const rotation   = rosterIds.map(id => players[id]).filter(p =>
    p && p.group === PLAYER_GROUP.STARTING_PITCHERS);
  const bullpen    = rosterIds.map(id => players[id]).filter(p =>
    p && p.group === PLAYER_GROUP.BULLPEN);
  const benchP     = rosterIds.map(id => players[id]).filter(p =>
    p && p.group === PLAYER_GROUP.PITCHER_BENCH && isAvailable(p));
  const benchSP    = benchP.filter(p => p.pos === 'SP');
  const benchRP    = benchP.filter(p => p.pos === 'RP');

  // r172 the hitters' moves and the pitchers' moves, apart (each bar has its own "?")
  const hitterMoves = [], pitcherMoves = [];
  const seen  = new Set();

  // ── Hitters — iterate lineupSlots to know each slot label ────
  let hActiveSum = 0, hBestSum = 0;
  for (let i = 0; i < lineupSlots.length; i++) {
    const slotEntry = lineupSlots[i];
    const active    = slotEntry.playerId ? players[slotEntry.playerId] : null;
    if (!active) continue;
    const slotLabel = slotEntry.slot; // 'C','1B','OF','DH' etc.
    const eligible  = benchH.filter(b => _eligibleSlots(b).includes(slotLabel));
    const best      = eligible.sort((a,b) => b.ovr - a.ovr)[0];
    hActiveSum += active.ovr;
    if (best && best.ovr > active.ovr && !seen.has(best.id)) {
      seen.add(best.id);
      hBestSum += best.ovr;
      hitterMoves.push(`Start ${best.name} (${best.ovr}) over ${active.name} (${active.ovr}) at ${slotLabel}`);
    } else {
      hBestSum += active.ovr;
    }
  }
  const hitterScore = hBestSum > 0 ? Math.floor(hActiveSum / hBestSum * 100) : 100;

  // ── Pitchers ─────────────────────────────────────────────────
  let pActiveSum = 0, pBestSum = 0;
  for (const active of [...rotation].sort((a,b) => a.ovr - b.ovr)) {
    const better = [...benchSP].sort((a,b) => b.ovr - a.ovr)
      .find(b => b.ovr > active.ovr && !seen.has(b.id));
    pActiveSum += active.ovr;
    if (better) {
      seen.add(better.id);
      pBestSum += better.ovr;
      pitcherMoves.push(`Put ${better.name} (${better.ovr}) in the rotation over ${active.name} (${active.ovr})`);
    } else { pBestSum += active.ovr; }
  }
  for (const active of [...bullpen].sort((a,b) => a.ovr - b.ovr)) {
    const better = [...benchRP].sort((a,b) => b.ovr - a.ovr)
      .find(b => b.ovr > active.ovr && !seen.has(b.id));
    pActiveSum += active.ovr;
    if (better) {
      seen.add(better.id);
      pBestSum += better.ovr;
      pitcherMoves.push(`Put ${better.name} (${better.ovr}) in the bullpen over ${active.name} (${active.ovr})`);
    } else { pBestSum += active.ovr; }
  }
  const pitcherScore = pBestSum > 0 ? Math.floor(pActiveSum / pBestSum * 100) : 100;

  const teamOvr   = teamRating(state, 'user');   // r446 §122.346 the one club rating (RosterEngine)

  return { hitterScore, pitcherScore, hitterMoves: hitterMoves.slice(0, 3), pitcherMoves: pitcherMoves.slice(0, 3), teamOvr };
}

// ─────────────────────────────────────────────────────────────
// MOUNT / UNMOUNT
// ─────────────────────────────────────────────────────────────

export function mount() {
  if (_mounted) return;
  _mounted = true;
  _injectCSS();

  App.registerTabReset('roster', () => refresh());
  App.registerTabLeave('roster', () => { _activeTab = 'players'; });   // r155 back on Players next time

  const wire = (event, handler) => {
    EventBus.on(event, handler);
    _listeners.push({ event, handler });
  };

  wire('roster:changed',   () => refresh());
  wire('game:committed',   () => refresh());
  wire('nav:tabActivated', ({ tab }) => { if (tab === 'roster') refresh(); });

  refresh();
}

/** r145 the club funds pill in the header: Team → Finances. */
export function showFinances() {
  _activeTab = 'finances';
  App.switchTab('roster');
  refresh();
}

export function unmount() {
  _listeners.forEach(({ event, handler }) => EventBus.off(event, handler));
  _listeners = [];
  _mounted   = false;
}

// ─────────────────────────────────────────────────────────────
// RENDER
// ─────────────────────────────────────────────────────────────

export function refresh() {
  const container = document.getElementById('team-content');
  if (!container) return;

  const state = StateManager.get();
  if (!state?.userTeam) return;

  const team      = state.userTeam;
  const payroll   = team.finances?.payroll    || 0;
  const cap       = Finance.seasonTarget(team.finances) || 22000;   // §78: the owner's payroll target (this season's)
  const capPct    = Math.min(100, Math.round((payroll / cap) * 100));
  const capColor  = capPct > 90 ? 'pf-red' : capPct > 75 ? '' : 'pf-green';

  const ropt       = _calcRopt(state);
  const hColor     = ropt.hitterScore  >= 90 ? '#22C55E' : ropt.hitterScore  >= 60 ? '#4A9EE0' : 'var(--danger)';
  const pColor     = ropt.pitcherScore >= 90 ? '#22C55E' : ropt.pitcherScore >= 60 ? '#4A9EE0' : 'var(--danger)';
  const ovrColor   = ropt.teamOvr >= 75 ? '#22C55E' : ropt.teamOvr >= 65 ? '#4A9EE0' : 'var(--muted)';

  container.innerHTML = `
    <div class="section-pad team-top" style="padding-bottom:0;">
      <div class="roster-title-row">
        <div class="section-title">Team</div>
        <div class="roster-ratings-pair">
          <div class="roster-rating-card">
            <div class="rrc-label">Payroll</div>
            <div class="rrc-value" style="font-size:15px;margin-top:2px;">${formatMoney(payroll)}</div>
            <div class="rrc-sub">${formatMoney(cap)} target</div>
          </div>
          <button type="button" class="roster-rating-card" id="team-ovr-card" aria-label="Team OVR over time">
            <div class="rrc-label">Team OVR</div>
            <div class="rrc-value" style="font-size:22px;color:${ovrColor};">${ropt.teamOvr}</div>
          </button>
        </div>
      </div>
      <!-- Ropt bars — hitters and pitchers separately -->
      <div class="ropt-row">
        <span class="ropt-label">Hitters</span>
        <div class="ropt-bar-wrap">
          <div class="ropt-bar-fill" style="width:${ropt.hitterScore}%;background:${hColor};"></div>
        </div>
        <span class="ropt-val" style="color:${hColor};">${ropt.hitterScore}%</span>
        <button class="ropt-hint-btn" id="ropt-hint-hitters" title="What would improve the lineup?">?</button>
      </div>
      <div class="ropt-row" style="margin-top:4px;">
        <span class="ropt-label">Pitchers</span>
        <div class="ropt-bar-wrap">
          <div class="ropt-bar-fill" style="width:${ropt.pitcherScore}%;background:${pColor};"></div>
        </div>
        <span class="ropt-val" style="color:${pColor};">${ropt.pitcherScore}%</span>
        <button class="ropt-hint-btn" id="ropt-hint-pitchers" title="What would improve the staff?">?</button>
      </div>

      <!-- Internal tabs -->
      <div class="team-subtabs">
        <button class="team-subtab ${_activeTab === 'players' ? 'active' : ''}" id="tsubtab-players">Players</button>
        <button class="team-subtab ${_activeTab === 'staff'   ? 'active' : ''}" id="tsubtab-staff">Staff</button>
        <button class="team-subtab ${_activeTab === 'finances' ? 'active' : ''}" id="tsubtab-finances">Finances</button>
      </div>
    </div>

    <div id="team-tab-body">
      ${_activeTab === 'players' ? _renderPlayers(state) : _activeTab === 'finances' ? _renderFinances(state) : _renderStaff(state)}
    </div>
  `;

  _attachListeners(state);
}

// ─────────────────────────────────────────────────────────────
// PLAYERS TAB
// ─────────────────────────────────────────────────────────────

/**
 * r153 The Players tab, ESPN-fantasy style: one table per side, the slot on
 * the left, the name and MOVE frozen, this season's line scrolling (last
 * season's, marked, before there is one), Impact and the rating on the right.
 *   Hitters:  C 1B 2B 3B SS OF OF OF DH (lineupSlots — the source of truth),
 *             the bench, players reporting (Pending), open roster spots, the IL.
 *   Pitchers: the rotation (SP) and the bullpen (RP), each best-rated first —
 *             who starts next is marked, a reliever's role is on the player
 *             card (r154) — the pitcher bench, players reporting, open roster
 *             spots, the IL.
 * Everyone who reports lands on the bench; an open lineup slot, rotation turn
 * or bullpen spot waits for the GM until the roster deadline (RosterEngine).
 */
const HIT_COLS = [['hab', 'H/AB'], ['r', 'R'], ['hr', 'HR'], ['rbi', 'RBI'], ['bb', 'BB'], ['sb', 'SB'], ['avg', 'AVG'], ['ops', 'OPS']];
const PIT_COLS = [['ip', 'IP'], ['w', 'W'], ['l', 'L'], ['sv', 'SV'], ['era', 'ERA'], ['whip', 'WHIP'], ['k', 'K'], ['bb', 'BB']];

/**
 * r242 §122.121 the game the Players tab shows: the next game (lineupSlots), one set ahead (its own lineup or
 * the one carried to it), or the game under way (the lineup it took at first pitch, locked).
 */
function _dayCtx(state) {
  const games = lineupGames(state, LINEUP_PLAN.days);
  const live = (state.schedule || []).find(g => g.liveLineups && !g._committed && g.lineupTaken);
  const pick = (Number.isFinite(_dayAt) && [live, ...games].find(g => g?.gameTime === _dayAt)) || null;
  if (!pick) _dayAt = null;
  const game = pick || games[0] || null;
  if (game && game === live) return { game, games, live, locked: true, next: false, slots: game.lineupTaken };
  const next = !game || game === games[0];
  return { game, games, live, locked: false, next, slots: next ? (state.userTeam.lineupSlots || []) : (lineupFor(state, game) || []) };
}

/** r247 §122.126 the lineup in its order, the three OF slots sorted by OVR (highest first, an open one last). */
function _ofByOvr(slots, players) {
  const rows = slots.map((sl, i) => ({ sl, i }));
  const of = rows.filter(r => r.sl.slot === 'OF');
  const ovr = (r) => (r.sl.playerId ? (players[r.sl.playerId]?.ovr ?? -1) : -2);
  const sorted = [...of].sort((a, b) => ovr(b) - ovr(a) || a.i - b.i);
  let k = 0;
  return rows.map(r => (r.sl.slot === 'OF' ? sorted[k++] : r));
}

/** MOVE for a hitter on the chosen day (a pitcher: the staff, as ever). */
function _optsFor(state, playerId) {
  const g = _dayAt != null ? (state.schedule || []).find(x => x.gameTime === _dayAt) : null;
  return g ? moveOptionsFor(state, playerId, g) : moveOptions(state, playerId);
}

/** A hitter who can't play in a game set ahead (still here today): said on the row. */
function _outThatDay(state, p, day) {
  if (day.next || day.locked || !day.game || availableFor(state, p, day.game)) return null;
  return tradedAway(state, p.id) ? null : 'out that day';
}

/** The probable starter for each game ahead: the rotation in turn (the pitching coach's call, not the GM's). */
function _probables(state, games) {
  const rot = state.userTeam.rotation || {}, order = rot.order || [];
  if (!order.length) return new Map();
  return new Map(games.map((g, k) => [g.gameTime, state.players[order[((rot.currentIndex || 0) + k) % order.length]]]));
}

function _dayStrip(state, day) {
  if (!day.game) return '';
  const chips = [...(day.live ? [day.live] : []), ...day.games];
  const sp = _probables(state, day.games);
  const opp = (g) => (state.leagueTeams || []).find(t => t.id === g.opponentId)?.abbr || g.opponent || '';
  const chip = (g) => {
    const locked = g === day.live;
    const own = !locked && hasOwnLineup(state, g);
    const slots = locked ? g.lineupTaken : g === day.games[0] ? state.userTeam.lineupSlots : lineupFor(state, g);
    const open = !locked && (slots || []).some(sl => !sl.playerId);
    const on = g === day.game;
    const starter = locked ? null : sp.get(g.gameTime);
    return `<button type="button" class="ds-chip${on ? ' on' : ''}${locked ? ' locked' : ''}" data-day="${g.gameTime}">
      <span class="ds-day">${_escape(When.relDay(g.gameTime, clockNow()))}${own ? '<span class="ds-own" title="Set for this game">•</span>' : ''}${open ? '<span class="ds-open" title="An open spot">●</span>' : ''}</span>
      <span class="ds-game">${g.isHome ? 'vs' : '@'} ${_escape(opp(g))} · ${_escape(When.clockText(g.gameTime))}</span>
      <span class="ds-sp">${locked ? 'Under way' : starter ? `SP ${_escape(starter.name)}` : '&nbsp;'}</span>
    </button>`;
  };
  const g = day.game;
  // r245 §122.124 no explanation under the strip: only "Same as the day before", on a game set on its own
  const same = !day.locked && !day.next && hasOwnLineup(state, g)
    ? '<div class="ds-note"><button type="button" class="ds-same" id="ds-same">Same as the day before</button></div>' : '';
  return `<div class="ds-wrap">
      <div class="ds-strip">${chips.map(chip).join('')}</div>
      ${same}
    </div>`;
}

function _renderPlayers(state) {
  const team      = state.userTeam;
  const rosterIds = team.rosterIds || [];
  const players   = state.players || {};
  const impScores = state.impScores || {};
  // r242 §122.121 the day strip: the hitters as they stand for the chosen game
  const day       = _dayCtx(state);
  const slots     = day.slots;
  const isP       = (p) => ['SP', 'RP'].includes(p?.pos);
  const ours      = rosterIds.map(id => players[id]).filter(Boolean);
  // r351 §122.252 the stats season: the GM's pick while it's still a choice, else the calendar's (League's rule)
  const srcs = statSources(state);
  if (_statYear && !validSource(state, _statYear)) _statYear = null;
  _src = _statYear || srcs.auto;

  const needs     = getRosterNeeds(state, 'user');
  const coming    = _comingPlayers(state);
  const needRows  = (side) => needs.needs.map((n, i) => ({ ...n, index: i })).filter(n => n.side === side);

  // Hitters
  const seated    = new Set(slots.map(s => s.playerId).filter(Boolean));
  const hitBench  = ours.filter(p => !isP(p) && p.group === PLAYER_GROUP.BENCH_HITTERS && !seated.has(p.id)).sort((a, b) => b.ovr - a.ovr);
  const hitIL     = ours.filter(p => !isP(p) && p.group === PLAYER_GROUP.IL);
  const hitMove = (p) => !day.locked && _optsFor(state, p.id).length > 0;
  const hitRows = [
    // r247 §122.126 the outfielders shown best first (OVR; an open one last). Display only: lineupSlots keeps its
    // C/1B/2B/3B/SS/OF/OF/OF/DH order, and each row keeps its own slot index.
    ..._ofByOvr(slots, players).map(({ sl, i }) => {
      const p = sl.playerId ? players[sl.playerId] : null;
      return p ? _row(state, p, sl.slot, impScores[p.id], { oop: !!(sl.emergency || sl.oop), movable: hitMove(p), out: _outThatDay(state, p, day) })
               : _emptyRow(sl.slot, { slotIdx: i, locked: day.locked });
    }),
    ...hitBench.map((p, i) => _row(state, p, 'Bench', impScores[p.id], { first: i === 0, movable: hitMove(p), out: _outThatDay(state, p, day) })),
    ...coming.filter(c => !isP(c.p)).map((c, i) => _row(state, c.p, 'Bench', impScores[c.p.id], { first: !hitBench.length && i === 0, coming: c })),
    ...needRows('hitter').map((n, i) => _needRow(n, needs, { first: !hitBench.length && !coming.some(c => !isP(c.p)) && i === 0 })),
    ...hitIL.map((p, i) => _row(state, p, 'IL', impScores[p.id], { first: i === 0, il: true })),
  ];

  // Pitchers
  const rot       = team.rotation || {};
  const order     = (rot.order || []).map(id => players[id]).filter(p => p && p.group === PLAYER_GROUP.STARTING_PITCHERS);
  const byOvr     = (a, b) => b.ovr - a.ovr;
  const rotation  = ours.filter(p => p.group === PLAYER_GROUP.STARTING_PITCHERS).sort(byOvr);
  const nextSPId  = order.length ? order[(rot.currentIndex || 0) % order.length].id : null;
  const pen       = ours.filter(p => p.group === PLAYER_GROUP.BULLPEN).sort(byOvr);
  const pBench    = ours.filter(p => p.group === PLAYER_GROUP.PITCHER_BENCH).sort((a, b) => b.ovr - a.ovr);   // r208 by OVR, like the hitters' bench
  const pitIL     = ours.filter(p => isP(p) && p.group === PLAYER_GROUP.IL);
  const comingP   = coming.filter(c => isP(c.p));
  const pitRows = [
    ...rotation.map(p => _row(state, p, 'SP', impScores[p.id], { next: p.id === nextSPId })),
    ...Array.from({ length: Math.max(0, ROSTER_LIMITS.STARTING_PITCHERS - rotation.length) }, () => _emptyRow('SP', { turn: true })),
    ...pen.map((p, i) => _row(state, p, 'RP', impScores[p.id], { first: i === 0 })),
    ...Array.from({ length: Math.max(0, ROSTER_LIMITS.BULLPEN - pen.length) }, (_, i) => _emptyRow('RP', { pen: true, first: !pen.length && i === 0 })),
    ...pBench.map((p, i) => _row(state, p, 'Bench', impScores[p.id], { first: i === 0 })),
    ...comingP.map((c, i) => _row(state, c.p, 'Bench', impScores[c.p.id], { first: !pBench.length && i === 0, coming: c })),
    ...needRows('pitcher').map((n, i) => _needRow(n, needs, { first: !pBench.length && !comingP.length && i === 0 })),
    ...pitIL.map((p, i) => _row(state, p, 'IL', impScores[p.id], { first: i === 0, il: true })),
  ];

  const vacancyBanner = needs.short > 0 ? `
    <div class="vacancy-banner">
      <span><b>${needs.short} open roster spot${needs.short > 1 ? 's' : ''}</b> — tap Add to see the free agents who fit.</span>
      ${needs.deadlineAt ? `<span class="vacancy-deadline">Due ${_clockText(needs.deadlineAt)} or ${_escape(team.coachingStaff?.manager?.name || 'the manager')} signs someone</span>` : ''}
    </div>` : '';

  return `
    <div class="tr-players">
      ${vacancyBanner}
      ${_dayStrip(state, day)}
      ${_table('Hitters', HIT_COLS, hitRows, _yearSelect(srcs, 'Hitters'))}
      ${_table('Pitchers', PIT_COLS, pitRows, _yearSelect(srcs, 'Pitchers'))}
    </div>`;
}

function _table(title, cols, rows, season) {
  return `
    <div class="tr-block">
      <div class="tr-title"><span>${title}</span>${season || ''}</div>
      <div class="tr-scroll">
        <div class="tr-head">
          <div class="tr-fz"><div class="tr-slot">Slot</div><div class="tr-name">Player</div><div class="tr-wearc"></div><div class="tr-ovr">OVR</div><div class="tr-act">Action</div></div>
          ${cols.map(([k, l]) => `<div class="tr-td tr-c-${k}">${l}</div>`).join('')}
          <div class="tr-td tr-c-imp">IMP</div>
        </div>
        ${rows.join('')}
      </div>
    </div>`;
}

/**
 * Players on their way to us (§65): signed, claimed or traded (reporting the
 * next day), and the players coming back in a trade that goes through after
 * tonight's final out. They report to the bench.
 */
function _comingPlayers(state) {
  const out = [];
  for (const t of state.transactions || []) {
    if (t.status !== 'pending') continue;
    if (t.kind === 'arrival' && t.teamId === 'user') {
      const p = state.players[t.playerId];
      if (p) out.push({ p, sub: `Reports ${_whenText(t.effectiveAt)}` });
    } else if (t.kind === 'trade' && (t.teamId || 'user') === 'user') {
      for (const id of t.offer?.incomingIds || []) if (state.players[id]) out.push({ p: state.players[id], sub: 'Joins after the game' });
    }
  }
  return out;
}

/** r351 §122.252 the stats season's picker, on each table's title (both on the same choice); this spring's in green. */
function _yearSelect(srcs, title) {
  return `<select class="tr-year-sel${_src === 'spring' ? ' tr-year-spring' : ''}" aria-label="${title} stats season">`
    + srcs.options.map(o => `<option value="${o.key}"${_src === o.key ? ' selected' : ''}>${_escape(o.label)}</option>`).join('')
    + '</select>';
}
const _f3 = (x) => x.toFixed(3).replace(/^0(?=\.)/, '');
function _statVal(p, s, key) {
  const pitcher = ['SP', 'RP'].includes(p.pos);
  const outs = s.outs || Math.round((s.ip || 0) * 3);
  const ip = outs / 3;
  if (pitcher) {
    if (key === 'ip')   return outs ? `${Math.floor(outs / 3)}.${outs % 3}` : '--';
    if (key === 'era')  return ip > 0 ? ((s.er || 0) * 9 / ip).toFixed(2) : '--';
    if (key === 'whip') return ip > 0 ? (((s.h_allowed || 0) + (s.bb || 0)) / ip).toFixed(2) : '--';
    if (!outs) return '--';
    return String(s[key] || (key === 'w' ? s.wins || 0 : 0));
  }
  const ab = s.ab || 0;
  if (key === 'hab') return ab ? `${s.h || 0}/${ab}` : '--/--';
  if (!ab) return '--';
  if (key === 'avg') return _f3((s.h || 0) / ab);
  if (key === 'ops') return formatOPS(s);
  return String(s[key] || 0);
}

function _statCells(p, imp) {
  const cols = ['SP', 'RP'].includes(p.pos) ? PIT_COLS : HIT_COLS;
  // r351 §122.252 the chosen season's line and IMP (this season's IMP from the running scores, any other from its line)
  const s = statsFor(p, _src);
  const v = _src === 'season' ? (imp?.impS ?? impOfStats(p, s)) : impOfStats(p, s);
  const impHtml = v == null ? '<span class="tr-imp">--</span>'
    : `<span class="tr-imp ${v >= 1 ? 'tr-imp-pos' : v <= -1 ? 'tr-imp-neg' : ''}">${v > 0 ? '+' : ''}${v.toFixed(1)}</span>`;
  return cols.map(([k]) => `<div class="tr-td tr-c-${k}">${_statVal(p, s, k)}</div>`).join('')
    + `<div class="tr-td tr-c-imp">${impHtml}</div>`;
}

/**
 * r160 §122.32 wear (r161 §122.33 pitchers too: the arm's workload). r174 a small bar only, in the
 * frozen part of the row between the name and OVR: full and green when fresh, shrinking toward the
 * left and changing color as the wear builds. The word is on the player card (its Wear section);
 * here it's the bar's label for screen readers and the long-press tip.
 */
function _wearCell(p) {
  if (p.group === PLAYER_GROUP.IL) return '';
  // r259 §122.138 one bar: a reliever's reads today's arm too (pitched yesterday: Tired; needs a day: Worn down),
  // no badge beside it. Why is on the player card.
  const w = wearToday(p, Date.now());   // r260 the player's, wherever he sits
  const word = w.level === 'worn' && !w.today ? 'Worn' : w.word;
  const tip = `${w.pitcher ? 'Workload' : 'Wear'}: ${word}${!w.pitcher && w.straight ? ` (${w.straight} straight start${w.straight === 1 ? '' : 's'})` : ''}`;
  return `<span class="tr-wear tr-wear-${w.level}" title="${tip}" role="img" aria-label="${tip}">`
    + `<span class="tr-wear-bar"><i style="width:${Math.max(8, Math.round(w.left * 100))}%"></i></span></span>`;
}

const _blankCells = (cols) => cols.map(([k]) => `<div class="tr-td tr-c-${k}"></div>`).join('') + '<div class="tr-td tr-c-imp"></div>';

/** One of our players: slot, name (with marks and tags), MOVE, the line. */
function _row(state, p, slot, imp, { first = false, il = false, coming = null, oop = false, next = false, movable = null, out = null } = {}) {
  const traded = !coming && tradedAway(state, p.id);
  const canMove = !coming && !il && (movable ?? moveOptions(state, p.id).length > 0);
  const pitcher = ['SP', 'RP'].includes(p.pos);
  const pos = pitcher ? `${posLabel(p)} · ${p.hand === 'L' ? 'L' : 'R'}` : posLabel(p);   // r167 SP/RP
  // The sub-line: position (and hand), then what matters about the row today.
  // A row with a status (reporting, traded, on the IL) shows that alone, so it fits.
  const subBits = [];
  // r237 §122.116 out of position (a hitter) or out of role (a pitcher): a red slot and a "!" to tap, not words in the
  // name column.
  let off = null;
  if (!coming && !traded && !il) {
    if (pitcher) {
      const roles = pitchRoles(p);
      const inRot = (state.userTeam.rotation?.order || []).includes(p.id);
      if (inRot && !roles.includes('SP')) off = `${_escape(p.name)} is out of role in the rotation (a reliever).`;
      else if (p.group === PLAYER_GROUP.BULLPEN && !roles.includes('RP')) off = `${_escape(p.name)} is out of role in the bullpen (a starter).`;
    } else if (oop) off = `${_escape(p.name)} is out of position at ${_escape(slot)} (plays ${_escape(posLabel(p))}).`;
  }
  if (coming) subBits.push(`<span class="tr-pend">Pending</span>`, _escape(coming.sub.replace(/^Reports /, '')));
  else if (traded) subBits.push('<span class="tr-hurt">Traded</span>', 'leaves tonight');
  else if (il) subBits.push(`<span class="tr-hurt">${_escape(_ilText(p))}</span>`);
  else {
    // r339 §122.240 the position, then a status mark to tap (it must never be the part cut off), then the age, then the rest
    subBits.push(pos);
    const stat = statusOf(state, p);   // r252 §122.131 a status is a short red mark to tap ("1 game", "3 days", "IL")
    if (stat) subBits.push(_statBadge(stat.short, `${p.name}: ${stat.full}`, stat.tone));
    if (out) subBits.push(_statBadge('Out', `${p.name} can't play that day.`));   // r242 can't play that day
    subBits.push(formatAge(p.dob, baseballYear(state)));
    // r164 §122.35 working toward a new position: its regular-season starts so far
    // r167 §122.35 a pitcher working toward a designation, or out of role where he is
    if (pitcher) {
      const roles = pitchRoles(p), s = p.positions || {};
      if (!roles.includes('RP') && (s.relief || 0) > 0) subBits.push(`<span class="tr-learn">RP ${s.relief}/${POSITION_RULES.pitch.gainRelief}</span>`);
      if (!roles.includes('SP') && (s.starts || 0) > 0) subBits.push(`<span class="tr-learn">SP ${s.starts}/${POSITION_RULES.pitch.gainStarts}</span>`);
    }
    if (!pitcher) for (const [x, n] of Object.entries(p.positions?.starts || {})) {
      if (x !== 'DH' && n > 0 && !eligibleAt(p).includes(x)) subBits.push(`<span class="tr-learn">${x} ${n}/10</span>`);
    }
    // (r343 §122.244 the next starter: "PP" beside the name, not "Next" in the grey line)
    const cn = _contractNote(p);
    if (cn) subBits.push(cn.replace(/^ · /, ''));
  }
  return `
    <div class="tr-row${first ? ' tr-first' : ''}${coming ? ' tr-coming' : ''}" data-player="${p.id}">
      <div class="tr-fz">
        <div class="tr-slot${off ? ' tr-oop' : ''}">${slot}${off ? `<button type="button" class="tr-oop-mark" data-oop="${off}" aria-label="Out of position">!</button>` : ''}</div>
        <div class="tr-name">
          <div class="tr-name-line">${_escape(p.name)}${next ? ppMark() : ''}</div>
          <div class="tr-sub">${subBits.join(' · ')}</div>
        </div>
        <div class="tr-wearc">${_wearCell(p)}</div>
        <div class="tr-ovr"><span class="rating-num ${_ovrColor(p.ovr)}">${formatOVR(p.ovr)}</span></div>
        <div class="tr-act"><button class="tr-move" data-move="${p.id}"${canMove ? '' : ' disabled'}>MOVE</button></div>
      </div>
      ${_statCells(p, imp)}
    </div>`;
}

/** An open lineup slot, rotation turn or bullpen spot: tap to fill it from the bench. */
function _emptyRow(slot, { slotIdx = null, turn = false, pen = false, first = false, locked = false } = {}) {
  const cols = turn || pen ? PIT_COLS : HIT_COLS;
  const attr = locked ? '' : slotIdx != null ? `data-fill-slot="${slotIdx}"` : turn ? 'data-fill-turn="1"' : 'data-fill-pen="1"';
  return `
    <div class="tr-row${locked ? ' tr-empty-locked' : ' tr-empty'}${first ? ' tr-first' : ''}" ${attr}>
      <div class="tr-fz">
        <div class="tr-slot">${slot}</div>
        <div class="tr-name"><div class="tr-name-line tr-muted">Empty</div><div class="tr-sub">${locked ? 'Locked' : 'Tap to fill'}</div></div>
        <div class="tr-wearc"></div>
        <div class="tr-ovr"></div>
        <div class="tr-act"></div>
      </div>
      ${_blankCells(cols)}
    </div>`;
}

/** §65 / §122.4 an open roster spot: Add opens League → Players with everyone who fits. */
function _needRow(n, needs, { first = false } = {}) {
  const what = n.side === 'pitcher' ? (n.pos === 'SP' ? 'Find a starter' : 'Find a reliever') : (n.pos ? `Find a ${n.pos}` : 'Find a bat');
  const due = '';   // (the deadline is in the banner above)
  return `
    <div class="tr-row tr-need${first ? ' tr-first' : ''}" data-need="${n.index}">
      <div class="tr-fz">
        <div class="tr-slot">${n.pos || (n.side === 'pitcher' ? 'P' : 'H')}</div>
        <div class="tr-name"><div class="tr-name-line">Open spot</div><div class="tr-sub">${what}${due}</div></div>
        <div class="tr-wearc"></div>
        <div class="tr-ovr"></div>
        <div class="tr-act"><button class="tr-move tr-add" data-need-add="${n.index}">ADD</button></div>
      </div>
      ${_blankCells(n.side === 'pitcher' ? PIT_COLS : HIT_COLS)}
    </div>`;
}

/** On the IL: when they can come back (what it is is on the player card). */
function _ilText(p) {
  const inj = p.injury;
  return p._pendingILReturn ? 'Cleared'
    : inj?.severity === 'season' ? 'Out for the season'
    : Number.isFinite(inj?.eligibleAt) ? (inj.eligibleAt <= Date.now() ? 'Eligible now' : `Elig. ${_dayText(inj.eligibleAt)}`)
    : 'Timeline TBD';
}

/** Not available today, in a word (day-to-day, being evaluated, rest, suspended…). */
/** r252 §122.131 a status mark on a row. r269 §122.148 a plain mark: tapping the row opens the card, which says what it means. */
function _statBadge(short, full, tone = 'bad') {
  return `<span class="tr-stat tr-stat-${tone}" title="${_escape(full)}">${_escape(short)}</span>`;
}

function _clockText(ms) {
  return When.dateTimeShort(ms, Date.now());   // r345 §122.246 the time today, else "3/16 7:05 PM" (never a weekday)
}
/** r149 relative; r345 §122.246 a day past tomorrow by its date: "tomorrow", "3/16", "in 3 weeks". */
function _dayText(ms) {
  return When.untilDay(ms, Date.now(), { ui: true });
}
/** Between seasons (§70): flag a player whose deal is up — a decision is due. */
function _contractNote(player) {
  const st = StateManager.get();
  if (player.teamId !== 'user') return '';
  if (player.pendingContract) return ' · <span class="contract-note">extended</span>';
  if (player._willWalk) return ` · <span class="contract-note">${contractIsUp(player, st?.seasonNum || 1) ? 'leaving after season' : 'leaving when the deal ends'}</span>`;   // (r201)
  if (!st?.offseason || !contractIsUp(player, st.seasonNum)) return '';
  return ' · <span class="contract-note">contract up</span>';
}

function _whenText(ms) {
  return When.untilDay(ms, Date.now(), { ui: true });   // r149; r345 "tomorrow", "3/16", "in 3 weeks"
}

// ─────────────────────────────────────────────────────────────
// STAFF TAB
// ─────────────────────────────────────────────────────────────

function _renderStaff(state) {
  const staff  = state.userTeam?.coachingStaff || {};
  const season = state.seasonNum || 1;

  const entries = [
    { key: 'manager',      label: 'Manager',        role: 'Field Staff',  data: staff.manager       },
    { key: 'pitchingCoach',label: 'Pitching Coach',  role: 'Field Staff',  data: staff.pitchingCoach },
    { key: 'hittingCoach', label: 'Hitting Coach',   role: 'Field Staff',  data: staff.hittingCoach  },
    { key: 'benchCoach',   label: 'Bench Coach',     role: 'Field Staff',  data: staff.benchCoach    },
    { key: 'scoutingDirector', label: 'Scouting Director', role: 'Front Office', data: staff.scoutingDirector },
  ].filter(e => e.data);

  if (entries.length === 0) {
    return '<div style="padding:20px;text-align:center;color:var(--muted);">No staff data</div>';
  }

  const cards = entries.map(({ key, label, role, data }) => {
    const yearsLeft   = (data.contractExpiry || season) - season;
    const contractTag = yearsLeft <= 0
      ? '<span style="font-size:10px;font-weight:700;color:var(--danger);background:var(--chip-red-bg);padding:2px 6px;border-radius:4px;">Final Year</span>'
      : yearsLeft === 1
      ? '<span style="font-size:10px;color:var(--muted);background:var(--surface2);padding:2px 6px;border-radius:4px;">1 yr left</span>'
      : `<span style="font-size:10px;color:var(--muted);background:var(--surface2);padding:2px 6px;border-radius:4px;">${yearsLeft} yrs left</span>`;


    if (data.vacant) {
      return `
      <div class="staff-card">
        <div class="staff-card-left">
          <div class="staff-card-name">Vacant</div>
          <div class="staff-card-role">${label}${data.prev ? ` · ${_escape(nameOf(state, data.prevId) || data.prev)} is gone` : ''}</div>
        </div>
        <div class="staff-card-meta"><span style="font-size:10px;font-weight:700;color:var(--danger);background:var(--chip-red-bg);padding:2px 6px;border-radius:4px;">Hiring</span></div>
      </div>`;
    }
    // r145 the card: name, job, salary, contract. Rating, specialty and the rest open in a sheet (tap).
    return `
      <button class="staff-card staff-card-tap" data-staff="${key}" aria-label="${_escape(data.name || label)}, ${label}">
        <div class="staff-card-left">
          <div class="staff-card-name">${_escape(data.name || label)}</div>
          <div class="staff-card-role">${label}</div>
        </div>
        <div class="staff-card-meta">
          <span class="staff-salary">${formatSalary(data.salary || 0)}/yr</span>
          ${contractTag}
        </div>
      </button>
    `;
  }).join('');

  // r284 §122.163 the owner (tap to rename)
  const u = state.userTeam || {};
  const wt = winTargetInfo(state);   // r446 §122.346 the target, always in sight
  const owner = u.ownerName ? `
      <button class="staff-card staff-card-tap" data-staff="owner" aria-label="${_escape(u.ownerName)}, Owner">
        <div class="staff-card-left">
          <div class="staff-card-name">${_escape(u.ownerName)}</div>
          <div class="staff-card-role">Owner · ${_escape(ownerMoodWord(u.ownerTrust))}</div>
        </div>
        ${wt ? `<div class="staff-card-meta"><span class="staff-salary">${wt.hot ? 'Hot seat: ' : 'Expects '}${wt.target} wins</span><span class="owner-target-sub${wt.tone ? ` t-${wt.tone}` : ''}">${_escape(wt.line)}</span></div>` : ''}
      </button>` : '';
  // r336 §122.237 the other offices' people: no salary or contract (club employees); tap for the relationship and to rename
  // (r341 §122.242 the relationship word is in the sheet only, not on the card)
  const office = SUPPORT_STAFF.map(o => {
    const p = supportPerson(state, o.key);
    if (!p) return '';
    return `
      <button class="staff-card staff-card-tap" data-staff="support:${o.key}" aria-label="${_escape(p.name)}, ${o.role}">
        <div class="staff-card-left">
          <div class="staff-card-name">${_escape(p.name)}</div>
          <div class="staff-card-role">${o.role}</div>
        </div>
      </button>`;   // (r341 §122.242 the relationship only in the sheet, on a tap)
  }).join('');
  return `<div style="padding:8px 16px 16px;">${owner}${cards}${office}</div>`;   // (r446 §122.346 the owner first)
}

/** The relationship, in a word (the staff sheet's). */
const _relWord = (rel) => rel >= 70 ? 'Strong' : rel >= 55 ? 'Good' : rel > 30 ? 'Neutral' : 'Strained';

/** r336 §122.237 an office's person: their job, how long they've been here, the relationship — and Rename. */
function _openSupportSheet(state, key) {
  const o = SUPPORT_STAFF.find(x => x.key === key), p = supportPerson(state, key);
  if (!o || !p) return;
  const rec = state.people?.[p.id];
  const row = (label, value, sub = '') => `
    <div class="staff-sheet-row"><div class="staff-sheet-label">${label}</div>
      <div class="staff-sheet-value">${value}${sub ? `<div class="staff-sheet-sub">${sub}</div>` : ''}</div></div>`;
  const JOB = { groundskeeper: 'The field: the surface, the tarp, and the report before every home game',
                travel: 'The road: flights, hotels, buses, and the report each game day away',
                physician: 'Injuries, the rehab, and how worn down the players are',
                ticketOffice: 'Tickets: the crowds, renewals, and the promotions' };
  const rows = [
    row('Job', _escape(JOB[key] || o.role)),
    rec?.since ? row('With the club', `Since ${seasonName(rec.since)}`) : '',
    row('Pay', 'On the club\'s staff', 'Not on the payroll or a contract'),
    row('Relationship with you', _relWord(supportRelationship(state, key))),
  ].join('');
  const rename = p.id ? `<div class="staff-sheet-acts"><button type="button" class="staff-rename-btn" id="staff-rename">Rename</button></div>` : '';
  _showSwapSheet(_escape(p.name), o.role, `<div class="staff-sheet">${rows}</div>${rename}`, (ov) => {
    ov.querySelector('#staff-rename')?.addEventListener('click', () => { ov.remove(); _openRename(StateManager.get(), p.id, o.role); });
  });
}

// ─────────────────────────────────────────────────────────────
// FINANCES (§78) — Club Funds, the owner, the season's books
// ─────────────────────────────────────────────────────────────

/** §112.4 the winter's front-office decisions, as they stand: prices, the campaign, the facilities. */
function _ballparkExtras(state) {
  const u = state.userTeam || {}, fin = u.finances || {};
  const bits = [];
  const tp = fin.ticketPrice || 1;
  if (Math.abs(tp - 1) >= 0.005) bits.push(`Ticket prices ${Math.round(Math.abs(tp - 1) * 100)}% ${tp > 1 ? 'above' : 'below'} where they started`);
  if (fin.campaign?.season >= (state.seasonNum || 1)) bits.push(`season-ticket campaign: about ${Math.round(fin.campaign.fill * (fin.market?.capacity || 0)).toLocaleString()} more fans a game${fin.campaign.season > (state.seasonNum || 1) ? ' next season' : ''}`);
  const f = u.facilities || {};
  if (f.concourse) bits.push(`concourse upgrades ${f.concourse} of 3`);
  if (f.training) bits.push(`training center ${f.training} of 3`);
  // r170 the field's drainage (a job under way counts once it's done)
  const dNow = drainageAt(state, Date.now()), dAll = drainageLevel(state);
  if (dAll) bits.push(dAll > dNow ? `field drainage ${dAll} of 3 being put in` : `field drainage ${dNow} of 3`);
  return bits.length ? `<div class="fin-sub">${_escape(bits.join(' · ').replace(/^./, c => c.toUpperCase()))}.</div>` : '';
}

const _OWNER_STAGE_TEXT = {
  content:   ['Content',        'Ownership is happy with the books.'],
  watching:  ['Watching',       'Ownership has noticed the spending. Winning helps.'],
  concerned: ['Concerned',      "No new salary until the books improve."],
  cuts:      ['Ordering cuts',  'Ownership wants payroll down.'],
};

function _renderFinances(state) {
  const u = state.userTeam, fin = u.finances || {};
  const m = (k) => (k < 0 ? `−${formatMoney(-k)}` : formatMoney(k));
  const funds = fin.funds || 0;
  const projected = Finance.projection(state, 'user');
  const payroll = Finance.payrollOf(state, 'user');
  const target = Finance.seasonTarget(fin);
  const room = Math.max(0, Math.round(Finance.payrollRoom(state)));
  const stage = fin.owner?.stage || 'content';
  const [stageName, stageText] = _OWNER_STAGE_TEXT[stage] || _OWNER_STAGE_TEXT.content;
  const order = fin.owner?.order;
  const cal = fin.cal;
  const nextPay = cal && cal.paid < cal.paydays.length ? cal.paydays[cal.paid] : null;
  const inSeason = cal && cal.seasonNum === (state.seasonNum || 1);
  const pct = Math.min(100, Math.round(payroll / Math.max(1, target) * 100));
  // Red only past what ownership tolerates; over the target but tolerated is amber.
  const tolerated = target * (1 + Finance.tolerance(state));
  const barCls = payroll > tolerated && payroll > target ? 'fin-bar-over' : payroll > target || pct > 90 ? 'fin-bar-near' : 'fin-bar-ok';

  const lines = (obj, labels) => Object.entries(obj || {}).filter(([, v]) => v)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `<div class="fin-line"><span>${_escape(labels[k] || k)}</span><span>${formatMoney(v)}</span></div>`).join('')
    || '<div class="fin-line fin-muted"><span>Nothing yet this season</span><span></span></div>';
  const inc = Object.values(fin.season?.income || {}).reduce((a, b) => a + b, 0);
  const out = Object.values(fin.season?.spend || {}).reduce((a, b) => a + b, 0);

  const homeGames = (state.schedule || []).filter(g => g.isHome && !g.isSpring && g.attendance);
  const avgAtt = homeGames.length ? Math.round(homeGames.reduce((a, g) => a + g.attendance, 0) / homeGames.length) : null;
  const sellouts = homeGames.filter(g => g.sellout).length;

  const recent = [...(fin.ledger || [])].slice(-10).reverse().map(e => `
    <div class="fin-line">
      <span>${_escape(liveText(state, e.label))}<span class="fin-when">${When.agoDay(e.at, Date.now())}</span></span>
      <span class="${e.k < 0 ? 'fin-neg' : 'fin-pos'}">${e.k < 0 ? '−' : '+'}${formatMoney(Math.abs(e.k))}</span>
    </div>`).join('');

  const history = (fin.history || []).slice().reverse().map(h => `
    <div class="fin-line"><span>${seasonName(h.seasonNum)}${h.covered ? ' · owner covered ' + formatMoney(h.covered) : ''}</span>
      <span class="${h.net < 0 ? 'fin-neg' : 'fin-pos'}">${h.net < 0 ? '−' : '+'}${formatMoney(Math.abs(h.net))}</span></div>`).join('');

  return `
    <div class="fin-wrap">
      <div class="fin-card fin-hero">
        <div class="fin-label">Club funds</div>
        <div class="fin-big ${funds < 0 ? 'fin-neg' : ''}">${m(funds)}</div>
        ${inSeason ? `<div class="fin-sub">Projected at season's end: <b class="${projected < 0 ? 'fin-neg' : ''}">${m(projected)}</b></div>` : ''}
        ${nextPay ? `<div class="fin-sub">Next payday: ${When.untilDay(nextPay, Date.now(), { ui: true })}</div>` : ''}
      </div>

      <div class="fin-card">
        <div class="fin-row-head"><span class="fin-label">Ownership</span><span class="fin-stage fin-stage-${stage}">${stageName}</span></div>
        <div class="fin-sub">${_escape(stageText)}</div>
        ${order ? `<div class="fin-order">Ordered: ${formatMoney(order.amountK)} off the payroll ${(() => { const u = When.untilDay(order.dueAt, Date.now(), { ui: true }); return u.startsWith('in ') ? u : `by ${u}`; })()}</div>` : ''}
      </div>

      <button type="button" class="fin-card fin-tap" id="fin-payroll-card">
        <div class="fin-row-head"><span class="fin-label">Payroll</span><span>${formatMoney(payroll)} / ${formatMoney(target)} target</span></div>
        <div class="fin-bar"><div class="${barCls}" style="width:${pct}%"></div></div>
        <div class="fin-sub">${room > 0 ? `Ownership would approve about ${formatMoney(room)} more in salary right now.` : 'Ownership won\'t approve more salary right now.'}</div>
        <div class="fin-more">Select to see a breakdown <span aria-hidden="true">›</span></div>
      </button>

      <div class="fin-card">
        <div class="fin-row-head"><span class="fin-label">This season</span><span class="${inc - out < 0 ? 'fin-neg' : 'fin-pos'}">${inc - out < 0 ? '−' : '+'}${formatMoney(Math.abs(inc - out))}</span></div>
        <div class="fin-sect">Money in</div>${lines(fin.season?.income, Finance.INCOME_LABELS)}
        <div class="fin-sect">Money out</div>${lines(fin.season?.spend, Finance.SPEND_LABELS)}
      </div>

      ${avgAtt ? `<div class="fin-card">
        <div class="fin-row-head"><span class="fin-label">The ballpark</span><span>${(fin.market?.capacity || 0).toLocaleString()} seats</span></div>
        <div class="fin-sub">Average crowd ${avgAtt.toLocaleString()}${sellouts ? ` · ${sellouts} sellout${sellouts === 1 ? '' : 's'}` : ''} over ${homeGames.length} home game${homeGames.length === 1 ? '' : 's'}.</div>
        ${_ballparkExtras(state)}
      </div>` : ''}

      ${recent ? `<div class="fin-card"><div class="fin-label">Recent</div>${recent}</div>` : ''}
      ${history ? `<div class="fin-card"><div class="fin-label">Past seasons</div>${history}</div>` : ''}
    </div>`;
}

// ─────────────────────────────────────────────────────────────
// EVENT LISTENERS
// ─────────────────────────────────────────────────────────────

function _attachListeners(state) {
  // Sub-tab switching
  const pBtn = document.getElementById('tsubtab-players');
  const sBtn = document.getElementById('tsubtab-staff');
  const fBtn = document.getElementById('tsubtab-finances');
  if (fBtn) fBtn.addEventListener('click', () => { _activeTab = 'finances'; refresh(); });
  if (pBtn) pBtn.addEventListener('click', () => { _activeTab = 'players'; refresh(); });
  if (sBtn) sBtn.addEventListener('click', () => { _activeTab = 'staff';   refresh(); });
  // r224 §122.103 the payroll card opens the breakdown.
  document.getElementById('fin-payroll-card')?.addEventListener('click', () => _openPayrollSheet(StateManager.get()));
  // r145 a staff card opens the staff member's sheet.
  document.querySelectorAll('.staff-card-tap[data-staff]').forEach(el => {
    el.addEventListener('click', () => _openStaffSheet(StateManager.get(), el.dataset.staff));
  });

  // r446 §122.346 Team OVR opens the club's rating over time (it was the dashboard's Rating card)
  document.getElementById('team-ovr-card')?.addEventListener('click', async () => {
    const { openRatingHistory } = await import('../components/RatingHistory.js');
    openRatingHistory(StateManager.get());
    App.playSoundOpen?.();
  });

  // r172 the hitters' "?" and the pitchers' "?": each its own moves (up to three), or that it's as good as it gets.
  document.getElementById('ropt-hint-hitters')?.addEventListener('click', e => {
    e.stopPropagation();
    const moves = _calcRopt(StateManager.get()).hitterMoves;
    if (!moves.length) App.showToast('Hitters: the best available bats are already in the lineup.', 'positive', 4000);
    else App.showToast('To improve the lineup: ' + moves.join(' · '), 'neutral', 5500);
  });
  document.getElementById('ropt-hint-pitchers')?.addEventListener('click', e => {
    e.stopPropagation();
    const moves = _calcRopt(StateManager.get()).pitcherMoves;
    if (!moves.length) App.showToast('Pitchers: the best available arms are already in the rotation and the bullpen.', 'positive', 4000);
    else App.showToast('To improve the staff: ' + moves.join(' · '), 'neutral', 5500);
  });

  // r242 §122.121 the day strip. r245 §122.124 kept where it was across the redraw, the chosen game in view
  // (redrawn, it started back at the left: the last game chosen went out of sight).
  const strip = document.querySelector('.ds-strip');
  if (strip) {
    strip.scrollLeft = _stripScroll;
    const on = strip.querySelector('.ds-chip.on');
    if (on) {
      const l = on.getBoundingClientRect().left - strip.getBoundingClientRect().left + strip.scrollLeft, r = l + on.offsetWidth;
      if (l < strip.scrollLeft) strip.scrollLeft = Math.max(0, l - 8);
      else if (r > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = r - strip.clientWidth + 8;
    }
    strip.addEventListener('scroll', () => { _stripScroll = strip.scrollLeft; }, { passive: true });
  }
  document.querySelectorAll('.ds-chip[data-day]').forEach(el => el.addEventListener('click', () => {
    App.playClick();
    if (strip) _stripScroll = strip.scrollLeft;
    const t = Number(el.dataset.day);
    const nx = nextLineupGame(StateManager.get());
    _dayAt = nx && nx.gameTime === t ? null : t;
    refresh();
  }));
  document.getElementById('ds-same')?.addEventListener('click', () => {
    App.playClick();
    const res = GameEngine.gmSameAsBefore(_dayAt);
    if (!res.ok) App.showToast(res.reason, 'negative');
    EventBus.emit('roster:changed', { type: 'move' });
    refresh();
  });

  // r153 MOVE: where this player can go (RosterEngine.moveOptions).
  document.querySelectorAll('.tr-move[data-move]:not([disabled])').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      App.playClick();
      _openMoveSheet(btn.dataset.move);
    });
  });

  // An empty lineup slot, rotation turn or bullpen spot: who on the bench can fill it.
  document.querySelectorAll('.tr-empty').forEach(el => {
    el.addEventListener('click', () => {
      App.playClick();
      const st = StateManager.get();
      const idx = el.dataset.fillSlot != null ? Number(el.dataset.fillSlot) : null;
      const key = idx != null ? `slot:${idx}` : el.dataset.fillTurn ? 'turn:new' : 'pen:new';
      const daySlots = _dayCtx(st).slots;   // r242 §122.121 the chosen day's
      const label = idx != null ? `the ${daySlots[idx]?.slot} slot` : el.dataset.fillTurn ? 'the open rotation spot' : 'the open bullpen spot';
      // (the bench only: r167 MOVE offers a starter the bullpen too, but filling one hole shouldn't open another;
      //  those holding the role first, out of role after)
      const seated = new Set((idx != null ? daySlots : st.userTeam.lineupSlots || []).map(sl => sl.playerId).filter(Boolean));
      const onBench = (p) => p.group === PLAYER_GROUP.PITCHER_BENCH || (p.group === PLAYER_GROUP.BENCH_HITTERS && !seated.has(p.id));
      const optFor = (p) => _optsFor(st, p.id).find(o => o.key === key);
      const who = (st.userTeam.rosterIds || []).map(id => st.players[id]).filter(p => p && onBench(p) && optFor(p))
        .sort((a, b) => (!!optFor(a).oop - !!optFor(b).oop) || (b.ovr - a.ovr));
      if (!who.length) { App.showToast(`Nobody on the bench can fill ${label}.`, 'negative'); return; }
      _showSwapSheet(`Fill ${_escape(label)}`, null, who.map(p => `
        <div class="sm-row" data-pick="${p.id}">
          <div class="sm-pick-info"><span class="sm-pick-name">${_escape(p.name)}</span>
            <span class="sm-pick-sub">${posLabel(p)}${optFor(p).oop ? ` · <span class="sm-oop-tag">Out of ${['SP', 'RP'].includes(p.pos) ? 'role' : 'position'}</span>` : ''}</span></div>
          <span class="rating-num ${_ovrColor(p.ovr)} sm-pick-ovr">${p.ovr}</span>
        </div>`).join(''), (overlay) => {
        overlay.querySelectorAll('.sm-row[data-pick]').forEach(row => row.addEventListener('click', () => {
          App.playClick(); overlay.remove(); _doMove(row.dataset.pick, key);
        }));
      });
    });
  });

  // Open roster spot → §122.4 League → Players: everyone we could add who fits it
  document.querySelectorAll('.tr-need').forEach(el => {
    el.addEventListener('click', async () => {
      const need = getRosterNeeds(StateManager.get(), 'user').needs[Number(el.dataset.need)];
      if (!need) { refresh(); return; }
      App.playClick();
      const League = await import('./LeagueScreen.js');
      League.showAvailable({ side: need.side, pos: need.pos });
    });
  });

  // r351 §122.252 the stats season: the calendar's own season goes back to following the calendar (League's rule)
  document.querySelectorAll('.tr-year-sel').forEach(el => {
    el.addEventListener('change', (e) => {
      const v = e.target.value;
      _statYear = v && v !== statSources(StateManager.get()).auto ? v : null;
      refresh();
    });
  });

  // A row → the player's card (age, contract and the rest live there).
  document.querySelectorAll('.tr-row[data-player]').forEach(el => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('.tr-move')) return;
      const mark = e.target.closest('.tr-oop-mark');
      if (mark) { App.showToast(mark.dataset.oop, 'negative', 4500); return; }
      openPlayerCard(el.dataset.player, StateManager.get());
    });
  });
}

// ─────────────────────────────────────────────────────────────
// MOVE (r153) — one sheet of where a player can go
// ─────────────────────────────────────────────────────────────

function _openMoveSheet(playerId) {
  const st = StateManager.get();
  const p = st.players[playerId];
  const opts = _optsFor(st, playerId);
  if (!p || !opts.length) { refresh(); return; }
  const day = _dayCtx(st);
  const ahead = !day.next && !['SP', 'RP'].includes(p.pos);   // r242 a game set ahead
  const deadline = ahead ? null : managerFillAt(st);
  // r246 §122.125 fewer words: grouped under short headings, a name and its OVR where a player comes in, the
  // fill time on the "leave it open" row (no paragraph), out-of-position/role behind one button.
  const arm = ['SP', 'RP'].includes(p.pos);
  const P = (id) => st.players[id];
  const fillTime = deadline ? (managerFillsNow(st, clockNow()) ? nextLineupGame(st)?.gameTime : deadline) : null;
  // r263 §122.142 the wear bar beside each OVR (the Team screen's, the player's own)
  const ovrNum = (q) => `<span class="sm-rate">${_wearCell(q)}<span class="rating-num ${_ovrColor(q.ovr)} sm-pick-ovr">${q.ovr}</span></span>`;
  const head = (t) => `<div class="sm-head">${t}</div>`;
  // (r263 out of position or role: no words on the row — "a starter in relief", "unfamiliar", "stretched out 1 of
  // 3"; the "Out of role"/"Out of position" button it sits behind says it)
  // a place to go: the spot, and who's there now
  // (a hitter's: the slot, then who's there; a pitcher's: who's there — the heading is the role)
  const placeRow = (o, main, { who = true } = {}) => {
    const occ = o.occId ? P(o.occId) : null;
    const what = !who ? '' : !occ ? 'Open' : o.swap ? `Swap with ${_escape(occ.name)}` : `For ${_escape(occ.name)}`;
    const sub = what;
    return `<div class="sm-row${o.oop ? ' sm-oop' : ''}" data-key="${o.key}">
      <div class="sm-pick-info"><span class="sm-pick-name">${main}</span>${sub ? `<span class="sm-pick-sub">${sub}</span>` : ''}</div>
      ${occ ? ovrNum(occ) : ''}
    </div>`;
  };
  // someone coming in for this player
  const inRow = (o) => { const q = P(o.inId); return `<div class="sm-row" data-key="${o.key}">
      <div class="sm-pick-info"><span class="sm-pick-name">${_escape(q.name)}</span><span class="sm-pick-sub">${posLabel(q)}</span></div>
      ${ovrNum(q)}
    </div>`; };
  const leaveRow = (o, words) => `<div class="sm-row sm-leave" data-key="${o.key}">
      <div class="sm-pick-info"><span class="sm-pick-name">${words}</span>${fillTime ? `<span class="sm-pick-sub">Filled at ${_escape(When.clockText(fillTime))} if still open</span>` : ''}</div>
    </div>`;
  // r286 §122.165 in the Team screen's order: the lineup's spots as it lists them (the three OF spots by OVR, highest
  // first, an open one last); the rotation, the bullpen and anyone coming in, by OVR (highest first, open last)
  const ovrOf = (id) => (id ? P(id)?.ovr ?? -1 : -2);
  const byOvr = (rows, idOf) => [...rows].sort((a, b) => ovrOf(idOf(b)) - ovrOf(idOf(a)));
  const lineupOrder = (rows) => {
    const of = byOvr(rows.filter(o => o.label === 'OF'), o => o.occId);
    let k = 0;
    return rows.map(o => (o.label === 'OF' ? of[k++] : o));
  };
  const by = (f) => {
    const rows = opts.filter(f);
    if (rows.every(o => o.key.startsWith('slot:') || o.key.startsWith('oop:'))) return lineupOrder(rows);
    if (rows.every(o => o.key.startsWith('in:'))) return byOvr(rows, o => o.inId);
    if (rows.every(o => /^(turn|pen):/.test(o.key))) return byOvr(rows, o => o.occId);
    return rows;
  };
  const groups = [];   // [{ head, rows, oop }]
  if (!arm) {
    const at = by(o => o.key === 'bench')[0]?.slot || '';
    groups.push({ head: 'Play at', rows: by(o => o.key.startsWith('slot:')).map(o => placeRow(o, _escape(o.label))) });
    groups.push({ head: at ? `Replace at ${_escape(at)}` : 'Replace', rows: [...by(o => o.key.startsWith('in:')).map(inRow), ...by(o => o.key === 'bench').map(o => leaveRow(o, `Leave ${_escape(at)} open`))] });
    groups.push({ head: 'Play at', rows: by(o => o.key.startsWith('oop:')).map(o => placeRow(o, _escape(o.label))), oop: true });
  } else {
    const inRot = (st.userTeam.rotation?.order || []).includes(p.id);
    const forRole = (kind, title) => {
      const rs = by(o => o.key.startsWith(`${kind}:`));
      return [false, true].map(oop => ({ head: title, oop, rows: rs.filter(o => !!o.oop === oop)
        .map(o => placeRow(o, o.occId ? `For ${_escape(P(o.occId).name)}` : 'Open spot', { who: false })) }));
    };
    groups.push(...forRole('turn', 'Into the rotation'), ...forRole('pen', 'Into the bullpen'));
    groups.push({ head: inRot ? 'Replace in the rotation' : 'Replace in the bullpen',
      rows: [...by(o => o.key.startsWith('in:')).map(inRow), ...by(o => o.key === 'bench').map(o => leaveRow(o, inRot ? 'Leave the turn open' : 'Leave the spot open'))] });
  }
  const block = (g) => (g.rows.length ? head(g.head) + g.rows.join('') : '');
  const main = groups.filter(g => !g.oop), extra = groups.filter(g => g.oop);
  const nExtra = extra.reduce((n, g) => n + g.rows.length, 0);
  const oopWord = (show) => `${show ? 'Out of' : 'Hide out of'} ${arm ? 'role' : 'position'}`;
  const rows = main.map(block).join('')
    + (nExtra ? `<button class="sm-oop-toggle" type="button">${oopWord(true)} (${nExtra})</button>
       <div class="sm-oop-list" hidden>${extra.map(block).join('')}</div>` : '');
  const pos = posLabel(p);
  const rd = ahead ? When.relDay(day.game.gameTime, clockNow()) : '';   // (r345 "Tomorrow's game", "the 3/16 game")
  const forDay = ahead ? ` · ${_escape(/^\d/.test(rd) ? `the ${rd} game` : `${rd}'s game`)}` : '';
  _showSwapSheet(`Move ${_escape(p.name)}`, `<span class="sm-sub-me">${pos} · OVR ${p.ovr}${forDay}${_wearCell(p)}</span>`, rows, (overlay) => {
    overlay.querySelectorAll('.sm-row[data-key]').forEach(row => row.addEventListener('click', () => {
      App.playClick(); overlay.remove(); _doMove(playerId, row.dataset.key);
    }));
    overlay.querySelector('.sm-oop-toggle')?.addEventListener('click', (e) => {
      App.playClick();
      const list = overlay.querySelector('.sm-oop-list');
      list.hidden = !list.hidden;
      e.currentTarget.textContent = list.hidden ? `${oopWord(true)} (${nExtra})` : oopWord(false);
    });
  });
}

function _doMove(playerId, key) {
  const res = _dayAt != null ? GameEngine.gmMoveFor(playerId, key, _dayAt) : GameEngine.gmMove(playerId, key);   // r242
  if (!res.ok) { App.showToast(res.reason, 'negative'); refresh(); return; }
  EventBus.emit('roster:changed', { type: 'move' });
  const ropt = _calcRopt(StateManager.get());
  if (ropt.hitterScore >= 100 && ropt.pitcherScore >= 100) App.playSoundPositive();
  refresh();
}

const STAFF_LABELS = { manager: 'Manager', pitchingCoach: 'Pitching Coach', hittingCoach: 'Hitting Coach', benchCoach: 'Bench Coach',
                       scoutingDirector: 'Scouting Director' };

/**
 * r224 §122.103 the payroll, person by person: players (what we pay, highest first; a share another club keeps
 * paying; how long; retiring; a new deal from next season) and the shares we pay on players we traded away (r225 not
 * the staff: they're paid apart from the payroll). A player opens their card.
 */
function _openPayrollSheet(state) {
  const b = Finance.payrollBreakdown(state);
  const club = (id) => (state.leagueTeams || []).find(t => t.id === id)?.name || 'another club';
  const pctW = (x) => `${Math.round(x * 100)}%`;
  const seasons = (n) => (n <= 0 ? 'Deal up' : n === 1 ? (b.winter ? 'Next season only' : 'This season only') : `${n} seasons left`);
  const row = (name, amount, subs, attrs = '') => `
    <div class="pay-row"${attrs}>
      <div class="pay-main"><span class="pay-name">${name}</span><span class="pay-amt">${amount}</span></div>
      ${subs.filter(Boolean).map(x => `<div class="pay-sub">${x}</div>`).join('')}
    </div>`;
  const players = b.players.map(x => row(
    `${_escape(x.name)} <span class="pay-pos">${_escape(x.pos || '')}${x.il ? ' · IL' : ''}</span>`, formatMoney(x.pays),
    [
      x.retiring ? `<span class="pay-retiring">This season only · retiring</span>` : _escape(seasons(x.left)),
      x.keptBy ? _escape(`The ${club(x.keptBy.teamId)} pay ${pctW(x.keptBy.pct)} of ${formatMoney(x.salary)} this season`) : '',
      x.next ? _escape(`${x.next.replaces || x.left >= 2 ? 'New deal from next season' : 'Then'}: ${formatMoney(x.next.salary)} a year for ${x.next.years} season${x.next.years === 1 ? '' : 's'}`) : '',
    ], ` data-pid="${x.id}"`)).join('');
  const away = b.away.map(x => row(_escape(x.name), formatMoney(x.pays),
    [_escape(`Now with the ${club(x.teamId)} · we pay ${pctW(x.pct)} this season`)])).join('');
  const awayTotal = b.away.reduce((a, x) => a + x.pays, 0);
  const html = `<div class="pay-sheet">
      <div class="pay-head"><span>Players</span><span>${formatMoney(b.players.reduce((a, x) => a + x.pays, 0))}</span></div>
      ${players || '<div class="pay-sub">Nobody on the payroll.</div>'}
      ${away ? `<div class="pay-head"><span>Traded away</span><span>${formatMoney(awayTotal)}</span></div>${away}` : ''}
    </div>`;
  const sub = b.winter ? `${formatMoney(b.totals.players)} in player salaries`
    : `${formatMoney(b.totals.players)} this season · ${formatMoney(b.totals.nextSeason)} committed for next season`;
  _showSwapSheet('Payroll', _escape(sub), html, (overlay) => {
    overlay.querySelectorAll('.pay-row[data-pid]').forEach(el => el.addEventListener('click', () => {
      overlay.remove(); openPlayerCard(el.dataset.pid, StateManager.get());
    }));
  });
}

/** r145 a staff member's sheet: rating and specialty (coaches and the scouting director), background, pay, contract, the relationship. */
function _openStaffSheet(state, key) {
  if (key === 'owner') { _openOwnerSheet(state); return; }   // r285 §122.164 the owner's card first
  if (key.startsWith('support:')) { _openSupportSheet(state, key.slice(8)); return; }   // r336 §122.237
  const d = state.userTeam?.coachingStaff?.[key];
  if (!d || d.vacant) return;
  const season = state.seasonNum || 1;
  const left = (d.contractExpiry || season) - season;
  const cap = (w) => w ? w[0].toUpperCase() + w.slice(1) : '';
  const rel = d.relationship ?? d.gmRelationship ?? 50;
  const relWord = rel >= 70 ? 'Strong' : rel >= 55 ? 'Good' : rel > 30 ? 'Neutral' : 'Strained';
  const row = (label, value, sub = '') => `
    <div class="staff-sheet-row"><div class="staff-sheet-label">${label}</div>
      <div class="staff-sheet-value">${value}${sub ? `<div class="staff-sheet-sub">${sub}</div>` : ''}</div></div>`;
  const words = Coach.specialtyWords(key, d.specialty);
  const rows = [
    Number.isFinite(d.quality) ? row('Rating', `${cap(Coach.qualityWord(d.quality))} (${d.quality})`) : '',
    key === 'manager' && Managers.styleOf(d) ? row('Style', _escape(Managers.styleLabel(d)),
      _escape(`${Managers.styleWords(d).replace(/^./, c => c.toUpperCase())}`)) : '',
    d.specialty ? row('Specialty', _escape(cap(Coach.specialtyShort(d.specialty))), words ? _escape(cap(words.replace(/^an? [^:]+: /, ''))) : '') : '',
    d.background ? row('Background', _escape(cap(d.background))) : '',
    row('Salary', `${formatSalary(d.salary || 0)} a year`),
    row('Contract', left <= 0 ? 'Final year' : `${left} year${left === 1 ? '' : 's'} left`, `Through ${seasonName(d.contractExpiry || season)}`),
    row('Relationship with you', relWord),
  ].join('');
  // r284 §122.163 rename (the person: everywhere they're named, past and future)
  const rename = d.id ? `<div class="staff-sheet-acts"><button type="button" class="staff-rename-btn" id="staff-rename">Rename</button></div>` : '';
  _showSwapSheet(_escape(d.name || STAFF_LABELS[key]), STAFF_LABELS[key] || '', `<div class="staff-sheet">${rows}</div>${rename}`, (ov) => {
    ov.querySelector('#staff-rename')?.addEventListener('click', () => { ov.remove(); _openRename(StateManager.get(), d.id, STAFF_LABELS[key]); });
  });
}

/**
 * r285 §122.164 the owner's card: how ownership feels about the books, the trust, what's expected this season (the
 * wins, the payroll target), any order outstanding — and Rename.
 */
function _openOwnerSheet(state) {
  const u = state.userTeam || {}, fin = u.finances || {};
  const row = (label, value, sub = '') => `
    <div class="staff-sheet-row"><div class="staff-sheet-label">${label}</div>
      <div class="staff-sheet-value">${value}${sub ? `<div class="staff-sheet-sub">${sub}</div>` : ''}</div></div>`;
  const [stageName, stageText] = _OWNER_STAGE_TEXT[fin.owner?.stage || 'content'] || _OWNER_STAGE_TEXT.content;
  const trust = Math.round(u.ownerTrust ?? 50);
  const trustWord = trust >= 70 ? 'Strong' : trust >= 55 ? 'Good' : trust > 35 ? 'Uneasy' : 'Thin';
  const lately = recentTrust(state, 3);
  const wins = u._ownerWinTarget, wt0 = winTargetInfo(state);
  const reg = (state.schedule || []).filter(g => !g.isSpring && !g.isPlayoff && g._committed);
  const won = reg.filter(g => g.result === 'win').length;
  const target = Finance.seasonTarget(fin), payroll = Finance.payrollOf(state, 'user');
  const order = fin.owner?.order;
  const rows = [
    row('The books', _escape(stageName), _escape(stageText)),   // (r450 §122.350 the money's mood; his mood toward the GM is under Trust)
    row('Trust in you', `${trustWord} (${trust})`, _escape(ownerMoodWord(trust))),
    lately.length ? row('Lately', lately.map(m => `<div class="owner-lately"><span class="ol-arrow ${m.d > 0 ? 'up' : 'down'}" aria-label="${m.d > 0 ? 'raised it' : 'lowered it'}">${m.d > 0 ? '▲' : '▼'}</span>${_escape(m.why)}</div>`).join('')) : '',   // r450 §122.350 what moved it
    Number.isFinite(wins) ? row('Expects', `${wins} wins this season`, reg.length ? `${won} so far, ${reg.length} games played${wt0?.pace != null ? ` · on pace for ${wt0.pace}` : ''}` : '') : '',
    wt0?.hot ? row('Hot seat', `${wins} wins this season`, 'Miss badly again and the owner makes a change. A postseason series won also saves the job.') : '',   // r448 §122.348
    wt0?.moneyWarned ? row('Money warning', 'One more strike', 'Another missed cut order, or the books deeper in the red, and the owner makes a change.') : '',
    target ? row('Payroll target', formatMoney(target), `Payroll now ${formatMoney(payroll)}`) : '',
    order ? row('Order', `${formatMoney(order.amountK || 0)} off the payroll`, Number.isFinite(order.dueAt) ? (() => { const d = When.untilDay(order.dueAt, Date.now(), { ui: true }); return _escape(d.startsWith('in ') ? `Due ${d}` : `Due by ${d}`); })() : '') : '',
  ].join('');
  const acts = u.ownerId ? `<div class="staff-sheet-acts"><button type="button" class="staff-rename-btn" id="staff-rename">Rename</button></div>` : '';
  _showSwapSheet(_escape(u.ownerName || 'Owner'), 'Owner', `<div class="staff-sheet">${rows}</div>${acts}`, (ov) => {
    ov.querySelector('#staff-rename')?.addEventListener('click', () => { ov.remove(); _openRename(StateManager.get(), u.ownerId, 'Owner'); });
  });
}

/**
 * r284 §122.163 rename a person (staff or the owner): the new name, checked as it's typed (NameRules); saved, it's
 * who they are everywhere — the staff screen, every message from or about them, the feed, the wire.
 */
function _openRename(state, id, label) {
  const p = state.people?.[id];
  if (!p) return;
  const body = `
    <div class="staff-sheet rename-sheet">
      <label class="rename-label" for="rename-input">New name</label>
      <input id="rename-input" class="rename-input" type="text" maxlength="24" autocomplete="off" autocapitalize="words" spellcheck="false" value="${_escape(p.name)}">
      <div class="rename-why" id="rename-why"></div>
      <div class="rename-acts">
        <button type="button" class="rename-cancel" id="rename-cancel">Cancel</button>
        <button type="button" class="rename-save" id="rename-save" disabled>Save</button>
      </div>
    </div>`;
  _showSwapSheet(`Rename ${_escape(p.name)}`, _escape(label || ''), body, (ov) => {
    const input = ov.querySelector('#rename-input'), why = ov.querySelector('#rename-why'), save = ov.querySelector('#rename-save');
    const check = () => {
      const v = cleanName(input.value);
      const problem = v === p.name ? null : nameProblem(StateManager.get(), id, v);
      why.textContent = problem || '';
      save.disabled = !!problem || v === p.name || !v;
    };
    input.addEventListener('input', check);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !save.disabled) save.click(); });
    ov.querySelector('#rename-cancel').addEventListener('click', () => ov.remove());
    save.addEventListener('click', () => {
      const v = cleanName(input.value);
      if (nameProblem(StateManager.get(), id, v)) { check(); return; }
      const was = StateManager.get().people[id].name;   // (the record changes in place: the old name first)
      StateManager.mutate(s => { renamePerson(s, id, v); });
      ov.remove();
      EventBus.emit('person:renamed', { id, name: v });
      EventBus.emit('roster:changed', { source: 'rename' });
      App.showToast(`${was} is now ${v}`, 'neutral', 3000);
      refresh();
    });
    check();
    setTimeout(() => { input.focus(); input.select(); }, 250);
  });
}

function _showSwapSheet(title, subtitle, rowsHtml, wireRows) {
  document.getElementById('ts-swap-modal')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'ts-swap-modal';
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal-sheet" style="max-height:calc(80 * var(--vh));">
      <div class="modal-handle"></div>
      <div class="modal-header">
        <div>
          <div class="modal-title">${title}</div>
          ${subtitle ? `<div style="font-size:12px;color:var(--muted);margin-top:2px;">${subtitle}</div>` : ''}
        </div>
        <button class="modal-close" id="ts-swap-close">×</button>
      </div>
      <div class="modal-divider"></div>
      <div style="overflow-y:auto;padding-bottom:max(16px,env(safe-area-inset-bottom));">
        ${rowsHtml}
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  overlay.querySelector('#ts-swap-close')?.addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
  wireRows(overlay);
}


function _ovrColor(ovr) {
  if (ovr >= 80) return 'elite';
  if (ovr >= 70) return 'good';
  if (ovr >= 60) return 'avg';
  return 'poor';
}

// Position display order for hitter sorting
const _POS_ORDER = { C:1, '1B':2, '2B':3, '3B':4, SS:5, LF:6, CF:7, RF:8, OF:9, DH:10 };
function _posOrder(pos) { return _POS_ORDER[pos] || 99; }

function _escape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ─────────────────────────────────────────────────────────────
// CSS (injected once)
// ─────────────────────────────────────────────────────────────

let _cssInjected = false;
function _injectCSS() {
  if (_cssInjected) return;
  _cssInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    .imp-note{font-weight:700;} .imp-note.imp-pos{color:#22C55E;} .imp-note.imp-neg{color:var(--danger);}

    /* Ropt bar */
    .ropt-row{display:flex;align-items:center;gap:7px;margin-bottom:6px;}
    .ropt-label{font-size:10px;font-weight:700;letter-spacing:.5px;
      text-transform:uppercase;color:var(--muted);white-space:nowrap;flex-shrink:0;}
    .ropt-bar-wrap{flex:1;height:6px;background:var(--border);border-radius:3px;overflow:hidden;}
    .ropt-bar-fill{height:100%;border-radius:3px;transition:width .6s cubic-bezier(.4,0,.2,1);}
    .ropt-val{font-size:12px;font-weight:700;white-space:nowrap;flex-shrink:0;min-width:32px;text-align:right;}
    .ropt-hint-btn{flex-shrink:0;width:22px;height:22px;border-radius:50%;
      border:1px solid var(--border);background:transparent;color:var(--muted);
      font-size:12px;font-weight:700;cursor:pointer;display:flex;align-items:center;
      justify-content:center;font-family:'DM Sans',sans-serif;padding:0;}
    .ropt-hint-btn:active{opacity:.6;}


    .fin-wrap{padding:8px 16px 20px;display:flex;flex-direction:column;gap:10px;}
    .fin-card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 14px;}
    .fin-hero{text-align:center;}
    .fin-label{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);}
    .fin-big{font-family:'Bebas Neue',sans-serif;font-size:40px;line-height:1.1;color:var(--text);margin:2px 0;}
    .fin-sub{font-size:12px;color:var(--muted);margin-top:4px;}
    .fin-row-head{display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--text);font-weight:600;}
    .fin-stage{font-size:11px;font-weight:800;padding:2px 8px;border-radius:10px;border:1px solid var(--border);}
    .fin-stage-content{color:#22C55E;border-color:#22C55E;}
    .fin-stage-watching{color:#fbbf24;border-color:#fbbf24;}
    .fin-stage-concerned{color:#f97316;border-color:#f97316;}
    .fin-stage-cuts{color:var(--danger);border-color:var(--danger);}
    .fin-order{margin-top:6px;font-size:12px;font-weight:700;color:var(--danger);}
    .fin-bar{height:6px;border-radius:3px;background:var(--surface2);margin-top:8px;overflow:hidden;}
    .fin-bar > div{height:100%;border-radius:3px;}
    .fin-bar-ok{background:#22C55E;} .fin-bar-near{background:#fbbf24;} .fin-bar-over{background:var(--danger);}
    .fin-sect{font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--muted);margin:10px 0 2px;}
    .fin-line{display:flex;justify-content:space-between;gap:10px;font-size:13px;color:var(--text);padding:4px 0;border-top:1px solid var(--border);}
    .fin-line:first-of-type{border-top:none;}
    .fin-muted{color:var(--muted);}
    .fin-when{font-size:11px;color:var(--muted);margin-left:6px;}
    .fin-neg{color:var(--danger);} .fin-pos{color:#22C55E;}
    .fin-tap{display:block;width:100%;text-align:left;font:inherit;color:inherit;cursor:pointer;}
    .fin-tap:active{opacity:.75;}
    .fin-more{margin-top:8px;font-size:12px;font-weight:600;color:var(--text);}
    .pay-sheet{padding:0 16px 8px;}
    .pay-head{display:flex;justify-content:space-between;font-size:10px;font-weight:700;letter-spacing:.8px;text-transform:uppercase;color:var(--muted);margin:14px 0 4px;}
    .pay-row{padding:8px 0;border-top:1px solid var(--border);}
    .pay-row[data-pid]{cursor:pointer;}
    .pay-main{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--text);}
    .pay-name{font-weight:600;}
    .pay-pos{font-size:11px;font-weight:500;color:var(--muted);margin-left:4px;}
    .pay-amt{font-variant-numeric:tabular-nums;}
    .pay-sub{font-size:12px;color:var(--muted);margin-top:2px;}
    .pay-retiring{color:var(--danger);}
    .rp-role{font-size:9px;font-weight:800;letter-spacing:.5px;border-radius:4px;padding:1px 4px;
      margin-left:5px;vertical-align:middle;color:var(--muted);border:1px solid var(--border);}
    .rp-role-closer{color:#fbbf24;border-color:#fbbf24;}
    .rp-role-setup{color:#60a5fa;border-color:#60a5fa;}
    .arm-tired{color:#fbbf24;}
    .arm-down{color:#f87171;}
    .sp-next-badge{font-size:9px;font-weight:800;letter-spacing:.5px;
      color:#052e1a;background:#34d399;
      border:1px solid #34d399;border-radius:4px;
      padding:1px 4px;margin-left:5px;vertical-align:middle;}


    /* Pitcher pos/hand subtitle */
    .pitcher-pos-hand{font-size:11px;font-weight:700;color:var(--soft);}

    /* Player sub line */
    .player-sub{font-size:11px;color:var(--muted);margin-top:1px;}

    /* Row actions — swap button + status stacked */
    .row-actions{display:flex;flex-direction:column;align-items:flex-end;gap:3px;}
    .swap-btn:disabled{opacity:.3;cursor:not-allowed;}

    /* OVR tier colors — fixed, never follow team accent color */
    .rating-num.elite{color:#34C97A !important;}   /* 80+ green */
    .rating-num.good {color:#4A9EE0 !important;}   /* 70-79 blue */
    .rating-num.avg  {color:#F5C842 !important;}   /* 60-69 yellow */
    .rating-num.poor {color:#E05050 !important;}   /* <60 red */

    /* Vacancy row (empty lineup slot) */
    .vacancy-banner{display:flex;flex-direction:column;gap:2px;margin:8px 12px 4px;padding:8px 12px;border-radius:8px;
      border:1.5px dashed var(--danger);font-size:12px;color:var(--text);background:var(--surface2);}
    .vacancy-deadline{font-size:11px;color:var(--muted);}
    .vacancy-row.arriving{border-color:var(--accent);opacity:.85;cursor:default;}
    .vacancy-row[data-need]{cursor:pointer;}
    .vacancy-plus{font-size:18px;font-weight:700;color:var(--text);padding-right:6px;}
    .pending-tag{font-size:10px;font-weight:700;color:var(--text);padding:5px 0 5px 8px;}
    .pending-tag.out{color:var(--muted);}
    .oop-note{color:var(--danger);}
    .contract-note{color:var(--warning, #f5a524);font-weight:600;}
    .player-pos-badge.oop{border-color:var(--danger);color:var(--danger);}
    .swap-btn.full{opacity:.45;}
    .vacancy-row{border:1.5px dashed var(--border);border-radius:8px;margin:4px 12px;
      opacity:.7;cursor:pointer;}
    .vacancy-row:active{opacity:.5;}
    .vacancy-name{color:var(--muted);font-style:italic;font-size:12px;}
    .vacancy-sub{color:var(--muted);font-size:10px;}
    .vacancy-pos{color:var(--muted);}

    /* r153 the roster tables (ESPN-fantasy style): slot, name and MOVE frozen; the line scrolls */
    .tr-players{padding:0 0 16px;}
    .tr-block{margin-top:10px;}
    .tr-title{display:flex;justify-content:space-between;align-items:baseline;font-size:11px;font-weight:800;letter-spacing:1.2px;
      text-transform:uppercase;color:var(--text);padding:6px 16px 6px;}
    .tr-title{align-items:center;}
    /* r351 §122.252 the stats season, at the right of each table's title (League's picker); this spring's in green */
    .tr-year-sel{font-family:'DM Sans',sans-serif;font-size:11px;font-weight:600;letter-spacing:.2px;text-transform:none;padding:4px 6px;
      border-radius:7px;border:1px solid var(--border);background:var(--surface2);color:var(--text);max-width:150px;}
    .tr-year-sel.tr-year-spring{color:#22C55E;border-color:#22C55E;}
    .tr-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%;border-top:1px solid var(--border);}
    .tr-scroll::-webkit-scrollbar{height:3px;}
    .tr-scroll::-webkit-scrollbar-thumb{background:var(--border);border-radius:2px;}
    .tr-head,.tr-row{display:flex;align-items:stretch;min-width:max-content;border-bottom:1px solid var(--border);}
    .tr-head{background:var(--surface2);}
    .tr-row{cursor:pointer;}
    .tr-row:active .tr-fz,.tr-row:active .tr-td{background:var(--surface2);}
    .tr-row.tr-first{border-top:2px solid var(--border);}
    .tr-fz{position:sticky;left:0;z-index:2;display:flex;align-items:center;flex-shrink:0;width:240px;
      background:var(--bg);border-right:1px solid var(--border);}
    .tr-head .tr-fz{background:var(--surface2);z-index:3;}
    .tr-head .tr-fz > div,.tr-head .tr-td{font-size:9px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;
      color:var(--muted);white-space:nowrap;padding-top:6px;padding-bottom:6px;}
    .tr-slot{width:46px;flex-shrink:0;padding-left:10px;box-sizing:border-box;font-size:11px;font-weight:600;color:var(--soft);white-space:nowrap;}
    .tr-slot.tr-oop{color:var(--danger);}
    .ds-wrap{margin:4px 0 10px;padding:0 16px;}
    .ds-strip{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none;}
    .ds-strip::-webkit-scrollbar{display:none;}
    .ds-chip{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-start;gap:1px;min-width:112px;padding:7px 10px;border-radius:10px;border:1px solid var(--border);background:var(--card);color:var(--text);font:inherit;text-align:left;cursor:pointer;}
    .ds-chip.on{border-color:#4A9EE0;box-shadow:0 0 0 1px #4A9EE0 inset;}
    .ds-chip.locked{opacity:.6;}
    .ds-day{font-size:12px;font-weight:800;display:flex;align-items:center;gap:4px;}
    .ds-own{color:#4A9EE0;font-size:18px;line-height:0;}
    .ds-open{color:var(--danger);font-size:9px;}
    .ds-game{font-size:11px;color:var(--muted);white-space:nowrap;}
    .ds-sp{font-size:11px;color:var(--muted);white-space:nowrap;}
    .ds-note{display:flex;justify-content:flex-end;padding:0 2px;}
    .ds-same{flex:0 0 auto;font:inherit;font-size:12px;font-weight:700;padding:5px 10px;border-radius:8px;border:1px solid var(--border);background:transparent;color:var(--text);cursor:pointer;}
    .tr-oop-mark{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;margin-left:3px;padding:0;border:none;border-radius:50%;background:var(--danger);color:#fff;font-size:10px;font-weight:800;line-height:1;vertical-align:1px;cursor:pointer;}
    .tr-name{width:76px;flex-shrink:0;min-width:0;padding:7px 4px 7px 2px;}
    .tr-name-line{font-size:12px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
    .tr-sub{font-size:10px;color:var(--muted);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
    .tr-act{width:62px;flex-shrink:0;display:flex;justify-content:center;padding-right:6px;}
    .tr-move{font-family:'DM Sans',sans-serif;font-size:10px;font-weight:800;letter-spacing:.6px;color:var(--link);
      background:transparent;border:1.5px solid var(--link);border-radius:12px;padding:4px 0;width:54px;cursor:pointer;}
    .tr-move:active{opacity:.6;}
    .tr-move:disabled{color:var(--muted);border-color:var(--border);opacity:.6;cursor:default;}
    .tr-td{width:38px;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--soft);
      font-variant-numeric:tabular-nums;background:var(--bg);}
    .tr-head .tr-td{background:var(--surface2);}
    .tr-c-hab{width:50px;} .tr-c-whip{width:42px;} .tr-c-avg,.tr-c-ops,.tr-c-era{width:42px;}
    .tr-learn{color:#3b82f6;font-weight:700;}
    /* r174 the wear bar: between the name and OVR, a bar only */
    .tr-wearc{width:22px;flex-shrink:0;display:flex;justify-content:center;}
    .tr-wear{display:block;width:18px;}
    .tr-wear-bar{display:block;width:18px;height:5px;border-radius:3px;background:var(--surface2);overflow:hidden;}
    .tr-wear-bar i{display:block;height:100%;border-radius:3px;background:#34C97A;}
    .tr-wear-tiring .tr-wear-bar i{background:#e0a800;}
    .tr-wear-tired .tr-wear-bar i{background:#f97316;}
    .tr-wear-worn .tr-wear-bar i{background:var(--danger);}
    .tr-c-imp{width:46px;}
    .tr-c-imp,.tr-head .tr-c-imp{border-left:1px solid var(--border);}
    /* r173 OVR beside the name, large */
    .tr-ovr{width:34px;flex-shrink:0;text-align:center;}
    .tr-ovr .rating-num{font-size:20px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;}
    .tr-imp{font-size:10px;font-weight:800;color:var(--muted);}
    .tr-imp-pos{color:#22C55E;} .tr-imp-neg{color:var(--danger);}
    .tr-pend{color:var(--warning,#f5a524);font-weight:700;}
    .tr-coming .tr-name-line{color:var(--soft);}
    .tr-hurt{color:var(--danger);} .tr-warn{color:#fbbf24;}
    .tr-stat{display:inline-block;padding:0 5px;border-radius:4px;border:1px solid currentColor;background:transparent;font:inherit;font-size:10px;font-weight:800;line-height:14px;vertical-align:1px;}
    .tr-stat-bad{color:var(--danger);} .tr-stat-warn{color:#d49b00;}
    .tr-muted{color:var(--muted);font-style:italic;font-weight:500;}
    .tr-empty .tr-fz{background:var(--surface);}
    .tr-need .tr-fz{background:var(--surface);}
    .tr-need .tr-slot,.tr-empty .tr-slot{color:var(--muted);}
    .sm-note{font-size:12px;color:var(--muted);padding:12px 20px;line-height:1.45;}

    /* Swap modal rows */
    .sm-row{display:flex;align-items:center;gap:10px;padding:12px 20px;
      border-bottom:1px solid var(--border);cursor:pointer;}
    .sm-row:active{background:var(--surface2);}
    .sm-slot-label{font-size:14px;font-weight:800;color:var(--text);
      width:36px;flex-shrink:0;text-align:center;}
    .sm-slot-label.sm-wide{width:78px;text-align:left;font-size:13px;line-height:1.25;}   /* r167 Rotation, Bullpen, Pitcher bench */
    .sm-slot-sub{flex:1;font-size:12px;}
    .sm-current{color:var(--text);font-weight:600;}
    .sm-empty{color:var(--text);font-weight:600;}
    .sm-oop-toggle{display:block;width:calc(100% - 40px);margin:12px 20px 6px;padding:11px;border-radius:10px;border:1px dashed var(--border);background:transparent;color:var(--soft);font-size:13px;font-weight:600;}
    .sm-oop .sm-slot-label{color:var(--muted);}
    .sm-oop-tag{font-size:10px;font-weight:800;letter-spacing:.3px;text-transform:uppercase;color:#d49b00;}
    .sm-pick-info{flex:1;min-width:0;}
    .sm-pick-name{font-size:13px;font-weight:600;color:var(--text);display:block;}
    .sm-pick-sub{font-size:11px;color:var(--muted);}
    .sm-pick-ovr{font-size:16px !important;flex-shrink:0;}
    .sm-head{font-size:11px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--muted);padding:14px 20px 6px;}
    .sm-rate{display:flex;align-items:center;gap:8px;flex-shrink:0;}   /* r263 wear bar, then OVR */
    .sm-sub-me{display:inline-flex;align-items:center;gap:8px;}
    .sm-leave .sm-pick-name{color:var(--soft);}
    .sm-oop .sm-pick-name{color:var(--soft);}
    .sm-arrow{font-size:16px;color:var(--border);flex-shrink:0;}

    /* §122.63 sideways (body[data-wide]): the top folds into one line — title, payroll, OVR, the two bars —
       over slim sub-tabs, the rows tighten, and the season line spreads across the width. */
    @media (orientation:landscape) and (max-height:540px){
      body[data-wide] .team-top{display:grid;grid-template-columns:auto 1fr 1fr;column-gap:18px;align-items:center;padding:6px 16px 0;}
      body[data-wide] .team-top .roster-title-row{margin:0;gap:10px;justify-content:flex-start;}
      body[data-wide] .team-top .section-title{font-size:22px;letter-spacing:2px;margin:0;}
      body[data-wide] .team-top .roster-rating-card{flex-direction:row;align-items:baseline;gap:6px;padding:3px 8px;}
      body[data-wide] .team-top .rrc-value{font-size:17px !important;margin:0 !important;}
      body[data-wide] .team-top .ropt-row{margin:0 !important;}
      body[data-wide] .team-top .ropt-hint-btn{width:20px;height:20px;}
      body[data-wide] .team-top .team-subtabs{grid-column:1/-1;margin:4px 0 0;}
      body[data-wide] .team-top .team-subtab{padding:5px 4px;}
      body[data-wide] .tr-block{margin-top:4px;}
      body[data-wide] .tr-title{padding:3px 16px;}
      body[data-wide] .tr-year-sel{font-size:10px;padding:0 4px;height:18px;border-radius:5px;}   /* r351 §122.252 compact, so three rows still show */
      body[data-wide] .tr-name{padding-top:3px;padding-bottom:3px;}
      body[data-wide] .tr-ovr .rating-num{font-size:17px;}
      body[data-wide] .tr-move{padding:2px 0;}
      body[data-wide] .tr-td{flex:1 0 38px;}
      body[data-wide] .tr-c-hab{flex-basis:50px;} body[data-wide] .tr-c-whip,body[data-wide] .tr-c-avg,body[data-wide] .tr-c-ops,body[data-wide] .tr-c-era{flex-basis:42px;}
      body[data-wide] .tr-c-imp{flex-basis:46px;}
    }
  `;
  document.head.appendChild(style);
}
