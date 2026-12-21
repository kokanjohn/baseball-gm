// r431 §122.329 "Choose someone else": the whole active roster, to name who goes when a signing, claim or trade
// needs room. A starter can be named (his spot opens; the GM moves a bench player in). `need` names, and for a
// message that lists several players to sign, which one first.
import * as StateManager from '../../store/StateManager.js';
import { pickAnyInfo, addCustomPick } from '../../engine/cards/PickAny.js';
import { posLabel } from '../../engine/Positions.js';
import { formatK } from '../../engine/CardTokens.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Opens the sheet; calls onPick(key) with the new choice's key once the GM has named who goes. */
export function openPickAny(instanceId, onPick) {
  const state = StateManager.get();
  const card = (state.inbox || []).find(c => c.instanceId === instanceId);
  const info = pickAnyInfo(state, card);
  if (!info) return false;
  let sel = [], signee = info.signees?.[0]?.id || null;
  document.getElementById('pa-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.id = 'pa-overlay'; overlay.className = 'modal-overlay';
  overlay.innerHTML = '<div class="modal-sheet" style="max-height:calc(90 * var(--vh));overflow-y:auto;padding:0 16px max(16px,env(safe-area-inset-bottom))"><div class="modal-handle"></div><div id="pa-body"></div></div>';
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  const render = () => {
    const done = sel.length === info.need && (!info.signees || signee);
    overlay.querySelector('#pa-body').innerHTML = `
      <div style="font-size:17px;font-weight:700;padding:10px 0 4px">Who goes?</div>
      <div style="font-size:12px;color:var(--muted);margin-bottom:10px">Pick ${info.need} player${info.need > 1 ? 's' : ''} to go on waivers${info.kind === 'trade' ? ' if the deal is made' : ''}. A starter's spot opens; you move a bench player in.</div>
      ${info.signees ? `<div class="tc-sec">Who comes in</div><div class="tc-list">${info.signees.map(s => `<button class="tc-row${signee === s.id ? ' on' : ''}" data-signee="${s.id}"><span class="tc-row-name">${esc(s.label)}</span></button>`).join('')}</div><div class="tc-sec">Who goes</div>` : ''}
      <div class="tc-list">${info.cands.map(c => { const p = state.players[c.id]; return `<button class="tc-row${sel.includes(c.id) ? ' on' : ''}" data-who="${c.id}"><span class="tc-row-name">${esc(c.name)}</span><span class="tc-row-meta">${esc(posLabel(p))} · OVR ${c.ovr} · ${formatK(c.salary)}${c.starter ? ' · starts' : ''}</span><span class="tc-row-mark">${sel.includes(c.id) ? 'Waive' : ''}</span></button>`; }).join('')}</div>
      <div class="tc-actions" style="margin-top:12px"><button class="tc-btn primary" id="pa-go" ${done ? '' : 'disabled'}>Waive and Go Ahead</button></div>`;
    overlay.querySelectorAll('[data-who]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.who;
      sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id].slice(-info.need);
      render();
    }));
    overlay.querySelectorAll('[data-signee]').forEach(b => b.addEventListener('click', () => { signee = b.dataset.signee; render(); }));
    overlay.querySelector('#pa-go')?.addEventListener('click', () => {
      const key = addCustomPick(instanceId, sel, signee);
      if (key == null) return;
      close(); onPick(key);
    });
  };
  render();
  return true;
}
