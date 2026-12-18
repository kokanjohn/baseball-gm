/**
 * engine/cards/LineupAdvice.js
 * CardEngine, the staff on the lineup: back from injury (§113), nudges, roster advice, the next starter, rest.
 * Moved from engine/CardEngine.js as it was (r290 §122.171, foundation step 2): CardEngine re-exports what it
 * exported; a declaration another area uses is exported from here. Write to state only through StateManager.
 */
import { pushing } from '../PlayPlans.js';   // r364 §122.265
import * as StateManager from '../../store/StateManager.js';
import { PHASE, REST_WATCH, ROSTER_ADVICE, PLAYER_GROUP, ROSTER_LIMITS, GAME_STATUS } from '../../data/constants.js';
import * as When from '../When.js';
import * as Development from '../DevelopmentEngine.js';
import { adviceFor, adviceStamp } from '../RosterAdvice.js';
import { baseballYear, computeAge, isAvailable } from '../PlayerFactory.js';
import { starterRested } from '../PitchingEngine.js';
import { dice, diceSeed, withDice } from '../Dice.js';
import { canPlay, stretchOf, pitchRoles } from '../Positions.js';
import { _cardsWithKey, _deliverAt, _randBetween, _rosterCard } from './Delivery.js';
import { _benchCoach } from './OffseasonCards.js';
import { _deliverNotice, _managerName, _slotPlayed, _slotWhere, _whoHasSpot } from './RosterCards.js';
import { withHistory } from '../MessageHistory.js';   // r292 §122.174 answered messages that dropped off
import { say, wordsFor, staffTone, STAFF_CLOSE } from '../Say.js';   // r306 §122.200
import { lastSitAsk, sitLastPart } from '../LastTime.js';   // r408 §122.306 the last time we were asked to rest them
import { composeText } from '../MessageParts.js';   // r317 §122.212

// ── §113 Back from an injury, but not back in the lineup ──────────────────

export const _f3 = (x) => x.toFixed(3).replace(/^0/, '');

/** A season line in a few words ("hitting .281/.344/.455" / "a 3.88 ERA in 64 innings"). */
export function _lineNow(p) {
  const s = p?.stats || {};
  if (['SP', 'RP'].includes(p?.pos)) return s.ip >= 5 ? `a ${(9 * (s.er || 0) / s.ip).toFixed(2)} ERA in ${Math.round(s.ip)} innings` : null;
  if (!(s.ab >= 20)) return null;
  const pa = s.ab + (s.bb || 0) + (s.hbp || 0);
  return `hitting ${_f3((s.h || 0) / s.ab)}/${_f3(((s.h || 0) + (s.bb || 0) + (s.hbp || 0)) / pa)}/${_f3((s.tb || 0) / s.ab)}`;
}


/** Our next game that hasn't started, after `t` (its first pitch is when the lineup locks). */
function _nextUserGame(state, t) {
  return (state.schedule || []).find(g => !g._committed && !g.cancelled && Number.isFinite(g.gameTime) && g.gameTime > t
    && (g.status === GAME_STATUS.SCHEDULED || g.status === GAME_STATUS.PRE_GAME_WATCH)) || null;
}


const _nudgeEpisode = (p) => p?._lostSlot?.atMs ?? p?.injury?.injuredAt ?? 0;


/**
 * The coaching staff asks about putting a player back in the spot an injury
 * took (`_lostSlot`): the hitting coach for a bat, the pitching coach for a
 * starter (the manager when the chair is empty), before our next game. Once an
 * episode: r279 §122.158 the reminder is the message's own follow-up (FollowUps).
 */
function _deliverLineupNudge(state, player, n, atMs) {
  const spot = _whoHasSpot(state, player);
  if (!spot) return null;
  const game = _nextUserGame(state, atMs + 10 * 60_000);
  if (!game) return null;
  const staff = state.userTeam.coachingStaff || {};
  const coach = staff[{ lineup: 'hittingCoach', rotation: 'pitchingCoach', bullpen: 'pitchingCoach' }[spot.kind]];
  const mgr = _managerName(state);
  const sender = !coach || coach.vacant ? mgr : coach.name;
  // r306 §122.200 the words from the message's own dice, the coach's (or the manager's) tone with the GM
  const role = !coach || coach.vacant ? 'manager' : { lineup: 'hittingCoach', rotation: 'pitchingCoach', bullpen: 'pitchingCoach' }[spot.kind];
  const ww = wordsFor(state, `lineup:${player.id}:${_nudgeEpisode(player)}:${n}`), tone = staffTone(state, role);
  const pickV = (xs) => say(xs, tone, ww);
  const X = player, Y = spot.player;
  const diff = (X.ovr || 0) - (Y.ovr || 0);
  const xLine = _lineNow(X), yLine = _lineNow(Y);
  const K = {
    lineup:   { where: _slotWhere(spot.slot), bench: 'the bench',
                ready: pickV([`${X.name} is back to full strength and took a full round of batting practice today, no restrictions. The timing's there.`,
                              `${X.name} is all the way back: full batting practice today, no restrictions, and the swing looks right.`,
                              `${X.name} took a full round of batting practice today and looked like ${X.name} again. No restrictions.`]),
                has: `${_slotPlayed(spot.slot)} since ${X.name} went down` },
    rotation: { where: 'in the rotation', bench: 'the pitcher bench',
                ready: pickV([`${X.name} threw a full bullpen session today and is ready to take the ball every fifth day again.`,
                              `${X.name}'s bullpen today was sharp, full effort, and the arm feels good. Ready to start again.`,
                              `${X.name} is ready for the rotation: a full bullpen today with no trouble.`]),
                has: 'is the weakest starter in the rotation' },
    bullpen:  { where: 'in the bullpen', bench: 'the pitcher bench',
                ready: pickV([`${X.name} threw a clean side session today, no restrictions, and is ready to pitch out of the pen again.`,
                              `${X.name}'s side session today was clean. Ready for the bullpen again.`,
                              `${X.name} is good to go out of the pen: a clean side session today, no restrictions.`]),
                has: 'is the weakest arm in the bullpen right now' },
  }[spot.kind];
  const vote = diff >= -1
    ? pickV([`My vote: ${X.name} back ${K.where}, ${Y.name} to ${K.bench}.`, `I'd put ${X.name} back ${K.where} and move ${Y.name} to ${K.bench}.`, `${X.name} back ${K.where} is what I'd do; ${Y.name} goes to ${K.bench}.`])
    : pickV([`Honestly, ${Y.name} has earned a longer look. ${X.name} can wait on ${K.bench} until the job opens up again.`,
             `${Y.name} has played well enough to keep it for now. I'd let ${X.name} wait on ${K.bench}.`,
             `I'd ride ${Y.name} a little longer. ${X.name} can wait on ${K.bench} for an opening.`]);
  const when = When.untilFull(game.gameTime, atMs);
  const card = _rosterCard(state, {
    cardId: 'lineup_return', tag: 'LINEUP', sender, avatar: spot.kind === 'lineup' ? '🏏' : '⚾', type: 'normal',
    _rosterKey: `lineup:${X.id}:${_nudgeEpisode(X)}:${n}`, _targetPlayerId: X.id, _spotKind: spot.kind, _nudge: n,
    subject: pickV([`Get ${X.name} back ${K.where}?`, `${X.name} is ready to go`, `${X.name} back ${K.where}?`]),
    preview: `${Y.name} ${K.has}.`,
    body: `${K.ready} ${Y.name} (OVR ${Y.ovr}${yLine ? `, ${yLine}` : ''}) ${K.has}; ${X.name} is OVR ${X.ovr}${xLine ? `, ${xLine}` : ''}.`
        + ` ${vote} ${pickV(STAFF_CLOSE)} ${spot.kind === 'lineup' ? `The lineup for ${when} locks at first pitch.` : `Our next game is ${when}.`}`,
    yesLabel: `Put ${X.name} back ${K.where}`,
    noLabel: `Keep ${Y.name} ${K.where}`,
    expiresAtMs: game.gameTime,
    _raw: { onYes: 'lineup_restore', onNo: 'lineup_keep', onAuto: 'lineup_auto' },
    _autoLabel: `No answer — ${Y.name} stayed ${K.where}`,
  });
  return _deliverAt(card, atMs);
}


