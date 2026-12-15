/**
 * tools/harness/check-results.mjs
 * DEV/TEST ONLY — r329 §122.230 the results of the GM's decisions, as decisions (§122.228's choice 2):
 *   - Results.asResult / step: a result offers its real next step (another round of the work, more position work, more
 *     sim games, into the rotation, shop the player, star one who left) or tells the player well done; the other
 *     answer is Thank You (warms the sender) or a way to move on worded to the situation, in versions.
 *   - The actions: result_option (praise's morale is the card's, shop schedules the scouting director's reply, star
 *     stars), Thank You warming the physician (a relationship of its own now).
 *   - Played (90 days, the GM answering some): the callbacks, the work, teaching and sim-game reports, the rehab's
 *     midway word and setback, an event's wrap-up all arrive as decisions, each the GM's for a reason; none a notice.
 *   node tools/harness/check-results.mjs [days=90]
 */
import { changeAtmosphere } from '../../engine/Atmosphere.js';
// r388 §122.288 what a change leaves the park at, by the atmosphere's rules (the curve, spring's half, the carry)
const atmoAfter = (st, deltas) => { const t = { phase: st.phase, userTeam: { atmosphere: st.userTeam.atmosphere ?? 50, _atmoCarry: st.userTeam._atmoCarry || 0 } }; for (const d of [].concat(deltas)) changeAtmosphere(t, d); return t.userTeam.atmosphere; };
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { getInbox, resolve as resolveCard } from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { asResult, step, MOVE_ON, THANK_YOU } from '../../engine/Results.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { isDecision, gmReason } from '../../engine/GmLine.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '90', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
const S = () => SM.get();

seedRandom(5);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });

console.log('The shape');
{
  const news = { subject: 'x', body: 'y', yesLabel: 'Got It', noLabel: null, autoResolve: 'yes', _news: true, yesEffect: { morale: 1 }, _raw: { _relYes: { pl_nm: 1 } } };
  const a = asResult(news, { yes: step('praise', { name: 'Kim' }), no: { thanks: 'manager' } });
  check('well done or Thank You: a decision, no recommendation, lapses with nothing', isDecision(a) && a.noLabel === THANK_YOU && a.autoResolve === 'skip' && a._noRec && !a._news
    && a._raw.onNo === 'report_thanks' && a._thanks?.staff === 'manager');
  check('…well done lifts the room (+1 morale), Thank You does nothing else', a.yesEffect.morale === 1 && Object.keys(a.noEffect).length === 0);
  const w = asResult(news, { yes: step('work', { name: 'Kim', costK: 15, raw: { skill: 'contact', owner: 'hittingCoach', gain: 2 } }), no: { label: MOVE_ON.work } });
  check('another round of the work: its price, its coach, its skill; or move on', w.yesLabel.includes('$15K') && w._budgetCost === 15 && w._raw.onYes === 'coach_work'
    && w._raw._workSkill === 'contact' && w._raw._workOwner === 'hittingCoach' && MOVE_ON.work.includes(w.noLabel) && w._raw.onNo === null && !w.yesEffect.morale);
  check('the moving-on words come in versions for each situation', Object.values(MOVE_ON).every(xs => xs.length >= 3 && new Set(xs).size === xs.length));
  const steps = ['praise', 'shop', 'star', 'work', 'teach', 'sim', 'rotation'].map(k => step(k, { name: 'Kim', raw: { pos: 'SS' } }));
  check('every step has its action, and versions of its label', steps.every(x => x && x.onYes && CARD_ACTIONS[x.onYes] && Array.isArray(x.label) && x.label.length >= 2));
}

