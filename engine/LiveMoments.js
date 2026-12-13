/**
 * engine/LiveMoments.js — r383 §122.284 the moments in one of our games that call for a quick decision, read from the
 * game as it will be played (its plays are simulated at first pitch; each moment lands when its play is shown).
 *
 *   playMoments(state, game) → [{ kind, at, facts }]   from the plays: a no-hitter through seven, a milestone ball, extra
 *                                                       innings past the 11th, a blowout in the 7th, the benches clearing,
 *                                                       a grand slam, a tie game in the 7th (beer), a late rally
 *   parkMoments(state, game, r) → [{ kind, at, facts }] from the park: a huge crowd, a proposal, bees, a fan on the
 *                                                       field, a celebrity, the video board, a cold or hot night, the last
 *                                                       train, rival fans, and the park's own (the suite, the broadcast feed…)
 *   pickMoments(cands, state, game, r) → the one to three for this game, 25 minutes or more apart (the road: one at most,
 *                                        from the play)
 *
 * Pure: takes the state; no StateManager.
 */
import { LIVE } from '../data/constants.js';
import { clubLine } from './IndieLeague.js';

const MIN = 60_000;
const ord = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th')}`;
const w = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const ours = (state, id) => state.players?.[id]?.teamId === 'user';

/** The plays a moment can come from: up to a suspension (the rest are another day's). */
function _played(game) {
  const plays = game.plays || [];
  const stop = plays.findIndex(p => p.type === 'game_suspended');
  return (stop >= 0 ? plays.slice(0, stop) : plays).filter(p => Number.isFinite(p._timestamp) && p._timestamp > 0);
}

/** The moments the plays will bring. */
export function playMoments(state, game) {
  const plays = _played(game), out = [];
  if (!plays.length) return out;
  const home = !!game.isHome;
  const opp = game.opponent || 'them';
  const usTop = !home;   // (we bat in the top on the road)
  let hitsAgainst = 0, ourHbp = 0, prevBases = null, doneNoHit = false, doneExtra = false, doneBlow = false, doneTie = false, doneRally = false;
  const career = {};   // our home runs before tonight, then counting
  for (const p of plays) {
    const batOurs = p.batterId && ours(state, p.batterId);
    if (p.batterId && !batOurs && ['single', 'double', 'triple', 'hr'].includes(p.type)) hitsAgainst++;
    const us = p.cumOurScore ?? 0, them = p.cumTheirScore ?? 0;
    if (p.type === 'inning_end') {
      const endOfFull = (p.half === 'BOT') || false;
      // a no-hitter through seven (theirs batting: the bottom on the road, the top at home)
      const theirHalf = home ? 'TOP' : 'BOT';
      if (!doneNoHit && p.half === theirHalf && p.inning === 7 && hitsAgainst === 0) { out.push({ kind: 'noHitter', at: p._timestamp, facts: { inning: '7th', opp } }); doneNoHit = true; }
      // extra innings: the 11th over and still tied
      if (!doneExtra && endOfFull && p.inning >= 11 && us === them) { out.push({ kind: 'extra', at: p._timestamp, facts: { inning: ord(p.inning + 1), opp } }); doneExtra = true; }
      // a blowout: seven or more after the top of the 7th
      if (!doneBlow && p.half === 'TOP' && p.inning === 7 && Math.abs(us - them) >= LIVE.blowout) { out.push({ kind: 'blowout', at: p._timestamp, facts: { margin: w(Math.abs(us - them)), score: `${Math.max(us, them)}–${Math.min(us, them)}`, ahead: us > them ? 'us' : 'them', opp }, angle: us > them ? 'up' : 'down' }); doneBlow = true; }
      // a tie game into the 7th: beer sales usually stop after the 7th
      if (!doneTie && p.half === 'TOP' && p.inning === 7 && us === them && us + them > 0) { out.push({ kind: 'tieBeer', at: p._timestamp, facts: { score: `${us}–${them}`, opp } }); doneTie = true; }
    }
    if (p.batterId && batOurs) {
      // a home run of ours: a first in the league, or a round number in a career
      if (p.type === 'hr') {
        const pl = state.players[p.batterId];
        if (career[p.batterId] == null) career[p.batterId] = (pl?.careerStats?.hr || 0) + (pl?.stats?.hr || 0) - (clubLine(pl)?.hr ?? pl?.stats?.hr ?? 0) + (clubLine(pl)?.hr || 0);
        career[p.batterId]++;
        const n = career[p.batterId];
        if (n === 1 || (n % LIVE.milestoneEvery === 0)) out.push({ kind: 'milestoneBall', at: p._timestamp, facts: { player: pl?.name || 'our hitter', which: n === 1 ? 'first home run in the league' : `${ord(n)} career home run`, n }, pid: p.batterId, angle: n === 1 ? 'first' : 'round' });
        if ((p.rbi || 0) >= 4 && home) out.push({ kind: 'grandSlam', at: p._timestamp, facts: { player: pl?.name || 'our hitter', inning: ord(p.inning), opp }, pid: p.batterId });
      }
      // hit by a pitch, the second of ours tonight (or right after one of ours went deep): the benches empty
      if (p.type === 'hbp') {
        ourHbp++;
        const afterHr = plays[plays.indexOf(p) - 1]?.type === 'hr';
        if (ourHbp === 2 || afterHr) out.push({ kind: 'benches', at: p._timestamp, facts: { player: state.players[p.batterId]?.name || 'our hitter', inning: ord(p.inning), opp }, pid: p.batterId });
      }
      // a late rally at home: down one or two (or tied) in the 8th or 9th, the tying run on
      const half = usTop ? 'TOP' : 'BOT';
      if (!doneRally && home && p.half === half && p.inning >= 8 && them - us >= 0 && them - us <= 2 && (p.outsAfter ?? 0) < 3) {
        const b = p._basesAfter || {}; const on = ['first', 'second', 'third'].filter(k => b[k]).length;
        if (on >= 2 && ['single', 'double', 'walk', 'hbp'].includes(p.type)) { out.push({ kind: 'rally', at: p._timestamp, facts: { inning: ord(p.inning), down: them === us ? 'tied' : `down ${w(them - us)}`, opp } }); doneRally = true; }
      }
    }
    prevBases = p._basesAfter || prevBases;
  }
  return out;
}

