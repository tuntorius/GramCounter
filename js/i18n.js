// =====================================================================
// i18n.js — Simple localization system.
// Supports {0}, {1}, … placeholder interpolation. LTR only. No plural
// rules. The active locale is stored in localStorage and can be
// switched at runtime via setLocale() — the page re-renders.
// =====================================================================

import { storage } from './config.js';

const SUPPORTED = ['en', 'bg'];
const DEFAULT_LOCALE = 'en';
let _locale = DEFAULT_LOCALE;

// Listeners notified when the locale changes (so views can re-render).
const _listeners = new Set();
export function onLocaleChange(fn) { _listeners.add(fn); }
function notify() { _listeners.forEach(fn => { try { fn(_locale); } catch (_) {} }); }

export function getLocale() { return _locale; }
export function getSupportedLocales() { return SUPPORTED; }

export function setLocale(loc) {
  if (!SUPPORTED.includes(loc) || loc === _locale) return;
  _locale = loc;
  storage.setLocale(loc);
  document.documentElement.setAttribute('lang', loc);
  applyTranslations();
  notify();
}

/**
 * Scan the document for data-i18n / data-i18n-title / data-i18n-ph
 * attributes and apply the translated strings. Called once on boot and
 * again whenever the locale changes.
 */
export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
  root.querySelectorAll('[data-i18n-title]').forEach(el => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.setAttribute('title', t(key));
  });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => {
    const key = el.getAttribute('data-i18n-ph');
    if (key) el.setAttribute('placeholder', t(key));
  });
  // update the locale switcher button label
  const btn = document.getElementById('locale-btn');
  if (btn) btn.textContent = LOCALE_NAMES[_locale] || _locale;
}

export function initLocale() {
  const stored = storage.getLocale();
  _locale = SUPPORTED.includes(stored) ? stored : DEFAULT_LOCALE;
  document.documentElement.setAttribute('lang', _locale);
}

