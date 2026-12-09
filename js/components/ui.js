import { html } from '../lib/dom.js';
import { icon } from './icons.js';
import { APP_NAME } from '../config.js';

export function ring(progreso, size = 68) {
  const stroke = Math.round(size * 0.1);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progreso || 0));
  const pct = Math.round(p * 100);
  return html`
    <svg class="ring" role="img" aria-label="Pagado ${pct} por ciento" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="ring__track" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"></circle>
      <circle class="ring__bar" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"
        stroke-linecap="round" stroke-dasharray="${(p * c).toFixed(1)} ${c.toFixed(1)}"
        transform="rotate(-90 ${size / 2} ${size / 2})"></circle>
      <text class="ring__text" x="50%" y="50%" dy="0.35em" text-anchor="middle" font-size="${Math.round(size * 0.2)}">${pct}%</text>
    </svg>`;
}

const BADGE_ICON_SIZE = { sm: 16, md: 20, lg: 26 };

export function iconBadge(name, tone = 'green', size = 'md') {
  return html`<span class="icon-badge icon-badge--${tone} icon-badge--${size}">${icon(name, BADGE_ICON_SIZE[size])}</span>`;
}

const KPI_TONES = { '': 'neutral', green: 'green', amber: 'amber', blue: 'blue' };

export function kpi({ label, value, hint = '', variant = '', icon: iconName = '' }) {
  return html`
    <div class="card kpi ${variant ? `kpi--${variant}` : ''}">
      <div class="kpi__top">
        <span class="kpi__label">${label}</span>
        ${iconName ? iconBadge(iconName, KPI_TONES[variant] ?? 'neutral') : ''}
      </div>
      <strong class="kpi__value">${value}</strong>
      ${hint ? html`<span class="kpi__hint">${hint}</span>` : ''}
    </div>`;
}

export function chip(text, variant = 'neutral') {
  return html`<span class="chip chip--${variant}">${text}</span>`;
}

export function emptyState(options) {
  const { icon: iconName = 'inbox', title = '', text = '', action = '' } = typeof options === 'string' ? { text: options } : options;
  return html`
    <div class="empty">
      ${iconBadge(iconName, 'green', 'lg')}
      ${title ? html`<strong class="empty__title">${title}</strong>` : ''}
      ${text ? html`<p class="empty__text">${text}</p>` : ''}
      ${action ? html`<div class="empty__action">${action}</div>` : ''}
    </div>`;
}

export function sectionTitle({ title, icon: iconName = '', id = '', tone = 'green' }) {
  return html`
    <h2 class="section-title" ${id ? html`id="${id}"` : ''}>
      ${iconName ? iconBadge(iconName, tone, 'sm') : ''}${title}
    </h2>`;
}

export function skeletons(count = 3) {
  return html`${Array.from({ length: count }, () => html`<div class="skeleton"></div>`)}`;
}

export function pageHeader({ title, subtitle = '', back = null, actions = '' }) {
  return html`
    <header class="page-header">
      <div class="page-header__title">
        ${back ? html`<a href="${back.href}" class="back-link">${icon('back', 16)}${back.label}</a>` : ''}
        ${subtitle && !back ? html`<span class="muted text-sm">${subtitle}</span>` : ''}
        <h1>${title}</h1>
        ${subtitle && back ? html`<p class="muted text-sm">${subtitle}</p>` : ''}
      </div>
      ${actions ? html`<div class="row">${actions}</div>` : ''}
    </header>`;
}

export function brand() {
  return html`
    <div class="brand">
      <div class="brand__mark">${icon('card', 18, { stroke: '#fff' })}</div>
      <span>${APP_NAME}</span>
    </div>`;
}

export function checkButton({ pressed, label, action = 'toggle-cuota', id = '', readonly = false, extraClass = '' }) {
  return html`
    <button type="button" class="check ${readonly ? 'check--readonly' : ''} ${extraClass}"
      aria-pressed="${pressed ? 'true' : 'false'}" aria-label="${label}"
      ${readonly ? html`disabled` : html`data-action="${action}" data-id="${id}"`}>
      ${icon('check', 14, { stroke: '#fff', width: 3 })}
    </button>`;
}

export function passwordField({ name, label, autocomplete = 'new-password', hint = '' }) {
  return html`
    <label class="field">
      <span>${label}${hint ? html` <span class="field__hint">${hint}</span>` : ''}</span>
      <span class="input-group">
        <input class="input" name="${name}" type="password" required minlength="6" autocomplete="${autocomplete}">
        <button type="button" class="input-group__btn" data-toggle-password aria-label="Mostrar contraseña" aria-pressed="false">
          <span data-eye>${icon('eye', 18)}</span><span data-eye-off hidden>${icon('eyeOff', 18)}</span>
        </button>
      </span>
    </label>`;
}
