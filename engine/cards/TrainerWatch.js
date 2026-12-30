/**
 * engine/cards/TrainerWatch.js — r350 §122.251 the head trainer through the season and the postseason.
 *
 *   The trainers flag what they see in a player's body, between games, as often as the physician's rest days come
 *   (TRAINER_WATCH: one open at a time, a gap between any two, the same player not again for weeks, never on top of a
 *   rest or lineup message). Each is the GM's call for a reason (a regular's game: roster; a cost: money), and each
 *   answer does something:
 *
 *   nag      (season, postseason) a regular guarding a hamstring, groin or oblique: sit the next game (fresher
 *            after), or play through it (tired, and the workload may catch up: worn_down, a chance of an injury).
 *   summer   (July–August) a regular wilting in the heat: a short conditioning program (the next game off, then speed
 *            work, logged as conditioning), or keep playing (tired).
 *   armcare  (season) the next game's starter recovering slowly between starts: pay for recovery work (fresher, and
 *            stamina conditioning), or push the start back (the next man takes the turn).
 *   stretch  (September, once) the regulars running down: pay for a club-wide recovery program (the club fresher), or
 *            ride it out (the club a little tired).
 *   october  (postseason) a regular with a tweak before a playoff game: pay for treatment (plays at full strength),
 *            or sit them that game.
 *
 *   Unanswered: the roster ones are the manager's to play as is (the gap the GM left); the September program lapses.
 *   Their words go through the season's memory (composeText), the department speaking as "we".
 */
import * as StateManager from '../../store/StateManager.js';
import { PHASE, TRAINER_WATCH, PLAYER_GROUP, GAME_STATUS } from '../../data/constants.js';
import * as When from '../When.js';
import * as Development from '../DevelopmentEngine.js';
import { isAvailable, computeAge, baseballYear } from '../PlayerFactory.js';
import { armLoad } from '../PitchingEngine.js';
import { dice, diceSeed } from '../Dice.js';
import { _deliverAt, _rosterCard } from './Delivery.js';
import { _nextStarter, staffLookAt } from './LineupAdvice.js';
import { withHistory } from '../MessageHistory.js';
import { lastSitAsk, sitLastPart } from '../LastTime.js';   // r408 §122.306 the last time we were asked to rest them
import { composeText } from '../MessageParts.js';
import { ballDate } from '../BallDate.js';
import { canSpare } from '../CardActions.js';
import { composeFacts } from '../ComposeFacts.js';   // r443 §122.343 the heat is said only when it is hot

const HOUR = 3_600_000, DAY = 86_400_000;
const SEASON = [PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK];
export const TRAINER_KINDS = Object.freeze(['nag', 'summer', 'armcare', 'stretch', 'october']);

/** Our next game that hasn't started, after `t`. */
function nextGame(st, t) {
  return (st.schedule || []).find(g => !g._committed && !g.cancelled && Number.isFinite(g.gameTime) && g.gameTime > t
    && (g.status === GAME_STATUS.SCHEDULED || g.status === GAME_STATUS.PRE_GAME_WATCH)) || null;
}

const sentAt = (c) => c.deliverAtMs ?? c.arrivedAtMs ?? 0;
/**
 * A message open at `t`: sent by then, before its deadline (or, with none kept — the history keeps none — a day after it
 * came), and not answered by the GM by then. Only those facts: never whether it reads resolved now, nor when an
 * unanswered one was closed (an app catching up all at once closes it elsewhere than an app left open).
 */
function openAt(c, t) {
  if (sentAt(c) > t) return false;
  const deadline = Number.isFinite(c.expiresAtMs) ? c.expiresAtMs : sentAt(c) + DAY;
  if (deadline <= t) return false;
  const answered = c.resolved && c.choice !== 'auto' && !c._staffHandled && Number.isFinite(c.resolvedAtMs);
  return !(answered && c.resolvedAtMs <= t);
}

/** A cost from the payroll (in $K, rounded to 5), with a floor. */
const costK = (st, share, min) => Math.max(min, Math.round(((st.userTeam?.finances?.payrollTarget || 0) * share) / 5) * 5);

