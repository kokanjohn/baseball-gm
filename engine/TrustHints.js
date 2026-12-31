/**
 * engine/TrustHints.js — r449 §122.349 a hint, never a number: a message from the staff whose answer moves the owner's
 * trust by TRUST_HINT.minPoints or more says that ownership will notice how it's handled (it doesn't say which way).
 * The owner's own messages need none (the owner is the one asking), nor does one that already speaks of ownership.
 *
 * `trustHint(state, card)` → the line, or null. Applied as a message reaches Messages (cards/Entry.toInbox).
 * PURE: no StateManager.
 */
import { say, wordsFor } from './Say.js';
import { TRUST_HINT } from '../data/constants.js';

export const OWNER_WORDS = /\b(owner|owners|ownership|upstairs|the front office's boss)\b/i;

const LINES = [
  'Ownership tends to notice how these get handled.',
  'This is the kind of thing that gets talked about upstairs.',
  'How this one lands will get back to ownership.',
  'The owner\'s office will hear how this goes.',
];

/** The most the owner's trust can move on any answer of this card (0 when none). */
export function trustAtStake(card) {
  const xs = [card?.yesEffect, card?.noEffect, card?.effect].map(e => Math.abs(Number(e?.ownerTrust) || 0));
  return Math.max(0, ...xs);
}

/** The owner's own message (his voice, or relayed by the front office for him). */
export function fromOwner(state, card) {
  const name = state?.userTeam?.ownerName;
  return card?._from === 'owner' || card?.tag === 'OWNER' || card?.tag === 'OWNERSHIP' || card?.avatar === '💼'
    || (!!name && (card?.sender === name || card?.relay === name));
}

export function trustHint(state, card) {
  if (!card || card._trustHint) return null;
  if (trustAtStake(card) < TRUST_HINT.minPoints) return null;
  if (!card.noLabel && !(card._choices || []).length) return null;   // (news: nothing to choose)
  if (fromOwner(state, card)) return null;
  const text = [card.subject, card.preview, card.body, card.yesLabel, card.noLabel].filter(Boolean).join(' ');
  if (OWNER_WORDS.test(text)) return null;
  return say(LINES, 'neutral', wordsFor(state, `trust-hint:${card.instanceId || card.cardId}`));
}
