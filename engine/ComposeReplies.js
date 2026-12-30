/**
 * engine/ComposeReplies.js
 * §106 The staff write back. Every reply is written at the moment it is sent
 * back to the GM, by the person the GM wrote to, from the club as it stands
 * then (ComposeFacts): the forecast the GM can see, the field after last
 * night's rain, who pitched yesterday, the slump in numbers, last week's
 * gates, the decisions the GM made (and didn't), and what this person said
 * the last time the GM asked.
 *
 * Pure. writeComposeReply(state, { topicId, channelId, atMs, sentAtMs })
 *   → { sender, subject, body, memo }   (memo: what to remember of this reply)
 */

import { metBefore } from './MessageParts.js';   // r366 §122.267
import { statPoints } from './ClubStyle.js';   // r363 §122.264
import { firstSpringDayDone } from './StatYears.js';   // r363
import { supportPerson } from './SupportStaff.js';   // r336 §122.237
import { notesBonus, notesCover } from './GmMeetings.js';   // r338 §122.239
import { composeFacts, avgOf, fmtAvg, eraOf } from './ComposeFacts.js';
import { MS_HOUR, MS_DAY } from './WeatherClimate.js';
import { dayTimeline } from './GameDay.js';   // r439 §122.339 the day's clock
import { crowdFor, seasonTarget } from './FinanceEngine.js';
import { worthOf, trueOVR, isDiamond } from './Diamonds.js';
import { signingTerms } from './MarketEngine.js';
import { formatK } from './CardTokens.js';
import { scoutEye as directorEye, scoutLooks } from './CoachEngine.js';
import { dealByKey, fieldRead, suggestCounter, COUNTER_MARGIN, shopPlayer } from './TradeAdvice.js';
import { evaluateTrade, remainingShare, yearsAfterThis, rapportGrade, rapportOf, wouldStart, scoutRead, tradeBlockers, ourSideBlocker } from './TradeEngine.js';
import { coachRead, programRead, restRead, healthRead, isPitcher as isArm, teachRead, stretchRead, whoRead, WHO_SKILLS } from './PlayerWork.js';
import { PLAYER_WORK, POSITION_RULES, PHASE } from '../data/constants.js';
import { posLabel, pitchRoles, primaryPos } from './Positions.js';   // r163 §122.35, r206
import { strategyOf, recommendOrder, penRolesOf } from './Strategy.js';   // r169
import * as Managers from './ManagerEngine.js';   // §122.64
import { namesInUse as peopleNames } from './People.js';   // r386 §122.287
import { PAST } from '../data/rivals.js';
import { bullpenRoles } from './PitchingEngine.js';   // r169
import { PROMOTIONS, FIELD_CARE, FA_WATCH } from '../data/constants.js';   // r169, r170, r204
import { drainageAt, drainageLevel, prepCostK, fieldFor } from './FieldCare.js';   // r170
import { chanceOfPrecip } from './WeatherForecast.js';   // r238 §122.117
import { fieldOutlook } from './GameWeather.js';
import { precipAt, forecastContext, DBZ_MIN } from './WeatherSystems.js';
import { cutBy } from './OffseasonEngine.js';   // r200
import { watching } from './FaWatch.js';   // r204 §122.82
import * as Retirement from './Retirement.js';   // r223 §122.102
import { starredIds } from './Starred.js';   // r275 §122.154
import { clubMode, tradeWindow } from './TradeEngine.js';
import { waiverEndsAt } from './FreeAgency.js';
import { marketRead, payrollLine } from './FaMarket.js';   // r424 §122.322
import { statusOf } from './PlayerStatus.js';
import { withHistory } from './MessageHistory.js';   // r292 §122.174 answered messages that dropped off
import { rehabFits, rehabReport } from './Rehab.js';   // r305 §122.198
import { gameDay, kmBetween, legBy, venueId } from './GameDay.js';   // r356 §122.257, r357 §122.258

// ─────────────────────────────────────────────────────────────
// SMALL WORDS
// ─────────────────────────────────────────────────────────────

function _rng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1_000_000) / 1_000_000; };
}
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const num = (n) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const Cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const ip = (outs) => `${Math.floor(outs / 3)}${outs % 3 ? `.${outs % 3}` : ''}`;
const list = (xs) => (xs.length <= 1 ? xs.join('') : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const pct = (x) => `${Math.round(x * 100)}%`;
const inches = (x) => (x >= 0.995 ? `${x.toFixed(1)} inches` : x >= 0.1 ? `${x.toFixed(2).replace(/^0/, '')} of an inch` : 'a trace');
const topicStem = (subject) => String(subject || '').replace(/^(URGENT|FYI|UPDATE|ALERT|BREAKING):\s*/i, '').split(' — ')[0].replace(/^[A-Z](?![A-Z])/, c => c.toLowerCase());
/** What a card was about, as a phrase: "the group sales conflict", "the high school championship game still scheduled at the ballpark". */
const aboutOf = (subject) => {
  const [stem, rest] = String(subject || '').replace(/^(URGENT|FYI|UPDATE|ALERT|BREAKING):\s*/i, '').split(' — ');
  // "Road trip extended — a high school championship game…": the headline is what happened, the rest what it's about.
  if (rest && /^(a|an|the) /i.test(rest) && /ed$/i.test(stem.trim()) && stem.split(' ').length <= 3) return `the ${rest.replace(/^(a|an|the) /i, '')}`;
  return `the ${topicStem(stem)}`;
};
/** One per subject (a card that came up several times counts once). */
const distinct = (xs) => { const seen = new Set(); return xs.filter(x => { const k = topicStem(x.subject || x.label); if (seen.has(k)) return false; seen.add(k); return true; }); };
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];
const ord = (i) => ORD[i] || `${i + 1}th`;
const line = (b) => `${b.h}-for-${b.ab}${b.hr ? `, ${plural(b.hr, 'homer')}` : ''}`;

/** Season lines. */
// In spring the numbers that count are the spring's (§106).
let SPRING = false;
const S = (p) => (SPRING ? p?.springStats : p?.stats) || {};
const avgS = (p) => avgOf(S(p)?.h || 0, S(p)?.ab || 0);
const obpS = (p) => { const s = S(p) || {}; const pa = (s.ab || 0) + (s.bb || 0) + (s.hbp || 0); return pa ? ((s.h || 0) + (s.bb || 0) + (s.hbp || 0)) / pa : 0; };
const slgS = (p) => { const s = S(p) || {}; return s.ab ? (s.tb || 0) / s.ab : 0; };
const eraS = (p) => eraOf(S(p)?.er || 0, S(p)?.ip || 0);
const statLine = (p) => `${fmtAvg(avgS(p))}/${fmtAvg(obpS(p))}/${fmtAvg(slgS(p))}`;

// ─────────────────────────────────────────────────────────────
// WHO IS WRITING
// ─────────────────────────────────────────────────────────────

const STAFF = {
  manager:         { key: 'manager',       role: 'Manager' },
  pitching_coach:  { key: 'pitchingCoach', role: 'Pitching Coach' },
  hitting_coach:   { key: 'hittingCoach',  role: 'Hitting Coach' },
  bench_coach:     { key: 'benchCoach',    role: 'Bench Coach' },
  groundskeeper:   { rel: 'groundskeeperRelationship',  role: 'Head Groundskeeper' },
  ticket_office:   { rel: 'ticketOfficeRelationship',   role: 'Ticket Office' },
  scouting:        { key: 'scoutingDirector', role: 'Scouting Director' },
  physician:       { rel: 'physicianRelationship', role: 'Team Physician' },   // (r336 §122.237 the relationship the Say rules keep)
  travel:          { rel: 'travelRelationship',  role: 'Travel Coordinator' },   // r328 §122.228 (the road report)
};

function _who(state, channelId) {
  const s = STAFF[channelId] || { role: 'Staff' };
  const person = s.key ? state.userTeam?.coachingStaff?.[s.key] : null;
  const rel = person?.relationship ?? (s.rel ? state.userTeam?.[s.rel] : null) ?? 50;
  // r336 §122.237 the other offices' people sign by name (the sender stays the office: it's shown as "Name, Role")
  const office = !s.key ? supportPerson(state, channelId) : null;
  return { name: person?.name || office?.name || null, role: s.role, rel, sender: person?.name ? `${person.name}, ${s.role}` : s.role };
}

/** The opening, in the writer's manner with this GM (warm, plain, or short). */
function _open(rel, r, topic) {
  if (rel >= 68) return [`Glad you asked about ${topic}.`, `Thanks for checking in on ${topic}.`, `Happy to give you the full picture on ${topic}.`][Math.floor(r() * 3)];
  if (rel <= 35) return [`Here's where ${topic} stands.`, `On ${topic}:`, `Quick answer on ${topic}.`][Math.floor(r() * 3)];
  return [`Here's my read on ${topic}.`, `Got your note about ${topic}.`, `Following up on ${topic}.`][Math.floor(r() * 3)];
}
function _sign(who) { return who.name ? `— ${who.name}` : `— ${who.role}`; }

// ─────────────────────────────────────────────────────────────
// SHARED PIECES
// ─────────────────────────────────────────────────────────────

/** The game we're talking about, in words: "tonight against Gulfport (7:05)". */
function gameWords(f, g) {
  if (!g) return '';
  const opp = g.opponent || f.oppTeam(g.opponentId)?.name || 'our opponent';
  return `${f.when(g.gameTime)} ${f.atHome(g) ? 'against' : 'at'} ${opp} (${f.clock(g.gameTime)})`;
}

/** "night" or "day", for a game. */
const nightOf = (f, g) => (new Date(g.gameTime).getHours() >= 17 ? 'night' : 'day');   // (r441 the civil clock)

/** The forecast for a game, the way the GM sees it on screen, in a sentence. */
function forecastWords(f, g) {
  const fc = f.forecastFor(g);
  if (!fc) return { fc: null, text: '' };
  const after = fc.whenHour && fc.whenHour > g.gameTime + 30 * 60_000 ? `, mostly after ${f.clock(fc.whenHour).replace(/:00$/, '')}` : '';
  const wind = fc.windMph >= 12 ? ` with the wind ${fc.windMph} mph ${fc.windText}` : '';
  const sky = fc.chance >= 10 ? `${fc.label.toLowerCase()} (${fc.chance}%${after})` : fc.label.toLowerCase();
  return { fc, text: `${fc.tempF}° and ${sky}${wind}` };
}

/** Decisions on this person's desk (newest first), by tag and words in the subject. */
function deskDecisions(f, { tags = [], words = null, days = 90 }) {
  return f.decisions().filter(d => f.atMs - d.at < days * MS_DAY
    && (tags.includes(d.tag) || (words && words.test(d.subject))));
}
/** Cards on this desk left unanswered (auto / skip), newest first. */
function deskIgnored(f, { tags = [], words = null, days = 45 }) {
  return withHistory(f.state).filter(c => c.resolved && !c._staffHandled && (c.choice === 'auto' || c.choice === 'skip')   // r292 §122.174; r296 not the staff's in Important only
    && f.atMs - (c.resolvedAtMs || 0) < days * MS_DAY && (c.resolvedAtMs || 0) <= f.atMs
    && (tags.includes(c.tag) || (words && words.test(c.subject || ''))));
}

/** An injury in words: "oblique strain, about three weeks to go" / "done for the year". */
function injuryWords(f, p) {
  const lab = (p.injury?.label || 'injury').toLowerCase();
  if (p.injury?.severity === 'season') return `${lab}, done for the year`;
  const left = Number.isFinite(p.injury?.eligibleAt) ? Math.ceil((p.injury.eligibleAt - f.atMs) / (7 * MS_DAY)) : null;
  return left == null ? lab : left <= 0 ? `${lab}, eligible to come back now` : left === 1 ? `${lab}, about a week to go` : `${lab}, about ${num(left)} weeks to go`;
}

/** Since we last talked about this: { prev, days } or null. */
function lastTime(f, topicId) {
  const prev = f.pastReplies(topicId)[0];
  if (!prev) return null;
  return { prev, days: Math.max(0, Math.round((f.atMs - prev.atMs) / MS_DAY)), when: f.when(prev.atMs) };
}

/** No games for a while: the honest answer when there's nothing on the schedule. */
function offseasonNote(f) {
  if (f.upcoming().length) return '';
  return f.season === 'off' ? "There's nothing on the schedule until spring, so this is a look ahead more than a report."
    : "We're between games with nothing scheduled yet.";
}

/** The probable starters the other club lines up for a series. */
function theirStarters(f, team, n) {
  if (!team?.rotation?.order?.length) return [];
  const order = team.rotation.order, i = team.rotation.currentIndex || 0;
  const out = [];
  for (let k = 0; k < Math.min(n, order.length); k++) { const p = f.P(order[(i + k) % order.length]); if (p) out.push(p); }
  return out;
}
const theirBats = (f, team) => (team?.rosterIds || []).map(f.P).filter(p => p && p.pos !== 'SP' && p.pos !== 'RP' && (S(p)?.ab || 0) >= 40)
  .sort((a, b) => (obpS(b) + slgS(b)) - (obpS(a) + slgS(a)));
const vsRecord = (f, oppId) => {
  const gs = f.played().filter(g => g.opponentId === oppId && !g.isSpring);
  return { w: gs.filter(g => g.result === 'win').length, l: gs.filter(g => g.result !== 'win').length };
};

// ─────────────────────────────────────────────────────────────
// THE TOPICS
// ─────────────────────────────────────────────────────────────

const W = {};

// ── Head Groundskeeper ─────────────────────────────────────────

const GROUNDS_WORDS = /field|grounds|tarp|drain|mound|turf|crew|sod|irrigation|ballpark prep|infield|warning track/i;

/**
 * r256 §122.135 the groundskeeper's own messages, in their field report: the newest one still fresh (its
 * `_fieldNote.days`), as the GM answered it — yes, no, the default when left, or still waiting ('open'). A field
 * message and the report agree: never "no complaints" the day the infield was soft.
 */
function fieldNote(f) {
  const DAY = MS_DAY;
  let best = null;
  for (const c of f.state.inbox || []) {
    const n = c._raw?._fieldNote;
    if (!n) continue;
    const arrived = c.arrivedAtMs ?? c.deliverAtMs ?? 0;
    if (!(arrived <= f.atMs)) continue;
    const path = !c.resolved ? 'open'
      : c.choice === 'yes' || c.choice === 'no' ? c.choice
      : c.choice === 'auto' ? (c.autoResolve === 'yes' ? 'yes' : 'no') : null;
    const at = c.resolved ? (c.resolvedAtMs || arrived) : arrived;
    if (!path || !n[path] || f.atMs - at > (n.days ?? 2) * DAY) continue;
    if (!best || at > best.at) best = { at, text: n[path], card: c };
  }
  return best;
}

W.gk_field = (f, r, who, arg = null) => {
  const out = [];
  const report = !!arg?.report;   // r328 §122.228 inside the day's field report: the game's forecast is the report's own
  const note = fieldNote(f);   // r256
  const rain24 = f.rainPast(24), rain72 = f.rainPast(72);
  const now = f.nowAt();
  const lastHome = f.lastHomeGame();
  const next = f.nextGame(), nh = f.nextHome();
  const events = f.homeWeatherEvents();
  const away = next && !f.atHome(next);

  // What the field has been through.
  if (now.precip?.kind && now.precip.rateMmH > 0.3) {
    out.push(`It's ${now.label.toLowerCase()} here right now${rain24 >= 0.05 ? ` — ${inches(rain24)} in the last day` : ''}. ${now.precip.rateMmH > 4 ? 'The tarp is on and staying on until it lets up.' : 'We have the infield covered and the crew is standing by.'}`);
  } else if (rain24 >= 0.5) {
    out.push(`We took ${inches(rain24)} of rain in the last 24 hours. The outfield is soft and we're keeping the mowers off it until it dries; the infield drained well and the mound is covered.`);
  } else if (rain24 >= 0.1) {
    out.push(`We had ${inches(rain24)} of rain in the last day. Nothing the drainage can't handle — the skin will be raked and dried well before batting practice.`);
  } else if (rain72 >= 0.5) {
    out.push(`It's been dry since the ${inches(rain72)} we took earlier this week, and the field has bounced back. Outfield's firm again.`);
  } else if (now.tempF >= 90) {
    out.push(`It's been hot and dry — ${Math.round(now.tempF)}° out there right now. We're watering the infield skin between innings and twice before first pitch so it doesn't crust over and play fast.`);
  } else if (now.tempF <= 45 && f.season !== 'off') {
    out.push(`It's cold — ${Math.round(now.tempF)}° right now. The mound clay stiffens up in this, so we're working it warm before each game and keeping the bullpen mounds covered overnight.`);
  } else if (!note) {
    out.push(report ? [`The field is in good shape: dry, firm, and playing true.`, `The surface is dry and the infield is playing true.`, `No complaints from the field today.`, `The grass is cut, the lines are down, and the infield is firm.`, `Everything is where it should be: a dry field and a firm mound.`][Math.floor(r() * 5)]
      : r() < 0.5 ? `The field is in good shape. Dry, firm, and playing true.` : `No complaints from the field. The surface is dry and the infield is playing true.`);
  }
  if (note) out.push(note.text);   // r256 what we're dealing with, as you answered it

  // The last game played on it.
  const fc = lastHome?.fieldCondition;
  if (fc && f.atMs - lastHome.gameTime < 5 * MS_DAY) {
    if ((fc.infieldSoftness || 0) > 0.3) out.push(`The infield was soft for ${f.when(lastHome.gameTime)}'s game after the rain${fc.rainBeforeIn ? ` (${inches(fc.rainBeforeIn)} before first pitch)` : ''}, and it showed in a couple of slow hops.`);
    else if ((fc.moundFirmness ?? 1) < 0.7) out.push(`The mound took a beating ${f.when(lastHome.gameTime)} — we rebuilt the landing area this morning.`);
  }
  // Weather trouble in the last two weeks.
  const ev = events[0];
  if (ev && f.atMs - ev.t < 10 * MS_DAY) {
    if (ev.kind === 'delay') out.push(`That ${ev.min}-minute ${ev.reason === 'lightning' ? 'lightning hold' : 'delay'} ${f.onWhen(ev.t)} — we got the tarp on in time, and the field came back without any soft spots.`);
    else if (ev.kind === 'postponed') out.push(`The rainout ${f.onWhen(ev.t)} gave the field a beating, but the extra day helped it recover.`);
    else out.push(`After the suspended game ${f.onWhen(ev.t)} we went over the whole infield again.`);
  }
  // Who's using it next.
  if (away && nh) out.push(`With the club on the road until ${f.when(nh.gameTime)}, we're using the time to aerate and top-dress the outfield — it'll be ready when you're back.`);
  else if (away && !nh) out.push(`With the club on the road, we're using the time for the maintenance we can't do on game days.`);
  else if (next && f.atHome(next) && !report) {
    const { fc: nf, text } = forecastWords(f, next);
    if (nf && nf.chance >= 30) out.push(`For ${gameWords(f, next)}, the forecast is ${text}. The tarp crew will be here early.`);
    else if (nf) out.push(`For ${gameWords(f, next)}: ${text}. Should be a clean ${nightOf(f, next)} for the field.`);
  }
  // r170 the drainage, and the crew for the next home game.
  const lvlNow = drainageAt(f.state, f.atMs), lvlAll = drainageLevel(f.state);
  if (lvlAll > lvlNow) out.push(`The drainage work is under way while we're on the road. It'll be in before we're home.`);
  else if (lvlNow && rain24 >= 0.25) out.push(`The new drainage earned its keep: the field took the rain${lvlNow >= 2 ? ' without much trouble' : ' better than it used to'}.`);
  if (nh && f.state.fieldPrep?.[nh.gameTime]) out.push(`The extra crew is booked for ${gameWords(f, nh)}.`);
  // What the GM did for the crew.
  // (§122.60 not a game day's weather question — batting practice, extra hands: a call for that game, not work done for the crew)
  const mine = f.decisions().filter(d => ['FACILITIES', 'OPERATIONS', 'FINANCE', 'WEATHER'].includes(d.tag) && GROUNDS_WORDS.test(d.subject) && f.atMs - d.at < 120 * MS_DAY
    && !d.card?._wxDecision && !d.card?._raw?._fieldNote && !d.card?._dayReport && !['field_report', 'road_report'].includes(d.cardId));   // (r328 nor the day's report: Thank You isn't work done)   // r256 a field message speaks for itself (the note above)
  const d = mine[0];   // the latest call the GM made on the crew's work
  if (d?.choice === 'yes') out.push(`${Cap(aboutOf(d.subject))} you signed off on ${f.atMs - d.at < 3 * MS_DAY ? 'is already' : 'has been'} making a difference.`);
  else if (d) out.push(`We're still making do without ${aboutOf(d.subject).replace(/^the /, 'the ')} — no complaints, but it's the first thing I'd ask for when there's room in the budget.`);
  const lt = lastTime(f, 'gk_field');
  if (!report && lt && lt.days <= 3 && rain24 < 0.1 && !(note && note.at > lt.prev.atMs)) out.unshift(`Not much has changed since I wrote ${f.onWhen(lt.prev.atMs)}.`);
  return { body: out, memo: { rain24 } };
};

