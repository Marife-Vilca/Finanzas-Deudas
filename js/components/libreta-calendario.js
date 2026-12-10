import { html } from '../lib/dom.js';
import { money, fmtDate } from '../lib/format.js';
import { crearAgendaCalendario, agruparPorDia } from './agenda-calendario.js';
import { chip } from './ui.js';

const compacto = (n) => `S/ ${Math.round(n).toLocaleString('es-PE')}`;
const sumar = (eventos, tipo) => eventos.filter((e) => e.tipo === tipo).reduce((s, e) => s + e.monto, 0);

function item(e) {
  const [dia, mes] = fmtDate(e.fecha, { year: false }).split(' ');
  const prestamo = e.tipo === 'prestamo';
  return html`
    <li class="agenda__item">
      <span class="agenda__date"><strong>${dia}</strong><span>${mes}</span></span>
      <span class="agenda__info">
        <a href="#/libreta/${e.persona_id}" style="color:inherit"><strong>${e.persona?.nombre ?? 'Persona'}</strong></a>
        <span class="text-sm muted">${e.nota || (prestamo ? 'Préstamo' : 'Pago')}</span>
      </span>
      <span class="agenda__amount">
        <strong class="num ${prestamo ? 'text-debt' : 'text-ok'}">${prestamo ? '+' : '−'} ${money(e.monto)}</strong>
        ${chip(prestamo ? 'Le prestaste' : 'Te pagó', prestamo ? 'warn' : 'ok')}
      </span>
    </li>`;
}

export function crearCalendarioLibreta() {
  const agenda = crearAgendaCalendario({
    titulo: 'Calendario de la libreta',
    leyenda: [{ tono: 'warn', label: 'Le prestaste' }, { tono: 'ok', label: 'Te pagaron' }],
    unidad: ['movimiento', 'movimientos'],
    nombreLista: 'Movimientos',
    vacio: 'Sin movimientos',
    resumenDia: (eventos) => [
      sumar(eventos, 'prestamo') > 0 && { texto: `+${compacto(sumar(eventos, 'prestamo'))}`, tono: 'warn' },
      sumar(eventos, 'pago') > 0 && { texto: `−${compacto(sumar(eventos, 'pago'))}`, tono: 'ok' },
    ].filter(Boolean),
    stats: (lista) => [
      { label: 'Prestaste', valor: money(sumar(lista, 'prestamo')), clase: 'text-debt' },
      { label: 'Te pagaron', valor: money(sumar(lista, 'pago')), clase: 'text-ok' },
    ],
    item,
  });

  return {
    montar(container, movimientos) {
      const eventos = movimientos.map((m) => ({ ...m, monto: Number(m.monto), tono: m.tipo === 'prestamo' ? 'warn' : 'ok' }));
      agenda.montar(container, agruparPorDia(eventos));
    },
  };
}
