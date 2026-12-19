/**
 * engine/MessageParts.js
 * r294 §122.177 (foundation step 6) — messages written in parts (the design: §122.176).
 *
 * A message in parts is a message definition whose text fields may be lists of versions, with named parts joined
 * in by `{@name}`:
 *
 *   { id: 'vb_parking_fair', from: 'city:visitors_bureau', sender: 'Visitors Bureau', tag: 'COMMUNITY', …,
 *     parts: {
 *       open:   ['Hope the homestand is treating you well.', { text: 'Us again.', when: { last: 'no' } }, …],
 *       ask:    [ … ], stakes: [ … ], close: [ … ],
 *     },
 *     subject: ['The fair needs a lot', 'Parking for the fair', …],
 *     body:    '{@open} {@ask} {@stakes} {@close}',
 *     yesLabel: ['Share the lot', …], noLabel: [ … ], yesMsg: [ … ], noMsg: [ … ], … }
 *
 * A version is a text, or { text, when } — `when` names the history with the sender it fits (CONDITIONS). Each send:
 *   - the versions that fit the history; if any of those names a condition, only those (the most fitting);
 *   - of them, one not yet used this round, drawn by the save's dice: shuffled rounds (the user's choice, §122.177):
 *     every fitting version is used once before any comes back, each piece in its own order each round, so the
 *     pieces don't fall into step and the whole message doesn't come round again; a new round never opens with the
 *     version that closed the last.
 * The result is an ordinary message definition (`_from`, `_parts` added), which goes on through _createInstance,
 * the tokens and Entry as any message does. A definition without parts or versions comes back as it was.
 *
 * `from`, whose history it is:
 *   'staff:manager' | 'staff:pitchingCoach' | 'staff:hittingCoach' | 'staff:benchCoach' | 'staff:scoutingDirector'
 *   | 'owner' | 'gm:<teamId>' — a person: the one in that job now, by id (Senders stamps `_senderId` on every message
 *   from them, so all their messages count, and someone new in the job starts afresh);
 *   any other key ('city:visitors_bureau', 'sponsor:…') — a party outside the club, by the key on its messages (`_from`).
 *
 * The history (historyWith) is read from the messages that came and how they were answered: the inbox and the
 * notes (§122.174). The memory step (§122.169) adds what came of them, behind the same function.
 * The versions used are remembered per save (state.partsUsed[id] = { n, [field]: { seen: [this round's], last },
 * season, sends: [this season's picks] }), recorded at Entry when a message reaches Messages; the sends keep the next
 * from reading alike an earlier one of the season (READ_ALIKE, r295 §122.178).
 *
 * PURE: no StateManager.
 */
import { staffTone } from './Say.js';   // r306 §122.200
import { dice, diceSeed } from './Dice.js';
import { withHistory } from './MessageHistory.js';
import { WAS_READERS } from './LastTime.js';   // r408 §122.306 a definition's `_was`: what came of the last one
import { memoryOf } from './Memory.js';   // r298 §122.185
import { gameDay, nextGameOf, phaseOf } from './GameDay.js';   // r356 §122.257
import { gmStyleOf } from './GMProfile.js';   // r423 §122.321

const DAY = 86_400_000;

