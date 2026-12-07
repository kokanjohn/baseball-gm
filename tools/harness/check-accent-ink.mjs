// r346 (§122.x): text drawn in a team color reads on every theme.
//   1. Every color the setup slider can make, and the palette, gives an ink that reads at 4.5:1
//      on each surface of both themes.
//   2. No text uses the raw team color: `color: var(--accent)` / `var(--accent2)` must be the -ink versions.
//   node tools/harness/check-accent-ink.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

globalThis.window = globalThis.window || {};
globalThis.document = globalThis.document || {};
const { inkColor, contrastRatio } = await import('../../ui/formatters.js');

let fails = 0;
const fail = (m) => { fails++; console.log('FAIL ' + m); };

const SURFACES = { dark: ['#0F1117', '#181B24', '#20232E'], light: ['#FFFFFF', '#F0F2F6', '#E8EBF2'] };
function hsl(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
const colors = [];
for (let h = 0; h < 360; h++) colors.push(hsl(h, 78, (h >= 40 && h <= 80) ? 52 : (h >= 100 && h <= 160) ? 45 : 55));
colors.push('#1B2A4A', '#3A1F1F', '#000000', '#FFFFFF', '#F5D253', '#9A6A00', '#34C97A', '#1A7A49');

let checked = 0;
for (const c of colors) for (const theme of ['dark', 'light']) {
  const ink = inkColor(c, theme);
  for (const s of SURFACES[theme]) {
    checked++;
    if (contrastRatio(ink, s) < 4.5) fail(`${c} on ${theme} → ${ink} only ${contrastRatio(ink, s).toFixed(2)}:1 on ${s}`);
  }
}
// A color that already reads stays itself.
if (inkColor('#F5D253', 'dark').toUpperCase() !== '#F5D253') fail('a readable color was changed');

// No raw team color as text.
const files = ['index.html'];
const walk = (d) => readdirSync(d).forEach((n) => {
  const p = join(d, n);
  if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p);
});
walk('ui');
const RAW = /(?<![-\w])color\s*:\s*var\(--accent2?[),]/g;
for (const f of files) {
  const t = readFileSync(f, 'utf8');
  for (const m of t.matchAll(RAW)) {
    const line = t.slice(0, m.index).split('\n').length;
    fail(`${f}:${line} uses the raw team color as text (${m[0]}); use var(--accent-ink) / var(--accent2-ink)`);
  }
}

console.log(`${checked} color/surface pairs, ${files.length} files scanned`);
console.log(fails ? `${fails} FAIL` : 'PASS');
process.exit(fails ? 1 : 0);
