/**
 * engine/IndieLeague.js — r361 §122.262 where the players no club has keep playing, off-screen. r363 §122.264: never named
 * anywhere the GM looks — their games are simply their games: their line is the season's line like anyone's.
 *
 * Every unsigned player (one never signed, or one a club let go) plays in spring and through the regular season, until a
 * club signs them. Its games are final each night at INDIE.hour, on the days our league plays (r363: a day most of our
 * clubs have a game; its off days are ours). Not every player plays every game: a hitter sits now and then; a starter
 * takes every fifth game (each has a turn); a reliever works some days, never two in a row. Each line is played from the
 * player's true ratings and form (engine/Form.js) through the game's own plate-appearance model, against opposition
 * most of the way (INDIE.level) from its own players' level up to ours: close to what they'd do against our league.
 *
 *   p.stats / p.springStats  the games go in the player's own season or spring line (r363: one line, wherever played)
 *   p._offStats / _offSpring the same games again, apart (never shown): what the league's own totals leave out
 *   p._impGameLog            a regular-season game is a game in the log ({ ind: true }, for the clubs' read of it), so
 *                            Impact's 7/15/30-day windows follow the player wherever they play
 *   p._indLastAt             a reliever's last outing
 *   state.indie              { at: the last night played, year, games, springGames, meanOvr }
 *
 * The rolls: one stream per player and night (Dice), from the save's seed — nothing else's dice move.
 * PURE: takes the state (or a draft) and changes the draft it's given; no StateManager.
 */
import { campShare, campExit } from './PlayPlans.js';   // r365 §122.266
import { primaryPos } from './Positions.js';
import { INDIE, HISTORY, PHASE, PLAYER_GROUP } from '../data/constants.js';
import { plateAppearanceRates, leagueNorms } from './SimEngine.js';
import { paOutcome } from './LeagueHistory.js';
import { trueRatings } from './Diamonds.js';
import { formDay, formPoints } from './Form.js';
import { ballDate } from './BallDate.js';
import { dice } from './Dice.js';
import { _freshStats } from './PlayerFactory.js';
import { computePlayerIMP } from './IMPEngine.js';

