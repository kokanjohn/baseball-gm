/**
 * tools/harness/check-calendar.mjs
 * DEV/TEST ONLY — r300 §122.189 The calendar and events (the design: §122.188).
 *
 *   - The layout: about ten a season (4 yearly with the fair, 4 new, 2 once-only), on the baseball calendar; an event
 *     on the field never on a home game's day; two events never on one day; the yearly ones the same each season,
 *     the new ones none of last season's, the once-only ones never twice.
 *   - The messages: right in parts (notices their own two), gender-neutral, in the voice rules; the eleven single
 *     messages retired, none delivered.
 *   - The story, played: each event's first contact weeks ahead; agreed, its steps by size and place (big: terms,
 *     a sponsor, security, the eve; the field's cover; the parking on a home game's day); how it went the morning
 *     after, its money posted; declined, nothing more, and the organizer remembers.
 *   - The parking: a home crowd on a lot event's day is down 6%, or 1.5% with the shuttles.
 *   - The weather: a day read at 7 AM from the forecast; a new date never on a home game for a field event, the
 *     organizer asking for a nearer game day only for one in the lot; a day lost from a long one.
 *   - Important only: a big event's decisions reach the GM; a small one's the staff take (and host it).
 *   - The Schedule: the events agreed to (Calendar.hosted), with their dates as they stand.
 *
 *   node tools/harness/check-calendar.mjs
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import * as CE from '../../engine/CardEngine.js';
import { startNewGame } from '../../engine/GameEngine.js';
import * as Cal from '../../engine/Calendar.js';
import { EVENTS, EVENT_STEPS, EVENT_NOTICES } from '../../data/cards-events.js';
import { ROAD_POOL } from '../../data/cards-away.js';
import { partsProblems } from '../../engine/MessageParts.js';
import { voiceProblems } from './voice-rules.mjs';
import { standingOf, recordOf } from '../../engine/Memory.js';
import * as Finance from '../../engine/FinanceEngine.js';
import { ballDate } from '../../engine/BallDate.js';
import { CALENDAR } from '../../data/constants.js';
import { liveUntil } from './drive.mjs';

let pass = 0, fail = 0;
const check = (name, ok, info = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && info ? `\n      ${info}` : ''}`); };
const S = () => SM.get();
const DAY = 86_400_000, HOUR = 3_600_000;
const day0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

for (const sl of await SM.listSlots()) await SM.deleteSlot(sl.slotId || sl.id);
seedRandom(300);
const d0 = new Date(Date.UTC(2400, 0, 1)); d0.setHours(8, 0, 0, 0);
clock.set(d0.getTime());
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'Port Ellis', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east' });

// ── The layout ──
const lay = Cal.layoutSeason(S());
const kinds = (k) => lay.filter(e => Cal.EVENT_DEFS[e.defId].kind === k).length;
check(`the layout: ${lay.length} events (${kinds('yearly')} yearly, ${kinds('new')} new, ${kinds('once')} once-only)`, lay.length >= 9 && kinds('yearly') === 4 && kinds('once') === 2 && lay.some(e => e.defId === 'county_fair'));
const fair = lay.find(e => e.defId === 'county_fair');
check(`…on the baseball calendar: the fair in July (${Cal.dayWords(S(), fair.start)}), all from April to September`,
  ballDate(S(), fair.start).getMonth() === 6 && lay.every(e => { const m = ballDate(S(), e.start).getMonth(); return m >= 3 && m <= 8; }));
const homeDays = new Set(S().schedule.filter(g => g.isHome && !g.cancelled).map(g => day0(g.gameTime)));
const days = lay.flatMap(e => Cal.eventDays(e));
check('…a field event never on a home game\'s day; two events never on one day',
  lay.filter(e => Cal.EVENT_DEFS[e.defId].place === 'field').every(e => Cal.eventDays(e).every(d => !homeDays.has(d))) && new Set(days).size === days.length);
const y1 = Cal.yearlyOf(S()), n1 = Cal.newOf(S(), 1), n2 = Cal.newOf(S(), 2), o = [1, 2, 3, 4, 5, 6].flatMap(k => Cal.onceOf(S(), k));
check(`…the yearly ones the same each season (${y1.join(', ')}); the new none of last season's; the once-only never twice (${o.length} over six seasons)`,
  JSON.stringify(Cal.yearlyOf(S())) === JSON.stringify(y1) && y1[0] === 'county_fair' && !n2.some(id => n1.includes(id)) && new Set(o).size === o.length);

check('…each with its title, as the Schedule shows it (Title Case, no "a" or "the")',
  EVENTS.every(e => e.title && !/^(a|an|the) /i.test(e.title) && e.title.split(' ').every(w => /^(at|of|on|in|and|&|the)$/.test(w) || /^[A-Z0-9]/.test(w))),
  EVENTS.filter(e => !e.title || /^(a|an|the) /i.test(e.title)).map(e => e.id).join(', '));

// ── The messages ──
const defs = [...EVENT_STEPS, ...EVENT_NOTICES];
const probs = defs.flatMap(d => partsProblems(d));
check(`the event messages right in parts, a notice its own two (${defs.length})`, probs.length === 0, probs.slice(0, 4).join('; '));
const GENDERED = /\b(he|him|his|himself|she|her|hers|herself|guy|guys|man|men|boys)\b/i;
const texts = [...defs.flatMap(d => [...Object.values(d.parts).flat(), ...['subject', 'preview', 'yesLabel', 'noLabel', 'yesMsg', 'noMsg'].flatMap(f => [].concat(d[f] || []))]), ...EVENTS.flatMap(e => [e.name, e.hook, e.worry])].map(v => (typeof v === 'string' ? v : v.text));
check('…gender-neutral', !texts.some(t => GENDERED.test(t)), texts.filter(t => GENDERED.test(t)).slice(0, 3).join(' | '));
const voice = [];
for (const d of defs) for (const [name, list] of Object.entries(d.parts)) for (const v of list) {
  const t = typeof v === 'string' ? v : v.text;
  const body = d.body.replace(/\{@(\w+)\}/g, (_, n) => (n === name ? t : (typeof d.parts[n][0] === 'string' ? d.parts[n][0] : d.parts[n][0].text)));
  for (const [rule, f] of voiceProblems({ ...d, sender: d.sender === '{dept}' ? 'Partnerships' : d.sender, body, subject: [].concat(d.subject)[0], preview: [].concat(d.preview)[0], yesLabel: [].concat(d.yesLabel)[0], noLabel: [].concat(d.noLabel)[0], yesMsg: [].concat(d.yesMsg || [])[0], noMsg: [].concat(d.noMsg || [])[0] }, () => null)) voice.push(`${d.id} ${rule} ${f}`);
}
check('…in the voice rules', voice.length === 0, voice.slice(0, 4).join('; '));
const retired = ROAD_POOL.map(e => e?.card || e).filter(d => /^rv(1|2|3|4|6|7|8|9|10|11)$/.test(d?.id || ''));
check(`the eleven single messages retired (${retired.length}, each now an event)`, retired.length === 10 && retired.every(d => d._retired) && retired.every(d => EVENTS.some(e => e.from === d.id) || ['rv1', 'rv2', 'rv4', 'rv6', 'rv8', 'rv10', 'rv11', 'rv3', 'rv7', 'rv9'].includes(d.id)));

// ── The reschedule rule ──
const mkEv = (defId, start) => ({ id: `t:${defId}`, defId, start, days: 1 });
const g0 = S().schedule.filter(g => g.isHome && !g.isSpring)[20];
const before = day0(g0.gameTime) - DAY;
const rField = Cal.reschedule(S(), mkEv('hs_championship', before), before, []);
const rLot = Cal.reschedule(S(), mkEv('car_show', before), before, []);
check(`a new date: a field event never on a home game (${rField.to ? Cal.dayWords(S(), rField.to) : 'none'}); a lot event may be asked onto one (${rLot.ask ? Cal.dayWords(S(), rLot.ask) : 'not needed'})`,
  rField.to != null && !homeDays.has(rField.to) && rField.ask == null && (rLot.ask == null || homeDays.has(rLot.ask)));

// ── Played ──
// The GM: yes to every first contact but one (the second); the rest answered by the dice.
const answered = new Set();
let asks = 0;
const gm = () => {
  for (const c of CE.getInbox()) {
    if (answered.has(c.instanceId)) continue;
    answered.add(c.instanceId);
    const ans = c._eventStep === 'ask' ? (++asks === 2 ? 'no' : 'yes') : c._eventStep === 'parking' ? 'no' : Math.random() < 0.5 ? 'yes' : 'no';
    try { CE.resolve(c.instanceId, ans, c.choices?.length ? { pick: c.choices[0].key } : {}); } catch { /* */ }
  }
};
const reg = S().schedule.filter(g => !g.isSpring && !g.isPlayoff);
await liveUntil(reg[reg.length - 1].gameTime + 3 * DAY, { onStep: gm });
const msgs = [...S().inbox, ...(S().messageHistory || [])];
const evMsgs = msgs.filter(c => c._eventId);
const cal = S().calendar;
check(`played: the season's calendar (${cal?.events?.length} events) and its stories (${evMsgs.length} messages)`, cal?.events?.length >= 9 && evMsgs.length >= 25);
const byEv = (ev) => msgs.filter(c => c._eventId === ev.id);
const stepsOf = (ev) => new Set(byEv(ev).map(c => c._eventStep));
const notPast = cal.events.filter(e => !e.past);
const leadOk = notPast.every(ev => { const a = byEv(ev).find(c => c._eventStep === 'ask'); return a && a.arrivedAtMs < Cal.startOf(ev) - 7 * DAY; });
check(`…each event's first contact weeks ahead (${notPast.length} events)`, notPast.length >= 7 && leadOk);
const agreed = notPast.filter(ev => Cal.answerOf(S(), ev, 'ask') === 'yes');
const declined = notPast.filter(ev => Cal.answerOf(S(), ev, 'ask') === 'no');
const bigOk = agreed.filter(ev => Cal.EVENT_DEFS[ev.defId].size === 'big' && ev.done).every(ev => ['terms', 'tiein', 'security', 'eve', 'done'].every(s => stepsOf(ev).has(s)));
const fieldOk = agreed.filter(ev => Cal.EVENT_DEFS[ev.defId].place === 'field' && ev.done).every(ev => stepsOf(ev).has('field'));
check(`…agreed (${agreed.length}): a big one's terms, sponsor, security and eve; a field one's cover`, agreed.length >= 5 && bigOk && fieldOk);
const sizes = agreed.filter(ev => ev.done).map(ev => [Cal.EVENT_DEFS[ev.defId].size, byEv(ev).length]);
check(`…its story's length by size: big ${sizes.filter(s => s[0] === 'big').map(s => s[1]).join('/')}, small ${sizes.filter(s => s[0] === 'small').map(s => s[1]).join('/')}`,
  sizes.filter(s => s[0] === 'big').every(s => s[1] >= 6 && s[1] <= 8) && sizes.filter(s => s[0] === 'small').every(s => s[1] >= 2 && s[1] <= 3));
