// =====================================================================
// trips.js — Trips list, trip editor (inventory ⇄ packing list),
// drag & drop reordering, and per-item trip controls.
// =====================================================================

import { db } from './db.js';
import {
  h, clear, toast, modal, confirm, navigate,
  fmtGrams, fmtDateRange, tintClass, icon, t,
} from './ui.js';
import { draggable, dropzone, getDrag, rowUnderPointer, clearIndicators } from './dragdrop.js';
import {
  state as invState, loadInventory, renderTripInventoryPanel, openItemForm,
} from './inventory.js';
import { renderStats } from './stats.js';

const tripState = { trip: null, tripItems: [] };
let dropWired = false;

// ---------------- Trips list view ----------------
export async function renderTripsView() {
  const list = document.getElementById('trips-list');
  clear(list);
  let trips = [];
  try { trips = await db.getTrips(); } catch (e) { toast(e.message, 'err'); return; }

  if (!trips.length) {
    list.append(h('div', { class: 'empty-state' }, [
      h('h3', {}, t('trips.empty.title')),
      h('p', { class: 'muted' }, t('trips.empty.sub')),
    ]));
    return;
  }

  // Build all trip cards (with item stats) in parallel.
  const cards = await Promise.all(trips.map(buildTripCard));

  // Group trips: future, in progress, past, no dates.
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const groups = { future: [], inProgress: [], past: [], noDates: [] };
  trips.forEach((trip, i) => {
    const card = cards[i];
    if (!trip.start_date && !trip.end_date) { groups.noDates.push(card); return; }
    const start = trip.start_date ? new Date(trip.start_date + 'T00:00:00') : null;
    const end = trip.end_date ? new Date(trip.end_date + 'T00:00:00') : null;
    if (start && end) {
      // end is inclusive — a trip "ends" at the end of that day
      const endInclusive = new Date(end); endInclusive.setDate(endInclusive.getDate() + 1);
      if (today < start) groups.future.push(card);
      else if (today >= endInclusive) groups.past.push(card);
      else groups.inProgress.push(card);
    } else if (start) {
      if (today < start) groups.future.push(card);
      else groups.inProgress.push(card);
    } else if (end) {
      const endInclusive = new Date(end); endInclusive.setDate(endInclusive.getDate() + 1);
      if (today >= endInclusive) groups.past.push(card);
      else groups.inProgress.push(card);
    }
  });

  // Render groups in order: future, in progress, past, no dates.
  const groupOrder = [
    { key: 'future', label: 'trips.future' },
    { key: 'inProgress', label: 'trips.inProgress' },
    { key: 'past', label: 'trips.past' },
    { key: 'noDates', label: 'trips.noDates' },
  ];
  for (const g of groupOrder) {
    if (!groups[g.key].length) continue;
    list.append(h('h3', { class: 'trip-group-heading' }, t(g.label)));
    const grid = h('div', { class: 'trips-list' }, groups[g.key]);
    list.append(grid);
  }
}

/** Build a single trip card with item stats. */
async function buildTripCard(trip) {
  let items = [];
  try { items = await db.getTripItems(trip.id); } catch (_) {}
  const total = items.reduce((s, ti) => s + (ti.quantity || 0) * (Number(ti.item?.weight_g) || 0), 0);
  const base = items.reduce((s, ti) => {
    const w = (ti.quantity || 0) * (Number(ti.item?.weight_g) || 0);
    return (ti.item?.consumable || ti.worn) ? s : s + w;
  }, 0);
  const shareBtn = h('button', {
    class: 'btn btn-ghost btn-sm trip-card-share',
    title: t('trips.share'), html: icon('share'),
    onclick: (e) => { e.stopPropagation(); openShareModal(trip); },
  });
  if (trip.shared) shareBtn.classList.add('active');
  const dupBtn = h('button', {
    class: 'btn btn-ghost btn-sm trip-card-duplicate',
    title: t('trips.duplicate'), html: icon('copy'),
    onclick: (e) => { e.stopPropagation(); openTripForm({ trip, duplicate: true }); },
  });
  return h('div', { class: 'trip-card', onclick: () => openTripEditor(trip.id) }, [
    h('div', { class: 'trip-card-top' }, [
      h('div', { class: 'trip-card-name' }, trip.name),
      h('div', { class: 'trip-card-actions' }, [dupBtn, shareBtn]),
    ]),
    h('div', { class: 'trip-card-dates' }, fmtDateRange(trip.start_date, trip.end_date)),
    h('div', { class: 'trip-card-stats' }, [
      h('span', { class: 'stat' }, [h('b', {}, t('trips.items', items.length))]),
      h('span', { class: 'stat' }, [h('b', {}, t('trips.total', fmtGrams(total)))]),
      h('span', { class: 'stat' }, [h('b', {}, t('trips.base', fmtGrams(base)))]),
    ]),
  ]);
}

