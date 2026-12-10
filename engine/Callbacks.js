/**
 * engine/Callbacks.js
 * r220 §122.99 Callbacks (release 7): a later message that goes back to a decision the GM actually made — read from
 * the GM's record (GMProfile: state.gmRecord.log), never invented. Each callback names who and what it was about,
 * only while they're still around, and quotes what happened since from the real numbers. About half are news; the
 * rest open a new decision.
 *
 *   CALLBACKS                       the catalog: { key, from: [cardIds], choices, days: [min, max], fits, build }
 *   pickCallback(state, atMs, rand) a callback due now: { cb, e, ctx } (or null)
 *   useKey(cb, e)                   the key that marks it used (one callback per decision, per kind)
 *   playerKey(cb, e)                the same kind about the same player: not again for CALLBACK.samePlayerDays
 *
 * State: s.callbacks = { used: { [key]: atMs } }. PURE: no StateManager.
 */
import { CALLBACK as CB, PHASE } from '../data/constants.js';
import { hometownPlayer } from './AwayDays.js';
import { sameOpponent } from './Opponents.js';   // r282 §122.161
import { ballDate } from './BallDate.js';   // r307 §122.201
import { say, wordsFor, staffTone } from './Say.js';
import { composeText } from './MessageParts.js';   // r317 §122.212
import { asResult, step, MOVE_ON } from './Results.js';   // r329 §122.230 results as decisions
import { canStar } from './Starred.js';
import { gameDay } from './GameDay.js';   // r357 §122.258

