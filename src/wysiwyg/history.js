/**
 * @file history.js: Pure, DOM-free helpers for lossless Undo/Redo snapshots,
 * clipboard copy/paste/duplicate, and scaled Fabric dimension calculation.
 */

/**
 * Deep-clones JSON-compatible data structures without mutating inputs.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function deepClone(value) {
  if (value == null) return value;
  return JSON.parse(JSON.stringify(value));
}

/**
 * Computes actual pixel dimensions from a Fabric object's base size and scale.
 * @param {{ width?: number, height?: number, scaleX?: number, scaleY?: number } | null | undefined} fabricObj
 * @returns {{ w: number, h: number }}
 */
export function calcScaledDimensions(fabricObj) {
  if (!fabricObj) return { w: 0, h: 0 };
  const w = Math.round((fabricObj.width || 0) * (fabricObj.scaleX || 1));
  const h = Math.round((fabricObj.height || 0) * (fabricObj.scaleY || 1));
  return { w, h };
}

/**
 * Extracts a pure serializable module snapshot ({ id, kind, cfg, _editor }).
 * @param {Object} mod
 * @returns {{ id?: string, kind: string, cfg: Object, _editor: { x: number, y: number, w: number, h: number } }}
 */
export function snapshotModule(mod) {
  const kind = mod.kind || mod.type;
  let cfg;
  if (mod.cfg && typeof mod.cfg === 'object') {
    cfg = deepClone(mod.cfg);
  } else {
    cfg = {};
    for (const k of Object.keys(mod)) {
      if (k === 'id' || k === 'kind' || k === 'type' || k === '_editor' || k === 'fabricObj') continue;
      cfg[k] = deepClone(mod[k]);
    }
  }

  let _editor;
  if (mod.fabricObj) {
    const dims = calcScaledDimensions(mod.fabricObj);
    _editor = {
      x: Math.round(mod.fabricObj.left ?? mod._editor?.x ?? 0),
      y: Math.round(mod.fabricObj.top ?? mod._editor?.y ?? 0),
      w: dims.w,
      h: dims.h
    };
  } else if (mod._editor) {
    _editor = {
      x: Math.round(mod._editor.x ?? 0),
      y: Math.round(mod._editor.y ?? 0),
      w: Math.round(mod._editor.w ?? 240),
      h: Math.round(mod._editor.h ?? 120)
    };
  } else {
    _editor = {
      x: Math.round(mod.x ?? 100),
      y: Math.round(mod.y ?? 100),
      w: Math.round(mod.w ?? 240),
      h: Math.round(mod.h ?? 120)
    };
  }

  const out = { kind, cfg, _editor };
  if (mod.id !== undefined) out.id = mod.id;
  return out;
}

/**
 * Creates a new immutable history state container.
 * @param {number} [maxEntries=50]
 * @returns {{ entries: Array, index: number, maxEntries: number }}
 */
export function createHistoryState(maxEntries = 50) {
  return { entries: [], index: -1, maxEntries: Math.max(1, maxEntries | 0) };
}

/**
 * Returns whether an undo step is currently available.
 * @param {{ entries: Array, index: number }} state
 * @returns {boolean}
 */
export function canUndo(state) {
  return !!(state && state.index > 0 && state.entries.length > 1);
}

/**
 * Returns whether a redo step is currently available.
 * @param {{ entries: Array, index: number }} state
 * @returns {boolean}
 */
export function canRedo(state) {
  return !!(state && state.index >= 0 && state.index < state.entries.length - 1);
}

/**
 * Pushes a deep-cloned snapshot onto the history stack, discarding any forward
 * redo branch after the current index and enforcing maxEntries.
 * @param {{ entries: Array, index: number, maxEntries: number }} state
 * @param {any} snapshot
 * @returns {{ entries: Array, index: number, maxEntries: number }}
 */
export function pushHistorySnapshot(state, snapshot) {
  const base = state || createHistoryState();
  const maxEntries = base.maxEntries || 50;
  const cloned = Array.isArray(snapshot)
    ? snapshot.map((item) => (item && (item.kind || item.type) ? snapshotModule(item) : deepClone(item)))
    : deepClone(snapshot);

  const nextEntries = base.entries.slice(0, base.index + 1);
  nextEntries.push(cloned);
  while (nextEntries.length > maxEntries) nextEntries.shift();

  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
    maxEntries
  };
}

