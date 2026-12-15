/**
 * engine/cards/CrowdNotes.js — r390 §122.288 the Ticket Office's word on a new season's crowd. The park's atmosphere
 * moves a little of the way back toward the club's own level when a season opens (Atmosphere.newSeasonAtmosphere): last
 * year's buzz fades, or last year's gloom lifts. The user's rule (Dec 15): the atmosphere never moves without a message
 * saying why. A notice (nothing to decide), in versions.
 */
import * as StateManager from '../../store/StateManager.js';
import { composeText } from '../MessageParts.js';
import { _deliverNotice } from './RosterCards.js';

/** The note: from where to where, and why. */
export function tellNewSeasonCrowd({ from, to }, atMs) {
  const st = StateManager.get();
  const down = to < from, F = String(from), T = String(to);
  const w = composeText(st, atMs, { id: down ? 'crowd_new_season:down' : 'crowd_new_season:up', from: 'dept:ticket_office', body: '{@see} {@why} {@close}',
    subject: down ? ['A new season\'s crowd', 'Season tickets for the new year', 'Where the crowd starts this year']
                  : ['A fresh start in the stands', 'A new season\'s crowd', 'Where the crowd starts this year'],
    preview: [`The park's atmosphere opens the season at ${T}.`, `From ${F} to ${T} for the new season.`],
    parts: {
      see: down ? [`Season-ticket renewals are in, and the park's atmosphere opens the year at ${T}, down from ${F}.`,
                   `We start the new season at ${T} for atmosphere. We finished last year at ${F}.`,
                   `The renewals put the park's atmosphere at ${T} to start the year, from ${F} last season.`]
                : [`Season-ticket renewals are in, and the park's atmosphere opens the year at ${T}, up from ${F}.`,
                   `We start the new season at ${T} for atmosphere, from ${F} at the end of last year.`,
                   `The renewals put the park's atmosphere at ${T} to start the year, better than the ${F} we ended on.`],
      why: down ? ['A new year brings a new crowd, and some of last year\'s buzz fades over the winter.',
                   'Every winter a little of the excitement wears off; some regulars moved on, new faces bought in.',
                   'That\'s normal for a new season: the crowd has to be won over again, a little.']
                : ['A new year brings a new crowd, and some of last year\'s frustration fades over the winter.',
                   'Winter is good for patience: some of the grumbling from last year is gone.',
                   'That\'s normal for a new season: a fresh start, and people want to believe again.'],
      close: ['It\'s ours to build from here.', 'We\'ll take it from there.', 'Spring is a good time to start earning it.'],
    } });
  if (!w?.body) return null;
  return _deliverNotice(`crowd:new-season:${st.seasonNum || 1}`, {
    cardId: 'crowd_new_season', tag: 'TICKETS', sender: 'Ticket Office', avatar: '🎟️',
    subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from,
    ...(w._partsRound ? { _partsRound: w._partsRound } : {}), _gmReason: 'fans',
  }, atMs);
}