/**
 * r328 §122.228 the groundskeeper's field report before a home game (DayReportCards): the game's forecast, the field as
 * the crew answers "Field conditions" (the same facts, so the two never disagree), what the crew has already done or
 * decided today (`arg.lines`: the weather's word before the report came; the crew's own calls), and the crew's offer
 * (`arg.offer`). No opening of a reply: the crew writes first.
 */
W.gk_report = (f, r, who, arg = {}) => {
  const g = (f.state.schedule || []).find(x => x.gameTime === arg.gameTime) || f.nextGame();
  if (!g) return { body: [], memo: {} };
  const out = [];
  const gw = gameWords(f, g);
  const warm = who.rel >= 68, cool = who.rel <= 35;
  const opens = cool ? [`The field for ${gw}.`, `Field report, ${gw}.`]
    : warm ? [`Good news first, or the forecast? Here's the field for ${gw}.`, `Here's where we stand for ${gw}.`, `The field for ${gw}, and how the day looks.`]
    : [`Here's the field for ${gw}.`, `The field report for ${gw}.`, `Where things stand for ${gw}.`];
  out.push(opens[Math.floor(r() * opens.length)]);
  const { fc, text } = forecastWords(f, g);
  if (fc) out.push(`The forecast: ${text}. ${_fieldPlan(f, r, g, fc)}`);
  const field = W.gk_field(f, r, who, { report: true }).body || [];
  out.push(...field.slice(0, 3));
  // the crew's own call in the last game here (r328: was ig_grounds_crew, a decision): a drag of the infield
  const lh = f.lastHomeGame();
  if (lh && lh.gameTime < g.gameTime && f.atMs - lh.gameTime < 2 * MS_DAY && !lh.cancelled && r() < 0.18) {
    out.push([`The infield got choppy in the middle innings of the last game, so we went out and dragged it between innings. The umpires were fine with it.`,
              `We dragged the infield mid-game last time out when it started chewing up; it played true the rest of the way.`,
              `The dirt got rough late in the last game, and we dragged it between innings. We'll keep an eye on the same spot today.`][Math.floor(r() * 3)]);
  }
  for (const l of arg.lines || []) if (l?.text) out.push(l.text);
  if (arg.offer) out.push(arg.offer);
  return { body: out.filter(Boolean), memo: { chance: fc?.chance ?? 0, gameTime: g.gameTime }, who: { ...who, noOpen: true } };
};

/**
 * r328 §122.228 the Travel Coordinator's report on a road game day: the day's schedule from the hotel, the forecast at
 * their park (the host club makes the weather calls), where we go after the game, the host club's word so far
 * (`arg.lines`), and the office's offer (`arg.offer`).
 */
W.tc_report = (f, r, who, arg = {}) => {
  const g = (f.state.schedule || []).find(x => x.gameTime === arg.gameTime) || f.nextGame();
  if (!g) return { body: [], memo: {} };
  const out = [];
  const club = f.oppTeam(g.opponentId);
  const city = club?.city || (club?.name || g.opponent || '').split(' ').slice(0, -1).join(' ') || 'town';
  // r356 §122.257 (the user's report): the day's shape decides the words. A spring road game is a bus day trip from our
  // complex (no hotel, no flight, no series); the season's road leaves from the hotel. What the GM needs: when we
  // leave, the forecast, and the offer. (Where we go after, and the bags, were the coordinator's own business.)
  const day = gameDay(f.state, g);
  // r439 §122.339 the bus time is the day's clock's (the ride, the pregame), and the words follow when this lands: the evening
  // before ("tomorrow"), or after it has gone (past tense)
  const tl = dayTimeline(f.state, g);
  const bus = tl?.departAt;
  const gone = Number.isFinite(bus) && bus <= f.atMs;
  const sameDay = Number.isFinite(bus) && new Date(bus).toDateString() === new Date(f.atMs).toDateString();
  const at = f.clock(bus), pick3 = (xs) => xs[Math.floor(r() * xs.length) % xs.length];
  if (day?.travel === 'daytrip') {
    out.push(gone ? pick3([`The bus to ${city} left the complex at ${at}.`, `We left the complex for ${city} at ${at}.`, `The bus for ${city} went at ${at}.`])
      : !sameDay ? pick3([`Tomorrow's bus to ${city} leaves the complex at ${at}.`, `We leave the complex for ${city} tomorrow at ${at}.`, `The bus for ${city} goes tomorrow at ${at}.`])
      : pick3([`The bus to ${city} leaves the complex at ${at}.`, `We leave the complex for ${city} at ${at}.`, `The bus for ${city} goes at ${at}.`]));
  } else {
    out.push(gone ? pick3([`The first bus left the hotel at ${at}, the second an hour later.`, `Buses to the park went at ${at} and an hour after.`, `We left the hotel for the park at ${at}; a second bus went an hour later.`])
      : !sameDay ? pick3([`Tomorrow the first bus leaves the hotel at ${at}, the second an hour later.`, `Buses to the park tomorrow at ${at} and an hour after.`, `We leave the hotel for the park tomorrow at ${at}; a second bus goes an hour later.`])
      : pick3([`The first bus leaves the hotel at ${at}, the second an hour later.`, `Buses to the park at ${at} and an hour after.`, `We leave the hotel for the park at ${at}; a second bus goes an hour later.`]));
  }
  const { fc, text } = forecastWords(f, g);
  if (fc) {
    const host = club?.name ? `the ${club.name}` : 'the home club';
    out.push(fc.chance >= 40 ? `The forecast at their park: ${text}. If it comes, whether and when we play is up to ${host}, and I'll pass along what they tell us.`
      : `The forecast at their park: ${text}.`);
  }
  for (const l of arg.lines || []) if (l?.text) out.push(l.text);
  if (arg.offer) out.push(arg.offer);
  return { body: out.filter(Boolean), memo: { chance: fc?.chance ?? 0, gameTime: g.gameTime }, who: { ...who, noOpen: true } };
};

/**
 * r336 §122.237 the Travel Coordinator on the next road trip (or the rest of this one): the stops in order, when we
 * fly, the off days on the way, and when we're home. Nothing to decide here: the trip's own choices come in the road
 * reports (the morning flight, breakfast, the per diem).
 */
W.tc_trip = (f, r, who) => {
  const off = offseasonNote(f);
  const up = f.upcoming().filter(g => !g.isSpring);
  if (!up.length) return { body: [off || `There's no trip on the books right now. I'll have the next one ready well before we go.`], memo: {} };
  const onTrip = !f.atHome(up[0]);
  const start = onTrip ? 0 : up.findIndex(g => !f.atHome(g));
  if (start < 0) return { body: [`We're home for everything left on the schedule. Nothing to book.`], memo: {} };
  const trip = [];
  for (const g of up.slice(start)) { if (f.atHome(g)) break; trip.push(g); }
  const home = up.slice(start + trip.length).find(g => f.atHome(g)) || null;
  // the stops: a run of games against one club
  const stops = [];
  for (const g of trip) { const last = stops[stops.length - 1]; if (last && last.opp === g.opponentId) last.games.push(g); else stops.push({ opp: g.opponentId, games: [g] }); }
  const cityOf = (id, g) => { const t = f.oppTeam(id); return t?.city || (t?.name || g?.opponent || '').split(' ').slice(0, -1).join(' ') || 'the road'; };
  const out = [];
  const n = trip.length;
  if (stops.length === 1) out.push(onTrip ? [`One stop left on this trip.`, `Just the one stop left.`][Math.floor(r() * 2)]
    : [`The next trip is a single stop, starting ${f.when(trip[0].gameTime)}.`, `Next on the road: one stop, starting ${f.when(trip[0].gameTime)}.`][Math.floor(r() * 2)]);
  else out.push(onTrip
    ? [`Here's the rest of the trip: ${n} game${n === 1 ? '' : 's'}, ${stops.length} stop${stops.length === 1 ? '' : 's'}.`, `What's left of this trip: ${n} game${n === 1 ? '' : 's'} in ${stops.length} cit${stops.length === 1 ? 'y' : 'ies'}.`][Math.floor(r() * 2)]
    : [`The next trip leaves after ${gameWords(f, up[start - 1]) || 'the homestand'}: ${n} game${n === 1 ? '' : 's'}, ${stops.length} stop${stops.length === 1 ? '' : 's'}.`,
       `Next on the road: ${n} game${n === 1 ? '' : 's'} in ${stops.length} cit${stops.length === 1 ? 'y' : 'ies'}, starting ${f.when(trip[0].gameTime)}.`][Math.floor(r() * 2)]);
  stops.forEach((st, i) => {
    const g0 = st.games[0], gN = st.games[st.games.length - 1];
    const city = cityOf(st.opp, g0), k = st.games.length;
    const span = k === 1 ? `one game ${f.when(g0.gameTime)}` : `${k} games, ${f.when(g0.gameTime)} through ${f.when(gN.gameTime)}`;
    const nextStop = stops[i + 1];
    // r357 §122.258 the club goes by bus; it flies only a long leg (GameDay)
    const nc = nextStop ? cityOf(nextStop.opp, nextStop.games[0]) : null;
    const by = nextStop ? legBy(kmBetween(f.state, venueId(gN), venueId(nextStop.games[0]))) : null;
    const go = !nextStop ? '' : by === 'flight' ? ` We fly to ${nc} after the last one.` : ` The bus to ${nc} leaves after the last one.`;
    out.push(`${city}: ${span}.${go}`);
  });
  const offs = f.offDays(21).filter(t => t > trip[0].gameTime && t < trip[n - 1].gameTime);
  if (offs.length) out.push(offs.length === 1 ? `There's an off day on the way, ${f.when(offs[0])}. The hotel's booked through it.` : `There are ${offs.length} off days on the way; the hotels are booked through them.`);
  out.push(home ? [`We're home after that, ${gameWords(f, home)}.`, `Then home: ${gameWords(f, home)}.`][Math.floor(r() * 2)]
    : `That's the last trip of the season.`);
  out.push([`I'll send the day's plan each game day on the road, as always.`, `You'll get the day's report from me each game day out there.`, `Each game day on the road, the report comes from me that morning.`][Math.floor(r() * 3)]);
  return { body: out, memo: { trip: trip.map(g => g.gameTime) } };
};

/** r170 the groundskeeper on the next home game: the extra crew and the full tarp, by the forecast. */
W.gk_prep = (f, r, who) => {
  const close = FIELD_CARE.prep.closeH * MS_HOUR;
  const g = f.upcoming().filter(f.atHome).find(x => !x.isSpring && x.gameTime - close - f.atMs >= 2 * MS_HOUR);
  if (!g || g.gameTime - f.atMs > 4 * MS_DAY) return { body: [offseasonNote(f) || `We don't have a home game in the next few days that I could still get a crew in for. Ask me when we're back.`], memo: {} };
  const booked = f.state.fieldPrep?.[g.gameTime];
  // r238 §122.117 the crew's own message about that game is already waiting on the GM
  const sent = (f.state.inbox || []).find(c => !c.resolved && c.cardId === 'field_prep' && c._fieldGameTime === g.gameTime);
  if (!booked && sent) return { body: [`I already sent you a note about ${gameWords(f, g)}: the extra crew and the full tarp for ${formatK(sent._fieldCostK || 0)}. It's in your messages. I need an answer ${FIELD_CARE.prep.closeH} hours before first pitch.`], memo: { gameTime: g.gameTime } };
  if (booked) return { body: [`The extra crew is already booked for ${gameWords(f, g)}. The tarp setup goes in the day before.`], memo: {} };
  const { fc, text } = forecastWords(f, g);
  const chance = fc?.chance ?? 0;
  const wetIn = f.rainPast(24);
  const costK = prepCostK(chance, wetIn);
  const lvl = drainageAt(f.state, g.gameTime);
  const out = [`For ${gameWords(f, g)}, the forecast is ${text || 'not out yet'}.${wetIn >= 0.25 ? ` We've taken ${inches(wetIn)} of rain in the last day already.` : ''}`];
  out.push(`For ${formatK(costK)} I can bring in the extra crew and set up the full tarp: if it rains before the game the field is ready sooner, if play stops we're back out faster, and the infield stays firmer. It won't stop lightning or a downpour.`);
  if (lvl) out.push(`The drainage we put in already helps${lvl >= 3 ? ' a lot' : ''}; this is on top of it.`);
  const worth = chance >= FIELD_CARE.prep.minChance || wetIn >= FIELD_CARE.prep.wetIn;
  out.push(worth ? `I'd do it.` : chance >= 20 ? `It's a maybe. I'd lean toward saving the money.` : `Honestly, with that forecast I'd save the money.`);
  out.push(`I need an answer ${FIELD_CARE.prep.closeH} hours before first pitch.`);
  return {
    body: out, memo: { gameTime: g.gameTime, chance },
    decision: { team: true, onYes: 'field_prep', yesLabel: `Bring In the Crew (${formatK(costK)})`, noLabel: "We'll Manage",
                expiresAtMs: g.gameTime - close, card: { _fieldGameTime: g.gameTime, _fieldCostK: costK },
                yesMsg: 'The extra crew is booked.', noMsg: 'The regular crew it is.' },
  };
};

/**
 * r238 §122.117 the weather at the park before a home game, outside the game's own hours: from now, or the end of
 * the game before it, to first pitch. What it does to the field is what the game's weather does with it
 * (GameWeather._before): snow in the 12 hours before first pitch can cover the field and call the game off; rain
 * only matters in the last 6 (a soft or flooded field). Rain earlier than that drains: said so, briefly.
 * Nothing said for a dry window or a short one.
 */
function _betweenGames(f, g) {
  // (the game before it on the schedule: ours, home or away, spring or not)
  const prev = (f.state.schedule || []).filter(x => Number.isFinite(x.gameTime) && x.gameTime < g.gameTime)
    .sort((a, b) => b.gameTime - a.gameTime)[0];
  const t0 = Math.max(f.atMs, prev ? prev.gameTime + 3.5 * MS_HOUR : f.atMs);
  const t1 = g.gameTime - 30 * 60_000;
  if (t1 - t0 < 3 * MS_HOUR) return '';
  if (t0 - f.atMs > 36 * MS_HOUR) return '';   // (further out, the game's own forecast is all there is to say: "I'll know more the day before")
  const pk = f.park('user');
  // Told when the forecast run (what the radar's future frames show) brings rain or snow over the park in the
  // window, and its chance is 30% or more. (The run first: a dry window — most of them — costs one run, not the ensemble.)
  const run = forecastContext(f.wx(), f.atMs);
  let wet = false;
  for (let t = t0 + 15 * 60_000; t < t1 && !wet; t += 30 * 60_000) {
    const p = t <= f.atMs ? precipAt(f.wx(), pk.x, pk.y, t) : precipAt(run, pk.x, pk.y, t);
    wet = p.dbz > DBZ_MIN && p.rateMmH > 0.1;
  }
  if (!wet) return '';
  const ch = chanceOfPrecip(f.wx(), f.atMs, pk.x, pk.y, t0, t1);
  if (!(ch.chance >= 30)) return '';
  const fo = fieldOutlook(f.wx(), { ...g, venueId: 'user', field: fieldFor(f.state, 'user', g.gameTime) }, f.atMs);
  const when = prev && prev.gameTime > f.atMs - 12 * MS_HOUR ? 'Between games' : 'Before then';
  const wintry = ch.kind === 'snow' || ch.kind === 'mix' || fo.snowCover;
  const what = ch.kind === 'snow' ? 'snow' : ch.kind === 'mix' || (wintry && ch.kind !== 'snow') ? 'snow mixed with rain' : ch.kind === 'storms' ? 'storms' : 'rain';
  const an = /^(8|11|18)/.test(String(ch.chance)) && ![1, 100].includes(ch.chance) ? 'an' : 'a';   // "an 80%", "an 11%"
  const head = `${when}, there's ${an} ${ch.chance}% chance of ${what} here.`;
  if (wintry) {
    if (fo.snowCover) return `${head} As it looks now, enough could stick to cover the field. If it does, there's no clearing it in time and that game is off.`;
    return `${head} As it looks now, not enough to stick. We'll have the tarp on and the crew in early to clear what does.`;
  }
  if (fo.washout) return `${head} As it looks now, a lot of it comes in the hours before first pitch. That's enough to flood the field.`;
  if (fo.soggy) return `${head} As it looks now, some of it comes close to first pitch. The field will be soft, and the start could wait on it.`;
  return `${head} The tarp stays on and the field drains well before first pitch. It won't be a problem.`;
}

/** r328 §122.228 what the crew expects of a game's weather, in a sentence (shared by the weather answer and the report). */
function _fieldPlan(f, r, g, fc) {
  const storms = fc.kind === 'storms' && fc.chance >= 30;
  const snow = (fc.kind === 'snow' || fc.kind === 'mix') && fc.chance >= 30;
  if (snow) return `Snow at a ballpark is a different problem — if it sticks, there's no playing on it, and the call would come early.`;
  if (fc.chance >= 60) return storms
    ? `Storms are the real worry: lightning stops play no matter what the field looks like. Expect at least one hold, and I'd be surprised if we got through without the tarp.`
    : `I'd expect the tarp to come out at some point. If it's steady rain through first pitch, there's a real chance this one doesn't start on time.`;
  if (fc.chance >= 30) return storms
    ? `It's the scattered kind — some games get missed entirely, some get a lightning hold. We'll have the crew on the tarp from first pitch on.`
    : `It's a maybe. If showers come, the field can take a fair amount before it's unplayable. We'll be watching the radar.`;
  if (fc.chance >= 10) return `Only a slight chance. If something pops up, it won't be enough to hurt the field.`;
  return r() < 0.5 ? `Nothing to worry about from the field's side.` : `A good ${nightOf(f, g)} for the field.`;
}

W.gk_weather = (f, r, who) => {
  const out = [];
  const homeGames = f.upcoming().filter(f.atHome).filter(g => g.gameTime - f.atMs <= 4 * MS_DAY && g.gameTime > f.atMs).slice(0, 3);
  const nh = f.nextHome();
  if (!homeGames.length) {
    if (!nh) return { body: [offseasonNote(f) || "We don't have a home game coming up, so there's nothing for the field to worry about. The crew is using the time for maintenance."], memo: {} };
    const day = Math.floor((nh.gameTime - f.atMs) / MS_DAY);
    const { fc, text } = forecastWords(f, nh);
    out.push(`We're not home again until ${f.when(nh.gameTime)}, ${plural(day, 'day')} out — too far for a forecast to mean much for the field. Right now it calls for ${text}, but I wouldn't plan around it yet.`);
    const rain = f.rainPast(48);
    if (rain >= 0.25) out.push(`We took ${inches(rain)} here in the last two days while you were away; the field will be dry long before you're back.`);
    return { body: out, memo: { chance: fc?.chance } };
  }
  const worst = homeGames.map(g => ({ g, ...forecastWords(f, g) })).sort((a, b) => (b.fc?.chance || 0) - (a.fc?.chance || 0));
  for (const { g, fc, text } of homeGames.map(g => ({ g, ...forecastWords(f, g) }))) {
    if (!fc) continue;
    const plan = _fieldPlan(f, r, g, fc);
    out.push(`${Cap(gameWords(f, g))}: ${text}. ${plan}`);
    const between = _betweenGames(f, g);
    if (between) out.push(between);
  }
  // Rain that's already fallen, and what it means for the next one.
  const rain = f.rainPast(24);
  if (rain >= 0.4) out.push(`We already have ${inches(rain)} of rain in the ground from the last day, so the field has less room to take more than it normally would.`);
  // What has happened here lately.
  const ev = f.homeWeatherEvents()[0];
  if (ev && f.atMs - ev.t < 7 * MS_DAY && worst[0]?.fc?.chance >= 30) out.push(`Same pattern as ${f.onWhen(ev.t).replace(/^on /, '')}${ev.kind === 'delay' ? ` when we sat through ${plural(ev.min, 'minute')}` : ev.kind === 'postponed' ? ', when we lost the game' : ''}.`);
  // Honest about the forecast.
  const far = homeGames.find(g => g.gameTime - f.atMs > 48 * MS_HOUR);
  if (far) out.push(`The forecast that far out changes a lot — I'll know more the day before.`);
  return { body: out.filter(Boolean), memo: { chance: worst[0]?.fc?.chance ?? null, gameTime: worst[0]?.g?.gameTime ?? null } };
};

// ── Manager ────────────────────────────────────────────────────


W.mgr_morale = (f, r, who) => {
  const out = [];
  const m = f.u.morale ?? 60;
  const ln = f.lastN(10), w10 = ln.filter(x => x.won).length;
  const { streak } = f.record();
  if (m >= 75) out.push(`The room is in a good place. ${streak >= 3 ? `Winning ${num(streak)} straight helps, but it's more than that — the players are pulling for each other.` : 'Loose, competitive, and nobody is pointing fingers.'}`);
  else if (m >= 55) out.push(`The clubhouse is steady. ${ln.length >= 5 ? `We're ${w10}-${ln.length - w10} over the last ${ln.length}, and the mood follows that pretty closely.` : 'Nothing I\'m worried about.'}`);
  else if (m >= 40) out.push(`I'd call the room tense. ${streak <= -3 ? `Losing ${num(-streak)} in a row wears on people.` : 'Nothing has boiled over, but there\'s some frustration.'}`);
  else out.push(`I won't sugarcoat it — morale is low. ${streak <= -3 ? `${Cap(num(-streak))} straight losses and the room feels it.` : 'There\'s grumbling, and I\'m spending a lot of time one-on-one.'}`);
  // Things that have hit the clubhouse.
  const trades = f.tradesSince(f.atMs - 14 * MS_DAY);
  if (trades.length) {
    const gone = trades.flatMap(t => t.offer?.outgoingIds || []).map(f.P).filter(Boolean).map(p => p.name);
    if (gone.length) out.push(`Losing ${list(gone.slice(0, 2))} in the trade stung a few players — ${gone.length > 1 ? 'they were' : 'that was'} part of the group. It's a business and they know it, but give it a few days.`);
  }
  const hurt = f.injured();
  if (hurt.length >= 3) out.push(`Having ${num(hurt.length)} players on the IL is a lot — the players filling in are getting real opportunities and they know it.`);
  const disc = deskDecisions(f, { tags: ['DISCIPLINE'], days: 30 })[0];
  const who2 = disc && (f.P(disc.card?._targetPlayerId)?.name || f.roster().map(p => p.name).find(n => new RegExp(`\\b${n}\\b`).test(disc.subject)));
  if (disc) {
    const what = who2 ? `the matter with ${who2}` : aboutOf(disc.subject);
    out.push(disc.choice === 'yes' ? `The way you handled ${what} set the right tone. Players noticed.` : `Some of the veterans noticed we let ${what} go. I'd keep an eye on that.`);
  }
  const leaves = withHistory(f.state).filter(c => c.resolved && /leave/i.test(c.cardId || '') && f.atMs - (c.resolvedAtMs || 0) < 30 * MS_DAY);
  if (leaves.length) out.push(`Giving a player time away for family matters went over well with the group.`);
  const sd = f.standing();
  if (f.season === 'regular' && sd) out.push(sd.place === 1 ? `Being in first gives everybody something to protect.` : sd.gb && sd.gb !== '-' && Number(sd.gb) <= 5 ? `We're ${sd.gb} back and everyone knows it. That's motivation.` : '');
  return { body: out.filter(Boolean), memo: { morale: m } };
};

