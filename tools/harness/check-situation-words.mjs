/**
 * tools/harness/check-situation-words.mjs — r357 §122.258 every message's words fit the day it's read (the user's ask,
 * Dec 9). Runs audit-situation-words.mjs (CHECK=1): every data message's every version across a year walked day by
 * day, and every message a played year sent (code-written too), against the rules in situation-words.mjs. Any finding
 * fails; the list says which message, which version, which word, and why.
 *   node tools/harness/check-situation-words.mjs
 */
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const r = spawnSync(process.execPath, [join(HERE, 'audit-situation-words.mjs')], { env: { ...process.env, CHECK: '1', OUT: `/tmp/situation-words-${process.pid}.json` }, encoding: 'utf8', maxBuffer: 1 << 26 });
process.stdout.write(r.stdout || ''); process.stderr.write(r.stderr || '');
process.exit(r.status ?? 1);