/** The text fields that may be lists of versions (and may join parts in). */
export const TEXT_FIELDS = Object.freeze(['subject', 'preview', 'body', 'sender', 'yesLabel', 'noLabel', 'yesMsg', 'noMsg', '_expireMsg']);
/** The parts every new message has, each with at least MIN_VERSIONS versions (the user's choice). */
export const CORE_PARTS = Object.freeze(['open', 'ask', 'stakes', 'close']);
export const MIN_VERSIONS = 3;
export const NOTICE_PARTS = Object.freeze(['open', 'more']);   // r300 a notice's parts
// r401 §122.299 parts a message may have or not, said only when a version fits: `last`, how it went the last time
// (`againWent`), joined straight after the opening ('{@open}{@last}', its versions start with a space)
export const OPTIONAL_PARTS = Object.freeze(['last']);
/** What a version's `when` may name. */
export const CONDITIONS = Object.freeze({
  first:            'the first message from them (true), or not the first (false)',
  last:             "how the last one was answered: 'yes', 'no' or 'ignored' (left to its deadline)",
  mostly:           "'yes' or 'no': two of three answers or more, of at least two",
  timesAtLeast:     'messages from them before this one, at least',
  timesAtMost:      '…at most',
  seasonAtLeast:    'messages from them this season before this one, at least',
  seasonAtMost:     '…at most',
  daysSinceAtLeast: 'days since their last message, at least',
  daysSinceAtMost:  '…at most',
  // r366 §122.267 first contact: the GM has heard from this office before (any message from it, the person's or the
  // department's, one still on its way that lands first, or a Compose reply) — an introduction only when not
  met:              'the GM has heard from this office before (true), or not (false): an introduction only when not',
  // r368 §122.269 this same message before (not the sender's others): "the flash sale worked last time" only after one
  againAtLeast:     'this same message before this one, at least (from anyone)',
  againLast:        "how the last of this same message was answered: 'yes', 'no' or 'ignored'",
  againDaysAtMost:  'days since this same message last came, at most',
  againDaysAtLeast: 'days since this same message last came, at least (r383: "like last spring")',
  // r401 §122.299 how it turned out the last time (s.outcomeLog: a backfire, a good surprise, or nothing; known once its word arrived)
  againWent:        "how this same message turned out the last time: 'bad', 'good' or 'quiet' (or a list of them)",
  // r408 §122.306 what came of the last one, read from the game's records by its writer (LastTime.js; composeText's `was`)
  againWas:         "what came of this same message the last time, from the game's records: 'rained', 'dry', … (or a list of them)",
  // r418 §122.316 the place of the player the message is about, now (PlayerRole.roleOf): what sitting them costs
  role:             "the message's player's place now: 'starter', 'bench' (hitters), 'rotation', 'closer', 'pen', 'spare' (pitchers), 'injured' (or a list)",
  // r298 §122.185 memory: a message that names its party (`party`) reads the club's standing with it
  standing:         "the standing with the message's party: 'warm', 'neutral', 'cool' or 'sour' (or a list of them)",
  recall:           'a moment with the party fits the standing (true), so a version may call back to it ({party_moment})',
  partyKind:        "the party's kind: 'sponsor', 'community', 'media', 'city', 'club'",
  // r303 §122.195 one message, several situations: the way it came picks its angle (a name, or a list of them)
  angle:            "the message's angle, named by the situation it came from (`_angles`): 'owner', 'road', 'offday'…",
  // r306 §122.200 a staff sender's tone with the GM (Say.toneOf: 68 or more warm, 35 or less cool)
  tone:             "the sender's tone with the GM, for staff: 'warm', 'neutral' or 'cool' (or a list of them)",
  // r356 §122.257 the shape of the day (GameDay): the time of year, and our next game's stretch, travel, getaway day
  phase:            "the time of year: 'spring', 'season', 'postseason' or 'winter' (or a list of them)",
  stretch:          "our next game: 'single' (a one-off, every spring game), 'series' or 'round' (or a list)",
  travel:           "our next game: 'home', 'daytrip' (a spring road game) or 'road' (the season's, a hotel) (or a list)",
  // r357 §122.258 the club goes by bus, and flies the long legs (GameDay legIn / legOut)
  legIn:            "how we came to our next game's city, when it's a new one: 'bus' or 'flight' (null: no new city)",
  legOut:           "how we leave our next game's city after it, when we move on: 'bus' or 'flight' (null: we stay)",
  getaway:          'our next game is the last in a city before the next is somewhere else the next day (true/false)',
  // r423 §122.321 the GM's style, once settled (GMProfile.gmStyleOf): a version for a GM who talks to people, or keeps quiet
  gmStyle:          "the GM's style, once the club has seen enough of it: 'outgoing' or 'quiet' (null until then: no version holds)",
});

/**
 * r303 §122.195 Angles: one message for a situation that can come several ways (the duplicates merged, §122.194).
 * A definition's `_angles: { name: { …fields } }` are laid over it when the situation names that angle (the around
 * game's candidate, the city's, a pool's), before anything else: the sender, whose history it is, the effects, even
 * the parts. Versions may also name it (`when: { angle }`), so one list of versions can serve every angle.
 * withAngle(def, angle) → the definition as that angle reads it (`_angle` set; no `_angles`).
 */
