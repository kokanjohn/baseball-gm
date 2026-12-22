/**
 * engine/LookAhead.js — what our next game will bring, known ahead (§118).
 *
 * OWNS: playing the world forward on a scratch copy of the save
 *   (StateManager.speculate) from a moment through our next game's first
 *   pitch, and reporting how that game goes: its plays, its weather (a held
 *   start, delays, a suspension, a postponement) and its final.
 *
 * Why it can be trusted: every random event in the world draws from its own
 * seeded stream (engine/Dice.js), so the forward run and the real one — when
 * the app is open at first pitch, or catching up when it reopens — roll the
 * same dice. Anything the GM changes before then (a lineup, an answer) changes
 * the inputs, and the look-ahead is run again.
 *
 * Runs the real engine code (GameEngine.tick: the roster clock, the weather,
 * our first pitch), so it can't drift from what actually happens.
 *
 * r138 (§120) also follows the game past the moments the push schedule needs
 * to name: a postponement (and the makeup date the schedule finds for it), a
 * start the weather holds and then calls off, a game two that waits for game
 * one, and a suspension (and the day it resumes).
 *
 * r139 (§121) also the messages: lookAheadMessages runs the world on through
 * a horizon exactly as the app catches up when it reopens (the roster clock,
 * due cards, our game revealed and committed — dated at its final out) and
 * reports every message that reaches Messages on the way, with its moment.
 * Every draw on that path comes from a seeded event stream (Dice.withDice),
 * so the real catch-up makes the same messages at the same moments.
 *
 * DOES NOT: change the real save, schedule anything, or send anything — the
 * push schedule reads its result (engine/GamePushes.js, CardEngine.getPushSchedule).
 */

import * as StateManager from '../store/StateManager.js';
import { clockNow, runAt, setClock } from './Clock.js';
import { tick, getNextGame, advanceClock, commitGameNow } from './GameEngine.js';
import { releaseDueCards } from './CardEngine.js';
import { GAME_STATUS } from '../data/constants.js';

const MIN = 60_000;
const HOLD_STEP = 10 * MIN, HOLD_MAX = 8 * 60 * MIN;   // a game two waiting on game one

/**
 * lookAhead(nowMs)
 * Our next game, as it will happen — computed on a scratch copy.
 * @param {Number} [nowMs] — the moment to look from (default: now)
 * @returns {null | {
 *   index: Number, gameTime: Number, date: String, opponent: String, isHome: Boolean,
 *   status: String,          // after first pitch: LIVE, DELAYED (start held), POSTPONED…
 *   plays: Object[],         // the whole game (empty if it never starts)
 *   wx: Object|null,         // the game's weather plan (GameWeather)
 *   wxResult: Object|null,   // how the weather played out in it (start held, delays, suspension)
 *   boxScore: Object|null,   // the full game's box (the final score), as it will be committed
 *   postponed: null | { decidedAt, reason, calledBy, startHeld, cancelled, makeupDate, makeupTime, doubleheader },
 *   suspended: null | { atMs, resumeDate, resumeTime },
 * }}
 */
