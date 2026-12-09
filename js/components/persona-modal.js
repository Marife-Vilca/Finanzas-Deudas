import { html } from '../lib/dom.js';
import { openFormModal } from './modal.js';
import { crearPersona, actualizarPersona } from '../services/personas.js';

function campos(persona = {}) {
  return html`
    <div class="form">
      <label class="field">Nombre
        <input class="input" name="nombre" required maxlength="80" autocomplete="off" value="${persona.nombre ?? ''}">
      </label>
      <label class="field">Celular <span class="field__hint">Opcional, para enviar los recibos por WhatsApp</span>
        <input class="input" name="telefono" inputmode="tel" pattern="[0-9+ ]{6,20}" placeholder="999 888 777" value="${persona.telefono ?? ''}">
      </label>
    </div>`;
}

export function abrirNuevaPersona() {
  return openFormModal({
    title: 'Nueva persona',
    description: 'Luego podrás registrarle compras en cuotas, préstamos y darle acceso.',
    fields: campos(),
    submitLabel: 'Crear persona',
    onSubmit: (values) => crearPersona(values),
  });
}

export function abrirEditarPersona(persona) {
  return openFormModal({
    title: 'Editar persona',
    fields: campos(persona),
    onSubmit: (values) => actualizarPersona(persona.id, values),
  });
}