/** r306 §122.200 the tone of a staff sender (`from` 'staff:<key>', or the groundskeeper's and ticket office's departments). */
const DEPT_STAFF = { 'dept:ticket_office': 'ticketOffice', 'dept:grounds': 'groundskeeper', 'dept:groundskeeper': 'groundskeeper', 'dept:travel': 'travel' };   // (r328 the Travel Coordinator)
export function toneOfFrom(state, from) {
  if (!from) return 'neutral';
  const who = String(from).startsWith('staff:') ? String(from).slice(6) : DEPT_STAFF[from];
  return who ? staffTone(state, who) : 'neutral';
}

export function withAngle(def, angle) {
  if (!def?._angles) return angle ? { ...def, _angle: angle } : def;
  const { _angles, ...rest } = def;
  const over = angle ? _angles[angle] : null;
  if (angle && !over) console.warn(`[MessageParts] '${def.id}' has no angle '${angle}'`);
  return { ...rest, ...(over || {}), ...(angle ? { _angle: angle } : {}) };
}
const STAFF = new Set(['manager', 'pitchingCoach', 'hittingCoach', 'benchCoach', 'scoutingDirector']);
const PART_REF = /\{@([a-zA-Z_][\w]*)\}/g;
const HAS_PART_REF = /\{@[a-zA-Z_]\w*\}/;   // (not global: .test keeps no place)

/** Is this a message written in parts (versions, parts or a `from`)? */
export function isParts(def) {
  return !!def && (!!def.parts || def.from != null || TEXT_FIELDS.some(f => Array.isArray(def[f])));
}

/** The person `from` names now (an id), or null for a party outside the club. */
export function personOf(state, from) {
  const f = String(from || '');
  const ut = state?.userTeam;
  if (f.startsWith('staff:')) { const role = f.slice(6); if (!STAFF.has(role)) return null; const c = ut?.coachingStaff?.[role]; return c && !c.vacant ? c.id || null : null; }
  if (f === 'owner') return ut?.ownerId || null;
  if (f.startsWith('gm:')) return (state?.leagueTeams || []).find(t => t.id === f.slice(3))?.gm?.id || null;
  return null;
}

const _answer = (c) => {
  if (!c.resolved) return null;
  if (c._staffHandled) return c.autoChoice === 'no' ? 'no' : 'yes';   // r296 the club's answer, given by the staff (not ignoring)
  if (c.choice === 'auto' || c.choice === 'skip' || c.choice === 'expired') return 'ignored';
  if (c.choice === 'no') return 'no';
  return 'yes';   // yes, or a choice made
};

/** The club's history with `from` at `atMs`: what came from them, and how it was answered. */
export function historyWith(state, from, atMs) {
  const id = personOf(state, from);
  const season = state?.seasonNum || 1;
  const theirs = withHistory(state)
    // (a person's: by who sent it, so someone new in the job starts afresh even where the old one's messages carry
    //  the same `from`, r312 §122.206; a message with no sender id goes by its `from`)
    .filter(c => (id ? (c._senderId ? c._senderId === id : c._from === from) : c._from === from) && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs <= atMs)
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const answers = theirs.map(_answer).filter(Boolean);
  const yes = answers.filter(a => a === 'yes').length, no = answers.filter(a => a === 'no').length;
  const last = theirs[theirs.length - 1] || null;
  return {
    times: theirs.length,
    season: theirs.filter(c => (c._season ?? season) === season).length,
    last: last ? _answer(last) : null,
    yes, no, ignored: answers.filter(a => a === 'ignored').length,
    mostly: yes + no >= 2 ? (yes * 3 >= (yes + no) * 2 ? 'yes' : no * 3 >= (yes + no) * 2 ? 'no' : null) : null,
    daysSince: last ? (atMs - last.arrivedAtMs) / DAY : null,
  };
}

/** r368 §122.269 this same message's history at `atMs` (by its id): { times, last, daysSince }. */
export function sameBefore(state, id, atMs) {
  const mine = withHistory(state).filter(c => (c._partsId || c.cardId) === id && Number.isFinite(c.arrivedAtMs) && c.arrivedAtMs < atMs)
    .sort((a, b) => a.arrivedAtMs - b.arrivedAtMs);
  const last = mine[mine.length - 1] || null;
  const o = state?.outcomeLog?.[id];   // (r401 §122.299 how it went, once the word of it came)
  return { times: mine.length, last: last ? _answer(last) : null, daysSince: last ? (atMs - last.arrivedAtMs) / DAY : null,
           went: o && Number.isFinite(o.atMs) && o.atMs <= atMs ? o.went : null };
}