/**
 * Moves one step backward in history without clearing the forward redo entries.
 * @param {{ entries: Array, index: number, maxEntries: number }} state
 * @returns {{ state: { entries: Array, index: number, maxEntries: number }, snapshot: any }}
 */
export function undoSnapshot(state) {
  if (!canUndo(state)) return { state, snapshot: null };
  const nextIndex = state.index - 1;
  const nextState = {
    entries: state.entries,
    index: nextIndex,
    maxEntries: state.maxEntries
  };
  return {
    state: nextState,
    snapshot: deepClone(state.entries[nextIndex])
  };
}

/**
 * Moves one step forward in history.
 * @param {{ entries: Array, index: number, maxEntries: number }} state
 * @returns {{ state: { entries: Array, index: number, maxEntries: number }, snapshot: any }}
 */
export function redoSnapshot(state) {
  if (!canRedo(state)) return { state, snapshot: null };
  const nextIndex = state.index + 1;
  const nextState = {
    entries: state.entries,
    index: nextIndex,
    maxEntries: state.maxEntries
  };
  return {
    state: nextState,
    snapshot: deepClone(state.entries[nextIndex])
  };
}

/**
 * Creates a deep-cloned clipboard payload preserving kind, cfg, and _editor bounds.
 * @param {Object | null | undefined} mod
 * @returns {{ kind: string, cfg: Object, _editor: { x: number, y: number, w: number, h: number } } | null}
 */
export function cloneModuleForClipboard(mod) {
  if (!mod || !(mod.kind || mod.type)) return null;
  const snap = snapshotModule(mod);
  delete snap.id;
  return snap;
}

/**
 * Creates a new module payload from a clipboard entry with a positional offset
 * while preserving full cfg and _editor.w / _editor.h.
 * @param {Object | null | undefined} clipboardMod
 * @param {number | { x?: number, y?: number }} [offset=20]
 * @param {string} [newId]
 * @returns {{ id?: string, kind: string, cfg: Object, _editor: { x: number, y: number, w: number, h: number } } | null}
 */
export function createPastedModule(clipboardMod, offset = 20, newId) {
  if (!clipboardMod || !(clipboardMod.kind || clipboardMod.type)) return null;
  const base = cloneModuleForClipboard(clipboardMod);
  const dx = typeof offset === 'number' ? offset : (offset?.x ?? 20);
  const dy = typeof offset === 'number' ? offset : (offset?.y ?? 20);
  base._editor = {
    x: Math.round(base._editor.x + dx),
    y: Math.round(base._editor.y + dy),
    w: base._editor.w,
    h: base._editor.h
  };
  if (newId !== undefined && newId !== null) base.id = newId;
  return base;
}

/**
 * Computes aligned bounds `{ x, y, w, h }` on the 960x540 stage without mutating input.
 * @param {{ x?: number, y?: number, w?: number, h?: number } | null | undefined} bounds
 * @param {'left'|'center'|'right'|'top'|'middle'|'bottom'|'fullWidth'} alignKind
 * @param {number} [stageW=960]
 * @param {number} [stageH=540]
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function alignModuleBounds(bounds, alignKind, stageW = 960, stageH = 540) {
  let x = Math.round(bounds?.x ?? 40);
  let y = Math.round(bounds?.y ?? 28);
  let w = Math.max(40, Math.round(bounds?.w ?? 200));
  const h = Math.max(28, Math.round(bounds?.h ?? 100));

  switch (alignKind) {
    case 'left':
      x = 40;
      break;
    case 'center':
      x = Math.round((stageW - w) / 2);
      break;
    case 'right':
      x = Math.round(stageW - 40 - w);
      break;
    case 'top':
      y = 28;
      break;
    case 'middle':
      y = Math.round((stageH - h) / 2);
      break;
    case 'bottom':
      y = Math.round(stageH - 40 - h);
      break;
    case 'fullWidth':
      x = 40;
      w = Math.max(40, Math.round(stageW - 80));
      break;
    default:
      break;
  }

  return { x, y, w, h };
}

/**
 * Returns a shallow-reordered copy of `items` moving the element at `index`
 * in Z-order (`'front'`, `'back'`, `'forward'`, `'backward'`).
 * @template T
 * @param {T[]} items
 * @param {number} index
 * @param {'front'|'back'|'forward'|'backward'} direction
 * @returns {T[]}
 */
