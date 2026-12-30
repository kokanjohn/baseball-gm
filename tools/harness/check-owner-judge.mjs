/**
 * check-owner-judge (r448 §122.348): the owner judges the results and the money, two strikes each, a warning first.
 * Run: node tools/harness/check-owner-judge.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { judgeSeason, judgeMoney, marginFor } from '../../engine/OwnerJudge.js';
import { OWNER_NOTE_RESOLVERS, hotSeatNote, hotSeatClearedNote, hotSeatStillNote, MONEY_WARN } from '../../engine/OwnerNotes.js';
import { OWNER_JUDGE } from '../../data/constants.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };
const DAY = 86_400_000;
seedRandom(4481);
await startNewGame({ archetypeId: 'contender', gmName: 'GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
const base = structuredClone(SM.get());
const fresh = (arch = 'contender') => { const d = structuredClone(base); d.archetype = arch; d.seasonHistory = []; d.ownerJudge = null; d.ownerWatch = { strikes: 0 }; return d; };
const season = (d, n, wins, target, roundsWon = 0, nextTarget = target) => {
  d.seasonHistory.push({ seasonNum: n, wins, losses: 132 - wins, winTarget: target, postseason: { roundsWon, result: roundsWon ? 'Lost in the Division Series' : 'Did not qualify' } });
  d.seasonNum = n; d.userTeam._ownerWinTarget = nextTarget;
  return judgeSeason(d, n * 1000 * DAY);
};

console.log('The margin');
{
  const d = fresh('empire'); d.seasonHistory = [{ seasonNum: 1 }];
  check(`by owner: empire ${marginFor(d, 2)}, ember ${marginFor({ ...d, archetype: 'ember' }, 2)}, contender ${marginFor({ ...d, archetype: 'contender' }, 2)}`,
    marginFor(d, 2) === 5 && marginFor({ ...d, archetype: 'ember' }, 2) === 12 && marginFor({ ...d, archetype: 'contender' }, 2) === 8);
  check(`a GM's first season: only a really bad miss (${OWNER_JUDGE.firstSeason})`, marginFor(fresh('empire'), 1) === OWNER_JUDGE.firstSeason);
}

console.log('\nResults');
{
  let d = fresh();
  check('season one, 10 under: no strike', season(d, 1, 78, 88).verdict === 'ok' && !d.ownerJudge.hotSeat);
  d = fresh();
  const a = season(d, 1, 70, 88, 0, 86);
  check('season one, 18 under: the hot seat, with next season\'s target', a.verdict === 'hotseat' && d.ownerJudge.hotSeat?.season === 2 && d.ownerJudge.hotSeat.target === 86, JSON.stringify(a));
  const b = season(d, 2, 75, 86);
  check('the next season 11 under: fired, for the results', b.verdict === 'fired' && d.ownerWatch.firedFor === 'results' && Number.isFinite(d.ownerWatch.firedMs));
  d = fresh(); season(d, 1, 70, 88); season(d, 2, 87, 86);
  check('the target met on the hot seat: cleared', !d.ownerJudge.hotSeat);
  d = fresh(); season(d, 1, 70, 88);
  const c = season(d, 2, 60, 86, 1);
  check('far under but a series won: saved and cleared', c.verdict === 'cleared' && !d.ownerJudge.hotSeat && !Number.isFinite(d.ownerWatch.firedMs));
  d = fresh(); season(d, 1, 70, 88);
  const e = season(d, 2, 80, 86);
  check('6 under on the hot seat (inside the margin): still on it, no change', e.verdict === 'still' && !!d.ownerJudge.hotSeat && !Number.isFinite(d.ownerWatch.firedMs));
  d = fresh(); season(d, 1, 85, 88); const f = season(d, 2, 75, 88);
  check('a first strike after season one: the hot seat, not the end', f.verdict === 'hotseat' && !Number.isFinite(d.ownerWatch.firedMs));
  d = fresh('ember'); season(d, 1, 60, 68); const g = season(d, 2, 57, 68);
  check('the rebuilding owner lets 11 under go', g.verdict === 'ok');
}

console.log('\nMoney');
{
  const d = fresh(); d.userTeam.finances.funds = -500;
  const missed = { stage: 'cuts', orderResult: { met: false, amountK: 800 } };
  check('a missed cut order: a warning', judgeMoney(d, missed, 10 * DAY) === 'warned' && !Number.isFinite(d.ownerWatch.firedMs));
  check('a payday in the red but no deeper: nothing', judgeMoney(d, { stage: 'cuts' }, 24 * DAY) === null);
  check('a second missed order: fired, for the money', judgeMoney(d, missed, 38 * DAY) === 'fired' && d.ownerWatch.firedFor === 'money');
  const r = fresh(); r.userTeam.finances.funds = -500; judgeMoney(r, missed, 10 * DAY); r.userTeam.finances.funds = -900;
  check('deeper in the red with cuts ordered: fired', judgeMoney(r, { stage: 'cuts' }, 24 * DAY) === 'fired' && r.ownerWatch.firedDetail?.kind === 'red');
  const k = fresh(); k.userTeam.finances.funds = -200; judgeMoney(k, missed, 10 * DAY); k.userTeam.finances.funds = 300;
  let out = null; for (let t = 24; t <= 24 + OWNER_JUDGE.forgiveDays + 15; t += 14) out = judgeMoney(k, { stage: 'content' }, t * DAY) || out;
  check(`clean paydays for ${OWNER_JUDGE.forgiveDays} days: the warning is forgiven`, out === 'forgiven' && !k.ownerJudge.money);
}

console.log('\nThe owner\'s words');
{
  const s = SM.get(), at = clock.get();
  const r = { wins: 70, target: 88, next: 86, missedBy: 18, saved: false };
  const hot = hotSeatNote(s, r, at), off = hotSeatClearedNote(s, { ...r, wins: 90, missedBy: -2 }, at), still = hotSeatStillNote(s, r, at);
  check('the hot seat names the record, the target and next season\'s', !!hot && /70/.test(hot.body) && /88/.test(hot.body) && /86/.test(hot.body) && /hot seat/i.test(hot.body + hot.subject), hot?.body);
  check('cleared and still read', !!off && /hot seat/i.test(off.body) && !!still && /hot seat/i.test(still.body));
  check('the money warning says what ends it', MONEY_WARN.every(t => /order/i.test(t) && /(red|losses|books)/i.test(t)));
  for (const [why, detail] of [['results', { wins: 75, target: 86 }], ['money', { kind: 'order' }], ['money', { kind: 'red' }]]) {
    const st = structuredClone(s); st.ownerWatch = { ...(st.ownerWatch || {}), firedMs: at, firedFor: why, firedDetail: detail };
    const out = OWNER_NOTE_RESOLVERS.owner_fire(st, { params: { firedMs: at } }, at);
    check(`the dismissal for ${why}${detail.kind ? ` (${detail.kind})` : ''} says why, never "answers"`, !!out?.card && !/answer/i.test(out.card.body) && (why === 'results' ? /75/.test(out.card.body) && /86/.test(out.card.body) : /(order|red|losses|books|payroll|cut)/i.test(out.card.body)), out?.card?.body);
  }
  const all = [hot, off, still].map(c => c.body).join(' ');
  check('no metric numbers, no weekday names', !/trust|morale|atmosphere/i.test(all) && !/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/.test(all));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
