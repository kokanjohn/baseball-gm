/**
 * engine/StarredNews.js — r375 §122.276 what Scouting has to tell us about our starred players, and the rare feats
 * around the league, read from what really happened: the players' status (a club, the free agents, waivers, the IL),
 * the games' box scores, each player's game log (the last 45 games) and the season's line.
 *
 *   statusOf(state, p)              → { teamId, fa, waivers, hurt, days }
 *   statusNews(state, seen)         → [{ kind: 'available'|'gone'|'hurt', id, how, teamId, days }]
 *   gamesBetween(state, from, to)   → [{ g, box, ended, user, sides: { home: teamId, away: teamId } }]
 *   featsIn(game)                   → [{ feat: 'perfect'|'noHitter'|'cycle'|'hr3'|'k15', ids, teamId, vsId, line }]
 *   bigLine(x, pitcher)             → the line's words when it's a big game, else null
 *   streakOf(p)                     → { hit, hitFrom, slumpAb, slumpFrom, scoreOuts, scoreFrom }
 *   milestonesCrossed(p, prev)      → [{ stat, mark }]   (the season's line against the last look's)
 *   leaderRanks(state)              → { [playerId]: { [cat]: rank } }   (the top three of the League screen's categories)
 *   formOf(p, atMs)                 → { dir: 'hot'|'cold', imp15, impS } or null
 *
 * Pure: takes the state; no StateManager.
 */
import { STARRED, PLAYER_GROUP } from '../data/constants.js';
import { computePlayerIMP } from './IMPEngine.js';

const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const ON_CLUB = (p) => !!p?.teamId && p.group !== PLAYER_GROUP.FREE_AGENT && !p.onWaivers;

/** Where the player stands now. */
export function statusOf(state, p) {
  const days = p?.injury?.days || 0;
  return {
    teamId: ON_CLUB(p) ? p.teamId : null,
    fa: p?.group === PLAYER_GROUP.FREE_AGENT,
    waivers: !!p?.onWaivers || (state.waiverPool || []).includes(p?.id),
    hurt: !!p?.isInjured && days >= STARRED.hurtDays,
    days,
  };
}

/** What changed for the starred players since `seen` (their last look's status): newly available, gone to a club, hurt. */
export function statusNews(state, ids, seen) {
  const out = [];
  for (const id of ids) {
    const p = state.players?.[id], was = seen?.[id]?.st;
    if (!p || !was) continue;
    const now = statusOf(state, p);
    if (now.waivers && !was.waivers) out.push({ kind: 'available', id, how: 'waivers' });
    else if (now.fa && !was.fa) out.push({ kind: 'available', id, how: 'fa' });
    else if (now.teamId && now.teamId !== 'user' && (was.fa || was.waivers)) out.push({ kind: 'gone', id, how: was.waivers ? 'claimed' : 'signed', teamId: now.teamId });
    if (now.hurt && !was.hurt && now.teamId) out.push({ kind: 'hurt', id, teamId: now.teamId, days: now.days });
  }
  return out;
}

/** The games (ours and the league's) that ended in (fromMs, toMs], with their box scores. */
export function gamesBetween(state, fromMs, toMs) {
  const out = [];
  for (const g of state.schedule || []) {
    if (!g._committed || g.isSpring || !g.boxScore || !(g.endedAt > fromMs && g.endedAt <= toMs)) continue;
    const opp = g.opponentId;
    out.push({ g, box: g.boxScore, ended: g.endedAt, user: true, sides: g.boxScore.userIsHome ? { home: 'user', away: opp } : { home: opp, away: 'user' } });
  }
  for (const games of Object.values(state.leagueSchedule?.dayMap || {})) {
    for (const g of games) {
      if (!g.played || g.isSpring || g.isAllStar || !g.boxScore || !(g.endedAt > fromMs && g.endedAt <= toMs)) continue;
      out.push({ g, box: g.boxScore, ended: g.endedAt, user: false, sides: { home: g.homeId, away: g.awayId } });
    }
  }
  return out.sort((a, b) => a.ended - b.ended);
}

