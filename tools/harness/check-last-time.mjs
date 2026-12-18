#!/usr/bin/env node
/**
 * check-last-time.mjs — r408 §122.306 a situation that comes up again remembers what came of the last answer.
 *
 * The user (Dec 17–18): a mix of learning where it makes sense, otherwise a reference to what happened; the weather
 * only as the radar had it (never rain that wasn't there).
 *   1. rain prep (field_prep): the line matches the last answer and the rain the radar had for that game; nothing
 *      while that game isn't over, and nothing the first time.
 *   2. the weather calls at home (call off, the crowd's food, a credit, rain checks): the line matches the last call
 *      and, for a game we waited on, the game's own weather plan; called early, the radar's sky.
 *   3. rest and trainer messages, per player: what we did last time (rest, or not) and whether they were hurt within
 *      two weeks of that game; slump talks: how they hit in the games after the last one. Another player's says nothing.
 *   4. crowds and prices: the soft-crowd promotion, by the crowds in the home games after it (after its own games when
 *      it ran) against those before; next season's ticket prices, by last season's crowds against the one before, and
 *      a smaller raise after a raise the crowds came down from.
 *   5. the words: no game numbers, gender-neutral, every version a sentence.
 */
import { clock, seedRandom } from './shims.js';            // MUST be first (installs globals)
import * as SM from '../../store/StateManager.js';
import { startNewGame } from '../../engine/GameEngine.js';
import { deliverFieldPrepCard } from '../../engine/cards/WeatherCards.js';
import { lastFieldPrep, lastWeatherCall, LAST_TIME, lastSitAsk, sitLastPart, lastSlump, SLUMP_LAST, SIT_LAST, lastCrowdPromo, lastTickets, TICKETS_LAST } from '../../engine/LastTime.js';
import { compose } from '../../engine/MessageParts.js';
import { ticketOffer } from '../../engine/FrontOffice.js';
import { deliverTicketCard } from '../../engine/cards/OffseasonCards.js';
import { composeText } from '../../engine/MessageParts.js';
import { decisionWords } from '../../engine/WeatherMessages.js';
import { weatherContext } from '../../engine/WeatherClimate.js';
import { rainTotal } from '../../engine/WeatherConditions.js';

