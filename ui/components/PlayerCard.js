/**
 * ui/components/PlayerCard.js
 * Full player detail modal sheet.
 *
 * Triggered by tapping a player row in TeamScreen or LeagueScreen.
 * Slides up as a bottom sheet over the current screen.
 *
 * Shows:
 *   - Name, position, age, handedness, team
 *   - OVR with sub-ratings radar (placeholder until a radar chart
 *     sub-rating mode is built — Phase 13 radar pass)
 *   - Contract: salary, years remaining, expiry
 *   - Season stats (batting or pitching depending on position)
 *   - IMP trend: 7-day, 15-day, 30-day, season
 *   - Trait label
 *   - GM relationship bar
 *   - Career: the seasons before this one (§122.9), or why there are none
 *
 * Section 1.11b: No premium gating. All data shown regardless of tier.
 *
 * Usage:
 *   import { openPlayerCard, closePlayerCard } from '../components/PlayerCard.js';
 *   openPlayerCard(playerId, state);
 */

import { indieLine, playedIn } from '../../engine/IndieLeague.js';   // r361 §122.262
import { seasonName, seasonShort, leagueSeason, seasonOfYear, seasonOfEntry } from '../../engine/Seasons.js';   // r342 §122.243 the league's count
import { knownRetiring } from '../../engine/Retirement.js';   // r222 §122.101
import { statusOf } from '../../engine/PlayerStatus.js';   // r253 §122.132
import { historyOf } from '../../engine/PlayerLog.js';
import * as When from '../../engine/When.js';
import * as FreeAgency from '../../engine/FreeAgency.js';
import { formatOVR, formatAge, formatSalary, formatIMP, formatAVG, formatERA, isRookie } from '../formatters.js';   // (r343 isRookie: the banner)
import { getImpLabel, lastSeasonIMP } from '../../engine/IMPEngine.js';
import { PHASE, PLAYER_GROUP, POSITION_RULES } from '../../data/constants.js';
import { bullpenRoles, armStatus } from '../../engine/PitchingEngine.js';
import * as StateManager from '../../store/StateManager.js';
import { baseballYear } from '../../engine/PlayerFactory.js';
import { wearToday } from '../../engine/DevelopmentEngine.js';
import { primaryPos, eligibleAt, keepNeed, familiarity, pitchRoles, stretchOf } from '../../engine/Positions.js';   // r164
import { isStarred, toggleStar, canStar } from '../../engine/Starred.js';   // r274 §122.153
import * as EventBus from '../EventBus.js';
import { captainOf } from '../../engine/cards/Captain.js';   // r355 §122.256 the captain's C

// ─────────────────────────────────────────────────────────────
// OPEN / CLOSE
// ─────────────────────────────────────────────────────────────

let _currentPlayerId = null;

/**
 * openPlayerCard(playerId, state)
 * Opens the player detail modal sheet.
 *
 * @param {String} playerId
 * @param {Object} state
 */
export function openPlayerCard(playerId, state) {
  if (!playerId || !state) return;
  _injectCSS();

  _currentPlayerId = playerId;
  const player = state.players?.[playerId];
  if (!player) return;

  // Create or reuse the modal overlay
  let overlay = document.getElementById('player-card-overlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'player-card-overlay';
    overlay.className = 'modal-overlay';
  }
  // r208 on top of whatever is open (a deal sheet, the trade composer): closing it goes back there
  document.body.appendChild(overlay);

  overlay.innerHTML = `
    <div class="modal-sheet" id="player-card-sheet">
      <div class="modal-handle"></div>
      <div class="modal-header">
        <div class="modal-title">${_escape(player.name)}${captainOf(state) === playerId ? '<span class="pc-captain" title="Captain" aria-label="Captain">C</span>' : ''}</div>
        <div class="pc-head-acts">
          ${canStar(state, playerId) ? _starButton(isStarred(state, playerId)) : ''}
          <button class="modal-close" id="player-card-close">×</button>
        </div>
      </div>
      <div class="modal-divider"></div>
      <div class="player-card-body">
        ${_renderCard(player, playerId, state)}
      </div>
    </div>
  `;

  // Trigger open animation
  requestAnimationFrame(() => overlay.classList.add('open'));

  // Wire close
  document.getElementById('player-card-close')?.addEventListener('click', closePlayerCard);
  // r274 §122.153 star / unstar: the League list marks the player and can show only the starred
  const star = document.getElementById('pc-star');
  star?.addEventListener('click', () => {
    let on = false;
    StateManager.mutate(s => { on = toggleStar(s, playerId, Date.now()); });
    star.classList.toggle('on', on);
    star.setAttribute('aria-pressed', String(on));
    star.textContent = on ? '★ Starred' : '☆ Star';
    EventBus.emit('star:changed', { playerId, on });
  });
  document.getElementById('pc-hist-btn')?.addEventListener('click', (e) => {   // r253
    const list = document.getElementById('pc-hist-list');
    list.hidden = !list.hidden;
    e.currentTarget.textContent = list.hidden ? e.currentTarget.textContent.replace(/^Hide/, 'Show') : e.currentTarget.textContent.replace(/^Show/, 'Hide');
  });
  // §85 open the trade composer from this player
  document.getElementById('pc-trade')?.addEventListener('click', async () => {
    const st = StateManager.get();
    const p = st.players[playerId];
    if (!p) return;
    closePlayerCard();
    const { openTradeComposer } = await import('./TradeComposer.js');
    if (p.teamId === 'user') openTradeComposer({ ourIds: [p.id] });
    else openTradeComposer({ teamId: p.teamId, theirIds: [p.id] });
  });
  // §96 sign / claim / withdraw
  document.getElementById('pc-market')?.addEventListener('click', async (e) => {
    const kind = e.currentTarget.dataset.market;
    closePlayerCard();
    const { openSignSheet } = await import('./SignSheet.js');
    openSignSheet(playerId, kind);
  });
  overlay.addEventListener('click', e => { if (e.target === overlay) closePlayerCard(); });
}

