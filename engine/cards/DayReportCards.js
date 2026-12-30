/**
 * engine/cards/DayReportCards.js
 * r328 §122.228 The day reports as messages (the words and the choices: DayReports, ComposeReplies gk_report and
 * tc_report). Write to state only through StateManager.
 *
 *   planDayReport(g)            the day's report, parked when its game becomes our next one (GameEngine._planCardsFor):
 *                               a placeholder until it arrives, written then (writeDayReport) from the club as it is
 *   foldDayReports(state, due)  the weather's word as it comes (the crew's at home, the host club's relayed on the
 *                               road: `_reportDay` moments) becomes the day's report: a line in the report still on its
 *                               way (a word that must be told brings the report then), a new word in the report waiting
 *                               in Messages (the same message, back on top), or, once the report is answered, a short
 *                               report of its own (Thank You, or the day's option). A word that may be left out is left
 *                               out after the report is answered. → { due, updated }
 *   writeDayReport(state, card) the report's words and its two choices
 *   hurryDayReport(nowMs)       Compose's "Where's the field report?": the late report within the hour
 *   lateDayReport(state, nowMs) the home report that's late (null: none)
 */
import * as StateManager from '../../store/StateManager.js';
import { DAY_REPORT as R } from '../../data/constants.js';
import { reportKey, reportAt, firstOfDay, reportOption, isLate } from '../DayReports.js';
import { writeComposeReply } from '../ComposeReplies.js';
import { withHistory } from '../MessageHistory.js';
import { dice, diceSeed } from '../Dice.js';
import { clockNow } from '../Clock.js';
import { _rosterCard, _deliverAt, _cardsWithKey } from './Delivery.js';

const H = 3_600_000;
const SIDE = {
  home: { sender: 'Head Groundskeeper', avatar: '🌱', staff: 'groundskeeper', topic: 'gk_report', tag: 'WEATHER', cardId: 'field_report' },
  road: { sender: 'Travel Coordinator', avatar: '✈️', staff: 'travel', topic: 'tc_report', tag: 'OPERATIONS', cardId: 'road_report' },
};
const sideOf = (home) => (home ? SIDE.home : SIDE.road);
const roll = (state, ...k) => dice(diceSeed(state), 'day-report', ...k)();
const pickOf = (state, key, xs) => xs[Math.floor(roll(state, key, 'pick') * xs.length) % xs.length];

export function planDayReport(g) {
  const state = StateManager.get();
  if (!g || !Number.isFinite(g.gameTime) || g._committed || g.cancelled || state.offseason) return null;
  const first = firstOfDay(state, g);
  const key = reportKey(state, first);
  if (_cardsWithKey(state, key).length) return null;
  const now = clockNow();
  if (now >= first.gameTime) return null;
  const home = !!first.isHome, S = sideOf(home), V = home ? R.home : R.road;
  return _deliverAt(_rosterCard(state, {
    cardId: S.cardId, tag: S.tag, sender: S.sender, avatar: S.avatar, type: 'normal',
    _rosterKey: key, _dayReport: { home, gameTime: first.gameTime, date: first.date, lines: [] },
    subject: home ? 'The field today' : 'Today on the road', preview: home ? 'The field report' : 'The day\'s schedule', body: '',
    yesLabel: 'Thank You', noLabel: home ? 'Walk the Field With Them' : 'Cover Breakfast', autoResolve: 'skip',   // (r356 a placeholder: the written report names its offer)
    expiresAtMs: first.gameTime + V.expireH * H, _noRec: true, _gmReason: 'ballpark', _thanks: { staff: S.staff },
    _raw: { onYes: 'report_thanks', onNo: 'report_option' },
  }), Math.max(now, reportAt(state, first)));
}

