// =====================================================================
// app.js — Entry point. Wires login → app flow and navigation.
// The Supabase project is hardcoded (see config.js); there is no setup
// screen and no settings page.
// =====================================================================

import { storage } from './config.js';
import { initClient, db } from './db.js';
import { tryAutoLogin, login, logout, currentUser, changePassword } from './auth.js';
import { toast, navigate, t, modal, h } from './ui.js';
import {
  loadInventory, renderInventoryView, renderRetiredView, openItemForm,
} from './inventory.js';
import { renderTripsView, openTripForm } from './trips.js';
import { loadShareView } from './share.js';
import { initLocale, applyTranslations, setLocale, getLocale, onLocaleChange, LOCALE_NAMES, getSupportedLocales } from './i18n.js';

// ---------------- Screen switcher ----------------
function showScreen(name) {
  for (const s of ['login-screen', 'app-screen']) {
    document.getElementById(s).hidden = true;
  }
  document.getElementById(name).hidden = false;
}

function setFooter(msg) {
  const el = document.getElementById('footer-status');
  if (el) el.textContent = msg;
}

// ---------------- Boot ----------------
async function boot() {
  initLocale();
  applyTranslations();
  wireStaticEvents();
  wireLocaleSwitcher();

  // Re-render current view when the locale changes so dynamic strings update.
  onLocaleChange(() => {
    applyTranslations();
    // Re-render whatever view is currently visible.
    if (!document.getElementById('app-screen').hidden) {
      const active = document.querySelector('.nav-btn.active');
      if (active) goView(active.dataset.view, true);
    }
  });

  // Public share route: ?trip=<uuid> — no login required.
  const params = new URLSearchParams(location.search);
  const shareTripId = params.get('trip');
  if (shareTripId) {
    await loadShareView(shareTripId);
    return;
  }

  initClient();
  setFooter(t('auth.signingIn'));
  const user = await tryAutoLogin();
  if (user) {
    await enterApp();
  } else {
    // pre-fill last email
    document.getElementById('login-email').value = storage.getLastEmail();
    showScreen('login-screen');
    setFooter(t('common.ready'));
  }
}

async function enterApp() {
  const user = currentUser();
  document.getElementById('user-email').textContent = user?.email || '';
  document.getElementById('settings-email').textContent = user?.email || '';
  showScreen('app-screen');
  setFooter(t('common.loading'));
  try {
    await loadInventory();
    renderInventoryView();
    setFooter(t('common.connected'));
  } catch (e) {
    toast(e.message, 'err');
    setFooter(t('common.errorLoadingData'));
  }
  navigate('inventory');
}

// ---------------- Locale switcher ----------------
function wireLocaleSwitcher() {
  const btn = document.getElementById('locale-btn');
  if (!btn) return;
  btn.textContent = LOCALE_NAMES[getLocale()] || getLocale();
  btn.addEventListener('click', () => {
    // cycle through supported locales
    const supported = getSupportedLocales();
    const cur = getLocale();
    const idx = supported.indexOf(cur);
    const next = supported[(idx + 1) % supported.length];
    setLocale(next);
  });
}

// ---------------- Static event wiring ----------------
function wireStaticEvents() {
  // ---- Login form ----
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const remember = document.getElementById('login-remember').checked;
    setFooter(t('auth.signingIn'));
    try {
      await login(email, password, remember);
      await enterApp();
      toast(t('auth.welcome'), 'ok');
    } catch (err) {
      toast(err.message || t('auth.loginFailed'), 'err');
      setFooter(t('common.ready'));
    }
  });

  // ---- App: nav ----
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => goView(btn.dataset.view));
  });

  // ---- App: logout ----
  document.getElementById('logout-btn').addEventListener('click', async () => {
    await logout();
    document.getElementById('user-email').textContent = '';
    document.getElementById('login-email').value = storage.getLastEmail();
    document.getElementById('login-password').value = '';
    showScreen('login-screen');
    setFooter(t('auth.signedOut'));
  });

  // ---- Inventory: add item + category ----
  document.getElementById('add-item-btn').addEventListener('click', () => openItemForm({ onSaved: renderInventoryView }));
  const catForm = document.getElementById('cat-add-form');
  catForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('cat-add-input');
    const name = input.value.trim();
    if (!name) return;
    try {
      await db.createCategory(name);
      input.value = '';
      await loadInventory();
      renderInventoryView();
      toast(t('inv.catAdded'), 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  // ---- Trips: new trip ----
  document.getElementById('add-trip-btn').addEventListener('click', () => openTripForm());

  // ---- Settings: change password ----
  document.getElementById('change-password-btn').addEventListener('click', openChangePasswordForm);
}

// ---------------- Change password modal ----------------
function openChangePasswordForm() {
  const form = h('form', { id: 'change-pw-form', autocomplete: 'on' });
  const fieldStyle = { marginBottom: '14px' };
  // Two "current password" fields + one "new password" field, tagged so
  // browser password managers detect this as a password change flow.
  form.append(
    h('label', { class: 'field', style: fieldStyle }, [
      h('span', {}, t('settings.currentPassword')),
      h('input', { type: 'password', name: 'current_password', autocomplete: 'current-password', required: true, style: { width: '100%' } }),
    ]),
    h('label', { class: 'field', style: fieldStyle }, [
      h('span', {}, t('settings.confirmCurrent')),
      h('input', { type: 'password', name: 'current_password_confirm', autocomplete: 'current-password', required: true, style: { width: '100%' } }),
    ]),
    h('label', { class: 'field', style: fieldStyle }, [
      h('span', {}, t('settings.newPassword')),
      h('input', { type: 'password', name: 'new_password', autocomplete: 'new-password', required: true, minlength: 6, style: { width: '100%' } }),
    ]),
    h('p', { class: 'muted small' }, t('settings.passwordHint')),
  );

  let m;
  const submit = async ({ close }) => {
    const fd = new FormData(form);
    const curr1 = fd.get('current_password');
    const curr2 = fd.get('current_password_confirm');
    const newPw = fd.get('new_password');
    if (curr1 !== curr2) { toast(t('settings.passwordsDontMatch'), 'warn'); return; }
    if (newPw.length < 6) { toast(t('settings.passwordTooShort'), 'warn'); return; }
    if (newPw === curr1) { toast(t('settings.passwordSameAsOld'), 'warn'); return; }
    try {
      await changePassword(newPw);
      close();
      toast(t('settings.passwordChanged'), 'ok');
    } catch (e) { toast(e.message, 'err'); }
  };
  m = modal({
    title: t('settings.changePassword'),
    body: form,
    footer: [
      { label: t('common.cancel'), variant: 'ghost', onClick: ({ close }) => close() },
      { label: t('settings.changePassword'), variant: 'primary', onClick: submit },
    ],
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); submit({ close: m.close }); });
  setTimeout(() => form.querySelector('input[name=current_password]')?.focus(), 50);
}

// ---------------- View router ----------------
async function goView(view, isLocaleRefresh = false) {
  if (view === 'inventory') {
    navigate('inventory');
    try { await loadInventory(); renderInventoryView(); } catch (e) { toast(e.message, 'err'); }
  } else if (view === 'trips') {
    navigate('trips');
    await renderTripsView();
  } else if (view === 'retired') {
    navigate('retired');
    try { await loadInventory(); await renderRetiredView(); } catch (e) { toast(e.message, 'err'); }
  } else if (view === 'settings') {
    navigate('settings');
    document.getElementById('settings-email').textContent = currentUser()?.email || '';
  }
}

// ---------------- Go ----------------
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

// Register the service worker for PWA/offline support.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
  });
}