/**
 * _trainerWatch(atMs) → the number of messages delivered (0 or 1). Once per staff look (after a game), like the rest
 * watch; the kind is the first of the season's moment that has a player for it (their order is the dice's).
 */
export function _trainerWatch(atMs) {
  const st = StateManager.get(), u = st.userTeam;
  const post = st.phase === PHASE.POSTSEASON;
  if (!u?.lineupSlots?.length || !(SEASON.includes(st.phase) || post)) return 0;
  const look = staffLookAt(st);
  if (!Number.isFinite(look) || atMs < look || (st.trainerWatch?.lookAt ?? -Infinity) >= look) return 0;
  StateManager.mutate(s => { s.trainerWatch = { ...(s.trainerWatch || {}), lookAt: look }; });
  const W = StateManager.get().trainerWatch || {};
  const gap = post ? TRAINER_WATCH.postGapMs : TRAINER_WATCH.gapMs;
  const cur = st.schedule?.[st.currentGameIndex];
  if (cur && !cur._committed && Number.isFinite(cur.gameTime) && cur.gameTime <= atMs && !cur.cancelled) return 0;   // (between games)
  const game = nextGame(st, atMs);
  if (!game) return 0;
  // (its moment is the situation's — after the last game — never when the clock happened to look, so the message
  //  lands the same with the app open or closed: the look-ahead foresees it)
  const latest = game.gameTime - TRAINER_WATCH.leadMs;
  // (two hours after the staff's own look: what they send after the game is sent by then, and keeps this off its day)
  const from = Math.max((u._lastGameAt ?? atMs) + TRAINER_WATCH.afterGameMs, (W.lastAt ?? -Infinity) + gap);
  if (latest < from + 30 * 60_000) return 0;
  // (open or not is judged at the message's own moment, by the times — never by whether a card reads resolved now:
  //  the app catching up all at once has already expired one the app left open hasn't)
  const all = [...withHistory(st), ...(st.scheduledCards || [])];
  if (all.some(c => c.cardId === 'trainer_flag' && openAt(c, from))) return 0;
  // (not on top of the staff's rest, lineup or roster messages: one at a time, and not within half a day after one.
  //  Only those already sent by then: one the staff has queued for later is queued at a moment of the app's — open, at
  //  the look; closed, whenever it catches up — so it can't decide this)
  const near = (c) => sentAt(c) <= from && from - sentAt(c) < 12 * HOUR;
  if (all.some(c => ['rest_ask', 'lineup_return', 'roster_advice'].includes(c.cardId) && (openAt(c, from) || near(c)))) return 0;

  const rand = dice(diceSeed(st), 'trainer', u._lastGameAt ?? 0, game.index);
  if (rand() >= (post ? TRAINER_WATCH.postChance : TRAINER_WATCH.chance)) return 0;   // (most looks, nothing to flag)
  const month = ballDate(st, game.gameTime).getMonth() + 1;
  const kinds = post ? ['october', 'nag'] : [
    ...(month === 9 ? ['stretch'] : []), ...(month === 7 || month === 8 ? ['summer'] : []), 'armcare', 'nag',
  ];
  // (the September program first: once a season. Then the moment's own kinds in the dice's order, and the nagging
  //  muscle last, so the everyday one doesn't crowd out the rest.)
  const shuffled = (xs) => xs.map(k => [k, rand()]).sort((a, b) => a[1] - b[1]).map(([k]) => k);
  const order = [...kinds.filter(k => k === 'stretch'), ...shuffled(kinds.filter(k => k !== 'stretch' && k !== 'nag')), ...kinds.filter(k => k === 'nag')];
  for (const kind of order) {
    const cand = _candidate(st, kind, game, from, W, rand);
    if (!cand) continue;
    const at = Math.min(latest, from + (20 + Math.floor(rand() * 40)) * 60_000);
    const card = _card(st, kind, cand, game, at);
    if (!card) continue;
    const parked = _deliverAt(card, at);
    if (!parked) return 0;
    StateManager.mutate(s => {
      const w = s.trainerWatch || {};
      s.trainerWatch = { ...w, lastAt: at, byPlayer: { ...(w.byPlayer || {}), ...(cand.p ? { [cand.p.id]: at } : {}) },
        ...(kind === 'stretch' ? { stretchSeason: s.seasonNum || 1 } : {}) };
    });
    return 1;
  }
  return 0;
}