/** r274 §122.153 the star toggle: "☆ Star", or "★ Starred" when on. */
function _starButton(on) {
  return `<button type="button" class="pc-star${on ? ' on' : ''}" id="pc-star" aria-pressed="${on}">${on ? '★ Starred' : '☆ Star'}</button>`;
}

/**
 * closePlayerCard()
 * Dismisses the player detail modal.
 */
export function closePlayerCard() {
  const overlay = document.getElementById('player-card-overlay');
  if (!overlay) return;
  overlay.classList.remove('open');
  _currentPlayerId = null;
}

// ─────────────────────────────────────────────────────────────
// RENDER
// ─────────────────────────────────────────────────────────────

function _renderCard(player, playerId, state) {
  const isPitcher    = ['SP','RP'].includes(player.pos);
  const impScores    = state.impScores?.[playerId];
  const impLast      = lastSeasonIMP(player);
  const impLabel     = impScores?.impS != null ? getImpLabel(impScores.impS) : '';
  const userRosterIds = new Set(state.userTeam?.rosterIds || []);
  const isOwnPlayer  = userRosterIds.has(playerId);

  // §96 a player no club has: on waivers, or a free agent.
  const formerly = player.onWaivers ? player._waivedBy : player._faFrom;
  const formerName = formerly === 'user' ? `${state.userTeam?.city || ''} ${state.userTeam?.nickname || ''}`.trim() : _teamName(formerly, state);
  const teamName = isOwnPlayer
    ? `${state.userTeam?.city || ''} ${state.userTeam?.nickname || ''}`.trim()
    : player.onWaivers ? `On waivers${formerName ? ` — from ${formerName}` : ''}`
    : player.group === 'freeAgent' ? `Free agent${formerName ? ` — formerly ${formerName}` : ''}`
    : _teamName(player.teamId, state);

  return `
    ${isRookie(player) ? `<!-- r343 §122.244 a rookie, at the top -->
    <div class="pc-rookie" role="note"><span class="pc-rookie-tag">Rookie</span><span>First season in the league</span></div>` : ''}
    <!-- Identity row -->
    <div class="pc-identity">
      <div class="pc-ovr-block">
        <div class="pc-ovr-num ${_ovrClass(player.ovr)}">${formatOVR(player.ovr)}</div>
        <div class="pc-ovr-label">OVR</div>
      </div>
      <div class="pc-identity-info">
        <div class="pc-pos-age">
          <span class="pc-pos">${player.pos}</span>
          <span class="pc-dot">·</span>
          <span class="pc-hand">${player.hand === 'L' ? 'Left' : 'Right'}</span>
          <span class="pc-dot">·</span>
          <span class="pc-age">${formatAge(player.dob, baseballYear(StateManager.get()))} yrs</span>
        </div>
        <div class="pc-team">${_escape(teamName)}</div>
        ${_statusLine(player, state)}
        ${_roleLine(player, state)}
        ${player.trait ? `<div class="pc-trait">${_escape(TRAIT_WORDS[player.trait] || player.trait)}</div>` : ''}
        ${(player.allStarSeasons || []).length ? `<div class="pc-trait" style="color:#c9971c;">★ ${player.allStarSeasons.length > 1 ? `${player.allStarSeasons.length}× ` : ''}All-Star${(player.allStarMvps || []).length ? ` · ${player.allStarMvps.length > 1 ? `${player.allStarMvps.length}× ` : ''}ASG MVP` : ''}</div>` : ''}
      </div>
    </div>

    <!-- r172 Contract, at the top (a free agent: what they're asking) -->
    ${player.group === 'freeAgent' ? _renderAsk(player, state) : _renderContract(player, state)}

    <!-- r160 §122.32 our players' wear (r161 §122.33 pitchers too: the arm's workload, and today's arm);
         r174 near the top, the full bar and the word (the Team screen shows the bar only) -->
    ${isOwnPlayer && player.group !== PLAYER_GROUP.IL ? _renderWear(player, isPitcher, state) : ''}

    <!-- Sub-ratings -->
    ${_renderSubRatings(player, isPitcher)}

    <!-- r164 §122.35 where a hitter plays: eligible, working toward, practiced -->
    ${!isPitcher ? _renderPositions(player, state, isOwnPlayer) : _renderRoles(player, state, isOwnPlayer)}

    <!-- Season stats -->
    ${_renderStats(player, isPitcher, state)}

    <!-- §122.9 career: the seasons before this one, or why there are none -->
    ${_renderCareer(player, isPitcher)}

    <!-- IMP trend -->
    ${_renderImpTrend(impScores, impLabel, impLast)}

    <!-- GM relationship (own players only) -->
    ${isOwnPlayer ? _renderRelationship(player) : ''}


    <!-- r253 §122.132 what's happened to them with us: behind a button -->
    ${_renderHistory(player, state)}

    <!-- §85 trade talks: start from any player's card -->
    ${_tradeButton(player, state)}
    <!-- §96 sign a free agent, or claim a player off waivers -->
    ${_marketButton(player, state)}
  `;
}

