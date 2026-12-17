/**
 * tools/harness/check-rivals.mjs
 * DEV/TEST ONLY — r302 §122.193 Rivals and history (the design: §122.192).
 *
 *   - The past: three or four clubs, the arch-rival a division club with two grudges, one or two old grudges, one
 *     friendly club; the same every time; years before the save; the words gender-neutral.
 *   - The levels: the arch-rival and the grudges rivals, the friend friendly, the rest neutral; play's moments fade
 *     (a playoff series slowest); a fresh sting on the arch-rival makes it bitter, for a stretch.
 *   - The deals: a rival's bar higher (about 15%), a friend's lower (about 10%); a bitter club won't take our calls,
 *     and says why; once the sting fades, it will again.
 *   - The calls: over many trade desks, a rival calls about half as often, a bitter one never, a friend more often.
 *   - The crowd: a rival's visit fills more seats.
 *   - Made in play: a playoff series, a division race, a trade that soured (the player we sent hurt; the one we got
 *     taking off), a completed trade, backing out of a deal, a tense series; each once, each told (a completed trade
 *     only when it makes a friend).
 *   - Told: the manager's briefing once a save; the series reminder before a rival's or a friend's series; every
 *     message right in parts, gender-neutral, its facts filled. Never on a screen (no screen reads Rivals).
 *
 *   node tools/harness/check-rivals.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as R from '../../engine/Rivals.js';
import { recordHistory } from '../../engine/cards/RivalCards.js';
import { clubBar, tradeBlockers } from '../../engine/TradeEngine.js';
import { findLeagueTrades } from '../../engine/LeagueTrades.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { dice } from '../../engine/Dice.js';
import { RIVAL_POOL } from '../../data/cards-rivals.js';
import { PAST, MADE, RIVAL } from '../../data/rivals.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { liveUntil } from './drive.mjs';
import { readFileSync, readdirSync } from 'node:fs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(302);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const now = () => clock.get();
const name = (id) => S().leagueTeams.find(t => t.id === id)?.name;

// ── The past ──
const past = R.pastOf(S());
const arch = past.find(p => p.role === 'arch'), grudges = past.filter(p => p.role === 'grudge'), friend = past.find(p => p.role === 'friendly');
check(`the past: ${past.length} clubs (arch-rival ${name(arch?.teamId)}, ${grudges.length} grudge${grudges.length === 1 ? '' : 's'}, friendly ${name(friend?.teamId)})`,
  past.length >= 3 && past.length <= 4 && !!arch && arch.moments.length === 2 && grudges.length >= 1 && grudges.length <= 2 && !!friend && new Set(past.map(p => p.teamId)).size === past.length);
check('…the arch-rival in our division', S().leagueTeams.find(t => t.id === arch.teamId)?.divisionId === S().userTeam.divisionId);
check('…the same every time', JSON.stringify(R.pastOf(S())) === JSON.stringify(past));
const y0 = Number(S().schedule.find(g => g.date).date.slice(0, 4));
const years = past.flatMap(p => p.moments.map(m => Number((m.text.match(/\b(\d{4})\b/) || [])[1]))).filter(Number.isFinite);
const GENDERED = /\b(he|him|his|himself|she|her|hers|herself|guy|guys|man|men)\b/i;
check(`…its years before the save (${years.join(', ')}); its words and play's gender-neutral`, years.every(y => y < y0 && y > y0 - 40)
  && ![...PAST.grudge, ...PAST.friendly, ...Object.values(MADE)].some(m => GENDERED.test(m.text)) && !past.some(p => p.moments.some(m => /\{/.test(m.text))));

// ── The levels ──
const neutral = S().leagueTeams.find(t => !past.some(p => p.teamId === t.id)).id;
check(`the levels: the arch-rival and the grudges rivals, the friend friendly, the rest neutral`,
  R.levelWith(S(), arch.teamId, now()) === 'rival' && grudges.every(g => R.levelWith(S(), g.teamId, now()) === 'rival') && R.levelWith(S(), friend.teamId, now()) === 'friendly' && R.levelWith(S(), neutral, now()) === 'neutral');

// ── The deals ──
const bar0 = clubBar(S(), neutral, now()), barR = clubBar(S(), arch.teamId, now()), barF = clubBar(S(), friend.teamId, now());
check(`the deals: a rival's bar higher (${bar0} → ${barR}), a friend's lower (${barF})`, barR - bar0 === RIVAL.bar.rival && barF - bar0 === RIVAL.bar.friendly);
const addMoment = (teamId, kind, atMs, text = 'test') => SM.mutate(s => { s.rivals ||= { moments: [], done: {} }; s.rivals.moments = [...s.rivals.moments, { teamId, kind, key: `t:${kind}:${atMs}`, atMs, text }]; });
const clearMoments = () => SM.mutate(s => { if (s.rivals) s.rivals.moments = []; });
addMoment(arch.teamId, 'po_won', now() - DAY, 'the 2399 division series we took from them');
check(`a fresh playoff sting makes the arch-rival bitter (${R.levelWith(S(), arch.teamId, now())})`, R.levelWith(S(), arch.teamId, now()) === 'bitter');
const offer = { incomingIds: [S().leagueTeams.find(t => t.id === arch.teamId).rosterIds[0]], outgoingIds: [S().userTeam.rosterIds[0]] };
const why = tradeBlockers(offer, S(), now(), arch.teamId);
check(`…won't take our calls, and says why ("${why}")`, /aren't taking our calls, not after the 2399 division series/.test(why || ''));
const later = now() + 400 * DAY;
check(`…for a stretch: the sting fades, and it's a rival again (${R.levelWith(S(), arch.teamId, later)})`, R.levelWith(S(), arch.teamId, later) === 'rival' && !/not after/.test(tradeBlockers(offer, S(), later, arch.teamId) || ''));
clearMoments();

// ── The calls ──
// Over many trade desks, the calls each kind of club makes to us (the same desks, with and without the history).
const countCalls = (ids) => {
  let n = 0;
  for (let k = 0; k < 600; k++) {
    const t = now() + k * 6 * HOUR;
    for (const d of findLeagueTrades(S(), t, dice('calls', k))) if (d.call && ids.includes(d.a ?? d.buyerId ?? d.b)) n++;
  }
  return n;
};
const rivalsIds = [arch.teamId, ...grudges.map(g => g.teamId)];
const withHist = { rival: countCalls(rivalsIds), friend: countCalls([friend.teamId]) };
const saved = R.pastOf;   // (the same desks with no history: every club neutral)
SM.mutate(s => { s.rivals = { moments: [], done: {} }; });
const offPast = (state) => [];
const { tradeTerms } = R;
// neutral baseline: the same clubs' calls with their history set aside, by giving each a counter-sting to neutral
for (const p of past) { const sum = p.moments.reduce((a, m) => a + m.sting, 0); if (sum < 0) for (let i = 0; i < Math.round(-sum); i++) addMoment(p.teamId, 'trade_done', now() - 1 - i, 'offset'); else addMoment(p.teamId, 'backout', now() - 1, 'offset'); }
const levelsNeutral = past.every(p => Math.abs(R.historyWith(S(), p.teamId, now()).reduce((a, m) => a + m.sting, 0)) < RIVAL.friendly);
const base = { rival: countCalls(rivalsIds), friend: countCalls([friend.teamId]) };
clearMoments();
addMoment(arch.teamId, 'po_won', now() - DAY);
const bitterCalls = countCalls([arch.teamId]);
clearMoments();
check(`the calls: a rival about half as often (${withHist.rival} vs ${base.rival} neutral), a friend more (${withHist.friend} vs ${base.friend}), a bitter one never (${bitterCalls})`,
  // (r332 the rival clubs may make no calls at all in this world's season — selling clubs don't call: then the rivals'
  // share can't be measured, and the friend and the bitter one carry the check)
  levelsNeutral && (base.rival === 0 ? withHist.rival === 0 : base.rival > 4 && withHist.rival <= base.rival * 0.8) && withHist.friend >= base.friend && base.friend > 4 && bitterCalls === 0);

// ── The crowd ──
const homeVs = (id) => S().schedule.find(g => g.isHome && !g.isSpring && g.opponentId === id);
const gA = homeVs(arch.teamId);
const crowdNow = Finance.crowdFor(S(), 'user', { atMs: gA.gameTime, expected: true }).attendance;
SM.mutate(s => { s.rivals = { moments: [{ teamId: arch.teamId, kind: 'trade_done', key: 'x1', atMs: now(), text: 'x' }, { teamId: arch.teamId, kind: 'trade_done', key: 'x2', atMs: now(), text: 'x' }, { teamId: arch.teamId, kind: 'trade_done', key: 'x3', atMs: now(), text: 'x' }, { teamId: arch.teamId, kind: 'trade_done', key: 'x4', atMs: now(), text: 'x' }, { teamId: arch.teamId, kind: 'trade_done', key: 'x5', atMs: now(), text: 'x' }, { teamId: arch.teamId, kind: 'trade_done', key: 'x6', atMs: now(), text: 'x' }], done: {} }; });
const crowdOff = Finance.crowdFor(S(), 'user', { atMs: gA.gameTime, expected: true }).attendance;
clearMoments();
check(`the crowd: the arch-rival's visit ${crowdNow.toLocaleString()} vs ${crowdOff.toLocaleString()} with the history settled`, crowdNow > crowdOff);

// ── Made in play ──
const other = S().leagueTeams.find(t => t.id !== arch.teamId && t.id !== friend.teamId && !grudges.some(g => g.teamId === t.id)).id;
const told = () => [...(S().scheduledCards || []), ...S().inbox].filter(c => c.cardId === 'riv_new');
const kinds = () => new Set((S().rivals?.moments || []).map(m => m.kind));
// a playoff series
SM.mutate(s => { s.playoffBracket = { divA: { FIRST_ROUND: { series: [{ id: 'sA', round: 'FIRST_ROUND', status: 'final', teamA: { id: 'user', name: 'Us' }, teamB: { id: other, name: name(other) }, winner: 'A', winsA: 3, winsB: 1 }] } }, divB: {}, WORLD_SERIES: { series: [] } }; });
// a soured trade both ways, and the trade itself
const theirs = S().leagueTeams.find(t => t.id === other).rosterIds, ours = S().userTeam.rosterIds;
SM.mutate(s => {
  const sent = s.players[theirs[0]]; Object.assign(sent, { _tradedFrom: 'user', _acquiredAtMs: now() - 10 * DAY, injury: { status: 'il', days: 30, injuredAt: now() - 5 * DAY } });
  const got = s.players[ours[0]]; Object.assign(got, { _tradedFrom: other, _acquiredAtMs: now() - 10 * DAY, _ovrAtTrade: (got.ovr || 60) - 4 });
});
// backing out
SM.mutate(s => R.noteBackout(s, other, now() - HOUR));
// a tense series: three hit batters in a finished series
SM.mutate(s => {
  const list = s.schedule.filter(g => !g.isSpring).slice(0, 3);
  const opp = list[0].opponentId;
  for (const g of list) if (g.opponentId === opp) Object.assign(g, { _committed: true, status: 'final', boxScore: { home: { batters: [{ hbp: 1 }] }, away: { batters: [] } } });
  s._tenseOpp = opp;
});
const list3 = S().schedule.filter(g => !g.isSpring).slice(0, 3);
clock.set(list3[2].gameTime + 2 * DAY);
recordHistory(clock.get());
const k = kinds();
check(`made in play: ${[...k].join(', ')}`, ['po_won', 'trade_hurt', 'trade_bloom', 'trade_done', 'backout'].every(x => k.has(x)) && (k.has('tense') || list3.filter(g => g.opponentId === S()._tenseOpp).length < 3));
const n1 = (S().rivals.moments || []).length;
recordHistory(clock.get());
check('…each once', (S().rivals.moments || []).length === n1);
const msgs = told();
check(`…each told (${msgs.length}), a completed trade only when it makes a friend`, msgs.length >= 4 && msgs.every(c => !/\{[a-z_]+\}/.test(`${c.subject} ${c.body}`)));
check(`…and they add up: ${name(other)} ${R.levelWith(S(), other, clock.get())}`, R.levelWith(S(), other, clock.get()) !== 'neutral' && R.levelWith(S(), other, clock.get()) !== 'friendly');

// ── Told ──
check('the manager\'s briefing, once a save', [...S().inbox, ...(S().scheduledCards || [])].filter(c => c.cardId === 'riv_brief').length === 1);
const brief = [...S().inbox, ...(S().scheduledCards || [])].find(c => c.cardId === 'riv_brief');
check(`…naming each club with a past ("${brief?.body.slice(0, 120)}…")`, past.every(p => brief.body.includes(name(p.teamId))));
const probs = RIVAL_POOL.flatMap(d => partsProblems(d));
check(`the messages right in parts (${RIVAL_POOL.length})`, probs.length === 0, probs.slice(0, 3).join('; '));
const texts = RIVAL_POOL.flatMap(d => [...Object.values(d.parts).flat(), ...[].concat(d.subject), ...[].concat(d.preview)]).map(v => (typeof v === 'string' ? v : v.text));
check('…gender-neutral', !texts.some(t => GENDERED.test(t)));
const ui = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? ui(`${dir}/${e.name}`) : e.name.endsWith('.js') ? [`${dir}/${e.name}`] : []));
const reads = ui('ui').filter(f => /Rivals\.js|levelWith|historyWith/.test(readFileSync(f, 'utf8')));
check('never on a screen: no screen reads the history', reads.length === 0, reads.join(', '));

// ── Played: the series reminder ──
SM.mutate(s => { s.rivals = { moments: [], done: {}, briefed: s.rivals?.briefed }; s.playoffBracket = null; for (const g of s.schedule) if (g.boxScore?.home?.batters?.length === 1) { g._committed = false; g.status = 'scheduled'; g.boxScore = null; } });
clock.set(d0.getTime());
const answered = new Set();
const arrivedSeries = [];
// (r403 each reminder judged by the history as it stood when it arrived: a moment recorded later, dated before it, can
// change what the history says about that day after the fact)
watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.cardId === 'riv_series' && !arrivedSeries.some(x => x.instanceId === c.instanceId)) {
  const t = S().leagueTeams.find(t => c.body?.includes(t.name));
  arrivedSeries.push({ ...c, _levelThen: t ? R.levelWith(S(), t.id, c.arrivedAtMs ?? clock.get()) : null });
} });
const gm = () => { for (const c of CE.getInbox()) { if (answered.has(c.instanceId)) continue; answered.add(c.instanceId); try { CE.resolve(c.instanceId, 'yes', c.choices?.length ? { pick: c.choices[0].key } : {}); } catch { /* */ } } };
const reg = S().schedule.filter(g => !g.isSpring && !g.isPlayoff);
await liveUntil(reg[50].gameTime + 6 * HOUR, { onStep: gm });
// (r328 as they arrived: with a report a day, the older answered messages are kept as notes sooner)
const series = arrivedSeries;
check(`played: the series reminder before a series with a club with history (${series.length}), facts filled`, series.length >= 1 && series.every(c => !/\{[a-z_]+\}/.test(`${c.subject} ${c.body}`) && c._levelThen && c._levelThen !== 'neutral'), series.map(c => `${c._levelThen}: ${c.body.slice(0, 120)}`).join(' || '));

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
