import { html, mount, qs, qsa, formValues } from '../../lib/dom.js';
import { money, todayISO, addMonths } from '../../lib/format.js';
import { cuotaSugerida, totalesCompra } from '../../lib/calc.js';
import { getSetting, setSetting } from '../../lib/storage.js';
import { pageHeader, emptyState, skeletons } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { toast, toastError } from '../../components/toast.js';
import { abrirNuevaPersona } from '../../components/persona-modal.js';
import { listarResumen } from '../../services/personas.js';
import { crearCompra } from '../../services/compras.js';
import { DEFAULT_RECARGO, PLAZOS, TIENDAS } from '../../config.js';

const header = () => pageHeader({
  title: 'Nueva compra en cuotas',
  subtitle: 'El sistema te sugiere una cuota; tú decides cuánto cobrar y ves la ganancia al instante.',
  back: { href: '#/inicio', label: 'Inicio' },
});

function form(personas, personaId) {
  const hoy = todayISO();
  const recargo = getSetting('recargo', DEFAULT_RECARGO);
  return html`
    <div class="split">
      <form class="card form split__main" novalidate data-form>
        <div class="form-grid">
          <label class="field">Persona
            <select class="input" name="persona_id" required>
              <option value="">Elige una persona…</option>
              ${personas.map((p) => html`<option value="${p.id}" ${p.id === personaId ? html`selected` : ''}>${p.nombre}</option>`)}
            </select>
          </label>
          <label class="field">Producto
            <input class="input" name="producto" required maxlength="120" placeholder="Ej. Televisor 55&quot;" autocomplete="off">
          </label>
        </div>

        <fieldset class="field" style="border:0;padding:0;margin:0">
          <legend style="margin-bottom:8px">Tienda</legend>
          <div class="pills" data-tiendas>
            ${TIENDAS.map((t) => html`<button type="button" class="pill" aria-pressed="false" data-tienda="${t}">${t}</button>`)}
          </div>
          <input class="input" name="tienda" required maxlength="60" placeholder="O escribe otra tienda" style="margin-top:8px">
        </fieldset>

        <div class="form-grid">
          <label class="field">Precio del producto (S/)
            <input class="input" name="precio" type="number" inputmode="decimal" min="0.01" step="0.01" required placeholder="0.00">
          </label>
          <label class="field">Fecha de compra
            <input class="input" name="fecha_compra" type="date" required value="${hoy}" max="${hoy}">
          </label>
          <label class="field">Primera cuota
            <input class="input" name="primera_cuota" type="date" required value="${addMonths(hoy, 1)}">
          </label>
        </div>

        <fieldset class="field" style="border:0;padding:0;margin:0">
          <legend style="margin-bottom:8px">Forma de pago</legend>
          <div class="pills" role="radiogroup">
            <label class="pill" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
              <input type="radio" name="forma" value="cuotas" checked style="accent-color:var(--green-700)">Todo en cuotas
            </label>
            <label class="pill" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
              <input type="radio" name="forma" value="inicial" style="accent-color:var(--green-700)">Inicial en efectivo + cuotas
            </label>
          </div>
          <label class="field" data-inicial-field hidden style="margin-top:12px;max-width:280px">Pago inicial en efectivo (S/)
            <input class="input" name="inicial" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0.00">
            <span class="field__hint" data-out="financiado"></span>
          </label>
        </fieldset>

        <fieldset class="field" style="border:0;padding:0;margin:0">
          <legend style="margin-bottom:8px">Número de cuotas</legend>
          <div class="pills" data-plazos>
            ${PLAZOS.map((n) => html`<button type="button" class="pill" aria-pressed="${n === 6 ? 'true' : 'false'}" data-plazo="${n}">${n} cuotas</button>`)}
          </div>
          <input class="input" name="num_cuotas" type="number" inputmode="numeric" min="1" max="60" step="1" required value="6" style="margin-top:8px;max-width:160px" aria-label="Número de cuotas">
        </fieldset>

        <div class="suggest">
          <div style="display:flex;flex-direction:column;gap:2px">
            <span class="text-sm muted">Cuota sugerida con <span data-out="recargo">${recargo}</span>% de recargo</span>
            <strong style="font-size:var(--fs-lg);color:var(--green-900)" class="num"><span data-out="sugerida">S/ 0.00</span> <span class="muted text-sm">× <span data-out="cuotas">6</span></span></strong>
          </div>
          <button type="button" class="btn btn--outline" data-use-suggested>Usar sugerida</button>
        </div>

        <div class="form-grid">
          <label class="field">Cuota que vas a cobrar (S/)
            <input class="input input--strong" name="monto_cuota" type="number" inputmode="decimal" min="0.01" step="0.01" required placeholder="0.00">
          </label>
          <label class="field">Recargo para la sugerencia (%)
            <input class="input" name="recargo" type="number" inputmode="decimal" min="0" max="200" step="0.5" value="${recargo}">
          </label>
        </div>

        <label class="field">Nota <span class="field__hint">Opcional</span>
          <input class="input" name="nota" maxlength="200" placeholder="Ej. color negro, garantía 1 año">
        </label>
        <p class="form-error" role="alert" data-error></p>
      </form>

      <aside class="card summary split__aside" aria-label="Resumen" style="position:sticky;top:24px">
        <span class="ticket__eyebrow">Resumen</span>
        <div class="summary__row"><span class="muted">Precio</span><strong class="num" data-out="precio">S/ 0.00</strong></div>
        <div class="summary__row" data-inicial-row hidden><span class="muted">Inicial en efectivo</span><strong class="num" data-out="inicial">S/ 0.00</strong></div>
        <div class="summary__row"><span class="muted">Cuotas</span><strong class="num" data-out="detalle">—</strong></div>
        <div class="summary__row"><span class="muted">Total a cobrar</span><strong class="num" data-out="total">S/ 0.00</strong></div>
        <div class="summary__divider"></div>
        <div class="summary__row" style="align-items:baseline"><span style="font-weight:600;color:var(--green-800)">Ganancia</span><strong class="summary__profit num" data-out="ganancia">S/ 0.00</strong></div>
        <span class="text-sm muted"><span data-out="porCuota">S/ 0.00</span> de ganancia por cuota</span>
        <button type="submit" form="nueva-compra-form" class="btn btn--primary btn--lg btn--block" data-submit>Guardar y generar cuotas</button>
      </aside>
    </div>`;
}

