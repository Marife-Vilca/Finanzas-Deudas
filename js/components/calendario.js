import { html } from '../lib/dom.js';
import { toISO, parseISO, addDays, monthName } from '../lib/format.js';
import { icon } from './icons.js';

const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const PRIORIDAD = { danger: 5, next: 4, warn: 3, neutral: 2, ok: 1 };
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function tonoDominante(eventos) {
  return eventos.reduce((max, e) => (PRIORIDAD[e.tono] > (PRIORIDAD[max] ?? 0) ? e.tono : max), '');
}

export function inicioDeSemana(iso) {
  const d = parseISO(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}

function celdasMes(year, month) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const diasMes = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((offset + diasMes) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const dia = i - offset + 1;
    return dia >= 1 && dia <= diasMes ? toISO(new Date(year, month, dia)) : null;
  });
}

function etiquetaDia(iso, eventos, unidad) {
  const d = parseISO(iso);
  const base = `${d.getDate()} de ${monthName(d.getMonth())}`;
  return eventos.length ? `${base}: ${eventos.length} ${eventos.length === 1 ? unidad[0] : unidad[1]}` : base;
}

function cabecera(titulo) {
  return html`
    <div class="cal__head">
      <button type="button" class="icon-btn cal__nav" data-action="cal-prev" aria-label="Anterior">${icon('back', 18)}</button>
      <strong class="cal__title" aria-live="polite">${titulo}</strong>
      <button type="button" class="icon-btn cal__nav" data-action="cal-next" aria-label="Siguiente"><span class="cal__flip">${icon('back', 18)}</span></button>
    </div>`;
}

function leyendaHtml(leyenda) {
  return html`
    <div class="cal__legend" aria-hidden="true">
      ${leyenda.map((l) => html`<span><i class="cal__key cal__key--${l.tono}"></i>${l.label}</span>`)}
    </div>`;
}

function celda(iso, { eventosPorDia, seleccionado, hoy, unidad, extra = '' }) {
  const eventos = eventosPorDia.get(iso) ?? [];
  const tono = tonoDominante(eventos);
  return html`
    <button type="button" role="gridcell"
      class="cal__cell ${tono ? `cal__cell--${tono}` : ''} ${iso === hoy ? 'is-today' : ''} ${iso === seleccionado ? 'is-selected' : ''}"
      data-action="cal-select" data-date="${iso}" aria-label="${etiquetaDia(iso, eventos, unidad)}" aria-pressed="${iso === seleccionado ? 'true' : 'false'}">
      <span class="cal__num">${Number(iso.slice(8))}</span>
      ${extra}
      ${eventos.length ? html`<span class="cal__dot" aria-hidden="true"></span>` : ''}
    </button>`;
}

export function calendarioMes({ year, month, eventosPorDia, seleccionado, hoy, leyenda, unidad = ['movimiento', 'movimientos'] }) {
  return html`
    <div class="cal">
      ${cabecera(`${monthName(month)} ${year}`)}
      <div class="cal__grid" role="grid" aria-label="Calendario mensual">
        ${DIAS.map((d) => html`<span class="cal__dow" role="columnheader">${d}</span>`)}
        ${celdasMes(year, month).map((iso) => (iso
          ? celda(iso, { eventosPorDia, seleccionado, hoy, unidad })
          : html`<span class="cal__cell cal__cell--empty" aria-hidden="true"></span>`))}
      </div>
      ${leyendaHtml(leyenda)}
    </div>`;
}

export function calendarioSemana({ inicio, eventosPorDia, seleccionado, hoy, leyenda, resumenDia, unidad = ['movimiento', 'movimientos'] }) {
  const dias = Array.from({ length: 7 }, (_, i) => addDays(inicio, i));
  const a = parseISO(dias[0]);
  const b = parseISO(dias[6]);
  const titulo = a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MESES_CORTOS[b.getMonth()]} ${b.getFullYear()}`
    : `${a.getDate()} ${MESES_CORTOS[a.getMonth()]} – ${b.getDate()} ${MESES_CORTOS[b.getMonth()]} ${b.getFullYear()}`;

  return html`
    <div class="cal cal--week">
      ${cabecera(titulo)}
      <div class="cal__grid cal__grid--week" role="grid" aria-label="Calendario semanal">
        ${dias.map((iso, i) => {
          const eventos = eventosPorDia.get(iso) ?? [];
          const lineas = eventos.length ? resumenDia(eventos) : [];
          return html`
            <div class="cal__weekday">
              <span class="cal__dow">${DIAS[i]}</span>
              ${celda(iso, {
                eventosPorDia,
                seleccionado,
                hoy,
                unidad,
                extra: lineas.length ? html`<span class="cal__lines">${lineas.map((l) => html`<span class="cal__line cal__line--${l.tono}">${l.texto}</span>`)}</span>` : '',
              })}
            </div>`;
        })}
      </div>
      ${leyendaHtml(leyenda)}
    </div>`;
}
