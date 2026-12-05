/**
 * engine/cards/PromisedTalks.js — r338 §122.239 a GM's promise in a spring hello, kept: the club calls.
 *
 *   veterans  (gm_hello_heads_up, "you'll get the first call"): they offer us one of their veterans, the best one
 *             over 30 who would start for us, at their asking price.
 *   pitching  (gm_later_needs, pitching for a bat): they call for one of our pitchers, with a bat in the package
 *             when theirs would start for us.
 *
 * Checked once a day at the trade desk. The call comes on its day (GmMeetings.GM_PROMISE), when the trade window is
 * open and the club isn't already talking to us; if nothing fits it keeps trying until `until`, then lets it go.
 * It's a real offer (deliverTradeOffer): take it, turn it down, or counter.
 */
import * as StateManager from '../../store/StateManager.js';
import { tradeWindow, busyWithUs, wouldStart, isKeyPiece } from '../TradeEngine.js';
import * as LeagueTrades from '../LeagueTrades.js';
import { duePromises } from '../GmMeetings.js';
import { baseballYear, computeAge } from '../PlayerFactory.js';
import { cpuGmName } from '../FirstDay.js';
import { _offerCanGo, deliverTradeOffer } from './TradeOffers.js';

const isPitcher = (p) => p?.pos === 'SP' || p?.pos === 'RP';
const _drop = (teamId, kind) => StateManager.mutate(s => { s.gmPromises = (s.gmPromises || []).filter(x => !(x.teamId === teamId && x.kind === kind)); });
const _expired = (atMs) => StateManager.mutate(s => { s.gmPromises = (s.gmPromises || []).filter(x => atMs <= x.until); });

/** The veterans' call: their best veteran (30+) who'd start for us, at their price. */
function _veteransOffer(st, t, atMs) {
  const year = baseballYear(st);
  const vets = (t.rosterIds || []).map(id => st.players[id])
    .filter(p => p && computeAge(p.dob, year) >= 30 && LeagueTrades.movable(p, atMs, st) && wouldStart(p, st, 'user'))
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  for (const p of vets.slice(0, 4)) {
    const ask = LeagueTrades.askingOffer(st, t.id, p.id, atMs);
    if (!ask) continue;
    const offer = LeagueTrades.userOffer(ask.deal);
    if (_offerCanGo(st, offer, t.id, atMs)) return { offer, room: ask.room, kind: 'sell' };
  }
  return null;
}

/** The pitching call: one of our pitchers (not our best), a bat of theirs in the package when one would start for us. */
function _pitchingOffer(st, t, atMs) {
  const ours = (st.userTeam.rosterIds || []).map(id => st.players[id])
    .filter(p => isPitcher(p) && LeagueTrades.movable(p, atMs, st) && !isKeyPiece(p, st, 'user'))
    .sort((a, b) => (b.ovr || 0) - (a.ovr || 0));
  let fallback = null;
  for (const p of ours.slice(0, 5)) {
    const call = LeagueTrades.callOffer(st, t.id, p.id, atMs);
    if (!call) continue;
    const offer = LeagueTrades.userOffer(call.deal);
    if (!_offerCanGo(st, offer, t.id, atMs)) continue;
    const bat = (offer.incomingIds || []).map(id => st.players[id]).find(x => x && !isPitcher(x) && wouldStart(x, st, 'user'));
    const found = { offer, room: call.room, kind: 'call', bat: !!bat, openBy: call.deal.openBy || 0 };
    if (bat) return found;
    fallback ??= found;
  }
  return fallback;
}

/** The promised calls whose day has come (at the trade desk). Returns the offers delivered. */
export function deliverPromisedTalks(atMs) {
  const st = StateManager.get();
  if (!(st.gmPromises || []).length) return [];
  _expired(atMs);
  if (!tradeWindow(st).open) return [];
  const out = [];
  for (const pr of duePromises(StateManager.get(), atMs)) {
    const now = StateManager.get();
    const t = (now.leagueTeams || []).find(x => x.id === pr.teamId);
    if (!t) { _drop(pr.teamId, pr.kind); continue; }
    if (busyWithUs(now, t.id, atMs)) continue;   // already talking: the call waits a day
    const gm = cpuGmName(now, t.id);
    const made = pr.kind === 'veterans' ? _veteransOffer(now, t, atMs) : _pitchingOffer(now, t, atMs);
    if (!made) continue;   // nothing fits today; tomorrow, until the promise runs out
    const intro = pr.kind === 'veterans'
      ? (who) => [`${gm} here. I told you in the spring you'd get the first call on our veterans, and this is it: ${who}.`,
                  `As promised, you're the first call. ${gm}, with the ${t.name}: we're ready to move ${who}.`][atMs % 2]
      : (who) => made.bat
        ? [`${gm} with the ${t.name}. We talked about pitching for a bat, and here's the deal: we'd like ${who}.`,
           `${gm} again. Pitching for a bat, like I said in the spring: it's ${who} we want.`][atMs % 2]
        : [`${gm} with the ${t.name}. We still need pitching, like I told you, and ${who} is the arm we want.`,
           `${gm} here. The pitching we talked about: we'd like ${who}.`][atMs % 2];
    const card = deliverTradeOffer(made.offer, t.id, {
      kind: made.kind, room: made.room, intro, openBy: made.openBy || 0,
      subject: pr.kind === 'veterans' ? `The first call, from the ${t.name}` : `The ${t.name}, about pitching`,
      atMs: atMs + 30 * 60_000,
    });
    if (card) { _drop(pr.teamId, pr.kind); out.push(card); }
  }
  return out;
}
