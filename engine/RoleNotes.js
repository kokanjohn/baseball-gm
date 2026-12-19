/**
 * engine/RoleNotes.js
 * r418 §122.316 A message that would take a player out of games (a rest, an illness, a benching: `rest_active_hitter`,
 * `bench_active_hitter`, `bench_active_pitcher`, `personal_leave`) says what that costs given the player's place now: nothing more for a
 * starter (the message already says it), the bench's loss for a hitter who isn't starting ("I see they aren't in the
 * lineup right now, but this would keep them off the bench too"), a start, the ninth inning or an arm for a pitcher.
 *
 * The line goes where the message's words put `{role_note}` (after the ask). It is written when the message is made,
 * and again when it's read (`liveBody`), so a lineup the GM changed in between is the one it talks about.
 *
 *   roleNoteSpec(def)            → { token, kind } for a message whose answer takes its player out (a rest, an
 *                                  illness, a benching, a leave), else null
 *   roleNote(role, name, seed)   → ' …' (a line, with its leading space) or '' (a starter: nothing to add)
 *   liveBody(card, state)        → the message's body with its line for the player's place now
 *
 * PURE: no StateManager.
 */
import { roleOf } from './PlayerRole.js';

const SPECS = Object.freeze({
  rest_active_hitter:   { token: 'active_hitter', kind: 'out' },
  bench_active_hitter:  { token: 'active_hitter', kind: 'out' },
  bench_active_pitcher: { token: 'active_pitcher', kind: 'out' },
  personal_leave:       { token: null, kind: 'out' },   // (the player the message names first: a leave names its own)
});

/** → { token, kind } (token null: the player the message names first, `principalToken`), or null. */
export function roleNoteSpec(def) {
  return SPECS[def?.onYes] || SPECS[def?.onNo] || null;
}

/** The player a message is about: `_rolePlayer`, else the first player token its words name that the map filled. */
export function principalToken(def, tokenPlayers) {
  if (def?._rolePlayer) return def._rolePlayer;
  const src = JSON.stringify([def?.parts, def?.subject, def?.body]);
  let best = null, at = Infinity;
  for (const tok of Object.keys(tokenPlayers || {})) {
    const i = src.search(new RegExp(`\\{${tok}_(name|who|desc|pos)`));
    if (tokenPlayers[tok] && i >= 0 && i < at) { at = i; best = tok; }
  }
  return best;
}

const NOTES = Object.freeze({
  bench: (X) => [
    `${X} isn't in the lineup right now, but this would keep them off the bench too: no pinch-hitting, no late defense.`,
    `${X} isn't starting as things stand, so the lineup stays as it is; we'd just be a bat short on the bench.`,
    `With ${X} on the bench right now, the lineup doesn't change. We'd only lose them as a bat off the bench.`,
  ],
  rotation: (X) => [
    `${X} is in the rotation, so if their turn comes up while they're out, the start goes to someone else.`,
    `If ${X}'s turn in the rotation comes up in that time, someone else takes the ball.`,
    `That would cost a start if ${X}'s turn comes up while they're out.`,
  ],
  closer: (X) => [
    `${X} is our closer: the ninth inning would go to someone else while they're out.`,
    `That's our closer. Someone else would get the ninth while ${X} is out.`,
    `With ${X} closing for us, the ninth would go to someone else in that time.`,
  ],
  pen: (X) => [
    `That's one arm fewer in the bullpen while ${X} is out.`,
    `We'd be an arm short in the bullpen while ${X} is out.`,
    `The bullpen would go without ${X} in that time, one arm fewer.`,
  ],
  spare: (X) => [
    `${X} is on the pitcher bench, so it costs us little: one arm fewer in reserve.`,
    `With ${X} on the pitcher bench, it's a small cost: an arm fewer in reserve.`,
    `${X} is a spare arm right now, so we'd hardly miss them.`,
  ],
  injured: (X) => [
    `${X} is already on the injured list, so this changes nothing for now.`,
    `As it stands ${X} is hurt anyway, so it costs us nothing more for now.`,
    `${X} is on the injured list right now; nothing more is lost for now.`,
  ],
});

function _hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** The line for a player's place (with its leading space), or '' when there's nothing to add (a starter, unknown). */
export function roleNote(role, name, seed = '') {
  const vs = NOTES[role]?.(name);
  return vs ? ` ${vs[_hash(`${seed}|${role}`) % vs.length]}` : '';
}

/**
 * The body with its line for the player's place now. The message keeps `_roleNote` = { playerId, role, text, at }:
 * the place it was written for, the line, and where it sits in the body.
 */
export function liveBody(card, state) {
  const n = card?._roleNote, body = card?.body || '';
  if (!n || card.resolved || !state) return body;
  const role = roleOf(state, n.playerId);
  if (!role || role === n.role) return body;
  if (body.slice(n.at, n.at + (n.text || '').length) !== (n.text || '')) return body;   // (the body was changed since)
  const name = state.players?.[n.playerId]?.name || 'they';
  return body.slice(0, n.at) + roleNote(role, name, `${card.cardId}|${n.playerId}`) + body.slice(n.at + (n.text || '').length);
}