/** The last option offered on this side (so the next is a different one), and whether the per diem came this series. */
function _history(state, home, g, atMs) {
  const S = sideOf(home);
  const mine = withHistory(state).filter(c => c.cardId === S.cardId || (c._dayReport?.home === home && c._reportOpt))
    .sort((a, b) => (b.arrivedAtMs || 0) - (a.arrivedAtMs || 0));
  const perDiemOffered = !home && mine.some(c => c._reportOpt === 'perdiem' && c._reportOpp === g?.opponentId && atMs - (c.arrivedAtMs || 0) < 4 * 86_400_000);
  const getawayAsked = [...withHistory(state), ...(state.scheduledCards || [])].some(c => c.cardId === 'ag_getaway' && c._around?.key === `getaway:${g?.gameTime}`);
  return { lastKey: mine.find(c => c._reportOpt)?._reportOpt || null, perDiemOffered, getawayAsked };
}

const THANKS = ['Passed along to the crew.', 'The crew will hear it.', 'Noted, with thanks.', 'They\'ll appreciate that.'];
const THANKS_ROAD = ['Thanks; we\'ll see you on the bus.', 'Noted, with thanks.', 'Appreciated.'];
const OPT_MSG = {
  hands: ['Two more on the tarp crew today.', 'The extra hands are on their way.'],
  infield: ['The crew is on the infield now.', 'Extra hours on the infield, done before first pitch.'],
  lunch: ['Lunch is on us today. The crew says thanks.', 'Lunch is ordered for the crew.'],
  walk: ['We walked it together. A couple of spots to watch, written down.', 'A good walk: we know where to look next time.'],
  flight: ['A hotel night, and we leave in the morning.', 'We go in the morning. The players will sleep in a bed tonight.'],   // (r357 a bus or a flight)
  breakfast: ['Breakfast is set for the morning.', 'Breakfast is on us.'],   // (r356 §122.257 spring has no hotel)
  perdiem: ['The per diem is up for this stop.', 'A bigger per diem for this stop. The players noticed.'],
  busmeal: ['A real meal on the bus home, set.', 'The ride back will be a good one.'],
  earlybus: ['The bus goes an hour early. Breakfast is moved up to match.', 'We leave an hour early, ahead of the rain.'],
  lunchstop: ['A lunch stop is set on the way.', 'We stop for a real lunch on the ride.'],
  water: ['Extra water and ice are loaded.', 'The ice is ordered, and the bus will be stocked.'],
  sleepin: ['Breakfast goes up late. The players sleep in.', 'The hotel holds breakfast. Let them sleep.'],
  laundry: ['The laundry goes out tonight and comes back clean.', 'The laundry service is booked.'],
  hotmeal: ['The kitchen stays open. A hot meal will be waiting.', 'Dinner is waiting at the hotel when we get back.'],
  checkout: ['Late checkout, done. Rooms until the bus.', 'The hotel holds our rooms until we leave.'],
};

/** The option's card fields (its label, its reply, what the action reads). */
function _optFields(state, key, opt, g) {
  if (!opt) return { noLabel: null, _reportOpt: null, _reportCostK: 0 };   // r439 §122.339 nothing fit the moment: a thank-you only
  return { noLabel: opt.label, _reportOpt: opt.key, _reportCostK: opt.costK || 0, ...(g && !g.isHome ? { _reportOpp: g.opponentId } : {}),
    noMsg: pickOf(state, `${key}:no`, OPT_MSG[opt.key] || ['Done.']) };
}