/** Does `when` hold for history `h`? An unknown condition throws (partsProblems finds it first). */
export function holds(when, h) {
  for (const [k, v] of Object.entries(when || {})) {
    switch (k) {
      case 'first': if ((h.times === 0) !== !!v) return false; break;
      case 'last': if (h.last !== v) return false; break;
      case 'mostly': if (h.mostly !== v) return false; break;
      case 'timesAtLeast': if (h.times < v) return false; break;
      case 'timesAtMost': if (h.times > v) return false; break;
      case 'seasonAtLeast': if (h.season < v) return false; break;
      case 'seasonAtMost': if (h.season > v) return false; break;
      case 'standing': if (!(Array.isArray(v) ? v : [v]).includes(h.standing)) return false; break;
      case 'recall': if (!!h.recall !== !!v) return false; break;
      case 'partyKind': if (h.partyKind !== v) return false; break;
      case 'angle': if (!(Array.isArray(v) ? v : [v]).includes(h.angle ?? null)) return false; break;
      case 'tone': if (!(Array.isArray(v) ? v : [v]).includes(h.tone || 'neutral')) return false; break;
      case 'phase': if (!(Array.isArray(v) ? v : [v]).includes(h.phase || 'winter')) return false; break;
      case 'stretch': if (!(Array.isArray(v) ? v : [v]).includes(h.day?.stretch ?? null)) return false; break;
      case 'travel': if (!(Array.isArray(v) ? v : [v]).includes(h.day?.travel ?? null)) return false; break;
      case 'getaway': if (!!h.day?.getaway !== !!v) return false; break;
      case 'legIn': if (!(Array.isArray(v) ? v : [v]).includes(h.day?.legIn?.by ?? null)) return false; break;
      case 'legOut': if (!(Array.isArray(v) ? v : [v]).includes(h.day?.legOut?.by ?? null)) return false; break;
      case 'daysSinceAtLeast': if (h.daysSince != null && h.daysSince < v) return false; break;
      case 'daysSinceAtMost': if (h.daysSince == null || h.daysSince > v) return false; break;
      case 'met': if (!!h.met !== !!v) return false; break;
      case 'againAtLeast': if ((h.again?.times || 0) < v) return false; break;
      case 'againLast': if ((h.again?.last ?? null) !== v) return false; break;
      case 'againDaysAtMost': if (h.again?.daysSince == null || h.again.daysSince > v) return false; break;
      case 'againDaysAtLeast': if (h.again?.daysSince == null || h.again.daysSince < v) return false; break;
      case 'againWent': if (!(Array.isArray(v) ? v : [v]).includes(h.again?.went ?? null)) return false; break;
      case 'againWas': if (!(Array.isArray(v) ? v : [v]).includes(h.again?.was ?? null)) return false; break;
      // (r418 no player known yet — the first putting-together, before the players are picked — and any version holds)
      case 'role': if (h.role != null && !(Array.isArray(v) ? v : [v]).includes(h.role)) return false; break;
      case 'gmStyle': if (!(Array.isArray(v) ? v : [v]).includes(h.gmStyle ?? null)) return false; break;
      default: throw new Error(`MessageParts: unknown condition '${k}'`);
    }
  }
  return true;
}

/**
 * r366 §122.267 the office a message comes from: one key for a person and their department (the scouting director and
 * Scouting are one office), and for a message with no `from` (written in code), its sender. An other club's GM: club:<id>.
 */
