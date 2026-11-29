/**
 * tools/harness/check-league-and-partners.mjs
 * DEV/TEST ONLY — r305 §122.198 (the design: §122.197).
 *
 *   - "Around the league" from what really happened: a trade between two other clubs gets Scouting's note only when
 *     no other message came of it and there's a reason it matters (a division rival, our next opponent, a club we
 *     have history with, a player we were watching); at most one in `newsGapMs`; none for a trade that doesn't touch
 *     us. The old invented one (bg11) is retired.
 *   - One TV network and one national outlet a save: every message names the remembered broadcaster and outlet
 *     (not a new pick each time), and carries it as its party (remembered).
 *   - The alumni remember: the Legends Night and the pledge drive carry the alumni as their party, in parts.
 *   - The DFA message (s5 merged into b2): a free claim while a veteran is on waivers; a signing once released.
 *
 *   node tools/harness/check-league-and-partners.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as CE from '../../engine/CardEngine.js';
import { _leagueTradeCards } from '../../engine/cards/LeagueTradeCards.js';
import { leagueNorms } from '../../engine/LeagueTrades.js';
import { partyName } from '../../engine/Memory.js';
import { DECISIONS_POOL, BETWEEN_GAMES_POOL } from '../../data/cards-pool.js';
import { LEAGUE_TRADES, PHASE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;
const GEN = /\b(he|him|his|she|her|hers|guys?|men|man)\b/i;

seedRandom(3051);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const g0 = S().schedule.find(g => !g.isSpring);
clock.set(g0.gameTime - 30 * DAY);
SM.mutate(s => { s.phase = PHASE.REGULAR_SEASON; });
const base = structuredClone(S());
const reset = () => SM.mutate(s => { for (const k of Object.keys(s)) delete s[k]; Object.assign(s, structuredClone(base)); });

// ── Around the league ──
const clubs = S().leagueTeams;
const div = S().userTeam.divisionId || 'A';
const inDiv = clubs.filter(t => t.divisionId === div), outDiv = clubs.filter(t => t.divisionId !== div);
const hitterOf = (t) => t.rosterIds.map(id => S().players[id]).filter(p => p && !['SP', 'RP'].includes(p.pos)).sort((a, b) => b.ovr - a.ovr)[0];
const lowOf = (t) => t.rosterIds.map(id => S().players[id]).filter(p => p && !['SP', 'RP'].includes(p.pos)).sort((a, b) => a.ovr - b.ovr)[0];
const notes = () => [...(S().inbox || []), ...(S().scheduledCards || [])].filter(c => c.cardId === 'lt_news');
const blockIdeas = (at) => SM.mutate(s => { s.tradeDesk = { ...(s.tradeDesk || {}), lastIdeaMs: at }; });   // (the opportunities aside: this is about the note)
let n = 0;
const trade = (to, from, star, give, at, ovr) => {
  SM.mutate(s => { if (ovr != null) s.players[star.id].ovr = ovr; });
  return _leagueTradeCards({ id: `t${++n}`, league: true, teamId: to.id, fromTeamId: from.id, offer: { incomingIds: [star.id], outgoingIds: [give.id] } }, at);
};
const norms = leagueNorms(S());
let at = clock.get();
blockIdeas(at);
const A = inDiv[0], B = outDiv[0], star = hitterOf(B);
trade(A, B, star, lowOf(A), at, Math.round(norms.h + 6));
const n1 = notes();
check(`a division rival trades for a notable player: Scouting's note (${n1.length})`, n1.length === 1 && n1[0].body.includes(star.name) && /division/.test(n1[0].body) && n1[0].sender === 'Scouting', n1[0]?.body);
check('…gender-neutral, and it names who went the other way', n1.every(c => !GEN.test(c.body)) && n1[0].body.includes(lowOf(A).name) || n1[0]?.body.includes(' for '), n1[0]?.body);
blockIdeas(at + DAY);
trade(inDiv[1] || A, outDiv[1], hitterOf(outDiv[1]), lowOf(inDiv[1] || A), at + DAY, Math.round(norms.h + 6));
check('…a second within the gap: no note', notes().length === 1);

reset(); at = clock.get(); blockIdeas(at);
// two clubs that don't touch us: out of the division, no series soon, no history, nobody we watched, a plain player
const far = outDiv.filter(t => !(S().schedule || []).some(g => g.opponentId === t.id && !g.isSpring && g.gameTime - at < 9 * DAY));
const [C, D] = far;
SM.mutate(s => { s.rivals = {}; s.rivalHistory = {}; });
trade(C, D, hitterOf(D), lowOf(C), at, Math.round(norms.h - 2));
check('a trade that doesn\'t touch us: no note', notes().length === 0);
SM.mutate(s => { s.starred = { [hitterOf(D).id]: at - DAY }; });
const watchedStar = hitterOf(D);
blockIdeas(at); trade(C, D, watchedStar, lowOf(C), at, null);
const n2 = notes();
check(`…but a player we were watching: the note (${n2.length})`, n2.length === 1 && n2[0].body.includes(watchedStar.name) && /watching|on our list/.test(n2[0].body), n2[0]?.body);
const bg11 = [...DECISIONS_POOL, ...BETWEEN_GAMES_POOL].map(e => e.card || e).find(d => d.id === 'bg11');
check('the invented one (bg11) is retired', !!bg11?._retired);

// ── One TV network, one outlet ──
reset();
const tv = partyName(S(), 'broadcaster'), outlet = partyName(S(), 'outlet');
const sent = ['fn3', 'mon_media_winning', 'm2', 'tier_media_feature'].map(id => CE.deliverCardById(id)).filter(Boolean);
const text = (c) => `${c.subject} ${c.preview} ${c.body} ${c.sender}`;
check(`the network is the remembered one, every time (${tv})`, sent.filter(c => /network|documentary|extend|renewal/i.test(text(c))).every(c => c.cardId === 'tier_media_feature' || text(c).includes(tv)),
  sent.map(c => `${c.cardId}: ${c.subject} / ${c.sender}`).join('; '));
const feat = sent.find(c => c.cardId === 'tier_media_feature');
check(`the national outlet is the remembered one (${outlet})`, !!feat && text(feat).includes(outlet), feat && text(feat));
check('…and they carry it as their party (remembered)', sent.every(c => (c._party || c.party || c._raw?.party) === (c.cardId === 'tier_media_feature' ? 'outlet' : 'broadcaster')),
  sent.map(c => `${c.cardId}:${c._party ?? c._raw?.party}`).join(', '));

// ── The alumni ──
const o3 = CE.deliverCardById('o3'), fr2 = CE.deliverCardById('fr2');
check('the Legends Night and the pledge drive: the alumni remember', [o3, fr2].every(c => c && (c._party ?? c._raw?.party) === 'alumni'), [o3, fr2].map(c => c?._party ?? c?._raw?.party).join(','));
check('…in versions, gender-neutral, and the pledge drive names the legend who sent it', [o3, fr2].every(c => !/\{@/.test(c.body) && !GEN.test(c.body)) && fr2.body.includes(fr2.relay || '#'), fr2?.body);

// ── The DFA message ──
reset();
const cpu = clubs[2], vet = lowOf(cpu);   // (one we can afford)
SM.mutate(s => { const p = s.players[vet.id]; p._waivedBy = cpu.id; p.onWaivers = true; p.waiverStartTime = clock.get(); p.teamId = null; s.waiverPool = [vet.id]; });
const w = CE.deliverCardById('b2');
check(`on waivers: a free claim (${w?.subject})`, w?._raw?.onYes === 'waiver_dfa' && w.body.includes(vet.name) && /claim/i.test(w.body), w?.body);
SM.mutate(s => { const p = s.players[vet.id]; p._waivedBy = null; p.onWaivers = false; s.waiverPool = []; p._faFrom = cpu.id; p.group = 'freeAgent'; s.freeAgentPool = [...(s.freeAgentPool || []), vet.id]; });
const r = CE.deliverCardById('b2');
check(`released: a signing (${r?.subject})`, r?._raw?.onYes === 'sign_dfa' && /cleared waivers|unclaimed|Nobody claimed/.test(r.body) && /\$|K|M/.test(r.body), r?.body);
check('…s5 is retired', !!DECISIONS_POOL.map(e => e.card || e).find(d => d.id === 's5')?._retired);

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
