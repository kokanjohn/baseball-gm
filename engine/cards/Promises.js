/**
 * engine/cards/Promises.js
 * CardEngine, r147 promises: a decision whose words say something will happen later.
 * Moved from engine/CardEngine.js as it was (r290 §122.171, foundation step 2): CardEngine re-exports what it
 * exported; a declaration another area uses is exported from here. Write to state only through StateManager.
 */
import { spendOf, cantAfford } from '../Spending.js';   // r393 §122.291
import { SPEND } from '../../data/constants.js';
import * as StateManager from '../../store/StateManager.js';
import { FOLLOWUP_POOL } from '../../data/cards-pool.js';
import * as GMP from '../GMProfile.js';
import * as OW from '../OwnerWatch.js';
import { beginInjury } from '../InjuryEngine.js';
import { resolvePromise, PROMISE_WHEN } from '../Promises.js';
import { exposeRatings } from '../Diamonds.js';
import * as Development from '../DevelopmentEngine.js';
import { CARD_ACTIONS } from '../CardActions.js';
import * as Finance from '../FinanceEngine.js';
import { buildActivityFeedEntry, pruneActivityFeed } from '../SeasonEngine.js';
import { clockNow } from '../Clock.js';
import { dice, diceId, diceSeed, eventRand } from '../Dice.js';
import * as Impact from '../DecisionImpact.js';
import { _logChoice } from './CardLog.js';
import { _deliverAt, _rosterCard } from './Delivery.js';
import { _resolveBudgetCost } from './Helpers.js';
import { _deliverFollowupDef } from './PlayerCards.js';
import { _applyRelationships, _applySoftEffects } from './Resolution.js';
import { deliverInjuryAct2, _deliverNotice } from './RosterCards.js';
import { composeText } from '../MessageParts.js';   // r393 §122.291
import { _applyRosterAction } from './ScoutingTips.js';
import { toInbox, VIA } from './Entry.js';   // r291 §122.172
import { tellConditions } from './ConditionNotes.js';   // r352 §122.253
import { nameCaptainFrom } from './Captain.js';   // r355 §122.256

/**
 * _maybeChainFollowup(instance, choice, atMs)
 * §74: a card with `_followup: { on, chance, delayMin, delayMax, subtype? }`
 * sets its FOLLOWUP_POOL card in motion when the GM's choice matches — about
 * the same players, a few days later (delays were written in games; the
 * league plays about one a day).
 */
// ─────────────────────────────────────────────────────────────
// r147 PROMISES — a decision whose words say something will happen later
// ─────────────────────────────────────────────────────────────

/**
 * _makePromise(instance, choice, atMs) — the card's `_promise[choice]`, if any:
 * an agent's grudge is marked at once; a promise judged N days later is
 * parked as a placeholder message now; one judged at a moment of the year
 * (season's end, the winter, free agency, next spring) waits in
 * state.promises for that moment (keepPromises). See engine/Promises.js.
 */
export function _makePromise(instance, choice, atMs) {
  // (r423 §122.321 `skip`: what comes of a moment left unanswered; a list: several, each its own)
  const def = instance._raw?._promise?.[choice === 'auto' ? (instance.autoResolve === 'yes' ? 'yes' : 'no') : choice];
  if (!def) return;
  if (Array.isArray(def)) {
    def.forEach((d, i) => _makePromise({ ...instance, instanceId: `${instance.instanceId}#${i}`, _raw: { ...instance._raw, _promise: { [choice]: d } } }, choice, atMs));
    return;
  }
  const st = StateManager.get();
  const tp = instance._tokenPlayers || {};
  const playerId = (def.player && tp[def.player]) || instance._targetPlayerId || Object.values(tp)[0] || null;
  if (def.kind === 'agent_grudge') {
    if (playerId) StateManager.mutate(s => { if (s.players[playerId]) s.players[playerId]._agentGrudge = true; });
    return;
  }
  const rec = {
    id: diceId(dice(diceSeed(st), 'promise', instance.instanceId, choice)),
    kind: def.kind, cardId: instance.cardId, choice: choice === 'auto' ? (instance.autoResolve === 'yes' ? 'yes' : 'no') : choice,
    madeAtMs: atMs, season: st.seasonNum || 1, playerId,
    costK: instance._budgetCost || null, costNoK: instance._budgetCostNo || null, revenueK: instance._revenueK || null,   // (r399 what the deal would have brought)
    params: def.params || null, when: def.when || null, redeal: def.redeal || null,
  };
  // (r399 §122.297 a range of days: when it comes is the promise's own dice)
  const after = Array.isArray(def.afterDays) ? def.afterDays[0] + dice(diceSeed(st), 'promise-when', rec.id)() * (def.afterDays[1] - def.afterDays[0]) : def.afterDays;
  if (after) { _schedulePromise(rec, atMs + Math.round(after * 86_400_000)); return; }
  StateManager.mutate(s => { s.promises = [...(s.promises || []), rec]; });
}


