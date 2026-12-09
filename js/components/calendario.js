import { html } from '../lib/dom.js';
import { toISO, monthName } from '../lib/format.js';
import { icon } from './icons.js';

const DIAS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];
const PRIORIDAD = { vencida: 4, proxima: 3, pendiente: 2, pagada: 1 };
const ETIQUETAS = { vencida: 'vencida', proxima: 'próxima', pendiente: 'pendiente', pagada: 'pagada' };

function estadoDominante(eventos) {
  return eventos.reduce((max, e) => (PRIORIDAD[e.estado] > PRIORIDAD[max] ? e.estado : max), 'pagada');
}

function celdas(year, month) {
  const primero = new Date(year, month, 1);
  const offset = (primero.getDay() + 6) % 7;
  const diasMes = new Date(year, month + 1, 0).getDate();
  const total = Math.ceil((offset + diasMes) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const dia = i - offset + 1;
    return dia >= 1 && dia <= diasMes ? toISO(new Date(year, month, dia)) : null;
  });
}

export function calendario({ year, month, eventosPorDia, seleccionado, hoy }) {
  return html`
    <div class="cal">
      <div class="cal__head">
        <button type="button" class="icon-btn cal__nav" data-action="cal-prev" aria-label="Mes anterior">${icon('back', 18)}</button>
        <strong class="cal__title" aria-live="polite">${monthName(month)} ${year}</strong>
        <button type="button" class="icon-btn cal__nav" data-action="cal-next" aria-label="Mes siguiente"><span class="cal__flip">${icon('back', 18)}</span></button>
      </div>
      <div class="cal__grid" role="grid" aria-label="Calendario de cuotas">
        ${DIAS.map((d) => html`<span class="cal__dow" role="columnheader">${d}</span>`)}
        ${celdas(year, month).map((iso) => {
          if (!iso) return html`<span class="cal__cell cal__cell--empty" aria-hidden="true"></span>`;
          const eventos = eventosPorDia.get(iso) ?? [];
          const estado = eventos.length ? estadoDominante(eventos) : '';
          const dia = Number(iso.slice(8));
          const label = eventos.length
            ? `${dia} de ${monthName(month)}: ${eventos.length} ${eventos.length === 1 ? 'cuota' : 'cuotas'}, ${ETIQUETAS[estado]}`
            : `${dia} de ${monthName(month)}`;
          return html`
            <button type="button" role="gridcell"
              class="cal__cell ${estado ? `cal__cell--${estado}` : ''} ${iso === hoy ? 'is-today' : ''} ${iso === seleccionado ? 'is-selected' : ''}"
              data-action="cal-select" data-date="${iso}" aria-label="${label}" aria-pressed="${iso === seleccionado ? 'true' : 'false'}">
              <span class="cal__num">${dia}</span>
              ${eventos.length ? html`<span class="cal__dot" aria-hidden="true"></span>` : ''}
            </button>`;
        })}
      </div>
      <div class="cal__legend" aria-hidden="true">
        <span><i class="cal__key cal__key--pagada"></i>Pagada</span>
        <span><i class="cal__key cal__key--proxima"></i>Próxima</span>
        <span><i class="cal__key cal__key--pendiente"></i>Pendiente</span>
        <span><i class="cal__key cal__key--vencida"></i>Vencida</span>
      </div>
    </div>`;
}
