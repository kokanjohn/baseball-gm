/**
 * engine/PlayPlans.js — r364 §122.265 what the GM's answers about who plays do to the lineup and the games.
 *
 * A message about playing time changes the lineup (seen on the Team screen) and, where it says so, who comes in during
 * a game. The GM can change the lineup afterward, and the GM's change wins: a plan only puts back what it changed, and
 * only while it's still as the plan left it.
 *
 *   u.playPlan = [ entries ]   (our club's; kept on the user team)
 *     { kind: 'swap', gameIndex, slots: [{ i, slot, inId, outId }] }   (i: the lineup spot's index)   after game `gameIndex`, put `outId` back where `inId`
 *                                                                    still is (the kids for the opener; a park's bats)
 *     { kind: 'exit', gameIndex, playerId, inning, subId|null }     in that game, the player comes out at `inning` for
 *                                                                    `subId` (or the best bench player for the spot)
 *     { kind: 'rest', gameIndex, playerId }                         a day off that game (Development.giveDayOff, when
 *                                                                    it's the next game: the lineup shows it)
 *
 * Spring: the regulars play less early in camp and more as it goes on (campExit): about two at-bats in the first
 * games, full games by the last week — every club alike, in the sim.
 *
 * PURE: changes the draft it's given; no StateManager.
 */
import { PLAY_PLANS, PHASE } from '../data/constants.js';
import { giveDayOff } from './DevelopmentEngine.js';
import { canPlay, valueAt } from './Positions.js';
import { isAvailable, computeAge, baseballYear } from './PlayerFactory.js';
import { parkFavors } from './AwayDays.js';

const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';

/** Our next game not yet played. */
function _next(state) {
  const s = state.schedule || [];
  for (let i = state.currentGameIndex || 0; i < s.length; i++) if (s[i] && !s[i]._committed && Number.isFinite(s[i].gameTime)) return { g: s[i], i };
  return null;
}
const _plans = (d) => (d.userTeam.playPlan || (d.userTeam.playPlan = []));

/** How far through camp a moment is: 0 the first spring game, 1 opening day. null outside spring. */
export function campShare(state, gameTime) {
  const s = state.schedule || [];
  const spring = s.filter(g => g?.isSpring && Number.isFinite(g.gameTime)).map(g => g.gameTime);
  const open = s.find(g => g && !g.isSpring && Number.isFinite(g.gameTime))?.gameTime;
  if (!spring.length || !Number.isFinite(open)) return null;
  const first = Math.min(...spring);
  if (gameTime < first || gameTime >= open) return null;
  return Math.max(0, Math.min(1, (gameTime - first) / (open - first)));
}

/** The inning a spring game's regulars come out, by how far through camp it is (null: they play it all). */
export function campExit(share) {
  if (share == null) return null;
  for (const [upTo, inning] of PLAY_PLANS.campExits) if (share < upTo) return inning;
  return null;
}

/** Our planned changes for a game (the sim's): { [playerId]: { inning, subId } }. */
export function exitsFor(state, gameIndex) {
  const out = {};
  for (const e of state.userTeam?.playPlan || []) if (e.kind === 'exit' && e.gameIndex === gameIndex) out[e.playerId] = { inning: e.inning, subId: e.subId || null };
  return out;
}

/**
 * Carry the plans forward (after each of our games, and when a plan is made): put back what a finished swap changed
 * (if it's still as left), give the next game's days off, and drop what's past. → events
 */
export function applyPlans(draft, atMs) {
  const u = draft.userTeam, n = _next(draft);
  if (!u?.playPlan?.length) return [];
  const events = [];
  const keep = [];
  for (const e of u.playPlan) {
    const done = !n || e.gameIndex < n.i;
    if (e.kind === 'swap') {
      if (!done) { keep.push(e); continue; }
      for (const s of e.slots) {
        const sl = (u.lineupSlots || [])[s.i];
        const back = draft.players[s.outId];
        if (sl && sl.playerId === s.inId && back?.teamId === 'user' && isAvailable(back) && !(u.lineupSlots || []).some(x => x.playerId === s.outId)) sl.playerId = s.outId;
      }
      continue;
    }
    if (e.kind === 'rest') {
      if (done) continue;
      if (n && e.gameIndex === n.i && !e.given) {
        const p = draft.players[e.playerId];
        if (p?.teamId === 'user' && isAvailable(p) && (u.lineupSlots || []).some(x => x.playerId === p.id)) {
          const ev = giveDayOff(draft, p.id, atMs);
          if (ev) events.push(ev);
        }
        e.given = true;
      }
      keep.push(e);
      continue;
    }
    if (!done) keep.push(e);   // (an exit: the sim reads it on its game)
  }
  u.playPlan = keep;
  return events;
}

// ── The messages' plans ─────────────────────────────────────────

const _regulars = (d) => (d.userTeam.lineupSlots || []).map((s, i) => ({ i, slot: s.slot, p: d.players[s.playerId] })).filter(x => x.p && !isP(x.p));   // (i: the spot — the outfield has three 'OF')
const _bench = (d) => {
  const inLineup = new Set((d.userTeam.lineupSlots || []).map(s => s.playerId));
  return (d.userTeam.rosterIds || []).map(id => d.players[id]).filter(p => p && !isP(p) && !inLineup.has(p.id) && isAvailable(p));
};

