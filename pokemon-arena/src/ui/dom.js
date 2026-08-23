/**
 * A very small rendering layer: screens return HTML strings, one delegated
 * listener handles every tap. No framework, no build step, and no virtual DOM
 * to fight on a phone.
 */
export function h(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Join conditional class names. */
export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function qs(sel, root = document) { return root.querySelector(sel); }

let toastTimer = null;
export function toast(message, ms = 2100) {
  const old = qs('.toast');
  if (old) old.remove();
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = message;
  document.body.appendChild(node);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.remove(), ms);
}

let sheetCloseHandler = null;

/** Bottom sheet. `html` is the body; returns a close function. */
export function sheet(html, { onClose = null } = {}) {
  closeSheet();
  const bg = document.createElement('div');
  bg.className = 'sheet-bg';
  const panel = document.createElement('div');
  panel.className = 'sheet';
  // A tall sheet can leave almost no backdrop to tap, so it always carries its
  // own close affordance rather than relying on "tap outside".
  panel.innerHTML = `<button class="sheet-close" data-act="close-sheet" aria-label="Fermer">✕</button>
    <button class="handle" data-act="close-sheet" aria-label="Fermer"></button>${html}`;
  document.body.append(bg, panel);
  sheetCloseHandler = onClose;
  bg.addEventListener('click', () => closeSheet());
  return closeSheet;
}

export function closeSheet() {
  const bg = qs('.sheet-bg'), panel = qs('.sheet');
  if (bg) bg.remove();
  if (panel) panel.remove();
  if (sheetCloseHandler) { const f = sheetCloseHandler; sheetCloseHandler = null; f(); }
}

export function isSheetOpen() { return !!qs('.sheet'); }

/**
 * Confirmation dialog rendered as a sheet.
 * @returns {Promise<boolean>}
 */
export function confirmSheet({ title, body = '', confirm = 'Confirmer', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    sheet(`
      <h3>${h(title)}</h3>
      ${body ? `<p class="muted small">${h(body)}</p>` : ''}
      <div class="btn-row" style="margin-top:14px">
        <button class="btn ghost" data-dlg="no">Annuler</button>
        <button class="btn ${danger ? 'danger' : 'primary'}" data-dlg="yes">${h(confirm)}</button>
      </div>`, { onClose: () => { if (!answered) resolve(false); } });
    qs('.sheet').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dlg]');
      if (!b) return;
      answered = true;
      resolve(b.dataset.dlg === 'yes');
      closeSheet();
    });
  });
}

/** Progress bar markup with a colour that follows the value. */
export function bar(value, max = 100, tone = null) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const color = tone || (pct >= 66 ? 'var(--good)' : pct >= 33 ? 'var(--accent)' : 'var(--bad)');
  return `<div class="bar"><i style="width:${pct.toFixed(1)}%;background:${color}"></i></div>`;
}

export function stars(min, max, exact) {
  const draw = (n) => '★'.repeat(Math.floor(n)) + (n % 1 >= 0.5 ? '⯨' : '') ;
  if (exact) return `<span class="starburst">${draw(max)}</span>`;
  return `<span class="starburst">${draw(min)}</span><span class="dim tiny"> – ${max.toFixed(1)}★</span>`;
}
