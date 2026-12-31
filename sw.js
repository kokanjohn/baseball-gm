/**
 * sw.js — Service Worker for The Front Office PWA
 *
 * Strategy: cache-first for all app shell assets, network fallback.
 * On install: pre-cache all known static assets.
 * On activate: delete stale caches from previous versions.
 * On fetch: serve from cache, fall back to network, cache new responses.
 *
 * Cache versioning: bump CACHE_VERSION when deploying new builds.
 * This triggers the activate handler to clear the old cache automatically.
 *
 * Rules:
 *   - Never cache cross-origin requests (IndexedDB is handled by the app, not here)
 *   - Never cache the service worker itself
 *   - POST requests and non-GET requests bypass the cache entirely
 *   - If both cache and network fail, serve the offline fallback
 */

const CACHE_VERSION  = 'tfo-v2-r450';
const CACHE_NAME     = `the-front-office-${CACHE_VERSION}`;
const OFFLINE_URL    = '/baseball-gm/index.html';

// ─────────────────────────────────────────────────────────────
// ASSETS TO PRE-CACHE ON INSTALL
// All paths relative to the service worker scope (repo root).
// ─────────────────────────────────────────────────────────────

const PRECACHE_ASSETS = [
  '/baseball-gm/',
  '/baseball-gm/index.html',
  '/baseball-gm/manifest.json',
  '/baseball-gm/icon-192.png',
  '/baseball-gm/icon-512.png',

  // Data layer
  '/baseball-gm/data/constants.js',
  '/baseball-gm/data/region-maps.js',
  '/baseball-gm/data/region-climate.js',
  '/baseball-gm/data/weather-calibration.js',
  '/baseball-gm/data/player-names.js',
  '/baseball-gm/data/cards-pool.js',
  '/baseball-gm/data/cards-moments.js',
  '/baseball-gm/data/cards-first-day.js',   // r211 §122.89
  '/baseball-gm/data/cards-emergency.js',   // r213 §122.91
  '/baseball-gm/data/cards-away.js',   // r217 §122.96
  '/baseball-gm/data/cards-winter.js',   // r218 §122.97
  '/baseball-gm/data/cards-profile.js',   // r219 §122.98
  '/baseball-gm/data/cards-money.js',
  '/baseball-gm/data/card-tokens.js',

  // Store layer
  '/baseball-gm/store/schema.js',
  '/baseball-gm/store/DB.js',
  '/baseball-gm/store/StateManager.js',
  '/baseball-gm/store/SaveParts.js',   // r293 §122.175 the save in parts

  // Engine layer
  '/baseball-gm/engine/PlayerFactory.js',
  '/baseball-gm/engine/FreeAgency.js',
  '/baseball-gm/engine/LeagueFactory.js',
  '/baseball-gm/engine/LeagueHistory.js',
  '/baseball-gm/engine/Diamonds.js',
  '/baseball-gm/engine/FaWatch.js',   // r204 §122.82
  '/baseball-gm/engine/Starred.js',   // r274 §122.153
  '/baseball-gm/engine/FollowUps.js',   // r279 §122.158
  '/baseball-gm/engine/OwnerWatch.js',   // r433 §122.332
  '/baseball-gm/engine/OwnerNotes.js',   // r434 §122.333
  '/baseball-gm/ui/components/FiredSheet.js',   // r436 §122.335
  '/baseball-gm/engine/MessageHistory.js',   // r292 §122.174
  '/baseball-gm/engine/MessageParts.js',   // r294 §122.177 messages in parts
  '/baseball-gm/engine/ClubhouseMeeting.js',   // r423 §122.321
  '/baseball-gm/engine/FaMarket.js',   // r424 §122.322
  '/baseball-gm/engine/PlayerRole.js',          // r418 §122.316 a player's place now
  '/baseball-gm/engine/RoleNotes.js',           // r418 §122.316 what taking a player out costs
  '/baseball-gm/engine/MessageTiers.js',   // r295 §122.178 the tiers
  '/baseball-gm/engine/DayPlan.js',        // r297 §122.183 the day plan
  '/baseball-gm/engine/AroundGame.js',     // r297 §122.183 around the game
  '/baseball-gm/engine/AroundSets.js',     // r322 §122.221 Hardcore's new sets (shared with Normal)
  '/baseball-gm/engine/DayReports.js',     // r328 §122.228 the day reports
  '/baseball-gm/engine/DayParts.js',       // r440 §122.340 time-of-day words follow the arrival hour
  '/baseball-gm/engine/Results.js',        // r329 §122.230 results as decisions
  '/baseball-gm/data/cards-around.js',     // r297 §122.183 its messages
  '/baseball-gm/engine/Memory.js',         // r298 §122.185 memory
  '/baseball-gm/data/parties.js',          // r298 §122.185 the parties
  '/baseball-gm/engine/City.js',           // r299 §122.187 the city
  '/baseball-gm/data/cards-city.js',       // r299 §122.187 its messages
  '/baseball-gm/engine/Calendar.js',       // r300 §122.189 the calendar
  '/baseball-gm/engine/BallDate.js',       // r300 §122.189 the baseball calendar's dates
  '/baseball-gm/engine/cards/EventCards.js', // r300 §122.189 its stories
  '/baseball-gm/data/cards-events.js',     // r300 §122.189 its events and messages
  '/baseball-gm/engine/Rivals.js',         // r302 §122.193 rivals and history
  '/baseball-gm/engine/Rehab.js',          // r305 §122.198 rehab between the diagnosis and the return
  '/baseball-gm/engine/Say.js',            // r306 §122.200 varied wording for the messages written in code
  '/baseball-gm/engine/PlayEdges.js',      // r316 §122.211 decisions that change play
  '/baseball-gm/engine/cards/RivalCards.js', // r302 §122.193 told and recorded
  '/baseball-gm/data/rivals.js',           // r302 §122.193 the past and what play makes
  '/baseball-gm/data/cards-rivals.js',     // r302 §122.193 its messages
  '/baseball-gm/engine/FirstDay.js',   // r211 §122.89
  '/baseball-gm/engine/Senders.js',   // r212 §122.90
  '/baseball-gm/engine/People.js',   // r281 §122.160
  '/baseball-gm/engine/SupportStaff.js',   // r336 §122.237
  '/baseball-gm/engine/GmMeetings.js',   // r338 §122.239
  '/baseball-gm/engine/StatYears.js',   // r339 §122.240
  '/baseball-gm/engine/Seasons.js',   // r342 §122.243
  '/baseball-gm/engine/Opponents.js',   // r282 §122.161
  '/baseball-gm/engine/NameRules.js',   // r284 §122.163
  '/baseball-gm/engine/Emergencies.js',   // r213 §122.91
  '/baseball-gm/engine/DeadlineStory.js',   // r215 §122.94
  '/baseball-gm/engine/StretchStory.js',   // r216 §122.95
  '/baseball-gm/engine/AwayDays.js',   // r217 §122.96
  '/baseball-gm/engine/WinterStory.js',   // r218 §122.97
  '/baseball-gm/engine/Situations.js',   // r218 §122.97
  '/baseball-gm/engine/GMProfile.js',   // r219 §122.98
  '/baseball-gm/engine/Callbacks.js',   // r220 §122.99
  '/baseball-gm/engine/Arcs.js',   // r221 §122.100
  '/baseball-gm/engine/Retirement.js',   // r222 §122.101
  '/baseball-gm/engine/Promises.js',
  '/baseball-gm/engine/When.js',
  '/baseball-gm/engine/PlayerStatus.js',   // r252
  '/baseball-gm/engine/PlayerLog.js',      // r253
  '/baseball-gm/engine/DecisionImpact.js', // r255
  '/baseball-gm/engine/TradeAdvice.js',
  '/baseball-gm/engine/RosterEngine.js',
  '/baseball-gm/engine/SeasonEngine.js',
  '/baseball-gm/engine/SeasonReview.js',
  '/baseball-gm/engine/CoachEngine.js',
  '/baseball-gm/engine/ManagerEngine.js',   // §122.64
  '/baseball-gm/engine/FrontOffice.js',
  '/baseball-gm/engine/LeagueEngine.js',
  '/baseball-gm/engine/GameEngine.js',
  '/baseball-gm/engine/SimEngine.js',
  '/baseball-gm/engine/WeatherNoise.js',
  '/baseball-gm/engine/WeatherMap.js',
  '/baseball-gm/engine/WeatherClimate.js',
  '/baseball-gm/engine/WeatherSystems.js',
  '/baseball-gm/engine/WeatherConditions.js',
  '/baseball-gm/engine/WeatherForecast.js',
  '/baseball-gm/engine/GameWeather.js',
  '/baseball-gm/engine/GameWeatherStory.js',   // §122.51 phase 2
  '/baseball-gm/engine/WeatherMessages.js',     // §122.51 phase 3
  '/baseball-gm/engine/LastTime.js',            // r408 §122.306 what came of the last answer
  '/baseball-gm/engine/WeatherSchedule.js',
  '/baseball-gm/engine/RadarFrames.js',
  '/baseball-gm/engine/RadarTiles.js',          // r414 §122.312 the radar's rain in tiles
  '/baseball-gm/engine/InjuryEngine.js',
  '/baseball-gm/engine/TradeEngine.js',
  '/baseball-gm/engine/TransactionEngine.js',
  '/baseball-gm/engine/PlayoffEngine.js',
  '/baseball-gm/engine/CardEngine.js',
  '/baseball-gm/engine/cards/AllStarCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/CardLog.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Compose.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Delivery.js',   // r290 §122.171
  '/baseball-gm/engine/cards/DayReportCards.js',   // r328 §122.228
  '/baseball-gm/engine/cards/Rebuild.js',
  '/baseball-gm/engine/cards/OwnerJudgeCards.js',   // r448 §122.348
  '/baseball-gm/engine/OwnerJudge.js',   // r448 §122.348
  '/baseball-gm/engine/TrustHints.js',   // r449 §122.349
  '/baseball-gm/engine/TrustLog.js',   // r450 §122.350   // r443 §122.343 a card written as it releases
  '/baseball-gm/engine/cards/Entry.js',   // r291 §122.172 the one way a message comes in
  '/baseball-gm/engine/cards/FirstMoments.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Helpers.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Inbox.js',   // r290 §122.171
  '/baseball-gm/engine/cards/LeagueTradeCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/LineupAdvice.js',   // r290 §122.171
  '/baseball-gm/engine/cards/OffseasonCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/OwnerCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/PlayerCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/PickAny.js',   // r431 §122.329
  '/baseball-gm/engine/cards/Pools.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Promises.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Resolution.js',   // r290 §122.171
  '/baseball-gm/engine/cards/RosterCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/ScoutingTips.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Selection.js',   // r290 §122.171
  '/baseball-gm/engine/cards/Situation.js',   // r290 §122.171
  '/baseball-gm/engine/cards/TradeOffers.js',   // r290 §122.171
  '/baseball-gm/engine/cards/PromisedTalks.js',   // r338 §122.239
  '/baseball-gm/engine/cards/WeatherCards.js',   // r290 §122.171
  '/baseball-gm/engine/cards/TrainerWatch.js',   // r350 §122.251
  '/baseball-gm/engine/cards/ConditionNotes.js',   // r352 §122.253
  '/baseball-gm/engine/cards/Captain.js',   // r355 §122.256
  '/baseball-gm/engine/GameDay.js',   // r356 §122.257
  '/baseball-gm/engine/Form.js',   // r360 §122.261
  '/baseball-gm/engine/IndieLeague.js',   // r361 §122.262
  '/baseball-gm/engine/ClubStyle.js',   // r362 §122.263
  '/baseball-gm/engine/PlayPlans.js',   // r364 §122.265
  '/baseball-gm/engine/AfterGame.js',   // r367 §122.268
  '/baseball-gm/engine/LiveMoments.js',   // r383 §122.284
  '/baseball-gm/engine/StarredNews.js',   // r375 §122.276
  '/baseball-gm/engine/LeagueNews.js',   // r427 §122.325
  '/baseball-gm/engine/cards/StarredCards.js',
  '/baseball-gm/engine/cards/LeagueNewsCards.js',   // r427 §122.325
  '/baseball-gm/data/cards-aftergame.js',   // r367 §122.268
  '/baseball-gm/data/cards-backfire.js',    // r397 §122.295
  '/baseball-gm/data/outcomes.js',          // r399 §122.297
  '/baseball-gm/data/cards-live.js',   // r383 §122.284
  '/baseball-gm/engine/CardActions.js',
  '/baseball-gm/engine/MarketEngine.js',
  '/baseball-gm/engine/Names.js',
  '/baseball-gm/engine/Negotiation.js',
  '/baseball-gm/engine/LeagueTrades.js',
  '/baseball-gm/engine/Dice.js',
  '/baseball-gm/engine/Clock.js',
  '/baseball-gm/engine/LookAhead.js',
  '/baseball-gm/engine/GamePushes.js',
  '/baseball-gm/engine/GmLine.js',   // r318 §122.215 the line (the checks' rule)
  '/baseball-gm/ui/ForesightWorker.js',
  '/baseball-gm/engine/CardTokens.js',
  '/baseball-gm/engine/CardScheduler.js',
  '/baseball-gm/engine/ComposeFacts.js',
  '/baseball-gm/engine/ComposeReplies.js',
  '/baseball-gm/engine/IMPEngine.js',
  '/baseball-gm/engine/PrestigeEngine.js',
  '/baseball-gm/engine/OffseasonEngine.js',
  '/baseball-gm/engine/DevelopmentEngine.js',
  '/baseball-gm/engine/PlayerWork.js',
  '/baseball-gm/engine/AllStarEngine.js',
  '/baseball-gm/engine/Atmosphere.js',   // r387 §122.288
  '/baseball-gm/engine/cards/CrowdNotes.js',   // r390 §122.288
  '/baseball-gm/engine/AskAdvice.js',   // r391 §122.289
  '/baseball-gm/engine/cards/AskCards.js',   // r391 §122.289
  '/baseball-gm/engine/Spending.js',   // r393 §122.291
  '/baseball-gm/engine/PitchingEngine.js',
  '/baseball-gm/engine/RosterAdvice.js',
  '/baseball-gm/engine/Positions.js',
  '/baseball-gm/engine/LeaguePositions.js',
  '/baseball-gm/engine/Strategy.js',
  '/baseball-gm/engine/FieldCare.js',
  '/baseball-gm/engine/FinanceEngine.js',
  '/baseball-gm/engine/NarrativeEngine.js',

  // UI layer
  '/baseball-gm/ui/formatters.js',
  '/baseball-gm/ui/Upright.js',
  '/baseball-gm/ui/EventBus.js',
  '/baseball-gm/ui/App.js',
  '/baseball-gm/ui/PushClient.js',

  // Screens
  '/baseball-gm/ui/screens/SetupScreen.js',
  '/baseball-gm/ui/components/DeleteTeamSheet.js',
  '/baseball-gm/ui/screens/DashboardScreen.js',
  '/baseball-gm/ui/screens/InboxScreen.js',
  '/baseball-gm/ui/screens/TeamScreen.js',
  '/baseball-gm/ui/screens/LeagueScreen.js',
  '/baseball-gm/ui/screens/ScheduleScreen.js',
  '/baseball-gm/ui/screens/PlayoffScreen.js',
  '/baseball-gm/ui/components/OffseasonCard.js',
  '/baseball-gm/ui/components/AllStarCard.js',
  '/baseball-gm/ui/screens/HistoryScreen.js',
  '/baseball-gm/ui/screens/DebugScreen.js',

  // Components
  '/baseball-gm/ui/components/RadarMap.js',
  '/baseball-gm/ui/components/RadarPrecip.js',
  '/baseball-gm/ui/components/RadarFrameSource.js',
  '/baseball-gm/ui/components/RadarRenderer.js',
  '/baseball-gm/ui/components/RadarSheet.js',
  '/baseball-gm/ui/components/LiveView.js',   // r229 §122.108
  '/baseball-gm/ui/components/RadarCard.js',
  '/baseball-gm/ui/components/WeatherStatus.js',
  '/baseball-gm/ui/components/SwipeClose.js',
  '/baseball-gm/ui/components/ForecastSource.js',
  '/baseball-gm/ui/components/forecast-worker.js',
  '/baseball-gm/ui/components/ForecastSheet.js',
  '/baseball-gm/ui/components/OutlookSheet.js',   // r277 §122.156
  '/baseball-gm/ui/components/radar-worker.js',
  '/baseball-gm/ui/components/TradeComposer.js',
  '/baseball-gm/ui/components/PickAnySheet.js',   // r431 §122.329
  '/baseball-gm/ui/components/DealSheet.js',
  '/baseball-gm/ui/components/AskScouting.js',   // r208 §122.86
  '/baseball-gm/ui/components/PlayerCard.js',
  '/baseball-gm/ui/components/RatingHistory.js',
  '/baseball-gm/ui/components/SignSheet.js',
  '/baseball-gm/ui/components/BoxScore.js',
  '/baseball-gm/ui/components/LiveGame.js',
];