/** Who the kind is about, if anyone: { p, sub?, part? } (the September program: { p: null }). */
function _candidate(st, kind, game, atMs, W, rand) {
  const u = st.userTeam;
  const recent = (id) => atMs - (W.byPlayer?.[id] ?? -Infinity) < TRAINER_WATCH.samePlayerMs;
  const restOpen = (id) => [...(st.inbox || []), ...(st.scheduledCards || [])].some(c => c._targetPlayerId === id && openAt(c, atMs));
  const hitters = (u.lineupSlots || []).map(sl => st.players[sl.playerId]).filter(p => p && p.teamId === 'user'
    && !['SP', 'RP'].includes(p.pos) && isAvailable(p) && !recent(p.id) && !restOpen(p.id));
  const pickOf = (xs) => xs.length ? xs[Math.floor(rand() * xs.length)] : null;
  if (kind === 'stretch') return (W.stretchSeason ?? 0) === (st.seasonNum || 1) ? null : { p: null };   // (once a September)
  if (kind === 'armcare') {
    const id = _nextStarter(u, st.players, game.gameTime);
    const p = id ? st.players[id] : null;
    if (!p || recent(p.id) || restOpen(p.id)) return null;
    // (a starter who has carried the load: deep starts lately, or a veteran arm; a worn-down one is the physician's)
    if (armLoad(p, game.gameTime) >= TRAINER_WATCH.armTo) return null;
    const starts = (p.arm || []).filter(o => o.start && game.gameTime - o.at < TRAINER_WATCH.armWindowMs);
    const outs = starts.length ? starts.reduce((a, o) => a + (o.outs || 0), 0) / starts.length : 0;
    const vet = computeAge(p.dob, baseballYear(st)) >= TRAINER_WATCH.armVetAge;
    if (!(starts.length >= 2 && (outs >= TRAINER_WATCH.armDeepOuts || vet))) return null;
    const sub = st.players[_nextStarter(u, st.players, game.gameTime, id)];
    return sub ? { p, sub } : null;
  }
  // nag, summer, october: a regular, with someone to cover. (Who, by the dice — never by the wear, which an off day
  // lowers overnight: the app catching up all at once would see a different player than the app open.)
  const pool = hitters.filter(p => !!Development.fillInFor(st, u, p) && canSpare(st, p.id));
  const p = pickOf(pool);
  if (!p) return null;
  return { p, sub: Development.fillInFor(st, u, p), part: pickOf(['hamstring', 'groin', 'oblique', 'calf', 'lower back']) };
}

/** "a groin", "an oblique". */
const an = (w) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

const keepWords = (w) => (w?.body ? { subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from,
  ...(w._partsRound ? { _partsRound: w._partsRound } : {}) } : null);

