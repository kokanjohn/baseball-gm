/**
 * engine/ClubhouseMeeting.js
 * r423 §122.321 The players' meeting with a new GM (mo_take_clubhouse), and what comes of the answer: promises
 * (Promises.js RESOLVERS), each written when it lands, from the club as it is then.
 *
 *   room_address      "Address the Whole Room": a day or two on, the bench coach on how it landed (the games since,
 *                     a veteran who took it to heart) and the beat writers who heard about it.
 *   one_on_one        "One at a Time": over the first week, two notes from those talks (params.n 1 and 2), each
 *                     something real the GM can act on:
 *                       hurt      a regular playing through something (p.condition, real): a day off;
 *                       time      a bench bat who wants to play, over a starter they can replace: the start;
 *                       contract  a regular in the last year of their deal who'd like to stay: an extension at the
 *                                 market's terms;
 *                       tired     a regular worn down (wearOf): a day off.
 *                     The first note looks for them in that order, the second from the other end, so the two
 *                     differ. Nothing real to say: no note.
 *   manager_meeting   left unanswered: the manager held the meeting.
 *
 * PURE: no StateManager.
 */
import { dice, diceSeed } from './Dice.js';
import { computeAge, baseballYear, isAvailable } from './PlayerFactory.js';
import { PLAYER_GROUP } from '../data/constants.js';
import { eligibleSlots } from './Positions.js';
import { wearOf } from './DevelopmentEngine.js';
import { marketTerms, contractIsUp } from './OffseasonEngine.js';
import { formatK } from './CardTokens.js';

const staffName = (s, role, title) => { const c = s.userTeam?.coachingStaff?.[role]; return c && !c.vacant && c.name ? `${c.name} (${title})` : title; };
const pickOf = (s, rec) => (list, part) => { const l = [].concat(list || []); return l[Math.floor(dice(diceSeed(s), 'meeting-words', rec.id, part)() * l.length)] || ''; };
const isPitcher = (p) => ['SP', 'RP', 'P'].includes(p?.position);

function _games(s, fromMs, toMs) {
  let w = 0, l = 0;
  for (const g of s.schedule || []) {
    if (!(g.gameTime >= fromMs && g.gameTime <= toMs)) continue;
    if (g.result === 'win') w++; else if (g.result === 'loss') l++;
  }
  return { w, l };
}

/** Our regulars: the lineup's hitters and the rotation, available or not. */
function _regulars(s) {
  const u = s.userTeam || {};
  const ids = [...(u.lineupSlots || []).map(sl => sl.playerId), ...(u.rotation?.order || [])];
  return [...new Set(ids)].map(id => s.players?.[id]).filter(p => p && p.teamId === 'user' && !p.isInjured);
}