console.log('\nThe actions');
{
  const d = structuredClone(S());
  const mine = d.userTeam.rosterIds.map(id => d.players[id]).find(Boolean);
  const theirs = Object.values(d.players).find(p => p.teamId && p.teamId !== 'user');
  const shop = CARD_ACTIONS.result_option.apply(d, { _resultOpt: 'shop', _targetPlayerId: mine.id }, 1000);
  check('shop: the scouting director calls around about the player (a Compose reply)', shop[0]?.type === 'SCHEDULE_COMPOSE' && shop[0].topic === 'sc_shop' && shop[0].arg.playerId === mine.id);
  check('…only for one of ours', !CARD_ACTIONS.result_option.feasible(d, { _resultOpt: 'shop', _targetPlayerId: theirs.id }) && CARD_ACTIONS.result_option.feasible(d, { _resultOpt: 'shop', _targetPlayerId: mine.id }));
  CARD_ACTIONS.result_option.apply(d, { _resultOpt: 'star', _targetPlayerId: theirs.id }, 1000);
  check('star: a player who left goes on the starred list', d.starred?.[theirs.id] === 1000);
  d.userTeam.physicianRelationship = 50;
  CARD_ACTIONS.report_thanks.apply(d, { _thanks: { staff: 'physician' } }, 0);
  check('Thank You warms the Team Physician (a relationship of its own)', d.userTeam.physicianRelationship === 51);
}

console.log('\nFlavor and briefings (r330 §122.231)');
{
  const { OFFDAY_POOL, ROAD_POOL } = await import('../../data/cards-away.js');
  const { WINTER_POOL } = await import('../../data/cards-winter.js');
  const { RIVAL_POOL } = await import('../../data/cards-rivals.js');
  const { partsProblems } = await import('../../engine/MessageParts.js');
  const all = [...OFFDAY_POOL, ...ROAD_POOL, ...WINTER_POOL, ...RIVAL_POOL];
  const by = (id) => all.find(d => d.id === id);
  check('pure filler retired: a quiet day, the off-day clubhouse work, clean-out day', ['odn1', 'odn3', 'wtn_cleanout'].every(id => by(id)?._retired));
  const made = ['odn2', 'rdn1', 'rdn2', 'riv_new', 'riv_series'].map(by);
  check('the letters (a visit or a reply), our fans on the road (a meetup), a road feature (framed, or shared), the rivals\' words: decisions',
    made.every(d => d && !d._toastOnly && d._result && isDecision(d) && gmReason(d).reason && d.autoResolve === 'skip'));
  check('…each whole in parts (what happened, what follows)', made.every(d => !partsProblems(d).length), made.flatMap(d => partsProblems(d)).slice(0, 3).join('; '));
  const d = structuredClone(S()), club = d.leagueTeams[0].id;
  const r0 = d.leagueTeams[0].rapport ?? d.userTeam.gmRelationships?.[club]?.rapport ?? 0;
  const before = JSON.stringify(d.userTeam.gmRelationships?.[club] || {});
  CARD_ACTIONS.rival_word.apply(d, { _aroundClubId: club, _rivalWord: 'call' }, 0);
  const a0 = d.userTeam.atmosphere ?? 50, wantA = atmoAfter(d, 2);
  CARD_ACTIONS.rival_word.apply(d, { _aroundClubId: club, _rivalWord: 'press' }, 0);
  check('a call to their GM moves rapport; the press lifts the crowd', JSON.stringify(d.userTeam.gmRelationships?.[club] || {}) !== before && (d.userTeam.atmosphere ?? 50) === wantA);
}