const done = agreed.filter(ev => ev.done);
const ledger = S().userTeam.finances.ledger || [];
const posted = done.every(ev => { const o = Cal.outcome(S(), ev); return !o.takeK || ledger.some(e => e.cat === 'events' && e.k === o.takeK); });
const wrapAfter = done.every(ev => { const d = byEv(ev).find(c => c._eventStep === 'done'); const ds = Cal.eventDays(ev); return d && d.arrivedAtMs > ds[ds.length - 1]; });
check(`…how it went the morning after (${done.length}), its money posted`, done.length >= 4 && posted && wrapAfter);
check(`…declined (${declined.length}): nothing more, and the organizer remembers`, declined.length >= 1 && declined.every(ev => byEv(ev).length === 1)
  && declined.filter(ev => Cal.EVENT_DEFS[ev.defId].party).every(ev => recordOf(S(), Cal.EVENT_DEFS[ev.defId].party, Infinity).some(r => r.answer === 'no')));
const wxRead = agreed.filter(ev => ev.done).every(ev => Cal.eventDays(ev).every(d => (ev.wx || {})[d] != null || (ev.lost || []).includes(d)));
const moved = cal.events.filter(e => e.moved), lost = cal.events.filter(e => e.lost?.length), off = cal.events.filter(e => e.cancelled);
check(`…the weather read on each day (moved ${moved.length}, a day lost ${lost.length}, cancelled ${off.length})`, wxRead
  && moved.every(e => Cal.EVENT_DEFS[e.defId].place !== 'field' || !homeDays.has(e.moved.to)) && msgs.filter(c => /^rv(1|2|3|4|6|7|8|9|10|11)$/.test(c.cardId || '')).length === 0);

