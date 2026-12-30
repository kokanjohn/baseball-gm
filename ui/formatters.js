/**
 * ui/formatters.js
 * Display formatting utilities and team color application.
 *
 * This is the first UI file loaded. All other UI modules import from here.
 * No game logic — pure display transformation and DOM styling.
 *
 * Rules:
 *   - No state imports. All functions accept plain values, return strings or void.
 *   - applyTeamColors() is the single place CSS variables are set. Nothing else
 *     calls setProperty for team colors.
 *   - formatMoney() is the canonical money display function. Every dollar value
 *     in the UI goes through here — never format money inline.
 *   - All functions are exported individually — no default export.
 *
 * Color system:
 *   primaryColor  → --accent, --accent-bar, --chip-accent-bg, --accent-txt
 *   secondaryColor → --accent2, --accent2-txt
 *   Both stored as COLOR_PALETTE id strings in state.settings.
 *   applyTeamColors() looks up the correct hex for the active theme automatically.
 */

import { COLOR_PALETTE, COLOR_PRIMARY_DEFAULT, COLOR_SECONDARY_DEFAULT, REGULAR_SEASON_GAME_COUNT, OWNER_PATIENCE } from '../data/constants.js';
import { computeAge } from '../engine/PlayerFactory.js';
import { teamRating } from '../engine/RosterEngine.js';

// ─────────────────────────────────────────────────────────────
// MONEY FORMATTING
// ─────────────────────────────────────────────────────────────

/**
 * formatMoney(amountK)
 * Canonical money display. All values stored in $K internally.
 *   < 1000K  → "$XXK"    e.g. $350K
 *   >= 1000K → "$X.XM"   e.g. $1.2M, $12M, $35M
 *
 * @param {Number} amountK  — value in thousands
 * @returns {String}
 */
export function formatMoney(amountK) {
  if (amountK === null || amountK === undefined) return '—';
  if (amountK < 0) return `-${formatMoney(Math.abs(amountK))}`;
  if (amountK >= 1000) {
    const millions = amountK / 1000;
    // Show one decimal only if needed (e.g. $1.2M but $12M not $12.0M)
    const formatted = millions % 1 === 0
      ? millions.toFixed(0)
      : millions.toFixed(1);
    return `$${formatted}M`;
  }
  return `$${Math.round(amountK)}K`;
}

// ─────────────────────────────────────────────────────────────
// TEAM METRICS — shared by the Dashboard bars and the decision effects panel
// (§63) so both always show identical numbers and colours.
// ─────────────────────────────────────────────────────────────

/** Bar colour for a 0–100 metric (Dashboard thresholds). */
export function metricBarColor(val) {
  if (val >= 70) return '#22C55E';
  if (val >= 50) return '#F5D253';
  if (val >= 35) return '#f97316';
  return '#EF4444';
}

/** Team rating shown on the Dashboard: mean OVR of healthy rostered players. */
export function computeRosterOvr(state) {
  return state ? teamRating(state, 'user') : 0;   // §95 one definition (RosterEngine)
}

/**
 * r446 §122.346 the owner's win target, as the GM should always see it (Dashboard, the owner's card):
 * { target, wins, played, pace (projected wins, once OWNER_PATIENCE.paceAfterGames are played), need (wins still to get),
 *   tone ('good' | 'close' | 'behind' | null), line (the short words) }. Null with no target.
 */
