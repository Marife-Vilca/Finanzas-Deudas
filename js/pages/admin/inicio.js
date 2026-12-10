import { html, mount, delegate, withBusy } from '../../lib/dom.js';
import { money, fmtDate, fmtLongToday, monthRange, monthName, todayISO, addDays, plural } from '../../lib/format.js';
import { estadoCuota } from '../../lib/calc.js';
import { kpi, ring, chip, pageHeader, emptyState, sectionTitle, iconBadge, skeletons, checkButton } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { toastError } from '../../components/toast.js';
import { abrirNuevaPersona } from '../../components/persona-modal.js';
import { listarResumen } from '../../services/personas.js';
import { cuotasDelPeriodo, cuotasPorCobrar, marcarCuota } from '../../services/compras.js';
import { avisosCobro, DIAS_AVISO } from '../../components/avisos.js';

const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);

const PASOS = [
  { n: 1, icon: 'userPlus', tone: 'green', title: 'Registra a una persona', text: 'Agrega al familiar o conocido que te pidió una compra o un préstamo.', label: 'Crear persona', action: 'new-persona' },
  { n: 2, icon: 'receipt', tone: 'blue', title: 'Anota una compra en cuotas', text: 'Pon el precio y el número de cuotas; la app te sugiere cuánto cobrar y calcula tu ganancia.', label: 'Nueva compra', href: '#/nueva-compra' },
  { n: 3, icon: 'coins', tone: 'amber', title: 'Lleva tu libreta de préstamos', text: 'Para préstamos sin cuotas: lo que prestas y cada pago que te hacen, con fecha.', label: 'Abrir libreta', href: '#/libreta' },
];

function header() {
  return pageHeader({
    title: 'Resumen de cobros',
    subtitle: fmtLongToday(),
    actions: html`
      <a class="btn btn--ghost" href="#/libreta">${icon('book', 16)}Libreta de préstamos</a>
      <a class="btn btn--primary" href="#/nueva-compra">${icon('plus', 16)}Nueva compra en cuotas</a>`,
  });
}

function kpis(personas, cuotas) {
  const { start } = monthRange();
  const cuotasMes = cuotas.filter((c) => c.vence >= start);
  const pagadasMes = cuotasMes.filter((c) => c.pagada).length;
  const vencidas = cuotas.filter((c) => estadoCuota(c).key === 'vencida');
  const montoVencido = vencidas.reduce((s, c) => s + Number(c.monto), 0);
  const conDeuda = personas.filter((p) => p.deuda_cuotas > 0).length;
  return html`
    <section class="grid-kpi" aria-label="Indicadores">
      ${kpi({ label: 'Por cobrar (cuotas)', icon: 'wallet', value: money(sum(personas, 'deuda_cuotas')), hint: `${plural(conDeuda, 'persona')} con deuda activa` })}
      ${kpi({ label: 'Ya cobrado', icon: 'checkCircle', value: money(sum(personas, 'cobrado')), hint: plural(sum(personas, 'cuotas_pagadas'), 'cuota pagada', 'cuotas pagadas') })}
      ${kpi({ label: 'Ganancia proyectada', icon: 'trending', value: money(sum(personas, 'ganancia')), hint: 'Lo que cobras menos el precio', variant: 'green' })}
      ${kpi({ label: `Cuotas de ${monthName(new Date().getMonth())}`, icon: 'calendar', variant: 'blue', value: `${pagadasMes} de ${cuotasMes.length}`, hint: vencidas.length ? `${plural(vencidas.length, 'vencida')} · ${money(montoVencido)}` : 'Sin cuotas vencidas' })}
      ${kpi({ label: 'Libreta: te deben', icon: 'coins', value: money(sum(personas, 'saldo_libreta')), hint: 'Préstamos sin cuotas', variant: 'amber' })}
    </section>`;
}

function primerosPasos() {
  return html`
    <section class="section" aria-labelledby="h-pasos">
      ${sectionTitle({ id: 'h-pasos', icon: 'sparkle', title: 'Primeros pasos' })}
      <div class="grid-steps">
        ${PASOS.map((p) => html`
          <div class="card step-card">
            ${iconBadge(p.icon, p.tone)}
            <span class="step-card__num">Paso ${p.n}</span>
            <span class="step-card__title">${p.title}</span>
            <p class="step-card__text">${p.text}</p>
            ${p.href
              ? html`<a class="step-card__link" href="${p.href}">${p.label}${icon('arrowRight', 16)}</a>`
              : html`<button type="button" class="step-card__link" data-action="${p.action}">${p.label}${icon('arrowRight', 16)}</button>`}
          </div>`)}
      </div>
    </section>`;
}