const OFFICE_ALIAS = Object.freeze({ 'staff:scoutingDirector': 'scouting', 'dept:scouting': 'scouting' });
const SENDER_OFFICES = Object.freeze([
  [/Scouting/i, 'scouting'], [/Trainer|training room/i, 'trainers'], [/Physician/i, 'physician'], [/\(Manager\)|^Manager\b/, 'manager'],
  [/Pitching Coach/i, 'pitchingCoach'], [/Hitting Coach/i, 'hittingCoach'], [/Bench Coach/i, 'benchCoach'], [/\bOwner\b/, 'owner'],
  [/Ticket Office/i, 'ticket_office'], [/Finance/i, 'finance'], [/Equipment/i, 'equipment'], [/Grounds/i, 'grounds'], [/Travel/i, 'travel'],
]);
export function officeOf(c) {
  const f = c?._from ?? c?.from;
  if (typeof f === 'string' && f && f !== 'party:other_gms') {
    if (f.startsWith('gm:')) return `club:${f.slice(3)}`;
    return OFFICE_ALIAS[f] || f.replace(/^(staff|dept):/, '');
  }
  if (c?._gmTeamId) return `club:${c._gmTeamId}`;
  const s = String(c?.sender || '');
  for (const [re, o] of SENDER_OFFICES) if (re.test(s)) return o;
  return null;
}
/** Has the GM heard from this office before `atMs`: a message in Messages (or on its way, landing first), or a reply? */
export function metBefore(state, office, atMs) {
  if (!office || !state) return false;
  const when = (c) => c.arrivedAtMs ?? c.deliverAtMs ?? c.deliveredAtMs ?? null;
  for (const c of [...withHistory(state), ...(state.scheduledCards || [])]) {
    const t = when(c);
    if (Number.isFinite(t) && t < atMs && officeOf(c) === office) return true;
  }
  return (state.composeLog || []).some(x => x.atMs < atMs && (x.channelId === office || OFFICE_ALIAS[`staff:${x.channelId}`] === office));
}

const _versions = (x) => (Array.isArray(x) ? x : [x]).map(v => (typeof v === 'string' ? { text: v } : v));

/**
 * Pick one of `list` (versions) for this history: the most fitting; of them, one not used this round, by the dice.
 * → { text, i, fresh } (fresh: it opens a new round), or null when none fits.
 */
function _pick(list, h, used, rand, relax = false) {
  const vs = _versions(list).map((v, i) => ({ ...v, i }));
  const fit = vs.filter(v => holds(v.when, h));
  if (!fit.length) return null;
  const named = fit.filter(v => v.when && Object.keys(v.when).length);
  const pool = named.length ? named : fit;
  const seen = new Set(relax ? [] : used?.seen || []);   // (relaxed: any but the last, to keep from reading alike)
  let fresh = false, open = relax ? (pool.length > 1 ? pool.filter(v => v.i !== used?.last) : pool) : pool.filter(v => !seen.has(v.i));
  if (!open.length) {   // the round is done: a new one, not opening with the version that closed the last
    fresh = true;
    open = pool.length > 1 ? pool.filter(v => v.i !== used?.last) : pool;
  }
  const v = open[Math.floor(rand() * open.length)];
  return { text: v.text, i: v.i, fresh: fresh && !relax };
}