// ─────────────────────────────────────────────────────────────
// INSTALL — pre-cache all assets
// ─────────────────────────────────────────────────────────────

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(err => {
        console.error('[SW] Pre-cache failed:', err);
      })
  );
});

// ─────────────────────────────────────────────────────────────
// ACTIVATE — clean up stale caches
// ─────────────────────────────────────────────────────────────

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames
            .filter(name => name.startsWith('the-front-office-') && name !== CACHE_NAME)
            .map(name => {
              console.log('[SW] Deleting stale cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(() => self.clients.claim())
  );
});

// ─────────────────────────────────────────────────────────────
// FETCH — cache-first, network fallback
// ─────────────────────────────────────────────────────────────

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  // Only handle same-origin requests
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the service worker itself
  if (url.pathname === '/sw.js') return;

  event.respondWith(
    caches.match(request)
      .then(cached => {
        if (cached) return cached;

        // Not in cache — fetch from network and cache the response
        return fetch(request)
          .then(response => {
            // Only cache valid responses
            if (!response || response.status !== 200 || response.type !== 'basic') {
              return response;
            }

            // Clone before consuming — response body can only be read once
            const responseToCache = response.clone();
            caches.open(CACHE_NAME)
              .then(cache => cache.put(request, responseToCache));

            return response;
          })
          .catch(() => {
            // Network failed — serve offline fallback for navigation requests
            if (request.destination === 'document') {
              return caches.match(OFFLINE_URL);
            }
            // For non-document requests (JS modules etc.) — nothing to serve
            return new Response('', { status: 503, statusText: 'Service Unavailable' });
          });
      })
  );
});

