// =====================================================================
// db.js — Supabase client + data access layer.
// Uses the global `supabase` UMD build loaded via <script> tag.
// =====================================================================

import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

let _client = null;

/** Build the Supabase client from the hardcoded project config. */
export function initClient() {
  if (!SUPABASE_URL || !SUPABASE_KEY) { _client = null; return null; }
  _client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return _client;
}

export function client() {
  if (!_client) initClient();
  return _client;
}

// Small helper — Supabase returns { data, error }; throw on error.
async function ok(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

// ----------------- Categories -----------------
export const db = {
  async getCategories() {
    const data = await ok(client().from('categories').select('*').order('sort_order').order('name'));
    return data;
  },
  async createCategory(name) {
    // new categories go last
    const existing = await ok(client().from('categories').select('id'));
    const sortOrder = existing.length;
    const data = await ok(client().from('categories').insert({
      name: name.trim(), sort_order: sortOrder,
    }).select().single());
    return data;
  },
  async renameCategory(id, name) {
    const data = await ok(client().from('categories').update({ name: name.trim() }).eq('id', id).select().single());
    return data;
  },
  async deleteCategory(id) {
    // items.category_id has ON DELETE SET NULL → they become Uncategorized
    await ok(client().from('categories').delete().eq('id', id));
  },

  // ----------------- Items -----------------
  async getItems({ includeRetired = false } = {}) {
    let q = client().from('items').select('*').order('sort_order', { ascending: true }).order('created_at', { ascending: false });
    if (!includeRetired) q = q.eq('retired', false);
    return ok(q);
  },
  async getItem(id) {
    return ok(client().from('items').select('*').eq('id', id).single());
  },
  async createItem(payload) {
    // new items go last (highest sort_order)
    const existing = await ok(client().from('items').select('sort_order'));
    const sortOrder = existing.length ? Math.max(...existing.map(r => r.sort_order || 0)) + 1 : 0;
    const data = await ok(client().from('items').insert({
      name: payload.name.trim(),
      description: (payload.description || '').trim() || null,
      weight_g: Number(payload.weight_g) || 0,
      category_id: payload.category_id || null,
      color: payload.color || 'none',
      consumable: !!payload.consumable,
      retired: false,
      sort_order: sortOrder,
    }).select().single());
    return data;
  },
  async updateItem(id, fields) {
    const clean = { ...fields };
    if ('name' in clean) clean.name = clean.name.trim();
    if ('description' in clean) clean.description = (clean.description || '').trim() || null;
    if ('weight_g' in clean) clean.weight_g = Number(clean.weight_g) || 0;
    if ('category_id' in clean) clean.category_id = clean.category_id || null;
    const data = await ok(client().from('items').update(clean).eq('id', id).select().single());
    return data;
  },
  async setRetired(id, retired) {
    return ok(client().from('items').update({ retired }).eq('id', id).select().single());
  },
  async deleteItem(id) {
    await ok(client().from('items').delete().eq('id', id));
  },
  /** Persist a new ordering for items (by their item id). */
  async reorderItems(updates) {
    // updates: [{ id, sort_order }]
    const results = await Promise.all(
      updates.map(u => client().from('items').update({ sort_order: u.sort_order }).eq('id', u.id))
    );
    const err = results.find(r => r.error);
    if (err) throw err.error;
  },

  // ----------------- Trips -----------------
  async getTrips() {
    return ok(client().from('trips').select('*').order('created_at', { ascending: false }));
  },
  async createTrip({ name, start_date, end_date }) {
    return ok(client().from('trips').insert({
      name: name.trim(),
      start_date: start_date || null,
      end_date: end_date || null,
    }).select().single());
  },
  async updateTrip(id, fields) {
    const clean = { ...fields };
    if ('name' in clean) clean.name = clean.name.trim();
    if ('start_date' in clean) clean.start_date = clean.start_date || null;
    if ('end_date' in clean) clean.end_date = clean.end_date || null;
    return ok(client().from('trips').update(clean).eq('id', id).select().single());
  },
  async deleteTrip(id) {
    // trip_items cascade-delete
    await ok(client().from('trips').delete().eq('id', id));
  },
  async setTripShared(id, shared) {
    return ok(client().from('trips').update({ shared }).eq('id', id).select().single());
  },
  /** Public share RPC — no auth required. Returns { trip, items } or null. */
  async getSharedTrip(tripId) {
    const { data, error } = await client().rpc('get_shared_trip', { p_trip_id: tripId });
    if (error) throw error;
    return data;
  },

  // ----------------- Trip items -----------------
  async getTripItems(tripId) {
    // join the underlying inventory item
    return ok(client().from('trip_items')
      .select('*, item:items(*)')
      .eq('trip_id', tripId)
      .order('sort_order'));
  },
  async addTripItem(tripId, itemId) {
    // default sort_order = current max + 1
    const existing = await ok(client().from('trip_items').select('sort_order').eq('trip_id', tripId));
    const sortOrder = existing.length ? Math.max(...existing.map(r => r.sort_order)) + 1 : 0;
    return ok(client().from('trip_items').insert({
      trip_id: tripId, item_id: itemId, sort_order: sortOrder,
    }).select().single());
  },
  async updateTripItem(id, fields) {
    return ok(client().from('trip_items').update(fields).eq('id', id).select().single());
  },
  async removeTripItem(id) {
    await ok(client().from('trip_items').delete().eq('id', id));
  },
  /** Copy all trip_items from one trip to another (preserving quantity, worn, packed, sort_order). */
  async copyTripItems(fromTripId, toTripId) {
    const source = await ok(client().from('trip_items')
      .select('item_id, quantity, worn, packed, sort_order')
      .eq('trip_id', fromTripId)
      .order('sort_order'));
    if (!source.length) return;
    const rows = source.map(r => ({
      trip_id: toTripId,
      item_id: r.item_id,
      quantity: r.quantity,
      worn: r.worn,
      packed: r.packed,
      sort_order: r.sort_order,
    }));
    await ok(client().from('trip_items').insert(rows));
  },
  /** Persist a new ordering for trip items (by their trip_item id). */
  async reorderTripItems(tripId, orderedIds) {
    // update each row's sort_order to its index
    const updates = orderedIds.map((id, idx) =>
      client().from('trip_items').update({ sort_order: idx }).eq('id', id)
    );
    const results = await Promise.all(updates);
    const err = results.find(r => r.error);
    if (err) throw err.error;
  },
};
