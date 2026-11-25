/**
 * @file src/sdk/layouts.js: Semantische, ueberlappungsfreie 960x540-Layout-Presets
 * fuer das ShowKit LLM-SDK. LLMs waehlen ein semantisches Layout statt Pixel-Koordinaten
 * zu raten; optionale manuelle Boxen werden automatisch auf sichere Buehnen-Grenzen geklemmt.
 */

export const STAGE_W = 960;
export const STAGE_H = 540;
export const SAFE_X = 40;
export const SAFE_W = 880;
export const SAFE_TOP = 76;
export const SAFE_HERO_TOP = 136;
export const SAFE_BOTTOM = 514;
export const FOOT_HEIGHT = 32;
export const COL_GAP = 24;
export const ROW_GAP = 18;

export const LAYOUT_PRESETS = [
  {
    id: 'flow',
    name: 'Auto-Flow',
    description: 'Responsives Flow-Layout ohne feste Boxen (ShowKit Auto-Fit skaliert automatisch).'
  },
  {
    id: 'hero',
    name: 'Hero / Titelfolie',
    description: 'Zentrierte Titelfolie oder Kapitel-Trenner mit Kicker, Untertitel und optionalen Tags/KPIs.'
  },
  {
    id: 'single',
    name: 'Fokus (Vollbreite)',
    description: 'Ein grosses Hauptelement (Chart, Tabelle, Pricing, Funnel, Timeline) auf voller Breite.'
  },
  {
    id: 'two-col',
    name: '2 Spalten (50 / 50)',
    description: 'Zwei gleich breite Spalten nebeneinander, z. B. Text links und Panel/Liste/Chart rechts.'
  },
  {
    id: 'chart-left',
    name: 'Visual links + Insights rechts (60 / 40)',
    description: 'Grosses Diagramm/Tabelle links (524 px) und Kernaussagen/Panel/Callout rechts (332 px).'
  },
  {
    id: 'chart-right',
    name: 'Insights links + Visual rechts (40 / 60)',
    description: 'Kernaussagen/Panel links (332 px) und grosses Diagramm/Tabelle rechts (524 px).'
  },
  {
    id: 'kpi-top',
    name: 'KPI-Leiste oben + Hauptinhalt unten',
    description: 'Kennzahlen-Streifen oben (118 px hoch) und darunter 1 grosses Chart/Tabelle oder 2 Spalten.'
  },
  {
    id: 'three-col',
    name: '3 Spalten (33 / 33 / 33)',
    description: 'Drei ausgewogene Spalten nebeneinander (z. B. 3 Panels, Callouts, Zitate oder Karten).'
  },
  {
    id: 'grid-2x2',
    name: '2x2 Raster (4 Kacheln)',
    description: 'Vier gleichmaessige Quadranten fuer Dashboards, 4 Saeulen oder Vergleiche.'
  }
];

const LAYOUT_PRESET_IDS = new Set(LAYOUT_PRESETS.map((p) => p.id));

const LAYOUT_ALIASES = {
  'auto': 'flow',
  'default': 'flow',
  'title': 'hero',
  'cover': 'hero',
  'section': 'hero',
  'full': 'single',
  'focus': 'single',
  '1-col': 'single',
  'two-column': 'two-col',
  'two-columns': 'two-col',
  '2-col': 'two-col',
  'split': 'two-col',
  'chart-insights': 'chart-left',
  'visual-left': 'chart-left',
  'visual-right': 'chart-right',
  'insights-chart': 'chart-right',
  'kpi-header': 'kpi-top',
  'dashboard': 'kpi-top',
  'three-column': 'three-col',
  'three-columns': 'three-col',
  '3-col': 'three-col',
  'grid': 'grid-2x2',
  '2x2': 'grid-2x2',
  'quad': 'grid-2x2'
};

/**
 * Loest einen Layout-Preset-Namen (inkl. gaengiger LLM-Aliase) auf eine gueltige Preset-ID auf.
 * @param {string|null|undefined} raw
 * @returns {string|null}
 */
export function resolveLayoutPresetId(raw) {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[_\s]+/g, '-');
  if (LAYOUT_PRESET_IDS.has(key)) return key;
  if (LAYOUT_ALIASES[key]) return LAYOUT_ALIASES[key];
  return null;
}

