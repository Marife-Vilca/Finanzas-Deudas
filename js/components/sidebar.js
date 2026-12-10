import { html, mount } from '../lib/dom.js';
import { initials } from '../lib/format.js';
import { icon } from './icons.js';
import { brand } from './ui.js';
import { abrirCambiarMiPassword } from './password-modal.js';
import { signOut } from '../services/auth.js';

const LINKS = [
  { route: 'inicio', href: '#/inicio', label: 'Inicio', icon: 'home' },
  { route: 'personas', href: '#/personas', label: 'Personas', icon: 'users' },
  { route: 'nueva-compra', href: '#/nueva-compra', label: 'Nueva compra', icon: 'plus' },
  { route: 'calendario', href: '#/calendario', label: 'Calendario de cobros', icon: 'calendar' },
  { route: 'libreta', href: '#/libreta', label: 'Libreta de préstamos', icon: 'book' },
];

const MOBILE_QUERY = '(max-width: 900px)';
const ANIMATION_MS = 260;

export function renderSidebar(container, { nombre, email }) {
  mount(container, html`
    <div class="sidebar__head">
      ${brand()}
      <button type="button" class="icon-btn sidebar__close" data-menu-close aria-label="Cerrar menú">${icon('close', 20)}</button>
    </div>
    <nav class="nav" aria-label="Menú principal">
      ${LINKS.map((l) => html`<a class="nav__link" href="${l.href}" data-route="${l.route}">${icon(l.icon, 20)}<span>${l.label}</span></a>`)}
    </nav>
    <div class="sidebar__footer">
      <div class="user-chip">
        <div class="avatar">${initials(nombre)}</div>
        <div class="user-chip__info">
          <span class="user-chip__name">${nombre}</span>
          <span class="user-chip__role">Administradora</span>
        </div>
      </div>
      <div class="sidebar__actions">
        <button type="button" class="btn btn--ghost btn--sm" data-password>${icon('lock', 16)}<span>Contraseña</span></button>
        <button type="button" class="btn btn--ghost btn--sm" data-logout aria-label="Cerrar sesión">${icon('logout', 16)}<span>Salir</span></button>
      </div>
    </div>`);

  container.querySelector('[data-logout]').addEventListener('click', signOut);
  container.querySelector('[data-password]').addEventListener('click', () => abrirCambiarMiPassword(email));
}

export function renderTopbar(container) {
  mount(container, html`
    ${brand()}
    <button type="button" class="icon-btn" data-menu-open aria-label="Abrir menú" aria-expanded="false" aria-controls="sidebar">${icon('menu', 22)}</button>`);
}

export function initMobileMenu({ topbar, sidebar, backdrop }) {
  const media = window.matchMedia(MOBILE_QUERY);
  const openBtn = topbar.querySelector('[data-menu-open]');
  let isOpen = false;

  const syncInert = () => {
    sidebar.inert = media.matches && !isOpen;
  };

  const open = () => {
    isOpen = true;
    backdrop.hidden = false;
    document.body.classList.add('menu-open');
    openBtn.setAttribute('aria-expanded', 'true');
    syncInert();
    requestAnimationFrame(() => {
      sidebar.classList.add('is-open');
      backdrop.classList.add('is-visible');
      sidebar.querySelector('.nav__link.is-active, .nav__link')?.focus();
    });
  };

  const close = ({ restoreFocus = true } = {}) => {
    if (!isOpen) return;
    isOpen = false;
    sidebar.classList.remove('is-open');
    backdrop.classList.remove('is-visible');
    document.body.classList.remove('menu-open');
    openBtn.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!isOpen) backdrop.hidden = true; }, ANIMATION_MS);
    syncInert();
    if (restoreFocus) openBtn.focus();
  };

  openBtn.addEventListener('click', open);
  backdrop.addEventListener('click', () => close());
  sidebar.querySelector('[data-menu-close]').addEventListener('click', () => close());
  sidebar.addEventListener('click', (event) => {
    if (event.target.closest('.nav__link, [data-password]')) close({ restoreFocus: false });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen && !document.querySelector('dialog[open]')) close();
  });
  media.addEventListener('change', () => {
    if (!media.matches) close({ restoreFocus: false });
    syncInert();
  });

  syncInert();
}

export function setActiveLink(container, route) {
  const section = route === 'persona' ? 'personas' : route;
  container.querySelectorAll('.nav__link').forEach((a) => {
    const active = a.dataset.route === section;
    a.classList.toggle('is-active', active);
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}
