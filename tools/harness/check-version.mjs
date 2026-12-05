/**
 * check-version.mjs — r335 §122.236 the version the app shows (ui/App.js APP_VERSION) is the one it runs (sw.js
 * CACHE_VERSION). The label was left at r288 for 46 releases, so the app looked stuck when it wasn't.
 *
 *   node tools/harness/check-version.mjs
 */
import { readFileSync } from 'node:fs';
const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8').match(/CACHE_VERSION\s*=\s*'([^']+)'/)?.[1];
const app = readFileSync(new URL('../../ui/App.js', import.meta.url), 'utf8').match(/APP_VERSION\s*=\s*'([^']+)'/)?.[1];
const ok = !!sw && sw === app;
console.log(`  ${ok ? 'PASS' : 'FAIL'}  the app shows the version it runs (App ${app}, sw ${sw})`);
console.log(`\n${ok ? 'ALL PASSED' : 'FAILED'} — ${ok ? 1 : 0} passed, ${ok ? 0 : 1} failed`);
process.exit(ok ? 0 : 1);
