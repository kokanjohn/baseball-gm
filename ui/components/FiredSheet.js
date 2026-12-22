/**
 * ui/components/FiredSheet.js
 * r436 §122.335 the owner has let the GM go. Shown on the next open, and it can't be dismissed: a short word from the
 * owner, an overview of the time as GM (seasons, records, playoff trips, titles), and one button that deletes the save
 * and opens setup for a new team. App does the rest.
 *
 *   openFired({ ownerName, teamName, seasons, current, wins, losses, playoffs, titles, onNewTeam })
 */

const ID = 'fired-overlay';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function openFired({ ownerName = 'The owner', teamName = 'the club', seasons = [], current = null, currentLabel = '',
                            wins = 0, losses = 0, playoffs = 0, titles = 0, onNewTeam } = {}) {
  document.getElementById(ID)?.remove();
  _injectStyles();
  const rows = [
    ...seasons.map(h => ({ label: h.year || `Season ${h.seasonNum}`, rec: `${h.wins}–${h.losses}`, note: h.result || '' })),
    ...(current ? [{ label: currentLabel || 'This season', rec: `${current.wins}–${current.losses}`, note: 'unfinished' }] : []),
  ];
  const summary = [
    plural(seasons.length + (current ? 1 : 0), 'season', 'seasons'),
    `${wins}–${losses} overall`,
    playoffs ? plural(playoffs, 'playoff trip', 'playoff trips') : 'no playoff trips',
    ...(titles ? [plural(titles, 'title', 'titles')] : []),
  ].join(' · ');
  const overlay = document.createElement('div');
  overlay.id = ID;
  overlay.className = 'fd-overlay';
  overlay.innerHTML = `
    <div class="fd-sheet" role="dialog" aria-modal="true" aria-labelledby="fd-title">
      <div class="fd-icon">💼</div>
      <div class="fd-title" id="fd-title">You've been let go</div>
      <div class="fd-body">${esc(ownerName)} has ended your time as GM of ${esc(teamName)}. The job is gone, and so is the club. You'll start a new team.</div>
      <div class="fd-sum">${esc(summary)}</div>
      ${rows.length ? `<div class="fd-rows">${rows.map(r => `<div class="fd-row"><span>${esc(r.label)}</span><span>${esc(r.rec)}</span><span>${esc(r.note)}</span></div>`).join('')}</div>` : ''}
      <button class="fd-go" id="fd-go" type="button">Start a new team</button>
    </div>`;
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('open'));
  overlay.querySelector('#fd-go').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    try { await onNewTeam?.(); } finally { overlay.remove(); }
  });
}

function _injectStyles() {
  if (document.getElementById('fd-styles')) return;
  const style = document.createElement('style');
  style.id = 'fd-styles';
  style.textContent = `
    .fd-overlay{display:none;position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:900;align-items:center;justify-content:center;padding:16px}
    .fd-overlay.open{display:flex}
    .fd-sheet{background:var(--surface);border-radius:20px;width:100%;max-width:480px;max-height:90vh;overflow-y:auto;
      padding:24px 22px max(24px, env(safe-area-inset-bottom));text-align:center}
    .fd-icon{font-size:40px}
    .fd-title{font-size:22px;font-weight:700;margin:6px 0 10px}
    .fd-body{font-size:15px;line-height:1.45;color:var(--text-secondary,inherit)}
    .fd-sum{margin:16px 0 8px;font-size:13px;font-weight:600}
    .fd-rows{text-align:left;font-size:13px;margin-bottom:18px}
    .fd-row{display:grid;grid-template-columns:1.2fr .7fr 1.4fr;gap:8px;padding:6px 0;border-top:1px solid rgba(128,128,128,.25)}
    .fd-row span:nth-child(3){text-align:right;opacity:.75}
    .fd-go{width:100%;padding:14px;border:0;border-radius:12px;font-size:16px;font-weight:700;background:var(--accent,#2f6df6);color:#fff;margin-top:6px}
  `;
  document.head.appendChild(style);
}
