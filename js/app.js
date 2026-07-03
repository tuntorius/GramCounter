// =====================================================================
// app.js — Entry point. Wires login → app flow and navigation.
// The Supabase project is hardcoded (see config.js); there is no setup
// screen and no settings page.
// =====================================================================

import { storage } from './config.js';
import { initClient, db } from './db.js';
import { tryAutoLogin, login, logout, currentUser } from './auth.js';
import { toast, navigate } from './ui.js';
import {
  loadInventory, renderInventoryView, renderRetiredView, openItemForm,
} from './inventory.js';
import { renderTripsView, openTripForm } from './trips.js';
import { loadShareView } from './share.js';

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
  wireStaticEvents();

  // Public share route: ?trip=<uuid> — no login required.
  const params = new URLSearchParams(location.search);
  const shareTripId = params.get('trip');
  if (shareTripId) {
    await loadShareView(shareTripId);
    return;
  }

  initClient();
  setFooter('Signing in…');
  const user = await tryAutoLogin();
  if (user) {
    await enterApp();
  } else {
    // pre-fill last email
    document.getElementById('login-email').value = storage.getLastEmail();
    showScreen('login-screen');
    setFooter('Ready');
  }
}

async function enterApp() {
  const user = currentUser();
  document.getElementById('user-email').textContent = user?.email || '';
  showScreen('app-screen');
  setFooter('Loading inventory…');
  try {
    await loadInventory();
    renderInventoryView();
    setFooter('Connected');
  } catch (e) {
    toast(e.message, 'err');
    setFooter('Error loading data');
  }
  navigate('inventory');
}

// ---------------- Static event wiring ----------------
function wireStaticEvents() {
  // ---- Login form ----
  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const remember = document.getElementById('login-remember').checked;
    setFooter('Signing in…');
    try {
      await login(email, password, remember);
      await enterApp();
      toast('Welcome back!', 'ok');
    } catch (err) {
      toast(err.message || 'Login failed', 'err');
      setFooter('Ready');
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
    setFooter('Signed out');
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
      toast('Category added', 'ok');
    } catch (err) { toast(err.message, 'err'); }
  });

  // ---- Trips: new trip ----
  document.getElementById('add-trip-btn').addEventListener('click', () => openTripForm());
}

// ---------------- View router ----------------
async function goView(view) {
  if (view === 'inventory') {
    navigate('inventory');
    try { await loadInventory(); renderInventoryView(); } catch (e) { toast(e.message, 'err'); }
  } else if (view === 'trips') {
    navigate('trips');
    await renderTripsView();
  } else if (view === 'retired') {
    navigate('retired');
    try { await loadInventory(); await renderRetiredView(); } catch (e) { toast(e.message, 'err'); }
  }
}

// ---------------- Go ----------------
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
