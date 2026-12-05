/**
 * engine/Memory.js
 * r298 §122.185 Memory (the design: §122.184): the club's history with each outside party. What was asked, the
 * answer, what came of it, the moments shared. Never shown as a number: felt through the messages' tone, what a
 * party asks and what it offers.
 *
 *   The cast: each save's own names for the parties in data/parties.js (the save's dice, the club's city), and each
 *     club's GM (`club:<teamId>`, beside the trade rapport). Drawn, not stored: the same save, the same names.
 *   The record: the messages that involve a party, from the history (notes kept three seasons; a big moment kept
 *     always, `_keep`). A message names its party with `party` (or is about a club's GM: `_gmTeamId`, a trade offer's
 *     `_proposingTeamId`); Entry stamps it (`partyTags`) with how each answer weighs (`partyAsk` / `partyW`), whether
 *     it's a big moment (`partyBig`: true, or the answer that makes it one) and the moment's words (`partyMoment`).
 *   The standing: the weighed answers, slights fading over about two seasons and good turns over about three; a big
 *     moment never fades (the user's choice). Warm, neutral, cool or sour.
 *   The staff's answers in Important only aren't the GM's: they don't count (no penalty, §122.180).
 *
 *   castOf(state)                       { id: { id, kind, name } }
 *   partyName(state, party)             the party's name now ('Ironside Brewing', 'the Hartford Mariners')
 *   partyTags(c)                        the fields Entry stamps on a message that involves a party
 *   recordOf(state, party, atMs)        [{ atMs, answer, w, big, moment }] oldest first
 *   standingOf(state, party, atMs)      { score, standing, moment }   (moment: the words of the latest that fits it)
 *   memoryOf(state, party, atMs)        { standing, recall, partyKind }   (what `when` reads, MessageParts)
 *   personOf(state, party, season)      r299 the person in a city office ({ name, since, … }); a new face softens the record
 *
 * PURE: no StateManager.
 */
import { PARTIES, PARTY_ASK, MEMORY, CITY_PEOPLE, ELECTION_SEASONS, RETIRE_CHANCE, CITY_SURNAMES } from '../data/parties.js';
import { withHistory } from './MessageHistory.js';
import { dice, diceSeed } from './Dice.js';

const DAY = 86_400_000;
export const PARTY_KINDS = Object.freeze(Object.fromEntries(PARTIES.map(p => [p.id, p.kind])));
export const STANDINGS = Object.freeze(['warm', 'neutral', 'cool', 'sour']);
const isClub = (party) => typeof party === 'string' && party.startsWith('club:');

let _cast = null, _castKey = null;
/** Each save's names for the parties. */
export function castOf(state) {
  const city = state?.userTeam?.city || 'the city';
  const key = `${diceSeed(state)}|${city}`;
  if (_castKey === key) return _cast;
  const out = {};
  for (const p of PARTIES) {
    const rand = dice(diceSeed(state), 'cast', p.id);
    const name = p.names[Math.floor(rand() * p.names.length)].replace(/\{city\}/g, city);
    out[p.id] = Object.freeze({ id: p.id, kind: p.kind, name });
  }
  _cast = Object.freeze(out); _castKey = key;
  return _cast;
}

// ── r325 §122.225 the same party named again and again (the user's worry: a sponsor, the network) ──

/** The tokens that name a party (CardTokens: one network and one outlet a save, r305). */
const PARTY_TOKENS = Object.freeze({ tv_network: 'broadcaster', media_outlet: 'outlet', golf_sponsor: 'bank' });   // (r332 the charity golf day's host)
const _defParty = new WeakMap();
/** The party a message's definition would name: its own `party`, or one its words name by token. */
export function partyOfDef(def) {
  if (!def) return null;
  if (def.party) return def.party;
  if (_defParty.has(def)) return _defParty.get(def);
  const text = JSON.stringify(def);
  const hit = Object.entries(PARTY_TOKENS).find(([tok]) => text.includes(`{${tok}}`));
  const out = hit ? hit[1] : null;
  _defParty.set(def, out);
  return out;
}
/** The cast's parties a message names: its `_party` (stamped on arrival), its definition's party or token (`_raw`: one
 *  scheduled, not yet arrived, or one that names its sponsor by role), or a name in its subject or body. */
export function partiesNamed(state, card) {
  const out = new Set([card?._party, card?._raw && partyOfDef(card._raw)].filter(Boolean));
  const text = `${card?.subject || ''} ${card?.body || ''}`;
  if (text.trim()) for (const p of Object.values(castOf(state))) if (text.includes(p.name.replace(/^the /i, ''))) out.add(p.id);
  return out;
}
/**
 * When each party was last named: every message in Messages, answered or not, kept history, and those scheduled to
 * come ({ party: ms }). A scheduled one counts from its time.
 */
export function lastNamed(state) {
  const at = {};
  const note = (c, ms) => { if (!Number.isFinite(ms)) return; for (const p of partiesNamed(state, c)) if (!(at[p] >= ms)) at[p] = ms; };
  for (const c of withHistory(state)) note(c, c.arrivedAtMs);
  for (const c of state?.scheduledCards || []) note(c, c.deliverAtMs);
  return at;
}

/** The party's name now. */
export function partyName(state, party) {
  if (isClub(party)) {
    const t = (state?.leagueTeams || []).find(x => x.id === party.slice(5));
    return t ? `the ${t.name}` : 'another club';
  }
  return castOf(state)[party]?.name || null;
}

