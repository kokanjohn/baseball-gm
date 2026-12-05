/**
 * engine/CoachEngine.js
 * §112.2 Coaches with real abilities.
 *
 *   Every coach on the GM's staff has a quality (about 40–90; 60 is a
 *   league-typical coach) and a specialty. Together they move:
 *     - in-season development (DevelopmentEngine.gainMultiplier: devFactor)
 *     - the winter's growth for our players (OffseasonEngine._develop: winterBonus)
 *     - the coach's own part of the game, a little (SimEngine: staffEffects —
 *       rating points added to our players' effective ratings in the sim)
 *
 *   Roles and specialties:
 *     pitchingCoach  command (control) · power (stuff) · youth (young arms grow faster)
 *                    — the whole staff, starters and relievers (r196 §122.73: the
 *                    bullpen coach's job folded in)
 *     hittingCoach   contact · power · youth (young hitters grow faster)
 *     benchCoach     baserunning (speed on the bases) · defense (fewer errors)
 *
 *   The offseason (§112.2): day 2 evaluates each coach on their side of the
 *   game (evaluate — from the season review's units); a coach whose deal is up
 *   is renewed or let go, a coach under contract whose unit struggled can be
 *   fired (the rest of the deal is paid out). A vacancy brings a hiring card
 *   with two candidates (candidates) fitted to what the unit needs.
 *
 *   scoutingDirector (§122.15) pro (league veterans) · intl (players from abroad)
 *                  · amateur (rookies and independent ball). Not a coach on the
 *                  field: the director's quality and specialty move how sharp
 *                  the scouts' reads are (scoutEye), how many free agents they
 *                  look at a week (scoutLooks), how fast an untested player of
 *                  ours shows what they are (scoutExposure), and the tips on a
 *                  diamond before word gets around (tipChance / tipLeadDays).
 *                  Evaluated on the market's diamonds the scouts got onto.
 *
 *   CPU clubs' staffs are not modelled person by person: their coaching is
 *   league-typical (no effect). An empty chair coaches like a weak coach.
 *
 * Pure: never imports StateManager. Randomness comes from the `rand` passed in
 * (Math.random by default).
 */

import { STAFF_NAMES } from '../data/player-names.js';
import { computeAge, baseballYear } from './PlayerFactory.js';
import { eventRand } from './Dice.js';
import { enroll, leave, namesInUse } from './People.js';   // r281 §122.160, r284 namesInUse
import { PLAYER_ORIGIN, ARCHETYPE_CARD_WEIGHTS } from '../data/constants.js';

/** Every staff role with a quality and a specialty (the manager is separate). */
export const COACH_ROLES = ['pitchingCoach', 'hittingCoach', 'benchCoach', 'scoutingDirector'];

export const ROLE_INFO = {
  pitchingCoach: { label: 'Pitching Coach', title: 'pitching coach', base: 150, specialties: ['command', 'power', 'youth'] },   // r196 the bullpen too
  hittingCoach:  { label: 'Hitting Coach',  title: 'hitting coach',  base: 125, specialties: ['contact', 'power', 'youth'] },
  benchCoach:    { label: 'Bench Coach',    title: 'bench coach',    base: 75,  specialties: ['baserunning', 'defense'] },
  scoutingDirector: { label: 'Scouting Director', title: 'scouting director', base: 90, specialties: ['pro', 'intl', 'amateur'], scout: true },
};

