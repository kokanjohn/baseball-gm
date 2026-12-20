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
const w = by('ln_waivers');
check(`a waiver: a claim (${w?.yesLabel})`, w && (/^Claim /.test(w.yesLabel) ? w._raw.onYes === 'claim_next' && w._gmReason === 'roster' : w.yesLabel === 'Understood'), ids(got));
const mk = by('ln_market');
check(`a release: sign (${mk?.yesLabel})`, mk && /^Sign /.test(mk.yesLabel) && mk._raw.onYes === 'watch_sign' && mk._gmReason === 'roster', ids(got));
const sg = by('ln_signed');
check(`a signing at a club: a note with an answer (${sg?.yesLabel})`, sg && sg._targetPlayerId === c.id && (sg._gmReason === 'deal' || sg._gmReason === 'roster'), ids(got));
check('a claim at a club', !!by('ln_claimed') && by('ln_claimed')._targetPlayerId === d.id, ids(got));
check('…each its own message, none twice', new Set(got.map(x => x._rosterKey)).size === got.length && !sweep().some(x => /^ln_(waivers|market|signed|claimed)$/.test(x.cardId)));

// a trade both ways (one message), a salary move (one side)
const [t1, t2] = [e, ranked[7]].filter(Boolean);
SM.mutate(s => {
  const A = s.players[t1.id].teamId, B = clubOther(s.players[t1.id]);
  logMove(s, t1.id, 'traded', { to: B, from: A }, mark()); logMove(s, ranked[8].id, 'traded', { to: A, from: B }, mark());
  logMove(s, ranked[9].id, 'traded', { to: clubOther(s.players[ranked[9].id]), from: s.players[ranked[9].id].teamId }, mark() - 1);
});
got = sweep();
const trs = got.filter(x => x.cardId === 'ln_trade');
check(`trades: one message for both ways (${trs.length}), one for the lone move`, trs.length === 2 && trs.some(x => x._playerIds.length === 2) && trs.some(x => x._playerIds.length === 1), ids(got));
check('a trade names both sides', trs.some(x => x._playerIds.length === 2 && x._playerIds.every(i => x.body.includes(S().players[i].name))), trs.map(x => x.body).join(' | '));

// the IL and back
const hurtP = ranked[10];
SM.mutate(s => { const p = s.players[hurtP.id]; p.isInjured = true; p.injury = { status: 'il', days: 30, injuredAt: mark() }; });
got = sweep();
const hu = by('ln_hurt');
check(`a player on the IL: about how long ("${hu?.body}")`, hu && hu._targetPlayerId === hurtP.id && /about 4 weeks/.test(hu.body), ids(got));
check('…day to day is not news', (() => { const dd = ranked[11]; SM.mutate(s => { const p = s.players[dd.id]; p.isInjured = true; p.injury = { status: 'dtd', days: 2, injuredAt: mark() }; }); return !sweep().some(x => x.cardId === 'ln_hurt' && x._targetPlayerId === dd.id); })());
SM.mutate(s => { const p = s.players[hurtP.id]; p.isInjured = false; p.injury = null; });
got = sweep();
check('back from the IL', !!by('ln_back') && by('ln_back')._targetPlayerId === hurtP.id, ids(got));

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
const rt = got.find(x => x.cardId === 'ln_retired');
check(`a club's retirements: one message (${got.filter(x => x.cardId === 'ln_retired').length}) naming all three`, got.filter(x => x.cardId === 'ln_retired').length === 1 && mates.every(p => rt.body.includes(p.name)), ids(got));
check('ended contracts and re-signings: one message each', got.filter(x => x.cardId === 'ln_contracts').length === 1 && got.filter(x => x.cardId === 'ln_resigned').length === 1, ids(got));
check('our own moves aren\'t news', !got.some(x => (x._playerIds || []).some(i => [ranked[12].id, ranked[13].id, ranked[14].id].includes(i))), ids(got));
check('retirements, contracts and re-signings: only acknowledged', [rt, by('ln_contracts'), by('ln_resigned')].every(x => x && x.noLabel === null && x.autoResolve === 'skip' && !isDecision(x)));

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
check('a kind off: no trades, the signing still comes', !got.some(x => x.cardId === 'ln_trade') && got.some(x => x.cardId === 'ln_signed'), ids(got));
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
check('notable only: the important one, not the other', got.some(x => x._targetPlayerId === big.id) && !got.some(x => x._targetPlayerId === small.id), ids(got));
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
check('…but a trade is league news', sweep().some(x => x.cardId === 'ln_trade' && x._playerIds.includes(star1.id)));

