/**
 * engine/Negotiation.js
 * §85 Phase 4b — trade talks the GM starts.
 *
 * One open conversation per club (`state.tradeTalks[teamId].talk`). The GM
 * sends an offer; the other GM decides then, and the answer is scheduled to
 * reach us on the real clock — sometimes within a couple of hours, sometimes
 * after more than a day — as an ordinary inbox card, so it can arrive as a
 * push notification with the app closed (§89). It is one of three cards,
 * each a real decision:
 *   - accepted  → finalize the deal, or back out (it costs rapport);
 *   - countered → take their counter, or walk away (or revise our offer from
 *                 the composer, which keeps the same talk going);
 *   - passed    → ask what it would take (they come back with a counter if
 *                 one exists), or move on.
 * Talks that can't meet fizzle after TRADE.maxRounds and the club cools off.
 * Rapport moves with the talks: a lowball cools it, an accepted counter and a
 * completed deal warm it, fizzled talks and backing out cool it.
 */

import { noteBackout } from './Rivals.js';   // r302 §122.193
import * as StateManager from '../store/StateManager.js';
import { TRADE } from '../data/constants.js';
import * as Finance from './FinanceEngine.js';
import {
  cpuRespond, buildCounter, evaluateForClub, tradeBlockers, queueTrade,
  adjustRapport, startCooldown, clubBar, talkWith, talkIsOpen, ourSideBlocker, carryDrops,
} from './TradeEngine.js';
import { deliverTalkReply, withdrawTalkCards } from './CardEngine.js';
import { formatK } from './CardTokens.js';
import { clockNow } from './Clock.js';
import { eventRand } from './Dice.js';
import { getImpLabel, lastSeasonIMP } from './IMPEngine.js';
import { PITCHER_HAND_DISPLAY } from '../data/constants.js';

const H = 3_600_000;

/** How long the other GM takes to answer: mostly within the day, sometimes longer. */
function _replyDelayMs() {
  return Math.round((2 + Math.pow(eventRand(), 1.6) * 34) * H);
}

// §91 the talk helpers live with the rest of the pure trade rules (the trade
// desk reads them too); re-exported here for the screens and cards.
export { talkWith, talkIsOpen };

// §85 can our owner carry the deal — a pure rule, with the rest in TradeEngine (r150: the staff's
// trade advice reads it too); re-exported here for the screens and cards.
export { ourSideBlocker };

/**
 * proposeTrade(teamId, offer, atMs, { round }) — send an offer. Returns
 * { ok, reason, replyAtMs }. One talk per club; a revised offer continues it.
 */
export function proposeTrade(teamId, offer, atMs = clockNow(), { round = null } = {}) {
  const state = StateManager.get();
  const clean = {
    incomingIds: [...new Set(offer.incomingIds || [])],
    outgoingIds: [...new Set(offer.outgoingIds || [])],
    cashK: Math.round(offer.cashK || 0),
    retain: Object.fromEntries(Object.entries(offer.retain || {}).filter(([, v]) => v > 0)),
    proposingTeamId: teamId,
  };
  clean.dropIds = carryDrops(state, clean, offer).dropIds;   // r430 §122.328 who goes if they say yes (named when we sent it)
  const blocked = tradeBlockers(clean, state, atMs, teamId) || ourSideBlocker(state, clean);
  if (blocked) return { ok: false, reason: blocked };
  const open = talkWith(state, teamId);
  if (open && (open.replyAtMs || 0) > atMs) return { ok: false, reason: 'we are still waiting to hear back from them' };
  const nextRound = round ?? (open && ['countered', 'agreed'].includes(open.status) ? (open.round || 1) + 1 : 1);
  if (nextRound > TRADE.maxRounds) return { ok: false, reason: 'these talks have run their course' };
  const replyAtMs = atMs + _replyDelayMs();
  withdrawTalkCards(teamId);   // a revised offer replaces the open counter
  StateManager.mutate(s => {
    s.tradeTalks = { ...(s.tradeTalks || {}) };
    s.tradeTalks[teamId] = { ...(s.tradeTalks[teamId] || {}),
      talk: { id: `talk-${teamId}-${atMs}`, round: nextRound, offer: clean, sentAtMs: atMs, replyAtMs, status: 'waiting' } };
  });
  // The other GM looks at the offer now; the answer reaches us later, like
  // any message — scheduled, so it can arrive as a push with the app closed.
  _decide(teamId, atMs, replyAtMs);
  return { ok: true, replyAtMs };
}