/** Players back from an injury who haven't got their spot back, and haven't been asked twice. */
export function _lineupNudges(atMs) {
  let state = StateManager.get();
  let delivered = 0;
  const u = state.userTeam;
  const seated = new Set([...(u.lineupSlots || []).map(sl => sl.playerId).filter(Boolean), ...(u.rotation?.order || []),
                          ...(u.rosterIds || []).filter(id => state.players[id]?.group === PLAYER_GROUP.BULLPEN)]);
  const queue = new Set(state.ilReturnQueue || []);
  for (const id of u.rosterIds || []) {
    const p = state.players[id];
    if (!p?._lostSlot || seated.has(id) || queue.has(id) || !isAvailable(p) || p.group === PLAYER_GROUP.IL) continue;
    const prefix = `lineup:${id}:${_nudgeEpisode(p)}:`;
    const mine = [...withHistory(state), ...(state.scheduledCards || [])].filter(c => (c._rosterKey || '').startsWith(prefix));   // r292 §122.174 with the history
    // r279 §122.158 asked once an episode: a reminder is the message's own follow-up (FollowUps), no second ask
    if (mine.length) continue;
    // A little after the news, and well before our next first pitch.
    const g = _nextUserGame(state, atMs);
    let at = atMs + _randBetween(20, 50) * 60_000;
    if (g && at > g.gameTime - 30 * 60_000) at = Math.max(atMs, g.gameTime - 30 * 60_000);
    if (_deliverLineupNudge(state, p, 1, at)) delivered++;
    state = StateManager.get();
  }
  return delivered;
}


/**
 * r196 §122.73 when the staff looks at the roster: 4 hours after our last game (3 after the takeover,
 * before there's been one). The roster clock makes it an event of its own (GameEngine, 'staff'), so the
 * rest and roster-advice watches decide at that moment — once — and never at whenever the clock happened
 * to run next. (They decided at every look: with the app open the clock ran every few minutes, and a
 * spacing gate that opened at 6:22 let one message through that a closed app, next looking at 9:24, gave
 * to the other.)
 */
export function staffLookAt(st) {
  const u = st?.userTeam;
  return Math.max((u?._lastGameAt ?? -Infinity) + 4 * 3600_000, (u?._takeoverAt ?? -Infinity) + 3 * 3600_000);
}

/** True once per look for a watch (`key`: its state), from the look on; marks it looked. */
function _staffLooks(st, atMs, key) {
  const look = staffLookAt(st);
  if (!Number.isFinite(look) || atMs < look || (st[key]?.lookAt ?? -Infinity) >= look) return false;
  StateManager.mutate(s => { s[key] = { ...(s[key] || {}), lookAt: look }; });
  return true;
}


/**
 * r162 §122.34 the staff's roster suggestions: a better bat on the bench (the hitting coach), a better
 * arm on the pitcher bench (the pitching coach), a young player who'd grow with regular playing time
 * (the scouting director). A decision: make the change, or "I have a plan" — then quiet for that
 * pairing until something changes (ROSTER_ADVICE). Never a pile-up: one open at a time, two days
 * apart, never within half a day of a rest message (nor while one waits).
 */
export function _adviceWatch(atMs) {
  const st = StateManager.get(), u = st.userTeam;
  if (!u?.lineupSlots?.length || ![PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK, PHASE.POSTSEASON].includes(st.phase)) return 0;
  if (!_staffLooks(st, atMs, 'adviceWatch')) return 0;   // r196 once, at the staff's look
  const cur = st.schedule?.[st.currentGameIndex];
  if (cur && !cur._committed && Number.isFinite(cur.gameTime) && cur.gameTime <= atMs && !cur.cancelled) return 0;   // (between games)
  const W = st.adviceWatch || {};
  if (atMs - (W.lastAt ?? -Infinity) < ROSTER_ADVICE.gapMs) return 0;
  const all = [...(st.inbox || []), ...(st.scheduledCards || [])];
  if (all.some(c => (c.cardId === 'roster_advice' || c.cardId === 'rest_ask') && !c.resolved)) return 0;
  if (all.some(c => c.cardId === 'rest_ask' && Math.abs((c.deliverAtMs ?? c.arrivedAtMs ?? 0) - atMs) < 12 * 3600_000)) return 0;
  const quiet = st.adviceQuiet || {};
  const cands = adviceFor(st, _adviceHeld(st, atMs));
  if (!cands.length) return 0;
  const a = cands[0];
  // (the moment is the situation's: after the last game or the takeover, and the spacing — not when
  //  the roster clock happened to look)
  return withDice(dice(diceSeed(st), 'advice', a.key, u._lastGameAt ?? u._takeoverAt ?? 0), () => {
    const answered = all.filter(x => x.cardId === 'roster_advice' || x.cardId === 'rest_ask').map(x => x.resolvedAtMs || 0);
    const from = Math.max((u._lastGameAt ?? -Infinity) + 4 * 3600_000, (u._takeoverAt ?? -Infinity) + 3 * 3600_000,
                          (W.lastAt ?? -Infinity) + ROSTER_ADVICE.gapMs, ...answered);
    const at = Number.isFinite(from) ? from + _randBetween(20, 50) * 60_000 : atMs;
    const card = _adviceCard(st, a, at);
    StateManager.mutate(s => { s.adviceWatch = { ...(s.adviceWatch || {}), lastAt: at, asked: { ...(s.adviceWatch?.asked || {}), [a.key]: at } }; });
    return _deliverAt(card, at) ? 1 : 0;
  });
}


/**
 * r166 the suggestions on hold at `atMs`: answered "I have a plan" (and nothing's changed), or asked
 * recently (`except`: one that's on its way or waiting — it doesn't hold itself back).
 */