console.log('\nWho writes');
SM.mutate(s => { s.settings.leagueNews = { on: true }; logMove(s, big.id, 'signed', { to: s.players[big.id].teamId, years: 3 }, mark()); logMove(s, small.id, 'signed', { to: s.players[small.id].teamId, years: 3 }, mark()); });
got = sweep();
const gb = got.find(x => x._targetPlayerId === big.id), gs = got.find(x => x._targetPlayerId === small.id);
const dir = S().userTeam.coachingStaff.scoutingDirector;
check(`an important player: from the Director by name (${gb && senderLabel(gb, S())})`, gb && dir && !dir.vacant && senderLabel(gb, S()) === `${dir.name}, Scouting Director`);
check(`the rest: from the Scouting Desk (${gs && senderLabel(gs, S())})`, gs && senderLabel(gs, S()) === 'Scouting Desk' && /\bwe\b/i.test(words(gs)) !== false);
check('the Director never names themselves', !got.some(x => x.sender.includes(dir.name) && new RegExp(`\\b${dir.name}\\b`).test(x.body)));
SM.mutate(s => { s.userTeam.coachingStaff.scoutingDirector = { ...s.userTeam.coachingStaff.scoutingDirector, vacant: true }; logMove(s, big.id, 'claimed', { to: s.players[big.id].teamId, from: clubOther(s.players[big.id]) }, mark()); });
got = sweep();
check('the job open: all from the Desk', got.length > 0 && got.every(x => senderLabel(x, S()) === 'Scouting Desk'), got.map(x => senderLabel(x, S())).join(' | '));
SM.mutate(s => { s.userTeam.coachingStaff.scoutingDirector = { ...s.userTeam.coachingStaff.scoutingDirector, vacant: false }; });