/**
 * r434 §122.333 the owner's notes that have come due (called as messages are released): once the clock has run the owner's
 * days (shortened by earlier warnings) his first note is queued; the warning, a few days after that. Each is a placeholder
 * dated at its own moment and written from the world as it is when it lands (OwnerNotes). Queued once a cycle each.
 */
export function deliverOwnerNotesDue(nowMs) {
  const st = StateManager.get();
  const w = st?.ownerWatch;
  if (!w || !Number.isFinite(w.sinceMs) || Number.isFinite(w.firedMs)) return 0;
  const { speak, warn } = OW.waits(Finance.patience(st), w.strikes);
  const at1 = w.sinceMs + Math.round(speak * 86_400_000), at2 = at1 + Math.round(warn * 86_400_000);
  const queue = [];
  if (!w.reachQueued && nowMs >= at1) queue.push(['owner_reach', at1]);
  if (!w.warnQueued && nowMs >= at2) queue.push(['owner_warn', at2]);
  if (!queue.length) return 0;
  StateManager.mutate(s => { for (const [k] of queue) s.ownerWatch[k === 'owner_reach' ? 'reachQueued' : 'warnQueued'] = true; });
  for (const [kind, at] of queue) {
    const rec = { id: diceId(dice(diceSeed(st), 'owner-note', kind, w.sinceMs)), kind, cardId: kind, madeAtMs: w.sinceMs, season: st.seasonNum || 1, params: { sinceMs: w.sinceMs } };
    _schedulePromise(rec, at, at + 3 * 86_400_000);
  }
  return queue.length;
}

/** r436 §122.335 the decision that lapsed after the warning ended the job: the owner's dismissal lands at that moment */
export function _queueFireNote(atMs) {
  const st = StateManager.get();
  const w = st?.ownerWatch;
  if (!w || !Number.isFinite(w.firedMs)) return;
  const rec = { id: diceId(dice(diceSeed(st), 'owner-note', 'owner_fire', w.firedMs)), kind: 'owner_fire', cardId: 'owner_fire', madeAtMs: w.firedMs, season: st.seasonNum || 1, params: { firedMs: w.firedMs } };
  _schedulePromise(rec, atMs, atMs + 3 * 86_400_000);
}

function _schedulePromise(rec, atMs, expiresAtMs = null) {
  const st = StateManager.get();
  return _deliverAt(_rosterCard(st, {
    cardId: `promise_${rec.kind}`, _rosterKey: `promise:${rec.id}`, _promiseRec: rec,
    tag: 'NOTE', noLabel: null, yesLabel: 'Understood', autoResolve: 'skip',
    expiresAtMs: expiresAtMs || atMs + 24 * 3600_000, _raw: {},
  }), atMs);
}


/**
 * keepPromises(when, atMs, expiresAtMs) — the moment of the year has come:
 * every promise waiting for it becomes a message at `atMs` (staggered a few
 * minutes apart). A promise "for next spring" made last season, one "for the
 * season's end" made this season. A re-deal promise brings its card back.
 */
export function keepPromises(when, atMs, expiresAtMs = null) {
  if (!PROMISE_WHEN.includes(when)) return 0;
  const st = StateManager.get();
  const season = st.seasonNum || 1;
  const due = (st.promises || []).filter(r => r.when === when && (when === 'spring' ? r.season < season : r.season <= season));
  if (!due.length) return 0;
  StateManager.mutate(s => { const ids = new Set(due.map(r => r.id)); s.promises = (s.promises || []).filter(r => !ids.has(r.id)); });
  due.forEach((rec, i) => {
    const at = atMs + i * 7 * 60_000;
    if (rec.redeal) _deliverFollowupDef(rec.redeal, {}, at);
    else _schedulePromise(rec, at, expiresAtMs);
  });
  return due.length;
}


