/**
 * ui/App.js
 * Root app shell. Mounts on DOMContentLoaded.
 *
 * Owns:
 *   - Bottom nav tab switching
 *   - Theme + team color initialization and persistence
 *   - Milestone screen routing (blocks tab switching while active)
 *   - Active slot loading and per-slot state application
 *   - EventBus wiring for cross-screen events
 *   - PWA install prompt handling
 *
 * Does NOT own:
 *   - Game logic (GameEngine owns that)
 *   - Card delivery (CardEngine owns that)
 *   - Screen rendering (each screen module owns its own render)
 *
 * Tab IDs match v1 exactly:
 *   dashboard → #tab-dashboard
 *   decisions → #tab-decisions   (Inbox)
 *   roster    → #tab-roster      (Team)
 *   league    → #tab-league
 *   schedule  → #tab-schedule
 */

import { seasonName, seasonShort, leagueSeason, seasonOfYear, seasonOfEntry } from '../engine/Seasons.js';   // r342 §122.243 the league's count
import { senderLabel, viewOf } from '../engine/Senders.js';   // r212 §122.90, r283 §122.162
import * as EventBus  from './EventBus.js';
import * as StateManager from '../store/StateManager.js';
import { applyTheme, applyTeamColors, metricBarColor } from './formatters.js';
import { TICK_INTERVAL_MS, GAME_STATUS, MESSAGE_MODES, MESSAGE_MODE_NAMES, MESSAGE_MODE_ABOUT, MESSAGE_MODES_SHOWN, LEAGUE_NEWS } from '../data/constants.js';
import { newsSettings } from '../engine/LeagueNews.js';   // r427 §122.325
import { alertOn } from '../engine/GamePushes.js';   // r428 §122.326
import { installSwipeClose } from './components/SwipeClose.js';
import { inboxCounts } from '../engine/CardEngine.js';   // r267 §122.146 the Messages badge

// ─────────────────────────────────────────────────────────────
// TAB STATE
// ─────────────────────────────────────────────────────────────

// Build version shown in Settings / Debug. Bump alongside sw.js CACHE_VERSION.
export const APP_VERSION = 'tfo-v2-r445';   // r335 §122.236 kept equal to sw.js CACHE_VERSION by check-version

let _activeTab       = 'dashboard';
let _milestoneActive = false;
let _screenId = null;   // 'setup' | 'app' (r176 sideways)
let _tickInterval    = null;   // Section 8.4 — App.js owns the tick interval

// DEV-ONLY live speed multiplier. Always 1 for shipping players (live-only at
// TICK_INTERVAL_MS); only the Developer Menu changes it. Persisted per-device.
let _devTimeScale    = Math.max(1, Number(localStorage.getItem('bgm_devTimeScale')) || 1);
let _pendingUpdate   = false;  // a newer service worker is installed and waiting

// Tab → inner reset functions registered by each screen on mount
const _tabResetFns = {};

/**
 * registerTabReset(tab, fn)
 * Called by screen modules to register a reset function that fires
 * when the user navigates to that tab. Keeps each screen's reset
 * logic owned by the screen, not App.js.
 *
 * @param {String}   tab  — e.g. 'roster', 'league'
 * @param {Function} fn
 */
export function registerTabReset(tab, fn) {
  _tabResetFns[tab] = fn;
}

// r155 Tab → the screen's "back to its first view" function, run as the user leaves it.
const _tabLeaveFns = {};

/**
 * registerTabLeave(tab, fn)
 * A screen goes back to its default view when the user leaves it, so coming
 * back always lands on its first view (Team → Players, League → Players,
 * Inbox → To Do), scrolled to the top. `fn` only resets the screen's own view
 * state; the screen draws it when the user returns (its registerTabReset).
 * Leaving is moving to a different tab: tapping the tab you're on, or a jump
 * that lands on a chosen view (the funds pill → Finances, an open spot →
 * League's available players), is not.
 */
export function registerTabLeave(tab, fn) {
  _tabLeaveFns[tab] = fn;
}

// ─────────────────────────────────────────────────────────────
// TAB SWITCHING
// ─────────────────────────────────────────────────────────────

/**
 * switchTab(tab)
 * Activates a bottom nav tab. Blocked while a milestone screen is showing.
 * Mirrors v1 switchTab() but wired to EventBus instead of inline renders.
 *
 * @param {String} tab  — 'dashboard'|'decisions'|'roster'|'league'|'schedule'
 */
export function switchTab(tab) {
  if (_milestoneActive) return;

  // Leaving a screen: it goes back to its first view, at the top.
  const prev = _activeTab;
  if (prev && prev !== tab) {
    try { _tabLeaveFns[prev]?.(); }
    catch (err) { console.error(`App.switchTab: leave error on '${prev}':`, err); }
    const prevPanel = document.getElementById(`tab-${prev}`);
    if (prevPanel) prevPanel.scrollTop = 0;
  }

  // Deactivate all tab content panels and nav buttons
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));

  // Activate target panel
  const panel = document.getElementById(`tab-${tab}`);
  if (panel) panel.classList.add('active');

  // Activate nav button
  const navBtn = document.querySelector(`.nav-item[data-tab="${tab}"]`);
  if (navBtn) navBtn.classList.add('active');

  // Update active tab
  _activeTab = tab;
  _applyOrientation();

  // Run screen-specific reset if registered
  if (_tabResetFns[tab]) {
    try { _tabResetFns[tab](); }
    catch (err) { console.error(`App.switchTab: reset error on '${tab}':`, err); }
  }

  // Inbox: default to To Do tab unless Completed is open by user intent
  if (tab === 'decisions') {
    EventBus.emit('nav:tabActivated', { tab: 'decisions' });
  }

  // Update inbox badge visibility
  _updateInboxBadge();
}

/**
 * getActiveTab()
 * @returns {String}
 */
export function getActiveTab() {
  return _activeTab;
}

// ─────────────────────────────────────────────────────────────
// MILESTONE SCREEN ROUTING
// ─────────────────────────────────────────────────────────────

/**
 * showMilestone(milestoneId)
 * Displays a milestone screen overlay, blocking all tab navigation.
 * Emits 'nav:milestone' for MilestoneScreen.js to render.
 *
 * @param {String} milestoneId
 */
export function showMilestone(milestoneId) {
  _milestoneActive = true;
  _applyOrientation();
  const overlay = document.getElementById('milestone-overlay');
  if (overlay) overlay.classList.add('active');
  EventBus.emit('nav:milestone', { milestoneId });
}

/**
 * clearMilestone()
 * Dismisses the milestone screen and resumes normal navigation.
 * Called by MilestoneScreen when user taps Continue.
 */
export function clearMilestone() {
  _milestoneActive = false;
  _applyOrientation();
  const overlay = document.getElementById('milestone-overlay');
  if (overlay) overlay.classList.remove('active');
  EventBus.emit('nav:milestoneCleared');
}

// ─────────────────────────────────────────────────────────────
// INBOX BADGE
// ─────────────────────────────────────────────────────────────

// r267 §122.146 red: unread messages; muted: none unread, the ones still waiting on an answer; none: hidden.
function _updateInboxBadge() {
  const badge = document.getElementById('inbox-badge');
  if (!badge || !StateManager.get()) return;
  const b = inboxCounts().badge;
  badge.textContent = b ? String(Math.min(b.n, 99)) : '';
  badge.classList.toggle('visible', !!b);
  badge.classList.toggle('muted', b?.tone === 'waiting');
  badge.setAttribute('aria-label', !b ? '' : b.tone === 'unread' ? `${b.n} unread` : `${b.n} waiting on you`);
}

// ─────────────────────────────────────────────────────────────
// THEME + COLOR INITIALIZATION
// ─────────────────────────────────────────────────────────────

/**
 * initThemeAndColors(settings)
 * Applies theme and team colors from the active slot's settings.
 * Called at startup and whenever the active slot changes.
 *
 * Also sets up the system theme change listener for 'auto' mode.
 *
 * @param {Object} settings  — state.settings
 */
export function initThemeAndColors(settings) {
  const theme     = settings?.theme          || 'dark';
  const primary   = settings?.primaryColor   || 'gold';
  const secondary = settings?.secondaryColor || 'green';

  applyTheme(theme, primary, secondary);

  // Watch for OS-level dark/light changes when in auto mode
  _watchSystemTheme(theme, primary, secondary);
}

let _systemThemeMediaQuery = null;
let _systemThemeListener   = null;

function _watchSystemTheme(theme, primary, secondary) {
  // Remove any existing listener
  if (_systemThemeMediaQuery && _systemThemeListener) {
    _systemThemeMediaQuery.removeEventListener('change', _systemThemeListener);
  }

  if (theme !== 'auto') return;

  _systemThemeMediaQuery  = window.matchMedia('(prefers-color-scheme: dark)');
  _systemThemeListener    = () => applyTheme('auto', primary, secondary);
  _systemThemeMediaQuery.addEventListener('change', _systemThemeListener);
}

// ─────────────────────────────────────────────────────────────
// HEADER UPDATE
// ─────────────────────────────────────────────────────────────

/**
 * updateHeader(state)
 * Refreshes the persistent header: team name, season/game info,
 * prestige tier badge, and budget pill.
 *
 * @param {Object} state
 */
export function updateHeader(state) {
  if (!state) return;

  const { formatMoney, formatPhaseLabel } = _lazyFormatters();

  const teamName   = _el('head-team-name');
  const seasonEl   = _el('head-season');
  const tierEl     = _el('head-tier');
  const budgetEl   = _el('head-budget');
  const badgeDiamond = document.querySelector('.badge-diamond');

  if (teamName) {
    const city     = state.userTeam?.city     || '';
    const nickname = state.userTeam?.nickname || '';
    teamName.textContent = `${city} ${nickname}`.trim() || '—';
  }

  if (seasonEl) {
    const gameIdx = state.currentGameIndex || 0;
    const phase   = formatPhaseLabel(state.phase);
    // r257 §122.136 the game's number within its part of the year (the dashboard banner's): spring games count
    // the spring, the season's its own (Opening Day was "G11"); none in the postseason.
    const sched = state.schedule || [], g = sched[gameIdx];
    const kind = (x) => (x?.isPlayoff ? 'p' : x?.isSpring ? 's' : 'r');
    const n = g && kind(g) !== 'p' ? sched.slice(0, gameIdx).filter(x => kind(x) === kind(g)).length + 1 : null;
    seasonEl.textContent = `${seasonShort(state.seasonNum || 1)} · ${phase}${n ? ` · G${n}` : ''}`;
  }

  if (tierEl) {
    // Tier label removed from header — displayed on Team screen instead (Tier X of 5).
    // Hide the element but keep it in the DOM so layout doesn't shift.
    tierEl.textContent = '';
    tierEl.style.display = 'none';
  }

  if (budgetEl) {
    // §78: Club Funds — the club's one account (red when it's in the red).
    const funds = state.userTeam?.finances?.funds || 0;
    budgetEl.textContent = funds < 0 ? `−${formatMoney(-funds)}` : formatMoney(funds);
    budgetEl.classList.toggle('funds-negative', funds < 0);
    budgetEl.title = 'Club funds';
  }

  // Update team icon and badge background with primary team color
  if (badgeDiamond) {
    const primaryHex = document.documentElement.style.getPropertyValue('--accent') || '#F5D253';
    badgeDiamond.style.background = primaryHex;
    if (state.userTeam?.icon) {
      badgeDiamond.textContent = state.userTeam.icon;
    }
  }

  _updateInboxBadge();
}

