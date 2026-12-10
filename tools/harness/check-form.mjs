// r360 §122.261 form: streaks, slow and fast starts, September fades, for every player alike (engine/Form.js).
//   node tools/harness/check-form.mjs
import { formPoints, formDay } from '../../engine/Form.js';
import { FORM } from '../../data/constants.js';

let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log(`\x1b[32mPASS\x1b[0m  ${m}${d ? `  — ${d}` : ''}`); } else { fail++; console.log(`\x1b[31mFAIL\x1b[0m  ${m}${d ? `  — ${d}` : ''}`); } };
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => Math.sqrt(Math.max(0, mean(a.map(x => x * x)) - mean(a) ** 2));

const seed = 'check-form:dice', YEAR = 2026;
const players = Array.from({ length: 600 }, (_, i) => ({ id: `p${i}`, dob: `${YEAR - 21 - (i % 18)}-03-10` }));   // ages 21–38
const ageOf = p => YEAR - Number(p.dob.slice(0, 4));
const t0 = Math.floor(Date.UTC(YEAR, 2, 28) / 864e5);   // March 28 … October 1
const days = Array.from({ length: 188 }, (_, d) => { const dt = new Date((t0 + d) * 864e5);
  return { seed, dayN: t0 + d, year: YEAR, month: dt.getUTCMonth(), date: dt.getUTCDate() }; });
const series = new Map(players.map(p => [p.id, days.map(day => formPoints(p, day).bat)]));
const all = [...series.values()].flat();
const inMonth = (m, pred = () => true) => players.filter(pred).flatMap(p => days.map((d, i) => d.month === m ? series.get(p.id)[i] : null).filter(v => v !== null));

// 1. The same player and day, the same form; hitters and pitchers alike; no day, no form.
ok(formPoints(players[3], days[40]).bat === formPoints({ ...players[3] }, days[40]).bat, 'the same player on the same day has the same form');
ok(formPoints(players[3], null).bat === 0 && formPoints(null, days[3]).bat === 0, 'no day (a tool\'s game) or no player: no form');
ok(formPoints(players[3], { ...days[40], seed: 'other' }).bat !== formPoints(players[3], days[40]).bat, 'another save, other form');

// 2. Centred: the league's level stays where the ratings put it (June–August, before the fades).
const mid = [5, 6].flatMap(m => inMonth(m));
ok(Math.abs(mean(mid)) < 0.35, 'midsummer form is centred on zero', `mean ${mean(mid).toFixed(2)}`);
ok(sd(mid) >= 1.6 && sd(mid) <= 3.2, 'form moves a player a few points either way', `sd ${sd(mid).toFixed(2)} points`);
ok(Math.max(...all.map(Math.abs)) <= FORM.cap + 1e-9, `never more than ${FORM.cap} points`, `largest ${Math.max(...all.map(Math.abs)).toFixed(1)}`);

// 3. Streaks: runs of two weeks or more well above (and below) a player's level, for most players in a season.
const runs = (xs, f) => { let best = 0, n = 0; for (const x of xs) { n = f(x) ? n + 1 : 0; best = Math.max(best, n); } return best; };
const hot = players.filter(p => runs(series.get(p.id), x => x >= 3) >= 14).length / players.length;
const cold = players.filter(p => runs(series.get(p.id), x => x <= -3) >= 14).length / players.length;
ok(hot >= 0.2 && hot <= 0.9, 'a good share of players have a hot stretch of two weeks or more (3+ points)', `${Math.round(hot * 100)}%`);
ok(cold >= 0.2 && cold <= 0.9, 'and a cold one', `${Math.round(cold * 100)}%`);
const steady = players.map(p => sd(series.get(p.id)));
ok(Math.max(...steady) / Math.min(...steady) >= 2, 'some players are streakier than others', `sd ${Math.min(...steady).toFixed(1)}–${Math.max(...steady).toFixed(1)}`);

// 4. Starts: some players open cold, some hot, and it's gone by June.
const april = p => mean(days.map((d, i) => d.month === 3 && d.date <= 20 ? series.get(p.id)[i] : null).filter(v => v !== null));
const june = p => mean(days.map((d, i) => d.month === 5 ? series.get(p.id)[i] : null).filter(v => v !== null));
const aprAll = players.map(april), slow = aprAll.filter(v => v <= -3).length / players.length, fast = aprAll.filter(v => v >= 3).length / players.length;
ok(slow >= 0.08 && fast >= 0.06, 'some open the season cold, some hot', `${Math.round(slow * 100)}% cold, ${Math.round(fast * 100)}% hot through April 20`);
ok(Math.abs(mean(players.map(june))) < 0.4, 'by June the starts are gone', `June mean ${mean(players.map(june)).toFixed(2)}`);
const spr = { ...days[5] };
ok(players.every(p => Math.abs(formPoints(p, spr, { isSpring: true }).bat) <= Math.abs(formPoints(p, spr).bat) + 6), 'spring has the streaks, not the season\'s start');

// 5. Finishes: past thirty, September fades, more with age; the young don't fade.
const septOf = pred => mean(inMonth(8, pred)) - mean(inMonth(6, pred));
const young = septOf(p => ageOf(p) <= 29), old = septOf(p => ageOf(p) >= 35), mid30 = septOf(p => ageOf(p) >= 31 && ageOf(p) <= 33);
ok(Math.abs(young) < 0.5, 'players under thirty hold their level into September', `${young.toFixed(2)} points vs July`);
ok(old < mid30 && mid30 < young && old <= -1.2, 'past thirty, September fades, deeper with age', `31–33: ${mid30.toFixed(2)}, 35+: ${old.toFixed(2)}`);
const fadedOld = players.filter(p => ageOf(p) >= 35).filter(p => mean(days.map((d, i) => d.month === 8 ? series.get(p.id)[i] : null).filter(v => v !== null)) - june(p) <= -2).length;
ok(fadedOld > 0 && fadedOld < players.filter(p => ageOf(p) >= 35).length, 'not every veteran fades', `${fadedOld} of ${players.filter(p => ageOf(p) >= 35).length} past 35`);

// 6. formDay: the baseball calendar's date, the save's seed.
const st = { weatherSeed: 'w1', baseYear: 2026, seasonNum: 1, schedule: [{ date: '2026-04-02', gameTime: new Date(2026, 3, 2, 19).getTime() }] };
const fd = formDay(st, new Date(2026, 3, 9, 19).getTime());
ok(fd && fd.month === 3 && fd.date === 9 && fd.year === 2026 && /w1/.test(fd.seed), 'formDay reads the baseball date and the save\'s seed', JSON.stringify(fd));
ok(formDay(st, 0) === null, 'no moment, no day');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
