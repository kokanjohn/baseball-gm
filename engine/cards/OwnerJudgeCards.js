/**
 * engine/cards/OwnerJudgeCards.js — r448 §122.348 the owner's word on the season (OwnerJudge.judgeSeason): the hot seat,
 * still on it, or cleared. A notice (Understood): it's the owner telling the GM where things stand, not a decision.
 */
import * as StateManager from '../../store/StateManager.js';
import { hotSeatNote, hotSeatClearedNote, hotSeatStillNote } from '../OwnerNotes.js';
import { _deliverNotice } from './RosterCards.js';

export function deliverOwnerJudgeNote(verdict, atMs) {
  const st = StateManager.get();
  const next = st.ownerJudge?.hotSeat?.target ?? st.userTeam?._ownerWinTarget;
  const r = { ...verdict, next };
  const card = verdict.verdict === 'hotseat' ? hotSeatNote(st, r, atMs)
    : verdict.verdict === 'cleared' ? hotSeatClearedNote(st, r, atMs)
    : verdict.verdict === 'still' ? hotSeatStillNote(st, r, atMs) : null;
  if (!card) return null;
  return _deliverNotice(`owner:judge:${verdict.seasonNum}:${verdict.verdict}`, {
    cardId: `owner_${verdict.verdict === 'hotseat' ? 'hot_seat' : verdict.verdict === 'cleared' ? 'hot_off' : 'hot_still'}`,
    ...card, expiresAtMs: atMs + 3 * 86_400_000,
  }, atMs);
}