/** r253 §122.132 a status now (hurt, suspended, resting, away training …): one line, red (amber: playing through it). */
function _statusLine(player, state) {
  const st = statusOf(state, player);
  return st ? `<div class="pc-status pc-status-${st.tone}">${_escape(st.full)}</div>` : '';
}

/** r253 §122.132 the History: rests and time out, training and how it went, lessons, injuries — behind a button. */
function _renderHistory(player, state) {
  const h = historyOf(state, player);
  if (!h.length) return '';
  const now = Date.now();
  return `<div class="pc-section pc-history">
      <button type="button" class="pc-hist-btn" id="pc-hist-btn">Show history (${h.length})</button>
      <div class="pc-hist-list" id="pc-hist-list" hidden>
        ${h.map(x => `<div class="pc-hist-row"><span class="pc-hist-when">${_escape(When.agoDay(x.at, now))}</span><span class="pc-hist-what">${_escape(x.text)}</span></div>`).join('')}
      </div>
    </div>`;
}

/** §96 what a free agent asks of us. */
function _renderAsk(player, state) {
  const t = FreeAgency.termsFor(state, player);
  const years = t.years || 1;
  return `
    <div class="pc-section">
      <div class="pc-section-label">Asking</div>
      <div class="pc-contract-row">
        <div class="pc-contract-salary">${formatSalary(t.salary)}/yr</div>
        <div class="pc-contract-status">${years} year${years === 1 ? '' : 's'}${t.bonus ? ` · ${formatSalary(t.bonus)} bonus` : ''}</div>
      </div>
      ${Number.isFinite(player._faSince) ? `<div class="pc-ask-note">Unsigned for ${_daysText(Math.max(0, Math.floor((Date.now() - player._faSince) / 86_400_000)))}${years === 1 && state.phase !== PHASE.OFFSEASON ? ' · paid only for the days on a roster' : ''}</div>` : ''}
    </div>`;
}

/**
 * r154 A reliever's bullpen role (the Team screen lists the pen by rating, so
 * the role lives here): the manager's roles from PitchingEngine.bullpenRoles —
 * closer, setup, middle, long. An arm on the pitcher bench is a reserve.
 */
const ROLE_WORDS = { closer: 'Closer', setup: 'Setup', middle: 'Middle relief', long: 'Long relief' };
function _roleLine(player, state) {
  if (![PLAYER_GROUP.BULLPEN, PLAYER_GROUP.PITCHER_BENCH].includes(player.group)) return '';
  const team = player.teamId === 'user' ? state.userTeam : (state.leagueTeams || []).find(t => t.id === player.teamId);
  if (!team) return '';
  const role = ROLE_WORDS[bullpenRoles(team, state.players || {}).roleOf[player.id]];
  if (!role) return '';
  const reserve = player.group === PLAYER_GROUP.PITCHER_BENCH;
  return `<div class="pc-role"><span class="pc-role-label">Bullpen role</span> ${reserve ? `Reserve · ${role.toLowerCase()}` : role}</div>`;
}

const TRAIT_WORDS = { youngGun: 'Young gun', clubhouseLeader: 'Clubhouse leader', veteran: 'Veteran', volatile: 'Volatile', consistent: 'Consistent' };
const _daysText = (d) => (d === 0 ? 'less than a day' : `${d} day${d === 1 ? '' : 's'}`);

const ORIGIN_NOTE = {
  rookie:      'First season in the league: no league record yet. The ratings are our scouts\' projection.',
  overseas:    'Played professionally overseas: no league record. The ratings are our scouts\' estimate.',
  independent: 'Came up through independent ball: little or no league record. The ratings are mostly our scouts\' estimate.',
};

