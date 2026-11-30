/**
 * engine/PlayEdges.js — r316 §122.211 decisions that change play (the user's choices, §122.210).
 *
 *   Our answers can leave the club, or a player, tired or rested for our next game or two (rest and travel); the
 *   club's mood counts in late, close at-bats; a paid scouting report gives an edge for the series (the advance
 *   report, §90, GameEngine._scoutFor). Our club only; moderate (PLAY_EDGE.size on the at-bats it touches); quiet:
 *   nothing on the screens says so.
 *
 *   state.userTeam.playEdges: [{ kind: 'tired'|'fresh', who: playerId | 'team', games, source, atMs }]
 *
 *   addEdge(state, edge)        an answer's effect (on a draft); the same kind for the same one only lengthens it
 *   forGame(state)              what our next game plays with: { bat: { id: factor }, pitch: { id: factor }, mood }
 *                               (bat: our hitter's hit rate; pitch: the hit rate against our pitcher; mood −1…1)
 *   spend(state)                a game played: each effect has one game fewer (on a draft)
 *
 * PURE: no StateManager. The sim reads forGame's result as its input (SimEngine: `edges`).
 */
import { PLAY_EDGE } from '../data/constants.js';

const clampGames = (n) => Math.max(1, Math.min(PLAY_EDGE.maxGames, Math.round(n || 1)));

export function addEdge(state, { kind, who = 'team', games = 1, source = null, atMs = null }) {
  const ut = state?.userTeam;
  if (!ut || !PLAY_EDGE.on || (kind !== 'tired' && kind !== 'fresh')) return;
  const list = ut.playEdges || (ut.playEdges = []);
  // (tired and rested cancel: the newer answer stands)
  ut.playEdges = list.filter(e => !(e.who === who && e.kind !== kind));
  const same = ut.playEdges.find(e => e.who === who && e.kind === kind);
  if (same) { same.games = Math.max(same.games, clampGames(games)); same.source = source; same.atMs = atMs; return; }
  ut.playEdges.push({ kind, who, games: clampGames(games), source, atMs });
}

export function forGame(state) {
  const ut = state?.userTeam;
  const out = { bat: {}, pitch: {}, mood: 0 };
  if (!ut || !PLAY_EDGE.on) return out;
  const roster = ut.rosterIds || [];
  const f = { tired: -1, fresh: 1 };
  const per = {};   // id → −1…1 (a player's own effect over the club's)
  for (const e of ut.playEdges || []) if (e.who === 'team') for (const id of roster) per[id] = f[e.kind];
  for (const e of ut.playEdges || []) if (e.who !== 'team' && roster.includes(e.who)) per[e.who] = f[e.kind];
  for (const [id, d] of Object.entries(per)) {
    out.bat[id] = 1 + d * PLAY_EDGE.size;     // a rested hitter hits a little more
    out.pitch[id] = 1 - d * PLAY_EDGE.size;   // a rested pitcher is hit a little less
  }
  const m = ((ut.morale ?? 50) - 50) / PLAY_EDGE.moodSpan;
  out.mood = Math.round(Math.max(-1, Math.min(1, m)) * 100) / 100;
  return out;
}

export function spend(state) {
  const ut = state?.userTeam;
  if (!ut?.playEdges?.length) return;
  ut.playEdges = ut.playEdges.map(e => ({ ...e, games: e.games - 1 })).filter(e => e.games > 0);
}

/** The at-bat's factor on the hit rate (SimEngine): the batter's or pitcher's own, and the mood when late and close. */
export function atBatFactor(edges, { userBatting, batterId, pitcherId, lateClose }) {
  if (!edges) return 1;
  let f = userBatting ? (edges.bat?.[batterId] ?? 1) : (edges.pitch?.[pitcherId] ?? 1);
  if (lateClose && edges.mood) f *= userBatting ? 1 + edges.mood * PLAY_EDGE.size : 1 - edges.mood * PLAY_EDGE.size;
  return f;
}