/** The other GM's decision on the offer (made at `atMs`, delivered at `deliverAtMs`). */
function _decide(teamId, atMs, deliverAtMs) {
  const state = StateManager.get();
  const talk = talkWith(state, teamId);
  if (!talk) return null;
  const r = cpuRespond(talk.offer, state, teamId, { round: talk.round, atMs });
  StateManager.mutate(s => {
    const t = s.tradeTalks[teamId].talk;
    t.status = r.decision === 'accept' ? 'agreed' : r.decision === 'counter' ? 'countered' : 'closed';
    t.answer = { decision: r.decision, reason: r.reason || null, atMs };
    if (r.counter) t.counter = r.counter;
    // How the offer landed with them shows once their answer reaches us
    // (settle), not while we're still waiting to hear.
    const rapport = r.reason === 'lowball' ? TRADE.rapport.lowball : r.reason === 'fizzled' ? TRADE.rapport.fizzled : 0;
    t.pending = (rapport || r.reason === 'fizzled') ? { rapport, coolFromMs: r.reason === 'fizzled' ? deliverAtMs : null } : null;
  });
  deliverTalkReply(teamId, r, deliverAtMs);
  return r;
}

/**
 * settle(teamId) — their answer has reached us: whatever the offer did to the
 * relationship (a lowball, talks that fizzled) takes effect, once.
 */
export function settle(teamId) {
  const talk = talkWith(StateManager.get(), teamId);
  if (!talk?.pending) return;
  StateManager.mutate(s => {
    const t = s.tradeTalks[teamId].talk;
    const p = t.pending;
    if (p.rapport) adjustRapport(s, teamId, p.rapport);
    if (p.coolFromMs) startCooldown(s, teamId, p.coolFromMs);
    t.pending = null;
  });
}

/**
 * callOff(teamId, reason, atMs) — something changed before the deal could be
 * done (a player in it got hurt or moved, the window closed): the talk ends.
 */
export function callOff(teamId, atMs) {
  settle(teamId);
  StateManager.mutate(s => {
    const t = s.tradeTalks?.[teamId]?.talk;
    if (t) s.tradeTalks[teamId].talk = { ...t, status: 'closed', calledOffAtMs: atMs };
  });
}

/**
 * act(teamId, action, atMs) — the GM's decision on a reply card.
 *   'finalize'    — the deal they accepted (or their counter) goes through
 *   'backout'     — we back out of a deal they accepted
 *   'take_counter'— we take their counter
 *   'walk'        — we walk away from a counter
 *   'ask'         — after a pass: what would it take?
 *   'move_on'     — after a pass
 */