export function winTargetInfo(state) {
  const u = state?.userTeam || {};
  const target = u._ownerWinTarget;
  if (!Number.isFinite(target)) return null;
  const spring = state.phase === 'SPRING_TRAINING';
  const wins = spring ? 0 : (u.wins || 0), played = spring ? 0 : (u.wins || 0) + (u.losses || 0);
  const left = Math.max(0, REGULAR_SEASON_GAME_COUNT - played);
  const need = Math.max(0, target - wins);
  const pace = played >= OWNER_PATIENCE.paceAfterGames ? Math.round(wins / played * REGULAR_SEASON_GAME_COUNT) : null;
  const over = !spring && left === 0;
  let tone = null, line;
  if (spring || played === 0) line = 'this season';
  else if (over) { tone = wins >= target ? 'good' : wins >= target - 3 ? 'close' : 'behind'; line = wins >= target ? 'Met' : `Missed by ${target - wins}`; }
  else if (need > left) { tone = 'behind'; line = 'Out of reach'; }
  else if (pace == null) { line = `Need ${need}`; }
  else { tone = pace >= target ? 'good' : pace >= target - 4 ? 'close' : 'behind'; line = `Pace ${pace}`; }
  // r448 §122.348 on the owner's hot seat this season (OwnerJudge): the target is the one that keeps the job
  const hot = !!(state.ownerJudge?.hotSeat && state.ownerJudge.hotSeat.season === (state.seasonNum || 1));
  return { target, wins, played, pace, need, tone, line, hot, moneyWarned: !!state.ownerJudge?.money?.warnedMs };
}

/** Snapshot of every metric a card decision can move. */
export function snapshotMetrics(state) {
  const t   = state?.userTeam || {};
  const fin = t.finances || {};
  return {
    rating:      computeRosterOvr(state),
    morale:      t.morale     ?? 50,
    atmosphere:  t.atmosphere ?? 50,
    ownerTrust:  t.ownerTrust ?? 60,
    funds:       fin.funds || 0,                                   // §78 Club Funds
    fundsScale:  Math.max(1, (fin.payrollTarget || 0) * 0.25),      // a quarter of the payroll target fills the bar
  };
}

/**
 * formatMoneySigned(amountK)
 * Like formatMoney but prefixes + for positive values.
 * Used for payroll delta displays (e.g. "+$1.2M" or "-$350K").
 *
 * @param {Number} amountK
 * @returns {String}
 */
export function formatMoneySigned(amountK) {
  if (!amountK) return '$0K';
  return amountK > 0 ? `+${formatMoney(amountK)}` : formatMoney(amountK);
}

// ─────────────────────────────────────────────────────────────
// PLAYER / GAME FORMATTING
// ─────────────────────────────────────────────────────────────

/**
 * formatOVR(ovr)
 * Formats an OVR number for display. Returns em-dash for null/undefined.
 *
 * @param {Number|null} ovr
 * @returns {String}
 */
export function formatOVR(ovr) {
  if (ovr === null || ovr === undefined) return '—';
  return String(Math.round(ovr));
}

/**
 * formatRecord(wins, losses)
 * Formats a win-loss record. Returns "0–0" for nulls.
 *
 * @param {Number} wins
 * @param {Number} losses
 * @returns {String}
 */
export function formatRecord(wins, losses) {
  return `${wins ?? 0}–${losses ?? 0}`;
}

/**
 * formatTeamRecord(team, phase)
 * The record that matters right now: the spring record (with ST badge text)
 * during spring training — it is kept separately and never counts in the
 * standings — otherwise the regular-season W–L (§67).
 */
export function formatTeamRecord(team, phase) {
  if (phase === 'SPRING_TRAINING') {
    const t = team?.springTies || 0;
    return `${team?.springWins || 0}–${team?.springLosses || 0}${t ? `–${t}` : ''} ST`;
  }
  return formatRecord(team?.wins || 0, team?.losses || 0);
}

/**
 * formatGB(gb)
 * Formats a games-behind value.
 * '-' for the leader, 'X.0' or 'X.5' for others.
 *
 * @param {String|Number} gb
 * @returns {String}
 */
export function formatGB(gb) {
  if (gb === '-' || gb === null || gb === undefined) return '—';
  const n = parseFloat(gb);
  if (isNaN(n)) return String(gb);
  return n % 1 === 0 ? `${n}.0` : String(n);
}