function bind(view) {
  const formEl = qs('[data-form]', view);
  formEl.id = 'nueva-compra-form';
  const field = (name) => formEl.elements.namedItem(name);
  const out = (key, value) => { qs(`[data-out="${key}"]`, view).textContent = value; };
  let sugerida = 0;

  const syncPills = (selector, attr, value) => {
    qsa(selector, view).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
  };

  const conInicial = () => formEl.querySelector('[name="forma"]:checked')?.value === 'inicial';

  const update = () => {
    const precio = Number(field('precio').value) || 0;
    const inicial = conInicial() ? Number(field('inicial').value) || 0 : 0;
    const numCuotas = Number(field('num_cuotas').value) || 0;
    const montoCuota = Number(field('monto_cuota').value) || 0;
    const recargo = Number(field('recargo').value) || 0;
    const financiado = Math.max(precio - inicial, 0);
    sugerida = cuotaSugerida(financiado, numCuotas, recargo);
    const { total, ganancia, gananciaPorCuota } = totalesCompra({ precio, inicial, numCuotas, montoCuota });

    qs('[data-inicial-field]', view).hidden = !conInicial();
    field('inicial').required = conInicial();
    qs('[data-inicial-row]', view).hidden = inicial <= 0;
    out('inicial', money(inicial));
    out('financiado', inicial > 0 ? `Quedan ${money(financiado)} para pagar en cuotas` : '');

    out('recargo', recargo);
    out('sugerida', money(sugerida));
    out('cuotas', numCuotas || '—');
    out('precio', money(precio));
    out('detalle', numCuotas && montoCuota ? `${numCuotas} × ${money(montoCuota)}` : '—');
    out('total', money(total));
    out('ganancia', money(ganancia));
    out('porCuota', money(gananciaPorCuota));
    qs('[data-out="ganancia"]', view).style.color = ganancia < 0 ? 'var(--color-danger)' : 'var(--green-700)';
    syncPills('[data-plazo]', 'plazo', numCuotas);
    syncPills('[data-tienda]', 'tienda', field('tienda').value);
  };

  formEl.addEventListener('input', (event) => {
    if (event.target.name === 'recargo') setSetting('recargo', Number(event.target.value) || 0);
    update();
  });

  qs('[data-plazos]', view).addEventListener('click', (event) => {
    const btn = event.target.closest('[data-plazo]');
    if (!btn) return;
    field('num_cuotas').value = btn.dataset.plazo;
    update();
  });

  qs('[data-tiendas]', view).addEventListener('click', (event) => {
    const btn = event.target.closest('[data-tienda]');
    if (!btn) return;
    field('tienda').value = btn.dataset.tienda;
    update();
  });

  qs('[data-use-suggested]', view).addEventListener('click', () => {
    if (sugerida > 0) field('monto_cuota').value = sugerida;
    update();
  });

  formEl.addEventListener('submit', async (event) => {
    event.preventDefault();
    const errorEl = qs('[data-error]', view);
    errorEl.textContent = '';
    if (!formEl.reportValidity()) return;

    const v = formValues(formEl);
    const inicial = conInicial() ? Number(v.inicial) || 0 : 0;
    if (inicial >= Number(v.precio)) {
      errorEl.textContent = 'El pago inicial debe ser menor al precio.';
      return;
    }
    if (v.primera_cuota < v.fecha_compra) {
      errorEl.textContent = 'La primera cuota no puede ser antes de la fecha de compra.';
      return;
    }

    const submitBtn = qs('[data-submit]', view);
    submitBtn.disabled = true;
    try {
      await crearCompra({
        persona_id: v.persona_id,
        producto: v.producto,
        tienda: v.tienda,
        precio: Number(v.precio),
        inicial,
        num_cuotas: Number(v.num_cuotas),
        monto_cuota: Number(v.monto_cuota),
        fecha_compra: v.fecha_compra,
        primera_cuota: v.primera_cuota,
        nota: v.nota || null,
      });
      toast('Compra guardada y cuotas generadas');
      location.hash = `#/persona/${v.persona_id}`;
    } catch (error) {
      toastError(error);
      submitBtn.disabled = false;
    }
  });

  update();
}

export async function render(view, { query }) {
  mount(view, html`${header()}${skeletons(2)}`);
  const personas = await listarResumen();

  if (!personas.length) {
    mount(view, html`
      ${header()}
      ${emptyState({
        icon: 'userPlus',
        title: 'Primero crea a la persona',
        text: 'Necesitas registrar a quien le harás la compra antes de anotar las cuotas.',
        action: html`<button type="button" class="btn btn--primary" data-new>${icon('userPlus', 16)}Nueva persona</button>`,
      })}`);
    qs('[data-new]', view).addEventListener('click', async () => {
      const nueva = await abrirNuevaPersona();
      if (nueva) render(view, { query: new URLSearchParams({ persona: nueva.id }) });
    });
    return;
  }

  mount(view, html`${header()}${form(personas, query.get('persona'))}`);
  try {
    bind(view);
  } catch (error) {
    toastError(error);
  }
}
