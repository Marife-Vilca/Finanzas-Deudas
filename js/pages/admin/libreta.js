import { html, mount, qs, delegate, withBusy, formValues } from '../../lib/dom.js';
import { money, fmtDate, todayISO } from '../../lib/format.js';
import { resumenLibreta, alertaLibreta } from '../../lib/calc.js';
import { kpi, chip, pageHeader, emptyState, sectionTitle, skeletons } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { confirmModal } from '../../components/modal.js';
import { abrirNuevaPersona } from '../../components/persona-modal.js';
import { toast, toastError } from '../../components/toast.js';
import { listarResumen } from '../../services/personas.js';
import { listarMovimientos, listarTodosMovimientos, registrarMovimiento, eliminarMovimiento } from '../../services/libreta.js';
import { crearCalendarioLibreta } from '../../components/libreta-calendario.js';

const TIPOS = [
  { id: 'pago', label: 'Te pagó' },
  { id: 'prestamo', label: 'Le prestaste' },
];

const header = () => pageHeader({
  title: 'Libreta de préstamos',
  subtitle: 'Préstamos sin cuotas: anota lo que prestas y cada pago que te hacen, con su fecha.',
  actions: html`<button type="button" class="btn btn--primary" data-action="new-persona">${icon('plus', 16)}Nueva persona</button>`,
});

const ordenar = (personas) => [...personas].sort((a, b) => (b.saldo_libreta > 0) - (a.saldo_libreta > 0) || b.saldo_libreta - a.saldo_libreta || a.nombre.localeCompare(b.nombre));

function listaPersonas(personas, selId) {
  return html`
    <nav class="list-select split__aside" aria-label="Personas">
      ${personas.map((p) => {
        const alerta = alertaLibreta({ saldo: p.saldo_libreta, pagado: p.pagado_libreta, ultimoMovimiento: p.ultimo_movimiento });
        const color = alerta.nivel === 'warn' ? 'var(--amber-700)' : alerta.nivel === 'ok' ? 'var(--green-700)' : 'var(--gray-500)';
        return html`
          <a class="list-select__item" href="#/libreta/${p.id}" aria-current="${p.id === selId ? 'true' : 'false'}" style="color:inherit">
            <span class="list-select__top"><span>${p.nombre}</span><span class="num ${p.saldo_libreta > 0 ? 'text-debt' : ''}">${money(p.saldo_libreta)}</span></span>
            <span class="text-sm muted">Prestado ${money(p.prestado_libreta)} · pagó ${money(p.pagado_libreta)}</span>
            <span style="font-size:var(--fs-xs);font-weight:600;color:${color}">${alerta.texto}</span>
          </a>`;
      })}
    </nav>`;
}

function formulario() {
  return html`
    <form class="card card--soft" data-form novalidate style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end">
      <div class="pills" role="radiogroup" aria-label="Tipo de movimiento" style="flex:1 1 100%">
        ${TIPOS.map((t, i) => html`
          <label class="pill" style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
            <input type="radio" name="tipo" value="${t.id}" ${i === 0 ? html`checked` : ''} style="accent-color:var(--green-700)">${t.label}
          </label>`)}
      </div>
      <label class="field" style="flex:1 1 120px">Monto (S/)
        <input class="input" name="monto" type="number" inputmode="decimal" min="0.01" step="0.01" required placeholder="0.00">
      </label>
      <label class="field" style="flex:1 1 150px">Fecha
        <input class="input" name="fecha" type="date" required value="${todayISO()}" max="${todayISO()}">
      </label>
      <label class="field" style="flex:2 1 180px">Nota
        <input class="input" name="nota" maxlength="200" placeholder="Ej. pagó por Yape">
      </label>
      <button type="submit" class="btn btn--primary" style="min-height:44px">Registrar</button>
    </form>`;
}