/**
 * formatSalary(amountK, yearsLeft?)
 * Compact salary display for roster rows.
 *   formatSalary(350)        → "$350K"
 *   formatSalary(1200, 2)    → "$1.2M / 2yr"
 *   formatSalary(350, 1)     → "$350K / expiring"
 *
 * @param {Number} amountK
 * @param {Number} [yearsLeft]
 * @returns {String}
 */
export function formatSalary(amountK, yearsLeft) {
  const base = formatMoney(amountK);
  if (yearsLeft === undefined || yearsLeft === null) return base;
  if (yearsLeft <= 1) return `${base} / expiring`;
  return `${base} / ${yearsLeft}yr`;
}

/**
 * formatAge(dob)
 * Calculates and formats player age from date-of-birth string.
 *
 * @param {String} dob  — 'YYYY-MM-DD'
 * @returns {String}
 */
export function formatAge(dob, seasonYear = null) {
  if (!dob) return '—';
  // Baseball age in the league's current season (§70) — the same age every
  // engine uses — when the caller knows the season year.
  return String(computeAge(dob, seasonYear));
}

/**
 * r339 §122.240 a rookie: no regular-season games in the league yet (no season on the record with a game). A rookie
 * from the draft, a player from abroad or from independent ball in a first league season: all rookies until their
 * first season ends (OffseasonEngine logs it).
 */
export function isRookie(p) {
  return !!p && !(p.seasonLog || []).some(e => (e?.stats?.g || 0) > 0);
}
/**
 * r343 §122.244 the small mark beside a name: "PP", the probable pitcher (the rotation's next starter, Team rows).
 * (r339's rookie "R" moved to the player card's top, r343.)
 */
export function ppMark() {
  return ' <span class="name-mark" title="Probable pitcher: starts the next game" aria-label="Probable pitcher">PP</span>';
}

/**
 * formatIP(ip)
 * Formats innings pitched to standard baseball notation.
 *   3.999 → "4.0"
 *   7.333 → "7.1"
 *   7.666 → "7.2"
 *
 * @param {Number} ip  — stored as fractional (0.333 per out)
 * @returns {String}
 */
export function formatIP(ip) {
  if (ip === null || ip === undefined) return '—';
  const full  = Math.floor(ip);
  const frac  = ip - full;
  const outs  = Math.round(frac * 3);
  return `${full}.${outs > 2 ? 0 : outs}`;
}

/**
 * formatERA(er, ip)
 * Calculates and formats ERA from raw components.
 *
 * @param {Number} er
 * @param {Number} ip
 * @returns {String}
 */
export function formatERA(er, ip) {
  if (!ip || ip < 0.1) return '—';
  return ((er / ip) * 9).toFixed(2);
}

/**
 * formatWHIP(h, bb, ip)
 * Calculates and formats WHIP.
 *
 * @param {Number} h
 * @param {Number} bb
 * @param {Number} ip
 * @returns {String}
 */
export function formatWHIP(h, bb, ip) {
  if (!ip || ip < 0.1) return '—';
  return ((h + bb) / ip).toFixed(2);
}

/**
 * formatAVG(h, ab)
 * Calculates and formats batting average.
 *
 * @param {Number} h
 * @param {Number} ab
 * @returns {String}
 */
export function formatAVG(h, ab) {
  if (!ab) return '.000';
  return (h / ab).toFixed(3).replace(/^0/, '');
}

/**
 * opsOf(stats) / formatOPS(stats)
 * OPS (OBP + SLG) from a stats line — the one place it's worked out (r177: Team and
 * League both show it). A hit-by-pitch counts in bb as well as hbp (SimEngine), and a
 * sacrifice fly counts toward the OBP denominator. Total bases come from the tb the
 * engine keeps, or from the hit types. opsOf is null with no at-bats.
 *
 * @param {Object} s  a player's stats line
 * @returns {Number|null} / {String} ('--' with no at-bats)
 */
