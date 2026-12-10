import { html, mount, qs, delegate } from './lib/dom.js';
import { money, fmtDate, todayISO, daysBetween, parseISO, monthName, plural } from './lib/format.js';
import { resumenCompra, resumenLibreta } from './lib/calc.js';
import { requireRole, signOut } from './services/auth.js';
import { listarPorPersona } from './services/compras.js';
import { listarMovimientos } from './services/libreta.js';
import { compraCliente } from './components/compra-cliente.js';
import { calendarioMes } from './components/calendario.js';
import { chip, emptyState, iconBadge, skeletons } from './components/ui.js';
import { abrirCambiarMiPassword } from './components/password-modal.js';
import { icon } from './components/icons.js';

const root = qs('#app');
const HOY = todayISO();

const TONO_ESTADO = { pagada: 'ok', proxima: 'next', pendiente: 'neutral', vencida: 'danger' };
const LEYENDA = [
  { tono: 'ok', label: 'Pagada' },
  { tono: 'next', label: 'Próxima' },
  { tono: 'neutral', label: 'Pendiente' },
  { tono: 'danger', label: 'Vencida' },
];

const ESTADO_CHIP = {
  pagada: ['Pagada', 'ok'],
  proxima: ['Próxima', 'warn'],
  pendiente: ['Pendiente', 'neutral'],
  vencida: ['Vencida', 'warn'],
};

const state = {
  tab: 'calendario',
  year: new Date().getFullYear(),
  month: new Date().getMonth(),
  seleccionado: null,
  data: null,
};

function cuandoVence(iso) {
  const dias = daysBetween(HOY, iso);
  if (dias > 1) return `Vence en ${dias} días`;
  if (dias === 1) return 'Vence mañana';
  if (dias === 0) return 'Vence hoy';
  return `Venció hace ${plural(-dias, 'día')}`;
}

function construirEventos(compras) {
  const eventos = [];
  compras.forEach((compra) => {
    const resumen = resumenCompra(compra);
    resumen.cuotas.forEach((c) => {
      let estado = 'pendiente';
      if (c.pagada) estado = 'pagada';
      else if (c.vence < HOY) estado = 'vencida';
      else if (resumen.proxima?.id === c.id) estado = 'proxima';
      eventos.push({ fecha: c.vence, estado, tono: TONO_ESTADO[estado], monto: Number(c.monto), numero: c.numero, total: resumen.cuotas.length, producto: compra.producto, tienda: compra.tienda });
    });
  });
  const porDia = new Map();
  eventos.forEach((e) => porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]));
  return { eventos, porDia };
}

function header(persona) {
  return html`
    <header class="row" style="justify-content:space-between">
      <div>
        <span class="text-sm muted">Hola,</span>
        <h1 style="font-size:var(--fs-lg)">${persona.nombre.split(' ')[0]}</h1>
      </div>
      <div class="row" style="gap:8px">
        <button type="button" class="icon-btn" data-password aria-label="Cambiar mi contraseña">${icon('lock', 18)}</button>
        <button type="button" class="btn btn--ghost" data-logout>${icon('logout', 16)}Salir</button>
      </div>
    </header>`;
}

function hero({ falta, pagado, total, pagadas, totalCuotas }) {
  const pct = total > 0 ? Math.round((pagado / total) * 100) : 0;
  return html`
    <section class="hero" aria-label="Resumen">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div>
          <span class="hero__label">Te falta pagar</span>
          <div class="hero__value num">${money(falta)}</div>
        </div>
        <span class="hero__pct">${pct}%</span>
      </div>
      <div class="progress progress--hero" role="progressbar" aria-label="Avance total" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <span class="progress__bar" style="width:${pct}%"></span>
      </div>
      <div class="hero__stats">
        <div class="hero__stat"><span class="hero__label" style="font-size:var(--fs-xs)">Ya pagaste</span><strong class="num">${money(pagado)}</strong></div>
        <div class="hero__stat"><span class="hero__label" style="font-size:var(--fs-xs)">Cuotas pagadas</span><strong>${pagadas} de ${totalCuotas}</strong></div>
      </div>
    </section>`;
}