// ─────────────────────────────────────────────────────────────
// MESSAGE — force update from app
// ─────────────────────────────────────────────────────────────

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  // Lets the page display / compare the version the SW is actually serving.
  if (event.data?.type === 'GET_VERSION') {
    event.ports?.[0]?.postMessage({ version: CACHE_VERSION });
  }
});

// ─────────────────────────────────────────────────────────────
// PUSH — show inbox notifications from the push worker (§61)
// tag = card instanceId, so a repeat replaces rather than stacks.
// r236 §122.115 with the app on screen, the app is asked first: it brings in
// what's due, and a message already in Messages gets no notification (the
// worker sends on its once-a-minute cron, so the app had it before the push).
// ─────────────────────────────────────────────────────────────

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; }
  catch { data = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(_onPush(data));
});

async function _onPush(data) {
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const shown = list.filter(c => c.visibilityState === 'visible');
  const answers = await Promise.all(shown.map(c => _askClient(c, data.tag)));
  // Windows not on screen still pull the card in now.
  list.filter(c => !shown.includes(c))
    .forEach(c => c.postMessage({ type: 'PUSH_RECEIVED', cardId: data.data?.cardId }));
  if (answers.some(a => a?.have)) return;
  await self.registration.showNotification(data.title || 'The Front Office', {
    body:  data.body || 'New message in your inbox',
    tag:   data.tag  || 'bgm',
    icon:  '/baseball-gm/icon-192.png',
    badge: '/baseball-gm/icon-192.png',
    data:  data.data || {},
  });
}