/** §122.9 the seasons before this one (no clubs, just the numbers), with the career line. */
function _renderCareer(player, isPitcher) {
  const log = (player.seasonLog || []).filter(e => e?.stats);
  const note = ORIGIN_NOTE[player.origin] || '';
  if (!log.length) {
    return note ? `<div class="pc-section"><div class="pc-section-label">Career</div><div class="pc-origin-note">${_escape(note)}</div></div>` : '';
  }
  const f3 = (x) => x.toFixed(3).replace(/^0/, '');
  const ipText = (ip) => `${Math.floor(ip + 1e-6)}.${Math.round(((ip + 1e-6) % 1) * 3)}`;
  const tot = {};
  for (const e of log) if (!e.ind) for (const [k, v] of Object.entries(e.stats)) if (typeof v === 'number') tot[k] = (tot[k] || 0) + v;   // (r361 the league's seasons: not the independent league's)
  const head = isPitcher ? ['Season', 'G', 'IP', 'W-L', 'ERA', 'K', 'SV'] : ['Season', 'G', 'AB', 'AVG', 'HR', 'RBI', 'SB', 'OPS'];   // (r342 §122.243 the league's count)
  const row = (label, st) => {
    if (isPitcher) {
      const era = st.ip ? (9 * (st.er || 0) / st.ip).toFixed(2) : '—';
      return [label, st.g || 0, st.ip ? ipText(st.ip) : '0.0', `${st.w || 0}-${st.l || 0}`, era, st.k || 0, st.sv || 0];
    }
    const pa = (st.ab || 0) + (st.bb || 0) + (st.hbp || 0) + (st.sf || 0);
    const ops = st.ab ? f3(((st.h || 0) + (st.bb || 0) + (st.hbp || 0)) / Math.max(1, pa) + (st.tb || 0) / st.ab) : '—';
    return [label, st.g || 0, st.ab || 0, st.ab ? f3((st.h || 0) / st.ab) : '—', st.hr || 0, st.rbi || 0, st.sb || 0, ops];
  };
  const rows = [...log].reverse().map(e => row(`S${seasonOfEntry(StateManager.get(), e) ?? '—'}${e.ind ? ' Ind.' : ''}`, e.stats));   // r361 §122.262 a season in the independent league
  const lgSeasons = log.filter(e => !e.ind).length;
  const cells = (xs, cls = '') => `<tr class="${cls}">${xs.map(x => `<td>${_escape(String(x))}</td>`).join('')}</tr>`;
  return `
    <div class="pc-section">
      <div class="pc-section-label">Career · ${lgSeasons} season${lgSeasons === 1 ? '' : 's'}</div>
      <div class="pc-career-wrap">
        <table class="pc-career">
          <thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(r => cells(r)).join('')}${cells(row('Total', tot), 'pc-career-tot')}</tbody>
        </table>
      </div>
      ${log.some(e => e.ind) ? `<div class="pc-origin-note">Ind.: a season in the independent league (not in the total).</div>` : ''}
      ${note ? `<div class="pc-origin-note">${_escape(note)}</div>` : ''}
    </div>`;
}

/** §96 Sign (free agent), Put In a Claim / Withdraw Claim (waivers). */
function _marketButton(player, state) {
  if (player.group === 'freeAgent') return `<button class="pc-trade-btn" id="pc-market" data-market="sign">Sign Free Agent</button>`;
  if (player.onWaivers && player._waivedBy !== 'user') {
    return player._userClaim
      ? `<button class="pc-trade-btn" id="pc-market" data-market="withdraw">Withdraw Our Claim</button>`
      : `<button class="pc-trade-btn" id="pc-market" data-market="claim">Put In a Claim</button>`;
  }
  return '';
}

/** "Shop this player" on ours; "Ask about this player" on another club's. */
function _tradeButton(player, state) {
  const ours = player.teamId === 'user';
  const theirs = (state.leagueTeams || []).some(t => t.id === player.teamId);
  if (!ours && !theirs) return '';
  return `<button class="pc-trade-btn" id="pc-trade" data-trade-player="${player.id}">${ours ? 'Shop This Player' : 'Ask About This Player'}</button>`;
}

function _renderSubRatings(player, isPitcher) {
  const sub = player.subRatings || {};
  const ratings = isPitcher
    ? [
        { label: 'Stuff',    val: sub.stuff    ?? 0 },
        { label: 'Control',  val: sub.control  ?? 0 },
        { label: 'Stamina',  val: sub.stamina  ?? 0 },
      ]
    : [
        { label: 'Contact',  val: sub.contact  ?? 0 },
        { label: 'Power',    val: sub.power    ?? 0 },
        { label: 'Speed',    val: sub.speed    ?? 0 },
        ...(sub.defense != null ? [{ label: 'Defense', val: sub.defense }] : []),   // r205 §122.83
      ];

  const bars = ratings.map(r => `
    <div class="pc-subr-row">
      <div class="pc-subr-label">${r.label}</div>
      <div class="pc-subr-bar-wrap">
        <div class="pc-subr-bar-fill" style="width:${r.val}%;"></div>
      </div>
      <div class="pc-subr-val">${Math.round(r.val)}</div>
    </div>
  `).join('');

  return `
    <div class="pc-section">
      <div class="pc-section-label">Ratings</div>
      ${bars}
    </div>
  `;
}

/**
 * r160 §122.32 how worn down one of our players is: the meter (full and green when fresh, shrinking
 * toward the left as it builds — r161), the word, what it means now. r161 §122.33 pitchers too (the
 * arm's workload, and how the arm is today), and what age does to it.
 */
