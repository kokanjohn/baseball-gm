/**
 * ui/PushClient.js
 * Browser side of push notifications (§12, §61).
 *
 *   enablePush()        — ask permission, subscribe this device (VAPID), sync
 *   syncPushSchedule()  — send the current card schedule to the worker
 *   sendTestPush()      — real end-to-end test: worker → push service → phone
 *
 * The worker's POST /register REPLACES the device's whole schedule, so every
 * sync sends the complete list of upcoming cards (CardEngine.getPushSchedule).
 * When notifications are paused in Settings the schedule is sent empty.
 *
 * The VAPID public key always comes from the worker (GET /vapid-key) — never a
 * copy bundled in the app, which went stale at every key rotation and, used
 * offline, subscribed the device with a key that could receive nothing (§77).
 * Without the worker, push can't be set up anyway (registration needs it).
 *
 * r134 the sync heals itself. Before, a sync that found no subscription (the
 * Oct 26 key rotation removed one made with the old key; Android can also drop
 * or replace a subscription) quietly gave up, while Settings still said
 * "Enabled" — the device received nothing for twelve days. Now, with
 * permission granted, a missing or wrong-key subscription is replaced and
 * registered on the next sync; sw.js re-registers one Android replaces
 * (pushsubscriptionchange); deviceStatus() tells Settings what the worker
 * actually holds for this device.
 *
 * r138 (§120) the schedule also carries our next game as it will happen —
 * the look-ahead (engine/LookAhead.js) plays it forward on the same seeded
 * dice, and GamePushes turns it into pushes: the start held, delays, play
 * resuming, postponed, suspended, our player hurt, the final. The look-ahead
 * is rerun whenever the save changed, at most once a minute while the app is
 * just running, and at once when it matters: going to the background (the
 * last word before the app closes), a GM decision, a roster move.
 *
 * r139 (§121) the schedule also carries every message through the next 24
 * hours as the world will make it with the app closed (LookAhead.foresee: the
 * trade desk's offers, the trainer's reports, IL returns, open spots, the
 * offseason's decisions). The foresight is kept until something only the GM
 * can change changes (StateManager.inputRevision — an answer, a roster move, a
 * setting; the world moving on doesn't count, it's what the look-ahead
 * played), the next game changes, or four hours pass. It's recomputed in a
 * worker (ui/ForesightWorker.js) a moment after an input, so the page never
 * stutters; on the page only if the app is closing before that's done.
 *
 * Browser-only module (navigator / fetch). Not imported by engines or the harness.
 */

import { PUSH_WORKER_URL } from '../data/constants.js';
import * as StateManager from '../store/StateManager.js';
import { getPushSchedule } from '../engine/CardEngine.js';
import { foresee, lookAheadCopy } from '../engine/LookAhead.js';
import { getNextGame } from '../engine/GameEngine.js';
import { seenMoments } from '../engine/CardEngine.js';

export const NOTIF_PREF_KEY = 'bgm_notif_enabled';
const DEVICE_ID_KEY  = 'bgm_push_device_id';
const TEST_ITEM_KEY  = 'bgm_push_test_item';   // r134 Send Test's closed-app item, until it's due
const SYNC_DEBOUNCE  = 1500;
// r134 shared with sw.js (pushsubscriptionchange): which device this is and
// where the worker lives. The service worker can't read localStorage.
const META_DB = 'bgm-push', META_STORE = 'meta';

let _syncTimer = null;
let _syncFresh = false;   // r138 a pending sync must rerun the look-ahead
let _lastSyncSignature = '';
// r139 §121 the foresight: our next game and the next day's messages.
const GAME_HORIZON_MS   = 36 * 3600_000;   // our next game, if it's this close (else the next visit looks)
const MESSAGES_AHEAD_MS = 72 * 3600_000;   // every message through the next three days (r432 §122.331: covers the owner's first warning)
const OWNER_AHEAD_MS    = 10 * 24 * 3600_000;   // r435 §122.334 the owner's notes further out: a patient owner's first note comes after 4½ days of silence, his warning 3 later, and the dismissal the next decision that lapses
const REFRESH_AFTER_MS  = 4 * 3600_000;    // looked again while the app is open, before the horizon runs down
const SETTLE_MS         = 1500;            // after an input, before looking again (taps come in runs)
let _fs = null;            // { inputRev, at, nextGameTime, game, foreseen }
let _fsJob = null;         // { id, inputRev } — a worker run in flight
let _fsTimer = null;
let _worker, _workerSeq = 0;

/** r236 §122.115 takes a message's notification off the phone (the tag is the message's instanceId). */
export async function clearNotification(tag) {
  if (!tag || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const list = reg ? await reg.getNotifications({ tag }) : [];
    list.forEach(n => n.close());
  } catch { /* no notifications here */ }
}