const SPEC_WORDS = {
  pitchingCoach: {
    command: 'a command teacher: fewer walks',
    power:   'a power-pitching teacher: more swing-and-miss',
    youth:   'a development coach: young arms grow faster',
  },
  hittingCoach: {
    contact: 'a contact teacher: more balls in play, more hits',
    power:   'a power coach: more extra-base hits',
    youth:   'a development coach: young hitters grow faster',
  },
  benchCoach: {
    baserunning: 'a baserunning coach: more steals, more extra bases',
    defense:     'a defensive coach: cleaner fielding, fewer errors',
  },
  scoutingDirector: {
    pro:     'a pro scout: knows the league\'s veterans, and where a rating hides what a player does',
    intl:    'an international scout: reads players from abroad',
    amateur: 'an amateur scout: reads rookies and independent-league players',
  },
};
const SPEC_SHORT = { command: 'command', power: 'power', youth: 'young players', contact: 'contact', baserunning: 'baserunning', defense: 'defense',
                     pro: 'pro scouting', intl: 'international', amateur: 'rookies and indie ball' };

export const specialtyWords = (role, spec) => SPEC_WORDS[role]?.[spec] || '';
export const specialtyShort = (spec) => SPEC_SHORT[spec] || spec || '';

/** "coach" or "scout": what a person in this role is called in a sentence. */
export const personWord = (role) => (ROLE_INFO[role]?.scout ? 'scout' : 'coach');

export function qualityWord(q) {
  return q >= 82 ? 'elite' : q >= 72 ? 'very good' : q >= 62 ? 'solid' : q >= 52 ? 'average' : 'below-average';
}

const QUALITY_MIN = 40, QUALITY_MAX = 90;
const VACANT_QUALITY = 45;              // nobody in the chair: the job gets done, badly
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const isPitcher = (p) => p?.pos === 'SP' || p?.pos === 'RP';

/** A coach's quality (an empty chair, or an old save's coach before §112.2). */
export const qualityOf = (c) => (!c || c.vacant ? VACANT_QUALITY : Number.isFinite(c.quality) ? c.quality : 60);
const _off = (c) => (qualityOf(c) - 60) / 30;          // −0.67 (40) … 0 (60) … +1 (90)
const _spec = (c, k) => (c && !c.vacant && c.specialty === k ? 1 : 0);

/**
 * What a coach of this quality earns ($K a year). With `rand`, the market's say too (r196): two
 * coaches of the same quality don't ask the same, ±12%. Without it, the going rate (a renewal's base).
 */
export function salaryFor(role, q, rand = null) {
  const b = ROLE_INFO[role]?.base || 75;
  const market = rand ? 0.88 + 0.24 * rand() : 1;
  return Math.round(b * (0.7 + 0.6 * clamp((q - QUALITY_MIN) / (QUALITY_MAX - QUALITY_MIN), 0, 1)) * market / 5) * 5;
}

/** A quality around `mean` (the sum of three rolls: most coaches are near it). */
export function rollQuality(rand = eventRand, mean = 58, spread = 12) {
  const r = (rand() + rand() + rand()) / 3 - 0.5;          // −0.5…0.5, bunched in the middle
  return Math.round(clamp(mean + r * 2 * spread * 1.5, QUALITY_MIN, QUALITY_MAX));
}

const _pick = (arr, rand) => arr[Math.floor(rand() * arr.length) % arr.length];

/** Give every coach on the staff a quality and a specialty (new franchises; saves from before §112.2). */
export function ensureAbilities(staff, rand = eventRand) {
  for (const role of COACH_ROLES) {
    const c = staff?.[role];
    if (!c || c.vacant) continue;
    if (!Number.isFinite(c.quality)) c.quality = rollQuality(rand);
    if (!ROLE_INFO[role].specialties.includes(c.specialty)) c.specialty = _pick(ROLE_INFO[role].specialties, rand);
  }
  return staff;
}

// ─────────────────────────────────────────────────────────────
// EFFECTS
// ─────────────────────────────────────────────────────────────

/**
 * staffEffects(staff) — rating points the sim adds to OUR players' effective
 * ratings (SimEngine._effectiveSR), and the error rate behind our fielders.
 * A 90 coach is worth about +0.3 on their unit (+0.25 more on the specialty);
 * a 40 coach about −0.2; an empty chair −0.15. Calibrated (check-coaches.mjs):
 * an elite staff against a poor one is a few wins a season.
 */
