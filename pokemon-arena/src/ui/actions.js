/**
 * Action registry and the single delegated listener.
 *
 * This lives in its own dependency-free module on purpose: screens register
 * handlers at module-evaluation time, and screens are imported *by* the app
 * shell. Keeping the registry here means a screen never touches a binding the
 * shell has not initialised yet.
 */
const handlers = Object.create(null);

/** Register a handler. `data-act="name:arg"` routes here. */
export function action(name, fn) { handlers[name] = fn; }

export function dispatch(raw, target, event) {
  const idx = raw.indexOf(':');
  const name = idx < 0 ? raw : raw.slice(0, idx);
  const arg = idx < 0 ? undefined : raw.slice(idx + 1);
  const fn = handlers[name];
  if (!fn) { console.warn('Action inconnue :', raw); return; }
  fn(arg, target, event);
}

let installed = false;
export function installDelegation() {
  if (installed) return;
  installed = true;
  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-act]');
    if (!target || target.disabled) return;
    e.preventDefault();
    dispatch(target.dataset.act, target, e);
  });
  document.addEventListener('change', (e) => {
    const target = e.target.closest('[data-change]');
    if (!target) return;
    dispatch(target.dataset.change, target, e);
  });
}
