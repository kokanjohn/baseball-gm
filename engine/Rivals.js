/**
 * engine/Rivals.js
 * r302 §122.193 Rivals and history (the design: §122.192): each club's past with ours, and what it does.
 *
 *   pastOf(state)                  the invented past (from the save's dice and the league, not stored): three or four
 *                                  clubs, one arch-rival (a division club, two grudges), one or two old grudges, one
 *                                  friendly club. [{ teamId, role, moments: [{ kind, sting, text }] }]
 *   historyWith(state, teamId, atMs)  every moment with a club, the past's and play's, each with its sting as it
 *                                  stands (play's fade; the past's don't): [{ kind, sting, text, atMs?, made }]
 *   levelWith(state, teamId, atMs) 'bitter' | 'rival' | 'neutral' | 'friendly', from the summed stings (RIVAL)
 *   tradeTerms(state, teamId, atMs)  { bar, callShare, refuses, why }: what the level does to a deal and a call
 *   crowdLift(state, teamId, atMs) a rival's visit: more of the seats filled
 *   worstLine(state, teamId, atMs) the moment that stings most (or warms most, for a friend), as a sentence
 *
 * Play's moments are written by engine/cards/RivalCards.js into s.rivals = { moments: [{ teamId, kind, key, atMs,
 * text }] }. Never a number on a screen: felt in the messages, the deals and the calls (the user's choice).
 * PURE: no StateManager.
 */
import { seasonName, leagueSeason, seasonOfYear, seasonOfEntry } from './Seasons.js';   // r342 §122.243 the league's count
import { PAST, MADE, RIVAL } from '../data/rivals.js';
import { dice, diceSeed } from './Dice.js';
import { ballDate } from './BallDate.js';

const DAY = 86_400_000;
const shuffle = (arr, rand) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** The save's first season's year on the baseball calendar. */
function baseYear(state) {
  const g = (state.schedule || []).find(x => x.date);
  const y = g ? Number(g.date.slice(0, 4)) : new Date().getFullYear();
  return y - ((state.seasonNum || 1) - 1);
}

let _past = { key: null, out: null };
/** The invented past: three or four clubs. */
export function pastOf(state) {
  const teams = (state.leagueTeams || []).filter(t => t && t.id !== 'user');
  if (!teams.length) return [];
  const key = `${diceSeed(state)}|${teams.map(t => t.id).join(',')}`;
  if (_past.key === key) return _past.out;
  const rand = dice(diceSeed(state), 'rivals-past');
  const div = state.userTeam?.divisionId;
  const mine = shuffle(teams.filter(t => t.divisionId === div), rand), others = shuffle(teams.filter(t => t.divisionId !== div), rand);
  const pick = (list) => list.shift();
  const arch = pick(mine.length ? mine : others);
  const grudges = [pick(others.length ? others : mine)];
  if (rand() < 0.5) { const g2 = pick(mine.length ? mine : others); if (g2) grudges.push(g2); }
  const friend = pick(others.length ? others : mine);
  const y0 = baseYear(state);
  const grudgeKinds = shuffle(PAST.grudge, rand);
  const names = shuffle(PAST.oldNames, rand);
  const fill = (m) => ({ kind: m.kind, sting: m.sting, text: m.text.replace('{year}', `Season ${seasonOfYear(state, y0 - 2 - Math.floor(rand() * 17))}`)   /* (r342 §122.243 the league's count; 2–18 seasons back, never before Season 1) */.replace('{old_name}', names.pop() || 'an old star') });
  const out = [];
  if (arch) out.push({ teamId: arch.id, role: 'arch', moments: [fill(grudgeKinds.pop()), fill(grudgeKinds.pop())] });
  for (const g of grudges.filter(Boolean)) out.push({ teamId: g.id, role: 'grudge', moments: [fill(grudgeKinds.pop())] });
  if (friend) out.push({ teamId: friend.id, role: 'friendly', moments: [fill(shuffle(PAST.friendly, rand)[0])] });
  _past = { key, out };
  return out;
}

/** Every moment with a club, each sting as it stands now. */
export function historyWith(state, teamId, atMs) {
  const out = [];
  for (const m of pastOf(state).find(p => p.teamId === teamId)?.moments || []) out.push({ ...m, made: false });
  for (const m of state?.rivals?.moments || []) {
    if (m.teamId !== teamId || (Number.isFinite(atMs) && m.atMs > atMs)) continue;
    const def = MADE[m.kind];
    if (!def) continue;
    const age = Number.isFinite(atMs) ? Math.max(0, (atMs - m.atMs) / DAY) : 0;
    const sting = def.sting * Math.max(0, 1 - age / def.fadeDays);
    if (Math.abs(sting) < 0.05) continue;
    out.push({ kind: m.kind, sting: Math.round(sting * 100) / 100, text: m.text, atMs: m.atMs, made: true });
  }
  return out;
}

/** The level with a club. */
export function levelWith(state, teamId, atMs) {
  const sum = historyWith(state, teamId, atMs).reduce((a, m) => a + m.sting, 0);
  return sum <= RIVAL.bitter ? 'bitter' : sum <= RIVAL.rival ? 'rival' : sum >= RIVAL.friendly ? 'friendly' : 'neutral';
}

/** The moment that stings most (or warms most, for a friendly club), as a sentence. */
export function worstLine(state, teamId, atMs) {
  const h = historyWith(state, teamId, atMs);
  if (!h.length) return null;
  const friendly = levelWith(state, teamId, atMs) === 'friendly';
  const m = [...h].sort((a, b) => (friendly ? b.sting - a.sting : a.sting - b.sting))[0];
  return m?.text || null;
}

/** What the history does to a deal and a call. */
export function tradeTerms(state, teamId, atMs) {
  const level = levelWith(state, teamId, atMs);
  return {
    level,
    bar: RIVAL.bar[level] || 0,
    callShare: level === 'bitter' ? 0 : RIVAL.callShare[level] ?? 1,
    refuses: level === 'bitter',
    why: level === 'bitter' ? worstLine(state, teamId, atMs) : null,
  };
}

/** A rival's visit: more of the seats filled. */
export const crowdLift = (state, teamId, atMs) => RIVAL.crowd[levelWith(state, teamId, atMs)] || 0;

/** "July" (the baseball calendar's month of a moment). */
export const monthOf = (state, ms) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][ballDate(state, ms).getMonth()];

/** The clubs with any history now (the past's and play's). */
export function clubsWithHistory(state, atMs) {
  const ids = new Set([...pastOf(state).map(p => p.teamId), ...(state?.rivals?.moments || []).map(m => m.teamId)]);
  return [...ids].filter(id => historyWith(state, id, atMs).length);
}

/** r302 Backing out of a deal they'd accepted: a moment, written into the draft (Negotiation, inside its mutate). */
export function noteBackout(draft, teamId, atMs) {
  const key = `backout:${teamId}:${atMs}`;
  draft.rivals ||= { moments: [], done: {} };
  if (draft.rivals.done?.[key]) return;
  const text = MADE.backout.text.replace('{month}', monthOf(draft, atMs));
  draft.rivals.moments = [...(draft.rivals.moments || []), { teamId, kind: 'backout', key, atMs, text }];
  draft.rivals.done = { ...(draft.rivals.done || {}), [key]: atMs };
}