// ---------------- Trip create / edit modal ----------------
export function openTripForm({ trip = null, duplicate = false } = {}) {
  const isEdit = !!trip && !duplicate;
  const isDuplicate = !!trip && duplicate;
  // When duplicating, pre-fill the name with a copy suffix and the source dates.
  const nameDefault = isDuplicate ? `${trip.name} ${t('common.copySuffix')}` : (trip?.name || '');
  const form = h('form', { autocomplete: 'off' });
  form.append(
    field(t('tripform.name'), h('input', { type: 'text', name: 'name', required: true, value: nameDefault, placeholder: t('tripform.namePh'), maxlength: 80 })),
    h('div', { class: 'modal-row' }, [
      field(t('tripform.start'), h('input', { type: 'date', name: 'start_date', value: trip?.start_date || '' })),
      field(t('tripform.end'), h('input', { type: 'date', name: 'end_date', value: trip?.end_date || '' })),
    ]),
  );
  let m;
  const submit = async ({ close }) => {
    const fd = new FormData(form);
    const name = (fd.get('name') || '').toString().trim();
    if (!name) { toast(t('tripform.nameRequired'), 'warn'); return; }
    const payload = {
      name,
      start_date: (fd.get('start_date') || '').toString() || null,
      end_date: (fd.get('end_date') || '').toString() || null,
    };
    try {
      const saved = isEdit
        ? await db.updateTrip(trip.id, payload)
        : await db.createTrip(payload);
      // When duplicating, copy all trip_items from the source trip.
      if (isDuplicate) {
        await db.copyTripItems(trip.id, saved.id);
      }
      close();
      toast(isEdit ? t('trips.updated') : (isDuplicate ? t('trips.duplicated') : t('trips.created')), 'ok');
      if (isEdit && tripState.trip?.id === trip.id) {
        tripState.trip = saved;
        renderTripHeader();
      }
      await renderTripsView();
      // If we just duplicated, open the new trip's editor.
      if (isDuplicate) {
        openTripEditor(saved.id);
      }
    } catch (e) { toast(e.message, 'err'); }
  };
  m = modal({
    title: isEdit ? t('tripform.edit') : (isDuplicate ? t('tripform.duplicate') : t('tripform.new')),
    body: form,
    footer: [
      { label: t('common.cancel'), variant: 'ghost', onClick: ({ close }) => close() },
      { label: isEdit ? t('common.save') : t('tripform.create'), variant: 'primary', onClick: submit },
    ],
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); submit({ close: m.close }); });
  setTimeout(() => { const inp = form.querySelector('input[name=name]'); inp?.focus(); inp?.select(); }, 50);
}

// ---------------- Trip editor ----------------
export async function openTripEditor(tripId) {
  navigate('trip-editor');
  // header buttons
  document.getElementById('trip-back').onclick = () => { navigate('trips'); renderTripsView(); };
  document.getElementById('trip-edit-btn').onclick = () => openTripForm({ trip: tripState.trip });
  document.getElementById('trip-duplicate-btn').onclick = () => openTripForm({ trip: tripState.trip, duplicate: true });
  document.getElementById('trip-delete-btn').onclick = () => deleteTrip(tripState.trip);
  document.getElementById('trip-share-btn').onclick = () => openShareModal(tripState.trip);
  document.getElementById('trip-add-item-btn').onclick = () => openItemForm({ onSaved: refreshInventoryPanel });

  // load data
  try {
    await loadInventory();
    const trip = await db.getTrips().then(ts => ts.find(t => t.id === tripId));
    tripState.trip = trip;
    tripState.tripItems = await db.getTripItems(tripId);
  } catch (e) { toast(e.message, 'err'); return; }

  renderTripHeader();
  refreshInventoryPanel();
  renderTripItems();
  wireDropZone();
}

