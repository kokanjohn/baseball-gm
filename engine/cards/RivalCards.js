/**
 * engine/cards/RivalCards.js
 * r302 §122.193 Rivals and history, told and recorded (the design: §122.192).
 *
 *   recordHistory(atMs)   after each of our games, and each winter day: the history play has made since, written into
 *                         s.rivals.moments (once each, by its key), each told in a message (riv_new):
 *                           - a playoff series between us (eliminating them stings them most)
 *                           - a division race decided by three games or fewer between the top two
 *                           - a soured trade: the player we sent hurt soon after, or the one we got taking off
 *                           - a completed trade (goodwill; told only when it makes a friend)
 *                           - a tense series: three or more hit batters between us
 *                         and, once a save, the manager's briefing on the clubs with a past (riv_brief).
 *
 * Every message comes through _deliverAt (the one way in).
 */
import { seasonName, leagueSeason, seasonOfYear, seasonOfEntry } from '../Seasons.js';   // r342 §122.243 the league's count
import * as StateManager from '../../store/StateManager.js';
import { MADE, RIVAL } from '../../data/rivals.js';
import { RIVAL_POOL } from '../../data/cards-rivals.js';
import * as R from '../Rivals.js';
import { allSeries } from '../PlayoffEngine.js';
import { clockNow } from '../Clock.js';
import { dice, diceSeed, withDice } from '../Dice.js';
import { _deliverAt } from './Delivery.js';
import { _createInstance } from './Selection.js';

const DAY = 86_400_000;
const DEF = Object.freeze(Object.fromEntries(RIVAL_POOL.map(d => [d.id, d])));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const ROUND = { WILD_CARD: 'wild-card game', FIRST_ROUND: 'first round', DIVISION_SERIES: 'division series', WORLD_SERIES: 'World Series' };
const AFTER = {
  bitter: "I wouldn't expect a call from their front office for a while.",
  rival: 'Expect their front office to make us pay for it in any deal.',
  neutral: "It's one more thing between the two clubs.",
  friendly: 'Their front office will remember that kindly.',
};

const club = (st, id) => (st.leagueTeams || []).find(t => t.id === id);
const clubName = (st, id) => `the ${club(st, id)?.name || 'other club'}`;

/**
 * A message from the pool, with its facts, parked for the next quarter hour after `atMs`. Its words are drawn from its
 * own seeded stream (by its key), and its moment rounded, so live play and the look-ahead's catch-up (a few seconds
 * apart) make the same message at the same moment, and draw nothing from the world's stream.
 */
function send(st, id, key, atMs, values, fields = {}) {
  const at = Math.ceil(atMs / QUARTER) * QUARTER + QUARTER;
  const inst = withDice(dice(diceSeed(st), 'rival-msg', key), () => _createInstance(DEF[id], { _facts: { values, amountsK: {} } }, st));
  if (!inst) return null;
  return _deliverAt({ ...inst, ...fields, _rosterKey: key, expiresAtMs: at + 2 * DAY }, at);
}
/** r330 §122.231 new history's word with that club: a friendly one, a call (or Thank You); one it stung, mend it (or let it lie). */
function wordFor(st, teamId, level, key) {
  const r = dice(diceSeed(st), 'rival-word', key);
  const pick = (xs) => xs[Math.floor(r() * xs.length) % xs.length];
  if (level === 'friendly' || level === 'neutral') return { _aroundClubId: teamId, _rivalWord: 'call' };
  return { _aroundClubId: teamId, _rivalWord: 'mend',
    yesLabel: pick(['Call Their GM to Smooth It Over', 'Reach Out and Mend It', 'A Call to Clear the Air']),
    noLabel: pick(['Let It Lie', 'Leave It Alone', 'It\'ll Pass']), _raw: { ...DEF.riv_new, onNo: null, _thanks: null },
    noMsg: pick(['We\'ll let it lie.', 'Leaving it alone.']) };
}
const QUARTER = 15 * 60_000;