export function act(teamId, action, atMs = clockNow(), { dropIds = [] } = {}) {
  const state = StateManager.get();
  const talk = talkWith(state, teamId);
  if (!talk) return { ok: false };
  const finish = (offer0, rapport) => {
    // r430 §122.328 who goes: what we named when the talk opened, plus the GM's pick on this answer (never one picked for us)
    const offer = carryDrops(state, { ...offer0, dropIds: [...(offer0.dropIds || []), ...dropIds] }, talk.offer);
    const blocked = tradeBlockers(offer, state, atMs, teamId) || ourSideBlocker(state, offer);
    if (blocked) return { ok: false, reason: blocked };
    StateManager.mutate(s => {
      s.transactions = [...(s.transactions || []), queueTrade(offer, teamId, atMs)];
      if (rapport) adjustRapport(s, teamId, rapport);
      s.tradeTalks[teamId].talk = { ...s.tradeTalks[teamId].talk, status: 'done' };
    });
    return { ok: true };
  };
  const close = (rapport, cool) => StateManager.mutate(s => {
    if (rapport) adjustRapport(s, teamId, rapport);
    if (cool) startCooldown(s, teamId, atMs);
    s.tradeTalks[teamId].talk = { ...s.tradeTalks[teamId].talk, status: 'closed' };
  });
  switch (action) {
    case 'finalize':     return finish(talk.offer, 0);
    case 'take_counter': return talk.counter ? finish(talk.counter, TRADE.rapport.counterAccepted) : { ok: false };
    case 'backout':      close(-3, true); StateManager.mutate(s => noteBackout(s, teamId, atMs)); return { ok: true };   // (r302 §122.193 and they remember it)
    case 'walk':         close(0, talk.round >= TRADE.maxRounds); return { ok: true };
    case 'move_on':      close(0, false); return { ok: true };
    case 'ask': {
      // What would it take? Their counter, if one exists within reach.
      const ev = evaluateForClub(talk.offer, state, teamId);
      const counter = talk.round < TRADE.maxRounds ? buildCounter(talk.offer, state, teamId, Math.max(0, clubBar(state, teamId) - ev.net), ev) : null;
      const replyAtMs = atMs + Math.round(_replyDelayMs() / 3);
      if (!counter) {
        close(0, false);
        // Their answer to "what would it take?" is the talk's next exchange.
        StateManager.mutate(s => { const t = s.tradeTalks[teamId].talk; t.replyAtMs = replyAtMs; t.round = Math.min(TRADE.maxRounds, (t.round || 1) + 1); });
        deliverTalkReply(teamId, { decision: 'decline', reason: 'nothing' }, replyAtMs);
        return { ok: true };
      }
      StateManager.mutate(s => {
        s.tradeTalks[teamId].talk = { ...s.tradeTalks[teamId].talk, status: 'countered', counter, round: (talk.round || 1) + 1, replyAtMs };
      });
      deliverTalkReply(teamId, { decision: 'counter', counter }, replyAtMs);
      return { ok: true };
    }
    default: return { ok: false };
  }
}

/**
 * r195 §122.72 A trade message names each player once (each name is a link, and
 * the same name again and again reads as clutter). Everything about a player in
 * the deal goes in one place, the parenthetical after the name: position,
 * rating, how they're playing (Impact), salary the sending club keeps paying.
 * A player a message has already introduced (in its opening line) is left out
 * of the deal line, which then names only the rest.
 */

/** How a player is playing, by Impact's label (never the number): "an average starter this year". */
export function impactPhrase(state, p) {
  const now = state.impScores?.[p.id]?.impS;
  if (now != null) return `${_article(getImpLabel(now))} this year`;
  const last = lastSeasonIMP(p);
  return last != null ? `${_article(getImpLabel(last))} last year` : null;
}
const _article = (label) => (/^(elite|average)/.test(label) ? `an ${label}` : label === 'replacement level' ? 'at replacement level'
  : label === 'below replacement' ? 'below replacement level' : `a ${label}`);

/**
 * A player in a deal, introduced once: "Gaither (R) (SP, OVR 62, an average starter
 * last year; Ridgecrest keep paying 50% of the salary this season)".
 *   opts: { impact, hand (a pitcher's throwing hand), keep (the retained-salary words) }
 */
export function playerRef(state, p, { impact = false, hand = false, keep = '' } = {}) {
  const h = hand && ['SP', 'RP'].includes(p.pos) ? ` ${PITCHER_HAND_DISPLAY[p.hand] || '(R)'}` : '';
  const imp = impact ? impactPhrase(state, p) : null;
  return `${p.name}${h} (${p.pos}, OVR ${p.ovr}${imp ? `, ${imp}` : ''}${keep ? `; ${keep}` : ''})`;
}

