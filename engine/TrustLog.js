/**
 * engine/TrustLog.js — r450 §122.350 what has moved the owner's trust lately, in words (the owner's card).
 * Two sources: the GM's decisions (each answered message keeps what it changed: card._impact, "Owner trust"), and the
 * books, which move it with no message to answer (the paydays, a cut order, the season's red ink, the ownership offer):
 * those are noted here as they happen (`noteTrust`). Consecutive notes for the same reason merge (two strained paydays
 * are one line). PURE: no StateManager; the writer takes a draft.
 */
const KEEP = 12;
const MERGE_MS = 20 * 86_400_000;

/** Note a move of the owner's trust that no message carries (a draft, inside a mutate). */
export function noteTrust(draft, delta, why, atMs) {
  const d = Math.round(delta || 0);
  if (!d || !draft?.userTeam) return;
  const log = (draft.userTeam._trustLog ||= []);
  const top = log[0];
  if (top && top.why === why && Math.sign(top.d) === Math.sign(d) && atMs - top.t <= MERGE_MS) { top.d += d; top.t = atMs; top.n = (top.n || 1) + 1; return; }
  log.unshift({ t: atMs, d, why, n: 1 });
  if (log.length > KEEP) log.length = KEEP;
}

/** The latest moves, newest first: [{ t, d, why }]. Decisions by their subject; the books by their reason. */
export function recentTrust(state, n = 3) {
  const fromCards = (state?.inbox || []).filter(c => c.resolved && Number.isFinite(c.resolvedAtMs))
    .map(c => ({ c, row: (c._impact || []).find(r => r.label === 'Owner trust') })).filter(x => x.row?.delta)
    .map(({ c, row }) => ({ t: c.resolvedAtMs, d: row.delta, why: c.subject || 'A decision' }));
  return [...fromCards, ...(state?.userTeam?._trustLog || [])].sort((a, b) => b.t - a.t).slice(0, n);
}

/** The owner's mood, in a word or two, from the trust (the card on the Staff tab). */
export function ownerMoodWord(trust) {
  const t = Number.isFinite(trust) ? trust : 50;
  return t >= 75 ? 'Pleased' : t >= 55 ? 'Satisfied' : t >= 40 ? 'Watching you' : t >= 25 ? 'Losing patience' : 'Out of patience';
}