const WEAR_LINES = {
  fresh:  'Rested and ready.',
  fine:   'Holding up fine.',
  tiring: 'Starting to wear down. A day off soon keeps it from reaching the bat.',
  tired:  'The bat has slowed a little, and injuries come more often. A day off clears it.',
  worn:   'Worn down: the bat is slower and the injury risk is up. A day off clears it.',
};
const ARM_LINES = {
  fresh:  'The arm is fresh.',
  fine:   'The arm is holding up.',
  tiring: 'The workload is building. Rest soon keeps it from reaching the stuff.',
  tired:  'The stuff and control have slipped a little, and a tired arm gets hurt more often. Rest brings it back.',
  worn:   'Worn down: the stuff is short and the injury risk is up. Rest brings it back.',
};
function _armToday(player, now) {
  const a = armStatus(player, now);
  if (player.pos === 'SP' && player.group === PLAYER_GROUP.STARTING_PITCHERS) {
    const last = (player.arm || []).filter(o => o.start && o.at <= now).map(o => Math.floor((now - o.at) / 86_400_000)).sort((x, y) => x - y)[0];
    return last == null ? 'Today: ready for the next turn.' : `Today: last start ${last === 0 ? 'today' : last === 1 ? 'yesterday' : `${last} days ago`}.`;
  }
  return a.status === 'down' ? 'Today: resting, after pitching recently.' : a.status === 'tired' ? 'Today: available, but pitched yesterday.' : 'Today: ready.';
}
function _renderWear(player, isPitcher, state) {
  const now = Date.now();
  // r259 §122.138 the bar as the Team screen shows it (a reliever's reads today's arm too), and why
  const w = wearToday(player, now);
  let note;
  if (w.today) note = `Today: ${w.why || 'pitched recently.'} ${w.today === 'down' ? 'Resting today: not available to pitch.' : 'Available, but tires sooner.'}`;
  else if (isPitcher) note = `${_armToday(player, now)} ${ARM_LINES[w.level]}`;
  else {
    const caught = (state.userTeam?.lineupSlots || []).some(s => s.slot === 'C' && s.playerId === player.id);
    note = `${w.straight ? `${caught ? 'Caught' : 'Started'} ${w.straight} straight. ` : ''}${WEAR_LINES[w.level]}`;
  }
  return `
    <div class="pc-section">
      <div class="pc-section-label">Wear</div>
      <div class="pc-wear pc-wear-${w.level}">
        <div class="pc-subr-bar-wrap"><div class="pc-wear-fill" style="width:${Math.max(4, Math.round(w.left * 100))}%;"></div></div>
        <div class="pc-wear-word">${w.word}</div>
      </div>
      <div class="pc-ask-note">${note}</div>
    </div>`;
}

/**
 * r164 §122.35 a hitter's positions: each eligible one with this season's starts (and, ours, what
 * keeping it takes), and each he's working toward (starts of the ten, practiced or not).
 */
function _renderPositions(player, state, ours) {
  const s = player.positions || {};
  const starts = s.starts || {};
  const inSeason = [PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK].includes(state.phase);
  const rows = [];
  const primary = primaryPos(player);
  const elig = eligibleAt(player);
  const order = [primary, ...elig.filter(x => x !== primary)].filter(x => x && x !== 'DH' || x === primary);
  for (const x of order) {
    const n = starts[x] || 0;
    const need = ours && inSeason && x !== primary ? keepNeed(player, x) : 0;
    const note = x === primary ? 'primary' : need > 0 ? `needs ${need} more start${need === 1 ? '' : 's'} to keep it` : 'eligible';
    rows.push(`<div class="pc-pos-row"><span class="pc-pos-name">${x}</span><span class="pc-pos-note${need > 0 ? ' risk' : ''}">${note}</span><span class="pc-pos-n">${inSeason ? `${n} start${n === 1 ? '' : 's'}` : ''}</span></div>`);
  }
  if (ours) {
    const learning = new Set([...Object.keys(starts), ...Object.keys(s.fam || {})].filter(x => x !== 'DH' && !elig.includes(x)));
    for (const x of learning) {
      const n = starts[x] || 0, fam = familiarity(player, x) > 0;
      rows.push(`<div class="pc-pos-row learn"><span class="pc-pos-name">${x}</span><span class="pc-pos-note">${fam ? 'practiced' : 'learning'}</span><span class="pc-pos-n">${n} of 10 starts</span></div>`);
    }
  }
  return `
    <div class="pc-section">
      <div class="pc-section-label">Positions</div>
      ${rows.join('')}
      ${primary === 'DH' && !elig.length ? '<div class="pc-ask-note">A designated hitter: no fielding position.</div>' : ''}
    </div>`;
}

/**
 * r167 §122.35 a pitcher's roles: SP and RP — each held (with this season's starts / relief outings),
 * or in progress for ours ("RP: 3 of 5 relief outings"); how stretched out he is when short of a
 * starter's length.
 */
function _renderRoles(player, state, ours) {
  const s = player.positions || {}, roles = pitchRoles(player), primary = primaryPos(player);
  const inSeason = [PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK].includes(state.phase);
  const P = POSITION_RULES.pitch;
  const n = { SP: s.starts || 0, RP: s.relief || 0 }, word = { SP: 'start', RP: 'relief outing' };
  const rows = [];
  for (const r of [primary, ...roles.filter(x => x !== primary)]) {
    rows.push(`<div class="pc-pos-row"><span class="pc-pos-name">${r}</span><span class="pc-pos-note">${r === primary ? 'primary' : 'eligible'}</span><span class="pc-pos-n">${inSeason ? `${n[r]} ${word[r]}${n[r] === 1 ? '' : 's'}` : ''}</span></div>`);
  }
  if (ours) for (const r of ['SP', 'RP'].filter(x => !roles.includes(x) && n[x] > 0)) {
    rows.push(`<div class="pc-pos-row learn"><span class="pc-pos-name">${r}</span><span class="pc-pos-note">learning</span><span class="pc-pos-n">${n[r]} of ${r === 'SP' ? P.gainStarts : P.gainRelief} ${word[r]}s</span></div>`);
  }
  const st = stretchOf(player);
  return `
    <div class="pc-section">
      <div class="pc-section-label">Roles</div>
      ${rows.join('')}
      ${st < 3 ? `<div class="pc-ask-note">${st === 0 ? 'Not stretched out: as a starter, a few innings at most.' : `Stretched out ${st} of 3: a start runs short.`}</div>` : ''}
    </div>`;
}

