import { html, mount, formValues } from '../lib/dom.js';

function bindPasswordToggles(root) {
  root.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-toggle-password]');
    if (!btn) return;
    const input = btn.parentElement.querySelector('input');
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(visible));
    btn.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
    btn.querySelector('[data-eye]').hidden = visible;
    btn.querySelector('[data-eye-off]').hidden = !visible;
  });
}

export function openFormModal({ title, description = '', fields, submitLabel = 'Guardar', danger = false, onSubmit, onChange = null, wide = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = `modal ${wide ? 'modal--wide' : ''}`;
    mount(dialog, html`
      <form class="modal__inner" method="dialog" novalidate>
        <div style="display:flex;flex-direction:column;gap:4px">
          <h2>${title}</h2>
          ${description ? html`<p class="muted text-sm">${description}</p>` : ''}
        </div>
        ${fields}
        <p class="form-error" role="alert"></p>
        <div class="modal__actions">
          <button type="button" class="btn btn--ghost" data-close>Cancelar</button>
          <button type="submit" class="btn ${danger ? 'btn--danger' : 'btn--primary'}">${submitLabel}</button>
        </div>
      </form>`);

    const form = dialog.querySelector('form');
    const errorEl = dialog.querySelector('.form-error');
    const submitBtn = form.querySelector('[type="submit"]');
    let result = null;

    const close = () => dialog.close();
    dialog.querySelector('[data-close]').addEventListener('click', close);
    dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
    bindPasswordToggles(dialog);
    if (onChange) {
      const notify = () => onChange(formValues(form), dialog);
      form.addEventListener('input', notify);
      form.addEventListener('change', notify);
      dialog.addEventListener('form:refresh', notify);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      errorEl.textContent = '';
      submitBtn.disabled = true;
      try {
        result = (await onSubmit(formValues(form))) ?? true;
        close();
      } catch (error) {
        errorEl.textContent = error.message;
      } finally {
        submitBtn.disabled = false;
      }
    });

    document.body.append(dialog);
    dialog.showModal();
    if (onChange) onChange(formValues(form), dialog);
    dialog.querySelector('input, select, textarea')?.focus();
  });
}

export async function confirmModal({ title, description, confirmLabel = 'Eliminar' }) {
  const ok = await openFormModal({ title, description, fields: '', submitLabel: confirmLabel, danger: true, onSubmit: () => true });
  return Boolean(ok);
}