/**
 * Klemmt eine manuelle _editor-Box garantiert innerhalb der sicheren 960x540-Buehne.
 * @param {{ x?: number, y?: number, w?: number, h?: number }} box
 * @param {{ centered?: boolean }} [opts]
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function clampBoxToStage(box, opts = {}) {
  const minY = opts.centered ? 116 : 56;
  const maxRight = STAGE_W - 20;
  const maxBottom = STAGE_H - 18;
  const rawW = Number(box?.w);
  const rawH = Number(box?.h);
  const w = Math.round(Math.max(60, Math.min(maxRight - 20, Number.isFinite(rawW) && rawW > 0 ? rawW : 400)));
  const h = Math.round(Math.max(32, Math.min(maxBottom - minY, Number.isFinite(rawH) && rawH > 0 ? rawH : 160)));
  const rawX = Number(box?.x);
  const rawY = Number(box?.y);
  const x = Math.round(Math.max(20, Math.min(maxRight - w, Number.isFinite(rawX) ? rawX : SAFE_X)));
  const y = Math.round(Math.max(minY, Math.min(maxBottom - h, Number.isFinite(rawY) ? rawY : SAFE_TOP)));
  return { x, y, w, h };
}

function stackColumnBoxes(count, x, top, w, totalH, gap = ROW_GAP) {
  if (count <= 0) return [];
  if (count === 1) return [{ x: Math.round(x), y: Math.round(top), w: Math.round(w), h: Math.round(totalH) }];
  const usable = Math.max(count * 44, totalH - gap * (count - 1));
  const eachH = Math.floor(usable / count);
  return Array.from({ length: count }, (_, i) => ({
    x: Math.round(x),
    y: Math.round(top + i * (eachH + gap)),
    w: Math.round(w),
    h: Math.round(i === count - 1 ? Math.max(44, (top + totalH) - (top + i * (eachH + gap))) : eachH)
  }));
}

const VISUAL_HEAVY_TYPES = new Set(['chart', 'table', 'balanceSheet', 'pillars', 'image', 'video', 'funnel', 'compare', 'pricing', 'timeline', 'code']);

/**
 * Wendet ein semantisches Layout-Preset auf eine Folie an und erzeugt
 * garantierte, ueberlappungsfreie _editor-Boxen auf der 960x540-Buehne.
 * Mutiert die uebergebene Folie NICHT, sondern gibt eine tiefe Kopie zurueck.
 * @param {Object} slide
 * @param {string} [presetOverride]
 * @returns {Object}
 */