/** Record a moment (once, by key) and tell it. */
function record(teamId, kind, key, atMs, words, { quiet = false } = {}) {
  const st = StateManager.get();
  if (st.rivals?.done?.[key]) return false;
  const def = MADE[kind];
  let text = def.text;
  for (const [k, v] of Object.entries(words)) text = text.replace(`{${k}}`, v);
  const before = R.levelWith(st, teamId, atMs);
  StateManager.mutate(s => {
    s.rivals ||= { moments: [], done: {} };
    s.rivals.moments = [...(s.rivals.moments || []), { teamId, kind, key, atMs, text }];
    s.rivals.done = { ...(s.rivals.done || {}), [key]: atMs };
  });
  const st2 = StateManager.get();
  const level = R.levelWith(st2, teamId, atMs);
  if (quiet && !(level === 'friendly' && before !== 'friendly')) return true;
  const name = clubName(st2, teamId);
  send(st2, 'riv_new', `rival:new:${key}`, atMs, { club: name, club_cap: cap(name), moment: text, moment_cap: cap(text), after_line: AFTER[level], after_line_lc: AFTER[level].charAt(0).toLowerCase() + AFTER[level].slice(1) },
       wordFor(st2, teamId, level, key));
  return true;
}

/** The manager's briefing, once a save. */
function brief(atMs) {
  const st = StateManager.get();
  if (st.rivals?.briefed) return;
  const past = R.pastOf(st);
  if (!past.length) return;
  // a new save's: after its first days' welcomes (two days into the schedule); an old save's: now
  const first = Math.min(...(st.schedule || []).filter(g => Number.isFinite(g.gameTime)).map(g => g.gameTime));
  const d = new Date(first); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + 2); d.setHours(10, 0, 0, 0);
  const briefAt = Math.max(atMs, d.getTime());
  if (briefAt - atMs > 18 * 3_600_000) return;   // (not yet: it's parked when its day is near)
  const lines = past.map(p => {
    const n = cap(clubName(st, p.teamId));
    const ms = p.moments.map(m => m.text);
    if (p.role === 'arch') return `${n} are the ones the fans circle: ${ms.join(', and ')}.`;
    if (p.role === 'friendly') return `${n} have been good to us: ${ms[0]}.`;
    return `${n} still bring up ${ms[0]}.`;
  });
  StateManager.mutate(s => { s.rivals ||= { moments: [], done: {} }; s.rivals.briefed = atMs; });
  send(StateManager.get(), 'riv_brief', 'rival:brief', briefAt, { rival_lines: lines.join(' ') });
}

