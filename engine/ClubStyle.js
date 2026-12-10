/**
 * engine/ClubStyle.js — r362 §122.263 how each CPU club works the free agents and the waiver wire.
 *
 * Every club has a style, from patient (0: it trusts the ratings and its own players, looks now and then, and moves only
 * for a clear upgrade) to a hawk (1: it looks every day, reads the last couple of weeks, and jumps on a hot player,
 * sometimes on a fluke). It's the club's own (a pure function of the save's seed and the club), fixed for the save.
 *
 *   clubStyle(state, team)                 → 0..1
 *   statPoints(state, p)                   → { recent, season } rating points: how far the player's Impact runs above
 *                                             (+) or below (−) what the rating says, shrunk by the sample
 *   clubValue(state, team, p, atMs)        → the player as this club sees them: the rating (cpuView) and the numbers,
 *                                             as much as the club trusts them
 *   weakestFor(state, team, p, atMs)       → the club's weakest healthy player in the role, as the club sees them
 *                                             (a player it signed in the last CLUB_STYLE.settleDays isn't judged yet)
 *   looksToday(state, team, atMs)          → does the club look at the free agents today?
 *   upgradeMargin(style, base)             → how much better a player must look before the club moves
 *
 * PURE: no StateManager.
 */
import { CLUB_STYLE, PLAYER_GROUP, INDIE } from '../data/constants.js';
import { cpuView } from './Diamonds.js';
import { primaryPos } from './Positions.js';
import { diceSeed, dice } from './Dice.js';

const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const DAY = 86_400_000;

/** The club's style: 0 patient … 1 a hawk (spread evenly over the league's clubs by the seed). */
export function clubStyle(state, team) {
  if (!team?.id) return 0.5;
  if (Number.isFinite(team.faStyle)) return team.faStyle;
  return dice(diceSeed(state), 'club-style', team.id)();
}

const _pa = (s) => (s.ab || 0) + (s.bb || 0) + (s.hbp || 0) + (s.sf || 0);
const _n = (p, s) => isP(p) ? (s?.ip || 0) : _pa(s || {});

/**
 * What Impact the rating predicts (CLUB_STYLE.expect: a straight line through the league's own players). The games an
 * unsigned player plays off-screen (the log's `ind` games) face a level a little below ours (INDIE.level of the way up
 * from the unsigned's own average, state.indie.meanOvr): read against that, by their share of the recent games.
 */
function _expected(state, p) {
  const [mid, per] = isP(p) ? CLUB_STYLE.expectP : CLUB_STYLE.expectH;
  const here = ((p.ovr || 0) - mid) * per;
  const own = state.indie?.meanOvr?.[isP(p) ? 'p' : 'h'];
  const log = p._impGameLog || [], share = log.length ? log.filter(e => e.ind).length / log.length : 0;
  if (!share || !Number.isFinite(own)) return here;
  const indMid = own + (mid - own) * INDIE.level;
  const there = ((p.ovr || 0) - indMid) * per;
  return here + (there - here) * share;
}

/** The player's sample this season (wherever played): PA or IP. */
function _sample(p) {
  return _n(p, p.stats);
}

/**
 * How far the numbers run from the rating, in rating points (CLUB_STYLE.ptsPerImp each point of Impact), recent (the
 * 15-day window, else the 30-day) and the season's, each shrunk toward nothing by the season's sample. 0 with no numbers.
 */
export function statPoints(state, p) {
  const imp = state.impScores?.[p?.id];
  if (!imp) return { recent: 0, season: 0 };
  const n = _sample(p), full = isP(p) ? CLUB_STYLE.fullIP : CLUB_STYLE.fullPA;
  const shrink = Math.min(1, n / full);
  const exp = _expected(state, p), k = CLUB_STYLE.ptsPerImp;
  const recentImp = imp.imp15 ?? imp.imp30 ?? null, seasonImp = imp.impS ?? imp.imp30 ?? null;
  return {
    recent: recentImp == null ? 0 : (recentImp - exp) * k * Math.min(shrink, CLUB_STYLE.recentShrink),
    season: seasonImp == null ? 0 : (seasonImp - exp) * k * shrink,
  };
}

/** How much the club goes by the numbers (vs the rating), and how much by the last couple of weeks. */
export function trust(style) {
  return { stats: CLUB_STYLE.trust[0] + (CLUB_STYLE.trust[1] - CLUB_STYLE.trust[0]) * style, recent: style };
}

/** The player as this club sees them, in rating points. */
export function clubValue(state, team, p, atMs) {
  const style = clubStyle(state, team), t = trust(style);
  const s = statPoints(state, p);
  return cpuView(p, atMs) + t.stats * (t.recent * s.recent + (1 - t.recent) * s.season);
}

/** The club's weakest healthy player in the player's role, as the club sees them (newcomers get time). */
export function weakestFor(state, team, player, atMs) {
  const P = isP(player);
  const peers = (team.rosterIds || []).map(id => state.players[id]).filter(p =>
    p && p.id !== player.id && p.group !== PLAYER_GROUP.IL && !p.isInjured
    && !(Number.isFinite(p._joinedAtMs) && atMs - p._joinedAtMs < CLUB_STYLE.settleDays * DAY)
    && !(Number.isFinite(p._acquiredAtMs) && atMs - p._acquiredAtMs < CLUB_STYLE.settleDays * DAY)   // (signed, claimed or traded for)
    && (P ? p.pos === player.pos : !isP(p) && primaryPos(p) === primaryPos(player)));
  let best = null;
  for (const p of peers) { const v = clubValue(state, team, p, atMs); if (!best || v < best.v) best = { p, v }; }
  return best;
}

/** Does the club look at the free agents today? A hawk every day; a patient club now and then. */
export function looksToday(state, team, atMs) {
  const style = clubStyle(state, team);
  const chance = CLUB_STYLE.look[0] + (CLUB_STYLE.look[1] - CLUB_STYLE.look[0]) * style;
  return dice(diceSeed(state), 'club-look', team.id, Math.floor(atMs / DAY))() < chance;
}

/** How much better a player must look: `base` for a middling club, more for a patient one, less for a hawk. */
export function upgradeMargin(style, base) {
  return base + CLUB_STYLE.margin * (0.5 - style) * 2;
}