export function pushSupported() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

export function pushPaused() {
  return localStorage.getItem(NOTIF_PREF_KEY) === 'false';
}

/**
 * enablePush()
 * @returns {Promise<'granted'|'denied'|'default'|'unsupported'|'unreachable'|'error'>}
 *   'unreachable' — the push server couldn't be reached (offline): try again later.
 */
export async function enablePush() {
  if (!pushSupported()) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm;
  localStorage.setItem(NOTIF_PREF_KEY, 'true');
  try {
    const sub = await _getSubscription({ create: true });
    await _register(_currentSchedule({ fresh: true }), sub);
    _lastSyncSignature = '';
    return 'granted';
  } catch (err) {
    console.error('[PushClient] enable failed:', err);
    return err?.code === 'unreachable' ? 'unreachable' : 'error';
  }
}

/**
 * syncPushSchedule({ immediate })
 * Debounced. Safe to call often (after every release, commit, resolve).
 * Skips the network call when nothing changed since the last sync.
 */
export function syncPushSchedule({ immediate = false, fresh = false } = {}) {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  clearTimeout(_syncTimer);
  _syncFresh = _syncFresh || fresh;   // r139 only a closing app works the foresight out on the page
  const run = () => {
    const f = _syncFresh; _syncFresh = false;
    _syncNow({ fresh: f }).catch(err => console.warn('[PushClient] sync failed:', err.message));
  };
  if (immediate) run(); else _syncTimer = setTimeout(run, SYNC_DEBOUNCE);
}

/**
 * sendTestPush()
 * Two-part end-to-end test (§62):
 *   1. NOW: asks the worker to send a push immediately (POST /test-send) and
 *      returns the push service's real answer — success or the exact reason.
 *   2. +90s: queues a second test through the normal schedule + cron, so the
 *      user can close the app and prove delivery while it is closed.
 * @returns {Promise<{ ok, status, response?, error?, keys? }>}
 */
export async function sendTestPush() {
  if (!pushSupported())                      return { ok: false, error: 'This browser does not support push.' };
  if (Notification.permission !== 'granted') return { ok: false, error: 'Notifications are not enabled.' };
  let sub;
  try { sub = await _getSubscription({ create: true }); }
  catch (err) { return { ok: false, error: err?.code === 'unreachable' ? err.message : `could not subscribe this device (${err?.message})` }; }
  if (!sub) return { ok: false, error: 'Could not subscribe this device.' };

  let result;
  try {
    const res = await fetch(`${PUSH_WORKER_URL}/test-send`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId: _deviceId(), subscription: sub.toJSON() }),
    });
    result = res.headers.get('content-type')?.includes('json')
      ? await res.json()
      : { ok: false, status: res.status, error: `worker answered ${res.status} — is the latest worker deployed?` };
  } catch (err) {
    result = { ok: false, error: `could not reach the push server (${err.message})` };
  }

  // Part 2: the closed-app test via the regular schedule/cron path. r134 it
  // stays in every sync until it's due — before, closing the app synced the
  // schedule without it and the cron never saw it.
  const later = {
    id:        `test-closed-${Date.now()}`,
    deliverAt: Date.now() + 90 * 1000,
    title:     'The Front Office',
    body:      'Delivered with the app closed. ⚾',
    tag:       'bgm-test-closed',
  };
  try { localStorage.setItem(TEST_ITEM_KEY, JSON.stringify(later)); } catch { /* private mode */ }
  try { await _register(_currentSchedule({ fresh: true }), sub); } catch { /* reported via result */ }
  _lastSyncSignature = '';
  return result;
}

/**
 * deviceStatus()
 * r134 what is really true for this device, for the Settings line. Syncs
 * first (which heals a missing subscription), then asks the worker what it
 * holds for this device (POST /device).
 * @returns {Promise<{ state: 'unsupported'|'off'|'blocked'|'paused'|'unregistered'
 *                            |'receiving'|'unreachable'|'unknown',
 *                     scheduled?: Number, nextAt?: Number }>}
 *   'unknown' — the worker predates /device (r134 not deployed yet).
 */
export async function deviceStatus() {
  if (!pushSupported()) return { state: 'unsupported' };
  if (Notification.permission === 'denied')  return { state: 'blocked' };
  if (Notification.permission !== 'granted') return { state: 'off' };
  if (pushPaused()) return { state: 'paused' };
  let sub;
  try {
    await _syncNow({ fresh: false });
    sub = await _getSubscription({ create: false });
  } catch (err) {
    return { state: err?.code === 'unreachable' ? 'unreachable' : 'unregistered' };
  }
  if (!sub) return { state: 'unregistered' };
  try {
    const res = await fetch(`${PUSH_WORKER_URL}/device`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ userId: _deviceId(), endpoint: sub.endpoint }),
    });
    if (res.status === 404) return { state: 'unknown' };
    const d = await res.json();
    if (!d?.ok) return { state: 'unreachable' };
    if (!d.known || !d.endpointMatches) return { state: 'unregistered' };
    return { state: 'receiving', scheduled: d.scheduled, nextAt: d.nextAt };
  } catch {
    return { state: 'unreachable' };
  }
}