/** The history play has made since the last look. */
export function recordHistory(atMs = clockNow()) {
  let st = StateManager.get();
  if (!st?.leagueTeams?.length) return;
  brief(atMs);
  st = StateManager.get();
  const season = st.seasonNum || 1;
  const year = seasonName(season);   // r342 §122.243 "the Season 21 division series", the league's count

  // A playoff series between us.
  for (const s of allSeries(st.playoffBracket)) {
    if (s.status !== 'final' || !s.teamA || !s.teamB) continue;
    const ours = s.teamA.id === 'user' ? 'A' : s.teamB.id === 'user' ? 'B' : null;
    if (!ours) continue;
    const them = ours === 'A' ? s.teamB.id : s.teamA.id;
    record(them, s.winner === ours ? 'po_won' : 'po_lost', `po:${season}:${s.id}`, atMs, { year, round: ROUND[s.round] || 'postseason series' });
  }

  // A division race decided late: the regular season over, us and a club the top two, three games or fewer apart.
  const reg = (st.schedule || []).filter(g => !g.isSpring && !g.isPlayoff && !g.cancelled);
  if (reg.length && reg.every(g => g._committed || g.status === 'final')) {
    const div = (st.userTeam?.divisionId === 'B' ? st.standings?.divB : st.standings?.divA) || [];
    const top = [...div].sort((a, b) => (b.wins - b.losses) - (a.wins - a.losses)).slice(0, 2);
    if (top.length === 2 && top.some(t => t.id === 'user')) {
      const other = top.find(t => t.id !== 'user');
      const gap = ((top[0].wins - top[1].wins) + (top[1].losses - top[0].losses)) / 2;
      if (other && gap <= RIVAL.raceGap) record(other.id, top[0].id === 'user' ? 'race_won' : 'race_lost', `race:${season}`, atMs, { year, gap: gap === 0 ? 'a tiebreaker' : gap === 1 ? 'a game' : `${gap} games` });
    }
  }

  // Trades: a completed one (goodwill), and one that soured soon after.
  for (const p of Object.values(st.players || {})) {
    if (!p?._tradedFrom || !Number.isFinite(p._acquiredAtMs) || atMs - p._acquiredAtMs > 400 * DAY) continue;
    const toUs = p.teamId === 'user' && p._tradedFrom !== 'user';
    const fromUs = p._tradedFrom === 'user' && p.teamId && p.teamId !== 'user';
    if (!toUs && !fromUs) continue;
    const other = toUs ? p._tradedFrom : p.teamId;
    if (!club(st, other)) continue;
    record(other, 'trade_done', `deal:${other}:${p._acquiredAtMs}`, p._acquiredAtMs, { month: R.monthOf(st, p._acquiredAtMs) }, { quiet: true });
    if (atMs - p._acquiredAtMs > RIVAL.soonDays * DAY * 2) continue;
    const inj = p.injury;
    if (fromUs && inj?.status === 'il' && (inj.days || 0) >= RIVAL.hurtDays && Number.isFinite(inj.injuredAt) && inj.injuredAt - p._acquiredAtMs <= RIVAL.soonDays * DAY)
      record(other, 'trade_hurt', `hurt:${p.id}:${p._acquiredAtMs}`, atMs, { player: p.name });
    if (toUs && Number.isFinite(p._ovrAtTrade) && (p.ovr || 0) - p._ovrAtTrade >= RIVAL.bloomOvr && atMs - p._acquiredAtMs <= RIVAL.soonDays * DAY)
      record(other, 'trade_bloom', `bloom:${p.id}:${p._acquiredAtMs}`, atMs, { player: p.name });
  }

  // Backed out of (recorded by Negotiation): told now.
  for (const m of st.rivals?.moments || []) {
    if (m.kind !== 'backout' || st.rivals.done?.[`told:${m.key}`]) continue;
    StateManager.mutate(s => { s.rivals.done = { ...(s.rivals.done || {}), [`told:${m.key}`]: atMs }; });
    const s2 = StateManager.get(), name = clubName(s2, m.teamId), level = R.levelWith(s2, m.teamId, atMs);
    send(s2, 'riv_new', `rival:new:${m.key}`, atMs, { club: name, club_cap: cap(name), moment: m.text, moment_cap: cap(m.text), after_line: AFTER[level], after_line_lc: AFTER[level].charAt(0).toLowerCase() + AFTER[level].slice(1) },
         wordFor(s2, m.teamId, level, m.key));
  }

  // A tense series: three or more hit batters between us, over a series that's over.
  const ours = (st.schedule || []).filter(g => Number.isFinite(g.gameTime) && !g.cancelled && !g.isSpring);
  for (let i = 0; i < ours.length; i++) {
    const g = ours[i];
    if (i > 0 && ours[i - 1].opponentId === g.opponentId && !!ours[i - 1].isHome === !!g.isHome) continue;   // (a series' first game)
    const series = [g];
    for (let j = i + 1; j < ours.length && ours[j].opponentId === g.opponentId && !!ours[j].isHome === !!g.isHome; j++) series.push(ours[j]);
    const next = ours[i + series.length];
    if (!series.every(x => x._committed) || (next && !next._committed && next.gameTime > atMs + DAY)) continue;
    if (atMs - series[series.length - 1].gameTime > 10 * DAY) continue;   // (only fresh ones: an old save's past isn't rescanned)
    const hbp = series.reduce((a, x) => a + ['home', 'away'].reduce((b, side) => b + (x.boxScore?.[side]?.batters || []).reduce((c, bt) => c + (bt.hbp || 0), 0), 0), 0);
    if (hbp >= RIVAL.tenseHbp) record(g.opponentId, 'tense', `tense:${g.gameTime}`, atMs, { month: R.monthOf(st, g.gameTime), n: String(hbp) });
  }
}
