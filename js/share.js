// =====================================================================
// share.js — Public read-only trip share view.
// Loaded when the URL has ?trip=<uuid>. Calls the get_shared_trip RPC
// (no auth required) and renders the trip statistics + packing list
// in read-only mode (no inventory, no editable fields).
// =====================================================================

import { db, initClient } from './db.js';
import { h, clear, fmtGrams, fmtDateRange, tintClass, icon, t } from './ui.js';
import { CHART_COLORS } from './config.js';
import { initLocale, applyTranslations } from './i18n.js';

let shareChart = null;

/** Entry point — called from app.js boot when ?trip= is present. */
export async function loadShareView(tripId) {
  initLocale();
  applyTranslations();
  initClient(); // creates a Supabase client (no auth needed for the RPC)
  showShareScreen();
  setLoadState(t('share.loading'));

  let data;
  try {
    data = await db.getSharedTrip(tripId);
  } catch (e) {
    setErrorState(e.message || t('share.loadError'));
    return;
  }

  if (!data) {
    setErrorState(t('share.notShared'));
    return;
  }

  renderShareTrip(data);
}

// ---- Screen state ----

function showShareScreen() {
  document.getElementById('login-screen').hidden = true;
  document.getElementById('app-screen').hidden = true;
  document.getElementById('share-screen').hidden = false;
}

function setLoadState(msg) {
  const main = document.getElementById('share-main');
  clear(main);
  main.append(h('div', { class: 'loading' }, [h('div', { class: 'spinner' }), h('span', {}, msg)]));
}

function setErrorState(msg) {
  const main = document.getElementById('share-main');
  clear(main);
  main.append(h('div', { class: 'empty-state' }, [
    h('h3', {}, t('share.unavailable')),
    h('p', { class: 'muted' }, msg),
  ]));
}

// ---- Render ----

function renderShareTrip(data) {
  const trip = data.trip;
  const rawItems = data.items || [];

  // Build a categories list from the item data (category_id + category_name).
  const catMap = new Map(); // key -> { id, name }
  for (const it of rawItems) {
    const k = it.category_id || 'uncat';
    if (!catMap.has(k)) catMap.set(k, { id: it.category_id, name: it.category_name || 'Uncategorized' });
  }
  const categories = [...catMap.values()];

  // Normalize items to the shape the stats + row builders expect.
  const tripItems = rawItems.map(it => ({
    sort_order: it.sort_order,
    quantity: it.quantity,
    worn: it.worn,
    packed: it.packed,
    item: {
      name: it.item_name,
      description: it.item_description,
      weight_g: it.item_weight_g,
      consumable: it.item_consumable,
      color: it.item_color,
      category_id: it.category_id,
    },
  }));

  // Rebuild the main content structure.
  const main = document.getElementById('share-main');
  clear(main);
  main.append(
    h('div', { class: 'trip-editor-head' }, [
      h('div', { class: 'trip-title-block' }, [
        h('h2', { class: 'view-title' }, trip.name),
        h('p', { class: 'view-sub' }, fmtDateRange(trip.start_date, trip.end_date)),
      ]),
    ]),
    h('div', { class: 'trip-editor-grid share-grid' }, [
      h('div', { class: 'trip-detail share-detail' }, [
        h('div', { class: 'stats-card' }, [
          h('div', { class: 'stats-card-head' }, [h('h3', {}, t('stats.title'))]),
          h('div', { class: 'stats-grid' }, [
            h('div', { class: 'stats-chart-wrap' }, [
              h('canvas', { id: 'share-chart' }),
              h('div', { class: 'chart-center', id: 'share-chart-center' }),
            ]),
            h('div', { class: 'stats-side' }, [
              h('div', { class: 'stats-summary', id: 'share-stats-summary' }),
              h('div', { class: 'stats-cat-list', id: 'share-stats-cat-list' }),
            ]),
          ]),
        ]),
        h('div', { class: 'trip-pane-card' }, [
          h('div', { class: 'pane-head' }, [
            h('h3', {}, t('te.packingList')),
            h('span', { class: 'muted small', id: 'share-items-count' }),
          ]),
          h('div', { id: 'share-items-list', class: 'trip-items-list' }),
        ]),
      ]),
    ]),
  );

  renderShareStats(tripItems, categories);
  renderShareItems(tripItems, categories);
}

