/**
 * tools/harness/check-city.mjs
 * DEV/TEST ONLY — r299 §122.187 The city (the design: §122.186).
 *
 *   - The cast: the mayor's office, the council, the Chamber, the police, transit, the visitors bureau, the schools,
 *     each named, each with a person; the people change (an election every four seasons for the mayor and the
 *     councilmember, a retirement now and then for the rest), the same every time.
 *   - A new face: the record from before counts less (MEMORY.newFace).
 *   - The messages: right in parts, in the voice rules, gender-neutral, each naming an office in the cast.
 *   - The situations: the mayor's first pitch (the second homestand's first game, r303), the summer celebration, a weekend crowd for the police, a night
 *     game for transit, a long homestand for the visitors bureau; in the winter, by the month.
 *   - The pace: Normal one about every six days (20 a season), Hardcore twice that; the winter's about ten days apart.
 *   - The lasting effects: transit warm, night crowds up (day games not); sour, down; the police cool, overtime at
 *     each home game, posted.
 *   - Played: the city's messages arrive, from the person in office, every fact filled, none reading alike; in
 *     Important only, the staff's.
 *
 *   node tools/harness/check-city.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { castOf, personOf, partyTags, standingOf } from '../../engine/Memory.js';
import { CITY_PEOPLE, MEMORY } from '../../data/parties.js';
import { CITY_POOL } from '../../data/cards-city.js';
import { cityCandidate, cityWinterCandidate, cityTerms, cityPace } from '../../engine/City.js';
import { partsProblems, wordRuns, alike, READ_ALIKE } from '../../engine/MessageParts.js';
import { voiceProblems } from './voice-rules.mjs';
import { noteOf } from '../../engine/MessageHistory.js';
import { tierOf } from '../../engine/MessageTiers.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { CITY } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';
import { ballDate } from '../../engine/BallDate.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(299);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const now = () => clock.get();

// ── The cast and its people ──
const OFFICES = ['city', 'council', 'chamber', 'police', 'transit', 'visitors', 'schools'];
const cast = castOf(S());
check(`the city's cast: ${OFFICES.map(o => cast[o]?.name).join(', ')}`, OFFICES.every(o => cast[o]?.name && cast[o].kind === 'city'));
const people = OFFICES.map(o => personOf(S(), o, 1));
check(`…each with a person (${people.map(p => p.name).join(', ')})`, people.every(p => p && p.name.startsWith(CITY_PEOPLE[OFFICES[people.indexOf(p)]].title) && p.since === 1));
let elections = true, retire = 0, same = true;
for (let y = 1; y <= 24; y++) for (const o of OFFICES) {
  const a = personOf(S(), o, y), b = personOf(S(), o, y - 1 || 1);
  if (JSON.stringify(personOf(S(), o, y)) !== JSON.stringify(a)) same = false;
  if (y > 1 && a.term !== b.term) {
    if (CITY_PEOPLE[o].term === 'election' && (y - 1 - (CITY_PEOPLE[o].offset || 0)) % 4 !== 0) elections = false;
    if (CITY_PEOPLE[o].term === 'retire') retire++;
  }
}
const mayors = new Set(Array.from({ length: 24 }, (_, i) => personOf(S(), 'city', i + 1).name)).size;
check(`the people change: the mayor and the councilmember only at an election (${mayors} mayors over 24 seasons); the rest retire now and then (${retire} over 24 seasons, 5 offices)`, elections && mayors >= 2 && retire >= 6 && retire <= 36);
check('…the same every time', same);

// ── A new face ──
const y = Array.from({ length: 24 }, (_, i) => i + 1).find(s => personOf(S(), 'police', s).since === s && s > 1);
const mk = (season, daysAgo) => noteOf({ instanceId: `n${season}${daysAgo}`, cardId: 'test', resolved: true, choice: 'yes', arrivedAtMs: now() - daysAgo * DAY, _season: season,
  ...partyTags({ _raw: { party: 'police', partyAsk: 'request' } }), _partySeason: season });
SM.mutate(s => { s.seasonNum = y; s.messageHistory = [...(s.messageHistory || []), mk(y - 1, 10), mk(y - 1, 10)]; });
const before = standingOf(S(), 'police', now()).score;
SM.mutate(s => { s.messageHistory = s.messageHistory.map(n => (n.cardId === 'test' ? { ...n, _partySeason: y } : n)); });
const after = standingOf(S(), 'police', now()).score;
check(`a new face (season ${y}): the record from before counts ${MEMORY.newFace} as much (${before} vs ${after})`, Math.abs(before - after * MEMORY.newFace) < 0.02);
SM.mutate(s => { s.seasonNum = 1; s.messageHistory = (s.messageHistory || []).filter(n => n.cardId !== 'test'); });

// ── The messages ──
const probs = CITY_POOL.flatMap(d => partsProblems(d));
check(`every city message right in parts (${CITY_POOL.length})`, probs.length === 0, probs.slice(0, 4).join('; '));
const GENDERED = /\b(he|him|his|himself|she|her|hers|herself|guy|guys|man|men|boys)\b/i;
const texts = CITY_POOL.flatMap(d => [...Object.values(d.parts).flat(), ...['subject', 'preview', 'yesLabel', 'noLabel', 'yesMsg', 'noMsg'].flatMap(f => [].concat(d[f] || [])), ...Object.values(d.partyMoment || {})]).map(v => (typeof v === 'string' ? v : v.text));
check('…gender-neutral', !texts.some(t => GENDERED.test(t)), texts.filter(t => GENDERED.test(t)).slice(0, 3).join(' | '));
const voice = [];
for (const d of CITY_POOL) for (const [name, list] of Object.entries(d.parts)) for (const v of list) {
  const t = typeof v === 'string' ? v : v.text;
  const body = d.body.replace(/\{@(\w+)\}/g, (_, n) => (n === name ? t : (typeof d.parts[n][0] === 'string' ? d.parts[n][0] : d.parts[n][0].text)));
  for (const [rule, f] of voiceProblems({ ...d, body, yesMsg: d.yesMsg[0], noMsg: d.noMsg[0], preview: d.preview[0], yesLabel: d.yesLabel[0], noLabel: d.noLabel[0], subject: d.subject[0] }, () => null)) voice.push(`${d.id} ${rule} ${f}`);
}
check('…in the voice rules', voice.length === 0, voice.slice(0, 4).join('; '));
check('…each naming an office in the cast, weighed, optional', CITY_POOL.every(d => cast[d.party]?.kind === 'city' && ['offer', 'request'].includes(d.partyAsk) && tierOf({ ...d, cardId: d.id, _budgetCost: 40 }) === 'optional'));
check('…the mayor\'s office writes as the office; the others\' person for theirs', CITY_POOL.every(d => d.sender === (d.party === 'city' ? '{party_name_cap}' : '{person}')));

// ── The situations ──
const sched = S().schedule;
const log0 = { done: {}, n: {} };
const at = (g) => g.gameTime - 20 * HOUR;
const reg = sched.filter(g => !g.isSpring && !g.isPlayoff);
const opener = reg.find(g => g.isHome);
SM.mutate(s => { s.phase = 'REGULAR_SEASON'; });
// r303 §122.195 the mayor's first pitch is the second homestand's first game, never Opening Day (the user's choice)
const stands = reg.filter((g, k) => g.isHome && !(k > 0 && reg[k - 1].isHome));
const c0 = cityCandidate(S(), { nextGame: opener }, at(opener), log0);
check(`the home opener: not the mayor's (${c0?.id})`, c0?.id !== 'city_first_pitch');
const c1 = cityCandidate(S(), { nextGame: stands[1] }, at(stands[1]), log0);
check(`the second homestand's first game: the mayor's first pitch (${c1?.id})`, c1?.id === 'city_first_pitch' && c1.party === 'city' && c1.facts.values.person.startsWith('Mayor'));
const near4th = (g) => { const b = ballDate(S(), g.gameTime); return (b.getMonth() === 6 && b.getDate() <= 6) || (b.getMonth() === 5 && b.getDate() >= 28); };
const july = reg.find(g => g.isHome && near4th(g));   // (r300 the baseball calendar's Fourth: June 28 to July 6)
const c2 = july && cityCandidate(S(), { nextGame: july }, at(july), log0);
check(`…the summer celebration around the Fourth, on the baseball calendar (${july ? july.date : 'no home game'}: ${c2?.id})`, !!july && c2?.id === 'city_celebration', 'no home game from June 28 to July 6 this season');
const sits = new Set();
for (const g of reg.slice(5, 120)) { for (let k = 0; k < 6; k++) { const c = cityCandidate(S(), { nextGame: g }, at(g) + k, { done: { 'city:pitch:1': 0, 'city:celebrate:1': 0 }, n: {} }); if (c) sits.add(c.id); } }
check(`…over the season, the rest: ${[...sits].join(', ')}`, ['city_police_crowd', 'city_late_trains', 'city_council_seats', 'city_chamber_lunch'].every(x => sits.has(x)) && sits.size >= 6);
const night = reg.find(g => g.isHome && new Date(g.gameTime).getHours() >= 18), dayG = reg.find(g => g.isHome && new Date(g.gameTime).getHours() < 17);
let trainsDay = false;
for (let k = 0; k < 30 && dayG; k++) if (cityCandidate(S(), { nextGame: dayG }, at(dayG) + k, { done: { 'city:pitch:1': 0, 'city:celebrate:1': 0 }, n: {} })?.id === 'city_late_trains') trainsDay = true;
check('…transit\'s late trains only before a night game', !trainsDay);
// r300 the winter is a short span of real days with no baseball date: each of its asks once a winter
const winterIds = new Set();
SM.mutate(s => { s.phase = 'OFFSEASON'; });
const wlog = { done: {}, n: {} };
let wt = new Date(2401, 0, 1, 13).getTime();
for (let i = 0; i < 30; i++, wt += 11 * DAY) {
  const c = cityWinterCandidate(S(), wt, wlog);
  if (!c) continue;
  winterIds.add(c.id);
  for (const k of [c.key, ...c.also]) wlog.done[k] = wt;
}
check(`the winter's asks, each once a winter (${[...winterIds].join(', ')})`, winterIds.size === 6);

// ── The pace ──
const pn = cityPace(S());
SM.mutate(s => { s.settings.messageMode = 'hardcore'; });
const ph = cityPace(S());
SM.mutate(s => { s.settings.messageMode = 'normal'; s.phase = 'REGULAR_SEASON'; });
check(`the pace: Normal one every ${pn.gapDays} days at most, ${pn.budget.season} a season; Hardcore every ${ph.gapDays}, ${ph.budget.season}`, pn.gapDays === 6 && pn.budget.season === 20 && ph.gapDays === 3 && ph.budget.season === 40 && ph.winterGapDays === pn.winterGapDays / 2);
const g9 = reg[30];
check('…not again within the gap', !cityCandidate(S(), { nextGame: g9 }, at(g9), { done: { city: at(g9) - 3 * DAY }, n: {} }) && !cityWinterCandidate(S(), new Date(2401, 11, 10, 13).getTime(), { done: { cityWinter: new Date(2401, 11, 5).getTime() }, n: {} }));

// ── The lasting effects ──
const setStanding = (party, choice, n) => SM.mutate(s => { s.messageHistory = [...(s.messageHistory || []).filter(x => !(x.cardId === 'test' && x._party === party)),
  ...Array.from({ length: n }, (_, i) => noteOf({ instanceId: `${party}${i}`, cardId: 'test', resolved: true, choice, arrivedAtMs: now() - (i + 1) * DAY, _season: 1, ...partyTags({ _raw: { party, partyAsk: 'request' } }), _partySeason: 1 }))]; });
const crowd = (g) => Finance.crowdFor(S(), 'user', { atMs: g.gameTime, expected: true }).attendance;
const n0 = crowd(night), dd0 = crowd(dayG);
setStanding('transit', 'yes', 3);
const n1 = crowd(night), dd1 = crowd(dayG);
setStanding('transit', 'no', 3);
const n2 = crowd(night);
const capy = S().userTeam.finances.market.capacity;
check(`transit warm: night crowds up ${Math.round((n1 - n0) / capy * 100)}% (day games not: ${dd0} → ${dd1}); sour: down ${Math.round((n0 - n2) / capy * 100)}%`, n1 > n0 && dd1 === dd0 && n2 < n0 && cityTerms(S(), now()).nightFill === CITY.nightFill.sour);
setStanding('transit', 'yes', 0);
setStanding('police', 'no', 1);
check(`the police cool: overtime $${cityTerms(S(), now()).policeK}K at each home game; sour $${(setStanding('police', 'no', 3), cityTerms(S(), now()).policeK)}K; warm none`, cityTerms(S(), now()).policeK === CITY.policeK.sour && (setStanding('police', 'yes', 3), cityTerms(S(), now()).policeK === 0));
setStanding('police', 'no', 3);

// ── Played ──
const answered = new Set();
const gm = () => { for (const c of CE.getInbox()) { if (answered.has(c.instanceId)) continue; answered.add(c.instanceId); try { CE.resolve(c.instanceId, Math.random() < 0.5 ? 'yes' : 'no', c.choices?.length ? { pick: c.choices[0].key } : {}); } catch { /* */ } } };
SM.mutate(s => { s.phase = sched[0].isSpring ? 'SPRING_TRAINING' : 'REGULAR_SEASON'; });
await liveUntil(reg[59].gameTime + 6 * HOUR, { onStep: gm });
const msgs = [...S().inbox, ...(S().messageHistory || [])];
const cityMsgs = msgs.filter(c => /^city_/.test(c.cardId || ''));
const whole = cityMsgs.filter(c => !c._note);
check(`played: the city's messages arrive (${cityMsgs.length} in 60 games: ${[...new Set(cityMsgs.map(c => c.cardId))].join(', ')})`, cityMsgs.length >= 6);
check('…from the person in office, every fact filled, its party stamped', whole.every(c => c._party && !/\{[a-z_]+\}/.test(`${c.sender} ${c.subject} ${c.body}`) && (c._party === 'city' || / [A-Z][a-z]+$/.test(c.sender))));
let worst = 0;
for (const id of new Set(whole.map(c => c.cardId))) { const runs = whole.filter(c => c.cardId === id).map(c => wordRuns(`${c.subject} ${c.body}`)); for (let i = 0; i < runs.length; i++) for (let j = 0; j < i; j++) worst = Math.max(worst, alike(runs[i], runs[j])); }
check(`…none reading alike (the most alike ${Math.round(worst * 100)}%)`, worst < READ_ALIKE);
const ledger = S().userTeam.finances.ledger || [];
const ot = ledger.filter(e => e.label === 'Police overtime');
check(`…the police cool all along: overtime posted at home games (${ot.length}, $${-ot.reduce((a, e) => a + e.k, 0)}K)`, ot.length >= 5 && ot.every(e => e.k === -CITY.policeK.sour || e.k === -CITY.policeK.cool));
SM.mutate(s => { s.settings.messageMode = 'important'; });
const seen = new Set(msgs.map(c => c.instanceId));
await liveUntil(reg[99].gameTime + 6 * HOUR, { onStep: gm });
const imp = [...S().inbox, ...(S().messageHistory || [])].filter(c => !seen.has(c.instanceId) && /^city_/.test(c.cardId || ''));
check(`Important only: the city's messages the staff's (${imp.length})`, imp.length > 0 && imp.every(c => c._staffHandle));

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
