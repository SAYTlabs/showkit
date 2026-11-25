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
  if (mod.locked || mod._editor?.locked) _editor.locked = true;
  const gid = typeof mod.groupId === 'string' && mod.groupId
    ? mod.groupId
    : (typeof mod._editor?.groupId === 'string' && mod._editor.groupId ? mod._editor.groupId : null);
  if (gid) _editor.groupId = gid;

  const out = { kind, cfg, _editor };
  if (mod.id !== undefined) out.id = mod.id;
  if (mod.locked || mod._editor?.locked) out.locked = true;
  if (gid) out.groupId = gid;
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
  delete snap.locked;
  delete snap.groupId;
  if (snap._editor && snap._editor.locked) delete snap._editor.locked;
  if (snap._editor && snap._editor.groupId) delete snap._editor.groupId;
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

  if (isHoriz) {
    const margin = 40;
    const usableW = Math.max(120, stageW - margin * 2);
    const minGap = 16;
    const totalW = sorted.reduce((acc, s) => acc + s.w, 0);
    const neededMin = totalW + (sorted.length - 1) * minGap;

    if (neededMin > usableW) {
      const gap = Math.max(8, Math.min(minGap, Math.floor((usableW - sorted.length * 60) / Math.max(1, sorted.length - 1))));
      const availW = Math.max(sorted.length * 40, usableW - (sorted.length - 1) * gap);
      const minW = Math.min(80, Math.floor(availW / sorted.length));
      const scale = availW / Math.max(1, totalW);
      let assignedW = 0;
      sorted.forEach((s, idx) => {
        const nextW = idx === sorted.length - 1
          ? Math.max(minW, availW - assignedW)
          : Math.max(minW, Math.round(s.w * scale));
        s.w = nextW;
        assignedW += nextW;
      });
      if (assignedW > availW) {
        let excess = assignedW - availW;
        for (let i = sorted.length - 1; i >= 0 && excess > 0; i--) {
          const canTrim = Math.max(0, sorted[i].w - minW);
          const trim = Math.min(canTrim, excess);
          sorted[i].w -= trim;
          excess -= trim;
        }
      }
      let cursor = margin;
      sorted.forEach((s) => {
        s.x = Math.round(cursor);
        cursor += s.w + gap;
      });
    } else if (sorted.length === 2) {
      const gap = Math.max(minGap, Math.round((usableW - totalW) / 3));
      sorted[0].x = margin + gap;
      sorted[1].x = stageW - margin - gap - sorted[1].w;
    } else {
      let minStart = Math.max(margin, Math.min(...sorted.map((s) => s.x)));
      let maxEnd = Math.min(stageW - margin, Math.max(...sorted.map((s) => s.x + s.w)));
      if (maxEnd - minStart < totalW + (sorted.length - 1) * 8) {
        minStart = margin;
        maxEnd = stageW - margin;
      }
      const gap = (maxEnd - minStart - totalW) / (sorted.length - 1);
      let cursor = minStart;
      sorted.forEach((s) => {
        s.x = Math.round(cursor);
        cursor += s.w + gap;
      });
    }
  } else {
    const topPad = 68;
    const botPad = 40;
    const usableH = Math.max(100, stageH - topPad - botPad);
    const minGap = 12;
    const totalH = sorted.reduce((acc, s) => acc + s.h, 0);
    const neededMin = totalH + (sorted.length - 1) * minGap;

    if (neededMin > usableH) {
      const gap = Math.max(6, Math.min(minGap, Math.floor((usableH - sorted.length * 36) / Math.max(1, sorted.length - 1))));
      const availH = Math.max(sorted.length * 28, usableH - (sorted.length - 1) * gap);
      const minH = Math.min(44, Math.floor(availH / sorted.length));
      const scale = availH / Math.max(1, totalH);
      let assignedH = 0;
      sorted.forEach((s, idx) => {
        const nextH = idx === sorted.length - 1
          ? Math.max(minH, availH - assignedH)
          : Math.max(minH, Math.round(s.h * scale));
        s.h = nextH;
        assignedH += nextH;
      });
      if (assignedH > availH) {
        let excess = assignedH - availH;
        for (let i = sorted.length - 1; i >= 0 && excess > 0; i--) {
          const canTrim = Math.max(0, sorted[i].h - minH);
          const trim = Math.min(canTrim, excess);
          sorted[i].h -= trim;
          excess -= trim;
        }
      }
      let cursor = topPad;
      sorted.forEach((s) => {
        s.y = Math.round(cursor);
        cursor += s.h + gap;
      });
    } else if (sorted.length === 2) {
      const gap = Math.max(minGap, Math.round((usableH - totalH) / 3));
      sorted[0].y = topPad + gap;
      sorted[1].y = stageH - botPad - gap - sorted[1].h;
    } else {
      let minStart = Math.max(topPad, Math.min(...sorted.map((s) => s.y)));
      let maxEnd = Math.min(stageH - botPad, Math.max(...sorted.map((s) => s.y + s.h)));
      if (maxEnd - minStart < totalH + (sorted.length - 1) * 8) {
        minStart = topPad;
        maxEnd = stageH - botPad;
      }
      const gap = (maxEnd - minStart - totalH) / (sorted.length - 1);
      let cursor = minStart;
      sorted.forEach((s) => {
        s.y = Math.round(cursor);
        cursor += s.h + gap;
      });
    }
  }

  sorted.forEach((s) => {
    s.x = Math.max(0, Math.min(stageW - s.w, s.x));
    s.y = Math.max(0, Math.min(stageH - s.h, s.y));
  });

  const byIdx = new Array(normalized.length);
  sorted.forEach((s) => {
    const { _idx, ...clean } = s;
    byIdx[_idx] = clean;
  });
  return byIdx;
}