// ---- Statistics ----

function computeStats(tripItems, categories) {
  let total = 0, consumable = 0, worn = 0;
  const byCat = new Map();
  let idx = 0;
  const catIndex = new Map();
  categories.forEach((c, i) => catIndex.set(c.id, i));
  const colorFor = (key) => key === 'uncat' ? '#9aa1ac' : CHART_COLORS[(catIndex.get(key) ?? idx++) % CHART_COLORS.length];

  for (const ti of tripItems) {
    const w = (Number(ti.quantity) || 0) * (Number(ti.item?.weight_g) || 0);
    total += w;
    if (ti.item?.consumable) consumable += w;
    if (ti.worn) worn += w;
    const key = ti.item?.category_id || 'uncat';
    if (!byCat.has(key)) {
      const cat = categories.find(c => c.id === ti.item?.category_id);
      byCat.set(key, { key, name: cat ? cat.name : 'Uncategorized', weight: 0, color: colorFor(key) });
    }
    byCat.get(key).weight += w;
  }
  const base = Math.max(0, total - consumable - worn);
  const cats = [...byCat.values()].sort((a, b) => b.weight - a.weight);
  return { total, consumable, worn, base, cats };
}

function renderShareStats(tripItems, categories) {
  const s = computeStats(tripItems, categories);

  // summary
  const summary = document.getElementById('share-stats-summary');
  clear(summary);
  summary.append(
    ssRow(t('stats.total'), s.total),
    ssRow(t('stats.base'), s.base, true),
    ssRow(t('stats.consumable'), s.consumable),
    ssRow(t('stats.worn'), s.worn),
  );

  // category list
  const catList = document.getElementById('share-stats-cat-list');
  clear(catList);
  catList.append(h('div', { class: 'scl-head' }, t('stats.byCat')));
  if (!s.cats.length) {
    catList.append(h('p', { class: 'muted small' }, t('stats.noItems')));
  } else {
    for (const c of s.cats) {
      const pct = s.total > 0 ? Math.round((c.weight / s.total) * 100) : 0;
      catList.append(h('div', { class: 'scl-row' }, [
        h('span', { class: 'scl-dot', style: { background: c.color } }),
        h('span', { class: 'scl-name' }, c.name),
        h('span', { class: 'scl-pct' }, pct + '%'),
        h('span', { class: 'scl-w' }, fmtGrams(c.weight)),
      ]));
    }
  }

  // donut chart
  const canvas = document.getElementById('share-chart');
  const center = document.getElementById('share-chart-center');
  clear(center);
  center.append(h('div', { class: 'cc-label' }, t('stats.total')), h('div', { class: 'cc-value' }, fmtGrams(s.total)));

  if (shareChart) { shareChart.destroy(); shareChart = null; }
  if (!s.cats.length) {
    shareChart = new Chart(canvas, {
      type: 'doughnut',
      data: { datasets: [{ data: [1], backgroundColor: ['#eef0f3'], borderWidth: 0 }] },
      options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { enabled: false } }, responsive: true, maintainAspectRatio: false, animation: false },
    });
    return;
  }
  shareChart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: s.cats.map(c => c.name),
      datasets: [{
        data: s.cats.map(c => c.weight),
        backgroundColor: s.cats.map(c => c.color),
        borderWidth: 2, borderColor: '#ffffff', hoverOffset: 6,
      }],
    },
    options: {
      cutout: '68%', responsive: true, maintainAspectRatio: false, animation: false,
      animations: { colors: false, numbers: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const v = ctx.parsed;
              const pct = s.total > 0 ? Math.round((v / s.total) * 100) : 0;
              return ` ${ctx.label}: ${fmtGrams(v)} (${pct}%)`;
            },
          },
        },
      },
    },
  });
}

