/**
 * engine/GmLine.js
 * r318 §122.214–215 The line between the GM and the manager, as a rule the checks can hold every message to.
 *
 *   The GM decides who's on the club and who starts (the lineup: who plays and where, the bench, rest days, the
 *   rotation order, bullpen roles), trades, free agents, waivers, call-ups, the IL, contracts, the staff, the money,
 *   the ballpark, the fans, the press, the weather calls at home, and serious discipline. The manager decides the
 *   batting order, the game's style and strategy, everything once the game starts, and pregame work and coaching
 *   (the coaches); those reach the GM only when they need money, the field, staff or travel, or a regular's
 *   playing time. Small clubhouse matters are the manager's.
 *
 *   Every DECISION message (a choice with consequences: not a notice) must be the GM's for one of REASONS:
 *     gmReason(card) → { reason, how: 'named' | 'derived' } | { reason: null, why }
 *   - named:   the message says so itself: `_gmReason: 'money'` (a definition or a code-built card);
 *   - derived: it costs or earns money (`_budgetCost`, a cost or revenue token, a dollar amount in its words), it
 *              does a roster action (`onYes`/`onNo` other than the coaching ones), or it comes from a department
 *              whose whole job is the GM's (the owner and the city, the press, the fans' offices, the ballpark's,
 *              the weather crew) or carries a roster or discipline tag.
 *   A message from the manager or a coach (or the trainers, the physician, the player rep, scouting, development)
 *   with none of those fails: it's asking the GM to do the staff's job.
 *
 *   practiceWords(text) → the strategy and practice words in a decision (the hook, a pitch count, steals, bunts,
 *   batting practice, drills, a curfew, the music, a video session…). A decision from the staff (fromStaff) that
 *   uses them must NAME its reason (`_gmReason`), so a staff message about practice or strategy is always a
 *   conscious call against this rule. (The departments mention batting practice as a time of day; not checked.)
 *
 * PURE: no StateManager.
 */

/** Why a decision is the GM's. */
export const GM_REASONS = Object.freeze(['roster', 'deal', 'staff', 'money', 'ballpark', 'fans', 'press', 'discipline', 'weather', 'relations']);

/** Actions that are coaching or practice, not a GM move: they need money (or a named reason) to be the GM's. */
const COACHING_ACTIONS = new Set(['offday_session']);
/** Actions the GM no longer has (r318: the strategy is the manager's). */
const FORBIDDEN_ACTIONS = new Set(['set_strategy']);

/** Senders whose decisions are the GM's by their job. */
const BY_SENDER = [
  [/^(owner|dept:front_office|party:|rivals:|city|other_gms|league)/, 'relations'],
  [/^(dept:media_relations|press)/, 'press'],
  [/^(dept:(ticket_office|fan_relations|community|guest_services|marketing|partnerships|concessions))/, 'fans'],
  [/^(dept:(ops|grounds|equipment|security|travel|legal|finance)|events:)/, 'ballpark'],
  [/^(events:wx|weather)/, 'weather'],
];
/** By the department's name as it reads (code-built cards carry `sender`, not `from`). */
const BY_NAME = [
  [/(Front Office|front office|Owner|Mayor|Council|Chamber|Police|Transit|Schools|Visitors)/, 'relations'],
  [/(PR Dept|Media Relations|Press)/, 'press'],
  [/(Ticket Office|Fan Relations|Community|Guest Services|Marketing|Partnerships|Concessions)/, 'fans'],
  [/(Stadium Ops|Operations|Head Groundskeeper|Groundskeeper|Equipment|Security|Travel Coordinator|Legal|Finance)/, 'ballpark'],
];
// (COACHING, TRAINING, CULTURE and GENERAL are where the line is at risk: they derive nothing.)
const BY_TAG = { STAFF: 'staff', DISCIPLINE: 'discipline', SIGNING: 'deal', TRADE: 'deal', SCOUTING: 'deal', ROSTER: 'roster', LINEUP: 'roster',
  BULLPEN: 'roster', INJURY: 'roster', HEALTH: 'roster', MEDICAL: 'roster', IL_RETURN: 'roster', PERSONAL: 'roster', WEATHER: 'weather',
  OWNERSHIP: 'relations', FINANCE: 'money', MARKETING: 'fans', OPERATIONS: 'ballpark' };

const MONEY_TOKEN = /\{[a-z_]*(cost|amount|rev|fee|price|tiein|take|bonus|k)\b[a-z_]*\}/i;

/** The actions a card does. */
function actionsOf(card) {
  const raw = card?._raw || {};
  return [card?.onYes, card?.onNo, raw.onYes, raw.onNo, ...(card?.choices || []).map(c => c?.onPick)].filter(x => typeof x === 'string');
}

/** All of a card's words (a definition's versions and parts, or an instance's text). */
export function wordsOf(card) {
  const flat = (v) => typeof v === 'string' ? v : Array.isArray(v) ? v.map(flat).join(' ') : v && typeof v === 'object' ? (v.text ?? Object.values(v).map(flat).join(' ')) : '';
  return [card?.subject, card?.preview, card?.body, card?.parts, card?.text, card?.yesLabel, card?.noLabel].map(flat).join(' ');
}