export function applySemanticLayout(slide, presetOverride = null, opts = {}) {
  const out = structuredClone(slide || { title: 'Folie', modules: [] });
  if (!Array.isArray(out.modules)) out.modules = [];

  const rawPreset = presetOverride || out.layoutPreset || (out.layout && out.layout !== 'canvas' && out.layout !== 'flow' ? out.layout : null);
  const preset = resolveLayoutPresetId(rawPreset);
  delete out.layoutPreset;

  if (!preset || preset === 'flow') {
    if (preset === 'flow') out.layout = 'flow';
    return out;
  }

  const mods = out.modules;
  const assignBox = (modIdx, box) => {
    const m = mods[modIdx];
    if (!m) return;
    if (!opts?.force && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number') {
      m._editor = { ...m._editor, ...clampBoxToStage(m._editor, { centered: !!out.centered }) };
    } else if (opts?.force && m._editor?.locked) {
      m._editor = { ...m._editor, ...clampBoxToStage(m._editor, { centered: !!out.centered }) };
    } else {
      m._editor = { ...(m._editor || {}), ...clampBoxToStage(box, { centered: !!out.centered }) };
    }
  };

  if (preset === 'hero') {
    out.centered = true;
    out.layout = 'canvas';
    const footIdxs = [];
    const bodyIdxs = [];
    mods.forEach((m, i) => {
      if (m && m.type === 'foot') footIdxs.push(i);
      else bodyIdxs.push(i);
    });
    const bottomLimit = footIdxs.length ? (SAFE_BOTTOM - FOOT_HEIGHT - 12) : SAFE_BOTTOM;
    const availH = Math.max(120, bottomLimit - SAFE_HERO_TOP);
    const bodyW = 740;
    const bodyX = Math.round((STAGE_W - bodyW) / 2);
    const bodyBoxes = stackColumnBoxes(bodyIdxs.length, bodyX, SAFE_HERO_TOP, bodyW, Math.min(availH, bodyIdxs.length * 116 + Math.max(0, bodyIdxs.length - 1) * ROW_GAP));
    bodyIdxs.forEach((mi, bi) => assignBox(mi, bodyBoxes[bi]));
    footIdxs.forEach((mi) => {
      assignBox(mi, { x: SAFE_X, y: SAFE_BOTTOM - FOOT_HEIGHT, w: SAFE_W, h: FOOT_HEIGHT });
    });
    return out;
  }

  out.layout = 'canvas';
  const footIdxs = [];
  const mainIdxs = [];
  mods.forEach((m, i) => {
    if (m && m.type === 'foot') footIdxs.push(i);
    else mainIdxs.push(i);
  });

  const topY = out.centered ? SAFE_HERO_TOP : SAFE_TOP;
  const bottomLimit = footIdxs.length ? (SAFE_BOTTOM - FOOT_HEIGHT - 12) : SAFE_BOTTOM;
  const availH = Math.max(140, bottomLimit - topY);

  if (preset === 'single') {
    const boxes = stackColumnBoxes(mainIdxs.length, SAFE_X, topY, SAFE_W, availH);
    mainIdxs.forEach((mi, bi) => assignBox(mi, boxes[bi]));
  } else if (preset === 'two-col') {
    const colW = Math.floor((SAFE_W - COL_GAP) / 2); // 428
    const leftIdxs = [];
    const rightIdxs = [];
    mainIdxs.forEach((mi, idx) => {
      if (idx % 2 === 0) leftIdxs.push(mi);
      else rightIdxs.push(mi);
    });
    if (mainIdxs.length === 1) {
      assignBox(mainIdxs[0], { x: SAFE_X, y: topY, w: SAFE_W, h: availH });
    } else {
      const lBoxes = stackColumnBoxes(leftIdxs.length, SAFE_X, topY, colW, availH);
      const rBoxes = stackColumnBoxes(rightIdxs.length, SAFE_X + colW + COL_GAP, topY, colW, availH);
      leftIdxs.forEach((mi, i) => assignBox(mi, lBoxes[i]));
      rightIdxs.forEach((mi, i) => assignBox(mi, rBoxes[i]));
    }
  } else if (preset === 'chart-left' || preset === 'chart-right') {
    const wideW = 524;
    const narrowW = SAFE_W - wideW - COL_GAP; // 332
    const wideX = preset === 'chart-left' ? SAFE_X : (SAFE_X + narrowW + COL_GAP);
    const narrowX = preset === 'chart-left' ? (SAFE_X + wideW + COL_GAP) : SAFE_X;

    if (mainIdxs.length === 1) {
      assignBox(mainIdxs[0], { x: SAFE_X, y: topY, w: SAFE_W, h: availH });
    } else {
      // Waehle das erste visuelle Modul fuer die breite Spalte (sonst Modul 0)
      let primaryIdxPos = mainIdxs.findIndex((mi) => VISUAL_HEAVY_TYPES.has(mods[mi]?.type));
      if (primaryIdxPos < 0) primaryIdxPos = 0;
      const primaryModIdx = mainIdxs[primaryIdxPos];
      const sideModIdxs = mainIdxs.filter((_, p) => p !== primaryIdxPos);
      assignBox(primaryModIdx, { x: wideX, y: topY, w: wideW, h: availH });
      const sideBoxes = stackColumnBoxes(sideModIdxs.length, narrowX, topY, narrowW, availH);
      sideModIdxs.forEach((mi, i) => assignBox(mi, sideBoxes[i]));
    }
  } else if (preset === 'kpi-top') {
    if (mainIdxs.length === 1) {
      assignBox(mainIdxs[0], { x: SAFE_X, y: topY, w: SAFE_W, h: Math.min(180, availH) });
    } else {
      let topPos = mainIdxs.findIndex((mi) => mods[mi]?.type === 'kpiCards' || mods[mi]?.type === 'tags' || mods[mi]?.type === 'callout');
      if (topPos < 0) topPos = 0;
      const topModIdx = mainIdxs[topPos];
      const restIdxs = mainIdxs.filter((_, p) => p !== topPos);
      const kpiH = Math.min(126, Math.round(availH * 0.30));
      assignBox(topModIdx, { x: SAFE_X, y: topY, w: SAFE_W, h: kpiH });

      const restTop = topY + kpiH + ROW_GAP;
      const restH = Math.max(120, bottomLimit - restTop);
      if (restIdxs.length === 1) {
        assignBox(restIdxs[0], { x: SAFE_X, y: restTop, w: SAFE_W, h: restH });
      } else {
        const colW = Math.floor((SAFE_W - COL_GAP) / 2);
        const lIdxs = restIdxs.filter((_, i) => i % 2 === 0);
        const rIdxs = restIdxs.filter((_, i) => i % 2 === 1);
        const lBoxes = stackColumnBoxes(lIdxs.length, SAFE_X, restTop, colW, restH);
        const rBoxes = stackColumnBoxes(rIdxs.length, SAFE_X + colW + COL_GAP, restTop, colW, restH);
        lIdxs.forEach((mi, i) => assignBox(mi, lBoxes[i]));
        rIdxs.forEach((mi, i) => assignBox(mi, rBoxes[i]));
      }
    }
  } else if (preset === 'three-col') {
    const gap3 = 22;
    const colW = Math.floor((SAFE_W - gap3 * 2) / 3); // 278
    const cols = [[], [], []];
    mainIdxs.forEach((mi, idx) => cols[idx % 3].push(mi));
    cols.forEach((colIdxs, ci) => {
      const cx = SAFE_X + ci * (colW + gap3);
      const boxes = stackColumnBoxes(colIdxs.length, cx, topY, colW, availH);
      colIdxs.forEach((mi, i) => assignBox(mi, boxes[i]));
    });
  } else if (preset === 'grid-2x2') {
    const colW = Math.floor((SAFE_W - COL_GAP) / 2); // 428
    const rowH = Math.floor((availH - ROW_GAP) / 2);
    const cells = [
      { x: SAFE_X, y: topY, w: colW, h: rowH },
      { x: SAFE_X + colW + COL_GAP, y: topY, w: colW, h: rowH },
      { x: SAFE_X, y: topY + rowH + ROW_GAP, w: colW, h: availH - rowH - ROW_GAP },
      { x: SAFE_X + colW + COL_GAP, y: topY + rowH + ROW_GAP, w: colW, h: availH - rowH - ROW_GAP }
    ];
    const cellBuckets = [[], [], [], []];
    mainIdxs.forEach((mi, idx) => cellBuckets[idx % 4].push(mi));
    cellBuckets.forEach((bucket, ci) => {
      if (!bucket.length) return;
      const c = cells[ci];
      const boxes = stackColumnBoxes(bucket.length, c.x, c.y, c.w, c.h);
      bucket.forEach((mi, bi) => assignBox(mi, boxes[bi]));
    });
  }

  footIdxs.forEach((mi) => {
    assignBox(mi, { x: SAFE_X, y: SAFE_BOTTOM - FOOT_HEIGHT, w: SAFE_W, h: FOOT_HEIGHT });
  });

  return out;
}

export function pickAutoLayoutPreset(slide) {
  if (!slide || !Array.isArray(slide.modules) || !slide.modules.length) return 'single';
  if (slide.centered) return 'hero';
  const main = slide.modules.filter((m) => m && m.type !== 'foot');
  if (main.length <= 1) return 'single';
  if (main.some((m) => m.type === 'kpiCards') && main.length >= 2) return 'kpi-top';
  if (main.length === 2 && main.some((m) => VISUAL_HEAVY_TYPES.has(m.type))) return 'chart-left';
  if (main.length === 2) return 'two-col';
  if (main.length === 3) return 'three-col';
  return 'grid-2x2';
}