// ─────────────────────────────────────────────────────────────
// APP INITIALIZATION
// ─────────────────────────────────────────────────────────────

/**
 * init()
 * Main entry point. Called once on DOMContentLoaded.
 * Wires EventBus listeners, loads active slot, applies theme/colors.
 */
// §122.65 init() runs again for every new team (setup → App.init) on the same page: what it wires
// (EventBus listeners, the shell's buttons, Settings) is wired once, or a second handler on an
// expander (Edit, Team Colors, Theme) opens it and the first closes it again in the same tap.
let _busWired = false, _shellWired = false;

export async function init() {
  if (!_busWired) { _busWired = true; _wireBus(); }

  // Load active slot (restores previous session if one exists)
  const hasSlot = await StateManager.init();

  if (!hasSlot) {
    // No saved game — show setup screen
    _showScreen('setup');
    const { mount: mountSetup } = await import('./screens/SetupScreen.js');
    mountSetup();
    return;
  }

  const state = StateManager.get();

  if (!state || !state.phase) {
    // Slot loaded but state is invalid — show setup screen
    _showScreen('setup');
    const { mount: mountSetup } = await import('./screens/SetupScreen.js');
    mountSetup();
    return;
  }

  // Apply theme + colors from loaded state
  initThemeAndColors(state.settings);

  // Update header
  updateHeader(state);

  // Show main app shell
  _showScreen('app');

  if (!_shellWired) { _shellWired = true; _wireShell(); }

  const versionLabel = document.getElementById('app-version-label');
  if (versionLabel) versionLabel.textContent = `The Front Office — v2 · ${APP_VERSION}`;
  _refreshUpdateStatus();

  await _mountApp(state);
}

/** The EventBus listeners and the milestone overlay (once a page). */
function _wireBus() {
  // Wire EventBus listeners
  EventBus.on('card:delivered',      () => _updateInboxBadge());
  EventBus.on('card:resolved',       () => _updateInboxBadge());
  EventBus.on('card:read',           () => _updateInboxBadge());   // r267 a message opened: one fewer unread
  EventBus.on('inbox:changed',       () => _updateInboxBadge());   // r267 the roster clock's new or withdrawn messages
  EventBus.on('game:committed',      (payload) => _onGameCommitted(payload));
  // A commit schedules the next stretch of cards — send the schedule to the push worker.
  EventBus.on('game:committed',      () => _syncPush());
  // r138 §120 a GM decision or roster move can change how the world goes: the
  // push schedule's look-ahead is worked out again (r139: in its worker, a moment later).
  // r139 §121 and an input's consequences (a trade accepted, a player activated) happen at
  // the moment of the input — the clock runs now, not at the next tick — so they're dated
  // the same whether the app stays open or closes right after.
  EventBus.on('card:resolved',       () => { _runTick({ quiet: true }).finally(() => _syncPush()); });
  EventBus.on('roster:changed',      (p) => { if (p?.source !== 'clock') _runTick({ quiet: true }).finally(() => _syncPush()); });

  // Messages from the service worker (push arrived / notification tapped)
  if (!_swMessagesWired) {
    _swMessagesWired = true;
    navigator.serviceWorker?.addEventListener('message', (event) => {
      // r273 §122.152 a notification tapped: the game's pushes open the Dashboard, the rest Messages
      if (event.data?.type === 'OPEN_TAB')      { _releaseDueCards().then(() => switchTab(event.data.tab === 'dashboard' ? 'dashboard' : 'decisions')); }
      if (event.data?.type === 'OPEN_INBOX')    { _releaseDueCards().then(() => switchTab('decisions')); }   // (a service worker from before r273)
      if (event.data?.type === 'PUSH_RECEIVED') { _releaseDueCards(); }
      // r236 §122.115 a push arrived with the app on screen: bring in what's due, then say whether the
      // message is already in Messages (then the service worker shows no notification).
      if (event.data?.type === 'PUSH_CHECK') {
        const port = event.ports?.[0];
        _releaseDueCards().catch(() => {}).finally(() => {
          const tag = event.data.tag;
          const have = !!tag && (StateManager.get()?.inbox || []).some(c => c.instanceId === tag);
          port?.postMessage({ have });
        });
      }
      // r134 the service worker registered a replaced subscription: send the
      // worker this device's current schedule.
      if (event.data?.type === 'PUSH_RESUBSCRIBED') { _syncPush({ immediate: true }); }
    });
  }
  EventBus.on('game:phaseChanged',   (payload) => _onPhaseChanged(payload));
  EventBus.on('settings:themeChanged', (payload) => {
    const state = StateManager.get();
    initThemeAndColors({
      ...state.settings,
      theme: payload.theme,
    });
  });
  EventBus.on('settings:colorChanged', (payload) => {
    const state = StateManager.get();
    applyTeamColors(payload.primary, payload.secondary, state.settings?.theme);
  });

  // Wire milestone overlay — populate content and handle Continue tap
  // showMilestone() emits 'nav:milestone' with the full milestone definition object.
  EventBus.on('nav:milestone', ({ milestoneId }) => {
    // milestoneId is actually the full milestone definition object from MILESTONE_SCREENS
    const m = milestoneId;
    if (!m) return;
    const titleEl    = document.getElementById('milestone-title');
    const subtitleEl = document.getElementById('milestone-subtitle');
    const trophyEl   = document.getElementById('milestone-trophy');
    if (titleEl)    titleEl.textContent    = m.title    || 'Milestone';
    if (subtitleEl) subtitleEl.textContent = m.subtitle || '';
    if (trophyEl)   trophyEl.textContent   = m.icon     || '🏆';
    const ov = document.getElementById('milestone-overlay');
    if (ov) ov.dataset.palette = m.palette || 'neutral';   // §111 the title's color by occasion
  });

  // Continue button — dismiss milestone and resume normal navigation
  document.getElementById('milestone-continue')?.addEventListener('click', () => {
    clearMilestone();
    // Clear pendingMilestone from state if it's still set
    const state = StateManager.get();
    if (state?.pendingMilestone) {
      StateManager.mutate(s => { s.pendingMilestone = null; });
    }
  });
}

/** The shell's buttons and the Settings sheet (once a page; every handler reads the state when it runs). */
function _wireShell() {
  // r145 the club funds pill opens Team → Finances.
  document.getElementById('head-budget')?.addEventListener('click', async () => {
    const TS = await import('./screens/TeamScreen.js');
    TS.showFinances();
  });

  // Wire settings gear button — opens the settings modal
  const gearBtn       = document.getElementById('settings-btn');
  const settingsModal = document.getElementById('settings-modal');
  const settingsClose = document.getElementById('settings-close');

  if (gearBtn && settingsModal) {
    gearBtn.addEventListener('click', () => {
      settingsModal.classList.add('open');
      // r358 §122.259 (the user's ask) it opens at the top, not where it was left (once shown: a hidden one can't be scrolled)
      for (const el of [settingsModal, ...settingsModal.querySelectorAll('*')]) if (el.scrollTop) el.scrollTop = 0;
      // Re-populate swatches with current colors every time settings opens
      _refreshSettingsSwatches();
    });
  }
  if (settingsModal) {
    for (const btn of [settingsClose, document.getElementById('settings-teams-close')]) {
      btn?.addEventListener('click', () => settingsModal.classList.remove('open'));
    }
  }
  if (settingsModal) {
    settingsModal.addEventListener('click', (e) => {
      if (e.target === settingsModal) settingsModal.classList.remove('open');
    });
  }

  // Wire Franchise Story button in settings
  document.getElementById('history-open-btn')
    ?.addEventListener('click', async () => {
      settingsModal?.classList.remove('open');
      const { openHistory } = await import('./screens/HistoryScreen.js');
      openHistory();
    });

  // Wire install button in settings
  document.getElementById('pwa-install-btn')
    ?.addEventListener('click', () => {
      triggerInstallPrompt();
      settingsModal?.classList.remove('open');
    });

  // r347 §122.248 one team at a time: Delete Team (confirm) → setup
  document.getElementById('settings-reset-row')
    ?.addEventListener('click', async () => {
      settingsModal?.classList.remove('open');
      await _confirmDeleteTeam();
    });

  // Wire settings pickers (listeners only — swatches populated on open)
  _initSettingsPickers();

  // ── Developer menu + update controls ────
  // (Replaces the old hidden 700ms long-press with explicit buttons.)
  document.getElementById('settings-open-debug')?.addEventListener('click', async () => {
    settingsModal?.classList.remove('open');
    const { openDebug } = await import('./screens/DebugScreen.js');
    openDebug();
  });

  document.getElementById('settings-check-update')?.addEventListener('click', async () => {
    const statusEl = document.getElementById('app-update-status');
    const set = (msg, danger) => { if (statusEl) { statusEl.textContent = msg; statusEl.style.color = danger ? 'var(--danger, #f87171)' : 'var(--muted)'; } };
    set('Checking…');
    try {
      if (!('serviceWorker' in navigator)) { set('Reloading…'); setTimeout(() => location.reload(), 300); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) await reg.update();
      // r379 §122.280 a new build still downloading (update() returns once the new worker is found, while it is still
      // saving the app's files): wait for it, rather than reloading into the old build and saying "Up to date"
      const inst = reg?.installing;
      if (inst && !reg.waiting) {
        set('Downloading the update…');
        await new Promise(res => {
          const done = () => { if (inst.state === 'installed' || inst.state === 'redundant' || inst.state === 'activated') res(); };
          inst.addEventListener('statechange', done);
          setTimeout(res, 45_000);
          done();
        });
      }
      if (reg?.waiting) {
        // A newer build is downloaded and waiting — activate it; controllerchange reloads.
        set('Updating to latest…');
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      } else {
        set('Up to date — reloading…');
        setTimeout(() => location.reload(), 300);
      }
    } catch {
      set('Update check failed', true);
    }
  });
}