/** r295 §122.178 reading alike: the three-word runs of a text, and the share two texts have in common (0–1). */
export const READ_ALIKE = 0.6;
export function wordRuns(text) {
  const w = String(text || '').toLowerCase().replace(/[^a-z0-9$' ]+/g, ' ').split(/\s+/).filter(Boolean);
  const out = new Set();
  for (let i = 0; i + 2 < w.length; i++) out.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`);
  return out;
}
export function alike(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  const [x, y] = a.size < b.size ? [a, b] : [b, a];
  for (const r of x) if (y.has(r)) n++;
  return n / (a.size + b.size - n);
}
/**
 * r325 §122.225 the user's rule (Dec 3): a roster message (the roster clock's: injuries, open spots, roster need, the
 * manager's fills, rest asks, the coaches' callbacks) may repeat across seasons, and within one when the two are a few
 * weeks apart. What matters is that two close together don't read alike. So these sets are kept apart from the sends of
 * the last `days` only. Other messages are kept apart from every send of the season, as before.
 */
export const SPACED = Object.freeze({ days: 21, sets: Object.freeze(['injury_act1', 'open_spots', 'roster_need', 'manager_fill', 'rest_ask', 'cb_work']) });
/** Is this set of versions (a message's id or a code-written message's `_partsId`) a roster message's, judged by spacing? */
export const isSpaced = (id) => SPACED.sets.some(s => id === s || String(id || '').startsWith(`${s}:`));

/** How many draws compose tries for one that doesn't read alike an earlier send of the season. */
const TRIES = 12;
/** The sends of a season kept for that (a message in parts comes a few times a season). */
const SENDS_KEPT = 40;

/** The subject and body a set of picks gives (before the tokens): what reading alike is judged on. */
function _words(def, picks) {
  const parts = {};
  for (const [name, list] of Object.entries(def.parts || {})) { const v = _versions(list)[picks[`@${name}`]]; if (v) parts[name] = v.text; }
  const field = (f) => { const t = Array.isArray(def[f]) ? _versions(def[f])[picks[f]]?.text : def[f]; return String(t || '').replace(PART_REF, (_, k) => parts[k] ?? ''); };
  return `${field('subject')} ${field('body')}`;
}

/**
 * compose(def, state, atMs) → an ordinary message definition, or null (warned) when it can't be put together
 * (no version fits a part, or a part it joins in isn't there). A definition not in parts comes back as it is.
 * r295 §122.178 the per-save memory keeps two from reading alike (§122.169): of up to TRIES draws (each by the round
 * rules), the first that reads alike no earlier send of the season (READ_ALIKE). If none can (late in a round every
 * piece may have one version left), one piece may take a version used earlier in its round (never its last) — the
 * piece that keeps them apart; failing that, the least alike.
 */
export function compose(def, state, atMs, angle = null, { role = null } = {}) {
  def = withAngle(def, angle);   // r303 §122.195 the situation's angle first: it may change whose history it is
  if (!isParts(def)) return def;
  const h = def.from != null ? historyWith(state, def.from, atMs) : historyWith(state, `msg:${def.id}`, atMs);
  if (def.party) Object.assign(h, memoryOf(state, def.party, atMs));   // r298 §122.185 the party's standing
  h.angle = def._angle ?? null;
  h.tone = toneOfFrom(state, def.from);   // r306 §122.200
  h.phase = phaseOf(state);   // r356 §122.257 the time of year, and the shape of our next game's day
  h.day = gameDay(state, nextGameOf(state, atMs));
  h.met = metBefore(state, officeOf(def), atMs);   // r366 §122.267
  h.gmStyle = gmStyleOf(state);   // r423 §122.321
  h.again = { ...sameBefore(state, def.id, atMs), was: def.was ?? (def._was ? WAS_READERS[def._was]?.(state, atMs) ?? null : null) };
  h.role = role;   // (r418 §122.316 the message's player's place, when the caller knows the player)   // r368 §122.269 (r408 §122.306 `was`: what came of it)
  const memo = state?.partsUsed?.[def.id] || {};
  const n = memo.n || 0;
  const season = state?.seasonNum || 1;
  // (r325 a send is { p: picks, at }; older saves kept the picks alone, with no time: counted as recent)
  const cutoff = isSpaced(def.id) && Number.isFinite(atMs) ? atMs - SPACED.days * DAY : -Infinity;
  // (r325 and the sends already scheduled, not yet arrived: a batch, such as the winter's camp call with a card for each
  // open spot, is written in one pass before any of it reaches Messages, and read near-word-for-word alike)
  const queued = (state?.scheduledCards || []).filter(c => c?._parts && (c._partsId || c.cardId) === def.id).map(c => ({ p: c._parts, at: null }));
  const before = [...(memo.season === season ? memo.sends || [] : []).map(e => (e && e.p ? e : { p: e, at: null })), ...queued]
    .filter(e => e.at == null || e.at >= cutoff).map(e => wordRuns(_words(def, e.p)));
  const draw = (k, relax = null) => {
    const picks = {}, fresh = [];
    const choose = (field, list) => {
      const v = _pick(list, h, memo[field], dice(diceSeed(state), 'parts', def.id, field, n, ...(k ? [k] : []), ...(relax ? ['relax'] : [])), field === relax);
      if (!v && OPTIONAL_PARTS.includes(field.slice(1))) return '';   // (r401 an optional part: nothing fits, nothing said)
      if (!v) throw new Error(`no version of '${field}' fits`);
      picks[field] = v.i;
      if (v.fresh) fresh.push(field);
      return v.text;
    };
    const parts = {};
    for (const [name, list] of Object.entries(def.parts || {})) parts[name] = choose(`@${name}`, list);
    // r324 §122.224 a version that recalls the party's moment ({party_moment}) is chosen when there is one (h.recall), so
    // its words come from the same memory here. Before, only around the game passed them in, and a pool message (fr3)
    // that drew that version went out unfilled and was dropped.
    const join = (text, field) => String(text).replace(PART_REF, (_, name) => {
      if (!(name in parts) && OPTIONAL_PARTS.includes(name)) return '';   // (r401 an angle with its own parts and no such line)
      if (!(name in parts)) throw new Error(`'${field}' joins in {@${name}}, which isn't a part`);
      return parts[name];
    }).replace(/\{party_moment\}/g, (m) => h.moment || m);
    const out = { ...def };
    delete out.parts; delete out.from;
    for (const f of TEXT_FIELDS) {
      if (def[f] == null) continue;
      const text = Array.isArray(def[f]) ? choose(f, def[f]) : def[f];
      out[f] = join(text, f);
    }
    out._from = def.from != null ? def.from : null;
    out._parts = picks;
    if (fresh.length) out._partsRound = fresh;   // (the fields a new round opens on)
    if (relax) out._partsRelaxed = relax;        // (the piece bent to keep it from reading alike)
    const mine = wordRuns(_words(def, picks));
    return { out, score: before.reduce((m, r) => Math.max(m, alike(mine, r)), 0) };
  };
  try {
    let best = null;
    for (let k = 0; k < TRIES; k++) {
      const d = draw(k);
      if (!best || d.score < best.score) best = d;
      if (d.score < READ_ALIKE) return d.out;
    }
    // Every draw by the rounds reads alike an earlier send (late in a round, each piece has one version left):
    // one piece may take a version used earlier in its round (never its last), the one that keeps them apart.
    const fields = [...Object.keys(def.parts || {}).map(k => `@${k}`), ...TEXT_FIELDS.filter(f => Array.isArray(def[f]))];
    for (const f of fields) for (let k = 0; k < TRIES; k++) {
      const d = draw(k, f);
      if (d.score < best.score) best = d;
      if (d.score < READ_ALIKE) return d.out;
    }
    return best.out;
  } catch (e) {
    console.warn(`[MessageParts] '${def.id}' not put together: ${e.message}`);
    return null;
  }
}