/** The moments from the park (at home), each at a fitting point in the game, by the dice. */
export function parkMoments(state, game, r) {
  if (!game.isHome) return [];
  const plays = _played(game);
  if (plays.length < 20) return [];
  const atInning = (inn, half = 'TOP') => plays.find(p => p.type === 'inning_end' && p.inning === inn && p.half === half)?._timestamp
    ?? plays[Math.min(plays.length - 1, Math.floor(plays.length * inn / 9.5))]._timestamp;
  const first = plays[0]._timestamp, last = plays.at(-1)._timestamp;
  const opp = game.opponent || 'them';
  const out = [];
  const cap = state.userTeam?.finances?.market?.capacity || 0;
  const temp = game.weather?.tempF ?? game.wxResult?.conditions?.[0]?.tempF ?? null;
  if (cap && game.attendance >= cap * LIVE.hugeCrowd) out.push({ kind: 'crowd', at: atInning(3), facts: { crowd: Math.round(game.attendance).toLocaleString('en-US'), opp } });
  if (Number.isFinite(temp) && (temp <= LIVE.coldF || temp >= LIVE.hotF)) out.push({ kind: 'weather', at: atInning(4), facts: { temp: String(Math.round(temp)), opp }, angle: temp <= LIVE.coldF ? 'cold' : 'hot' });
  const lateAt = (() => { const d = new Date(first); d.setHours(LIVE.lastTrain[0], LIVE.lastTrain[1], 0, 0); return d.getTime(); })();
  if (last > lateAt + 10 * MIN && lateAt > first) out.push({ kind: 'lastTrain', at: lateAt, facts: { opp } });
  if (game._rival) out.push({ kind: 'rivalFans', at: atInning(2), facts: { opp } });
  // the rarer ones, each its own chance
  const roll = (k) => r() < (LIVE.chance[k] || 0);
  if (roll('proposal')) out.push({ kind: 'proposal', at: atInning(7, 'TOP'), facts: { opp } });
  if (roll('bees')) out.push({ kind: 'bees', at: atInning(2 + Math.floor(r() * 4)), facts: { opp } });
  if (roll('fanOnField')) out.push({ kind: 'fanOnField', at: atInning(5 + Math.floor(r() * 4)), facts: { opp } });
  if (roll('celebrity')) out.push({ kind: 'celebrity', at: atInning(3 + Math.floor(r() * 3)), facts: { opp } });
  if (roll('videoBoard')) out.push({ kind: 'videoBoard', at: atInning(2 + Math.floor(r() * 5)), facts: { opp } });
  for (const k of LIVE.parkOwn) if (roll(k) && (!LIVE.springOnly.includes(k) || game.isSpring) && (LIVE.springOnly.includes(k) || !game.isSpring)) out.push({ kind: k, at: atInning(2 + Math.floor(r() * 6)), facts: { opp } });
  return out.filter(m => Number.isFinite(m.at) && m.at > first && m.at < last);
}

/** The one to three for this game (the road: one at most, from the play), each kind within its season's limit and gap. */
export function pickMoments(cands, state, game, r) {
  const log = state.live?.season === (state.seasonNum || 1) ? state.live : { n: {}, last: {} };
  const lastEver = state.live?.lastEver || {};
  const ok = (m) => (log.n[m.kind] || 0) < (LIVE.perSeason[m.kind] ?? 3)
    && !(lastEver[m.kind] && m.at - lastEver[m.kind] < (LIVE.gapDays[m.kind] ?? 3) * 86_400_000)
    && (!game.isSpring || LIVE.spring.includes(m.kind))
    && (game.isHome || LIVE.road.includes(m.kind));
  const ranked = cands.filter(ok).map(m => ({ ...m, w: (LIVE.rank[m.kind] ?? 5) + r() * 2 })).sort((a, b) => a.w - b.w);
  const roll = r();
  const most = !game.isHome ? 1 : roll < LIVE.perGame[0] ? 1 : roll < LIVE.perGame[0] + LIVE.perGame[1] ? 2 : 3;
  const out = [];
  for (const m of ranked) {
    if (out.length >= most) break;
    if (out.some(x => x.kind === m.kind || Math.abs(x.at - m.at) < LIVE.spacingMin * MIN)) continue;
    out.push(m);
  }
  return out.sort((a, b) => a.at - b.at);
}
