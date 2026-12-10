// r359 §122.260 the local release gate: only what the change can touch. GitHub runs everything on every push
// (.github/workflows/harness.yml); read its result with tools/harness/ci-status.sh.
//   node tools/harness/gate.mjs            the files changed since the last commit (and new files)
//   node tools/harness/gate.mjs --dry      only print what it would run
//   node tools/harness/gate.mjs --base=REF the files changed since REF (several commits at once; A..B for a range)
// What runs:
//   every changed .js/.mjs: node --check
//   a changed check or screen test: itself
//   a changed engine/data/store module: the checks that import it by name
//   message work (data/, engine/cards/, the message modules): + check-duplicates, check-card-pools, check-gm-line, check-record
//   other engine/store work: + check-record and the season (sim-season 162, seed 1)
//   screen work (ui/, index.html, sw.js, manifest): the screen tests that name the changed module, + a smoke set
//   the push worker: test-webpush
// Screen tests need the server on :8765 serving the repo's parent; it's started if it's down.
import { execSync, spawn } from 'node:child_process';
import { readFileSync, readdirSync, existsSync, mkdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
process.chdir(ROOT);
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const base = (args.find(a => a.startsWith('--base=')) || '').slice(7);
const OUT = '/tmp/tfo-gate'; mkdirSync(OUT, { recursive: true });

const sh = c => execSync(c, { encoding: 'utf8' }).split('\n').filter(Boolean);
const changed = [...new Set([
  ...sh(base ? `git diff --name-only ${base}` : 'git diff --name-only HEAD'),
  ...(base ? [] : sh('git ls-files --others --exclude-standard')),
])].filter(f => existsSync(f));

const H = 'tools/harness/';
const checks = readdirSync(H).filter(f => /^check-.*\.mjs$/.test(f)).map(f => f.slice(0, -4));
const tests = readdirSync(H).filter(f => /^test-.*\.mjs$/.test(f)).map(f => f.slice(0, -4));
const src = n => readFileSync(H + n + '.mjs', 'utf8');

const MESSAGE_MODULES = /^(MessageParts|CardTokens|CardLog|CardActions|Resolution|DayReports|AroundSets|GmLine|Say|GameDay)\.js$/;
const MESSAGE_CORE = ['check-duplicates', 'check-card-pools', 'check-gm-line', 'check-record'];
const SMOKE = ['test-screen-reset-ui', 'test-sheet-close-ui', 'test-landscape-ui', 'test-team-roster-ui', 'test-settings-scroll-ui'];

const pickC = new Set(), pickT = new Set(), why = [];
let season = false, record = false;
const syntax = changed.filter(f => /\.(m?js)$/.test(f));
for (const f of changed) {
  const b = basename(f), n = b.replace(/\.m?js$/, '');
  if (f.startsWith(H) && checks.includes(n)) { pickC.add(n); continue; }
  if (f.startsWith(H) && tests.includes(n)) { pickT.add(n); continue; }
  if (f === 'data/constants.js') {
    // nearly every check imports the constants: pick the ones that name a constant the change touches
    const diff = execSync(`git diff ${base ? base.replace('..', ' ') : 'HEAD'} -- ${f}`, { encoding: 'utf8' });
    const names = new Set([...diff.matchAll(/^[+-].*?\b([A-Z][A-Z0-9_]{3,})\b/gm)].map(m => m[1]));
    const users = checks.filter(c => [...names].some(n => src(c).includes(n)));
    users.forEach(c => pickC.add(c)); record = true; season = true;
    why.push(`${f}: ${[...names].join(', ') || 'no names'}; ${users.length} check(s) name them`);
    continue;
  }
  if (/^(data|engine|store)\//.test(f)) {
    const users = checks.filter(c => src(c).includes(`/${b}'`));
    users.forEach(c => pickC.add(c));
    if (f.startsWith('data/') || f.startsWith('engine/cards/') || MESSAGE_MODULES.test(b)) {
      MESSAGE_CORE.forEach(c => pickC.add(c)); why.push(`${f}: message work`);
    } else { record = true; season = true; why.push(`${f}: engine work`); }
    if (users.length) why.push(`${f}: ${users.length} check(s) import it`);
    continue;
  }
  if (/^ui\//.test(f) || /^(index\.html|sw\.js|manifest\.json)$/.test(f)) {
    // the shell (App.js, sw.js, index.html) is named by nearly every test: the smoke set covers it
    const users = /^(App\.js|sw\.js|index\.html|manifest\.json)$/.test(b) ? [] : tests.filter(t => src(t).includes(b));   // by file name (App.js, TeamScreen.js), not a bare word
    users.forEach(t => pickT.add(t)); SMOKE.forEach(t => pickT.add(t));
    why.push(`${f}: screen work${users.length ? `, ${users.length} test(s) name it` : ''}`);
    continue;
  }
  if (f.startsWith('workers/')) { pickT.add('test-webpush'); continue; }
}
if (record) pickC.add('check-record');

console.log(`Changed: ${changed.length} file(s)`);
why.forEach(w => console.log('  ' + w));
console.log(`Runs: node --check ×${syntax.length}; ${pickC.size} check(s)${season ? '; the season' : ''}; ${pickT.size} screen test(s)`);
if (pickC.size) console.log('  checks: ' + [...pickC].join(' '));
if (pickT.size) console.log('  screens: ' + [...pickT].join(' '));
if (DRY) process.exit(0);

const t0 = Date.now();
const fails = [];
for (const f of syntax) {
  try { execSync(`node --check ${f}`, { stdio: 'pipe' }); } catch (e) { fails.push(`node --check ${f}: ${String(e.stderr).split('\n')[0]}`); }
}

const run = (name, cmd, cmdArgs, env = {}) => new Promise(res => {
  const p = spawn(cmd, cmdArgs, { env: { ...process.env, TZ: 'America/New_York', ...env } });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  p.on('close', code => res({ name, code, out }));
});
// The checks two at a time (two cores), the season alongside; a failure is run once more alone.
const queue = [...pickC].map(c => () => run(c, 'node', [H + c + '.mjs']));
if (season) queue.unshift(() => run('season', 'node', [H + 'sim-season.js', '162', '1']));
const results = [];
await Promise.all([0, 1].map(async () => { while (queue.length) results.push(await queue.shift()()); }));
for (const r of results.filter(r => r.code !== 0)) {
  const again = r.name === 'season' ? await run('season', 'node', [H + 'sim-season.js', '162', '1']) : await run(r.name, 'node', [H + r.name + '.mjs']);
  if (again.code !== 0) fails.push(`${r.name}:\n` + again.out.split('\n').filter(l => /FAIL|Error/.test(l)).slice(0, 10).join('\n'));
  else console.log(`  ${r.name}: passed on a rerun alone`);
}

if (pickT.size) {
  try { execSync('curl -s -o /dev/null http://127.0.0.1:8765/baseball-gm/'); }
  catch { spawn('python3', ['-m', 'http.server', '8765', '--bind', '127.0.0.1'], { cwd: join(ROOT, '..'), detached: true, stdio: 'ignore' }).unref();
          await new Promise(r => setTimeout(r, 2000)); }
  const r = await run('screens', 'bash', [H + 'screens.sh', OUT + '/ui', ...pickT]);
  if (r.code !== 0) fails.push('screens:\n' + r.out.split('\n').slice(1).join('\n'));
}

const secs = Math.round((Date.now() - t0) / 1000);
console.log(`\n${fails.length ? 'FAILED' : 'PASSED'} in ${Math.floor(secs / 60)}m ${secs % 60}s`);
fails.forEach(f => console.log('── ' + f));
process.exit(fails.length ? 1 : 0);