const _turns = (f, r, who) => {
  const out = [];
  const rot = f.rotation();
  if (!rot.order.length) return { body: ['We don\'t have a full rotation set right now.'], memo: {} };
  const arms = f.recentArms(15);
  const plan = f.nextStarters();
  if (!plan.length) return { body: [offseasonNote(f) || 'No games on the schedule to line the rotation up against.'], memo: {} };
  const rows = plan.map(({ g, p }) => {
    const last = (arms[p.id] || []).find(o => o.start);
    const lastTxt = last ? `last time out ${ip(last.outs)} innings, ${plural(last.er, 'run')}` : `${eraS(p).toFixed(2)} ERA`;
    return `${Cap(f.when(g.gameTime))}${f.atHome(g) ? ` vs. ${g.opponent || 'TBD'}` : ` at ${g.opponent || 'TBD'}`}: ${p.name} — ${lastTxt}`;
  });
  out.push(`Here's how the turns fall:\n${rows.map(x => `• ${x}`).join('\n')}`);
  const skipped = rot.order.filter(p => !plan.some(x => x.p.id === p.id) && f.isAvailable(p));
  if (skipped.length && plan.length >= rot.order.length) out.push(`${list(skipped.map(p => p.name))} ${skipped.length > 1 ? 'miss' : 'misses'} a turn this time through because of how the off days fall.`);
  const hurt = f.injured().filter(p => p.pos === 'SP');
  if (hurt.length) out.push(`${list(hurt.map(p => `${p.name} (${injuryWords(f, p)})`))} ${hurt.length > 1 ? 'are' : 'is'} still on the IL.`);
  const shaky = rot.order.filter(p => (arms[p.id] || []).filter(o => o.start).slice(0, 3).reduce((a, o) => a + o.er, 0) >= 12);
  if (shaky.length) out.push(`${shaky[0].name} has been hit hard the last few times out. I'm not making a change yet, but I've talked to the pitching coach about it.`);
  const dh = f.decisions().find(d => d.cardId === 'wx_doubleheader' && f.atMs - d.at < 10 * MS_DAY);
  if (dh) out.push(dh.choice === 'yes' ? `Going with the bullpen game in the doubleheader kept the rotation on schedule — that's why the turns line up the way they do.` : `We kept the rotation in order through the doubleheader, so everybody moved back a day.`);
  const hold = f.decisions().find(d => d.cardId === 'wx_rain_start' && f.atMs - d.at < 10 * MS_DAY);
  const held = hold && f.P(hold.card?._raw?.starterId)?.name;
  if (hold?.choice === 'yes') out.push(`Holding ${held || 'our starter'} back for the rain ${f.onWhen(hold.card?._wxGameTime || hold.at)} moved the turns back a day — that's why they fall the way they do.`);
  return { body: out.filter(Boolean), memo: {} };
};


// ── Pitching Coach ─────────────────────────────────────────────

const _armNotes = (f, r, who) => {
  const out = [];
  const rot = f.rotation().order;
  const arms = f.recentArms(15);
  if (!rot.length) return { body: ['No rotation set at the moment.'], memo: {} };
  const rows = rot.map(p => {
    const starts = (arms[p.id] || []).filter(o => o.start).slice(0, 3);
    const er = starts.reduce((a, o) => a + o.er, 0), outs = starts.reduce((a, o) => a + o.outs, 0);
    const st = f.starterStatus(p);
    const tag = !starts.length ? (S(p).ip ? `${eraS(p).toFixed(2)} ERA` : 'no starts yet') : `${eraOf(er, outs / 3).toFixed(2)} ERA ${starts.length === 1 ? 'in the last start' : `over the last ${num(starts.length)} starts`}`;
    const arm = st.lastDays == null ? '' : st.lastDays <= 1 ? ', pitched yesterday' : `, ${plural(st.lastDays, 'day')} since the last outing`;
    return { p, er, outs, n: starts.length, txt: `${p.name}: ${tag}${arm}` };
  });
  out.push(`Arm by arm:\n${rows.map(x => `• ${x.txt}`).join('\n')}`);
  const heavy = rot.filter(p => (S(p)?.ip || 0) > 0).sort((a, b) => (S(b).ip / Math.max(1, S(b).gs || 1)) - (S(a).ip / Math.max(1, S(a).gs || 1)))[0];
  if (heavy && S(heavy)?.gs >= 5 && S(heavy).ip / S(heavy).gs >= 6.3) out.push(`${heavy.name} is averaging ${(S(heavy).ip / S(heavy).gs).toFixed(1)} innings a start. That's great for the bullpen, but I'm keeping a closer eye on that arm late in games.`);
  const bad = rows.filter(x => x.n >= 2 && eraOf(x.er, x.outs / 3) >= 6.5)[0];
  const good = rows.filter(x => x.n >= 2 && eraOf(x.er, x.outs / 3) <= 2.5)[0];
  if (bad) out.push(`${bad.p.name} is the one I'm working with. ${bad.p.subRatings?.control < 60 ? 'It\'s command — falling behind and paying for it.' : 'The stuff is there; the pitches are catching too much of the plate.'} We've got a bullpen session planned.`);
  if (good) out.push(`${good.p.name} is in a really good rhythm right now.`);
  const hurt = f.injured().filter(p => p.pos === 'SP' || p.pos === 'RP');
  if (hurt.length) out.push(`On the IL: ${list(hurt.slice(0, 3).map(p => `${p.name} (${injuryWords(f, p)})`))}.`);
  return { body: out, memo: {} };
};

const _penUsage = (f, r, who) => {
  const out = [];
  const bp = f.bullpen();
  const arms = f.recentArms(7);
  const usage = bp.arms.map(x => ({ ...x, apps: (arms[x.p.id] || []).filter(o => !o.start).length, outs: (arms[x.p.id] || []).filter(o => !o.start).reduce((a, o) => a + o.outs, 0) }))
    .sort((a, b) => b.outs - a.outs);
  if (!usage.length) return { body: ['The bullpen is thin right now — not much to report.'], memo: {} };
  const ng = f.nextGame();
  out.push(`Over our last ${plural(Math.min(7, f.played().length), 'game')}: ${list(usage.slice(0, 3).filter(x => x.apps).map(x => `${x.p.name} ${plural(x.apps, 'appearance')} (${ip(x.outs)} IP)`)) || 'nobody has been overworked'}.`);
  const down = usage.filter(x => x.status === 'down'), tired = usage.filter(x => x.status === 'tired');
  if (down.length) out.push(`${list(down.map(x => x.p.name))} ${down.length > 1 ? 'need' : 'needs'} the day off${ng ? ` ${f.when(ng.gameTime)}` : ''}.`);
  if (tired.length) out.push(`${list(tired.map(x => x.p.name))} ${tired.length > 1 ? 'are' : 'is'} available, but only if we really need ${tired.length > 1 ? 'them' : 'the arm'}.`);
  const closer = usage.find(x => x.role === 'closer');
  if (closer && S(closer.p).sv) out.push(`${closer.p.name} has ${plural(S(closer.p).sv, 'save')}${S(closer.p).bs ? ` and ${plural(S(closer.p).bs, 'blown save')}` : ''}${closer.status === 'fresh' ? ' and is fresh.' : '.'}`);
  else if (closer) out.push(`${closer.p.name} is closing${closer.status === 'fresh' ? ' and is fresh' : ''}.`);
  const recentEr = Object.values(arms).flat().filter(o => !o.start).reduce((a, o) => a + o.er, 0);
  const recentOuts = Object.values(arms).flat().filter(o => !o.start).reduce((a, o) => a + o.outs, 0);
  if (recentOuts >= 30) out.push(`As a group they've got a ${eraOf(recentEr, recentOuts / 3).toFixed(2)} ERA over that stretch${eraOf(recentEr, recentOuts / 3) > 5 ? ' — too many leads getting away' : ''}.`);
  const starterShort = f.played().slice(0, 5).map(g => f.ourSide(g)?.pitchers?.[0]).filter(Boolean).filter(p => (p.ipOuts || 0) < 15).length;
  if (starterShort >= 3) out.push(`The bigger issue is our starters not getting through five — ${num(starterShort)} of the last five. That's what's wearing the bullpen down.`);
  return { body: out, memo: {} };
};

W.pc_prospect = (f, r, who) => {
  const arms = f.young().filter(p => p.pos === 'SP' || p.pos === 'RP');
  if (!arms.length) return { body: ['We don\'t have a young pitcher worth a report right now.'], memo: {} };
  const reported = new Set(f.pastReplies('pc_prospect').slice(0, 2).map(x => x.memo?.playerId));
  // §122.9 the untested first: they're the ones we know least about.
  const ranked = arms.sort((a, b) => (!!b._ratingGap - !!a._ratingGap) || ((b.ovr - f.age(b)) - (a.ovr - f.age(a))));
  const p = ranked.find(x => !reported.has(x.id)) || ranked[0];
  const sr = p.subRatings || {};
  const best = ['stuff', 'control', 'stamina'].filter(k => sr[k] != null).sort((a, b) => sr[b] - sr[a]);
  const words = { stuff: 'the stuff', control: 'the command', stamina: 'the durability' };
  const out = [`${p.name}, ${f.age(p)}, ${p.pos === 'SP' ? 'a starter' : 'a reliever'} (${p.ovr} overall). The best thing about this arm is ${words[best[0]]} (${sr[best[0]]}); the work is ${words[best[best.length - 1]]} (${sr[best[best.length - 1]]}).`];
  const dev = f.devStatus(p);
  if (dev.active) out.push(dev.appliedActive >= 0.5 ? `The development plan is working — about ${dev.appliedActive.toFixed(1)} points gained so far.` : `The development plan has just started.`);
  const peers = p.pos === 'SP' ? f.rotation().order : f.bullpen().arms.map(x => x.p);
  const worst = peers.length ? Math.min(...peers.map(x => x.ovr)) : 99;
  const gap = worst - p.ovr;
  out.push(gap <= 2 ? `Honestly, ${p.name} could help us now — that's about where the back of our ${p.pos === 'SP' ? 'rotation' : 'bullpen'} is.` : gap <= 8 ? `Not ready yet, but closer than you'd think. Maybe later this year if it keeps going like this.` : `Still a ways off — a year or two of work before ${p.name} is ready to help.`);
  if (p._ratingGap) {
    const read = readOfUntested(p, r, 3);
    out.push(`${p.name} is ${ORIGIN_WORDS[p.origin] || 'still new to us'}. ${read > 0 ? 'From what I see in the bullpen sessions, there\'s more in this arm than the ratings show.' : read < 0 ? 'Honestly, I don\'t see all of what the reports promised yet.' : 'So far it looks about like the reports said.'} Innings and work will tell us for sure.`);
  }
  if (reported.has(p.id)) out.push(`(Same arm as last time — nobody else young is pushing for attention.)`);
  const offer = planOffer(p, f);
  if (offer) out.push(`If you want, I'll put ${p.name} on a development plan: a couple of days of focused work, out of action for two games.`);
  return { body: out, memo: { playerId: p.id }, decision: offer };
};

// ── §122.9 untested players: what the staff can see ───────────