export function _adviceHeld(st, atMs, except = null) {
  const W = st.adviceWatch || {}, quiet = st.adviceQuiet || {};
  return (a) => {
    if (a.key === except) return false;
    const q = quiet[a.key];
    if (q && q.stamp === adviceStamp(st, a) && atMs - q.atMs < ROSTER_ADVICE.quietMs && a.gap < q.gap + ROSTER_ADVICE.quietGrow) return true;   // "I have a plan"
    const asked = W.asked?.[a.key];
    return !!(asked && atMs - asked < ROSTER_ADVICE.samePairMs);
  };
}


/** The suggestion in the sender's own words (two ways each). */
function _adviceCard(st, a, at) {
  const staff = st.userTeam.coachingStaff || {};
  const person = (role) => (staff[role] && !staff[role].vacant ? staff[role].name : null);
  const IN = st.players[a.inId], OUT = a.outId ? st.players[a.outId] : null;
  const X = IN.name, Y = OUT?.name || '';
  // r326 §122.226 the numbers quoted are the ones the advice was decided on: a hitter's value at that spot (the bat and
  // the glove as the position weighs them, RosterAdvice inV/outV), an arm's OVR. Before, a hitter's OVR was quoted:
  // "only a little better today (71 to 74)" when the spot made it otherwise.
  const iv = a.inV ?? IN.ovr, ov = a.outV ?? OUT?.ovr;
  // r306 §122.200 the words from the message's own dice (not the world's), and the sender's tone with the GM
  const w = wordsFor(st, `advice:${a.key}:${at}`);
  const pickV = (xs) => say(xs, tone, w);
  let tone = 'neutral';
  const from = (...keys) => { for (const k of keys) { const n = k === 'manager' ? person('manager') : person(k); if (n) { tone = staffTone(st, k); return n; } } return null; };
  const age = computeAge(IN.dob, baseballYear(st));
  const spot = a.slot === 'rotation' ? 'the rotation' : a.slot === 'bullpen' ? 'the bullpen' : a.slot === 'DH' ? 'DH' : a.slot === 'OF' ? 'the outfield' : a.slot;
  let sender, avatar, subject, preview, body, yesLabel;
  if (a.kind === 'bat') {
    sender = from('hittingCoach', 'manager') || 'Front Office'; avatar = '🏏';
    subject = pickV([`${X} should be playing`, `${X} over ${Y} at ${a.slot}?`, `The better bat is sitting`, `A lineup thought: ${X}`]);
    preview = pickV([`The better bat is on the bench (${iv} to ${ov}).`, `${X} is ahead of ${Y}, ${iv} to ${ov}.`]);
    body = pickV([
      `${X} is the better hitter right now, ${iv} to ${ov}, yet sits on the bench while ${Y} plays ${spot}. I'd start ${X} there.`,
      `I've watched ${X} and ${Y} in the cage. ${X} is ahead (${iv} to ${ov}) and it isn't close. If it were up to me, ${X} plays ${spot} and ${Y} comes off the bench.`,
      `We've got the better bat on the bench: ${X} is ${iv} to ${Y}'s ${ov}. I'd put ${X} at ${spot} and let ${Y} come off the bench.`,
      `${Y} has been playing ${spot}, but ${X} is swinging it better (${iv} to ${ov}). I'd make the switch.`,
    ]);
    yesLabel = `Start ${X} at ${a.slot}`;
  } else if (a.kind === 'rotation' || a.kind === 'pen') {
    sender = from('pitchingCoach', 'manager') || 'Front Office'; avatar = '⚾';
    const where = a.kind === 'rotation' ? 'the rotation' : 'the bullpen';
    subject = pickV([`${X} belongs in ${where}`, `${X} for ${Y}?`, `A better arm is sitting`, `${where === 'the rotation' ? 'The rotation' : 'The bullpen'}: ${X} for ${Y}`]);
    preview = pickV([`A better arm is on the pitcher bench (${iv} to ${ov}).`, `${X} has the better stuff, ${iv} to ${ov}.`]);
    body = pickV([
      `${X} has better stuff than ${Y} right now (${iv} to ${ov}), yet isn't pitching. I'd put ${X} in ${where} and send ${Y} to the pitcher bench.`,
      `Watching the bullpen sessions, ${X} is the better arm (${iv} to ${ov}). I'd swap ${X} in for ${Y} in ${where}.`,
      `${X} is throwing better than ${Y} (${iv} to ${ov}) and isn't getting the ball. I'd make the swap in ${where}.`,
      `The better arm is sitting: ${X} over ${Y}, ${iv} to ${ov}. ${X} in ${where} is the move I'd make.`,
    ]);
    yesLabel = a.kind === 'rotation' ? `Put ${X} in the Rotation` : `Put ${X} in the Bullpen`;
  } else if (a.kind === 'stretch') {   // r167 §122.35 a reliever with a starter's stamina
    sender = from('pitchingCoach', 'manager') || 'Front Office'; avatar = '⚾';
    const need = Math.max(1, 3 - stretchOf(IN)), sta = IN.subRatings?.stamina ?? '—';
    subject = pickV([`${X} could start`, `Stretch ${X} out?`, `${X} as a starter?`]);
    preview = pickV([`The stamina is there (${sta}).`, `${X} has a starter's stamina (${sta}).`]);
    body = pickV([
      `${X} has a starter's stamina (${sta}) and the arm to match: ${X} is as good as anyone in the back of our rotation.`,
      `I keep looking at ${X} in short stints and thinking there's more there. The stamina (${sta}) says ${X} can go longer.`,
      `${X} isn't tiring in long relief, and the stamina (${sta}) backs it up. I think there's a starter in there.`,
    ]) + ` I'd stretch ${X} out: ${need === 1 ? 'one sim game' : `${need} sim games`}, a few days apart, and then three starts makes it official.`;
    yesLabel = 'Start the Sim Games';
  } else if (a.kind === 'to_pen') {   // r167 §122.35 a starter who can't go deep
    sender = from('pitchingCoach', 'manager') || 'Front Office'; avatar = '⚾';
    const stuff = IN.subRatings?.stuff ?? '—';
    subject = pickV([`${X} in the bullpen?`, `${X} isn't going deep`, `${X}'s starts are short`]);
    preview = pickV([`${a.ipPerStart} innings a start, with a reliever's stuff.`, `${X} is averaging ${a.ipPerStart} innings a start.`]);
    body = pickV([
      `${X} is averaging ${a.ipPerStart} innings a start and the bullpen is picking up the rest. The stuff (${stuff}) would play up in short bursts. I'd move ${X} to the bullpen and give the turn to someone who can go deeper.`,
      `Every fifth day we're asking the bullpen for four innings behind ${X} (${a.ipPerStart} a start). One or two innings at a time, ${X}'s stuff is a weapon. I'd make the move.`,
      `${X} gives us ${a.ipPerStart} innings a start, and the pen pays for it. In short relief, that stuff (${stuff}) plays. I'd move ${X} to the bullpen.`,
    ]);
    yesLabel = `Move ${X} to the Bullpen`;
  } else if (a.kind === 'cover') {   // r166 §122.35 a thin spot the Bench Coach could cover by teaching
    sender = _benchCoach(st); tone = staffTone(st, 'benchCoach'); avatar = '🧢';
    const at = { C: 'catcher', '1B': 'first', '2B': 'second', '3B': 'third', SS: 'short', OF: 'the outfield' }[a.slot] || a.slot;
    const starter = st.players[(st.userTeam.lineupSlots || []).find(sl => sl.slot === a.slot)?.playerId];
    const sName = starter?.name || 'the starter';
    subject = pickV([`Nobody behind ${sName} at ${a.slot}`, `Cover for ${a.slot}`, `We're thin at ${a.slot}`]);
    preview = `If ${sName} goes down, nobody on the bench plays ${at}.`;
    body = pickV([
      `If ${starter?.name || 'our starter'} goes down, nobody on the bench plays ${at}, and whoever we put there is out of position.`,
      `We're thin at ${a.slot}: ${sName} and nobody behind.`,
      `There's no backup at ${a.slot}. One injury to ${sName} and we're playing someone out of position.`,
    ]) + ` ${X} is the one I'd teach: ${a.difficulty === 'easy' ? `it's an easy move for ${X}` : a.difficulty === 'C' ? `catching is a long road for anyone, but ${X} is the best bet we have` : `it's a step up for ${X}, but doable`}. Extra reps in practice, no time away, no cost.`;
    yesLabel = `Teach ${X} ${a.slot}`;
  } else {
    sender = from('scoutingDirector') || 'Scouting Director'; avatar = '📈';
    const reps = a.slot === 'rotation' ? 'regular starts' : 'regular at-bats';
    subject = pickV([`${X} needs to play`, `Playing time for ${X}`, `${X}'s development`]);
    preview = `${age} years old, and ${ov - iv <= 1 ? 'right with' : 'not far behind'} ${Y}.`;
    body = pickV([
      `${X} is ${age} and still growing, and the growing happens in games. ${Y} is only a little better today (${ov} to ${iv}). With ${reps} now, ${X} should come out of the winter a better player than sitting would make ${X}.`,
      `A thought from the development side: ${X} (${age}) would get more out of this year with ${reps}${a.slot === 'rotation' ? '' : ` at ${spot}`}. ${Y} has the edge today, ${ov} to ${iv}, but young players who sit grow slower.`,
      `At ${age}, ${X} is still growing and needs ${reps}${a.slot === 'rotation' ? '' : ` at ${spot}`} more than ${Y} does. The gap today is small (${ov} to ${iv}); next year it could be the other way.`,
    ]);
    yesLabel = a.slot === 'rotation' ? `Put ${X} in the Rotation` : `Start ${X} at ${a.slot}`;
  }
  body += ` ${pickV(STAFF_CLOSE)}`;
  return _rosterCard(st, {
    cardId: 'roster_advice', tag: 'LINEUP', sender, avatar, type: 'normal',
    _rosterKey: `advice:${a.key}`, _targetPlayerId: a.inId, _playerIds: a.outId ? [a.outId] : [], _advice: a,
    subject, preview, body,
    yesLabel, noLabel: 'I Have a Plan',
    yesMsg: a.kind === 'cover' ? `I'll start with ${X} at ${a.slot} tomorrow.` : a.kind === 'stretch' ? `${X} throws the first sim game tomorrow.`
          : a.kind === 'to_pen' ? `Done. ${X} is in the bullpen, and the turn goes to the next starter.` : `Done. ${X} is in, and ${Y} ${a.slot === 'rotation' || a.slot === 'bullpen' ? 'goes to the pitcher bench' : 'comes off the bench'}.`,
    // (every version keeps the promise: the suggestion stays quiet unless something changes)
    noMsg: say([`Understood. You have your reasons; I'll leave it unless something changes.`, `Fine by me. I won't bring it up again unless something changes.`, `Got it. I'll leave it alone unless something changes.`,
                { tone: 'cool', text: 'Noted. I\'ll leave it unless something changes.' }, { tone: 'cool', text: 'Understood. Not again unless something changes.' }], tone, w),
    expiresAtMs: at + ROSTER_ADVICE.expireMs,
    _raw: { onYes: 'advice_move', onNo: 'advice_quiet', onAuto: null },
    _autoLabel: 'No answer',
  });
}


