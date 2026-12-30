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
import { composeFacts } from '../../engine/ComposeFacts.js';
import { weatherContext, localHour, localDayStart, MS_DAY, MS_HOUR } from '../../engine/WeatherClimate.js';
import { liveUntil } from './drive.mjs';

const DAYS = parseInt(process.argv[2] || '250', 10);
const OUT = process.argv[3] || '/tmp/time-weather.json';
const S = () => SM.get();

seedRandom(4273);
await startNewGame({ archetypeId: 'contender', gmName: 'Test GM', city: 'Testville', nickname: 'Testers', abbr: 'TST', icon: '🧪', bannerColor: '#3366cc', region: 'east' });
SM.mutate(s => { s.settings.messageMode = 'hardcore'; });

const seen = new Map();
const clockSkew = { n: 0, off: 0 };
let probe = null;
watchEntry((via, where, cards) => {
  if (where !== 'inbox') return;
  for (const c of cards) {
    if (!c?.instanceId || seen.has(c.instanceId)) continue;
    const row = judgeIn(c);
    seen.set(c.instanceId, row);
  }
});

const sents = (t) => t.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
const PAST = /\b(left|went|started|began|was|were|did|had|ran|came|called|arrived|took|opened|closed|ended|finished|happened|got)\b/i;

function hourFrom(word, ampm) {
  let [h, m] = word.split(':').map(Number); m = m || 0;
  if (ampm) { if (/p/i.test(ampm) && h < 12) h += 12; if (/a/i.test(ampm) && h === 12) h = 0; }
  else if (h >= 1 && h <= 7) h += 12;
  return h + m / 60;
}