const ORIGIN_WORDS = {
  rookie: 'a rookie, so the ratings are our scouts\' projection, not years of numbers',
  overseas: 'new to the league after playing overseas, so the ratings are our scouts\' estimate',
  independent: 'out of independent ball, so the ratings are mostly our scouts\' estimate',
};
const gauss = (r) => { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
/** §122.15 how sharp our read on this player is: the scouting director's quality and specialty. */
// (r338 §122.239 another club's shared notes sharpen the read on other clubs' players)
const scoutEye = (f, p) => directorEye(f.state.userTeam?.coachingStaff, p, notesCover(p) ? notesBonus(f.state) : 0);

/** A coach's or scout's read of an untested player against the ratings: +1 better, −1 worse, 0 about right. */
function readOfUntested(p, r, sigma) {
  if (!p?._ratingGap) return 0;
  const seen = trueOVR(p) - (p.ovr || 0) + gauss(r) * sigma;
  return seen >= 3 ? 1 : seen <= -3 ? -1 : 0;
}

/**
 * planOffer(p, who) — a development plan the coach offers (§122.9: the work also
 * shows what the player really has). The reply becomes a decision.
 */
function planOffer(p, f) {
  if (!p || f.devStatus(p).active || f.season === 'off') return null;
  return {
    playerId: p.id, yesLabel: `Start a development plan for ${p.name}`, noLabel: 'Not now',
    onYes: p.pos === 'SP' ? 'train_pitcher_sp' : p.pos === 'RP' ? 'train_pitcher_bp' : 'train_hitter',
    trainGain: 2, trainGames: 2, expiresInMs: 2 * MS_DAY,
  };
}

// ── Hitting Coach ──────────────────────────────────────────────

W.hc_slump = (f, r, who) => {
  const bats = f.recentBats(10);
  const lu = f.lineup().map(x => x.p);
  const rows = lu.map(p => ({ p, b: bats[p.id] })).filter(x => x.b && x.b.ab >= 18).sort((a, b) => avgOf(a.b.h, a.b.ab) - avgOf(b.b.h, b.b.ab));
  if (!rows.length) return { body: [f.season === 'spring' ? 'It\'s too early in camp to call anything a slump.' : 'Nobody has enough at-bats lately to call it a slump.'], memo: {} };
  const x = rows[0], a = avgOf(x.b.h, x.b.ab), kr = x.b.k / Math.max(1, x.b.ab + x.b.bb);
  const out = [];
  const prev = lastTime(f, 'hc_slump');
  if (prev && prev.prev.memo?.playerId && prev.prev.memo.playerId !== x.p.id) {
    const was = f.P(prev.prev.memo.playerId), wb = bats[prev.prev.memo.playerId];
    if (was && wb && wb.ab) out.push(`Good news first: ${was.name} has come around since we talked — ${line(wb)} over the last ${plural(wb.g, 'game')}.`);
  }
  if (a >= .240) {
    out.push(`Nobody is in a real slump right now. The coldest bat is ${x.p.name} at ${line(x.b)} over the last ${plural(x.b.g, 'game')}, and that's within normal.`);
    return { body: out, memo: { playerId: null } };
  }
  out.push(`${x.p.name} is the one — ${line(x.b)} over the last ${plural(x.b.g, 'game')}, with ${plural(x.b.k, 'strikeout')}.`);
  const sr = x.p.subRatings || {};
  if (kr >= 0.3) out.push(`It's the strikeouts. ${sr.contact < 55 ? 'Contact has never been the strength, and pitchers are attacking up in the zone.' : 'The swing gets long when the results aren\'t there, and the chase rate is up.'} We're working on shortening up with two strikes.`);
  else if (x.b.bb >= 4) out.push(`The approach is fine — ${plural(x.b.bb, 'walk')} in that stretch. The balls in play just aren't falling. I'm not changing much.`);
  else out.push(`The contact is weak — a lot of rollovers. ${sr.power >= 65 ? 'Trying to pull everything to get out of it.' : 'Getting jammed.'} We've been doing some opposite-field work in the cage.`);
  if (prev && prev.prev.memo?.playerId === x.p.id) out.push(`This is the same thing I wrote about ${f.onWhen(prev.prev.atMs)}, and it hasn't turned. If it goes another week, a day or two off might help more than more cage work.`);
  const i = f.lineup().findIndex(y => y.p.id === x.p.id);
  if (i >= 0 && i <= 3) out.push(`Batting ${['first', 'second', 'third', 'fourth'][i]} is a lot of weight to carry while working through this.`);
  return { body: out, memo: { playerId: x.p.id, ab: x.b.ab, h: x.b.h } };
};

W.hc_development = (f, r, who) => {
  const young = f.roster().filter(p => p.pos !== 'SP' && p.pos !== 'RP' && f.age(p) <= 25 && f.isAvailable(p))
    .sort((a, b) => (!!b._ratingGap - !!a._ratingGap) || (f.age(a) - f.age(b)));   // §122.9 the untested first
  const planned = f.roster().filter(p => p.pos !== 'SP' && p.pos !== 'RP' && f.devStatus(p).active);
  const p = planned.find(x => f.age(x) <= 26) || young[0] || planned[0];
  if (!p) return { body: ['We don\'t have a young hitter to report on right now.'], memo: {} };
  const out = [];
  const dev = f.devStatus(p);
  const lastYr = (p.seasonLog || []).filter(e => e?.stats?.ab).at(-1);
  out.push((S(p)?.ab || 0) >= 1 ? `${p.name}, ${f.age(p)}. Hitting ${statLine(p)} this year in ${plural(S(p)?.ab || 0, 'at-bat')}.`
    : lastYr ? `${p.name}, ${f.age(p)}. Hit ${fmtAvg(avgOf(lastYr.stats.h, lastYr.stats.ab))} with ${plural(lastYr.stats.hr || 0, 'homer')} in ${lastYr.stats.ab} at-bats last year.`
    : `${p.name}, ${f.age(p)}. No at-bats in this league yet.`);
  const sr = p.subRatings || {};
  const strong = ['contact', 'power', 'speed'].filter(k => sr[k] != null).sort((a, b) => sr[b] - sr[a]);
  const lo = strong[strong.length - 1];
  out.push(`The ${strong[0]} is the carrying tool (${sr[strong[0]]}). ${sr[lo] >= 65 ? `There's no real hole — the ${lo} (${sr[lo]}) is the lowest of the tools, and it's still good.` : `The ${lo} (${sr[lo]}) is where the work is.`}`);
  if (dev.active) out.push(dev.appliedActive >= 0.5 ? `The development plan you put in place is landing — about ${dev.appliedActive.toFixed(1)} points so far.` : `The development plan you put in place has only just started; it's too soon to see it in the numbers.`);
  else if (dev.recent.length) out.push(`The last development plan finished with ${dev.recent[dev.recent.length - 1].realized.toFixed(1)} points gained.`);
  else out.push(`There's no formal development plan on this player. It might be worth one — the age is right for it.`);
  const bats = f.recentBats(10)[p.id];
  if (bats && bats.ab >= 15) out.push(`Lately: ${line(bats)} over ${plural(bats.g, 'game')}.`);
  if (p._ratingGap) {
    const read = readOfUntested(p, r, 3);
    out.push(`${p.name} is ${ORIGIN_WORDS[p.origin] || 'still new to us'}. ${read > 0 ? 'In the cage I see more bat than the ratings give credit for.' : read < 0 ? 'In the cage it hasn\'t looked like what the reports said.' : 'In the cage it looks about like the reports said.'} At-bats and work will settle it.`);
  }
  const offer = planOffer(p, f);
  if (offer) out.push(`Say the word and I'll start a plan: a couple of days of work, out of the lineup for two games.`);
  return { body: out, memo: { playerId: p.id }, decision: offer };
};


// ── Bench Coach ────────────────────────────────────────────────

const _tactics = (f, r, who) => {
  const out = [];
  if (f.played().filter(g => !g.isSpring).length < 5) return { body: ['Not enough games yet to see patterns in how we manage them.'], memo: {} };
  const one = f.oneRun(), xi = f.extraInnings();
  out.push(`In one-run games we're ${one.w}-${one.l}. ${one.w > one.l + 2 ? 'That\'s the bullpen and the late-inning calls holding up.' : one.l > one.w + 2 ? 'That\'s where the margins have gone against us — a lot of it is the bullpen.' : 'About even, which is what you\'d expect.'}`);
  if (xi.length) out.push(`We've gone extra innings ${plural(xi.length, 'time')} and won ${xi.filter(x => x.won).length}.`);
  const team = f.roster();
  const sb = team.reduce((a, p) => a + (S(p)?.sb || 0), 0), cs = team.reduce((a, p) => a + (S(p)?.cs || 0), 0);
  if (sb + cs >= 10) out.push(`On the bases: ${sb} steals in ${sb + cs} tries (${pct(sb / (sb + cs))}). ${sb / (sb + cs) >= 0.75 ? 'That success rate says keep running.' : 'Below 70%, the steals cost us more than they gain. I\'ve told the manager we should run less.'}`);
  const bs = team.reduce((a, p) => a + (S(p)?.bs || 0), 0);
  if (bs >= 3) out.push(`${plural(bs, 'blown save')} this year. Some of that is matchups — I've been pushing for the closer earlier in the high-leverage spots.`);
  const close = f.lastN(10).filter(x => !x.won && x.them - x.us <= 2);
  if (close.length >= 3) out.push(`We've lost ${num(close.length)} close games in the last ten. The tactics haven't been the problem — we haven't gotten the hits with runners in scoring position.`);
  return { body: out, memo: {} };
};

// ── The bullpen (r196 the pitching coach's; there's no bullpen coach) ──

const _bpcAvailable = (f, r, who) => {
  const bp = f.bullpen();
  if (!bp.arms.length) return { body: ['Nobody is in the bullpen right now.'], memo: {} };
  const g = f.nextGame();
  const forWhen = g && g.gameTime > f.atMs ? f.when(g.gameTime) : 'today';
  const arms = f.recentArms(4);
  const why = (x) => {
    const o = (arms[x.p.id] || []).filter(o => !o.start);
    if (!o.length) return '';
    const last = o[0];
    return ` (${ip(last.outs)} IP ${f.onWhen(last.at)}${o.length >= 2 ? `, ${num(o.length)} of the last four games` : ''})`;
  };
  const fresh = bp.arms.filter(x => x.status === 'fresh'), tired = bp.arms.filter(x => x.status === 'tired'), down = bp.arms.filter(x => x.status === 'down');
  const out = [`For ${forWhen}:`];
  if (fresh.length) out.push(`Good to go: ${list(fresh.map(x => `${x.p.name}${x.role === 'closer' ? ' (closer)' : ''}`))}.`);
  if (tired.length) out.push(`One inning at most: ${list(tired.map(x => `${x.p.name}${why(x)}`))}.`);
  if (down.length) out.push(`Unavailable: ${list(down.map(x => `${x.p.name}${why(x)}`))}.`);
  const cl = bp.arms.find(x => x.role === 'closer');
  if (cl && cl.status !== 'fresh') out.push(`With ${cl.p.name} ${cl.status === 'down' ? 'down' : 'limited'}, the ninth goes to ${bp.arms.find(x => x.role === 'setup' && x.status === 'fresh')?.p.name || 'whoever is fresh'}.`);
  if (down.length + tired.length >= Math.ceil(bp.arms.length / 2)) out.push(`That's a short bullpen. We need some length from the starter.`);
  return { body: out, memo: {} };
};

// ── Facilities & Ops ───────────────────────────────────────────


// ── Ticket Office ──────────────────────────────────────────────

const _attendance = (f, r, who) => {
  const out = [];
  const gates = f.homeGates(), cap = f.capacity();
  if (gates.length) {
    const avg = Math.round(gates.reduce((a, x) => a + x.n, 0) / gates.length);
    const wk = gates.filter(x => x.weekend), wd = gates.filter(x => !x.weekend);
    out.push(`We've averaged ${avg.toLocaleString()} over the last ${plural(gates.length, 'home game')}${cap ? ` — ${pct(avg / cap)} of capacity` : ''}${gates.filter(x => x.sellout).length ? `, with ${plural(gates.filter(x => x.sellout).length, 'sellout')}` : ''}.`);
    if (wk.length && wd.length) {
      const a = Math.round(wk.reduce((s, x) => s + x.n, 0) / wk.length), b = Math.round(wd.reduce((s, x) => s + x.n, 0) / wd.length);
      if (a - b > 2500) out.push(`Weekends are carrying us — about ${a.toLocaleString()} on weekends against ${b.toLocaleString()} on weeknights.`);
    }
  } else out.push(f.season === 'off' ? 'No games to sell right now; we\'re focused on next season.' : 'We haven\'t had enough home dates yet to talk about trends.');
  // (Spring games aren't part of the gate.)
  const homes = f.homeGamesWithin(7).filter(g => g.gameTime > f.atMs && !g.isSpring).slice(0, 4);
  if (f.season === 'spring' && !homes.length) out.push(`Spring games aren't part of our gate; we're focused on the home opener and the first homestand.`);
  if (homes.length) {
    // §110 our projection: the same crowd model the gate uses, with the forecast fans will see.
    const notes = homes.map(g => {
      const fc = g.gameTime - f.atMs <= 3 * MS_DAY ? f.forecastFor(g) : null;
      const base = crowdFor(f.state, 'user', { atMs: g.gameTime, playoff: !!g.isPlayoff, expected: true });
      const proj = fc ? crowdFor(f.state, 'user', { atMs: g.gameTime, playoff: !!g.isPlayoff, expected: true, weather: { chance: fc.chance, tempF: fc.tempF, wet: false } }) : base;
      const n = (x) => `${Math.round((x?.attendance || 0) / 500) * 500 >= 1000 ? (Math.round(x.attendance / 500) * 500).toLocaleString() : x?.attendance}`;
      const lost = (base?.attendance || 0) - (proj?.attendance || 0);
      const why = fc && fc.chance >= 30 ? `${fc.label.toLowerCase()}, ${fc.chance}%` : fc && fc.tempF < 55 ? `${fc.tempF}°` : fc && fc.tempF >= 90 ? `${fc.tempF}° heat` : '';
      const tail = proj?.sellout ? 'a sellout' : `about ${n(proj)}`;
      return lost >= 800 && why
        ? `${f.when(g.gameTime)}: ${tail} — the forecast (${why}) is costing us about ${(Math.round(lost / 100) * 100).toLocaleString()} walk-up sales`
        : `${f.when(g.gameTime)}: ${tail}`;
    });
    out.push(`Coming up at home:\n${notes.map(x => `• ${x}`).join('\n')}`);
    if (homes.some(g => g.gameTime - f.atMs > 3 * MS_DAY)) out.push(`(Those further out don't account for the weather yet — the walk-up decides on the day.)`);
    const promo = f.fin().promo;
    if (promo?.gamesLeft > 0) out.push(`The ticket promotion has ${plural(promo.gamesLeft, 'home game')} left on it.`);
  }
  const { streak } = f.record();
  if (streak >= 4) out.push(`The winning streak is selling tickets. Walk-up sales are up.`);
  else if (streak <= -4) out.push(`The losing streak has slowed walk-up sales. Advance sales are holding.`);
  const atm = f.u.atmosphere ?? 50;
  if (atm >= 80) out.push(`The atmosphere at the park is a selling point right now — people talk about it.`);
  return { body: out, memo: {} };
};

const _renewals = (f, r, who) => {
  const out = [];
  const { w, l } = f.record();
  const wp = w + l ? w / (w + l) : 0.5;
  const atm = f.u.atmosphere ?? 50;
  const rate = Math.max(55, Math.min(96, Math.round(70 + (wp - 0.5) * 60 + (atm - 50) * 0.3)));
  const MKT = /season ticket|sth|renewal|group sales|ticket/i;
  if (f.season === 'off') out.push(`Renewals for next season are at about ${rate}%. ${rate >= 85 ? 'That\'s a strong number.' : rate >= 72 ? 'That\'s about normal for us.' : 'Soft. Holders are waiting to see what we do this winter.'}`);
  else if (f.season === 'spring') out.push(`Final renewals came in at about ${rate}%. ${rate >= 80 ? 'That\'s a good start to the year.' : 'There\'s some room to grow once we start winning.'}`);
  else out.push(`The renewal campaign for next season starts in the second half. Based on the season so far — ${w}-${l} — I'm projecting about ${rate}%. ${wp >= .55 && rate >= 82 ? 'A winning season makes it easy.' : wp >= .55 ? 'Even with the record, holders are cautious — the ballpark experience hasn\'t caught up with the wins.' : wp <= .45 ? 'Holders are frustrated with the record, and the renewal calls are going to be harder.' : 'It depends on how the second half goes.'}`);
  const ign = distinct(deskIgnored(f, { tags: ['MARKETING'], days: 60 }));
  if (ign.length) out.push(`${Cap(list(ign.slice(0, 2).map(c => aboutOf(c.subject))))} — left without an answer from the front office — came up on renewal calls. Those holders remember.`);
  const dec = deskDecisions(f, { tags: ['MARKETING'], days: 90 })[0];
  if (dec) out.push(dec.choice === 'yes' ? `The call you made on ${aboutOf(dec.subject)} went over well with holders.` : `Some holders are still asking about ${aboutOf(dec.subject)}.`);
  if (atm >= 80) out.push(`The ballpark atmosphere comes up a lot on the calls. It's our best selling point.`);
  return { body: out, memo: { rate } };
};

// ── Scouting / Development ─────────────────────────────────────

W.sc_prospect = (f, r, who) => {
  const farm = f.young();
  if (!farm.length) return { body: ['We\'re thin on young players right now — nothing worth a report.'], memo: {} };   // (our young players: there's no farm, §122)
  const reported = new Set(f.pastReplies('sc_prospect').slice(0, 3).map(x => x.memo?.playerId));
  const ranked = farm.sort((a, b) => (b.ovr - 0.8 * f.age(b)) - (a.ovr - 0.8 * f.age(a)));
  const fresh = ranked.find(x => !reported.has(x.id));
  const p = fresh || ranked[0];
  const sr = p.subRatings || {};
  const keys = p.pos === 'SP' || p.pos === 'RP' ? ['stuff', 'control', 'stamina'] : ['contact', 'power', 'speed'];
  const ks = keys.filter(k => sr[k] != null).sort((a, b) => sr[b] - sr[a]);
  // §122.71 everyone young has had a report lately: say so, and where the best of them stands now.
  const out = fresh ? [] : [`Nobody new to report since my last look${ranked.length === 1 ? `: ${p.name} is still the one young player we have` : ''}. Here's where ${p.name} stands now.`];
  out.push(`${p.name} — ${p.pos}, ${f.age(p)} years old, ${p.ovr} overall right now.`);
  out.push(`Best tool: ${ks[0]} (${sr[ks[0]]}). Needs work: ${ks[ks.length - 1]} (${sr[ks[ks.length - 1]]}).`);
  const dev = f.devStatus(p);
  if (dev.active) out.push(dev.appliedActive >= 0.5 ? `The development plan is about ${dev.appliedActive.toFixed(1)} points in.` : `The development plan has just started.`);
  const same = f.roster().filter(x => x.pos === p.pos || (['LF', 'CF', 'RF', 'OF'].includes(x.pos) && ['LF', 'CF', 'RF', 'OF'].includes(p.pos)));
  const block = same.sort((a, b) => b.ovr - a.ovr)[0];
  if (block) out.push(block.ovr - p.ovr <= 3 ? `Close to pushing ${block.name} for playing time.` : `${block.name} is ahead at the position, so ${p.name} has time to develop.`);
  if (f.age(p) <= 20) out.push(`Very young for the level. The ceiling is the reason we like this player.`);
  return { body: out, memo: { playerId: p.id, ...(fresh ? {} : { again: true }) } };
};

/**
 * §122.9 the scouts look over the free agents: 2–5 players a week (by the
 * director: scoutLooks, faLooks), the ones they think are worth more than their ratings.
 * How sharp the eye is depends on the scouting director (§122.15: quality, and
 * the specialty that fits where the player comes from). An untested player: is he better than the
 * estimate? A proven one: does his role make him better than his rating? And
 * whether other clubs have caught on yet.
 */
/**
 * r199 §122.76 the scouts' looks at free agents: so many a week (scoutLooks, by the director), back seven days
 * later. → { looks, used, left, nextAt, inDays, seen } (nextAt: when the first look comes back, once none are left).
 * r265 §122.144 a look is one report of up to FA_REPORT_SIZE players (it was one player, and a report took every
 * look left at once): a few players a time, a few times a week. A report that found nobody uses none.
 */
export const FA_REPORT_SIZE = 3;

/**
 * r362 §122.263 the numbers in the free-agent report: once the first spring day is played (before it, the ratings and
 * last year are all there is). This spring's or this season's line (r363 one line, wherever played, never said where),
 * with how much to make of it (a small sample; still early) and the last couple of weeks when they run hot or cold.
 * '' with nothing to say.
 */
function _faNumbersOpen(st) {
  return st.phase !== PHASE.SPRING_TRAINING || firstSpringDayDone(st);
}
function _faNumbers(st, p, r) {
  if (!_faNumbersOpen(st)) return '';
  const spring = st.phase === PHASE.SPRING_TRAINING;
  const sum = (spring ? p.springStats : p.stats) || {};
  const arm = ['SP', 'RP'].includes(p.pos);
  const n = arm ? (sum.ip || 0) : (sum.ab || 0) + (sum.bb || 0) + (sum.hbp || 0) + (sum.sf || 0);
  if (!(sum.g > 0) || n <= 0) return '';
  const when = spring ? 'This spring' : 'This season';
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  let line;
  if (arm) {
    const outs = Math.round(n * 3), ip = `${Math.floor(outs / 3)}${outs % 3 ? `.${outs % 3}` : ''}`;
    line = `${when}: a ${eraOf(sum.er || 0, sum.ip).toFixed(2)} ERA in ${ip} ${outs === 3 ? 'inning' : 'innings'}, ${plural(sum.k || 0, 'strikeout')} and ${plural(sum.bb || 0, 'walk')}.`;
  } else {
    const ab = sum.ab || 0, obp = ((sum.h || 0) + (sum.bb || 0) + (sum.hbp || 0)) / Math.max(1, n), slg = ab ? (sum.tb || 0) / ab : 0;
    line = `${when}: ${fmtAvg(avgOf(sum.h || 0, ab))} with ${plural(sum.hr || 0, 'homer')} in ${plural(ab, 'at-bat')}, an OPS of ${fmtAvg(obp + slg)}.`;
  }
  const small = arm ? n < 12 : n < 50, early = arm ? n < 30 : n < 120;
  const sample = spring ? pick(['Spring numbers, and a small sample.', 'It\'s spring, and a small sample.'])
    : small ? pick(['A small sample.', 'Too small a sample to lean on.', 'A small sample, so far.'])
    : early ? pick(['Still early.', 'Still an early read.']) : '';
  const pts = statPoints(st, p), turn = pts.recent - pts.season;
  const form = spring || small ? ''
    : turn >= 3 ? pick(['Hot over the last two weeks.', 'The last couple of weeks have been the best of it.'])
    : turn <= -3 ? pick(['Cooled off lately.', 'The last couple of weeks have been quieter.']) : '';
  return [line, sample, form].filter(Boolean).join(' ');
}
export function faLooks(state, atMs) {
  const week = (state.composeLog || []).filter(x => x.topicId === 'sc_free_agents' && x.atMs < atMs && atMs - x.atMs < 7 * MS_DAY);
  const seen = week.flatMap(x => x.memo?.playerIds || []);
  const looks = scoutLooks(state.userTeam?.coachingStaff);
  const used = week.filter(x => x.memo?.playerIds?.length);
  const left = Math.max(0, looks - used.length);
  const nextAt = !left && used.length ? Math.min(...used.map(x => x.atMs)) + 7 * MS_DAY : null;
  return { looks, used: used.length, left, nextAt, inDays: nextAt ? Math.max(1, Math.ceil((nextAt - atMs) / MS_DAY)) : 0, seen };
}

W.sc_free_agents = (f, r, who) => {
  const st = f.state, level = st.leagueTalentOffset || 0;
  const L = faLooks(st, f.atMs), looks = L.looks, left = L.left;
  if (left <= 0) {
    const names = L.seen.map(f.P).filter(p => p && p.group === 'freeAgent').map(p => p.name);
    return { body: [`We've already made our ${plural(looks, 'look')} this week${names.length ? ` (${list(names)}${names.length === 1 ? ' is' : ' are'} still out there)` : ''}. The next look comes in ${plural(L.inDays, 'day')}.`], memo: { playerIds: [] } };
  }
  const recent = new Set(f.pastReplies('sc_free_agents').filter(x => f.atMs - x.atMs < 30 * MS_DAY).flatMap(x => x.memo?.playerIds || []));
  const sigmaOf = (p) => 4 / scoutEye(f, p);
  const pool = (st.freeAgentPool || []).map(f.P).filter(p => p && p.group === 'freeAgent' && !p.isInjured && !recent.has(p.id) && !cutBy(p, 'user'));
  if (!pool.length) return { body: ['There\'s nobody new on the market worth the trip right now.'], memo: { playerIds: [] } };
  // r363 §122.264 the numbers count too, once there are any (the season's, read against the rating and the sample)
  const nums = (p) => (_faNumbersOpen(st) ? statPoints(st, p).season : 0);
  const seen = pool.map(p => ({ p, worth: worthOf(p) + gauss(r) * sigmaOf(p) }))
    .map(x => ({ ...x, edge: x.worth - (x.p.ovr || 0), pts: nums(x.p) }))
    .filter(x => x.worth - level >= 42 || x.pts >= 3)
    .sort((a, b) => (b.edge + 0.3 * (b.worth - level) + 0.5 * b.pts) - (a.edge + 0.3 * (a.worth - level) + 0.5 * a.pts))
    .slice(0, FA_REPORT_SIZE);   // r265 a few players a look
  if (!seen.length) return { body: ['We looked. Nobody out there is better than the ratings say right now.'], memo: { playerIds: [] } };
  // r424 §122.322 where the payroll stands, every move made included (the rule ownership approves by)
  const out = [`We looked at ${list(seen.map(x => x.p.name))}. ${payrollLine(st)}`.trim()];
  for (const { p, edge } of seen) {
    const ask = signingTerms(st, p);
    const sr = p.subRatings || {};
    const last = (p.seasonLog || []).filter(e => e?.stats).at(-1);
    const lines = [`${p.name} (${posLabel(p)}, ${f.age(p)}, OVR ${p.ovr}, asking ${ask.salary ? formatK(ask.salary) : 'the minimum'}${ask.bonus ? ` with a ${formatK(ask.bonus)} bonus` : ''}):`];
    if (p._ratingGap) {
      const read = readOfUntested(p, r, sigmaOf(p));
      lines.push(`${Cap(ORIGIN_WORDS[p.origin] || 'new to the league')}. ${read > 0 ? 'Our read: better than the reports — this could be a real find.' : read < 0 ? 'Our read: not as good as the reports.' : 'Our read: about what the reports say.'}`);
    } else if (p.pos === 'RP' && (sr.stamina ?? 99) <= 48 && edge >= 3) {
      lines.push(`The rating counts stamina (${sr.stamina}), and that's the weak spot. For an inning out of the bullpen, the stuff (${sr.stuff}) and control (${sr.control}) play better than the number.${last?.stats?.ip >= 20 ? ` Last year: a ${eraOf(last.stats.er, last.stats.ip).toFixed(2)} ERA in ${Math.round(last.stats.ip)} innings.` : ''}`);
    } else if (!['SP', 'RP'].includes(p.pos) && (sr.defense ?? 99) <= 50 && edge >= 3) {
      // r206 §122.84 a bat the glove drags down: worth more at DH or first
      lines.push(`The rating counts the glove (defense ${sr.defense}), and that's the weak spot. At DH or first base the bat plays better than the number: contact ${sr.contact}, power ${sr.power}.${last?.stats?.ab >= 150 ? ` Last year: ${fmtAvg(avgOf(last.stats.h, last.stats.ab))} with ${plural(last.stats.hr || 0, 'homer')} in ${last.stats.ab} at-bats.` : ''}`);
    } else if (!['SP', 'RP'].includes(p.pos) && (sr.speed ?? 99) <= 48 && edge >= 3) {
      lines.push(`The rating is dragged down by the legs (speed ${sr.speed}). The bat is the real thing: contact ${sr.contact}, power ${sr.power}.${last?.stats?.ab >= 150 ? ` Last year: ${fmtAvg(avgOf(last.stats.h, last.stats.ab))} with ${plural(last.stats.hr || 0, 'homer')} in ${last.stats.ab} at-bats.` : ''}`);
    } else {
      // r206 §122.84 a glove at a position that prizes it carries the rating: say so
      const glovePos = !['SP', 'RP'].includes(p.pos) && (sr.defense ?? 0) >= 75 && ['C', 'SS', '2B', 'OF'].includes(primaryPos(p));
      lines.push(edge >= 3 ? 'Better than the rating — more useful than the number suggests.'
        : glovePos ? `About what the rating says, and the glove carries it (defense ${sr.defense}): a player for the field more than the bat.`
        : 'About what the rating says: a useful depth piece, not more.');
    }
    const n = _faNumbers(st, p, r);   // r363 §122.264 what the player has done this year, and how much to make of it
    if (n) lines.push(n);
    out.push(lines.join(' '));
  }
  // Whether the rest of the league has caught on (the sharper our scouts, the surer we are). r258 §122.137 not a
  // sentence under each player (it read the same under almost all of them): a tag on the player's row in the
  // message, "No other clubs yet" / "Other clubs asking", as it stands when the GM looks (FaWatch.reportRows).
  const buzz = seen.filter(({ p, edge }) => edge >= 4 && isDiamond(p, level)).map(x => x.p.id);
  // r424 §122.322 the market's read, from the outside (FaMarket): the one most likely to go, said in words (each
  // row has its own tag, as it stands when the GM looks)
  const hot = seen.map(x => ({ p: x.p, m: marketRead(st, x.p, { flagged: buzz.includes(x.p.id) }, f.atMs) })).filter(x => x.m.key === 'fast')
    .sort((a, b) => (b.m.next - a.m.next) || (b.m.any - a.m.any) || ((b.p.ovr || 0) - (a.p.ovr || 0)))[0];
  if (hot) {
    const say = [`More than one club is thin at that spot and has the money, so I wouldn't expect ${hot.p.name} to last.`,
      `${hot.p.name} won't be out there long: there are clubs short at that spot with room in their budget.`,
      `If we want ${hot.p.name}, I'd move soon. Clubs that need the position can afford the price.`];
    const one = [`A club that's thin at that spot has the money, so I'd expect ${hot.p.name} to go soon.`,
      `${hot.p.name} fits a club that's short there and can pay. I wouldn't wait long.`,
      `There's a club with a hole there and the money to fill it. ${hot.p.name} may not last.`];
    out.push((hot.m.any >= 2 ? say : one)[Math.floor(r() * 3)]);
  }
  // r204 §122.82 the report is a decision: sign any of them, or have the director keep an eye on one (up to
  // FA_WATCH.max at once, warned before another club signs). It stays open until these looks come back.
  const w = watching(st, f.atMs).map(f.P).filter(Boolean);
  out.push(`I can keep an eye on up to ${num(FA_WATCH.max)} free agents at a time and warn us before another club signs one`
    + (w.length ? ` (watching ${list(w.map(p => p.name))} now).` : '.'));
  return { body: out, memo: { playerIds: seen.map(x => x.p.id) },
           faReport: { ids: seen.map(x => x.p.id), buzz, closeAtMs: f.atMs + 7 * MS_DAY } };
};

/**
 * r275 §122.154 the Scouting Director on our starred players: up to STARRED_REPORT_SIZE of them, the ones
 * reported on longest ago first. Each: who and where, how the season is going and lately, health, the contract
 * (or the asking price, or the waiver clock), and whether the club would move the player.
 */
export const STARRED_REPORT_SIZE = 3;
W.sc_starred = (f, r, who) => {
  const st = f.state;
  const ids = starredIds(st);
  if (!ids.length) return { body: ['We don\'t have anyone starred right now.'], memo: { playerIds: [] } };
  const last = new Map();
  for (const x of f.pastReplies('sc_starred')) for (const id of x.memo?.playerIds || []) if (!last.has(id)) last.set(id, x.atMs);
  const pick = [...ids].sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0)).slice(0, STARRED_REPORT_SIZE).map(f.P).filter(Boolean);
  const out = [pick.length < ids.length ? `On ${list(pick.map(p => p.name))} this time (we have ${num(ids.length)} starred).` : `On our starred ${pick.length === 1 ? 'player' : 'players'}: ${list(pick.map(p => p.name))}.`];
  const win = tradeWindow(st);
  for (const p of pick) {
    const arm = ['SP', 'RP'].includes(p.pos), n = p.name;
    const club = (st.leagueTeams || []).find(t => t.id === p.teamId);
    const where = p.onWaivers ? 'on waivers' : p.group === 'freeAgent' ? 'a free agent' : club ? `the ${club.name}` : 'unsigned';
    const s = S(p), lines = [`${n} (${posLabel(p)}, ${f.age(p)}, OVR ${p.ovr}, ${where}):`];
    // The season, and the last ten games (regular season: the Impact log).
    if (arm ? (s.ip || 0) >= 1 : (s.ab || 0) >= 1) {
      lines.push(arm ? `${eraS(p).toFixed(2)} ERA in ${Math.round(s.ip)} innings${SPRING ? ' this spring' : ''}${s.k ? `, ${plural(s.k, 'strikeout')}` : ''}.`
        : `${statLine(p)}${s.hr ? `, ${plural(s.hr, 'homer')}` : ''}${SPRING ? ' this spring' : ''}.`);
      const recent = (p._impGameLog || []).slice(-10).map(e => e.stats || {});
      if (!SPRING && recent.length >= 5) {
        const t = recent.reduce((a, x) => { for (const k of ['ab', 'h', 'hr', 'ip', 'er']) a[k] += x[k] || 0; return a; }, { ab: 0, h: 0, hr: 0, ip: 0, er: 0 });
        if (arm && t.ip >= 3) lines.push(`Lately: ${eraOf(t.er, t.ip).toFixed(2)} over the last ${Math.round(t.ip)} innings.`);
        else if (!arm && t.ab >= 10) lines.push(`Lately: ${t.h}-for-${t.ab}${t.hr ? ` with ${plural(t.hr, 'homer')}` : ''} over ${num(recent.length)} games.`);
      }
    } else {
      const ly = (p.seasonLog || []).filter(e => e?.stats).at(-1)?.stats;
      lines.push(ly && (arm ? ly.ip >= 10 : ly.ab >= 30)
        ? (arm ? `Hasn't pitched yet this year. Last year: a ${eraOf(ly.er || 0, ly.ip).toFixed(2)} ERA in ${Math.round(ly.ip)} innings.` : `Hasn't played yet this year. Last year: ${fmtAvg(avgOf(ly.h || 0, ly.ab))} with ${plural(ly.hr || 0, 'homer')}.`)
        : (arm ? 'Hasn\'t pitched yet.' : 'Hasn\'t played yet.'));
    }
    const hurt = statusOf(st, p, f.atMs);
    if (hurt?.kind === 'dtd' || hurt?.kind === 'evaluating') lines.push(`Day-to-day${p.injury?.type ? ` (${p.injury.type})` : ''}.`);
    else if (hurt?.kind === 'il') lines.push(`On the injured list${p.injury?.type ? ` (${p.injury.type})` : ''}.`);
    // Money, and whether we could get the player.
    if (p.group === 'freeAgent') {
      const ask = signingTerms(st, p);
      lines.push(`Asking ${ask.salary ? formatK(ask.salary) : 'the minimum'}${ask.bonus ? ` with a ${formatK(ask.bonus)} bonus` : ''}. We can sign ${n} any time.`);
    } else if (p.onWaivers) {
      lines.push(`Any club can claim ${n} until ${f.when(waiverEndsAt(p))}, worst record first.`);
    } else if (club) {
      const yrs = yearsAfterThis(p, st);
      lines.push(`Paid ${formatK(p.contractSalary || 0)} a year, ${yrs ? `signed for ${plural(yrs, 'more year')} after this one` : 'a free agent after this season'}.`);
      const regular = (club.lineupSlots || []).some(sl => sl.playerId === p.id) || (club.rotation?.order || []).includes(p.id);
      const mode = clubMode(st, club.id);
      if (!win.open) lines.push(`Nothing can happen now: ${win.reason}.`);
      else lines.push(mode === 'seller' ? `The ${club.name} are selling${regular ? ', even their regulars' : ''}. ${n} could be had.`
        : mode === 'buyer' ? (regular ? `The ${club.name} are in the race and ${n} plays every day for them. It would cost a lot.` : `The ${club.name} are in the race, but ${n} isn't a regular for them. They might listen.`)
        : regular ? `The ${club.name} haven't picked a direction. ${n} is a regular for them, so they'd want real value back.` : `The ${club.name} haven't picked a direction, and ${n} isn't a regular for them. Worth a call.`);
    }
    out.push(lines.join(' '));
  }
  return { body: out, memo: { playerIds: pick.map(p => p.id) } };
};

