
import { html, mount, qs } from './lib/dom.js';
import { requireRole } from './services/auth.js';
import { renderSidebar, renderTopbar, initMobileMenu, setActiveLink } from './components/sidebar.js';
import { emptyState } from './components/ui.js';

const ROUTES = {
  inicio: () => import('./pages/admin/inicio.js'),
  personas: () => import('./pages/admin/personas.js'),
  persona: () => import('./pages/admin/persona.js'),
  'nueva-compra': () => import('./pages/admin/nueva-compra.js'),
  calendario: () => import('./pages/admin/calendario.js'),
  libreta: () => import('./pages/admin/libreta.js'),
};

const TITLES = {
  inicio: 'Inicio', personas: 'Personas', persona: 'Persona', 'nueva-compra': 'Nueva compra', calendario: 'Calendario de cobros', libreta: 'Libreta de préstamos',
};

function parseHash() {
  const [path, queryString = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [route, id = null] = path.split('/');
  return {
    route: ROUTES[route] ? route : 'inicio',
    id: id ? decodeURIComponent(id) : null,
    query: new URLSearchParams(queryString),
  };
}

async function start() {
  const context = await requireRole('admin');
  const sidebar = qs('#sidebar');
  const main = qs('#main');
  const nombre = context.user.user_metadata?.nombre || context.user.email.split('@')[0];
  const topbar = qs('#topbar');
  renderSidebar(sidebar, { nombre, email: context.user.email });
  renderTopbar(topbar);
  initMobileMenu({ topbar, sidebar, backdrop: qs('#backdrop') });

  let navigationId = 0;

  const navigate = async () => {
    const current = ++navigationId;
    const { route, id, query } = parseHash();
    setActiveLink(sidebar, route);
    document.title = `${TITLES[route]} · Mis Cuotas`;

    const view = document.createElement('div');
    view.className = 'page fade-in';
    main.replaceChildren(view);
    window.scrollTo({ top: 0 });

    try {
      const page = await ROUTES[route]();
      if (current !== navigationId) return;
      await page.render(view, { id, query, context });
    } catch (error) {
      console.error(error);
      mount(view, html`
        ${emptyState({
          icon: 'alert',
          title: 'No se pudo cargar esta sección',
          text: error.message,
          action: html`<button type="button" class="btn btn--ghost" data-retry>Reintentar</button>`,
        })}`);
      qs('[data-retry]', view).addEventListener('click', navigate);
    }
  };

  window.addEventListener('hashchange', navigate);
  if (!location.hash) history.replaceState(null, '', '#/inicio');
  navigate();
}

start();