// ---- translations ----
const STRINGS = {
  en: {
    // auth / general
    'app.tagline': 'Plan and weigh your bikepacking & touring luggage, gram by gram.',
    'auth.signin': 'Sign in',
    'auth.signinTo': 'Sign in to your gear locker',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.remember': 'Remember me on this device',
    'auth.welcome': 'Welcome back!',
    'auth.signingIn': 'Signing in…',
    'auth.loginFailed': 'Login failed',
    'auth.signedOut': 'Signed out',
    'auth.signOut': 'Sign out',
    'auth.invalidCreds': 'Invalid login credentials',

    // nav
    'nav.inventory': 'Inventory',
    'nav.trips': 'Trips',
    'nav.retired': 'Retired',
    'nav.settings': 'Settings',

    // inventory view
    'inv.title': 'Inventory',
    'inv.sub': 'Your full gear locker',
    'inv.addItem': '+ Add item',
    'inv.categories': 'Categories',
    'inv.catDeleteHint': 'Deleting a category moves its items to Uncategorized.',
    'inv.catPlaceholder': 'New category name…',
    'inv.add': 'Add',
    'inv.uncategorized': 'Uncategorized',
    'inv.items': '{0} items · {1} total',
    'inv.itemsOne': '{0} item · {1} total',
    'inv.itemsZero': '{0} items · {1} total',
    'inv.empty.title': 'Your inventory is empty',
    'inv.empty.sub': 'Add your first piece of gear to start weighing your kit.',
    'inv.catDeleted': 'Category deleted',
    'inv.catAdded': 'Category added',
    'inv.catRenamed': 'Category renamed',
    'inv.itemAdded': 'Item added',
    'inv.itemUpdated': 'Item updated',

    // item form
    'item.name': 'Name',
    'item.namePh': 'e.g. Tent, Sleeping bag, Stove',
    'item.description': 'Description',
    'item.descPh': 'Optional notes',
    'item.weightKg': 'Weight (kg)',
    'item.category': 'Category',
    'item.color': 'Row color',
    'item.consumable': 'Consumable (food, fuel, soap — counted separately in base weight)',
    'item.add': 'Add item',
    'item.edit': 'Edit item',
    'item.nameRequired': 'Name is required',
    'item.weightRequired': 'Enter a valid weight',

    // category actions
    'cat.rename': 'Rename category',
    'cat.renameTo': 'Rename "{0}" to:',
    'cat.renameBtn': 'Rename',
    'cat.delete': 'Delete category',
    'cat.deleteConfirm': 'Delete the "{0}" category? Its items will move to Uncategorized.',
    'cat.deleteBtn': 'Delete',
    'cat.nameRequired': 'Name is required',
    'cat.save': 'Save',

    // item actions
    'act.edit': 'Edit',
    'act.retire': 'Retire',
    'act.deleteForever': 'Delete forever',
    'act.restore': 'Restore',
    'act.add': 'Add item to this category',
    'act.addToTrip': 'Add to trip',

    // retired view
    'retired.title': 'Retired',
    'retired.sub': 'Gear you\'ve set aside but want to keep on record',
    'retired.gear': 'Retired gear',
    'retired.empty.title': 'No retired items',
    'retired.empty.sub': 'Retired gear will show up here. Retiring hides an item from your inventory without deleting it.',
    'retired.restored': '"{0}" restored',
    'retired.deleted': 'Item deleted',

    // trips list
    'trips.title': 'Trips',
    'trips.sub': 'Plan, weigh and pack your adventures',
    'trips.new': '+ New trip',
    'trips.items': '{0} items',
    'trips.total': '{0} total',
    'trips.base': '{0} base',
    'trips.empty.title': 'No trips yet',
    'trips.empty.sub': 'Create a trip, then drag gear from your inventory to plan your loadout.',
    'trips.back': '← Trips',
    'trips.editDetails': 'Edit details',
    'trips.deleteTrip': 'Delete trip',
    'trips.share': 'Share',
    'trips.created': 'Trip created',
    'trips.updated': 'Trip updated',
    'trips.deleted': 'Trip deleted',
    'trips.duplicated': 'Trip duplicated',
    'trips.duplicate': 'Duplicate',

    // trip form
    'tripform.name': 'Trip name',
    'tripform.namePh': 'e.g. Coast-to-coast tour',
    'tripform.start': 'Start date',
    'tripform.end': 'End date',
    'tripform.new': 'New trip',
    'tripform.edit': 'Edit trip',
    'tripform.duplicate': 'Duplicate trip',
    'tripform.create': 'Create',
    'tripform.nameRequired': 'Trip name is required',

    // trip editor
    'te.inventory': 'Inventory',
    'te.newItem': '+ New item',
    'te.dragHint': 'Drag items into your trip on the right.',
    'te.packingList': 'Packing list',
    'te.noItems': 'Drag items from your inventory to start packing. ✦',
    'te.itemCount': '{0} items',
    'te.alreadyInTrip': 'Already in this trip',
    'te.addedToTrip': 'Added to trip',
    'te.removedFromTrip': 'Removed from trip',

    // trip item controls
    'ti.dragReorder': 'Drag to reorder',
    'ti.worn': 'Worn (not in pack)',
    'ti.packed': 'Packed',
    'ti.quantity': 'Quantity',
    'ti.remove': 'Remove from trip',
    'ti.decrease': 'Decrease',
    'ti.increase': 'Increase',
    'ti.notWorn': 'Not worn',
    'ti.notPacked': 'Not packed',

    // trip delete
    'tripDel.title': 'Delete trip',
    'tripDel.confirm': 'Delete the trip "{0}"? Its packing list is removed (inventory items are kept).',
    'tripDel.btn': 'Delete',

    // statistics
    'stats.title': 'Trip statistics',
    'stats.total': 'Total weight',
    'stats.base': 'Base weight',
    'stats.consumable': 'Consumable',
    'stats.worn': 'Worn',
    'stats.byCat': 'Weight by category',
    'stats.noItems': 'No items yet.',

    // share
    'share.tag': 'Shared trip',
    'share.loading': 'Loading trip…',
    'share.unavailable': 'Trip unavailable',
    'share.notShared': 'This trip is not shared, or the link is incorrect.',
    'share.loadError': 'Could not load the trip.',
    'share.noItems': 'This trip has no items yet.',
    'share.modalTitle': 'Share "{0}"',
    'share.enable': 'Allow anyone with the link to view this trip (read-only)',
    'share.linkLabel': 'Share this link:',
    'share.copy': 'Copy',
    'share.copied': 'Link copied to clipboard',
    'share.copyFailed': 'Copy failed — select and copy manually',
    'share.linkHint': 'The link works without an account. Uncheck above to revoke access.',
    'share.enabled': 'Sharing enabled',
    'share.disabled': 'Sharing disabled',
    'share.done': 'Done',

    // common
    'common.cancel': 'Cancel',
    'common.copySuffix': '(copy)',
    'common.save': 'Save',
    'common.add': 'Add',
    'common.delete': 'Delete',
    'common.confirm': 'Confirm',
    'common.areYouSure': 'Are you sure?',
    'common.loading': 'Loading…',
    'common.ready': 'Ready',
    'common.connected': 'Connected',
    'common.errorLoadingData': 'Error loading data',

    // footer
    'footer.tagline': 'GramCounter · gram by gram',

    // date format
    'date.noDates': 'No dates set',
    'date.range': '{0} → {1}',

    // units
    'unit.kg': 'kg',

    // settings
    'settings.title': 'Settings',
    'settings.sub': 'Account preferences',
    'settings.account': 'Account',
    'settings.signedInAs': 'Signed in as',
    'settings.changePassword': 'Change password',
    'settings.currentPassword': 'Current password',
    'settings.confirmCurrent': 'Confirm current password',
    'settings.newPassword': 'New password',
    'settings.passwordHint': 'Minimum 6 characters. Must differ from the current password.',
    'settings.passwordsDontMatch': 'The two current passwords don\'t match',
    'settings.passwordTooShort': 'New password must be at least 6 characters',
    'settings.passwordSameAsOld': 'New password must be different from the current one',
    'settings.passwordChanged': 'Password changed',

    // trip groups
    'trips.future': 'Future trips',
    'trips.inProgress': 'In progress',
    'trips.past': 'Past trips',
    'trips.noDates': 'Without dates',
  },

  bg: {
    // auth / general
    'app.tagline': 'Планирай и претегли багажа за велопътешествията, грам по грам.',
    'auth.signin': 'Вход',
    'auth.signinTo': 'Влез в твоя инвентар',
    'auth.email': 'Имейл',
    'auth.password': 'Парола',
    'auth.remember': 'Запомни ме на това устройство',
    'auth.welcome': 'Добре дошли!',
    'auth.signingIn': 'Влизане…',
    'auth.loginFailed': 'Входът неуспешен',
    'auth.signedOut': 'Излязохте',
    'auth.signOut': 'Изход',
    'auth.invalidCreds': 'Грешен имейл или парола',

    // nav
    'nav.inventory': 'Инвентар',
    'nav.trips': 'Пътувания',
    'nav.retired': 'Архив',
    'nav.settings': 'Настройки',

    // inventory view
    'inv.title': 'Инвентар',
    'inv.sub': 'Целият ти инвентар',
    'inv.addItem': '+ Добави',
    'inv.categories': 'Категории',
    'inv.catDeleteHint': 'Изтриването на категория премества елементите в Без категория.',
    'inv.catPlaceholder': 'Име на нова категория…',
    'inv.add': 'Добави',
    'inv.uncategorized': 'Без категория',
    'inv.items': '{0} ел. · {1} общо',
    'inv.itemsOne': '{0} ел. · {1} общо',
    'inv.itemsZero': '{0} ел. · {1} общо',
    'inv.empty.title': 'Инвентарът е празен',
    'inv.empty.sub': 'Добави първата си екипировка, за да започнеш да теглиш.',
    'inv.catDeleted': 'Категорията е изтрита',
    'inv.catAdded': 'Категорията е добавена',
    'inv.catRenamed': 'Категорията е преименувана',
    'inv.itemAdded': 'Елементът е добавен',
    'inv.itemUpdated': 'Елементът е обновен',

    // item form
    'item.name': 'Име',
    'item.namePh': 'напр. Палатка, Спален чувал, Горелка',
    'item.description': 'Описание',
    'item.descPh': 'По желание',
    'item.weightKg': 'Тегло (kg)',
    'item.category': 'Категория',
    'item.color': 'Цвят на реда',
    'item.consumable': 'Консуматив (храна, газ, сапун — отделно в базовото тегло)',
    'item.add': 'Добави елемент',
    'item.edit': 'Редактирай елемент',
    'item.nameRequired': 'Името е задължително',
    'item.weightRequired': 'Въведи валидно тегло',

    // category actions
    'cat.rename': 'Преименувай',
    'cat.renameTo': 'Преименувай "{0}" на:',
    'cat.renameBtn': 'Преименувай',
    'cat.delete': 'Изтрий категория',
    'cat.deleteConfirm': 'Изтриване на категория "{0}"? Елементите ще отидат в Без категория.',
    'cat.deleteBtn': 'Изтрий',
    'cat.nameRequired': 'Името е задължително',
    'cat.save': 'Запази',

    // item actions
    'act.edit': 'Редактирай',
    'act.retire': 'Архивирай',
    'act.deleteForever': 'Изтрий завинаги',
    'act.restore': 'Възстанови',
    'act.add': 'Добави елемент в категорията',
    'act.addToTrip': 'Добави в пътуване',

    // retired view
    'retired.title': 'Архив',
    'retired.sub': 'Екипировка, която си прибрал, но искаш да запазиш',
    'retired.gear': 'Архивирана екипировка',
    'retired.empty.title': 'Няма архивирани елементи',
    'retired.empty.sub': 'Архивираната екипировка ще се показва тук. Архивирането скрива елемент без да го изтрива.',
    'retired.restored': '"{0}" възстановен',
    'retired.deleted': 'Елементът е изтрит',

    // trips list
    'trips.title': 'Пътувания',
    'trips.sub': 'Планирай, тегли и пакетирай приключенията си',
    'trips.new': '+ Ново',
    'trips.items': '{0} ел.',
    'trips.total': '{0} общо',
    'trips.base': '{0} базово',
    'trips.empty.title': 'Няма пътувания',
    'trips.empty.sub': 'Създай пътуване, после влачи екипировка от инвентара.',
    'trips.back': '← Пътувания',
    'trips.editDetails': 'Детайли',
    'trips.deleteTrip': 'Изтрий',
    'trips.share': 'Сподели',
    'trips.created': 'Пътуването е създадено',
    'trips.updated': 'Пътуването е обновено',
    'trips.deleted': 'Пътуването е изтрито',
    'trips.duplicated': 'Пътуването е дублирано',
    'trips.duplicate': 'Дублирай',

    // trip form
    'tripform.name': 'Име на пътуване',
    'tripform.namePh': 'напр. Крайбрежно пътешествие',
    'tripform.start': 'Начална дата',
    'tripform.end': 'Крайна дата',
    'tripform.new': 'Ново пътуване',
    'tripform.edit': 'Редактирай пътуване',
    'tripform.duplicate': 'Дублирай пътуване',
    'tripform.create': 'Създай',
    'tripform.nameRequired': 'Името е задължително',

    // trip editor
    'te.inventory': 'Инвентар',
    'te.newItem': '+ Нов',
    'te.dragHint': 'Влачи елементи в пътуването вдясно.',
    'te.packingList': 'Списък за пакетиране',
    'te.noItems': 'Влачи елементи от инвентара, за да започнеш. ✦',
    'te.itemCount': '{0} ел.',
    'te.alreadyInTrip': 'Вече в пътуването',
    'te.addedToTrip': 'Добавено в пътуването',
    'te.removedFromTrip': 'Премахнато от пътуването',

    // trip item controls
    'ti.dragReorder': 'Влачи за пренареждане',
    'ti.worn': 'Върху мен (не в багажа)',
    'ti.packed': 'Опаковано',
    'ti.quantity': 'Количество',
    'ti.remove': 'Премахни от пътуването',
    'ti.decrease': 'Намали',
    'ti.increase': 'Увеличи',
    'ti.notWorn': 'Не е върху мен',
    'ti.notPacked': 'Не е опаковано',

    // trip delete
    'tripDel.title': 'Изтрий пътуване',
    'tripDel.confirm': 'Изтриване на пътуване "{0}"? Списъкът се премахва (инвентарът се запазва).',
    'tripDel.btn': 'Изтрий',

    // statistics
    'stats.title': 'Статистика',
    'stats.total': 'Общо тегло',
    'stats.base': 'Базово тегло',
    'stats.consumable': 'Консуматив',
    'stats.worn': 'Върху мен',
    'stats.byCat': 'Тегло по категории',
    'stats.noItems': 'Няма елементи.',

    // share
    'share.tag': 'Споделено пътуване',
    'share.loading': 'Зареждане…',
    'share.unavailable': 'Пътуването не е достъпно',
    'share.notShared': 'Това пътуване не е споделено или линкът е грешен.',
    'share.loadError': 'Не може да се зареди пътуването.',
    'share.noItems': 'Това пътуване няма елементи.',
    'share.modalTitle': 'Сподели "{0}"',
    'share.enable': 'Позволи на всички с линка да виждат пътуването (само четене)',
    'share.linkLabel': 'Сподели този линк:',
    'share.copy': 'Копирай',
    'share.copied': 'Линкът е копиран',
    'share.copyFailed': 'Копирането неуспешно — маркирай и копирай ръчно',
    'share.linkHint': 'Линкът работи без регистрация. Махни отметката, за да спреш достъпа.',
    'share.enabled': 'Споделянето е включено',
    'share.disabled': 'Споделянето е спряно',
    'share.done': 'Готово',

    // common
    'common.cancel': 'Отказ',
    'common.copySuffix': '(копие)',
    'common.save': 'Запази',
    'common.add': 'Добави',
    'common.delete': 'Изтрий',
    'common.confirm': 'Потвърди',
    'common.areYouSure': 'Сигурен ли си?',
    'common.loading': 'Зареждане…',
    'common.ready': 'Готово',
    'common.connected': 'Свързано',
    'common.errorLoadingData': 'Грешка при зареждане',

    // footer
    'footer.tagline': 'GramCounter · грам по грам',

    // date format
    'date.noDates': 'Без дати',
    'date.range': '{0} → {1}',

    // units
    'unit.kg': 'кг',

    // settings
    'settings.title': 'Настройки',
    'settings.sub': 'Настройки на профила',
    'settings.account': 'Профил',
    'settings.signedInAs': 'Влезли сте като',
    'settings.changePassword': 'Смяна на паролата',
    'settings.currentPassword': 'Текуща парола',
    'settings.confirmCurrent': 'Потвърди текуща парола',
    'settings.newPassword': 'Нова парола',
    'settings.passwordHint': 'Минимум 6 символа. Трябва да се различава от текущата.',
    'settings.passwordsDontMatch': 'Двете текущи пароли не съвпадат',
    'settings.passwordTooShort': 'Новата парола трябва да е поне 6 символа',
    'settings.passwordSameAsOld': 'Новата парола трябва да се различава от текущата',
    'settings.passwordChanged': 'Паролата е сменена',

    // trip groups
    'trips.future': 'Бъдещи пътувания',
    'trips.inProgress': 'В ход',
    'trips.past': 'Минали пътувания',
    'trips.noDates': 'Без дати',
  },
};

// ---- core translate function ----
/**
 * Translate a key with optional placeholder values.
 *   t('trips.items', 5)         → "5 items" (en)
 *   t('stats.total')             → "Total weight"
 * Placeholders use {0}, {1}, …
 */
export function t(key, ...args) {
  const table = STRINGS[_locale] || STRINGS[DEFAULT_LOCALE];
  let s = table[key];
  if (s == null) s = STRINGS[DEFAULT_LOCALE][key];
  if (s == null) return key; // fallback: show the key
  if (args.length) {
    s = s.replace(/\{(\d+)\}/g, (m, i) => (args[i] != null ? String(args[i]) : m));
  }
  return s;
}

// ---- locale display names (for the switcher) ----
export const LOCALE_NAMES = {
  en: 'EN',
  bg: 'БГ',
};