function tabla(filas) {
  if (!filas.length) {
    return emptyState({
      icon: 'book',
      title: 'Sin movimientos todavía',
      text: 'Elige "Le prestaste", escribe el monto y presiona Registrar para anotar el primer préstamo.',
    });
  }
  return html`
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th scope="col" style="width:16%">Fecha</th>
            <th scope="col" style="width:18%">Movimiento</th>
            <th scope="col" style="width:28%">Nota</th>
            <th scope="col" class="t-right" style="width:16%">Monto</th>
            <th scope="col" class="t-right" style="width:16%">Saldo</th>
            <th scope="col" style="width:6%"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          ${[...filas].reverse().map((m) => {
            const prestamo = m.tipo === 'prestamo';
            return html`
              <tr>
                <td class="muted">${fmtDate(m.fecha)}</td>
                <td>${chip(prestamo ? 'Le prestaste' : 'Te pagó', prestamo ? 'warn' : 'ok')}</td>
                <td class="muted" style="white-space:normal">${m.nota || '—'}</td>
                <td class="t-right num" style="font-weight:600;color:${prestamo ? 'var(--amber-800)' : 'var(--green-700)'}">${prestamo ? '+' : '−'} ${money(m.monto)}</td>
                <td class="t-right num" style="font-weight:700">${money(m.saldo)}</td>
                <td><button type="button" class="btn btn--icon btn--danger" data-action="delete-mov" data-id="${m.id}" aria-label="Eliminar movimiento del ${fmtDate(m.fecha)}">${icon('trash', 15)}</button></td>
              </tr>`;
          })}
        </tbody>
      </table>
    </div>`;
}

export async function render(view, { id }) {
  mount(view, html`${header()}${skeletons(3)}`);

  const calendario = crearCalendarioLibreta();

  const load = async () => {
    const [resumen, todos] = await Promise.all([listarResumen(), listarTodosMovimientos()]);
    const personas = ordenar(resumen);
    if (!personas.length) {
      mount(view, html`${header()}${emptyState({
        icon: 'coins',
        title: 'Tu libreta está vacía',
        text: 'Crea a la persona a la que le prestaste dinero y anota cada préstamo y cada pago con su fecha.',
        action: html`<button type="button" class="btn btn--primary" data-action="new-persona">${icon('userPlus', 16)}Nueva persona</button>`,
      })}`);
      return;
    }
    const sel = personas.find((p) => p.id === id) ?? personas[0];
    const { filas, saldo } = resumenLibreta(await listarMovimientos(sel.id));
    const alerta = alertaLibreta({ saldo, pagado: sel.pagado_libreta, ultimoMovimiento: sel.ultimo_movimiento });
    const total = (key) => money(personas.reduce((s, p) => s + p[key], 0));

    mount(view, html`
      ${header()}
      <section class="grid-kpi" aria-label="Totales">
        ${kpi({ label: 'Total prestado', icon: 'coins', variant: 'blue', value: total('prestado_libreta') })}
        ${kpi({ label: 'Te han devuelto', icon: 'checkCircle', variant: 'green', value: total('pagado_libreta') })}
        ${kpi({ label: 'Te deben', icon: 'wallet', value: total('saldo_libreta'), variant: 'amber' })}
      </section>
      <section class="section" data-lib-cal-root aria-label="Calendario de la libreta"></section>
      <div class="split">
        ${listaPersonas(personas, sel.id)}
        <section class="split__main section" aria-labelledby="h-det" data-persona="${sel.id}">
          <div class="section__head" style="flex-wrap:wrap">
            <div>
              <h2 id="h-det" style="font-size:var(--fs-lg)"><a href="#/persona/${sel.id}" style="color:inherit">${sel.nombre}</a></h2>
              <span class="text-sm muted">${alerta.texto}</span>
            </div>
            <div style="text-align:right">
              <span class="text-sm muted">Saldo pendiente</span>
              <strong class="num text-debt" style="display:block;font-size:var(--fs-xl)">${money(saldo)}</strong>
            </div>
          </div>
          ${formulario()}
          ${tabla(filas)}
        </section>
      </div>`);

    calendario.montar(qs('[data-lib-cal-root]', view), todos);

    qs('[data-form]', view).addEventListener('submit', async (event) => {
      event.preventDefault();
      const formEl = event.currentTarget;
      if (!formEl.reportValidity()) return;
      const v = formValues(formEl);
      await withBusy(formEl.querySelector('[type="submit"]'), async () => {
        try {
          await registrarMovimiento({ persona_id: sel.id, tipo: v.tipo, monto: Number(v.monto), fecha: v.fecha, nota: v.nota });
          toast(v.tipo === 'pago' ? 'Pago registrado' : 'Préstamo registrado');
          await load();
        } catch (error) {
          toastError(error);
        }
      });
    });
  };

  delegate(view, 'click', {
    'new-persona': async () => {
      const nueva = await abrirNuevaPersona();
      if (nueva) location.hash = `#/libreta/${nueva.id}`;
    },
    'delete-mov': (btn) => withBusy(btn, async () => {
      const ok = await confirmModal({ title: '¿Eliminar este movimiento?', description: 'El saldo se recalculará.' });
      if (!ok) return;
      try {
        await eliminarMovimiento(btn.dataset.id);
        toast('Movimiento eliminado');
        await load();
      } catch (error) {
        toastError(error);
      }
    }),
  });

  await load();
}
