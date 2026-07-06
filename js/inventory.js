// =====================================================================
// inventory.js — Global inventory: categories, items, retire, and the
// shared item-row renderer used by the trip editor's left panel.
// =====================================================================

import { db } from './db.js';
import { storage } from './config.js';
import {
  h, clear, toast, modal, confirm, navigate,
  fmtGrams, tintClass, colorSwatches, icon, t,
} from './ui.js';
import { draggable, dropzone, getDrag, rowUnderPointer, clearIndicators } from './dragdrop.js';

// Cached state (non-retired)
export const state = { categories: [], items: [] };

export function getCategories() { return state.categories; }
export function getItems() { return state.items; }
export function findItem(id) { return state.items.find(i => i.id === id); }

export async function loadInventory() {
  const [cats, items] = await Promise.all([
    db.getCategories(),
    db.getItems({ includeRetired: false }),
  ]);
  state.categories = cats;
  state.items = items;
}

// ---------------- Item row (shared) ----------------
/**
 * Build an item row.
 * opts: { draggable, dragHandle, onEdit, onRetire, onAdd, dragPayload }
 */
export function buildItemRow(item, opts = {}) {
  const row = h('div', {
    class: 'item-row ' + tintClass(item.color) + (opts.dragHandle ? ' has-drag-handle' : ''),
    dataset: { itemId: item.id, categoryId: item.category_id || '' },
  });

  const nameWrap = h('div', { class: 'item-name' }, [
    h('span', {}, item.name),
  ]);
  const main = h('div', { class: 'item-main' }, [
    nameWrap,
    item.description ? h('div', { class: 'item-desc' }, item.description) : null,
  ]);

  // Consumable marker (🍴) — always rendered to keep grid alignment.
  const consumable = h('span', { class: 'consumable-mark', title: item.consumable ? t('item.consumable') : '' }, item.consumable ? '🍴' : '');
  const weight = h('span', { class: 'item-weight' }, fmtGrams(item.weight_g));

  const actions = h('div', { class: 'item-actions' });
  if (opts.onAdd) actions.append(h('button', { class: 'btn btn-icon item-add-btn', title: t('act.addToTrip'), html: icon('plus'), onclick: (e) => { e.stopPropagation(); opts.onAdd(item); } }));
  if (opts.onEdit) actions.append(h('button', { class: 'btn btn-ghost btn-icon', title: t('act.edit'), html: icon('edit'), onclick: () => opts.onEdit(item) }));
  if (opts.onRetire) actions.append(h('button', { class: 'btn btn-ghost btn-icon', title: t('act.retire'), html: icon('archive'), onclick: () => opts.onRetire(item) }));

  let handle = null;
  if (opts.dragHandle) {
    handle = h('div', { class: 'drag-handle', html: icon('drag'), title: t('ti.dragReorder') });
    row.append(handle);
  }
  row.append(main, consumable, weight, actions);

  if (opts.draggable) {
    draggable(row, opts.dragPayload(item), handle || undefined);
  }
  return row;
}

// ---------------- Category chips ----------------
function renderCategoryChips() {
  const wrap = document.getElementById('cat-chips');
  clear(wrap);
  const counts = {};
  for (const it of state.items) {
    const k = it.category_id || 'uncat';
    counts[k] = (counts[k] || 0) + 1;
  }
  for (const c of state.categories) {
    const chip = h('div', { class: 'cat-chip' }, [
      h('span', {}, c.name),
      h('span', { class: 'count' }, String(counts[c.id] || 0)),
      h('button', { title: t('cat.rename'), html: icon('edit'), onclick: () => renameCategory(c) }),
      h('button', { title: t('cat.delete'), html: icon('close'), onclick: () => deleteCategory(c) }),
    ]);
    wrap.append(chip);
  }
  // Uncategorized count chip (not deletable)
  if (counts.uncat) {
    wrap.append(h('div', { class: 'cat-chip' }, [
      h('span', {}, t('inv.uncategorized')),
      h('span', { class: 'count' }, String(counts.uncat)),
    ]));
  }
}

