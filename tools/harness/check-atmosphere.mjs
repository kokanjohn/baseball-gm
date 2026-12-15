// r387 §122.288 the park's atmosphere: every change goes through engine/Atmosphere.js (changeAtmosphere), so how much a
// change counts is decided in one place. The rule: no other file writes `atmosphere` (a club's starting value in
// LeagueFactory aside, and a club's opening value where it has none, `??=` in FinanceEngine). And the function: kept within 0–100, and a park at 0 stays at 0 plus the change (before r387 an
// answer at 0 jumped it to 50, `|| 50`).
//   node tools/harness/check-atmosphere.mjs
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { changeAtmosphere } from '../../engine/Atmosphere.js';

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
const st = (a) => ({ userTeam: { atmosphere: a } });
let s = st(98); check('kept at 100 or under', changeAtmosphere(s, 5) === 2 && s.userTeam.atmosphere === 100);
s = st(1); check('kept at 0 or over', changeAtmosphere(s, -4) === -1 && s.userTeam.atmosphere === 0);
s = st(0); changeAtmosphere(s, 2); check('a park at 0 moves from 0 (not from 50)', s.userTeam.atmosphere === 2, `${s.userTeam.atmosphere}`);
s = st(60); check('no change asked: none made', changeAtmosphere(s, 0) === 0 && changeAtmosphere(s, NaN) === 0 && s.userTeam.atmosphere === 60);

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