export function opsOf(s = {}) {
  const ab = s.ab || 0;
  if (!ab) return null;
  const pa  = ab + (s.bb || 0) + (s.sf || 0);
  const obp = ((s.h || 0) + (s.bb || 0)) / pa;
  const tb  = s.tb ?? ((s.h || 0) + (s.doubles || 0) + 2 * (s.triples || 0) + 3 * (s.hr || 0));
  return obp + tb / ab;
}
export function formatOPS(s = {}) {
  const v = opsOf(s);
  return v == null ? '--' : v.toFixed(3).replace(/^0(?=\.)/, '');
}

/**
 * formatIMP(impScore)
 * Formats an IMP value for display.
 *   null → "—"
 *   positive → "+2.45"
 *   negative → "-1.20"
 *   zero → "0.00"
 *
 * @param {Number|null} impScore
 * @returns {String}
 */
export function formatIMP(impScore) {
  if (impScore === null || impScore === undefined) return '—';
  const fixed = Math.abs(impScore).toFixed(2);
  if (impScore > 0)  return `+${fixed}`;
  if (impScore < 0)  return `-${fixed}`;
  return fixed;
}

// ─────────────────────────────────────────────────────────────
// DATE / TIME FORMATTING
// ─────────────────────────────────────────────────────────────

/**
 * formatDate(isoDate)
 * Formats an ISO date string for schedule/inbox display.
 *   '2025-04-15' → 'Apr 15'
 *
 * @param {String} isoDate  — 'YYYY-MM-DD'
 * @returns {String}
 */