/** Every boot (a reopen, a new team): the screens, the clocks caught up, the tick. */
async function _mountApp(state) {
  // ── Mount all screens ──────────────────────────────────────────────────
  // Each screen module registers itself with registerTabReset on mount.
  // Must happen before switchTab() is called.
  const [
    { mount: mountDashboard },
    { mount: mountInbox     },
    { mount: mountTeam      },
    { mount: mountLeague    },
    { mount: mountSchedule  },
  ] = await Promise.all([
    import('./screens/DashboardScreen.js'),
    import('./screens/InboxScreen.js'),
    import('./screens/TeamScreen.js'),
    import('./screens/LeagueScreen.js'),
    import('./screens/ScheduleScreen.js'),
  ]);

  // Catch the clocks up to now BEFORE the first render: the roster clock,
  // anything that came due while the app was closed, and the game — so a
  // game already underway opens straight onto the full live view.
  await _runTick({ quiet: true });

  mountDashboard();
  mountInbox();
  mountTeam();
  mountLeague();
  mountSchedule();

  // Navigate to dashboard by default — or the inbox when opened from a message's
  // notification (sw.js opens /baseball-gm/?tab=inbox; a game's push, ?tab=dashboard).
  const tabParam = new URLSearchParams(location.search).get('tab');
  switchTab(tabParam === 'inbox' ? 'decisions' : 'dashboard');
  if (tabParam) history.replaceState(null, '', location.pathname);

  // Catch the roster clock up to now and deliver anything that came due
  // while the app was closed, then make sure the push worker has this
  // device's current schedule.
  _syncPush({ immediate: true });

  // Restore the dev live-speed multiplier into GameEngine's reveal clock (it
  // starts at 1 and only App knows the persisted value). No-op at 1×.
  if (_devTimeScale !== 1) {
    import('../engine/GameEngine.js').then(GE => GE.setLiveTimeScale(_devTimeScale));
  }

  // Start the tick loop (Section 8.4 — owns the game tick interval)
  startTick();

  EventBus.emit('app:ready', { state });
}

// ─────────────────────────────────────────────────────────────
// SCREEN MANAGEMENT
// ─────────────────────────────────────────────────────────────

let _typing = false;   // §122.62 a text sheet is open (setTyping)

function _showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const target = document.getElementById(`screen-${screenId}`);
  if (target) target.classList.add('active');
  _screenId = screenId;
  _typing = false;   // §122.62 (a new screen: no text sheet open)
  _applyOrientation();
}

// r176–r177 §122.49–50 Sideways is for Team and League only. Everywhere else (the
// other tabs, setup, a milestone) stays upright on the phone:
//   - locked to portrait where the browser allows it (an installed app on Android);
//   - where it doesn't (iOS), body[data-turn] turns the upright layout back against
//     the rotation, so it stays put on the phone as if locked (index.html, "Sideways").
// Team and League (body[data-wide]) unlock and fill the width.
const SIDEWAYS_TABS = new Set(['roster', 'league']);
const PHONE_SIDEWAYS = window.matchMedia?.('(orientation: landscape) and (max-height: 540px)');
/**
 * §122.62 typing on a sideways phone: the keyboard rises from the phone's real bottom edge, so a field in the held
 * (turned) layout ends up under it. While a text sheet is open (the new club's name), the hold is let go: the sheet
 * sits across the phone, on the keyboard, and the layout is held again when it closes.
 */
export function setTyping(on) {
  _typing = !!on;
  _applyOrientation();
}

function _applyOrientation() {
  const wide = _screenId === 'app' && !_milestoneActive && SIDEWAYS_TABS.has(_activeTab);
  const b = document.body;
  if (wide) b.dataset.wide = '1';
  else delete b.dataset.wide;
  // Which way the phone turned: 90 = its top went left (counterclockwise), -90/270 = right.
  const angle = typeof window.orientation === 'number' ? window.orientation : (screen.orientation?.angle ?? 90);
  const sideways = !!PHONE_SIDEWAYS?.matches;
  if (_typing && sideways && !wide) b.dataset.typing = '1';
  else delete b.dataset.typing;
  if (!wide && sideways && !_typing) b.dataset.turn = (angle === -90 || angle === 270) ? 'cw' : 'ccw';
  else delete b.dataset.turn;
  const o = screen.orientation;
  try {
    if (wide) o?.unlock?.();
    else o?.lock?.('portrait')?.catch?.(() => {});
  } catch { /* no lock here: data-turn holds it */ }
}
PHONE_SIDEWAYS?.addEventListener?.('change', () => _applyOrientation());
window.addEventListener('orientationchange', () => _applyOrientation());
screen.orientation?.addEventListener?.('change', () => _applyOrientation());

// ─────────────────────────────────────────────────────────────
// GAME EVENT HANDLERS
// ─────────────────────────────────────────────────────────────

function _onGameCommitted({ result, gameIndex } = {}) {
  const state = StateManager.get();
  updateHeader(state);

  // Check if a milestone should fire
  const milestone = state.pendingMilestone;
  if (milestone) {
    StateManager.mutate(s => { s.pendingMilestone = null; });
    showMilestone(milestone);
  }
}

function _onPhaseChanged({ from, to } = {}) {
  updateHeader(StateManager.get());
}

// ─────────────────────────────────────────────────────────────
// PWA INSTALL PROMPT
// ─────────────────────────────────────────────────────────────

let _deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _deferredInstallPrompt = e;
  // Show install button if it exists in the settings screen
  const installBtn = document.getElementById('pwa-install-btn');
  if (installBtn) installBtn.classList.remove('hidden');
});

/**
 * triggerInstallPrompt()
 * Called by the Settings screen "Add to Home Screen" button.
 */
export function triggerInstallPrompt() {
  if (!_deferredInstallPrompt) return;
  _deferredInstallPrompt.prompt();
  _deferredInstallPrompt.userChoice.then(() => {
    _deferredInstallPrompt = null;
  });
}

// ─────────────────────────────────────────────────────────────
// TOAST NOTIFICATIONS
// ─────────────────────────────────────────────────────────────

let _toastTimer = null;

/**
 * showToast(message, type?, duration?)
 * Shows a brief toast notification at the bottom of the screen.
 *
 * @param {String} message
 * @param {String} [type]      — 'positive'|'negative'|'neutral' (default 'neutral')
 * @param {Number} [duration]  — ms (default 3500)
 */
export function showToast(message, type = 'neutral', duration = 3500) {
  const toast = document.getElementById('toast');
  if (!toast) return;

  clearTimeout(_toastTimer);
  toast.textContent = message;
  toast.className   = `show ${type}`;

  _toastTimer = setTimeout(() => {
    toast.className = '';
    toast.textContent = '';
  }, duration);

  toast.onclick = () => {
    clearTimeout(_toastTimer);
    toast.className   = '';
    toast.textContent = '';
    toast.onclick     = null;
  };
}

// ─────────────────────────────────────────────────────────────
// DECISION EFFECTS PANEL (§63 — restores the v1 "effects toast")
// After an inbox decision, show what it did: the outcome line as a headline,
// then one bar per metric that moved, animating one after another from the old
// value to the new one with a +/- delta. Same colours as the Dashboard bars.
// ─────────────────────────────────────────────────────────────

const _EFFECT_METRICS = [
  { key: 'rating',     label: 'Team Rating' },
  { key: 'morale',     label: 'Team Morale' },
  { key: 'atmosphere', label: 'Atmosphere'  },
  { key: 'ownerTrust', label: 'Owner Trust' },
  { key: 'funds',      label: 'Club Funds'  },
];
let _effectsTimer = null;
const _effectsAnimTimers = [];

/**
 * showDecisionEffects({ title, before, after, positive })
 * before/after are formatters.snapshotMetrics(state) results.
 * @returns {Boolean} true if anything changed (panel shown); false → caller
 *          should fall back to a plain toast.
 */
export function showDecisionEffects({ title, before, after, positive = true }) {
  if (!before || !after) return false;
  const rows = _EFFECT_METRICS.filter(m => Math.abs((after[m.key] ?? 0) - (before[m.key] ?? 0)) >= 0.5);
  if (!rows.length) return false;

  let panel = document.getElementById('effects-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'effects-panel';
    panel.setAttribute('role', 'status');
    panel.setAttribute('aria-live', 'polite');
    document.body.appendChild(panel);
    _injectEffectsCSS();
  }

  const pctOf = (m, v, snap) => {
    if (m.key === 'funds') {
      const scale = snap.fundsScale || before.fundsScale || 1;
      return Math.max(0, Math.min(100, Math.round((v / scale) * 100)));
    }
    return Math.max(0, Math.min(100, Math.round(v)));   // 0–100 metrics; rating is 0–99
  };
  const deltaText = (m, d) => m.key === 'funds'
    ? `${d > 0 ? '+' : '−'}${formatMoney(Math.abs(d))}`
    : `${d > 0 ? '+' : ''}${Math.round(d)}`;

  const esc = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  panel.innerHTML = `
    <div class="ep-title ${positive ? 'pos' : ''}">${esc(title)}</div>
    ${rows.map(m => {
      const b = before[m.key] ?? 0, a = after[m.key] ?? 0, d = a - b;
      const aPct = pctOf(m, a, after);
      return `<div class="ep-row">
        <div class="ep-label">${m.label}</div>
        <div class="ep-track"><div class="ep-fill" data-key="${m.key}" data-to="${aPct}"
             style="width:${pctOf(m, b, before)}%;background:${metricBarColor(aPct)}"></div></div>
        <div class="ep-delta ${d > 0 ? 'pos' : 'neg'}">${deltaText(m, d)}</div>
      </div>`;
    }).join('')}
  `;

  // Animate bars one at a time (v1 timing: 60ms settle, 750ms stagger, .7s transition)
  _effectsAnimTimers.splice(0).forEach(clearTimeout);
  clearTimeout(_effectsTimer);
  panel.classList.remove('show');
  void panel.offsetWidth;
  panel.classList.add('show');
  const fills = [...panel.querySelectorAll('.ep-fill')];
  fills.forEach((el, i) => {
    _effectsAnimTimers.push(setTimeout(() => { el.style.width = el.dataset.to + '%'; }, 60 + i * 750));
  });
  const total = 60 + fills.length * 750 + 700;
  _effectsTimer = setTimeout(() => panel.classList.remove('show'), total + 2200);
  panel.onclick = () => { clearTimeout(_effectsTimer); panel.classList.remove('show'); };
  return true;
}

function _injectEffectsCSS() {
  if (document.getElementById('effects-panel-css')) return;
  const st = document.createElement('style');
  st.id = 'effects-panel-css';
  st.textContent = `
    #effects-panel{position:fixed;bottom:90px;left:50%;transform:translateX(-50%) translateY(20px);
      background:var(--surface);border:2px solid var(--border);padding:14px 18px;border-radius:16px;
      width:min(calc(92 * var(--vw)),380px);box-shadow:0 8px 28px var(--shadow, rgba(0,0,0,.35));z-index:1001;
      display:flex;flex-direction:column;gap:9px;opacity:0;pointer-events:none;transition:all .3s;}
    #effects-panel.show{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto;cursor:pointer;}
    #effects-panel .ep-title{font-size:13px;font-weight:700;color:var(--text);text-align:center;line-height:1.4;margin-bottom:2px;}
    #effects-panel .ep-title.pos{color:var(--text);}
    #effects-panel .ep-row{display:flex;align-items:center;gap:8px;}
    #effects-panel .ep-label{width:84px;font-size:11px;color:var(--muted);text-align:right;flex-shrink:0;}
    #effects-panel .ep-track{flex:1;height:7px;background:var(--border);border-radius:4px;overflow:hidden;}
    #effects-panel .ep-fill{height:100%;border-radius:4px;transition:width .7s cubic-bezier(.4,0,.2,1);}
    #effects-panel .ep-revtext{flex:1;font-size:10px;color:var(--muted);}
    #effects-panel .ep-delta{font-size:11px;font-weight:700;min-width:40px;text-align:left;flex-shrink:0;}
    #effects-panel .ep-delta.pos{color:#4ade80;}
    #effects-panel .ep-delta.neg{color:#f87171;}
  `;
  document.head.appendChild(st);
}