/**
 * The placeholder lands: written from the world as it is now. Returns the
 * message (or null) and what lands with it; `_landPromises` applies those
 * inside the release, `_afterLanding` does what needs its own step (an injury).
 */
export function _writePromise(state, c) {
  const rec = c._promiseRec;
  const res = resolvePromise(state, rec, c.deliverAtMs);
  if (!res) return { card: null, land: null };
  if (!res.card) return { card: null, land: res.land };
  const f = res.card;
  const decision = !!f._decision;
  const card = {
    ...c, ...f, _promiseRec: undefined, _promiseKind: rec.kind,
    preview: f.preview || String(f.body || '').split('. ')[0] + '.',
    type: f.type || 'normal',
    // r331 §122.232 a promise come due, told: a word to the room about it, kept or not (the room), or Thank You. (What it brought, `land`,
    // comes either way.)
    ...(decision ? { autoResolve: 'no', _raw: f._raw || {}, expiresAtMs: c.expiresAtMs }   // (r406 an outcome's answer may carry its action and Thank You)
      // (r399 §122.297 an outcome from a department: a notice, read and done; what it brought lands with it)
      : f._notice ? { yesLabel: 'Understood', noLabel: null, yesEffect: {}, noEffect: {}, autoResolve: 'skip', _toastOnly: true, _noRec: true, _raw: {} }
      : { yesLabel: ['A Word to the Room About It', 'Talk to the Club About It', 'Address It With the Players'][(String(rec.id || '').length) % 3], noLabel: 'Thank You',
          yesEffect: { morale: 1 }, noEffect: {}, autoResolve: 'skip', _noRec: true, _result: true, _gmReason: 'relations', _raw: {} }),
  };
  delete card._decision; delete card._notice;
  return { card, land: res.land };
}


export function _landPromises(s, landed, atMs) {
  for (const { land, card } of landed) {
    if (!land) continue;
    if (land.effects) _applySoftEffects(s, land.effects, 'yes', card || {});
    if (land.owner) OW.noteSent(s, land.owner, atMs);   // r434 §122.333 the owner's note went out: the warning is a strike
    if (land.fundsK) Finance.post(s.userTeam.finances, land.fundsK, 'cards', land.fundsLabel || card?.subject || 'Front office', atMs);
    // (r401 §122.299 an outcome remembered for the next time its message comes)
    if (land.went && land.cardId) s.outcomeLog = { ...(s.outcomeLog || {}), [land.cardId]: { went: land.went, atMs, season: s.seasonNum || 1 } };
    // (r352 §122.253 a step slow: speed; its own message tells it)
    if (land.dip && s.players[land.dip]) Development.setCondition(s, land.dip, { amount: 2, games: 3, reason: 'promise', subRating: 'speed', lead: 'Running on fumes', what: 'running on fumes', atMs });
    if (land.scouted && s.players[land.scouted]) s.players[land.scouted]._scoutedAt = atMs;
    if (land.sharpen && s.players[land.sharpen]) exposeRatings(s.players[land.sharpen], 300);
    if (land.feed) s.activityFeed = pruneActivityFeed([...(s.activityFeed || []), buildActivityFeedEntry('ours', s.userTeam.abbr, land.feed, atMs)]);
  }
}


export function _afterLanding(landed, atMs) {
  for (const { land } of landed) {
    if (!land?.injure) continue;
    const id = land.injure;
    const st = StateManager.get();
    const p = st.players[id];
    if (!p || p.isInjured) continue;
    StateManager.mutate(s => { Object.assign(s.players[id], beginInjury(s.players[id], atMs, 'minor', dice(diceSeed(s), 'promise-injury', id, atMs))); });
    deliverInjuryAct2(id, atMs);
  }
}