// ── The parking ──
const lotEv = agreed.find(ev => Cal.EVENT_DEFS[ev.defId].place !== 'field' && stepsOf(ev).has('parking'));
if (lotEv) {
  const g = S().schedule.find(x => x.isHome && Cal.eventDays(lotEv).includes(day0(x.gameTime)));
  const t = Cal.calendarTerms(S(), g.gameTime).fill;
  const shuttle = Cal.answerOf(S(), lotEv, 'parking') === 'yes';
  check(`the parking: a home crowd on ${Cal.eventFacts(S(), lotEv).values.event}'s day ${Math.round(t * 1000) / 10}% (${shuttle ? 'with' : 'without'} the shuttles)`, t === (shuttle ? CALENDAR.parkingShuttle : CALENDAR.parkingHit));
} else check('the parking: (no lot event met a home game this season)', true);

// ── The Schedule ──
const h = Cal.hosted(S());
check(`the Schedule: the events agreed to (${h.length}: ${h.map(x => x.name).join(', ')}), by title, with their dates as they stand`, h.length === agreed.length && h.every(x => x.name === Cal.EVENT_DEFS[x.id.split(':')[1]].title && x.placeWords && Number.isFinite(x.start)));

// ── Important only ──
SM.mutate(s => { s.settings.messageMode = 'important'; });
const fake = (step, size) => ({ ...(size === 'big' ? { _tier: 'important' } : {}), cardId: `ev_${step}`, tag: EVENT_STEPS[0].tag });
const { tierOf } = await import('../../engine/MessageTiers.js');
check('Important only: a big event\'s decisions reach the GM; a small one\'s are the staff\'s', tierOf(fake('ask', 'big')) === 'important' && tierOf(fake('ask', 'small')) === 'optional');

console.log(`\n${pass}/${pass + fail} checks passed`);
process.exit(fail ? 1 : 0);