async function deleteCategory(cat) {
  const yes = await confirm(
    t('cat.deleteConfirm', cat.name),
    { title: t('cat.delete'), danger: true, okLabel: t('common.delete') },
  );
  if (!yes) return;
  try {
    await db.deleteCategory(cat.id);
    await loadInventory();
    renderInventoryView();
    toast(t('inv.catDeleted'), 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

async function renameCategory(cat) {
  const input = h('input', { type: 'text', value: cat.name, maxlength: 40, style: { width: '100%', padding: '9px 11px', border: '1px solid var(--border-2)', borderRadius: 'var(--radius-sm)' } });
  let m;
  const submit = async ({ close }) => {
    const name = input.value.trim();
    if (!name) { toast(t('cat.nameRequired'), 'warn'); return; }
    if (name === cat.name) { close(); return; }
    try {
      await db.renameCategory(cat.id, name);
      await loadInventory();
      renderInventoryView();
      close();
      toast(t('inv.catRenamed'), 'ok');
    } catch (e) { toast(e.message, 'err'); }
  };
  m = modal({
    title: t('cat.rename'),
    body: h('div', {}, [h('p', { class: 'muted', style: { marginBottom: '10px' } }, t('cat.renameTo', cat.name)), input]),
    footer: [
      { label: t('common.cancel'), variant: 'ghost', onClick: ({ close }) => close() },
      { label: t('common.save'), variant: 'primary', onClick: submit },
    ],
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit({ close: m.close }); } });
  setTimeout(() => { input.focus(); input.select(); }, 50);
}

// ---------------- Inventory view ----------------
export function renderInventoryView() {
  renderCategoryChips();

  const list = document.getElementById('inventory-list');
  clear(list);

  // group items
  const groups = new Map(); // catId -> items
  for (const it of state.items) {
    const k = it.category_id || 'uncat';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }

  const renderGroup = (name, items, categoryId = null) => {
    const total = items.reduce((s, i) => s + (Number(i.weight_g) || 0), 0);
    const addBtn = h('button', {
      class: 'btn btn-primary btn-sm cat-add-btn', title: t('act.add'),
      html: icon('plus'), onclick: () => openItemForm({ onSaved: renderInventoryView, categoryId }),
    });
    const group = h('div', { class: 'cat-group' }, [
      h('div', { class: 'cat-group-head' }, [
        h('h4', {}, [h('span', {}, name)]),
        h('div', { class: 'cat-group-head-right' }, [
          h('span', { class: 'cat-meta' }, `${items.length} · ${fmtGrams(total)}`),
          addBtn,
        ]),
      ]),
      h('div', { class: 'cat-group-body' },
        items.map(it => buildItemRow(it, {
          draggable: true,
          dragHandle: true,
          dragPayload: (i) => ({ kind: 'inventory-row', itemId: i.id, categoryId: i.category_id || null }),
          onEdit: (item) => openItemForm({ item, onSaved: renderInventoryView }),
          onRetire: retireItem,
        })),
      ),
    ]);
    return group;
  };

  const frag = [];
  for (const c of state.categories) {
    const items = groups.get(c.id) || [];
    if (items.length) frag.push(renderGroup(c.name, items, c.id));
  }
  const uncat = groups.get('uncat') || [];
  if (uncat.length) frag.push(renderGroup(t('inv.uncategorized'), uncat, null));

  if (!frag.length) {
    list.append(emptyState(t('inv.empty.title'), t('inv.empty.sub')));
  } else {
    list.append(...frag);
  }

  document.getElementById('inventory-sub').textContent =
    t('inv.items', state.items.length, fmtGrams(state.items.reduce((s, i) => s + (Number(i.weight_g) || 0), 0)));

  if (!inventoryDropWired) {
    wireInventoryDropZone();
    inventoryDropWired = true;
  }
}

// ---------------- Inventory reorder (drag & drop) ----------------
let inventoryDropWired = false;

/** Items in display order: grouped by category (in category order), then by sort_order within each. */
function displayOrderedItems() {
  const catOrder = new Map();
  state.categories.forEach((c, i) => catOrder.set(c.id, i));
  catOrder.set('uncat', state.categories.length);
  return [...state.items].sort((a, b) => {
    const oa = catOrder.get(a.category_id || 'uncat') ?? 9999;
    const ob = catOrder.get(b.category_id || 'uncat') ?? 9999;
    if (oa !== ob) return oa - ob;
    return (a.sort_order || 0) - (b.sort_order || 0);
  });
}

function wireInventoryDropZone() {
  const list = document.getElementById('inventory-list');
  dropzone(list, {
    allowDrop(e) {
      const d = getDrag();
      if (!d || d.kind !== 'inventory-row') return false;
      const dragCat = d.categoryId || 'uncat';
      const row = rowUnderPointer(e, '.item-row');
      if (row) {
        return (row.dataset.categoryId || 'uncat') === dragCat;
      }
      // empty area: allow over the dragged item's own category group
      const els = document.elementsFromPoint(e.clientX, e.clientY);
      const group = els.map(el => el.closest?.('.cat-group')).find(Boolean);
      if (!group) return false;
      return (group.dataset.catKey || 'uncat') === dragCat;
    },
    onDragOver(e) {
      const d = getDrag();
      clearIndicators(list, 'drop-before');
      clearIndicators(list, 'drop-after');
      if (!d || d.kind !== 'inventory-row') return;
      const row = rowUnderPointer(e, '.item-row');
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
      if (d.kind !== 'inventory-row') return;
      const row = rowUnderPointer(e, '.item-row');
      if (row && (row.dataset.categoryId || 'uncat') === (d.categoryId || 'uncat')) {
        const rect = row.getBoundingClientRect();
        const after = e.clientY > rect.top + rect.height / 2;
        handleInventoryReorder(d.itemId, row.dataset.itemId, after);
      }
    },
  });
}

async function handleInventoryReorder(draggedItemId, targetItemId, insertAfter) {
  const ordered = displayOrderedItems();
  const dragged = ordered.find(i => i.id === draggedItemId);
  if (!dragged) return;
  const without = ordered.filter(i => i.id !== draggedItemId);

  if (targetItemId) {
    const idx = without.findIndex(i => i.id === targetItemId);
    if (idx < 0) { without.push(dragged); }
    else { without.splice(insertAfter ? idx + 1 : idx, 0, dragged); }
  } else {
    without.push(dragged);
  }

  // reassign sort_order = index for the whole list
  without.forEach((item, i) => { item.sort_order = i; });
  state.items = without;
  renderInventoryView();

  try {
    await db.reorderItems(without.map(i => ({ id: i.id, sort_order: i.sort_order })));
  } catch (e) {
    toast(e.message, 'err');
    await loadInventory();
    renderInventoryView();
  }
}

function emptyState(title, sub) {
  return h('div', { class: 'empty-state' }, [h('h3', {}, title), h('p', { class: 'muted' }, sub)]);
}

// ---------------- Retire ----------------
export async function retireItem(item) {
  try {
    await db.setRetired(item.id, true);
    await loadInventory();
    renderInventoryView();
    toast(`"${item.name}" retired`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

export async function unretireItem(item) {
  try {
    await db.setRetired(item.id, false);
    await renderRetiredView();
    await loadInventory();
    toast(`"${item.name}" restored`, 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

export async function renderRetiredView() {
  const list = document.getElementById('retired-list');
  clear(list);
  let retired;
  try { retired = await db.getItems({ includeRetired: true }); } catch (e) { toast(e.message, 'err'); return; }
  retired = retired.filter(i => i.retired);
  if (!retired.length) {
    list.append(emptyState(t('retired.empty.title'), t('retired.empty.sub')));
    return;
  }
  const group = h('div', { class: 'cat-group' }, [
    h('div', { class: 'cat-group-head' }, [
      h('h4', {}, t('retired.gear')),
      h('span', { class: 'cat-meta' }, `${retired.length}`),
    ]),
    h('div', { class: 'cat-group-body' },
      retired.map(it => {
        const cat = state.categories.find(c => c.id === it.category_id);
        const row = h('div', { class: 'item-row ' + tintClass(it.color) }, [
          h('div', { class: 'item-main' }, [
            h('div', { class: 'item-name' }, [h('span', {}, it.name), h('span', { class: 'badge badge-retired' }, t('nav.retired'))]),
            h('div', { class: 'item-desc' }, [cat ? cat.name : t('inv.uncategorized')]),
          ]),
          h('span', { class: 'item-weight' }, fmtGrams(it.weight_g)),
          h('div', { class: 'item-actions' }, [
            h('button', { class: 'btn btn-ghost btn-icon', title: t('act.restore'), html: icon('restore'), onclick: () => unretireItem(it) }),
            h('button', { class: 'btn btn-ghost btn-icon', title: t('act.deleteForever'), html: icon('trash'), onclick: () => deleteItemForever(it) }),
          ]),
        ]);
        return row;
      }),
    ),
  ]);
  list.append(group);
}

async function deleteItemForever(item) {
  const yes = await confirm(
    t('cat.deleteConfirm', item.name),
    { title: t('act.deleteForever'), danger: true, okLabel: t('common.delete') },
  );
  if (!yes) return;
  try {
    await db.deleteItem(item.id);
    await renderRetiredView();
    toast(t('retired.deleted'), 'ok');
  } catch (e) { toast(e.message, 'err'); }
}

// ---------------- Item form (modal) ----------------
export function openItemForm({ item = null, onSaved, categoryId = null } = {}) {
  const isEdit = !!item;
  const form = h('form', { id: 'item-form', autocomplete: 'off' });

  form.append(
    label(t('item.name'), h('input', { type: 'text', name: 'name', required: true, value: item?.name || '', placeholder: t('item.namePh'), maxlength: 80 })),
    label(t('item.description'), h('textarea', { name: 'description', rows: 2, maxlength: 200, placeholder: t('item.descPh') }, item?.description || '')),
  );

  // weight + category side by side. Weight is entered in kg (DB stores grams).
  const weightInput = h('input', { type: 'number', name: 'weight_kg', required: true, min: 0, step: 0.001, value: item ? String((Number(item.weight_g) / 1000)) : '', placeholder: '0.000' });
  const catSelect = h('select', { name: 'category_id' });
  catSelect.append(h('option', { value: '' }, t('inv.uncategorized')));
  // Preselected category (from the per-category "+" button) takes effect
  // only when creating a new item, not when editing.
  const preselect = !isEdit ? categoryId : null;
  for (const c of state.categories) {
    const o = h('option', { value: c.id }, c.name);
    if (item && item.category_id === c.id) o.selected = true;
    else if (preselect && preselect === c.id) o.selected = true;
    catSelect.append(o);
  }
  const row = h('div', { class: 'modal-row' }, [
    label(t('item.weightKg'), weightInput),
    label(t('item.category'), catSelect),
  ]);
  form.append(row);

  // consumable
  const consumCheck = h('input', { type: 'checkbox', name: 'consumable', id: 'it-cons' });
  if (item?.consumable) consumCheck.checked = true;
  form.append(h('label', { class: 'check-row' }, [consumCheck, h('span', {}, t('item.consumable'))]));

  // color
  const swatches = colorSwatches(item?.color || 'none');
  const colorField = h('div', { class: 'field' }, [h('span', { style: { display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px', color: 'var(--ink-2)' } }, t('item.color')), swatches]);
  form.append(colorField);
  let chosenColor = item?.color || 'none';
  swatches.addEventListener('click', (e) => {
    const sw = e.target.closest('.color-swatch');
    if (!sw) return;
    chosenColor = sw.dataset.color;
    swatches.querySelectorAll('.color-swatch').forEach(s => s.classList.toggle('selected', s === sw));
  });

  let m;
  const submit = async ({ close }) => {
    const fd = new FormData(form);
    const name = (fd.get('name') || '').toString().trim();
    const weightKg = Number(fd.get('weight_kg'));
    if (!name) { toast(t('cat.nameRequired'), 'warn'); return; }
    if (!(weightKg >= 0)) { toast(t('item.weightRequired'), 'warn'); return; }
    const payload = {
      name,
      description: (fd.get('description') || '').toString(),
      weight_g: Math.round(weightKg * 1000), // kg → g for storage
      category_id: (fd.get('category_id') || '').toString() || null,
      color: chosenColor,
      consumable: !!fd.get('consumable'),
    };
    try {
      const saved = isEdit ? await db.updateItem(item.id, payload) : await db.createItem(payload);
      await loadInventory();
      close();
      toast(isEdit ? t('inv.itemUpdated') : t('inv.itemAdded'), 'ok');
      onSaved?.(saved);
    } catch (e) { toast(e.message, 'err'); }
  };

  m = modal({
    title: isEdit ? t('item.edit') : t('item.add'),
    body: form,
    footer: [
      { label: t('common.cancel'), variant: 'ghost', onClick: ({ close }) => close() },
      { label: isEdit ? t('common.save') : t('common.add'), variant: 'primary', onClick: submit },
    ],
  });
  // submit on Enter
  form.addEventListener('submit', (e) => { e.preventDefault(); submit({ close: m.close }); });
  setTimeout(() => form.querySelector('input[name=name]')?.focus(), 50);
}

function label(text, control) {
  return h('label', { class: 'field' }, [h('span', {}, text), control]);
}

// ---------------- Trip editor left panel (draggable inventory) ----------------
/**
 * Render the inventory panel shown on the left of the trip editor.
 * `excludeItemIds` (optional Set) hides items already in the current trip
 * so the list stays uncluttered.
 */
export function renderTripInventoryPanel(container, excludeItemIds = null, onAdd = null) {
  clear(container);
  const available = excludeItemIds
    ? state.items.filter(it => !excludeItemIds.has(it.id))
    : state.items;

  // group by category, same as inventory view but compact + draggable
  const groups = new Map();
  for (const it of available) {
    const k = it.category_id || 'uncat';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(it);
  }
  const renderGroup = (name, items) => {
    const total = items.reduce((s, i) => s + (Number(i.weight_g) || 0), 0);
    return h('div', { class: 'cat-group' }, [
      h('div', { class: 'cat-group-head' }, [
        h('h4', {}, name),
        h('span', { class: 'cat-meta' }, `${items.length} · ${fmtGrams(total)}`),
      ]),
      h('div', { class: 'cat-group-body' },
        items.map(it => buildItemRow(it, {
          draggable: true,
          dragPayload: (i) => ({ kind: 'inventory-item', itemId: i.id, categoryId: i.category_id || null }),
          onAdd: onAdd || undefined,
        })),
      ),
    ]);
  };

  const frag = [];
  for (const c of state.categories) {
    const items = groups.get(c.id) || [];
    if (items.length) frag.push(renderGroup(c.name, items));
  }
  const uncat = groups.get('uncat') || [];
  if (uncat.length) frag.push(renderGroup(t('inv.uncategorized'), uncat));

  if (!frag.length) {
    container.append(emptyState(t('inv.empty.title'), t('te.noItems')));
  } else {
    container.append(...frag);
  }
}