function renderTripHeader() {
  const trip = tripState.trip;
  document.getElementById('trip-editor-name').textContent = trip.name;
  document.getElementById('trip-editor-dates').textContent = fmtDateRange(trip.start_date, trip.end_date);
}

function refreshInventoryPanel() {
  const inTrip = new Set(tripState.tripItems.map(ti => ti.item_id));
  renderTripInventoryPanel(document.getElementById('trip-inventory-list'), inTrip, (item) => addToTrip(item.id));
}

async function reloadTripItems() {
  try { tripState.tripItems = await db.getTripItems(tripState.trip.id); }
  catch (e) { toast(e.message, 'err'); return; }
  renderTripItems();
}

// ---------------- Trip items rendering ----------------
function tripItemCatKey(ti) { return ti.item?.category_id || 'uncat'; }

function orderedGroups() {
  const groups = new Map();
  for (const ti of tripState.tripItems) {
    const k = tripItemCatKey(ti);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(ti);
  }
  // sort each group by sort_order
  for (const arr of groups.values()) arr.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
  // order keys: categories in order, then uncat
  const orderedKeys = [];
  for (const c of invState.categories) if (groups.has(c.id)) orderedKeys.push(c.id);
  if (groups.has('uncat')) orderedKeys.push('uncat');
  return orderedKeys.map(k => ({ key: k, items: groups.get(k) }));
}

export function renderTripItems() {
  const list = document.getElementById('trip-items-list');
  clear(list);
  const groups = orderedGroups();
  if (!groups.length) {
    // empty placeholder handled by CSS ::before
    document.getElementById('trip-items-count').textContent = '';
    renderStats(tripState.tripItems, invState.categories);
    return;
  }
  for (const g of groups) {
    const cat = invState.categories.find(c => c.id === g.key);
    const name = cat ? cat.name : 'Uncategorized';
    const totalWeight = g.items.reduce((s, ti) => s + (ti.quantity || 0) * (Number(ti.item?.weight_g) || 0), 0);
    const totalQty = g.items.reduce((s, ti) => s + (ti.quantity || 0), 0);
    list.append(h('div', { class: 'cat-group', dataset: { catKey: g.key } }, [
      h('div', { class: 'cat-group-head' }, [
        h('h4', {}, name),
        h('span', { class: 'cat-meta' }, `${totalQty} · ${fmtGrams(totalWeight)}`),
      ]),
      h('div', { class: 'cat-group-body' }, g.items.map(buildTripItemRow)),
    ]));
  }
  document.getElementById('trip-items-count').textContent =
    t('te.itemCount', tripState.tripItems.length);
  renderStats(tripState.tripItems, invState.categories);
}

