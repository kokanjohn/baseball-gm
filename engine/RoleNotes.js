/**
 * engine/RoleNotes.js
 * r418 §122.316 A message that would take a player out of games (a rest, an illness, a benching, a leave:
 * `rest_active_hitter`, `bench_active_hitter`, `bench_active_pitcher`, `personal_leave`) says what that costs, given
 * the player's situation now:
 *   a starter          r419 how they've been hitting: a hot bat we'd lose, or a cold one, a good time for it
 *                      (nothing, when neither)
 *   a bench bat        the bench's loss, not the lineup's ("we'd just be a bat short on the bench")
 *   the rotation       r419 whether their next start falls in the time they'd be out, and when it is ("Eastman is
 *                      due to start tomorrow, so this costs that start" / "isn't due until June 12, so no start is lost")
 *   the closer, a reliever, the pitcher bench    the ninth, an arm, an arm in reserve
 *   r419 already out   resting, training, on leave, sick, suspended: for how many more games, so this mostly overlaps
 *   injured            this changes nothing for now
 *
 * The line goes where the message's words put `{role_note}` (after the ask). It is written when the message is made,
 * and again when it's read (`liveBody`), so the lineup, the rotation and the player's form are the ones of now.
 *
 *   roleNoteSpec(def)                      → { token, kind, games } for a message whose answer takes its player out
 *   gamesOut(def, actionGames)             → how many games the answer would take
 *   situationOf(state, pid, games, atMs)   → { key, vars } (the line's situation; the key changes when the line would)
 *   roleNote(situation | role, name, seed) → ' …' (a line, with its leading space) or ''
 *   liveBody(card, state, atMs)            → the message's body with its line for the player's situation now
 *
 * PURE: no StateManager.
 */
import { roleOf } from './PlayerRole.js';
import { weatherContext } from './WeatherClimate.js';
import { dayWord } from './ComposeFacts.js';

const SPECS = Object.freeze({
  rest_active_hitter:   { token: 'active_hitter', kind: 'out', games: 1 },
  bench_active_hitter:  { token: 'active_hitter', kind: 'out', games: 2 },
  bench_active_pitcher: { token: 'active_pitcher', kind: 'out', games: 2 },
  personal_leave:       { token: null, kind: 'out', games: 3 },   // (the player the message names first: a leave names its own)
});

/** → { token, kind, games } (token null: the player the message names first, `principalToken`), or null. */
export function roleNoteSpec(def) {
  return SPECS[def?.onYes] || SPECS[def?.onNo] || null;
}

