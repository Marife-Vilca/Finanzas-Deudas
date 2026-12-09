import { html, mount } from '../lib/dom.js';
import { money, todayISO } from '../lib/format.js';
import { AppError } from '../lib/supabase.js';
import { resumenCompra, simularAdelanto, MODOS_ADELANTO } from '../lib/calc.js';
import { openFormModal } from './modal.js';
import { registrarAdelanto } from '../services/compras.js';

function campos(capital) {
  const hoy = todayISO();
  return html`
    <div class="form">
      <div class="adelanto-info">
        <div>
          <span class="text-sm muted">Para cancelar todo hoy</span>
          <strong class="num" style="display:block;font-size:var(--fs-md)">${money(capital)}</strong>
        </div>
        <button type="button" class="btn btn--outline btn--sm" data-fill-total>Cancelar todo</button>
      </div>
      <div class="form-grid">
        <label class="field">Monto del adelanto (S/)
          <input class="input input--strong" name="monto" type="number" inputmode="decimal" min="0.01" max="${capital}" step="0.01" required placeholder="0.00">
        </label>
        <label class="field">Fecha
          <input class="input" name="fecha" type="date" required value="${hoy}" max="${hoy}">
        </label>
      </div>
      <fieldset class="field" style="border:0;padding:0;margin:0">
        <legend style="margin-bottom:8px">¿Cómo aplicar el adelanto?</legend>
        <div class="pills" role="radiogroup">
          ${Object.entries(MODOS_ADELANTO).map(([value, modo], i) => html`
            <label class="pill" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
              <input type="radio" name="modo" value="${value}" ${i === 0 ? html`checked` : ''} style="accent-color:var(--green-700)">${modo.label}
            </label>`)}
        </div>
      </fieldset>
      <label class="field">Nota <span class="field__hint">Opcional</span>
        <input class="input" name="nota" maxlength="200" placeholder="Ej. pagó por Yape">
      </label>
      <div class="adelanto-preview" data-preview aria-live="polite"></div>
    </div>`;
}

function preview(sim) {
  if (sim.error) return html`<p class="form-error" style="margin:0">${sim.error}</p>`;
  if (sim.vacio) return html`<p class="muted text-sm" style="margin:0">Escribe el monto para ver cómo quedan las cuotas.</p>`;
  return html`
    <div class="adelanto-preview__head">
      <span class="text-sm" style="font-weight:600">Así quedan las cuotas pendientes</span>
      <span class="chip chip--warn">Interés que se descuenta: ${money(sim.ahorro)}</span>
    </div>
    ${sim.cuotas.length
      ? html`<ul class="adelanto-preview__list">
          ${sim.cuotas.map((c) => html`<li><span>Cuota ${c.numero}</span><strong class="num">${money(c.monto)}</strong></li>`)}
        </ul>`
      : html`<p class="text-sm text-ok" style="margin:0;font-weight:600">Con este adelanto la compra queda pagada por completo.</p>`}
    <p class="text-sm muted" style="margin:0">Tu ganancia en esta compra baja ${money(sim.ahorro)} porque te pagan antes.</p>`;
}

export function abrirAdelanto(compra) {
  const { capitalPendiente } = resumenCompra(compra);
  let ultimaSimulacion = null;

  return openFormModal({
    title: `Registrar adelanto · ${compra.producto}`,
    description: 'El adelanto se descuenta del capital y las cuotas que faltan se recalculan.',
    fields: campos(capitalPendiente),
    submitLabel: 'Registrar adelanto',
    wide: true,
    onChange: (values, dialog) => {
      ultimaSimulacion = simularAdelanto(compra, Number(values.monto) || 0, values.modo);
      mount(dialog.querySelector('[data-preview]'), preview(ultimaSimulacion));
      const fill = dialog.querySelector('[data-fill-total]');
      if (!fill.dataset.bound) {
        fill.dataset.bound = 'true';
        fill.addEventListener('click', () => {
          dialog.querySelector('[name="monto"]').value = capitalPendiente.toFixed(2);
          dialog.dispatchEvent(new Event('form:refresh'));
        });
      }
    },
    onSubmit: async (values) => {
      if (ultimaSimulacion?.error) throw new AppError(ultimaSimulacion.error);
      return registrarAdelanto({
        compraId: compra.id,
        monto: Number(values.monto),
        fecha: values.fecha,
        modo: values.modo,
        nota: values.nota,
      });
    },
  });
}
