/**
 * tools/harness/check-starred-news.mjs
 * DEV/TEST ONLY — r375 §122.276 starred players and Scouting's news of them; the rare feats around the league.
 *
 *   - The cap: 10 hitters and 10 pitchers; a full group stars no one more.
 *   - Read from what happened: the rare feats from box scores (a perfect game, a no-hitter alone and combined, the
 *     cycle from total bases, three home runs, 15 strikeouts), a big game's words, streaks and slumps from the game log,
 *     milestones crossed, the leaders (ties share a place).
 *   - Status news, forced: a starred free agent (sign), on waivers (claim), signed elsewhere (still starred), hurt.
 *   - An ask about a trade: an offer to make, or word they won't move the player.
 *   - Played (45 days, 20 starred): stat notes at most two a day and a week apart for a player; the answers never the
 *     same twice running for a player; every decision the GM's for a reason; Essentials still gets starred news and
 *     no other club's feats.
 *
 *   node tools/harness/check-starred-news.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { toggleStar, starRoom, canAddStar, isStarred } from '../../engine/Starred.js';
import * as SN from '../../engine/StarredNews.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { _applyLeagueTradeAction } from '../../engine/cards/LeagueTradeCards.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, H = 3_600_000;
const start = async (seed, mode = 'normal') => {
  for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
  seedRandom(seed);
  clock.set(Date.UTC(2026, 10, 16, 15));
  await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: mode });
};
const isP = (p) => p.pos === 'SP' || p.pos === 'RP';
const theirs = () => Object.values(S().players).filter(p => p.teamId && p.teamId !== 'user' && p.group !== 'retired' && p.group !== 'freeAgent');

console.log('The cap');
await start(3751);
const H10 = theirs().filter(p => !isP(p)).sort((a, b) => b.ovr - a.ovr), P10 = theirs().filter(isP).sort((a, b) => b.ovr - a.ovr);
SM.mutate(s => { for (const p of H10.slice(0, 10)) toggleStar(s, p.id, clock.get()); for (const p of P10.slice(0, 10)) toggleStar(s, p.id, clock.get()); });
check('ten hitters and ten pitchers starred', starRoom(S(), 'hitters').n === 10 && starRoom(S(), 'pitchers').n === 10 && starRoom(S(), 'hitters').full);
let on = null; SM.mutate(s => { on = toggleStar(s, H10[10].id, clock.get()); });
check('an eleventh hitter: not starred, no room', on === false && !isStarred(S(), H10[10].id) && !canAddStar(S(), H10[10].id));
SM.mutate(s => { toggleStar(s, H10[0].id, clock.get()); toggleStar(s, H10[10].id, clock.get()); });
check('unstar one, and there\'s room again', isStarred(S(), H10[10].id) && !isStarred(S(), H10[0].id));

console.log('\nRead from what happened');
const pit = (id, o) => ({ id, ipOuts: 27, h: 0, er: 0, bb: 0, k: 9, ...o });
const hitter = (id, o) => ({ id, ab: 4, h: 0, doubles: 0, hr: 0, tb: 0, rbi: 0, hbp: 0, ...o });
const box = (homeP, awayH, o = {}) => ({ box: { home: { pitchers: homeP, hitters: [], errors: o.errors || 0, hits: 5 }, away: { pitchers: [pit('x', { ipOuts: 24 })], hitters: awayH, hits: awayH.reduce((a, x) => a + x.h, 0) } }, sides: { home: 'A', away: 'B' } });
const feats = (g) => SN.featsIn(g).map(f => `${f.feat}:${f.line}`).join(' ');
check('a perfect game', feats(box([pit('p1')], [hitter('h1')])) === 'perfect:alone');
check('a no-hitter with walks, and a combined one', feats(box([pit('p1', { bb: 3 })], [hitter('h1')])) === 'noHitter:alone'
  && feats(box([pit('p1', { ipOuts: 21 }), pit('p2', { ipOuts: 6 })], [hitter('h1')], { errors: 1 })) === 'noHitter:combined');
check('…not when a hit got through', !feats(box([pit('p1')], [hitter('h1', { h: 1, tb: 1 })])));
check('the cycle, from hits, doubles, home runs and total bases', feats({ ...box([pit('p1', { h: 5 })], []), box: { ...box([], []).box, home: { pitchers: [pit('p1', { h: 5 })], hitters: [], hits: 5 }, away: { pitchers: [], hitters: [hitter('c', { ab: 5, h: 4, doubles: 1, hr: 1, tb: 10 })], hits: 4 } } }) === 'cycle:4 for 5');
const k = SN.hitsOf({ h: 4, doubles: 1, hr: 1, tb: 10 });
check(`…singles ${k.s}, doubles ${k.d}, triples ${k.t}, home runs ${k.hr}`, k.s === 1 && k.d === 1 && k.t === 1 && k.hr === 1);
check('three home runs; fifteen strikeouts', /hr3:three home runs/.test(feats({ box: { home: { pitchers: [], hitters: [hitter('h', { h: 3, hr: 3, tb: 12 })], hits: 3 }, away: { pitchers: [], hitters: [], hits: 9 } }, sides: { home: 'A', away: 'B' } }))
  && /k15:15 strikeouts/.test(feats({ box: { home: { pitchers: [pit('p', { k: 15, h: 4, ipOuts: 24 })], hitters: [], hits: 4 }, away: { pitchers: [], hitters: [hitter('z', { h: 4 })], hits: 4 } }, sides: { home: 'A', away: 'B' } })));
check(`a big game's words ("${SN.bigLine(hitter('h', { ab: 5, h: 4, hr: 2, tb: 10, rbi: 5 }), false)}", "${SN.bigLine(pit('p', { ipOuts: 24, er: 1, k: 10 }), true)}")`,
  SN.bigLine(hitter('h', { ab: 5, h: 4, hr: 2, tb: 10, rbi: 5 }), false) === '4 for 5 with two home runs and 5 RBI' && SN.bigLine(pit('p', { ipOuts: 24, er: 1, k: 10 }), true) === '8 innings, one run, 10 strikeouts'
  && !SN.bigLine(hitter('h', { ab: 4, h: 2, tb: 3, rbi: 1 }), false));
const log = (rows) => ({ pos: 'SS', _impGameLog: rows.map((st, i) => ({ atMs: i * DAY, stats: st })) });
const sk = SN.streakOf(log([{ ab: 4, h: 0 }, ...Array.from({ length: 16 }, () => ({ ab: 4, h: 1 })), { ab: 0, h: 0, bb: 2 }]));
check(`a hitting streak (16; a walk-only game doesn't break it): ${sk.hit}`, sk.hit === 16);
check(`a slump in at-bats: ${SN.streakOf(log([{ ab: 4, h: 2 }, ...Array.from({ length: 6 }, () => ({ ab: 4, h: 0 }))])).slumpAb}`, SN.streakOf(log([{ ab: 4, h: 2 }, ...Array.from({ length: 6 }, () => ({ ab: 4, h: 0 }))])).slumpAb === 24);
check('a milestone crossed once', JSON.stringify(SN.milestonesCrossed({ pos: 'LF', stats: { hr: 21, rbi: 99 } }, { hr: 19, rbi: 99 })) === '[{"stat":"hr","mark":20}]'
  && !SN.milestonesCrossed({ pos: 'LF', stats: { hr: 21 } }, { hr: 20 }).length);

console.log('\nStatus news, forced');
await start(3752);
const tgt = theirs().filter(p => !isP(p)).sort((a, b) => b.ovr - a.ovr).slice(0, 4);
SM.mutate(s => { for (const p of tgt) toggleStar(s, p.id, clock.get()); });
const first = S().schedule.find(g => !g.isSpring).gameTime;
await liveUntil(first + 2 * DAY);
const sweep = () => { const t = CE.nextStarredSweep(S(), clock.get() + 7 * H) ?? clock.get() + H; clock.set(t); return CE.starredSweep(t); };
sweep();
const [a, b, c, d] = tgt.map(p => p.id);
const otherTeam = (id) => S().leagueTeams.find(t => t.id !== S().players[id].teamId).id;
SM.mutate(s => {
  const pa = s.players[a], t = s.leagueTeams.find(x => x.id === pa.teamId);
  t.rosterIds = t.rosterIds.filter(x => x !== a); pa.teamId = null; pa.group = 'freeAgent'; s.freeAgentPool = [...(s.freeAgentPool || []), a];
  const pb = s.players[b]; pb.onWaivers = true; pb.waiverStartTime = clock.get(); pb._waivedBy = pb.teamId; s.waiverPool = [...(s.waiverPool || []), b];
  const pd = s.players[d]; pd.isInjured = true; pd.injury = { status: 'il', days: 30, injuredAt: clock.get() };
});
let got = sweep();
const ids = (cs) => cs.map(x => `${x.cardId}:${S().players[x._targetPlayerId]?.name}`).join(', ');
const fa = got.find(x => x.cardId === 'star_available' && x._targetPlayerId === a);
check(`a starred free agent: Sign or Pass (${fa?.yesLabel})`, fa && /^Sign /.test(fa.yesLabel) && fa._raw.onYes === 'watch_sign' && fa._gmReason === 'roster', ids(got));
const wv = got.find(x => x.cardId === 'star_available' && x._targetPlayerId === b);
check(`on waivers: a claim (${wv?.yesLabel})`, wv && (/^Claim /.test(wv.yesLabel) ? wv._raw.onYes === 'claim_next' : wv.yesLabel === 'Understood'), ids(got));
const hu = got.find(x => x.cardId === 'star_hurt');
check(`hurt: about how long ("${hu?.body?.split('.')[0]}")`, hu && /about 4 weeks/.test(hu.body), ids(got));
const to = otherTeam(c);
SM.mutate(s => { const pa = s.players[a]; pa.group = 'active'; pa.teamId = to; s.freeAgentPool = s.freeAgentPool.filter(x => x !== a); s.leagueTeams.find(t => t.id === to).rosterIds.push(a); });
got = sweep();
const gone = got.find(x => x.cardId === 'star_gone');
check(`signed elsewhere: a note, and still starred ("${gone?.subject}")`, gone && isStarred(S(), a) && gone._gmReason === 'roster', ids(got));
check('…nothing twice for the same change', !sweep().some(x => x.cardId === 'star_gone' || x.cardId === 'star_hurt'));

console.log('\nAn ask about a trade');
_applyLeagueTradeAction('lt_ask_player', { instanceId: 'test-ask', _targetPlayerId: c }, clock.get());
const asked = [...(S().scheduledCards || []), ...(S().inbox || [])].filter(x => (x._rosterKey || '').startsWith('lt:ask:test-ask')).map(x => x.cardId);
check(`Scouting asks their club: an offer, or word they won't move the player (${asked.join(', ')})`, asked.length === 1 && /^(lt_offer|lt_ask_no)$/.test(asked[0]));
check('star him, and take one off the list', CARD_ACTIONS.star_on && CARD_ACTIONS.star_off && (() => { let ok = false; SM.mutate(s => { CARD_ACTIONS.star_off.apply(s, { _targetPlayerId: c }); ok = !s.starred[c]; }); return ok; })());

console.log('\nPlayed (45 days, 20 starred)');
const play = async (mode) => {
  await start(3753, mode);
  SM.mutate(s => {
    const all = Object.values(s.players).filter(p => p.teamId && p.teamId !== 'user' && p.group !== 'retired');
    for (const p of all.filter(p => !isP(p)).sort((x, y) => y.ovr - x.ovr).slice(0, 10)) toggleStar(s, p.id, clock.get());
    for (const p of all.filter(isP).sort((x, y) => y.ovr - x.ovr).slice(0, 10)) toggleStar(s, p.id, clock.get());
  });
  const came = [];
  const off = watchEntry((via, where, cards) => { if (where === 'inbox') for (const x of cards) if (x._starNews) came.push({ ...x }); });
  await liveUntil(S().schedule.find(g => !g.isSpring).gameTime + 45 * DAY, { onStep: () => {
    for (const x of CE.getInbox()) if (!x.resolved && x._starNews && !x._staffHandle) { try { CE.resolve(x.instanceId, 'no'); } catch { /* */ } }
  } });
  off?.();
  return came;
};
const came = await play('normal');
const kinds = {}; for (const x of came) kinds[x.cardId] = (kinds[x.cardId] || 0) + 1;
console.log(`    ${came.length} messages: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
const STAT = /^star_(big|streak|milestone|leader|form)$/;
const byDay = {}; for (const x of came.filter(x => STAT.test(x.cardId) && !/hurt us|against us|Against us/.test(x.body))) { const k = new Date(x.arrivedAtMs).toDateString(); byDay[k] = (byDay[k] || 0) + 1; }
check(`stat notes at most two a day (most: ${Math.max(0, ...Object.values(byDay))})`, Object.values(byDay).every(n => n <= 2) && came.length >= 8);
const lastAt = {}, lastSet = {}; let gapBad = 0, repeat = 0;
// (the answers run in order for a player across every kind of note — a signing or an injury note between two stat notes counts as one)
for (const x of came.filter(x => STAT.test(x.cardId) || x._starSet).sort((p, q) => p.arrivedAtMs - q.arrivedAtMs)) {
  const id = x._targetPlayerId, stat = STAT.test(x.cardId);
  if (x._starSet && lastSet[id] === x._starSet) { repeat++; }
  if (x._starSet) lastSet[id] = x._starSet;
  if (!stat) continue;
  if (!/hurt us|against us|Against us/.test(x.body) && lastAt[id] != null && x.arrivedAtMs - lastAt[id] < 7 * DAY - H) gapBad++;
  lastAt[id] = x.arrivedAtMs;
}
check(`a week between stat notes on one player (${gapBad} too soon)`, gapBad === 0);
check(`the answers never the same twice running for a player (${repeat})`, repeat === 0);
const sets = {}; for (const x of came) if (x._starSet) sets[x._starSet] = (sets[x._starSet] || 0) + 1;
check(`the answers vary: ${JSON.stringify(sets)}`, Object.keys(sets).length >= 2);
const noReason = came.filter(x => isDecision(x) && !gmReason(x)?.reason);
check('every decision the GM\'s for a reason', !noReason.length, noReason.map(x => x.cardId).join(', '));
check('no gendered words', !came.some(x => /\b(he|him|his|she|her|hers)\b/i.test(`${x.subject} ${x.body} ${x.yesLabel} ${x.noLabel}`)), came.filter(x => /\b(he|him|his|she|her)\b/i.test(x.body)).map(x => x.body).slice(0, 2).join(' | '));
const ess = await play('important');
check(`Essentials: starred news comes, not for the staff (${ess.filter(x => !x._staffHandle).length} of ${ess.length}); no other club's feats`, ess.length > 0 && ess.every(x => !x._staffHandle) && !ess.some(x => x.cardId === 'star_league_feat'));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
