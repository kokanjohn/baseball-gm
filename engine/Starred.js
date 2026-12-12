/**
 * engine/Starred.js — r274 §122.153 the players the GM has starred: another club's, a free agent or on waivers
 * (r275 never one of ours: a player who joins us is no longer starred), hitters and pitchers alike. Starred on
 * the player card; marked with a star on the League list, which can show only them. r275 the Scouting Director
 * reports on them (ComposeReplies sc_starred).
 *
 *   state.starred = { [playerId]: sinceMs }
 *
 * r375 §122.276 at most STARRED.maxHitters hitters and STARRED.maxPitchers pitchers (a group by the player's listed
 * role); a save already past it keeps its stars but adds none to that group until it's under.
 *
 * Pure: takes the state (or a draft to change); no StateManager.
 */
import { STARRED } from '../data/constants.js';

/** r275 can this player be starred (a league player, not one of ours)? */
export function canStar(state, playerId) {
  const p = state?.players?.[playerId];
  return !!p && p.teamId !== 'user' && !(state.userTeam?.rosterIds || []).includes(playerId) && p.group !== 'retired';
}

/** Is this player starred? */
export function isStarred(state, playerId) {
  return !!state?.starred?.[playerId] && canStar(state, playerId);
}

/** The starred players still in the game, newest first. */
export function starredIds(state) {
  return Object.entries(state?.starred || {})
    .filter(([id]) => canStar(state, id))
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

/** r375 §122.276 the player's group for the cap: 'pitchers' (listed SP or RP) or 'hitters'. */
export const starGroup = (p) => (p?.pos === 'SP' || p?.pos === 'RP') ? 'pitchers' : 'hitters';
/** How many of that group are starred, and the most there can be: { n, max, full }. */
export function starRoom(state, group) {
  const max = group === 'pitchers' ? STARRED.maxPitchers : STARRED.maxHitters;
  const n = starredIds(state).filter(id => starGroup(state.players[id]) === group).length;
  return { n, max, full: n >= max };
}
/** Can this player be starred now (a league player, with room in their group)? */
export const canAddStar = (state, playerId) => canStar(state, playerId) && !isStarred(state, playerId)
  && !starRoom(state, starGroup(state.players?.[playerId])).full;

/** Star or unstar a player (r375 a full group stars no one more). @returns {Boolean} whether the player is now starred */
export function toggleStar(draft, playerId, atMs) {
  draft.starred = draft.starred || {};
  if (draft.starred[playerId] || !canStar(draft, playerId)) { delete draft.starred[playerId]; return false; }
  if (starRoom(draft, starGroup(draft.players[playerId])).full) return false;
  draft.starred[playerId] = atMs;
  return true;
}
