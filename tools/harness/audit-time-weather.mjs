/**
 * tools/harness/audit-time-weather.mjs — r441 §122.341 the deep audit: do a message's time words and weather words fit
 * the moment it lands? (The user's ask, Dec 29.) AUDIT ONLY: it lists, it fixes nothing.
 *
 * Plays DAYS days of a Hardcore club (the GM answering, so replies and follow-ups come too), and reads every message
 * as it reaches Messages against what was true then: the local hour, our games (today, tomorrow, last night, yesterday),
 * the day's clock (GameDay.dayTimeline), and the weather at the park (observed now, fallen in the last day, forecast for
 * the next game). Rules → findings by rule and by card, with an example each, to the console and to OUT (JSON).
 *
 *   node tools/harness/audit-time-weather.mjs [DAYS=250] [OUT=/tmp/time-weather.json]
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import { writeFileSync } from 'node:fs';
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as CE from '../../engine/CardEngine.js';
import { watchEntry } from '../../engine/cards/Entry.js';
import { judgeCard } from './time-weather-rules.mjs';
import { MS_DAY, MS_HOUR } from '../../engine/WeatherClimate.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '250', 10);
const OUT = process.argv[3] || '/tmp/time-weather.json';
const S = () => SM.get();

seedRandom(4273);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
SM.mutate(s => { s.settings.messageMode = 'hardcore'; });

const seen = new Map();
let probe = null;
watchEntry((via, where, cards) => {
  if (where !== 'inbox') return;
  for (const c of cards) {
    if (!c?.instanceId || seen.has(c.instanceId)) continue;
    const row = judgeCard(S(), c);
    seen.set(c.instanceId, row);
  }
});

// the GM answers, so replies and follow-ups come too
const start = clock.get();
await liveUntil(start + DAYS * MS_DAY, { onStep: () => {
  for (const c of CE.getInbox()) if (!c.resolved) { try { CE.resolve(c.instanceId, Math.random() < 0.6 ? 'yes' : 'no', { pick: c._choices?.[0]?.key }); } catch { /* */ } }
} });

const rows = [...seen.values()].filter(Boolean);
const bad = rows.filter(r => r.flags.length);
const byRule = {};
for (const r of bad) for (const f of r.flags) {
  const e = (byRule[f.rule] ||= { n: 0, cards: {}, ex: [] });
  e.n++; e.cards[r.id] = (e.cards[r.id] || 0) + 1;
  if (e.ex.length < 4) e.ex.push({ card: r.id, h: r.h, word: f.word, why: f.why });
}
console.log(`\n${rows.length} messages over ${DAYS} days; ${bad.length} with a finding (${(100 * bad.length / rows.length).toFixed(1)}%)`);
for (const [rule, e] of Object.entries(byRule).sort((a, b) => b[1].n - a[1].n)) {
  console.log(`\n${rule}: ${e.n}  [${Object.entries(e.cards).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}×${v}`).join(', ')}]`);
  for (const x of e.ex) console.log(`   ${x.card} @${x.h}: "${x.word}" — ${x.why}`);
}
writeFileSync(OUT, JSON.stringify({ rows: bad, byRule, total: rows.length }, null, 1));
console.log(`\nwritten ${OUT}`);
