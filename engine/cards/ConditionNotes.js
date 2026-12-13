/**
 * engine/cards/ConditionNotes.js — r352 §122.253 a player left Limited is told (the user's report, Dec 9).
 *
 *   A dip in a skill for a few games (`player.condition`, DevelopmentEngine.setCondition) can come from an answer
 *   (a message's "play through it", or its default), or from the weather delay's fun on the tarp. The answer's own
 *   reply line is never shown, so a dip landed with no word. Now each such dip asks to be told (`_tell`), and
 *   `tellConditions` sends a short note, once:
 *     - the Head Trainer's (the department, "we") for the body: a sore ankle, a stiff back, a fever;
 *     - the manager's (`by: 'manager'`; a person, who never names himself) for the mind: a fight, the family.
 *   It names the player, what it is, the skill and how many games. A dip that comes with its own message (a promise
 *   come due, a sick start) isn't told twice.
 *
 *   Called after an answer and after a default (Resolution.resolve, Promises' auto path).
 *
 *   r384 §122.285 (the user's report, Dec 13: three players sent to a career day brought three "dealing with a knock"
 *   notes): a note needs a named cause (`what`) — there is no stand-in hurt; a cost the message already told
 *   (`_dip.quiet`) is never noted; and players with the same cause at the same moment share one note.
 */
import * as StateManager from '../../store/StateManager.js';
import { composeText } from '../MessageParts.js';
import { _deliverNotice, _managerName } from './RosterCards.js';

const games = (n) => (n === 1 ? 'game' : `${n} games`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const names = (xs) => xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

/** The note's words: the trainers' or the manager's. */
function _words(st, ps, c, atMs) {
  const p = ps[0], what = c.what, skill = c.subRating, n = c.gamesLeft, G = games(n);
  const X = names(ps.map(q => q.name)), many = ps.length > 1;
  if (c.by === 'manager') {
    return composeText(st, atMs, { id: 'condition_note:manager', from: 'staff:manager', body: '{@see} {@effect} {@close}',
      subject: many ? [`${X}, for the next few games`] : [`${X} isn't all the way here`, `${X}'s head is elsewhere`, `${X}, for the next few games`],
      preview: [`${cap(skill)} down a little for ${G}.`, `A little off for ${G}.`, `Not at their best for ${G}.`],
      parts: {
        see: many ? [`${X} are still carrying ${what}.`, `${X} haven't put ${what} behind them yet.`]
                 : [`${X} is still carrying ${what}.`, `${X}'s head isn't all the way here: ${what}.`, `${X} hasn't put ${what} behind them yet.`],
        effect: [`It's showing: the ${skill} will be down a little for the next ${G}.`, `I'd expect a little less ${skill} for ${G}.`,
                 `Give it ${G}; the ${skill} will be off a little until then.`],
        close: ['I\'ll keep talking with them.', 'They\'ll come around.', 'It\'ll pass.'],
      } });
  }
  return composeText(st, atMs, { id: 'condition_note:trainers', from: 'dept:trainers', body: '{@see} {@effect} {@close}',
    subject: many ? [`${X}: ${what}`, `${X} at less than full`] : [`${X} is a little limited`, `${X}: ${what}`, `${X} at less than full`],
    preview: [`${cap(skill)} down a little for ${G}.`, `Limited for ${G}.`, `A little off for ${G}.`],
    parts: {
      see: many ? [`${X} came to us with ${what}.`, `We're treating ${X} for ${what}.`]
                 : [`${X} is dealing with ${what}.`, `${X} came to us with ${what}.`, `We're treating ${X} for ${what}.`],
      effect: [`It'll cost a little ${skill} for the next ${G}.`, `Expect the ${skill} to be down a little for ${G}.`,
               `For the next ${G}, the ${skill} won't be all the way there.`],
      close: ['Nothing the injured list needs to see.', 'It isn\'t anything more than that.', many ? `All of them can play; we'll keep at the treatment.` : `${X} can play; we'll keep at the treatment.`],
    } });
}

/** Tell the GM about our players newly Limited (once): one note a cause, naming everyone it touched. */
export function tellConditions(atMs) {
  const st = StateManager.get();
  const due = (st.userTeam?.rosterIds || []).map(id => st.players?.[id]).filter(p => p?.condition?._tell && p.condition.gamesLeft > 0);
  if (!due.length) return 0;
  const groups = new Map();
  for (const p of due) {
    const c = p.condition;
    if (!c.what) continue;   // (r384 no named cause: no note)
    const k = `${c.reason || 'dip'}|${c.what}|${c.by || ''}|${c.subRating}|${c.gamesLeft}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  }
  let sent = 0;
  for (const ps of groups.values()) {
    const c = ps[0].condition;
    const w = _words(StateManager.get(), ps, c, atMs);
    if (w?.body) {
      const mgr = c.by === 'manager';
      const card = _deliverNotice(`cond:${ps.map(p => p.id).join('+')}:${c.reason || 'dip'}:${Math.round(atMs / 60_000)}`, {
        cardId: 'condition_note', tag: 'HEALTH', sender: mgr ? _managerName(StateManager.get()) : 'Head Trainer', avatar: mgr ? '📋' : '🩹',
        subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from,
        ...(w._partsRound ? { _partsRound: w._partsRound } : {}),
        _targetPlayerId: ps[0].id, ...(ps.length > 1 ? { _groupPlayerIds: ps.map(p => p.id) } : {}), _gmReason: 'roster',
      }, atMs);
      if (card) sent++;
    }
  }
  StateManager.mutate(s => { for (const p of due) if (s.players[p.id]?.condition) delete s.players[p.id].condition._tell; });
  return sent;
}