export function lookAhead(nowMs = clockNow()) {
  return StateManager.speculate(() => runAt(nowMs, () => {
    const g0 = getNextGame();
    if (!g0 || !Number.isFinite(g0.gameTime)) return null;
    const T0 = g0.gameTime, opp = g0.opponent, oppId = g0.opponentId;
    // The game, wherever the weather moves it (the schedule re-sorts on a move).
    const find = () => {
      const s = StateManager.get().schedule || [];
      // (r282 §122.161 the same club, by id)
      return s.find(x => x.gameTime === T0 && x.opponentId === oppId && !x.postponements?.some(p => p.gameTime === T0))
          || s.find(x => x.opponentId === oppId && x.postponements?.some(p => p.gameTime === T0))
          || s.find(x => x.opponentId === oppId && x.suspension?.gameTime === T0)
          || null;
    };
    // The world up to our first pitch, then first pitch itself (the roster
    // clock holds there — §65 — so the game starts with the rosters it has).
    let t = Math.max(nowMs, T0);
    setClock(t);
    tick();
    let g = find();
    // A start the weather holds, then calls off: on to the call.
    if (g && g.status === GAME_STATUS.DELAYED && !g.plays?.length && g.wx?.outcome === 'postponed' && Number.isFinite(g.wx.decidedAt)) {
      t = Math.max(t, g.wx.decidedAt);
      setClock(t);
      tick();
      g = find();
    }
    // Game two of a doubleheader waits for game one.
    for (let k = 0; g && !g.plays?.length && !_postponedFrom(g, T0) && k * HOLD_STEP < HOLD_MAX
         && (g.status === GAME_STATUS.SCHEDULED || g.status === GAME_STATUS.PRE_GAME_WATCH); k++) {
      t += HOLD_STEP;
      setClock(t);
      tick();
      g = find();
    }
    if (!g) return null;
    const ppd = _postponedFrom(g, T0);
    const out = {
      index:    g0.index,
      gameTime: T0,
      date:     g0.date,
      opponent: opp,
      opponentId: oppId,
      isHome:   !!g0.isHome,
      isAllStar: !!g0.isAllStar,
      isSpring: !!g0.isSpring,
      status:   ppd ? GAME_STATUS.POSTPONED : g.status,
      plays:    ppd || !g.plays ? [] : structuredClone(g.plays),
      wx:       g.wx ? structuredClone(g.wx) : null,
      wxResult: g.wxResult ? structuredClone(g.wxResult) : null,
      boxScore: !ppd && g._precomputedBoxScore ? structuredClone(g._precomputedBoxScore) : null,
      postponed: ppd ? {
        decidedAt:    ppd.decidedAt,
        reason:       ppd.reason,
        calledBy:     ppd.calledBy,
        startHeld:    Number.isFinite(ppd.decidedAt) && ppd.decidedAt > T0,
        cancelled:    !!g.cancelled,
        makeupDate:   g.cancelled ? null : g.date,
        makeupTime:   g.cancelled ? null : g.gameTime,
        doubleheader: /dh$/.test(g.makeup?.how || ''),
      } : null,
      suspended: null,
    };
    // Stopped by the weather, to be finished another day: when it resumes.
    const sp = out.plays.find(p => p.type === 'game_suspended' && Number.isFinite(p._timestamp));
    if (sp) {
      setClock(Math.max(t, sp._timestamp + 1000));
      tick();
      const x = find();
      const moved = x?.status === GAME_STATUS.SUSPENDED;
      out.suspended = { atMs: sp._timestamp, resumeDate: moved ? x.date : null, resumeTime: moved ? x.gameTime : null };
    }
    return out;
  }));
}

/** The postponement that moved the game from T0 (null if it wasn't). */
function _postponedFrom(g, T0) {
  const list = g.postponements || [];
  for (let i = list.length - 1; i >= 0; i--) if (list[i].gameTime === T0) return list[i];
  return null;
}

/**
 * lookAheadMessages(nowMs, untilMs)
 * Every message that will reach Messages after `nowMs` and by `untilMs` if the
 * app stays closed until then — computed on a scratch copy, the way the app
 * catches up when it reopens at `untilMs`.
 * @returns {{ untilMs: Number, messages: Array<{ instanceId, cardId, sender, subject, arrivedAtMs, expiresAtMs, targetId }> }}
 */
export function lookAheadMessages(nowMs = clockNow(), untilMs = nowMs + 24 * 3600_000) {
  return StateManager.speculate(() => runAt(nowMs, () => {
    const before = new Set((StateManager.get().inbox || []).map(c => c.instanceId));
    setClock(untilMs);
    catchUp(untilMs);
    const messages = (StateManager.get().inbox || [])
      .filter(c => !before.has(c.instanceId) && !c._seed && !c._staffHandle && c.arrivedAtMs > nowMs && c.arrivedAtMs <= untilMs)   // (r296 not the staff's)
      .map(c => ({ instanceId: c.instanceId, cardId: c.cardId, sender: c.sender || null, subject: c.subject || null,
                   arrivedAtMs: c.arrivedAtMs, expiresAtMs: c.expiresAtMs ?? null, targetId: c._targetPlayerId ?? null,
                   // §122.58 the weather's word: pushed under its own alerts, past quiet hours near game time
                   ...(c._senderRole ? { _senderRole: c._senderRole } : {}),   // r212 §122.90 who it's from, shown
                   ...(c._wxCrew ? { _wxCrew: true } : {}), ...(c._wxCalledOff ? { _wxCalledOff: true } : {}), ...(c._urgent ? { _urgent: true } : {}) }))
      .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
    // r328 §122.228 the weather's word that lands in a day report already in Messages: pushed like a message of its own
    const updates = (StateManager.get().inbox || []).flatMap(c => (c._updates || []).map((x, i) => ({ c, x, i })))
      .filter(({ x }) => x.atMs > nowMs && x.atMs <= untilMs)
      .map(({ c, x, i }) => ({ instanceId: `${c.instanceId}:u${i}`, cardId: c.cardId, sender: c.sender || null, subject: x.subject || c.subject || null,
                               arrivedAtMs: x.atMs, expiresAtMs: null, targetId: null, _wxCrew: true, ...(x.calledOff ? { _wxCalledOff: true } : {}), _urgent: true }));
    if (updates.length) messages.push(...updates), messages.sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
    return { untilMs, messages };
  }));
}

