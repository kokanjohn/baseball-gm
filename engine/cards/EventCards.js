/**
 * engine/cards/EventCards.js
 * r300 §122.189 The calendar's stories, told (the design: §122.188). Calendar.js lays the season out and says what
 * each story needs; this writes it: the season's events into s.calendar, each step's message on its day, the weather's
 * verdict on each event day (a single-day event called off moves, or the organizer asks for a home game's day; a
 * multi-day one loses the day), and how it went (its money and the atmosphere, posted on the day the wrap-up comes).
 *
 *   deliverEventSteps(context)   after each of our games (checkAndDeliver): everything due before the next one is
 *                                written now, at its own moment, so the look-ahead and live play make the same messages
 *
 * Every message comes through _deliverAt (the one way in), keyed `event:<id>:<step>`. Event messages count toward the
 * day plan like the world's own (they aren't drawn: a story's step can't wait for room).
 */
import { changeAtmosphere } from '../Atmosphere.js';   // r387 §122.288
import * as StateManager from '../../store/StateManager.js';
import { CALENDAR } from '../../data/constants.js';
import { EVENT_STEPS, EVENT_NOTICES } from '../../data/cards-events.js';
import * as Cal from '../Calendar.js';
import * as Finance from '../FinanceEngine.js';
import { clockNow } from '../Clock.js';
import { dice, diceSeed, withDice } from '../Dice.js';
import { ballDate } from '../BallDate.js';
import { _deliverAt } from './Delivery.js';
import { _createInstance } from './Selection.js';

const DAY = 86_400_000, HOUR = 3_600_000;
const STEP = Object.freeze(Object.fromEntries([...EVENT_STEPS, ...EVENT_NOTICES].map(d => [d._eventStep, d])));
const day0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const kFmt = (k) => (k >= 1000 ? `$${(k / 1000).toFixed(k % 1000 === 0 ? 0 : 1)}M` : `$${k}K`);
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];   // r345 §122.246 a game by its date, never a weekday
const _dateOf = (st, ms) => { const d = ballDate(st, ms); return `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`; };
const SNAGS = ['stage crew is a day behind', 'tent rental arrived short', 'vendors\' power hookups failed inspection', 'fencing contractor never showed', 'sound rig is stuck at the loading dock'];

/** The season's calendar in state: laid out the first time it's needed (the events already past left behind). */
function ensureCalendar(atMs) {
  const st = StateManager.get();
  const season = st.seasonNum || 1;
  if (st.calendar?.season === season) return st.calendar;
  const events = Cal.layoutSeason(st).map(e => ({ ...e, ...(e.start < day0(atMs) + 3 * DAY ? { past: true } : {}) }));
  if (!events.length) return null;
  StateManager.mutate(s => { s.calendar = { season, events }; });
  return StateManager.get().calendar;
}

/** Write to one event (inside its own mutate). */
const update = (id, fn) => StateManager.mutate(s => { const ev = s.calendar?.events?.find(e => e.id === id); if (ev) fn(ev); });

/** "the March 16 game against the Gulls" (r345: by its date). */
const gameWords = (st, g) => `the ${_dateOf(st, g.gameTime)} game against the ${g.opponent || 'visitors'}`;

/** A cost for a step, from its range ($K). */
const costOf = (st, ev, step) => {
  const r = CALENDAR.costK[step];
  if (!r) return 0;
  const scale = Cal.EVENT_DEFS[ev.defId].size === 'big' ? 1 : CALENDAR.smallCost;   // (a small event's asks are smaller)
  return Math.max(5, Math.round((r[0] + dice(diceSeed(st), 'cal-cost', ev.id, step)() * (r[1] - r[0])) * scale / 5) * 5);
};

/** r331 §122.232 the weather took a day (or all) of an event: make it up to the organizer (a gift; warmer), or leave it to them. */
const wxMend = (ev, values = {}) => {
  const k = CALENDAR.wxMendK;
  return [{ values: { ...values, gift: kFmt(k) }, amountsK: { gift: k } },
          { _toastOnly: false, _result: true, autoResolve: 'skip', _noRec: true, _gmReason: 'relations', _budgetCost: 'gift',
            yesLabel: ['Make It Up to {organizer} ({gift})', 'Something for {organizer} ({gift})', 'Cover Some of Their Loss ({gift})'],
            noLabel: ['Leave It to Them', 'The Weather\'s Nobody\'s Fault', 'Nothing More From Us'],
            party: Cal.EVENT_DEFS[ev.defId]?.party || undefined, partyW: { yes: 1, no: -0.5, ignored: -0.5 } }];
};

