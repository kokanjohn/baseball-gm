/**
 * r440 §122.340 A message says "this morning" only while it is morning where it lands.
 *
 * A card's text is written ahead (a static line, a part) and reaches Messages at a time the card chose separately, so
 * "came to me this morning" could land at 2:30 PM, and "we need an answer this morning" after lunch. Every card passes
 * `dayParts` as it arrives (Entry.toInbox), with its arrival hour:
 *   - noon or later: "this morning" becomes "today" ("this morning's papers" → "today's papers"); "late this morning"
 *     from 11:00 on;
 *   - 5 PM or later: "this afternoon" becomes "today".
 * Pure: no state; the caller gives the local hour.
 */
const keepCase = (src, word) => (src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word);

export function dayParts(text, hour) {
  if (typeof text !== 'string' || !text || !Number.isFinite(hour)) return text;
  let t = text;
  if (hour >= 11) t = t.replace(/\b(late|early) this morning\b/gi, (m) => keepCase(m, 'today'));
  if (hour >= 12) t = t.replace(/\bthis morning(['’]s)?/gi, (m, s) => keepCase(m, 'today') + (s || ''));
  if (hour >= 17) t = t.replace(/\bthis afternoon(['’]s)?/gi, (m, s) => keepCase(m, 'today') + (s || ''));
  return t;
}

/** The fields of a card that say a time of day. */
export function dayPartsOf(card, hour) {
  const out = { ...card };
  for (const k of ['body', 'preview', 'subject']) if (typeof card[k] === 'string') out[k] = dayParts(card[k], hour);
  return out;
}