/** Remember the versions a message used (inside a mutate; at Entry, when it reaches Messages). */
export function recordUse(draft, card) {
  const key = card?._partsId || card?.cardId;   // r317 §122.212 a code-written message's own set of versions
  if (!card?._parts || !key) return;
  const all = (draft.partsUsed ||= {});
  const m = (all[key] ||= { n: 0 });
  const fresh = new Set(card._partsRound || []);
  for (const [field, i] of Object.entries(card._parts)) {
    const f = (m[field] ||= { seen: [], last: null });
    f.seen = fresh.has(field) ? [i] : [...f.seen, i];
    f.last = i;
  }
  // r295 §122.178 this season's sends (their picks), so the next doesn't read alike any of them
  const season = draft.seasonNum || 1;
  if (m.season !== season) { m.season = season; m.sends = []; }
  const at = Number.isFinite(card.arrivedAtMs) ? card.arrivedAtMs : Number.isFinite(card.deliverAtMs) ? card.deliverAtMs : null;
  m.sends = [...m.sends, { p: card._parts, at }].slice(-SENDS_KEPT);   // r325 with its time (SPACED)
  m.n++;
}

/**
 * What's wrong with a message in parts (a list; empty when it's right): a field or part with no versions, a version
 * without text, an unknown condition, a {@part} that isn't one, a core part with fewer than MIN_VERSIONS versions,
 * or a `from` that names no one.
 */