/**
 * Computes equal-spacing snap coordinates and visual gap guides for a dragged
 * module rectangle relative to sibling module rectangles.
 * @param {{ x: number, y: number, w: number, h: number }} rect
 * @param {Array<{ x: number, y: number, w: number, h: number }>} others
 * @param {number} [threshold=6]
 * @returns {{ x: number|null, y: number|null, guides: Array<Object> }}
 */
export function computeEqualSpacingSnap(rect, others, threshold = 6) {
  const result = { x: null, y: null, guides: [] };
  if (!rect || !Array.isArray(others) || others.length < 2) return result;

  const rx = Number(rect.x) || 0;
  const ry = Number(rect.y) || 0;
  const rw = Math.max(1, Number(rect.w) || 40);
  const rh = Math.max(1, Number(rect.h) || 28);
  const rMidX = rx + rw / 2;
  const rMidY = ry + rh / 2;

  const boxes = others
    .filter((o) => o && typeof o.x === 'number' && typeof o.y === 'number')
    .map((o) => {
      const w = Math.max(1, Number(o.w) || 40);
      const h = Math.max(1, Number(o.h) || 28);
      return {
        l: o.x,
        r: o.x + w,
        t: o.y,
        b: o.y + h,
        w,
        h,
        cx: o.x + w / 2,
        cy: o.y + h / 2
      };
    });

  // 1) Horizontal equal spacing
  const horizCands = boxes
    .filter((b) => Math.min(ry + rh, b.b) - Math.max(ry, b.t) >= -40)
    .sort((a, b) => a.l - b.l);

  let bestDx = threshold + 0.01;
  let horizGuides = [];
  const leftOf = horizCands.filter((b) => b.r <= rMidX).sort((a, b) => b.r - a.r)[0];
  const rightOf = horizCands.find((b) => b.l >= rMidX);
  if (leftOf && rightOf && (rightOf.l - leftOf.r - rw) >= 8) {
    const targetX = Math.round((leftOf.r + rightOf.l - rw) / 2);
    const gap = Math.round(targetX - leftOf.r);
    const d = Math.abs(rx - targetX);
    if (gap >= 4 && d < bestDx) {
      bestDx = d;
      result.x = targetX;
      const gy = Math.round((Math.max(ry, leftOf.t, rightOf.t) + Math.min(ry + rh, leftOf.b, rightOf.b)) / 2) || Math.round(rMidY);
      horizGuides = [
        { axis: 'x', x1: leftOf.r, x2: targetX, y: gy, gap },
        { axis: 'x', x1: targetX + rw, x2: rightOf.l, y: gy, gap }
      ];
    }
  }
  for (let i = 0; i < horizCands.length - 1; i++) {
    const a = horizCands[i];
    const b = horizCands[i + 1];
    const gap = Math.round(b.l - a.r);
    if (gap < 4) continue;
    const tRight = Math.round(b.r + gap);
    const dRight = Math.abs(rx - tRight);
    if (dRight < bestDx) {
      bestDx = dRight;
      result.x = tRight;
      const gy = Math.round((a.cy + b.cy) / 2);
      horizGuides = [
        { axis: 'x', x1: a.r, x2: b.l, y: gy, gap },
        { axis: 'x', x1: b.r, x2: tRight, y: Math.round((b.cy + rMidY) / 2), gap }
      ];
    }
    const tLeft = Math.round(a.l - gap - rw);
    const dLeft = Math.abs(rx - tLeft);
    if (dLeft < bestDx) {
      bestDx = dLeft;
      result.x = tLeft;
      const gy = Math.round((a.cy + b.cy) / 2);
      horizGuides = [
        { axis: 'x', x1: tLeft + rw, x2: a.l, y: Math.round((rMidY + a.cy) / 2), gap },
        { axis: 'x', x1: a.r, x2: b.l, y: gy, gap }
      ];
    }
  }
  if (horizGuides.length) result.guides.push(...horizGuides);

  // 2) Vertical equal spacing
  const vertCands = boxes
    .filter((b) => Math.min(rx + rw, b.r) - Math.max(rx, b.l) >= -40)
    .sort((a, b) => a.t - b.t);

  let bestDy = threshold + 0.01;
  let vertGuides = [];
  const topOf = vertCands.filter((b) => b.b <= rMidY).sort((a, b) => b.b - a.b)[0];
  const botOf = vertCands.find((b) => b.t >= rMidY);
  if (topOf && botOf && (botOf.t - topOf.b - rh) >= 8) {
    const targetY = Math.round((topOf.b + botOf.t - rh) / 2);
    const gap = Math.round(targetY - topOf.b);
    const d = Math.abs(ry - targetY);
    if (gap >= 4 && d < bestDy) {
      bestDy = d;
      result.y = targetY;
      const gx = Math.round((Math.max(rx, topOf.l, botOf.l) + Math.min(rx + rw, topOf.r, botOf.r)) / 2) || Math.round(rMidX);
      vertGuides = [
        { axis: 'y', y1: topOf.b, y2: targetY, x: gx, gap },
        { axis: 'y', y1: targetY + rh, y2: botOf.t, x: gx, gap }
      ];
    }
  }
  for (let i = 0; i < vertCands.length - 1; i++) {
    const a = vertCands[i];
    const b = vertCands[i + 1];
    const gap = Math.round(b.t - a.b);
    if (gap < 4) continue;
    const tBot = Math.round(b.b + gap);
    const dBot = Math.abs(ry - tBot);
    if (dBot < bestDy) {
      bestDy = dBot;
      result.y = tBot;
      const gx = Math.round((a.cx + b.cx) / 2);
      vertGuides = [
        { axis: 'y', y1: a.b, y2: b.t, x: gx, gap },
        { axis: 'y', y1: b.b, y2: tBot, x: Math.round((b.cx + rMidX) / 2), gap }
      ];
    }
    const tTop = Math.round(a.t - gap - rh);
    const dTop = Math.abs(ry - tTop);
    if (dTop < bestDy) {
      bestDy = dTop;
      result.y = tTop;
      const gx = Math.round((a.cx + b.cx) / 2);
      vertGuides = [
        { axis: 'y', y1: tTop + rh, y2: a.t, x: Math.round((rMidX + a.cx) / 2), gap },
        { axis: 'y', y1: a.b, y2: b.t, x: gx, gap }
      ];
    }
  }
  if (vertGuides.length) result.guides.push(...vertGuides);

  return result;
}

