/**
 * engine/BallDate.js
 * r300 §122.189 The baseball calendar's date for a real moment, and back. A season's days run one for one from its
 * first game's real day (WeatherClimate.calendarAnchor), so the date the schedule shows (`game.date`) is the real day
 * moved by a fixed number of days. Months, weekends and holidays in the story (the fair every July, a Saturday, the
 * Fourth) are the baseball calendar's, as the schedule shows them, not the real clock's.
 *
 *   ballDate(state, ms)        a Date at local midnight of the baseball day (read its year, month, date, weekday)
 *   realDay(state, y, m, d)    the real local midnight (ms) of a baseball date (month 0-based)
 *
 * Without a dated game (a tool, a save mid-migration): the real date. PURE: no StateManager.
 */
const DAY = 86_400_000;
const day0 = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

let _memo = { key: null, off: 0 };
/** Days from a real day to its baseball day. */
function offsetOf(state) {
  const g = (state?.schedule || []).find(x => x && x.date && Number.isFinite(x.gameTime));
  if (!g) return 0;
  const key = `${g.date}|${g.gameTime}`;
  if (_memo.key === key) return _memo.off;
  const [y, m, d] = g.date.split('-').map(Number);
  const off = Math.round((new Date(y, m - 1, d).getTime() - day0(g.gameTime)) / DAY);
  _memo = { key, off };
  return off;
}

export function ballDate(state, ms) {
  const d = new Date(day0(ms));
  d.setDate(d.getDate() + offsetOf(state));
  return d;
}

export function realDay(state, y, m, d) {
  const x = new Date(y, m, d);
  x.setDate(x.getDate() - offsetOf(state));
  return x.getTime();
}
