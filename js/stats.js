// =====================================================================
// stats.js — Trip weight statistics: donut chart, category list, and
// Total / Consumable / Worn / Base summary.
// =====================================================================

import { CHART_COLORS } from './config.js';
import { h, clear, fmtGrams, t } from './ui.js';

let chartInstance = null;

/**
 * Compute aggregate stats from trip items (each has a nested `item`).
 * weight per row = quantity * item.weight_g
 */
export function computeStats(tripItems, categories) {
  let total = 0, consumable = 0, worn = 0;
  const byCat = new Map(); // catKey -> { name, weight, color }

  const colorFor = (key, idx) => {
    if (key === 'uncat') return '#9aa1ac';
    return CHART_COLORS[idx % CHART_COLORS.length];
  };

  let idx = 0;
  const catIndex = new Map();
  categories.forEach((c, i) => catIndex.set(c.id, i));

  for (const ti of tripItems) {
    const w = (Number(ti.quantity) || 0) * (Number(ti.item?.weight_g) || 0);
    total += w;
    if (ti.item?.consumable) consumable += w;
    if (ti.worn) worn += w;
    const key = ti.item?.category_id || 'uncat';
    if (!byCat.has(key)) {
      const cat = categories.find(c => c.id === ti.item?.category_id);
      byCat.set(key, {
        key,
        name: cat ? cat.name : 'Uncategorized',
        weight: 0,
        color: colorFor(key, cat ? catIndex.get(cat.id) ?? idx++ : idx++),
      });
    }
    byCat.get(key).weight += w;
  }

  const base = Math.max(0, total - consumable - worn);
  const cats = [...byCat.values()].sort((a, b) => b.weight - a.weight);
  return { total, consumable, worn, base, cats };
}

export function renderStats(tripItems, categories) {
  const s = computeStats(tripItems, categories);

  // ---- summary grid (in stats card) ----
  const summary = document.getElementById('trip-stats-summary');
  clear(summary);
  summary.append(
    ssRow(t('stats.total'), s.total),
    ssRow(t('stats.base'), s.base, true),
    ssRow(t('stats.consumable'), s.consumable),
    ssRow(t('stats.worn'), s.worn),
  );

  // ---- category list ----
  const catList = document.getElementById('trip-stats-cat-list');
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

  // ---- donut chart ----
  const canvas = document.getElementById('trip-chart');
  const center = document.getElementById('chart-center');
  clear(center);
  center.append(h('div', { class: 'cc-label' }, t('stats.total')), h('div', { class: 'cc-value' }, fmtGrams(s.total)));

  if (chartInstance) { chartInstance.destroy(); chartInstance = null; }
  if (!s.cats.length) {
    // empty placeholder ring
    chartInstance = new Chart(canvas, {
      type: 'doughnut',
      data: { datasets: [{ data: [1], backgroundColor: ['#eef0f3'], borderWidth: 0 }] },
      options: { cutout: '68%', plugins: { legend: { display: false }, tooltip: { enabled: false } }, responsive: true, maintainAspectRatio: false, animation: false },
    });
    return s;
  }
  chartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: s.cats.map(c => c.name),
      datasets: [{
        data: s.cats.map(c => c.weight),
        backgroundColor: s.cats.map(c => c.color),
        borderWidth: 2,
        borderColor: '#ffffff',
        hoverOffset: 6,
      }],
    },
    options: {
      cutout: '68%',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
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
  return s;
}

function ssRow(label, value, base = false) {
  return h('div', { class: 'ss-row' + (base ? ' base' : '') }, [
    h('div', { class: 'ss-label' }, label),
    h('div', { class: 'ss-value' }, fmtGrams(value)),
  ]);
}
