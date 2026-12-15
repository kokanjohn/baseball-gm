// r387 §122.288 the park's atmosphere: every change goes through engine/Atmosphere.js (changeAtmosphere), so how much a
// change counts is decided in one place. The rule: no other file writes `atmosphere` (a club's starting value in
// LeagueFactory aside, and a club's opening value where it has none, `??=` in FinanceEngine). And the function: kept within 0–100, and a park at 0 stays at 0 plus the change (before r387 an
// answer at 0 jumped it to 50, `|| 50`).
//   node tools/harness/check-atmosphere.mjs
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { changeAtmosphere, gainAt, kindOf, newSeasonAtmosphere } from '../../engine/Atmosphere.js';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? ` — ${info}` : ''}`); };

// 1. The rule: one place writes it.
const ROOT = new URL('../../', import.meta.url).pathname;
const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } };
walk(join(ROOT, 'engine')); walk(join(ROOT, 'ui'));
const WRITE = /\batmosphere\s*(=(?!=)|\+=|-=|\?\?=)/;
const OPENING = /\batmosphere\s*\?\?=/;   // (a club's opening value where it has none)
const bad = [];
for (const p of files) {
  if (/engine\/Atmosphere\.js$|engine\/LeagueFactory\.js$/.test(p)) continue;
  readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '');
    if (WRITE.test(code) && !OPENING.test(code) && !/\b(const|let|var)\s+atmosphere\b|atmosphere\s*=\s*(50|60|null),?\s*$|\{[^}]*atmosphere\s*=\s*(50|60|null)/.test(code)) bad.push(`${p.slice(ROOT.length)}:${i + 1}`);
  });
}
check('every change to the atmosphere goes through changeAtmosphere', bad.length === 0, bad.join(', '));

// 2. The function.
const st = (a, phase = 'REGULAR_SEASON') => ({ phase, userTeam: { atmosphere: a } });
let s = st(99, 'REGULAR_SEASON'); s.userTeam._atmoCarry = 0.95; check('kept at 100 or under', changeAtmosphere(s, 5) === 1 && s.userTeam.atmosphere === 100);
s = st(1); check('kept at 0 or over', changeAtmosphere(s, -4) === -1 && s.userTeam.atmosphere === 0);
s = st(0); changeAtmosphere(s, 2); check('a park at 0 moves from 0 (not from 50)', s.userTeam.atmosphere === 2, `${s.userTeam.atmosphere}`);
s = st(60); check('no change asked: none made', changeAtmosphere(s, 0) === 0 && changeAtmosphere(s, NaN) === 0 && s.userTeam.atmosphere === 60);

// 3. r388 step 2: a gain counts less the higher the park; a loss in full; spring half; fractions carry.
const near = (a, b) => Math.abs(a - b) < 1e-6;
check('a gain under 70 counts in full (50, +3: +3)', near(gainAt(50, 3), 3));
check('…¾ from 70 (75, +4: +3)', near(gainAt(75, 4), 3));
check('…½ from 80 (82, +4: +2)', near(gainAt(82, 4), 2));
check('…⅛ from 90 (91, +8: +1)', near(gainAt(91, 8), 1));
check('…1/16 from 95 (96, +16: +1)', near(gainAt(96, 16), 1));
check('…band by band (68, +4: 2 in full, then 2 at ¾: +3.5)', near(gainAt(68, 4), 3.5));
s = st(92); changeAtmosphere(s, -3); check('a loss counts in full, at the top too (92, −3: 89)', s.userTeam.atmosphere === 89);
s = st(60, 'SPRING_TRAINING'); changeAtmosphere(s, 4); changeAtmosphere(s, -2); check('spring counts half (60, +4 then −2: 61)', s.userTeam.atmosphere === 61);
s = st(85); for (let i = 0; i < 3; i++) changeAtmosphere(s, 1); check('fractions carry (85, three +1 at ½: 86, half a point over)', s.userTeam.atmosphere === 86 && near(s.userTeam._atmoCarry, 0.5));
s = st(88); let n = 0; while (s.userTeam.atmosphere < 95 && n < 200) { changeAtmosphere(s, 3); n++; }
check(`the top is hard: 88 to 95 takes ${n} answers of +3`, n >= 15 && n <= 25);

// 4. r389 step 3: a repeat boost of the same kind within the week wears off; a loss doesn't count as a boost.
{
  const D = 86_400_000, s = st(40), got = [];
  const boost = (k, t, d = 4) => { const b = s.userTeam.atmosphere + (s.userTeam._atmoCarry || 0); changeAtmosphere(s, d, { kind: k, atMs: t }); got.push(Math.round((s.userTeam.atmosphere + (s.userTeam._atmoCarry || 0) - b) * 100) / 100); };
  boost('deals', 0); boost('deals', D); boost('deals', 2 * D); boost('deals', 3 * D); boost('fans', 3 * D); boost('deals', 11 * D);
  check(`the same kind: in full, half, a quarter, a quarter; another kind in full; a week clear in full (${got.join(', ')})`, JSON.stringify(got) === JSON.stringify([4, 2, 1, 1, 4, 4]));
  const t = st(50); changeAtmosphere(t, -3, { kind: 'deals', atMs: 0 }); changeAtmosphere(t, 4, { kind: 'deals', atMs: D });
  check('a loss is no boost (the next gain of its kind counts in full)', t.userTeam.atmosphere === 51);
  check('a message\'s kind: by who brings it (tickets: deals; the owner: the club\'s)', kindOf({ _raw: { from: 'dept:ticket_office' } }) === 'deals' && kindOf({ _from: 'owner' }) === 'club' && kindOf({ _from: 'dept:media_relations' }) === 'press');
}

// 5. r390 step 4: a new season, 15% of the way back toward the club's own level (a message says so: GameEngine, CrowdNotes).
{
  const a = st(90); a.userTeam._atmoBoosts = { deals: [1] };
  const r = newSeasonAtmosphere(a, 68);
  check(`a new season: 90 toward 68 → ${r?.to}`, r?.from === 90 && r?.to === 87 && !a.userTeam._atmoBoosts.deals);
  const b = st(20); check('…and up toward it from below (20 toward 40 → 23)', newSeasonAtmosphere(b, 40)?.to === 23);
}
// 6. Nothing else moves it on its own: every writer is a change asked for (an answer, an event, a night) or the new
// season's, which comes with its note.
{
  const src = readFileSync(join(ROOT, 'engine/GameEngine.js'), 'utf8');
  check('the new season\'s change comes with the Ticket Office\'s note', /crowd = newSeasonAtmosphere\(/.test(src) && /CardEngine\.tellNewSeasonCrowd\(crowd/.test(src));
}

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
