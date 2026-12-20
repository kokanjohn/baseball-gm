/**
 * tools/harness/check-player-moves.mjs — r425 §122.323 every player keeps a record of their moves, whichever club
 * (PlayerLog.logMove, p.moves), shown in the player card's History (historyOf, moveText):
 *   - a CPU club's signing, and the player it let go to waivers; waivers cleared or claimed;
 *   - a trade (both players, both ways); our signing;
 *   - the winter's: a contract ending, a release, a winter signing, a re-signing, leaving for another league, retiring;
 *   - the words name the clubs and never a weekday; the record is kept to MOVES_CAP.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { cpuFreeAgentLook, applyDue } from '../../engine/TransactionEngine.js';
import { queueTrade } from '../../engine/TradeEngine.js';
import { sign as signFA } from '../../engine/FreeAgency.js';
import { releaseToFreeAgency, departLeague, signFreeAgent, applyResign } from '../../engine/OffseasonEngine.js';
import { historyOf, moveText, logMove, MOVES_CAP } from '../../engine/PlayerLog.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };
const DAY = 86_400_000;
const S = () => SM.get(), P = (id) => S().players[id];
const last = (id) => (P(id)?.moves || []).at(-1);
const said = (id) => { const m = last(id); return m ? moveText(S(), m) : ''; };

seedRandom(425);
await startNewGame({ archetypeId: 'contender', gmName: 'Pat Quill', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
const t0 = clock.get();

console.log('\nIn season');
let ev = [];
for (let d = 0; d < 3 && !ev.some(e => e.type === 'CPU_SIGNED'); d++) SM.mutate(s => { ev = cpuFreeAgentLook(s, t0 + d * DAY); });
const signed = ev.find(e => e.type === 'CPU_SIGNED');
check(`a club's signing: "${said(signed?.playerId)}"`, !!signed && last(signed.playerId)?.kind === 'signed' && last(signed.playerId).to === signed.teamId && /^Signed with \S/.test(said(signed.playerId)));
const waived = ev.find(e => e.type === 'WAIVED');
check(`…and the player it let go: "${said(waived?.playerId)}"`, !!waived && last(waived.playerId)?.kind === 'waived' && /^Placed on waivers by \S/.test(said(waived.playerId)));
// the waiver window passes: claimed or cleared
for (let d = 1; d <= 5; d++) { const at = t0 + d * DAY; clock.set(at); SM.mutate(s => { applyDue(s, at); }); }
const after = last(waived?.playerId);
check(`…the waivers settle: "${said(waived?.playerId)}"`, !!after && ['claimed', 'cleared'].includes(after.kind));

// a trade with a club: each player, each way
const club = S().leagueTeams[0];
const theirs = club.rosterIds.map(P).find(p => p && !['SP', 'RP'].includes(p.position));
const ours = S().userTeam.rosterIds.map(P).find(p => p && !['SP', 'RP'].includes(p.position) && p.id !== theirs?.id);
const tAt = clock.get() + 1000;
SM.mutate(s => { s.transactions = [...(s.transactions || []), { ...queueTrade({ incomingIds: [theirs.id], outgoingIds: [ours.id] }, club.id, tAt), effectiveAt: tAt }]; });
clock.set(tAt + 1000); SM.mutate(s => { applyDue(s, tAt + 1000); });
check(`a trade, theirs: "${said(theirs.id)}"`, last(theirs.id)?.kind === 'traded' && last(theirs.id).to === 'user' && last(theirs.id).from === club.id);
check(`…ours: "${said(ours.id)}"`, last(ours.id)?.kind === 'traded' && last(ours.id).to === club.id && last(ours.id).from === 'user');

const fa = (S().freeAgentPool || []).map(P).find(p => p && p.group === 'freeAgent' && !p.isInjured && (p.ovr || 0) < 60);
const drop = S().userTeam.rosterIds.map(P).filter(p => p && ['SP', 'RP'].includes(p.position) === ['SP', 'RP'].includes(fa.position)).sort((a, b) => a.ovr - b.ovr)[0];
SM.mutate(s => { signFA(s, fa.id, clock.get(), drop.id); });
check(`our signing: "${said(fa.id)}"`, last(fa.id)?.kind === 'signed' && last(fa.id).to === 'user');

console.log('\nThe winter');
const W = S().leagueTeams[1], w = W.rosterIds.map(P).filter(Boolean);
const at = clock.get() + DAY;
SM.mutate(s => {
  releaseToFreeAgency(s, w[0].id, at);                                // a contract ended
  releaseToFreeAgency(s, w[1].id, at, { reason: 'released' });        // let go
  departLeague(s, w[2].id, at, 'abroad');
  signFreeAgent(s, w[0].id, S().leagueTeams[2].id, at + 1000);        // signs elsewhere
});
check(`a contract ended: "${moveText(S(), P(w[0].id).moves.at(-2))}"`, P(w[0].id).moves.at(-2)?.kind === 'free_agent' && /^Contract with \S.* ended; became a free agent$/.test(moveText(S(), P(w[0].id).moves.at(-2))));
check(`…and a winter signing: "${said(w[0].id)}"`, last(w[0].id)?.kind === 'signed' && /\(\d+ years?\)$/.test(said(w[0].id)));
check(`a release: "${said(w[1].id)}"`, last(w[1].id)?.kind === 'released');
check(`another league: "${said(w[2].id)}"`, last(w[2].id)?.kind === 'abroad');
const mine = S().userTeam.rosterIds.map(P).find(Boolean);
SM.mutate(s => { applyResign(s, mine.id, at + 2000); });
check(`a re-signing: "${said(mine.id)}"`, last(mine.id)?.kind === 'resigned' && /^Re-signed with /.test(said(mine.id)));

console.log('\nOn the player card');
const h = historyOf(S(), P(w[0].id));
check(`in the History, newest first (${h.filter(x => x.kind === 'move').map(x => x.text).join(' · ')})`, h.filter(x => x.kind === 'move').length >= 2 && h[0].at >= h.at(-1).at);
SM.mutate(s => { for (let i = 0; i < MOVES_CAP + 10; i++) logMove(s, w[3].id, 'traded', { to: 'user', from: W.id }, at + i); });
check(`kept to the last ${MOVES_CAP}`, P(w[3].id).moves.length === MOVES_CAP);
const all = Object.values(S().players).flatMap(p => (p.moves || []).map(m => moveText(S(), m)));
check(`every move has words, none a weekday (${all.length})`, all.every(t => t && !/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(t)));

console.log(fail ? `\n${fail} FAILED — ${pass} passed` : `\nALL PASSED — ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