/**
 * r161 who starts for us at `atMs` by the rotation — the one in turn, or the next who has had his four
 * days (the sim's rule) — skipping `skipId` (who'd take the turn if that one sat).
 */
export function _nextStarter(team, players, atMs, skipId = null) {
  const order = team?.rotation?.order || [];
  const n = order.length;
  for (let k = 0; k < n; k++) {
    const id = order[((team.rotation.currentIndex || 0) + k) % n];
    const p = players[id];
    if (id !== skipId && p && isAvailable(p) && starterRested(p, atMs)) return id;
  }
  return null;
}


/** r243 §122.122 who starts the next game as things stand (rested, in turn): an id, or null. */
export function nextStarterId(state, atMs) {
  return _nextStarter(state.userTeam, state.players || {}, atMs);
}


/**
 * r243 §122.122 the GM took the starter who was next up out of the rotation (to the pitcher bench or the bullpen):
 * the pitching coach says who starts that game now (the next rested starter in turn), and offers to fix it —
 * put that pitcher back in line, or start a rested starter from the pitcher bench in the open turn. Leaving it
 * is the GM's other answer. With nothing to offer, a notice. Withdrawn when the game starts or the pitcher is back.
 */
export function deliverNextStarterCard(benchedId, gameTime, atMs) {
  const st = StateManager.get();
  const players = st.players || {}, u = st.userTeam;
  const B = players[benchedId];
  const g = (st.schedule || []).find(x => x.gameTime === gameTime);
  if (!B || !g) return null;
  const key = `nextsp:${gameTime}:${benchedId}`;
  if (_cardsWithKey(st, key).some(c => !c.resolved)) return null;
  const staff = u.coachingStaff || {};
  const sender = (!staff.pitchingCoach?.vacant && staff.pitchingCoach?.name) || _managerName(st);
  const X = players[_nextStarter(u, players, gameTime)] || null;
  const order = u.rotation?.order || [];
  const room = order.length < ROSTER_LIMITS.STARTING_PITCHERS;
  const rested = (p) => p && isAvailable(p) && starterRested(p, gameTime);
  const choices = [];
  if (room && rested(B) && (u.rosterIds || []).includes(B.id)) choices.push({ key: 'back', label: `Put ${B.name} back in line`, sub: `${B.name} starts it, as planned` });
  if (room) {
    (u.rosterIds || []).map(id => players[id])
      .filter(p => p && p.id !== B.id && p.group === PLAYER_GROUP.PITCHER_BENCH && pitchRoles(p).includes('SP') && rested(p))
      .sort((a, b) => b.ovr - a.ovr).slice(0, 2)
      .forEach(p => choices.push({ key: `pick:${p.id}`, label: `Start ${p.name}`, sub: `From the pitcher bench, OVR ${p.ovr}: into the open turn, next up` }));
  }
  const when = When.untilFull(g.gameTime, atMs);
  const vs = `${g.isHome ? 'against' : 'at'} the ${g.opponent}`;
  const who = X ? `${X.name} is up next: ${when} ${vs}, rested and in turn.` : `Nobody left in the rotation is rested for ${when} ${vs}.`;
  const fill = room ? ' If the open turn is still open at the deadline, it gets filled, and that pitcher slots in behind.' : '';
  const orList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);
  const benchNames = choices.filter(c => c.key !== 'pick' && c.key.startsWith('pick:')).map(c => c.label.replace(/^Start /, ''));
  const fixBits = [
    ...(choices.some(c => c.key === 'back') ? [`put ${B.name} back in line`] : []),
    ...(benchNames.length ? [`start ${orList(benchNames)} from the bench`] : []),
  ];
  const fixes = fixBits.length ? ` If you'd rather, I can ${fixBits.join(', or ')}.` : '';
  const fields = {
    cardId: 'next_starter', tag: 'ROTATION', sender, avatar: '⚾', type: 'normal',
    _rosterKey: key, _targetPlayerId: B.id, _nextspGame: g.gameTime,
    subject: X ? `${X.name} starts ${When.untilDay(g.gameTime, atMs)}` : `Nobody rested for ${When.untilDay(g.gameTime, atMs)}`,
    preview: `With ${B.name} out of the rotation, ${X ? `${X.name} is up next` : 'nobody rested is in line'}.`,
    body: `With ${B.name} out of the rotation, ${who}${fill}${fixes}`,
  };
  if (!choices.length) return _deliverNotice(key, fields, atMs);
  return _deliverAt(_rosterCard(st, {
    ...fields,
    _choices: choices, _noRec: true,
    yesLabel: choices[0].label, noLabel: X ? `Leave it: ${X.name} starts` : 'Leave it',
    autoResolve: 'no', expiresAtMs: g.gameTime - 10 * 60_000,
    _raw: { onYes: 'nextsp_fix', onNo: null, onAuto: null },
    _autoLabel: X ? `No answer — ${X.name} started` : 'No answer — left as it was',
  }), atMs);
}