// ─────────────────────────────────────────────────────────────
// INTERNALS
// ─────────────────────────────────────────────────────────────

/**
 * foresightStatus() — r139 what the push schedule's look-ahead holds now (for
 * diagnostics and the harness): when it was worked out, where, how long it
 * took, how many messages and whether our next game is in it.
 */
export function foresightStatus() {
  return _fs ? { at: _fs.at, where: _fs.where || 'page', ms: _fs.ms ?? null, valid: _foresightValid(),
                 messages: _fs.foreseen?.messages?.length ?? 0, untilMs: _fs.foreseen?.untilMs ?? null, game: !!_fs.game,
                 inputRev: _fs.inputRev, pending: !!_fsJob } : { pending: !!_fsJob };
}

/**
 * The schedule to send now, or null when the foresight is stale and being
 * worked out (the worker's answer syncs). `fresh`: the app may be about to
 * close — work it out here, now, if it isn't ready.
 */
function _currentSchedule({ fresh = false } = {}) {
  if (pushPaused()) return [];
  const state = StateManager.get();
  if (!state) return [];
  let fs = _foresightValid() ? _fs : null;
  if (!fs && fresh) fs = _foreseeHere();
  if (!fs) { _foreseeSoon(); return null; }
  const items = getPushSchedule(state, Date.now(), fs.game, fs.foreseen);
  const test = _pendingTestItem();
  return test ? [test, ...items].sort((a, b) => a.deliverAt - b.deliverAt) : items;
}

/** Still what the world will do: no input since, the same next game, and not too old. */
function _foresightValid() {
  if (!_fs) return false;
  if (_fs.inputRev !== StateManager.inputRevision()) return false;
  if (Date.now() - _fs.at > REFRESH_AFTER_MS) return false;
  return (getNextGame()?.gameTime ?? null) === _fs.nextGameTime;
}

/** On the page (no worker, or the app is closing). A failure leaves the foresight out rather than guessing. */
function _foreseeHere() {
  const now = Date.now(), inputRev = StateManager.inputRevision();
  try {
    const t0 = performance.now();
    const out = foresee(now, now + MESSAGES_AHEAD_MS, GAME_HORIZON_MS, now + OWNER_AHEAD_MS);
    _fs = { inputRev, at: now, ...out, where: 'page', ms: Math.round(performance.now() - t0) };
  } catch (err) {
    console.warn('[PushClient] look-ahead failed:', err?.message);
    _fs = { inputRev, at: now, nextGameTime: getNextGame()?.gameTime ?? null, game: null, foreseen: null };
  }
  return _fs;
}

/** In the worker, a moment from now (a run of taps settles first); its answer syncs. */
function _foreseeSoon() {
  if (_fsTimer) return;
  _fsTimer = setTimeout(() => {
    _fsTimer = null;
    if (_foresightValid() || _fsJob?.inputRev === StateManager.inputRevision()) return;
    const w = _getWorker();
    if (!w) { _foreseeHere(); _syncNow({ fresh: false }).catch(() => {}); return; }
    const now = Date.now(), id = ++_workerSeq, inputRev = StateManager.inputRevision();
    _fsJob = { id, inputRev };
    let state;
    try { state = lookAheadCopy(StateManager.get()); } catch { return; }   // r293 §122.175 less the league's finished box scores
    w.postMessage({ id, state, nowMs: now, untilMs: now + MESSAGES_AHEAD_MS, ownerUntilMs: now + OWNER_AHEAD_MS, gameHorizonMs: GAME_HORIZON_MS, seenMoments: seenMoments() });
    _fsJob.at = now;
  }, SETTLE_MS);
}

function _getWorker() {
  if (_worker !== undefined) return _worker;
  try {
    _worker = new Worker(new URL('./ForesightWorker.js', import.meta.url), { type: 'module' });
    _worker.onmessage = (e) => {
      const d = e.data || {};
      const job = _fsJob;
      if (!job || d.id !== job.id) return;
      _fsJob = null;
      if (d.error) { console.warn('[PushClient] look-ahead (worker) failed:', d.error); return; }
      // An input while it ran: it's already stale — look again.
      if (job.inputRev !== StateManager.inputRevision()) { _foreseeSoon(); return; }
      _fs = { inputRev: job.inputRev, at: job.at, nextGameTime: d.nextGameTime, game: d.game, foreseen: d.foreseen, where: 'worker', ms: d.ms };
      _syncNow({ fresh: false }).catch(err => console.warn('[PushClient] sync failed:', err.message));
    };
    _worker.onerror = (e) => { console.warn('[PushClient] look-ahead worker unavailable:', e?.message); _worker = null; _fsJob = null; };
  } catch {
    _worker = null;   // no module workers here: the page does it
  }
  return _worker;
}

