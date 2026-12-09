import { html } from '../lib/dom.js';
import { AppError } from '../lib/supabase.js';
import { openFormModal } from './modal.js';
import { passwordField } from './ui.js';
import { toast } from './toast.js';
import { cambiarMiPassword } from '../services/auth.js';

const MIN_LENGTH = 6;

function validar({ actual, nueva, confirmar }) {
  if (nueva.length < MIN_LENGTH) throw new AppError(`La nueva contraseña debe tener al menos ${MIN_LENGTH} caracteres.`);
  if (nueva !== confirmar) throw new AppError('La confirmación no coincide con la nueva contraseña.');
  if (nueva === actual) throw new AppError('La nueva contraseña debe ser distinta a la actual.');
}

export async function abrirCambiarMiPassword(email) {
  const ok = await openFormModal({
    title: 'Cambiar mi contraseña',
    description: `Cuenta: ${email}`,
    fields: html`
      <div class="form">
        ${passwordField({ name: 'actual', label: 'Contraseña actual', autocomplete: 'current-password' })}
        ${passwordField({ name: 'nueva', label: 'Nueva contraseña', hint: `Mínimo ${MIN_LENGTH} caracteres` })}
        ${passwordField({ name: 'confirmar', label: 'Repite la nueva contraseña' })}
      </div>`,
    submitLabel: 'Actualizar contraseña',
    onSubmit: async (values) => {
      validar(values);
      await cambiarMiPassword(email, values.actual, values.nueva);
    },
  });
  if (ok) toast('Contraseña actualizada');
}