function judgeIn(c) {
  const st = S(), at = c.arrivedAtMs;
  if (!Number.isFinite(at)) return null;
  const tz = weatherContext(st).tzMin ?? 0;
  const devHour = (t) => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };   // the clock the GM sees (the device's, with DST)
  const midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const h = devHour(at);
  clockSkew.n++; if (Math.abs(localHour(at, tz) - h) > 0.01 && Math.abs(Math.abs(localHour(at, tz) - h) - 24) > 0.01) clockSkew.off++;
  const f = composeFacts(st, at);
  const dayStart = midnight(at);
  const games = (st.schedule || []).filter(g => Number.isFinite(g.gameTime) && !g.cancelled);
  const dayOf = (g) => Math.round((midnight(g.gameTime) - dayStart) / MS_DAY);
  const gameOn = (d, pred = () => true) => games.some(g => dayOf(g) === d && pred(g));
  const hrOf = (g) => devHour(g.gameTime);
  const today = gameOn(0), tomorrow = gameOn(1), yesterday = gameOn(-1);
  const lastNight = gameOn(-1, g => hrOf(g) >= 17) || games.some(g => dayOf(g) === 0 && g.gameTime < at && hrOf(g) >= 17 && h < 3);
  const tonightGame = gameOn(0, g => hrOf(g) >= 17 && g.gameTime + 4 * MS_HOUR > at);
  const ng = f.nextGame();
  const text = `${c.subject || ''}\n${c.body || ''}`;
  const buttons = `${c.yesLabel || ''}\n${c.noLabel || ''}`;
  const all = `${text}\n${buttons}`;
  const flags = [];
  const flag = (rule, m, why) => flags.push({ rule, word: String(m).slice(0, 60), why });

  // ── time ─────────────────────────────────────────────────
  if ((h < 8 || h >= 22.25) && !c._emergency && !c._urgent && !c.isCompose && !c._wxCrew) flag('quiet-hours', `${c.cardId} at ${h.toFixed(2)}`, 'landed outside 8 AM to 10 PM and is not an emergency');
  for (const m of all.matchAll(/\b(this morning|late this morning|this afternoon|this evening)\b/gi)) {
    const w = m[1].toLowerCase();
    if (w.includes('morning') && h >= 12) flag('morning-after-noon', w, `lands at ${h.toFixed(1)}`);
    if (w === 'this afternoon' && h >= 17) flag('afternoon-after-5', w, `lands at ${h.toFixed(1)}`);
    if (w === 'this evening' && h < 15) flag('evening-too-early', w, `lands at ${h.toFixed(1)}`);
  }
  for (const m of all.matchAll(/(?<!tomorrow's )\b(breakfast|brunch|lunch|dinner)\b/gi)) {
    const w = m[1].toLowerCase(), i = m.index;
    if (/tomorrow|last night|yesterday|after the game|postgame|post-game/i.test(all.slice(Math.max(0, i - 40), i + 40))) continue;
    const gone = (w === 'breakfast' && h >= 10.5) || (w === 'brunch' && h >= 13) || (w === 'lunch' && h >= 14.5) || (w === 'dinner' && h >= 20);
    if (gone) flag('meal-gone', w, `lands at ${h.toFixed(1)}`);
  }
  for (const m of text.matchAll(/\btomorrow'?s? (game|series|opener|first pitch|start|matchup)\b|\bthe game tomorrow\b|\btomorrow'?s? (?:night|afternoon) game\b|\bplay (?:them )?tomorrow\b/gi))
    if (!tomorrow) flag('tomorrow-no-game', m[0], 'no game tomorrow');
  for (const m of text.matchAll(/\blast night'?s? (game|loss|win|defeat|result|score|series)\b|\b(lost|won|beat|dropped|split) (?:to \w+ |them |it )?last night\b|\bin last night'?s\b/gi))
    if (!lastNight) flag('last-night-no-game', m[0], 'no game last night');
  for (const m of text.matchAll(/\byesterday'?s? (game|loss|win|defeat|result|score)\b|\b(lost|won|beat) (?:\w+ )?yesterday\b/gi))
    if (!yesterday) flag('yesterday-no-game', m[0], 'no game yesterday');
  for (const m of text.matchAll(/\b(tonight'?s? (game|first pitch)|the game tonight|play tonight|first pitch tonight)\b/gi))
    if (!tonightGame) flag('tonight-no-night-game', m[0], today ? 'today\'s game is not a night one still ahead' : 'no game today');
  for (const m of text.matchAll(/\b(before|after) the game\b|\bfirst pitch\b|\bbatting practice\b|\bpregame\b/gi))
    if (!today && !tomorrow && ng && (ng.gameTime - at) > 2 * MS_DAY) flag('game-words-no-game', m[0], `next game in ${((ng.gameTime - at) / MS_DAY).toFixed(1)} days`);
  // a clock time already gone
  for (const s of sents(text)) {
    for (const m of s.matchAll(/\b(\d{1,2}(?::\d{2})?)\s?(a\.?m\.?|p\.?m\.?)?(?=[^\d:]|$)/gi)) {
      if (!m[1].includes(':') && !m[2] && !/\bat\s*$/i.test(s.slice(0, m.index)) && !/\bby\s*$/i.test(s.slice(0, m.index))) continue;
      const th = hourFrom(m[1], m[2]); if (!(th >= 5 && th <= 24)) continue;
      if (/\b(\d{1,2})-(\d{1,2})\b/.test(m[0]) || /\$|°|%|inning|run|game \d/i.test(s.slice(Math.max(0, m.index - 6), m.index + m[0].length + 8))) continue;
      if (/\btomorrow|yesterday|last night|next \w+|tonight/i.test(s)) continue;
      if (th < h - 0.01 && !PAST.test(s)) flag('time-already-gone', `${m[0]} in "${s.slice(0, 70)}"`, `lands at ${h.toFixed(2)}`);
    }
    for (const m of s.matchAll(/\bby (noon|midday|\d{1,2}(?::\d{2})?\s?(?:a\.?m\.?|p\.?m\.?)?)/gi)) {
      const th = /noon|midday/i.test(m[1]) ? 12 : hourFrom(m[1].replace(/[a-z.\s]+$/i, ''), (m[1].match(/[ap]\.?m/i) || [])[0]);
      if (th <= h && !/tomorrow|next/i.test(s)) flag('deadline-passed', m[0], `lands at ${h.toFixed(2)}`);
    }
  }
  // "in N hours" about the game
  for (const m of text.matchAll(/\bin (\d+|two|three|four|five|six) hours?\b/gi)) {
    const n = { two: 2, three: 3, four: 4, five: 5, six: 6 }[m[1]] || Number(m[1]);
    if (ng && /game|first pitch|bus|leave|pitch/i.test(text.slice(Math.max(0, m.index - 60), m.index + 60))) {
      const real = (ng.gameTime - at) / MS_HOUR;
      if (Math.abs(real - n) > 1.6 && n <= 8) flag('hours-off', m[0], `game is in ${real.toFixed(1)} h`);
    }
  }

  // ── weather ──────────────────────────────────────────────
  const venue = ng ? f.venueId(ng) : 'user';
  const g0 = ng && ng.gameTime - at < 40 * MS_HOUR ? ng : null;
  let now = null, rain24 = null, fc = null;
  try { now = f.nowAt(venue); rain24 = f.rainPast(24, venue); fc = g0 ? f.forecastFor(g0) : null; } catch { /* */ }
  if (!probe && fc) probe = { now: Object.keys(now || {}), fc: Object.keys(fc) };
  const raining = !!now && ((now.precip?.dbz ?? 0) > 15 || (now.precip?.rateMmH ?? 0) > 0.05);
  const pct = fc ? (fc.chance ?? fc.rainChance ?? fc.pop ?? fc.precipChance ?? null) : null;
  const wetSoon = pct != null && pct >= 25;
  const wetSignal = raining || (rain24 || 0) >= 0.02 || wetSoon;
  const temp = now?.tempF ?? null;
  const RAIN = /\b(rain|rainy|rained|raining|rainout|rained out|rain delay|shower|showers|storm|storms|thunder|thunderstorm|downpour|drizzle|soaked|soggy|tarp|puddles?|mud|muddy|waterlogged|wet (field|grass|infield|outfield|dirt|ground|conditions)|the radar|the forecast)\b/gi;
  const hasWx = (w) => text.toLowerCase().includes(w);
  const NEG = /\b(no|nothing|not|isn't|aren't|won't|wouldn't|without|dry|clear|free|never|none|hasn't|haven't|don't|doesn't)\b|\bn't\b|\bif\b|\bwhether\b|\bwould\b|\bwhen\b/i;
const rainWords = sents(text).flatMap(sn => NEG.test(sn) ? [] : [...sn.matchAll(RAIN)].map(m => m[0].toLowerCase())).filter(w => w !== 'the forecast' && w !== 'the radar');
  const owner = c.sender === 'Head Groundskeeper' || /groundskeeper|weather|forecast|radar/i.test(`${c.cardId} ${c.sender}`);
  if (rainWords.length && !wetSignal && !c._wxCrew && !c._wxDecision && c._wxGameTime == null) flag('rain-words-dry', rainWords[0], `dry: now ${raining}, last 24h ${rain24}, chance ${pct}`);
  // a forecast the message quotes for our next game, against the forecast at arrival
  if (pct != null && g0 && /\bforecast|chance of\b/i.test(text)) for (const m of text.matchAll(/(\d{1,3})%\s*(?:chance|of)?[^.]{0,30}?(rain|storm|shower|snow|precip)|(?:rain|storm|showers?|snow)[^.]{0,40}?\((\d{1,3})%\)/gi)) {
    const q = Number(m[1] ?? m[3]); if (Number.isFinite(q) && Math.abs(q - pct) >= 30) flag('forecast-stale', m[0], `message says ${q}%, the forecast at arrival says ${pct}%`);
  }
  const DRY = /\b(sunny|clear skies|blue skies|beautiful (day|weather)|perfect (day|weather)|dry (field|forecast|day)|not a cloud)\b/gi;
  for (const m of text.matchAll(DRY)) if ((raining || (pct != null && pct >= 60)) && !/no rain|rain-free|nothing/i.test(text)) flag('dry-words-wet', m[0], `now raining ${raining}, chance ${pct}`);
  if (temp != null) {
    for (const m of text.matchAll(/\b(sweltering|scorching|blistering|heat wave|heat index|humid|sticky|hot (day|weather|one|out)|the heat)\b/gi)) if (temp < 78) flag('heat-words-cool', m[0], `${Math.round(temp)}°F`);
    for (const m of text.matchAll(/\b(freezing|frigid|bitter|snow|snowy|sleet|frost|icy|chilly|cold (day|weather|snap|one|out)|the cold)\b/gi)) if (temp > 62) flag('cold-words-warm', m[0], `${Math.round(temp)}°F`);
  }
  return { id: c.cardId, sender: c.sender, at, h: +h.toFixed(2), ngIn: ng ? +((ng.gameTime - at) / MS_HOUR).toFixed(1) : null, ngHour: ng ? +hrOf(ng).toFixed(2) : null, ngHome: ng?.isHome, ctx: { today, tomorrow, yesterday, lastNight, tonightGame, rain24, pct, raining, temp: temp == null ? null : Math.round(temp) }, subject: c.subject, body: (c.body || '').slice(0, 400), flags };
}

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
console.log(`the save's clock differs from the device's for ${clockSkew.off} of ${clockSkew.n} messages (${(100 * clockSkew.off / clockSkew.n).toFixed(0)}%)`);
if (probe) console.log('probe', JSON.stringify(probe).slice(0, 400));
for (const [rule, e] of Object.entries(byRule).sort((a, b) => b[1].n - a[1].n)) {
  console.log(`\n${rule}: ${e.n}  [${Object.entries(e.cards).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k}×${v}`).join(', ')}]`);
  for (const x of e.ex) console.log(`   ${x.card} @${x.h}: "${x.word}" — ${x.why}`);
}
writeFileSync(OUT, JSON.stringify({ rows: bad, byRule, total: rows.length }, null, 1));
console.log(`\nwritten ${OUT}`);