export function formatDate(isoDate) {
  if (!isoDate) return '—';
  const [, month, day] = isoDate.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[parseInt(month) - 1]} ${parseInt(day)}`;
}

/**
 * formatGameTime(unixMs)
 * Formats a Unix ms game time to a short local time string.
 *   → '1:05 PM'
 *
 * @param {Number} unixMs
 * @returns {String}
 */
export function formatGameTime(unixMs) {
  if (!unixMs) return '—';
  const d     = new Date(unixMs);
  let hours   = d.getHours();
  const mins  = d.getMinutes().toString().padStart(2, '0');
  const ampm  = hours >= 12 ? 'PM' : 'AM';
  hours       = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}

/**
 * formatGameLabel(game)
 * Returns a short label for a game in the schedule list.
 *   Home: 'vs NYE'
 *   Away: '@ BOS'
 *
 * @param {Object} game
 * @returns {String}
 */
export function formatGameLabel(game) {
  if (!game) return '—';
  const prefix = game.isHome ? 'vs' : '@';
  return `${prefix} ${game.opponent || '?'}`;
}

// ─────────────────────────────────────────────────────────────
// STREAK FORMATTING
// ─────────────────────────────────────────────────────────────

/**
 * formatStreak(streak)
 * Formats a win/loss streak number.
 *   3 → 'W3'    -4 → 'L4'    0 → '—'
 *
 * @param {Number} streak  — positive = wins, negative = losses
 * @returns {String}
 */
export function formatStreak(streak) {
  if (!streak) return '—';
  return streak > 0 ? `W${streak}` : `L${Math.abs(streak)}`;
}

// ─────────────────────────────────────────────────────────────
// PHASE / STATUS FORMATTING
// ─────────────────────────────────────────────────────────────

/**
 * formatPhaseLabel(phase)
 * Returns a human-readable phase label for the header.
 *
 * @param {String} phase
 * @returns {String}
 */
export function formatPhaseLabel(phase) {
  const labels = {
    SETUP:                 'Setup',
    SPRING_TRAINING:       'Spring Training',
    REGULAR_SEASON:        'Regular Season',
    ALL_STAR_BREAK:        'All-Star Break',
    TRADE_DEADLINE:        'Trade Deadline',
    PLAYOFF_BRACKET_BUILD: 'Playoffs',
    WILD_CARD:             'Wild Card',
    FIRST_ROUND:           'First Round',
    DIVISION_SERIES:       'Division Series',
    WORLD_SERIES:          'World Series',
    SEASON_SUMMARY:        'Season Complete',
    OFFSEASON:             'Offseason',
  };
  return labels[phase] || phase || '—';
}

/**
 * formatGameStatus(status)
 * Returns a display pill label for game status.
 *
 * @param {String} status
 * @returns {String}
 */
export function formatGameStatus(status) {
  const labels = {
    scheduled:  'PRE-GAME',
    live:       'LIVE',
    final:      'FINAL',
    delayed:    'DELAYED',
    postponed:  'POSTPONED',
    suspended:  'SUSPENDED',
    makeup:     'MAKEUP',
  };
  return labels[status?.toLowerCase()] || (status?.toUpperCase() ?? '—');
}

// ─────────────────────────────────────────────────────────────
// TEAM COLOR APPLICATION
// ─────────────────────────────────────────────────────────────

/**
 * applyTeamColors(primaryId, secondaryId, theme?)
 * Sets all team color CSS variables on document.documentElement.
 * This is the single place CSS variables are set for team colors.
 *
 * primaryId   → --accent, --accent-bar, --chip-accent-bg, --accent-txt
 * secondaryId → --accent2, --accent2-txt
 *
 * Theme-aware: uses the dark or light hex variant based on current theme.
 * Falls back to defaults if palette ID not found.
 *
 * @param {String} primaryId    — COLOR_PALETTE id (e.g. 'gold')
 * @param {String} secondaryId  — COLOR_PALETTE id (e.g. 'green')
 * @param {String} [theme]      — 'dark'|'light'|'auto' (defaults to current html data-theme)
 */
export function applyTeamColors(primaryId, secondaryId, theme) {
  const activeTheme = theme === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : (theme || document.documentElement.getAttribute('data-theme') || 'dark');

  // Accept either a raw hex string (e.g. '#F5D253') or a palette ID (e.g. 'gold').
  // New saves store hex directly; legacy saves store palette IDs — both are supported.
  const primaryHex   = _resolveColor(primaryId,   activeTheme, COLOR_PRIMARY_DEFAULT);
  const secondaryHex = _resolveColor(secondaryId, activeTheme, COLOR_SECONDARY_DEFAULT);

  const root = document.documentElement;

  // Primary color variables
  const [pr, pg, pb] = _hexToRGB(primaryHex);
  root.style.setProperty('--accent',          primaryHex);
  root.style.setProperty('--accent-bar',      primaryHex);
  root.style.setProperty('--chip-accent-bg',  `rgba(${pr},${pg},${pb},.14)`);
  root.style.setProperty('--accent-rgb',      `${pr},${pg},${pb}`);
  // Auto-pick black or white text on accent background based on luminance
  const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
  root.style.setProperty('--accent-txt',      lum > 140 ? '#0F1117' : '#FFFFFF');
  // Text drawn IN the team color gets a readable version of it (r346)
  root.style.setProperty('--accent-ink',      inkColor(primaryHex, activeTheme));

  // Secondary color variables
  const [sr, sg, sb] = _hexToRGB(secondaryHex);
  root.style.setProperty('--accent2',         secondaryHex);
  // r353 §122.254 green means good (a win, a plus), whatever the club's colors: not the secondary (a red one made wins red)
  root.style.setProperty('--chip-green-bg',   'rgba(34,197,94,.14)');
  root.style.setProperty('--win-ink',         inkColor('#22C55E', activeTheme));
  const lum2 = 0.299 * sr + 0.587 * sg + 0.114 * sb;
  root.style.setProperty('--accent2-txt',     lum2 > 140 ? '#0F1117' : '#FFFFFF');
  root.style.setProperty('--accent2-ink',     inkColor(secondaryHex, activeTheme));

  // Dynamic favicon — update browser tab color to match team primary (Phase 14)
  // Draws a small colored circle on a canvas and sets it as the favicon.
  // Falls back silently if canvas is unavailable.
  _updateFavicon(primaryHex);
}

// The theme's surfaces that accent text sits on (index.html --bg/--surface/--surface2).
const INK_SURFACES = {
  dark:  ['#0F1117', '#181B24', '#20232E'],
  light: ['#FFFFFF', '#F0F2F6', '#E8EBF2'],
};
const INK_CONTRAST = 4.5;

function _relLum(hex) {
  return _hexToRGB(hex).map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
}

/** Contrast ratio between two hex colors (WCAG). */
export function contrastRatio(a, b) {
  const [x, y] = [_relLum(a), _relLum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/**
 * inkColor(hex, theme)
 * A text-safe version of a team color: the color itself when it already
 * reads at 4.5:1 on every surface of the theme, otherwise mixed toward white
 * (dark theme) or black (light theme) just far enough to read. Fills, bars
 * and borders keep the true team color; only text uses this.
 */
export function inkColor(hex, theme = 'dark') {
  const surfaces = INK_SURFACES[theme === 'light' ? 'light' : 'dark'];
  const toward = theme === 'light' ? [0, 0, 0] : [255, 255, 255];
  const base = _hexToRGB(hex);
  const reads = (h) => surfaces.every((s) => contrastRatio(h, s) >= INK_CONTRAST);
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const mixed = base.map((c, i) => Math.round(c + (toward[i] - c) * t));
    const out = '#' + mixed.map((c) => c.toString(16).padStart(2, '0')).join('').toUpperCase();
    if (reads(out)) return out;
  }
  return theme === 'light' ? '#0F1117' : '#FFFFFF';
}

/**
 * applyTheme(theme)
 * Sets the data-theme attribute on <html> and re-applies team colors
 * so the correct light/dark hex variants are used.
 *
 * @param {String}  theme         — 'dark'|'light'|'auto'
 * @param {String}  primaryId
 * @param {String}  secondaryId
 */
export function applyTheme(theme, primaryId, secondaryId) {
  const resolved = theme === 'auto'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
    : theme;

  document.documentElement.setAttribute('data-theme', resolved);
  applyTeamColors(primaryId, secondaryId, theme);
}

/**
 * getColorHex(colorId, theme?)
 * Returns the hex value for a palette color in the current theme.
 * Used by components that need the raw hex (e.g. canvas favicon rendering).
 *
 * @param {String} colorId
 * @param {String} [theme]  — defaults to current html data-theme
 * @returns {String} hex
 */
export function getColorHex(colorId, theme) {
  const activeTheme = theme
    || document.documentElement.getAttribute('data-theme')
    || 'dark';
  return _resolveColor(colorId, activeTheme, COLOR_PRIMARY_DEFAULT);
}

// ─────────────────────────────────────────────────────────────
// INTERNAL HELPERS
// ─────────────────────────────────────────────────────────────

/**
 * _updateFavicon(primaryHex)
 * Draws a 32×32 colored circle favicon using Canvas API and
 * updates the <link id="app-favicon"> element.
 * Silent no-op if canvas is unavailable (e.g. in tests).
 *
 * @param {String} primaryHex  — e.g. '#F5D253'
 */
function _updateFavicon(primaryHex) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width  = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Dark background circle
    ctx.beginPath();
    ctx.arc(16, 16, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#1a1a2e';
    ctx.fill();

    // Team color inner circle
    ctx.beginPath();
    ctx.arc(16, 16, 11, 0, Math.PI * 2);
    ctx.fillStyle = primaryHex;
    ctx.fill();

    const faviconEl = document.getElementById('app-favicon');
    if (faviconEl) faviconEl.href = canvas.toDataURL('image/png');
  } catch {
    // Canvas unavailable or CSP blocked — silent fail
  }
}

function _findColor(id) {
  return COLOR_PALETTE.find(c => c.id === id)
    || COLOR_PALETTE.find(c => c.id === COLOR_PRIMARY_DEFAULT)
    || COLOR_PALETTE[0];
}

function _resolveColor(value, theme, fallbackId) {
  if (value && value.startsWith('#')) return value;
  const entry = _findColor(value || fallbackId);
  return entry[theme] || entry.dark;
}

function _hexToRGB(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}