// ─────────────────────────────────────────────────────────────
// UTILITY
// ─────────────────────────────────────────────────────────────

function _el(id) {
  return document.getElementById(id);
}

// Lazy import formatters to avoid circular dependency issues
// (formatters.js imports constants; App.js imports formatters —
//  this is fine as long as we don't create a circular loop with StateManager)
let _formatters = null;
function _lazyFormatters() {
  if (!_formatters) {
    // These are synchronously available after the module graph resolves
    _formatters = { formatMoney, formatPhaseLabel };
  }
  return _formatters;
}

// Direct imports for use in updateHeader (avoid the lazy wrapper for these)
import { formatMoney, formatPhaseLabel } from './formatters.js';

// ─────────────────────────────────────────────────────────────
// TICK LOOP (Section 8.4 — LOCKED)
// App.js owns the one tick interval for the entire app lifecycle.
// Started on init(), never stopped — cheap when no game is live.
// ─────────────────────────────────────────────────────────────

/**
 * startTick()
 * Starts the 5-second tick loop. Called once from init().
 * Safe to call multiple times — idempotent.
 */
let _lastActiveTime = Date.now();
let _swMessagesWired = false;

/** r296 §122.180 the Messages row and its choices, from the names and words in constants. */
function _renderMessageMode(mode) {
  const value = document.getElementById('settings-mode-value');
  if (value) value.textContent = MESSAGE_MODE_NAMES[mode] || MESSAGE_MODE_NAMES.normal;
  const opts = document.getElementById('settings-mode-options');
  if (opts) opts.innerHTML = MESSAGE_MODES_SHOWN.map(m =>
    `<button class="settings-mode-btn${m === mode ? ' active' : ''}" data-mode="${m}" type="button">${MESSAGE_MODE_NAMES[m]}</button>`).join('');
  const about = document.getElementById('settings-mode-about');
  if (about) about.textContent = MESSAGE_MODE_ABOUT[mode] || '';
}

/** r427 §122.325 League News: the switch (on by the mode's default until the GM says otherwise), its kinds and whom. */
function _renderLeagueNews(state) {
  const cfg = newsSettings(state);
  const toggle = document.getElementById('league-news-toggle');
  if (toggle) toggle.checked = cfg.on;
  const panel = document.getElementById('league-news-panel');
  if (panel) panel.style.display = cfg.on ? 'block' : 'none';
  const kinds = document.getElementById('league-news-kinds');
  if (kinds) kinds.innerHTML = LEAGUE_NEWS.kinds.map(k => `<div class="settings-row" style="cursor:default;padding:8px 0;background:none;">
      <div style="flex:1;font-size:13px;color:var(--text);">${LEAGUE_NEWS.names[k]}</div>
      <label class="toggle-switch" aria-label="Toggle ${LEAGUE_NEWS.names[k]}"><input type="checkbox" class="league-news-kind" data-kind="${k}"${cfg.kinds[k] ? ' checked' : ''}><div class="toggle-track"><div class="toggle-thumb"></div></div></label>
    </div>`).join('');
  const who = document.getElementById('league-news-who');
  if (who) who.innerHTML = [['all', 'All players'], ['notable', 'Notable players only']].map(([v, t]) =>
    `<button class="settings-mode-btn${cfg.who === v ? ' active' : ''}" data-who="${v}" type="button">${t}</button>`).join('');
  const about = document.getElementById('league-news-about');
  if (about) about.textContent = cfg.who === 'notable'
    ? 'Notable: a player who would start for us, or one of the best in the league at the role.'
    : 'Every move, from the Scouting Desk; the Scouting Director writes the important ones.';
}
function _setLeagueNews(change) {
  StateManager.mutate(st => {
    const cur = st.settings.leagueNews || {}, now = newsSettings(st);
    st.settings.leagueNews = { ...cur, kinds: { ...(cur.kinds || {}) }, ...change(cur, now) };   // (only what was touched is kept; `on` unset follows the mode)
  });
  _renderLeagueNews(StateManager.get());
}

/**
 * _releaseDueCards({ quiet })
 * Moves scheduled cards whose time has come into the inbox (§61), refreshes
 * the badge/inbox, and tells the push worker the schedule shrank. Unless
 * `quiet`, shows an in-app toast when the user is not on the Inbox tab.
 */
async function _releaseDueCards({ quiet = false } = {}) {
  if (!StateManager.get()) return [];
  const { releaseDueCards, takeReleased } = await import('../engine/CardEngine.js');
  StateManager.world(() => releaseDueCards());   // r139 the world's own work (§121)
  // r139 everything that arrived since the last look — here, or inside the clock before an event.
  const released = takeReleased();
  if (!released.length) return released;
  EventBus.emit('card:delivered', { cards: released, source: 'scheduled' });
  if (!quiet && _activeTab !== 'decisions' && document.visibilityState === 'visible') {
    const c = viewOf(released[released.length - 1], StateManager.get());   // r283 today's names
    const more = released.length > 1 ? ` (+${released.length - 1} more)` : '';
    const from = senderLabel(c, StateManager.get());   // r212 §122.90
    showToast(`📬 ${from ? from + ': ' : ''}${c.subject}${more}`, 'neutral', 4500);
  }
  _syncPush();
  return released;
}

/**
 * _advanceRosterClock()
 * Runs the league's roster clock up to now (GameEngine.advanceClock, §65) and
 * tells the screens when a roster or the inbox changed — a player reported,
 * a deadline passed, a card was withdrawn because its situation is gone.
 */
async function _advanceRosterClock() {
  if (!StateManager.get()) return;
  const { advanceClock, checkMilestone } = await import('../engine/GameEngine.js');
  const res = StateManager.world(() => advanceClock(Date.now()));   // r139 the world's own work (§121)
  // Milestones queued by league events (playoff rounds, series results) —
  // shown one per tick so they never stack.
  if (!_milestoneActive) {
    const m = StateManager.world(() => checkMilestone());
    if (m) showMilestone(m);
  }
  if (!res.changed) return;
  const phase = res.events.filter(e => e.type === 'PHASE').pop();
  if (phase) EventBus.emit('game:phaseChanged', { to: phase.to, source: 'clock' });
  if (res.events.length) EventBus.emit('roster:changed', { source: 'clock', events: res.events });
  EventBus.emit('inbox:changed', { source: 'clock' });
  updateHeader(StateManager.get());
  _syncPush();
}

/** Send the current card schedule to the push worker (debounced). */
function _syncPush(opts) {
  import('./PushClient.js')
    .then(P => P.syncPushSchedule(opts))
    .catch(err => console.warn('App._syncPush:', err.message));
}

export function startTick() {
  if (_tickInterval) return;

  // Shipping players always run at TICK_INTERVAL_MS (_devTimeScale === 1).
  // The Developer Menu can raise _devTimeScale to watch games play out faster.
  const intervalMs = Math.max(50, Math.round(TICK_INTERVAL_MS / _devTimeScale));

  _tickInterval = setInterval(() => { _lastActiveTime = Date.now(); _runTick(); }, intervalMs);
}

/**
 * _runTick({ quiet })
 * One pass of the app clock: the roster clock, due cards, then the game —
 * every play whose time has passed is revealed in a single call, and a game
 * that reached its final out is committed. Run by the interval, once at boot
 * BEFORE the first render, and immediately on resume, so the screen always
 * opens on the game as it stands (never a "game is live" placeholder while
 * waiting for the first interval). Re-entrancy guarded: a commit is never
 * started twice.
 */
let _tickBusy = false;
async function _runTick({ quiet = false } = {}) {
  if (_tickBusy) return;
  _tickBusy = true;
  try {
    if (!StateManager.get()) return;
    // r139 §121 our game, then the clock (which releases the cards due before each event, in
    // time order), then what came due after — the same order as LookAhead.catchUp.
    await _tickGame();
    await _advanceRosterClock();
    await _releaseDueCards({ quiet });
    await _touchOwnerWatch();   // r433 §122.332 after the catch-up, never before it
    await _checkFired();        // r436 §122.335 the owner let the GM go while away: say so, then a new team
  } finally {
    _tickBusy = false;
  }
}

/**
 * r436 §122.335 the owner has let the GM go (a decision lapsed after the warning): the dismissal screen, once. It shows the
 * time as GM; its one button deletes the save and opens setup, as Settings → Delete Team does.
 */
let _firedShown = false;
async function _checkFired() {
  if (_firedShown) return;
  const st = StateManager.get();
  if (!st?.userTeam || !Number.isFinite(st.ownerWatch?.firedMs)) return;
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  _firedShown = true;
  const { tenureOf } = await import('../engine/OwnerNotes.js');
  const { openFired } = await import('./components/FiredSheet.js');
  const t = tenureOf(st);
  const team = st.userTeam;
  openFired({
    ownerName: team.ownerName || 'The owner',
    teamName: `${team.city || ''} ${team.nickname || ''}`.trim() || 'the club',
    ...t,
    currentLabel: seasonName(st.seasonNum || 1),
    onNewTeam: async () => {
      if (_tickInterval) { clearInterval(_tickInterval); _tickInterval = null; }
      await StateManager.deleteAllSlots();
      _firedShown = false;
      _showScreen('setup');
      const { mount: mountSetup } = await import('./screens/SetupScreen.js');
      mountSetup();
    },
  });
}

/**
 * r433 §122.332 the app is in use: the owner's clock sees the GM around. Only while the page is showing, and only
 * after the catch-up has run (a decision that lapsed while the app was closed must see the time of the last visit).
 * Written at most every five minutes (a state write on every tick would save the game five seconds apart).
 */
async function _touchOwnerWatch() {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
  const st = StateManager.get();
  if (!st?.userTeam) return;
  const { clockNow } = await import('../engine/Clock.js');
  const OW = await import('../engine/OwnerWatch.js');
  const now = clockNow();
  const last = st.ownerWatch?.lastActiveMs;
  if (Number.isFinite(last) && now - last < 5 * 60_000) return;
  StateManager.world(() => StateManager.mutate(s => { OW.touch(s, now); }));   // (the world's own work: not an input, so the push look-ahead isn't thrown away)
}

