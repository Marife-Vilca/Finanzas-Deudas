import { html, mount, qs, qsa } from '../../lib/dom.js';
import { money } from '../../lib/format.js';
import { ring, chip, pageHeader, emptyState, skeletons } from '../../components/ui.js';
import { icon } from '../../components/icons.js';
import { abrirNuevaPersona } from '../../components/persona-modal.js';
import { listarResumen } from '../../services/personas.js';

function header() {
  return pageHeader({
    title: 'Personas',
    subtitle: 'Familiares y conocidos a los que les vendes en cuotas o les prestas.',
    actions: html`<button type="button" class="btn btn--primary" data-new>${icon('userPlus', 16)}Nueva persona</button>`,
  });
}

function card(p) {
  const progreso = p.total_cobrar > 0 ? p.cobrado / p.total_cobrar : 0;
  const deudaTotal = p.deuda_cuotas + p.saldo_libreta;
  return html`
    <a class="card card--hover person-card" href="#/persona/${p.id}" data-name="${p.nombre.toLowerCase()}">
      ${ring(progreso)}
      <div class="person-card__info">
        <span class="person-card__name">${p.nombre}</span>
        <span class="text-sm ${deudaTotal > 0 ? 'text-debt' : 'muted'}" style="font-weight:600">${deudaTotal > 0 ? `Debe ${money(deudaTotal)}` : 'Sin deuda'}</span>
        <span>${p.tiene_acceso ? chip('Con acceso', 'ok') : chip('Sin acceso', 'neutral')}</span>
      </div>
    </a>`;
}

export async function render(view) {
  mount(view, html`${header()}${skeletons(4)}`);
  const personas = await listarResumen();

  mount(view, html`
    ${header()}
    ${personas.length
      ? html`
        <label class="field" style="max-width:360px">
          <span class="sr-only">Buscar persona</span>
          <span class="input-group">
            <input class="input" type="search" placeholder="Buscar por nombre…" data-search>
            <span class="input-group__btn" aria-hidden="true">${icon('search', 18)}</span>
          </span>
        </label>
        <div class="grid-cards" data-list>${personas.map(card)}</div>`
      : emptyState({
        icon: 'users',
        title: 'Aún no registras personas',
        text: 'Agrega a tus familiares o conocidos para anotarles compras en cuotas, préstamos y darles acceso para ver su deuda.',
        action: html`<button type="button" class="btn btn--primary" data-new>${icon('userPlus', 16)}Nueva persona</button>`,
      })}`);

  qsa('[data-new]', view).forEach((btn) => btn.addEventListener('click', async () => {
    const nueva = await abrirNuevaPersona();
    if (nueva) location.hash = `#/persona/${nueva.id}`;
  }));

  qs('[data-search]', view)?.addEventListener('input', (event) => {
    const term = event.target.value.trim().toLowerCase();
    view.querySelectorAll('[data-name]').forEach((el) => {
      el.hidden = term !== '' && !el.dataset.name.includes(term);
    });
  });
}
