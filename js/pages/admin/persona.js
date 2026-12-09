import { html, mount, delegate, withBusy } from '../../lib/dom.js';
import { money, initials } from '../../lib/format.js';
import { kpi, pageHeader, emptyState, sectionTitle, iconBadge, skeletons } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { ticketAdmin } from '../../components/ticket.js';
import { openFormModal, confirmModal } from '../../components/modal.js';
import { abrirEditarPersona } from '../../components/persona-modal.js';
import { toast, toastError } from '../../components/toast.js';
import { obtenerResumen, eliminarPersona } from '../../services/personas.js';
import { listarPorPersona, marcarCuota, eliminarCompra, deshacerAdelanto } from '../../services/compras.js';
import { abrirAdelanto } from '../../components/adelanto-modal.js';
import { crearAcceso, cambiarPassword } from '../../services/accesos.js';
import { generarRecibo, descargarBlob, compartirRecibo } from '../../pdf/recibo.js';

const PASSWORD_FIELD = html`
  <label class="field">Contraseña <span class="field__hint">Mínimo 6 caracteres. Anótala para dársela.</span>
    <input class="input" name="password" type="text" required minlength="6" autocomplete="off">
  </label>`;

function header(p) {
  return html`
    <header class="page-header">
      <div class="row" style="gap:14px">
        <div class="avatar avatar--lg">${initials(p.nombre)}</div>
        <div class="page-header__title">
          <a href="#/personas" class="back-link">${icon('back', 16)}Personas</a>
          <h1>${p.nombre}</h1>
          <span class="text-sm muted">${p.tiene_acceso ? `Acceso: ${p.email}` : 'Sin acceso a la app'}${p.telefono ? ` · Cel. ${p.telefono}` : ''}</span>
        </div>
      </div>
      <div class="row">
        <button type="button" class="btn btn--ghost" data-action="edit">${icon('edit', 16)}Editar</button>
        <button type="button" class="btn btn--ghost" data-action="acceso">${icon('key', 16)}${p.tiene_acceso ? 'Cambiar contraseña' : 'Dar acceso'}</button>
        <a class="btn btn--primary" href="#/nueva-compra?persona=${p.id}">${icon('plus', 16)}Nueva compra</a>
      </div>
    </header>`;
}

function kpis(p) {
  return html`
    <section class="grid-kpi" aria-label="Totales">
      ${kpi({ label: 'Total a cobrar', icon: 'receipt', variant: 'blue', value: money(p.total_cobrar) })}
      ${kpi({ label: 'Pagado', icon: 'checkCircle', value: money(p.cobrado), hint: `${p.cuotas_pagadas} de ${p.cuotas_total} cuotas` })}
      ${kpi({ label: 'Debe en cuotas', icon: 'wallet', value: money(p.deuda_cuotas), variant: p.deuda_cuotas > 0 ? 'amber' : '' })}
      ${kpi({ label: 'Tu ganancia', icon: 'trending', value: money(p.ganancia), variant: 'green' })}
      <a class="card card--hover kpi" href="#/libreta/${p.id}" style="color:inherit">
        <div class="kpi__top">
          <span class="kpi__label">Libreta de préstamos</span>
          ${iconBadge('coins', 'amber')}
        </div>
        <strong class="kpi__value">${money(p.saldo_libreta)}</strong>
        <span class="step-card__link">Ver movimientos${icon('arrowRight', 16)}</span>
      </a>
    </section>`;
}