export function staffEffects(staff) {
  if (!staff) return null;
  const pc = staff.pitchingCoach, hc = staff.hittingCoach, bc = staff.benchCoach;
  // A specialty is worth more in a better coach's hands.
  const S = (c, k) => _spec(c, k) * clamp((qualityOf(c) - 30) / 60, 0, 1);
  const P = _off(pc) * 0.3, H = _off(hc) * 0.3, R = _off(bc);
  const stuff = P + 0.25 * S(pc, 'power'), control = P + 0.25 * S(pc, 'command');
  return {
    bat:  { contact: H + 0.25 * S(hc, 'contact'), power: H + 0.25 * S(hc, 'power'), speed: 0.4 * R + 1.5 * S(bc, 'baserunning') },
    sp:   { stuff, control },
    // r196 the pitching coach has the whole staff: the relievers get what the two coaches gave them
    // together (half the pitching coach's plus a bullpen coach's of the same quality).
    rp:   { stuff: 1.5 * stuff, control: 1.5 * control },
    errorMult: clamp(1 - 0.12 * R - 0.3 * S(bc, 'defense'), 0.6, 1.2),
  };
}

// r207 §122.85 the glove is the bench coach's
const _coachFor = (staff, p, key = null) => staff?.[key === 'defense' ? 'benchCoach' : isPitcher(p) ? 'pitchingCoach' : 'hittingCoach'];

/** In-season development: how much of a plan's gain the coach gets out of the player (0.8–1.2; youth ×1.2 at 25 and under). */
export function devFactor(staff, player, age, key = null) {
  const c = _coachFor(staff, player, key);
  let m = 0.8 + 0.4 * clamp((qualityOf(c) - QUALITY_MIN) / (QUALITY_MAX - QUALITY_MIN), 0, 1);
  if (_spec(c, 'youth') && age <= 25) m *= 1.2;
  if (key === 'defense' && _spec(c, 'defense')) m *= 1.25;
  return m;
}

const _KEY_SPEC = { control: 'command', stuff: 'power', contact: 'contact', power: 'power', defense: 'defense' };

/** The winter's growth: points added to one sub-rating's yearly change (about −0.4 to +1.1). */
export function winterBonus(staff, player, key, age) {
  const c = _coachFor(staff, player, key);
  let b = _off(c) * 0.6;
  if (_KEY_SPEC[key] && _spec(c, _KEY_SPEC[key])) b += 0.5;
  if (_spec(c, 'youth') && age <= 25) b += 0.6;
  return b;
}

// ─────────────────────────────────────────────────────────────
// §122.15 THE SCOUTING DIRECTOR
// ─────────────────────────────────────────────────────────────

/** The specialty that reads this player best (by where they come from). */
export function scoutSpecFor(p) {
  if (p?.origin === PLAYER_ORIGIN.OVERSEAS) return 'intl';
  if (p?.origin === PLAYER_ORIGIN.ROOKIE || p?.origin === PLAYER_ORIGIN.INDEPENDENT) return 'amateur';
  return 'pro';
}
const _scout = (staff) => staff?.scoutingDirector;
const _t = (q) => clamp((q - QUALITY_MIN) / (QUALITY_MAX - QUALITY_MIN), 0, 1);   // 0 (40) … 1 (90)
const _fits = (staff, p) => _spec(_scout(staff), scoutSpecFor(p)) === 1;

/**
 * scoutEye(staff, p) — how sharp our read on this player is (the error of the
 * scouts' read is 4 / eye rating points): 0.6 at 40, 1.0 at 60, 1.6 at 90;
 * ×1.25 on the director's specialty. An empty chair reads like a 45.
 */
export function scoutEye(staff, p, notes = 0) {   // (r338 §122.239 notes: another club's shared notes, GmMeetings.notesBonus)
  const e = (0.6 + _t(qualityOf(_scout(staff))) * 1.0) * (1 + (notes || 0));
  return _fits(staff, p) ? e * 1.25 : e;
}