export function partsProblems(def) {
  // r303 §122.195 a message with angles: each angle as it reads, and the message as it reads with none
  if (def?._angles) {
    const out = [];
    for (const a of [null, ...Object.keys(def._angles)]) {
      const read = withAngle(def, a);
      for (const p of partsProblems(read)) out.push(a ? `${p} (angle '${a}')` : p);
      // every part an angle's versions name must have at least one version that fits the angle
      for (const [name, list] of Object.entries(read.parts || {})) {
        const fits = _versions(list).filter(v => v.when?.angle == null || (Array.isArray(v.when.angle) ? v.when.angle : [v.when.angle]).includes(a));
        if (!fits.length) out.push(`${def.id}.parts.${name}: no version for angle '${a ?? 'none'}'`);
        // (an angle's own versions take over the part: so it needs as many as any part)
        const own = a ? _versions(list).filter(v => v.when?.angle != null && (Array.isArray(v.when.angle) ? v.when.angle : [v.when.angle]).includes(a)).length : 0;
        if (own && own < MIN_VERSIONS) out.push(`${def.id}.parts.${name}: ${own} version${own === 1 ? '' : 's'} for angle '${a}' (at least ${MIN_VERSIONS})`);
      }
    }
    return [...new Set(out)];
  }
  const out = [];
  const id = def?.id || '?';
  const parts = def?.parts || {};
  const checkList = (where, list) => {
    const vs = Array.isArray(list) ? list : [list];
    if (!vs.length) out.push(`${id}.${where}: no versions`);
    vs.forEach((v, i) => {
      const t = typeof v === 'string' ? v : v?.text;
      if (typeof t !== 'string' || !t.trim()) out.push(`${id}.${where}[${i}]: no text`);
      for (const k of Object.keys((typeof v === 'object' && v?.when) || {})) if (!(k in CONDITIONS)) out.push(`${id}.${where}[${i}]: unknown condition '${k}'`);
      for (const [, name] of String(t || '').matchAll(PART_REF)) if (!(name in parts) && !OPTIONAL_PARTS.includes(name)) out.push(`${id}.${where}[${i}]: {@${name}} isn't a part`);
    });
  };
  for (const [name, list] of Object.entries(parts)) {
    checkList(`parts.${name}`, list);
    if (_versions(list).some(v => HAS_PART_REF.test(v?.text || ''))) out.push(`${id}.parts.${name}: a part can't join in another`);
  }
  for (const f of TEXT_FIELDS) if (def?.[f] != null) checkList(f, def[f]);
  // r300 §122.189 a notice (no decision: Understood) has its own two: what happened, and what follows
  for (const name of (def?._toastOnly || def?._result ? NOTICE_PARTS : CORE_PARTS)) {   // (r329 a result too: what happened, what follows; its choices are its labels)
    const n = Array.isArray(parts[name]) ? parts[name].length : parts[name] != null ? 1 : 0;
    if (n < MIN_VERSIONS) out.push(`${id}.parts.${name}: ${n} version${n === 1 ? '' : 's'} (at least ${MIN_VERSIONS})`);
  }
  const f = def?.from;
  if (f == null) out.push(`${id}: no \`from\` (whose history it is)`);
  else if (typeof f !== 'string' || !f.trim()) out.push(`${id}: \`from\` isn't a key`);
  else if (f.startsWith('staff:') && !STAFF.has(f.slice(6))) out.push(`${id}: \`from\` names no staff job ('${f}')`);
  return out;
}

/**
 * r317 §122.212 a message the engine writes in code, put together the way a data message in parts is: its versions
 * (strings, or Say's { text, tone } — a tone version is `when: { tone }` here) go through compose, so the per-save
 * memory keeps a send from reading alike an earlier one of the season, and rounds don't repeat a version until the
 * others have had their turn. The facts are already in the versions' text. A part's list must keep its length and
 * order from send to send (the memory counts versions by place); a sentence that comes and goes belongs in `body`'s
 * own text, outside the parts.
 *   composeText(state, atMs, { id, from, parts, subject, preview, body }) → the card's fields
 *     ({ subject, preview, body, _parts, _partsId, _partsRound?, _partsRelaxed?, _from }), or null when it can't be
 *     put together. `id` names the set of versions (the memory's key: `_partsId`); a message with more than one set
 *     (the rest ask from the physician or a coach) gives each its own, e.g. 'rest_ask:physician'.
 */
const _toneV = (list) => Array.isArray(list) ? list.map(v => (v && typeof v === 'object' && v.tone) ? { text: v.text, when: { tone: v.tone } } : v) : list;
export function composeText(state, atMs, { id, from, parts, subject, preview, body, was = null }) {
  const def = { id, from, body, ...(was != null ? { was } : {}), parts: Object.fromEntries(Object.entries(parts || {}).map(([k, l]) => [k, _toneV(l)])),
    ...(subject != null ? { subject: _toneV(subject) } : {}), ...(preview != null ? { preview: _toneV(preview) } : {}) };
  const out = compose(def, state, atMs);
  if (!out) return null;
  return { subject: out.subject, preview: out.preview, body: out.body, _parts: out._parts, _from: out._from, _partsId: id,
    ...(out._partsRound ? { _partsRound: out._partsRound } : {}), ...(out._partsRelaxed ? { _partsRelaxed: out._partsRelaxed } : {}) };
}