export function _maybeChainFollowup(instance, choice, atMs) {
  const f = instance._raw?._followup;
  if (!f || (f.on && f.on !== choice)) return;
  // (r400 §122.298 a follow-up may name its card, shared by two asks (the captain); an entry may be for one answer)
  const options = FOLLOWUP_POOL.filter(e => e.card && !e.card._retired && (f.card ? e.card.id === f.card : e?.type === instance.cardId) && (!e.on || e.on === choice));
  const days = (f.delayMin ?? 2) + eventRand() * Math.max(0, (f.delayMax ?? f.delayMin ?? 4) - (f.delayMin ?? 2));
  const at = atMs + days * 86_400_000;
  // r401 §122.299 luck: how it went the last time (s.outcomeLog), and a lesson learned from a bad one (`learn`: the odds
  // of it going wrong again, times this)
  const prev = StateManager.get()?.outcomeLog?.[instance.cardId];
  const burned = prev?.went === 'bad' && prev.atMs <= atMs && Number.isFinite(f.learn) ? f.learn : 1;
  const luck = options.some(e => Number.isFinite(e.p));
  let pick = null;
  if (luck) {
    // each outcome its own odds (`p`: a bad one's times the lesson); what's left, nothing comes of it
    let r = eventRand();
    for (const e of options) { const q = (e.p || 0) * (e.card._backfire ? burned : 1); if (r < q) { pick = e.card; break; } r -= q; }
  } else {
    if (eventRand() >= (f.chance ?? 1) * (f.backfire ? burned : 1) || !options.length) { if (f.backfire) _recordWent(instance.cardId, 'quiet', atMs); return; }
    // (each subtype its own id: r333, the B side was looked up by a shared id and never sent)
    pick = options[Math.floor(eventRand() * options.length)].card;
  }
  if (luck || f.backfire) _recordWent(instance.cardId, !pick ? 'quiet' : pick._backfire ? 'bad' : pick._goodLuck ? 'good' : 'quiet', pick ? at : atMs);
  if (!pick) return;
  const preset = Object.fromEntries(Object.entries(instance._tokenPlayers || {}).filter(([, id]) => id));
  _deliverFollowupDef(pick.id, preset, at);
}

/** r401 §122.299 how a message turned out, for the next time it comes (MessageParts `againWent`): known from `atMs`. */
export function _recordWent(cardId, went, atMs) {
  if (!cardId) return;
  StateManager.mutate(s => { s.outcomeLog = { ...(s.outcomeLog || {}), [cardId]: { went, atMs, season: s.seasonNum || 1 } }; });
}


/**
 * expire(instanceId, atMs = clockNow())
 * Auto-resolves a card with its auto-resolve path and penalty. A roster card
 * (autoResolve 'roster', §65) runs its `_raw.onAuto` roster action at `atMs`
 * — the roster-clock moment of the deadline, which during catch-up is in the
 * past. A card that expires before it was ever released is moved into the
 * inbox first, so the Completed tab shows what happened.
 *
 * @param {String} instanceId
 * @param {Number} [atMs]
 */
