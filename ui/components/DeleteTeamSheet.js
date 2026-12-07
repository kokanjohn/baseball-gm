/**
 * ui/components/DeleteTeamSheet.js
 * r347 §122.248 one team at a time: Settings → Delete Team. The sheet names the club and what goes with it, and the
 * delete waits for a second tap ("Delete Forever"). App does the rest (deletes the save, opens setup).
 *
 *   openDeleteTeam({ teamName, season, record, onDelete })
 */

const ID = 'dt-overlay';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function closeDeleteTeam() {
  document.getElementById(ID)?.remove();
}

export function openDeleteTeam({ teamName = 'your team', season = '', record = '', onDelete } = {}) {
  closeDeleteTeam();
  _injectStyles();
  const overlay = document.createElement('div');
  overlay.id = ID;
  overlay.className = 'dt-overlay';
  const where = [season, record].filter(Boolean).join(' · ');
  overlay.innerHTML = `
    <div class="dt-sheet" role="dialog" aria-modal="true" aria-labelledby="dt-title">
      <div class="dt-handle"></div>
      <button class="modal-close sheet-x" id="dt-close" type="button" aria-label="Close">×</button>
      <div class="dt-icon">⚠️</div>
      <div class="dt-title" id="dt-title">Delete ${esc(teamName)}?</div>
      ${where ? `<div class="dt-where">${esc(where)}</div>` : ''}
      <div class="dt-body">
        The club, its seasons, its players and its history are deleted for good.
        Then you'll set up a new team. This can't be undone.
      </div>
      <div class="dt-actions">
        <button class="dt-cancel" id="dt-cancel" type="button">Keep My Team</button>
        <button class="dt-danger" id="dt-delete" type="button">Delete Forever</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));

  overlay.querySelector('#dt-cancel').addEventListener('click', closeDeleteTeam);
  overlay.querySelector('#dt-close').addEventListener('click', closeDeleteTeam);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeDeleteTeam(); });
  overlay.querySelector('#dt-delete').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try { await onDelete?.(); } finally { closeDeleteTeam(); }
  });
}

function _injectStyles() {
  if (document.getElementById('dt-styles')) return;
  const style = document.createElement('style');
  style.id = 'dt-styles';
  style.textContent = `
    .dt-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:500;align-items:flex-end;justify-content:center}
    .dt-overlay.open{display:flex}
    .dt-sheet{position:relative;background:var(--surface);border-radius:20px 20px 0 0;width:100%;max-width:540px;
      padding:12px 24px max(28px, env(safe-area-inset-bottom));text-align:center}
    .dt-handle{width:36px;height:4px;background:var(--border);border-radius:2px;margin:0 auto 20px}
    .dt-icon{font-size:32px;margin-bottom:12px}
    .dt-title{font-size:18px;font-weight:800;color:var(--text);margin-bottom:4px}
    .dt-where{font-size:12px;color:var(--soft);margin-bottom:10px}
    .dt-body{font-size:13px;color:var(--muted);line-height:1.7;margin:6px 0 24px}
    .dt-actions{display:flex;gap:10px}
    .dt-cancel,.dt-danger{flex:1;padding:14px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;font-family:'DM Sans',sans-serif}
    .dt-cancel{border:1px solid var(--border);background:var(--surface2);color:var(--soft)}
    .dt-danger{border:1.5px solid rgba(240,82,82,.4);background:rgba(240,82,82,.12);color:var(--danger)}
    .dt-cancel:active{background:var(--border)}
    .dt-danger:active{background:rgba(240,82,82,.22)}
    .dt-danger:disabled{opacity:.6}
  `;
  document.head.appendChild(style);
}