/**
 * r160 §122.32 the rest watch: a regular in our lineup wearing down → one of the
 * staff writes, a decision (give the player the next game off, or not). Our
 * lineup is the GM's: the manager only sits the player when the message went
 * unanswered and the player is worn down. Who writes fits the case — about a
 * catcher, the manager or the pitching coach (who'd notice the framing and the
 * blocks); about a tired bat, the hitting coach; about one worn down, the team
 * physician; otherwise the manager. Never a pile-up (REST_WATCH): one open at a
 * time, a gap between any two, the same player not again for days (unless now
 * worn down), and not the day the staff already asked about a lineup spot.
 */
export function _restWatch(atMs) {
  const st = StateManager.get(), u = st.userTeam;
  if (!u?.lineupSlots?.length || ![PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK, PHASE.POSTSEASON].includes(st.phase)) return 0;
  if (!_staffLooks(st, atMs, 'restWatch')) return 0;   // r196 once, at the staff's look
  // (not while one of our games is on: the staff writes between games)
  const cur = st.schedule?.[st.currentGameIndex];
  if (cur && !cur._committed && Number.isFinite(cur.gameTime) && cur.gameTime <= atMs && !cur.cancelled) return 0;
  const W = st.restWatch || {};
  if (atMs - (W.lastAt ?? -Infinity) < REST_WATCH.gapMs) return 0;
  const all = [...(st.inbox || []), ...(st.scheduledCards || [])];
  if (all.some(c => String(c._rosterKey || '').startsWith('rest:') && !c.resolved)) return 0;
  if (all.some(c => c.cardId === 'lineup_return' && (!c.resolved || Math.abs((c.deliverAtMs ?? c.arrivedAtMs ?? 0) - atMs) < 12 * 3600_000))) return 0;
  if (all.some(c => c.cardId === 'roster_advice' && Math.abs((c.deliverAtMs ?? c.arrivedAtMs ?? 0) - atMs) < 12 * 3600_000)) return 0;   // r162
  const game = _nextUserGame(st, atMs);
  if (!game) return 0;
  const latest = game.gameTime - REST_WATCH.leadMs;
  if (latest < atMs) return 0;   // (too close to first pitch — a doubleheader's second game)
  const cands = [];
  u.lineupSlots.forEach((sl) => {
    const p = sl.playerId ? st.players[sl.playerId] : null;
    if (!p || p.teamId !== 'user' || ['SP', 'RP'].includes(p.pos) || !isAvailable(p)) return;
    const w = Development.wearOf(p);
    const catcher = sl.slot === 'C';
    if (w.wear < (catcher ? REST_WATCH.catcherAt : REST_WATCH.hitterAt)) return;
    if (pushing(st) && !w.worn) return;   // r364 §122.265 we push the regulars: no routine rest days (worn down still asks)
    const last = W.byPlayer?.[p.id];
    if (last && atMs - last.atMs < REST_WATCH.samePlayerMs && !(w.worn && !last.worn)) return;
    const sub = Development.fillInFor(st, u, p);
    if (!sub) return;
    cands.push({ p, w, catcher, sub, slot: sl.slot });
  });
  // r161 §122.33 the arms: the next game's starter (his workload as of first pitch — the pitching coach
  // would skip his turn) and the relievers (two days down).
  const next = _nextStarter(u, st.players, game.gameTime);
  for (const id of u.rosterIds || []) {
    const p = st.players[id];
    if (!p || p.teamId !== 'user' || !['SP', 'RP'].includes(p.pos) || !isAvailable(p)) continue;
    const starter = (u.rotation?.order || []).includes(id);
    if (starter ? id !== next : p.group !== PLAYER_GROUP.BULLPEN) continue;
    const w = Development.wearOf(p, game.gameTime);
    if (w.wear < REST_WATCH.pitcherAt) continue;
    const last = W.byPlayer?.[p.id];
    if (last && atMs - last.atMs < REST_WATCH.samePlayerMs && !(w.worn && !last.worn)) continue;
    const sub = starter ? st.players[_nextStarter(u, st.players, game.gameTime, id)] : null;
    if (starter && !sub) continue;   // (nobody to take the turn)
    cands.push({ p, w, catcher: false, arm: starter ? 'starter' : 'reliever', sub, slot: null });
  }
  if (!cands.length) return 0;
  cands.sort((a, b) => (b.w.worn - a.w.worn) || (b.catcher - a.catcher) || (b.w.wear - a.w.wear));
  const c = cands[0];
  // (its moment and its words are the situation's — the game before and the one it's about — never
  //  when the roster clock happened to look, so the message lands the same with the app open or closed)
  return withDice(dice(diceSeed(st), 'rest', c.p.id, u._lastGameAt ?? 0, game.index), () => {
    // After the last game (first pitch + a game), and no sooner than the spacing allows; a moment the
    // roster clock reaches late (the app closed) still lands then. Never before the GM answered an
    // earlier rest message, nor within half a day of the staff's lineup-spot message.
    const lastRest = all.filter(x => x.cardId === 'rest_ask' || x.cardId === 'lineup_return')
      .map(x => (x.cardId === 'lineup_return' ? (x.resolvedAtMs || x.expiresAtMs || 0) + 12 * 3600_000 : x.resolvedAtMs || 0));
    const prev = W.byPlayer?.[c.p.id];
    const from = Math.max((u._lastGameAt ?? atMs) + 4 * 3600_000, (W.lastAt ?? -Infinity) + REST_WATCH.gapMs,
      prev && !(c.w.worn && !prev.worn) ? prev.atMs + REST_WATCH.samePlayerMs : -Infinity, ...lastRest);
    const at = Math.min(latest, from + _randBetween(20, 50) * 60_000);
    return _restDeliver(st, c, game, at);
  });
}