/** Our game: reveal what's due; commit it once final (world work, dated at the final out). */
async function _tickGame() {
  {
    const { tick, commitGameNow } = await import('../engine/GameEngine.js');
    const gameIdx = StateManager.get()?.currentGameIndex ?? 0;
    const game    = StateManager.get()?.schedule?.[gameIdx];
    if (!game) return;

    const play = StateManager.world(() => tick());   // r139 the world's own work (§121)
    if (play) EventBus.emit('game:tick', { play, game: StateManager.get().schedule[gameIdx] });

    const freshGame = StateManager.get()?.schedule?.[gameIdx];
    // (A spring game the weather cancelled closes the same way — §102.3.)
    if ((freshGame?.status === GAME_STATUS.FINAL || (freshGame?.status === GAME_STATUS.POSTPONED && freshGame.cancelled)) && !freshGame._committed) {
      try {
        // r139 committed synchronously as world work (dated at the final out), then saved.
        const result = StateManager.world(() => commitGameNow(gameIdx));
        await StateManager.save();
        EventBus.emit('game:committed', { result, gameIndex: gameIdx });
        // Auto phase transitions (Opening Day, All-Star, deadline, playoffs) fire
        // inside commitGame — notify the screens waiting on them (#5).
        if (result?.phaseChanged && result.newPhase) {
          EventBus.emit('game:phaseChanged', { to: result.newPhase });
        }
        if (result?.milestone) showMilestone(result.milestone);
      } catch (err) {
        console.error('App._runTick: auto-commit error:', err);
      }
    }
  }
}


/**
 * setDevTimeScale(n) — DEV ONLY (Developer Menu).
 * Speeds up the live game for testing. 1 = normal shipping speed.
 * Two parts must move together: the tick INTERVAL (how often plays are polled)
 * and the reveal CLOCK in GameEngine (how fast the 3-hour play schedule elapses).
 * Scaling only the interval does nothing on its own — the reveal is wall-clock
 * gated — so we propagate the scale to GameEngine.setLiveTimeScale as well.
 */
export function setDevTimeScale(n) {
  _devTimeScale = Math.max(1, Number(n) || 1);
  localStorage.setItem('bgm_devTimeScale', String(_devTimeScale));
  import('../engine/GameEngine.js').then(GE => GE.setLiveTimeScale(_devTimeScale));
  if (_tickInterval) { clearInterval(_tickInterval); _tickInterval = null; }
  startTick();
}

export function getDevTimeScale() { return _devTimeScale; }

// ─────────────────────────────────────────────────────────────
// BACKGROUND / RESUME HANDLER
// Fast-forwards live game state silently when the app resumes
// from background so the user sees the correct game state
// immediately rather than watching plays catch up in real time.
// ─────────────────────────────────────────────────────────────

document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') {
    // Going to background — record the time, and hand the push worker the
    // latest schedule NOW: a sync still waiting on its debounce would never
    // run once the phone freezes the page (§94).
    _lastActiveTime = Date.now();
    // r139 §121 the last word before the app closes: if the look-ahead is stale
    // (an answer a moment ago), it's worked out here, now — never sent stale.
    _syncPush({ immediate: true, fresh: true });
    return;
  }

  // Resuming: one catch-up pass reveals every play that came due while away
  // (tick() reveals all due plays at once), starts a game whose first pitch
  // passed, and commits one that ended — before the next interval.
  await _runTick({ quiet: true });
  _lastActiveTime = Date.now();
});

/**
 * _confirmDeleteTeam()
 * r347 §122.248 one team at a time. Settings → Delete Team: the sheet names the club; "Delete Forever" stops the
 * clock, deletes the save (every saved team, for a save from when a GM could keep several) and opens setup.
 */
async function _confirmDeleteTeam() {
  const state = StateManager.get();
  const { openDeleteTeam } = await import('./components/DeleteTeamSheet.js');
  const { formatTeamRecord } = await import('./formatters.js');
  const team = state?.userTeam;
  openDeleteTeam({
    teamName: team ? `${team.city || ''} ${team.nickname || ''}`.trim() || 'your team' : 'your team',
    season:   state ? seasonName(state.seasonNum || 1) : '',
    record:   team ? formatTeamRecord(team, state.phase) : '',
    onDelete: async () => {
      if (_tickInterval) { clearInterval(_tickInterval); _tickInterval = null; }
      await StateManager.deleteAllSlots();
      _showScreen('setup');
      const { mount: mountSetup } = await import('./screens/SetupScreen.js');
      mountSetup();
    },
  });
}

// ─────────────────────────────────────────────────────────────
// AUDIO SYSTEM (ported from v1 Chapter 2)
// Web Audio API — all sounds generated procedurally, no files.
// ─────────────────────────────────────────────────────────────

let _audioCtx = null;

function _getAudioCtx() {
  if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return _audioCtx;
}

/**
 * warmUpAudio()
 * Must be called from a user gesture (tap) before any sound plays.
 * Resumes a suspended AudioContext and primes it with a silent buffer.
 * Called by App on the first tap anywhere in the app.
 */
export function warmUpAudio() {
  try {
    const ctx = _getAudioCtx();
    if (ctx.state === 'suspended') ctx.resume();
    const buf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.start(0);
  } catch (e) {}
}

/**
 * playTone(freq, type, duration, vol, delay)
 * Plays a single synthesized tone. Respects soundEnabled and soundVolume.
 */
export function playTone(freq, type, duration, vol, delay = 0) {
  if (!_soundEnabled) return;
  try {
    const ctx  = _getAudioCtx();
    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = type;
    const t = ctx.currentTime + delay;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol * _soundVolume, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.start(t);
    osc.stop(t + duration + 0.01);
  } catch (e) {}
}

/**
 * playClick()
 * Short noise burst for button taps. Matches v1 exactly.
 */
export function playClick() {
  if (!_soundEnabled) return;
  haptic(10);
  try {
    const ctx     = _getAudioCtx();
    const t       = ctx.currentTime;
    const bufSize = ctx.sampleRate * 0.08;
    const buf     = ctx.createBuffer(1, bufSize, ctx.sampleRate);
    const data    = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src  = ctx.createBufferSource();
    src.buffer = buf;
    const bp   = ctx.createBiquadFilter();
    bp.type    = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 3.5;
    const ls   = ctx.createBiquadFilter();
    ls.type    = 'lowshelf';
    ls.frequency.value = 200;
    ls.gain.value = 6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55 * _soundVolume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    src.connect(bp); bp.connect(ls); ls.connect(gain); gain.connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.08);
  } catch (e) {}
}

/** Win sound — ascending major triad */
export function playSoundWin() {
  haptic([15, 10, 20]);
  playTone(523,  'sine', 0.12, 0.18);
  playTone(659,  'sine', 0.12, 0.18, 0.10);
  playTone(784,  'sine', 0.14, 0.20, 0.20);
  playTone(1047, 'sine', 0.10, 0.22, 0.32);
}

/** Loss sound — descending minor drop */
export function playSoundLoss() {
  haptic([12]);
  playTone(494, 'sine',     0.14, 0.14);
  playTone(440, 'sine',     0.14, 0.13, 0.14);
  playTone(370, 'sine',     0.16, 0.12, 0.28);
  playTone(294, 'triangle', 0.18, 0.10, 0.42);
}

/** First pitch — celebratory ascending chime */
export function playSoundFirstPitch() {
  haptic([10, 20, 10, 20, 15]);
  playTone(523,  'sine', 0.13, 0.09);
  playTone(659,  'sine', 0.13, 0.09, 0.10);
  playTone(784,  'sine', 0.14, 0.10, 0.20);
  playTone(1047, 'sine', 0.18, 0.14, 0.32);
}

/** Positive action (card accept, trade success etc.) */
export function playSoundPositive() {
  haptic([15, 50, 25]);
  playTone(523, 'sine', 0.12, 0.12);
  playTone(659, 'sine', 0.12, 0.12, 0.10);
  playTone(784, 'sine', 0.18, 0.12, 0.20);
}

/** Negative action (card decline, error) */
export function playSoundNegative() {
  haptic([25, 40, 25]);
  playTone(330, 'sine', 0.14, 0.12);
  playTone(277, 'sine', 0.20, 0.12, 0.15);
}

/** Modal / sheet open */
export function playSoundOpen() {
  haptic(8);
  playTone(698, 'sine', 0.10, 0.07);
  playTone(880, 'sine', 0.10, 0.07, 0.08);
}

// Wire warmUpAudio to first user tap anywhere in the app
document.addEventListener('pointerdown', warmUpAudio, { once: true });
// r154 every bottom sheet closes with a swipe down.
installSwipeClose();

// ─────────────────────────────────────────────────────────────
// SETTINGS — DEVICE PREFERENCES (localStorage, not save-slot)
// ─────────────────────────────────────────────────────────────

let _soundEnabled   = localStorage.getItem('bgm_sound')   !== 'false';
let _soundVolume    = parseFloat(localStorage.getItem('bgm_volume')         || '0.5');
let _hapticEnabled  = localStorage.getItem('bgm_haptic')  !== 'false';
let _hapticIntensity = parseFloat(localStorage.getItem('bgm_haptic_intensity') || '0.5');

/**
 * haptic(pattern)
 * Fires vibration if enabled. Pattern is array of ms durations or single number.
 */
export function haptic(pattern) {
  if (!_hapticEnabled) return;
  try {
    if (!navigator.vibrate) return;
    const p = Array.isArray(pattern) ? pattern : [pattern];
    navigator.vibrate(p.map(v => Math.round(v * _hapticIntensity)));
  } catch (e) {}
}

// ─────────────────────────────────────────────────────────────
// SETTINGS — REFRESH (called every time modal opens)
// ─────────────────────────────────────────────────────────────

/**
 * _refreshSettingsSwatches()
 * Called every time the settings modal opens.
 * Syncs all display values from current state + localStorage.
 */
