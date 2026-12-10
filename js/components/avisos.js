import { html } from '../lib/dom.js';
import { money, fmtDate, daysBetween, todayISO, plural } from '../lib/format.js';
import { waLink } from '../lib/whatsapp.js';
import { iconBadge, chip } from './ui.js';
import { icon } from './icons.js';

export const DIAS_AVISO = 3;
const VISIBLES = 6;

function describir(cuota, hoy) {
  const dias = daysBetween(hoy, cuota.vence);
  const nombre = cuota.compra.persona.nombre.split(' ')[0];
  const total = cuota.compra.total_cuotas?.[0]?.count ?? '';
  const detalle = `cuota ${cuota.numero}${total ? ` de ${total}` : ''} de ${cuota.compra.producto} (${money(cuota.monto)})`;

  if (dias < 0) {
    const atraso = plural(-dias, 'día');
    return {
      tipo: 'vencida',
      titulo: html`<strong>${cuota.compra.persona.nombre}</strong> lleva <strong class="text-danger">${atraso}</strong> sin pagar`,
      chip: ['Atrasada', 'danger'],
      mensaje: `Hola ${nombre}, te escribo por tu ${detalle} que venció el ${fmtDate(cuota.vence)}. Aún no tengo registrado el pago, ¿me confirmas cuándo puedes pagar? Gracias.`,
    };
  }
  const cuando = dias === 0 ? 'vence hoy' : dias === 1 ? 'vence mañana' : `le faltan ${dias} días para pagar`;
  return {
    tipo: 'proxima',
    titulo: html`A <strong>${cuota.compra.persona.nombre}</strong> ${cuando}`,
    chip: [dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`, 'warn'],
    mensaje: `Hola ${nombre}, te recuerdo que tu ${detalle} vence ${dias === 0 ? 'hoy' : dias === 1 ? 'mañana' : `el ${fmtDate(cuota.vence)}`}. ¡Gracias!`,
  };
}

function item(cuota, hoy, oculto) {
  const a = describir(cuota, hoy);
  return html`
    <li class="aviso aviso--${a.tipo}" ${oculto ? html`hidden data-extra` : ''}>
      ${iconBadge(a.tipo === 'vencida' ? 'alert' : 'clock', a.tipo === 'vencida' ? 'red' : 'amber')}
      <div class="aviso__text">
        <span>${a.titulo}</span>
        <span class="text-sm muted">${cuota.compra.producto} · cuota ${cuota.numero} · vence ${fmtDate(cuota.vence, { year: false })} · <strong class="num">${money(cuota.monto)}</strong></span>
      </div>
      <div class="aviso__actions">
        ${chip(a.chip[0], a.chip[1])}
        <a class="btn btn--ghost btn--sm" href="${waLink(cuota.compra.persona.telefono, a.mensaje)}" target="_blank" rel="noopener">${icon('send', 15)}Avisar</a>
        <button type="button" class="btn btn--outline btn--sm" data-action="toggle-cuota" data-id="${cuota.id}" aria-pressed="false">${icon('check', 15)}Pagó</button>
      </div>
    </li>`;
}

export function avisosCobro(cuotas, hoy = todayISO()) {
  if (!cuotas.length) return '';
  const vencidas = cuotas.filter((c) => c.vence < hoy).length;
  const proximas = cuotas.length - vencidas;
  const resumen = [vencidas && `${plural(vencidas, 'atrasada')}`, proximas && `${plural(proximas, 'por vencer', 'por vencer')}`].filter(Boolean).join(' · ');
  return html`
    <section class="avisos ${vencidas ? 'avisos--danger' : ''}" aria-labelledby="h-avisos">
      <div class="avisos__head">
        <h2 id="h-avisos" class="section-title">${iconBadge('alert', vencidas ? 'red' : 'amber', 'sm')}Avisos de cobro</h2>
        <span class="text-sm muted">${resumen}</span>
      </div>
      <ul class="avisos__list">
        ${cuotas.map((c, i) => item(c, hoy, i >= VISIBLES))}
      </ul>
      ${cuotas.length > VISIBLES ? html`
        <button type="button" class="btn btn--ghost btn--sm avisos__more" data-action="avisos-todos">Ver los ${cuotas.length} avisos</button>` : ''}
    </section>`;
}