function _restDeliver(st, c, game, at) {
  const card = _restCard(st, c, game, at);
  StateManager.mutate(s => {
    s.restWatch = { ...(s.restWatch || {}), lastAt: at, byPlayer: { ...(s.restWatch?.byPlayer || {}), [c.p.id]: { atMs: at, worn: c.w.worn } } };
  });
  return _deliverAt(card, at) ? 1 : 0;
}


/** The rest message itself: who writes it and how (two ways each, so they don't read the same). */
function _restCard(st, cand, game, at) {
  if (cand.arm) return _armRestCard(st, cand, game, at);
  const { p, w, catcher, sub, slot } = cand;
  const staff = st.userTeam.coachingStaff || {};
  const person = (role) => (staff[role] && !staff[role].vacant ? staff[role].name : null);
  const mgr = person('manager'), pc = person('pitchingCoach'), hc = person('hittingCoach');
  const X = p.name, B = sub.name, n = Math.max(w.straight, 1);
  const when = When.untilFull(game.gameTime, at), day = When.untilDay(game.gameTime, at);
  const subC = canPlay(sub, 'C');   // r163 Positions
  const where = slot === 'C' ? 'catch' : slot === 'DH' ? 'DH' : `play ${slot === 'OF' ? 'the outfield' : slot}`;
  const cover = catcher && !subC ? `We don't carry another catcher, so ${B} would catch, out of position.` : `${B} can ${where}.`;
  // r328 the cover in versions too (two asks about one player a week apart read alike on the facts alone)
  const covers = catcher && !subC
    ? [cover, `${B} would have to catch, out of position: we don't carry another catcher.`, `Without another catcher on the roster, ${B} catches that day, out of position.`]
    : [cover, `${B} could ${where} that day.`, `If ${X} sits, ${B} would ${where}.`, `${B} is ready to ${where}.`];
  // r306 §122.200 the words (and who writes, of two who could) from the message's own dice, not the world's
  const ww = wordsFor(st, `rest:${p.id}:${game.index}:${game.gameTime}`);
  const v = ww() < 0.5 ? 0 : 1;
  // Who writes: about one worn down, the physician; about a catcher, the manager or the pitching coach;
  // about a tired bat, the hitting coach; else the manager (whoever's chair is filled).
  const role = w.worn ? 'physician' : catcher ? (pc && (v === 1 || !mgr) ? 'pitchingCoach' : 'manager') : (w.tired && hc ? 'hittingCoach' : 'manager');
  const tone = role === 'physician' ? 'neutral' : staffTone(st, role);
  const pickV = (xs) => say(xs, tone, ww);
  // The manager steps in only for one worn down, and only with no answer by first pitch.
  const autoSit = w.worn;
  const mgrSits = autoSit ? (role === 'manager' ? ` If I don't hear from you by first pitch, I'll sit ${X} myself.`
                                                : ` If there's no answer by first pitch, ${mgr || 'the manager'} will sit ${X}.`) : '';
  // r317 §122.212 the words through the season's memory (MessageParts.composeText): each voice its own set of
  // versions, so a send doesn't read alike an earlier one; the cover and the manager's step are the facts, outside
  let sender, avatar, words;
  if (role === 'physician') {
    sender = 'Team Physician'; avatar = '🩺';
    words = composeText(st, at, { id: 'rest_ask:physician', was: lastSitAsk(st, p.id, at), from: 'dept:physician', body: `{@say}{@last} {@cover}${mgrSits}`,
      subject: [`${X} is worn down`, `A day for ${X}`, `${X}'s workload`, `${X} needs a day`, `Rest for ${X}`],
      preview: [`${n} straight starts without a real day off.`, `${n} starts in a row, and it shows.`, `${n} in a row, and the body is tired.`],
      parts: { last: sitLastPart(X), cover: covers, say: [
        `${X} is worn down: ${n} straight starts without a real day off. This is when hamstrings and obliques go. I'd sit ${X} ${when}.`,
        `I've been watching ${X}'s workload: ${n} starts in a row, and the body is showing it. Worn-down players get hurt. My advice is a day off ${when}.`,
        `${n} straight starts, and ${X} is running on fumes. That's when the soft-tissue injuries come. I'd give ${X} the day ${when}.`,
        `The treatment room tells the story on ${X}: ${n} starts without a break, and everything's tight. I'd rest ${X} ${when}.`,
        `${X} has gone ${n} games without a day. I see this pattern before pulls and strains, so I'm recommending rest ${when}.`,
      ] } });
  } else if (role === 'pitchingCoach') {
    sender = pc; avatar = '⚾';
    words = composeText(st, at, { id: 'rest_ask:pitchingCoach', was: lastSitAsk(st, p.id, at), from: 'staff:pitchingCoach', body: `{@say}{@last} {@cover}${mgrSits} {@close}`,
      subject: [`${X} needs a day`, `${X} behind the plate`, `A fresh catcher for the staff`, `A day for our catcher`, `${X}'s legs`],
      preview: [`${n} straight behind the plate.`, `${n} in a row behind the plate.`, `${X} has caught ${n} straight.`],
      parts: { last: sitLastPart(X), cover: covers, say: [
        `${X} has caught ${n} straight. My pitchers notice when a catcher's legs go: the low strikes stop getting framed and the blocks get slow. Give ${X} a day off ${when} and the pitchers get a fresh catcher back.`,
        `That's ${n} in a row behind the plate for ${X}. I'd like ${X} fresh for the next turn through our rotation, so I'm asking for a day off ${when}.`,
        `${n} straight behind the plate is a lot. The framing is slipping, and my pitchers feel it. A day for ${X} ${when} would help all of us.`,
        `My pitchers are losing low strikes, and it's because ${X} is tired: ${n} straight in the crouch. A day off ${when}, please.`,
        `${X} won't say it, but ${n} games behind the plate in a row shows in the blocking. I'd rest ${X} ${when} for the staff's sake.`,
      ], close: STAFF_CLOSE } });
  } else if (role === 'hittingCoach') {
    sender = hc; avatar = '🏏';
    words = composeText(st, at, { id: 'rest_ask:hittingCoach', was: lastSitAsk(st, p.id, at), from: 'staff:hittingCoach', body: `{@say}{@last} {@cover}${mgrSits} {@close}`,
      subject: [`${X}'s bat has slowed`, `A day for ${X}?`, `${X} is a step late`, `${X}'s timing`, `${X} needs a reset`],
      preview: [`${n} straight starts. The swing is a step late.`, `${n} in a row, and the bat is slower.`, `${X} is late on fastballs.`],
      parts: { last: sitLastPart(X), cover: covers, say: [
        `${X} has started ${n} straight and the bat has slowed down. The swing is fine; it's legs and hands. A day off ${when} clears it.`,
        `I'm seeing late swings from ${X}. ${n} starts in a row will do that. One day out of the lineup ${when} and the timing comes back.`,
        `${X} is fouling off pitches that used to be line drives. That's ${n} straight starts talking. A day off ${when} and the bat speed comes back.`,
        `The cage work says ${X} is fine; the games say tired. ${n} straight starts. I'd give ${X} ${when} off to reset.`,
        `${X} is chasing more and squaring up less, which is what ${n} games in a row looks like. A day ${when} would fix it.`,
      ], close: STAFF_CLOSE } });
  } else {
    sender = mgr || 'Front Office'; avatar = '📋';
    words = composeText(st, at, { id: catcher ? 'rest_ask:manager:catcher' : 'rest_ask:manager', was: lastSitAsk(st, p.id, at), from: 'staff:manager', body: `{@say}{@last} {@cover} {@close}${mgrSits}`,
      subject: catcher ? [`A day for ${X}?`, `${X} could use a day`, `Resting ${X}`, `${X} behind the plate`, `Our catcher needs a day`]
                       : [`${X} could use a day`, `A day off for ${X}?`, `Resting ${X}`, `${X} is tired`, `A breather for ${X}`],
      preview: catcher ? [`${n} straight behind the plate.`, `${n} in a row catching.`, `${X} has caught ${n} straight.`]
                       : [`${n} straight starts.`, `${n} in a row for ${X}.`, `${X} hasn't had a day in a while.`],
      parts: { last: sitLastPart(X), cover: covers, say: catcher ? [
        `${X} has caught ${n} straight and it's starting to show: slower out of the crouch, a step late on the blocks. I'd like to give ${X} a full day ${when}.`,
        `That's ${n} games in a row behind the plate for ${X}. I'd rather give ${X} a day now than lose the bat for a week later. I'd sit ${X} ${when}.`,
        `${n} straight behind the plate. ${X} won't ask for a day, so I'm asking for ${X}: ${when}.`,
        `Catchers need their days, and ${X} is due: ${n} straight. I'd sit ${X} ${when}.`,
        `${X}'s knees have had ${n} games in a row. One day off ${when} keeps ${X} fresh for the next stretch.`,
      ] : [
        `${X} has started ${n} straight and is starting to wear down. Better a day off now than a slump later: I'd like to give ${X} the day ${when}.`,
        `${n} starts in a row for ${X}. Nothing's wrong yet, but this is when I like to get ahead of it. I'd sit ${X} ${when}.`,
        `${X} has played ${n} straight. A day ${when} now saves us a week later.`,
        `I'd like to get ${X} a breather ${when}. ${n} straight starts, and the legs are starting to go.`,
        `Everybody needs a day, and ${X} hasn't had one in ${n} games. ${when.charAt(0).toUpperCase() + when.slice(1)} looks like the time.`,
      ], close: STAFF_CLOSE } });
  }
  const { subject, preview, body } = words || { subject: `A day for ${X}`, preview: `${n} straight starts.`, body: `I'd give ${X} a day off ${when}. ${cover}${mgrSits}` };
  return _rosterCard(st, {
    cardId: 'rest_ask', tag: 'LINEUP', sender, avatar, type: 'normal', _gmReason: 'roster',   // (r407 a rest day is who plays: the GM's, named, since the words can talk practice)
    _rosterKey: `rest:${p.id}:${game.index}:${game.gameTime}`, _targetPlayerId: p.id, _playerIds: [sub.id], _restWorn: !!w.worn,
    _restGame: { index: game.index, gameTime: game.gameTime },   // (our games have no id: the index, and the time — a game moved by weather is a new question)
    subject, preview, body, ...(words ? { _parts: words._parts, _partsId: words._partsId, _from: words._from, ...(words._partsRound ? { _partsRound: words._partsRound } : {}) } : {}),
    yesLabel: `Sit ${X} ${day === 'today' ? 'Today' : day === 'tomorrow' ? 'Tomorrow' : 'Next Game'}`,
    noLabel: `Keep ${X} In`,
    yesMsg: pickV([`Done. ${X} gets the day and ${B} is in.`, `${X} sits; ${B} plays.`, `Done. ${B} is in for ${X}.`]),
    noMsg: pickV([`Understood. ${X} plays.`, `Got it. ${X} stays in.`, { tone: 'cool', text: `Fine. ${X} plays.` }]),
    expiresAtMs: game.gameTime - 10 * 60_000,
    _raw: { onYes: 'day_off', onNo: null, onAuto: autoSit ? 'rest_auto' : null },
    _autoLabel: autoSit ? `No answer — ${mgr || 'the manager'} sat ${X}` : `No answer — ${X} played`,
  });
}