export async function render(view, { id }) {
  mount(view, skeletons(3));
  let persona;
  let compras = [];

  const load = async () => {
    [persona, compras] = await Promise.all([obtenerResumen(id), listarPorPersona(id)]);
    if (!persona) {
      mount(view, html`${pageHeader({ title: 'Persona no encontrada', back: { href: '#/personas', label: 'Personas' } })}`);
      return;
    }
    mount(view, html`
      ${header(persona)}
      ${kpis(persona)}
      <section class="section" aria-labelledby="h-compras">
        ${sectionTitle({ id: 'h-compras', icon: 'receipt', tone: 'blue', title: 'Compras en cuotas' })}
        ${compras.length
          ? html`<div class="grid-tickets">${compras.map(ticketAdmin)}</div>`
          : emptyState({
            icon: 'receipt',
            title: 'Sin compras registradas',
            text: `Cuando ${persona.nombre.split(' ')[0]} te pida algo en cuotas, regístralo aquí y la app generará sus cuotas.`,
            action: html`<a class="btn btn--primary" href="#/nueva-compra?persona=${persona.id}">${icon('plus', 16)}Registrar compra</a>`,
          })}
      </section>
      <div>
        <button type="button" class="btn btn--danger" data-action="delete-persona">${icon('trash', 16)}Eliminar persona</button>
      </div>`);
  };

  const compraById = (compraId) => compras.find((c) => c.id === compraId);
  const run = (btn, task) => withBusy(btn, async () => {
    try { await task(); } catch (error) { toastError(error); }
  });

  delegate(view, 'click', {
    'toggle-cuota': (btn) => run(btn, async () => {
      await marcarCuota(btn.dataset.id, btn.getAttribute('aria-pressed') !== 'true');
      await load();
    }),

    'delete-compra': (btn) => run(btn, async () => {
      const compra = compraById(btn.dataset.id);
      const ok = await confirmModal({
        title: `¿Eliminar ${compra.producto}?`,
        description: 'Se borrará la compra con todas sus cuotas. No se puede deshacer.',
      });
      if (!ok) return;
      await eliminarCompra(compra.id);
      toast('Compra eliminada');
      await load();
    }),

    adelanto: (btn) => run(btn, async () => {
      const registrado = await abrirAdelanto(compraById(btn.dataset.id));
      if (!registrado) return;
      toast('Adelanto registrado y cuotas recalculadas');
      await load();
    }),

    'undo-adelanto': (btn) => run(btn, async () => {
      const ok = await confirmModal({
        title: '¿Deshacer este adelanto?',
        description: 'Las cuotas pendientes vuelven a como estaban antes del adelanto.',
        confirmLabel: 'Deshacer',
      });
      if (!ok) return;
      await deshacerAdelanto(btn.dataset.id);
      toast('Adelanto deshecho');
      await load();
    }),

    'pdf-download': (btn) => run(btn, async () => {
      const { blob, filename } = await generarRecibo({ persona, compra: compraById(btn.dataset.id) });
      descargarBlob(blob, filename);
    }),

    'pdf-share': (btn) => run(btn, async () => {
      const result = await compartirRecibo({ persona, compra: compraById(btn.dataset.id) });
      if (result === 'fallback') toast('PDF descargado: adjúntalo en el chat de WhatsApp que se abrió');
    }),

    edit: () => abrirEditarPersona(persona).then((ok) => ok && load()),

    acceso: async () => {
      const ok = persona.tiene_acceso
        ? await openFormModal({
          title: 'Cambiar contraseña',
          description: `Nueva contraseña para ${persona.email}.`,
          fields: PASSWORD_FIELD,
          onSubmit: ({ password }) => cambiarPassword(persona.id, password),
        })
        : await openFormModal({
          title: 'Dar acceso',
          description: `${persona.nombre} entrará con este correo y contraseña para ver sus cuotas.`,
          fields: html`
            <div class="form">
              <label class="field">Correo
                <input class="input" name="email" type="email" required autocomplete="off" placeholder="correo@gmail.com">
              </label>
              ${PASSWORD_FIELD}
            </div>`,
          submitLabel: 'Crear acceso',
          onSubmit: ({ email, password }) => crearAcceso(persona.id, email, password),
        });
      if (ok) {
        toast(persona.tiene_acceso ? 'Contraseña actualizada' : 'Acceso creado');
        await load();
      }
    },

    'delete-persona': (btn) => run(btn, async () => {
      const ok = await confirmModal({
        title: `¿Eliminar a ${persona.nombre}?`,
        description: 'Se borrarán sus compras, cuotas y movimientos de la libreta. No se puede deshacer.',
      });
      if (!ok) return;
      await eliminarPersona(persona.id);
      toast('Persona eliminada');
      location.hash = '#/personas';
    }),
  });

  await load();
}