/** Send Test's closed-app item while it's still due to send (r134). */
function _pendingTestItem() {
  let item = null;
  try { item = JSON.parse(localStorage.getItem(TEST_ITEM_KEY) || 'null'); } catch { /* corrupt */ }
  if (item && Number.isFinite(item.deliverAt) && item.deliverAt > Date.now() - 2 * 60_000) return item;
  try { localStorage.removeItem(TEST_ITEM_KEY); } catch { /* private mode */ }
  return null;
}

/**
 * r134 permission granted means the GM turned push on (enablePush is the only
 * place the app asks), so a missing or wrong-key subscription is a fault to
 * repair here — never a reason to stop syncing.
 */
async function _syncNow({ fresh = false } = {}) {
  const sub       = await _getSubscription({ create: true });
  const schedule  = _currentSchedule({ fresh });
  if (!schedule) {
    // r139 being worked out (the worker's answer syncs the schedule). The device is
    // registered meanwhile — the worker keeps the schedule it has (no `schedule` field).
    if (_registeredEndpoint !== sub.endpoint) { await _register(undefined, sub); _registeredEndpoint = sub.endpoint; }
    return;
  }
  const signature = JSON.stringify([sub.endpoint, schedule.map(i => [i.id, i.deliverAt, i.title, i.body])]);
  if (signature === _lastSyncSignature) return;
  await _register(schedule, sub);
  _lastSyncSignature = signature;
  _registeredEndpoint = sub.endpoint;
}
let _registeredEndpoint = null;   // r139 this session registered this subscription with the worker

async function _register(schedule, sub) {
  if (!sub) throw new Error('no push subscription');
  _saveMeta();
  const body = JSON.stringify({ userId: _deviceId(), subscription: sub.toJSON(), schedule });
  const res = await fetch(`${PUSH_WORKER_URL}/register`, {
    method:  'POST',
    // §94 may be sent as the app goes to the background; let it finish
    // (browsers cap keepalive requests at 64 KB).
    keepalive: body.length < 60_000,
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  if (!res.ok) throw new Error(`worker /register ${res.status}`);
}

async function _getSubscription({ create }) {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = await _vapidKey();
  // A subscription made with a different VAPID key cannot receive our pushes.
  if (sub && !_sameKey(sub.options?.applicationServerKey, key)) {
    await sub.unsubscribe().catch(() => {});
    sub = null;
  }
  if (!sub && create) {
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  }
  return sub;
}

let _keyCache = null;
/**
 * The worker's current VAPID public key. Throws (code 'unreachable') when the
 * worker can't be reached — the caller stops there, and an existing
 * subscription is left alone (it is only replaced when the key is known to
 * have changed). A failure is not cached, so the next attempt asks again.
 */
async function _vapidKey() {
  if (_keyCache) return _keyCache;
  let b64 = '';
  try {
    const res = await fetch(`${PUSH_WORKER_URL}/vapid-key`);
    if (res.ok) b64 = (await res.text()).trim();
  } catch { /* offline */ }
  if (!b64) {
    const err = new Error('could not reach the notification server — check your connection and try again');
    err.code = 'unreachable';
    throw err;
  }
  _keyCache = _b64ToBytes(b64);
  return _keyCache;
}

function _sameKey(buf, bytes) {
  if (!buf) return true; // browser didn't expose it — assume unchanged
  const a = new Uint8Array(buf);
  return a.length === bytes.length && a.every((v, i) => v === bytes[i]);
}

function _deviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(DEVICE_ID_KEY, id); }
  return id;
}

/** Mirror the device id and worker URL for sw.js (r134). Best effort. */
let _metaSaved = false;
function _saveMeta() {
  if (_metaSaved || typeof indexedDB === 'undefined') return;
  _metaSaved = true;
  try {
    const open = indexedDB.open(META_DB, 1);
    open.onupgradeneeded = (e) => { e.target.result.createObjectStore(META_STORE); };
    open.onsuccess = (e) => {
      try {
        const db = e.target.result;
        const tx = db.transaction(META_STORE, 'readwrite');
        tx.objectStore(META_STORE).put({ deviceId: _deviceId(), workerUrl: PUSH_WORKER_URL }, 'push');
        tx.oncomplete = () => db.close();
      } catch { _metaSaved = false; }
    };
    open.onerror = () => { _metaSaved = false; };
  } catch { _metaSaved = false; }
}

function _b64ToBytes(b64) {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s.padEnd(s.length + (4 - s.length % 4) % 4, '='));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}
