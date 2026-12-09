import { html } from '../lib/dom.js';
import { money, fmtDate, todayISO } from '../lib/format.js';
import { resumenCompra, estadoCuota } from '../lib/calc.js';
import { ring, chip, checkButton } from './ui.js';
import { extras } from './ticket.js';
import { icon } from './icons.js';

function estadoGeneral(resumen, hoy) {
  if (resumen.cancelada) return { texto: 'Pagada por completo', variant: 'ok' };
  if (resumen.cuotas.some((c) => !c.pagada && c.vence < hoy)) return { texto: 'Tiene cuotas vencidas', variant: 'warn' };
  return { texto: 'Al día', variant: 'ok' };
}

function listaCuotas(resumen, hoy) {
  return html`
    <ol class="cuota-list">
      ${resumen.cuotas.map((c) => {
        const esProxima = resumen.proxima?.id === c.id;
        const estado = estadoCuota(c, hoy);
        const label = c.pagada ? 'Pagada' : esProxima && estado.key !== 'vencida' ? 'Próxima' : estado.label;
        const variant = c.pagada ? 'ok' : estado.key === 'vencida' || esProxima ? 'warn' : 'neutral';
        return html`
          <li class="cuota-list__item">
            ${checkButton({ pressed: c.pagada, readonly: true, label: `Cuota ${c.numero}: ${label}`, extraClass: esProxima ? 'check--next' : '' })}
            <span class="cuota-list__n">Cuota ${c.numero}
              <span class="cuota-list__date">${c.pagada && c.fecha_pago ? `Pagaste el ${fmtDate(c.fecha_pago, { year: false })}` : `Vence ${fmtDate(c.vence)}`}</span>
            </span>
            <span class="num" style="font-weight:600">${money(c.monto)}</span>
            ${chip(label, variant)}
          </li>`;
      })}
    </ol>`;
}

export function compraCliente(compra, { abierta = false } = {}) {
  const hoy = todayISO();
  const resumen = resumenCompra(compra);
  const estado = estadoGeneral(resumen, hoy);
  const pct = Math.round(resumen.progreso * 100);

  return html`
    <article class="compra-card fade-in">
      <header class="compra-card__head">
        ${ring(resumen.progreso, 64)}
        <div class="ticket__meta">
          <span class="ticket__eyebrow">${compra.tienda} · ${fmtDate(compra.fecha_compra)}</span>
          <span class="ticket__title">${compra.producto}</span>
          <span>${chip(estado.texto, estado.variant)}</span>
        </div>
      </header>

      <dl class="compra-card__stats">
        <div><dt>Precio del producto</dt><dd class="num">${money(compra.precio)}</dd></div>
        <div><dt>Te falta</dt><dd class="num ${resumen.deuda > 0 ? 'text-debt' : 'text-ok'}">${money(resumen.deuda)}</dd></div>
        <div><dt>Cuotas pagadas</dt><dd>${resumen.pagadas} de ${resumen.cuotas.length}</dd></div>
      </dl>

      <div class="progress" role="progressbar" aria-label="Avance de pago de ${compra.producto}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <span class="progress__bar" style="width:${pct}%"></span>
      </div>

      ${resumen.cuotas.length || resumen.inicial || resumen.adelantos.length ? html`
        <details class="compra-card__details" ${abierta ? html`open` : ''}>
          <summary>
            <span>Ver cuotas y pagos</span>
            <span class="compra-card__chevron" aria-hidden="true">${icon('back', 16)}</span>
          </summary>
          <div class="compra-card__body">
            ${extras(resumen, { editable: false })}
            ${resumen.cuotas.length ? listaCuotas(resumen, hoy) : ''}
          </div>
        </details>` : ''}
    </article>`;
}
