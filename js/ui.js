// =====================================================================
// ui.js — UI helpers: DOM, toasts, modals, navigation, formatting, icons.
// =====================================================================

import { ITEM_COLORS } from './config.js';
import { t } from './i18n.js';
export { t };

// ---------------- DOM helpers ----------------
/** Hyperscript: h('div', {class:'x', onclick:fn}, [children]) or h('div', {}, 'text') */
export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list') { try { el[k] = v; } catch (_) { el.setAttribute(k, v); } }
    else el.setAttribute(k, v);
  }
  appendKids(el, children);
  return el;
}
function appendKids(el, kids) {
  if (kids == null) return;
  if (!Array.isArray(kids)) kids = [kids];
  for (const k of kids) {
    if (k == null || k === false) continue;
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
}
export function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }

// ---------------- Icons (inline SVG strings) ----------------
const I = {
  plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  archive: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8"/><path d="M10 12h4"/></svg>',
  restore: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
  trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V6"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  drag: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>',
  minus: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  worn: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3c0 1.7 1.3 3 3 3s3-1.3 3-3"/><path d="M3 7l3-3 2 1.5C8.5 6.5 10 7 12 7s3.5-.5 4-1.5L18 4l3 3-3 2.5v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-9L3 7Z"/></svg>',
  pack: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
  share: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2"/></svg>',
};
export const icon = (name) => I[name] || '';

// ---------------- Toasts ----------------
export function toast(message, type = 'info', ms = 3200) {
  const root = document.getElementById('toast-root');
  const t = h('div', { class: `toast ${type === 'info' ? '' : type}` }, message);
  root.append(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .2s'; setTimeout(() => t.remove(), 220); }, ms);
}

// ---------------- Modals ----------------
/**
 * ui.modal({ title, body, footer:[{label,variant,onClick,type}], onClose })
 *  body: DOM node or string-HTML. footer buttons: variant primary|secondary|danger|ghost
 * Returns { close, root }.
 */
export function modal({ title, body, footer = [], onClose }) {
  const root = document.getElementById('modal-root');
  let backdrop;
  const close = () => {
    backdrop?.remove();
    onClose?.();
  };
  const head = h('div', { class: 'modal-head' }, [
    h('h3', {}, title),
    h('button', { class: 'modal-close', onclick: close, 'aria-label': 'Close', html: icon('close') }),
  ]);
  const bodyWrap = h('div', { class: 'modal-body' });
  if (typeof body === 'string') bodyWrap.innerHTML = body;
  else if (body) bodyWrap.append(body);

  const footWrap = h('div', { class: 'modal-foot' });
  for (const b of footer) {
    const btn = h('button', {
      class: `btn ${b.variant ? 'btn-' + b.variant : ''} ${b.sm ? 'btn-sm' : ''}`,
      type: b.type || 'button',
      onclick: () => b.onClick?.({ close }),
    }, b.label);
    footWrap.append(btn);
  }

  const modalEl = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' }, [head, bodyWrap, footWrap]);
  backdrop = h('div', { class: 'modal-backdrop', onclick: (e) => { if (e.target === backdrop) close(); } }, [modalEl]);
  root.append(backdrop);

  // Esc to close
  const onKey = (e) => { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); } };
  document.addEventListener('keydown', onKey);

  return { close, root: modalEl, backdrop };
}

/** Promise-based confirm dialog. */
export function confirm(message, { title = null, danger = false, okLabel = null } = {}) {
  title = title || t('common.areYouSure');
  okLabel = okLabel || t('common.confirm');
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (settled) return; settled = true; resolve(val); };
    modal({
      title,
      body: h('p', { style: { color: 'var(--ink-2)', lineHeight: '1.55' } }, message),
      footer: [
        { label: 'Cancel', variant: 'ghost', onClick: ({ close }) => { done(false); close(); } },
        { label: okLabel, variant: danger ? 'danger' : 'primary', onClick: ({ close }) => { done(true); close(); } },
      ],
      onClose: () => done(false),
    });
  });
}

// helper to set innerHTML from a string (for icon usage)
export function html(s) { return { __html: s }; }
// used with h() via the 'html' attr; but for direct append use setHTML
export function setHTML(el, s) { el.innerHTML = s; return el; }

// ---------------- Navigation ----------------
const VIEWS = ['inventory', 'trips', 'trip-editor', 'retired', 'settings'];
let _currentView = null;
export function navigate(view) {
  const isSameView = view === _currentView;
  _currentView = view;
  for (const v of VIEWS) {
    const el = document.getElementById('view-' + v);
    if (el) el.hidden = (v !== view);
  }
  // nav active state: trip-editor highlights Trips
  const navTarget = view === 'trip-editor' ? 'trips' : view;
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === navTarget);
  });
  // Only scroll to top when actually switching views, not on re-renders.
  if (!isSameView) {
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
}

// ---------------- Formatting ----------------
// All weights are displayed in kilograms (the DB stores grams; this is a
// view-only conversion). Small values show 3 decimals so sub-10g items
// like a toothpick still read meaningfully. The unit ("kg"/"кг") is localized.
export function fmtGrams(g) {
  g = Number(g) || 0;
  const kg = g / 1000;
  const unit = t('unit.kg');
  if (kg >= 1) return `${kg.toFixed(2)} ${unit}`;
  if (kg >= 0.01) return `${kg.toFixed(3)} ${unit}`;
  return `${kg.toFixed(3)} ${unit}`;
}
export function fmtGramsShort(g) {
  return fmtGrams(g);
}
export function fmtDateRange(start, end) {
  const f = (d) => {
    if (!d) return '';
    const dt = new Date(d + 'T00:00:00');
    return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };
  if (!start && !end) return t('date.noDates');
  if (start && end) return t('date.range', f(start), f(end));
  return f(start || end);
}

// ---------------- Item color helpers ----------------
export function tintClass(color) {
  return color && color !== 'none' ? `tint-${color}` : '';
}
export function colorSwatches(selected) {
  const wrap = h('div', { class: 'color-picker' });
  const none = h('button', {
    type: 'button', class: 'color-swatch none' + (selected === 'none' ? ' selected' : ''),
    dataset: { color: 'none' }, title: 'No color',
  }, '—');
  wrap.append(none);
  for (const c of ITEM_COLORS) {
    wrap.append(h('button', {
      type: 'button', class: 'color-swatch' + (selected === c.key ? ' selected' : ''),
      style: { background: c.css }, dataset: { color: c.key }, title: c.label,
    }));
  }
  return wrap;
}
