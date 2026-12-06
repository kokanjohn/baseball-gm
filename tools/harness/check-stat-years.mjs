/**
 * check-stat-years.mjs — r339 §122.240 the season League → Players shows (StatYears), by the calendar:
 *   - spring, before the first spring day is over: last season;
 *   - once every game of the first spring day is final (ours and every club's): this spring, marked "Spring";
 *   - the regular season: this season (from zero on opening day);
 *   - past seasons on the record are choices too; a player's line for one comes from the record.
 * And the rookie rule (formatters.isRookie): no regular-season games in the league yet.
 *
 *   TZ=America/New_York node tools/harness/check-stat-years.mjs
 */
import { seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { statSources, statsFor, firstSpringDayDone, pastYears } from '../../engine/StatYears.js';
import { baseballYear } from '../../engine/PlayerFactory.js';
import { impOfStats } from '../../engine/IMPEngine.js';
import { isRookie } from '../../ui/formatters.js';
import { PHASE, LEAGUE_SEASONS_BEFORE } from '../../data/constants.js';
import { leagueSeason, seasonName, seasonOfEntry } from '../../engine/Seasons.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n        ${info}` : ''}`); };

seedRandom(5);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
const st = SM.get();
const year = baseballYear(st);
const past = pastYears(st);

console.log('Spring');
{
  check(`a new game is in spring with seasons on the record (${past.slice(0, 3).join(', ')}…)`, st.phase === PHASE.SPRING_TRAINING && past.length > 0 && past[0] < year);
  const a = statSources(st);
  check(`before the first spring day is over: last season (${a.auto})`, !firstSpringDayDone(st) && a.auto === `y:${past[0]}` && !a.options.some(o => o.key === 'spring'), JSON.stringify(a));
  // the first spring day: ours final, then every club's
  const first = [...st.schedule.filter(g => g.isSpring).map(g => g.date)].sort()[0];
  SM.mutate(s => { for (const g of s.schedule) if (g.isSpring && g.date === first) { g._committed = true; g.status = 'final'; } });
  const theirs = (SM.get().leagueSchedule?.dayMap?.[first] || []).length;
  check(`ours final, ${theirs} other game${theirs === 1 ? '' : 's'} still going: still last season`, theirs === 0 ? true : !firstSpringDayDone(SM.get()));
  SM.mutate(s => { for (const g of s.leagueSchedule?.dayMap?.[first] || []) g.played = true; });
  const b = statSources(SM.get());
  check(`every game of the first spring day final: this spring, marked (${b.options.find(o => o.key === b.auto)?.label})`, firstSpringDayDone(SM.get()) && b.auto === 'spring' && /Spring/.test(b.options.find(o => o.key === 'spring')?.label || ''));
  check('the seasons on the record are choices too', past.every(y => b.options.some(o => o.key === `y:${y}`)));
}

console.log('The league\'s count (r342 §122.243)');
{
  const st1 = SM.get();
  const b = statSources(st1);
  check(`the picker names seasons by the league's count, never a year (${b.options.map(o => o.label).join(', ')})`,
        b.options.every(o => /^Season \d+( Spring)?$/.test(o.label)) && b.options.some(o => o.label === `Season ${leagueSeason(1)} Spring`));
  check(`it starts with the season before the GM's first, and only that (${past.join(', ')})`, past.length === 1 && past[0] === year - 1
        && b.options.filter(o => o.key.startsWith('y:')).length === 1 && b.options.some(o => o.label === `Season ${leagueSeason(0)}`));
  check(`the GM's first season is Season ${LEAGUE_SEASONS_BEFORE + 1}`, leagueSeason(1) === LEAGUE_SEASONS_BEFORE + 1 && seasonName(1) === `Season ${LEAGUE_SEASONS_BEFORE + 1}`);
  // a season played: one more on the list
  const pid = Object.keys(st1.players)[0];
  SM.mutate(s => { s.seasonNum = 2; s.players[pid].seasonLog = [...(s.players[pid].seasonLog || []), { season: 1, year, stats: { g: 10, ab: 30, h: 9 } }]; });
  const yrs2 = pastYears(SM.get());
  check(`a season later, it adds that season, one a year (${yrs2.join(', ')})`, yrs2.length === 2 && yrs2[0] === year && yrs2[1] === year - 1);
  SM.mutate(s => { s.seasonNum = 1; s.players[pid].seasonLog = s.players[pid].seasonLog.slice(0, -1); });
  // the oldest career on the record still falls in Season 1 or later
  let oldest = Infinity;
  for (const p of Object.values(SM.get().players)) for (const e of p.seasonLog || []) oldest = Math.min(oldest, seasonOfEntry(SM.get(), e) ?? Infinity);
  check(`every career on the record falls in Season 1 or later (the oldest: Season ${oldest})`, oldest >= 1);
}

console.log('The regular season');
{
  SM.mutate(s => { s.phase = PHASE.REGULAR_SEASON; });
  const c = statSources(SM.get());
  check(`opening day: this season (${c.options.find(o => o.key === c.auto)?.label}), and this spring still a choice`, c.auto === 'season' && c.options[0].key === 'season' && c.options.some(o => o.key === 'spring'));
}

console.log('A player\'s line');
{
  const p = Object.values(SM.get().players).find(x => (x.seasonLog || []).some(e => e.year === past[0] && (e.stats?.ab || 0) > 100));
  const line = statsFor(p, `y:${past[0]}`);
  check(`a past season from the record (${p?.name}: ${line.h}/${line.ab} in ${past[0]})`, !!p && line.ab > 100 && line === p.seasonLog.find(e => e.year === past[0]).stats);
  check('its IMP from that line', Number.isFinite(impOfStats(p, line)));
  check('no line that year: nothing (shown as dashes)', Object.keys(statsFor(p, 'y:1900')).length === 0 && impOfStats(p, {}) == null);
  check('this spring and this season are the live lines', statsFor(p, 'spring') === p.springStats && statsFor(p, 'season') === p.stats);
}

console.log('Rookies');
{
  const all = Object.values(SM.get().players);
  const rook = all.filter(isRookie), vet = all.filter(p => !isRookie(p));
  check(`rookies are the players with no league season yet (${rook.length} of ${all.length})`, rook.length > 0 && vet.length > 0
        && rook.every(p => !(p.seasonLog || []).some(e => (e.stats?.g || 0) > 0)));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
