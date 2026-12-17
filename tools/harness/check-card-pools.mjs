// §122.57 r182 the card pools, read as the engine reads them: every pool is wired, every condition a card names is
// one the engine checks (or a marker listed here with what enforces it), every follow-up has a live parent, no two
// live cards share an id, and each card comes back only as its rule allows.
//   node tools/harness/check-card-pools.mjs
import './shims.js';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const P  = await import('../../data/cards-pool.js');
const Mn = await import('../../data/cards-money.js');
const Mo = await import('../../data/cards-moments.js');
const Aw = await import('../../data/cards-away.js');   // r217 §122.96 off days and the road
const Wi = await import('../../data/cards-winter.js');   // r218 §122.97 the winter
const Pf = await import('../../data/cards-profile.js');   // r219 §122.98 the GM's reputation
const CE = await import('../../engine/CardEngine.js');

const results = [];
const check = (label, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${!ok && detail ? `  — ${detail}` : ''}`); };

// The engine's source: a condition is read if its name appears there (r290 §122.171 CardEngine's code is in engine/cards/).
const src = ['engine', 'engine/cards', 'ui', 'ui/screens', 'ui/components'].flatMap(d => {
  try { return fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(root, d, f), 'utf8')); } catch { return []; }
}).join('\n');

// Keys that are not conditions, or are enforced by something other than their own name.
const MARKERS = {
  _isPreGame: 'which moment (the pool it is in)', _isInGame: 'which moment (the pool it is in)',
  _usesSignToken: 'author note: the card names a free agent (CardTokens)', _usesOwnerToken: 'author note: {owner_request}',
  _rosterContract: 'author note: the roster action (onYes / onNo)', _catcherOnly: 'author note: {active_catcher}',
  _requiresBPCoverage: 'the action\'s own feasibility (CardActions.canSpare)', _requiresCatcherCoverage: 'the action\'s own feasibility (CardActions.canSpare)',
  _expireFx: 'superseded by the default answer plus autoResolveTax (§78.8)',
  _backfire: 'author note: a notice that a yes went wrong (check-backfire, r397 §122.295)',
  _fx: 'author note: the result a response is on top of (check-backfire, r404 §122.302)',
  _goodLuck: 'author note: a notice that it went better than expected (check-backfire, r401 §122.299)',
};

const all = [];
for (const [name, v] of Object.entries({ ...P, ...Mn, ...Aw, ...Wi, ...Pf })) {
  if (!Array.isArray(v) || name === 'COMPOSE_RESPONSE_POOL') continue;
  // (how a ballpark booking went: follow-ups, led to by the booking's `_outcomes`)
  const pool = name === 'AWAY_FOLLOWUPS' ? 'FOLLOWUP_POOL' : name;
  for (const e of v) { const d = e?.card || e; if (d?.id) all.push({ pool, d, type: e?.card ? e.type : null }); }
}
const live = all.filter(x => !x.d._retired);

// 1. Every exported pool is dealt from (CardEngine names it).
// r290 §122.171 CardEngine is a front; its code is in engine/cards/
const ceSrc = ['engine/CardEngine.js', ...fs.readdirSync(path.join(root, 'engine/cards')).filter(f => f.endsWith('.js')).map(f => `engine/cards/${f}`)]
  .map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const unwired = Object.keys(P).filter(n => Array.isArray(P[n]) && n.endsWith('_POOL') && !new RegExp(`\\b${n}\\b`).test(ceSrc));
check(`every pool is wired into the engine (${Object.keys(P).filter(n => n.endsWith('_POOL')).length} pools)`, unwired.length === 0, unwired.join(', '));

// 2. Every condition a live card names is read.
const unread = {};
for (const { d } of live) for (const k of Object.keys(d)) if (k.startsWith('_') && !MARKERS[k] && !src.includes(k)) (unread[k] ||= []).push(d.id);
check(`every condition a card names is one the engine checks (${live.length} live cards)`, Object.keys(unread).length === 0,
      Object.entries(unread).map(([k, ids]) => `${k}: ${ids.slice(0, 4).join(' ')}`).join('; '));

// 3. No two live cards share an id (a card's log and its once-a-season rule are by id).
// (one card shared by two pools is one card; a follow-up's versions — success, setback — share their parent's id)
const seen = new Map(), dup = [];
for (const { d, pool, type } of live) {
  const k = d.id, prev = seen.get(k);
  if (prev && prev.d !== d && !(pool === 'FOLLOWUP_POOL' && prev.pool === pool && prev.type === type)) dup.push(k);
  seen.set(k, { d, pool, type });
}
check('no two live cards share an id', dup.length === 0, [...new Set(dup)].join(', '));

// 4. Every live follow-up hangs off a live card that chains it.
const byId = new Map(live.filter(x => x.pool !== 'FOLLOWUP_POOL').map(x => [x.d.id, x.d]));
// (r397 §122.295 the around, after-game and live sets lead to follow-ups too: their backfires)
for (const f of ['cards-around', 'cards-aftergame', 'cards-live', 'cards-city']) for (const v of Object.values(await import(`../../data/${f}.js`)))
  if (Array.isArray(v)) for (const d of v) if (d?.id && !d._retired && !byId.has(d.id)) byId.set(d.id, d);
const outcomeOf = new Set(live.flatMap(x => (x.d._outcomes || []).map(([id]) => id)));   // r217 a booking's outcomes (CardActions park_event)
// (r355 §122.256 or one of its angles chains it: x3's first-day ask → x3_followup)
const chains = (d) => !!d && (!!d._followup || Object.values(d._angles || {}).some(a => a?._followup));
const orphans = live.filter(x => x.pool === 'FOLLOWUP_POOL' && !chains(byId.get(x.type)) && !src.includes(`'${x.d.id}'`) && !outcomeOf.has(x.d.id));
check('every follow-up has a live card that leads to it', orphans.length === 0, orphans.map(x => `${x.d.id} (after ${x.type})`).join(', '));

// 5. A notice (nothing to decide) reads like the other notices.
const twoSame = live.filter(x => x.d.yesLabel && x.d.yesLabel === x.d.noLabel).map(x => x.d.id);
check(`a card with one answer is shown as a notice (${twoSame.length} such cards; CardEngine shows "Understood")`, /const notice = /.test(ceSrc));

// 6. Every live pool card has a repeat rule; the half hour before first pitch is part of the pre-game moment.
// (the winter's cards come back by their own rule: _winterMax a winter, WinterStory.pickCard)
const noRule = live.filter(x => !['FOLLOWUP_POOL', 'MANAGER_CONTRACT_POOL', 'COACHING_CONTRACT_POOL', 'WINTER_POOL'].includes(x.pool) && !CE.cardRepeatRule(x.d.id)).map(x => x.d.id);
check('every live pool card has a rule for coming back', noRule.length === 0, noRule.slice(0, 8).join(', '));
check('the half-hour cards are dealt at the pre-game moment', P.PREGAME30_POOL.filter(d => !d._retired).every(d => CE.cardRepeatRule(d.id)?.pool === 'PREGAME_POOL'));
const stories = live.filter(x => x.d._oncePerSeason || CE.cardRepeatRule(x.d.id)?.once).length;
console.log(`  (${stories} story cards once a season; ${live.length - stories} may come back)`);

console.log(results.every(Boolean) ? '\nALL PASS' : '\nFAILED');
process.exit(results.every(Boolean) ? 0 : 1);