function proximaCuota(eventos) {
  const siguiente = eventos.filter((e) => e.estado !== 'pagada').sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  if (!siguiente) return '';
  const vencida = siguiente.estado === 'vencida';
  return html`
    <button type="button" class="notice notice--action ${vencida ? 'notice--danger' : ''}" data-action="ir-fecha" data-date="${siguiente.fecha}">
      <span class="row" style="gap:12px;flex-wrap:nowrap;text-align:left">
        ${iconBadge(vencida ? 'alert' : 'clock', 'amber')}
        <span>
          <span class="text-sm" style="display:block;font-weight:700;color:var(--amber-800)">${cuandoVence(siguiente.fecha)}</span>
          <span class="text-sm muted">${siguiente.producto} · cuota ${siguiente.numero} de ${siguiente.total} · ${fmtDate(siguiente.fecha, { year: false })}</span>
        </span>
      </span>
      <strong class="num" style="font-size:var(--fs-md)">${money(siguiente.monto)}</strong>
    </button>`;
}

function tabs(tieneLibreta) {
  const items = [['calendario', 'Calendario', 'calendar'], ['compras', 'Mis compras', 'receipt']];
  if (tieneLibreta) items.push(['prestamos', 'Préstamos', 'coins']);
  return html`
    <div class="tabs" role="tablist" aria-label="Secciones">
      ${items.map(([id, label, ic]) => html`
        <button type="button" role="tab" class="tabs__tab" id="tab-${id}" aria-controls="panel"
          aria-selected="${state.tab === id ? 'true' : 'false'}" data-action="tab" data-tab="${id}">${icon(ic, 16)}${label}</button>`)}
    </div>`;
}

function eventoItem(e) {
  const [label, variant] = ESTADO_CHIP[e.estado];
  return html`
    <li class="agenda__item">
      <span class="agenda__date"><strong>${fmtDate(e.fecha, { year: false }).split(' ')[0]}</strong><span>${fmtDate(e.fecha, { year: false }).split(' ')[1]}</span></span>
      <span class="agenda__info">
        <strong>${e.producto}</strong>
        <span class="text-sm muted">Cuota ${e.numero} de ${e.total} · ${e.tienda}</span>
      </span>
      <span class="agenda__amount">
        <strong class="num">${money(e.monto)}</strong>
        ${chip(label, variant)}
      </span>
    </li>`;
}

