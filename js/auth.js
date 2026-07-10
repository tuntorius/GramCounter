// =====================================================================
// auth.js — Authentication via Supabase Auth (email/password).
// Accounts are created manually in the Supabase dashboard.
// On load, stored credentials (in LocalStorage) are used to sign in
// automatically.
// =====================================================================

import { client } from './db.js';
import { storage } from './config.js';

let _currentUser = null;

export function currentUser() { return _currentUser; }

/** Try a silent restore of the session, then fall back to stored creds. */
export async function tryAutoLogin() {
  const c = client();
  if (!c) return null;

  // 1. Existing persisted session?
  const { data: sess } = await c.auth.getSession();
  if (sess?.session?.user) {
    _currentUser = sess.session.user;
    return _currentUser;
  }

  // 2. Stored email/password (the spec asks for this)
  const { email, password } = storage.getCreds();
  if (email && password) {
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (!error && data.user) {
      _currentUser = data.user;
      return _currentUser;
    }
    // bad creds — clear them so we don't keep retrying
    storage.clearCreds();
  }
  return null;
}

export async function login(email, password, remember) {
  const c = client();
  if (!c) throw new Error('Supabase is not configured.');
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  _currentUser = data.user;
  storage.setLastEmail(email);
  if (remember) {
    storage.setCreds(email, password);
  } else {
    storage.clearCreds();
  }
  return _currentUser;
}

export async function logout() {
  const c = client();
  if (c) { try { await c.auth.signOut(); } catch (_) { /* ignore */ } }
  storage.clearCreds();
  _currentUser = null;
}

/**
 * Change the current user's password.
 * Supabase requires the user to be authenticated. Uses updateUser which
 * changes the password for the logged-in session.
 */
export async function changePassword(newPassword) {
  const c = client();
  if (!c) throw new Error('Supabase is not configured.');
  const { data, error } = await c.auth.updateUser({ password: newPassword });
  if (error) throw error;
  // Update stored creds so auto-login still works with the new password.
  const email = _currentUser?.email || storage.getCreds().email;
  if (email) storage.setCreds(email, newPassword);
  return data;
}