export function reorderModuleZ(items, index, direction) {
  if (!Array.isArray(items)) return [];
  const copy = items.slice();
  if (index < 0 || index >= copy.length || copy.length <= 1) return copy;

  let targetIdx = index;
  if (direction === 'front') targetIdx = copy.length - 1;
  else if (direction === 'back') targetIdx = 0;
  else if (direction === 'forward') targetIdx = Math.min(copy.length - 1, index + 1);
  else if (direction === 'backward') targetIdx = Math.max(0, index - 1);

  if (targetIdx === index) return copy;
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIdx, 0, moved);
  return copy;
}

/**
 * Evenly distributes an array of module bounds `{ id?, x, y, w, h }` along
 * `'horizontal'` or `'vertical'` axis without mutating the input array.
 * Returns a new array in the same order as `items` with updated `x`/`y`.
 * @param {Array<{ id?: string, x?: number, y?: number, w?: number, h?: number }>} items
 * @param {'horizontal'|'vertical'} [axis='horizontal']
 * @param {number} [stageW=960]
 * @param {number} [stageH=540]
 * @returns {Array<{ id?: string, x: number, y: number, w: number, h: number }>}
 */
export function distributeModuleBounds(items, axis = 'horizontal', stageW = 960, stageH = 540) {
  if (!Array.isArray(items)) return [];
  const normalized = items.map((it, idx) => ({
    ...it,
    _idx: idx,
    x: Math.round(it?.x ?? 40),
    y: Math.round(it?.y ?? 68),
    w: Math.max(40, Math.round(it?.w ?? 200)),
    h: Math.max(28, Math.round(it?.h ?? 100))
  }));
  if (normalized.length < 2) {
    return normalized.map(({ _idx, ...rest }) => rest);
  }

  const isHoriz = axis !== 'vertical';
  const sorted = normalized.slice().sort((a, b) => (isHoriz ? a.x - b.x : a.y - b.y) || (a._idx - b._idx));

  if (sorted.length === 2) {
    if (isHoriz) {
      const usableW = stageW - 80;
      const gap = Math.max(16, Math.round((usableW - sorted[0].w - sorted[1].w) / 3));
      sorted[0].x = 40 + gap;
      sorted[1].x = Math.max(sorted[0].x + sorted[0].w + 12, stageW - 40 - gap - sorted[1].w);
    } else {
      const topPad = 68;
      const botPad = 40;
      const usableH = stageH - topPad - botPad;
      const gap = Math.max(12, Math.round((usableH - sorted[0].h - sorted[1].h) / 3));
      sorted[0].y = topPad + gap;
      sorted[1].y = Math.max(sorted[0].y + sorted[0].h + 10, stageH - botPad - gap - sorted[1].h);
    }
  } else {
    if (isHoriz) {
      let minStart = Math.min(...sorted.map((s) => s.x));
      let maxEnd = Math.max(...sorted.map((s) => s.x + s.w));
      const totalSize = sorted.reduce((acc, s) => acc + s.w, 0);
      if (maxEnd - minStart < totalSize + (sorted.length - 1) * 8) {
        minStart = 40;
        maxEnd = stageW - 40;
      }
      const gap = (maxEnd - minStart - totalSize) / (sorted.length - 1);
      let cursor = minStart;
      sorted.forEach((s) => {
        s.x = Math.round(cursor);
        cursor += s.w + gap;
      });
    } else {
      let minStart = Math.min(...sorted.map((s) => s.y));
      let maxEnd = Math.max(...sorted.map((s) => s.y + s.h));
      const totalSize = sorted.reduce((acc, s) => acc + s.h, 0);
      if (maxEnd - minStart < totalSize + (sorted.length - 1) * 8) {
        minStart = 68;
        maxEnd = stageH - 40;
      }
      const gap = (maxEnd - minStart - totalSize) / (sorted.length - 1);
      let cursor = minStart;
      sorted.forEach((s) => {
        s.y = Math.round(cursor);
        cursor += s.h + gap;
      });
    }
  }

  const byIdx = new Array(normalized.length);
  sorted.forEach((s) => {
    const { _idx, ...clean } = s;
    byIdx[_idx] = clean;
  });
  return byIdx;
}
