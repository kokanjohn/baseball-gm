/**
 * engine/OwnerNotes.js — r434 §122.333 (§122.330) the owner's two notes to a GM who isn't there: reaching out, and the
 * formal warning. Promise resolvers (Promises.js spreads them in): each is a placeholder scheduled when the owner's
 * clock starts (OwnerWatch), written from the world as it is when it lands. It writes nothing if the clock was
 * cleared meanwhile (the GM answered) or has run out.
 *
 * Both are notices (read and done: the owner's clock is the consequence; acknowledging one clears nothing).
 * The words vary by the owner's type (the archetype), by how the club is doing, and by how many warnings the GM has
 * had (the strike): plain, "we've been here before", "you were already warned". Written in parts (MessageParts), each
 * with at least three versions. The staff are the ones waiting on the GM: the owner never says he sent the questions.
 *
 * PURE: no StateManager.
 */
import { composeText } from './MessageParts.js';
import { tierOf } from './OwnerWatch.js';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** How the club is doing: 'winning' | 'middling' | 'losing' (a handful of games in, else middling). */
export function standingOf(state) {
  const { wins: w = 0, losses: l = 0 } = state.userTeam || {};
  if (w + l < 8) return 'middling';
  const pct = w / (w + l);
  return pct >= 0.54 ? 'winning' : pct <= 0.46 ? 'losing' : 'middling';
}