/**
 * catchUp(atMs) — what the app does when it opens (or ticks) at `atMs`
 * (App._runTick, repeated until the world stands still): our game (started,
 * revealed, and committed once final), the roster clock, then the cards that
 * came due. Exported for the harness, which plays the real world this way too.
 */
export function catchUp(atMs) {
  for (let guard = 0; guard < 400; guard++) {
    const before = _progressKey();
    // Our game revealed and committed, the clock on to `atMs` (it releases the cards due before each
    // event, in time order), then the cards due after the last event.
    tick();
    const st = StateManager.get();
    const idx = st.currentGameIndex ?? 0, g = st.schedule?.[idx];
    if (g && !g._committed && (g.status === GAME_STATUS.FINAL || (g.status === GAME_STATUS.POSTPONED && g.cancelled))) commitGameNow(idx);
    advanceClock(atMs);
    releaseDueCards(atMs);
    if (_progressKey() === before) return;
  }
}

function _progressKey() {
  const st = StateManager.get();
  const g = st.schedule?.[st.currentGameIndex ?? 0];
  // r322 §122.222 the first pitch too: a doubleheader's second game held for a late first game moves its first pitch
  // (GameEngine._wxHoldForClubs) and nothing else, so a catch-up past it stopped there and never played the game
  return `${st.currentGameIndex}|${g?.status}|${g?.gameTime}|${g?.livePlayIndex}|${g?._committed}|${(st.inbox || []).length}|${(st.scheduledCards || []).length}|${st.phase}|${st.rosterClockMs ?? ''}`;
}

/**
 * foresee(nowMs, untilMs, gameHorizonMs) — r139 §121 both look-aheads the push
 * schedule needs: our next game (if its first pitch is within
 * `gameHorizonMs`) and every message through `untilMs`. Run in the page's
 * worker (ui/ForesightWorker.js), or on the page when there is none.
 * @returns {{ game: Object|null, foreseen: { untilMs, messages }, nextGameTime: Number|null }}
 */
/**
 * r293 §122.175 lookAheadCopy(state) — what the page sends the look-ahead's worker: the save, less the league's
 * finished box scores (about 40% of a late-season save), less those since Scouting's last look (r386: the starred
 * news reads those for a rare feat). Nothing else in a look-ahead reads them: the engine reads
 * only our own games' box scores (ComposeFacts, the game pushes, the commit), a league game's is read by the
 * screens alone, and a finished league game is `played`/'final' without it. check-lookahead-copy holds it: the
 * look-ahead's answer is the same from this copy as from the whole save. Shares everything else (the page's
 * postMessage copies it); `state` isn't changed.
 */
export function lookAheadCopy(state) {
  const ls = state?.leagueSchedule;
  if (!ls?.dayMap) return state;
  // r386 §122.287 (r375's starred news reads the league's box scores for a rare feat): a game that ended since
  // Scouting's last look keeps its box, the look-ahead's sweep reads it (none before then: none reads those)
  const since = Number.isFinite(state?.starNews?.at) ? state.starNews.at : -Infinity;
  const dayMap = {};
  for (const [d, games] of Object.entries(ls.dayMap)) {
    dayMap[d] = Array.isArray(games)
      ? games.map(g => (g && g.boxScore && (g._committed || g.played) && !g.plays && !(g.endedAt > since) ? { ...g, boxScore: null } : g))
      : games;
  }
  return { ...state, leagueSchedule: { ...ls, dayMap } };
}

/** r435 §122.334 the owner's notes to a GM who isn't there (they ride out further than other messages: see foresee) */
export const OWNER_NOTE_CARD = /^promise_owner_(reach|warn|fire)$/;

/**
 * foresee(nowMs, untilMs, gameHorizonMs, ownerUntilMs) — our next game (if it's within the game horizon) and every
 * message through `untilMs`. r435 §122.334: the owner's notes are foreseen out to `ownerUntilMs` (later than the rest:
 * the owner writes after a few days of silence, so a GM who stays away is still told, and brought back); nothing else
 * is kept past `untilMs`, and `untilMs` stays what the schedule knows the foresight covers.
 */
export function foresee(nowMs, untilMs, gameHorizonMs, ownerUntilMs = untilMs) {
  const g = getNextGame();
  const game = g && Number.isFinite(g.gameTime) && g.gameTime - nowMs <= gameHorizonMs ? lookAhead(nowMs) : null;
  const far = Math.max(untilMs, ownerUntilMs);
  const foreseen = lookAheadMessages(nowMs, far);
  if (far > untilMs) foreseen.messages = foreseen.messages.filter(m => m.arrivedAtMs <= untilMs || OWNER_NOTE_CARD.test(m.cardId || ''));
  foreseen.untilMs = untilMs;
  return { game, foreseen, nextGameTime: g?.gameTime ?? null };
}