function ssRow(label, value, base = false) {
  return h('div', { class: 'ss-row' + (base ? ' base' : '') }, [
    h('div', { class: 'ss-label' }, label),
    h('div', { class: 'ss-value' }, fmtGrams(value)),
  ]);
}

// ---- Packing list (read-only) ----

function renderShareItems(tripItems, categories) {
  const list = document.getElementById('share-items-list');
  clear(list);

  if (!tripItems.length) {
    list.append(h('div', { class: 'empty-state', style: { padding: '20px' } }, [
      h('p', { class: 'muted' }, t('share.noItems')),
    ]));
    document.getElementById('share-items-count').textContent = '';
    return;
  }

  // group by category
  const groups = new Map();
  for (const ti of tripItems) {
    const k = ti.item.category_id || 'uncat';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(ti);
  }
  for (const arr of groups.values()) arr.sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

  // ordered keys: categories in order, then uncat
  const orderedKeys = [];
  for (const c of categories) {
    const k = c.id || 'uncat';
    if (groups.has(k) && !orderedKeys.includes(k)) orderedKeys.push(k);
  }
  if (groups.has('uncat') && !orderedKeys.includes('uncat')) orderedKeys.push('uncat');

  for (const k of orderedKeys) {
    const items = groups.get(k) || [];
    const cat = categories.find(c => (c.id || 'uncat') === k);
    const name = cat?.name || 'Uncategorized';
    const totalWeight = items.reduce((s, ti) => s + (ti.quantity || 0) * (Number(ti.item?.weight_g) || 0), 0);
    const totalQty = items.reduce((s, ti) => s + (ti.quantity || 0), 0);

    list.append(h('div', { class: 'cat-group', dataset: { catKey: k } }, [
      h('div', { class: 'cat-group-head' }, [
        h('h4', {}, name),
        h('span', { class: 'cat-meta' }, `${totalQty} · ${fmtGrams(totalWeight)}`),
      ]),
      h('div', { class: 'cat-group-body' }, items.map(buildShareRow)),
    ]));
  }

  document.getElementById('share-items-count').textContent =
    t('te.itemCount', tripItems.length);
}

function buildShareRow(ti) {
  const item = ti.item;
  // Read-only row: no drag handle, no edit/remove. Layout mirrors the
  // editor's trip-item-row but with static indicators + a text qty.
  const row = h('div', {
    class: 'trip-item-row share-row ' + tintClass(item.color),
    dataset: { categoryId: item.category_id || 'uncat' },
  });
  const nameWrap = h('div', { class: 'ti-name' }, [h('span', { class: 'ti-label' }, item.name)]);
  if (item.description) nameWrap.append(h('span', { class: 'ti-desc' }, item.description));

  const consumable = h('span', { class: 'consumable-mark', title: item.consumable ? t('item.consumable') : '' }, item.consumable ? '🍴' : '');
  const wornInd = h('div', { class: 'ti-toggle' + (ti.worn ? ' active worn' : ''), title: ti.worn ? t('ti.worn') : t('ti.notWorn'), html: icon('worn') });
  const packedInd = h('div', { class: 'ti-toggle' + (ti.packed ? ' active' : ''), title: ti.packed ? t('ti.packed') : t('ti.notPacked'), html: icon('pack') });
  const qty = h('span', { class: 'ti-qty-readonly', title: t('ti.quantity') }, String(ti.quantity ?? 1));
  const weight = h('span', { class: 'ti-weight' }, fmtGrams((ti.quantity || 0) * (Number(item.weight_g) || 0)));
  const spacer = h('span', { style: { width: '28px' } });

  row.append(nameWrap, consumable, wornInd, packedInd, qty, weight, spacer);
  return row;
}