console.log('\nThe answers');
SM.mutate(s => { for (const p of [big, small, ranked[18], ranked[19]]) logMove(s, p.id, 'signed', { to: s.players[p.id].teamId, years: 1 }, mark()); logMove(s, ranked[20].id, 'abroad', { from: s.players[ranked[20].id].teamId }, mark()); });
got = sweep();
const dec = got.filter(x => isDecision(x));
check(`a move at a club: ask about a trade, or star (${[...new Set(got.map(x => x._raw?.onYes))].join(', ')})`, got.some(x => x._raw?.onYes === 'lt_ask_player' || x._raw?.onYes === 'star_on'), ids(got));
check('every decision the GM\'s for a reason', dec.length > 0 && dec.every(x => gmReason(x)?.reason), dec.filter(x => !gmReason(x)?.reason).map(x => x.cardId).join(', '));
check('leaving the world: only acknowledged', got.filter(x => x.cardId === 'ln_abroad').every(x => x.noLabel === null && !isDecision(x)) && got.some(x => x.cardId === 'ln_abroad'), ids(got));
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
const gget = (id) => got.filter(x => x.cardId === id);
const gsc = gget('ln_signed_group');
check(`a club's three signings: one message naming all (${gsc.length})`, gsc.length === 1 && gSign.every(p => gsc[0].body.includes(p.name)) && gsc[0]._playerIds.length === 3, ids(got));
check('a lone signing stays its own message', got.some(x => x.cardId === 'ln_signed' && x._targetPlayerId === gOne[0].id));
const ghg = gget('ln_hurt_group');
check(`injuries at a club: one message, each with their time ("${ghg[0]?.body}")`, ghg.length === 1 && /about 4 weeks/.test(ghg[0].body) && /about 12 days/.test(ghg[0].body), ids(got));
const gwg = gget('ln_waivers_group')[0];
check(`waivers: one message with a list to claim from (${gwg?._choices?.length})`, gwg && gwg._choices?.length >= 1 && gwg._raw.onYes === 'ln_claim' && gwg._gmReason === 'roster' && gwg._choices.every(c => /^Claim /.test(c.label)), ids(got));
const gmg = gget('ln_market_group')[0];
check(`released: one message with a list to sign from (${gmg?._choices?.length})`, gmg && gmg._choices?.length >= 1 && gmg._raw.onYes === 'ln_sign' && gmg._choices.every(c => /^Sign /.test(c.label) && /a year/.test(c.sub)), ids(got));
const gcg = gget('ln_contracts')[0];
check(`ended contracts: signable (${gcg?._choices?.length} to pick from)`, gcg && gcg._choices?.length >= 1 && gcg._raw.onYes === 'ln_sign' && gcg._gmReason === 'roster', ids(got));
check('…each group a decision for the GM\'s reason', [gwg, gmg, gcg].every(x => x && isDecision(x) && gmReason(x)?.reason));
// the pick: claim and sign the one the GM taps
T += 3 * H; clock.set(T); CE.releaseDueCards();
const inbox = (c) => CE.getInbox().find(x => x.instanceId === c.instanceId);
// r429 §122.327 never a drop the GM didn't name: a full side lists who goes, and a plain yes is no answer
if (gwg && inbox(gwg)) {
  const full = gwg._choices.some(c => c.key.includes('|'));
  check('a full side offers each way in with who goes ("sign — waive")', !full || gwg._choices.filter(c => c.key.includes('|')).every(c => /waive/.test(c.label)));
  const before = JSON.stringify(S().userTeam.rosterIds);
  CE.resolve(gwg.instanceId, 'yes');
  check('a plain yes (no pick) is no answer: the card stays open and nobody is dropped', !inbox(gwg).resolved && JSON.stringify(S().userTeam.rosterIds) === before);
}
if (gwg && inbox(gwg)) {
  const pick = gwg._choices.at(-1).key.split('|')[0];
  CE.resolve(gwg.instanceId, 'yes', { pick: gwg._choices.at(-1).key });
  check(`a claim on the player picked (${S().players[pick].name})`, !!S().players[pick]._userClaim || S().players[pick].teamId === 'user', JSON.stringify(Object.keys(S().players[pick]).filter(k => /claim/i.test(k))));
} else check('the waivers message reached the inbox', false);
if (gmg && inbox(gmg)) {
  const pick = gmg._choices[0].key.split('|')[0];
  CE.resolve(gmg.instanceId, 'yes', { pick: gmg._choices[0].key });
  check(`a signing of the player picked (${S().players[pick].name})`, S().players[pick].teamId === 'user');   // (in transit to us)
} else check('the release message reached the inbox', false);
if (gcg && inbox(gcg)) {
  const pk = gcg._choices.find(c => S().players[c.key.split('|')[0]].group === 'freeAgent' && (!c.key.includes('|') || (S().userTeam.rosterIds || []).includes(c.key.split('|')[1])))?.key, pick = pk?.split('|')[0];
  if (pick) { CE.resolve(gcg.instanceId, 'yes', { pick: pk }); check(`an ended contract's player signed (${S().players[pick].name})`, S().players[pick].teamId === 'user'); }
  else check('an ended-contract player was still there to sign', false);
} else check('the contracts message reached the inbox', false);
// only one of a group left: the single message
SM.mutate(s => { for (const p of gSign.slice(0, 2)) logMove(s, p.id, 'signed', { to: team(3), years: 1 }, mark()); });
SM.mutate(s => { s.players[gSign[1].id].teamId = team(2); });
got = sweep();
check('a group with one left reads as a single message', got.some(x => x.cardId === 'ln_signed' && x._targetPlayerId === gSign[0].id) && !got.some(x => x.cardId === 'ln_signed_group'), ids(got));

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