/** Make a step's message and park it for `atMs`. */
function send(st, ev, step, atMs, extra = {}, def = null) {
  const base = STEP[step];
  if (!base) return null;
  const edef = Cal.EVENT_DEFS[ev.defId];
  const f = Cal.eventFacts(st, ev, extra);
  const big = edef.size === 'big';
  const cardDef = {
    ...base, ...(def || {}),
    from: `event:${ev.defId}`,   // (its history: this event's organizer, year to year)
    sender: base.sender === '{dept}' ? edef.dept : base.sender,
    ...(step === 'ask' ? { autoResolve: big ? 'no' : 'yes', party: edef.party || undefined, partyAsk: 'request',
                           partyMoment: { yes: `${f.values.event} at the ballpark`, no: `${f.values.event} the club turned down` } } : {}),
    ...(big && ['ask', 'terms', 'wx_move', 'wx_off', 'wx_lost', 'wx_cancel', 'done'].includes(step) ? { _tier: 'important' } : {}),   // (a big event's decisions and news reach the GM in Important only)
  };
  // (its words from its own seeded stream, by its key: the same message in live play and the look-ahead's catch-up)
  const inst = withDice(dice(diceSeed(st), 'event-msg', ev.id, step), () => _createInstance(cardDef, { _facts: { values: f.values, amountsK: f.amountsK } }, st));
  if (!inst) return null;
  const expiresAtMs = extra.expiresAtMs ?? Math.min(atMs + 4 * DAY, Cal.startOf(ev) + (edef.hour || 12) * HOUR - HOUR);
  return _deliverAt({ ...inst, _eventId: ev.id, _eventStep: step, _rosterKey: `event:${ev.id}:${step}`, expiresAtMs: Math.max(expiresAtMs, atMs + 2 * HOUR) }, atMs);
}

/**
 * After one of our games: everything the calendar has due before the next one.
 */