/** A hitter's line, its singles, doubles, triples and home runs (the box has hits, doubles, home runs and total bases). */
export function hitsOf(x) {
  const h = x.h || 0, d = x.doubles || 0, hr = x.hr || 0;
  const t = Math.max(0, Math.round(((x.tb || 0) - h - d - 3 * hr) / 2));
  return { h, s: Math.max(0, h - d - t - hr), d, t, hr };
}

const w = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const ipText = (outs) => `${Math.floor(outs / 3)}${outs % 3 ? ` ${outs % 3}/3` : ''}`;

/** The rare feats in one game (from its box score). */
export function featsIn(game) {
  const out = [];
  for (const side of ['home', 'away']) {
    const other = side === 'home' ? 'away' : 'home';
    const b = game.box[side], ob = game.box[other];
    if (!b || !ob) continue;
    const teamId = game.sides[side], vsId = game.sides[other];
    // a no-hitter (and a perfect game) by this side's pitchers
    const pitchers = b.pitchers || [];
    const outs = pitchers.reduce((a, x) => a + (x.ipOuts || 0), 0);
    if ((ob.hits ?? (ob.hitters || []).reduce((a, x) => a + (x.h || 0), 0)) === 0 && outs >= STARRED.feat.noHitOuts && pitchers.length) {
      const walks = pitchers.reduce((a, x) => a + (x.bb || 0), 0), hbp = (ob.hitters || []).reduce((a, x) => a + (x.hbp || 0), 0);
      const perfect = !walks && !hbp && !(b.errors || 0);
      out.push({ feat: perfect ? 'perfect' : 'noHitter', ids: pitchers.map(x => x.id), teamId, vsId, line: pitchers.length > 1 ? 'combined' : 'alone' });
    }
    for (const x of b.hitters || []) {
      const k = hitsOf(x);
      if (k.s && k.d && k.t && k.hr) out.push({ feat: 'cycle', ids: [x.id], teamId, vsId, line: `${k.h} for ${x.ab}` });
      else if (k.hr >= STARRED.feat.hr) out.push({ feat: 'hr3', ids: [x.id], teamId, vsId, line: `${w(k.hr)} home runs` });
    }
    for (const x of pitchers) if ((x.k || 0) >= STARRED.feat.k) out.push({ feat: 'k15', ids: [x.id], teamId, vsId, line: `${x.k} strikeouts` });
  }
  return out;
}

/** A big game's words (a starred player's), or null. */
export function bigLine(x, pitcher) {
  const B = STARRED.big;
  if (pitcher) {
    const outs = x.ipOuts || 0, er = x.er || 0, k = x.k || 0;
    if (!((outs >= B.ipOuts && er <= B.er) || k >= B.k)) return null;
    const runs = er === 0 ? 'no runs' : er === 1 ? 'one run' : `${w(er)} runs`;
    return `${ipText(outs)} innings, ${runs}${k ? `, ${k} strikeouts` : ''}`;
  }
  const k = hitsOf(x), rbi = x.rbi || 0;
  if (!(k.h >= B.hits || k.hr >= B.hr || rbi >= B.rbi)) return null;
  const parts = [`${k.h} for ${x.ab || k.h}`];
  if (k.hr) parts.push(k.hr === 1 ? 'a home run' : `${w(k.hr)} home runs`);
  if (rbi) parts.push(`${rbi} RBI`);
  return parts.length > 2 ? `${parts[0]} with ${parts[1]} and ${parts[2]}` : parts.join(' with ');
}

/** A hitter's streak and slump, a pitcher's scoreless run, from the game log (games with a chance: at-bats, an outing). */
export function streakOf(p) {
  const log = (p?._impGameLog || []).filter(e => Number.isFinite(e.atMs));
  const out = { hit: 0, hitFrom: null, slumpAb: 0, slumpFrom: null, scoreOuts: 0, scoreFrom: null };
  if (isP(p)) {
    for (let i = log.length - 1; i >= 0; i--) {
      const s = log[i].stats || {};
      if (!(s.ip > 0)) continue;
      if ((s.er || 0) > 0) break;
      out.scoreOuts += Math.round((s.ip || 0) * 3); out.scoreFrom = log[i].atMs;
    }
    return out;
  }
  for (let i = log.length - 1; i >= 0; i--) {
    const s = log[i].stats || {};
    if (!(s.ab > 0)) continue;
    if (!(s.h > 0)) break;
    out.hit++; out.hitFrom = log[i].atMs;
  }
  for (let i = log.length - 1; i >= 0; i--) {
    const s = log[i].stats || {};
    if (!(s.ab > 0)) continue;
    if (s.h > 0) break;
    out.slumpAb += s.ab; out.slumpFrom = log[i].atMs;
  }
  return out;
}