/** The players in a deal whose names a piece of text already uses (its opening line). */
export function namedIn(state, offer, text) {
  const t = String(text || '');
  const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new Set([...(offer?.incomingIds || []), ...(offer?.outgoingIds || [])]
    .filter(id => state.players?.[id]?.name && new RegExp(`(^|[^\\w'])${esc(state.players[id].name)}(?![\\w])`).test(t)));
}

/**
 * describeOffer(state, offer, teamName, opts) — the deal in our words, each player named once:
 * "we send Haro (SP, OVR 61) and receive Gaither (SP, OVR 62), with $25K going to Ridgecrest".
 *   opts: { impact, hand, known (ids the message has already introduced: left out here) }
 * With a known player on a side, that side isn't restated: "we'd send Haro (SP, OVR 61) for them" reads
 * wrong, so it becomes "in return, we receive …" (they want ours) or "the price: Haro (…)" (we want theirs)
 * — the caller's opening line said who it's for.
 */
export function describeOffer(state, offer, teamName, { impact = false, hand = false, known = new Set() } = {}) {
  const P = (id) => state.players[id];
  const keepOf = (id) => {
    const pct = offer.retain?.[id];
    if (!pct) return '';
    return `${(offer.incomingIds || []).includes(id) ? teamName : 'we'} keep paying ${Math.round(pct * 100)}% of the salary this season`;
  };
  const ref = (p) => playerRef(state, p, { impact, hand, keep: keepOf(p.id) });
  const side = (ids) => {
    const ps = (ids || []).map(P).filter(Boolean);
    return { known: ps.some(p => known.has(p.id)), rest: ps.filter(p => !known.has(p.id)).map(ref) };
  };
  const and = (xs) => (xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const out = side(offer.outgoingIds), inn = side(offer.incomingIds);
  const c = offer.cashK || 0;
  const cash = c > 0 ? `, with ${formatK(c)} coming to us` : c < 0 ? `, with ${formatK(-c)} going to ${teamName}` : '';
  let text;
  if (!out.known && !inn.known) {
    text = `we send ${and(out.rest) || 'no players'} and receive ${and(inn.rest) || 'no players'}${cash}`;
  } else if (out.known && !inn.known) {          // they asked for ours: what comes back
    const also = out.rest.length ? `we'd also send ${and(out.rest)}, ` : '';
    text = inn.rest.length ? `in return, ${also}we receive ${and(inn.rest)}${cash}`
      : c > 0 ? `in return, ${also}we receive ${formatK(c)}` : `in return, ${also}we receive no players${cash}`;
  } else if (inn.known && !out.known) {          // they have the one we want: what it costs
    const price = [...out.rest, ...(c < 0 ? [formatK(-c)] : [])];
    const also = inn.rest.length ? `; ${and(inn.rest)} would come too` : '';
    text = price.length ? `the price: ${and(price)}${c > 0 ? `, with ${formatK(c)} coming to us` : ''}${also}`
      : `the price: no players${c > 0 ? `, and ${formatK(c)} comes to us with it` : ''}${also}`;
  } else {
    const more = [out.rest.length ? `we'd also send ${and(out.rest)}` : '', inn.rest.length ? `we'd also receive ${and(inn.rest)}` : ''].filter(Boolean);
    text = `${more.length ? more.join(', and ') : 'it\'s a straight swap'}${cash}`;
  }
  return text;
}

/** The deal as a sentence: "Our package: we send …." — or, when the opening line introduced a player, "The price: …." */
export function dealSentence(state, offer, teamName, label, opts = {}) {
  const t = describeOffer(state, offer, teamName, opts);
  return opts.known?.size ? `${t.charAt(0).toUpperCase()}${t.slice(1)}.` : `${label}: ${t}.`;
}
