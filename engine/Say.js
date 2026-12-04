/**
 * engine/Say.js — r306 §122.200 Varied wording for the messages the engine writes in code (the plan: §122.199).
 *
 *   The data messages vary through MessageParts. The ones built in code (the roster advice, the rest-day ask, the
 *   injury messages, the return…) said the same sentences every time, names and numbers aside. Here:
 *
 *   wordsFor(state, key)        a stream for one message's words: its own dice (the seed and the message's key), so
 *                               choosing words never moves the world's draws (the look-ahead holds; r302's lesson)
 *   say(versions, tone, rand)   one of the versions: a string, or { text, tone } for a version in a tone. When the
 *                               tone has versions of its own they take over (as a named condition does in parts);
 *                               otherwise the plain ones
 *   toneOf(rel)                 'warm' (68 or more), 'cool' (35 or less), or 'neutral', as the Compose replies read it
 *   staffTone(state, who)       a staff member's tone with the GM: who is 'manager', 'hittingCoach', 'pitchingCoach',
 *                               'benchCoach', 'scoutingDirector', 'groundskeeper', 'ticketOffice' (anyone else neutral)
 *
 * PURE: no StateManager.
 */
import { dice, diceSeed } from './Dice.js';

export const TONE_WARM = 68, TONE_COOL = 35;

export function toneOf(rel) {
  if (!Number.isFinite(rel)) return 'neutral';
  return rel >= TONE_WARM ? 'warm' : rel <= TONE_COOL ? 'cool' : 'neutral';
}

export const REL_FIELD = Object.freeze({ groundskeeper: 'groundskeeperRelationship', ticketOffice: 'ticketOfficeRelationship', travel: 'travelRelationship', physician: 'physicianRelationship' });   // (r328 §122.228 the Travel Coordinator; r329 the Team Physician)

export function staffRel(state, who) {
  const u = state?.userTeam;
  if (!u || !who) return null;
  if (REL_FIELD[who]) return u[REL_FIELD[who]] ?? null;
  const person = u.coachingStaff?.[who];
  return person && !person.vacant ? (person.relationship ?? null) : null;
}

export const staffTone = (state, who) => toneOf(staffRel(state, who));

export function wordsFor(state, key) {
  return dice(diceSeed(state), 'words', key);
}

export function say(versions, tone = 'neutral', rand = Math.random) {
  const list = (versions || []).filter(v => v != null);
  const text = (v) => typeof v === 'string' ? v : v.text;
  const mine = list.filter(v => typeof v === 'object' && v.tone === tone);
  const pool = mine.length ? mine : list.filter(v => typeof v === 'string' || !v.tone);
  if (!pool.length) return '';
  return text(pool[Math.floor(rand() * pool.length) % pool.length]);
}

/** A staff member's last word on a suggestion (after their read), by tone. */
export const STAFF_CLOSE = Object.freeze([
  'Your call.', 'It\'s up to you.', 'Let me know what you think.',
  { tone: 'warm', text: 'Happy to talk it through if you see it differently.' },
  { tone: 'warm', text: 'You know where to find me if you want to go over it.' },
  { tone: 'warm', text: 'Whatever you decide, I\'ve got your back.' },
  { tone: 'cool', text: 'Your call.' },
  { tone: 'cool', text: 'That\'s my read.' },
  { tone: 'cool', text: 'Up to you.' },
]);