function _renderStats(player, isPitcher, state) {
  // During spring training the season line is empty — read springStats instead,
  // and label the block clearly so it's never mistaken for regular-season stats.
  const inSpring = state?.phase === PHASE.SPRING_TRAINING;
  const s = (inSpring ? player.springStats : player.stats) || {};
  const label = inSpring ? 'Spring Training Stats' : 'Season Stats';
  const springBadge = inSpring
    ? `<span style="display:inline-block;margin-left:8px;padding:2px 7px;border-radius:5px;background:#F5A524;color:#1a1a1a;font-size:9px;font-weight:800;letter-spacing:1px;vertical-align:middle;">SPRING TRAINING</span>`
    : '';
  // r361 §122.262 the independent league: where the unsigned play (and a player let go goes on playing), its own block
  const ind = indieLine(player, inSpring ? 'spring' : 'season');
  const indBlock = playedIn(ind) ? _statsBlock(ind, isPitcher, `Independent League${inSpring ? ' · Spring' : ''}`, '') : '';
  const own = (s.g || 0) > 0 || (s.ab || 0) > 0 || (s.ip || 0) > 0;
  return (own || !indBlock ? _statsBlock(s, isPitcher, label, springBadge) : '') + indBlock;
}

function _statsBlock(s, isPitcher, label, badge) {
  if (isPitcher) {
    const era  = s.ip ? ((s.er||0) / s.ip * 9).toFixed(2) : '—';
    const whip = s.ip ? (((s.h_allowed||0) + (s.bb||0)) / s.ip).toFixed(2) : '—';
    const ip   = s.ip ? `${Math.floor(s.ip + 1e-6)}.${Math.round(((s.ip + 1e-6) % 1) * 3)}` : '—';
    return `
      <div class="pc-section">
        <div class="pc-section-label">${label}${badge}</div>
        <div class="pc-stats-grid">
          ${_statCell('ERA', era)}
          ${_statCell('WHIP', whip)}
          ${_statCell('IP', ip)}
          ${_statCell('W', s.w ?? '—')}
          ${_statCell('K', s.k ?? '—')}
          ${_statCell('SV', s.sv ?? '—')}
        </div>
      </div>
    `;
  }

  const avg = s.ab ? formatAVG(s.h||0, s.ab||0) : '.---';
  const ops = s.ab ? _calcOPS(s) : '---';
  return `
    <div class="pc-section">
      <div class="pc-section-label">${label}${badge}</div>
      <div class="pc-stats-grid">
        ${_statCell('AVG', avg)}
        ${_statCell('OPS', ops)}
        ${_statCell('HR',  s.hr  ?? '—')}
        ${_statCell('RBI', s.rbi ?? '—')}
        ${_statCell('R',   s.r   ?? '—')}
        ${_statCell('SB',  s.sb  ?? '—')}
      </div>
    </div>
  `;
}

function _renderImpTrend(impScores, impLabel, impLast = null) {
  if (!impScores && impLast == null) return '';

  // §122.9 the windows are days; last season's comes from the season log.
  const windows = [
    { label: '7 days',      val: impScores?.imp7  },
    { label: '15 days',     val: impScores?.imp15 },
    { label: '30 days',     val: impScores?.imp30 },
    { label: 'Season',      val: impScores?.impS  },
    { label: 'Last season', val: impLast },
  ];

  const cells = windows.map(w => {
    if (w.val === null || w.val === undefined) return `<div class="pc-imp-cell"><div class="pc-imp-val muted">—</div><div class="pc-imp-win">${w.label}</div></div>`;
    const cls = w.val > 0 ? 'positive' : w.val < 0 ? 'negative' : '';
    const txt = w.val > 0 ? `+${w.val.toFixed(1)}` : w.val.toFixed(1);
    return `
      <div class="pc-imp-cell">
        <div class="pc-imp-val ${cls}">${txt}</div>
        <div class="pc-imp-win">${w.label}</div>
      </div>
    `;
  }).join('');

  return `
    <div class="pc-section">
      <div class="pc-section-label">Impact${impLabel ? ` · ${impLabel}` : ''}</div>
      <div class="pc-imp-grid">${cells}</div>
    </div>
  `;
}

function _renderContract(player, state) {
  const season    = state.seasonNum || 1;
  const yearsLeft = (player.contractExpiry || season) - season;
  const status    = yearsLeft <= 0 ? 'Expiring' : yearsLeft === 1 ? '1 year left' : `${yearsLeft} years left`;
  const statusCls = yearsLeft <= 0 ? 'danger' : yearsLeft <= 1 ? 'warn' : '';

  return `
    <div class="pc-section">
      <div class="pc-section-label">Contract</div>
      <div class="pc-contract-row">
        <div class="pc-contract-salary">${formatSalary(player.contractSalary)}/yr</div>
        <div class="pc-contract-status ${statusCls}">${status}</div>
      </div>
      ${knownRetiring(state, player) ? '<div class="pc-contract-status danger" style="margin-top:6px;">Retiring after the season</div>' : ''}
    </div>
  `;
}