function panelCalendario({ eventos, porDia }) {
  const prefijo = `${state.year}-${String(state.month + 1).padStart(2, '0')}`;
  const delMes = eventos.filter((e) => e.fecha.startsWith(prefijo)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const delDia = state.seleccionado ? porDia.get(state.seleccionado) ?? [] : null;
  const lista = delDia ?? delMes;
  const totalMes = delMes.filter((e) => e.estado !== 'pagada').reduce((s, e) => s + e.monto, 0);

  return html`
    <div class="card cal-card">
      ${calendarioMes({ year: state.year, month: state.month, eventosPorDia: porDia, seleccionado: state.seleccionado, hoy: HOY, leyenda: LEYENDA, unidad: ['cuota', 'cuotas'] })}
    </div>
    <section class="section" aria-live="polite">
      <div class="section__head">
        <h2 style="font-size:var(--fs-md)">${delDia ? fmtDate(state.seleccionado) : `Cuotas de ${monthName(state.month)}`}</h2>
        ${delDia
          ? html`<button type="button" class="btn btn--ghost btn--sm" data-action="ver-mes">Ver todo el mes</button>`
          : html`<span class="text-sm muted">Por pagar: <strong class="text-debt num">${money(totalMes)}</strong></span>`}
      </div>
      ${lista.length
        ? html`<ul class="agenda">${lista.map(eventoItem)}</ul>`
        : emptyState({ icon: 'calendar', title: delDia ? 'Sin cuotas este día' : 'Sin cuotas este mes', text: 'Usa las flechas para ver otros meses o toca un día con punto de color.' })}
    </section>`;
}

function panelCompras(compras) {
  if (!compras.length) return emptyState({ icon: 'checkCircle', title: 'No tienes compras en cuotas', text: 'Cuando tengas una, aquí verás cada cuota y cuáles ya pagaste.' });
  const ordenadas = [...compras].sort((a, b) => Number(resumenCompra(a).cancelada) - Number(resumenCompra(b).cancelada));
  return html`<div class="stack">${ordenadas.map((c, i) => compraCliente(c, { abierta: i === 0 && !resumenCompra(c).cancelada }))}</div>`;
}

function panelPrestamos({ filas, saldo, prestado, pagado }) {
  return html`
    <div class="mini-stats">
      <div class="card"><span class="kpi__label">Te prestaron</span><strong class="num">${money(prestado)}</strong></div>
      <div class="card"><span class="kpi__label">Ya pagaste</span><strong class="num text-ok">${money(pagado)}</strong></div>
      <div class="card"><span class="kpi__label">Debes</span><strong class="num ${saldo > 0 ? 'text-debt' : 'text-ok'}">${money(Math.max(saldo, 0))}</strong></div>
    </div>
    <ol class="timeline">
      ${[...filas].reverse().map((m) => html`
        <li class="timeline__item timeline__item--${m.tipo}">
          <span class="timeline__dot" aria-hidden="true">${icon(m.tipo === 'prestamo' ? 'coins' : 'check', 14)}</span>
          <div class="timeline__content">
            <div class="row" style="justify-content:space-between">
              <strong>${m.tipo === 'prestamo' ? 'Te prestaron' : 'Pagaste'}</strong>
              <strong class="num ${m.tipo === 'prestamo' ? 'text-debt' : 'text-ok'}">${m.tipo === 'prestamo' ? '+' : '−'} ${money(m.monto)}</strong>
            </div>
            <span class="text-sm muted">${fmtDate(m.fecha)}${m.nota ? ` · ${m.nota}` : ''} · saldo ${money(m.saldo)}</span>
          </div>
        </li>`)}
    </ol>`;
}

function renderPanel() {
  const panel = qs('#panel', root);
  const { compras, lib, ev } = state.data;
  const contenido = {
    calendario: () => panelCalendario(ev),
    compras: () => panelCompras(compras),
    prestamos: () => panelPrestamos(lib),
  }[state.tab];
  mount(panel, contenido());
  panel.setAttribute('aria-labelledby', `tab-${state.tab}`);
  root.querySelectorAll('[data-action="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
}

function irAFecha(iso) {
  const d = parseISO(iso);
  state.year = d.getFullYear();
  state.month = d.getMonth();
  state.seleccionado = iso;
}

function bindHeader(email) {
  qs('[data-logout]', root).addEventListener('click', signOut);
  qs('[data-password]', root).addEventListener('click', () => abrirCambiarMiPassword(email));
}

function bindPanel() {
  delegate(root, 'click', {
    tab: (btn) => { state.tab = btn.dataset.tab; renderPanel(); },
    'cal-prev': () => { state.month -= 1; if (state.month < 0) { state.month = 11; state.year -= 1; } state.seleccionado = null; renderPanel(); },
    'cal-next': () => { state.month += 1; if (state.month > 11) { state.month = 0; state.year += 1; } state.seleccionado = null; renderPanel(); },
    'cal-select': (btn) => { state.seleccionado = state.seleccionado === btn.dataset.date ? null : btn.dataset.date; renderPanel(); },
    'ver-mes': () => { state.seleccionado = null; renderPanel(); },
    'ir-fecha': (btn) => { state.tab = 'calendario'; irAFecha(btn.dataset.date); renderPanel(); },
  });
}

async function start() {
  const { persona, user } = await requireRole('cliente');
  document.title = `Mi estado de cuenta · ${persona.nombre}`;
  mount(root, html`${header(persona)}${skeletons(3)}`);
  bindHeader(user.email);

  try {
    const [compras, movimientos] = await Promise.all([listarPorPersona(persona.id), listarMovimientos(persona.id)]);
    const resumenes = compras.map(resumenCompra);
    const lib = resumenLibreta(movimientos);
    const ev = construirEventos(compras);
    state.data = { compras, lib, ev };

    const siguiente = ev.eventos.filter((e) => e.estado !== 'pagada').sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
    if (siguiente) irAFecha(siguiente.fecha);
    state.seleccionado = null;

    const deuda = resumenes.reduce((s, r) => s + r.deuda, 0) + Math.max(lib.saldo, 0);
    const pagado = resumenes.reduce((s, r) => s + r.cobrado, 0) + lib.pagado;

    mount(root, html`
      ${header(persona)}
      ${hero({
        falta: deuda,
        pagado,
        total: deuda + pagado,
        pagadas: resumenes.reduce((s, r) => s + r.pagadas, 0),
        totalCuotas: resumenes.reduce((s, r) => s + r.cuotas.length, 0),
      })}
      ${proximaCuota(ev.eventos)}
      ${tabs(lib.filas.length > 0)}
      <div id="panel" role="tabpanel" class="tab-panel"></div>`);
    bindHeader(user.email);
    bindPanel();
    renderPanel();
  } catch (error) {
    mount(root, html`${header(persona)}${emptyState({ icon: 'alert', title: 'No se pudo cargar tu información', text: error.message })}`);
    bindHeader(user.email);
  }
}

start();