export function expire(instanceId, atMs = clockNow(), { staff = false } = {}) {   // r296 §122.180 staff: Important only's quiet answer
  let state    = StateManager.get();
  let instance = (state.inbox || []).find(c => c.instanceId === instanceId);
  if (!instance) {
    const sched = (state.scheduledCards || []).find(c => c.instanceId === instanceId);
    if (!sched) return;
    StateManager.mutate(s => {
      s.scheduledCards = (s.scheduledCards || []).filter(c => c.instanceId !== instanceId);
      toInbox(s, [sched], c => Math.min(c.deliverAtMs, atMs), VIA.EXPIRED, { sort: false });   // r291 §122.172 (never sorted here)
    });
    state    = StateManager.get();
    instance = state.inbox.find(c => c.instanceId === instanceId);
  }
  if (!instance || instance.resolved) return;
  // r219 §122.98 a decision left to lapse: the staff decided (the profile notes it). r296 not when the GM's setting
  // gave it to them (Important only): that isn't neglect.
  if (!staff && !instance._live) StateManager.mutate(s => { GMP.recordDecision(s, instance, 'auto', atMs); });
  // r433 §122.332 a decision of the GM's that lapsed (or was covered) while the app sat untouched: the owner's clock
  if (!staff) {
    let lapse = false;
    StateManager.mutate(s => { lapse = OW.noteLapse(s, instance, atMs); });
    if (lapse === 'fired') _queueFireNote(atMs);   // r436 §122.335 the owner's last word
  }

  const before = Impact.snapshot(StateManager.get(), instance, atMs);   // r255 §122.134
  // r394 §122.292 a live message missed during a game costs nothing (the user's call, Dec 15): it closes as passed,
  // with no effects, no tax and no sequel, and the profile doesn't count it as left to lapse. Answering is the reward.
  if (instance._live) {
    StateManager.mutate(s => {
      const card = s.inbox.find(c => c.instanceId === instanceId);
      if (card) { card.resolved = true; card.choice = 'auto'; card.autoChoice = 'no'; card._missed = true;
                  card.resolvedAt = s.currentGameIndex || 0; card.resolvedAtMs = atMs; if (staff) card._staffHandled = true; }
      _logChoice(s, instance, 'no');
    });
    _keepImpact(instanceId, before, 'no', instance);   // (what changed: nothing, kept like every decision)
    return;
  }
  if (instance.autoResolve === 'roster') {
    StateManager.mutate(s => {
      const card = s.inbox.find(c => c.instanceId === instanceId);
      if (card) {
        card.resolved     = true;
        card.choice       = 'auto';
        card.resolvedAt   = s.currentGameIndex || 0;
        card.resolvedAtMs = atMs;
        if (staff) card._staffHandled = true;
      }
    });
    _applyRosterAction(instance, 'auto', StateManager.get(), { atMs, auto: true });
    _keepImpact(instanceId, before, null, instance);
    return;
  }

  const autoPath = instance.autoResolve || 'no';
  if (autoPath === 'skip') {
    // Silently dismiss
    StateManager.mutate(s => {
      const card = s.inbox.find(c => c.instanceId === instanceId);
      if (card) { card.resolved = true; card.choice = 'skip'; card.resolvedAtMs = atMs; if (staff) card._staffHandled = true; }
      _logChoice(s, instance, 'skip');
    });
    _makePromise(instance, 'skip', atMs);   // r423 §122.321 (a moment left unanswered: what came of it, when it says)
    return;
  }

  // §78.8 an unanswered card does what its default choice does — the effects
  // and the money of that choice (a deal signed by default pays; an expense
  // absorbed by default is charged) — plus the tax for leaving it.
  const tax = staff ? {} : instance.autoResolveTax || {};   // (r296 no 'left unanswered' penalty for the staff's)
  // r393 §122.291 the staff don't spend money that isn't there: the other answer, when it's cheaper
  const def = autoPath === 'yes' && !cantAfford(StateManager.get(), instance, 'yes') ? 'yes' : (instance.noLabel ? 'no' : 'yes');
  StateManager.mutate(s => {
    const card = s.inbox.find(c => c.instanceId === instanceId);
    if (card) {
      card.resolved  = true;
      card.choice    = 'auto';
      card.autoChoice = def;
      card.resolvedAt = s.currentGameIndex || 0;
      card.resolvedAtMs = atMs;
      if (staff) card._staffHandled = true;
    }
    _logChoice(s, instance, def);   // §122.57 what the unanswered card did
    _applySoftEffects(s, def === 'yes' ? instance.yesEffect : instance.noEffect, def, instance);
    _applyRelationships(s, instance, def);   // §122.60 the default's effect on the people involved, too
    _applyChoiceMoney(s, instance, def);
    _applySoftEffects(s, tax, 'auto', instance);
    // r213 §122.91 an emergency the staff handled: sometimes it goes badly (settled when it came)
    if (instance._emergencyBad) _applySoftEffects(s, instance._emergencyBad, 'auto', instance);
  });
  _makePromise(instance, def, atMs);   // r147 the default's promise, too
  _maybeChainFollowup(instance, def, atMs);   // §122.57 and what follows from it (an unanswered "no" has its sequel too)
  // §74: an unanswered card that resolves to "no" does what "no" does (e.g.
  // a player on personal leave still goes, for the minimum).
  const onNo = instance._raw?.onNo;
  if (autoPath === 'no' && onNo && (CARD_ACTIONS[onNo] || onNo.startsWith('as_'))) {
    _applyRosterAction(instance, 'no', StateManager.get(), { atMs });   // registry and All-Star actions alike
  }
  // r213 §122.91 an emergency the staff handled their way ("go, take the time"; "keep them away"): that action too
  const onYes = instance._raw?.onYes;
  if (instance._emergency && autoPath === 'yes' && onYes && CARD_ACTIONS[onYes]) {
    _applyRosterAction(instance, 'yes', StateManager.get(), { atMs });
  }
  _keepImpact(instanceId, before, def, instance);
  tellRedSpend();   // r393 §122.291
  tellConditions(atMs);   // r352 §122.253 a player the default left Limited: a note says so
  nameCaptainFrom(instance, def, atMs);   // r355 §122.256 (a default yes that names a captain)
}