/**
 * r161 §122.33 the pitching coach (the physician about an arm worn down) on one of our arms: skip the
 * next start (the next man in the rotation takes the turn), or two days down for a reliever.
 */
function _armRestCard(st, { p, w, arm, sub }, game, at) {
  const staff = st.userTeam.coachingStaff || {};
  const person = (role) => (staff[role] && !staff[role].vacant ? staff[role].name : null);
  const mgr = person('manager'), pc = person('pitchingCoach');
  const X = p.name, starter = arm === 'starter';
  const when = When.untilFull(game.gameTime, at), day = When.untilDay(game.gameTime, at);
  const recent = (p.arm || []).filter(o => o.at <= at && game.gameTime - o.at < 7 * 86_400_000);
  const starts = (p.arm || []).filter(o => o.start).slice(-3);
  const deep = starts.length ? Math.round(starts.reduce((a, o) => a + o.outs, 0) / starts.length / 3) : 0;
  // r306 §122.200 the words from the message's own dice, and the sender's tone with the GM
  const ww = wordsFor(st, `rest:${p.id}:${game.index}:${game.gameTime}`);
  const role = w.worn ? 'physician' : pc ? 'pitchingCoach' : 'manager';
  const tone = role === 'physician' ? 'neutral' : staffTone(st, role);
  const pickV = (xs) => say(xs, tone, ww);
  const autoSit = w.worn;
  const what = starter ? `skip ${X}'s start` : `give ${X} two days down`;
  const mgrSits = autoSit ? (role === 'manager' ? ` If I don't hear from you by first pitch, I'll ${what} myself.`
                                                : ` If there's no answer by first pitch, ${mgr || 'the manager'} will ${what}.`) : '';
  const cover = starter ? `${sub.name} can take the turn instead, and the rotation moves up a day behind.` : '';
  const many = recent.length >= 2;
  const used = many ? `pitched ${recent.length} times in the last week` : 'carried a heavy load lately';
  // r317 §122.212 the words through the season's memory (MessageParts.composeText), each voice and arm its own set
  let sender, avatar, words;
  const closeRef = role === 'physician' ? '' : ' {@close}';
  if (role === 'physician') {
    sender = 'Team Physician'; avatar = '🩺';
    const load = starter ? `the innings have piled up, ${deep ? `about ${deep} a start lately` : 'start after start'}` : used;
    words = composeText(st, at, { id: `rest_ask:arm:physician:${arm}`, was: lastSitAsk(st, p.id, at), from: 'dept:physician',
      body: `{@say}{@last} My advice is to ${what}${starter ? '' : ` starting ${day === 'today' ? 'today' : 'with the next game'}`}. ${cover}${mgrSits}`,
      subject: [`${X}'s arm is worn down`, `${X}'s arm needs rest`, `A worn arm: ${X}`, `${X}'s arm`],
      preview: starter ? ['The workload has caught up with the arm.', 'The innings have piled up.', 'A tired arm.']
                       : many ? [`Pitched ${recent.length} times in the last week.`, `${recent.length} outings in a week.`, 'A tired arm.'] : ['A heavy load lately.', 'The arm is tired.', 'A worn arm.'],
      parts: { last: sitLastPart(X), say: [
        `${X}'s arm is worn down: ${load}. Tired arms are the ones that get hurt.`,
        `The arm is tired: ${X} has ${starter ? `piled up the innings${deep ? `, about ${deep} a start` : ''}` : used}. That's when elbows and shoulders go.`,
        `${X} has ${starter ? 'carried a starter\'s load' : used}, and the arm is telling us. I don't want to wait for it to get worse.`,
        `I examined ${X}'s arm today. It's sore in the way that comes before an injury: ${load}.`,
      ] } });
  } else {
    sender = role === 'manager' ? (mgr || 'Front Office') : pc; avatar = role === 'manager' ? '📋' : '⚾';
    const fromKey = role === 'manager' ? 'staff:manager' : 'staff:pitchingCoach';
    if (starter) {
      words = composeText(st, at, { id: `rest_ask:arm:${role}:starter`, was: lastSitAsk(st, p.id, at), from: fromKey, body: `{@say}{@last} ${cover}${closeRef}${mgrSits}`,
        subject: [`Skip ${X}'s start?`, `${X} could use a turn off`, `An extra day for ${X}?`, `${X}'s next start`],
        preview: deep ? [`About ${deep} innings a start lately.`, `${X} has been going ${deep} a start.`, 'The workload is building.'] : ['The workload is building.', 'The arm is carrying a lot.', 'A turn off?'],
        parts: { last: sitLastPart(X), say: [
          `${X} has been going deep${deep ? `, about ${deep} innings a start` : ''}, and the arm is carrying it: the fastball is a tick short late and the slider is flattening out. I'd skip the start ${when} and let the arm catch up.`,
          `The workload is catching up with ${X}. Nothing's hurt, but the bullpen sessions have been flat. One turn off now saves us a month on the shelf later.`,
          `${X}'s velocity dips after the fourth inning now, and the side sessions have been short. I'd push the start ${when} back and give the arm a breather.`,
          `I'd like to give ${X} an extra day: the stuff isn't as crisp, and that's how it starts. Skip the turn ${when} and we get the good version back.`,
        ], close: STAFF_CLOSE } });
    } else {
      words = composeText(st, at, { id: `rest_ask:arm:${role}:reliever`, was: lastSitAsk(st, p.id, at), from: fromKey, body: `{@say}{@last}${closeRef}${mgrSits}`,
        subject: [`${X} needs a breather`, `Two days for ${X}?`, `Resting ${X}'s arm`, `${X}'s arm`],
        preview: many ? [`Pitched ${recent.length} times in the last week.`, `${recent.length} outings in a week.`, 'A heavy load lately.'] : ['A heavy load lately.', 'We\'ve leaned on this arm.', 'The arm is tired.'],
        parts: { last: sitLastPart(X), say: [
          `${X} has ${used}, and the arm is showing it: the velocity is down and the warm-ups take longer. I'd like to keep ${X} down for two days.`,
          `We've leaned on ${X}${many ? `: ${recent.length} times in the last week` : ' lately'}. Two days without throwing in a game and the arm comes back. The rest of the pen can cover.`,
          `${X} has been our go-to${many ? `, ${recent.length} times in a week` : ''}, and it shows in the warm-ups. Two days off and ${X} is fresh again.`,
          `The pen has used ${X} hard${many ? `, ${recent.length} times this week` : ''}. I'd shut ${X} down for two days before the arm makes the call for us.`,
        ], close: STAFF_CLOSE } });
    }
  }
  const { subject, preview, body } = words || { subject: `${X}'s arm`, preview: 'A heavy load lately.', body: `I'd ${what}. ${cover}${mgrSits}` };
  return _rosterCard(st, {
    cardId: 'rest_ask', tag: 'LINEUP', sender, avatar, type: 'normal', _gmReason: 'roster',   // (r407 a rest day is who plays: the GM's, named, since the words can talk practice)
    _rosterKey: `rest:${p.id}:${game.index}:${game.gameTime}`, _targetPlayerId: p.id, _playerIds: sub ? [sub.id] : [], _restWorn: !!w.worn,
    _restArm: arm, _restGame: { index: game.index, gameTime: game.gameTime },
    subject, preview, body, ...(words ? { _parts: words._parts, _partsId: words._partsId, _from: words._from, ...(words._partsRound ? { _partsRound: words._partsRound } : {}) } : {}),
    yesLabel: starter ? `Skip ${X}'s Start` : `Rest ${X} Two Days`,
    noLabel: starter ? `${X} Pitches` : `Keep ${X} Available`,
    yesMsg: starter ? pickV([`Done. ${sub.name} takes the turn and ${X} gets the extra rest.`, `${sub.name} starts instead; ${X} gets the extra day.`])
                    : pickV([`Done. ${X} is down for two days.`, `${X} is off for two days.`]),
    noMsg: pickV([`Understood. ${X} ${starter ? 'makes the start' : 'stays available'}.`, `Got it. ${X} ${starter ? 'pitches as scheduled' : 'stays in the mix'}.`]),
    expiresAtMs: game.gameTime - 10 * 60_000,
    _raw: { onYes: 'arm_rest', onNo: null, onAuto: autoSit ? 'rest_auto' : null },
    _autoLabel: autoSit ? `No answer — ${mgr || 'the manager'} rested ${X}` : `No answer — ${X} stayed in line`,
  });
}