function buildTripItemRow(ti) {
  const item = ti.item;
  const row = h('div', {
    class: 'trip-item-row ' + tintClass(item.color),
    dataset: { tripItemId: ti.id, itemId: item.id, categoryId: tripItemCatKey(ti) },
  });
  const handle = h('div', { class: 'drag-handle', html: icon('drag'), title: t('ti.dragReorder') });

  // Name + description (left aligned). Description sits right after the name.
  const nameWrap = h('div', { class: 'ti-name' }, [h('span', { class: 'ti-label' }, item.name)]);
  if (item.description) nameWrap.append(h('span', { class: 'ti-desc' }, item.description));

  // Consumable marker (🍴) — always rendered to keep grid alignment.
  const consumable = h('span', { class: 'consumable-mark', title: item.consumable ? t('item.consumable') : '' }, item.consumable ? '🍴' : '');

  // Quantity as a numeric input (0 allowed).
  // We update in-place (weight text + stats + DB) without a full re-render
  // so the field keeps focus while the user presses arrow-up/down repeatedly.
  const qtyInput = h('input', {
    type: 'number', class: 'ti-qty', min: 0, max: 999, step: 1,
    value: String(ti.quantity ?? 1), title: t('ti.quantity'), inputmode: 'numeric',
  });
  const weight = h('span', { class: 'ti-weight' }, fmtGrams((ti.quantity || 0) * (Number(item.weight_g) || 0)));

  const applyQty = (q) => {
    q = Math.max(0, Math.min(999, q | 0));
    ti.quantity = q;
    weight.textContent = fmtGrams(q * (Number(item.weight_g) || 0));
    // update the category header totals + stats card without rebuilding rows
    refreshCategoryHeader(tripItemCatKey(ti));
    renderStats(tripState.tripItems, invState.categories);
    document.getElementById('trip-items-count').textContent =
      t('te.itemCount', tripState.tripItems.length);
    db.updateTripItem(ti.id, { quantity: q }).catch(e => { toast(e.message, 'err'); reloadTripItems(); });
  };
  // Arrow keys / typing: update live without re-rendering (keeps focus).
  qtyInput.addEventListener('input', () => {
    let q = parseInt(qtyInput.value, 10);
    if (isNaN(q)) return; // let the user clear the field while typing
    applyQty(q);
  });
  // On blur, normalize (e.g. empty → previous) and persist; safe to re-render.
  qtyInput.addEventListener('blur', () => {
    let q = parseInt(qtyInput.value, 10);
    if (isNaN(q)) q = ti.quantity ?? 1;
    qtyInput.value = String(q);
    applyQty(q);
  });

  const wornBtn = toggleBtn(!!ti.worn, { worn: true, icon: 'worn', title: t('ti.worn'), onclick: () => toggleFlag(ti, 'worn') });
  const packedBtn = toggleBtn(!!ti.packed, { icon: 'pack', title: t('ti.packed'), onclick: () => toggleFlag(ti, 'packed') });
  const remove = h('button', { class: 'ti-remove', html: icon('close'), title: t('ti.remove'), onclick: () => removeFromTrip(ti) });

  // Order: handle, name+desc, 🍴, worn, packed, qty, weight, X
  row.append(handle, nameWrap, consumable, wornBtn, packedBtn, qtyInput, weight, remove);
  draggable(row, { kind: 'trip-item', tripItemId: ti.id, itemId: item.id, categoryId: tripItemCatKey(ti) }, handle);
  return row;
}

function toggleBtn(active, opts) {
  return h('button', {
    class: 'ti-toggle' + (active ? ' active' : '') + (opts.worn ? ' worn' : ''),
    title: opts.title,
    html: icon(opts.icon),
    onclick: opts.onclick,
  });
}

// ---------------- Trip item mutations ----------------
/** Update a category group's header (item count + total weight) in-place,
 *  without rebuilding the rows — used by the qty input so focus is kept. */
