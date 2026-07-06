// =====================================================================
// config.js — Hardcoded Supabase project config + LocalStorage
// credentials. The user's email/password are stored in LocalStorage so
// login is automatic next time. (Password stored in plaintext as
// specified by the app requirements.)
// =====================================================================

// Supabase project (hardcoded — no setup screen needed).
export const SUPABASE_URL = 'https://obajahyypzgykapeudfu.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_4sycSRq1ydtaGxNwpvGRDQ_A9TNqrbo';

const PREFIX = 'gramcounter_';

export const storage = {
  // Credentials for automatic login
  getCreds() {
    return {
      email: localStorage.getItem(PREFIX + 'email') || '',
      password: localStorage.getItem(PREFIX + 'password') || '',
    };
  },
  setCreds(email, password) {
    localStorage.setItem(PREFIX + 'email', email);
    localStorage.setItem(PREFIX + 'password', password);
  },
  clearCreds() {
    localStorage.removeItem(PREFIX + 'email');
    localStorage.removeItem(PREFIX + 'password');
  },

  // Last-used email (pre-fill the login form)
  getLastEmail() { return localStorage.getItem(PREFIX + 'last_email') || ''; },
  setLastEmail(email) { localStorage.setItem(PREFIX + 'last_email', email); },

  // Locale for the UI (e.g. 'en', 'bg')
  getLocale() { return localStorage.getItem(PREFIX + 'locale') || ''; },
  setLocale(loc) { localStorage.setItem(PREFIX + 'locale', loc); },
};

// The 8 predetermined row colors. Keys map to CSS tint-* classes.
export const ITEM_COLORS = [
  { key: 'red',    label: 'Red',    css: '#fde2e2' },
  { key: 'orange', label: 'Orange', css: '#fde4c4' },
  { key: 'amber',  label: 'Amber',  css: '#fdf2c6' },
  { key: 'lime',   label: 'Lime',   css: '#e7f3b8' },
  { key: 'green',  label: 'Green',  css: '#c9f0d4' },
  { key: 'teal',   label: 'Teal',   css: '#bdeee8' },
  { key: 'cyan',   label: 'Cyan',   css: '#c8eef5' },
  { key: 'pink',   label: 'Pink',   css: '#fbd0e9' },
];

// Distinct, slightly stronger colors for the donut chart slices.
export const CHART_COLORS = [
  '#2f6b4f', '#b7791f', '#2d6a7f', '#8a4f2f',
  '#6b4f8a', '#4f7a8a', '#8a6b4f', '#4f8a6b',
  '#8a4f6b', '#5a8a4f',
];
