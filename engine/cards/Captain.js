/**
 * engine/cards/Captain.js — r355 §122.256 the club keeps its captain (the user's ask, Dec 9).
 *
 *   `userTeam.captainId` (and `captainSince`): set when the GM names one, on a yes to a message that names its
 *   player (`_captain`: the token, as x3 'leader_player', its first-day ask 'active_hitter', the follow-up and the
 *   successor's 'leader_player'). The player card shows a "C"; the History says "Named captain".
 *
 *   The captain leaving the club (a trade, a release, a retirement, free agency) is seen at the roster clock's
 *   next look: the title is cleared, and the room asks about a new one (`captain_gone`).
 *   While there's a captain, the season's ask (x3) isn't sent. On the injured list they keep it.
 *
 *   An old save that named a captain before this release has no `captainId`; its x3 stays settled
 *   (`_doneAfterYes`'s old rule), and no C shows.
 */
import * as StateManager from '../../store/StateManager.js';
import { logPlayer } from '../PlayerLog.js';
import { _deliverFollowupDef } from './PlayerCards.js';

/** The captain's id, while on the club; else null. */
export function captainOf(state) {
  const id = state?.userTeam?.captainId;
  return id && (state.userTeam.rosterIds || []).includes(id) ? id : null;
}

/** May the season's captain ask (x3) go out? Not with a captain; not in an old save that named one. */
export function captainAskOk(state) {
  const u = state?.userTeam;
  if (u?.captainId) return false;
  if (!u || !Object.prototype.hasOwnProperty.call(u, 'captainId')) return state?.cardLog?.x3?.choice !== 'yes';
  return true;
}

/** A yes to a message that names a captain: the club has one. */
export function nameCaptainFrom(instance, side, atMs) {
  const role = instance?._raw?._captain;
  if (!role || side !== 'yes') return false;
  const id = instance._tokenPlayers?.[role];
  const st = StateManager.get();
  if (!id || !(st.userTeam?.rosterIds || []).includes(id)) return false;
  StateManager.mutate(s => {
    s.userTeam.captainId = id;
    s.userTeam.captainSince = atMs;
    logPlayer(s, id, 'captain', 'Named captain', atMs);
  });
  return true;
}

/** The captain left the club: the title goes, and the room asks about a new one. Returns messages sent. */
export function _captainWatch(atMs) {
  const st = StateManager.get();
  const id = st.userTeam?.captainId;
  if (!id || (st.userTeam.rosterIds || []).includes(id)) return 0;
  StateManager.mutate(s => {
    s.userTeam.captainId = null;
    s.userTeam.captainSince = null;
    s.userTeam.formerCaptainId = id;   // (the History is our players': theirs isn't ours to write now)
  });
  if (!(StateManager.get().userTeam.rosterIds || []).length) return 0;
  return _deliverFollowupDef('captain_gone', { former_captain: id }, atMs) ? 1 : 0;
}
