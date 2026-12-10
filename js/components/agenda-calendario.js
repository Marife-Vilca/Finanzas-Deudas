import { html, mount } from '../lib/dom.js';
import { fmtDate, todayISO, addDays, parseISO, monthName } from '../lib/format.js';
import { calendarioMes, calendarioSemana, inicioDeSemana } from './calendario.js';
import { emptyState, sectionTitle } from './ui.js';

function rangoVisible(state) {
  if (state.vista === 'semana') {
    return { desde: state.semana, hasta: addDays(state.semana, 6), titulo: 'esta semana' };
  }
  const mm = String(state.month + 1).padStart(2, '0');
  const ultimo = new Date(state.year, state.month + 1, 0).getDate();
  return { desde: `${state.year}-${mm}-01`, hasta: `${state.year}-${mm}-${ultimo}`, titulo: monthName(state.month) };
}

export function agruparPorDia(eventos) {
  const porDia = new Map();
  eventos.forEach((e) => porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]));
  return porDia;
}

export function crearAgendaCalendario({ titulo, icono = 'calendar', leyenda, unidad, resumenDia, stats, item, nombreLista = 'Movimientos', vacio }) {
  const hoy = todayISO();
  const ahora = parseISO(hoy);
  const state = { vista: 'mes', year: ahora.getFullYear(), month: ahora.getMonth(), semana: inicioDeSemana(hoy), seleccionado: null };
  let porDia = new Map();
  let container = null;

  const render = () => {
    const { desde, hasta, titulo: periodo } = rangoVisible(state);
    const enRango = [...porDia.entries()]
      .filter(([fecha]) => fecha >= desde && fecha <= hasta)
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([, eventos]) => eventos);
    const lista = state.seleccionado ? porDia.get(state.seleccionado) ?? [] : enRango;
    const comun = { eventosPorDia: porDia, seleccionado: state.seleccionado, hoy, leyenda, unidad };
    const calendario = state.vista === 'semana'
      ? calendarioSemana({ ...comun, inicio: state.semana, resumenDia })
      : calendarioMes({ ...comun, year: state.year, month: state.month });
    const indicadores = stats(lista);

    mount(container, html`
      <div class="section__head" style="flex-wrap:wrap">
        ${sectionTitle({ icon: icono, tone: 'blue', title: titulo })}
        <div class="view-toggle" role="group" aria-label="Vista del calendario">
          <button type="button" data-agenda="mes" aria-pressed="${state.vista === 'mes' ? 'true' : 'false'}">Mensual</button>
          <button type="button" data-agenda="semana" aria-pressed="${state.vista === 'semana' ? 'true' : 'false'}">Semanal</button>
        </div>
      </div>
      <div class="lib-cal">
        <div class="card cal-card">${calendario}</div>
        <div class="lib-cal__day" aria-live="polite">
          <div class="section__head">
            <h3>${state.seleccionado ? fmtDate(state.seleccionado) : `${nombreLista} de ${periodo}`}</h3>
            ${state.seleccionado ? html`<button type="button" class="btn btn--ghost btn--sm" data-agenda="todo">Ver todo</button>` : ''}
          </div>
          <div class="mini-stats" style="grid-template-columns:repeat(${indicadores.length},minmax(0,1fr))">
            ${indicadores.map((s) => html`<div class="card"><span class="kpi__label">${s.label}</span><strong class="num ${s.clase ?? ''}">${s.valor}</strong></div>`)}
          </div>
          ${lista.length
            ? html`<ul class="agenda">${lista.map(item)}</ul>`
            : emptyState({ icon: 'calendar', title: vacio, text: 'Toca un día con color o cambia de mes/semana con las flechas.' })}
        </div>
      </div>`);
  };

  const mover = (paso) => {
    state.seleccionado = null;
    if (state.vista === 'semana') {
      state.semana = addDays(state.semana, paso * 7);
      const d = parseISO(state.semana);
      state.year = d.getFullYear();
      state.month = d.getMonth();
    } else {
      const d = new Date(state.year, state.month + paso, 1);
      state.year = d.getFullYear();
      state.month = d.getMonth();
      state.semana = inicioDeSemana(`${state.year}-${String(state.month + 1).padStart(2, '0')}-01`);
    }
    render();
  };

  const onClick = (event) => {
    const vista = event.target.closest('[data-agenda]');
    if (vista) {
      if (vista.dataset.agenda === 'todo') state.seleccionado = null;
      else state.vista = vista.dataset.agenda;
      render();
      return;
    }
    const accion = event.target.closest('[data-action]')?.dataset.action;
    if (accion === 'cal-prev') mover(-1);
    if (accion === 'cal-next') mover(1);
    if (accion === 'cal-select') {
      const fecha = event.target.closest('[data-date]').dataset.date;
      state.seleccionado = state.seleccionado === fecha ? null : fecha;
      if (state.vista === 'semana') state.semana = inicioDeSemana(fecha);
      render();
    }
  };

  return {
    montar(nuevoContainer, eventosPorDia) {
      container = nuevoContainer;
      porDia = eventosPorDia;
      container.addEventListener('click', onClick);
      render();
    },
    irA(iso) {
      const d = parseISO(iso);
      state.year = d.getFullYear();
      state.month = d.getMonth();
      state.semana = inicioDeSemana(iso);
    },
  };
}