console.log('\nConsequences (r331 §122.232)');
{
  const d = structuredClone(S());
  d.userTeam.ownerTrust = 50;
  CARD_ACTIONS.result_option.apply(d, { _resultOpt: 'wx_standing', choice: 'yes' }, 0);
  check('the owner on our weather calls: standing orders for the crew', d.userTeam.wxStanding === true);
  CARD_ACTIONS.result_option.apply(d, { _resultOptNo: 'owner_own', choice: 'no' }, 0);
  check('…or own it with the owner (a little trust back)', d.userTeam.ownerTrust === 51);
  CARD_ACTIONS.result_option.apply(d, { _resultOpt: 'owner_plan', choice: 'yes' }, 0);
  check('a missed payroll cut: a plan for the owner (+2)', d.userTeam.ownerTrust === 53);
  d.userTeam.wins = 10; d.userTeam.losses = 20;
  CARD_ACTIONS.result_option.apply(d, { _resultOptNo: 'owner_stand', choice: 'no' }, 0);
  check('…or stand by the roster: a losing record costs more (−2)', d.userTeam.ownerTrust === 51);
  const club = d.leagueTeams[0].id, before = JSON.stringify(d.userTeam.gmRelationships?.[club] || {});
  CARD_ACTIONS.rival_word.apply(d, { _aroundClubId: club, _rivalWord: 'wish' }, 0);
  check('wishing a traded player well, publicly: their new club notices', JSON.stringify(d.userTeam.gmRelationships?.[club] || {}) !== before);
  const { WINTER_POOL } = await import('../../data/cards-winter.js');
  const w = WINTER_POOL.find(x => x.id === 'wtn_checkin');
  check('the manager\'s winter check-in: a call from the GM too, or Thank You', w && isDecision(w) && w.noLabel === 'Thank You' && w.onNo === 'report_thanks' && w._thanks?.staff === 'manager');
}

console.log(`\nPlayed (${DAYS} days, the GM answering some)`);
{
  const got = new Map();
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (c?.instanceId && !got.has(c.instanceId)) got.set(c.instanceId, { ...c }); });
  const answered = new Set();
  await liveUntil(clock.get() + DAYS * DAY, { onStep: () => {
    for (const c of getInbox()) {
      if (answered.has(c.instanceId) || c.resolved || c.isCompose) continue;
      answered.add(c.instanceId);
      if (Math.random() < 0.7) try { resolveCard(c.instanceId, Math.random() < 0.6 ? 'yes' : 'no', { pick: c._choices?.[0]?.key }); } catch { /* */ }
    }
  } });
  const all = [...got.values()];
  const RESULT = /^(cb_|teach_report$|sim_report$|rehab_mid$|rehab_setback$|work_report$|ev_done$|riv_new$|riv_series$|odn2$|rdn[12]$|sit_milestone$|as_selected$|retire_plan$)/;
  const res = all.filter(c => RESULT.test(c.cardId || ''));
  const kinds = [...new Set(res.map(c => c.cardId))];
  const notices = res.filter(c => !isDecision(c));
  check(`the results arrive as decisions (${res.length}: ${kinds.join(', ')})`, res.length >= 10 && kinds.length >= 4 && notices.length === 0, notices.slice(0, 3).map(c => `${c.cardId}: ${c.subject}`).join('; '));
  const noReason = res.filter(c => !gmReason(c).reason);
  check('each the GM\'s for a reason', noReason.length === 0, noReason.map(c => c.cardId).join(', '));
  const bad = res.filter(c => c._result && !(c.noLabel === THANK_YOU ? (c._thanks?.staff || c.party) : Object.values(MOVE_ON).flat().includes(c.noLabel) || c._eventStep === 'done'));
  check('the other answer (a result made a decision; the ones that were already, as they were): Thank You (to someone), or moving on in the situation\'s words', bad.length === 0, bad.slice(0, 3).map(c => `${c.cardId}: ${c.yesLabel}/${c.noLabel}`).join('; '));
  const broken = res.filter(c => /undefined|NaN|null|\[object|\{[a-z_]+\}/.test(`${c.subject} ${c.body} ${c.yesLabel} ${c.noLabel}`));
  check('the words are whole', broken.length === 0, broken.slice(0, 2).map(c => `${c.yesLabel}/${c.noLabel}: ${c.body.slice(0, 120)}`).join(' || '));
  const labels = new Set(res.map(c => c.yesLabel));
  check(`the steps' labels vary (${labels.size} different)`, labels.size >= 5);
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