const PLAYS = new Set([PHASE.SPRING_TRAINING, PHASE.REGULAR_SEASON, PHASE.ALL_STAR_BREAK, PHASE.TRADE_DEADLINE]);
const isP = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const HOUR = 3_600_000;
const _eff = (v) => Math.max(40, v ?? 55);
const _binom = (n, q, rand) => { let x = 0; const c = Math.max(0, Math.min(1, q)); for (let i = 0; i < n; i++) if (rand() < c) x++; return x; };
const _gauss = (rand) => { let u = 0, v = 0; while (u === 0) u = rand(); while (v === 0) v = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const _pick = (table, rand) => { let r = rand(); for (const [v, w] of table) { if (r < w) return v; r -= w; } return table[table.length - 1][0]; };
const _clamp01 = (x) => Math.max(0, Math.min(1, x));

/** Does the league play now (spring and the regular season)? */
export function indiePlays(state) { return PLAYS.has(state?.phase); }

/** The players there now: free agents, healthy. */
export function indiePlayers(state) {
  return (state.freeAgentPool || []).map(id => state.players?.[id])
    .filter(p => p && p.group === PLAYER_GROUP.FREE_AGENT && !p.isInjured);
}

/** The next night's games after the last one played, if by `uptoMs` (null: none due, or the league isn't playing). */
export function nextIndieNight(state, uptoMs) {
  if (!indiePlays(state) || state.indie?.at == null) return null;
  const d = new Date(state.indie.at);
  d.setHours(INDIE.hour, 0, 0, 0);
  let t = d.getTime();
  if (t <= state.indie.at) { d.setDate(d.getDate() + 1); d.setHours(INDIE.hour, 0, 0, 0); t = d.getTime(); }
  return t <= uptoMs ? t : null;
}

/**
 * r365 §122.266 who's a regular there and who comes off the bench: hitters ranked by rating within their position (the
 * top INDIE.regularShare of each), relievers by rating (the top half work more). → Map(id → 'regular' | 'bench')
 */
export function _roles(pool) {
  const out = new Map(), byPos = new Map(), rp = [];
  for (const p of pool) {
    if (p.pos === 'SP') continue;
    if (p.pos === 'RP') { rp.push(p); continue; }
    const k = primaryPos(p) || p.pos;
    if (!byPos.has(k)) byPos.set(k, []);
    byPos.get(k).push(p);
  }
  const rank = (xs, share) => { xs.sort((a, b) => (b.ovr || 0) - (a.ovr || 0) || String(a.id).localeCompare(String(b.id)));
    const n = Math.max(1, Math.round(xs.length * share)); xs.forEach((p, i) => out.set(p.id, i < n ? 'regular' : 'bench')); };
  for (const xs of byPos.values()) rank(xs, INDIE.regularShare);
  rank(rp, 0.5);
  return out;
}

// ── One game ─────────────────────────────────────────────────

function _hitterGame(p, rand, N, opp, spring, f, role, exit) {
  // r365 §122.266 a regular plays most games; a bench player about half, often late, with fewer times up
  if (rand() >= (role === 'bench' ? INDIE.benchPlay : INDIE.play)) return null;
  const sr = trueRatings(p);
  // spring: as the clubs' regulars, fewer times up early in camp, a full game's by the last week (the inning they come out)
  const table = role === 'bench' ? INDIE.benchPa : spring && Number.isFinite(exit) ? (INDIE.springPaByExit[exit] || INDIE.pa) : INDIE.pa;
  const pa = _pick(table, rand);
  const R = plateAppearanceRates({ contact: _eff(sr.contact) + f, power: _eff(sr.power) + f, speed: _eff(sr.speed), stuff: opp.stuff, control: opp.control },
                                 N, { walk: [HISTORY.walkMod] });
  const st = { g: 1, ab: 0, h: 0, doubles: 0, hr: 0, rbi: 0, r: 0, bb: 0, k: 0, sb: 0, cs: 0, hbp: 0, tb: 0, sf: 0 };
  let singles = 0, triples = 0;
  for (let i = 0; i < pa; i++) {
    const o = paOutcome(R, rand);
    if (o === 'bb') st.bb++; else if (o === 'hbp') st.hbp++; else if (o === 'k') st.k++;
    else if (o === 'hr') st.hr++; else if (o === '3b') triples++; else if (o === '2b') st.doubles++; else if (o === '1b') singles++;
  }
  const H = HISTORY, As = N.speed ?? 55, Ap = N.power ?? 55, speed = _eff(sr.speed), power = _eff(sr.power) + f;
  st.sf = _binom(pa, H.sfPerPA, rand);
  st.h = singles + st.doubles + triples + st.hr;
  st.doubles += triples;   // (no triples column, as everywhere: extra-base hits, and in TB)
  st.tb = singles + 2 * (st.doubles - triples) + 3 * triples + 4 * st.hr;
  st.ab = Math.max(st.h, pa - st.bb - st.hbp - st.sf);
  const onBase = st.h + st.bb + st.hbp - st.hr;
  st.r = st.hr + _binom(onBase, H.runBase + H.runPerSpeed * (speed - As), rand);
  st.rbi = st.hr + _binom(st.h - st.hr, H.rbiBase + H.rbiPerPower * (power - Ap), rand);
  const onFirst = singles + st.bb + st.hbp;
  st.sb = _binom(onFirst, H.sbBase + H.sbPerSpeed * (speed - As), rand);
  st.cs = _binom(onFirst, H.csBase + H.csPerSpeed * (speed - As), rand);
  return st;
}

function _pitcherGame(p, rand, N, opp, spring, f, gameNo, seed, atMs, role, share) {
  const sr = trueRatings(p), sp = p.pos === 'SP';
  let target;
  if (sp) {
    const slot = Math.floor(dice(seed, 'indie-turn', p.id)() * 5);   // the player's turn in the rotation
    if (gameNo % 5 !== slot) return null;
    const [lo, hi] = INDIE.spOuts;
    const stam = _clamp01(((sr.stamina ?? 55) - 40) / 45);
    // r365 §122.266 spring: built up as the clubs' starters are (two innings short early in camp, one by the end)
    const short = spring ? Math.round(INDIE.springShortOuts[0] + (INDIE.springShortOuts[1] - INDIE.springShortOuts[0]) * (share ?? 0)) : 0;
    target = Math.max(3, Math.round(lo + (hi - lo) * stam + _gauss(rand) * 2) - short);
  } else {
    if (p._indLastAt && atMs - p._indLastAt < 30 * HOUR) return null;   // worked yesterday
    if (rand() >= (role === 'bench' ? INDIE.rpUseLow : INDIE.rpUse)) return null;   // r365 the better arms work more
    target = _pick(INDIE.rpOuts, rand);
  }
  const R = plateAppearanceRates({ contact: opp.contact, power: opp.power, speed: opp.speed, stuff: _eff(sr.stuff) + f, control: _eff(sr.control) + f },
                                 N, { walk: [HISTORY.walkMod] });
  const st = { g: 1, gs: sp ? 1 : 0, ip: 0, w: 0, l: 0, sv: 0, svo: 0, hld: 0, bs: 0, qs: 0, h_allowed: 0, hr_allowed: 0, er: 0, bb: 0, k: 0, hbp: 0 };
  let outs = 0, on = 0;
  while (outs < target) {
    const o = paOutcome(R, rand);
    if (o === 'bb') { st.bb++; on++; } else if (o === 'hbp') { st.hbp++; on++; }
    else if (o === 'k') { st.k++; outs++; } else if (o === 'out') outs++;
    else { st.h_allowed++; on++; if (o === 'hr') st.hr_allowed++; }
    if (sp && on >= 6 + outs * 0.5 && outs >= 3) break;   // knocked out early
  }
  st.ip = outs / 3;
  const [cH, cW, cHR, cIP] = HISTORY.er;
  const erMean = cH * (st.h_allowed - st.hr_allowed) + cW * (st.bb + st.hbp) + cHR * st.hr_allowed + cIP * st.ip;
  st.er = Math.max(0, Math.round(erMean + _gauss(rand) * Math.sqrt(Math.max(1, erMean)) * 0.6));
  if (sp) {
    if (rand() < 0.75) { if (rand() < Math.max(0.12, Math.min(0.78, 0.68 - 0.1 * st.er + 0.02 * (outs - 15)))) st.w = 1; else st.l = 1; }
    st.qs = outs >= 18 && st.er <= 3 ? 1 : 0;
  } else {
    const late = (p.ovr || 0) >= 50;   // the better arms get the late innings
    if (late && outs >= 3 && rand() < 0.3) { st.svo = 1; if (st.er === 0 || rand() < 0.35) st.sv = 1; else { st.bs = 1; if (rand() < 0.5) st.l = 1; } }
    else if (late && rand() < 0.18) { st.hld = st.er === 0 ? 1 : 0; if (!st.hld) st.bs = rand() < 0.4 ? 1 : 0; }
    else if (rand() < 0.07) { if (st.er === 0) st.w = 1; else st.l = 1; }
  }
  return st;
}

const _add = (into, line) => { for (const [k, v] of Object.entries(line)) if (typeof v === 'number') into[k] = (into[k] || 0) + v; return into; };
const _sparse = (line) => Object.fromEntries(Object.entries(line).filter(([k, v]) => k !== 'g' && v));

/**
 * playIndieNight(draft, atMs) — the night's games (when the league plays that day): a line for every unsigned player
 * who played, added to their spring or season line; the season's games go in the game log, and the player's Impact
 * is worked out again. Marks the night played either way. → { played, games } (players with a line; 0 on an off day)
 */
export function playIndieNight(draft, atMs) {
  const ind = draft.indie || (draft.indie = {});
  ind.at = atMs;
  if (!indiePlays(draft)) return { played: 0, games: 0 };
  const day = formDay(draft, atMs);
  if (!day) return { played: 0, games: 0 };
  if (ind.year !== day.year) { ind.year = day.year; ind.games = 0; ind.springGames = 0; }
  _mergeOld(draft);   // (a save from r361–r362: the separate lines folded in)
  const d = ballDate(draft, atMs);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (!leagueDay(draft, date)) return { played: 0, games: 0 };
  const spring = draft.phase === PHASE.SPRING_TRAINING;
  const gameNo = spring ? (ind.springGames = (ind.springGames || 0) + 1) - 1 : (ind.games = (ind.games || 0) + 1) - 1;
  const N = leagueNorms([draft.userTeam, ...(draft.leagueTeams || [])].filter(Boolean), draft.players, { atMs }) || {};
  // The level they face: a share (INDIE.level) of the way from the unsigned's own average up to our league's. At 1 their
  // numbers would be what they'd do against our clubs; at 0 a league of their own (numbers like ours, from weaker players).
  const pool = indiePlayers(draft), hitters = pool.filter(p => !isP(p)), arms = pool.filter(isP);
  const mean = (xs, k) => xs.length ? xs.reduce((a, p) => a + _eff(trueRatings(p)[k]), 0) / xs.length : (N[k] ?? 55);
  const lift = (own, k) => own + ((N[k] ?? own) - own) * INDIE.level;
  const opp = { contact: lift(mean(hitters, 'contact'), 'contact'), power: lift(mean(hitters, 'power'), 'power'), speed: lift(mean(hitters, 'speed'), 'speed'),
                stuff: lift(mean(arms, 'stuff'), 'stuff'), control: lift(mean(arms, 'control'), 'control') };
  const NI = opp;
  // r362 §122.263 its players' average rating, hitters and pitchers: a line there is read against its own level
  const avgOvr = (xs) => xs.length ? xs.reduce((a, p) => a + (p.ovr || 0), 0) / xs.length : null;
  ind.meanOvr = { h: avgOvr(hitters), p: avgOvr(arms) };
  let played = 0;
  // r365 §122.266 regulars and bench: the better half-and-more at each position play most games (INDIE.regularShare);
  // relievers, the better half work more. Spring: how far through camp (the clubs' ramp, PlayPlans.campExit).
  const role = _roles(pool);
  const share = spring ? campShare(draft, atMs) : null, exit = spring ? campExit(share) : null;
  for (const p of indiePlayers(draft)) {
    const rand = dice(day.seed, 'indie', day.dayN, p.id);
    const f = formPoints(p, day, { isSpring: spring });
    const line = isP(p) ? _pitcherGame(p, rand, NI, opp, spring, f.arm, gameNo, day.seed, atMs, role.get(p.id), share) : _hitterGame(p, rand, NI, opp, spring, f.bat, role.get(p.id), exit);
    if (!line) continue;
    played++;
    const key = spring ? 'springStats' : 'stats';   // r363 the player's own line
    p[key] = _add(p[key] || _freshStats(isP(p)), line);
    const off = spring ? '_offSpring' : '_offStats';   // (apart, never shown: the league's own totals leave them out)
    p[off] = _add(p[off] || {}, line);
    if (isP(p) && p.pos === 'RP') p._indLastAt = atMs;
    if (!spring) {
      const log = [...(p._impGameLog || []), { gameIndex: null, date, atMs, stats: _sparse(line), ind: true }];
      p._impGameLog = log.length > 45 ? log.slice(log.length - 45) : log;
      const imp = computePlayerIMP(p, null, atMs);
      if (imp) (draft.impScores || (draft.impScores = {}))[p.id] = { ...imp, updatedAtGame: null };
    }
  }
  return { played, games: 1 };
}

/**
 * r363 §122.264 does the league play on this baseball date? When most of our clubs have a game (ours and the others'): its
 * off days are our league's, so the unsigned's numbers move on the days everyone's do.
 */
export function leagueDay(state, date) {
  const clubs = new Set();
  for (const g of state.leagueSchedule?.dayMap?.[date] || []) { if (g.isAllStar) continue; clubs.add(g.homeId); clubs.add(g.awayId); }
  if ((state.schedule || []).some(g => g?.date === date && !g.isAllStar)) { clubs.add('user'); clubs.add('opp'); }
  const all = (state.leagueTeams || []).length + 1;
  return clubs.size * 2 >= all;
}

/** r363 a save from r361–r362 kept the games there apart (indStats, indSpringStats, ind season lines): fold them in, once. */
function _mergeOld(draft) {
  if (draft.indie?.merged) return;
  for (const p of Object.values(draft.players || {})) {
    if (!p) continue;
    if (p.indStats) { p.stats = _add(p.stats || _freshStats(isP(p)), p.indStats); p._offStats = _add(p._offStats || {}, p.indStats); delete p.indStats; }
    if (p.indSpringStats) { p.springStats = _add(p.springStats || _freshStats(isP(p)), p.indSpringStats); p._offSpring = _add(p._offSpring || {}, p.indSpringStats); delete p.indSpringStats; }
    if ((p.seasonLog || []).some(e => e?.ind)) {
      const out = [];
      for (const e of p.seasonLog) {
        if (!e?.ind) { out.push(e); continue; }
        const same = out.find(x => x && x.year === e.year && !x.ind) || null;
        if (same) same.stats = _add({ ...(same.stats || {}) }, e.stats || {});
        else { const { ind, ...rest } = e; out.push(rest); }
      }
      p.seasonLog = out;
    }
  }
  draft.indie = { ...(draft.indie || {}), merged: true };
}

/** r363 a player's line in the league's own games (club games only): `stats` less the off-screen games. For totals. */
export function clubLine(p, key = 'stats') {
  const s = { ...((key === 'springStats' ? p?.springStats : p?.stats) || {}) };
  const off = key === 'springStats' ? p?._offSpring : p?._offStats;
  for (const [k, v] of Object.entries(off || {})) if (typeof v === 'number' && typeof s[k] === 'number') s[k] -= v;
  return s;
}