/** Free agents the scouts look at a week: 2 (under 50) · 3 · 4 (70+) · 5 (82+). */
export function scoutLooks(staff) {
  const q = qualityOf(_scout(staff));
  return q >= 82 ? 5 : q >= 70 ? 4 : q >= 50 ? 3 : 2;
}

/** How fast an untested player of ours shows what they are (× their playing): 0.75 (40) … 1.25 (90), ×1.2 on the specialty. */
export function scoutExposure(staff, p) {
  const f = 0.75 + 0.5 * _t(qualityOf(_scout(staff)));
  return _fits(staff, p) ? f * 1.2 : f;
}

/** The chance the director hears about a diamond before the league does: 0.1 (40) … 0.7 (90), ×1.3 on the specialty. */
export function tipChance(staff, p) {
  const c = _scout(staff);
  if (!c || c.vacant) return 0;
  const x = 0.1 + 0.6 * _t(qualityOf(c));
  return Math.min(0.85, _fits(staff, p) ? x * 1.3 : x);
}

/** How many days after a diamond turns up the director's tip comes: 7 (40) … 1 (90). */
export const tipLeadDays = (staff) => 1 + Math.round(6 * (1 - _t(qualityOf(_scout(staff)))));

/** The archetype's director at a new franchise (an analytics club starts with a good one). */
export function startingDirector(archetype, rand = eventRand) {
  const w = ARCHETYPE_CARD_WEIGHTS[archetype]?.scouting ?? 1.0;
  const quality = rollQuality(rand, 58 + (w - 1) * 40, 8);
  const specialty = { lab: 'pro', ember: 'amateur', gambler: 'intl' }[archetype] || _pick(ROLE_INFO.scoutingDirector.specialties, rand);
  return { quality, specialty };
}

// ─────────────────────────────────────────────────────────────
// THE OFFSEASON — evaluation, candidates, decisions
// ─────────────────────────────────────────────────────────────

const ord = (n) => `${n}${['th', 'st', 'nd', 'rd'][(n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10] || 'th'}`;
const f2 = (x) => (x == null ? '—' : x.toFixed(2));
const f1 = (x) => (x == null ? '—' : x.toFixed(1));
const f3 = (x) => (x == null ? '—' : x.toFixed(3).replace(/^0/, ''));

/** 1 = best in the league, 0 = worst (null rank: the middle). */
function _rankScore(m, of) {
  if (!m || m.rank == null || !of || of < 2) return 0.5;
  return 1 - (m.rank - 1) / (of - 1);
}

/**
 * evaluate(role, U) — how the coach's side of the game went (U: the season
 * review's units). Returns { verdict: 'good'|'fair'|'poor', score, facts[] }
 * with each fact a phrase ("the rotation's 3.85 ERA, 4th of 16").
 */