export function deliverEventSteps(context = {}) {
  let st = StateManager.get();
  if (!Cal.calendarRuns(st)) return;
  const now = clockNow();
  const cal = ensureCalendar(now);
  if (!cal) return;
  const nextT = context?.nextGame?.gameTime;
  const horizon = (Number.isFinite(nextT) ? Math.max(nextT, now) : now) + 12 * HOUR;
  for (const ev0 of cal.events) {
    st = StateManager.get();
    const ev = st.calendar.events.find(e => e.id === ev0.id);
    if (!ev || ev.past || ev.cancelled || ev.done) continue;
    const edef = Cal.EVENT_DEFS[ev.defId];
    const ask = Cal.answerOf(st, ev, 'ask');
    if (ask === 'no') continue;

    // The story's steps, each on its day.
    for (const { step, dueAt } of Cal.stepPlan(st, ev)) {
      if (dueAt > horizon || Cal.stepMade(st, ev, step) || (ev.skipped || []).includes(step)) continue;
      if (step !== 'ask' && dueAt < now - 3 * DAY) { update(ev.id, e => { e.skipped = [...(e.skipped || []), step]; }); continue; }
      const extra = { values: {}, amountsK: {} };
      const k = costOf(st, ev, step);
      if (k) { extra.values.cost = kFmt(k); extra.amountsK.cost = k; }
      if (step === 'parking') {
        const days = new Set(Cal.eventDays(ev));
        const g = (st.schedule || []).find(x => x.isHome && !x.cancelled && days.has(day0(x.gameTime)));
        if (!g) { update(ev.id, e => { e.skipped = [...(e.skipped || []), step]; }); continue; }
        extra.values.clash_game = gameWords(st, g);
      }
      if (step === 'tiein') {
        const t = Math.round((CALENDAR.tieinK[0] + dice(diceSeed(st), 'cal-tiein', ev.id)() * (CALENDAR.tieinK[1] - CALENDAR.tieinK[0])) / 5) * 5;
        extra.values.tiein = kFmt(t); extra.amountsK.tiein = t;
      }
      if (step === 'eve') extra.values.snag = SNAGS[Math.floor(dice(diceSeed(st), 'cal-snag', ev.id)() * SNAGS.length)];
      const card = send(st, ev, step, Math.max(dueAt, now + 5 * 60_000), extra);
      if (!card && step === 'ask') update(ev.id, e => { e.past = true; });   // (no room for its first contact)
    }
    if (Cal.answerOf(StateManager.get(), ev, 'ask') !== 'yes') continue;

    // A move the organizer asked for, answered: the day it goes to.
    st = StateManager.get();
    if (ev.pendingMove && Cal.answerOf(st, ev, `wx_move`) != null) {
      const yes = Cal.answerOf(st, ev, 'wx_move') === 'yes';
      update(ev.id, e => { e.moved = { from: e.pendingMove.from, to: yes ? e.pendingMove.ask : e.pendingMove.to, n: (e.moved?.n || 0) + 1 }; e.wx = {}; delete e.pendingMove; });
      continue;
    }
    if (ev.pendingMove) continue;

    // The weather on each day of it, read at 7 AM.
    for (const d of Cal.eventDays(ev)) {
      if ((ev.wx || {})[d] != null || d < day0(now)) continue;
      const v = Cal.dayVerdict(st, ev, d);
      if (v.readAt > horizon) continue;
      update(ev.id, e => { e.wx = { ...(e.wx || {}), [d]: v.chance }; });
      if (!v.off) continue;
      if (ev.days > 1) {
        update(ev.id, e => { e.lost = [...(e.lost || []), d]; });
        send(StateManager.get(), ev, 'wx_lost', v.readAt, ...wxMend(ev));
        continue;
      }
      // a single day: a new date (the organizer may ask for a home game's day), or no date left
      const r = Cal.reschedule(st, ev, d, StateManager.get().calendar.events);
      const twice = (ev.moved?.n || 0) >= 1;
      if (twice || r.to == null) {
        update(ev.id, e => { e.cancelled = true; });
        send(StateManager.get(), ev, 'wx_cancel', v.readAt, ...wxMend(ev));
      } else if (r.ask != null) {
        update(ev.id, e => { e.pendingMove = { from: d, ask: r.ask, to: r.to }; });
        const clashG = (st.schedule || []).find(x => x.isHome && !x.cancelled && day0(x.gameTime) === r.ask);
        send(StateManager.get(), ev, 'wx_move', v.readAt, { values: { clash_day: Cal.dayWords(st, r.ask), open_day: Cal.dayWords(st, r.to), clash_game: clashG ? gameWords(st, clashG) : 'our game' }, expiresAtMs: v.readAt + 4 * HOUR });
      } else {
        update(ev.id, e => { e.moved = { from: d, to: r.to, n: (e.moved?.n || 0) + 1 }; e.wx = {}; });
        send(StateManager.get(), ev, 'wx_off', v.readAt, ...wxMend(ev, { open_day: Cal.dayWords(st, r.to) }));
      }
      break;
    }

    // How it went: the morning after its last day.
    st = StateManager.get();
    const evNow = st.calendar.events.find(e => e.id === ev.id);
    if (!evNow || evNow.cancelled || evNow.done || evNow.pendingMove) continue;
    const days = Cal.eventDays(evNow);
    const after = new Date(days[days.length - 1] + DAY); after.setHours(10, 0, 0, 0);
    if (after.getTime() > horizon) continue;
    const o = Cal.outcome(st, evNow);
    // r329 §122.230 how it went, as a decision: a gift for the organizer (warmer with them), or Thank You; after trouble,
    // make it right with them, or leave it there. (Unanswered: as it was, the organizer's memory of how it went.)
    const giftK = o.trouble ? CALENDAR.doneMendK : o.good ? CALENDAR.doneGiftK : CALENDAR.doneGiftSmallK;
    const card = send(st, evNow, 'done', after.getTime(), { values: { result_line: o.line, result_line_cap: o.lineCap, take: o.takeK ? kFmt(o.takeK) : 'nothing but the goodwill', gift: kFmt(giftK) }, amountsK: { gift: giftK } }, {
      autoResolve: 'skip', _toastOnly: false, _result: true, _gmReason: 'relations', _budgetCost: 'gift', _noRec: true,
      ...(o.trouble ? { yesLabel: ['Make It Right With Them ({gift})', 'Smooth It Over ({gift})', 'Send an Apology and a Gift ({gift})'], noLabel: ['Leave It There', 'Let It Go', 'Move On'] }
                    : { yesLabel: ['Send {organizer} a Gift ({gift})', 'A Thank-You Gift ({gift})', 'Flowers and a Note ({gift})'], noLabel: 'Thank You' }),
      party: edef.party || undefined, partyW: o.trouble ? { yes: 0, no: -1, ignored: -1 } : o.good ? { yes: 2.5, no: 1.5, ignored: 1 } : { yes: 1.5, no: 0.5, ignored: 0.5 },
      ...(o.good && edef.size === 'big' ? { partyBig: true } : {}),
      partyMoment: o.good ? { any: `${Cal.eventFacts(st, evNow).values.event} at the ballpark` } : o.trouble ? { any: `the trouble at ${Cal.eventFacts(st, evNow).values.event}` } : undefined,
    });
    const at = card?.deliverAtMs ?? after.getTime();
    StateManager.mutate(s => {
      const e = s.calendar.events.find(x => x.id === evNow.id);
      if (e) e.done = true;
      const fin = s.userTeam?.finances;
      if (o.takeK) Finance.post(fin, o.takeK, 'events', `Hosting: ${edef.title}`, at);
      if (o.repairK) Finance.post(fin, -o.repairK, 'facilities', 'Field repairs after an event', at);
      if (o.atmo) changeAtmosphere(s, o.atmo, { source: 'event', kind: 'community', atMs: at });   // r387 §122.288
    });
  }
}
