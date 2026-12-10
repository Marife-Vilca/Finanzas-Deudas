import { html } from '../lib/dom.js';
import { money, fmtDate, todayISO } from '../lib/format.js';
import { resumenCompra, estadoCuota, MODOS_ADELANTO } from '../lib/calc.js';
import { ring, chip, checkButton } from './ui.js';
import { icon } from './icons.js';

function head(compra, resumen, { showProfit }) {
  const detalle = `${resumen.cuotas.length} ${resumen.cuotas.length === 1 ? 'cuota' : 'cuotas'}`;
  return html`
    <div class="ticket__head">
      ${ring(resumen.progreso, 72)}
      <div class="ticket__meta">
        <span class="ticket__eyebrow">${compra.tienda} · ${fmtDate(compra.fecha_compra)}</span>
        <span class="ticket__title">${compra.producto}</span>
        <span class="text-sm muted">
          ${showProfit ? html`Precio ${money(compra.precio)} · ` : ''}${resumen.inicial > 0 ? html`Inicial ${money(resumen.inicial)} + ` : ''}${detalle}
          ${showProfit ? html` · <span class="text-ok" style="font-weight:600">ganancia ${money(resumen.ganancia)}</span>` : ''}
        </span>
      </div>
    </div>
    <div class="ticket__perforation" aria-hidden="true"></div>`;
}

export function extras(resumen, { editable }) {
  if (!resumen.inicial && !resumen.adelantos.length) return '';
  const ultimo = resumen.adelantos.at(-1);
  return html`
    <div class="extras">
      ${resumen.inicial > 0 ? html`
        <div class="extras__row">
          <span class="extras__label">${icon('wallet', 16)}Pago inicial en efectivo</span>
          <span class="extras__value text-ok num">${money(resumen.inicial)}</span>
        </div>` : ''}
      ${resumen.adelantos.map((a) => html`
        <div class="extras__row">
          <span class="extras__label">
            ${icon('coins', 16)}
            <span>Adelanto · ${fmtDate(a.fecha)}
              <span class="extras__meta" style="display:block">${MODOS_ADELANTO[a.modo]?.corto ?? ''}${a.nota ? ` · ${a.nota}` : ''}</span>
            </span>
          </span>
          <span class="extras__value">
            <span class="text-ok num">${money(a.monto)}</span>
            ${editable && a.id === ultimo.id ? html`
              <button type="button" class="btn btn--ghost btn--sm" data-action="undo-adelanto" data-id="${a.id}" aria-label="Deshacer adelanto del ${fmtDate(a.fecha)}">Deshacer</button>` : ''}
          </span>
        </div>`)}
      ${editable && resumen.ahorroAdelantos > 0 ? html`
        <span class="extras__meta">Por pagar antes, la ganancia bajó ${money(resumen.ahorroAdelantos)}.</span>` : ''}
    </div>`;
}

export function ticketAdmin(compra) {
  const resumen = resumenCompra(compra);
  const hoy = todayISO();
  return html`
    <article class="ticket fade-in" data-compra="${compra.id}">
      ${head(compra, resumen, { showProfit: true })}
      <div class="ticket__body">
        ${extras(resumen, { editable: true })}
        ${resumen.cuotas.length ? html`
          <table class="table table--plain">
            <thead>
              <tr>
                <th scope="col" style="width:14%">Pago</th>
                <th scope="col" style="width:26%">N.º</th>
                <th scope="col" style="width:30%">Vence</th>
                <th scope="col" class="t-right" style="width:30%">Monto</th>
              </tr>
            </thead>
            <tbody>
              ${resumen.cuotas.map((c) => {
                const estado = estadoCuota(c, hoy);
                return html`
                  <tr>
                    <td>${checkButton({ pressed: c.pagada, id: c.id, label: `${c.pagada ? 'Desmarcar' : 'Marcar como pagada'} la cuota ${c.numero}` })}</td>
                    <td style="font-weight:600">Cuota ${c.numero}</td>
                    <td class="${estado.key === 'vencida' ? 'text-debt' : 'muted'}">${fmtDate(c.vence)}${c.pagada && c.fecha_pago ? html`<br><span style="font-size:var(--fs-xs)">pagó ${fmtDate(c.fecha_pago, { year: false })}</span>` : ''}</td>
                    <td class="t-right num ${c.pagada ? 'text-ok' : ''}" style="font-weight:600">${money(c.monto)}</td>
                  </tr>`;
              })}
            </tbody>
          </table>` : ''}
        <div class="row" style="justify-content:space-between">
          <span class="text-sm">${resumen.cancelada
            ? html`${chip('Pagada por completo', 'ok')}`
            : html`Debe <strong class="text-debt num">${money(resumen.deuda)}</strong> · ${resumen.pagadas} de ${resumen.cuotas.length} pagadas`}</span>
          <button type="button" class="btn btn--icon btn--danger" data-action="delete-compra" data-id="${compra.id}" aria-label="Eliminar compra ${compra.producto}">${icon('trash', 16)}</button>
        </div>
        ${resumen.cancelada ? '' : html`
          <button type="button" class="btn btn--outline btn--block" data-action="adelanto" data-id="${compra.id}">${icon('coins', 16)}Registrar adelanto</button>`}
        <div class="ticket__actions">
          <button type="button" class="btn btn--ghost" data-action="pdf-download" data-id="${compra.id}">${icon('download', 16)}Descargar PDF</button>
          <button type="button" class="btn btn--primary" data-action="pdf-share" data-id="${compra.id}">${icon('send', 16)}Enviar por WhatsApp</button>
        </div>
      </div>
    </article>`;
}
