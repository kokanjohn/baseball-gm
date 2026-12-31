/**
 * check-owner-trust (r449 §122.349): every way the owner's trust moves, by the GM's actions and the books, moves it as
 * designed; and the GM is told before (a hint in staff messages; the owner's and Finance's words on the money).
 * (Weather calls, spending in the red, promises, advice and the deadline have their own checks: check-weather-decisions,
 * check-spending, check-promises, check-ask-advice, check-deadline-story.)
 * Run: node tools/harness/check-owner-trust.mjs [days]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { _applySoftEffects } from '../../engine/cards/Resolution.js';
import { applyOwnership } from '../../engine/OffseasonEngine.js';
import { CARD_ACTIONS } from '../../engine/CardActions.js';
import { trustHint, trustAtStake, fromOwner, OWNER_WORDS } from '../../engine/TrustHints.js';
import { deliverOwnerFinanceCard, deliverOwnerStillConcerned } from '../../engine/cards/WeatherCards.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { noteTrust, recentTrust, ownerMoodWord } from '../../engine/TrustLog.js';
import { redSpendNote } from '../../engine/Spending.js';
import { liveUntil } from './drive.mjs';
import { OWNER_TRUST_FX, OWNERSHIP_OFFER, OWNER_ANSWER, TRUST_HINT, OWNER_STAGE } from '../../data/constants.js';

const DAYS = parseInt(process.argv[2] || '90', 10);
let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
seedRandom(4491);
await startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
const base = structuredClone(SM.get());
const fresh = (trust = 60) => { const d = structuredClone(base); d.userTeam.ownerTrust = trust; return d; };
const T = (d) => d.userTeam.ownerTrust;

console.log('An answer\'s effects');
{
  const d = fresh(); _applySoftEffects(d, { ownerTrust: 3 }, 'yes', {});
  check('a yes worth +3 → 63', T(d) === 63, T(d));
  _applySoftEffects(d, { ownerTrust: -4 }, 'no', {});
  check('a no worth −4 → 59', T(d) === 59, T(d));
  const lo = fresh(1); _applySoftEffects(lo, { ownerTrust: -5 }, 'no', {}); const hi = fresh(99); _applySoftEffects(hi, { ownerTrust: 5 }, 'yes', {});
  check('kept between 0 and 100', T(lo) === 0 && T(hi) === 100, `${T(lo)} ${T(hi)}`);
}

console.log('\nThe paydays (the owner\'s mood)');
{
  const mood = (d, excess) => {   // the payroll target set so the strain sits `excess` points over his allowance
    const fin = d.userTeam.finances, allow = Finance.allowance(d), pay = Finance.payrollOf(d);
    for (let k = 0; k < 60; k++) { const s = Finance.strain(d).total - allow; if (Math.abs(s - excess) < 1) break; fin.payrollTarget = Math.max(1, fin.payrollTarget * (1 + (s - excess) / 200)); if (fin.seasonTargets) fin.seasonTargets = null; }
    return Finance.ownerStage(d);
  };
  for (const [stage, ex, fx] of [['content', -5, 0], ['watching', (OWNER_STAGE.watching + OWNER_STAGE.concerned) / 2, 0], ['concerned', (OWNER_STAGE.concerned + OWNER_STAGE.cuts) / 2, OWNER_TRUST_FX.concernedPerPayday], ['cuts', OWNER_STAGE.cuts + 10, OWNER_TRUST_FX.cutsPerPayday]]) {
    const d = fresh(); const got = mood(d, ex);
    if (got !== stage) { check(`a payday with the owner ${stage}`, false, `could not set the stage (got ${got})`); continue; }
    d.userTeam.finances.owner = { ...(d.userTeam.finances.owner || {}), mood: 0, order: null, stage };
    const t0 = T(d); const r = Finance.ownerReview(d, clock.get());
    check(`a payday with the owner ${stage}: trust ${fx >= 0 ? '+' : ''}${fx}`, r.stage === stage && T(d) - t0 === fx, `stage ${r.stage}, ${t0} → ${T(d)}`);
  }
  // the order: met or missed
  for (const met of [true, false]) {
    const d = fresh(); const pay = Finance.payrollOf(d);
    d.userTeam.finances.owner = { stage: 'content', mood: 0, order: { amountK: 1000, fromPayroll: pay + (met ? 1000 : 0), dueAt: clock.get() - 1 }, targetPenalty: 0 };
    d.userTeam.finances.payrollTarget = pay * 3;
    const t0 = T(d); const r = Finance.ownerReview(d, clock.get());
    const fx = met ? OWNER_TRUST_FX.orderMet : OWNER_TRUST_FX.orderMissed;
    check(`a cut order ${met ? 'met' : 'missed'}: trust ${fx > 0 ? '+' : ''}${fx}`, r.orderResult?.met === met && T(d) - t0 === fx, `${t0} → ${T(d)}`);
  }
  // red ink at the season's end
  const d = fresh(); d.userTeam.finances.funds = -(d.userTeam.finances.payrollTarget * 0.1);
  const t0 = T(d); Finance.seasonEndReview(d, clock.get());
  check(`a season ending 10% in the red: trust ${-5}`, T(d) - t0 === -5, `${t0} → ${T(d)}`);
  const e = fresh(); e.userTeam.finances.funds = -(e.userTeam.finances.payrollTarget * 0.6); const e0 = T(e); Finance.seasonEndReview(e, clock.get());
  check(`deep in the red: no more than ${OWNER_TRUST_FX.redInkMax}`, T(e) - e0 === OWNER_TRUST_FX.redInkMax, `${e0} → ${T(e)}`);
}

console.log('\nThe ownership offer and the owner\'s answers');
{
  const offer = { payrollTarget: 100000 };
  for (const [mode, fx] of [['accept', 0], ['push', OWNERSHIP_OFFER.pushTrust], ['auto', OWNERSHIP_OFFER.autoTrust]]) {
    const d = fresh(); const t0 = T(d); applyOwnership(d, offer, mode);
    check(`the offer, ${mode}: trust ${fx}`, T(d) - t0 === fx, `${t0} → ${T(d)}`);
  }
  const act = CARD_ACTIONS.result_option || CARD_ACTIONS.resultOption;
  if (act?.apply) for (const [k, fx, wl] of [['owner_own', OWNER_ANSWER.own, [5, 5]], ['owner_plan', OWNER_ANSWER.plan, [5, 5]], ['owner_stand', OWNER_ANSWER.standWin, [6, 4]], ['owner_stand', OWNER_ANSWER.standLose, [4, 6]]]) {
    const d = fresh(); [d.userTeam.wins, d.userTeam.losses] = wl; const t0 = T(d);
    act.apply(d, { choice: 'yes', _resultOpt: k }, clock.get());
    check(`the owner's answer ${k}${k === 'owner_stand' ? ` at ${wl.join('–')}` : ''}: trust ${fx}`, T(d) - t0 === fx, `${t0} → ${T(d)}`);
  }
  else check('the owner\'s answers are reachable', false, Object.keys(CARD_ACTIONS).filter(x => /result/.test(x)).join(' '));
}

console.log('\nTold before: the hint in staff messages');
{
  const s = SM.get();
  const card = (o) => ({ instanceId: 'x1', cardId: 'test', sender: 'Media Relations', _from: 'dept:media', subject: 'A reporter called', body: 'A reporter wants a word.', yesLabel: 'Talk', noLabel: 'Pass', ...o });
  const h = trustHint(s, card({ noEffect: { ownerTrust: -2 } }));
  check(`a staff choice worth ${TRUST_HINT.minPoints}: a hint (“${h}”)`, !!h && OWNER_WORDS.test(h) && !/\d/.test(h));
  check('worth 1: none', !trustHint(s, card({ noEffect: { ownerTrust: -1 } })));
  check('the owner\'s own message: none', !trustHint(s, card({ noEffect: { ownerTrust: -3 }, _from: 'owner', tag: 'OWNERSHIP' })));
  check('one that already speaks of ownership: none', !trustHint(s, card({ noEffect: { ownerTrust: 3 }, body: 'Ownership wants to know.' })));
  check('news, nothing to choose: none', !trustHint(s, card({ yesEffect: { ownerTrust: 2 }, noLabel: null })));
  const g = trustHint(s, card({ yesEffect: { ownerTrust: 3 } })), b = trustHint(s, card({ yesEffect: { ownerTrust: -3 } }));
  check('it never says which way (the same words for a gain and a loss)', g === b);
}

console.log('\nTold before: the money');
{
  const st = SM.get(), strain = Finance.strain(st);
  strain.over = 12; strain.projected = -900;
  const c1 = deliverOwnerFinanceCard('concerned', strain, clock.get() + 60_000);
  const c2 = deliverOwnerFinanceCard('watching', strain, clock.get() + 120_000);
  const c3 = deliverOwnerStillConcerned(strain, clock.get() + 180_000);
  const all = [c1, c2, c3].filter(Boolean);
  check('three notes written', all.length === 3, all.length);
  check('the owner, concerned: what eases him (salary, wins) and what comes next (a cut)', /salary|payroll/i.test(c1?.body) && /win/i.test(c1?.body) && /cut/i.test(c1?.body), c1?.body);
  check('the owner, watching: winning and the payroll', /win/i.test(c2?.body) && /salary|payroll/i.test(c2?.body), c2?.body);
  check('Finance, a payday still concerned: the cause, what helps, and that it wears', /payroll|salary/i.test(c3?.body) && /win/i.test(c3?.body) && /(wears|costs us|patience|goodwill)/i.test(c3?.body), c3?.body);
  check('no trust numbers', all.every(c => !/trust/i.test(c.body)), all.map(c => c.body).join(' | '));
}

console.log('\nTold before: spending in the red (r450)');
{
  const d = fresh(); const c = { instanceId: 'r1', cardId: 'x', yesLabel: 'Pay', noLabel: 'Skip', _budgetCost: 3 };
  d.userTeam.finances.funds = 500;
  check('in the black: no note', !redSpendNote(d, c));
  d.userTeam.finances.funds = -200;
  check('in the red, an answer that spends: the note', redSpendNote(d, c));
  check('in the red, nothing that spends: no note', !redSpendNote(d, { ...c, _budgetCost: 0 }));
  check('answered: no note', !redSpendNote(d, { ...c, resolved: true }));
}

console.log('\nWhat moved it lately, and his mood (r450)');
{
  const d = fresh(); d.userTeam._trustLog = [];
  noteTrust(d, -2, 'Paydays with the books strained', 1000); noteTrust(d, -2, 'Paydays with the books strained', 1000 + 14 * DAY);
  check('two strained paydays are one line', d.userTeam._trustLog.length === 1 && d.userTeam._trustLog[0].d === -4, JSON.stringify(d.userTeam._trustLog));
  noteTrust(d, 0, 'Nothing', 2000);
  check('a move of nothing: not noted', d.userTeam._trustLog.length === 1);
  d.inbox = [{ resolved: true, resolvedAtMs: 1000 + 20 * DAY, subject: 'A sponsor wants more', _impact: [{ label: 'Owner trust', delta: 3 }] },
             { resolved: true, resolvedAtMs: 1000 + 21 * DAY, subject: 'No trust here', _impact: [{ label: 'Team morale', delta: 2 }] }];
  const r = recentTrust(d, 3);
  check(`the latest first, decisions by their subject (${r.map(x => `${x.d > 0 ? '+' : ''}${x.d} ${x.why}`).join('; ')})`, r.length === 2 && r[0].why === 'A sponsor wants more' && r[1].why === 'Paydays with the books strained');
  const p = fresh(); p.userTeam._trustLog = []; const fin = p.userTeam.finances;
  fin.owner = { stage: 'content', mood: 0, order: { amountK: 1000, fromPayroll: Finance.payrollOf(p), dueAt: 0 }, targetPenalty: 0 }; fin.payrollTarget = Finance.payrollOf(p) * 3;
  Finance.ownerReview(p, 5 * DAY);
  check('a missed cut order is noted for the owner\'s card', p.userTeam._trustLog[0]?.why === 'The payroll cut that didn\'t happen' && p.userTeam._trustLog[0].d === OWNER_TRUST_FX.orderMissed);
  const e = fresh(); e.userTeam._trustLog = []; e.userTeam.finances.funds = -(e.userTeam.finances.payrollTarget * 0.1); Finance.seasonEndReview(e, 9 * DAY);
  check('the season\'s red ink is noted', /red ink/.test(e.userTeam._trustLog[0]?.why || ''));
  const o = fresh(); o.userTeam._trustLog = []; applyOwnership(o, { payrollTarget: 100000 }, 'push');
  check('pushing back on the offer is noted', /Pushing back/.test(o.userTeam._trustLog[0]?.why || ''));
  check(`mood words: ${[90, 60, 45, 30, 10].map(ownerMoodWord).join(', ')}`, [90, 60, 45, 30, 10].map(ownerMoodWord).join('|') === 'Pleased|Satisfied|Watching you|Losing patience|Out of patience');
}

console.log(`\nThe staff messages that move trust, over ${DAYS} days`);
{
  const seen = [];
  watchEntry((via, where, cards) => { if (where === 'inbox') for (const c of cards) if (trustAtStake(c) >= TRUST_HINT.minPoints && (c.noLabel || (c._choices || []).length) && !fromOwner(SM.get(), c)) seen.push(c); });
  await liveUntil(clock.get() + DAYS * DAY, {});
  const bare = seen.filter(c => !OWNER_WORDS.test([c.subject, c.body, c.yesLabel, c.noLabel].join(' ')));
  check(`every one speaks of ownership (${seen.length} of them: ${[...new Set(seen.map(c => c.cardId))].slice(0, 8).join(' ')})`, bare.length === 0, bare.slice(0, 3).map(c => `${c.cardId}: ${c.body.slice(0, 120)}`).join(' | '));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