W.sc_opponent = (f, r, who) => {
  const ser = f.nextSeries();
  if (!ser?.opp) return { body: [offseasonNote(f) || 'No opponent on the board yet.'], memo: {} };
  const o = ser.opp;
  const out = [`${o.name} (${o.wins}-${o.losses}), ${ser.home ? 'here' : 'there'} ${f.when(ser.games[0].gameTime)} at ${f.clock(ser.games[0].gameTime)}${ser.games.length > 1 ? `, ${num(ser.games.length)} games` : ''}.`];
  const sps = theirStarters(f, o, ser.games.length);
  for (const p of sps.slice(0, 3)) {
    const sr = p.subRatings || {};
    const style = sr.stuff >= 75 ? 'power arm — gets swings and misses' : sr.control >= 75 ? 'lives on the edges and rarely walks anyone' : sr.stamina >= 75 ? 'pitches deep into games' : 'mixes pitches and changes speeds';
    out.push(`• ${p.name}: ${S(p)?.ip ? `${eraS(p).toFixed(2)} ERA in ${Math.round(S(p).ip)} IP` : 'no innings yet'}, ${style}.`);
  }
  const bats = theirBats(f, o).slice(0, 3);
  if (bats.length) out.push(`Lineup: ${list(bats.map(p => `${p.name} (${statLine(p)}${S(p)?.hr ? `, ${S(p).hr} HR` : ''})`))} do the damage. ${bats.reduce((a, p) => a + (S(p)?.sb || 0), 0) >= 25 ? 'They run, so our catchers need quick throws.' : 'They don\'t run much.'}`);
  const vs = vsRecord(f, o.id);
  if (vs.w + vs.l) out.push(`We're ${vs.w}-${vs.l} against them this year.`);
  if (o.streak >= 4) out.push(`They're hot — ${num(o.streak)} straight wins.`); else if (o.streak <= -4) out.push(`They've lost ${num(-o.streak)} straight — a club trying to get out of a hole.`);
  return { body: out, memo: { opp: o.id } };
};

// ── Media Relations ────────────────────────────────────────────


// ── Community Affairs ──────────────────────────────────────────


// ─────────────────────────────────────────────────────────────
// THE REPLY
// ─────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────
// r169 HOW THE CLUB PLAYS, AND THE MERGED REPORTS
// ─────────────────────────────────────────────────────────────

const styleWord = { classic: 'the traditional way, with speed and contact at the top and power in the middle',
                    onbase: 'with our best contact hitters at the top', best: 'with our best bats at the top' };

/**
 * The Manager on the batting order: how it's built, and why. r318 §122.214–215 the order is the manager's: the GM
 * picks who plays and where; the manager orders them (the style that fits the nine, sticky: Strategy.managerOrder).
 * Information, no decision.
 */
W.mgr_lineup = (f, r, who) => {
  const out = [];
  const lu = f.lineup();
  if (lu.length < 9) return { body: ['We need a full lineup before I can say much about the order.'], memo: {} };
  const cur = strategyOf(f.u).order;
  const nine = lu.map(x => x.p);
  const rec = recommendOrder(nine, cur);
  const bats = f.recentBats(10);
  if (f.season === 'spring') out.push(`It's spring, so the order is still a working draft. I'm giving everybody looks before Opening Day.`);
  out.push(`Right now I'm building the order ${styleWord[cur]}. ${list(lu.slice(0, 5).map(x => x.p.name))} hit first through fifth.`);
  const top = lu.slice(0, 2).map(x => x.p);
  if (top.some(p => (S(p)?.ab || 0) >= 30)) out.push(`At the top, ${list(top.map(p => `${p.name} (${fmtAvg(obpS(p))} on-base)`))}. ${top.every(p => obpS(p) >= .33) ? 'They\'re doing their job: getting on in front of the middle of the order.' : 'I want more traffic in front of the middle of the order than we\'re getting.'}`);
  const hot = lu.map(x => ({ p: x.p, b: bats[x.p.id] })).filter(x => x.b && x.b.ab >= 18 && avgOf(x.b.h, x.b.ab) >= .330).sort((a, b) => avgOf(b.b.h, b.b.ab) - avgOf(a.b.h, a.b.ab))[0];
  const cold = lu.map(x => ({ p: x.p, b: bats[x.p.id], i: lu.indexOf(x) })).filter(x => x.b && x.b.ab >= 20 && avgOf(x.b.h, x.b.ab) < .190).sort((a, b) => avgOf(a.b.h, a.b.ab) - avgOf(b.b.h, b.b.ab))[0];
  if (hot) out.push(`${hot.p.name} is the hottest bat we have: ${line(hot.b)} over the last ${plural(hot.b.g, 'game')}.`);
  if (cold) out.push(`${cold.p.name} is ${line(cold.b)} over the last ${plural(cold.b.g, 'game')}.${cold.i <= 3 ? ' That\'s a lot of at-bats to give a cold bat near the top, and I\'m watching it.' : ''}`);
  const hurt = f.injured().filter(p => p.pos !== 'SP' && p.pos !== 'RP');
  if (hurt.length) out.push(`We're still without ${list(hurt.slice(0, 2).map(p => p.name))}, so it's not the order I'd draw up healthy.`);
  out.push(rec === cur ? `With the nine you're playing, that's the order I'll keep.` : `With the nine you're playing now, I'm switching to building it ${styleWord[rec]}, starting next game.`);
  out.push(`Who plays and where is yours; if you want a different look at the top, a different nine is how to get it.`);
  return { body: out, memo: { order: cur, rec } };
};

/** The Manager on the hook: how long the starters stay in, and why. r318 §122.215 the manager's style: information. */
W.mgr_hook = (f, r, who) => {
  const out = [];
  const cur = strategyOf(f.u).hook;
  const rot = f.rotation().order;
  const pen = f.bullpen().arms;
  const sum = (ps) => ps.reduce((a, p) => ({ er: a.er + (S(p)?.er || 0), ip: a.ip + (S(p)?.ip || 0), gs: a.gs + (S(p)?.gs || 0) }), { er: 0, ip: 0, gs: 0 });
  const R = sum(rot), P = sum(pen.map(x => x.p));
  const rEra = eraOf(R.er, R.ip), pEra = eraOf(P.er, P.ip);
  const worn = pen.filter(x => x.status !== 'fresh').length;
  if (R.ip >= 40 && P.ip >= 20) {
    out.push(`Our starters are going ${(R.ip / Math.max(1, R.gs)).toFixed(1)} innings a start with a ${rEra.toFixed(2)} ERA. The bullpen is at ${pEra.toFixed(2)}.`);
    if (worn >= Math.ceil(pen.length / 2)) out.push(`The bullpen is worn down: ${plural(worn, 'arm')} need${worn === 1 ? 's' : ''} rest. ${pen.length > 7 ? 'There are a lot of arms out there, but' : 'If the roster allows it,'} a fresh arm would help.`);
  } else {
    out.push(f.season === 'spring' ? `In spring the starters are building up, so none of this applies until Opening Day.` : `It's too early to judge the two groups against each other.`);
  }
  // §122.64 the manager's own style, when it's about the hook.
  const mine = Managers.styleOf(f.u.coachingStaff?.manager);
  out.push(cur === 'quick' ? `I'm a quick-hook manager. I'd rather go to the bullpen a batter early than a batter late: fresher arms on the mound, a busier bullpen.`
    : cur === 'long' ? `I like to let my starters work deep. It rests the bullpen; the cost is a tired starter now and then late in a game.`
    : `I go to the bullpen when the starter's stamina runs out${mine?.part === 'run' ? '. My style is about the running game, not the hook' : ''}.`);
  out.push(`The roles in the bullpen are yours, and so is who's on the staff; how long they pitch is mine.`);
  return { body: out, memo: { hook: cur } };
};

/** The Pitching Coach on the rotation: the turns ahead, and each starter's arm. */
W.pc_rotation = (f, r, who) => {
  const t = _turns(f, r, who), a = _armNotes(f, r, who);
  const notes = a.body.slice(1).filter(x => !(/still on the IL/.test(t.body.join(' ')) && /^On the IL/.test(x)));
  return { body: [...t.body, ...notes], memo: {} };
};

/** The Pitching Coach on the bullpen: who's available, the work it has done, and who has which role. */
W.pc_bullpen = (f, r, who) => {
  const h = _bpcAvailable(f, r, who), u = _penUsage(f, r, who);
  const mine = penRolesOf(f.u);
  const named = [mine.closer && `${f.P(mine.closer)?.name} closing`, ...mine.setup.map(id => `${f.P(id)?.name} setting up`)].filter(Boolean);
  const extra = u.body.filter(x => !/needs? the day off|available, but only if/.test(x) && !/ is closing/.test(x));
  if (named.length) extra.push(`The roles you set: ${list(named)}.`);
  return { body: [...h.body, ...extra], memo: {} };
};

/** The Bench Coach on the running game: how it's going, and how the manager runs it. r318 §122.215 information. */
W.bc_tactics = (f, r, who) => {
  const t = _tactics(f, r, who);
  const cur = strategyOf(f.u).run;
  const team = f.roster();
  const sb = team.reduce((a, p) => a + (S(p)?.sb || 0), 0), cs = team.reduce((a, p) => a + (S(p)?.cs || 0), 0);
  const out = [...t.body];
  if (sb + cs < 10) {
    const nine = f.lineup().map(x => x.p);
    const spd = nine.length ? nine.reduce((a, p) => a + (p.subRatings?.speed ?? 50), 0) / nine.length : 50;
    out.push(spd >= 60 ? `We have speed in this lineup (${Math.round(spd)} on average).` : spd <= 45 ? `This isn't a fast lineup (${Math.round(spd)} on average).` : `We have some speed, not a lot.`);
  }
  const mg = f.u.coachingStaff?.manager;
  const skip = mg?.name || 'The manager';
  out.push(cur === 'more' ? `${skip} likes to run, so we're running a lot, and the slower runners go too.`
    : cur === 'less' ? `${skip} would rather hold the runners: only the fastest go, and only on the best chances.`
    : `The fast runners pick their spots; ${mg?.name ? `${mg.name}'s` : 'the manager\'s'} style is about the pitching, not the running game.`);
  return { body: out, memo: { run: cur } };
};

/** The Pitching Coach on one reliever's role (the GM picks the pitcher and the role). */
W.pc_roles = (f, r, who, arg) => {
  const st = f.state, p = arg?.playerId ? st.players[arg.playerId] : null, role = arg?.skill;
  if (!p || p.teamId !== 'user' || !['closer', 'setup', 'auto'].includes(role)) return { body: [`${p?.name || 'That pitcher'} isn't someone I can give a role right now.`], memo: {}, topic: 'that pitcher' };
  const name = p.name, topic = `${name}'s role`;
  const now = bullpenRoles(st.userTeam, st.players), auto = bullpenRoles({ ...st.userTeam, penRoles: null }, st.players);
  const mine = penRolesOf(st.userTeam);
  const has = mine.closer === p.id ? 'closer' : mine.setup.includes(p.id) ? 'setup' : null;
  const s = S(p) || {};
  const out = [];
  if (p.isInjured) return { body: [`${name} is hurt. We can talk about a role when ${name} is back.`], memo: { playerId: p.id }, topic };
  if ((role === 'auto' && !has) || role === has) return { body: [role === 'auto' ? `${name}'s role is already the manager's call.` : `${name} is already ${role === 'closer' ? 'our closer' : 'setting up'}.`], memo: { playerId: p.id }, topic };
  out.push(`${name}: ${s.g ? `${plural(s.g, 'appearance')}, ${eraS(p).toFixed(2)} ERA${s.sv ? `, ${plural(s.sv, 'save')}` : ''}` : 'no innings yet this year'}. Stuff ${p.subRatings?.stuff ?? '—'}, control ${p.subRatings?.control ?? '—'}.`);
  const closerNow = now.closer && f.P(now.closer);
  if (role === 'closer') {
    if (closerNow && closerNow.id !== p.id) out.push(`${closerNow.name} closes now${mine.closer === closerNow.id ? ' (your call)' : ''}, and would go back to the manager's call.`);
    out.push(auto.closer === p.id ? `That's who the manager would pick too.` : `The manager would go with ${f.P(auto.closer)?.name || 'someone else'} for the ninth, but it's your call.`);
  } else if (role === 'setup') {
    if (mine.setup.length >= 2) out.push(`${f.P(mine.setup[0])?.name} would go back to the manager's call: two setup arms is the most I'd name.`);
    out.push(auto.setup.includes(p.id) || auto.closer === p.id ? `The manager would use ${name} late in games anyway. This makes it certain.` : `On the numbers, the manager wouldn't use ${name} that late, but it's your call.`);
  } else {
    out.push(`Back to the manager's call: ${name} pitches wherever the numbers say, and the manager fills the ${has === 'closer' ? 'ninth' : 'setup spot'} from the rest.`);
  }
  if (role !== 'auto' && !pitchRoles(p).includes('RP')) out.push(`${name} isn't a reliever by trade: out of role, and back-to-back days take more out of the arm.`);
  out.push(`A named closer still sits when the arm needs rest; the manager goes to the next one.`);
  const label = { closer: `Make ${name} the Closer`, setup: `Make ${name} a Setup Arm`, auto: `Back to the Manager's Call` }[role];
  return { body: out, memo: { playerId: p.id }, topic,
           decision: { playerId: p.id, onYes: 'pen_role', penRole: role, yesLabel: label, noLabel: 'Not Now', expiresInMs: 2 * MS_DAY,
                       yesMsg: role === 'auto' ? `${name} is back to the manager's call.` : `Done. ${name} ${role === 'closer' ? 'closes' : 'sets up'} from tonight.` } };
};