/** The kids for the spring opener: the youngest bench players, each in a regular's spot they can play. */
export function kidsPlan(state) {
  const n = _next(state);
  if (!n) return null;
  const year = baseballYear(state);
  const kids = _bench(state).filter(p => computeAge(p.dob, year) <= PLAY_PLANS.kidsAge)
    .sort((a, b) => computeAge(a.dob, year) - computeAge(b.dob, year));
  const used = new Set(), slots = [];
  for (const k of kids) {
    if (slots.length >= PLAY_PLANS.kidsMax) break;
    const spot = _regulars(state).filter(r => !used.has(r.i) && r.slot !== 'DH' && canPlay(k, r.slot)).sort((a, b) => (b.p.ovr || 0) - (a.p.ovr || 0))[0]
              || _regulars(state).find(r => !used.has(r.i) && r.slot === 'DH');
    if (!spot) continue;
    used.add(spot.i);
    slots.push({ i: spot.i, slot: spot.slot, inId: k.id, outId: spot.p.id });
  }
  return slots.length ? { gameIndex: n.i, slots } : null;
}

/** Start the kids in the opener: they take the spots; the regulars come in around the 6th; the lineup goes back after. */
export function startKids(draft, atMs) {
  const plan = kidsPlan(draft);
  if (!plan) return [];
  for (const s of plan.slots) {
    const sl = draft.userTeam.lineupSlots[s.i];
    if (sl) sl.playerId = s.inId;
    _plans(draft).push({ kind: 'exit', gameIndex: plan.gameIndex, playerId: s.inId, inning: PLAY_PLANS.kidsOutInning, subId: s.outId });
  }
  _plans(draft).push({ kind: 'swap', gameIndex: plan.gameIndex, slots: plan.slots });
  return [{ type: 'LINEUP_PLAN', kind: 'kids', playerIds: plan.slots.map(s => s.inId), atMs }];
}

/**
 * The park's bats: for the series there, one or two bench bats who suit the park (its kind: power, contact or speed)
 * in place of the regulars who suit it least, where the gain is real. → { gameIndex (the series' last), slots } | null
 */
export function parkPlan(state) {
  const n = _next(state);
  if (!n || n.g.isHome) return null;
  const favors = parkFavors(state, n.g.opponent);
  const skill = (p) => p.subRatings?.[favors] ?? 50;
  const score = (p, slot) => valueAt(p, slot) + PLAY_PLANS.parkWeight * (skill(p) - 60);
  const s = state.schedule || [];
  let last = n.i;
  while (s[last + 1] && s[last + 1].opponent === n.g.opponent && s[last + 1].isHome === n.g.isHome && !s[last + 1].isSpring === !n.g.isSpring) last++;
  const used = new Set(), slots = [];
  const bench = _bench(state);
  const options = [];
  for (const r of _regulars(state)) for (const b of bench) {
    if (!canPlay(b, r.slot) && r.slot !== 'DH') continue;
    const gain = score(b, r.slot) - score(r.p, r.slot);
    if (gain >= PLAY_PLANS.parkMinGain) options.push({ r, b, gain });
  }
  for (const o of options.sort((a, b) => b.gain - a.gain)) {
    if (slots.length >= 2 || used.has(o.r.i) || used.has(o.b.id)) continue;
    used.add(o.r.i); used.add(o.b.id);
    slots.push({ i: o.r.i, slot: o.r.slot, inId: o.b.id, outId: o.r.p.id });
  }
  return slots.length ? { gameIndex: last, slots, favors } : null;
}

export function parkLineup(draft, atMs) {
  const plan = parkPlan(draft);
  if (!plan) return [];
  for (const s of plan.slots) {
    const sl = draft.userTeam.lineupSlots[s.i];
    if (sl) sl.playerId = s.inId;
  }
  _plans(draft).push({ kind: 'swap', gameIndex: plan.gameIndex, slots: plan.slots });
  return [{ type: 'LINEUP_PLAN', kind: 'park', playerIds: plan.slots.map(s => s.inId), atMs }];
}

/** Our regular-season games left from the next one (indices). */
function _seasonLeft(state) {
  const n = _next(state), s = state.schedule || [];
  if (!n) return [];
  const out = [];
  for (let i = n.i; i < s.length; i++) if (s[i] && !s[i].isSpring && !s[i].isPlayoff && !s[i]._committed) out.push(i);
  return out;
}

/** A rest rotation through the end: one regular a game sits, each in turn (about once every nine games). */
export function restRotation(draft, atMs) {
  const regs = _regulars(draft).map(r => r.p.id);
  const left = _seasonLeft(draft);
  if (!regs.length || !left.length) return [];
  left.forEach((gi, k) => _plans(draft).push({ kind: 'rest', gameIndex: gi, playerId: regs[k % regs.length] }));
  return applyPlans(draft, atMs);
}

/** The last week, the seed set: each regular sits every other game and comes out early in the others. */
export function restRegulars(draft, atMs) {
  const regs = _regulars(draft).map(r => r.p.id);
  const left = _seasonLeft(draft);
  if (!regs.length || !left.length) return [];
  left.forEach((gi, k) => regs.forEach((id, j) => {
    if ((j + k) % 2 === 0) _plans(draft).push({ kind: 'rest', gameIndex: gi, playerId: id });
    else _plans(draft).push({ kind: 'exit', gameIndex: gi, playerId: id, inning: PLAY_PLANS.restOutInning, subId: null });
  }));
  return applyPlans(draft, atMs);
}

/** "Push the regulars": no routine rest days for them through the end (the rest watch doesn't ask; they wear down). */
export function pushing(state) {
  return !!state.stretch?.push && (state.stretch.season == null || state.stretch.season === (state.seasonNum || 1))
    && [PHASE.REGULAR_SEASON, PHASE.TRADE_DEADLINE].includes(state.phase);
}
