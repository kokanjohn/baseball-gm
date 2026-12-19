/**
 * engine/PlayerRole.js
 * r418 §122.316 A player's place on our club right now, as the GM has set it, for a message to word itself by: a
 * "sits the first game" is the lineup's loss for a starter, and only the bench's for a player who wasn't starting.
 *
 *   roleOf(state, playerId) →
 *     'injured'                 on the injured list, or hurt
 *     'starter' | 'bench'       a hitter: in the lineup (lineupSlots, the source of truth), or not
 *     'rotation'                a pitcher in the rotation
 *     'closer' | 'pen'          the bullpen: the closer (the GM's, else the manager's), or another reliever
 *     'spare'                   on the pitcher bench, behind the rotation and the bullpen
 *     null                      not one of ours
 *
 * The words a message has for each (MessageParts' `role` condition) name what the club loses: a lineup spot, a bat
 * off the bench, a start, an arm out of the bullpen.
 *
 * PURE: no StateManager.
 */
import { PLAYER_GROUP } from '../data/constants.js';
import { bullpenRoles } from './PitchingEngine.js';

export const HITTER_ROLES = Object.freeze(['starter', 'bench']);
export const PITCHER_ROLES = Object.freeze(['rotation', 'closer', 'pen', 'spare']);

export function roleOf(state, playerId) {
  const u = state.userTeam, p = state.players?.[playerId];
  if (!u || !p || !(u.rosterIds || []).includes(playerId)) return null;
  if (p.group === PLAYER_GROUP.IL || p.isInjured || p.injury) return 'injured';
  if (p.group === PLAYER_GROUP.STARTING_HITTERS || p.group === PLAYER_GROUP.BENCH_HITTERS) {
    return (u.lineupSlots || []).some(sl => sl.playerId === playerId) ? 'starter' : 'bench';
  }
  if ((u.rotation?.order || []).includes(playerId)) return 'rotation';
  if (p.group === PLAYER_GROUP.STARTING_PITCHERS) return 'rotation';
  if (p.group === PLAYER_GROUP.BULLPEN) {
    let closer = null;
    try { closer = bullpenRoles(u, state.players)?.closer ?? null; } catch { /* (no roles yet) */ }
    return closer === playerId ? 'closer' : 'pen';
  }
  if (p.group === PLAYER_GROUP.PITCHER_BENCH) return 'spare';
  return null;
}