/** The Ticket Office on attendance, with the renewals. */
W.tix_attendance = (f, r, who) => {
  const a = _attendance(f, r, who), n = _renewals(f, r, who);
  return { body: [...a.body, n.body[0]].filter(Boolean), memo: { ...a.memo, ...n.memo } };
};

/** The Ticket Office on a promotion for the next homestand: what each would do, and a choice. */
W.tix_promo = (f, r, who) => {
  const st = f.state, fin = f.fin();
  const promo = fin?.promo;
  if (promo?.gamesLeft > 0) return { body: [`We already have a promotion running, with ${plural(promo.gamesLeft, 'home game')} left on it. One at a time.`], memo: {} };
  if (f.season !== 'regular') return { body: [f.season === 'spring' ? `Spring games aren't part of the gate. Ask me once the season starts.` : `There are no home games to sell right now.`], memo: {} };
  const homes = f.homeGamesWithin(21).filter(g => g.gameTime > f.atMs && !g.isSpring && !g.isPlayoff);
  if (homes.length < 3) return { body: [`We only have ${plural(homes.length, 'home game')} in the next three weeks. Not enough to build a promotion around.`], memo: {} };
  const cap = f.capacity() || 1;
  const withPromo = (pr) => ({ ...st, userTeam: { ...st.userTeam, finances: { ...fin, promo: pr ? { price: pr.price, fill: pr.fill, gamesLeft: pr.games } : null } } });
  const run = (pr) => homes.slice(0, pr.games).reduce((a, g) => {
    const base = crowdFor(withPromo(null), 'user', { atMs: g.gameTime, expected: true });
    const with_ = crowdFor(withPromo(pr), 'user', { atMs: g.gameTime, expected: true });
    return { fans: a.fans + ((with_?.attendance || 0) - (base?.attendance || 0)), gate: a.gate + ((with_?.gateK || 0) - (base?.gateK || 0)), n: a.n + 1 };
  }, { fans: 0, gate: 0, n: 0 });
  const opts = Object.entries(PROMOTIONS).map(([k, pr]) => {
    const x = run(pr), costK = pr.costPerGameK * x.n;
    return { k, pr, n: x.n, fans: Math.round(x.fans / Math.max(1, x.n)), net: Math.round(x.gate - costK), costK };
  }).sort((a, b) => b.net - a.net);
  const base = homes.slice(0, 6).map(g => crowdFor(withPromo(null), 'user', { atMs: g.gameTime, expected: true })?.attendance || 0);
  const share = base.reduce((a, b) => a + b, 0) / base.length / cap;
  const out = [`For the next ${plural(homes.length, 'home game')}, we're projecting about ${pct(share)} of the seats filled.`];
  const word = (o) => `${PROMOTIONS[o.k].label} (${plural(o.n, 'game')}): about ${Math.max(0, Math.round(o.fans / 100) * 100).toLocaleString()} more fans a game, ${o.net >= 0 ? `${formatK(o.net)} more` : `${formatK(-o.net)} less`} at the gate after costs.`;
  out.push(...opts.map(o => `• ${word(o)}`));
  const good = opts[0].net >= 0;
  out.push(share >= 0.97 ? `We're selling out without one. A promotion would only fill the seats we're already selling and give away money; I'd hold off.`
         : good ? `I'd go with ${PROMOTIONS[opts[0].k].label.toLowerCase()}. A bigger crowd helps the atmosphere too.`
         : `None of them pays for itself at the gate. They help the atmosphere, and the crowd, if that's what you're after.`);
  const sub = (o) => `${plural(o.n, 'home game')}, about ${Math.max(0, Math.round(o.fans / 100) * 100).toLocaleString()} more fans a game, ${o.net >= 0 ? '+' : '−'}${formatK(Math.abs(o.net))}`;
  return {
    body: out, memo: { share },
    decision: { team: true, onYes: 'ticket_promo', recommend: good && share < 0.97, noLabel: 'Not Now', expiresInMs: 2 * MS_DAY,
                choices: opts.map(o => ({ key: `promo:${o.k}`, label: `Run ${PROMOTIONS[o.k].label}`, sub: sub(o) })) },
  };
};

const TOPIC_LABELS = {
  gk_field: 'the field', gk_weather: 'the weather', gk_prep: 'getting the field ready', gk_report: 'the field today', tc_report: 'the day on the road', tc_trip: 'the trip', mgr_lineup: 'the batting order', mgr_morale: 'the clubhouse',
  mgr_hook: 'the hook', pc_rotation: 'the rotation',
  pc_prospect: 'our young pitchers', hc_slump: 'the slump', hc_development: 'our young hitters',
  bc_tactics: 'the running game', pc_bullpen: 'the bullpen', pc_roles: 'the bullpen roles', tix_attendance: 'attendance',
  tix_promo: 'a promotion', sc_prospect: 'our young players', sc_opponent: 'the next opponent',
  sc_free_agents: 'the free agents', mgr_trade: 'the trade', sc_trade: 'the trade', sc_shop: 'shopping a player',
  sc_retire: 'a player\'s plans', sc_starred: 'our starred players', hc_work: 'the work', pc_work: 'the work', bc_defense: 'the glove work', bc_work: 'the work', bc_who: 'who to work with', bc_teach: 'the position work', pc_stretch: 'the sim games', sc_program: 'the program', mgr_rest: 'a day off', doc_health: 'that player',
};


// ─────────────────────────────────────────────────────────────
// r150 A TRADE ON THE TABLE
// ─────────────────────────────────────────────────────────────
// The GM picks the deal (an offer, a counter, a yes waiting on our answer);
// `arg` carries it: { key, label, instanceId }. Written as the reply comes
// back, from the deal as it stands then (TradeAdvice).

const SPOT_WORDS = { C: 'catcher', '1B': 'first base', '2B': 'second base', '3B': 'third base', SS: 'shortstop', OF: 'the outfield', DH: 'DH' };
const ovrOf = (p) => `OVR ${p.ovr}`;
const seasonWord = (f) => (f.season === 'spring' ? 'this spring' : f.season === 'off' ? 'last season' : 'this year');
const batLine = (f, p) => (S(p).ab >= 40 ? `hitting ${statLine(p)}${S(p).hr ? ` with ${plural(S(p).hr, 'homer')}` : ''} ${seasonWord(f)}` : '');
const armLine = (f, p) => (S(p).ip >= 15 ? `a ${eraS(p).toFixed(2)} ERA in ${Math.round(S(p).ip)} innings ${seasonWord(f)}` : '');

/**
 * The deal in words: "we send Vega and get Ruiz and Ortiz, with $40K coming to us".
 * r195 §122.72 each player named once: what else there is to say about one (`detail[id]`, salary
 * kept by the sending club) goes in a parenthetical after the name, not in a later clause.
 */
function dealWords(st, o, team, detail = {}) {
  const keep = (id) => (o.retain?.[id] ? `${(o.incomingIds || []).includes(id) ? team : 'we'} keep paying ${Math.round(o.retain[id] * 100)}% of the salary this season` : '');
  const N = (ids) => list((ids || []).map(id => {
    const p = st.players[id];
    if (!p?.name) return null;
    const bits = [detail[id], keep(id)].filter(Boolean);
    return bits.length ? `${p.name} (${bits.join('; ')})` : p.name;
  }).filter(Boolean));
  const c = o.cashK || 0;
  let t = (o.outgoingIds || []).length
    ? `we send ${N(o.outgoingIds)} and get ${N(o.incomingIds) || 'nothing back but cash'}`
    : `we get ${N(o.incomingIds)}`;
  if (c > 0) t += `, with ${formatK(c)} coming to us`;
  if (c < 0) t += (o.outgoingIds || []).length ? `, and we send ${formatK(-c)}` : ` for ${formatK(-c)}`;
  return t;
}

/** What the GM asked about, as a phrase: "Gulfport's offer". */
const poss = (name) => (/s$/.test(name) ? `${name}'` : `${name}'s`);
const dealTopic = (d) => (d.kind === 'offer' ? `${poss(d.team)} offer` : d.kind === 'counter' ? `${poss(d.team)} counter` : `the deal ${d.team} agreed to`);

/** The deal is no longer waiting on us by the time the reply is written. */
function dealGone(f, arg) {
  const c = (f.state.inbox || []).find(x => x.instanceId === arg?.instanceId);
  const how = c?.resolved ? (c.choice === 'yes' ? 'you made the call and took it' : c.choice === 'no' ? 'you made the call and passed' : 'it ran out')
    : 'it\'s off the table';
  return { body: [`By the time I got to it, that deal was settled — ${how}. Nothing for me to add; ask again about the next one.`], memo: {}, topic: 'that deal' };
}

/** The payroll paragraph (the director's, from the Finance numbers). */
function payrollWords(f, o) {
  const st = f.state;
  const ev = evaluateTrade(o, st);
  const d = Math.round(ev.payrollDelta || 0), target = Math.round(seasonTarget(st.userTeam?.finances) || 0);
  const rem = remainingShare(st);
  const parts = [];
  if (d > 25) parts.push(`It adds ${formatK(d)} a year to the payroll${rem > 0.05 && rem < 0.95 ? ` — about ${formatK(Math.round(d * rem))} of it for the rest of this season` : ''}.`);
  else if (d < -25) parts.push(`It takes ${formatK(-d)} a year off the payroll${rem > 0.05 && rem < 0.95 ? ` — about ${formatK(Math.round(-d * rem))} of it for the rest of this season` : ''}.`);
  else parts.push('It barely moves the payroll.');
  if (target > 0) {
    const gap = Math.round(ev.newPayroll - target);
    parts.push(gap > 0 ? `That leaves us ${formatK(gap)} over ownership's target of ${formatK(target)}.`
                       : `We'd stay ${formatK(-gap)} under ownership's target of ${formatK(target)}.`);
  }
  const seasons = (y) => `${num(y)} more season${y === 1 ? '' : 's'}`;
  const signed = (ids) => (ids || []).map(id => st.players[id]).filter(p => p && (p.contractSalary || 0) > 0 && yearsAfterThis(p, st) > 0);
  const inL = signed(o.incomingIds), outL = signed(o.outgoingIds);
  // r397 §122.295 every reply that ends with the payroll has named the deal's players already (§122.72: each once),
  // so here they're the player coming in or going out, by position when there's more than one.
  const ref = (p, ids, way) => ((ids || []).length > 1 ? `the ${posLabel(p)} ${way}` : `the player ${way}`);
  if (inL.length) parts.push(`Beyond this season, ${list(inL.map(p => `${ref(p, o.incomingIds, 'coming in')} is signed for ${seasons(yearsAfterThis(p, st))} at ${formatK(p.contractSalary)}`))}.`);
  else if ((o.incomingIds || []).length) parts.push('Nobody coming in is signed past this season.');
  if (outL.length) parts.push(`${Cap(list(outL.map(p => `${ref(p, o.outgoingIds, 'going out')} (${formatK(p.contractSalary)} a year, ${seasons(yearsAfterThis(p, st))})`)))} ${outL.length === 1 ? 'comes' : 'come'} off our books.`);
  return parts.join(' ');
}

/**
 * The coach's look at a player coming in (pitchers to the pitching coach, hitters to the hitting coach),
 * r195 §122.72 written to follow the sentence that names the player, so the name isn't said again:
 * "Ruiz (OVR 61) would take Cahill's spot in the rotation. Moreau says this one can go deep into games…"
 */
function coachNote(f, p) {
  const pitch = ['SP', 'RP'].includes(p.pos);
  const c = f.state.userTeam?.coachingStaff?.[pitch ? 'pitchingCoach' : 'hittingCoach'];
  if (!c || c.vacant || !c.name) return '';
  const sr = p.subRatings || {}, age = f.age(p), bits = [];
  let what;
  if (pitch) {
    if (p.pos === 'SP' && (sr.stamina ?? 60) <= 45) what = 'doesn\'t go deep into games, so the bullpen would cover more innings on those days';
    else if (p.pos === 'SP' && (sr.stamina ?? 60) >= 65) what = 'can go deep into games, which saves the bullpen';
    else if (p.pos === 'SP') what = 'gives us about the usual length from a starter';
    else what = (sr.stuff ?? 0) >= (sr.control ?? 0) + 8 ? 'gets by on stuff more than control' : (sr.control ?? 0) >= (sr.stuff ?? 0) + 8 ? 'throws strikes more than misses bats' : 'has the stuff and the control in balance';
  } else {
    const d = (sr.power ?? 0) - (sr.contact ?? 0);
    what = d >= 8 ? 'is a power bat: more homers, more strikeouts' : d <= -8 ? 'is a contact hitter who puts the ball in play' : 'is a balanced hitter';
  }
  bits.push(`${c.name} says this one ${what}.`);
  const line = pitch ? armLine(f, p) : batLine(f, p);
  if (line) bits.push(`${Cap(line)}.`);
  if (age >= 32) bits.push(`At ${age}, more injury risk than a younger player.`);
  if (p._ratingGap) bits.push(`${Cap(ORIGIN_WORDS[p.origin]?.split(',')[0] || 'new to the league')}, so the ratings are an estimate.`);
  return bits.join(' ');
}

/**
 * The deal on the field today, in words (r150 the manager's; r202 §122.79 the director passes it on):
 * { lines, bottom } — each player named once; a player coming in gets the coach's look where first named.
 */
function fieldWords(f, deal) {
  const st = f.state;
  const { leaving, arriving, delta } = fieldRead(st, deal);
  const out = [];
  const coming = (q) => (deal.offer.incomingIds || []).includes(q.id);
  // r195 each player named once: a player coming in gets the coach's look right where they're first named.
  const told = new Set();
  const note = (q) => { if (!coming(q) || told.has(q.id)) return ''; told.add(q.id); const n = coachNote(f, q); return n ? ` ${n}` : ''; };
  for (const l of leaving) {
    const { p, next } = l;
    const nextWords = (where) => (next ? (coming(next) ? `${next.name} (${ovrOf(next)}), coming back in the deal, would take over ${where}.${note(next)}` : `${next.name} (${ovrOf(next)}) would take over ${where}.`) : '');
    if (l.role === 'lineup') {
      const b = batLine(f, p);
      out.push(`${p.name} (${ovrOf(p)}) plays ${SPOT_WORDS[l.slot] || l.slot} every day for us${b ? `, ${b}` : ''}. ${nextWords(`at ${SPOT_WORDS[l.slot] || l.slot}`) || `Nobody else on the roster plays ${SPOT_WORDS[l.slot] || l.slot}, so we'd need to find someone.`}`);
    } else if (l.role === 'rotation') {
      const a = armLine(f, p);
      out.push(`${p.name} (${ovrOf(p)}) is in our rotation${a ? `, with ${a}` : ''}. ${nextWords('that turn') || 'We don\'t have a starter to take the turn, so we\'d need one.'}`);
    } else if (l.role === 'closer' || l.role === 'setup') {
      out.push(`${p.name} (${ovrOf(p)}) ${l.role === 'closer' ? 'closes games for us' : 'is one of our late-inning arms'}. ${next ? `${next.name} (${ovrOf(next)}) would move up.${note(next)}` : 'The bullpen gets thinner behind it.'}`);
    }
  }
  // The depth we'd send, together.
  const spare = leaving.filter(l => ['pen', 'bench', 'hurt'].includes(l.role)).map(l => l.p);
  if (spare.length) out.unshift(`${list(spare.map(p => p.name))} ${spare.length === 1 ? 'is depth' : 'are depth'} for us${spare.length === 1 ? ` (${spare[0].pos === 'RP' || spare[0].pos === 'SP' ? 'a reliever we don\'t lean on' : 'off the bench'})` : ''}. We won't miss much on the field.`);
  for (const a of arriving) {
    const q = a.p, pos = posLabel(q);
    if (a.fills) continue;          // (named above, taking over for the player we'd send)
    if (a.role === 'lineup')   out.push(`${q.name} (${pos}, ${ovrOf(q)}) would play ${SPOT_WORDS[a.slot] || a.slot} over ${a.over.name} (${ovrOf(a.over)}).${note(q)}`);
    else if (a.role === 'rotation') out.push(`${q.name} (${ovrOf(q)}) would take ${a.over.name}'s spot in the rotation.${note(q)}`);
    else if (a.role === 'closer')   out.push(`${q.name} (${ovrOf(q)}) would close, and ${a.over.name} would move to setup.${note(q)}`);
    else if (a.role === 'setup')    out.push(`${q.name} (${ovrOf(q)}) would pitch the late innings, ahead of ${a.over.name}.${note(q)}`);
    else if (a.role === 'hurt')     out.push(`${q.name} (${pos}, ${ovrOf(q)}) is hurt right now, so nothing changes on the field until the injury heals.${note(q)}`);
    else                            out.push(`${q.name} (${pos}, ${ovrOf(q)}) would be depth for us — not a regular today.${note(q)}`);
  }
  // Anyone coming in the lines above didn't place (they still get the coach's look, named once).
  for (const q of (deal.offer.incomingIds || []).map(f.P).filter(Boolean)) {
    if (told.has(q.id)) continue;
    const n = note(q);
    if (n) out.push(`${q.name} (${posLabel(q)}, ${ovrOf(q)}) comes in too.${n}`);
  }
  const bottom = delta >= 4 ? 'On the field today, this makes us better.' : delta >= 1 ? 'On the field today, this makes us a little better.'
    : delta <= -4 ? 'On the field today, this makes us worse.' : delta <= -1 ? 'On the field today, this makes us a little worse.' : 'On the field today, it\'s about a wash.';
  return { lines: out, bottom };
}

// (r202 §122.79 no longer a Compose topic — the director's reply carries the field read. Kept for a
//  question sent before the update, still waiting to be answered.)
W.mgr_trade = (f, r, who, arg) => {
  const st = f.state;
  const deal = arg?.key ? dealByKey(st, arg.key, f.atMs) : null;
  if (!deal) return dealGone(f, arg);
  const { lines, bottom } = fieldWords(f, deal);
  const dir = st.userTeam?.coachingStaff?.scoutingDirector;
  return { body: [...lines, `${bottom} What it means past this season — value, contracts, whether there's a better deal — is ${dir && !dir.vacant && dir.name ? `${dir.name}'s` : 'the scouts\''} department.`],
           memo: { playerIds: [...(deal.offer.incomingIds || []), ...(deal.offer.outgoingIds || [])] }, topic: dealTopic(deal) };
};

/** r195 our read on a player whose ratings are an estimate, for a parenthetical: "by our read, better than the rating". */
function gapRead(f, r, p, ours) {
  if (!p?._ratingGap) return '';
  const read = readOfUntested(p, r, 4 / scoutEye(f, p));
  return read > 0 ? (ours ? 'by our read, better than the rating — they\'d be getting that' : 'by our read, better than the reports say')
    : read < 0 ? (ours ? 'by our read, not as good as the rating — good to move' : 'by our read, not as good as the reports')
    : 'the ratings are an estimate, and our read is about the same';
}

/**
 * r150 the director's read on a deal on the table; r202 §122.79 the one reply about a trade (the manager's
 * topic folded in): the field read, passed on by name; the value and a counter (or, for a deal they've
 * agreed to, make it official or walk away); our read on players whose ratings are an estimate; the payroll.
 * Each player in the deal is named once before the payroll (the deal table, on the card, shows it all).
 */
W.sc_trade = (f, r, who, arg) => {
  const st = f.state;
  const deal = arg?.key ? dealByKey(st, arg.key, f.atMs) : null;
  if (!deal) return dealGone(f, arg);
  const team = deal.team;
  const out = [];
  const P = (id) => st.players[id];

  // 1. The field, as the manager reads it.
  const mg = st.userTeam?.coachingStaff?.manager;
  const { lines, bottom } = fieldWords(f, deal);
  out.push(`${mg && !mg.vacant && mg.name ? `${poss(mg.name)} read on the field` : 'The coaches\' read on the field'}: ${[...lines, bottom].join(' ')}`);

  // 2. The value, and a counter.
  const agreed = deal.kind === 'agreed';
  const a = suggestCounter(st, deal, r, f.atMs);
  const stand = a.ourNet >= 15 ? 'As it stands, this is a good deal for us.' : a.ourNet >= 0 ? 'As it stands, it\'s fair value for us.'
    : a.ourNet >= -15 ? 'As it stands, it\'s a little short for us.' : 'As it stands, we\'d be giving up more than we get.';
  const grade = rapportGrade(rapportOf(st, deal.teamId));
  const q = st.userTeam?.coachingStaff?.scoutingDirector?.quality ?? 50;
  const readIn = new Set();       // players whose read went with the counter
  if (agreed) {
    out.push(`${stand} ${team} have said yes, so there's nothing left to negotiate: we make it official or walk away. `
      + `Walking away now would cost us with their front office (our relationship: ${grade.toLowerCase()}).`
      + (a.ourNet >= 0 ? ' I\'d make it official.' : ' I\'d walk away.'));
  } else {
    const room = a.seen >= COUNTER_MARGIN + 8 ? `My read is that ${team} have room to do more.`
      : a.seen >= COUNTER_MARGIN + 1 ? `My read is that ${team} have a little room.`
      : a.seen >= 0 ? `My read is that this is close to the most ${team} will do.` : `My read is that ${team} are already at their limit.`;
    const rel = ['Cool', 'Strained'].includes(grade) ? ` Our relationship with their front office is ${grade.toLowerCase()}, which makes them harder to move.` : '';
    out.push(`${stand} ${room}${rel}`);
    if (a.noRounds) {
      out.push('These talks are out of rounds: we can take it or leave it, but there\'s no counter left to make.');
    } else if (a.counter) {
      const c = a.change;
      const was = deal.offer.cashK || 0, now = was + (c.k || 0);
      // (a player the change brings in is named here, with what we'd be asking for; the rest were named above)
      const est = (id) => { const n = gapRead(f, r, P(id), false); if (n) readIn.add(id); return n ? `; ${n}` : ''; };
      const ask = c.kind === 'cash' ? (was >= 0 ? `ask them to add ${formatK(c.k)}` : now <= 0 ? `pay ${formatK(c.k)} less` : `ask them to send ${formatK(now)} instead of us paying ${formatK(-was)}`)
        : c.kind === 'drop' ? `keep ${P(c.id).name} out of it`
        : c.kind === 'add'  ? `ask them to include ${P(c.id).name} (${posLabel(P(c.id))}, ${f.age(P(c.id))}, ${ovrOf(P(c.id))}${wouldStart(P(c.id), st, 'user') ? ', who would play for us' : ', a prospect'}${est(c.id)})`
        : `ask for ${P(c.id).name} (${posLabel(P(c.id))}, ${ovrOf(P(c.id))}${est(c.id)}) in place of ${P(c.for).name}`;
      const sure = q >= 75 ? 'I\'m confident they\'ll take it.' : q >= 55 ? 'I think they\'ll take it.' : 'I think they\'ll take it, though I could be wrong about how far they\'ll go.';
      out.push(`My counter: ${ask}. ${sure} `
        + `If I've misread them, they'll come back with a counter of their own or turn it down — and sending this replaces their offer, so we can't go back and take it as it stands.`
        + (a.lastRound ? ' This would be the last round of talks: if they say no, the talks are over.' : ''));
    } else if (a.seen >= COUNTER_MARGIN + 1) {
      out.push(`There's a little room, but nothing worth asking for that I think they'd do. ${a.ourNet >= 0 ? 'I\'d take it as it stands.' : 'I\'d pass.'}`);
    } else {
      out.push(a.ourNet >= 0 ? 'I wouldn\'t counter. Pushing risks losing it — take it as it stands, or pass.' : 'I wouldn\'t counter, and I\'d pass on it as it stands.');
    }
  }

  // 3. Players in the deal whose ratings are an estimate: our read on them.
  const notes = [];
  for (const id of [...(deal.offer.incomingIds || []), ...(deal.offer.outgoingIds || [])]) {
    const p = P(id);
    if (!p?._ratingGap || readIn.has(id)) continue;
    const read = readOfUntested(p, r, 4 / scoutEye(f, p));
    const ours = (deal.offer.outgoingIds || []).includes(id);
    if (read > 0) notes.push(ours ? `Careful with ${p.name}: our read is better than the rating, and they'd be getting that.` : `${p.name} is better than the reports say, by our read.`);
    else if (read < 0) notes.push(ours ? `${p.name} is not as good as the rating, by our read — good to move.` : `${p.name} is not as good as the reports, by our read.`);
    else notes.push(`${p.name}'s ratings are an estimate, and our read is about the same.`);
  }
  if (notes.length) out.push(notes.join(' '));

  // 4. The payroll.
  out.push(`${a.counter && !agreed ? 'On payroll, with the counter: ' : 'On payroll: '}${payrollWords(f, (!agreed && a.counter) || deal.offer)}`);
  return {
    body: out,
    memo: { playerIds: [...new Set([...(deal.offer.incomingIds || []), ...(deal.offer.outgoingIds || []), ...(a.counter?.incomingIds || [])])], dealKey: deal.key },
    topic: dealTopic(deal),
    sheet: { teamId: deal.teamId, offer: deal.offer },   // r202 the deal as it's on the table (the card's deal table)
    trade: !agreed && a.counter ? { teamId: deal.teamId, offer: a.counter, round: deal.round, dealKey: deal.key, expiresAtMs: deal.expiresAtMs } : null,
    agreed: agreed ? { teamId: deal.teamId, dealKey: deal.key, expiresAtMs: deal.expiresAtMs } : null,
  };
};