function _refreshSettingsSwatches() {
  const state = StateManager.get();
  if (!state) return;

  // ── Team info ─────────────────────────────────────────────
  const teamNameEl = document.getElementById('settings-team-name');
  if (teamNameEl) {
    const city = state.userTeam?.city     || '';
    const nick = state.userTeam?.nickname || '';
    teamNameEl.textContent = `${city} ${nick}`.trim() || '—';
  }
  const seasonEl = document.getElementById('settings-season-val');
  if (seasonEl) seasonEl.textContent = seasonName(state.seasonNum || 1);

  // Close edit panel on open (stale state)
  const editPanel = document.getElementById('settings-team-edit-panel');
  if (editPanel) editPanel.style.display = 'none';

  // ── Color sliders ─────────────────────────────────────────
  const currentPrimary   = state.settings?.primaryColor   || '#F5D253';
  const currentSecondary = state.settings?.secondaryColor || '#22C55E';

  const primaryHueSlider   = document.getElementById('settings-primary-hue');
  const secondaryHueSlider = document.getElementById('settings-secondary-hue');
  const primarySwatch      = document.getElementById('settings-primary-swatch');
  const secondarySwatch    = document.getElementById('settings-secondary-swatch');

  if (primaryHueSlider) primaryHueSlider.value = _hexToHue(currentPrimary);
  if (secondaryHueSlider) secondaryHueSlider.value = _hexToHue(currentSecondary);
  if (primarySwatch)   primarySwatch.style.background   = currentPrimary;
  if (secondarySwatch) secondarySwatch.style.background = currentSecondary;

  _updateColorPreview(currentPrimary, currentSecondary);

  // ── Theme ─────────────────────────────────────────────────
  const currentTheme = state.settings?.theme || 'dark';
  document.querySelectorAll('.settings-theme-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.theme === currentTheme);
  });
  const themeValue = document.getElementById('settings-theme-value');
  if (themeValue) {
    themeValue.textContent = { dark: 'Dark', light: 'Light', auto: 'Auto' }[currentTheme] || 'Dark';
  }

  // ── Messages (r296 §122.180 the mode) ─────────────────────
  _renderMessageMode(state.settings?.messageMode || MESSAGE_MODES.NORMAL);
  _renderLeagueNews(state);

  // ── Sound ─────────────────────────────────────────────────
  const soundToggle = document.getElementById('sound-toggle');
  if (soundToggle) soundToggle.checked = _soundEnabled;
  const volSlider = document.getElementById('vol-slider');
  if (volSlider) {
    volSlider.value    = Math.round(_soundVolume * 100);
    volSlider.disabled = !_soundEnabled;
  }
  const volRow = document.getElementById('vol-row');
  if (volRow) volRow.style.opacity = _soundEnabled ? '1' : '0.4';

  // ── Haptic ────────────────────────────────────────────────
  const hapticToggle = document.getElementById('haptic-toggle');
  if (hapticToggle) hapticToggle.checked = _hapticEnabled;
  const hapticSlider = document.getElementById('haptic-slider');
  if (hapticSlider) {
    hapticSlider.value    = Math.round(_hapticIntensity * 100);
    hapticSlider.disabled = !_hapticEnabled;
  }
  const hapticRow = document.getElementById('haptic-row');
  if (hapticRow) hapticRow.style.opacity = _hapticEnabled ? '1' : '0.4';

  // ── Notifications ─────────────────────────────────────────
  _refreshNotifStatus();

  // r213 §122.91 no quiet hours: the phone's own settings silence it; the staff keep their working day.
  const _push = StateManager.get()?.push || {};
  const gr = document.getElementById('game-reminder-toggle');
  if (gr) gr.checked = _push.gameReminder !== false;   // §99 on unless turned off
  // r138 §120 each kind of push: on unless turned off.
  document.querySelectorAll('.push-alert-toggle').forEach(el => { el.checked = alertOn(StateManager.get(), el.dataset.alert); });   // (r428 league news follows the mode until the GM sets it)

  // Always reset to main view
  document.getElementById('settings-view-main')?.classList.remove('tdm-view-hidden');
  document.getElementById('settings-view-teams')?.classList.add('tdm-view-hidden');
}

// ─────────────────────────────────────────────────────────────
// SETTINGS — INIT (called once at app boot)
// ─────────────────────────────────────────────────────────────

/**
 * _initSettingsPickers()
 * Wires ALL settings event listeners. Called once during init().
 * Never called again — listeners persist on the DOM.
 */
function _initSettingsPickers() {
  // ── Sound toggle ──────────────────────────────────────────
  document.getElementById('sound-toggle')?.addEventListener('change', (e) => {
    _soundEnabled = e.target.checked;
    localStorage.setItem('bgm_sound', _soundEnabled ? 'true' : 'false');
    const volSlider = document.getElementById('vol-slider');
    const volRow    = document.getElementById('vol-row');
    if (volSlider) volSlider.disabled = !_soundEnabled;
    if (volRow)    volRow.style.opacity = _soundEnabled ? '1' : '0.4';
  });

  document.getElementById('vol-slider')?.addEventListener('input', (e) => {
    _soundVolume = e.target.value / 100;
    localStorage.setItem('bgm_volume', _soundVolume);
  });

  // ── Haptic toggle ─────────────────────────────────────────
  document.getElementById('haptic-toggle')?.addEventListener('change', (e) => {
    _hapticEnabled = e.target.checked;
    localStorage.setItem('bgm_haptic', _hapticEnabled ? 'true' : 'false');
    const hapticSlider = document.getElementById('haptic-slider');
    const hapticRow    = document.getElementById('haptic-row');
    if (hapticSlider) hapticSlider.disabled = !_hapticEnabled;
    if (hapticRow)    hapticRow.style.opacity = _hapticEnabled ? '1' : '0.4';
    if (_hapticEnabled) haptic([15, 8, 15]); // confirm buzz on enable
  });

  document.getElementById('haptic-slider')?.addEventListener('input', (e) => {
    _hapticIntensity = e.target.value / 100;
    localStorage.setItem('bgm_haptic_intensity', _hapticIntensity);
    haptic([12]); // preview on drag
  });

  // ── Notifications ─────────────────────────────────────────
  document.getElementById('notif-enable-btn')?.addEventListener('click', _requestNotifPermission);
  document.getElementById('notif-fix-btn')?.addEventListener('click', _requestNotifPermission);   // r134 repair
  document.getElementById('notif-toggle')?.addEventListener('change', _toggleNotifications);
  document.getElementById('notif-test-btn')?.addEventListener('click', _sendTestNotification);

  // §99 the 30-minute game reminder (a push, never an inbox card).
  document.getElementById('game-reminder-toggle')?.addEventListener('change', (e) => {
    if (!StateManager.get()) return;
    StateManager.mutate(s => { s.push = { ...(s.push || {}), gameReminder: e.target.checked }; });
    _syncPush({ immediate: true });
  });
  // r138 §120 which kinds of push this GM wants.
  document.querySelectorAll('.push-alert-toggle').forEach(el => el.addEventListener('change', (e) => {
    if (!StateManager.get()) return;
    const kind = e.target.dataset.alert;
    StateManager.mutate(s => { s.push = { ...(s.push || {}), alerts: { ...(s.push?.alerts || {}), [kind]: e.target.checked } }; });
    _syncPush({ immediate: true });
  }));

  // ── Team info edit ────────────────────────────────────────
  document.getElementById('settings-team-edit-btn')?.addEventListener('click', () => {
    const panel = document.getElementById('settings-team-edit-panel');
    if (!panel) return;
    const isOpen = panel.style.display !== 'none';
    if (!isOpen) {
      // Populate fields with current values
      const st = StateManager.get();
      const cityInput = document.getElementById('settings-edit-city');
      const nickInput = document.getElementById('settings-edit-nick');
      const abbrInput = document.getElementById('settings-edit-abbr');
      if (cityInput) cityInput.value = st?.userTeam?.city     || '';
      if (nickInput) nickInput.value = st?.userTeam?.nickname || '';
      if (abbrInput) abbrInput.value = st?.userTeam?.abbr     || '';
    }
    panel.style.display = isOpen ? 'none' : 'block';
  });

  document.getElementById('settings-team-cancel-btn')?.addEventListener('click', () => {
    const panel = document.getElementById('settings-team-edit-panel');
    if (panel) panel.style.display = 'none';
  });

  document.getElementById('settings-team-save-btn')?.addEventListener('click', () => {
    const city = document.getElementById('settings-edit-city')?.value.trim();
    const nick = document.getElementById('settings-edit-nick')?.value.trim();
    const abbr = document.getElementById('settings-edit-abbr')?.value.trim().toUpperCase().replace(/[^A-Z]/g, '');

    if (!city || !nick) { showToast('City and nickname are required.', 'negative'); return; }
    if (!abbr || abbr.length < 2) { showToast('Abbreviation must be 2–3 letters.', 'negative'); return; }

    StateManager.mutate(st => {
      st.userTeam.city     = city;
      st.userTeam.nickname = nick;
      st.userTeam.abbr     = abbr;
    });

    // Update header display
    updateHeader(StateManager.get());

    // Refresh team name display in settings
    const teamNameEl = document.getElementById('settings-team-name');
    if (teamNameEl) teamNameEl.textContent = `${city} ${nick}`;

    // Close edit panel
    const panel = document.getElementById('settings-team-edit-panel');
    if (panel) panel.style.display = 'none';

    showToast('Team info updated.', 'positive');
    EventBus.emit('roster:changed');
  });

  // Abbr input: uppercase + letters only
  document.getElementById('settings-edit-abbr')?.addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '');
  });

  // ── Color hue sliders ─────────────────────────────────────
  document.getElementById('settings-primary-hue')?.addEventListener('input', (e) => {
    const hex = _hueToHex(parseInt(e.target.value));
    const swatch = document.getElementById('settings-primary-swatch');
    if (swatch) swatch.style.background = hex;

    const st = StateManager.get();
    const secondary = st?.settings?.secondaryColor || '#22C55E';
    StateManager.mutate(s => { s.settings.primaryColor = hex; });
    applyTeamColors(hex, secondary, st?.settings?.theme);
    _updateColorPreview(hex, secondary);
    EventBus.emit('settings:colorChanged', { primary: hex, secondary });
  });

  document.getElementById('settings-secondary-hue')?.addEventListener('input', (e) => {
    const hex = _hueToHex(parseInt(e.target.value));
    const swatch = document.getElementById('settings-secondary-swatch');
    if (swatch) swatch.style.background = hex;

    const st = StateManager.get();
    const primary = st?.settings?.primaryColor || '#F5D253';
    StateManager.mutate(s => { s.settings.secondaryColor = hex; });
    applyTeamColors(primary, hex, st?.settings?.theme);
    _updateColorPreview(primary, hex);
    EventBus.emit('settings:colorChanged', { primary, secondary: hex });
  });

  // ── Expand/collapse: colors panel ────────────────────────
  const colorsRow  = document.getElementById('settings-colors-row');
  const colorPanel = document.getElementById('settings-color-panel');
  const themeRow   = document.getElementById('settings-theme-row');
  const themePanel = document.getElementById('settings-theme-panel');

  colorsRow?.addEventListener('click', () => {
    const isOpen = colorPanel?.style.display !== 'none';
    if (colorPanel) colorPanel.style.display = isOpen ? 'none' : 'block';
    if (themePanel) themePanel.style.display = 'none';
  });

  // r296 §122.180 the Messages mode: its row opens the choices
  const modeRow = document.getElementById('settings-mode-row');
  const modePanel = document.getElementById('settings-mode-panel');
  modeRow?.addEventListener('click', () => {
    const isOpen = modePanel?.style.display !== 'none';
    if (modePanel) modePanel.style.display = isOpen ? 'none' : 'block';
  });
  // r445 §122.345 Push Notifications and League News: collapsed until their row is tapped
  for (const [rowId, panelId] of [['settings-push-row', 'settings-push-panel'], ['settings-news-row', 'settings-news-panel']]) {
    const row = document.getElementById(rowId), panel = document.getElementById(panelId);
    row?.addEventListener('click', () => {
      const open = panel?.style.display === 'none';
      if (panel) panel.style.display = open ? 'block' : 'none';
      const ch = row.querySelector('.settings-row-chevron'); if (ch) ch.style.transform = open ? 'rotate(90deg)' : '';
    });
  }
  // r427 §122.325 League News (wire(): one listener each)
  document.getElementById('league-news-toggle')?.addEventListener('change', (e) => { const on = e.target.checked; _setLeagueNews(() => ({ on })); });
  document.getElementById('league-news-kinds')?.addEventListener('change', (e) => {
    const k = e.target.closest('.league-news-kind')?.dataset.kind;
    if (k) { const on = e.target.checked; _setLeagueNews((cur) => ({ kinds: { ...(cur.kinds || {}), [k]: on } })); }
  });
  document.getElementById('league-news-who')?.addEventListener('click', (e) => {
    const who = e.target.closest('[data-who]')?.dataset.who;
    if (who) _setLeagueNews(() => ({ who }));
  });
  document.getElementById('settings-mode-options')?.addEventListener('click', (e) => {
    const mode = e.target.closest('[data-mode]')?.dataset.mode;
    if (!mode || !MESSAGE_MODES_SHOWN.includes(mode)) return;
    StateManager.mutate(st => { st.settings.messageMode = mode; });
    _renderMessageMode(mode);
    _renderLeagueNews(StateManager.get());   // (r427 the default follows the mode, until the GM touches it)
    document.querySelectorAll('.push-alert-toggle[data-alert="leagueNews"]').forEach(el => { el.checked = alertOn(StateManager.get(), 'leagueNews'); });   // r428
    EventBus.emit('settings:messageModeChanged', { mode });
    _syncPush();   // (the planned messages the staff will take send no push)
  });

  themeRow?.addEventListener('click', () => {
    const isOpen = themePanel?.style.display !== 'none';
    if (themePanel) themePanel.style.display = isOpen ? 'none' : 'block';
    if (colorPanel) colorPanel.style.display = 'none';
  });

  // ── Theme buttons ─────────────────────────────────────────
  document.querySelectorAll('.settings-theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const newTheme = btn.dataset.theme;
      StateManager.mutate(st => { st.settings.theme = newTheme; });

      const s = StateManager.get();
      applyTheme(newTheme, s.settings.primaryColor, s.settings.secondaryColor);

      document.querySelectorAll('.settings-theme-btn').forEach(b => {
        b.classList.toggle('active', b.dataset.theme === newTheme);
      });

      const themeValue = document.getElementById('settings-theme-value');
      if (themeValue) {
        themeValue.textContent = { dark: 'Dark', light: 'Light', auto: 'Auto' }[newTheme] || 'Dark';
      }
      EventBus.emit('settings:themeChanged', { theme: newTheme });
    });
  });

  // ── League team names ─────────────────────────────────────
  document.getElementById('settings-league-teams-btn')?.addEventListener('click', () => {
    _openLeagueTeamsView();
  });

  document.getElementById('settings-teams-back-btn')?.addEventListener('click', () => {
    document.getElementById('settings-view-teams')?.classList.add('tdm-view-hidden');
    document.getElementById('settings-view-main')?.classList.remove('tdm-view-hidden');
  });

  document.getElementById('league-teams-reset-btn')?.addEventListener('click', () => {
    _renderLeagueTeamsList(_getLeagueTeamDefaults());
  });

  document.getElementById('league-teams-apply-btn')?.addEventListener('click', () => {
    _applyLeagueTeams();
  });
}