export function writeDayReport(state, card) {
  const d = card._dayReport;
  const g = (state.schedule || []).find(x => x.gameTime === d.gameTime) || null;
  const atMs = card.deliverAtMs;
  const S = sideOf(d.home);
  const reply = writeComposeReply(state, { topicId: S.topic, channelId: S.staff, atMs, arg: { gameTime: d.gameTime, lines: d.lines } });
  const h = _history(state, d.home, g, atMs);
  const opt = reportOption(state, g || { isHome: d.home, gameTime: d.gameTime, date: d.date }, { chance: reply?.memo?.chance ?? 0, atMs, ...h });
  let body = reply?.body || (d.lines || []).map(l => l.text).join('\n\n');
  if (opt?.line && reply?.body) { const ps = body.split('\n\n'); ps.splice(ps.length - 1, 0, opt.line); body = ps.join('\n\n'); }
  const key = card._rosterKey;
  const last = (d.lines || [])[d.lines.length - 1];
  const opp = g?.opponent || '';
  const club = (state.leagueTeams || []).find(t => t.id === g?.opponentId);
  const city = club?.city || (club?.name || g?.opponent || '').split(' ').slice(0, -1).join(' ') || 'town';
  const subject = last?.subject || pickOf(state, `${key}:subj`, d.home
    ? ['The field today', opp ? `Field report: the ${opp} game` : 'Field report', opp ? `The field for the ${opp} game` : 'Today\'s field', 'Today\'s field report']
    : (new Date(atMs).toDateString() === new Date(d.gameTime).toDateString()
      ? [`Today in ${city}`, `The day in ${city}`, `${city}: today's schedule`]
      : [`Tomorrow in ${city}`, `The day in ${city} tomorrow`, `${city}: tomorrow's schedule`]));   // (r439 §122.339 sent the evening before)
  const wx = (d.lines || []).length ? { _wxCrew: true, _wxGameTime: d.gameTime, ...((d.lines || []).some(l => l.calledOff) ? { _wxCalledOff: true } : {}) } : {};   // (pushed under Weather: it carries the weather's word)
  // (words after it, in the same release: updates in it, as if it had been waiting in Messages)
  const later = d.later || [], newest = later[later.length - 1];
  const { later: _l, ...dd } = d;
  return { ...card, ...wx, _dayReport: { ...dd, written: true }, sender: S.sender, subject: newest?.subject || subject, preview: newest?.text || last?.text || reply?.preview || subject, body,
    ...(later.length ? { _updates: later.map(l => ({ atMs: l.at, subject: l.subject, text: l.text, key: l.key, ...(l.calledOff ? { calledOff: true } : {}) })) } : {}),
    yesMsg: pickOf(state, `${key}:yes`, d.home ? THANKS : THANKS_ROAD), ..._optFields(state, key, opt, g) };
}

/** A word after the report was answered: a short report of its own. */
function _asUpdate(state, m) {
  const d = { home: !!m._reportHome, gameTime: m._wxGameTime, update: true };
  const g = (state.schedule || []).find(x => x.gameTime === d.gameTime) || null;
  const h = _history(state, d.home, g, m.deliverAtMs);
  const opt = reportOption(state, g || { isHome: d.home, gameTime: d.gameTime }, { chance: m._reportChance ?? 0, atMs: m.deliverAtMs, update: true, ...h });
  const key = m._rosterKey;
  return { ...m, cardId: sideOf(d.home).cardId, _dayReport: d, body: opt?.line ? `${m.body}\n\n${opt.line}` : m.body,
    yesLabel: 'Thank You', autoResolve: 'skip', _noRec: true, _gmReason: 'ballpark', _thanks: { staff: sideOf(d.home).staff },
    yesMsg: pickOf(state, `${key}:yes`, d.home ? THANKS : THANKS_ROAD), ..._optFields(state, key, opt, g),
    _raw: { ...(m._raw || {}), onYes: 'report_thanks', onNo: 'report_option' } };
}

const _line = (m) => ({ at: m.deliverAtMs, subject: m.subject, text: m.body, key: m._rosterKey, ...(m._wxCalledOff ? { calledOff: true } : {}) });

const _foldHooks = [];
/** For the harness: each weather word as it's folded into a report (`how`: line, pulled, update, own, dropped). Never used by the app. */
export function onFold(fn) { _foldHooks.push(fn); }