function refreshCategoryHeader(catKey) {
  const group = document.querySelector(`#trip-items-list .cat-group[data-cat-key="${catKey}"]`);
  if (!group) return;
  const rows = [...group.querySelectorAll('.trip-item-row')];
  const totalQty = rows.reduce((s, r) => {
    const ti = tripState.tripItems.find(t => t.id === r.dataset.tripItemId);
    return s + ((ti && ti.quantity) || 0);
  }, 0);
  const totalWeight = rows.reduce((s, r) => {
    const ti = tripState.tripItems.find(t => t.id === r.dataset.tripItemId);
    return s + ((ti && ti.quantity) || 0) * (Number(ti?.item?.weight_g) || 0);
  }, 0);
  const meta = group.querySelector('.cat-meta');
  if (meta) meta.textContent = `${totalQty} · ${fmtGrams(totalWeight)}`;
}
async function toggleFlag(ti, flag) {
  ti[flag] = !ti[flag];
  // Update the toggle button in-place instead of rebuilding the whole list —
  // rebuilding causes a scroll-to-top bug in some browsers because the DOM
  // nodes are replaced while the button has focus.
  const row = document.querySelector(`.trip-item-row[data-trip-item-id="${ti.id}"]`);
  if (row) {
    const toggle = flag === 'worn'
      ? row.querySelector('.ti-toggle.worn')
      : [...row.querySelectorAll('.ti-toggle')].find(b => !b.classList.contains('worn'));
    if (toggle) toggle.classList.toggle('active', ti[flag]);
  }
  // Update stats + category header without rebuilding rows.
  renderStats(tripState.tripItems, invState.categories);
  refreshCategoryHeader(tripItemCatKey(ti));
  try { await db.updateTripItem(ti.id, { [flag]: ti[flag] }); }
  catch (e) { toast(e.message, 'err'); await reloadTripItems(); }
}
async function removeFromTrip(ti) {
  tripState.tripItems = tripState.tripItems.filter(x => x.id !== ti.id);
  renderTripItems();
  refreshInventoryPanel();
  try { await db.removeTripItem(ti.id); toast(t('te.removedFromTrip'), 'ok'); }
  catch (e) { toast(e.message, 'err'); await reloadTripItems(); }
}
async function addToTrip(itemId) {
  if (tripState.tripItems.some(ti => ti.item_id === itemId)) {
    toast(t('te.alreadyInTrip'), 'warn'); return;
  }
  try {
    await db.addTripItem(tripState.trip.id, itemId);
    await reloadTripItems();
    refreshInventoryPanel();
    toast(t('te.addedToTrip'), 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

async function deleteTrip(trip) {
  const yes = await confirm(
    t('tripDel.confirm', trip.name),
    { title: t('tripDel.title'), danger: true, okLabel: t('common.delete') },
  );
  if (!yes) return;
  try {
    await db.deleteTrip(trip.id);
    toast(t('trips.deleted'), 'ok');
    navigate('trips');
    await renderTripsView();
  } catch (e) { toast(e.message, 'err'); }
}

// ---------------- Share modal ----------------
function shareUrl(tripId) {
  return `${location.origin}${location.pathname}?trip=${tripId}`;
}

export function openShareModal(trip) {
  const isShared = !!trip.shared;
  const url = isShared ? shareUrl(trip.id) : '';

  const body = h('div', {}, [
    h('label', { class: 'check-row', style: { marginBottom: '14px' } }, [
      (() => {
        const cb = h('input', { type: 'checkbox' });
        cb.checked = isShared;
        cb.addEventListener('change', async () => {
          try {
            const updated = await db.setTripShared(trip.id, cb.checked);
            trip.shared = cb.checked;
            // update tripState too if this is the open trip
            if (tripState.trip?.id === trip.id) tripState.trip.shared = cb.checked;
            // toggle the link field visibility
            linkWrap.style.display = cb.checked ? '' : 'none';
            if (cb.checked) {
              urlInput.value = shareUrl(trip.id);
              urlInput.focus();
              urlInput.select();
            }
            // refresh the share button highlight on trips list cards
            await renderTripsView();
            toast(cb.checked ? t('share.enabled') : t('share.disabled'), 'ok');
          } catch (e) { toast(e.message, 'err'); cb.checked = !cb.checked; }
        });
        return cb;
      })(),
      h('span', {}, t('share.enable')),
    ]),
  ]);

  const urlInput = h('input', {
    type: 'text', readonly: true, value: url,
    style: { width: '100%', padding: '9px 11px', border: '1px solid var(--border-2)', borderRadius: 'var(--radius-sm)', fontFamily: 'ui-monospace, monospace', fontSize: '12.5px' },
    onclick: (e) => e.target.select(),
  });
  const copyBtn = h('button', {
    class: 'btn btn-secondary btn-sm', html: icon('share') + ' Copy',
    onclick: async () => {
      try { await navigator.clipboard.writeText(urlInput.value); toast(t('share.copied'), 'ok'); }
      catch (_) { urlInput.select(); toast(t('share.copyFailed'), 'warn'); }
    },
  });
  const linkWrap = h('div', { style: { display: isShared ? '' : 'none' } }, [
    h('p', { class: 'muted small', style: { marginBottom: '6px' } }, t('share.linkLabel')),
    h('div', { style: { display: 'flex', gap: '8px' } }, [urlInput, copyBtn]),
    h('p', { class: 'muted small', style: { marginTop: '8px' } }, t('share.linkHint')),
  ]);
  body.append(linkWrap);

  modal({
    title: t('share.modalTitle', trip.name),
    body,
    footer: [
      { label: t('share.done'), variant: 'primary', onClick: ({ close }) => close() },
    ],
  });
}

// ---------------- Drag & drop wiring ----------------
function wireDropZone() {
  if (dropWired) return;
  dropWired = true;
  const list = document.getElementById('trip-items-list');

  dropzone(list, {
    allowDrop(e) {
      const d = getDrag();
      if (!d) return false;
      if (d.kind === 'inventory-item') return true;
      if (d.kind === 'trip-item') {
        const dragCat = d.categoryId || 'uncat';
        const row = rowUnderPointer(e);
        if (row) {
          return (row.dataset.categoryId || 'uncat') === dragCat;
        }
        // empty area: allow only over the dragged item's own category group.
        // Use elementsFromPoint (e.target is unreliable during native DnD).
        const els = document.elementsFromPoint(e.clientX, e.clientY);
        const group = els.map(el => el.closest?.('.cat-group')).find(Boolean);
        if (!group) return false;
        return (group.dataset.catKey || 'uncat') === dragCat;
      }
      return false;
    },
    onDragOver(e) {
      const d = getDrag();
      clearIndicators(list, 'drop-before');
      clearIndicators(list, 'drop-after');
      if (!d || d.kind !== 'trip-item') return;
      const row = rowUnderPointer(e);
      if (row && (row.dataset.categoryId || 'uncat') === (d.categoryId || 'uncat')) {
        const rect = row.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        row.classList.add(after ? 'drop-after' : 'drop-before');
      }
    },
    onDragLeave() {
      clearIndicators(list, 'drop-before');
      clearIndicators(list, 'drop-after');
    },
    onDrop(d, e) {
      clearIndicators(list, 'drop-before');
      clearIndicators(list, 'drop-after');
      if (d.kind === 'inventory-item') {
        addToTrip(d.itemId);
      } else if (d.kind === 'trip-item') {
        const row = rowUnderPointer(e);
        if (row && (row.dataset.categoryId || 'uncat') === (d.categoryId || 'uncat')) {
          const rect = row.getBoundingClientRect();
          const after = e.clientY > rect.top + rect.height / 2;
          handleReorder(d.tripItemId, row.dataset.tripItemId, after);
        } else {
          // dropped in empty area of same category → append to that category
          handleReorder(d.tripItemId, null, true);
        }
      }
    },
  });
}

async function handleReorder(draggedId, targetId, insertAfter) {
  const ordered = displayOrderedItems();
  const dragged = ordered.find(ti => ti.id === draggedId);
  if (!dragged) return;
  let without = ordered.filter(ti => ti.id !== draggedId);

  if (targetId) {
    let idx = without.findIndex(ti => ti.id === targetId);
    if (idx < 0) { without.push(dragged); }
    else { without.splice(insertAfter ? idx + 1 : idx, 0, dragged); }
  } else {
    // append after the last item of the dragged item's category
    const cat = tripItemCatKey(dragged);
    let lastIdx = -1;
    for (let i = 0; i < without.length; i++) {
      if (tripItemCatKey(without[i]) === cat) lastIdx = i;
    }
    if (lastIdx < 0) {
      // category empty now; insert before the next category begins
      const catOrder = new Map();
      invState.categories.forEach((c, i) => catOrder.set(c.id, i));
      catOrder.set('uncat', invState.categories.length);
      const dOrd = catOrder.get(cat) ?? 9999;
      let insertAt = without.length;
      for (let i = 0; i < without.length; i++) {
        if ((catOrder.get(tripItemCatKey(without[i])) ?? 9999) > dOrd) { insertAt = i; break; }
      }
      without.splice(insertAt, 0, dragged);
    } else {
      without.splice(lastIdx + 1, 0, dragged);
    }
  }

  // persist new global order
  const ids = without.map(ti => ti.id);
  without.forEach((ti, i) => ti.sort_order = i);
  tripState.tripItems = without;
  renderTripItems();
  try { await db.reorderTripItems(tripState.trip.id, ids); }
  catch (e) { toast(e.message, 'err'); await reloadTripItems(); }
}

function displayOrderedItems() {
  const catOrder = new Map();
  invState.categories.forEach((c, i) => catOrder.set(c.id, i));
  catOrder.set('uncat', invState.categories.length);
  return [...tripState.tripItems].sort((a, b) => {
    const oa = catOrder.get(tripItemCatKey(a)) ?? 9999;
    const ob = catOrder.get(tripItemCatKey(b)) ?? 9999;
    if (oa !== ob) return oa - ob;
    return (a.sort_order || 0) - (b.sort_order || 0);
  });
}

// ---------------- helper ----------------
function field(text, control) {
  return h('label', { class: 'field' }, [h('span', {}, text), control]);
}
