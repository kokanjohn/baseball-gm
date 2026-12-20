// DEV/TEST ONLY — r427 §122.325 how many league-news messages a Hardcore year brings, by kind and by day.
import { clock, seedRandom } from './shims.js';
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame, advanceClock } from '../../engine/GameEngine.js';
import { PHASE, OFFSEASON_DAYS } from '../../data/constants.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { liveUntil } from './drive.mjs';
const DAY = 86_400_000;
for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(4273); clock.set(Date.UTC(2026, 10, 16, 15));
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'hardcore' });
const came = [];
const off = watchEntry((via, where, cards) => { if (where === 'inbox') for (const x of cards) if (x._leagueNews) came.push({ id: x.cardId, at: x.arrivedAtMs, phase: SM.get().phase }); });
const days = Number(process.argv[2] || 400);
await liveUntil(clock.get() + days * DAY, { onStep: () => { for (const x of CE.getInbox()) if (!x.resolved && x._leagueNews) { try { CE.resolve(x.instanceId, 'no'); } catch { /* */ } } } });
const hour = () => { clock.advance(3600_000); advanceClock(clock.get()); CE.releaseDueCards(); for (const x of CE.getInbox()) if (!x.resolved && x._leagueNews) { try { CE.resolve(x.instanceId, 'no'); } catch { /* */ } } };
for (let g = 0; g < 200 && SM.get().phase !== PHASE.SEASON_SUMMARY && SM.get().phase !== PHASE.OFFSEASON; g++) hour();
for (let g = 0; g < 24 * (OFFSEASON_DAYS + 4); g++) hour();   // the winter, hour by hour
off?.();
const kinds = {}, byDay = {}, byPhase = {};
for (const x of came) { kinds[x.id] = (kinds[x.id] || 0) + 1; const k = new Date(x.at).toDateString(); byDay[k] = (byDay[k] || 0) + 1; byPhase[x.phase] = (byPhase[x.phase] || 0) + 1; }
const v = Object.values(byDay).sort((a, b) => a - b);
console.log(`${came.length} messages over ${days} days:`, kinds);
console.log('by phase', byPhase);
console.log(`per day with any: median ${v[Math.floor(v.length / 2)]}, 90th ${v[Math.floor(v.length * 0.9)]}, max ${v.at(-1)}; ${v.length} days`);
console.log('busiest', Object.entries(byDay).sort((a, b) => b[1] - a[1]).slice(0, 5));