/** The message itself. */
function _card(st, kind, cand, game, at) {
  const day = When.untilDay(game.gameTime, at), when = When.untilFull(game.gameTime, at);
  const next = day === 'today' ? 'Today' : day === 'tomorrow' ? 'Tomorrow' : 'Next Game';
  const base = { cardId: 'trainer_flag', tag: 'HEALTH', sender: 'Head Trainer', avatar: '🩹', type: 'normal', _trainerKind: kind,
    _restGame: { index: game.index, gameTime: game.gameTime }, expiresAtMs: game.gameTime - 10 * 60_000 };
  const from = 'dept:trainers';

  if (kind === 'stretch') {
    const k = costK(st, TRAINER_WATCH.stretchShare, 25);
    const w = keepWords(composeText(st, at, { id: 'trainer_flag:stretch', from, body: '{@see} {@ask} {@else}',
      subject: ['The regulars are running down', 'A recovery program for the stretch', 'September legs', 'The stretch run is showing'],
      preview: ['The everyday players are running low.', 'September is showing in the training room.', 'The regulars are tired.'],
      parts: {
        see: ['The everyday players are running down: slower first steps, more ice after games, more treatment before them.',
              'We see it in the training room every day now. The regulars are coming in sore and leaving tired.',
              'September is showing on the regulars. The treatment tables are full before games and after them.',
              'Our everyday players are running on fumes. The recovery numbers have dipped two weeks running.'],
        ask: [`We'd like to bring in a recovery program for the stretch: cold tubs, soft-tissue work, a sleep consultant. ${fmtK(k)}.`,
              `A recovery program would help: extra therapists, cold tubs and sleep work through the end of the season, for ${fmtK(k)}.`,
              `For ${fmtK(k)} we can run a full recovery program to the end of the season: more hands on the tables, better sleep on the road.`],
        else: ['Or we ride it out on what we have.', 'Without it, we get through on what we have, and the club plays a little tired.',
               'Otherwise we make do, and the legs show it.'],
      } }));
    if (!w) return null;
    return _rosterCard(st, { ...base, ...w, _gmReason: 'money', autoResolve: 'no', _budgetCost: k,
      _rosterKey: `trainer:stretch:${st.seasonNum || 1}`,
      yesLabel: 'Fund the Recovery Program', noLabel: 'Ride It Out',
      yesEffect: { teamFresh: 3, morale: 1 }, noEffect: { teamTired: 2 },
      yesMsg: 'The program starts today.', noMsg: 'We\'ll ride it out.' });
  }

  const { p, sub, part } = cand, X = p.name, B = sub?.name || 'the next player';
  // (r401 §122.299 every closing says "we" in every version, so no draw of a department's message goes without it)
  if (kind === 'armcare') {
    const k = costK(st, TRAINER_WATCH.armShare, 10);
    const w = keepWords(composeText(st, at, { id: 'trainer_flag:armcare', from, was: lastSitAsk(st, p.id, at), body: '{@see}{@last} {@ask} {@else}',
      subject: [`${X}'s recovery between starts`, `${X}'s arm is slow to bounce back`, `Arm care for ${X}`, `${X} before the next start`],
      preview: ['The arm is slow to come back between starts.', 'Recovery between starts is slipping.', 'A slower bounce-back.'],
      parts: { last: sitLastPart(X),
        see: [`We're seeing ${X}'s arm slow to bounce back between starts: the range of motion is short on the second day, and the soreness lingers.`,   // (r401 every version says "we": a department's message)
              `We've been tracking ${X}'s recovery between starts, and it's slipping. The shoulder is taking a day longer to come around.`,
              `${X} is recovering slower than we like between starts. Nothing is hurt, but the arm is behind where it should be.`],
        ask: [`For ${fmtK(k)} we can bring in recovery work: a manual therapist and the compression gear, through the next start.`,
              `We'd like to add recovery work before the start ${when}: a therapist and the equipment, ${fmtK(k)}.`,
              `Recovery work would get the arm back in time for ${when}: we'd bring in the therapist and the gear for ${fmtK(k)}.`],
        else: [`Or push the start back, and ${B} takes the turn.`, `The other way is to push ${X}'s start back a turn; ${B} would start instead.`,
               `Or ${X} skips the turn and ${B} starts.`],
      } }));
    if (!w) return null;
    return _rosterCard(st, { ...base, ...w, _gmReason: 'money', _budgetCost: k, _targetPlayerId: p.id, _playerIds: [sub.id],
      _rosterKey: `trainer:armcare:${p.id}:${game.index}:${game.gameTime}`,
      _raw: { onYes: null, onNo: 'arm_rest', onAuto: null, _trainFocus: ['stamina'], _trainKind: 'conditioning' },
      yesLabel: 'Pay for the Recovery Work', noLabel: `Push ${X}'s Start Back`,
      yesEffect: { fresh: 3, ovr: 1 }, noEffect: {},
      yesMsg: `The therapist starts on ${X} today.`, noMsg: `${B} takes the turn; ${X} gets the extra day.`,
      _autoLabel: `No answer — ${X} made the start` });
  }

  if (kind === 'october') {
    const k = costK(st, TRAINER_WATCH.octoberShare, 15);
    const w = keepWords(composeText(st, at, { id: 'trainer_flag:october', from, was: lastSitAsk(st, p.id, at), body: '{@see}{@last} {@ask} {@else}',
      subject: [`${X}'s ${part}`, `${X} before ${day === 'today' ? 'tonight' : 'the next game'}`, `A tweak for ${X}`, `${X} is banged up`],
      preview: [`${X} tweaked ${an(part)}.`, `A sore ${part} for ${X}.`, `${X} came in sore.`],
      parts: { last: sitLastPart(X),
        see: [`${X} came in sore: ${an(part)}, tweaked. It's October, and ${X} wants to play.`,
              `${X} tweaked ${an(part)} last game. Nothing torn, but it's tight, and it'll show at the plate and in the field.`,
              `We've had ${X} on the table since the last out: the ${part} is tight. ${X} is asking to play.`],
        ask: [`With treatment (an outside specialist, a night of work on it) ${X} plays ${when} at full strength: ${fmtK(k)}.`,
              `For ${fmtK(k)} we bring in a specialist tonight, and ${X} is close to full strength ${when}.`,
              `An outside specialist and a night of treatment, ${fmtK(k)}, and ${X} goes ${when} close to a hundred percent.`],
        else: [`Or we sit ${X} that game, and ${B} plays.`, `The safe way: we sit ${X} ${when}, and ${B} plays.`,
               `Otherwise we sit ${X} ${when} and ${B} takes the spot.`],
      } }));
    if (!w) return null;
    return _rosterCard(st, { ...base, ...w, _gmReason: 'roster', _budgetCost: k, _targetPlayerId: p.id, _playerIds: [sub.id],
      _rosterKey: `trainer:october:${p.id}:${game.index}:${game.gameTime}`,
      _raw: { onYes: null, onNo: 'day_off', onAuto: null },
      yesLabel: 'Pay for the Treatment', noLabel: `Sit ${X} ${next}`,
      yesEffect: { fresh: 2 }, noEffect: {},
      yesMsg: `The specialist is on the way. ${X} plays.`, noMsg: `${X} sits; ${B} plays.`,
      _autoLabel: `No answer — ${X} played through it` });
  }

  if (kind === 'summer') {
    // r443 §122.343 the calendar says July or August; the park says how it feels. "The heat" is said only when it is hot there now.
    let hot = false;
    try { const f = composeFacts(st, at); const t = f.nowAt('user')?.tempF, hi = f.outlook('user', 0)?.hiF; hot = (t != null && t >= 82) || (hi != null && hi >= 88); } catch { hot = false; }
    const w = keepWords(composeText(st, at, { id: 'trainer_flag:summer', from, was: lastSitAsk(st, p.id, at), body: '{@see}{@last} {@ask} {@else}',
      subject: hot ? [`${X} and the heat`, `${X} is wilting`, `A summer program for ${X}?`, `${X}'s legs in the heat`]
                   : [`${X} is wearing down`, `${X} is wilting`, `A summer program for ${X}?`, `${X}'s legs in July and August`],
      preview: hot ? [`The heat is getting to ${X}.`, `${X} has dropped weight and strength.`, `${X} is wilting.`]
                   : [`The summer is getting to ${X}.`, `${X} has dropped weight and strength.`, `${X} is wilting.`],
      parts: { last: sitLastPart(X),
        see: hot ? [`The heat is getting to ${X}: down weight since the break, and the strength numbers are slipping.`,
              `${X} is wilting in this heat. We've seen it in the weigh-ins and on the bases: a step slower than in June.`,
              `${X}'s body is losing the summer: lighter, slower in the recovery tests, and tired by the late innings.`]
           : [`The long summer is getting to ${X}: down weight since the break, and the strength numbers are slipping.`,
              `${X} is wilting. We've seen it in the weigh-ins and on the bases: a step slower than in June.`,
              `${X}'s body is losing the summer: lighter, slower in the recovery tests, and tired by the late innings.`],
        ask: [`We'd like ${X} on a short conditioning program. It means sitting ${when}, then the work goes on around the games.`,
              `A short conditioning program would turn it around. ${X} would sit ${when} to start it.`,
              `We'd start a conditioning program now: ${X} sits ${when}, then works it in between games.`],
        else: [`Or ${X} keeps playing, and we manage it as we go.`, `The other way, ${X} plays and we keep the fluids coming.`,
               `Otherwise ${X} plays on, and we watch the tiredness build each week.`],
      } }));
    if (!w) return null;
    return _rosterCard(st, { ...base, ...w, _gmReason: 'roster', _targetPlayerId: p.id, _playerIds: [sub.id],
      _rosterKey: `trainer:summer:${p.id}:${game.index}:${game.gameTime}`,
      _raw: { onYes: 'day_off', onNo: null, onAuto: null, _trainFocus: ['speed'], _trainKind: 'conditioning' },
      yesLabel: 'Start the Program', noLabel: `Keep ${X} Playing`,
      yesEffect: { ovr: 1 }, noEffect: { tired: 2 },
      yesMsg: `${X} sits ${when} and the program starts.`, noMsg: `${X} plays. We'll keep an eye on it.`,
      _autoLabel: `No answer — ${X} played` });
  }

  // nag
  const w = keepWords(composeText(st, at, { id: 'trainer_flag:nag', from, was: lastSitAsk(st, p.id, at), body: '{@see}{@last} {@ask} {@else}',
    subject: [`${X}'s ${part}`, `${X} is guarding ${an(part)}`, `A tight ${part}: ${X}`, `${X} before the next game`],
    preview: [`${X} is guarding ${an(part)}.`, `A tight ${part} for ${X}.`, `${X}'s ${part} is barking.`],
    parts: { last: sitLastPart(X),
      see: [`${X} is guarding ${an(part)}. Nothing is torn, but it's tight, and we can see it in the way ${X} runs.`,
            `We've had ${X} on the table twice this week for a tight ${part}. It isn't an injury yet.`,
            `${X}'s ${part} has been barking since the last series. Tight, not hurt.`],
      ask: [`One game off ${when} and it should loosen up.`, `We'd sit ${X} ${when} and treat it; a day usually does it.`,
            `A day off ${when} would get ahead of it.`],
      else: [`If ${X} plays through it, we're looking at the kind of thing that turns into a strain.`,
             `Played on, a tight ${part} like this is how we end up with a strain.`, `If not, we tape it and hope it holds.`],
    } }));
  if (!w) return null;
  return _rosterCard(st, { ...base, ...w, _gmReason: 'roster', _targetPlayerId: p.id, _playerIds: [sub.id],
    _rosterKey: `trainer:nag:${p.id}:${game.index}:${game.gameTime}`,
    _raw: { onYes: 'day_off', onNo: null, onAuto: null, _promise: { no: { kind: 'strain', afterDays: TRAINER_WATCH.nagPromiseDays, params: { part } } } },
    yesLabel: `Sit ${X} ${next}`, noLabel: 'Play Through It',
    yesEffect: { fresh: 3 }, noEffect: { tired: 2 },
    yesMsg: `${X} sits ${when}; ${B} plays.`, noMsg: `${X} plays. We'll tape it.`,
    _autoLabel: `No answer — ${X} played` });
}

/** (checks) the kind's candidate and message as the watch would build them. */
export function _trainerFor(st, kind, game, atMs, rand = Math.random) {
  const cand = _candidate(st, kind, game, atMs, st.trainerWatch || {}, rand);
  return cand ? _card(st, kind, cand, game, atMs) : null;
}

const fmtK = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 ? 1 : 0)}M` : `$${k}K`);