let pass = 0, fail = 0;
const check = (name, ok, detail = '') => { if (ok) pass++; else fail++; console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : ' — ' + detail}`); };
const H = 3_600_000, D = 24 * H;

seedRandom(7);
const T0 = Date.UTC(2026, 4, 1, 16);
clock.set(T0);
await startNewGame({ archetypeId: 'contender', gmName: 'T', city: 'T', nickname: 'T', abbr: 'TST', icon: 'x', bannerColor: '#333', region: 'east', messageMode: 'normal' });
const S = () => SM.get();

// a wet game window and a dry one at our park, as the radar has them
const ctx = weatherContext(S()), park = ctx.map.parks.user;
const rainFor = (gt) => rainTotal(ctx, park.x, park.y, gt - LAST_TIME.beforeH * H, gt + LAST_TIME.gameH * H, 30);
const skyFor = (gt) => rainTotal(ctx, park.x, park.y, gt, gt + LAST_TIME.gameH * H, 30);
let wet = null, dry = null, wetSky = null, drySky = null;
for (let t = T0 - 60 * D; t < T0 - D && !(wet && dry && wetSky && drySky); t += 6 * H) {
  const r = rainFor(t), k = skyFor(t);
  if (!wet && r >= 0.3) wet = t;
  if (!dry && r === 0) dry = t;
  if (!wetSky && k >= 0.3) wetSky = t;
  if (!drySky && k === 0) drySky = t;
}
check('the radar has a wet game and a dry one in the weeks before', wet && dry && wetSky && drySky);

console.log('\nRain prep');
const prepCard = (gt, choice, arrived) => ({ instanceId: `lt-${gt}-${choice}`, cardId: 'field_prep', _fieldGameTime: gt, arrivedAtMs: arrived ?? gt - 20 * H,
  resolved: true, choice, sender: 'Head Groundskeeper', subject: 'x', body: 'x' });
const setPrep = (cards) => SM.mutate(s => { s.inbox = [...(s.inbox || []).filter(c => c.cardId !== 'field_prep'), ...cards]; s.scheduledCards = (s.scheduledCards || []).filter(c => c.cardId !== 'field_prep'); });
const ask = () => {
  const gt = S().schedule.find(g => g.isHome && g.gameTime > clock.get() + 30 * H)?.gameTime ?? clock.get() + 2 * D;
  deliverFieldPrepCard({ kind: 'rain', wetIn: 0, chance: 60, costK: 12, gameTime: gt, opp: 'Testers' }, clock.get());
  const c = [...(S().inbox || []), ...(S().scheduledCards || [])].filter(x => x.cardId === 'field_prep' && !x.resolved).pop();
  return c?.body || '';
};
setPrep([]);
check('the first time: nothing about a last time', !/last time/i.test(ask()));
const cases = [
  ['yes', wet, /rain came/i, 'paid, and it rained'], ['yes', dry, /missed us|stayed dry/i, 'paid, and it stayed dry'],
  ['no', wet, /rain came|rained on/i, 'skipped, and it rained'], ['no', dry, /missed us/i, 'skipped, and it stayed dry'],
  ['expired', wet, /unanswered.*rain came/i, 'unanswered, and it rained'],
];
for (const [choice, gt, re, name] of cases) {
  setPrep([prepCard(gt, choice)]);
  const body = ask();
  check(`${name}: says so`, re.test(body), body);
}
setPrep([prepCard(clock.get() + 2 * H, 'yes', clock.get() - H)]);
check('the last game not over yet: nothing (it isn\'t known)', lastFieldPrep(S(), clock.get()) === null && !/last time/i.test(ask()));
setPrep([prepCard(wet, 'yes')]);
check('the line is the radar\'s: wet means rain fell at our park', lastFieldPrep(S(), clock.get()) === 'rained' && rainFor(wet) >= LAST_TIME.wetIn);
setPrep([prepCard(dry, 'yes')]);
check('…and dry means none did', lastFieldPrep(S(), clock.get()) === 'dry' && rainFor(dry) < LAST_TIME.wetIn);

console.log('\nThe weather calls at home');
const setCalls = (calls, games = []) => SM.mutate(s => {
  s.userTeam.wxCalls = calls;
  s.schedule = [...s.schedule.filter(g => !g._lt), ...games.map(g => ({ _lt: true, isHome: true, ...g }))];
});
const words = (kind) => decisionWords(kind, { id: 'x', at: clock.get(), chance: 70, waitMin: 45, innings: 6 },
  { gameTime: clock.get() + 3 * H, opp: 'Testers', seed: 1, costK: 5, revenueK: 2, last: lastWeatherCall(S(), kind, clock.get()) }).body;
setCalls([]);
check('the first call: nothing about a last time', ['calloff', 'comps', 'sth', 'raincheck'].every(k => !/last time|the last/i.test(words(k))));
const g0 = T0 - 10 * D;
const waited = [
  [{ outcome: 'played', delays: [], startAt: g0 }, /got the game in|game got in/i, 'waited, and it got in'],
  [{ outcome: 'played', delays: [{ startT: g0 + H, endT: g0 + 2 * H }], startAt: g0 }, /long delay/i, 'waited, through a long delay'],
  [{ outcome: 'called', delays: [] }, /called early|cut the game short/i, 'waited, and it was called early'],
  [{ outcome: 'postponed', delays: [] }, /lost the game anyway|lost anyway/i, 'waited, and it was lost'],
];
for (const [plan, re, name] of waited) {
  setCalls([{ atMs: g0 - H, kind: 'calloff', choice: 'no', gameTime: g0 }], [{ gameTime: g0, wx: plan }]);
  const b = words('calloff');
  check(`${name}: says so`, re.test(b), b);
}
setCalls([{ atMs: wetSky - H, kind: 'calloff', choice: 'yes', gameTime: wetSky }]);
check('called early, and the radar had rain: says it rained', /rain came|rained through/i.test(words('calloff')));
setCalls([{ atMs: drySky - H, kind: 'calloff', choice: 'yes', gameTime: drySky }]);
check('called early, and the radar had none: says it held off', /held off|mostly dry/i.test(words('calloff')));
setCalls([{ atMs: clock.get() - H, kind: 'calloff', choice: 'no', gameTime: clock.get() + H }], [{ gameTime: clock.get() + H, wx: { outcome: 'played', delays: [] } }]);
check('the last game not over yet: nothing', lastWeatherCall(S(), 'calloff', clock.get()) === null);
setCalls([{ atMs: g0, kind: 'calloff', choice: 'no' }]);
check('an older save\'s call with no game time: nothing', lastWeatherCall(S(), 'calloff', clock.get()) === null);
for (const [pick, re] of [['free', /free food|on us/i], ['sell', /open and selling/i], ['close', /closed|stands closed/i]]) {
  setCalls([{ atMs: g0, kind: 'comps', choice: pick === 'close' ? 'no' : 'yes', pick }]);
  check(`the crowd's food: ${pick}`, re.test(words('comps')));
}
setCalls([{ atMs: g0, kind: 'sth', choice: 'yes' }]);
check('a credit given', /gave the credit|got the credit/i.test(words('sth')));
setCalls([{ atMs: g0, kind: 'raincheck', choice: 'no' }]);
check('no rain checks', /no rain checks/i.test(words('raincheck')));
setCalls([{ atMs: g0, kind: 'sth', choice: 'yes' }]);
check('one kind\'s call isn\'t another\'s', !/last time/i.test(words('raincheck')));

