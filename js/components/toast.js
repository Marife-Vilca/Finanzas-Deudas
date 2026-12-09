const DURATION_MS = 3200;

function region() {
  let el = document.querySelector('.toast-region');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast-region';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.append(el);
  }
  return el;
}

/** @param {'ok'|'error'} type */
export function toast(message, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'toast--error' : ''}`;
  el.textContent = message;
  region().append(el);
  setTimeout(() => el.remove(), DURATION_MS);
}

export function toastError(error) {
  toast(error?.message ?? 'Ocurrió un error.', 'error');
}
