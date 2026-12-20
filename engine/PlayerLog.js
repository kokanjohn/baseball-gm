/**
 * PlayerLog.js — r253 §122.132 what happened to one of our players over the season, for the player card's
 * History: rests and other time out, training and how it went, position lessons, injuries.
 *   p.log = [{ at, kind, text }] — newest last, the last 60. Written only while the player is ours (the
 *   history goes with them if they leave; a player who joins us starts theirs here). Injuries come from
 *   p.injuryLog (kept for every player).
 * r425 §122.323 every player's moves, whichever club (p.moves = [{ at, kind, to, from, years? }], the last MOVES_CAP):
 *   signed · traded · claimed (off waivers) · waived · cleared (waivers: a free agent) · released · free_agent (a
 *   contract ended) · resigned · extended · abroad (another league) · retired. logMove writes one; moveText says it
 *   ("Traded to Boston by Denver"), by the clubs' names as they are now. In the History with the rest.
 * Pure: writes on the draft it's handed.
 */

const CAP = 60;
export const MOVES_CAP = 30;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const WHO = { hittingCoach: 'the hitting coach', pitchingCoach: 'the pitching coach', benchCoach: 'the bench coach', program: 'the complex' };

export function logPlayer(draft, playerId, kind, text, atMs) {
  const p = draft?.players?.[playerId];
  if (!p || p.teamId !== 'user' || !text) return;
  p.log = [...(p.log || []), { at: atMs, kind, text }].slice(-CAP);
}

/** r425 §122.323 a move, for any player (not only ours): `to` / `from` are club ids ('user' for us), or null. */
export function logMove(draft, playerId, kind, { to = null, from = null, years = null } = {}, atMs) {
  const p = draft?.players?.[playerId];
  if (!p || !kind || !Number.isFinite(atMs)) return;
  p.moves = [...(p.moves || []), { at: atMs, kind, to, from, ...(years ? { years } : {}) }].slice(-MOVES_CAP);
}

const _club = (state, id) => !id ? null : id === 'user'
  ? (state?.userTeam?.name || [state?.userTeam?.city, state?.userTeam?.nickname].filter(Boolean).join(' ') || 'us')
  : ((state?.leagueTeams || []).find(t => t.id === id)?.name || null);

/** r425 §122.323 a move in words: "Signed with Boston", "Traded to Boston by Denver", "Claimed off waivers by Boston". */
export function moveText(state, m) {
  const to = _club(state, m.to), from = _club(state, m.from);
  const yrs = m.years ? ` (${plural(m.years, 'year')})` : '';
  switch (m.kind) {
    case 'signed':     return to ? `Signed with ${to}${yrs}` : 'Signed';
    case 'traded':     return to ? `Traded to ${to}${from ? ` by ${from}` : ''}` : 'Traded';
    case 'claimed':    return to ? `Claimed off waivers by ${to}${from ? ` from ${from}` : ''}` : 'Claimed off waivers';
    case 'waived':     return from ? `Placed on waivers by ${from}` : 'Placed on waivers';
    case 'cleared':    return 'Cleared waivers; became a free agent';
    case 'released':   return from ? `Released by ${from}; became a free agent` : 'Released; became a free agent';
    case 'free_agent': return from ? `Contract with ${from} ended; became a free agent` : 'Became a free agent';
    case 'resigned':   return to ? `Re-signed with ${to}${yrs}` : `Re-signed${yrs}`;
    case 'extended':   return to ? `Agreed to an extension with ${to}${yrs}` : `Agreed to an extension${yrs}`;
    case 'abroad':     return from ? `Left ${from} for a club in another league` : 'Signed with a club in another league';
    case 'retired':    return from ? `Retired (${from})` : 'Retired';
    default:           return null;
  }
}

/** Time out (setUnavailable): a rest, a sickness, a benching, leave, a suspension, a sim game. (Training: logPlanStart.) */
export function logAway(draft, playerId, { reason, games = 0, untilMs = null }, atMs) {
  if (reason === 'training') return;
  const span = untilMs ? plural(Math.max(1, Math.round((untilMs - atMs) / 86_400_000)), 'day') : plural(games || 1, 'game');
  const text = {
    rest: `Rested (${span})`, illness: `Out sick (${span})`, benched: `Sat down (${span})`, leave: `On leave (${span})`,
    suspended: `Suspended (${span})`, 'sim game': 'Pitched a sim game',
  }[reason] || `Out (${span})`;
  logPlayer(draft, playerId, reason, text, atMs);
}

/** Development work started: the skill, who, and any days away. */
export function logPlanStart(draft, plan, atMs, { days = 0 } = {}) {
  const k = (plan.keys || []).join(' and ');
  const by = WHO[plan.owner] || null;
  const text = plan.owner === 'program' ? `Development program: ${k}${days ? ` (${plural(days, 'day')} away)` : ''}`
    : plan.kind === 'conditioning' ? `Conditioning: ${k}`   // r349 §122.250 the trainers' program
    : `Training: ${k}${by ? ` with ${by}` : ''}${days ? ` (${plural(days, 'day')} away)` : ''}`;
  logPlayer(draft, plan.playerId, 'training', text, atMs);
}

/** Development work done: where each skill went (or that it didn't take). */
export function logPlanDone(draft, plan, to, atMs) {
  const moves = (plan.keys || []).map(k => ({ k, from: plan.from?.[k], to: to?.[k] })).filter(x => Number.isFinite(x.from) && Number.isFinite(x.to));
  const up = moves.filter(x => x.to > x.from);
  const what = plan.kind === 'conditioning' ? 'Conditioning' : 'Training';   // r349 §122.250
  const text = up.length ? `${what} done: ${up.map(x => `${x.k} ${x.from} → ${x.to}`).join(', ')}`
    : `${what} done: ${(plan.keys || []).join(' and ')} didn't move`;
  logPlayer(draft, plan.playerId, 'training', text, atMs);
}

/** A position lesson started or finished. */
export function logTeach(draft, playerId, pos, done, atMs, { learned = false } = {}) {
  logPlayer(draft, playerId, 'teach', done ? (learned ? `Learned ${pos}` : `Lessons at ${pos} done`) : `Learning ${pos}`, atMs);
}

/**
 * historyOf(state, p) → [{ at, kind, text }] newest first: the log, the injuries (p.injuryLog), and — for work
 * from before the log (r253) — the development plans still on record.
 */
export function historyOf(state, p) {
  if (!p) return [];
  const log = p.log || [];
  const since = log.length ? log[0].at : Infinity;
  const inj = (p.injuryLog || []).map(x => ({ at: x.atMs, kind: 'injury', text: `Hurt: ${String(x.label || 'injury').toLowerCase()}${x.days ? ` (${plural(x.days, 'day')})` : ''}` }));
  const older = (state?.developmentPlans || []).filter(x => x.playerId === p.id && x.createdAt < since)
    .map(x => ({ at: x.createdAt, kind: 'training', text: `${x.owner === 'program' ? 'Development program' : x.kind === 'conditioning' ? 'Conditioning' : 'Training'}: ${(x.keys || []).join(' and ')}${x.status === 'done' ? ' (done)' : ''}` }));
  const moves = (p.moves || []).map(m => ({ at: m.at, kind: 'move', text: moveText(state, m) })).filter(x => x.text);   // r425 §122.323
  return [...log, ...inj, ...older, ...moves].filter(x => Number.isFinite(x.at)).sort((a, b) => b.at - a.at);
}