console.log('\nWho plays, per player');
{
  const st = S(), ids = Object.keys(st.players).filter(id => st.players[id].teamId === 'user');
  const [pid, other] = ids;
  const now = clock.get(), gt = now - 20 * D;
  const ask = (extra) => ({ instanceId: `lt-sit-${Math.random()}`, _targetPlayerId: pid, arrivedAtMs: gt - 5 * H, resolved: true, _restGame: { gameTime: gt }, subject: 'x', body: 'x', ...extra });
  const setSit = (cards, injuries = []) => SM.mutate(s => {
    s.inbox = [...(s.inbox || []).filter(c => !['rest_ask', 'trainer_flag', 'sit_slump'].includes(c.cardId)), ...cards];
    s.players[pid].injuryLog = injuries;
  });
  const cases = [
    [{ cardId: 'rest_ask', choice: 'yes' }, [], 'sat_fine', 'a rest given, no injury after'],
    [{ cardId: 'rest_ask', choice: 'no' }, [{ atMs: gt + 5 * D, label: 'Strain' }], 'played_hurt', 'kept in, hurt within two weeks'],
    [{ cardId: 'rest_ask', choice: 'no' }, [{ atMs: gt + 30 * D, label: 'Strain' }], 'played_fine', 'kept in, hurt much later: fine'],
    [{ cardId: 'rest_ask', choice: 'expired', _restWorn: true }, [], 'sat_fine', 'worn down and unanswered: the manager sat them'],
    [{ cardId: 'rest_ask', choice: 'expired' }, [], 'played_fine', 'unanswered: they played'],
    [{ cardId: 'trainer_flag', _trainerKind: 'nag', choice: 'no' }, [{ atMs: gt + 2 * D, label: 'Strain' }], 'played_hurt', 'played through a tight muscle, then hurt'],
    [{ cardId: 'trainer_flag', _trainerKind: 'october', choice: 'yes' }, [], 'played_fine', 'October: the treatment, and they played'],
    [{ cardId: 'trainer_flag', _trainerKind: 'armcare', choice: 'no' }, [{ atMs: gt + D, label: 'Elbow' }], 'sat_hurt', 'start pushed back, still hurt'],
    [{ cardId: 'trainer_flag', _trainerKind: 'stretch', choice: 'yes' }, [], null, 'the September program is about no one'],
  ];
  for (const [card, inj, want, name] of cases) { setSit([ask(card)], inj); check(name, lastSitAsk(S(), pid, now) === want, String(lastSitAsk(S(), pid, now))); }
  setSit([ask({ cardId: 'rest_ask', choice: 'yes', _restGame: { gameTime: now - 3 * D } })]);
  check('not two weeks yet, and not hurt: nothing', lastSitAsk(S(), pid, now) === null);
  setSit([ask({ cardId: 'rest_ask', choice: 'no' })]);
  check('another player\'s says nothing', lastSitAsk(S(), other, now) === null);
  setSit([ask({ cardId: 'rest_ask', choice: 'no' })], [{ atMs: gt + 5 * D, label: 'Strain' }]);
  const X = st.players[pid].name;
  const w = composeText(S(), now, { id: 'lt_test', from: 'dept:physician', was: lastSitAsk(S(), pid, now), body: '{@say}{@last}', parts: { say: ['Something.'], last: sitLastPart(X) } });
  check('the line reaches the message (the coach pushes harder after a play-through ended hurt)', w && w.body.includes(X) && /rather not|don't let us/.test(w.body), w?.body);
  const w0 = composeText(S(), now, { id: 'lt_test2', from: 'dept:physician', was: null, body: '{@say}{@last}', parts: { say: ['Something.'], last: sitLastPart(X) } });
  check('…and nothing when nothing is known', w0 && w0.body === 'Something.', w0?.body);
  // slumps: the games after the last talk
  const setLog = (l) => SM.mutate(s => { s.players[pid]._impGameLog = l.map(e => ({ ...e, stats: { ...e.stats } })); });
  const slog = (h10) => Array.from({ length: 12 }, (_, i) => ({ atMs: gt + (i + 1) * D, stats: { ab: 4, h: i < 10 ? h10[i] : 0 } }));
  for (const [choice, hits, want] of [['yes', [2,1,2,1,2,1,1,1,1,1], 'sat_out'], ['no', [0,0,1,0,1,0,0,1,0,1], 'kept_cold'], ['yes', [1,1,1,1,1,1,1,0,1,1], 'sat_better']]) {
    setSit([ask({ cardId: 'sit_slump', choice })]); setLog(slog(hits));
    check(`a slump talk: ${want}`, lastSlump(S(), pid, now) === want, String(lastSlump(S(), pid, now)));
  }
  setLog(slog([1,1,1,1,1,1,1,1,1,1]).slice(0, 6));
  check('not enough games after it: nothing', lastSlump(S(), pid, now) === null);
  check('every slump outcome has words', ['sat', 'kept'].every(a => ['out', 'cold', 'better'].every(o => SLUMP_LAST[`${a}_${o}`]?.('N').length >= 2)));
  setSit([]);
}

console.log('\nCrowds and prices');
{
  const now = clock.get(), start = now - 60 * D;
  const homes = (n, att, from) => Array.from({ length: n }, (_, i) => ({ _lt: true, isHome: true, _committed: true, gameTime: from + i * D, attendance: att(i) }));
  const promo = (choice, arrived) => ({ instanceId: `lt-promo-${choice}`, cardId: 'ag_crowd_soft', arrivedAtMs: arrived, resolved: true, choice, subject: 'x', body: 'x' });
  const setCrowd = (cards, games) => SM.mutate(s => {
    s.inbox = [...(s.inbox || []).filter(c => c.cardId !== 'ag_crowd_soft'), ...cards];
    s.schedule = [...s.schedule.filter(g => !g._lt), ...games];
  });
  const arrived = start + 6 * D - H;
  const cases = [
    ['yes', (i) => (i < 6 ? 20000 : i < 12 ? 30000 : 24000), 'yes_up', 'ran it, and the crowds stayed up after (its own games aside)'],
    ['yes', (i) => (i < 6 ? 20000 : i < 12 ? 30000 : 20200), 'yes_same', 'ran it, and the crowds went back'],
    ['yes', (i) => (i < 6 ? 20000 : i < 12 ? 30000 : 17000), 'yes_down', 'ran it, and the crowds dropped after'],
    ['no', (i) => (i < 6 ? 20000 : 23000), 'no_up', 'held prices, and the crowds picked up'],
    ['expired', (i) => (i < 6 ? 20000 : 17000), 'no_down', 'unanswered (prices held), and the crowds slipped'],
  ];
  for (const [choice, att, want, name] of cases) {
    setCrowd([promo(choice, arrived)], homes(18, att, start));
    check(name, lastCrowdPromo(S(), now) === want, String(lastCrowdPromo(S(), now)));
  }
  setCrowd([promo('yes', arrived)], homes(14, () => 20000, start));
  check('ran it, and too few games after its own: nothing', lastCrowdPromo(S(), now) === null);
  setCrowd([promo('no', arrived)], homes(18, (i) => (i < 6 ? 20000 : 23000), start));
  const all = Object.values(await import('../../data/cards-around.js')).flat().filter(Boolean);
  const def = all.find(d => (d.card || d).id === 'ag_crowd_soft');
  const out = def && compose(def.card || def, S(), now);
  check('the promotion message says it (its own reader, `_was`)', out && /picked up on their own/.test(out.body), out?.body);
  setCrowd([], []);
  const out0 = def && compose(def.card || def, S(), now);
  check('…and nothing the first time', out0 && !/last time|last promotion/i.test(out0.body), out0?.body);

  // tickets: last winter's offer kept the fill it was made on; the review has the season just played
  const season = S().seasonNum || 1;
  const tix = (choice, pct, fill, key = season - 1) => ({ instanceId: `lt-tix-${key}`, cardId: 'fo_tickets', _rosterKey: `fo:tickets:${key}`, arrivedAtMs: now - 300 * D,
    resolved: true, choice, _foOffer: { pct, fill }, subject: 'x', body: 'x' });
  const setTix = (cards, fill) => SM.mutate(s => {
    s.inbox = [...(s.inbox || []).filter(c => c.cardId !== 'fo_tickets'), ...cards];
    s.offseason = { ...(s.offseason || {}), review: { ...(s.offseason?.review || {}), outcome: 'playoffs', gate: { games: 81, fill, sellouts: 0, avg: 30000, capacity: 40000, gateK: 9000 } } };
  });
  const tcases = [
    [tix('yes', 0.05, 0.85), 0.80, 'raise_down', 'a raise, and the crowds came down'],
    [tix('yes', 0.05, 0.85), 0.84, 'raise_held', 'a raise, and the crowds held'],
    [tix('yes', -0.10, 0.60), 0.66, 'cut_up', 'a cut, and more fans came'],
    [tix('no', 0.03, 0.80), 0.75, 'held_down', 'held, and the crowds came down anyway'],
    [tix('expired', 0.03, 0.80), 0.80, 'held_up', 'unanswered (held), and the crowds held up'],
  ];
  for (const [card, fill, want, name] of tcases) { setTix([card], fill); check(name, lastTickets(S(), now) === want, String(lastTickets(S(), now))); }
  setTix([tix('yes', 0.05, 0.85, season - 2)], 0.80);
  check('an older winter\'s says nothing', lastTickets(S(), now) === null);
  setTix([], 0.80);
  const plain = ticketOffer(S());
  setTix([tix('yes', 0.05, 0.85)], 0.80);
  const learned = ticketOffer(S());
  check('after a raise the crowds came down: a smaller raise', plain.pct > 0 && learned.pct > 0 && learned.pct < plain.pct && learned.smaller, `${plain.pct} → ${learned.pct}`);
  deliverTicketCard(now, now + 30 * D);
  const tc = [...(S().inbox || []), ...(S().scheduledCards || [])].filter(c => c.cardId === 'fo_tickets' && !c.resolved).pop();
  check('…and the message says why', tc && TICKETS_LAST.raise_down.some(t => tc.body.includes(t)) && TICKETS_LAST.smaller.some(t => tc.body.includes(t)), tc?.body);
  setTix([tix('yes', -0.10, 0.60)], 0.66);
  check('no smaller raise after a cut', !ticketOffer(S()).smaller);
  setTix([], 0.80);
}

console.log('\nThe words');
const src = (await import('node:fs')).readFileSync(new URL('../../engine/WeatherMessages.js', import.meta.url), 'utf8');
const block = src.slice(src.indexOf('function lastWords'), src.indexOf('export function decisionWords'));
const wc = (await import('node:fs')).readFileSync(new URL('../../engine/cards/WeatherCards.js', import.meta.url), 'utf8');
const prep = wc.slice(wc.indexOf('      last: [{ when'), wc.indexOf('      limit: [`It won'));
const lt = (await import('node:fs')).readFileSync(new URL('../../engine/LastTime.js', import.meta.url), 'utf8');
const ltWords = lt.slice(lt.indexOf('export function sitLastPart'), lt.indexOf('export function lastSlump')) + lt.slice(lt.indexOf('export const SLUMP_LAST'), lt.indexOf('export const CROWD_LAST')) + lt.slice(lt.indexOf('export const TICKETS_LAST'), lt.indexOf('export const WAS_READERS'));
const around = (await import('node:fs')).readFileSync(new URL('../../data/cards-around.js', import.meta.url), 'utf8');
const promoWords = around.slice(around.indexOf("last: [\n        { when: { againWas: 'yes_up'"), around.indexOf('      open: [', around.indexOf("againWas: 'yes_up'")));
const lines = [...(block + prep + ltWords + promoWords).matchAll(/'((?:[^'\\\n]|\\.)+)'|`([^`]+)`/g)].map(m => (m[1] || m[2]).replace(/\\'/g, "'")).filter(t => / /.test(t));
check(`no game numbers (${lines.length} lines)`, lines.every(t => !/\b(atmosphere|morale|trust|\d+%)\b/i.test(t)));
check('gender-neutral', lines.every(t => !/\b(he|she|his|her|him|hers)\b/i.test(t)));
check('every one a sentence', lines.every(t => /[.]$/.test(t.trim())), lines.filter(t => !/[.]$/.test(t.trim())).join(' | '));

console.log(`\n${fail ? 'FAILED' : 'ALL PASSED'} — ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
