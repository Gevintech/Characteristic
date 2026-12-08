import { h } from '../utils/dom.js';

/**
 * Bottom-sheet style dialog (thumb-friendly on phones).
 * actions: [{ label, kind: 'primary'|'ghost'|'danger', onClick, close = true }]
 */
export function showModal({ title, body, actions = [], dismissible = true, className = '' }) {
  const prevFocus = document.activeElement;
  const close = () => {
    root.classList.add('closing');
    setTimeout(() => root.remove(), 180);
    document.removeEventListener('keydown', onKey);
    prevFocus?.focus?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape' && dismissible) close();
  };
  const sheet = h(
    `div.sheet${className ? '.' + className : ''}`,
    { role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' },
    title ? h('h2.sheet-title', {}, title) : null,
    body ? (typeof body === 'string' ? h('p.sheet-body', {}, body) : body) : null,
    actions.length
      ? h(
          'div.sheet-actions',
          {},
          actions.map((a) =>
            h(
              `button.btn.btn-${a.kind || 'ghost'}`,
              {
                onclick: () => {
                  if (a.close !== false) close();
                  a.onClick?.();
                },
              },
              a.label,
            ),
          ),
        )
      : null,
  );
  const root = h('div.modal-root', {}, h('div.scrim', { onclick: () => dismissible && close() }), sheet);
  document.body.append(root);
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => sheet.querySelector('.btn-primary, .btn')?.focus());
  return close;
}

export function confirmDialog({ title, body, okLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const close = showModal({
      title,
      body,
      actions: [
        { label: cancelLabel, kind: 'ghost', onClick: () => ((answered = true), resolve(false)) },
        { label: okLabel, kind: danger ? 'danger' : 'primary', onClick: () => ((answered = true), resolve(true)) },
      ],
    });
    // Resolve false if dismissed by scrim/Escape.
    const obs = new MutationObserver(() => {
      if (!document.body.contains(document.querySelector('.modal-root'))) {
        obs.disconnect();
        if (!answered) resolve(false);
      }
    });
    obs.observe(document.body, { childList: true });
    return close;
  });
}

let toastTimer;
export function toast(message) {
  document.querySelector('.toast')?.remove();
  const t = h('div.toast', { role: 'status' }, message);
  document.body.append(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.remove(), 2200);
}