function personaCard(p) {
  const progreso = p.total_cobrar > 0 ? p.cobrado / p.total_cobrar : 0;
  return html`
    <a class="card card--hover person-card" href="#/persona/${p.id}">
      ${ring(progreso)}
      <div class="person-card__info">
        <span class="person-card__name">${p.nombre}</span>
        <span class="text-sm muted">${p.cuotas_pagadas} de ${p.cuotas_total} cuotas</span>
        ${p.deuda_cuotas > 0 ? html`<span class="text-sm text-debt" style="font-weight:600">Debe ${money(p.deuda_cuotas)}</span>` : ''}
        ${p.saldo_libreta > 0 ? html`<span class="text-sm muted">Libreta: ${money(p.saldo_libreta)}</span>` : ''}
      </div>
    </a>`;
}

function personasSection(personas) {
  const activas = personas.filter((p) => p.deuda_cuotas > 0 || p.saldo_libreta > 0);
  return html`
    <section class="section" aria-labelledby="h-personas">
      <div class="section__head">
        ${sectionTitle({ id: 'h-personas', icon: 'users', title: 'Personas con deuda' })}
        <a href="#/personas" class="step-card__link">Ver todas${icon('arrowRight', 16)}</a>
      </div>
      ${activas.length
        ? html`<div class="grid-cards">${activas.map(personaCard)}</div>`
        : emptyState({
          icon: 'checkCircle',
          title: 'Nadie te debe por ahora',
          text: 'Cuando registres una compra en cuotas o un préstamo, aquí verás cuánto le falta pagar a cada persona.',
          action: html`<a class="btn btn--primary" href="#/nueva-compra">${icon('plus', 16)}Nueva compra</a>
            <a class="btn btn--ghost" href="#/libreta">${icon('book', 16)}Anotar préstamo</a>`,
        })}
    </section>`;
}

function cuotasTable(cuotas) {
  const hoy = todayISO();
  if (!cuotas.length) {
    return emptyState({
      icon: 'calendar',
      title: 'Sin cuotas este mes',
      text: 'Aquí aparecerán las cuotas que vencen este mes y las atrasadas, para marcarlas como pagadas con un clic.',
    });
  }
  return html`
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th scope="col" style="width:8%">Pago</th>
            <th scope="col" style="width:20%">Persona</th>
            <th scope="col" style="width:26%">Compra</th>
            <th scope="col" style="width:12%">Cuota</th>
            <th scope="col" class="t-right" style="width:12%">Monto</th>
            <th scope="col" style="width:11%">Vence</th>
            <th scope="col" style="width:11%">Estado</th>
          </tr>
        </thead>
        <tbody>
          ${cuotas.map((c) => {
            const estado = estadoCuota(c, hoy);
            return html`
              <tr>
                <td>${checkButton({ pressed: c.pagada, id: c.id, label: `${c.pagada ? 'Desmarcar' : 'Marcar como pagada'} cuota ${c.numero} de ${c.compra.persona.nombre}` })}</td>
                <th scope="row"><a href="#/persona/${c.compra.persona.id}" style="color:inherit">${c.compra.persona.nombre}</a></th>
                <td class="muted">${c.compra.producto} · ${c.compra.tienda}</td>
                <td>${c.numero} de ${c.compra.total_cuotas?.[0]?.count ?? c.compra.num_cuotas}</td>
                <td class="t-right num" style="font-weight:600">${money(c.monto)}</td>
                <td>${fmtDate(c.vence, { year: false })}</td>
                <td>${chip(estado.label, estado.chip.replace('chip--', ''))}</td>
              </tr>`;
          })}
        </tbody>
      </table>
    </div>`;
}

export async function render(view) {
  mount(view, html`${header()}${skeletons(3)}`);

  const load = async () => {
    const [personas, cuotas, avisos] = await Promise.all([
      listarResumen(),
      cuotasDelPeriodo(monthRange()),
      cuotasPorCobrar(addDays(todayISO(), DIAS_AVISO)),
    ]);
    mount(view, html`
      ${header()}
      ${avisosCobro(avisos)}
      ${kpis(personas, cuotas)}
      ${personas.length ? personasSection(personas) : primerosPasos()}
      <section class="section" aria-labelledby="h-mes">
        ${sectionTitle({ id: 'h-mes', icon: 'calendar', tone: 'blue', title: 'Cuotas de este mes y atrasadas' })}
        ${cuotasTable(cuotas)}
      </section>`);
  };

  delegate(view, 'click', {
    'toggle-cuota': (btn) => withBusy(btn, async () => {
      try {
        await marcarCuota(btn.dataset.id, btn.getAttribute('aria-pressed') !== 'true');
        await load();
      } catch (error) {
        toastError(error);
      }
    }),
    'avisos-todos': (btn) => {
      view.querySelectorAll('[data-extra]').forEach((el) => { el.hidden = false; });
      btn.remove();
    },
    'new-persona': async () => {
      const nueva = await abrirNuevaPersona();
      if (nueva) location.hash = `#/persona/${nueva.id}`;
    },
  });

  await load();
}