/** r419 the games the answer would take, as CardActions takes them (the card's count, its rest games, the leave's). */
export function gamesOut(def, actionGames = null) {
  const s = roleNoteSpec(def);
  if (!s) return 0;
  if (def.onYes === 'personal_leave' || def.onNo === 'personal_leave') return def._leaveGamesYes || def.leaveGames || s.games;
  return actionGames || def._restGames || s.games;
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

export const FORM = Object.freeze({ games: 10, minAb: 25, hot: 0.32, cold: 0.18 });
const AWAY_WHY = Object.freeze({ rest: 'resting', training: 'away for training', leave: 'on leave', illness: 'out sick',
  suspended: 'suspended', benched: 'benched', conditioning: 'away for conditioning' });

/** A hitter's last FORM.games games: { h, ab } (null with too few at-bats to say). */
function _form(p) {
  const log = (p?._impGameLog || []).slice(-FORM.games);
  const ab = log.reduce((n, e) => n + (e.stats?.ab || 0), 0), h = log.reduce((n, e) => n + (e.stats?.h || 0), 0);
  return ab >= FORM.minAb ? { h, ab } : null;
}

/** Our games still to play from `atMs`, in order. */
function _ahead(state, atMs) {
  return (state.schedule || []).filter(g => !g._committed && !g.played && g.status !== 'postponed' && Number.isFinite(g.gameTime) && g.gameTime > atMs - 3 * 3_600_000)
    .sort((a, b) => a.gameTime - b.gameTime);
}

/**
 * r419 the player's situation for the line: { key, vars }. `key` names the line and what it says (a changed situation
 * reads as a changed key), `vars` fills it.
 */
export function situationOf(state, pid, games, atMs) {
  const p = state.players?.[pid];
  const role = roleOf(state, pid);
  if (!p || !role) return { key: 'none', vars: {} };
  if (role === 'injured') return { key: 'injured', vars: {} };
  const un = p.unavailable;
  const left = !un ? 0 : un.gamesLeft > 0 ? un.gamesLeft
    : Number.isFinite(un.untilMs) && un.untilMs > atMs ? Math.max(1, Math.ceil((un.untilMs - atMs) / 86_400_000)) : 0;
  if (un && left > 0) return { key: `away:${un.reason}:${left}`, vars: { why: AWAY_WHY[un.reason] || 'out already', left } };
  if (role === 'starter') {
    const f = _form(p);
    if (f && f.h / f.ab >= FORM.hot) return { key: `hot:${f.h}/${f.ab}`, vars: f };
    if (f && f.h / f.ab <= FORM.cold) return { key: `cold:${f.h}/${f.ab}`, vars: f };
    return { key: 'starter', vars: {} };
  }
  if (role === 'rotation') {
    const order = state.userTeam?.rotation?.order || [], n = order.length, idx = order.indexOf(pid);
    const ahead = _ahead(state, atMs);
    const k = idx >= 0 && n ? (idx - (state.userTeam.rotation.currentIndex || 0) + n) % n : -1;
    const g = k >= 0 ? ahead[k] : null;
    let when = null;
    if (g) { try { const ctx = weatherContext(state); when = dayWord(g.gameTime, atMs, ctx.tzMin, ctx.cal); } catch { /* (no calendar) */ } }
    if (!when) return { key: 'rotation', vars: {} };
    return { key: `${k < games ? 'startLost' : 'startSafe'}:${when}`, vars: { when } };
  }
  return { key: role, vars: {} };
}

const more = (n) => `${n} more ${n === 1 ? 'game' : 'games'}`;
const NOTES = Object.freeze({
  bench: (X) => [
    `${X} isn't in the lineup right now, but this would keep them off the bench too: no pinch-hitting, no late defense.`,
    `${X} isn't starting as things stand, so the lineup stays as it is; we'd just be a bat short on the bench.`,
    `With ${X} on the bench right now, the lineup doesn't change. We'd only lose them as a bat off the bench.`,
  ],
  hot: (X, v) => [
    `That's a hot bat we'd lose: ${X} is ${v.h} for their last ${v.ab}.`,
    `${X} has been hitting, ${v.h} for ${v.ab} lately, so it's not nothing.`,
    `It would cost us ${X} while they're going good: ${v.h} for their last ${v.ab}.`,
  ],
  cold: (X, v) => [
    `${X} has been cold, ${v.h} for their last ${v.ab}, so it's not a bad time for it.`,
    `With ${X} at ${v.h} for ${v.ab} lately, a little time off may not hurt.`,
    `${X} is ${v.h} for their last ${v.ab}; the timing is about as good as it gets.`,
  ],
  startLost: (X, v) => [
    `${X} is due to start ${v.when}, so this costs that start.`,
    `That would cost ${X}'s start ${v.when}.`,
    `${X}'s turn comes ${v.when}, so someone else would take the ball.`,
  ],
  startSafe: (X, v) => [
    `${X} isn't due to start until ${v.when}, so it wouldn't cost a start.`,
    `${X}'s next turn is ${v.when}, after this, so no start is lost.`,
    `The timing works: ${X} isn't due to start until ${v.when}.`,
  ],
  away: (X, v) => [
    `${X} is already ${v.why}, ${more(v.left)}, so this mostly overlaps.`,
    `As it is, ${X} is ${v.why} for ${more(v.left)}; this adds little to that.`,
    `${X} is ${v.why} already, with ${more(v.left)} to go, so the cost is small.`,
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

/**
 * The line (with its leading space), or '' when there's nothing to add (a starter in neither form, unknown).
 * `sit` is a situation ({ key, vars }) or a bare role ('bench', 'closer'…).
 */
export function roleNote(sit, name, seed = '') {
  const s = typeof sit === 'string' ? { key: sit, vars: {} } : (sit || { key: 'none', vars: {} });
  const kind = s.key.split(':')[0];
  const vs = NOTES[kind]?.(name, s.vars || {});
  return vs ? ` ${vs[_hash(`${seed}|${kind}`) % vs.length]}` : '';
}

/**
 * The body with its line for the player's situation now. The message keeps `_roleNote` = { playerId, key, text, at,
 * games }: the situation it was written for, the line, where it sits in the body, and the games the answer takes.
 */
export function liveBody(card, state, atMs = Date.now()) {
  const n = card?._roleNote, body = card?.body || '';
  if (!n || card.resolved || !state) return body;
  const sit = situationOf(state, n.playerId, n.games || 1, atMs);
  if (sit.key === (n.key ?? n.role)) return body;
  if (body.slice(n.at, n.at + (n.text || '').length) !== (n.text || '')) return body;   // (the body was changed since)
  const name = state.players?.[n.playerId]?.name || 'they';
  return body.slice(0, n.at) + roleNote(sit, name, `${card.cardId}|${n.playerId}`) + body.slice(n.at + (n.text || '').length);
}