/** Asks an open window whether the message is already in Messages; no answer in 2 s = no. */
function _askClient(client, tag) {
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 2000);
    ch.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data); };
    try { client.postMessage({ type: 'PUSH_CHECK', tag }, [ch.port2]); }
    catch { clearTimeout(timer); resolve(null); }
  });
}

// ─────────────────────────────────────────────────────────────
// SUBSCRIPTION REPLACED (r134)
// Android can drop or replace a push subscription (an FCM token refresh, site
// data cleanup). Nothing noticed before, so the worker kept sending to an
// endpoint that no longer reached this phone. Here the new subscription is
// registered with the worker straight away, even with the app closed. The
// schedule isn't sent (the service worker can't compute it): the worker keeps
// the one it has, and the app re-sends a fresh one when it next opens.
// PushClient mirrors the device id and worker URL into IndexedDB for this.
// ─────────────────────────────────────────────────────────────

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(_reRegister(event).catch(err => console.warn('[SW] re-register failed:', err?.message)));
});

async function _reRegister(event) {
  const meta = await _pushMeta();
  if (!meta?.deviceId || !meta?.workerUrl) return;   // push never set up on this device
  let sub = event.newSubscription || null;
  if (!sub) {
    // Prefer the worker's current key (a key rotation also lands here).
    let key = null;
    try {
      const res = await fetch(`${meta.workerUrl}/vapid-key`);
      if (res.ok) key = _b64ToBytes((await res.text()).trim());
    } catch { /* offline */ }
    key = key || event.oldSubscription?.options?.applicationServerKey;
    if (!key) return;
    sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  await fetch(`${meta.workerUrl}/register`, {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({ userId: meta.deviceId, subscription: sub.toJSON() }),
  });
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  list.forEach(c => c.postMessage({ type: 'PUSH_RESUBSCRIBED' }));
}

function _pushMeta() {
  return new Promise((resolve) => {
    let open;
    try { open = indexedDB.open('bgm-push', 1); } catch { resolve(null); return; }
    open.onupgradeneeded = (e) => { e.target.result.createObjectStore('meta'); };
    open.onerror = () => resolve(null);
    open.onsuccess = (e) => {
      const db = e.target.result;
      try {
        const req = db.transaction('meta', 'readonly').objectStore('meta').get('push');
        req.onsuccess = () => { db.close(); resolve(req.result || null); };
        req.onerror   = () => { db.close(); resolve(null); };
      } catch { db.close(); resolve(null); }
    };
  });
}

function _b64ToBytes(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s.padEnd(s.length + (4 - s.length % 4) % 4, '='));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

// r273 §122.152 where a tap opens: the game's own pushes (first pitch, one of ours hurt, the final —
// GamePushes ids "g:<gameTime>:start|hurt:<id>|final") open the Dashboard; everything else, Messages.
function _tapTab(data) {
  return /^g:\d+:(start|final|hurt:)/.test(String(data?.cardId || '')) ? 'dashboard' : 'inbox';
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tab = _tapTab(event.notification.data);
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (client.url.includes('/baseball-gm/')) {
          client.postMessage({ type: 'OPEN_TAB', tab });
          return client.focus();
        }
      }
      return self.clients.openWindow(`/baseball-gm/?tab=${tab}`);
    })
  );
});
