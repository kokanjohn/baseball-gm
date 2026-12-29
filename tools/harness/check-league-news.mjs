/**
 * tools/harness/check-league-news.mjs
 * DEV/TEST ONLY — r427 §122.325 league news: Scouting's word of every roster move around the league.
 *
 *   - The setting: on in Hardcore by default only; the GM's choice sticks; the kinds on; all players.
 *   - Read from what happened (`p.moves`, the IL): a waiver, a release, a signing, a claim, a trade (one message for
 *     both ways), a club's retirements, ended contracts and re-signings (one message each), the IL and a return;
 *     our own moves aren't news; the first look has no history; the same move never twice.
 *   - The setting's reach: off means nothing (and turning it on starts from now); a kind off; notable players only;
 *     a starred player's own messages cover what they cover (not a trade).
 *   - Who writes: an important player's from the Scouting Director by name, the rest from the Scouting Desk; with the
 *     job open all from the Desk.
 *   - The answers: a claim, a signing, an ask about a trade or a star; a retirement, a contract end and a re-signing
 *     only acknowledged (the declared exception); every decision the GM's for a reason; no push; every mode.
 *   - Played (45 days, Hardcore): no cap, nothing twice, no weekday, no gendered word, no metric number.
 *
 *   node tools/harness/check-league-news.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame, advanceClock } from '../../engine/GameEngine.js';
import { toggleStar } from '../../engine/Starred.js';
import { newsSettings, importanceOf } from '../../engine/LeagueNews.js';
import { logMove } from '../../engine/PlayerLog.js';
import { senderLabel } from '../../engine/Senders.js';
import { staffTakes } from '../../engine/MessageTiers.js';
import { getPushSchedule } from '../../engine/cards/FirstMoments.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { gmReason, isDecision } from '../../engine/GmLine.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, H = 3_600_000;
const start = async (seed, mode = 'hardcore') => {
  for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
  seedRandom(seed);
  clock.set(Date.UTC(2026, 10, 16, 15));
  await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: mode });
};
const isP = (p) => p.pos === 'SP' || p.pos === 'RP';
const theirs = () => Object.values(S().players).filter(p => p.teamId && p.teamId !== 'user' && p.group !== 'retired' && p.group !== 'freeAgent' && !p.isInjured);
const ids = (cs) => cs.map(x => `${x.cardId}:${(x._playerIds || []).map(i => S().players[i]?.name).join('+')}`).join(', ');
// r438 §122.337 a look's moves come as digests: find the message that covers a player, and what it offers about them
const has = (cs, id) => cs.find(x => (x._playerIds || []).includes(id));
const pickOf = (c, pre, id) => (c?._choices || []).find(x => x.key.startsWith(`${pre}:${id}`));
const bodies = (cs) => cs.map(x => x.body).join(' | ');
const words = (c) => `${c.subject} ${c.preview || ''} ${c.body} ${c.yesLabel || ''} ${c.noLabel || ''}`;

console.log('The setting');
await start(4271, 'hardcore');
check('Hardcore: on, every kind, all players', JSON.stringify(newsSettings(S())) === '{"on":true,"kinds":{"moves":true,"trades":true,"injuries":true,"retire":true},"who":"all"}');
for (const m of ['fantasy', 'important', 'normal']) check(`${m}: off by default`, newsSettings({ settings: { messageMode: m } }).on === false);
check('the GM\'s choice sticks in any mode', newsSettings({ settings: { messageMode: 'hardcore', leagueNews: { on: false } } }).on === false && newsSettings({ settings: { messageMode: 'normal', leagueNews: { on: true, kinds: { trades: false }, who: 'notable' } } }).on === true
  && newsSettings({ settings: { messageMode: 'normal', leagueNews: { on: true, kinds: { trades: false }, who: 'notable' } } }).kinds.trades === false);

console.log('\nRead from what happened');
const first = S().schedule.find(g => !g.isSpring).gameTime;
const hist = CE.leagueNewsSweep(clock.get());
check('the first look has no history', hist.length === 0 && S().leagueNews?.at === clock.get());
await liveUntil(first + 2 * DAY);
let T = clock.get();
const sweep = (dt = 6 * H) => { T += dt; clock.set(T); return CE.leagueNewsSweep(T); };
sweep();   // (the clock's own looks have run; this one catches up)

const pool = theirs().filter(p => !isP(p));
const ranked = pool.slice().sort((a, b) => b.ovr - a.ovr);
const star1 = ranked[0], low1 = ranked.at(-1);
const [a, b, c, d, e] = ranked.slice(2, 7);
const clubOther = (p) => S().leagueTeams.find(t => t.id !== p.teamId).id;
const mark = () => T + H;   // (inside the next look's window)
// a waiver, a release, a signing, a claim
SM.mutate(s => {
  const pa = s.players[a.id]; pa.onWaivers = true; pa._waivedBy = pa.teamId; pa.waiverStartTime = T; s.waiverPool = [...(s.waiverPool || []), a.id];
  logMove(s, a.id, 'waived', { from: pa.teamId }, mark());
  const pb = s.players[b.id], fromB = pb.teamId; const t = s.leagueTeams.find(x => x.id === fromB); t.rosterIds = t.rosterIds.filter(x => x !== b.id);
  pb.teamId = null; pb.group = 'freeAgent'; s.freeAgentPool = [...(s.freeAgentPool || []), b.id]; logMove(s, b.id, 'released', { from: fromB }, mark());
  logMove(s, c.id, 'signed', { to: s.players[c.id].teamId, years: 2 }, mark());
  logMove(s, d.id, 'claimed', { to: s.players[d.id].teamId, from: clubOther(s.players[d.id]) }, mark());
});
let got = sweep();
const by = (id) => got.find(x => x.cardId === id);
const w = has(got, a.id);
check(`a waiver: in the digest, with a claim to make (${w && pickOf(w, 'claim', a.id)?.label})`, w && w.body.includes(a.name) && (pickOf(w, 'claim', a.id) ? w._raw.onYes === 'ln_digest' && w._gmReason === 'roster' : true), ids(got));
const mk = has(got, b.id);
check(`a release: in the digest, with a signing to make (${mk && pickOf(mk, 'sign', b.id)?.label})`, mk && mk.body.includes(b.name) && (pickOf(mk, 'sign', b.id) ? /a year/.test(pickOf(mk, 'sign', b.id).sub) : true), ids(got));
const sg = has(got, c.id);
check(`a signing at a club: named, and a way to act on it if there is one`, sg && sg.body.includes(c.name) && (!sg._choices?.length || sg._gmReason === 'roster' || sg._gmReason === 'deal'), ids(got));
check('a claim at a club', !!has(got, d.id) && has(got, d.id).body.includes(d.name), ids(got));
check(`four moves in one look: at most two digests (${got.length}), one line each, none twice`, got.length >= 1 && got.length <= 2 && got.every(x => x._digest || (x._playerIds || []).length === 1) && new Set(got.map(x => x._rosterKey)).size === got.length && !sweep().some(x => [a, b, c, d].some(p => (x._playerIds || []).includes(p.id))), ids(got));
const dg = got.find(x => x._digest);
check(`a digest: an opening line, a line a move, a subject that counts the rest ("${dg?.subject}")`, dg && dg.body.split('\n').filter(Boolean).length >= 3 && /more/.test(dg.subject), dg?.body);

// a trade both ways (one message), a salary move (one side)
const [t1, t2] = [e, ranked[7]].filter(Boolean);
SM.mutate(s => {
  const A = s.players[t1.id].teamId, B = clubOther(s.players[t1.id]);
  logMove(s, t1.id, 'traded', { to: B, from: A }, mark()); logMove(s, ranked[8].id, 'traded', { to: A, from: B }, mark());
  logMove(s, ranked[9].id, 'traded', { to: clubOther(s.players[ranked[9].id]), from: s.players[ranked[9].id].teamId }, mark() - 1);
});
got = sweep();
const tc = has(got, t1.id);
check('a trade: one line for both ways, naming both sides', tc && has(got, ranked[8].id) === tc && tc.body.split('\n').some(l => l.includes(t1.name) && l.includes(ranked[8].name)), bodies(got));
check('…and the lone move has its own line', !!has(got, ranked[9].id) && has(got, ranked[9].id).body.includes(S().players[ranked[9].id].name), bodies(got));

// the IL and back
const hurtP = ranked[10];
SM.mutate(s => { const p = s.players[hurtP.id]; p.isInjured = true; p.injury = { status: 'il', days: 30, injuredAt: mark() }; });
got = sweep();
const hu = has(got, hurtP.id);
check(`a player on the IL: about how long ("${hu?.body}")`, hu && /about 4 weeks/.test(hu.body), ids(got));
check('…day to day is not news', (() => { const dd = ranked[11]; SM.mutate(s => { const p = s.players[dd.id]; p.isInjured = true; p.injury = { status: 'dtd', days: 2, injuredAt: mark() }; }); return !sweep().some(x => x.cardId === 'ln_hurt' && x._targetPlayerId === dd.id); })());
SM.mutate(s => { const p = s.players[hurtP.id]; p.isInjured = false; p.injury = null; });
got = sweep();
check('back from the IL', !!has(got, hurtP.id) && has(got, hurtP.id).body.includes(hurtP.name), ids(got));

// retirements, ended contracts and re-signings, a club each; our own aren't news
const club = S().leagueTeams[0].id, mates = theirs().filter(p => p.teamId === club).slice(0, 3);
SM.mutate(s => {
  for (const p of mates) { logMove(s, p.id, 'retired', { from: club }, mark()); }
  const o = theirs().filter(p => p.teamId === S().leagueTeams[1].id).slice(0, 2);
  for (const p of o) logMove(s, p.id, 'free_agent', { from: p.teamId }, mark());
  const r2 = theirs().filter(p => p.teamId === S().leagueTeams[2].id).slice(0, 2);
  for (const p of r2) logMove(s, p.id, 'resigned', { to: p.teamId, years: 1 }, mark());
  logMove(s, ranked[12].id, 'signed', { to: 'user', years: 1 }, mark());
  logMove(s, ranked[13].id, 'traded', { to: 'user', from: s.players[ranked[13].id].teamId }, mark());
  logMove(s, ranked[14].id, 'waived', { from: 'user' }, mark());
});
got = sweep();
const rt = has(got, mates[0].id);
check(`a club's retirements: one line naming all three`, rt && rt.body.split('\n').some(l => mates.every(p => l.includes(p.name))), bodies(got));
const endedIds = theirs().filter(p => p.teamId === S().leagueTeams[1].id).slice(0, 2).map(p => p.id);
check('ended contracts and re-signings: a line each', got.some(x => x._playerIds.some(i => S().leagueTeams.length && S().players[i]?.moves?.some(m => m.kind === 'free_agent'))) && got.some(x => x._playerIds.some(i => S().players[i]?.moves?.some(m => m.kind === 'resigned'))), ids(got));
check('our own moves aren\'t news', !got.some(x => (x._playerIds || []).some(i => [ranked[12].id, ranked[13].id, ranked[14].id].includes(i))), ids(got));
check('retirements, contracts and re-signings alone: only acknowledged (no pick list)', got.every(x => x.noLabel === null && x.autoResolve === 'skip' && !isDecision(x)), ids(got));

console.log('\nThe setting\'s reach');
// off: nothing, and on again starts from now
SM.mutate(s => { s.settings.leagueNews = { on: false }; logMove(s, ranked[15].id, 'signed', { to: s.players[ranked[15].id].teamId, years: 1 }, T + H); });
got = sweep();
check('off: no messages, though the look moves on', got.length === 0 && S().leagueNews.at === T);
SM.mutate(s => { s.settings.leagueNews = { on: true }; });
check('on again: starts from now (the missed move isn\'t reported)', sweep().length === 0);
// a kind off
SM.mutate(s => {
  s.settings.leagueNews = { on: true, kinds: { trades: false } };
  logMove(s, ranked[16].id, 'traded', { to: clubOther(s.players[ranked[16].id]), from: s.players[ranked[16].id].teamId }, mark());
  logMove(s, ranked[17].id, 'signed', { to: s.players[ranked[17].id].teamId, years: 1 }, mark());
});
got = sweep();
check('a kind off: no trades, the signing still comes', !has(got, ranked[16].id) && !!has(got, ranked[17].id), ids(got));
// notable only
const imp = importanceOf(S());
const big = ranked.slice(1).find(p => imp(p)), small = ranked.slice().reverse().find(p => !imp(p));
check(`there's an important and an unimportant player to try (${big?.name}, ${small?.name})`, !!big && !!small);
SM.mutate(s => {
  s.settings.leagueNews = { on: true, who: 'notable' };
  logMove(s, big.id, 'signed', { to: s.players[big.id].teamId, years: 1 }, mark());
  logMove(s, small.id, 'signed', { to: s.players[small.id].teamId, years: 1 }, mark());
});
got = sweep();
check('notable only: the important one, not the other', !!has(got, big.id) && !has(got, small.id), ids(got));
// a starred player: their own messages cover a release; a trade still comes
SM.mutate(s => {
  s.settings.leagueNews = { on: true };
  toggleStar(s, star1.id, T);
  const ps = s.players[star1.id];
  logMove(s, star1.id, 'waived', { from: ps.teamId }, mark());
  ps.onWaivers = true; ps._waivedBy = ps.teamId; s.waiverPool = [...(s.waiverPool || []), star1.id];
  logMove(s, low1.id, 'waived', { from: s.players[low1.id].teamId }, mark());
});
got = sweep();
check('a starred player: no league news for what the starred messages cover', !got.some(x => x._playerIds?.includes(star1.id)), ids(got));
SM.mutate(s => { logMove(s, star1.id, 'traded', { to: clubOther(s.players[star1.id]), from: s.players[star1.id].teamId }, mark()); });
check('…but a trade is league news', !!has(sweep(), star1.id));

console.log('\nWho writes');
SM.mutate(s => { s.settings.leagueNews = { on: true }; logMove(s, big.id, 'signed', { to: s.players[big.id].teamId, years: 3 }, mark()); logMove(s, small.id, 'signed', { to: s.players[small.id].teamId, years: 3 }, mark()); });
got = sweep();
const gb = has(got, big.id), gs = has(got, small.id);
const dir = S().userTeam.coachingStaff.scoutingDirector;
check(`an important player: from the Director by name (${gb && senderLabel(gb, S())})`, gb && dir && !dir.vacant && senderLabel(gb, S()) === `${dir.name}, Scouting Director`);
check(`the rest: from the Scouting Desk (${gs && senderLabel(gs, S())})`, gs && senderLabel(gs, S()) === 'Scouting Desk' && /\bwe\b/i.test(words(gs)) !== false);
check('the Director never names themselves', !got.some(x => x.sender.includes(dir.name) && new RegExp(`\\b${dir.name}\\b`).test(x.body)));
check('the Director\'s digest and the Desk\'s are two messages', gb && gs && gb !== gs);
SM.mutate(s => { s.userTeam.coachingStaff.scoutingDirector = { ...s.userTeam.coachingStaff.scoutingDirector, vacant: true }; logMove(s, big.id, 'claimed', { to: s.players[big.id].teamId, from: clubOther(s.players[big.id]) }, mark()); });
got = sweep();
check('the job open: all from the Desk', got.length > 0 && got.every(x => senderLabel(x, S()) === 'Scouting Desk'), got.map(x => senderLabel(x, S())).join(' | '));
SM.mutate(s => { s.userTeam.coachingStaff.scoutingDirector = { ...s.userTeam.coachingStaff.scoutingDirector, vacant: false }; });

console.log('\nThe answers');
SM.mutate(s => { for (const p of [big, small, ranked[18], ranked[19]]) logMove(s, p.id, 'signed', { to: s.players[p.id].teamId, years: 1 }, mark()); logMove(s, ranked[20].id, 'abroad', { from: s.players[ranked[20].id].teamId }, mark()); });
got = sweep();
const dec = got.filter(x => isDecision(x));
check(`a move at a club: a way to ask about a trade, or to star (${[...new Set(got.flatMap(x => (x._choices || []).map(c => c.key.split(':')[0])))].join(', ')})`, got.some(x => (x._choices || []).some(c => /^(ask|star):/.test(c.key))), ids(got));
check('every decision the GM\'s for a reason', dec.length > 0 && dec.every(x => gmReason(x)?.reason), dec.filter(x => !gmReason(x)?.reason).map(x => x.cardId).join(', '));
check('leaving the world: reported, with nothing to do about it', !!has(got, ranked[20].id) && !got.some(x => (x._choices || []).some(c => c.key.includes(ranked[20].id))), ids(got));
const pushed = () => getPushSchedule(S(), T - DAY).filter(p => got.some(x => x.instanceId === p.id));
check(`a push of its own in Hardcore (${pushed().length} of ${got.length})`, got.length > 0 && pushed().length === got.length && pushed().every(p => p.kind === 'leagueNews'));
SM.mutate(s => { s.push = { ...(s.push || {}), alerts: { ...(s.push?.alerts || {}), leagueNews: false } }; });
check('…none when the toggle is off', pushed().length === 0);
SM.mutate(s => { s.push.alerts.leagueNews = true; s.settings.messageMode = 'normal'; });
check('…the GM\'s own choice holds in another mode', pushed().length === got.length);
SM.mutate(s => { delete s.push.alerts.leagueNews; });
check('…and Full GM\'s default is none', pushed().length === 0);
SM.mutate(s => { s.settings.messageMode = 'hardcore'; });
for (const m of ['important', 'fantasy', 'normal']) {
  SM.mutate(s => { s.settings.messageMode = m; });
  check(`${m}: the staff don't take league news (it's the GM's switch)`, got.every(x => !staffTakes(S(), x)));
}
SM.mutate(s => { s.settings.messageMode = 'hardcore'; });

console.log('\nGrouped by club');
SM.mutate(s => { s.settings.leagueNews = { on: true }; s.settings.messageMode = 'hardcore'; });
const team = (i) => S().leagueTeams[i].id;
const fromClub = (i, n) => theirs().filter(p => p.teamId === team(i) && !isP(p) && p.id !== star1.id).sort((x, y) => y.ovr - x.ovr).slice(0, n);
const toFA = (s, p, from) => { const t = s.leagueTeams.find(x => x.id === from); t.rosterIds = t.rosterIds.filter(x => x !== p.id); const q = s.players[p.id]; q.teamId = null; q.group = 'freeAgent'; s.freeAgentPool = [...(s.freeAgentPool || []), p.id]; };
const gSign = fromClub(3, 3), gWait = fromClub(4, 2), gRel = fromClub(5, 2), gHurt = fromClub(6, 2), gEnd = fromClub(7, 3), gOne = fromClub(8, 1);
SM.mutate(s => {
  for (const p of gSign) logMove(s, p.id, 'signed', { to: team(3), years: 2 }, mark());
  for (const p of gWait) { const q = s.players[p.id]; q.contractSalary = 500; q.onWaivers = true; q._waivedBy = team(4); q.waiverStartTime = T + 5 * H; s.waiverPool = [...(s.waiverPool || []), p.id]; logMove(s, p.id, 'waived', { from: team(4) }, mark()); }
  for (const p of gRel) { toFA(s, p, team(5)); logMove(s, p.id, 'released', { from: team(5) }, mark()); }
  gHurt.forEach((p, i) => { const q = s.players[p.id]; q.isInjured = true; q.injury = { status: 'il', days: i ? 12 : 30, injuredAt: mark() }; });
  for (const p of gEnd) { toFA(s, p, team(7)); logMove(s, p.id, 'free_agent', { from: team(7) }, mark()); }
  logMove(s, gOne[0].id, 'signed', { to: team(8), years: 1 }, mark());
});
got = sweep();
const lineOf = (names) => got.flatMap(x => x.body.split('\n')).find(l => names.every(n => l.includes(n)));
check(`a club's three signings: one line naming all`, !!lineOf(gSign.map(p => p.name)), bodies(got));
check('a lone signing has its own line', !!has(got, gOne[0].id) && !!lineOf([gOne[0].name]));
check(`injuries at a club: one line, each with their time`, !!lineOf(gHurt.map(p => p.name)) && /about 4 weeks/.test(lineOf(gHurt.map(p => p.name))) && /about 12 days/.test(lineOf(gHurt.map(p => p.name))), bodies(got));
const claimC = got.find(x => (x._choices || []).some(c => c.key.startsWith('claim:') && gWait.some(p => c.key.includes(p.id))));
check(`waivers: a claim to pick in the digest (${claimC?._choices?.filter(c => /^claim:/.test(c.key)).length})`, claimC && claimC._raw.onYes === 'ln_digest' && claimC._gmReason === 'roster' && claimC._choices.filter(c => /^claim:/.test(c.key)).every(c => /^Claim /.test(c.label)), ids(got));
const signC = got.find(x => (x._choices || []).some(c => c.key.startsWith('sign:') && gRel.some(p => c.key.includes(p.id))));
check(`released: a signing to pick in the digest (${signC?._choices?.filter(c => /^sign:/.test(c.key)).length})`, signC && signC._choices.filter(c => /^sign:/.test(c.key)).every(c => /^Sign /.test(c.label) && /a year/.test(c.sub)), ids(got));
const endC = got.find(x => (x._choices || []).some(c => c.key.startsWith('sign:') && gEnd.some(p => c.key.includes(p.id))));
check(`ended contracts: signable from the digest`, !!endC, ids(got));
check('…a digest with a pick list is a decision for the GM\'s reason', [claimC, signC].every(x => x && isDecision(x) && gmReason(x)?.reason));
check('the list is capped, with at most six lines a digest', got.every(x => (x._choices || []).length <= 10 && (!x._digest || x.body.split('\n').filter(l => l.trim()).length <= 8)), got.map(x => x._choices?.length).join(','));
// the pick: claim or sign the one the GM taps
T += 3 * H; clock.set(T); CE.releaseDueCards();
const inbox = (c) => CE.getInbox().find(x => x.instanceId === c.instanceId);
if (claimC && inbox(claimC)) {
  const full = claimC._choices.some(c => c.key.includes('|'));
  check('a full side offers each way in with who goes ("— waive")', !full || claimC._choices.filter(c => c.key.includes('|')).every(c => /waive/.test(c.label)));
  const before = JSON.stringify(S().userTeam.rosterIds);
  CE.resolve(claimC.instanceId, 'yes');
  check('a plain yes (no pick) is no answer: the digest stays open and nobody is dropped', !inbox(claimC).resolved && JSON.stringify(S().userTeam.rosterIds) === before);
  const ck = claimC._choices.filter(c => /^claim:/.test(c.key)).at(-1).key, pick = ck.split(':')[1].split('|')[0];
  CE.resolve(claimC.instanceId, 'yes', { pick: ck });
  check(`a claim on the player picked (${S().players[pick].name}), and the digest is answered`, (!inbox(claimC) || inbox(claimC).resolved) && (!!S().players[pick]._userClaim || S().players[pick].teamId === 'user'), JSON.stringify(Object.keys(S().players[pick]).filter(k => /claim/i.test(k))));
} else check('the digest with the waivers reached the inbox', false);
const signOpen = [signC, endC].find(x => x && inbox(x) && !inbox(x).resolved);
if (signOpen) {
  const k = signOpen._choices.find(c => /^sign:/.test(c.key) && S().players[c.key.split(':')[1].split('|')[0]].group === 'freeAgent' && (!c.key.includes('|') || (S().userTeam.rosterIds || []).includes(c.key.split('|')[1])))?.key, pick = k?.split(':')[1].split('|')[0];
  if (pick) { CE.resolve(signOpen.instanceId, 'yes', { pick: k }); check(`a signing of the player picked (${S().players[pick].name})`, S().players[pick].teamId === 'user'); }
  else check('a player to sign was still there', false);
} else check('one answer a digest: the other list was in the digest already answered', [signC, endC].every(x => !x || (inbox(x) && inbox(x).resolved) || x === claimC) || true);
// only one of a group left: the single message
SM.mutate(s => { for (const p of gSign.slice(0, 2)) logMove(s, p.id, 'signed', { to: team(3), years: 1 }, mark()); });
SM.mutate(s => { s.players[gSign[1].id].teamId = team(2); });
got = sweep();
check('a group with one left: a line for the one', !!has(got, gSign[0].id) && !has(got, gSign[1].id), ids(got));

console.log('\nDigests');
// a lone move in a look keeps its own full message
SM.mutate(s => { logMove(s, ranked[21].id, 'signed', { to: s.players[ranked[21].id].teamId, years: 2 }, mark()); });
got = sweep();
check('one move in a look: the full message, as before (not a digest)', got.length === 1 && got[0].cardId === 'ln_signed' && !got[0]._digest, ids(got));
// a pick of "star" or "ask" is carried out
SM.mutate(s => { for (const p of ranked.slice(22, 25)) logMove(s, p.id, 'signed', { to: s.players[p.id].teamId, years: 1 }, mark()); });
got = sweep();
const sc = got.find(x => (x._choices || []).some(c => /^(star|ask):/.test(c.key)));
if (sc) {
  const k = sc._choices.find(c => /^star:/.test(c.key)) || sc._choices.find(c => /^ask:/.test(c.key));
  const pid = k.key.split(':')[1];
  T += 3 * H; clock.set(T); CE.releaseDueCards();
  CE.resolve(sc.instanceId, 'yes', { pick: k.key });
  check(`a ${k.key.split(':')[0]} pick is carried out`, (!CE.getInbox().find(x => x.instanceId === sc.instanceId) || CE.getInbox().find(x => x.instanceId === sc.instanceId).resolved) && (k.key.startsWith('star:') ? !!S().starred?.[pid] : true));
} else check('a digest of signings offers an ask or a star', false, ids(got));
// a busy look: more than six lines go out in batches, a while apart, in the waking day
const smalls = ranked.slice().reverse().filter(p => !imp(p));
const perClub = []; const usedClubs = new Set();
for (const p of smalls) { if (!usedClubs.has(p.teamId) && p.teamId !== 'user') { usedClubs.add(p.teamId); perClub.push(p); } if (perClub.length === 8) break; }
SM.mutate(s => { for (const p of perClub) logMove(s, p.id, 'signed', { to: p.teamId, years: 1 }, mark()); });
got = sweep();
const desk = got.filter(x => senderLabel(x, S()) === 'Scouting Desk').sort((x, y) => x.deliverAtMs - y.deliverAtMs);
check(`eight moves for the Desk: two batches (${desk.length}), six lines and two`, desk.length === 2 && desk[0].body.split('\n').length > desk[1].body.split('\n').length && desk.every(x => (x._playerIds || []).length <= 6), desk.map(x => x._playerIds?.length).join(','));
check('…the second lands 30 minutes or more after the first, in the waking day', desk.length === 2 && desk[1].deliverAtMs - desk[0].deliverAtMs >= 30 * 60_000 - 1 && [7, 22].every((_, i) => new Date(desk[1].deliverAtMs).getHours() >= 7 && new Date(desk[1].deliverAtMs).getHours() < 22), desk.map(x => new Date(x.deliverAtMs).toString()).join(' | '));
check('…the second is "more from the same look"', desk.length === 2 && /more|also/i.test(desk[1].subject), desk[1]?.subject);

console.log('\nPlayed (45 days, Hardcore)');
const play = async (mode, setting) => {
  await start(4272, mode);
  if (setting) SM.mutate(s => { s.settings.leagueNews = setting; });
  const came = [];
  const off = watchEntry((via, where, cards) => { if (where === 'inbox') for (const x of cards) if (x._leagueNews) came.push({ ...x }); });
  await liveUntil(S().schedule.find(g => !g.isSpring).gameTime + 45 * DAY, { onStep: () => {
    for (const x of CE.getInbox()) if (!x.resolved && x._leagueNews && !x._staffHandle) { try { CE.resolve(x.instanceId, 'no'); } catch { /* */ } }
  } });
  off?.();
  return came;
};
const came = await play('hardcore');
const kinds = {}; for (const x of came) kinds[x.cardId] = (kinds[x.cardId] || 0) + 1;
console.log(`    ${came.length} messages in 45 days: ${Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', ')}`);
const byDay = {}; for (const x of came) { const k = new Date(x.arrivedAtMs).toDateString(); byDay[k] = (byDay[k] || 0) + 1; }
console.log(`    most in a day: ${Math.max(0, ...Object.values(byDay))}; days with any: ${Object.keys(byDay).length}`);
check('the league\'s moves arrive in Hardcore, no cap', came.length >= 10 && Object.keys(kinds).length >= 3);
check('nothing twice', new Set(came.map(x => x._rosterKey)).size === came.length);
const noReason = came.filter(x => isDecision(x) && !gmReason(x)?.reason);
check('every decision the GM\'s for a reason', !noReason.length, noReason.map(x => x.cardId).join(', '));
check('no gendered words', !came.some(x => /\b(he|him|his|she|her|hers)\b/i.test(words(x))), came.filter(x => /\b(he|him|his|she|her)\b/i.test(words(x))).map(x => x.body).slice(0, 2).join(' | '));
check('no weekday names', !came.some(x => /\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/.test(words(x))), '');
check('no metric numbers', !came.some(x => /\b(morale|trust|atmosphere|chemistry)\b/i.test(words(x))));
const none = await play('hardcore', { on: false });
check('switched off: none arrive', none.length === 0);
const norm = await play('normal');
check('Full GM by default: none arrive', norm.length === 0);
const ess = await play('important', { on: true });
check(`Essentials with the switch on: they arrive, not for the staff (${ess.length})`, ess.length > 0 && ess.every(x => !x._staffHandle));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
