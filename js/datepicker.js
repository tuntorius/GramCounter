// =====================================================================
// datepicker.js — A lightweight, dependency-free date picker that shows
// weeks starting on Monday (not Sunday, like the native <input type=date>
// in most browsers). Supports selecting a single date.
// =====================================================================

import { h, clear, modal } from './ui.js';
import { t } from './i18n.js';

const WEEKDAY_LABELS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Open a date picker modal.
 * opts:
 *   value: ISO date string (YYYY-MM-DD) or null
 *   onSelect: (isoDate) => called when a date is picked
 *   title: modal title
 */
export function openDatePicker({ value = null, onSelect, title }) {
  let viewDate = value ? new Date(value + 'T00:00:00') : new Date();
  let selected = value || null;

  const calendar = h('div', { class: 'dp-calendar' });
  const m = modal({
    title: title || t('tripform.start'),
    body: h('div', { class: 'datepicker' }, [calendar]),
    footer: [
      { label: t('common.cancel'), variant: 'ghost', onClick: ({ close }) => close() },
    ],
  });

  function render() {
    clear(calendar);
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();

    // Header with month/year + nav arrows
    const header = h('div', { class: 'dp-header' }, [
      h('button', { class: 'dp-nav', html: '‹', title: 'Previous month', onclick: () => { viewDate = new Date(year, month - 1, 1); render(); } }),
      h('span', { class: 'dp-title' }, `${MONTH_NAMES[month]} ${year}`),
      h('button', { class: 'dp-nav', html: '›', title: 'Next month', onclick: () => { viewDate = new Date(year, month + 1, 1); render(); } }),
    ]);
    calendar.append(header);

    // Weekday labels (Mon–Sun)
    const wdRow = h('div', { class: 'dp-weekdays' },
      WEEKDAY_LABELS.map(wd => h('span', { class: 'dp-wd' }, wd))
    );
    calendar.append(wdRow);

    // Day grid
    const grid = h('div', { class: 'dp-grid' });
    const firstDay = new Date(year, month, 1);
    // Convert JS getDay (0=Sun..6=Sat) to Monday-first index (0=Mon..6=Sun)
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = toISO(new Date());

    // Leading blanks
    for (let i = 0; i < startOffset; i++) {
      grid.append(h('span', { class: 'dp-day dp-blank' }, ''));
    }
    // Days
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = toISO(new Date(year, month, d));
      const classes = ['dp-day'];
      if (iso === selected) classes.push('dp-selected');
      if (iso === todayStr) classes.push('dp-today');
      const btn = h('button', {
        class: classes.join(' '),
        onclick: () => {
          selected = iso;
          onSelect?.(iso);
          m.close();
        },
      }, String(d));
      grid.append(btn);
    }
    calendar.append(grid);
  }

  render();
  return m;
}

/** Convert a Date to YYYY-MM-DD string (local time). */
function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