function _renderRelationship(player) {
  const rel     = player.gmRelationship ?? 50;
  const relLabel = rel >= 70 ? 'Strong' : rel <= 30 ? 'Strained' : 'Neutral';
  const barColor = rel >= 70 ? 'var(--accent2)' : rel <= 30 ? 'var(--danger)' : 'var(--accent)';

  return `
    <div class="pc-section">
      <div class="pc-section-label">GM Relationship</div>
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="font-size:13px;">${relLabel}</div>
        <div style="flex:1;background:var(--surface2);height:6px;border-radius:3px;overflow:hidden;">
          <div style="width:${rel}%;height:100%;background:${barColor};border-radius:3px;transition:width .4s;"></div>
        </div>
      </div>
    </div>
  `;
}

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

function _statCell(label, val) {
  return `
    <div class="pc-stat-cell">
      <div class="pc-stat-val">${val}</div>
      <div class="pc-stat-label">${label}</div>
    </div>
  `;
}

function _calcOPS(s) {
  if (!s.ab) return '.000';
  const pa  = (s.ab||0) + (s.bb||0);
  if (!pa) return '.000';
  const obp = ((s.h||0) + (s.bb||0)) / pa;
  const tb  = (s.h||0) - (s.doubles||0) - (s.hr||0) + ((s.doubles||0)*2) + ((s.hr||0)*4);
  const slg = tb / s.ab;
  return (obp + slg).toFixed(3).replace(/^0/,'');
}

function _ovrClass(ovr) {
  if (ovr >= 80) return 'elite';
  if (ovr >= 70) return 'good';
  if (ovr >= 60) return 'avg';
  return 'poor';
}

function _teamName(teamId, state) {
  if (!teamId || teamId === 'user') return '';
  const t = (state.leagueTeams || []).find(t => t.id === teamId);
  return t?.name || teamId;
}

