/**
 * engine/cards/Entry.js
 * CardEngine, the one way a message enters the schedule or the inbox (r291 §122.172, foundation step 3).
 *
 * Every message comes in here, inside a StateManager.mutate, with the draft state:
 *   - toSchedule: parked for a time (scheduledCards, kept in delivery order); the release puts it in the inbox.
 *   - toInbox: arrives now (stamped with its sender, `arrivedAtMs` from `arrivedAt(card)`).
 * Each is stamped with its tier (MessageTiers, r295 §122.178) the first time it comes in.
 * `via` says which way it came (VIA). Today they add exactly as the nine places they replace did; this is where
 * the message plan (§122.169: tiers, the day plan, the audit) takes hold. check-entry.mjs holds every path to it.
 */
import { trustHint } from '../TrustHints.js';   // r449 §122.349
import { stampSender } from '../Senders.js';
import { _sortInbox } from './Inbox.js';
import { recordUse } from '../MessageParts.js';   // r294 §122.177
import { dayPartsOf } from '../DayParts.js';   // r440 §122.340
import { civilHour } from '../WeatherClimate.js';
import { partyTags } from '../Memory.js';           // r298 §122.185
import { tierOf, staffTakes, fantasyMode } from '../MessageTiers.js';   // r295 §122.178, r296 §122.180

export const VIA = Object.freeze({
  DELIVER_AT:  'deliverAt',     // _deliverAt: a card parked for a moment (roster clock, follow-ups, stories; 68 callers)
  MOMENT:      'moment',        // _scheduleCards: a pool card with a moment (soon, pregame, off day, in game)
  BETWEEN:     'between',       // _scheduleCards: a pool card between games (the staff's working day)
  COMPOSE:     'compose',       // a Compose reply, waiting for its time
  RELEASE:     'release',       // releaseDueCards: a scheduled card whose time has come
  EXPIRED:     'expired',       // expire(): a card that lapsed before it was released (so Completed shows it)
  SEED:        'seed',          // deliverSeedCards: a new club's opening slate
  TRADE_SEED:  'tradeSeed',     // deliverTradeOffer: a new club's opening trade offer
  DEBUG:       'debug',         // injectCard: the debug panel
});
const _VIAS = new Set(Object.values(VIA));

const _watchers = [];
/** For checks: fn(via, where, cards) after each entry. Returns a function that stops watching. */
export function watchEntry(fn) {
  _watchers.push(fn);
  return () => { const i = _watchers.indexOf(fn); if (i >= 0) _watchers.splice(i, 1); };
}
function _tell(via, where, cards) {
  if (!_VIAS.has(via)) throw new Error(`Entry: unknown way in '${via}'`);
  for (const fn of _watchers) fn(via, where, cards);
}

/** Park `cards` (each with its deliverAtMs) in the schedule, in delivery order. Returns them. */
export function toSchedule(s, cards, via) {
  for (const c of cards) if (!c._tier) c._tier = tierOf(c);   // r295 §122.178 its tier, decided once
  for (const c of cards) { const t = partyTags(c); if (t) Object.assign(c, t, { _partySeason: c._season ?? s.seasonNum ?? 1 }); }   // r298 §122.185 its party, if it has one (r299 and its season)
  s.scheduledCards = [...(s.scheduledCards || []), ...cards].sort((a, b) => a.deliverAtMs - b.deliverAtMs);
  _tell(via, 'schedule', cards);
  return cards;
}

/**
 * Put `cards` in the inbox now, each stamped with its sender and `arrivedAtMs: arrivedAt(card)`.
 * `sort: false` leaves the inbox's order as it is (expire() never sorted). Returns them as they arrived.
 */
export function toInbox(s, cards, arrivedAt, via, { sort = true } = {}) {
  const hourOf = (ms) => civilHour(ms);   // r441 §122.341 the civil clock: the hour the GM sees it land
  const arrived = cards.map(c0 => { const at = arrivedAt(c0); const c = Number.isFinite(at) ? dayPartsOf(c0, hourOf(at)) : c0; return [c, at]; }).map(([c, at]) => stampSender({ ...c, ...(partyTags(c) ? { ...partyTags(c), _partySeason: c._season ?? s.seasonNum ?? 1 } : {}), arrivedAtMs: at, _tier: c._tier || tierOf(c) }, s));   // (r295 its tier; r298 its party)
  // r296 §122.180 Important only: an optional message arriving now is the staff's (answered at the release; shown nowhere)
  // r369 §122.270 Fantasy: what isn't the roster's is the staff's too (marked, for their answer)
  // r449 §122.349 a staff message whose answer moves the owner's trust says that ownership will notice (never which way)
  if (via !== VIA.EXPIRED) for (const c of arrived) { const h = trustHint(s, c); if (h) { c.body = `${(c.body || '').trimEnd()} ${h}`; c._trustHint = true; } }
  if (via !== VIA.EXPIRED && via !== VIA.DEBUG) for (const c of arrived) if (staffTakes(s, c)) { c._staffHandle = true; if (fantasyMode(s)) c._fantasyStaff = true; }
  // r422 §122.320 a deadline counted in games counts from the message's arrival: one made ahead (a GM's hello made at
  // the takeover, there a week later) has its deadline moved by the games played since it was made, never landing past it
  if (via !== VIA.EXPIRED) {
    const idx = s.currentGameIndex || 0;
    for (const c of arrived) {
      if (Number.isFinite(c.expiresAtMs) || !Number.isFinite(c.expiresAt) || !Number.isInteger(c.deliveredAt) || c.deliveredAt > 100_000 || c._deadlineFrom != null) continue;
      if (idx > c.deliveredAt) c.expiresAt += idx - c.deliveredAt;
      c._deadlineFrom = idx;
    }
  }
  s.inbox = [...(s.inbox || []), ...arrived];
  if (sort) _sortInbox(s.inbox);
  // r294 §122.177 a message in parts: its versions are used now it reaches Messages (one that lapsed unseen isn't)
  if (via !== VIA.EXPIRED) for (const c of arrived) if (c._parts) recordUse(s, c);
  _tell(via, 'inbox', arrived);
  return arrived;
}
