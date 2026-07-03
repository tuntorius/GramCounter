// =====================================================================
// dragdrop.js — HTML5 drag & drop primitives.
// A module-level `currentDrag` holds the active payload because
// dataTransfer.getData() is unavailable during dragover (browser
// security), so drop-zones must inspect the in-flight payload to
// decide whether to allow a drop.
// =====================================================================

let currentDrag = null;

export function startDrag(payload) { currentDrag = payload; }
export function endDrag() { currentDrag = null; }
export function getDrag() { return currentDrag; }

/** Make an element a drag source. `handle` (optional) restricts the grab area. */
export function draggable(el, payload, handle) {
  if (handle) {
    // Handle-based dragging: the row is only draggable while the grab
    // started on the handle. We toggle the `draggable` attribute on
    // mousedown/mouseup because the native dragstart's `e.target` is the
    // draggable element itself (not the handle), so it can't be used to
    // tell where the grab began.
    el.setAttribute('draggable', 'false');
    const enable = () => el.setAttribute('draggable', 'true');
    const disable = () => el.setAttribute('draggable', 'false');
    handle.addEventListener('mousedown', enable);
    handle.addEventListener('mouseup', disable);
    // touch fallback: allow handle touch to enable dragging
    handle.addEventListener('touchstart', enable, { passive: true });
  } else {
    el.setAttribute('draggable', 'true');
  }

  el.addEventListener('dragstart', (e) => {
    // If a handle is in use but the attribute isn't enabled, cancel.
    if (handle && el.getAttribute('draggable') === 'false') { e.preventDefault(); return; }
    startDrag(payload);
    e.dataTransfer.effectAllowed = 'copyMove';
    try { e.dataTransfer.setData('application/json', JSON.stringify(payload)); } catch (_) {}
    el.classList.add('dragging');
  });
  el.addEventListener('dragend', () => {
    el.classList.remove('dragging');
    endDrag();
    if (handle) el.setAttribute('draggable', 'false');
  });
}

/**
 * Turn `el` into a drop zone.
 *  allowDrop(e) -> truthy to accept the in-flight payload
 *  onDrop(payload, e) -> handle the drop
 *  onDragOver(e), onDragEnter(e), onDragLeave(e) -> visual hooks
 */
export function dropzone(el, { allowDrop, onDrop, onDragOver, onDragEnter, onDragLeave } = {}) {
  el.addEventListener('dragover', (e) => {
    if (allowDrop && !allowDrop(e)) { e.dataTransfer.dropEffect = 'none'; return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    onDragOver?.(e);
  });
  el.addEventListener('dragenter', (e) => {
    if (allowDrop && !allowDrop(e)) return;
    onDragEnter?.(e);
  });
  el.addEventListener('dragleave', (e) => {
    onDragLeave?.(e);
  });
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const d = getDrag();
    if (!d) return;
    if (allowDrop && !allowDrop(e)) return;
    onDrop?.(d, e);
  });
}

/** Find the closest `.trip-item-row` (or `selector`) under the pointer,
 *  skipping the row currently being dragged. */
export function rowUnderPointer(e, selector = '.trip-item-row') {
  const els = document.elementsFromPoint(e.clientX, e.clientY);
  for (const elx of els) {
    const match = elx.matches?.(selector) ? elx : elx.closest?.(selector);
    if (match && !match.classList.contains('dragging')) return match;
  }
  return null;
}

/** Clear any insertion-indicator classes inside `container`. */
export function clearIndicators(container, cls = 'drop-before') {
  container.querySelectorAll('.' + cls).forEach(el => el.classList.remove(cls));
}