const HOUR = 3_600_000, DAY = 24 * HOUR;
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// r307 §122.201 the month by the baseball calendar (BallDate), not the real clock's (the r300 rule; it was the clock's)
const monthOf = (st, ms) => MONTH[ballDate(st, ms).getMonth()];
/** r307 the words from the callback's own dice, in a staff sender's tone with the GM. */
const wordsOf = (st, key, e, who = null) => { const r = wordsFor(st, `cb:${key}:${e.at}:${e.p || ''}`), tone = who ? staffTone(st, who) : 'neutral'; return (xs) => say(xs, tone, r); };
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const avg3 = (h, ab) => (ab ? (h / ab).toFixed(3).replace(/^0/, '') : '.000');
const era2 = (er, ip) => (ip ? ((er * 9) / ip).toFixed(2) : '0.00');
const ours = (state, id) => !!id && state.players?.[id]?.teamId === 'user' && (state.userTeam?.rosterIds || []).includes(id);
const IN_SEASON = new Set([PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE, PHASE.ALL_STAR_BREAK]);
const _fmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(1).replace(/\.0$/, '')}M` : `$${k}K`);

/** A player's games since a moment (their log): { games, ab, h, hr, ip, er, … }. */
export function since(p, atMs) {
  const sum = { games: 0 };
  for (const e of p?._impGameLog || []) {
    if (!(e.atMs > atMs)) continue;
    sum.games++;
    for (const [k, v] of Object.entries(e.stats || {})) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v;
  }
  return sum;
}
const line = (p, x) => (isP(p) ? `an ERA of ${era2(x.er || 0, x.ip)} in ${Math.round(x.ip)} innings` : `${avg3(x.h || 0, x.ab)} with ${x.hr || 0} home run${(x.hr || 0) === 1 ? '' : 's'} in ${x.ab} at-bats`);
/** The same line, as a sentence's verb: "is hitting .312 with 9 home runs in 200 at-bats" / "has an ERA of 3.10 in 80 innings". */
export const doing = (p, x) => (isP(p) ? `has ${line(p, x)}` : `is hitting ${line(p, x)}`);
export const enough = (p, x) => (isP(p) ? (x.ip || 0) >= 15 : (x.ab || 0) >= 25);
export const good = (p, x) => (isP(p) ? (x.er || 0) * 9 / x.ip <= 3.5 : (x.h || 0) / x.ab >= 0.27);
export const bad = (p, x) => (isP(p) ? (x.er || 0) * 9 / x.ip >= 5.5 : (x.h || 0) / x.ab < 0.21);
const club = (state, id) => (state.leagueTeams || []).find(t => t.id === id) || null;
const mgr = (state) => { const m = state.userTeam?.coachingStaff?.manager; return m && !m.vacant && m.name ? `${m.name} (Manager)` : 'Manager'; };
const coach = (state, role, title) => { const c = state.userTeam?.coachingStaff?.[role]; return c && !c.vacant && c.name ? `${c.name} (${title})` : title; };
const news = (o) => ({ yesLabel: 'Got It', noLabel: null, autoResolve: 'yes', _news: true, ...o });
/** r329 §122.230 a result as a decision (Results.asResult): the news card, and its two answers. */
const result = (o, choices, v) => asResult(news(o), choices, v);
/** The scouts' read on a player since a move: Thank You or tell them well done when it's going fine; shop them, or give them time, when it isn't. */
const sinceMove = (st, p, x, o, v) => result(o, bad(p, x) ? { yes: step('shop', { name: p.name }), no: { label: MOVE_ON.time } }
                                                         : { yes: step('praise', { name: p.name }), no: { thanks: 'scoutingDirector' } }, v);


export const CALLBACKS = [
  // The flight home on an off day, said yes to.
  { key: 'flight', from: ['od1'], choices: ['yes'], days: [20, 70],
    fits: (st, e) => (ours(st, e.p) ? {} : null),
    build: (st, e) => { const v = wordsOf(st, 'flight', e, 'manager'), n = st.players[e.p].name, m = monthOf(st, e.at); return result({ sender: mgr(st), avatar: '📋', tag: 'CULTURE', _targetPlayerId: e.p, _tokenPlayers: { pl_player: e.p },
      subject: v([`${n} hasn't forgotten`, `${n} and the flight home`, `A word from ${n}`]),
      preview: `${n} brought up the flight home…`,
      body: v([`${n} stopped by my office today and brought up the flight home in ${m}. Their family still talks about it. They asked me to tell you they haven't forgotten.`,
               `${n} came by today to talk about the flight home in ${m}. The family still brings it up, and ${n} wanted you to know it mattered.`,
               `${n} mentioned the flight home in ${m} again today. It meant a lot to them and the family, and they wanted me to pass that on.`]),
      yesEffect: { morale: 1 }, _raw: { _relYes: { pl_nm: 1 } } }, { yes: step('praise', { name: n, label: [`Tell ${n} It Was Our Pleasure`, `Pass Along My Best to the Family`, `Tell ${n} Any Time`] }), no: { thanks: 'manager' } }, v); } },

  // A regular we sat in a slump (or left in): what happened since.
  { key: 'slump', from: ['sit_slump'], choices: ['yes', 'no'], days: [12, 35],
    fits: (st, e) => { const p = st.players[e.p]; if (!ours(st, e.p) || !e.x) return null; const x = since(p, e.at); return enough(p, x) ? { x } : null; },
    build: (st, e, { x }) => {
      const p = st.players[e.p], then = `${e.x.h}-for-${e.x.ab}`, v = wordsOf(st, 'slump', e, 'hittingCoach');
      const what = e.c === 'yes' ? v([`You sat ${p.name} when they were ${then}.`, `When ${p.name} was ${then}, you gave them a day.`])
                                 : v([`You left ${p.name} in when they were ${then}.`, `When ${p.name} was ${then}, you kept them in the lineup.`]);
      if (!bad(p, x)) return result({ sender: coach(st, 'hittingCoach', 'Hitting Coach'), avatar: '🎯', tag: 'ROSTER', _targetPlayerId: p.id,
        subject: v([`${p.name}, since the slump`, `${p.name} turned it around`, `${p.name}, a few weeks later`]), preview: `${what} Since then: ${avg3(x.h || 0, x.ab)}…`,
        body: `${what} Since then: ${line(p, x)}. ${good(p, x) ? v(['They came out of it.', 'They\'re out of it.', 'That\'s a hitter who found it again.']) : v(['Not all the way back, but better.', 'Better, if not all the way.'])}`, yesEffect: { morale: 1 } },
        { yes: step('praise', { name: p.name }), no: { thanks: 'hittingCoach' } }, v);
      return { sender: coach(st, 'hittingCoach', 'Hitting Coach'), avatar: '🎯', tag: 'TRAINING', _targetPlayerId: p.id,
        subject: v([`${p.name} is still cold`, `${p.name} hasn't come out of it`, `Still waiting on ${p.name}`]), preview: `${what} It hasn't turned…`,
        // r318 §122.214–215 the line: the cage work is the coach's; the GM's part is the playing time (a few games out).
        body: `${what} ` + v([`It hasn't turned: ${line(p, x)} since.`, `It hasn't come around: ${line(p, x)} since then.`]) + ' ' + v([`I'd take them out of the lineup for three games and work with them in the cage while they're out. Or we keep playing them and trust the at-bats.`, `I'd like three games out of the lineup for them, with cage work every day they're out. Or they keep playing, and we trust the at-bats.`]),
        yesLabel: 'Three Games Out', noLabel: 'Keep Playing Them', yesEffect: {}, noEffect: {},
        yesMsg: 'Out for three games; we start in the cage tomorrow.', noMsg: 'They keep playing.', autoResolve: 'no', _gmReason: 'roster',
        _raw: { onYes: 'train_hitter', _trainGames: 3, _trainGain: 1 } };
    } },

  // (r309 §122.203 event_back retired: it followed the one-off bookings rv1–rv11, which r300's events replaced.)

  // A player's family in their hometown, seated last time: the next visit.
  { key: 'hometown', from: ['rd3'], choices: ['yes'], days: [20, 400],
    // (r357 §122.258 "the series" only when there is one: a spring game is a one-off)
    fits: (st, e, atMs, next) => (ours(st, e.p) && next && !next.isHome && next.opener && hometownPlayer(st, next.opponentId)?.id === e.p
      ? { opp: next.opponent, set: gameDay(st, next)?.stretch === 'single' ? 'the game' : 'the series' } : null),
    build: (st, e, { opp, set = 'the series' }) => {
      const p = st.players[e.p], k = e.k || 10;
      return { sender: 'Travel Coordinator', avatar: '✈️', tag: 'CULTURE', _budgetCost: k, _targetPlayerId: p.id, _tokenPlayers: { pl_player: p.id },
        subject: `${p.name}'s family, again`, preview: `We're back near ${p.name}'s hometown, and the family asked…`,
        body: `We're back near ${p.name}'s hometown for ${set} against the ${opp}, and the family asked whether they could have the same seats as last ${monthOf(st, e.at)} — ${_fmt(k)}, same as before. Or they find their own this time.`,
        yesLabel: 'Same Seats', noLabel: 'Their Own This Time', yesEffect: { morale: 1 }, noEffect: {},
        yesMsg: 'Same block, same visit after BP.', noMsg: 'They\'ll find their own.', autoResolve: 'no', _raw: { _relYes: { pl_nm: 2 }, _relNo: { pl_nm: -1 } } };
    } },

  // A player who came over in a trade: how it's gone.
  { key: 'trade', from: null, match: (e) => /^trade_/.test(e.id || '') && e.c === 'yes', choices: ['yes'], days: [25, 45],
    fits: (st, e) => { const p = st.players[e.p]; if (!ours(st, e.p)) return null; const x = since(p, e.at); return enough(p, x) ? { x } : null; },
    build: (st, e, { x }) => {
      const p = st.players[e.p], t = club(st, e.tm), v = wordsOf(st, 'trade', e);
      return sinceMove(st, p, x, { sender: 'Scouting', avatar: '📊', tag: 'TRADE', _targetPlayerId: p.id,
        subject: v([`${p.name}, since the trade`, `How the ${p.name} trade looks`, `${p.name}, a month in`]), preview: `Since coming over${t ? ` from the ${t.name}` : ''} in ${monthOf(st, e.at)}…`,
        body: `Since coming over${t ? ` from the ${t.name}` : ''} in ${monthOf(st, e.at)}, ${p.name} ${doing(p, x)}. ${good(p, x) ? v(['So far the trade looks like a good one.', 'So far, a good trade for us.']) : bad(p, x) ? v(['It hasn\'t worked yet. We\'re watching it.', 'Not yet what we traded for. We\'re watching it.']) : v(['About what we expected.', 'Right about where we thought.'])}` }, v);
    } },

  // A player we let go in the winter, playing somewhere else.
  { key: 'gone', from: ['os_resign'], choices: ['no', 'auto'], days: [40, 200],
    fits: (st, e) => {
      const p = st.players[e.p];
      if (!p || !IN_SEASON.has(st.phase) || p.teamId === 'user' || !club(st, p.teamId)) return null;
      const x = p.stats || {};
      return (isP(p) ? (x.ip || 0) >= 30 : (x.ab || 0) >= 80) ? { x } : null;
    },
    build: (st, e, { x }) => {
      const p = st.players[e.p], t = club(st, p.teamId), v = wordsOf(st, 'gone', e);
      return result({ sender: 'Scouting', avatar: '📊', tag: 'ROSTER', _targetPlayerId: p.id,
        subject: v([`${p.name}, with the ${t.name}`, `How ${p.name} is doing elsewhere`, `${p.name}, a year on`]), preview: `${p.name}, who left us in the winter, is playing for the ${t.name}…`,
        body: `${p.name}, who we let go in the winter, ${doing(p, x)} for the ${t.name} this season. ${good(p, x) ? v(['It stings a little.', 'We may have let a good one go.']) : bad(p, x) ? v(['It looks like the right call.', 'Letting them go looks right.']) : v(['About what we thought they\'d be.', 'About what we expected.'])}` },
        canStar(st, p.id) && !st.starred?.[p.id] ? { yes: step('star', { name: p.name }), no: { thanks: 'scoutingDirector' } }
                                               : { yes: step('praise', { name: p.name, label: ['Wish Them Well From Us', 'Send Our Best'] }), no: { thanks: 'scoutingDirector' } }, v);
    } },

  // A player we re-signed in the winter: how the deal is going.
  { key: 'kept', from: ['os_resign'], choices: ['yes'], days: [40, 200],
    fits: (st, e) => {
      const p = st.players[e.p];
      if (!ours(st, e.p) || !IN_SEASON.has(st.phase)) return null;
      const x = p.stats || {};
      return (isP(p) ? (x.ip || 0) >= 30 : (x.ab || 0) >= 80) ? { x } : null;
    },
    build: (st, e, { x }) => {
      const p = st.players[e.p], v = wordsOf(st, 'kept', e);
      return sinceMove(st, p, x, { sender: 'Scouting', avatar: '📊', tag: 'ROSTER', _targetPlayerId: p.id,
        subject: v([`${p.name}'s new deal`, `The ${p.name} deal so far`, `${p.name}, since re-signing`]), preview: `The deal we gave ${p.name} in the winter…`,
        body: v([`The deal we gave ${p.name} in the winter: ${line(p, x)} so far.`, `Since we re-signed ${p.name} in the winter: ${line(p, x)}.`]) + ` ${good(p, x) ? v(['Money well spent.', 'Worth every dollar so far.']) : bad(p, x) ? v(['Not what we paid for, yet.', 'Not earning it yet.']) : v(['About what we paid for.', 'Right about what we paid for.'])}` }, v);
    } },

  // The exit meeting: we said we'd look at a bigger role.
  { key: 'exit', from: ['wt_exit'], choices: ['yes'], days: [40, 220],
    fits: (st, e) => {
      if (!ours(st, e.p) || st.phase !== PHASE.REGULAR_SEASON) return null;
      const G = (st.schedule || []).filter(g => g._committed && !g.isSpring && !g.isPlayoff).length;
      return G >= 25 ? { g: st.players[e.p].stats?.g || 0, G } : null;
    },
    build: (st, e, { g, G }) => {
      const p = st.players[e.p];
      if (g >= 0.6 * G) return result({ sender: mgr(st), avatar: '📋', tag: 'CULTURE', _targetPlayerId: p.id, _tokenPlayers: { pl_player: p.id },
        subject: `${p.name} got the bigger role`, preview: `${p.name} has played ${g} of our ${G} games…`,
        body: `Remember the exit meeting, when ${p.name} asked for a bigger role? They've played ${g} of our ${G} games. They noticed, and so did the rest of the room.`, yesEffect: { morale: 1 }, _raw: { _relYes: { pl_nm: 1 } } },
        { yes: step('praise', { name: p.name, label: [`Tell ${p.name} They Earned It`, `Tell ${p.name} Well Done`] }), no: { thanks: 'manager' } }, (xs) => xs[Math.floor((e.at / 60_000) % xs.length)]);
      return { sender: mgr(st), avatar: '📋', tag: 'CULTURE', _targetPlayerId: p.id, _tokenPlayers: { pl_player: p.id },
        subject: `${p.name} and the bigger role`, preview: `${p.name} reminded me about the exit meeting…`,
        body: `${p.name} reminded me about the exit meeting — we said we'd look at a bigger role. They've played ${g} of our ${G} games. I can tell them it's still coming if they keep working, or tell them where they stand now — better they hear that from me than from the lineup card.`,
        yesLabel: 'It\'s Still Coming', noLabel: 'Tell Them Where They Stand', yesEffect: {}, noEffect: {},
        yesMsg: 'I told them. They\'ll hold you to it.', noMsg: 'I told them. It was a hard conversation, but a clean one.',
        autoResolve: 'no', _raw: { _relYes: { pl_nm: 1 }, _relNo: { pl_nm: -2, mgr_nm: 1 } } };
    } },

  // Extra work we approved for a player (a camp, a program, a session): how it took, once it's done.
  { key: 'work', from: null, match: (e) => !!e.p && e.c === 'yes', choices: ['yes'], days: [20, 120],
    fits: (st, e) => {
      if (!ours(st, e.p)) return null;
      const plan = (st.developmentPlans || []).find(x => x.playerId === e.p && x.source === e.id && Math.abs((x.createdAt || 0) - e.at) < DAY && x.status !== 'active');
      // (r329 §122.230 work a coach or the complex did reports back itself when it's done, ScoutingTips' work_report:
      // the same result twice is one too many)
      // (r349 §122.250 the trainers' conditioning isn't a coach's work to report on, or to run again)
      return plan && !plan.owner && plan.kind !== 'conditioning' ? { took: (plan.applied || 0) >= 1, plan } : null;
    },
    build: (st, e, { took, plan }, at) => {
      // r317 §122.212 one of the season's most frequent: its words through the season's memory (composeText)
      const p = st.players[e.p], m = monthOf(st, e.at), who = isP(p) ? 'pitchingCoach' : 'hittingCoach';
      const w = composeText(st, at, { id: `cb_work:${took ? 'took' : 'not'}`, from: `staff:${who}`, body: '{@say}',
        subject: [`${p.name}'s extra work`, `The work with ${p.name}`, `${p.name}: the work is done`, `How the work went for ${p.name}`, `${p.name}'s program`],
        preview: [`The work you approved for ${p.name} in ${m} is done…`, `${p.name}'s work from ${m}…`, `The ${m} work with ${p.name}…`],
        parts: { say: took ? [
          `The work you approved for ${p.name} in ${m} is done, and it took: they're a better player for it. They know who signed off on it.`,
          `${p.name}'s work from ${m} is finished, and it took. They're better for it, and they know you approved it.`,
          `What we started with ${p.name} in ${m} has stuck. You can see it in their game now, and they know it was your call.`,
          `Good news on ${p.name}: the ${m} work carried over. They're a better player, and they know who backed it.`,
          `${p.name} came out of the ${m} work better than they went in. It shows, and they're grateful you okayed it.`,
          { tone: 'warm', text: `The work you approved for ${p.name} in ${m} paid off: they're a better player for it. Thanks for backing it; they know you did.` },
          { tone: 'warm', text: `${p.name}'s ${m} work landed. They're better for it, and so am I for having your support on it.` },
        ] : [
          `The work you approved for ${p.name} in ${m} is done. It didn't take this time — nothing we can see in their game yet. It happens.`,
          `${p.name}'s work from ${m} is done, but it didn't take. Nothing shows in the game yet. It happens.`,
          `The ${m} work with ${p.name} didn't carry over. Not every program does.`,
          `We gave ${p.name}'s ${m} work a fair shot, and it hasn't shown up in the games. Sometimes it comes later; sometimes it doesn't.`,
          `${p.name} put in the time from ${m}, but nothing's changed in their game that I can point to. That's part of it.`,
        ] } });
      const v = wordsOf(st, 'work', e, who);
      // r329 §122.230 the next step: another round of the same work (as it was approved: its cost), or, when it took,
      // Thank You; when it didn't, move on. (The round can't start — the coach busy, the player away: well done / Thank You.)
      const again = step('work', { name: p.name, costK: e.k || 0, raw: { skill: plan?.keys?.[0], owner: plan?.owner || who, gain: Math.max(0.5, plan?.planned || 1), source: 'cb_work' } });
      const choices = took ? { yes: again, no: { thanks: who } } : { yes: again, no: { label: MOVE_ON.work } };
      const alt = { yes: step('praise', { name: p.name }), no: { thanks: who } };
      return result({ _altChoices: alt, sender: isP(p) ? coach(st, 'pitchingCoach', 'Pitching Coach') : coach(st, 'hittingCoach', 'Hitting Coach'), avatar: '🏋️', tag: 'TRAINING', _targetPlayerId: p.id,
        ...(w ? { subject: w.subject, preview: w.preview, body: w.body, _parts: w._parts, _partsId: w._partsId, _from: w._from, ...(w._partsRound ? { _partsRound: w._partsRound } : {}) }
              : { subject: `${p.name}'s extra work`, preview: `The work you approved for ${p.name} in ${m} is done…`,
                  body: took ? v([`The work you approved for ${p.name} in ${m} is done, and it took.`]) : v([`The work you approved for ${p.name} in ${m} is done. It didn't take this time.`]) }),
        ...(took ? { _raw: { _relYes: { pl_nm: 1 } }, _tokenPlayers: { pl_player: p.id } } : {}) }, choices, v);
    } },

  // A free agent we signed: how it's going.
  { key: 'signed', from: ['os_free_agent'], choices: ['yes'], days: [40, 200],
    fits: (st, e) => {
      const p = st.players[e.p];
      if (!ours(st, e.p) || !IN_SEASON.has(st.phase)) return null;
      const x = p.stats || {};
      return (isP(p) ? (x.ip || 0) >= 30 : (x.ab || 0) >= 80) ? { x } : null;
    },
    build: (st, e, { x }) => {
      const p = st.players[e.p], v = wordsOf(st, 'signed', e);
      return sinceMove(st, p, x, { sender: 'Scouting', avatar: '📊', tag: 'ROSTER', _targetPlayerId: p.id,
        subject: v([`${p.name}, since we signed them`, `The ${p.name} signing so far`, `${p.name}, a few months in`]), preview: `${p.name}, signed in the winter…`,
        body: `${p.name}, who we signed in the winter, ${doing(p, x)} so far. ${good(p, x) ? v(['The signing looks like a good one.', 'A good signing, so far.']) : bad(p, x) ? v(['Not what we signed them for, yet.', 'Not there yet.']) : v(['About what we expected.', 'Right about where we thought.'])}` }, v);
    } },

  // Winter ball: did it carry over?
  { key: 'winterball', from: ['wt_winterball'], choices: ['yes'], days: [40, 200],
    fits: (st, e) => {
      const p = st.players[e.p];
      if (!ours(st, e.p) || !IN_SEASON.has(st.phase) || (p.stats?.ab || 0) < 60) return null;
      const plan = (st.developmentPlans || []).filter(x => x.playerId === p.id && x.source === 'wt_winterball').at(-1);
      return plan ? { gain: plan.applied || 0, plan } : null;
    },
    build: (st, e, { gain, plan }) => {
      const p = st.players[e.p], x = p.stats, v = wordsOf(st, 'winterball', e, 'hittingCoach');
      // r329 §122.230 it paid off: Thank You, or tell them well done; it didn't: more work with them now, or move on
      const more = step('work', { name: p.name, raw: { skill: plan?.keys?.[0], owner: 'hittingCoach', gain: Math.max(0.5, plan?.planned || 1), source: 'cb_winterball' } });
      return result({ _altChoices: { yes: step('praise', { name: p.name }), no: { thanks: 'hittingCoach' } }, sender: coach(st, 'hittingCoach', 'Hitting Coach'), avatar: '🎯', tag: 'TRAINING', _targetPlayerId: p.id,
        subject: v([`${p.name}'s winter ball`, `Winter ball, and ${p.name}`]), preview: `The winter ball ${gain >= 1 ? 'paid off' : 'didn\'t carry over'}…`,
        body: gain >= 1 ? v([`The winter ball paid off: ${p.name} came back a better hitter, and it shows — ${line(p, x)} so far.`, `${p.name} came back from winter ball a better hitter: ${line(p, x)} so far.`])
                        : v([`The winter ball didn't carry over the way I hoped. ${p.name} is at ${line(p, x)} so far. It happens; we'll keep working.`, `Winter ball didn't carry over for ${p.name}: ${line(p, x)} so far. We'll keep working.`]) },
        gain >= 1 ? { yes: step('praise', { name: p.name }), no: { thanks: 'hittingCoach' } } : { yes: more, no: { label: MOVE_ON.work } }, v);
    } },
];