export const MEETING_RESOLVERS = {
  room_address(s, rec, atMs) {
    const pick = pickOf(s, rec);
    const year = baseballYear(s);
    const regs = _regulars(s).filter(p => !isPitcher(p));
    const vet = [...regs].sort((a, b) => computeAge(b.dob, year) - computeAge(a.dob, year))[0];
    const { w, l } = _games(s, rec.madeAtMs, atMs);
    const open = pick([
      'About the meeting before the first game: you kept it short, and it landed.',
      'A word on your talk to the room. It went over better than most I\'ve seen.',
      'Your talk to the whole room before the first game: I wanted you to know how it went over.',
    ], 'open');
    const games = w + l === 0
      ? pick(['We haven\'t played since, but the room has been looser for it.', 'No games yet, but the room has been easier since.'], 'none')
      : w > l
        ? pick([`We're ${w}–${l} since, and ${vet ? `${vet.name} has been repeating your line to the younger players` : 'the veterans keep bringing it up'}.`,
                `${w}–${l} since. ${vet ? `${vet.name} quotes you to the younger players` : 'The veterans quote you'}, half joking and half not.`], 'won')
        : pick([`We're ${w}–${l} since, but ${vet ? `${vet.name} stood up after the last loss and said what you said` : 'the veterans stood up after the last loss and said what you said'}. It stuck.`,
                `${w}–${l} since, and it hasn't been easy. ${vet ? `${vet.name} keeps reminding the room what you told them` : 'The veterans keep reminding the room what you told them'}.`], 'lost');
    const press = pick([
      'The beat writers had heard about it by the next morning, and it made two columns.',
      'It got out, too: the beat writers wrote up the new GM who talked to the whole room.',
      'Word reached the beat writers, who liked a GM who faced the whole clubhouse.',
    ], 'press');
    return {
      card: { sender: staffName(s, 'benchCoach', 'Bench Coach'), avatar: '🧢', tag: 'CULTURE', type: w >= l ? 'good' : 'normal',
        subject: pick(['How your talk landed', 'Your talk to the room', 'The talk, a few days on'], 'subject'),
        body: `${open} ${games} ${press}`, _gmReason: 'relations', ...(vet ? { _playerIds: [vet.id] } : {}) },
      land: { effects: { morale: w + l > 0 && w > l ? 1 : 0, atmo: 1 } },
    };
  },

  one_on_one(s, rec, atMs) {
    const pick = pickOf(s, rec);
    const season = s.seasonNum || 1;
    const u = s.userTeam || {};
    const regs = _regulars(s);
    const starting = new Set((u.lineupSlots || []).map(sl => sl.playerId));
    const FACTS = {
      hurt() {
        const p = regs.find(x => x.condition?.what && isAvailable(x));
        if (!p) return null;
        const pitcher = isPitcher(p), v = pitcher ? 'pitching' : 'playing';
        return { p, kind: 'hurt',
          body: pick([`${p.name} told you they've been ${v} through ${p.condition.what}, and they'd rather you heard it from them.`,
                      `${p.name} admitted they've been ${v} through ${p.condition.what}.`,
                      `${p.name} mentioned ${p.condition.what} they've been ${v} through.`], 'hurt'),
          yes: pitcher ? 'arm_rest' : 'day_off', yesLabel: 'Give Them a Day Off', noLabel: 'Let Them Play',
          more: pick(['A day off now would help it settle.', 'A day off would let it calm down.'], 'hurtMore') };
      },
      time() {
        const bench = Object.values(s.players || {}).filter(p => p?.teamId === 'user' && p.group === PLAYER_GROUP.BENCH_HITTERS && !starting.has(p.id) && isAvailable(p))
          .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
        for (const b of bench) {
          const can = eligibleSlots(b);
          const over = (u.lineupSlots || []).map(sl => ({ sl, p: s.players?.[sl.playerId] }))
            .filter(x => x.p && can.includes(x.sl.slot) && (x.p.ovr || 0) <= (b.ovr || 0) + 2)
            .sort((x, y) => (x.p.ovr || 0) - (y.p.ovr || 0))[0];
          if (!over) continue;
          return { p: over.p, kind: 'time', other: b,
            body: pick([`${b.name} told you they came here to play, and they'd like a shot over ${over.p.name}.`,
                        `${b.name} asked for a chance to start, and named ${over.p.name}'s spot.`,
                        `${b.name} was direct: they want ${over.p.name}'s place in the lineup.`], 'time'),
            yes: 'audition_promote', yesLabel: `Start ${b.name} Over ${over.p.name}`, noLabel: 'Tell Them to Be Patient',
            more: pick(['It\'s your call: the lineup is yours.', 'Who plays is your call.'], 'timeMore'),
            tokens: { audition_hitter: b.id } };
        }
        return null;
      },
      contract() {
        const p = regs.filter(x => contractIsUp(x, season) && !x.pendingContract && !x._willWalk).sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0];
        if (!p) return null;
        const t = marketTerms(s, p);
        return { p, kind: 'contract',
          body: pick([`${p.name} is in the last year of their deal, and told you they'd like to stay.`,
                      `${p.name} said they want to stay past this season, the last of their contract.`,
                      `${p.name} brought up their contract: it ends this season, and they'd like to stay.`], 'contract'),
          yes: isPitcher(p) ? 'retain_active_pitcher' : 'retain_active_hitter',
          yesLabel: `Offer an Extension (${formatK(t.salary)} a Year, ${t.years} ${t.years === 1 ? 'Year' : 'Years'})`, noLabel: 'See How the Season Goes',
          more: pick(['An offer now, at the market\'s price, would settle it.', 'We could settle it now at the market\'s price.'], 'contractMore') };
      },
      tired() {
        const p = regs.filter(x => isAvailable(x) && !isPitcher(x)).map(x => ({ x, w: wearOf(x, atMs) })).filter(o => o.w.tired).sort((a, b) => b.w.wear - a.w.wear)[0]?.x;
        if (!p) return null;
        return { p, kind: 'tired',
          body: pick([`${p.name} admitted their legs are tired.`, `${p.name} told you they're running on tired legs.`], 'tired'),
          yes: 'day_off', yesLabel: 'Give Them a Day Off', noLabel: 'Let Them Play',
          more: pick(['A day off would freshen them up.', 'A day off would help.'], 'tiredMore') };
      },
    };
    const order = rec.params?.n === 2 ? ['contract', 'tired', 'time', 'hurt'] : ['hurt', 'time', 'contract', 'tired'];
    let f = null;
    for (const k of order) { f = FACTS[k](); if (f) break; }
    if (!f) return null;
    const open = pick(['From your one-to-one talks this week:', 'Something from your talks with the players:', 'One thing from your sit-downs with the players this week:'], 'open');
    return {
      card: { sender: staffName(s, 'benchCoach', 'Bench Coach'), avatar: '🧢', tag: f.kind === 'contract' ? 'ROSTER' : 'CULTURE', type: 'normal',
        subject: pick(['From your talks with the players', 'Something a player told you', 'One thing from the one-to-ones'], 'subject'),
        body: `${open} ${f.body} ${f.more}`,
        _targetPlayerId: f.p.id, _playerIds: [f.p.id, ...(f.other ? [f.other.id] : [])], ...(f.tokens ? { _tokenPlayers: f.tokens } : {}),
        yesLabel: f.yesLabel, noLabel: f.noLabel, yesEffect: {}, noEffect: {},
        yesMsg: 'Done.', noMsg: 'Understood.', _gmReason: 'roster',
        _raw: { onYes: f.yes, onNo: null }, _decision: true, _result: true },
      land: null,
    };
  },

  manager_meeting(s, rec) {
    const pick = pickOf(s, rec);
    return {
      card: { sender: staffName(s, 'manager', 'Manager'), avatar: '📋', tag: 'CULTURE', type: 'normal',
        subject: pick(['The meeting, held', 'I talked to the room', 'Before the first game'], 'subject'),
        body: `${pick(['With no word from you, I held the players\' meeting myself before the first game.', 'We didn\'t hear back, so I talked to the room before the first game.', 'I took the players\' meeting myself, since there was no word from you.'], 'open')} ${pick(['I told them the new front office will judge them on the field, and to leave the rest to me. They took it well enough.', 'I told them to play and let the front office worry about the rest. It went over fine.', 'Short version: play hard and leave the rest to us. They took it well.'], 'more')}`,
        _gmReason: 'relations', _notice: true },
      land: { effects: { morale: 1 } },
    };
  },
};