export function foldDayReports(state, due) {
  const moments = due.filter(c => c._reportDay).sort((a, b) => a.deliverAtMs - b.deliverAtMs);
  if (!moments.length) return { due, updated: [] };
  const tell = (m, how) => { if (!StateManager.isSpeculating()) for (const fn of _foldHooks) fn(m, how); };
  const out = due.filter(c => !c._reportDay);
  const gone = new Set(), lines = new Map(), edits = new Map();
  for (const m of moments) {
    const key = m._reportDay;
    const i = out.findIndex(c => c._rosterKey === key && c._dayReport && !c._dayReport.update && !c._dayReport.written);
    if (i >= 0) {
      // (the report is due in this same release, as the clock caught up: each word lands as it would have, one moment at a
      // time — before the report, a line in it, and one that must be told brings it then; after, an update in it)
      const r = out[i], d = r._dayReport;
      const at = m._reportMust && m.deliverAtMs < r.deliverAtMs ? m.deliverAtMs : r.deliverAtMs;
      out[i] = m.deliverAtMs <= at ? { ...r, deliverAtMs: at, _dayReport: { ...d, lines: [...(d.lines || []), _line(m)] } }
        : { ...r, _dayReport: { ...d, later: [...(d.later || []), _line(m)] } };
      tell(m, m.deliverAtMs <= at ? 'line' : 'update'); continue;
    }
    const sch = (state.scheduledCards || []).find(c => c._rosterKey === key && !gone.has(c.instanceId));
    if (sch) {
      const ls = [...(lines.get(sch.instanceId) || sch._dayReport?.lines || []), _line(m)];
      if (m._reportMust) {   // (the rain's word that must be told: the report comes now, with it)
        gone.add(sch.instanceId); lines.delete(sch.instanceId);
        out.push({ ...sch, deliverAtMs: m.deliverAtMs, _dayReport: { ...sch._dayReport, lines: ls } });
        tell(m, 'pulled');
      } else { lines.set(sch.instanceId, ls); tell(m, 'line'); }
      continue;
    }
    const open = (state.inbox || []).find(c => c._rosterKey === key && !c.resolved);
    if (open) { edits.set(open.instanceId, [...(edits.get(open.instanceId) || []), _line(m)]); tell(m, 'update'); continue; }
    if (m._reportMust) { out.push(_asUpdate(state, m)); tell(m, 'own'); }
    else tell(m, 'dropped');
  }
  if (gone.size || lines.size || edits.size) StateManager.mutate(s => {
    s.scheduledCards = (s.scheduledCards || []).filter(c => !gone.has(c.instanceId))
      .map(c => lines.has(c.instanceId) ? { ...c, _dayReport: { ...c._dayReport, lines: lines.get(c.instanceId) } } : c);
    for (const c of s.inbox || []) {
      const add = edits.get(c.instanceId);
      if (!add) continue;
      const last = add[add.length - 1];
      c._updates = [...(c._updates || []), ...add.map(l => ({ atMs: l.at, subject: l.subject, text: l.text, key: l.key, ...(l.calledOff ? { calledOff: true } : {}) }))];
      c.subject = last.subject; c.preview = last.text; c._readAt = null;
    }
  });
  const after = StateManager.get();
  const updated = [...edits.keys()].map(id => (after.inbox || []).find(c => c.instanceId === id)).filter(Boolean);
  return { due: out.sort((a, b) => a.deliverAtMs - b.deliverAtMs), updated };
}

export function lateDayReport(state, nowMs, home = null) {   // (r336 §122.237 home: true/false for one side)
  return (state.scheduledCards || []).find(c => isLate(state, c, nowMs) && (home == null || !!c._dayReport?.home === home)) || null;
}

export function hurryDayReport(nowMs, home = null) {
  const state = StateManager.get();
  const c = lateDayReport(state, nowMs, home);
  if (!c) return false;
  const [lo, hi] = (c._dayReport?.home ? R.home : R.road).hurryMin;
  const at = nowMs + Math.round((lo + roll(state, c._rosterKey, 'hurry') * (hi - lo)) * 60_000);
  StateManager.mutate(s => {
    s.scheduledCards = (s.scheduledCards || []).map(x => x.instanceId === c.instanceId
      ? { ...x, deliverAtMs: Math.min(x.deliverAtMs, at), _dayReport: { ...x._dayReport, asked: nowMs } } : x)
      .sort((a, b) => a.deliverAtMs - b.deliverAtMs);
  });
  return true;
}

/** The day's report a game's weather word belongs to (its key): the report written for that game, else its day's. */
export function reportDayOf(state, gameTime, home) {
  const mine = (c) => c._dayReport && !c._dayReport.update && c._dayReport.gameTime === gameTime && !!c._dayReport.home === !!home;
  const c = [...(state.scheduledCards || []), ...withHistory(state)].find(mine);
  if (c) return c._rosterKey;
  const g = (state.schedule || []).find(x => x.gameTime === gameTime);
  return g ? reportKey(state, firstOfDay(state, g)) : null;
}