/** r209 §122.87 an offer we're putting together (asked from the trade screen): the field, how the club will take
 *  it, the payroll — and the offer, ready to make, adjust, or leave. Written from the club as it stands now. */
W.sc_offer = (f, r, who, arg) => {
  const st = f.state;
  const team = (st.leagueTeams || []).find(t => t.id === arg?.teamId);
  const offer = arg?.offer;
  if (!team || !offer) return { body: ['That offer never made it to my desk. Put it together again and send it over.'], memo: {}, topic: 'the offer' };
  const ids = [...(offer.incomingIds || []), ...(offer.outgoingIds || [])];
  const blocked = tradeBlockers(offer, st, f.atMs, team.id);
  if (blocked) {
    return { body: [`I looked at the offer to ${team.name}, but it can't be made now: ${blocked}. Put a new one together and I'll look again.`],
             memo: { playerIds: ids }, topic: `the offer to ${team.name}` };
  }
  const deal = { offer, teamId: team.id, team: team.name, kind: 'draft' };
  const out = [];
  const mg = st.userTeam?.coachingStaff?.manager;
  const { lines, bottom } = fieldWords(f, deal);
  out.push(`${mg && !mg.vacant && mg.name ? `${poss(mg.name)} read on the field` : 'The coaches\' read on the field'}: ${[...lines, bottom].join(' ')}`);
  // How they'll take it (the scouts' read), our side's limits in it.
  out.push(scoutRead(offer, st, team.id, ourSideBlocker(st, offer, { canPick: true })).join(' '));
  out.push(`On payroll: ${payrollWords(f, offer)}`);
  out.push(`We can make the offer as it stands — ${team.name} will answer on their own clock — adjust it first, or leave it.`);   // r324 (a plural name)
  return {
    body: out,
    memo: { playerIds: ids },
    topic: `the offer to ${team.name}`,
    trade: { teamId: team.id, offer, round: null, yesLabel: 'Make the Offer', yesMsg: 'Offer sent. Their answer comes on their clock.' },
  };
};

/** What a club needs, in words: "need a third baseman (Diaz is there now, OVR 52)". */
function needWords(st, need, p) {
  const inc = need?.incumbentId ? st.players[need.incumbentId] : null;
  const now = inc ? ` (${inc.name} is there now, ${ovrOf(inc)})` : '';
  if (!need) return 'would play this one every day';
  if (need.kind === 'sp') return `need a starter${inc ? ` (${inc.name} is the weak end of the rotation, ${ovrOf(inc)})` : ''}`;
  if (need.kind === 'rp') return `need bullpen help${now}`;
  const noun = { C: 'catcher', '1B': 'first baseman', '2B': 'second baseman', '3B': 'third baseman', SS: 'shortstop', OF: 'outfielder', DH: 'bat at DH' }[need.slot] || 'regular';
  return `need ${/^[aeiou]/.test(noun) ? 'an' : 'a'} ${noun}${now}`;
}
/** What a club would give: "Ruiz (SS, 26, OVR 61) and $50K". */
function bidWords(f, o, team) {
  const keep = (q) => (o.retain?.[q.id] ? `; ${team} keep paying ${Math.round(o.retain[q.id] * 100)}% of the salary this season` : '');
  const pieces = (o.incomingIds || []).map(f.P).filter(Boolean).map(q => `${q.name} (${posLabel(q)}, ${f.age(q)}, ${ovrOf(q)}${keep(q)})`);
  const c = o.cashK || 0;
  if (c > 0) pieces.push(`${formatK(c)}`);
  let t = pieces.length ? list(pieces) : 'nothing';
  if (c < 0) t += `, with us adding ${formatK(-c)}`;
  // (salary we'd keep paying on the player we shop: the reply already named them)
  for (const [id, share] of Object.entries(o.retain || {})) if ((o.outgoingIds || []).includes(id)) t += `, and we keep paying ${Math.round(share * 100)}% of the salary this season`;
  return t;
}

W.sc_shop = (f, r, who, arg) => {
  const st = f.state;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!p || p.teamId !== 'user') return { body: [`${p?.name || 'That player'} isn't ours anymore, so there's nobody to shop.`], memo: {}, topic: 'that player' };
  const shop = shopPlayer(st, p.id, r, f.atMs);
  const out = [];
  const topic = `what we could get for ${p.name}`;
  if (!shop.called) {
    out.push(shop.interested === 0 && !f.state.leagueTeams?.length ? 'There\'s nobody to call right now.'
      : `I looked around the league, and nobody needs ${p.name} right now: no club has a hole there, and nobody would play this one over who they have.`);
    return { body: out, memo: { playerId: p.id, shopId: p.id }, topic };
  }
  // (r362 the opening names the player: here, "this player", so the name comes once — §122.72)
  out.push(`${shop.interested === 1 ? 'One club' : `${Cap(num(shop.interested))} clubs`} could use this player. I called ${shop.called === shop.interested ? (shop.called === 1 ? 'it' : `all ${num(shop.called)}`) : `the ${num(shop.called)} most likely to bite`}.`);
  if (!shop.bids.length) {
    out.push(shop.key
      ? `Nobody would come close to what this one is worth to us. On a call like this, clubs offer the players they can spare, and for a regular that isn't enough — it would take one of their own regulars, and that's a deal to build ourselves in the trade composer (Compose → Other GMs).`
      : `Nobody would come close to what this one is worth to us right now. I'd hold on, or ask again when a club's need gets worse.`);
  } else {
    for (const b of shop.bids.slice(0, 3)) {
      out.push(`${b.team} ${needWords(st, b.need, p)}. They'd give ${bidWords(f, b.offer, b.team)} — ${b.ourNet >= 10 ? 'more than fair for us' : b.ourNet >= 0 ? 'fair value for us' : 'short of full value for us'}.`);
    }
    const b = shop.best;
    out.push(b.ourNet >= 0
      ? `If we're making the move, ${poss(b.team)} offer is the one I'd take. I think they'd say yes to it as it stands; their GM answers on their own clock.`
      : `Nobody would give full value. If we want to make the move anyway, ${poss(b.team)} offer comes closest, and I think they'd say yes to it as it stands.`);
  }
  if (p._ratingGap) {
    const read = readOfUntested(p, r, 4 / scoutEye(f, p));
    if (read > 0) out.push('Careful: our read on this one is better than the rating. The clubs are paying for the rating, so whoever makes the deal gets a bargain.');
    else if (read < 0) out.push('Our read on this one is not as good as the rating, so the clubs are paying for more than they\'d get — a good time to move on.');
  }
  if (shop.best) out.push(`On payroll, with ${poss(shop.best.team)} offer: ${payrollWords(f, shop.best.offer)}`);
  return {
    body: out,
    memo: { playerId: p.id, shopId: p.id, playerIds: [p.id, ...shop.bids.slice(0, 3).flatMap(b => b.offer.incomingIds || [])] },
    topic,
    trade: shop.best ? { teamId: shop.best.teamId, offer: shop.best.offer, round: null, dealKey: null, expiresAtMs: f.atMs + 2 * MS_DAY,
                         yesLabel: 'Make the Offer', yesMsg: `Offer sent to ${shop.best.team}. Their answer comes on their clock.` } : null,
  };
};

// ─────────────────────────────────────────────────────────────
// r159 §122.31 WORK WITH ONE PLAYER (the GM picks the player, and the skill)
// ─────────────────────────────────────────────────────────────
// `arg`: { playerId, skill? }. Written as the reply comes back, from the
// player and the schedule as they are then (PlayerWork's reads).

const ROOM_WORDS = {
  lots: "There's plenty of room there.", some: "There's room to get better.",
  'a little': "It's already good, so there isn't a lot left to find.", 'very little': "It's about as good as it gets; I'd expect very little.",
};
const ODDS_WORDS = {
  good: (age) => `At ${age}, I like the odds.`, fair: () => 'I think we can move it.',
  modest: () => "I'd keep expectations modest.", slim: (age) => `At ${age}, I wouldn't expect much.`,
};
/** "after tonight's game" / "after the game on June 12". */
const afterGame = (f, g) => { const w = f.when(g.gameTime); return /^[A-Z]/.test(w) ? `after the game on ${w}` : `after ${w}'s game`; };
const gamesWord = (n) => (n === 0 ? 'no games' : plural(n, 'game'));
/** The days away, against the schedule: what starting now costs, and the cheapest start within the offer. */
function windowWords(f, name, w) {
  const out = [];
  const n = w.now.games.length;
  out.push(n === 0 ? `If we start today, ${name} doesn't miss a game.` : `If we start today, ${name} misses ${gamesWord(n)}.`);
  if (w.best) out.push(`If you give me the go-ahead ${afterGame(f, w.best.after)}, it's ${gamesWord(w.best.games.length)}.`);
  return out.join(' ');
}
const busyWords = (f, plan, who) => {
  const p = f.P(plan.playerId), left = Math.max(...plan.steps.filter(x => !x.done).map(x => x.atMs), f.atMs) - f.atMs;
  const days = Math.max(1, Math.round(left / 86_400_000));
  return `${who} working with ${p?.name || 'another player'} on ${plan.keys.join(' and ')} right now, with about ${plural(days, 'day')} to go.`;
};

/**
 * The hitting or pitching coach (or the bench coach, the glove) on working with one player on one skill.
 * r251 §122.130 asked of the Bench Coach (all the development work is theirs to set up): a skill that's the hitting
 * or pitching coach's is still that coach's work, so the reply names them ("Diaz can fold it in…") where the coach
 * answering for themself says "I".
 */
function coachWork(f, r, who, arg, { via = false } = {}) {
  const st = f.state, read = arg?.playerId ? coachRead(st, arg.playerId, arg.skill, f.atMs) : null;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!read) return { body: [`${p?.name || 'That player'} isn't with the club right now, so there's nothing to work on.`], memo: {}, topic: 'that player' };
  const { skill, value } = read, name = p.name;
  const topic = `${name}'s ${skill}`;
  const other = via && read.coach !== 'benchCoach' ? (f.u.coachingStaff?.[read.coach]?.name || (read.coach === 'hittingCoach' ? 'The hitting coach' : 'The pitching coach')) : null;
  const I = other || 'I', Im = other ? `${other} is` : "I'm", me = other || 'me', Ill = other ? `${other} will` : "I'll";
  if (p.isInjured) return { body: [`${name} is hurt. The work waits until ${name} is back.`], memo: { playerId: p.id }, topic };
  if (read.busy) {
    const mine = read.busy.playerId === p.id;
    return { body: [mine ? `${Im} already working with ${name} on ${read.busy.keys.join(' and ')}. One thing at a time.`
                         : `${busyWords(f, read.busy, Im)} ${other ? `${other} takes` : 'I take'} one player at a time, so ${other ? `${other} can` : 'I can'} start with ${name} once that's done.`],
             memo: { playerId: p.id }, topic };
  }
  if (read.already) return { body: [`${name} already has a plan on ${skill} running. Let it land first.`], memo: { playerId: p.id }, topic };
  const out = [`${name}'s ${skill} is ${value}. ${ROOM_WORDS[read.room]} ${ODDS_WORDS[read.odds](read.age)}`];
  // r207 §122.85 a designated hitter's glove only counts when the glove is in the lineup
  if (skill === 'defense' && primaryPos(p) === 'DH') out.push(`${name} is our DH, so this only pays off if ${name} plays the field.`);
  const spot = isArm(p) ? (p.pos === 'SP' ? 'between starts' : 'in the bullpen sessions') : 'before games';
  if (read.kind === 'tweaks') {
    out.push(`This doesn't need time away. ${Ill} fold it into the work we already do ${spot}: extra reps and a couple of adjustments. ${name} stays available, and it costs us nothing.`);
  } else {
    out.push(`This needs focused work: ${plural(read.days, 'day')} away from the club with ${me} at the complex, about ${formatK(read.costK)} for the extra ${skill === 'defense' ? 'field' : 'cage'} and staff time.`);
    out.push(windowWords(f, name, read.window));
    out.push(`The offer stands for ${plural(PLAYER_WORK.offerDays, 'day')}, so you can pick the day.`);
  }
  out.push('Some of this takes right away and some takes weeks, and sometimes it just doesn\'t take. I\'ll tell you how it went.');
  return {
    body: out, memo: { playerId: p.id }, topic,
    decision: {
      playerId: p.id, onYes: 'coach_work', yesLabel: read.kind === 'tweaks' ? 'Start the Work' : 'Start the Work Now', noLabel: 'Not Now',
      work: { skill, owner: read.coach, days: read.days, gain: read.gain, source: read.coach === 'hittingCoach' ? 'hc_work' : read.coach === 'benchCoach' ? 'bc_defense' : 'pc_work' },
      costK: read.costK || 0, expiresInMs: PLAYER_WORK.offerDays * 86_400_000,
      yesMsg: read.kind === 'tweaks' ? `${Ill} start with ${name} today.` : `${name} is with ${me} for the next ${plural(read.days, 'day')}.`,
      noMsg: 'Understood. Another time.',
    },
  };
}
W.hc_work = coachWork;
W.pc_work = coachWork;
W.bc_defense = (f, r, who, arg) => coachWork(f, r, who, { ...arg, skill: 'defense' });   // r207 §122.85
// r251 §122.130 the Bench Coach sets up all the development work: any player, any skill (the right coach does it)
W.bc_work = (f, r, who, arg) => coachWork(f, r, who, arg, { via: true });

/**
 * r251 §122.130 the Bench Coach on who to work with on one skill: the best three, by the odds or by what it's worth
 * to the club, each with where it stands, the odds and what it takes; a button for each (who_work).
 */
const WHO_SKILL_WORDS = { contact: 'contact', power: 'power', speed: 'speed', defense: 'defense', stuff: 'stuff', control: 'control', stamina: 'stamina' };
W.bc_who = (f, r, who, arg) => {
  const st = f.state, skill = arg?.skill, rank = arg?.rank === 'help' ? 'help' : 'likely', where = arg?.where === 'program' && skill !== 'defense' ? 'program' : 'coach';
  const read = whoRead(st, skill, rank, where, f.atMs);
  const sw = WHO_SKILL_WORDS[skill] || skill;
  const topic = skill ? `who to work with on ${sw}` : 'who to work with';
  if (!read) return { body: ['Tell me which skill and I\'ll tell you who.'], memo: {}, topic };
  const coachName = read.owner === 'program' ? null : read.owner === 'benchCoach' ? null : (f.u.coachingStaff?.[read.owner]?.name || null);
  const out = [];
  const how = rank === 'help' ? `who'd help us most if their ${sw} came along` : `who's most likely to improve their ${sw}`;
  if (!read.list.length) return { body: [`I looked at ${how}, and there's nobody I'd put on it right now: everyone's hurt, away, already working on it, or has nothing left to find.`], memo: {}, topic };
  out.push(`You asked ${how}${where === 'program' ? ' at the complex' : ''}. Here's my list, best first.`);
  const line = (x, i) => {
    const p = x.p, rd = x.read;
    const at = WHO_SKILLS.pitcher.includes(skill) ? (st.userTeam.rotation?.order || []).includes(p.id) ? 'in the rotation' : p.group === 'bp' ? 'in the bullpen' : 'on the pitcher bench'
      : (st.userTeam.lineupSlots || []).some(sl => sl.playerId === p.id) ? 'in the lineup' : 'on the bench';
    const what = where === 'program' ? `${plural(rd.days, 'day')} at the complex, ${formatK(rd.costK)}`
      : rd.kind === 'tweaks' ? 'extra reps in practice, no time away, no cost' : `${plural(rd.days, 'day')} away, ${formatK(rd.costK)}`;
    const room = { lots: 'plenty of room left', some: 'some room left', 'a little': 'a little room left', 'very little': 'very little room left' }[rd.room] || '';
    return `${i + 1}. ${p.name} (${posLabel(p)}, ${at}): ${sw} ${rd.value}, ${rd.odds} odds, ${room}. ${what[0].toUpperCase()}${what.slice(1)}.`;
  };
  out.push(read.list.map(line).join('\n'));
  if (read.busy) {
    const bp = f.P(read.busy.playerId);
    out.push(`${read.owner === 'program' ? 'The complex has' : `${coachName || 'I'} ${coachName ? 'has' : 'have'}`} ${bp?.name || 'another player'} right now, one at a time. Whoever you pick goes next, once that's done.`);
    return { body: out, memo: { skill, rank, where }, topic };
  }
  out.push('Some of it takes right away and some takes weeks, and sometimes it just doesn\'t take. Pick one and I\'ll get it started.');
  const works = {};
  for (const x of read.list) {
    const rd = x.read;
    works[x.p.id] = { skill, owner: read.owner, days: rd.days || 0, gain: rd.gain, source: where === 'program' ? 'sc_program' : `bc_who`, costK: rd.costK || 0 };
  }
  return {
    body: out, memo: { skill, rank, where }, topic,
    decision: {
      team: true, onYes: 'who_work', recommend: false, noLabel: 'Not Now', expiresInMs: PLAYER_WORK.offerDays * 86_400_000,
      choices: read.list.map(x => ({ key: x.p.id, label: `${where === 'program' ? 'Send' : 'Work with'} ${x.p.name}`,
        sub: where === 'program' || x.read.kind !== 'tweaks' ? `${plural(x.read.days, 'day')} away, ${formatK(x.read.costK)}` : 'Extra reps, no time away' })),
      card: { _whoWorks: works },
      yesMsg: 'Started. I\'ll tell you how it goes.', noMsg: 'Understood. Another time.',
    },
  };
};