/**
 * _updateColorPreview(primary, secondary)
 * Updates the two small dots on the collapsed Team Colors row.
 * Accepts hex strings or palette IDs — handled by formatters._resolveColor.
 */
function _updateColorPreview(primary, secondary) {
  const previewEl = document.getElementById('settings-color-preview');
  if (!previewEl) return;
  // Both values are now hex strings from hue sliders
  const pHex = primary  || '#F5D253';
  const sHex = secondary || '#22C55E';
  previewEl.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:5px;">
      <span style="width:12px;height:12px;border-radius:50%;background:${pHex};display:inline-block;"></span>
      <span style="width:12px;height:12px;border-radius:50%;background:${sHex};display:inline-block;"></span>
    </span>`;
}

// ─────────────────────────────────────────────────────────────
// SETTINGS — NOTIFICATIONS
// ─────────────────────────────────────────────────────────────

const _NOTIF_PREF_KEY = 'bgm_notif_enabled';

let _notifStatusToken = 0;

/**
 * _refreshNotifStatus()
 * r134 the Settings line says what is true for this device, not just what the
 * browser permission is. "Enabled" used to show while the device had no push
 * subscription and the worker held nothing for it (Oct 26 – Nov 7). With
 * permission granted the line reads "Checking…" until PushClient.deviceStatus()
 * answers (it repairs a missing subscription first, then asks the worker).
 */
function _refreshNotifStatus() {
  const status     = document.getElementById('notif-status');
  const enableBtn  = document.getElementById('notif-enable-btn');
  const toggleWrap = document.getElementById('notif-toggle-label');
  const toggle     = document.getElementById('notif-toggle');
  const testRow    = document.getElementById('notif-test-row');
  const options    = document.getElementById('notif-options');   // r348 §122.249 the individual alerts
  const token      = ++_notifStatusToken;
  const show = (text, cls = '') => { if (status) { status.textContent = text; status.className = 'notif-status ' + cls; } };
  const repairBtn = document.getElementById('notif-fix-btn');
  const fixBtn = (label) => {
    // 'Enable' (never asked) sits beside the toggle; a repair sits under the line.
    if (enableBtn) enableBtn.style.display = label === 'Enable' ? 'inline-block' : 'none';
    if (repairBtn) { repairBtn.style.display = label && label !== 'Enable' ? 'inline-block' : 'none';
                     if (label && label !== 'Enable') repairBtn.textContent = label; }
  };

  if (!('Notification' in window)) {
    show('Not supported on this device');
    const o = document.getElementById('notif-options'); if (o) o.style.display = 'none';
    return;
  }
  const perm = Notification.permission;

  if (perm === 'denied') {
    show('Blocked — change in browser settings', 'denied');
    fixBtn(null);
    if (toggleWrap) toggleWrap.style.display = 'none';
    if (testRow)    testRow.style.display = 'none';
    if (options)    options.style.display = 'none';
    return;
  }
  if (perm !== 'granted') {
    show('Not enabled');
    fixBtn('Enable');
    if (toggleWrap) toggleWrap.style.display = 'none';
    if (testRow)    testRow.style.display = 'none';
    if (options)    options.style.display = 'none';
    return;
  }

  const enabled = localStorage.getItem(_NOTIF_PREF_KEY) !== 'false';
  if (toggleWrap) toggleWrap.style.display = 'inline-flex';
  if (toggle)     toggle.checked = enabled;
  if (testRow)    testRow.style.display = enabled ? '' : 'none';
  if (options)    options.style.display = enabled ? '' : 'none';
  fixBtn(null);
  if (!enabled) { show('Paused'); return; }

  show('Checking…');
  import('./PushClient.js').then(P => P.deviceStatus()).then(r => {
    if (token !== _notifStatusToken) return;   // a newer refresh is on its way
    if (r.state === 'receiving') {
      const n = r.scheduled || 0;
      show(`Receiving on this device · ${n ? `${n} alert${n === 1 ? '' : 's'} scheduled` : 'nothing scheduled yet'}`, 'granted');
    } else if (r.state === 'unregistered') {
      show('Not registered on this device — alerts won\'t arrive', 'denied');
      fixBtn('Register This Device');
    } else if (r.state === 'unreachable') {
      show('Couldn\'t reach the notification server — check your connection');
    } else if (r.state === 'paused') {
      show('Paused');
    } else {
      show('Enabled', 'granted');   // 'unknown': the worker predates its /device check
    }
  }).catch(() => { if (token === _notifStatusToken) show('Enabled', 'granted'); });
}

async function _requestNotifPermission() {
  const { enablePush } = await import('./PushClient.js');
  const result = await enablePush();
  if (result === 'granted') {
    showToast('Notifications on — new messages will reach this device.', 'positive', 3000);
  } else if (result === 'unreachable') {
    showToast('Couldn\'t reach the notification server. Check your connection and try again.', 'negative', 4000);
  } else if (result === 'error') {
    showToast('Could not register this device for notifications. Try again.', 'negative', 3500);
  } else if (result === 'unsupported') {
    showToast('This browser does not support push notifications. Install the app to your home screen first.', 'neutral', 4500);
  }
  _refreshNotifStatus();
}

async function _toggleNotifications(e) {
  const on = e.target.checked;
  localStorage.setItem(_NOTIF_PREF_KEY, on ? 'true' : 'false');
  _refreshNotifStatus();
  // Paused → the worker's schedule for this device is cleared; resumed → re-sent.
  const { syncPushSchedule } = await import('./PushClient.js');
  syncPushSchedule({ immediate: true });
}

async function _sendTestNotification() {
  const { sendTestPush } = await import('./PushClient.js');
  const r = await sendTestPush();
  if (r.ok) {
    showToast('✅ Test delivered to your device now. A second one arrives in ~90s — close the app to check it arrives while closed.', 'positive', 7000);
    _refreshNotifStatus();
    return;
  }
  // Show the real reason so a failure can be diagnosed from the phone.
  let why = r.error || `push service answered ${r.status}${r.response ? ': ' + r.response.slice(0, 90) : ''}`;
  if (r.keys && r.keys.privateMatchesPublic === false) why = 'server VAPID private key does not match its public key';
  else if (r.keys && r.keys.subjectValid === false)    why = 'server VAPID_SUBJECT must start with mailto: or https:';
  else if (r.keys?.error)                              why = r.keys.error;
  console.error('[Push test]', r);
  showToast(`❌ Push test failed — ${why}`, 'negative', 9000);
}

// ─────────────────────────────────────────────────────────────
// SETTINGS — LEAGUE TEAM NAMES
// ─────────────────────────────────────────────────────────────

const _LEAGUE_TEAM_DEFAULTS_BY_REGION = {
  north: [
    { city: 'Ironfield',   nickname: 'Bears',       abbr: 'IRF' },
    { city: 'Greystone',   nickname: 'Foxes',       abbr: 'GRS' },
    { city: 'Northhaven',  nickname: 'Pines',       abbr: 'NHV' },
    { city: 'Ridgecrest',  nickname: 'Owls',        abbr: 'RDC' },
    { city: 'Hollowbrook', nickname: 'Herons',      abbr: 'HLB' },
    { city: 'Coldwater',   nickname: 'Elk',         abbr: 'CLW' },
    { city: 'Frostburg',   nickname: 'Lynx',        abbr: 'FBG' },
    { city: 'Ashmont',     nickname: 'Ravens',      abbr: 'ASH' },
    { city: 'Clearfield',  nickname: 'Bucks',       abbr: 'CLF' },
  ],
  south: [
    { city: 'Bayside',     nickname: 'Pelicans',    abbr: 'BSY' },
    { city: 'Palmetto',    nickname: 'Kings',       abbr: 'PLM' },
    { city: 'Sunridge',    nickname: 'Hawks',       abbr: 'SRG' },
    { city: 'Copperfield', nickname: 'Bulls',       abbr: 'CPF' },
    { city: 'Bayou',       nickname: 'Herons',      abbr: 'BYO' },
    { city: 'Crestview',   nickname: 'Gators',      abbr: 'CRV' },
    { city: 'Suncoast',    nickname: 'Tarpon',      abbr: 'SCT' },
    { city: 'Delta',       nickname: 'Cranes',      abbr: 'DLT' },
    { city: 'Mossglen',    nickname: 'Foxes',       abbr: 'MSG' },
  ],
  east: [
    { city: 'Harborview',  nickname: 'Gulls',       abbr: 'HBR' },
    { city: 'Tideland',    nickname: 'Anchors',     abbr: 'TDL' },
    { city: 'Seagrove',    nickname: 'Osprey',      abbr: 'SVL' },
    { city: 'Lightshore',  nickname: 'Breakers',    abbr: 'LSH' },
    { city: 'Millbay',     nickname: 'Sails',       abbr: 'MBY' },
    { city: 'Cliffport',   nickname: 'Herons',      abbr: 'CLP' },
    { city: 'Cheswick',    nickname: 'Skippers',    abbr: 'CHP' },
    { city: 'Reedmont',    nickname: 'Cranes',      abbr: 'RMD' },
    { city: 'Gulfport',    nickname: 'Mullets',     abbr: 'GLP' },
  ],
  west: [
    { city: 'Mesaview',    nickname: 'Condors',     abbr: 'MSV' },
    { city: 'Peakstone',   nickname: 'Pumas',       abbr: 'PKS' },
    { city: 'Canyon',      nickname: 'Rams',        abbr: 'CYN' },
    { city: 'Dryrock',     nickname: 'Hawks',       abbr: 'DRT' },
    { city: 'Highgrass',   nickname: 'Coyotes',     abbr: 'HGS' },
    { city: 'Arroyo',      nickname: 'Dust Devils', abbr: 'ARD' },
    { city: 'Ridgeway',    nickname: 'Eagles',      abbr: 'RDW' },
    { city: 'Sundusted',   nickname: 'Vipers',      abbr: 'SDT' },
    { city: 'Saltflat',    nickname: 'Scorpions',   abbr: 'SLF' },
  ],
};

// Helper to get defaults for current save's region
function _getLeagueTeamDefaults() {
  const region = StateManager.get()?.settings?.region || 'north';
  return _LEAGUE_TEAM_DEFAULTS_BY_REGION[region] || _LEAGUE_TEAM_DEFAULTS_BY_REGION.north;
}

function _openLeagueTeamsView() {
  const st = StateManager.get();
  if (!st) return;

  // leagueTeams objects have `name` (e.g. "New York Empire") and `abbr`
  // but not separate city/nickname fields — split name for the editor.
  const teams = (st.leagueTeams || []).map(t => {
    const parts    = (t.name || '').trim().split(' ');
    const nickname = parts.length > 1 ? parts[parts.length - 1] : (t.name || '');
    const city     = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
    return {
      city:     t.city     || city,     // use stored city if rename already applied
      nickname: t.nickname || nickname,
      abbr:     t.abbr     || '',
    };
  });

  _renderLeagueTeamsList(teams);

  document.getElementById('settings-view-main')?.classList.add('tdm-view-hidden');
  document.getElementById('settings-view-teams')?.classList.remove('tdm-view-hidden');
}

function _renderLeagueTeamsList(teams) {
  const list = document.getElementById('league-teams-list');
  if (!list) return;

  list.innerHTML = teams.map((t, i) => `
    <div class="league-team-row">
      <div class="league-team-row-label">TEAM ${i + 1}</div>
      <div class="league-team-fields">
        <input class="league-team-input league-team-city" data-idx="${i}"
          type="text" maxlength="14" value="${_escapeAttr(t.city)}"
          placeholder="City">
        <input class="league-team-input league-team-nick" data-idx="${i}"
          type="text" maxlength="14" value="${_escapeAttr(t.nickname)}"
          placeholder="Nickname">
        <input class="league-team-input league-team-abbr" data-idx="${i}"
          type="text" maxlength="3" value="${_escapeAttr(t.abbr)}"
          placeholder="ABC">
      </div>
      <div class="league-team-error" data-idx="${i}"></div>
    </div>
  `).join('');

  // Wire abbr inputs to uppercase
  list.querySelectorAll('.league-team-abbr').forEach(input => {
    input.addEventListener('input', () => {
      input.value = input.value.toUpperCase().replace(/[^A-Z]/g, '');
      _validateLeagueTeams();
    });
  });
  list.querySelectorAll('.league-team-city, .league-team-nick').forEach(input => {
    input.addEventListener('input', _validateLeagueTeams);
  });

  _validateLeagueTeams();
}

function _validateLeagueTeams() {
  const cities  = [...document.querySelectorAll('.league-team-city')].map(el => el.value.trim());
  const nicks   = [...document.querySelectorAll('.league-team-nick')].map(el => el.value.trim());
  const abbrs   = [...document.querySelectorAll('.league-team-abbr')].map(el => el.value.trim().toUpperCase());
  const errors  = document.querySelectorAll('.league-team-error');
  const applyBtn = document.getElementById('league-teams-apply-btn');
  let valid = true;

  abbrs.forEach((abbr, i) => {
    const err = errors[i];
    if (!err) return;
    let msg = '';
    if (!cities[i])           msg = 'City is required.';
    else if (!nicks[i])       msg = 'Nickname is required.';
    else if (abbr.length < 2) msg = 'Abbreviation must be 2–3 letters.';
    else {
      const dupAbbr = abbrs.findIndex((a, j) => a === abbr && j !== i);
      if (dupAbbr >= 0) msg = 'Duplicate abbreviation.';
      else {
        const fullName = cities[i] + ' ' + nicks[i];
        const dupName  = cities.findIndex((c, j) => j !== i && c + ' ' + nicks[j] === fullName);
        if (dupName >= 0) msg = 'Duplicate team name.';
      }
    }
    err.textContent     = msg;
    err.style.display   = msg ? '' : 'none';
    if (msg) valid = false;
  });

  if (applyBtn) {
    applyBtn.disabled     = !valid;
    applyBtn.style.opacity = valid ? '1' : '0.4';
    applyBtn.style.cursor  = valid ? 'pointer' : 'not-allowed';
  }
  return valid;
}

function _applyLeagueTeams() {
  if (!_validateLeagueTeams()) return;

  const cities = [...document.querySelectorAll('.league-team-city')].map(el => el.value.trim());
  const nicks  = [...document.querySelectorAll('.league-team-nick')].map(el => el.value.trim());
  const abbrs  = [...document.querySelectorAll('.league-team-abbr')].map(el => el.value.trim().toUpperCase());

  StateManager.mutate(st => {
    (st.leagueTeams || []).forEach((t, i) => {
      if (cities[i] === undefined) return;
      const oldAbbr = t.abbr;
      const oldName = t.name;
      t.name     = `${cities[i]} ${nicks[i]}`;  // primary name field used by engines
      t.city     = cities[i];                    // stored for future settings edits
      t.nickname = nicks[i];
      t.abbr     = abbrs[i];

      // Cascade name change to user schedule opponent strings (what the schedule shows; r282 §122.161 every
      // lookup goes by game.opponentId, so a rename can't lose the club).
      if (oldName !== t.name && st.schedule) {
        for (const game of st.schedule) {
          if (game.opponentId === t.id) game.opponent = t.name;   // (r282 by the club's id)
        }
      }

      // Cascade abbr change to league schedule game entries
      if (oldAbbr !== abbrs[i] && st.leagueSchedule?.dayMap) {
        for (const dayGames of Object.values(st.leagueSchedule.dayMap)) {
          for (const game of dayGames) {
            if (game.homeId === t.id) game.homeAbbr = abbrs[i];
            if (game.awayId === t.id) game.awayAbbr = abbrs[i];
          }
        }
      }
    });
  });

  // Return to main settings view
  document.getElementById('settings-view-teams')?.classList.add('tdm-view-hidden');
  document.getElementById('settings-view-main')?.classList.remove('tdm-view-hidden');

  showToast('League team names updated.', 'positive');
  EventBus.emit('roster:changed');
}

// ─────────────────────────────────────────────────────────────
// SETTINGS — COLOR HELPERS (shared with SetupScreen pattern)
// ─────────────────────────────────────────────────────────────

function _hueToHex(hue) {
  const s = 78;
  let l;
  if (hue >= 40  && hue <= 80)  l = 52;
  else if (hue >= 100 && hue <= 160) l = 45;
  else l = 55;
  return _hslToHex(hue, s, l);
}

function _hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const a = s * Math.min(l, 1 - l);
  const f = n => {
    const k     = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

function _hexToHue(hex) {
  if (!hex || hex.length < 7) return 48;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let hue;
  if      (max === r) hue = 60 * (((g - b) / d) % 6);
  else if (max === g) hue = 60 * ((b - r) / d + 2);
  else                hue = 60 * ((r - g) / d + 4);
  return Math.round((hue + 360) % 360);
}

function _escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ─────────────────────────────────────────────────────────────
// BOOT
// ─────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', init);

// ─────────────────────────────────────────────────────────────
// SERVICE WORKER REGISTRATION (Phase 14 — PWA)
// ─────────────────────────────────────────────────────────────

/**
 * _refreshUpdateStatus()
 * Shows "new version ready" in Settings when a newer service worker is waiting.
 * Non-destructive — the user applies the update via the refresh button.
 */
async function _refreshUpdateStatus() {
  const statusEl = document.getElementById('app-update-status');
  if (!statusEl) return;
  try {
    let waiting = _pendingUpdate;
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) waiting = true;
    }
    if (waiting) {
      statusEl.textContent = '🔄 New version ready — tap “Check for updates & refresh”';
      statusEl.style.color = 'var(--text)';
    } else {
      statusEl.textContent = '';
    }
  } catch { /* ignore */ }
}

if ('serviceWorker' in navigator) {
  // Reload exactly once when a new service worker takes control (after the user
  // applies an update via the refresh button → SKIP_WAITING → controllerchange).
  let _reloadedForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (_reloadedForUpdate) return;
    _reloadedForUpdate = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/baseball-gm/sw.js', { scope: '/baseball-gm/' })
      .then(registration => {
        console.log('[App] Service worker registered — scope:', registration.scope);

        // A newer build already waiting from a previous visit — surface it (don't force a mid-game reload).
        if (registration.waiting && navigator.serviceWorker.controller) {
          _pendingUpdate = true;
          _refreshUpdateStatus();
        }

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              // New version downloaded — surface it; the user applies it when ready.
              _pendingUpdate = true;
              _refreshUpdateStatus();
            }
          });
        });
      })
      .catch(err => {
        console.warn('[App] Service worker registration failed:', err);
      });
  });
}