/**
 * r255 §122.134 what the decision changed, kept on the card for the Completed tab: the difference between what
 * the GM could see before it and after every path it took (effects, money, people, the roster), plus whether
 * more comes of it later (a promise it made).
 */
export function _keepImpact(instanceId, before, choice, instance) {
  const after = StateManager.get();
  const rows = Impact.diff(before, Impact.snapshot(after, instance, clockNow()), after);
  const later = !!(choice && instance?._raw?._promise?.[choice]);
  StateManager.mutate(s => {
    const card = (s.inbox || []).find(c => c.instanceId === instanceId);
    if (card) { card._impact = rows; if (later) card._impactLater = true; }
  });
}


/** A decision's money — the exact amounts the card showed — into / out of Club Funds (§78). */
export function _applyChoiceMoney(s, instance, choice) {
  const costK = choice === 'yes' ? _resolveBudgetCost(instance._budgetCost)
              : choice === 'no'  ? _resolveBudgetCost(instance._budgetCostNo)
              : 0;
  // r393 §122.291 spending while in the red (within the owner's overdraft): a little of the owner's trust each time, and
  // the first time in a stretch, a word from the owner (sent after the answer: tellRedSpend). Back in the black: reset.
  const fin = s.userTeam?.finances;
  if (fin) {
    const spend = spendOf(instance, choice);
    if ((fin.funds ?? 0) >= 0) delete fin._redSpendTold;
    else if (spend > 0) {
      s.userTeam.ownerTrust = Math.max(0, Math.min(100, (s.userTeam.ownerTrust ?? 60) + SPEND.redTrust));
      if (!fin._redSpendTold) { fin._redSpendTold = clockNow(); s._redSpendNote = clockNow(); }
    }
  }
  if (costK) Finance.post(s.userTeam.finances, -costK, 'cards', instance.subject || 'Front-office decision', clockNow());
  if (choice === 'yes' && instance._revenueK) {
    Finance.post(s.userTeam.finances, instance._revenueK, 'cards', instance.subject || 'Deal', clockNow());
  }
}

/**
 * r393 §122.291 the owner's word, the first time the GM spends while the club is in the red (a stretch: until the funds
 * are back above zero). A notice, in versions; the owner never names themself.
 */
export function tellRedSpend() {
  const st = StateManager.get();
  const at = st._redSpendNote;
  if (!Number.isFinite(at)) return null;
  StateManager.mutate(s => { delete s._redSpendNote; });
  const w = composeText(st, at, { id: 'owner_red_spend', from: 'owner', body: '{@see} {@ask} {@close}',
    subject: ['We\'re in the red', 'The spending', 'A word about the books'],
    preview: ['We\'re in the red, and the spending hasn\'t stopped…', 'A word about the books…'],
    parts: {
      see: ['We\'re in the red, and I see money still going out the door.', 'The books are below zero, and the spending hasn\'t slowed.', 'Funds are negative, and we\'re still writing checks.'],
      ask: ['Every dollar from here comes out of my pocket. Pick your spots.', 'Until we\'re back above water, I need you choosing what\'s worth it.', 'Not everything needs a yes right now.'],
      close: ['I\'m watching this.', 'Let\'s get it back to even.', 'Be choosy.'],
    } });
  if (!w?.body) return null;
  return _deliverNotice(`owner:red-spend:${at}`, {
    cardId: 'owner_red_spend', tag: 'OWNERSHIP', sender: st.userTeam?.ownerName || 'Ownership', avatar: '💼',
    subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from,
    ...(w._partsRound ? { _partsRound: w._partsRound } : {}), _gmReason: 'money',
  }, at);
}