/** r167 §122.35 the pitching coach on stretching one pitcher out (sim games). */
W.pc_stretch = function pitchStretch(f, r, who, arg) {
  const st = f.state, p = arg?.playerId ? st.players[arg.playerId] : null;
  const read = p ? stretchRead(st, p.id) : null;
  if (!read) return { body: [`${p?.name || 'That pitcher'} isn't someone I can stretch out right now.`], memo: {}, topic: 'that pitcher' };
  const name = p.name, topic = `${name}, stretched out`;
  if (!read.need) return { body: [read.starter ? `${name} is a starter already: stretched out and ready to go deep.` : `${name} is already stretched out. Three starts makes it official.`], memo: { playerId: p.id }, topic };
  if (read.busy) {
    const b = st.players[read.busy.playerId];
    return { body: [read.busy.playerId === p.id ? `${name} is already in the middle of the sim games.` : `I'm stretching ${b?.name || 'someone'} out right now, one at a time. ${name} is next if you want.`], memo: { playerId: p.id }, topic };
  }
  const lenNow = read.stretch === 0 ? `Right now ${name} is a one- or two-inning arm.` : `${name} is part of the way there already.`;
  const body = [
    `${lenNow} To start, ${name} needs length: ${plural(read.need, 'sim game')}, one every ${POSITION_RULES.pitch.simEveryDays} days, each a little longer than the last.`,
    `${name} can't pitch in relief the day of a sim game or the day after, so the bullpen is one arm short now and then.`,
    read.stamina >= 60 ? `The stamina is there. I like this.` : read.stamina >= 45 ? `The stamina is average: ${name} will be a five-inning starter at best.` : `Honestly, the stamina is thin. Short starts are the most I'd expect.`,
    `Once the length is there, three starts makes it official.`,
  ];
  return {
    body, memo: { playerId: p.id }, topic,
    decision: { playerId: p.id, onYes: 'sim_games', yesLabel: 'Start the Sim Games', noLabel: 'Not Now', expiresInMs: 3 * 86_400_000,
                yesMsg: `${name} throws the first sim game tomorrow.`, noMsg: 'Understood. Another time.' },
  };
};

/** r166 §122.35 the Bench Coach on teaching one hitter a position. */
const POS_NAME = { C: 'catcher', '1B': 'first', '2B': 'second', '3B': 'third', SS: 'short', OF: 'the outfield' };
const POS_AT = (x) => POS_NAME[x] || x;
W.bc_teach = function benchTeach(f, r, who, arg) {
  const st = f.state, p = arg?.playerId ? st.players[arg.playerId] : null;
  const pos = arg?.skill;
  const read = p && pos ? teachRead(st, p.id, pos) : null;
  if (!read) return { body: [`${p?.name || 'That player'} isn't one I can work with at ${pos || 'that spot'} right now.`], memo: {}, topic: 'that player' };
  const name = p.name, at = POS_AT(pos), topic = `${name} at ${pos}`;
  if (read.busy) {
    const b = st.players[read.busy.playerId];
    return { body: [read.busy.playerId === p.id ? `I'm already working with ${name} at ${read.busy.pos}. One position at a time.`
                                                 : `I'm working with ${b?.name || 'someone'} at ${read.busy.pos} right now, and I take one player at a time. I can start with ${name} once that's done.`],
             memo: { playerId: p.id }, topic };
  }
  if (read.maxed) return { body: [`${name} has had all the reps at ${at} practice can give. From here it's games: ${read.starts ? `${read.starts} of ten starts so far` : 'ten starts there makes it official'}.`], memo: { playerId: p.id }, topic };
  const hard = { easy: `${at === 'first' || at === 'the outfield' ? `Moving to ${at}` : `Sliding over to ${at}`} is the easy direction for ${name}: the hands and the arm are already there.`,
                 hard: `${at[0].toUpperCase() + at.slice(1)} is a step up for ${name}: more range, a quicker first step, a stronger arm. It takes longer and it may not all take.`,
                 C: `Catching is its own job: the crouch, the blocks, the throws to second. Most players never get comfortable back there.` }[read.difficulty];
  const odds = { good: 'I like the odds.', fair: 'The odds are fair.', modest: 'The odds are modest.', slim: 'Honestly, the odds are slim.' }[read.oddsWord];
  const out = [hard, `I'd want ${plural(read.days, 'day')} of extra reps at ${at}, folded into the work we already do before games: ${name} stays available and it costs us nothing. ${odds}`];
  out.push(read.fam > 0 ? `${name} has some reps there already, so we're not starting from nothing.` : `${name} has never played ${at}, so we're starting from scratch.`);
  out.push(`Practice makes ${name} steadier there. Games make it official: ten starts at ${pos} this season.`);
  return {
    body: out, memo: { playerId: p.id }, topic,
    decision: {
      playerId: p.id, onYes: 'teach_position', yesLabel: 'Start Teaching', noLabel: 'Not Now',
      teach: { pos, odds: read.odds }, expiresInMs: 3 * 86_400_000,
      yesMsg: `I'll start with ${name} at ${at} tomorrow.`, noMsg: 'Understood. Another time.',
    },
  };
};

/** Scouting/Dev: an off-site development program for one player. */
W.sc_program = (f, r, who, arg) => {
  const st = f.state, read = arg?.playerId ? programRead(st, arg.playerId, arg.skill, f.atMs) : null;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!read) return { body: [`${p?.name || 'That player'} isn't with the club right now.`], memo: {}, topic: 'the program' };
  const { skill, value } = read, name = p.name, topic = `a program for ${name}`;
  if (p.isInjured) return { body: [`${name} is hurt. A program can wait until ${name} is healthy.`], memo: { playerId: p.id }, topic };
  if (read.busy) return { body: [`${busyWords(f, read.busy, 'The program is')} It takes one player at a time, so ${name} would go next.`], memo: { playerId: p.id }, topic };
  if (read.already) return { body: [`${name} already has a plan on ${skill} running. Let it land first.`], memo: { playerId: p.id }, topic };
  const out = [
    `We can send ${name} to our development complex for ${plural(read.days, 'day')} of work on ${skill}, which is at ${value} now. It costs ${formatK(read.costK)}: the instructors, the facility and the travel.`,
    `${ROOM_WORDS[read.room]} ${ODDS_WORDS[read.odds](read.age)} This is the most we can do for a player in-season. It's also the most expensive, and some players come back with less than we hoped.`,
    windowWords(f, name, read.window),
  ];
  return {
    body: out, memo: { playerId: p.id }, topic,
    decision: {
      playerId: p.id, onYes: 'dev_program', yesLabel: 'Send Them Now', noLabel: 'Not Now',
      work: { skill, owner: 'program', days: read.days, gain: read.gain, source: 'sc_program' },
      costK: read.costK, expiresInMs: PLAYER_WORK.offerDays * 86_400_000,
      yesMsg: `${name} leaves for the complex today, back in ${plural(read.days, 'day')}.`, noMsg: 'Understood. The spot stays open.',
    },
  };
};

/** The manager: a day off for one hitter. */
W.mgr_rest = (f, r, who, arg) => {
  const st = f.state, read = arg?.playerId ? restRead(st, arg.playerId, f.atMs) : null;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!read) return { body: [`${p?.name || 'That player'} isn't one of our hitters right now.`], memo: {}, topic: 'a day off' };
  const name = p.name, topic = `a day off for ${name}`;
  if (read.away || p.isInjured) return { body: [`${name} is already out, so ${name} is resting either way.`], memo: { playerId: p.id }, topic };
  if (!read.inLineup) return { body: [`${name} isn't in the lineup right now, so ${name} is getting the rest already.`], memo: { playerId: p.id }, topic };
  const n = read.straight, starts = n ? `${plural(n, 'straight start')}` : 'no recent starts';
  const out = [read.tired
    ? `${name} needs it: ${starts}, and the bat has slowed down. A day off clears it.`
    : read.level === 'tiring'
      ? `${name} is starting to wear down: ${starts}. A day off soon keeps it from getting to the bat.`
      : `${name} is holding up fine: ${starts}. A day off now won't hurt, though.`];
  if (read.next) out.push(`If you want it, ${name} sits ${f.onWhen(read.next.gameTime)} and the bench covers.`);
  return {
    body: out, memo: { playerId: p.id }, topic,
    decision: { playerId: p.id, onYes: 'day_off', yesLabel: `Give ${name} the Day Off`, noLabel: `Keep ${name} In`, expiresInMs: 86_400_000,
                yesMsg: `${name} sits the next game and comes back fresh.`, noMsg: `${name} stays in the lineup.` },
  };
};

/** The team physician on one player. */
W.doc_health = (f, r, who, arg) => {
  const st = f.state, read = arg?.playerId ? healthRead(st, arg.playerId, f.atMs) : null;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!read) return { body: [`${p?.name || 'That player'} isn't one of ours anymore.`], memo: {}, topic: 'that player' };
  const name = p.name, out = [];
  // r305 §122.198 on the IL: where the rehab stands, and when (this reply stands in for the midway report)
  if (read.now && read.now.status === 'il' && Number.isFinite(read.now.eligibleAt)) {
    if (rehabFits(p)) out.push(`${name} is on the injured list with ${String(read.now.label || 'an injury').toLowerCase()}.`, rehabReport(p, f.atMs, f.onWhen, r).join(' '));
    else if (read.now.severity === 'season') out.push(`${name} is out for the rest of the season: ${String(read.now.label || 'an injury').toLowerCase()}.`);
    else out.push(`${name} is on the injured list with ${String(read.now.label || 'an injury').toLowerCase()}, eligible ${f.onWhen(read.now.eligibleAt)}.`);
  } else if (read.now) {
    const back = read.now.returnAt ? ` I expect ${name} back ${f.onWhen(read.now.returnAt)}.` : read.now.status === 'evaluating' ? ' We\'re still evaluating it.' : '';
    out.push(`${name} is hurt: ${String(read.now.label || 'an injury').toLowerCase()}.${back}`);
  } else if (read.playingHurt) {
    out.push(`${name} is playing through something. It's costing a little ${read.playingHurt.subRating} for the next ${plural(read.playingHurt.gamesLeft, 'game')}.`);
  } else out.push(`${name} is healthy. Nothing is bothering ${name} right now.`);
  if (read.log.length) {
    const last = read.log[read.log.length - 1];
    out.push(`On file: ${plural(read.log.length, 'injury', 'injuries')} with us, the last a ${last.severity} ${String(last.label).toLowerCase()} ${f.onWhen(last.atMs)}.${read.recent.length >= 2 ? ' That many in a short span tells me to keep the workload in check.' : ''}`);
  } else out.push(`There's nothing in ${name}'s file with us.`);
  const onIL = read.now?.status === 'il';   // (r305 no workload talk for a player on the injured list)
  if (onIL) { /* nothing */ } else if (read.wear?.pitcher) {
    out.push(read.wear.tired ? `The arm is ${read.wear.worn ? 'worn down' : 'tired'}: the workload has piled up. Tired arms are the ones that get hurt. Rest would help.`
             : read.wear.level === 'tiring' ? 'The workload on the arm is building. A little extra rest soon would be smart.'
             : 'The arm is holding up fine.');
  } else if (read.wear) {
    const n = read.wear.straight, starts = n ? plural(n, 'straight start') : 'no recent starts';
    out.push(read.wear.tired ? `${name} is ${read.wear.worn ? 'worn down' : 'tired'}: ${starts}. That's when hitters get hurt. A day off would help.`
             : read.wear.level === 'tiring' ? `The workload is starting to show: ${starts}. A day off soon would be smart.`
             : `The workload is fine: ${starts}.`);
  }
  if (read.age >= 35) out.push(`At ${read.age}, the body takes longer to bounce back, and injuries come a little more often.`);
  else if (read.age >= 32) out.push(`At ${read.age}, the risk starts to creep up, but nothing unusual yet.`);
  if (read.away?.reason === 'training') out.push(`${name} is away for development work right now.`);
  return { body: out, memo: { playerId: p.id }, topic: `${name}'s health` };
};

/**
 * r223 §122.102 Is a veteran on another club (or a free agent) retiring after the season? The scouts ask around and
 * answer — right most of the time (the director), the same answer all season. The wording never tells which.
 */
W.sc_retire = (f, r, who, arg) => {
  const st = f.state;
  const p = arg?.playerId ? st.players[arg.playerId] : null;
  if (!p) return { body: ['I couldn\'t find who you meant.'], memo: {}, topic: 'that player' };
  const n = p.name, topic = `${n}'s plans`;
  if (p.group === 'retired') return { body: [`${n} has already retired.`], memo: { playerId: p.id }, topic };
  if (p.teamId === 'user') return { body: [`${n} is ours now, so that's a question for the manager.`], memo: { playerId: p.id }, topic };
  const club = (st.leagueTeams || []).find(t => t.id === p.teamId);
  const around = club ? `around the ${club.name}` : `who know ${n}`;
  const says = Retirement.scoutSays(st, p);
  const pick = (xs) => xs[Math.floor(r() * xs.length)];
  const out = [];
  if (says.retiring) {
    out.push(pick([
      `Their agent says ${n} has told the family this is the last season.`,
      `I'm hearing ${n} is done after this year. Two people ${around} told me the same thing.`,
      `${n} hasn't said it publicly, but one of our area scouts talked to a coach who knows ${n} well: this is the last one.`,
      `From what I can gather, ${n} plans to retire after the season.`,
    ]));
    const left = Math.max(0, (p.contractExpiry ?? (st.seasonNum || 1) + 1) - (st.seasonNum || 1) - 1);
    if (left) out.push(`That would mean walking away from ${left === 1 ? 'the last year' : `the last ${num(left)} years`} of the deal.`);
  } else {
    out.push(pick([
      `Their agent says ${n} wants to play next year and is already planning the winter workouts.`,
      club ? `I'm hearing ${n} has no plans to retire. People around the ${club.name} expect ${n} back.` : `I'm hearing ${n} has no plans to retire and wants a job for next season.`,
      `${n} told a reporter they feel as good as they have in years. Nobody I talked to thinks ${n} is done.`,
      `From what I can gather, ${n} plans to keep playing.`,
    ]));
  }
  if (r() < 0.35) out.push(pick(['Players change their minds, and agents say what helps their clients.', 'I\'d put some weight on it, not all of it.', 'That\'s the best read I can get without asking the player.']));
  return { body: out, memo: { playerId: p.id, says: says.retiring }, topic };
};

/** r212 §122.90 we welcomed a new GM first: the GM writes back, warmly — the line's open. */
W.gm_welcome = (f, r, who, arg) => {
  const st = f.state;
  const t = (st.leagueTeams || []).find(x => x.id === arg?.key);
  if (!t) return { body: ['Thanks for the note.'], memo: {}, topic: 'your note' };
  const gm = t.gm?.name || arg.gm || 'the GM';
  const lines = [
    [`Your note was the first one I got from another club, and I won't forget it.`, `I've been calling around all week, and yours is the first note that came to me. That means something.`, `I hadn't gotten to your name on my list yet, and here you are first. Thank you.`],
    [`I'm still learning where everything is in this building, but my door is open to you.`, `I'm still working out what the ${t.name} need, and I'd like you to be one of the first GMs I talk it over with.`, `When we do get to talking business, I'd like it to be straight with each other from the start.`],
  ].map(xs => xs[Math.floor(r() * xs.length)]);
  return { body: lines, memo: {}, topic: 'your note',
           who: { name: gm, role: `${t.name} GM`, rel: 70, sender: `${gm}, ${t.name} GM`, noOpen: true } };
};

/** Topics with a writer. */
export const COMPOSE_TOPICS = Object.freeze(Object.keys(W));

export function writeComposeReply(state, { topicId, channelId, atMs, subject = null, arg = null }) {
  const f = composeFacts(state, atMs);
  SPRING = f.season === 'spring';
  const who = _who(state, channelId);
  const r = _rng(`${topicId}|${atMs}|${state.weatherSeed || ''}`);
  const write = W[topicId];
  if (!write) return null;
  let res;
  try { res = write(f, r, who, arg); }
  catch (err) { console.warn('ComposeReplies:', topicId, err?.message); return null; }
  const paras = (res.body || []).filter(Boolean);
  if (!paras.length) return null;
  const by = res.who || who;   // r212 §122.90 someone outside the club answering (another club's GM)
  // r238 §122.117 the scouting director's first word to this GM (the GM wrote first): who they are, before the answer.
  // (Their first-day introduction isn't sent once the GM has asked them for the free agents.)
  // (r366 §122.267 only if the GM hasn't heard from scouting at all: a trade read, a tip, the first-day note)
  const first = channelId === 'scouting' && !res.who && who.name && !metBefore(state, 'scouting', atMs);
  const open = by.noOpen ? null : first ? `I run our scouting, and I'm looking forward to working with you. Here's what you asked for.`
    : _open(by.rel, r, res.topic || TOPIC_LABELS[topicId] || 'that');
  const body = [open, ...paras, _sign(by)].filter(Boolean).join('\n\n');
  return { sender: by.sender, subject: subject || `Re: ${Cap(TOPIC_LABELS[topicId] || 'your message')}`, body,
           preview: paras[0].split('\n')[0], memo: res.memo || {}, decision: res.decision || null, trade: res.trade || null,
           faReport: res.faReport || null,   // r204 §122.82 the free agents the report offers
           sheet: res.sheet || null, agreed: res.agreed || null,   // r202 §122.79 the deal table; a deal they've agreed to
           named: namedPlayers(state, paras.join('\n'), [...(res.memo?.playerIds || []), res.memo?.playerId, res.decision?.playerId]) };
}

/**
 * r146 the players a reply names: the ones its report is about, and any other
 * player whose name appears in it and is nobody else's (a name two players
 * share, or a staff member's, stays unlinked). The app links each to the
 * player's card; the harness checks each is really in the league.
 */
/**
 * Surnames that are also words the app's text uses capitalized ("Hall of Fame", "Park District",
 * "Banks"): linked only when the message is about that player, never from the text alone.
 */
export const NAME_SCAN_SKIP = Object.freeze(new Set(['Hall', 'Park', 'Banks', 'Booker', 'Brown', 'Porter', 'Turner', 'Walker', 'Carter']));

/**
 * r386 §122.287 the names in the league that are people, not players: everyone in the league's record (staff, past
 * and present, each club's manager and GM, the owner), the market's managers, our offices, the GM, and the names in
 * the clubs' invented past. A player is known by a last name alone, so a player's name inside one of these ("Skip
 * Tanaka", the manager who left us) is that person, never the player (the user's report, Dec 14: the rivals' word named
 * our old manager, and the last name opened a pitcher's card).
 */
export function otherPeopleNames(state) {
  return [...new Set([...Object.values(state?.userTeam?.coachingStaff || {}).map(x => x?.name), ...peopleNames(state), ...Managers.managerNames(state),
    ...Object.values(state?.userTeam?.supportStaff || {}).map(x => x?.name), state?.userTeam?.ownerName, state?.userTeam?.gmName, state?.gmName,
    ...PAST.oldNames].filter(n => typeof n === 'string' && n.trim()))];
}

/**
 * The text with every other person's full name blanked out (same length), so no player's name is found inside one. (A
 * one-word name, most staff's, is never a player's link by the exact match in namedPlayers; blanking it would hide a
 * player of that name everywhere.)
 */
export function withoutOtherPeople(state, text, names = otherPeopleNames(state)) {
  let out = String(text || '');
  for (const n of names) if (n.includes(' ') && out.includes(n)) out = out.split(n).join(' '.repeat(n.length));
  return out;
}

export function namedPlayers(state, text, known = []) {
  const out = new Set(known.filter(id => id && state.players?.[id]));
  const others = otherPeopleNames(state);
  const staff = new Set(others);
  text = withoutOtherPeople(state, text, others);
  const byName = new Map();
  for (const p of Object.values(state.players || {})) {
    if (!p?.name || staff.has(p.name) || NAME_SCAN_SKIP.has(p.name)) continue;
    byName.set(p.name, byName.has(p.name) ? null : p.id);
  }
  for (const id of out) byName.delete(state.players[id].name);
  for (const [name, id] of byName) {
    if (!id || !text.includes(name)) continue;
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(?<![\\w'-])${esc}(?![\\w-])`).test(text)) out.add(id);
  }
  return [...out];
}