/**
 * r299 §122.187 The person in an office in a season: { name ('Mayor Okafor'), title, last, since (the season they
 * took office), term (its count) }, or null for a party without one. Drawn from the save's dice: an election every
 * four seasons (the mayor, the councilmember), a retirement now and then (the others).
 */
export function personOf(state, party, season = state?.seasonNum || 1) {
  const role = CITY_PEOPLE[party];
  if (!role) return null;
  const seed = diceSeed(state);
  let since = 1, term = 0;
  if (role.term === 'election') {
    // the cycle: the first election `offset` seasons in (a person already in office before it)
    for (let y = 2; y <= season; y++) if ((y - 1 - (role.offset || 0)) % ELECTION_SEASONS === 0 && y - 1 >= (role.offset || 0)) {
      // an election: the person in office may win again (half the time), or a new face
      if (dice(seed, 'election', party, y)() < 0.5) { since = y; term++; }
    }
  } else {
    for (let y = 2; y <= season; y++) if (dice(seed, 'retire', party, y)() < RETIRE_CHANCE) { since = y; term++; }
  }
  const last = CITY_SURNAMES[Math.floor(dice(seed, 'person', party, term)() * CITY_SURNAMES.length)];
  return { name: `${role.title} ${last}`, title: role.title, last, since, term };
}

/** The kind of party ('sponsor', 'community', 'media', 'city', 'club'). */
export const kindOf = (party) => (isClub(party) ? 'club' : PARTY_KINDS[party] || null);

/**
 * The fields Entry stamps on a message that involves a party (nothing for one that doesn't):
 * { _party, _partyW, _partyBig?, _partyMoment? }.
 */
export function partyTags(c) {
  if (!c || c._party) return null;
  const raw = c._raw || {};
  const party = raw.party || (c._gmTeamId ? `club:${c._gmTeamId}` : null) || (c._proposingTeamId ? `club:${c._proposingTeamId}` : null);
  if (!party) return null;
  const ask = raw.partyAsk || (c._proposingTeamId ? 'offer' : 'request');
  const out = { _party: party, _partyW: { ...(raw.partyW || PARTY_ASK[ask] || PARTY_ASK.request) } };
  if (raw.partyBig != null) out._partyBig = raw.partyBig;
  if (raw.partyMoment) out._partyMoment = { ...raw.partyMoment };
  return out;
}

/** How a message was answered: 'yes', 'no', 'ignored', or null (unanswered, or the staff's). */
function answerOf(c) {
  if (!c?.resolved || c._staffHandled || c._staffHandle) return null;   // (the staff's answer isn't the GM's, §122.180)
  if (c.choice === 'auto' || c.choice === 'skip' || c.choice === 'expired') return 'ignored';
  return c.choice === 'no' ? 'no' : 'yes';
}

/** Is the message a big moment, given its answer? */
export const isBig = (c, answer = answerOf(c)) => c?._partyBig === true || (!!answer && c?._partyBig === answer);

/** The record with a party: [{ atMs, answer, w, big, moment }], oldest first. */
export function recordOf(state, party, atMs = Infinity) {
  const out = [];
  for (const c of withHistory(state)) {
    if (c?._party !== party || !Number.isFinite(c.arrivedAtMs) || c.arrivedAtMs > atMs) continue;
    const answer = answerOf(c);
    if (!answer) continue;
    const w = Number(c._partyW?.[answer]) || 0;
    const moment = c._partyMoment?.[answer] || c._partyMoment?.any || null;
    out.push({ atMs: c.arrivedAtMs, answer, w, big: isBig(c, answer), moment, season: c._partySeason ?? c._season });
  }
  return out.sort((a, b) => a.atMs - b.atMs);
}

/** The standing with a party: { score, standing, moment }. */
export function standingOf(state, party, atMs) {
  let score = 0, moment = null;
  const rec = recordOf(state, party, atMs);
  const since = personOf(state, party)?.since ?? 0;   // r299 a new face in office: the record before counts less
  for (const e of rec) {
    const age = Math.max(0, (atMs - e.atMs) / DAY);
    const fade = e.big ? 1 : Math.max(0, 1 - age / (e.w < 0 ? MEMORY.slightDays : MEMORY.goodDays));
    score += e.w * fade * (Number.isFinite(e.season) && e.season < since ? MEMORY.newFace : 1);
  }
  const standing = score >= MEMORY.warm ? 'warm' : score <= MEMORY.sour ? 'sour' : score <= MEMORY.cool ? 'cool' : 'neutral';
  // the latest moment that fits the standing: a good one for a warm party, a slight for a cool one
  const sign = standing === 'warm' ? 1 : standing === 'cool' || standing === 'sour' ? -1 : 0;
  for (let i = rec.length - 1; i >= 0 && sign; i--) {
    const e = rec[i];
    const live = e.big || (atMs - e.atMs) / DAY < (e.w < 0 ? MEMORY.slightDays : MEMORY.goodDays);
    if (e.moment && live && Math.sign(e.w) === sign) { moment = e.moment; break; }
  }
  return { score: Math.round(score * 100) / 100, standing, moment };
}

/** What a message's `when` reads of a party. */
export function memoryOf(state, party, atMs) {
  const s = standingOf(state, party, atMs);
  return { standing: s.standing, recall: !!s.moment, partyKind: kindOf(party), moment: s.moment };
}

/** The parties with a record, for the memory messages: [party]. */
export function partiesWithRecord(state) {
  const seen = new Set();
  for (const c of withHistory(state)) if (c?._party) seen.add(c._party);
  return [...seen];
}
