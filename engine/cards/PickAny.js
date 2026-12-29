// r431 §122.329 "Choose someone else": a card that asks who goes lists the three lowest-rated players; the GM can
// name anyone else on the active roster (a starter too: the spot opens, the GM moves a bench player in).
// pickAnyInfo reads what a card needs; addCustomPick turns the GM's own names into one more choice on the card.
import * as StateManager from '../../store/StateManager.js';
import { waivableCandidates, dealDropCombos } from '../TransactionEngine.js';
import { dealOfCard, withTalkDrops } from '../TradeEngine.js';

const TRADE_YES = /^(trade_execute|lt_offer_send|talk_finalize|talk_take_counter)$/;
const verbOf = (label) => String(label || '').split(' — waive')[0];
const names = (ps) => ps.length < 2 ? ps[0].name : ps.slice(0, -1).map(p => p.name).join(', ') + ' and ' + ps[ps.length - 1].name;

/** { kind: 'trade'|'news'|'drop', need, cands: [{ id, name, pos, ovr, salary, starter }], signees: [{ id, label }] | null } or null. */
export function pickAnyInfo(state, card) {
  if (!card || card.resolved || !card._needsPick || !card._choices?.length) return null;
  if (card._digest) return null;   // r438 §122.337 a league-news digest lists its own ways in (each names who goes)
  const u = state.userTeam || {};
  const playing = new Set([...(u.lineupSlots || []).map(x => x.playerId), ...(u.rotation?.order || [])]);
  const view = (ps) => ps.map(p => ({ id: p.id, name: p.name, pos: p.pos, ovr: p.ovr, salary: p.contractSalary || 0, starter: playing.has(p.id) }));
  if (TRADE_YES.test(card._raw?.onYes || '')) {
    const deal = dealOfCard(state, card);
    if (!deal) return null;
    const offer = withTalkDrops(state, card, deal.offer);
    const { need } = dealDropCombos(state, offer.incomingIds || [], offer.outgoingIds || [], offer.dropIds || []);
    if (!need) return null;
    return { kind: 'trade', need, cands: view(waivableCandidates(state, offer.outgoingIds || []).filter(p => !(offer.dropIds || []).includes(p.id))), signees: null };
  }
  const keys = card._choices.map(c => String(c.key));
  if (keys.some(k => k.includes('|'))) {
    const seen = new Map();
    for (const c of card._choices) { const id = String(c.key).split('|')[0]; if (!seen.has(id)) seen.set(id, { id, label: verbOf(c.label) }); }
    return { kind: 'news', need: 1, cands: view(waivableCandidates(state)), signees: [...seen.values()] };
  }
  return { kind: 'drop', need: 1, cands: view(waivableCandidates(state)), signees: null };
}

/** Is a custom pick's set of names still good (all still ours, healthy, on the active roster, the right number)? */
export function customPickValid(state, card, pick) {
  const info = pickAnyInfo(state, card);
  if (!info) return false;
  const ids = String(pick).split('|').pop().split(',').filter(Boolean);
  const ok = new Set(info.cands.map(c => c.id));
  return ids.length === info.need && new Set(ids).size === ids.length && ids.every(id => ok.has(id));
}

/** Add the GM's own names as a choice on the card; returns its key (or null when the names don't fit). */
export function addCustomPick(instanceId, ids, signeeId = null) {
  const state = StateManager.get();
  const card = (state.inbox || []).find(c => c.instanceId === instanceId);
  const info = pickAnyInfo(state, card);
  if (!info || !Array.isArray(ids) || ids.length !== info.need || new Set(ids).size !== ids.length) return null;
  const ok = new Set(info.cands.map(c => c.id));
  if (!ids.every(id => ok.has(id))) return null;
  const ps = ids.map(id => state.players[id]);
  let key, label;
  if (info.kind === 'trade') { key = ids.join(','); label = `${verbOf(card._choices[0].label)} — waive ${names(ps)}`; }
  else if (info.kind === 'news') {
    const s = info.signees.find(x => x.id === signeeId); if (!s) return null;
    key = `${s.id}|${ids[0]}`; label = `${s.label} — waive ${ps[0].name}`;
  } else { key = ids[0]; label = `${verbOf(card._choices[0].label)} — waive ${ps[0].name}`; }
  const sub = `${ps.map(p => `${p.name} (${p.pos}, OVR ${p.ovr})`).join('; ')} go${ps.length === 1 ? 'es' : ''} on waivers: off the payroll at once`;
  StateManager.mutate(s => {
    const c = s.inbox.find(x => x.instanceId === instanceId);
    if (c && !c._choices.some(x => x.key === key)) c._choices = [...c._choices, { key, label, sub, custom: true }];
  });
  return key;
}