export function evaluate(role, U) {
  if (!U) return { verdict: 'fair', score: 0.5, facts: [] };
  const of = U.of;
  const rk = (m) => (m?.rank ? `${ord(m.rank)} of ${of}` : '');
  const facts = [];
  let score = 0.5;
  if (role === 'pitchingCoach') {
    // r196 the whole staff: the rotation, the bullpen (and its blown saves), walks and strikeouts.
    const rate = U.svo ? U.bs / U.svo : null;
    score = 0.4 * _rankScore(U.spEra, of) + 0.2 * _rankScore(U.rpEra, of) + 0.1 * (rate == null ? 0.5 : clamp(1 - (rate - 0.2) / 0.3, 0, 1))
          + 0.15 * _rankScore(U.bb9, of) + 0.15 * _rankScore(U.k9, of);
    if (U.spEra?.v != null) facts.push(`the rotation's ${f2(U.spEra.v)} ERA (${rk(U.spEra)})`);
    if (U.rpEra?.v != null) facts.push(`a ${f2(U.rpEra.v)} relief ERA (${rk(U.rpEra)})`);
    if (U.svo) facts.push(`${U.bs} blown save${U.bs === 1 ? '' : 's'} in ${U.svo} chances`);
    if (U.bb9?.v != null) facts.push(`${f1(U.bb9.v)} walks per nine (league ${f1(U.bb9.avg)})`);
    if (U.k9?.v != null) facts.push(`${f1(U.k9.v)} strikeouts per nine (league ${f1(U.k9.avg)})`);
    const g = U.growth;
    if (g?.armsN >= 2) {
      const avg = g.arms / g.armsN;
      score += avg >= 1.5 ? 0.08 : avg <= -0.5 ? -0.08 : 0;
      facts.push(`our young arms ${avg >= 0.5 ? `gained ${f1(avg)} points each` : avg <= -0.5 ? `slipped ${f1(-avg)} points each` : 'held steady'} over the winter`);
    }
  } else if (role === 'hittingCoach') {
    score = 0.8 * _rankScore(U.ops, of) + 0.1 * _rankScore(U.obp, of) + 0.1 * _rankScore(U.slg, of);
    if (U.ops?.v != null) facts.push(`a ${f3(U.ops.v)} team OPS (${rk(U.ops)})`);
    if (U.obp?.v != null) facts.push(`a ${f3(U.obp.v)} on-base percentage (league ${f3(U.obp.avg)})`);
    if (U.slg?.v != null) facts.push(`${f3(U.slg.v)} slugging (league ${f3(U.slg.avg)})`);
    const g = U.growth;
    if (g?.batsN >= 2) {
      const avg = g.bats / g.batsN;
      score += avg >= 1.5 ? 0.08 : avg <= -0.5 ? -0.08 : 0;
      facts.push(`our young hitters ${avg >= 0.5 ? `gained ${f1(avg)} points each` : avg <= -0.5 ? `slipped ${f1(-avg)} points each` : 'held steady'} over the winter`);
    }
  } else if (role === 'benchCoach') {
    const one = U.oneRun || { w: 0, l: 0 };
    const onePct = one.w + one.l >= 8 ? one.w / (one.w + one.l) : null;
    score = 0.5 * _rankScore(U.sbPct, of) + 0.5 * (onePct == null ? 0.5 : clamp((onePct - 0.35) / 0.3, 0, 1));
    if (U.sbN + U.csN > 0) facts.push(`${U.sbN} steals in ${U.sbN + U.csN} tries${U.sbPct?.rank ? ` (success rate ${rk(U.sbPct)})` : ''}`);
    if (one.w + one.l) facts.push(`a ${one.w}–${one.l} record in one-run games`);
  } else if (role === 'scoutingDirector') {
    // §122.15 the market's diamonds that went somewhere this season: how many the scouts were onto first.
    const S = U.scouting || {};
    const n = (S.onto || 0) + (S.missed || 0);
    score = n ? 0.25 + 0.6 * (S.onto || 0) / n + 0.05 * Math.min(3, S.found || 0) : 0.5 + 0.05 * Math.min(3, S.found || 0);
    if (n) facts.push(`the scouts were onto ${S.onto || 0} of the ${n} finds on the market before word got around`);
    if (S.found) facts.push(`we signed ${S.found} of the players they found${S.foundImp != null ? ` (Impact ${S.foundImp >= 0 ? '+' : ''}${f1(S.foundImp)} between them)` : ''}`);
  }
  score = clamp(score, 0, 1);
  const verdict = score >= 0.62 ? 'good' : score <= 0.38 ? 'poor' : 'fair';
  return { verdict, score: Math.round(score * 100) / 100, facts };
}