const MS_KEYS = (p) => isP(p) ? ['w', 'k', 'sv'] : ['hr', 'rbi', 'h', 'sb'];
/** The season's counts a milestone is read from. */
export const milestoneSnap = (p) => Object.fromEntries(MS_KEYS(p).map(k => [k, p?.stats?.[k] || 0]));
/** The round numbers crossed since the last look's counts. */
export function milestonesCrossed(p, prev) {
  if (!prev) return [];
  const out = [];
  for (const k of MS_KEYS(p)) for (const mark of STARRED.milestones[k] || []) {
    if ((prev[k] || 0) < mark && (p.stats?.[k] || 0) >= mark) out.push({ stat: k, mark });
  }
  return out;
}

/** The top three in each of the League screen's categories (AVG and ERA among the qualified). */
export function leaderRanks(state, teamGames) {
  const ids = [...(state.userTeam?.rosterIds || []), ...(state.leagueTeams || []).flatMap(t => t.rosterIds || [])];
  const ps = ids.map(id => state.players?.[id]).filter(Boolean);
  const hit = ps.filter(p => !isP(p) && (p.stats?.ab || 0) > 0), pit = ps.filter(p => isP(p) && (p.stats?.ip || 0) > 0);
  const avg = (p) => p.stats.h / p.stats.ab, era = (p) => p.stats.er / p.stats.ip * 9;
  const cats = {
    avg: hit.filter(p => p.stats.ab >= STARRED.qualAb * teamGames).sort((a, b) => avg(b) - avg(a)),
    hr: hit.filter(p => p.stats.hr > 0).sort((a, b) => b.stats.hr - a.stats.hr),
    rbi: hit.filter(p => p.stats.rbi > 0).sort((a, b) => b.stats.rbi - a.stats.rbi),
    sb: hit.filter(p => p.stats.sb > 0).sort((a, b) => (b.stats.sb || 0) - (a.stats.sb || 0)),
    era: pit.filter(p => p.stats.ip >= STARRED.qualIp * teamGames).sort((a, b) => era(a) - era(b)),
    w: pit.filter(p => p.stats.w > 0).sort((a, b) => (b.stats.w || 0) - (a.stats.w || 0)),
    k: pit.filter(p => p.stats.k > 0).sort((a, b) => b.stats.k - a.stats.k),
    sv: pit.filter(p => p.stats.sv > 0).sort((a, b) => (b.stats.sv || 0) - (a.stats.sv || 0)),
  };
  const val = { avg: (p) => avg(p).toFixed(3).replace(/^0/, ''), hr: (p) => p.stats.hr, rbi: (p) => p.stats.rbi, sb: (p) => p.stats.sb, era: (p) => era(p).toFixed(2), w: (p) => p.stats.w, k: (p) => p.stats.k, sv: (p) => p.stats.sv };
  const out = {};
  for (const [cat, list] of Object.entries(cats)) {
    // (a rank is shared by a tie: the number ahead of the player, plus one)
    list.slice(0, 6).forEach((p) => {
      const ahead = list.filter(q => String(val[cat](q)) !== String(val[cat](p)) && list.indexOf(q) < list.indexOf(p)).length;
      if (ahead < 3) (out[p.id] ||= {})[cat] = { rank: ahead + 1, value: val[cat](p) };
    });
  }
  return out;
}

/** Form: Impact over the last 15 days well above or below the season's (both with a fair sample). */
export function formOf(p, atMs) {
  const imp = computePlayerIMP(p, 0, atMs);
  if (!imp || imp.imp15 == null || imp.impS == null) return null;
  const gap = imp.imp15 - imp.impS;
  if (Math.abs(gap) < STARRED.formGap) return null;
  return { dir: gap > 0 ? 'hot' : 'cold', imp15: imp.imp15, impS: imp.impS };
}
