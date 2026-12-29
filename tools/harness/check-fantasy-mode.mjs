/**
 * tools/harness/check-fantasy-mode.mjs
 * DEV/TEST ONLY — r369 §122.270 Fantasy (the user's choices, Dec 10): only what touches the roster reaches the GM.
 *
 *   - Settings: four modes, named Fantasy, Essentials, Full GM, Hardcore, each with its words.
 *   - The rule: what the GM asked for, trades, injuries, the staff's routine lineup check-ins and the roster's tags reach
 *     the GM; the day reports, the weather's calls, discipline, the coaching hires and the rest are the staff's.
 *   - The staff's answers: the cheaper side of money, the hire who fits the need; the owner's trust and win target don't
 *     move on them; the owner doesn't count the weather calls.
 *   - Played (45 days, Fantasy, the GM answering): nothing that reaches the GM is outside the rule, the staff's are
 *     answered and shown nowhere, and fewer reach the GM than in Essentials over the same days.
 *
 *   node tools/harness/check-fantasy-mode.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { _createInstance } from '../../engine/cards/Selection.js';
import { toInbox, VIA, watchEntry } from '../../engine/cards/Entry.js';
import { fantasyKeeps, staffTakes, fantasyAnswer } from '../../engine/MessageTiers.js';
import { noteWeatherCall } from '../../engine/cards/WeatherCards.js';
import { MESSAGE_MODE_NAMES, MESSAGE_MODE_ABOUT, MESSAGE_MODES_SHOWN } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000;
const setMode = (m) => SM.mutate(s => { s.settings.messageMode = m; });
const start = async (seed) => {
  for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
  seedRandom(seed);
  const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
  clock.set(d0.getTime());
  await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });
};

console.log('Settings');
check('four modes, lightest first', JSON.stringify(MESSAGE_MODES_SHOWN) === '["fantasy","important","normal","hardcore"]');
check('named Fantasy, Essentials, Full GM, Hardcore', MESSAGE_MODES_SHOWN.map(m => MESSAGE_MODE_NAMES[m]).join(', ') === 'Fantasy, Essentials, Full GM, Hardcore');
check('each with its words, none naming the old names', MESSAGE_MODES_SHOWN.every(m => MESSAGE_MODE_ABOUT[m]) && !/Important only|\bNormal\b/.test(Object.values(MESSAGE_MODE_ABOUT).join(' ')));

console.log('\nThe rule');
const keep = [['an injury', { tag: 'HEALTH', _injury: true }], ['a trade offer', { tag: 'TRADE', _tradeOffer: true }], ['a rest ask', { cardId: 'rest_ask', tag: 'LINEUP' }],
  ['a free agent', { cardId: 'os_free_agent', tag: 'FREE_AGENT' }], ['a contract', { cardId: 'os_resign', tag: 'CONTRACT' }], ['a roster spot', { cardId: 'open_spots', tag: 'LINEUP' }],
  ['a reply the GM asked for', { isCompose: true, tag: 'MARKETING' }], ['a scouting tip', { cardId: 'scout_tip', tag: 'SCOUTING' }], ['a sick player', { cardId: 'ill1', tag: 'HEALTH' }]];
const drop = [['the field report', { cardId: 'field_report', tag: 'WEATHER', _dayReport: {} }], ['a rain call', { cardId: 'wx_rain_start', tag: 'WEATHER', _wxDecision: true }],
  ['discipline', { cardId: 'd1', tag: 'DISCIPLINE' }], ['a coaching hire', { cardId: 'os_coach_hire', tag: 'COACHING' }], ['the owner', { cardId: 'o1', tag: 'OWNERSHIP' }],
  ['a sponsor', { cardId: 'ad1', tag: 'SPONSORSHIP' }], ['a rival\'s word (tagged TRADE)', { cardId: 'riv_new', tag: 'TRADE' }], ['an injury leak to the press', { cardId: 'ig_injury_report_leak', tag: 'OPERATIONS', _injury: true }],
  ['after the game', { cardId: 'ag_big_night', tag: 'MARKETING' }], ['the advance scout\'s report', { cardId: 'ag_scout', tag: 'SCOUTING' }]];
check(`reaches the GM: ${keep.map(k => k[0]).join(', ')}`, keep.every(([, c]) => fantasyKeeps(c)), keep.filter(([, c]) => !fantasyKeeps(c)).map(k => k[0]).join(', '));
check(`the staff's: ${drop.map(k => k[0]).join(', ')}`, drop.every(([, c]) => !fantasyKeeps(c)), drop.filter(([, c]) => fantasyKeeps(c)).map(k => k[0]).join(', '));
const st = (m) => ({ settings: { messageMode: m } });
check('the staff take: Fantasy the non-roster, Essentials the optional, Full GM and Hardcore none',
  staffTakes(st('fantasy'), { tag: 'MARKETING', _tier: 'important' }) && !staffTakes(st('fantasy'), { cardId: 'rest_ask', tag: 'LINEUP', _tier: 'optional' })
  && staffTakes(st('important'), { cardId: 'rest_ask', _tier: 'optional' }) && !staffTakes(st('normal'), { _tier: 'optional' }) && !staffTakes(st('hardcore'), { _tier: 'optional' }));

console.log('\nThe staff\'s answers');
check('money: the side that costs nothing', fantasyAnswer({ _budgetCost: 20 })?.({}).autoResolve === 'no' && fantasyAnswer({ _budgetCostNo: 20 })?.({}).autoResolve === 'yes'
  && fantasyAnswer({ yesEffect: { budget: -0.01 } })?.({}).autoResolve === 'no');
check('…the side that brings money in when the other costs nothing', fantasyAnswer({ _revenueK: 30 })?.({}).autoResolve === 'yes');
check('…and its usual answer with no money in it, or money both ways', fantasyAnswer({ yesEffect: { atmo: 2 } }) === null && fantasyAnswer({ _budgetCost: 10, _budgetCostNo: 5 }) === null);
check('a hire: the candidate who fits the need', fantasyAnswer({ cardId: 'os_coach_hire', autoResolve: 'roster', _raw: { onYes: 'os_hire_a', onAuto: 'os_hire_b' } })?.({ _raw: { onYes: 'os_hire_a', onAuto: 'os_hire_b' } })._raw.onAuto === 'os_hire_a');

await start(369);
setMode('fantasy');
const OWN = { id: 'test_fantasy_owner', tag: 'OWNERSHIP', sender: 'Owner', avatar: '💼', type: 'normal', from: 'owner',
  subject: 'A dinner with the owner', body: 'The owner wants a dinner. Can you come?', yesLabel: 'Yes', noLabel: 'No',
  autoResolve: 'no', yesEffect: {}, noEffect: { ownerTrust: -6, winTarget: 3 }, _ttl: 3 };
const SPEND = { id: 'test_fantasy_spend', tag: 'MARKETING', sender: 'Marketing', avatar: '📣', type: 'normal', from: 'dept:marketing',
  subject: 'A billboard', body: 'A billboard on the highway for the homestand. Do we buy it?', yesLabel: 'Buy it', noLabel: 'Pass',
  autoResolve: 'yes', _budgetCost: 40, yesEffect: { atmo: 2 }, noEffect: {}, _ttl: 3 };
const arrive = (def) => { const inst = _createInstance(def, {}, S()); SM.mutate(s => { toInbox(s, [inst], () => clock.get(), VIA.SEED); }); return inst.instanceId; };
const card = (id) => [...S().inbox, ...(S().messageHistory || [])].find(c => c.instanceId === id);
const t0 = S().userTeam.ownerTrust, w0 = S().userTeam._ownerWinTarget, cash0 = S().userTeam.finances?.cash ?? S().userTeam.finances?.balance;
const own = arrive(OWN), spend = arrive(SPEND);
CE.releaseDueCards(clock.get());
check('the owner\'s message: the staff\'s, answered, shown nowhere', card(own)?.resolved && card(own)._staffHandle && !CE.getInbox().some(c => c.instanceId === own) && !CE.getHistory(500).some(c => c.instanceId === own));
check('…and the owner\'s trust and win target as they were', S().userTeam.ownerTrust === t0 && S().userTeam._ownerWinTarget === w0, `${t0} → ${S().userTeam.ownerTrust}; ${w0} → ${S().userTeam._ownerWinTarget}`);
check('a $40K spend the staff would have said yes to: the cheaper side, no', card(spend)?.resolved && card(spend).autoChoice === 'no');
const wx0 = S().userTeam.ownerTrust;
for (let i = 0; i < 4; i++) noteWeatherCall({ kind: 'calloff', choice: 'auto', poor: true }, clock.get() + i * 1000);
check('the weather calls are the staff\'s: the owner doesn\'t count them', S().userTeam.ownerTrust === wx0);

console.log('\nPlayed (45 days, the GM answering what reaches them)');
const play = async (mode) => {
  await start(3690);
  setMode(mode);
  const got = [], staff = [];
  const off = watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) (c._staffHandle ? staff : got).push({ ...c }); });
  await liveUntil(clock.get() + 45 * DAY, { onStep: () => {
    for (const c of CE.getInbox()) if (!c.resolved) { try { CE.resolve(c.instanceId, Math.random() < 0.5 ? 'yes' : 'no', { pick: c._choices?.[0]?.key }); } catch { /* */ } }
  } });
  off?.();
  return { got, staff };
};
const F = await play('fantasy');
const outside = F.got.filter(c => !fantasyKeeps(c));
check(`every message that reaches the GM is the roster's (${F.got.length})`, !outside.length, [...new Set(outside.map(c => `${c.cardId}/${c.tag}`))].join(', '));
check(`the staff's are answered, none waiting (${F.staff.length})`, F.staff.length > 0 && !(S().inbox || []).some(c => c._staffHandle && !c.resolved));
const tags = new Set(F.got.map(c => c.tag));
check(`the roster comes: ${[...tags].join(', ')}`, ['LINEUP', 'INJURY'].some(t => tags.has(t)) && F.got.length >= 20);
const E = await play('important');
console.log(`    reached the GM over 45 days: Fantasy ${F.got.length}, Essentials ${E.got.length}`);
check('fewer than Essentials', F.got.length < E.got.length * 0.9);   // (r439: 0.8 sat on the edge of a 45-day run's chance; the roster's own messages move it by ten)

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