/** The specialty the unit needs most, from the review's units. */
export function neededSpecialty(role, U, state) {
  const half = (U?.of || 16) / 2;
  const bad = (m) => m?.rank != null && m.rank > half;
  const young = (pitch) => {
    if (!state) return 0;
    const year = baseballYear(state) + 1;
    return (state.userTeam?.rosterIds || []).map(id => state.players[id])
      .filter(p => p && isPitcher(p) === pitch && computeAge(p.dob, year) <= 25).length;
  };
  if (role === 'pitchingCoach') return bad(U?.bb9) ? 'command' : bad(U?.k9) ? 'power' : young(true) >= 4 ? 'youth' : 'command';
  if (role === 'hittingCoach')  return bad(U?.obp) ? 'contact' : bad(U?.slg) ? 'power' : young(false) >= 4 ? 'youth' : 'contact';
  if (role === 'benchCoach')    return bad(U?.sbPct) ? 'baserunning' : 'defense';
  if (role === 'scoutingDirector') {
    const by = U?.scouting?.missedBy || {};
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] > 0 ? top[0] : 'pro';
  }
  return ROLE_INFO[role]?.specialties[0];
}

const BACKGROUNDS = {
  pitchingCoach: ['pitched eleven years in the majors', 'ran a farm system\'s pitching program', 'was a college pitching coach with a national title', 'came up through the minors as a pitching coordinator', 'was a pitching analyst before moving to the dugout', 'closed games for six seasons', 'ran a club\'s relief-pitcher program'],
  hittingCoach:  ['hit .280 over a long big-league career', 'was the assistant hitting coach on a pennant winner', 'ran a hitting lab that pro players use in the winter', 'coached hitters in the minors for a decade', 'was a scout before turning to coaching'],
  benchCoach:    ['managed in the minors for eight years', 'was a utility infielder known for reading the game', 'ran a club\'s defensive positioning', 'coached third base on two playoff teams'],
  scoutingDirector: ['ran a club\'s pro scouting for six years', 'built a scouting network in the Caribbean', 'scouted the independent leagues for a decade', 'was a crosschecker for a club that won a title', 'moved from the analytics department into scouting'],
};

/**
 * candidates(state, role, U, { rand, taken }) — two people for the job.
 * The first fits what the unit needs (its specialty) and costs more; the
 * second brings something else, usually for less. Either can be the better
 * coach: the qualities are rolled, not promised.
 */
export function candidates(state, role, U, { rand = eventRand, taken = new Set() } = {}) {
  const info = ROLE_INFO[role];
  const need = neededSpecialty(role, U, state);
  const other = _pick(info.specialties.filter(s => s !== need), rand) || need;
  // r221 a name nobody in the league answers to already: our staff, the owner, every club's manager and GM, the managers
  // on the market (a new coach sharing the manager's name read as the coach speaking of themselves).
  const inUse = new Set([...taken, ...namesInUse(state), state?.userTeam?.ownerName, ...Object.values(state?.userTeam?.coachingStaff || {}).map(c => c?.name),
    ...(state?.leagueTeams || []).flatMap(t => [t.manager?.name, t.gm?.name]), ...(state?.managerPool || []).map(m => m.name)].filter(Boolean));
  const free = STAFF_NAMES.filter(n => !inUse.has(n));
  const names = [];
  while (names.length < 2 && free.length) names.push(free.splice(Math.floor(rand() * free.length) % free.length, 1)[0]);
  const bg = [...BACKGROUNDS[role]];
  const mk = (i, specialty, mean, premium) => {
    const quality = rollQuality(rand, mean, 10);
    return {
      name: names[i] || `Coach ${i + 1}`, role, specialty, quality,
      salary: Math.round(salaryFor(role, quality, rand) * premium / 5) * 5,
      background: bg.splice(Math.floor(rand() * bg.length) % bg.length, 1)[0] || '',
      fits: specialty === need,
    };
  };
  return [mk(0, need, 68, 1.1), mk(1, other, 60, 0.95)];
}

/** What a coach whose deal is up asks for to stay (two more years). */
export function renewalAsk(role, coach, verdict) {
  const base = salaryFor(role, qualityOf(coach));
  const k = verdict === 'good' ? 1.1 : verdict === 'poor' ? 0.95 : 1.0;
  return Math.max(Math.round(base * k / 5) * 5, Math.round((coach?.salary || 0) * (verdict === 'good' ? 1.05 : 1) / 5) * 5);
}