/** Is this a decision (a choice), not a notice? */
export function isDecision(card) {
  if (!card) return false;
  if (card.decision === false) return false;
  if (card.choices?.length > 1) return true;
  const y = JSON.stringify(card.yesLabel ?? ''), n = JSON.stringify(card.noLabel ?? '');
  if (!card.noLabel) return false;
  return y !== n;
}

/** Why the GM decides this, or why not. */
export function gmReason(card) {
  if (!card) return { reason: null, why: 'no card' };
  const acts = actionsOf(card);
  const bad = acts.find(a => FORBIDDEN_ACTIONS.has(a));
  if (bad) return { reason: null, why: `${bad} is the manager's (r318)` };
  if (card._gmReason) return GM_REASONS.includes(card._gmReason) ? { reason: card._gmReason, how: 'named' } : { reason: null, why: `unknown reason '${card._gmReason}'` };
  const words = wordsOf(card);
  if (card._budgetCost != null || card._revenueToken || MONEY_TOKEN.test(words) || /\$\d/.test(words)) return { reason: 'money', how: 'derived' };
  if (acts.some(a => !COACHING_ACTIONS.has(a))) return { reason: 'roster', how: 'derived' };
  const from = String(card.from || card._from || '');
  for (const [re, r] of BY_SENDER) if (re.test(from)) return { reason: r, how: 'derived' };
  const name = String(card.sender || '');
  if (!/\((Manager|Pitching Coach|Hitting Coach|Bench Coach)\)|^(Manager|Pitching Coach|Hitting Coach|Bench Coach)$/.test(name))
    for (const [re, r] of BY_NAME) if (re.test(name)) return { reason: r, how: 'derived' };
  if (BY_TAG[card.tag]) return { reason: BY_TAG[card.tag], how: 'derived' };
  if (card._targetPlayerId && /\b(sit|rest|day off|lineup|start|bench|IL|injured list)\b/i.test(words)) return { reason: 'roster', how: 'derived' };
  return { reason: null, why: `no GM reason (from ${from || name || '?'}, tag ${card.tag || '—'}): name one with _gmReason, or it's the staff's call` };
}

/** Is it from the manager, a coach or another of the baseball staff (where the line is at risk)? */
export function fromStaff(card) {
  const from = String(card?.from || card?._from || ''), name = String(card?.sender || '');
  return /^(staff:|dept:(trainers|physician|player_rep|player_dev|scouting|analytics|advance_scouting))/.test(from)
    || /\((Manager|Pitching Coach|Hitting Coach|Bench Coach)\)|^(Manager|Pitching Coach|Hitting Coach|Bench Coach|Head Trainer|Team Physician)$/.test(name);
}

/**
 * r328 §122.228 The line between the groundskeeper and the GM (approved like §122.214's). The crew decides, and
 * reports: the tarp and the crew's work, how the field is kept day to day, batting practice's place in the rain, field
 * care during a game (a drag of the infield), a game called once it's under way. The GM decides money, who uses the
 * field, whether and when a home game starts, and changes that last. So a decision from the grounds crew about the
 * crew's own calls, with no money in it, is over the line.
 *   fromGrounds(card)   the Head Groundskeeper's (or dept:grounds')
 *   groundsCall(card)   the crew's own calls a decision of theirs talks about, with no money in it and no named reason
 *                       (a named one is the field's use: the visitors' early time on it, bg5); empty: fine
 */
const CREW_CALLS = /\b(batting practice|the cages|drag(ging)? (it|the infield)|a drag\b|tarp (it )?at the first drop|keep the field open)/gi;
export function fromGrounds(card) {
  return /^dept:grounds/.test(String(card?.from || card?._from || '')) || /Groundskeeper/.test(String(card?.sender || ''));
}
export function groundsCall(card) {
  // (the day's report tells the crew's calls: it isn't asking; a named reason is a conscious call — who uses the field)
  if (!fromGrounds(card) || !isDecision(card) || card._dayReport || card._gmReason) return [];
  const words = wordsOf(card);
  if (card._budgetCost != null || MONEY_TOKEN.test(words) || /\$\d/.test(words)) return [];
  return [...new Set((words.match(CREW_CALLS) || []).map(w => w.toLowerCase()))];
}

/** The strategy and practice words in a text (a decision using them must name its reason). */
const PRACTICE = /\b(quick hook|long leash|pitch count|pitch-count|\d+-pitch cap|steal attempts|stealing bases|run more|bunt(s|ing)?|batting practice|early work|early BP|drills?|two-a-days|curfew|music|video session|film session|side sessions?|bullpen sessions?|run camp|hard camp|light camp)\b/gi;
export function practiceWords(text) {
  return [...new Set((String(text).match(PRACTICE) || []).map(w => w.toLowerCase()))];
}
