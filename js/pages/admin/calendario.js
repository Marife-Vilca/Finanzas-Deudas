import { html, mount, qs, delegate, withBusy } from '../../lib/dom.js';
import { money, fmtDate, todayISO, daysBetween } from '../../lib/format.js';
import { waLink } from '../../lib/whatsapp.js';
import { pageHeader, chip, checkButton, skeletons } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { toastError } from '../../components/toast.js';
import { crearAgendaCalendario, agruparPorDia } from '../../components/agenda-calendario.js';
import { DIAS_AVISO } from '../../components/avisos.js';
import { todasLasCuotas, marcarCuota } from '../../services/compras.js';

const ESTADOS = {
  ok: ['Pagada', 'ok'],
  danger: ['Atrasada', 'danger'],
  next: ['Por vencer', 'warn'],
  neutral: ['Pendiente', 'neutral'],
};
const PRIORIDAD = { danger: 3, next: 2, neutral: 1 };

const compacto = (n) => `S/ ${Math.round(n).toLocaleString('es-PE')}`;
const suma = (eventos, filtro) => eventos.filter(filtro).reduce((s, e) => s + e.monto, 0);

const header = () => pageHeader({
  title: 'Calendario de cobros',
  subtitle: 'Todas las cuotas de todas las personas, por día. Marca pagos o envía recordatorios desde aquí.',
});

function tonoCuota(c, hoy) {
  if (c.pagada) return 'ok';
  const dias = daysBetween(hoy, c.vence);
  if (dias < 0) return 'danger';
  return dias <= DIAS_AVISO ? 'next' : 'neutral';
}

function mensaje(e) {
  const nombre = e.persona.nombre.split(' ')[0];
  return e.tono === 'danger'
    ? `Hola ${nombre}, te escribo por tu cuota ${e.numero} de ${e.producto} (${money(e.monto)}) que venció el ${fmtDate(e.fecha)}. ¿Me confirmas cuándo puedes pagar? Gracias.`
    : `Hola ${nombre}, te recuerdo que tu cuota ${e.numero} de ${e.producto} (${money(e.monto)}) vence el ${fmtDate(e.fecha)}. ¡Gracias!`;
}

function item(e) {
  const [dia, mes] = fmtDate(e.fecha, { year: false }).split(' ');
  const [label, variant] = ESTADOS[e.tono];
  return html`
    <li class="agenda__item agenda__item--actions">
      <span class="agenda__date"><strong>${dia}</strong><span>${mes}</span></span>
      <span class="agenda__info">
        <a href="#/persona/${e.persona.id}" style="color:inherit"><strong>${e.persona.nombre}</strong></a>
        <span class="text-sm muted">${e.producto} · cuota ${e.numero}${e.total ? ` de ${e.total}` : ''}</span>
      </span>
      <span class="agenda__amount">
        <strong class="num">${money(e.monto)}</strong>
        ${chip(label, variant)}
      </span>
      <span class="agenda__actions">
        ${e.pagada ? '' : html`<a class="btn btn--ghost btn--sm" href="${waLink(e.persona.telefono, mensaje(e))}" target="_blank" rel="noopener">${icon('send', 15)}Avisar</a>`}
        ${checkButton({ pressed: e.pagada, id: e.id, label: `${e.pagada ? 'Desmarcar' : 'Marcar como pagada'} cuota ${e.numero} de ${e.persona.nombre}` })}
      </span>
    </li>`;
}

export async function render(view) {
  mount(view, html`${header()}${skeletons(2)}`);

  const agenda = crearAgendaCalendario({
    titulo: 'Cuotas por día',
    leyenda: [
      { tono: 'ok', label: 'Pagada' },
      { tono: 'next', label: `Vence en ${DIAS_AVISO} días o menos` },
      { tono: 'neutral', label: 'Pendiente' },
      { tono: 'danger', label: 'Atrasada' },
    ],
    unidad: ['cuota', 'cuotas'],
    nombreLista: 'Cuotas',
    vacio: 'Sin cuotas',
    resumenDia: (eventos) => {
      const pendientes = eventos.filter((e) => !e.pagada);
      const tono = pendientes.reduce((max, e) => (PRIORIDAD[e.tono] > (PRIORIDAD[max] ?? 0) ? e.tono : max), 'neutral');
      return [
        pendientes.length && { texto: compacto(suma(pendientes, () => true)), tono },
        eventos.length > pendientes.length && { texto: `✓ ${compacto(suma(eventos, (e) => e.pagada))}`, tono: 'ok' },
      ].filter(Boolean);
    },
    stats: (lista) => [
      { label: 'Por cobrar', valor: money(suma(lista, (e) => !e.pagada)), clase: 'text-debt' },
      { label: 'Cobrado', valor: money(suma(lista, (e) => e.pagada)), clase: 'text-ok' },
      { label: 'Atrasado', valor: money(suma(lista, (e) => e.tono === 'danger')), clase: 'text-danger' },
    ],
    item,
  });

  const load = async () => {
    const hoy = todayISO();
    const cuotas = await todasLasCuotas();
    const eventos = cuotas.map((c) => ({
      id: c.id,
      fecha: c.vence,
      numero: c.numero,
      monto: Number(c.monto),
      pagada: c.pagada,
      tono: tonoCuota(c, hoy),
      producto: c.compra.producto,
      total: c.compra.total_cuotas?.[0]?.count ?? null,
      persona: c.compra.persona,
    }));
    mount(view, html`${header()}<section class="section" data-agenda-root></section>`);
    agenda.montar(qs('[data-agenda-root]', view), agruparPorDia(eventos));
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
  });

  await load();
}