/**
 * Manages deck-wide structural actions interleaved cleanly with per-slide canvas actions.
 * @param {number} [maxDeckEntries=25]
 */
export function createDeckUndoManager(maxDeckEntries = 25) {
  const undoStack = [];
  const redoStack = [];
  const cap = Math.max(1, maxDeckEntries | 0);
  const totalCap = Math.max(100, cap * 4);

  return {
    pushSlideAction(slideKey) {
      undoStack.push({ kind: 'slide', key: String(slideKey) });
      redoStack.length = 0;
      if (undoStack.length > totalCap) undoStack.splice(0, undoStack.length - totalCap);
    },
    pushDeckAction(beforeSnap, afterSnap, label = 'Struktur') {
      undoStack.push({
        kind: 'deck',
        before: deepClone(beforeSnap),
        after: deepClone(afterSnap),
        label: String(label || 'Struktur')
      });
      redoStack.length = 0;
      let deckCount = 0;
      for (let i = undoStack.length - 1; i >= 0; i--) {
        if (undoStack[i].kind === 'deck') {
          deckCount++;
          if (deckCount > cap) undoStack.splice(i, 1);
        }
      }
      if (undoStack.length > totalCap) undoStack.splice(0, undoStack.length - totalCap);
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    peekUndo: () => undoStack[undoStack.length - 1] || null,
    peekRedo: () => redoStack[redoStack.length - 1] || null,
    popUndo() {
      const entry = undoStack.pop() || null;
      if (entry) redoStack.push(entry);
      return entry;
    },
    popRedo() {
      const entry = redoStack.pop() || null;
      if (entry) undoStack.push(entry);
      return entry;
    },
    clear() {
      undoStack.length = 0;
      redoStack.length = 0;
    }
  };
}

export function normalizeSlideRefs(spec, refs) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  const seen = new Set();
  const out = [];
  (Array.isArray(refs) ? refs : []).forEach((r) => {
    if (!r || typeof r !== 'object') return;
    const ti = Number(r.ti);
    const si = Number(r.si);
    if (!Number.isInteger(ti) || !Number.isInteger(si)) return;
    if (ti < 0 || ti >= topics.length) return;
    const slides = topics[ti]?.slides;
    if (!Array.isArray(slides) || si < 0 || si >= slides.length) return;
    const key = `${ti}:${si}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ ti, si });
  });
  out.sort((a, b) => (a.ti - b.ti) || (a.si - b.si));
  return out;
}

export function reorderSlidesInSpec(spec, refs, toTi, toIndex) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  const dstTopic = topics[toTi];
  if (!dstTopic || !Array.isArray(dstTopic.slides)) return { movedCount: 0 };
  const ordered = normalizeSlideRefs(spec, refs);
  if (!ordered.length) return { movedCount: 0 };

  const movedSlides = ordered.map(({ ti, si }) => topics[ti].slides[si]);
  let insertIdx = Number.isFinite(toIndex) ? toIndex : dstTopic.slides.length;
  const shiftBefore = ordered.filter((r) => r.ti === toTi && r.si < insertIdx).length;
  insertIdx -= shiftBefore;

  for (let i = ordered.length - 1; i >= 0; i--) {
    const { ti, si } = ordered[i];
    topics[ti].slides.splice(si, 1);
  }

  insertIdx = Math.max(0, Math.min(dstTopic.slides.length, insertIdx));
  dstTopic.slides.splice(insertIdx, 0, ...movedSlides);

  for (let i = topics.length - 1; i >= 0 && topics.length > 1; i--) {
    if (topics[i] !== dstTopic && (!Array.isArray(topics[i].slides) || topics[i].slides.length === 0)) {
      topics.splice(i, 1);
    }
  }

  const nextTopicIdx = Math.max(0, topics.indexOf(dstTopic));
  const selectedKeys = movedSlides.map((_, idx) => `${nextTopicIdx}:${insertIdx + idx}`);
  return {
    movedCount: movedSlides.length,
    nextTopicIdx,
    nextSlideIdx: insertIdx,
    selectedKeys
  };
}

export function duplicateSlidesInSpec(spec, refs) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  const ordered = normalizeSlideRefs(spec, refs);
  if (!ordered.length) return { duplicatedCount: 0, selectedKeys: [] };

  const byTopic = new Map();
  ordered.forEach((r) => {
    if (!byTopic.has(r.ti)) byTopic.set(r.ti, []);
    byTopic.get(r.ti).push(r.si);
  });

  const topicIndices = [...byTopic.keys()].sort((a, b) => b - a);
  const selectedKeys = [];
  let duplicatedCount = 0;
  let firstNewTi = ordered[0].ti;
  let firstNewSi = ordered[0].si + 1;

  topicIndices.forEach((ti) => {
    const slides = topics[ti]?.slides;
    if (!Array.isArray(slides)) return;
    const sis = byTopic.get(ti).sort((a, b) => a - b);
    const insertAt = sis[sis.length - 1] + 1;
    const copies = sis.map((si) => {
      const copy = deepClone(slides[si]);
      copy.title = `${copy.title || 'Folie'} (Kopie)`;
      return copy;
    });
    slides.splice(insertAt, 0, ...copies);
    duplicatedCount += copies.length;
    copies.forEach((_, idx) => selectedKeys.push(`${ti}:${insertAt + idx}`));
    firstNewTi = ti;
    firstNewSi = insertAt;
  });

  return {
    duplicatedCount,
    nextTopicIdx: firstNewTi,
    nextSlideIdx: firstNewSi,
    selectedKeys
  };
}

export function deleteSlidesInSpec(spec, refs) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  const totalSlides = topics.reduce((acc, t) => acc + (Array.isArray(t?.slides) ? t.slides.length : 0), 0);
  const ordered = normalizeSlideRefs(spec, refs);
  if (!ordered.length) return { deletedCount: 0, blocked: false };
  if (ordered.length >= totalSlides) return { deletedCount: 0, blocked: true };

  const firstTi = ordered[0].ti;
  const firstSi = ordered[0].si;

  for (let i = ordered.length - 1; i >= 0; i--) {
    const { ti, si } = ordered[i];
    topics[ti].slides.splice(si, 1);
  }

  for (let i = topics.length - 1; i >= 0 && topics.length > 1; i--) {
    if (!Array.isArray(topics[i].slides) || topics[i].slides.length === 0) {
      topics.splice(i, 1);
    }
  }

  const nextTopicIdx = Math.max(0, Math.min(firstTi, topics.length - 1));
  const nextSlidesLen = topics[nextTopicIdx]?.slides?.length || 1;
  const nextSlideIdx = Math.max(0, Math.min(firstSi, nextSlidesLen - 1));
  return {
    deletedCount: ordered.length,
    blocked: false,
    nextTopicIdx,
    nextSlideIdx
  };
}