export const useKey = (cb, e) => `${cb.key}:${e.s}:${e.at}`;
export const playerKey = (cb, e) => `${cb.key}@${e.p}`;

/** Our next game, and whether it opens a series. */
function nextGame(state) {
  const sched = state.schedule || [];
  const i = sched.findIndex(g => !g._committed && !g.cancelled && Number.isFinite(g.gameTime));
  return i < 0 ? null : { ...sched[i], opener: i === 0 || !sameOpponent(sched[i - 1], sched[i]) || !!sched[i - 1].isHome !== !!sched[i].isHome };
}

/** A callback due now (the decision in its window, its people still around, not yet used), picked by `rand`. */
export function pickCallback(state, atMs, rand) {
  const used = state.callbacks?.used || {};
  const next = nextGame(state);
  const found = [];
  for (const e of state.gmRecord?.log || []) {
    for (const cb of CALLBACKS) {
      if (cb.match ? !cb.match(e) : !cb.from.includes(e.id)) continue;
      if (!cb.choices.includes(e.c)) continue;
      const age = (atMs - e.at) / DAY;
      if (age < cb.days[0] || age > cb.days[1] || used[useKey(cb, e)] != null) continue;
      if (e.p && atMs - (used[playerKey(cb, e)] ?? -Infinity) < CB.samePlayerDays * DAY) continue;   // (not the same story about the same player again soon)
      const ctx = cb.fits(state, e, atMs, next);
      if (ctx) found.push({ cb, e, ctx });
    }
  }
  if (!found.length) return null;
  return found[Math.floor(rand() * found.length)];
}