function _escape(str) {
  return String(str || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ─────────────────────────────────────────────────────────────
// CSS
// ─────────────────────────────────────────────────────────────

let _cssInjected = false;
function _injectCSS() {
  if (_cssInjected) return;
  _cssInjected = true;
  const style = document.createElement('style');
  style.textContent = `
    .pc-trade-btn{display:block;width:100%;margin:16px 0 4px;padding:12px;border-radius:12px;border:1px solid var(--border);background:var(--surface2);color:var(--text);font:inherit;font-size:14px;font-weight:600;cursor:pointer;}
    .player-card-body{overflow-y:auto;padding:0 20px 32px;flex:1;min-height:0;}
    .pc-identity{display:flex;align-items:flex-start;gap:12px;margin-bottom:16px;}
    /* r343 §122.244 a rookie, prominently at the top */
    .pc-rookie{display:flex;align-items:center;gap:8px;margin:0 0 12px;padding:8px 10px;border-radius:8px;
      background:rgba(59,130,246,.14);border:1px solid rgba(59,130,246,.45);color:var(--text);font-size:12px;font-weight:600;}
    .pc-rookie-tag{background:#3b82f6;color:#fff;font-size:11px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;padding:2px 7px;border-radius:4px;}
    .pc-ovr-block{text-align:center;flex-shrink:0;background:var(--surface2);
      border-radius:10px;padding:8px 12px;border:1px solid var(--border);}
    .pc-ovr-num{font-family:'Bebas Neue',sans-serif;font-size:36px;line-height:1;}
    .pc-ovr-num.elite{color:var(--text);}
    .pc-ovr-num.good{color:var(--text);}
    .pc-ovr-num.avg{color:var(--soft);}
    .pc-ovr-num.poor{color:var(--danger);}
    .pc-ovr-label{font-size:9px;font-weight:700;letter-spacing:1.5px;
      text-transform:uppercase;color:var(--muted);}
    .pc-identity-info{flex:1;min-width:0;}
    .pc-pos-age{font-size:12px;color:var(--muted);display:flex;gap:5px;flex-wrap:wrap;margin-bottom:3px;}
    .pc-pos{font-weight:700;color:var(--text);}
    .pc-dot{color:var(--border);}
    .pc-team{font-size:13px;color:var(--soft);margin-bottom:3px;}
    .pc-role{font-size:13px;font-weight:700;color:var(--text);margin-bottom:3px;}
    .pc-role-label{font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:var(--muted);margin-right:4px;}
    .pc-career-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;max-height:220px;overflow-y:auto;}
    .pc-career{width:100%;border-collapse:collapse;font-size:11px;font-variant-numeric:tabular-nums;}
    .pc-career th{font-size:9px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;color:var(--muted);text-align:right;padding:3px 5px;position:sticky;top:0;background:var(--surface);}
    .pc-career td{text-align:right;padding:3px 5px;color:var(--text);border-top:1px solid var(--border);white-space:nowrap;}
    .pc-career th:first-child,.pc-career td:first-child{text-align:left;}
    .pc-career-tot td{font-weight:800;}
    .pc-origin-note{font-size:12px;color:var(--soft);line-height:1.45;margin-top:6px;}
    .pc-ask-note{font-size:12px;color:var(--muted);margin-top:4px;}
    .pc-pos-row{display:flex;align-items:baseline;gap:10px;padding:3px 0;font-size:13px;}
    .pc-pos-name{font-weight:800;min-width:30px;}
    .pc-pos-note{flex:1;color:var(--soft);}
    .pc-pos-note.risk{color:#d49b00;font-weight:600;}
    .pc-pos-row.learn .pc-pos-note{color:#3b82f6;}
    .pc-pos-n{color:var(--muted);font-size:12px;}
    .pc-wear{display:flex;align-items:center;gap:10px;}
    .pc-wear-fill{height:100%;border-radius:3px;background:#34C97A;}
    .pc-wear-word{font-size:12px;font-weight:700;min-width:70px;text-align:right;color:var(--soft);}
    .pc-wear-tiring .pc-wear-fill{background:#e0a800;} .pc-wear-tiring .pc-wear-word{color:#d49b00;}
    .pc-wear-tired .pc-wear-fill{background:#f97316;} .pc-wear-tired .pc-wear-word{color:#f97316;}
    .pc-wear-worn .pc-wear-fill{background:var(--danger);} .pc-wear-worn .pc-wear-word{color:var(--danger);}
    .pc-farm-badge{font-size:10px;font-weight:700;color:var(--text);
      background:var(--chip-accent-bg);padding:1px 6px;border-radius:4px;display:inline-block;}
    .pc-trait{font-size:11px;color:var(--muted);font-style:italic;margin-top:2px;}
    .pc-section{margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border);}
    .pc-head-acts{display:flex;align-items:center;gap:10px;}
    /* r355 §122.256 the captain's C, beside the name */
    .pc-captain{display:inline-flex;align-items:center;justify-content:center;margin-left:8px;width:22px;height:22px;border-radius:6px;
      border:1.5px solid var(--accent-ink);color:var(--accent-ink);font-family:'DM Sans',sans-serif;font-size:13px;font-weight:800;letter-spacing:0;vertical-align:3px;}
    .pc-star{padding:5px 10px;border-radius:999px;border:1px solid var(--border);background:transparent;color:var(--muted);font:inherit;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;}
    .pc-star.on{border-color:#e0a800;color:#e0a800;}
    .pc-status{font-size:12px;font-weight:700;margin-top:4px;} .pc-status-bad{color:var(--danger);} .pc-status-warn{color:#d49b00;}
    .pc-hist-btn{display:block;width:100%;padding:10px;border-radius:10px;border:1px solid var(--border);background:transparent;color:var(--text);font:inherit;font-size:13px;font-weight:600;cursor:pointer;}
    .pc-hist-list{margin-top:10px;}
    .pc-hist-row{display:flex;gap:10px;padding:6px 2px;border-bottom:1px solid var(--border);font-size:13px;}
    .pc-hist-row:last-child{border-bottom:none;}
    .pc-hist-when{flex:0 0 92px;color:var(--muted);font-size:12px;}
    .pc-hist-what{flex:1;color:var(--text);}
    .pc-section:last-child{border-bottom:none;}
    .pc-section-label{font-size:10px;font-weight:700;letter-spacing:2px;
      text-transform:uppercase;color:var(--muted);margin-bottom:8px;}
    .pc-subr-row{display:flex;align-items:center;gap:8px;margin-bottom:5px;}
    .pc-subr-label{font-size:11px;color:var(--muted);width:52px;flex-shrink:0;}
    .pc-subr-bar-wrap{flex:1;background:var(--surface2);height:6px;border-radius:3px;overflow:hidden;}
    .pc-subr-bar-fill{height:100%;background:var(--accent-bar);border-radius:3px;transition:width .4s;}
    .pc-subr-val{font-size:12px;font-weight:700;color:var(--text);width:24px;text-align:right;flex-shrink:0;}
    .pc-stats-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;}
    .pc-stat-cell{background:var(--surface2);border-radius:8px;padding:8px;text-align:center;}
    .pc-stat-val{font-family:'Bebas Neue',sans-serif;font-size:22px;color:var(--text);}
    .pc-stat-label{font-size:9px;font-weight:700;letter-spacing:1px;
      text-transform:uppercase;color:var(--muted);margin-top:2px;}
    .pc-imp-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;}
    .pc-imp-cell{background:var(--surface2);border-radius:8px;padding:8px;text-align:center;}
    .pc-imp-val{font-family:'DM Mono',monospace;font-size:14px;font-weight:700;color:var(--text);}
    .pc-imp-val.positive{color:var(--text);}
    .pc-imp-val.negative{color:var(--danger);}
    .pc-imp-val.muted{color:var(--muted);}
    .pc-imp-win{font-size:9px;color:var(--muted);margin-top:3px;font-weight:600;white-space:nowrap;}
    .pc-contract-row{display:flex;align-items:center;justify-content:space-between;}
    .pc-contract-salary{font-size:15px;font-weight:700;color:var(--text);}
    .pc-contract-status{font-size:12px;color:var(--muted);font-weight:600;}
    .pc-contract-status.danger{color:var(--danger);}
    .pc-contract-status.warn{color:#f97316;}
  `;
  document.head.appendChild(style);
}