export const coachContractIsUp = (coach, nextSeason) => !!coach && !coach.vacant && (coach.contractExpiry ?? 99) <= nextSeason;

/** What's still owed on a coach's deal, from next season through its last year ($K). */
export function buyoutOwed(coach, nextSeason) {
  if (!coach || coach.vacant) return 0;
  return Math.max(0, (coach.contractExpiry ?? nextSeason) - nextSeason) * (coach.salary || 0);
}

/** Renew a coach for two more years at `salary`. */
export function renewCoach(staff, role, salary, nextSeason) {
  const c = staff?.[role];
  if (!c || c.vacant) return null;
  c.contractExpiry = nextSeason + 2;
  c.salary = salary;
  c.relationship = Math.min(100, (c.relationship ?? 50) + 5);
  return c;
}

/** The chair is empty (let go, or fired). r281 §122.160 with `draft`: the one who left stays in the record (`prevId`). */
export function vacate(staff, role, draft = null) {
  const c = staff?.[role];
  if (!c) return null;
  if (draft && !c.vacant && c.id) leave(draft, c.id, draft.seasonNum || 1);
  staff[role] = { vacant: true, name: '', salary: 0, contractExpiry: null, relationship: 50,
                  prev: c.vacant ? c.prev : c.name, prevId: c.vacant ? c.prevId ?? null : c.id ?? null };
  return staff[role];
}

/** Hire a candidate on a two-year deal. r281 §122.160 with `draft`: the new coach's id and record. */
export function hire(staff, role, cand, nextSeason, draft = null) {
  staff[role] = {
    ...(cand.id ? { id: cand.id } : {}),
    name: cand.name, salary: cand.salary, contractExpiry: nextSeason + 2, relationship: 50,
    quality: cand.quality, specialty: cand.specialty, background: cand.background || '', hiredSeason: nextSeason,
  };
  if (draft) enroll(draft, staff[role], { role, clubId: 'user', season: nextSeason });
  return staff[role];
}

/** Why the unit needs that specialty, in last season's numbers ("command: we walked 3.6 per nine, the league 3.2"). */
export function needReason(role, spec, U) {
  const g = (m, f) => (m?.v != null ? f(m.v) : '—');
  const lg = (m, f) => (m?.avg != null ? f(m.avg) : '—');
  if (role === 'pitchingCoach') {
    if (spec === 'command') return `command: our pitchers walked ${g(U?.bb9, f1)} per nine innings, the league ${lg(U?.bb9, f1)}`;
    if (spec === 'power')   return `swing-and-miss: ${g(U?.k9, f1)} strikeouts per nine, the league ${lg(U?.k9, f1)}`;
    return 'a teacher for the young arms on the staff';
  }
  if (role === 'hittingCoach') {
    if (spec === 'contact') return `contact: a ${g(U?.obp, f3)} on-base percentage, the league ${lg(U?.obp, f3)}`;
    if (spec === 'power')   return `power: ${g(U?.slg, f3)} slugging, the league ${lg(U?.slg, f3)}`;
    return 'a teacher for the young hitters in the lineup';
  }
  if (role === 'scoutingDirector') {
    const by = U?.scouting?.missedBy || {};
    const where = { pro: 'league veterans', intl: 'players from abroad', amateur: 'rookies and independent-league players' }[spec];
    return by[spec] ? `${where}: ${by[spec]} of the market's finds among them went elsewhere before we were onto them` : `reading ${where}`;
  }
  if (role === 'benchCoach') {
    if (spec === 'baserunning') return `baserunning: ${U?.sbN ?? 0} steals in ${(U?.sbN ?? 0) + (U?.csN ?? 0)} tries`;
    return 'defense and positioning';
  }
  return specialtyShort(spec);
}