/** "Hartmann's "Salas belongs in the bullpen", the Head Groundskeeper's "…" and …" (a title after the name is left off) */
export function itemsText(lapsed) {
  const xs = (lapsed || []).map(e => { const who = String(e.from || '').split(',')[0]; return e.subject ? `${who}'s "${e.subject}"` : who; });
  return xs.length <= 1 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

// ── the words ──
// How each type of owner opens (three versions each), for reaching out and for the warning.
const VOICE = {
  reach: {
    ember:       ['This club is still finding its feet, and it can\'t afford a GM who isn\'t there.', 'A franchise coming back from the cold needs someone at the wheel.', 'We\'re rebuilding something fragile here, and I can\'t do it alone.'],
    contender:   ['I put you in this chair to win, and winning takes a GM who answers.', 'A contender can\'t run on a GM who\'s hard to find.', 'We\'re built to compete, and that means someone has to be there.'],
    empire:      ['I don\'t pay this much for an empty chair.', 'This organization is built for the biggest stage, and the GM is missing from it.', 'An empire doesn\'t run itself, and I expected better from the one running it.'],
    gambler:     ['I like a bold GM. I don\'t like an absent one.', 'You can\'t gamble from the sidelines, and you can\'t gamble if you\'re not here.', 'I back big swings, but somebody has to be there to take them.'],
    lab:         ['The data on your responsiveness is not flattering.', 'A process needs an owner, and right now the process has none.', 'Every decision we leave unmade is a variable I can\'t explain.'],
    institution: ['This club has always taken its responsibilities seriously, and that includes the GM\'s.', 'In this organization, people answer when they\'re needed.', 'We have a tradition of showing up, and I expect you to keep it.'],
  },
  warn: {
    ember:       ['I\'ve been patient because this club can\'t afford more turnover, but there\'s a limit.', 'This franchise has been through too much to be run by an absent GM.', 'I\'m writing this because I have to, not because I want to.'],
    contender:   ['I hired you to win, and you\'re not even in the room.', 'This is the part where I stop asking nicely.', 'A contender doesn\'t get to coast on an empty chair.'],
    empire:      ['I\'ve spent a great deal on this club and I won\'t watch it run itself.', 'This is a formal warning. Read it as one.', 'I don\'t issue many of these.'],
    gambler:     ['I\'ll put it plainly, because I\'m not in a betting mood anymore.', 'You\'ve pushed this about as far as I\'ll let it go.', 'I took a chance on you, and the odds are getting worse.'],
    lab:         ['The pattern is clear, and I won\'t pretend otherwise.', 'I\'ve run this through every way I know how. The conclusion is the same.', 'This is a formal warning, documented as one.'],
    institution: ['This is a formal warning, and I do not give them lightly.', 'This club has a standard, and you\'re below it.', 'I take no pleasure in writing this.'],
  },
};

// How the club's results colour it.
const STANDING = {
  reach: {
    winning:  ['The club is winning, so I\'m slow to complain. But winning doesn\'t answer questions.', 'The results are good, and that\'s not an excuse.', 'I\'m pleased with the standings and not with the silence.'],
    middling: ['We\'re treading water, and a club treading water needs a hand on the wheel.', 'The record is ordinary, and ordinary clubs need a GM who shows up.', 'We\'re stuck in the middle of the pack, which is exactly when decisions matter most.'],
    losing:   ['We\'re losing, and the decisions aren\'t even being made by you.', 'The club is struggling, and the person who should be fixing it is missing.', 'Losing is hard enough without an empty chair.'],
  },
  warn: {
    winning:  ['The wins bought you patience, and you\'ve spent it.', 'Nobody wants to change course on a winning club. Don\'t make me.', 'I don\'t like threatening the GM of a winning club, but I will.'],
    middling: ['A club in the middle has no room to carry a GM who isn\'t there.', 'An average club can\'t afford a missing GM.', 'Clubs in the middle of the pack don\'t get the second chances winners do.'],
    losing:   ['A losing club and a missing GM is a combination I won\'t keep.', 'We\'re losing and you\'re absent, and those two things end careers.', 'I can\'t defend this to anyone, and I\'m done trying.'],
  },
};

// What the owner says about the history, by how many warnings so far (tier 1: one; tier 2: more).
const AGAIN = {
  reach: {
    1: ['We\'ve had this conversation before.', 'This isn\'t the first time I\'ve had to write this.', 'I raised this with you once already.'],
    2: ['I\'ve written to you about this more than once now.', 'You were warned, and here you are again.', 'You know how this goes. You\'ve been warned before.'],
  },
  warn: {
    1: ['You\'ve been warned before, and I told you what it would take.', 'This is the second time, and I meant the first.', 'We\'ve been here already. I won\'t give the speech again.'],
    2: ['You\'ve been warned more than once. There is nothing left to say.', 'Warned, warned again, and here we are.', 'I\'ve run out of ways to say this.'],
  },
};

const CLOSE = {
  reach: ['Get to what\'s waiting for you.', 'Answer the people who are waiting on you.', 'Start with your messages.'],
  warn: ['One more decision left unanswered and you\'re out.', 'Miss one more decision and you\'re finished here.', 'The next decision you let lapse is your last.'],
};

const SUBJECT = {
  reach: [['Where have you been?', 'We need to talk', 'I\'m not hearing from you'], ['Again?', 'This again', 'We\'ve been here before'], ['I\'m out of patience', 'You know why I\'m writing', 'Not again']],
  warn: [['A formal warning', 'This is your warning', 'Consider this a warning'], ['A second warning', 'Your second warning', 'Warned again'], ['Final warning', 'Your last warning', 'No more warnings']],
};

// the list's frames; {items} is filled in
const LIST = {
  reach: ['Recently: {items}. None of it got an answer from you.', '{Items} went unanswered, and someone else had to deal with it.', '{Items}: all left waiting, and nobody heard from you.'],
  warn: ['{Items}. That\'s the pattern.', 'Add {items} to the list of things you let slide.', 'On top of that: {items}, with no word from you.'],
};

function note(kind, s, rec, atMs) {
  const w = s.ownerWatch;
  if (!w || !Number.isFinite(w.sinceMs) || w.sinceMs !== rec.params?.sinceMs || Number.isFinite(w.firedMs)) return null;   // cleared, or over
  const arch = VOICE[kind][s.archetype] ? s.archetype : 'contender';
  const tier = tierOf(w.strikes), standing = standingOf(s);
  const own = String(s.userTeam?.ownerName || 'Ownership');
  const items = itemsText((w.lapsed || []).filter(e => e.from !== own && e.from !== 'Ownership'));   // (his own messages aren't named to him)
  const listVersions = items ? LIST[kind].map(t => t.replace('{items}', items).replace('{Items}', cap(items))) : null;
  const parts = { open: VOICE[kind][arch], more: STANDING[kind][standing], close: CLOSE[kind],
    ...(listVersions ? { list: listVersions } : {}), ...(tier ? { again: AGAIN[kind][tier] } : {}) };
  const body = `{@open}${listVersions ? ' {@list}' : ''} {@more}${tier ? ' {@again}' : ''} {@close}`;
  const out = composeText(s, atMs, { id: `owner_${kind}_t${tier}`, from: 'owner', parts, subject: SUBJECT[kind][tier], body });
  if (!out) return null;
  return {
    card: { sender: s.userTeam?.ownerName || 'Ownership', avatar: '💼', tag: 'OWNERSHIP', type: kind === 'warn' ? 'urgent' : 'normal',
      subject: out.subject, body: out.body, _parts: out._parts, _from: out._from, _partsId: out._partsId,
      ...(out._partsRound ? { _partsRound: out._partsRound } : {}), ...(out._partsRelaxed ? { _partsRelaxed: out._partsRelaxed } : {}), _notice: true },
    land: { owner: kind },
  };
}

// ── r436 §122.335 the last one: the owner lets the GM go (the decision that lapsed after the warning) ──
const FIRE_OPEN = {
  ember:       ['I gave this club every chance to get back on its feet, and it needed a GM who showed up.', 'This franchise has been through enough without an empty chair. I\'m ending it.', 'I warned you, because this club can\'t afford to drift. It drifted anyway.'],
  contender:   ['I warned you that winning takes a GM who answers. It didn\'t change.', 'A contender can\'t wait on a GM who isn\'t there. I\'ve made a change.', 'I put you in this chair to win, and I told you what it would take to keep it.'],
  empire:      ['I told you I don\'t pay this much for an empty chair. I meant it.', 'This organization doesn\'t run itself, and I won\'t keep paying someone to let it.', 'You were warned, in plain words. This is the result.'],
  gambler:     ['I like a bold GM, and I told you I don\'t like an absent one. I\'m done betting on you.', 'I stretched this about as far as it goes, and then you called my bluff.', 'You can\'t play from the sidelines, and I said so.'],
  lab:         ['The warning was clear and the data since then is clearer. The conclusion is final.', 'I gave you the pattern and the consequence. The pattern held.', 'A process needs an owner. After the warning, it still had none.'],
  institution: ['This club has a standard, and I told you what the next lapse would mean.', 'I do not take this lightly, and I did not take the warning lightly either.', 'In this organization, people answer. I made that clear.'],
};
const FIRE_LIST = ['{Item} sat unanswered after my warning.', 'After the warning, {item} went unanswered.', '{Item} was the last of it: left waiting, after I told you not to.'];
const FIRE_CLOSE = ['Your time as GM is over, effective now.', 'You\'re no longer the GM. This club will find someone who answers.', 'Consider this your dismissal. The job is no longer yours.'];
const FIRE_SUBJECT = ['You\'re out', 'Your time here is over', 'This is your dismissal'];

function fire(s, rec, atMs) {
  const w = s.ownerWatch;
  if (!w || !Number.isFinite(w.firedMs) || w.firedMs !== rec.params?.firedMs) return null;
  const arch = FIRE_OPEN[s.archetype] ? s.archetype : 'contender';
  const own = String(s.userTeam?.ownerName || 'Ownership');
  const last = (w.lapsed || []).filter(e => e.from !== own && e.from !== 'Ownership').slice(-1);
  const item = itemsText(last);
  const parts = { open: FIRE_OPEN[arch], close: FIRE_CLOSE, ...(item ? { list: FIRE_LIST.map(t => t.replace('{item}', item).replace('{Item}', cap(item))) } : {}) };
  const out = composeText(s, atMs, { id: 'owner_fire', from: 'owner', parts, subject: FIRE_SUBJECT, body: `{@open}${item ? ' {@list}' : ''} {@close}` });
  if (!out) return null;
  return {
    card: { sender: s.userTeam?.ownerName || 'Ownership', avatar: '💼', tag: 'OWNERSHIP', type: 'urgent',
      subject: out.subject, body: out.body, _parts: out._parts, _from: out._from, _partsId: out._partsId,
      ...(out._partsRound ? { _partsRound: out._partsRound } : {}), ...(out._partsRelaxed ? { _partsRelaxed: out._partsRelaxed } : {}), _notice: true },
    land: {},
  };
}

/**
 * tenureOf(state) — r436 §122.335 what the GM did with the club, for the dismissal screen: each finished season (year,
 * record, how the postseason went), the season in progress, and the totals. Pure; the screen words it.
 */
export function tenureOf(state) {
  const done = (state?.seasonHistory || []).map(h => ({
    seasonNum: h.seasonNum, year: h.year, wins: h.wins || 0, losses: h.losses || 0,
    result: h.postseason?.result || '', playoffs: !!h.postseason?.result && h.postseason.result !== 'Did not qualify',
    champion: h.postseason?.result === 'Champions',
  }));
  const t = state?.userTeam || {};
  const cur = (t.wins || t.losses) ? { seasonNum: state.seasonNum || 1, wins: t.wins || 0, losses: t.losses || 0 } : null;
  const wins = done.reduce((n, h) => n + h.wins, 0) + (cur?.wins || 0);
  const losses = done.reduce((n, h) => n + h.losses, 0) + (cur?.losses || 0);
  return { seasons: done, current: cur, wins, losses, playoffs: done.filter(h => h.playoffs).length, titles: done.filter(h => h.champion).length };
}

export const OWNER_NOTE_RESOLVERS = {
  owner_fire: (s, rec, atMs) => fire(s, rec, atMs),
  owner_reach: (s, rec, atMs) => note('reach', s, rec, atMs),
  owner_warn: (s, rec, atMs) => note('warn', s, rec, atMs),
};
