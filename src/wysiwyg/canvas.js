/**
 * @file canvas.js: Fabric.js 960x540 stage, grid/object/center snapping,
 * zoom (25%-400%), drag-and-drop, and rich visual module rendering for all 13
 * ShowKit module types (including nested panel/grid2 previews).
 */

import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  MODULE_COLORS,
  getDefaultConfig,
  getKpiCardsLayout,
  getRecommendedModuleSize,
  sanitizeRichInlineHtml,
  applyRichSelectionColor
} from './defaults.js';
import {
  calcScaledDimensions,
  deepClone,
  alignModuleBounds,
  distributeModuleBounds,
  reorderModuleZ,
  computeEqualSpacingSnap
} from './history.js';
import { renderModule } from '../modules.js';
import { renderMasterLayer, renderTopicTagContent, resolveTopicTagMode, resolveSlideSpeaker } from '../dom.js';
import { THEME_DEFAULTS, applyTheme } from '../style.js';
import { openChartStudioOverlay } from './chart-overlay.js';

export const GRID_SIZE = 20;
export const SNAP_THRESHOLD = 10;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_STEP = 0.1;

const STAGE_REF_W = 1280;
const STAGE_REF_H = 720;
const STAGE_REF_SCALE = STAGE_REF_W / STAGE_WIDTH;
const AUTO_GROW_KINDS = new Set(['heading', 'paragraph', 'list', 'quote', 'callout', 'foot']);

const PALETTE_ACCENTS = ['#38bdf8', '#34d399', '#c084fc', '#fbbf24', '#f87171', '#818cf8'];

/**
 * Loads Fabric.js from local `/vendor/fabric.min.js` (or CDN fallback).
 * @returns {Promise<any>}
 */
export function loadFabric() {
  return new Promise((resolve, reject) => {
    if (typeof window !== 'undefined' && typeof window.fabric !== 'undefined') {
      resolve(window.fabric);
      return;
    }
    const script = document.createElement('script');
    script.src = '/vendor/fabric.min.js';
    script.onload = () => {
      if (window.fabric) resolve(window.fabric);
      else reject(new Error('Fabric.js geladen, aber window.fabric nicht verfügbar'));
    };
    script.onerror = () => {
      const cdn = document.createElement('script');
      cdn.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.0/fabric.min.js';
      cdn.crossOrigin = 'anonymous';
      cdn.onload = () => {
        if (window.fabric) resolve(window.fabric);
        else reject(new Error('Fabric.js CDN geladen, aber window.fabric nicht verfügbar'));
      };
      cdn.onerror = () => reject(new Error('Fabric.js konnte nicht geladen werden'));
      document.head.appendChild(cdn);
    };
    document.head.appendChild(script);
  });
}

/**
 * Clamps a zoom factor to [MIN_ZOOM, MAX_ZOOM] (25%-400%).
 * @param {number} z
 * @returns {number}
 */
export function clampZoom(z) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(z * 100) / 100));
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function trunc(text, maxChars) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (maxChars <= 1) return '';
  if (s.length <= maxChars) return s;
  return s.slice(0, Math.max(1, maxChars - 1)) + '…';
}

function approxChars(px, fontSize) {
  return Math.max(4, Math.floor(px / (fontSize * 0.58)));
}

function extractChartSeriesValues(cfg) {
  if (!cfg || typeof cfg !== 'object') return [];
  if (Array.isArray(cfg.data)) {
    return cfg.data.map((d, i) => ({
      label: String(d?.label ?? i + 1),
      value: Number(d?.value ?? 0),
      color: d?.color || PALETTE_ACCENTS[i % PALETTE_ACCENTS.length]
    }));
  }
  if (Array.isArray(cfg.segments)) {
    return cfg.segments.map((d, i) => ({
      label: String(d?.label ?? i + 1),
      value: Number(d?.value ?? 0),
      color: d?.color || PALETTE_ACCENTS[i % PALETTE_ACCENTS.length]
    }));
  }
  if (Array.isArray(cfg.rows)) {
    return cfg.rows.map((r, i) => ({
      label: String(r?.label ?? i + 1),
      value: Number(r?.v ?? r?.value ?? 0),
      color: r?.color || PALETTE_ACCENTS[i % PALETTE_ACCENTS.length]
    }));
  }
  if (Array.isArray(cfg.steps)) {
    return cfg.steps.map((s, i) => ({
      label: String(s?.label ?? i + 1),
      value: Number(s?.v ?? 0),
      type: s?.type || 'up',
      color: s?.type === 'down' ? '#f87171' : s?.type === 'base' ? '#64748b' : s?.type === 'total' ? '#38bdf8' : '#34d399'
    }));
  }
  if (cfg.bars && Array.isArray(cfg.bars.values)) {
    return cfg.bars.values.map((v, i) => ({
      label: String(cfg.labels?.[i] ?? i + 1),
      value: Number(v ?? 0),
      color: cfg.bars.color || '#38bdf8'
    }));
  }
  if (Array.isArray(cfg.items)) {
    return cfg.items.map((it, i) => ({
      label: String(it?.label ?? it?.name ?? i + 1),
      value: Number(it?.y ?? it?.value ?? it?.size ?? 0),
      color: it?.color || PALETTE_ACCENTS[i % PALETTE_ACCENTS.length]
    }));
  }
  if (Array.isArray(cfg.series) && cfg.series[0]?.values) {
    const labels = cfg.axes || cfg.categories || cfg.labels || [];
    return cfg.series[0].values.map((v, i) => ({
      label: String(labels[i] ?? i + 1),
      value: Number(v ?? 0),
      color: cfg.series[0].color || PALETTE_ACCENTS[0]
    }));
  }
  if (Array.isArray(cfg.values)) {
    const labels = cfg.categories || cfg.labels || [];
    return cfg.values.map((v, i) => ({
      label: String(labels[i] ?? i + 1),
      value: Number(v ?? 0),
      color: PALETTE_ACCENTS[i % PALETTE_ACCENTS.length]
    }));
  }
  return [];
}

/**
 * Computes auto-layout positions on 960x540 for modules lacking `_editor`.
 * @param {Array<Object>} modules
 * @param {{ centered?: boolean, avoidHeaderOverlap?: boolean }} [opts]
 * @returns {Array<{ x: number, y: number, w: number, h: number }>}
 */
export function autoLayoutSlideModules(modules, opts = {}) {
  const list = Array.isArray(modules) ? modules : [];
  const results = new Array(list.length);
  const footIndices = [];
  const mainIndices = [];
  const isCentered = !!(opts && opts.centered);
  const avoidOverlap = !!(opts && opts.avoidHeaderOverlap);

  list.forEach((m, i) => {
    if (m && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number') {
      const defSize = MODULE_SIZES[m.type] || { w: 400, h: 120 };
      results[i] = {
        x: Math.round(m._editor.x),
        y: Math.round(m._editor.y),
        w: Math.max(40, Math.round(m._editor.w || defSize.w)),
        h: Math.max(28, Math.round(m._editor.h || defSize.h))
      };
    } else if (m?.type === 'foot') {
      footIndices.push(i);
    } else {
      mainIndices.push(i);
    }
  });

  if (mainIndices.length) {
    const gap = 14;
    const topMargin = isCentered ? 130 : (avoidOverlap ? 58 : 28);
    const bottomLimit = footIndices.length ? 470 : 510;
    const availH = Math.max(120, bottomLimit - topMargin);
    const desired = mainIndices.map((idx) => {
      const t = list[idx]?.type || 'paragraph';
      if (t === 'heading') return 54;
      if (t === 'paragraph') return 86;
      if (t === 'kpiCards') return Math.max(110, getKpiCardsLayout(list[idx]).h);
      if (t === 'stackRow' || t === 'stackLegend') return 56;
      return (MODULE_SIZES[t]?.h) || 180;
    });
    const totalDesired = desired.reduce((a, b) => a + b, 0) + gap * Math.max(0, mainIndices.length - 1);
    const scale = totalDesired > availH ? availH / totalDesired : 1;

    let y = topMargin;
    mainIndices.forEach((idx, pos) => {
      const h = Math.max(36, Math.round((desired[pos] * scale) / 10) * 10);
      results[idx] = { x: 40, y: Math.round(y / 10) * 10, w: 880, h };
      y += h + Math.round(gap * scale);
    });
  }

  footIndices.forEach((idx, pos) => {
    results[idx] = { x: 40, y: 480 + pos * 44, w: 880, h: 40 };
  });

  if (avoidOverlap && results.length) {
    const minSafeY = isCentered ? 120 : 54;
    let minY = Infinity;
    results.forEach((r) => {
      if (r && typeof r.y === 'number' && r.y < minY) minY = r.y;
    });
    if (Number.isFinite(minY) && minY < minSafeY) {
      const deltaY = minSafeY - minY;
      results.forEach((r) => {
        if (!r) return;
        r.y = Math.min(STAGE_HEIGHT - 28, Math.round(r.y + deltaY));
      });
    }
  }

  return results;
}

function drawMiniModuleRows(fabricLib, parts, children, x, y, w, h, colors) {
  const list = Array.isArray(children) ? children : [];
  if (!list.length) {
    parts.push(new fabricLib.Text('Leer (Module im Inspector hinzufügen)', {
      left: x + 6,
      top: y + 4,
      fontSize: 11,
      fill: colors.mut,
      fontFamily: 'system-ui, sans-serif'
    }));
    return;
  }

  let curY = y;
  const maxY = y + h - 4;
  for (let i = 0; i < list.length; i++) {
    const child = list[i];
    if (!child || curY + 22 > maxY) {
      if (curY + 14 <= maxY) {
        parts.push(new fabricLib.Text(`+ ${list.length - i} weitere…`, {
          left: x + 6,
          top: curY,
          fontSize: 10,
          fill: colors.mut,
          fontFamily: 'system-ui, sans-serif'
        }));
      }
      break;
    }

    const cType = child.type || 'paragraph';
    const cColor = MODULE_COLORS[cType] || colors.accent;
    const rowH = Math.min(34, maxY - curY);
    parts.push(new fabricLib.Rect({
      left: x,
      top: curY,
      width: Math.max(20, w),
      height: rowH,
      fill: colors.bg,
      stroke: colors.line,
      strokeWidth: 1,
      rx: 4,
      ry: 4
    }));
    parts.push(new fabricLib.Rect({
      left: x,
      top: curY,
      width: 3,
      height: rowH,
      fill: cColor,
      strokeWidth: 0
    }));

    const icon = MODULE_ICONS[cType] || '•';
    const name = MODULE_NAMES[cType] || cType;
    let summary = '';
    if (cType === 'heading') summary = child.text || '';
    else if (cType === 'paragraph' || cType === 'foot') summary = stripHtml(child.html);
    else if (cType === 'chart') summary = `${child.kind || 'bar'}`;
    else if (cType === 'kpiCards') summary = `${(child.items || []).length} KPIs`;
    else if (cType === 'table') summary = `${(child.headers || []).length} Spalten`;
    else if (cType === 'list') summary = `${(child.items || []).length} Punkte`;
    else if (cType === 'stackRow') summary = child.name || 'Stapelzeile';
    else if (cType === 'staircase') summary = child.title || 'Treppe';

    const labelStr = trunc(`${icon} ${name}${summary ? ': ' + summary : ''}`, approxChars(w - 16, 11));
    parts.push(new fabricLib.Text(labelStr, {
      left: x + 8,
      top: curY + Math.max(4, Math.floor((rowH - 13) / 2)),
      fontSize: 11,
      fill: colors.txt,
      fontFamily: 'system-ui, sans-serif'
    }));

    curY += rowH + 6;
  }
}

function createDonutOrPieParts(fabricLib, parts, cfg, cx, cy, outerR, isDonut, colors) {
  const raw = extractChartSeriesValues(cfg);
  const items = raw.length ? raw : [
    { label: 'A', value: 45, color: '#38bdf8' },
    { label: 'B', value: 35, color: '#34d399' },
    { label: 'C', value: 20, color: '#c084fc' }
  ];
  const total = items.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
  const innerR = isDonut ? outerR * 0.56 : 0;

  if (items.length === 1) {
    parts.push(new fabricLib.Circle({
      left: cx - outerR,
      top: cy - outerR,
      radius: outerR,
      fill: items[0].color || '#38bdf8'
    }));
    if (isDonut) {
      parts.push(new fabricLib.Circle({
        left: cx - innerR,
        top: cy - innerR,
        radius: innerR,
        fill: colors.panel
      }));
    }
  } else {
    let angle = -Math.PI / 2;
    items.forEach((item, idx) => {
      const val = Math.max(0, item.value);
      const frac = val / total;
      if (frac <= 0) return;
      const sweep = Math.min(Math.PI * 1.999, frac * Math.PI * 2);
      const a0 = angle;
      const a1 = angle + sweep;
      const large = sweep > Math.PI ? 1 : 0;
      const x0 = cx + Math.cos(a0) * outerR;
      const y0 = cy + Math.sin(a0) * outerR;
      const x1 = cx + Math.cos(a1) * outerR;
      const y1 = cy + Math.sin(a1) * outerR;

      let d;
      if (innerR > 0) {
        const ix0 = cx + Math.cos(a1) * innerR;
        const iy0 = cy + Math.sin(a1) * innerR;
        const ix1 = cx + Math.cos(a0) * innerR;
        const iy1 = cy + Math.sin(a0) * innerR;
        d = `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${outerR} ${outerR} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} L ${ix0.toFixed(2)} ${iy0.toFixed(2)} A ${innerR} ${innerR} 0 ${large} 0 ${ix1.toFixed(2)} ${iy1.toFixed(2)} Z`;
      } else {
        d = `M ${cx} ${cy} L ${x0.toFixed(2)} ${y0.toFixed(2)} A ${outerR} ${outerR} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`;
      }
      parts.push(new fabricLib.Path(d, {
        fill: item.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
        stroke: colors.panel,
        strokeWidth: 1.5
      }));
      angle = a1;
    });
  }

  if (isDonut && cfg.centerLabel) {
    parts.push(new fabricLib.Text(trunc(cfg.centerLabel, 10), {
      left: cx,
      top: cy - 8,
      originX: 'center',
      fontSize: 12,
      fontWeight: 'bold',
      fill: colors.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
  }
}

/**
 * Builds a bounded Fabric.Group visual preview of any of the 13 ShowKit modules.
 * Guarantees exact width = w and height = h (scale normalized if font metrics differ).
 * @param {any} fabricLib
 * @param {string} kind
 * @param {Object} cfg
 * @param {number} w
 * @param {number} h
 * @param {{ bg: string, panel: string, txt: string, mut: string, accent: string, line: string }} colors
 * @param {{ left?: number, top?: number }} [pos]
 * @returns {any}
 */
export function createModuleVisual(fabricLib, kind, cfg, w, h, colors, pos = {}) {
  const safeW = Math.max(40, Math.round(w));
  const safeH = Math.max(28, Math.round(h));
  const c = colors || {
    bg: '#070d1a',
    panel: '#0f172a',
    txt: '#e6edf7',
    mut: '#93a4bf',
    accent: '#38bdf8',
    line: '#22304d'
  };
  const accent = MODULE_COLORS[kind] || c.accent;
  const icon = MODULE_ICONS[kind] || '□';
  const name = MODULE_NAMES[kind] || kind;
  const mCfg = cfg || getDefaultConfig(kind);

  const parts = [];
  const PAD = 10;

  // Exact bounding frame [0..safeW, 0..safeH] with strokeWidth 0 so Fabric bounds match w/h
  parts.push(new fabricLib.Rect({
    left: 0,
    top: 0,
    width: safeW,
    height: safeH,
    fill: c.panel,
    strokeWidth: 0,
    rx: 6,
    ry: 6
  }));

  // Inner border rect inset so outer edge including 1.5px stroke stays strictly inside [0..safeW, 0..safeH]
  parts.push(new fabricLib.Rect({
    left: 1,
    top: 1,
    width: Math.max(2, safeW - 3.5),
    height: Math.max(2, safeH - 3.5),
    fill: 'transparent',
    stroke: accent,
    strokeWidth: 1.5,
    rx: 6,
    ry: 6
  }));

  // Header badge (skip oversized header if module height is tiny like 28-36px)
  const compact = safeH < 48;
  const contentTop = compact ? 6 : 28;
  if (!compact) {
    parts.push(new fabricLib.Text(trunc(`${icon} ${name}`, approxChars(safeW - PAD * 2, 11)), {
      left: PAD,
      top: 7,
      fontSize: 11,
      fill: accent,
      fontWeight: 'bold',
      fontFamily: 'system-ui, sans-serif'
    }));
  }

  const innerW = Math.max(20, safeW - PAD * 2);
  const innerH = Math.max(14, safeH - contentTop - 8);

  if (kind === 'heading') {
    const lvl = Math.min(4, Math.max(1, Number(mCfg.level) || 2));
    const fs = mCfg.fontSize
      ? Math.min(40, Math.max(10, Number(mCfg.fontSize)))
      : Math.min(lvl === 1 ? 24 : lvl === 2 ? 20 : lvl === 3 ? 16 : 14, Math.max(12, innerH * 0.72));
    const hTxt = stripHtml(mCfg.html || mCfg.text || 'Überschrift') || 'Überschrift';
    const rawText = mCfg.textTransform === 'uppercase' ? hTxt.toUpperCase() : hTxt;
    parts.push(new fabricLib.Textbox(trunc(rawText, approxChars(innerW, fs) * 2), {
      left: PAD,
      top: contentTop + Math.max(0, Math.floor((innerH - fs * 1.2) / 2)),
      width: innerW,
      fontSize: fs,
      fontWeight: mCfg.fontWeight || 'bold',
      fontStyle: mCfg.fontStyle === 'italic' ? 'italic' : 'normal',
      underline: String(mCfg.textDecoration || '').includes('underline'),
      linethrough: String(mCfg.textDecoration || '').includes('line-through'),
      textAlign: mCfg.textAlign || 'left',
      fill: mCfg.color || c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
  } else if (kind === 'paragraph' || kind === 'foot') {
    const rawPlain = stripHtml(mCfg.html || mCfg.text) || (kind === 'foot' ? 'Fußzeile' : 'Textabsatz');
    const plain = mCfg.textTransform === 'uppercase' ? rawPlain.toUpperCase() : rawPlain;
    const fs = mCfg.fontSize ? Math.min(40, Math.max(9, Number(mCfg.fontSize))) : (kind === 'foot' ? 11 : 13);
    const maxLines = Math.max(1, Math.floor(innerH / (fs * 1.35)));
    const charsPerLine = approxChars(innerW, fs);
    const clipped = trunc(plain, maxLines * charsPerLine);
    const textOpts = {
      left: PAD,
      top: contentTop,
      width: innerW,
      fontSize: fs,
      lineHeight: Number(mCfg.lineHeight) || 1.25,
      fontWeight: mCfg.fontWeight || 'normal',
      fontStyle: mCfg.fontStyle === 'italic' ? 'italic' : 'normal',
      underline: String(mCfg.textDecoration || '').includes('underline'),
      linethrough: String(mCfg.textDecoration || '').includes('line-through'),
      textAlign: mCfg.textAlign || 'left',
      fill: mCfg.color || (kind === 'foot' ? c.mut : c.txt),
      fontFamily: 'system-ui, sans-serif'
    };
    const tb = new fabricLib.Textbox(clipped, textOpts);
    if (tb.height <= innerH + 4) {
      parts.push(tb);
    } else {
      parts.push(new fabricLib.Textbox(trunc(plain, charsPerLine), textOpts));
    }
  } else if (kind === 'list') {
    const items = Array.isArray(mCfg.items) ? mCfg.items : [];
    const fs = mCfg.fontSize ? Math.min(36, Math.max(10, Number(mCfg.fontSize))) : 13;
    const stepY = Math.max(18, Math.round(fs * 1.55));
    const maxRows = Math.max(1, Math.floor(innerH / stepY));
    items.slice(0, maxRows).forEach((item, i) => {
      const bullet = mCfg.ordered ? `${i + 1}. ` : '• ';
      const itemTxt = bullet + stripHtml(item);
      parts.push(new fabricLib.Textbox(trunc(mCfg.textTransform === 'uppercase' ? itemTxt.toUpperCase() : itemTxt, approxChars(innerW, fs)), {
        left: PAD,
        top: contentTop + i * stepY,
        width: innerW,
        fontSize: fs,
        fontWeight: mCfg.fontWeight || 'normal',
        fontStyle: mCfg.fontStyle === 'italic' ? 'italic' : 'normal',
        underline: String(mCfg.textDecoration || '').includes('underline'),
        linethrough: String(mCfg.textDecoration || '').includes('line-through'),
        textAlign: mCfg.textAlign || 'left',
        fill: mCfg.color || c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
    });
  } else if (kind === 'kpiCards') {
    const items = Array.isArray(mCfg.items) ? mCfg.items : [];
    const layout = getKpiCardsLayout(mCfg);
    const cols = Math.max(1, layout.cols);
    const rows = Math.max(1, layout.rows);
    const gap = 8;
    const cardW = Math.max(24, (innerW - gap * (cols - 1)) / cols);
    const cardH = Math.max(24, Math.min(90, (innerH - gap * (rows - 1)) / rows));
    items.slice(0, cols * rows).forEach((item, i) => {
      const colIdx = i % cols;
      const rowIdx = Math.floor(i / cols);
      const cx = PAD + colIdx * (cardW + gap);
      const cy = contentTop + rowIdx * (cardH + gap);
      parts.push(new fabricLib.Rect({
        left: cx,
        top: cy,
        width: cardW,
        height: cardH,
        fill: c.bg,
        stroke: c.line,
        strokeWidth: 1,
        rx: 6,
        ry: 6
      }));
      if (cardH >= 42) {
        parts.push(new fabricLib.Text(trunc(item?.label || 'KPI', approxChars(cardW - 12, 10)), {
          left: cx + 8,
          top: cy + 6,
          fontSize: 10,
          fill: c.mut,
          fontFamily: 'system-ui, sans-serif'
        }));
      }
      const valStr = item?.valueText != null
        ? String(item.valueText)
        : String(Number(item?.value ?? 0).toFixed(item?.dec || 0)) + (item?.unit ? ' ' + item.unit : '');
      const valFs = Math.min(18, Math.max(12, Math.floor(cardH * 0.28)));
      parts.push(new fabricLib.Text(trunc(valStr, approxChars(cardW - 12, valFs)), {
        left: cx + 8,
        top: cy + (cardH >= 42 ? 22 : 6),
        fontSize: valFs,
        fontWeight: 'bold',
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
      if (cardH >= 64 && (item?.delta != null || item?.extra)) {
        const sub = item?.extra ? String(item.extra) : (Number(item.value) >= Number(item.delta) ? '▲' : '▼');
        parts.push(new fabricLib.Text(trunc(sub, approxChars(cardW - 12, 10)), {
          left: cx + 8,
          top: cy + cardH - 18,
          fontSize: 10,
          fill: item?.extra ? c.mut : (Number(item.value) >= Number(item.delta) ? '#34d399' : '#f87171'),
          fontFamily: 'system-ui, sans-serif'
        }));
      }
    });
  } else if (kind === 'chart') {
    const chartKind = mCfg.kind || 'bar';
    const chartCfg = mCfg.cfg || {};
    parts.push(new fabricLib.Text(trunc(`Chart: ${chartKind}${chartCfg.title ? ': ' + chartCfg.title : ''}`, approxChars(innerW, 12)), {
      left: PAD,
      top: contentTop,
      fontSize: 12,
      fontWeight: 'bold',
      fill: c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));

    const plotTop = contentTop + 20;
    const plotH = Math.max(20, innerH - 22);

    if (chartKind === 'donut' || chartKind === 'pie') {
      const r = Math.max(12, Math.min(plotH / 2 - 4, innerW / 4 - 8));
      createDonutOrPieParts(fabricLib, parts, chartCfg, PAD + r + 10, plotTop + plotH / 2, r, chartKind === 'donut', c);
      const pts = extractChartSeriesValues(chartCfg);
      pts.slice(0, 4).forEach((pt, idx) => {
        const ly = plotTop + 6 + idx * 16;
        if (ly + 12 > plotTop + plotH) return;
        parts.push(new fabricLib.Rect({
          left: PAD + r * 2 + 28,
          top: ly + 2,
          width: 9,
          height: 9,
          fill: pt.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
          rx: 2,
          ry: 2
        }));
        parts.push(new fabricLib.Text(trunc(`${pt.label}: ${pt.value}`, approxChars(innerW - (r * 2 + 44), 11)), {
          left: PAD + r * 2 + 42,
          top: ly,
          fontSize: 11,
          fill: c.mut,
          fontFamily: 'system-ui, sans-serif'
        }));
      });
    } else if (chartKind === 'gauge') {
      const val = Number(chartCfg.value ?? 75);
      const max = Number(chartCfg.max ?? 100) || 100;
      const frac = Math.max(0, Math.min(1, val / max));
      const r = Math.max(14, Math.min(plotH - 18, innerW / 2 - 20));
      const gcx = safeW / 2;
      const gcy = plotTop + plotH - 14;
      parts.push(new fabricLib.Path(`M ${gcx - r} ${gcy} A ${r} ${r} 0 0 1 ${gcx + r} ${gcy}`, {
        fill: '',
        stroke: c.line,
        strokeWidth: 10,
        strokeLineCap: 'round'
      }));
      const endAng = Math.PI - frac * Math.PI;
      const ex = gcx + Math.cos(endAng) * r;
      const ey = gcy - Math.sin(endAng) * r;
      if (frac > 0.01) {
        parts.push(new fabricLib.Path(`M ${gcx - r} ${gcy} A ${r} ${r} 0 0 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`, {
          fill: '',
          stroke: chartCfg.color || '#38bdf8',
          strokeWidth: 10,
          strokeLineCap: 'round'
        }));
      }
      parts.push(new fabricLib.Text(`${val}${chartCfg.unit ? ' ' + chartCfg.unit : ''}`, {
        left: gcx,
        top: gcy - Math.max(18, r * 0.48),
        originX: 'center',
        fontSize: Math.min(22, Math.max(12, r * 0.36)),
        fontWeight: 'bold',
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
    } else if (chartKind === 'line' || chartKind === 'lineMulti' || chartKind === 'area' || chartKind === 'xyPlot') {
      const pts = extractChartSeriesValues(chartCfg);
      const vals = pts.length ? pts.map((d) => d.value) : [25, 50, 42, 78];
      const maxV = Math.max(...vals, 1);
      const minV = Math.min(...vals, 0);
      const span = (maxV - minV) || 1;
      const coords = vals.map((v, idx) => ({
        x: PAD + (vals.length > 1 ? (idx / (vals.length - 1)) * (innerW - 16) + 8 : innerW / 2),
        y: plotTop + plotH - 8 - ((v - minV) / span) * (plotH - 16)
      }));
      if (coords.length >= 2) {
        parts.push(new fabricLib.Polyline(coords, {
          fill: '',
          stroke: PALETTE_ACCENTS[0],
          strokeWidth: 2.5
        }));
      }
      coords.forEach((pt) => {
        parts.push(new fabricLib.Circle({ left: pt.x - 3.5, top: pt.y - 3.5, radius: 3.5, fill: PALETTE_ACCENTS[0] }));
      });
    } else if (chartKind === 'hbars' || chartKind === 'bullet') {
      const pts = extractChartSeriesValues(chartCfg);
      const rows = pts.length ? pts : [{ label: 'A', value: 70, color: '#38bdf8' }, { label: 'B', value: 45, color: '#34d399' }];
      const maxV = Number(chartCfg.max) || Math.max(...rows.map((r) => r.value), 1);
      const rowH = Math.min(24, Math.floor(plotH / Math.max(1, rows.length)));
      rows.slice(0, Math.max(1, Math.floor(plotH / 16))).forEach((r, idx) => {
        const ry = plotTop + idx * rowH;
        const trackX = PAD + Math.min(90, innerW * 0.32);
        const trackW = Math.max(20, innerW - (trackX - PAD) - 10);
        parts.push(new fabricLib.Text(trunc(r.label, 12), {
          left: PAD,
          top: ry + 2,
          fontSize: 10,
          fill: c.mut,
          fontFamily: 'system-ui, sans-serif'
        }));
        parts.push(new fabricLib.Rect({
          left: trackX,
          top: ry + 3,
          width: trackW,
          height: Math.max(6, rowH - 10),
          fill: c.line,
          rx: 3,
          ry: 3
        }));
        parts.push(new fabricLib.Rect({
          left: trackX,
          top: ry + 3,
          width: Math.max(4, trackW * Math.min(1, Math.max(0, r.value / maxV))),
          height: Math.max(6, rowH - 10),
          fill: r.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
          rx: 3,
          ry: 3
        }));
      });
    } else {
      // bar, stackedBar, groupedBars, comboBarLine, waterfall
      const pts = extractChartSeriesValues(chartCfg);
      const bars = pts.length ? pts : [
        { value: 42, color: '#38bdf8' },
        { value: 68, color: '#34d399' },
        { value: 55, color: '#c084fc' },
        { value: 84, color: '#fbbf24' }
      ];
      const maxV = Math.max(...bars.map((b) => Math.abs(b.value)), 1);
      const n = Math.min(bars.length, 8);
      const slotW = innerW / n;
      const bw = Math.max(8, Math.min(44, slotW * 0.6));
      bars.slice(0, n).forEach((b, idx) => {
        const bh = Math.max(6, (Math.abs(b.value) / maxV) * (plotH - 16));
        const bx = PAD + idx * slotW + (slotW - bw) / 2;
        parts.push(new fabricLib.Rect({
          left: bx,
          top: plotTop + plotH - bh - 4,
          width: bw,
          height: bh,
          fill: b.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
          rx: 3,
          ry: 3
        }));
      });
    }
  } else if (kind === 'table') {
    const headers = Array.isArray(mCfg.headers) ? mCfg.headers : [];
    const rows = Array.isArray(mCfg.rows) ? mCfg.rows : [];
    const cols = Math.max(1, headers.length || (rows[0]?.length || 1));
    const colW = innerW / cols;
    const rowH = 22;

    if (headers.length) {
      parts.push(new fabricLib.Rect({
        left: PAD,
        top: contentTop,
        width: innerW,
        height: rowH,
        fill: c.bg,
        stroke: c.line,
        strokeWidth: 1
      }));
      headers.forEach((hdr, ci) => {
        parts.push(new fabricLib.Text(trunc(hdr, approxChars(colW - 8, 11)), {
          left: PAD + ci * colW + 6,
          top: contentTop + 4,
          fontSize: 11,
          fontWeight: 'bold',
          fill: accent,
          fontFamily: 'system-ui, sans-serif'
        }));
      });
    }

    const bodyStart = contentTop + (headers.length ? rowH : 0);
    const maxRows = Math.max(0, Math.floor((safeH - bodyStart - 8) / rowH));
    rows.slice(0, maxRows).forEach((row, ri) => {
      const ry = bodyStart + ri * rowH;
      parts.push(new fabricLib.Rect({
        left: PAD,
        top: ry,
        width: innerW,
        height: rowH,
        fill: ri % 2 === 0 ? 'transparent' : c.bg,
        stroke: c.line,
        strokeWidth: 0.5
      }));
      (Array.isArray(row) ? row : []).slice(0, cols).forEach((cell, ci) => {
        parts.push(new fabricLib.Text(trunc(cell, approxChars(colW - 8, 11)), {
          left: PAD + ci * colW + 6,
          top: ry + 4,
          fontSize: 11,
          fill: c.txt,
          fontFamily: 'system-ui, sans-serif'
        }));
      });
    });
  } else if (kind === 'panel') {
    const pFs = mCfg.fontSize ? Math.min(32, Math.max(11, Number(mCfg.fontSize))) : 14;
    parts.push(new fabricLib.Textbox(trunc(mCfg.title || 'Panel', approxChars(innerW, pFs)), {
      left: PAD,
      top: contentTop,
      width: innerW,
      fontSize: pFs,
      fontWeight: mCfg.fontWeight || 'bold',
      fontStyle: mCfg.fontStyle === 'italic' ? 'italic' : 'normal',
      underline: String(mCfg.textDecoration || '').includes('underline'),
      textAlign: mCfg.textAlign || 'left',
      fill: mCfg.color || c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
    drawMiniModuleRows(fabricLib, parts, mCfg.modules, PAD, contentTop + 24, innerW, Math.max(20, innerH - 24), c);
  } else if (kind === 'grid2') {
    const cols = Array.isArray(mCfg.columns) && mCfg.columns.length ? mCfg.columns : [{ title: 'Spalte 1', modules: [] }, { title: 'Spalte 2', modules: [] }];
    const gap = 10;
    const colW = Math.max(30, (innerW - gap * (cols.length - 1)) / cols.length);
    cols.slice(0, 2).forEach((col, ci) => {
      const cx = PAD + ci * (colW + gap);
      parts.push(new fabricLib.Rect({
        left: cx,
        top: contentTop,
        width: colW,
        height: innerH,
        fill: 'transparent',
        stroke: c.line,
        strokeDashArray: [4, 4],
        strokeWidth: 1,
        rx: 5,
        ry: 5
      }));
      parts.push(new fabricLib.Text(trunc(col?.title || `Spalte ${ci + 1}`, approxChars(colW - 12, 12)), {
        left: cx + 8,
        top: contentTop + 6,
        fontSize: 12,
        fontWeight: 'bold',
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
      drawMiniModuleRows(fabricLib, parts, col?.modules, cx + 6, contentTop + 26, colW - 12, Math.max(18, innerH - 32), c);
    });
  } else if (kind === 'stackRow') {
    const label = mCfg.name || mCfg.label || 'Verteilung';
    const rawParts = Array.isArray(mCfg.parts) ? mCfg.parts : (Array.isArray(mCfg.items) ? mCfg.items : []);
    const total = Number(mCfg.total) || rawParts.reduce((s, p) => s + Number(p?.v ?? 0), 0) || 1;
    const labelW = Math.min(140, Math.floor(innerW * 0.25));
    const trackX = PAD + labelW + 8;
    const trackW = Math.max(40, innerW - labelW - 56);
    const barY = contentTop + Math.max(2, Math.floor((innerH - 16) / 2));

    parts.push(new fabricLib.Text(trunc(label, approxChars(labelW, 12)), {
      left: PAD,
      top: barY,
      fontSize: 12,
      fill: c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
    parts.push(new fabricLib.Rect({
      left: trackX,
      top: barY + 2,
      width: trackW,
      height: 14,
      fill: c.bg,
      rx: 7,
      ry: 7
    }));

    let curX = trackX;
    let sum = 0;
    rawParts.forEach((p, idx) => {
      const v = Math.max(0, Number(p?.v ?? 0));
      sum += v;
      const segW = Math.max(2, Math.min(trackX + trackW - curX, (v / total) * trackW));
      if (curX < trackX + trackW) {
        parts.push(new fabricLib.Rect({
          left: curX,
          top: barY + 2,
          width: segW,
          height: 14,
          fill: p?.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length]
        }));
        curX += segW;
      }
    });
    parts.push(new fabricLib.Text(String(sum), {
      left: trackX + trackW + 8,
      top: barY,
      fontSize: 12,
      fill: c.mut,
      fontFamily: 'system-ui, sans-serif'
    }));
  } else if (kind === 'staircase') {
    parts.push(new fabricLib.Text(trunc(mCfg.title || 'Treppe', approxChars(innerW, 13)), {
      left: PAD,
      top: contentTop,
      fontSize: 13,
      fontWeight: 'bold',
      fill: c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
    const steps = Array.isArray(mCfg.steps) ? mCfg.steps : [];
    const total = Number(mCfg.total) || 100;
    const barColor = mCfg.color || '#38bdf8';
    const startY = contentTop + 24;
    const rowH = 24;
    const maxRows = Math.max(1, Math.floor((safeH - startY - 6) / rowH));
    steps.slice(0, maxRows).forEach((s, idx) => {
      const lbl = Array.isArray(s) ? s[0] : (s?.title || s?.label || '');
      const val = Number(Array.isArray(s) ? s[1] : (s?.value ?? s?.v ?? 0));
      const ry = startY + idx * rowH;
      const lblW = Math.min(110, innerW * 0.28);
      const trackX = PAD + lblW + 6;
      const trackW = Math.max(30, innerW - lblW - 50);
      parts.push(new fabricLib.Text(trunc(lbl, approxChars(lblW, 11)), {
        left: PAD,
        top: ry + 2,
        fontSize: 11,
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
      parts.push(new fabricLib.Rect({
        left: trackX,
        top: ry + 4,
        width: trackW,
        height: 12,
        fill: c.bg,
        rx: 6,
        ry: 6
      }));
      parts.push(new fabricLib.Rect({
        left: trackX,
        top: ry + 4,
        width: Math.max(4, Math.min(trackW, (val / total) * trackW)),
        height: 12,
        fill: barColor,
        rx: 6,
        ry: 6
      }));
      parts.push(new fabricLib.Text(`${Math.round((val / total) * 100)}%`, {
        left: trackX + trackW + 6,
        top: ry + 2,
        fontSize: 11,
        fill: c.mut,
        fontFamily: 'system-ui, sans-serif'
      }));
    });
  } else if (kind === 'stackCol') {
    const segs = Array.isArray(mCfg.segs) ? mCfg.segs : (Array.isArray(mCfg.items) ? mCfg.items : []);
    const sum = segs.reduce((a, s) => a + Math.max(0, Number(s?.v ?? 1)), 0) || 1;
    let curY = contentTop;
    const colW = Math.max(24, Math.min(innerW, safeW - PAD * 2));
    segs.forEach((seg, idx) => {
      const sh = Math.max(4, Math.round((Math.max(0, Number(seg?.v ?? 1)) / sum) * innerH));
      const drawH = idx === segs.length - 1 ? Math.max(2, contentTop + innerH - curY) : Math.min(sh, contentTop + innerH - curY);
      if (drawH <= 0) return;
      parts.push(new fabricLib.Rect({
        left: PAD,
        top: curY,
        width: colW,
        height: drawH,
        fill: seg?.c || seg?.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
        stroke: c.panel,
        strokeWidth: 1
      }));
      curY += drawH;
    });
  } else if (kind === 'stackLegend') {
    const segs = Array.isArray(mCfg.segs) ? mCfg.segs : (Array.isArray(mCfg.items) ? mCfg.items : []);
    let curX = PAD;
    let curY = contentTop;
    segs.forEach((seg, idx) => {
      const txt = trunc(seg?.n || seg?.label || `Teil ${idx + 1}`, 18);
      const itemW = Math.min(innerW, 24 + txt.length * 7.2 + 12);
      if (curX + itemW > safeW - PAD) {
        curX = PAD;
        curY += 20;
      }
      if (curY + 16 > safeH - 4) return;
      parts.push(new fabricLib.Rect({
        left: curX,
        top: curY + 2,
        width: 10,
        height: 10,
        fill: seg?.c || seg?.color || PALETTE_ACCENTS[idx % PALETTE_ACCENTS.length],
        rx: 2,
        ry: 2
      }));
      parts.push(new fabricLib.Text(txt, {
        left: curX + 15,
        top: curY,
        fontSize: 12,
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
      curX += itemW;
    });
  } else if (kind === 'paramControls') {
    const defs = Array.isArray(mCfg.params) ? mCfg.params : [];
    const headerTxt = String(mCfg.title || 'Parameter');
    parts.push(new fabricLib.Text(headerTxt, {
      left: PAD,
      top: 10,
      fontSize: 13,
      fontWeight: 'bold',
      fill: c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
    defs.slice(0, 3).forEach((p, idx) => {
      const sy = 36 + idx * 24;
      if (sy + 14 > safeH) return;
      parts.push(new fabricLib.Text(`${p?.label || p?.name || 'p'}: ${p?.value ?? 1}`, {
        left: PAD,
        top: sy - 2,
        fontSize: 11,
        fill: c.mut,
        fontFamily: 'system-ui, sans-serif'
      }));
      const trackW = Math.max(60, safeW - PAD * 2 - 120);
      parts.push(new fabricLib.Rect({
        left: PAD + 115,
        top: sy + 4,
        width: trackW,
        height: 4,
        fill: c.line,
        rx: 2,
        ry: 2
      }));
      parts.push(new fabricLib.Circle({
        left: PAD + 115 + trackW * 0.45,
        top: sy,
        radius: 6,
        fill: c.blue
      }));
    });
  }

  const group = new fabricLib.Group(parts, {
    left: Math.round(pos.left ?? 40),
    top: Math.round(pos.top ?? 40),
    originX: 'left',
    originY: 'top',
    lockRotation: true,
    hasRotatingPoint: false,
    borderColor: '#38bdf8',
    cornerColor: '#38bdf8',
    cornerStrokeColor: '#070d1a',
    cornerSize: 9,
    transparentCorners: false,
    padding: 0
  });
  group.setControlVisible('mtr', false);

  // Normalize scale if font metrics or stroke widths expand group bounds beyond safeW/safeH
  if (group.width && Math.abs(group.width - safeW) > 0.001) {
    group.set('scaleX', safeW / group.width);
  }
  if (group.height && Math.abs(group.height - safeH) > 0.001) {
    group.set('scaleY', safeH / group.height);
  }

  return group;
}

const INLINE_EDITABLE_KINDS = new Set([
  'heading',
  'paragraph',
  'foot',
  'list',
  'panel',
  'grid2',
  'kpiCards',
  'table',
  'quote',
  'callout',
  'compare',
  'pillars',
  'pricing',
  'funnel',
  'agenda',
  'tags'
]);

const TEXT_TOOLBAR_KINDS = new Set([
  'heading',
  'paragraph',
  'list',
  'foot',
  'panel',
  'table',
  'kpiCards'
]);

const TOOLBAR_ICONS = {
  alignLeft: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M2 6.3h7M2 9.7h10M2 13h6"/></svg>',
  alignCenter: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M4 6.3h6M2 9.7h10M3.5 13h7"/></svg>',
  alignRight: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M5 6.3h7M2 9.7h10M6 13h6"/></svg>',
  alignJustify: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M2 6.3h10M2 9.7h10M2 13h10"/></svg>',
  bold: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3h4.2a2.5 2.5 0 0 1 0 5H4.5zM4.5 8h4.8a2.6 2.6 0 0 1 0 5H4.5z" stroke-width="1.9"/></svg>',
  italic: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3h5M4.5 13h5M9 3l-2 10"/></svg>',
  underline: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3v4.5a3.5 3.5 0 0 0 7 0V3M3.5 13.5h9"/></svg>',
  strike: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h11M11 4.8c0-1.2-1.2-2-3-2s-3 .9-3 2c0 1 .7 1.6 2 2m-2 4.4c0 1.2 1.2 2 3 2s3-.9 3-2c0-.9-.5-1.5-1.5-1.9"/></svg>',
  fontDown: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13L6 3.5 9.5 13M3.6 10h4.8M11 8.5h3.5"/></svg>',
  fontUp: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13L5.5 3.5 9 13M3.1 10h4.8M12.5 6.2v4.6M10.2 8.5h4.6"/></svg>',
  highlight: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5l4 4-6.2 6.2H3.3v-4zM2.5 14h11"/></svg>',
  boxLeft: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2v12"/><rect x="5" y="5" width="7" height="6" rx="1"/></svg>',
  boxCenter: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v2M8 12v2"/><rect x="3.5" y="5" width="9" height="6" rx="1"/></svg>',
  boxRight: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 2v12"/><rect x="4" y="5" width="7" height="6" rx="1"/></svg>',
  boxWide: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3v10M14 3v10M4.5 8h7M6 6L4 8l2 2M10 6l2 2-2 2"/></svg>',
  distHoriz: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5v11M14 2.5v11"/><rect x="4.5" y="4.5" width="3" height="7" rx="0.8"/><rect x="8.5" y="4.5" width="3" height="7" rx="0.8"/></svg>',
  distVert: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2h11M2.5 14h11"/><rect x="4.5" y="4.5" width="7" height="3" rx="0.8"/><rect x="4.5" y="8.5" width="7" height="3" rx="0.8"/></svg>'
};

const INLINE_RT_SWATCHES = [
  { val: '', title: 'Standardfarbe (Auto)' },
  { val: '#f8fafc', title: 'Hellweiß' },
  { val: '#38bdf8', title: 'Himmelblau' },
  { val: '#34d399', title: 'Smaragd' },
  { val: '#fbbf24', title: 'Amber' },
  { val: '#c084fc', title: 'Violett' },
  { val: '#f87171', title: 'Koralle' }
];

function defaultFontSizeForModule(kind, cfg = {}) {
  if (kind === 'heading') {
    const lvl = Math.min(4, Math.max(1, Number(cfg.level) || 2));
    return [34, 26, 20, 16][lvl - 1] || 26;
  }
  if (kind === 'foot') return 11;
  if (kind === 'panel') return 15;
  if (kind === 'table') return 13;
  return 16;
}

function isCfgBold(kind, cfg = {}) {
  if (cfg.fontWeight === 'normal' || cfg.fontWeight === '400') return false;
  if (cfg.fontWeight === 'bold' || Number(cfg.fontWeight) >= 600) return true;
  return kind === 'heading' || kind === 'panel';
}

function hasDecorationToken(cfg, tok) {
  return String(cfg?.textDecoration || '').split(/\s+/).includes(tok);
}

function toggleDecorationToken(cfg, tok) {
  const parts = String(cfg.textDecoration || '').split(/\s+/).filter(Boolean);
  const idx = parts.indexOf(tok);
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(tok);
  if (parts.length) cfg.textDecoration = parts.join(' ');
  else delete cfg.textDecoration;
}

function applyTextFormatAction(kind, cfg, action) {
  if (!cfg || !action) return false;
  if (action.startsWith('text-align:')) {
    const alignVal = action.slice(11);
    if (alignVal === 'left' || alignVal === 'center' || alignVal === 'right' || alignVal === 'justify') {
      cfg.textAlign = alignVal;
      return true;
    }
  } else if (action === 'text-style:bold') {
    cfg.fontWeight = isCfgBold(kind, cfg) ? 'normal' : 'bold';
    return true;
  } else if (action === 'text-style:italic') {
    if (cfg.fontStyle === 'italic') delete cfg.fontStyle;
    else cfg.fontStyle = 'italic';
    return true;
  } else if (action === 'text-style:underline') {
    toggleDecorationToken(cfg, 'underline');
    return true;
  } else if (action === 'text-style:strike') {
    toggleDecorationToken(cfg, 'line-through');
    return true;
  } else if (action === 'text-size:down' || action === 'text-size:up') {
    const cur = Number(cfg.fontSize) || defaultFontSizeForModule(kind, cfg);
    const next = Math.max(9, Math.min(72, cur + (action === 'text-size:up' ? 2 : -2)));
    cfg.fontSize = next;
    return true;
  }
  return false;
}

const LIVE_STAGE_CSS = `
  .ed-stage-shell {
    position: relative; flex-shrink: 0; margin: auto;
    box-shadow: 0 18px 50px rgba(0,0,0,0.62); border-radius: 6px;
  }
  .ed-live-stage {
    position: absolute; left: 0; top: 0; width: 960px; height: 540px;
    transform-origin: top left; pointer-events: none; z-index: 1;
    overflow: hidden; border-radius: 6px;
    background: var(--bg, #070d1a); color: var(--txt, #e6edf7);
  }
  .ed-live-stage .slide,
  .wysiwyg-mini-host .slide {
    position: relative; inset: auto; width: 100%; height: 100%;
    opacity: 1; visibility: visible; transform: none;
  }
  .ed-live-stage .slide { padding: 0; }
  .ed-live-stage .slide-fit { position: relative; width: 100%; height: 100%; display: block; }
  .ed-live-stage .slide *,
  .wysiwyg-mini-host .slide * {
    transition-duration: 0.001ms !important; transition-delay: 0ms !important;
    animation-duration: 0.001ms !important; animation-delay: 0ms !important;
  }
  .ed-live-stage .card,
  .ed-live-stage .tbl tbody tr,
  .ed-live-stage .foot,
  .ed-live-stage .notes,
  .ed-live-stage .vlab,
  .ed-live-stage path.donut-seg,
  .wysiwyg-mini-host .card,
  .wysiwyg-mini-host .tbl tbody tr,
  .wysiwyg-mini-host .foot,
  .wysiwyg-mini-host .notes,
  .wysiwyg-mini-host .vlab,
  .wysiwyg-mini-host path.donut-seg {
    opacity: 1 !important; animation: none !important;
  }
  .ed-live-stage .bar,
  .ed-live-stage rect.cbar,
  .ed-live-stage rect.hrect,
  .ed-live-stage .stackcol div,
  .wysiwyg-mini-host .bar,
  .wysiwyg-mini-host rect.cbar,
  .wysiwyg-mini-host rect.hrect,
  .wysiwyg-mini-host .stackcol div {
    transform: none !important;
  }
  .ed-live-stage .garc,
  .wysiwyg-mini-host .garc {
    stroke-dashoffset: var(--off, 0) !important;
  }
  .ed-live-header {
    position: absolute; top: 12px; left: 40px; right: 118px; height: auto;
    display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
    padding: 3px 8px; margin-left: -8px; border-radius: 6px;
    border: 1px dashed transparent; transition: border-color 0.14s, background 0.14s;
    overflow: hidden; z-index: 2;
  }
  .ed-live-stage[data-header-style="underline"] .ed-live-header {
    border-bottom: 2px solid var(--blue, #38bdf8);
    padding-bottom: 8px;
  }
  .ed-live-stage[data-header-style="accent-bar"] .ed-live-header {
    border-left: 4px solid var(--blue, #38bdf8);
    padding-left: 14px;
  }
  .ed-live-stage[data-header-style="band"] .ed-live-header {
    background: var(--panel, rgba(255,255,255,0.04));
    border-bottom: 1px solid var(--line, rgba(255,255,255,0.12));
    padding: 12px 18px 10px;
    border-radius: var(--sk-radius, 6px);
  }
  .ed-live-stage[data-header-style="editorial"] .ed-live-header {
    padding-bottom: 10px;
    border-bottom: 1px solid var(--line, rgba(255,255,255,0.12));
  }
  .ed-live-stage[data-header-style="editorial"] .ed-live-title {
    font-family: Georgia, "Times New Roman", serif;
    font-weight: 400;
    letter-spacing: -0.02em;
  }
  .ed-live-header.ed-header-hover {
    border-color: rgba(56, 189, 248, 0.55);
    background: rgba(56, 189, 248, 0.06);
  }
  .ed-live-stage .ed-live-header .topic-tag {
    margin: 0; font-size: 8.5px; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase;
    color: var(--mut, #93a4bf); opacity: 0.58; white-space: nowrap; flex-shrink: 0; line-height: 1.25;
  }
  .ed-live-stage .ed-live-header .topic-tag b {
    color: inherit; font-weight: 600; opacity: 0.92;
  }
  .ed-live-stage .slide[data-topic-tag-mode="titleOnly"] .ed-live-header .topic-prefix { display: none; }
  .ed-live-stage .slide[data-topic-tag-mode="hidden"] .ed-live-header .topic-tag { display: none; }
  .ed-live-stage .ed-live-header .ed-live-title {
    margin: 0; font-size: 22.5px; font-weight: 650; line-height: 1.18;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    color: var(--txt, #e6edf7); max-width: 100%;
  }
  .ed-live-stage .slide.title-slide .ed-live-header {
    top: 26px; left: 40px; right: 40px; margin-left: 0;
    align-items: center; justify-content: center; text-align: center; gap: 5px;
    padding: 5px 12px;
  }
  .ed-live-stage .slide.title-slide .ed-live-header .topic-tag {
    font-size: 9px; opacity: 0.45;
  }
  .ed-live-stage .slide.title-slide .ed-live-header .ed-live-title {
    font-size: 40px; font-weight: 700; line-height: 1.15; text-align: center;
  }
  .ed-live-stage .ed-live-modules {
    position: absolute; top: 0; left: 0;
    width: 1280px; height: 720px;
    transform: scale(0.75);
    transform-origin: 0 0;
  }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime { overflow: hidden; }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime > * { width: 100%; box-sizing: border-box; }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime .foot { padding-right: 12px; }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime h1,
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime h2,
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime h3,
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime h4 { margin: 0; }
  .ed-live-stage .slide.title-slide .ed-live-modules .wysiwyg-module-runtime {
    text-align: center; align-items: center; justify-content: center;
  }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime.ed-mod-overflow {
    outline: 2px dashed rgba(251, 191, 36, 0.92);
    outline-offset: -2px;
  }
  .ed-mod-overflow-badge {
    position: absolute; right: 6px; bottom: 5px; z-index: 8;
    background: rgba(180, 83, 9, 0.95); color: #fef3c7;
    border: 1px solid rgba(251, 191, 36, 0.9); border-radius: 999px;
    padding: 2px 9px; font-size: 12px; font-weight: 700; pointer-events: none;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
  }
  .ed-float-btn.warn {
    background: rgba(245, 158, 11, 0.16);
    border-color: var(--ui-warn, rgba(251, 191, 36, 0.85));
    color: var(--ui-warn, #fde68a);
    font-weight: 700;
  }
  .ed-mod-step-badge {
    position: absolute; top: 4px; right: 4px; z-index: 6;
    background: rgba(15, 23, 42, 0.9); color: #38bdf8;
    border: 1px solid rgba(56, 189, 248, 0.55); border-radius: 999px;
    padding: 1px 6px; font-size: 10px; font-weight: 700; pointer-events: none;
  }
  .ed-live-stage .ed-live-modules .wysiwyg-module-runtime.ed-mod-locked {
    outline: 1px dashed rgba(251, 191, 36, 0.65);
  }
  .ed-mod-lock-badge {
    position: absolute; top: 4px; left: 4px; z-index: 6;
    background: rgba(15, 23, 42, 0.9); color: #fbbf24;
    border: 1px solid rgba(251, 191, 36, 0.55); border-radius: 999px;
    padding: 1px 6px; font-size: 10px; font-weight: 700; pointer-events: none;
  }
  .ed-spacing-layer {
    position: absolute; inset: 0; pointer-events: none;
  }
  .ed-spacing-ind {
    position: absolute; pointer-events: none;
    display: flex; align-items: center; justify-content: center;
  }
  .ed-spacing-ind.x {
    border-top: 1px dashed #22d3ee; height: 0;
  }
  .ed-spacing-ind.y {
    border-left: 1px dashed #22d3ee; width: 0;
  }
  .ed-spacing-badge {
    background: #0284c7; color: #ffffff;
    font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums;
    padding: 1px 4px; border-radius: 4px; white-space: nowrap;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  }
  .ed-stage-shell .canvas-container {
    position: relative !important; z-index: 3; border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 6px; overflow: hidden;
  }
  .ed-guide-layer {
    position: absolute; top: 0; left: 0; width: 960px; height: 540px;
    transform-origin: top left; pointer-events: none; z-index: 2;
  }
  .ed-grid-overlay {
    position: absolute; inset: 0; pointer-events: none; opacity: 0.28;
    background-image:
      linear-gradient(to right, rgba(148, 163, 184, 0.26) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(148, 163, 184, 0.26) 1px, transparent 1px);
  }
  .ed-grid-overlay.hidden { display: none; }
  .ed-snap-line-x {
    position: absolute; top: 0; bottom: 0; left: 0; width: 0; display: none;
    border-left: 1px dashed #38bdf8; pointer-events: none;
  }
  .ed-snap-line-y {
    position: absolute; left: 0; right: 0; top: 0; height: 0; display: none;
    border-top: 1px dashed #38bdf8; pointer-events: none;
  }
  .ed-title-edit-pill {
    position: absolute; top: 6px; right: 10px; z-index: 14;
    background: var(--ui-panel, rgba(15, 23, 42, 0.86)); color: var(--ui-txt, #cbd5e1); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 999px; padding: 2px 9px; font-size: 11px; cursor: pointer;
  }
  .ed-title-edit-pill:hover { color: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8); }
  .ed-float-toolbar {
    position: absolute; z-index: 15; display: none; flex-wrap: wrap; align-items: center;
    gap: 3px; row-gap: 4px; max-width: min(920px, calc(100% - 16px));
    padding: 4px 6px; background: var(--ui-panel, rgba(15, 23, 42, 0.96)); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 8px; box-shadow: 0 10px 26px var(--ui-shadow, rgba(0,0,0,0.55));
  }
  .ed-float-btn {
    display: inline-flex; align-items: center; justify-content: center; gap: 3px;
    background: var(--ui-surface-2, #1e293b); color: var(--ui-txt, #e2e8f0); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; padding: 3px 6px; min-height: 24px; font-size: 11px; font-weight: 500;
    cursor: pointer; white-space: nowrap;
  }
  .ed-float-btn svg {
    width: 14px; height: 14px; display: block; stroke: currentColor; fill: none;
    stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; pointer-events: none;
  }
  .ed-float-btn:hover { background: var(--ui-surface-hover, #334155); border-color: var(--ui-accent, #38bdf8); color: var(--ui-txt-strong, #fff); }
  .ed-float-btn.active, .ed-float-btn.active:hover {
    background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: var(--ui-accent-ink, #ffffff);
  }
  .ed-float-btn.danger { color: var(--ui-danger, #fca5a5); }
  .ed-float-btn.danger:hover { background: var(--ui-danger, #dc2626); border-color: var(--ui-danger, #ef4444); color: #fff; }
  .ed-float-sep {
    display: inline-block; width: 1px; height: 16px;
    background: var(--ui-border-strong, #334155); margin: 0 2px; flex-shrink: 0;
  }
  .ed-inline-edit-overlay {
    position: absolute; z-index: 30; background: var(--ui-panel, rgba(10, 17, 34, 0.96));
    border: 2px solid var(--ui-accent, #38bdf8); border-radius: 8px; padding: 8px;
    box-shadow: 0 14px 36px var(--ui-shadow, rgba(0,0,0,0.68)); color: var(--ui-txt, #e2e8f0); display: flex; flex-direction: column; gap: 6px;
  }
  .ed-inline-input, .ed-inline-textarea {
    width: 100%; background: var(--ui-input-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; padding: 6px 8px; font: inherit; font-size: 12px; outline: none;
  }
  .ed-inline-input:focus, .ed-inline-textarea:focus { border-color: var(--ui-accent, #38bdf8); }
  .ed-inline-actions {
    display: flex; align-items: center; justify-content: space-between;
    gap: 6px; font-size: 11px; color: var(--ui-mut, #94a3b8);
  }
  .ed-inline-grid { display: flex; flex-direction: column; gap: 5px; max-height: 220px; overflow: auto; }
  .ed-inline-kpi-row { display: grid; grid-template-columns: 1.4fr 1fr 0.7fr; gap: 4px; }
  .ed-inline-table { width: 100%; border-collapse: collapse; }
  .ed-inline-table th, .ed-inline-table td { padding: 2px; border: 1px solid var(--ui-border, #1e293b); }
  .ed-marquee-rect {
    position: fixed; z-index: 1200; pointer-events: none;
    border: 1.5px solid var(--ui-accent, #38bdf8);
    background: rgba(56, 189, 248, 0.14);
    border-radius: 3px; display: none;
    box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.25);
  }
  .ed-live-mod.ed-marquee-hit {
    outline: 2px solid var(--ui-accent, #38bdf8) !important;
    outline-offset: 1px;
  }
`;

export function computeMarqueeHitIds(marqueeRect, items, opts = {}) {
  if (!marqueeRect || !Array.isArray(items)) return [];
  const minX = Math.min(Number(marqueeRect.x1) || 0, Number(marqueeRect.x2) || 0);
  const maxX = Math.max(Number(marqueeRect.x1) || 0, Number(marqueeRect.x2) || 0);
  const minY = Math.min(Number(marqueeRect.y1) || 0, Number(marqueeRect.y2) || 0);
  const maxY = Math.max(Number(marqueeRect.y1) || 0, Number(marqueeRect.y2) || 0);
  const skipLocked = opts.skipLocked !== false;
  const hit = [];
  if (opts.additive && opts.baseIds) {
    for (const id of opts.baseIds) {
      if (id) hit.push(id);
    }
  }
  const seen = new Set(hit);
  items.forEach((it) => {
    if (!it || !it.id) return;
    if (skipLocked && it.locked) return;
    const x = Number(it.x) || 0;
    const y = Number(it.y) || 0;
    const w = Number(it.w) || 0;
    const h = Number(it.h) || 0;
    if (x < maxX && x + w > minX && y < maxY && y + h > minY && !seen.has(it.id)) {
      seen.add(it.id);
      hit.push(it.id);
    }
  });
  return hit;
}

function ensureLiveStageCss() {
  if (typeof document === 'undefined' || !document.head || typeof document.getElementById !== 'function') return;
  if (document.getElementById('showkit-live-stage-css')) return;
  const st = document.createElement('style');
  st.id = 'showkit-live-stage-css';
  st.textContent = LIVE_STAGE_CSS;
  document.head.appendChild(st);
}

/**
 * Creates a transparent interactive Fabric.Group handle wrapper around exact (w, h)
 * bounds so the live DOM/SVG ShowKit slide underneath remains crisp and visible.
 */
function createLiveModuleHandle(fabricLib, kind, w, h, colors, pos = {}) {
  const safeW = Math.max(40, Math.round(w));
  const safeH = Math.max(28, Math.round(h));
  const accent = MODULE_COLORS[kind] || colors?.accent || colors?.blue || '#38bdf8';

  const hitRect = new fabricLib.Rect({
    left: 0,
    top: 0,
    width: safeW,
    height: safeH,
    fill: 'rgba(255,255,255,0.004)',
    strokeWidth: 0,
    rx: 6,
    ry: 6
  });
  const guideRect = new fabricLib.Rect({
    left: 0.75,
    top: 0.75,
    width: Math.max(2, safeW - 2.5),
    height: Math.max(2, safeH - 2.5),
    fill: 'transparent',
    stroke: accent,
    strokeWidth: 1,
    strokeDashArray: [4, 4],
    opacity: 0.25,
    rx: 6,
    ry: 6
  });

  const group = new fabricLib.Group([hitRect, guideRect], {
    left: Math.round(pos.left ?? 40),
    top: Math.round(pos.top ?? 40),
    originX: 'left',
    originY: 'top',
    lockRotation: true,
    hasRotatingPoint: false,
    borderColor: '#38bdf8',
    cornerColor: '#38bdf8',
    cornerStrokeColor: '#070d1a',
    cornerSize: 9,
    transparentCorners: false,
    padding: 0
  });
  group.setControlVisible('mtr', false);
  group._guideRect = guideRect;

  if (group.width && Math.abs(group.width - safeW) > 0.001) {
    group.set('scaleX', safeW / group.width);
  }
  if (group.height && Math.abs(group.height - safeH) > 0.001) {
    group.set('scaleY', safeH / group.height);
  }

  return group;
}

/**
 * Creates and manages the interactive Fabric.js 960x540 live-slide stage.
 */
export function createCanvasController(opts = {}) {
  let fabricLib = opts.fabric || (typeof window !== 'undefined' ? window.fabric : null);
  const hasCallback = {
    onAlignModule: typeof opts.onAlignModule === 'function',
    onDistributeModules: typeof opts.onDistributeModules === 'function',
    onReorderZ: typeof opts.onReorderZ === 'function',
    onDuplicateModule: typeof opts.onDuplicateModule === 'function',
    onDeleteModule: typeof opts.onDeleteModule === 'function',
    onInlineEdit: typeof opts.onInlineEdit === 'function',
    onSlideTitleEdit: typeof opts.onSlideTitleEdit === 'function',
    onLiveBounds: typeof opts.onLiveBounds === 'function',
    onToggleLockModule: typeof opts.onToggleLockModule === 'function',
    onToggleGroupSelection: typeof opts.onToggleGroupSelection === 'function',
    onSaveSnippet: typeof opts.onSaveSnippet === 'function'
  };
  const callbacks = {
    onSelect: opts.onSelect || (() => {}),
    onChange: opts.onChange || (() => {}),
    onZoomChange: opts.onZoomChange || (() => {}),
    onContextMenu: opts.onContextMenu || (() => {}),
    onDropModule: opts.onDropModule || (() => {}),
    onDoubleClick: opts.onDoubleClick || (() => {}),
    onAlignModule: opts.onAlignModule || (() => {}),
    onDistributeModules: opts.onDistributeModules || (() => {}),
    onReorderZ: opts.onReorderZ || (() => {}),
    onDuplicateModule: opts.onDuplicateModule || (() => {}),
    onDeleteModule: opts.onDeleteModule || (() => {}),
    onInlineEdit: opts.onInlineEdit || (() => {}),
    onSlideTitleEdit: opts.onSlideTitleEdit || (() => {}),
    onLiveBounds: opts.onLiveBounds || (() => {}),
    onToggleLockModule: opts.onToggleLockModule || (() => {}),
    onToggleGroupSelection: opts.onToggleGroupSelection || (() => {}),
    onSaveSnippet: opts.onSaveSnippet || (() => {})
  };

  let areaEl = null;
  let stageShellEl = null;
  let liveStageEl = null;
  let guideLayerEl = null;
  let gridOverlayEl = null;
  let snapLineXEl = null;
  let snapLineYEl = null;
  let spacingLayerEl = null;
  let titlePillEl = null;
  let floatToolbarEl = null;
  let inlineOverlayEl = null;
  let canvas = null;
  let objects = []; // { id, kind, cfg, fabricObj }
  let liveModuleEls = new Map();
  let liveStageModulesEl = null;
  let selectedId = null;
  let selectedIds = new Set();
  let multiDragOrigin = null;
  let isInteracting = false;
  let lastMoveStageX = null;
  let lastMoveStageY = null;
  let zoom = 1;
  let gridEnabled = true;
  let snapEnabled = true;
  let gridLines = [];
  let snapLines = [];
  let themeColors = opts.colors || {
    bg: '#070d1a',
    panel: '#0f172a',
    txt: '#e6edf7',
    mut: '#93a4bf',
    accent: '#38bdf8',
    line: '#22304d'
  };
  let currentSlideTitle = 'Ohne Titel';
  let currentSlideCentered = false;
  let currentMeta = {
    topicName: 'Thema',
    topicIndex: 1,
    topicCount: 1,
    slideNum: 1,
    totalSlides: 1,
    theme: null,
    master: null,
    topics: null,
    topicIdx: -1,
    slideIdx: -1,
    speaker: '',
    speakerColor: ''
  };
  let headerEl = null;
  let nextId = 1;
  let isPanning = false;
  let panLast = { x: 0, y: 0 };
  let spaceDown = false;
  let marqueeEl = null;
  let marqueeState = null;
  let pendingMultiCollapseId = null;
  let touchState = null;
  let suppressSelection = 0;

  function withSuppressedSelection(fn) {
    suppressSelection++;
    try {
      return fn();
    } finally {
      suppressSelection--;
    }
  }

  const genId = () => 'm' + (nextId++);

  function resolveStageTheme() {
    const raw = Object.assign({}, currentMeta.theme || {}, themeColors || {});
    const out = Object.assign({}, THEME_DEFAULTS, raw);
    if (!raw.chart1 && (raw.blue || raw.accent)) {
      delete out.chart1;
      delete out.chart2;
      delete out.chart3;
      delete out.chart4;
      delete out.chart5;
      delete out.chart6;
    }
    return out;
  }

  function renderLiveStage() {
    if (!liveStageEl) return;
    liveStageEl.innerHTML = '';
    liveModuleEls.clear();
    liveStageModulesEl = null;

    const mergedTheme = resolveStageTheme();
    applyTheme(liveStageEl, mergedTheme);
    liveStageEl.style.background = mergedTheme.bg || '#070d1a';
    liveStageEl.style.color = mergedTheme.txt || '#e6edf7';

    const sec = document.createElement('section');
    sec.className = 'slide active' + (currentSlideCentered ? ' title-slide' : '');
    sec.dataset.topicTagMode = resolveTopicTagMode(currentMeta.master);
    if (currentMeta.designStyle) {
      sec.dataset.designStyle = currentMeta.designStyle;
    } else {
      delete sec.dataset.designStyle;
    }
    const bg = currentMeta.background;
    if (bg && (bg.themeMode === 'dark' || bg.themeMode === 'light')) {
      sec.dataset.slideTheme = bg.themeMode;
    } else {
      delete sec.dataset.slideTheme;
    }
    if (bg && (bg.color || bg.gradient || bg.image)) {
      const bgLayer = document.createElement('div');
      bgLayer.className = 'slide-bg-layer';
      if (bg.gradient) bgLayer.style.background = bg.gradient;
      else if (bg.color) bgLayer.style.background = bg.color;
      if (bg.image) {
        const bgImg = document.createElement('img');
        bgImg.className = 'slide-bg-img';
        bgImg.src = bg.image;
        bgImg.alt = '';
        if (bg.imageFit) bgImg.style.objectFit = bg.imageFit;
        if (bg.imagePos) bgImg.style.objectPosition = bg.imagePos;
        bgLayer.appendChild(bgImg);
      }
      if (bg.overlay || bg.overlayOpacity !== undefined) {
        const bgOverlay = document.createElement('div');
        bgOverlay.className = 'slide-bg-overlay';
        const ov = bg.overlayColor || bg.overlay;
        if (ov) bgOverlay.style.background = ov;
        if (bg.overlayOpacity !== undefined) bgOverlay.style.opacity = String(bg.overlayOpacity);
        bgLayer.appendChild(bgOverlay);
      }
      sec.appendChild(bgLayer);
    }

    const fit = document.createElement('div');
    fit.className = 'slide-fit';

    const header = document.createElement('div');
    header.className = 'ed-live-header';
    headerEl = header;

    const tag = document.createElement('div');
    tag.className = 'topic-tag';
    const tIdx = Math.max(1, Number(currentMeta.topicIndex) || 1);
    const tCnt = Math.max(1, Number(currentMeta.topicCount) || 1);
    const tName = currentMeta.topicName || 'Thema';
    renderTopicTagContent(tag, tIdx - 1, tCnt, tName);

    const h1 = document.createElement('h1');
    h1.className = 'ed-live-title';
    h1.textContent = currentSlideTitle || 'Ohne Titel';
    header.append(tag, h1);

    const body = document.createElement('div');
    body.className = 'slide-body';

    const stage = document.createElement('div');
    stage.className = 'wysiwyg-stage-runtime ed-live-modules';
    liveStageModulesEl = stage;
    const slideModSpecs = objects.map((o) => ({ type: o.kind, ...deepClone(o.cfg), _canvasId: o.id }));
    const slideParams = {};
    slideModSpecs.forEach((m) => {
      if (m && m.type === 'paramControls' && Array.isArray(m.params)) {
        m.params.forEach((p) => {
          if (p && typeof p.name === 'string' && p.name && typeof p.value === 'number' && isFinite(p.value)) {
            slideParams[p.name] = p.value;
          }
        });
      }
    });
    stage._showkitParams = slideParams;
    const liveCtx = {
      modules: slideModSpecs,
      bodyEl: stage,
      params: slideParams,
      staticOnly: true,
      topics: currentMeta.topics || null,
      topicIdx: typeof currentMeta.topicIdx === 'number' ? currentMeta.topicIdx : Math.max(0, (Number(currentMeta.topicIndex) || 1) - 1),
      slideIdx: typeof currentMeta.slideIdx === 'number' ? currentMeta.slideIdx : -1
    };

    objects.forEach((item, idx) => {
      const dims = calcScaledDimensions(item.fabricObj);
      const bx = Math.round(item.fabricObj.left ?? 0);
      const by = Math.round(item.fabricObj.top ?? 0);
      const bw = Math.max(40, dims.w);
      const bh = Math.max(28, dims.h);

      const wrap = document.createElement('div');
      wrap.className = 'wysiwyg-module-runtime';
      wrap.dataset.modId = item.id;
      wrap._baseX = bx;
      wrap._baseY = by;
      wrap._baseW = bw;
      wrap._baseH = bh;
      wrap.style.left = Math.round(bx * STAGE_REF_SCALE) + 'px';
      wrap.style.top = Math.round(by * STAGE_REF_SCALE) + 'px';
      wrap.style.width = Math.round(bw * STAGE_REF_SCALE) + 'px';
      wrap.style.height = Math.round(bh * STAGE_REF_SCALE) + 'px';
      const hasOverflowFx = (item.cfg?.customStyle?.shadow && item.cfg.customStyle.shadow !== 'none') || Number(item.cfg?.customStyle?.rotate);
      wrap.style.overflow = hasOverflowFx ? 'visible' : 'hidden';

      const modSpec = { ...slideModSpecs[idx] };
      delete modSpec._canvasId;
      let node;
      try {
        node = renderModule(modSpec, liveCtx);
      } catch (err) {
        node = document.createElement('div');
        node.className = 'panel';
        node.style.borderColor = '#f87171';
        node.style.color = '#f87171';
        node.style.padding = '8px';
        node.style.fontSize = '12px';
        node.textContent = `${MODULE_NAMES[item.kind] || item.kind}: ${err.message}`;
      }
      wrap.appendChild(node);
      wrap.classList.toggle('ed-mod-hidden', Boolean(item.cfg?.hidden));
      if (item.locked) {
        wrap.classList.add('ed-mod-locked');
        const lBadge = document.createElement('span');
        lBadge.className = 'ed-mod-lock-badge';
        lBadge.textContent = '\uD83D\uDD12 Gesperrt';
        wrap.appendChild(lBadge);
      }
      if (Number(item.cfg?.step) > 0) {
        const badge = document.createElement('span');
        badge.className = 'ed-mod-step-badge';
        badge.textContent = 'Schritt ' + Number(item.cfg.step);
        wrap.appendChild(badge);
      }
      stage.appendChild(wrap);
      liveModuleEls.set(item.id, wrap);
    });

    body.appendChild(stage);
    fit.append(header, body);
    sec.appendChild(fit);
    if (currentMeta.master || currentMeta.speaker || currentMeta.footerText) {
      const mLayer = renderMasterLayer(currentMeta.master || {}, {
        slideNum: currentMeta.slideNum || 1,
        totalSlides: currentMeta.totalSlides || 1,
        isTitleSlide: currentSlideCentered,
        speaker: currentMeta.speaker || '',
        speakerColor: currentMeta.speakerColor || '',
        footerText: currentMeta.footerText || '',
        hideFooter: Boolean(currentMeta.hideFooter)
      });
      if (mLayer) sec.appendChild(mLayer);
    }
    liveStageEl.appendChild(sec);
    syncAllOverflowVisuals();
    syncMultiSelectVisuals();
  }

  function measureWrapOverflow(wrap) {
    if (!wrap || !wrap.clientWidth || !wrap.clientHeight) {
      return { overflowY: 0, overflowX: 0, overflows: false, neededHStage: 0 };
    }
    const contentNode = wrap.firstElementChild;
    const contentScrollH = contentNode ? Math.max(wrap.scrollHeight, contentNode.scrollHeight || 0) : wrap.scrollHeight;
    const contentScrollW = contentNode ? Math.max(wrap.scrollWidth, contentNode.scrollWidth || 0) : wrap.scrollWidth;
    const overflowY = Math.max(0, contentScrollH - wrap.clientHeight);
    const overflowX = Math.max(0, contentScrollW - wrap.clientWidth);
    const overflows = overflowY > 4 || overflowX > 6;
    const neededHStage = Math.ceil((contentScrollH + 4) / STAGE_REF_SCALE);
    return { overflowY, overflowX, overflows, neededHStage };
  }

  function syncModuleOverflowVisual(item, wrap) {
    if (!item || !wrap) return false;
    const oldBadge = wrap.querySelector('.ed-mod-overflow-badge');
    if (oldBadge) oldBadge.remove();
    const info = measureWrapOverflow(wrap);
    wrap.classList.toggle('ed-mod-overflow', info.overflows);
    if (info.overflows) {
      const ov = document.createElement('span');
      ov.className = 'ed-mod-overflow-badge';
      ov.textContent = '\u26A0 Abgeschnitten';
      wrap.appendChild(ov);
    }
    return info.overflows;
  }

  function syncAllOverflowVisuals() {
    objects.forEach((item) => {
      const wrap = liveModuleEls.get(item.id);
      if (wrap) syncModuleOverflowVisual(item, wrap);
    });
  }

  function fitModuleToContent(id, opts = {}) {
    const item = objects.find((o) => o.id === id);
    const wrap = liveModuleEls.get(id);
    if (!item || !wrap || !canvas || item.locked) return { changed: false };
    if (!wrap.clientWidth || !wrap.clientHeight) return { changed: false };

    const curDims = calcScaledDimensions(item.fabricObj);
    const curLeft = Math.round(item.fabricObj.left ?? 0);
    const curTop = Math.round(item.fabricObj.top ?? 0);

    const prevH = wrap.style.height;
    const prevOv = wrap.style.overflow;
    const badge = wrap.querySelector('.ed-mod-overflow-badge');
    if (badge) badge.style.display = 'none';
    wrap.style.height = 'auto';
    wrap.style.overflow = 'visible';
    const child = wrap.firstElementChild;
    const measuredRefH = Math.max(wrap.scrollHeight || 0, child ? (child.scrollHeight || 0) : 0);
    wrap.style.height = prevH;
    wrap.style.overflow = prevOv;
    if (badge) badge.style.display = '';

    if (!(measuredRefH > 0)) return { changed: false };
    const neededStageH = Math.ceil((measuredRefH + 6) / STAGE_REF_SCALE);
    const maxStageH = Math.max(curDims.h, STAGE_HEIGHT - 16 - curTop);
    const minStageH = opts.allowShrink ? 28 : curDims.h;
    const nextH = Math.max(minStageH, Math.min(maxStageH, neededStageH));
    if (nextH === curDims.h) {
      syncModuleOverflowVisual(item, wrap);
      return { changed: false, h: curDims.h };
    }

    withSuppressedSelection(() => {
      const stackIdx = canvas.getObjects().indexOf(item.fabricObj);
      const wasSelected = selectedId === id;
      const prevObj = item.fabricObj;
      const rebuilt = createLiveModuleHandle(fabricLib, item.kind, curDims.w, nextH, themeColors, { left: curLeft, top: curTop });
      item.fabricObj = rebuilt;
      if (item.locked) applyLockToFabricObj(item);
      canvas.remove(prevObj);
      canvas.add(rebuilt);
      if (stackIdx >= gridLines.length) canvas.moveTo(rebuilt, stackIdx);
      if (wasSelected) canvas.setActiveObject(rebuilt);
    });
    syncLiveModuleRect(item, false);
    canvas.renderAll();
    updateFloatToolbar();
    return { changed: true, h: nextH };
  }

  function getOverflowingModules() {
    const out = [];
    objects.forEach((item) => {
      const wrap = liveModuleEls.get(item.id);
      if (!wrap) return;
      const info = measureWrapOverflow(wrap);
      if (info.overflows) {
        out.push({ id: item.id, kind: item.kind, overflowY: info.overflowY, overflowX: info.overflowX });
      }
    });
    return out;
  }

  function refreshSingleLiveModule(item) {
    if (!item || !liveStageModulesEl) {
      renderLiveStage();
      return;
    }
    const hasLinkedDeps = objects.some(
      (o) => o.kind === 'table' || o.kind === 'paramControls' || (o.kind === 'chart' && o.cfg?.cfg?.source?.type === 'table') || (o.kind === 'stackLegend' && o.cfg?.chartRefId)
    );
    const wrap = liveModuleEls.get(item.id);
    if (hasLinkedDeps || !wrap) {
      renderLiveStage();
      return;
    }
    syncLiveModuleRect(item, false);
    const liveCtx = {
      modules: objects.map((it) => Object.assign({ type: it.kind }, it.cfg || {})),
      bodyEl: liveStageModulesEl,
      params: liveStageModulesEl._showkitParams || {},
      staticOnly: true,
      topics: currentMeta.topics || null,
      topicIdx: typeof currentMeta.topicIdx === 'number' ? currentMeta.topicIdx : Math.max(0, (Number(currentMeta.topicIndex) || 1) - 1),
      slideIdx: typeof currentMeta.slideIdx === 'number' ? currentMeta.slideIdx : -1
    };
    const modSpec = { type: item.kind, ...deepClone(item.cfg) };
    let node;
    try {
      node = renderModule(modSpec, liveCtx);
    } catch (err) {
      node = document.createElement('div');
      node.className = 'panel';
      node.style.borderColor = '#f87171';
      node.style.color = '#f87171';
      node.style.padding = '8px';
      node.style.fontSize = '12px';
      node.textContent = `${MODULE_NAMES[item.kind] || item.kind}: ${err.message}`;
    }
    wrap.innerHTML = '';
    const hasOverflowFx = (item.cfg?.customStyle?.shadow && item.cfg.customStyle.shadow !== 'none') || Number(item.cfg?.customStyle?.rotate);
    wrap.style.overflow = hasOverflowFx ? 'visible' : 'hidden';
    wrap.appendChild(node);
    wrap.classList.toggle('ed-mod-locked', Boolean(item.locked));
    wrap.classList.toggle('ed-mod-hidden', Boolean(item.cfg?.hidden));
    if (item.locked) {
      const lBadge = document.createElement('span');
      lBadge.className = 'ed-mod-lock-badge';
      lBadge.textContent = '\uD83D\uDD12 Gesperrt';
      wrap.appendChild(lBadge);
    }
    if (Number(item.cfg?.step) > 0) {
      const badge = document.createElement('span');
      badge.className = 'ed-mod-step-badge';
      badge.textContent = 'Schritt ' + Number(item.cfg.step);
      wrap.appendChild(badge);
    }
    syncModuleOverflowVisual(item, wrap);
    syncMultiSelectVisuals();
  }

  function syncMultiSelectVisuals() {
    objects.forEach((o) => {
      const isSel = selectedIds.has(o.id) || o.id === selectedId;
      const isMulti = selectedIds.size > 1 && selectedIds.has(o.id);
      if (o.fabricObj?._guideRect) {
        o.fabricObj._guideRect.set({
          opacity: isSel ? 0.9 : 0.25,
          strokeDashArray: isSel ? null : [4, 4],
          strokeWidth: isMulti ? 2.2 : 1.2
        });
      }
      const domEl = liveModuleEls.get(o.id);
      if (domEl) {
        domEl.classList.toggle('ed-multi-selected', isMulti);
        domEl.style.outline = isMulti ? '2px dashed rgba(56, 189, 248, 0.85)' : '';
      }
    });
    if (canvas) canvas.requestRenderAll?.();
  }

  function syncLiveModuleRect(item, useTransformDuringDrag = false) {
    if (!item) return;
    const el = liveModuleEls.get(item.id);
    if (!el) return;
    if (useTransformDuringDrag) {
      const bx = el._baseX ?? 0;
      const by = el._baseY ?? 0;
      const dx = Math.round((Math.round(item.fabricObj.left ?? 0) - bx) * STAGE_REF_SCALE);
      const dy = Math.round((Math.round(item.fabricObj.top ?? 0) - by) * STAGE_REF_SCALE);
      el.style.willChange = 'transform';
      el.style.transform = (dx || dy) ? `translate3d(${dx}px, ${dy}px, 0)` : '';
      return;
    }
    el.style.willChange = '';
    el.style.transform = '';
    const dims = calcScaledDimensions(item.fabricObj);
    const nx = Math.round(item.fabricObj.left ?? 0);
    const ny = Math.round(item.fabricObj.top ?? 0);
    const nw = Math.max(40, dims.w);
    const nh = Math.max(28, dims.h);
    el._baseX = nx;
    el._baseY = ny;
    el._baseW = nw;
    el._baseH = nh;
    el.style.left = Math.round(nx * STAGE_REF_SCALE) + 'px';
    el.style.top = Math.round(ny * STAGE_REF_SCALE) + 'px';
    el.style.width = Math.round(nw * STAGE_REF_SCALE) + 'px';
    el.style.height = Math.round(nh * STAGE_REF_SCALE) + 'px';
    syncModuleOverflowVisual(item, el);
  }

  function updateFloatToolbar() {
    if (!floatToolbarEl) return;
    const item = objects.find((o) => o.id === selectedId);
    if (!item || inlineOverlayEl || isInteracting) {
      floatToolbarEl.style.display = 'none';
      return;
    }

    const textGroup = floatToolbarEl.querySelector('.ed-float-text-group');
    if (textGroup) {
      const isTextMod = TEXT_TOOLBAR_KINDS.has(item.kind);
      textGroup.style.display = isTextMod ? 'inline-flex' : 'none';
      if (isTextMod) {
        const align = item.cfg?.textAlign || (currentSlideCentered ? 'center' : 'left');
        textGroup.querySelectorAll('[data-action^="text-align:"]').forEach((btn) => {
          btn.classList.toggle('active', btn.dataset.action === 'text-align:' + align);
        });
        const bBtn = textGroup.querySelector('[data-action="text-style:bold"]');
        if (bBtn) bBtn.classList.toggle('active', isCfgBold(item.kind, item.cfg));
        const iBtn = textGroup.querySelector('[data-action="text-style:italic"]');
        if (iBtn) iBtn.classList.toggle('active', item.cfg?.fontStyle === 'italic');
        const uBtn = textGroup.querySelector('[data-action="text-style:underline"]');
        if (uBtn) uBtn.classList.toggle('active', hasDecorationToken(item.cfg, 'underline'));
        const sBtn = textGroup.querySelector('[data-action="text-style:strike"]');
        if (sBtn) sBtn.classList.toggle('active', hasDecorationToken(item.cfg, 'line-through'));
      }
    }
    const fitBtn = floatToolbarEl.querySelector('[data-action="fit-content"]');
    if (fitBtn) {
      const domEl = liveModuleEls.get(item.id);
      const isOv = Boolean(domEl && domEl.classList.contains('ed-mod-overflow'));
      fitBtn.style.display = (isOv || AUTO_GROW_KINDS.has(item.kind) || item.kind === 'table' || item.kind === 'pillars' || item.kind === 'balanceSheet') ? '' : 'none';
      fitBtn.classList.toggle('warn', isOv);
      fitBtn.textContent = isOv ? '\u26A0 Anpassen' : '\u2922 Höhe';
      fitBtn.title = isOv ? 'Inhalt ist abgeschnitten: Box-Höhe automatisch anpassen' : 'Box-Höhe an Inhalt anpassen';
      fitBtn.disabled = Boolean(item.locked);
    }
    const lockBtn = floatToolbarEl.querySelector('[data-action="lock"]');
    if (lockBtn) {
      lockBtn.classList.toggle('active', Boolean(item.locked));
      lockBtn.textContent = item.locked ? '\uD83D\uDD12' : '\uD83D\uDD13';
      lockBtn.title = item.locked ? 'Modul entsperren' : 'Modul sperren';
    }
    const grpBtn = floatToolbarEl.querySelector('[data-action="group"]');
    if (grpBtn) {
      const selObjs = objects.filter((o) => selectedIds.has(o.id) || o.id === selectedId);
      const hasGroup = selObjs.some((o) => Boolean(o.groupId));
      const canGroup = selObjs.length >= 2;
      grpBtn.style.display = (hasGroup || canGroup) ? '' : 'none';
      grpBtn.classList.toggle('active', hasGroup);
      grpBtn.textContent = hasGroup ? 'Entgruppieren' : 'Gruppieren';
      grpBtn.title = hasGroup ? 'Gruppe aufheben (Strg+Shift+G)' : 'Auswahl gruppieren (Strg+G)';
    }
    floatToolbarEl.querySelectorAll('[data-action^="align:"], [data-action="del"]').forEach((btn) => {
      btn.disabled = Boolean(item.locked);
    });

    const dims = calcScaledDimensions(item.fabricObj);
    let modLeft = (item.fabricObj.left ?? 0) * zoom;
    let modTop = (item.fabricObj.top ?? 0) * zoom;
    let modBottom = ((item.fabricObj.top ?? 0) + dims.h) * zoom;
    if (selectedIds.size > 1) {
      let minX = Infinity, minY = Infinity, maxY = -Infinity;
      selectedIds.forEach((sid) => {
        const so = objects.find((o) => o.id === sid);
        if (!so || !so.fabricObj) return;
        const sd = calcScaledDimensions(so.fabricObj);
        const sx = so.fabricObj.left ?? 0;
        const sy = so.fabricObj.top ?? 0;
        if (sx < minX) minX = sx;
        if (sy < minY) minY = sy;
        if (sy + sd.h > maxY) maxY = sy + sd.h;
      });
      if (Number.isFinite(minX)) {
        modLeft = minX * zoom;
        modTop = minY * zoom;
        modBottom = maxY * zoom;
      }
    }
    const stageW = STAGE_WIDTH * zoom;
    const stageH = STAGE_HEIGHT * zoom;

    floatToolbarEl.style.left = '4px';
    floatToolbarEl.style.top = '4px';
    floatToolbarEl.style.display = 'flex';
    const tbW = floatToolbarEl.offsetWidth || 380;
    const tbH = floatToolbarEl.offsetHeight || 30;
    const left = Math.max(4, Math.min(Math.max(4, stageW - tbW - 4), modLeft));
    let top = modTop - tbH - 8;
    if (top < 4) {
      top = Math.min(Math.max(4, stageH - tbH - 4), modBottom + 8);
    }
    floatToolbarEl.style.left = Math.round(left) + 'px';
    floatToolbarEl.style.top = Math.round(top) + 'px';
  }

  function closeInlineOverlay() {
    if (inlineOverlayEl) {
      inlineOverlayEl.remove();
      inlineOverlayEl = null;
    }
    updateFloatToolbar();
  }

  function openInlineSlideTitleEditor() {
    if (!stageShellEl) return;
    closeInlineOverlay();

    let draftCentered = currentSlideCentered;
    const stageW = Math.round(STAGE_WIDTH * zoom);
    const ovW = Math.min(520, Math.max(260, stageW - 48));
    const overlay = document.createElement('div');
    overlay.className = 'ed-inline-edit-overlay';
    overlay.style.width = ovW + 'px';
    overlay.style.zIndex = '30';

    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'ed-inline-input';
    inp.value = currentSlideTitle || '';
    inp.placeholder = 'Folientitel eingeben...';
    inp.style.fontSize = '15px';
    inp.style.fontWeight = '650';

    const centerToggleBtn = document.createElement('button');
    centerToggleBtn.type = 'button';
    centerToggleBtn.className = 'ed-float-btn' + (draftCentered ? ' active' : '');
    centerToggleBtn.textContent = '★ Titelfolie / Zentriert';
    centerToggleBtn.title = 'Folientitel groß & zentriert als Titelfolie darstellen';

    const syncOverlayPos = () => {
      if (draftCentered) {
        overlay.style.left = Math.max(8, Math.round((stageW - ovW) / 2)) + 'px';
        overlay.style.top = Math.max(8, Math.round(22 * zoom)) + 'px';
        inp.style.textAlign = 'center';
      } else {
        overlay.style.left = Math.max(8, Math.round(36 * zoom)) + 'px';
        overlay.style.top = Math.max(6, Math.round(10 * zoom)) + 'px';
        inp.style.textAlign = 'left';
      }
      centerToggleBtn.classList.toggle('active', draftCentered);
    };
    syncOverlayPos();

    centerToggleBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    centerToggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      draftCentered = !draftCentered;
      syncOverlayPos();
    });

    const actions = document.createElement('div');
    actions.className = 'ed-inline-actions';
    actions.innerHTML = '<span>Folientitel · Enter: Speichern · Esc: Abbrechen</span>';

    const btnWrap = document.createElement('span');
    btnWrap.style.display = 'inline-flex';
    btnWrap.style.gap = '4px';
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'ed-float-btn';
    okBtn.textContent = '✓';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ed-float-btn';
    cancelBtn.textContent = '✕';
    btnWrap.append(centerToggleBtn, okBtn, cancelBtn);
    actions.appendChild(btnWrap);

    overlay.append(inp, actions);
    ['mousedown', 'click', 'dblclick'].forEach((ev) => {
      overlay.addEventListener(ev, (e) => e.stopPropagation());
    });

    let settled = false;
    const cancel = () => {
      if (settled) return;
      settled = true;
      closeInlineOverlay();
    };
    const commit = () => {
      if (settled) return;
      settled = true;
      const nextTitle = inp.value.trim() || currentSlideTitle;
      const centeredChanged = draftCentered !== currentSlideCentered;
      closeInlineOverlay();
      if (nextTitle !== currentSlideTitle || centeredChanged) {
        currentSlideTitle = nextTitle;
        updateSlideMeta({ title: nextTitle, centered: draftCentered });
        if (hasCallback.onSlideTitleEdit) callbacks.onSlideTitleEdit(nextTitle, draftCentered);
        else callbacks.onChange({ reason: 'slide-title', title: nextTitle, centered: draftCentered });
      }
    };

    okBtn.addEventListener('click', commit);
    cancelBtn.addEventListener('click', cancel);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    overlay.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!settled && inlineOverlayEl === overlay && !overlay.contains(document.activeElement)) {
          commit();
        }
      }, 15);
    });

    inlineOverlayEl = overlay;
    updateFloatToolbar();
    stageShellEl.appendChild(overlay);
    inp.focus();
    inp.select();
  }

  function openChartEditorByItem(item, initialTab = 'data') {
    if (!item || item.kind !== 'chart') return false;
    closeInlineOverlay();
    const slideModSpecs = objects.map((o) => ({ type: o.kind, ...deepClone(o.cfg), _canvasId: o.id }));
    openChartStudioOverlay({
      kind: item.cfg?.kind || 'bar',
      cfg: item.cfg?.cfg || getDefaultConfig('chart').cfg,
      slideModules: slideModSpecs,
      initialTab,
      onEnsureTableRefId: (tableIdx, tblMod) => {
        const tblObj = objects.find((o) => o.id === tblMod?._canvasId)
          || objects.filter((o) => o.kind === 'table')[tableIdx];
        if (!tblObj) return `tbl-${tableIdx + 1}`;
        if (!tblObj.cfg.refId) {
          tblObj.cfg.refId = 'tbl-' + (tableIdx + 1) + '-' + Date.now().toString(36).slice(-4);
        }
        return tblObj.cfg.refId;
      },
      onCommit: (nextChartCfg, nextKind) => {
        if (!item.cfg) item.cfg = { kind: 'bar', cfg: {}, legend: [] };
        if (nextKind) item.cfg.kind = nextKind;
        item.cfg.cfg = nextChartCfg;
        updateModuleVisual(item.id, null);
        if (hasCallback.onInlineEdit) callbacks.onInlineEdit(item.id, deepClone(item.cfg));
        else callbacks.onChange({ reason: 'chart-studio', item });
      },
      onCancel: () => {}
    });
    return true;
  }

  function openInlineModuleEditor(item) {
    if (item && item.locked) return false;
    if (item && item.kind === 'chart') {
      return openChartEditorByItem(item);
    }
    if (!item || !stageShellEl || !INLINE_EDITABLE_KINDS.has(item.kind)) return false;
    closeInlineOverlay();

    const dims = calcScaledDimensions(item.fabricObj);
    const stageW = STAGE_WIDTH * zoom;
    const stageH = STAGE_HEIGHT * zoom;
    const rawLeft = Math.round((item.fabricObj.left ?? 0) * zoom);
    const rawTop = Math.round((item.fabricObj.top ?? 0) * zoom);
    const minW = item.kind === 'kpiCards' || item.kind === 'table' || item.kind === 'panel' || item.kind === 'grid2' || item.kind === 'compare' || item.kind === 'pillars'
      ? 400
      : 240;
    const ovW = Math.min(Math.max(minW, Math.round(dims.w * zoom)), Math.max(minW, stageW - 16));
    const ovLeft = Math.max(8, Math.min(Math.max(8, stageW - ovW - 8), rawLeft));
    const ovTop = Math.max(8, Math.min(Math.max(8, stageH - 110), rawTop));

    const overlay = document.createElement('div');
    overlay.className = 'ed-inline-edit-overlay';
    overlay.tabIndex = -1;
    overlay.dataset.modId = item.id;
    overlay.dataset.kind = item.kind;
    overlay.style.left = ovLeft + 'px';
    overlay.style.top = ovTop + 'px';
    overlay.style.width = Math.max(ovW, 330) + 'px';
    overlay.style.maxHeight = Math.max(220, Math.round(stageH - 16)) + 'px';
    overlay.style.overflowY = 'auto';
    overlay.style.zIndex = '30';

    ['mousedown', 'click', 'dblclick'].forEach((ev) => {
      overlay.addEventListener(ev, (e) => e.stopPropagation());
    });

    const draftStyle = {
      textAlign: item.cfg.textAlign || '',
      fontSize: item.cfg.fontSize || null,
      fontWeight: item.cfg.fontWeight || '',
      fontStyle: item.cfg.fontStyle || '',
      textDecoration: item.cfg.textDecoration || '',
      color: item.cfg.color || ''
    };

    let readPatch = () => ({});
    let primaryInput = null;
    let richInput = null;
    let multiline = false;

    const rtBar = document.createElement('div');
    rtBar.className = 'ed-inline-rt-bar';

    const syncInlineVisuals = () => {
      const curAlign = draftStyle.textAlign || (currentSlideCentered ? 'center' : 'left');
      rtBar.querySelectorAll('[data-rt-action^="text-align:"]').forEach((b) => {
        b.classList.toggle('active', b.dataset.rtAction === 'text-align:' + curAlign);
      });
      const bBtn = rtBar.querySelector('[data-rt-action="text-style:bold"]');
      if (bBtn) bBtn.classList.toggle('active', isCfgBold(item.kind, draftStyle));
      const iBtn = rtBar.querySelector('[data-rt-action="text-style:italic"]');
      if (iBtn) iBtn.classList.toggle('active', draftStyle.fontStyle === 'italic');
      const uBtn = rtBar.querySelector('[data-rt-action="text-style:underline"]');
      if (uBtn) uBtn.classList.toggle('active', hasDecorationToken(draftStyle, 'underline'));
      const sBtn = rtBar.querySelector('[data-rt-action="text-style:strike"]');
      if (sBtn) sBtn.classList.toggle('active', hasDecorationToken(draftStyle, 'line-through'));
      rtBar.querySelectorAll('[data-rt-color]').forEach((d) => {
        d.classList.toggle('active', (draftStyle.color || '') === d.dataset.rtColor);
      });

      const targetEl = richInput || primaryInput;
      if (targetEl && (targetEl === richInput || targetEl.tagName === 'INPUT' || targetEl.tagName === 'TEXTAREA')) {
        targetEl.style.textAlign = curAlign;
        targetEl.style.fontWeight = draftStyle.fontWeight || (isCfgBold(item.kind, {}) ? '700' : '');
        targetEl.style.fontStyle = draftStyle.fontStyle || '';
        targetEl.style.textDecoration = draftStyle.textDecoration || '';
        targetEl.style.color = draftStyle.color || '';
        if (draftStyle.fontSize) {
          targetEl.style.fontSize = Math.min(28, Math.max(11, Number(draftStyle.fontSize))) + 'px';
        } else {
          targetEl.style.fontSize = '';
        }
      }
    };

    const unwrapMarkEl = (markEl) => {
      if (!markEl || !markEl.parentNode) return;
      const parent = markEl.parentNode;
      while (markEl.firstChild) parent.insertBefore(markEl.firstChild, markEl);
      markEl.remove();
    };

    const toggleRichMark = () => {
      if (!richInput) return false;
      const sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
      const hasSelInRich = sel && sel.rangeCount > 0 && richInput.contains(sel.getRangeAt(0).commonAncestorContainer);
      const findEnclosingMark = (node) => {
        let cur = node && node.nodeType === 1 ? node : node?.parentElement;
        while (cur && cur !== richInput) {
          if (cur.tagName === 'MARK') return cur;
          cur = cur.parentElement;
        }
        return null;
      };
      if (hasSelInRich) {
        const range = sel.getRangeAt(0);
        const existingMark = findEnclosingMark(range.commonAncestorContainer);
        if (existingMark) {
          unwrapMarkEl(existingMark);
          return true;
        }
        if (!range.collapsed) {
          const mark = document.createElement('mark');
          try {
            range.surroundContents(mark);
          } catch (_) {
            mark.appendChild(range.extractContents());
            range.insertNode(mark);
          }
          return true;
        }
      }
      const marks = Array.from(richInput.querySelectorAll('mark'));
      if (marks.length > 0 && richInput.firstElementChild?.tagName === 'MARK' && richInput.childNodes.length === 1) {
        unwrapMarkEl(marks[0]);
        return true;
      }
      const range = document.createRange();
      range.selectNodeContents(richInput);
      const mark = document.createElement('mark');
      mark.appendChild(range.extractContents());
      richInput.appendChild(mark);
      if (sel) sel.removeAllRanges();
      return true;
    };

    const applyRichSelectionWrap = (tagName) => {
      if (!richInput) return false;
      const sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
      const range = sel.getRangeAt(0);
      if (!richInput.contains(range.commonAncestorContainer)) return false;
      const cmdMap = { b: 'bold', i: 'italic', u: 'underline', s: 'strikeThrough' };
      if (cmdMap[tagName] && typeof document.execCommand === 'function') {
        try {
          document.execCommand(cmdMap[tagName], false, null);
          return true;
        } catch (_) {}
      }
      const wrapper = document.createElement(tagName);
      try {
        range.surroundContents(wrapper);
      } catch (_) {
        wrapper.appendChild(range.extractContents());
        range.insertNode(wrapper);
      }
      return true;
    };

    const rtButtons = [
      { act: 'text-align:left', icon: 'alignLeft', title: 'Linksbündig' },
      { act: 'text-align:center', icon: 'alignCenter', title: 'Zentriert' },
      { act: 'text-align:right', icon: 'alignRight', title: 'Rechtsbündig' },
      { act: 'text-align:justify', icon: 'alignJustify', title: 'Blocksatz' },
      { sep: true },
      { act: 'text-style:bold', icon: 'bold', title: 'Fett' },
      { act: 'text-style:italic', icon: 'italic', title: 'Kursiv' },
      { act: 'text-style:underline', icon: 'underline', title: 'Unterstrichen' },
      { act: 'text-style:strike', icon: 'strike', title: 'Durchgestrichen' },
      { act: 'text-size:down', icon: 'fontDown', title: 'Schrift kleiner' },
      { act: 'text-size:up', icon: 'fontUp', title: 'Schrift größer' }
    ];
    if (['paragraph', 'foot', 'heading', 'panel', 'grid2'].includes(item.kind)) {
      rtButtons.push({ act: 'rich:mark', icon: 'highlight', title: 'Text hervorheben' });
    }

    rtButtons.forEach((def) => {
      if (def.sep) {
        const s = document.createElement('span');
        s.className = 'ed-float-sep';
        rtBar.appendChild(s);
        return;
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-float-btn';
      btn.dataset.rtAction = def.act;
      btn.innerHTML = TOOLBAR_ICONS[def.icon] || '';
      btn.title = def.title;
      btn.setAttribute('aria-label', def.title);
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (def.act === 'rich:mark') {
          toggleRichMark();
          return;
        }
        if (richInput && (def.act === 'text-style:bold' || def.act === 'text-style:italic' || def.act === 'text-style:underline' || def.act === 'text-style:strike')) {
          const tagMap = { 'text-style:bold': 'b', 'text-style:italic': 'i', 'text-style:underline': 'u', 'text-style:strike': 's' };
          if (applyRichSelectionWrap(tagMap[def.act])) return;
        }
        applyTextFormatAction(item.kind, draftStyle, def.act);
        syncInlineVisuals();
      });
      rtBar.appendChild(btn);
    });

    const colorSep = document.createElement('span');
    colorSep.className = 'ed-float-sep';
    rtBar.appendChild(colorSep);
    INLINE_RT_SWATCHES.forEach((sw) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'ed-inline-color-dot';
      dot.dataset.rtColor = sw.val;
      dot.title = sw.title;
      dot.style.background = sw.val || 'linear-gradient(135deg, #0f172a 45%, #38bdf8 55%)';
      dot.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      dot.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (richInput && applyRichSelectionColor(richInput, sw.val)) {
          richInput.focus();
          return;
        }
        draftStyle.color = sw.val;
        syncInlineVisuals();
      });
      rtBar.appendChild(dot);
    });
    overlay.appendChild(rtBar);

    const buildNestedInlineEditor = (origList, hostEl) => {
      const entries = (Array.isArray(origList) ? origList : []).map((m) => ({
        mod: deepClone(m || {}),
        read: null
      }));
      const listHost = document.createElement('div');
      listHost.className = 'ed-inline-nested-list';
      listHost.style.cssText = 'display:flex; flex-direction:column; gap:6px; margin-top:6px;';

      const syncCurrentToModels = () => {
        entries.forEach((e) => {
          if (typeof e.read === 'function') e.mod = e.read();
        });
      };

      const renderEntries = (focusIdx = -1) => {
        listHost.innerHTML = '';
        let focusTarget = null;
        entries.forEach((entry, idx) => {
          const m = entry.mod;
          const mType = m.type || 'paragraph';
          const box = document.createElement('div');
          box.className = 'ed-inline-nested-item';
          box.dataset.nestedType = mType;
          box.dataset.nestedIdx = String(idx);
          box.style.cssText = 'display:flex; flex-direction:column; gap:4px; padding:6px 7px; border-radius:6px; background:var(--ui-surface,rgba(15,23,42,0.72)); border:1px solid var(--ui-border,#22304d);';

          const hdr = document.createElement('div');
          hdr.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:6px; font-size:10.5px; color:var(--ui-mut,#94a3b8); font-weight:600; text-transform:uppercase; letter-spacing:0.04em;';
          const lbl = document.createElement('span');
          lbl.textContent = MODULE_NAMES[mType] || mType;
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'ed-float-btn';
          delBtn.style.cssText = 'padding:0 5px; font-size:11px; line-height:1.4;';
          delBtn.textContent = '×';
          delBtn.title = 'Block entfernen';
          delBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
          });
          delBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            syncCurrentToModels();
            entries.splice(idx, 1);
            renderEntries(Math.max(0, idx - 1));
          });
          hdr.append(lbl, delBtn);
          box.appendChild(hdr);

          if (mType === 'paragraph' || mType === 'foot' || mType === 'heading') {
            const rich = document.createElement('div');
            rich.className = 'ed-inline-rich';
            rich.contentEditable = 'true';
            rich.style.minHeight = mType === 'paragraph' ? '44px' : '30px';
            rich.style.maxHeight = '110px';
            rich.innerHTML = sanitizeRichInlineHtml(m.html ?? m.text ?? '');
            const bindRichFocus = () => { richInput = rich; };
            rich.addEventListener('focus', bindRichFocus);
            rich.addEventListener('mousedown', bindRichFocus);
            if (!richInput) richInput = rich;
            if (idx === focusIdx) focusTarget = rich;
            box.appendChild(rich);
            entry.read = () => {
              const next = deepClone(m);
              const htmlVal = sanitizeRichInlineHtml(rich.innerHTML);
              if (mType === 'heading') {
                next.text = htmlVal;
                delete next.html;
              } else {
                next.html = htmlVal;
                delete next.text;
              }
              return next;
            };
          } else if (mType === 'list') {
            const ta = document.createElement('textarea');
            ta.rows = Math.max(3, Math.min(7, (Array.isArray(m.items) ? m.items.length : 3) + 1));
            ta.className = 'ed-inline-textarea';
            ta.placeholder = 'Ein Listenpunkt pro Zeile';
            ta.value = (Array.isArray(m.items) ? m.items : [])
              .map((it) => (typeof it === 'string' ? it : (it?.text || '')))
              .join('\n');
            if (idx === focusIdx) focusTarget = ta;
            const ordLbl = document.createElement('label');
            ordLbl.style.cssText = 'display:inline-flex; align-items:center; gap:5px; font-size:11px; color:var(--ui-mut,#94a3b8); cursor:pointer;';
            const ordChk = document.createElement('input');
            ordChk.type = 'checkbox';
            ordChk.checked = Boolean(m.ordered);
            ordLbl.append(ordChk, document.createTextNode('Nummerierte Liste (1. 2. 3.)'));
            box.append(ta, ordLbl);
            entry.read = () => {
              const next = deepClone(m);
              next.items = ta.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
              next.ordered = ordChk.checked;
              return next;
            };
          } else if (mType === 'quote') {
            const ta = document.createElement('textarea');
            ta.rows = 2;
            ta.className = 'ed-inline-textarea';
            ta.placeholder = 'Zitat';
            ta.value = m.text ?? '';
            if (idx === focusIdx) focusTarget = ta;
            const auth = document.createElement('input');
            auth.type = 'text';
            auth.className = 'ed-inline-input';
            auth.placeholder = 'Autor';
            auth.value = m.author ?? '';
            box.append(ta, auth);
            entry.read = () => ({ ...deepClone(m), text: ta.value, author: auth.value });
          } else if (mType === 'callout') {
            const tInp = document.createElement('input');
            tInp.type = 'text';
            tInp.className = 'ed-inline-input';
            tInp.placeholder = 'Hinweis-Titel';
            tInp.value = m.title ?? '';
            if (idx === focusIdx) focusTarget = tInp;
            const ta = document.createElement('textarea');
            ta.rows = 2;
            ta.className = 'ed-inline-textarea';
            ta.placeholder = 'Hinweis-Text';
            ta.value = m.text ?? '';
            box.append(tInp, ta);
            entry.read = () => ({ ...deepClone(m), title: tInp.value, text: ta.value });
          } else if (mType === 'code') {
            const ta = document.createElement('textarea');
            ta.rows = 3;
            ta.className = 'ed-inline-textarea';
            ta.style.fontFamily = 'ui-monospace, SFMono-Regular, Menlo, monospace';
            ta.value = m.code ?? '';
            if (idx === focusIdx) focusTarget = ta;
            box.appendChild(ta);
            entry.read = () => ({ ...deepClone(m), code: ta.value });
          } else if (mType === 'tags') {
            const curTags = Array.isArray(m.items) ? m.items : [];
            const inp = document.createElement('input');
            inp.type = 'text';
            inp.className = 'ed-inline-input';
            inp.placeholder = 'Tags kommagetrennt';
            inp.value = curTags.map((t) => (typeof t === 'string' ? t : (t?.label || ''))).filter(Boolean).join(', ');
            if (idx === focusIdx) focusTarget = inp;
            box.appendChild(inp);
            entry.read = () => ({
              ...deepClone(m),
              items: inp.value.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean).map((label, ti) => {
                const prev = curTags[ti];
                return prev && typeof prev === 'object' ? { ...deepClone(prev), label } : { label };
              })
            });
          } else {
            const note = document.createElement('div');
            note.style.cssText = 'font-size:11px; color:var(--ui-mut,#94a3b8);';
            note.textContent = `${MODULE_NAMES[mType] || mType} (Detail-Optionen rechts im Inspector)`;
            box.appendChild(note);
            entry.read = () => deepClone(m);
          }

          listHost.appendChild(box);
        });
        if (focusIdx >= 0) {
          if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
          else if (primaryInput && typeof primaryInput.focus === 'function') primaryInput.focus();
          else overlay.focus();
        }
      };

      renderEntries();
      hostEl.appendChild(listHost);

      const addBar = document.createElement('div');
      addBar.style.cssText = 'display:flex; gap:5px; margin-top:6px;';
      const addPBtn = document.createElement('button');
      addPBtn.type = 'button';
      addPBtn.className = 'ed-float-btn';
      addPBtn.textContent = '+ Absatz';
      addPBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      addPBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        syncCurrentToModels();
        entries.push({ mod: { type: 'paragraph', html: 'Neuer Absatz' }, read: null });
        renderEntries(entries.length - 1);
      });
      const addLBtn = document.createElement('button');
      addLBtn.type = 'button';
      addLBtn.className = 'ed-float-btn';
      addLBtn.textContent = '+ Liste';
      addLBtn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      addLBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        syncCurrentToModels();
        entries.push({ mod: { type: 'list', items: ['Punkt 1', 'Punkt 2'] }, read: null });
        renderEntries(entries.length - 1);
      });
      addBar.append(addPBtn, addLBtn);
      hostEl.appendChild(addBar);

      return () => entries.map((e) => (typeof e.read === 'function' ? e.read() : deepClone(e.mod)));
    };

    if (item.kind === 'heading') {
      const rich = document.createElement('div');
      rich.className = 'ed-inline-rich';
      rich.contentEditable = 'true';
      rich.style.minHeight = '36px';
      rich.style.maxHeight = '90px';
      rich.innerHTML = sanitizeRichInlineHtml(item.cfg.html || item.cfg.text || '');
      overlay.appendChild(rich);
      richInput = rich;
      primaryInput = rich;
      readPatch = () => ({ text: sanitizeRichInlineHtml(rich.innerHTML) });
    } else if (item.kind === 'panel') {
      multiline = true;
      const wrap = document.createElement('div');
      wrap.className = 'ed-inline-grid';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-inline-input';
      inp.style.fontWeight = '700';
      inp.value = item.cfg.title ?? '';
      inp.placeholder = 'Panel-Überschrift';
      wrap.appendChild(inp);
      const readNested = buildNestedInlineEditor(item.cfg.modules, wrap);
      overlay.appendChild(wrap);
      primaryInput = inp;
      readPatch = () => ({ title: inp.value, modules: readNested() });
    } else if (item.kind === 'grid2') {
      multiline = true;
      const origCols = Array.isArray(item.cfg.columns) && item.cfg.columns.length
        ? item.cfg.columns
        : [{ title: 'Spalte 1', modules: [] }, { title: 'Spalte 2', modules: [] }];
      const colsWrap = document.createElement('div');
      colsWrap.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:8px;';
      const colReaders = origCols.slice(0, 2).map((col, ci) => {
        const cBox = document.createElement('div');
        cBox.className = 'ed-inline-grid';
        const tInp = document.createElement('input');
        tInp.type = 'text';
        tInp.className = 'ed-inline-input';
        tInp.style.fontWeight = '700';
        tInp.placeholder = `Spalte ${ci + 1}`;
        tInp.value = col?.title ?? '';
        cBox.appendChild(tInp);
        const readColMods = buildNestedInlineEditor(col?.modules, cBox);
        colsWrap.appendChild(cBox);
        if (!primaryInput) primaryInput = tInp;
        return () => ({ ...deepClone(col || {}), title: tInp.value, modules: readColMods() });
      });
      overlay.appendChild(colsWrap);
      readPatch = () => ({ columns: colReaders.map((r) => r()) });
    } else if (item.kind === 'foot' || item.kind === 'paragraph') {
      multiline = item.kind === 'paragraph';
      const rich = document.createElement('div');
      rich.className = 'ed-inline-rich';
      rich.contentEditable = 'true';
      if (!multiline) {
        rich.style.minHeight = '34px';
        rich.style.maxHeight = '72px';
      }
      rich.innerHTML = sanitizeRichInlineHtml(item.cfg.html ?? item.cfg.text ?? '');
      overlay.appendChild(rich);
      richInput = rich;
      primaryInput = rich;
      readPatch = () => ({ html: sanitizeRichInlineHtml(rich.innerHTML) });
    } else if (item.kind === 'list') {
      multiline = true;
      const ta = document.createElement('textarea');
      ta.rows = 5;
      ta.className = 'ed-inline-textarea';
      ta.value = (Array.isArray(item.cfg.items) ? item.cfg.items : []).join('\n');
      overlay.appendChild(ta);
      primaryInput = ta;
      readPatch = () => ({
        items: ta.value
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0)
      });
    } else if (item.kind === 'kpiCards') {
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const origItems = Array.isArray(item.cfg.items) ? item.cfg.items : [];
      const rowEditors = origItems.map((card, idx) => {
        const row = document.createElement('div');
        row.className = 'ed-inline-kpi-row';
        const lInp = document.createElement('input');
        lInp.type = 'text';
        lInp.className = 'ed-inline-input';
        lInp.placeholder = `KPI ${idx + 1}`;
        lInp.value = card?.label ?? '';
        const vInp = document.createElement('input');
        vInp.type = 'text';
        vInp.className = 'ed-inline-input';
        vInp.placeholder = 'Wert';
        vInp.value = card?.valueText != null ? String(card.valueText) : String(card?.value ?? '');
        const uInp = document.createElement('input');
        uInp.type = 'text';
        uInp.className = 'ed-inline-input';
        uInp.placeholder = 'Einheit';
        uInp.value = card?.unit ?? '';
        row.append(lInp, vInp, uInp);
        grid.appendChild(row);
        if (!primaryInput) primaryInput = lInp;
        return { card, lInp, vInp, uInp };
      });
      overlay.appendChild(grid);
      readPatch = () => ({
        items: rowEditors.map(({ card, lInp, vInp, uInp }) => {
          const next = deepClone(card || {});
          next.label = lInp.value;
          const rawVal = vInp.value.trim();
          const numVal = Number(rawVal);
          if (card?.valueText != null) {
            next.valueText = vInp.value;
          } else if (rawVal !== '' && Number.isFinite(numVal)) {
            next.value = numVal;
          } else {
            next.value = vInp.value;
          }
          if (uInp.value) next.unit = uInp.value;
          else delete next.unit;
          return next;
        })
      });
    } else if (item.kind === 'table') {
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const tbl = document.createElement('table');
      tbl.className = 'ed-inline-table';
      const hdrs = Array.isArray(item.cfg.headers) ? item.cfg.headers : [];
      const rows = Array.isArray(item.cfg.rows) ? item.cfg.rows : [];
      const hdrInputs = [];
      const rowInputMatrix = [];

      if (hdrs.length) {
        const thead = document.createElement('thead');
        const tr = document.createElement('tr');
        hdrs.forEach((h) => {
          const th = document.createElement('th');
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'ed-inline-input';
          inp.value = String(h ?? '');
          th.appendChild(inp);
          tr.appendChild(th);
          hdrInputs.push(inp);
          if (!primaryInput) primaryInput = inp;
        });
        thead.appendChild(tr);
        tbl.appendChild(thead);
      }

      const tbody = document.createElement('tbody');
      rows.forEach((r) => {
        const tr = document.createElement('tr');
        const cells = [];
        const colLen = Math.max(hdrs.length, Array.isArray(r) ? r.length : 0);
        for (let ci = 0; ci < colLen; ci++) {
          const td = document.createElement('td');
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.className = 'ed-inline-input';
          inp.value = String((Array.isArray(r) ? r[ci] : '') ?? '');
          td.appendChild(inp);
          tr.appendChild(td);
          cells.push(inp);
          if (!primaryInput) primaryInput = inp;
        }
        tbody.appendChild(tr);
        rowInputMatrix.push(cells);
      });
      tbl.appendChild(tbody);
      grid.appendChild(tbl);
      overlay.appendChild(grid);
      readPatch = () => ({
        headers: hdrInputs.map((i) => i.value),
        rows: rowInputMatrix.map((cells) => cells.map((i) => i.value))
      });
    } else if (item.kind === 'quote') {
      multiline = true;
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const ta = document.createElement('textarea');
      ta.rows = 3;
      ta.className = 'ed-inline-textarea';
      ta.placeholder = 'Zitat-Text';
      ta.value = item.cfg.text ?? '';
      const row = document.createElement('div');
      row.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 6px;';
      const authInp = document.createElement('input');
      authInp.type = 'text';
      authInp.className = 'ed-inline-input';
      authInp.placeholder = 'Autor / Quelle';
      authInp.value = item.cfg.author ?? '';
      const roleInp = document.createElement('input');
      roleInp.type = 'text';
      roleInp.className = 'ed-inline-input';
      roleInp.placeholder = 'Rolle / Firma';
      roleInp.value = item.cfg.role ?? '';
      row.append(authInp, roleInp);
      grid.append(ta, row);
      overlay.appendChild(grid);
      primaryInput = ta;
      readPatch = () => ({ text: ta.value, author: authInp.value, role: roleInp.value });
    } else if (item.kind === 'callout') {
      multiline = true;
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const topRow = document.createElement('div');
      topRow.style.cssText = 'display: grid; grid-template-columns: 1fr 110px; gap: 6px;';
      const titleInp = document.createElement('input');
      titleInp.type = 'text';
      titleInp.className = 'ed-inline-input';
      titleInp.placeholder = 'Überschrift';
      titleInp.value = item.cfg.title ?? '';
      const varSel = document.createElement('select');
      varSel.className = 'ed-inline-input';
      [['info', 'Info'], ['tip', 'Tipp'], ['warn', 'Warnung'], ['danger', 'Kritisch'], ['success', 'Erfolg']].forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        varSel.appendChild(o);
      });
      varSel.value = item.cfg.variant || 'info';
      topRow.append(titleInp, varSel);
      const ta = document.createElement('textarea');
      ta.rows = 3;
      ta.className = 'ed-inline-textarea';
      ta.placeholder = 'Kernaussage / Hinweis';
      ta.value = item.cfg.text ?? '';
      grid.append(topRow, ta);
      overlay.appendChild(grid);
      primaryInput = titleInp;
      readPatch = () => ({ title: titleInp.value, variant: varSel.value, text: ta.value });
    } else if (item.kind === 'compare') {
      multiline = true;
      const cols = document.createElement('div');
      cols.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 8px;';
      const leftCol = document.createElement('div');
      leftCol.className = 'ed-inline-grid';
      const lt = document.createElement('input');
      lt.type = 'text';
      lt.className = 'ed-inline-input';
      lt.placeholder = 'Links Titel';
      lt.value = item.cfg.leftTitle ?? 'Vorher';
      const lTa = document.createElement('textarea');
      lTa.rows = 4;
      lTa.className = 'ed-inline-textarea';
      lTa.placeholder = 'Zeile pro Punkt';
      lTa.value = (Array.isArray(item.cfg.leftItems) ? item.cfg.leftItems : []).join('\n');
      leftCol.append(lt, lTa);
      const rightCol = document.createElement('div');
      rightCol.className = 'ed-inline-grid';
      const rt = document.createElement('input');
      rt.type = 'text';
      rt.className = 'ed-inline-input';
      rt.placeholder = 'Rechts Titel';
      rt.value = item.cfg.rightTitle ?? 'Nachher';
      const rTa = document.createElement('textarea');
      rTa.rows = 4;
      rTa.className = 'ed-inline-textarea';
      rTa.placeholder = 'Zeile pro Punkt';
      rTa.value = (Array.isArray(item.cfg.rightItems) ? item.cfg.rightItems : []).join('\n');
      rightCol.append(rt, rTa);
      cols.append(leftCol, rightCol);
      overlay.appendChild(cols);
      primaryInput = lt;
      readPatch = () => ({
        leftTitle: lt.value,
        leftItems: lTa.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        rightTitle: rt.value,
        rightItems: rTa.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      });
    } else if (item.kind === 'pricing') {
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const tiers = Array.isArray(item.cfg.tiers) ? item.cfg.tiers : [];
      const tierEditors = tiers.map((t, idx) => {
        const row = document.createElement('div');
        row.style.cssText = 'display: grid; grid-template-columns: 1.1fr 0.8fr 0.7fr auto; gap: 5px; align-items: center;';
        const nInp = document.createElement('input');
        nInp.type = 'text';
        nInp.className = 'ed-inline-input';
        nInp.placeholder = `Paket ${idx + 1}`;
        nInp.value = t?.name ?? '';
        const pInp = document.createElement('input');
        pInp.type = 'text';
        pInp.className = 'ed-inline-input';
        pInp.placeholder = 'Preis';
        pInp.value = t?.price ?? '';
        const perInp = document.createElement('input');
        perInp.type = 'text';
        perInp.className = 'ed-inline-input';
        perInp.placeholder = '/Monat';
        perInp.value = t?.period ?? '';
        const featLbl = document.createElement('label');
        featLbl.style.cssText = 'font-size: 11px; color: var(--ui-mut, #94a3b8); display: inline-flex; align-items: center; gap: 3px;';
        const fChk = document.createElement('input');
        fChk.type = 'checkbox';
        fChk.checked = Boolean(t?.featured);
        featLbl.append(fChk, document.createTextNode('★'));
        row.append(nInp, pInp, perInp, featLbl);
        grid.appendChild(row);
        if (!primaryInput) primaryInput = nInp;
        return { t, nInp, pInp, perInp, fChk };
      });
      overlay.appendChild(grid);
      readPatch = () => ({
        tiers: tierEditors.map(({ t, nInp, pInp, perInp, fChk }) => ({
          ...deepClone(t || {}),
          name: nInp.value,
          price: pInp.value,
          period: perInp.value,
          featured: fChk.checked
        }))
      });
    } else if (item.kind === 'funnel') {
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const useSteps = Array.isArray(item.cfg.steps) || !Array.isArray(item.cfg.stages);
      const stages = Array.isArray(item.cfg.steps) ? item.cfg.steps : (Array.isArray(item.cfg.stages) ? item.cfg.stages : []);
      const stageEditors = stages.map((st, idx) => {
        const row = document.createElement('div');
        row.style.cssText = 'display: grid; grid-template-columns: 1.2fr 0.7fr 1fr; gap: 5px;';
        const lInp = document.createElement('input');
        lInp.type = 'text';
        lInp.className = 'ed-inline-input';
        lInp.placeholder = `Stufe ${idx + 1}`;
        lInp.value = st?.label ?? '';
        const vInp = document.createElement('input');
        vInp.type = 'text';
        vInp.className = 'ed-inline-input';
        vInp.placeholder = 'Wert';
        vInp.value = st?.value != null ? String(st.value) : '';
        const sInp = document.createElement('input');
        sInp.type = 'text';
        sInp.className = 'ed-inline-input';
        sInp.placeholder = 'Hinweis';
        sInp.value = st?.sub ?? '';
        row.append(lInp, vInp, sInp);
        grid.appendChild(row);
        if (!primaryInput) primaryInput = lInp;
        return { st, lInp, vInp, sInp };
      });
      overlay.appendChild(grid);
      readPatch = () => ({
        [useSteps ? 'steps' : 'stages']: stageEditors.map(({ st, lInp, vInp, sInp }) => {
          const next = deepClone(st || {});
          next.label = lInp.value;
          const numVal = Number(vInp.value.trim());
          next.value = vInp.value.trim() !== '' && Number.isFinite(numVal) ? numVal : vInp.value;
          next.sub = sInp.value;
          return next;
        })
      });
    } else if (item.kind === 'agenda') {
      multiline = true;
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const modeRow = document.createElement('div');
      modeRow.style.cssText = 'display: flex; align-items: center; gap: 8px; font-size: 11px; color: var(--ui-mut, #94a3b8);';
      const modeSel = document.createElement('select');
      modeSel.className = 'ed-inline-input';
      modeSel.style.width = 'auto';
      [['auto', 'Auto (Deck-Themen)'], ['semi', 'Semi-Auto'], ['manual', 'Manuell']].forEach(([v, l]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = l;
        modeSel.appendChild(o);
      });
      modeSel.value = item.cfg.mode || 'auto';
      modeRow.append(document.createTextNode('Modus:'), modeSel);
      const ta = document.createElement('textarea');
      ta.rows = 4;
      ta.className = 'ed-inline-textarea';
      ta.placeholder = 'Titel | Untertitel (eine Zeile pro Kapitel)';
      const curItems = Array.isArray(item.cfg.items) ? item.cfg.items : [];
      ta.value = curItems.map((it) => {
        const d = it?.detail ?? it?.sub ?? '';
        return d ? `${it.title || ''} | ${d}` : (it?.title || '');
      }).join('\n');
      grid.append(modeRow, ta);
      overlay.appendChild(grid);
      primaryInput = ta;
      readPatch = () => ({
        mode: modeSel.value,
        items: ta.value
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line, i) => {
            const [t, ...rest] = line.split('|');
            const prev = curItems[i] || {};
            return { ...deepClone(prev), title: t.trim(), sub: rest.join('|').trim() };
          })
      });
    } else if (item.kind === 'pillars') {
      multiline = true;
      const grid = document.createElement('div');
      grid.className = 'ed-inline-grid';
      const origItems = Array.isArray(item.cfg.items) ? item.cfg.items : [];
      const cardReaders = origItems.map((it, idx) => {
        const box = document.createElement('div');
        box.style.cssText = 'border:1px solid rgba(148,163,184,0.28); border-radius:8px; padding:6px; display:flex; flex-direction:column; gap:4px;';
        const rowTop = document.createElement('div');
        rowTop.style.cssText = 'display:grid; grid-template-columns:1.3fr 1fr; gap:4px;';
        const tInp = document.createElement('input');
        tInp.type = 'text';
        tInp.className = 'ed-inline-input';
        tInp.placeholder = `Maßnahme ${idx + 1}`;
        tInp.value = it?.title ?? '';
        const bInp = document.createElement('input');
        bInp.type = 'text';
        bInp.className = 'ed-inline-input';
        bInp.placeholder = 'Badge / Hebel';
        bInp.value = it?.badge ?? '';
        rowTop.append(tInp, bInp);
        const sTa = document.createElement('textarea');
        sTa.rows = 2;
        sTa.className = 'ed-inline-textarea';
        sTa.placeholder = 'Begründung';
        sTa.value = it?.summary ?? '';
        const mInp = document.createElement('input');
        mInp.type = 'text';
        mInp.className = 'ed-inline-input';
        mInp.placeholder = 'Erwarteter Effekt / Kennzahl';
        mInp.value = it?.metric ?? '';
        box.append(rowTop, sTa, mInp);
        grid.appendChild(box);
        if (!primaryInput) primaryInput = tInp;
        return () => ({
          ...deepClone(it || {}),
          title: tInp.value,
          badge: bInp.value,
          summary: sTa.value,
          metric: mInp.value
        });
      });
      overlay.appendChild(grid);
      readPatch = () => ({ items: cardReaders.map((r) => r()) });
    } else if (item.kind === 'tags') {
      multiline = false;
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-inline-input';
      inp.placeholder = 'Tags kommagetrennt (z.B. SaaS, B2B, KI)';
      const curTags = Array.isArray(item.cfg.items) ? item.cfg.items : [];
      inp.value = curTags.map((t) => (typeof t === 'string' ? t : (t?.label || ''))).filter(Boolean).join(', ');
      overlay.appendChild(inp);
      primaryInput = inp;
      readPatch = () => ({
        items: inp.value
          .split(/[,\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((label, i) => {
            const prev = curTags[i];
            if (prev && typeof prev === 'object') return { ...deepClone(prev), label };
            return { label };
          })
      });
    }

    const actions = document.createElement('div');
    actions.className = 'ed-inline-actions';
    const hint = document.createElement('span');
    hint.textContent = multiline ? 'Strg+Enter: Speichern · Esc: Abbrechen' : 'Enter: Speichern · Esc: Abbrechen';

    const btnWrap = document.createElement('span');
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'ed-float-btn';
    okBtn.textContent = '✓ Übernehmen';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ed-float-btn';
    cancelBtn.textContent = '✕';
    btnWrap.append(okBtn, cancelBtn);
    actions.append(hint, btnWrap);
    overlay.appendChild(actions);

    let settled = false;
    const cancel = () => {
      if (settled) return;
      settled = true;
      closeInlineOverlay();
    };
    const commit = () => {
      if (settled) return;
      settled = true;
      const patch = readPatch();
      closeInlineOverlay();
      for (const sk of ['textAlign', 'fontSize', 'fontWeight', 'fontStyle', 'textDecoration', 'color']) {
        if (draftStyle[sk] !== undefined && draftStyle[sk] !== '' && draftStyle[sk] !== null) {
          item.cfg[sk] = draftStyle[sk];
        } else {
          delete item.cfg[sk];
        }
      }
      Object.assign(item.cfg, deepClone(patch));
      if ('html' in patch) delete item.cfg.text;
      if ('text' in patch) delete item.cfg.html;
      renderLiveStage();
      if (AUTO_GROW_KINDS.has(item.kind) && !item.locked) {
        fitModuleToContent(item.id, { allowShrink: false });
      }
      if (hasCallback.onInlineEdit) callbacks.onInlineEdit(item.id, deepClone(patch));
      else callbacks.onChange({ reason: 'inline-edit', item });
    };

    okBtn.addEventListener('click', commit);
    cancelBtn.addEventListener('click', cancel);
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      } else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        commit();
      }
    });
    overlay.addEventListener('focusout', () => {
      setTimeout(() => {
        if (!settled && inlineOverlayEl === overlay && !overlay.contains(document.activeElement)) {
          commit();
        }
      }, 15);
    });

    syncInlineVisuals();
    inlineOverlayEl = overlay;
    updateFloatToolbar();
    stageShellEl.appendChild(overlay);
    // Overlay nach dem Einhaengen sauber innerhalb der Buehnenhoehe halten
    const realH = overlay.offsetHeight || 0;
    if (realH > 0 && ovTop + realH > stageH - 8) {
      const clampedTop = Math.max(8, Math.round(stageH - realH - 8));
      overlay.style.top = clampedTop + 'px';
    }
    if (primaryInput) {
      primaryInput.focus();
      if (!multiline && !richInput && typeof primaryInput.select === 'function') primaryInput.select();
    }
    return true;
  }

  function clearSnapLines() {
    if (snapLineXEl) snapLineXEl.style.display = 'none';
    if (snapLineYEl) snapLineYEl.style.display = 'none';
    if (spacingLayerEl) spacingLayerEl.innerHTML = '';
  }

  function showSpacingGuides(guides = []) {
    if (!spacingLayerEl) return;
    spacingLayerEl.innerHTML = '';
    if (!guides.length) return;
    guides.forEach((g) => {
      const ind = document.createElement('div');
      ind.className = 'ed-spacing-ind ' + g.axis;
      if (g.axis === 'x') {
        const left = Math.min(g.x1, g.x2);
        const w = Math.max(2, Math.abs(g.x2 - g.x1));
        ind.style.left = Math.round(left) + 'px';
        ind.style.top = Math.round(g.y) + 'px';
        ind.style.width = Math.round(w) + 'px';
      } else {
        const top = Math.min(g.y1, g.y2);
        const h = Math.max(2, Math.abs(g.y2 - g.y1));
        ind.style.left = Math.round(g.x) + 'px';
        ind.style.top = Math.round(top) + 'px';
        ind.style.height = Math.round(h) + 'px';
      }
      const badge = document.createElement('span');
      badge.className = 'ed-spacing-badge';
      badge.textContent = `${Math.round(g.gap)} px`;
      ind.appendChild(badge);
      spacingLayerEl.appendChild(ind);
    });
  }

  function showSnapLines(xs, ys) {
    if (snapLineXEl) {
      if (xs.length) {
        snapLineXEl.style.transform = `translate3d(${Math.round(xs[0])}px, 0, 0)`;
        snapLineXEl.style.display = 'block';
      } else {
        snapLineXEl.style.display = 'none';
      }
    }
    if (snapLineYEl) {
      if (ys.length) {
        snapLineYEl.style.transform = `translate3d(0, ${Math.round(ys[0])}px, 0)`;
        snapLineYEl.style.display = 'block';
      } else {
        snapLineYEl.style.display = 'none';
      }
    }
  }

  function clearGrid() {
    if (gridOverlayEl && gridOverlayEl.classList) {
      gridOverlayEl.classList.add('hidden');
    }
  }

  function drawGrid() {
    if (!gridOverlayEl) return;
    gridOverlayEl.style.backgroundSize = `${GRID_SIZE}px ${GRID_SIZE}px`;
    if (gridOverlayEl.classList) {
      gridOverlayEl.classList.toggle('hidden', !gridEnabled);
    }
  }

  function applyZoom() {
    if (!canvas) return;
    const scaledW = Math.round(STAGE_WIDTH * zoom);
    const scaledH = Math.round(STAGE_HEIGHT * zoom);
    if (stageShellEl) {
      stageShellEl.style.width = scaledW + 'px';
      stageShellEl.style.height = scaledH + 'px';
    }
    if (liveStageEl) {
      liveStageEl.style.transform = `scale(${zoom})`;
    }
    if (guideLayerEl) {
      guideLayerEl.style.transform = `scale(${zoom})`;
    }
    canvas.setDimensions({ width: scaledW, height: scaledH });
    canvas.setViewportTransform([zoom, 0, 0, zoom, 0, 0]);
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onZoomChange(zoom);
  }

  function setZoom(z) {
    zoom = clampZoom(z);
    applyZoom();
    return zoom;
  }

  function fitToView() {
    if (!canvas || !areaEl) return zoom;
    const margin = 40;
    const availW = Math.max(200, areaEl.clientWidth - margin);
    const availH = Math.max(140, areaEl.clientHeight - margin);
    const fit = Math.min(availW / STAGE_WIDTH, availH / STAGE_HEIGHT);
    return setZoom(fit);
  }

  function handleObjectMoving(e) {
    pendingMultiCollapseId = null;
    const obj = e.target;
    if (!obj) return;
    if (!isInteracting) {
      isInteracting = true;
      if (floatToolbarEl) floatToolbarEl.style.display = 'none';
    }
    const item = objects.find((o) => o.fabricObj === obj);
    const { w, h } = calcScaledDimensions(obj);
    if (!snapEnabled) {
      clearSnapLines();
      if (item) {
        syncLiveModuleRect(item, true);
        if (multiDragOrigin && multiDragOrigin.primaryId === item.id && selectedIds.size > 1) {
          const dx = Math.round(obj.left) - multiDragOrigin.startX;
          const dy = Math.round(obj.top) - multiDragOrigin.startY;
          multiDragOrigin.peers.forEach((peerPos, peerId) => {
            const peer = objects.find((o) => o.id === peerId);
            if (peer && peer.fabricObj) {
              peer.fabricObj.set({
                left: Math.round(peerPos.x + dx),
                top: Math.round(peerPos.y + dy)
              });
              peer.fabricObj.setCoords();
              syncLiveModuleRect(peer, true);
            }
          });
        }
        callbacks.onLiveBounds(item, { x: Math.round(obj.left ?? 0), y: Math.round(obj.top ?? 0), w, h });
      }
      return;
    }

    const left = obj.left;
    const centerX = left + w / 2;
    const right = left + w;
    const top = obj.top;
    const centerY = top + h / 2;
    const bottom = top + h;

    const thresh = SNAP_THRESHOLD / Math.max(0.5, zoom);
    let snapX = Math.round(left / GRID_SIZE) * GRID_SIZE;
    let snapY = Math.round(top / GRID_SIZE) * GRID_SIZE;
    let bestDx = thresh;
    let bestDy = thresh;
    const guideX = [];
    const guideY = [];

    // Stage center snap guides
    if (Math.abs(centerX - STAGE_WIDTH / 2) < bestDx) {
      bestDx = Math.abs(centerX - STAGE_WIDTH / 2);
      snapX = STAGE_WIDTH / 2 - w / 2;
      guideX.length = 0;
      guideX.push(STAGE_WIDTH / 2);
    }
    if (Math.abs(centerY - STAGE_HEIGHT / 2) < bestDy) {
      bestDy = Math.abs(centerY - STAGE_HEIGHT / 2);
      snapY = STAGE_HEIGHT / 2 - h / 2;
      guideY.length = 0;
      guideY.push(STAGE_HEIGHT / 2);
    }

    // Object edge & center snapping
    for (const other of objects) {
      if (other.fabricObj === obj || (multiDragOrigin && selectedIds.has(other.id))) continue;
      const od = calcScaledDimensions(other.fabricObj);
      const oL = other.fabricObj.left;
      const oC = oL + od.w / 2;
      const oR = oL + od.w;
      const oT = other.fabricObj.top;
      const oM = oT + od.h / 2;
      const oB = oT + od.h;

      const xPairs = [
        [left, oL, oL],
        [left, oR, oR],
        [right, oL, oL - w],
        [right, oR, oR - w],
        [centerX, oC, oC - w / 2]
      ];
      for (const [mine, theirs, newLeft] of xPairs) {
        const d = Math.abs(mine - theirs);
        if (d < bestDx) {
          bestDx = d;
          snapX = newLeft;
          guideX.length = 0;
          guideX.push(theirs);
        }
      }

      const yPairs = [
        [top, oT, oT],
        [top, oB, oB],
        [bottom, oT, oT - h],
        [bottom, oB, oB - h],
        [centerY, oM, oM - h / 2]
      ];
      for (const [mine, theirs, newTop] of yPairs) {
        const d = Math.abs(mine - theirs);
        if (d < bestDy) {
          bestDy = d;
          snapY = newTop;
          guideY.length = 0;
          guideY.push(theirs);
        }
      }
    }

    let spacingGuides = [];
    if (!multiDragOrigin && objects.length >= 3) {
      const siblingBoxes = [];
      for (const other of objects) {
        if (other.fabricObj === obj || (multiDragOrigin && selectedIds.has(other.id))) continue;
        const od = calcScaledDimensions(other.fabricObj);
        siblingBoxes.push({ x: other.fabricObj.left ?? 0, y: other.fabricObj.top ?? 0, w: od.w, h: od.h });
      }
      const spSnap = computeEqualSpacingSnap({ x: snapX, y: snapY, w, h }, siblingBoxes, Math.min(8, thresh));
      if (spSnap.x !== null && (guideX.length === 0 || Math.abs(spSnap.x - left) < bestDx)) {
        snapX = spSnap.x;
        spacingGuides.push(...spSnap.guides.filter((g) => g.axis === 'x'));
      }
      if (spSnap.y !== null && (guideY.length === 0 || Math.abs(spSnap.y - top) < bestDy)) {
        snapY = spSnap.y;
        spacingGuides.push(...spSnap.guides.filter((g) => g.axis === 'y'));
      }
    }

    const finalLeft = Math.round(snapX);
    const finalTop = Math.round(snapY);
    obj.set({ left: finalLeft, top: finalTop });
    showSnapLines(guideX, guideY);
    showSpacingGuides(spacingGuides);
    if (item) {
      syncLiveModuleRect(item, true);
      if (multiDragOrigin && multiDragOrigin.primaryId === item.id && selectedIds.size > 1) {
        const dx = finalLeft - multiDragOrigin.startX;
        const dy = finalTop - multiDragOrigin.startY;
        multiDragOrigin.peers.forEach((peerPos, peerId) => {
          const peer = objects.find((o) => o.id === peerId);
          if (peer && peer.fabricObj) {
            peer.fabricObj.set({
              left: Math.round(peerPos.x + dx),
              top: Math.round(peerPos.y + dy)
            });
            peer.fabricObj.setCoords();
            syncLiveModuleRect(peer, true);
          }
        });
      }
      callbacks.onLiveBounds(item, { x: finalLeft, y: finalTop, w, h });
    }
  }

  function handleObjectModified(e) {
    isInteracting = false;
    clearSnapLines();
    const obj = e.target;
    const item = objects.find((o) => o.fabricObj === obj);
    if (!item) {
      updateFloatToolbar();
      return;
    }

    const { w, h } = calcScaledDimensions(obj);
    const clampedW = Math.max(40, w);
    const clampedH = Math.max(28, h);
    const left = Math.round(obj.left);
    const top = Math.round(obj.top);
    const isResize = Math.abs((obj.scaleX || 1) - 1) > 0.01 || Math.abs((obj.scaleY || 1) - 1) > 0.01;

    if (isResize) {
      withSuppressedSelection(() => {
        const idx = canvas.getObjects().indexOf(obj);
        const rebuilt = createLiveModuleHandle(fabricLib, item.kind, clampedW, clampedH, themeColors, { left, top });
        item.fabricObj = rebuilt;
        canvas.remove(obj);
        canvas.add(rebuilt);
        if (idx >= gridLines.length) canvas.moveTo(rebuilt, idx);
        canvas.setActiveObject(rebuilt);
      });
      refreshSingleLiveModule(item);
    } else {
      obj.set({ left, top });
      obj.setCoords();
      syncLiveModuleRect(item, false);
      if (selectedIds.size > 1 && selectedIds.has(item.id)) {
        selectedIds.forEach((peerId) => {
          if (peerId === item.id) return;
          const peer = objects.find((o) => o.id === peerId);
          if (peer) syncLiveModuleRect(peer, false);
        });
      }
    }
    canvas.renderAll();
    updateFloatToolbar();
    if (selectedId !== item.id) {
      selectedId = item.id;
      callbacks.onSelect(item);
    }
    callbacks.onChange({ reason: isResize ? 'modified' : 'moved', item });
  }

  function buildFloatToolbar() {
    const bar = document.createElement('div');
    bar.className = 'ed-float-toolbar';

    const textGroup = document.createElement('span');
    textGroup.className = 'ed-float-text-group';
    textGroup.style.display = 'none';
    textGroup.style.alignItems = 'center';
    textGroup.style.gap = '2px';

    const textButtons = [
      { action: 'text-align:left', icon: 'alignLeft', title: 'Text linksbündig' },
      { action: 'text-align:center', icon: 'alignCenter', title: 'Text zentriert' },
      { action: 'text-align:right', icon: 'alignRight', title: 'Text rechtsbündig' },
      { action: 'text-align:justify', icon: 'alignJustify', title: 'Blocksatz' },
      { action: 'text-style:bold', icon: 'bold', title: 'Fett' },
      { action: 'text-style:italic', icon: 'italic', title: 'Kursiv' },
      { action: 'text-style:underline', icon: 'underline', title: 'Unterstrichen' },
      { action: 'text-style:strike', icon: 'strike', title: 'Durchgestrichen' },
      { action: 'text-size:down', icon: 'fontDown', title: 'Schrift kleiner' },
      { action: 'text-size:up', icon: 'fontUp', title: 'Schrift größer' }
    ];
    textButtons.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-float-btn';
      btn.dataset.action = b.action;
      btn.innerHTML = TOOLBAR_ICONS[b.icon] || '';
      btn.title = b.title;
      btn.setAttribute('aria-label', b.title);
      btn.addEventListener('mousedown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!selectedId) return;
        const item = objects.find((o) => o.id === selectedId);
        if (!item) return;
        if (!applyTextFormatAction(item.kind, item.cfg, b.action)) return;
        renderLiveStage();
        updateFloatToolbar();
        if (hasCallback.onInlineEdit) callbacks.onInlineEdit(item.id, deepClone(item.cfg));
        else callbacks.onChange({ reason: 'text-format', item });
      });
      textGroup.appendChild(btn);
    });
    const textSep = document.createElement('span');
    textSep.className = 'ed-float-sep';
    textGroup.appendChild(textSep);
    bar.appendChild(textGroup);

    const buttons = [
      { action: 'align:left', icon: 'boxLeft', label: 'Links', title: 'Box links ausrichten' },
      { action: 'align:center', icon: 'boxCenter', label: 'Mitte', title: 'Box horizontal zentrieren' },
      { action: 'align:right', icon: 'boxRight', label: 'Rechts', title: 'Box rechts ausrichten' },
      { action: 'align:fullWidth', icon: 'boxWide', label: 'Breit', title: 'Box volle Breite (880 px)' },
      { action: 'fit-content', label: '\u2922 Höhe', title: 'Box-Höhe an Inhalt anpassen' },
      { action: 'dist:horizontal', icon: 'distHoriz', label: 'Verteilen H', title: 'Module horizontal gleichmäßig verteilen' },
      { action: 'dist:vertical', icon: 'distVert', label: 'Verteilen V', title: 'Module vertikal gleichmäßig verteilen' },
      { action: 'z:front', label: 'Vor', title: 'In den Vordergrund' },
      { action: 'z:back', label: 'Zurück', title: 'In den Hintergrund' },
      { action: 'group', label: 'Gruppieren', title: 'Auswahl gruppieren / Gruppe aufheben (Strg+G)' },
      { action: 'snippet', label: '★ Snippet', title: 'Auswahl als wiederverwendbares Snippet speichern' },
      { action: 'lock', label: '\uD83D\uDD13', title: 'Modul sperren / entsperren' },
      { action: 'dup', label: 'Duplizieren', title: 'Modul duplizieren' },
      { action: 'del', label: 'Löschen', title: 'Modul löschen', danger: true }
    ];
    buttons.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-float-btn' + (b.danger ? ' danger' : '');
      btn.dataset.action = b.action;
      if (b.icon && TOOLBAR_ICONS[b.icon]) {
        btn.innerHTML = TOOLBAR_ICONS[b.icon] + '<span>' + b.label + '</span>';
      } else {
        btn.textContent = b.label;
      }
      btn.title = b.title;
      btn.addEventListener('mousedown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!selectedId) return;
        if (b.action.startsWith('align:')) {
          const alignKind = b.action.slice(6);
          if (hasCallback.onAlignModule) callbacks.onAlignModule(selectedId, alignKind);
          else {
            const aligned = alignModule(selectedId, alignKind);
            if (aligned) callbacks.onChange({ reason: 'align', item: aligned });
          }
        } else if (b.action === 'fit-content') {
          const res = fitModuleToContent(selectedId, { allowShrink: false });
          if (res.changed) {
            const cur = objects.find((o) => o.id === selectedId);
            if (cur) callbacks.onChange({ reason: 'fit-content', item: cur });
          }
        } else if (b.action.startsWith('dist:')) {
          const axis = b.action.slice(5);
          if (hasCallback.onDistributeModules) callbacks.onDistributeModules(axis);
          else {
            const changed = distributeModules(axis);
            if (changed.length) callbacks.onChange({ reason: 'distribute', axis });
          }
        } else if (b.action.startsWith('z:')) {
          const dir = b.action.slice(2);
          if (hasCallback.onReorderZ) callbacks.onReorderZ(selectedId, dir);
          else {
            if (reorderZ(selectedId, dir)) callbacks.onChange({ reason: 'zorder', id: selectedId });
          }
        } else if (b.action === 'group') {
          const selObjs = objects.filter((o) => selectedIds.has(o.id) || o.id === selectedId);
          const hasGroup = selObjs.some((o) => Boolean(o.groupId));
          if (hasCallback.onToggleGroupSelection) callbacks.onToggleGroupSelection(hasGroup ? 'ungroup' : 'group');
          else {
            if (hasGroup) ungroupSelected();
            else groupSelected();
            callbacks.onChange({ reason: hasGroup ? 'ungroup' : 'group' });
          }
        } else if (b.action === 'snippet') {
          if (hasCallback.onSaveSnippet) callbacks.onSaveSnippet();
        } else if (b.action === 'lock') {
          if (hasCallback.onToggleLockModule) callbacks.onToggleLockModule(selectedId);
          else {
            const cur = objects.find((o) => o.id === selectedId);
            if (cur) setModuleLocked(selectedId, !cur.locked);
          }
        } else if (b.action === 'dup') {
          if (hasCallback.onDuplicateModule) callbacks.onDuplicateModule(selectedId);
          else {
            const src = objects.find((o) => o.id === selectedId);
            if (src) {
              const d = calcScaledDimensions(src.fabricObj);
              const added = addModuleObject(src.kind, deepClone(src.cfg), {
                x: Math.round(src.fabricObj.left) + 20,
                y: Math.round(src.fabricObj.top) + 20,
                w: d.w,
                h: d.h
              });
              callbacks.onChange({ reason: 'duplicate', item: added });
            }
          }
        } else if (b.action === 'del') {
          if (hasCallback.onDeleteModule) callbacks.onDeleteModule(selectedId);
          else {
            const idToDel = selectedId;
            if (removeModuleObject(idToDel)) callbacks.onChange({ reason: 'delete', id: idToDel });
          }
        }
      });
      bar.appendChild(btn);
    });
    return bar;
  }

  function mount(targetAreaEl) {
    ensureLiveStageCss();
    areaEl = targetAreaEl;
    areaEl.innerHTML = '';

    stageShellEl = document.createElement('div');
    stageShellEl.className = 'ed-stage-shell';
    stageShellEl.style.position = 'relative';
    stageShellEl.style.width = STAGE_WIDTH + 'px';
    stageShellEl.style.height = STAGE_HEIGHT + 'px';

    liveStageEl = document.createElement('div');
    liveStageEl.className = 'ed-live-stage';
    liveStageEl.style.position = 'absolute';
    liveStageEl.style.left = '0';
    liveStageEl.style.top = '0';
    liveStageEl.style.width = STAGE_WIDTH + 'px';
    liveStageEl.style.height = STAGE_HEIGHT + 'px';
    liveStageEl.style.transformOrigin = 'top left';
    liveStageEl.style.pointerEvents = 'none';
    liveStageEl.style.zIndex = '1';

    const canvasEl = document.createElement('canvas');
    if (typeof document.getElementById !== 'function' || !document.getElementById('fabric-canvas')) {
      canvasEl.id = 'fabric-canvas';
    }

    titlePillEl = document.createElement('button');
    titlePillEl.type = 'button';
    titlePillEl.className = 'ed-title-edit-pill';
    titlePillEl.textContent = '✎ Titel';
    titlePillEl.title = 'Folientitel bearbeiten (oder Doppelklick oben)';
    titlePillEl.addEventListener('mousedown', (e) => e.stopPropagation());
    titlePillEl.addEventListener('click', (e) => {
      e.stopPropagation();
      openInlineSlideTitleEditor();
    });

    guideLayerEl = document.createElement('div');
    guideLayerEl.className = 'ed-guide-layer';
    gridOverlayEl = document.createElement('div');
    gridOverlayEl.className = 'ed-grid-overlay';
    snapLineXEl = document.createElement('div');
    snapLineXEl.className = 'ed-snap-line-x';
    snapLineYEl = document.createElement('div');
    snapLineYEl.className = 'ed-snap-line-y';
    spacingLayerEl = document.createElement('div');
    spacingLayerEl.className = 'ed-spacing-layer';
    guideLayerEl.append(gridOverlayEl, snapLineXEl, snapLineYEl, spacingLayerEl);

    floatToolbarEl = buildFloatToolbar();

    stageShellEl.append(liveStageEl, guideLayerEl, canvasEl, titlePillEl, floatToolbarEl);
    areaEl.appendChild(stageShellEl);

    if (!fabricLib && typeof window !== 'undefined') fabricLib = window.fabric;
    if (!fabricLib) throw new Error('Fabric.js ist nicht geladen');
    canvas = new fabricLib.Canvas(canvasEl, {
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT,
      backgroundColor: 'rgba(0,0,0,0)',
      selection: false,
      preserveObjectStacking: true,
      enableRetinaScaling: false
    });
    if (!marqueeEl && typeof document !== 'undefined' && document.body) {
      marqueeEl = document.createElement('div');
      marqueeEl.id = 'ed-marquee-rect';
      marqueeEl.className = 'ed-marquee-rect';
      document.body.appendChild(marqueeEl);
    }
    if (canvas.wrapperEl) {
      canvas.wrapperEl.style.position = 'relative';
      canvas.wrapperEl.style.zIndex = '3';
    }
    window.__showkitCanvas = canvas;

    drawGrid();
    renderLiveStage();

    let lastShiftHandledAt = 0;

    canvas.on('mouse:down', (e) => {
      const target = e?.target;
      const found = target ? objects.find((o) => o.fabricObj === target) : null;
      if (e?.e?.shiftKey && found) {
        lastShiftHandledAt = Date.now();
        if (selectedIds.size === 0 && selectedId) selectedIds.add(selectedId);
        if (selectedIds.has(found.id) && selectedIds.size > 1) {
          selectedIds.delete(found.id);
          selectedId = Array.from(selectedIds)[selectedIds.size - 1] || null;
        } else {
          selectedIds.add(found.id);
          selectedId = found.id;
        }
        syncMultiSelectVisuals();
        updateFloatToolbar();
        callbacks.onSelect(objects.find((o) => o.id === selectedId) || null);
      } else if (found && found.groupId && !e?.e?.altKey) {
        // Automatisch alle Geschwister derselben Gruppe auswaehlen (Alt+Klick waehlt Einzelmodul)
        lastShiftHandledAt = Date.now();
        selectedIds.clear();
        objects.forEach((o) => {
          if (o.groupId === found.groupId) selectedIds.add(o.id);
        });
        selectedId = found.id;
        syncMultiSelectVisuals();
        updateFloatToolbar();
        callbacks.onSelect(found);
      }

      if (found && selectedIds.has(found.id) && selectedIds.size > 1) {
        if (!e?.e?.shiftKey && !e?.e?.altKey) {
          lastShiftHandledAt = Date.now();
          selectedId = found.id;
          pendingMultiCollapseId = found.id;
        }
        const peers = new Map();
        selectedIds.forEach((peerId) => {
          if (peerId === found.id) return;
          const peerObj = objects.find((o) => o.id === peerId);
          if (peerObj && peerObj.fabricObj && !peerObj.locked) {
            peers.set(peerId, {
              x: Math.round(peerObj.fabricObj.left ?? 0),
              y: Math.round(peerObj.fabricObj.top ?? 0)
            });
          }
        });
        multiDragOrigin = {
          primaryId: found.id,
          startX: Math.round(found.fabricObj.left ?? 0),
          startY: Math.round(found.fabricObj.top ?? 0),
          peers
        };
      } else {
        pendingMultiCollapseId = null;
        multiDragOrigin = null;
      }
    });

    const syncSelection = (e) => {
      if (suppressSelection > 0) return;
      if (e?.e?.shiftKey || Date.now() - lastShiftHandledAt < 40) {
        syncMultiSelectVisuals();
        updateFloatToolbar();
        return;
      }
      const active = canvas.getActiveObject();
      const found = objects.find((o) => o.fabricObj === active);
      if (!found && active && Array.isArray(active._objects) && active._objects.length > 1) {
        selectedIds.clear();
        active._objects.forEach((fo) => {
          const m = objects.find((o) => o.fabricObj === fo);
          if (m) selectedIds.add(m.id);
        });
        const first = objects.find((o) => selectedIds.has(o.id)) || null;
        selectedId = first ? first.id : null;
        syncMultiSelectVisuals();
        updateFloatToolbar();
        callbacks.onSelect(first);
        return;
      }
      selectedId = found ? found.id : null;
      selectedIds.clear();
      if (found) selectedIds.add(found.id);
      syncMultiSelectVisuals();
      updateFloatToolbar();
      callbacks.onSelect(found || null);
    };

    canvas.on('selection:created', syncSelection);
    canvas.on('selection:updated', syncSelection);
    canvas.on('selection:cleared', () => {
      if (suppressSelection > 0) return;
      selectedId = null;
      selectedIds.clear();
      multiDragOrigin = null;
      syncMultiSelectVisuals();
      updateFloatToolbar();
      callbacks.onSelect(null);
    });
    canvas.on('object:moving', handleObjectMoving);
    canvas.on('object:scaling', (e) => {
      if (!isInteracting) {
        isInteracting = true;
        if (floatToolbarEl) floatToolbarEl.style.display = 'none';
      }
      const found = objects.find((o) => o.fabricObj === e?.target || o.id === selectedId);
      if (found) {
        syncLiveModuleRect(found, false);
        const dims = calcScaledDimensions(found.fabricObj);
        callbacks.onLiveBounds(found, {
          x: Math.round(found.fabricObj.left ?? 0),
          y: Math.round(found.fabricObj.top ?? 0),
          w: Math.max(40, dims.w),
          h: Math.max(28, dims.h)
        });
      }
    });
    canvas.on('object:modified', handleObjectModified);
    canvas.on('mouse:up', () => {
      multiDragOrigin = null;
      clearSnapLines();
      if (pendingMultiCollapseId) {
        const collapseId = pendingMultiCollapseId;
        pendingMultiCollapseId = null;
        const item = objects.find((o) => o.id === collapseId);
        if (item && !item.groupId) selectModuleById(collapseId);
      }
      if (isInteracting) {
        isInteracting = false;
        updateFloatToolbar();
      }
    });
    canvas.on('mouse:over', (e) => {
      if (isInteracting) return;
      if (e?.target?._guideRect) {
        e.target._guideRect.set({ opacity: 0.85, strokeDashArray: null });
        canvas.requestRenderAll?.();
      }
    });
    canvas.on('mouse:out', (e) => {
      if (isInteracting) return;
      if (e?.target?._guideRect) {
        e.target._guideRect.set({ opacity: 0.25, strokeDashArray: [4, 4] });
        canvas.requestRenderAll?.();
      }
      if (headerEl) headerEl.classList.remove('ed-header-hover');
    });
    canvas.on('mouse:move', (e) => {
      if (!headerEl || isInteracting) return;
      if (e?.target) {
        headerEl.classList.remove('ed-header-hover');
        return;
      }
      const ptr = e?.e && typeof canvas.getPointer === 'function' ? canvas.getPointer(e.e) : (e?.pointer || null);
      const headerH = currentSlideCentered ? 105 : 60;
      headerEl.classList.toggle('ed-header-hover', !!(ptr && ptr.y >= 0 && ptr.y < headerH));
    });
    canvas.on('mouse:dblclick', (e) => {
      const found = objects.find((o) => o.fabricObj === e.target);
      if (found) {
        if (!openInlineModuleEditor(found)) {
          callbacks.onDoubleClick(found);
        }
        return;
      }
      const ptr = e?.e && typeof canvas.getPointer === 'function' ? canvas.getPointer(e.e) : (e?.pointer || null);
      const headerH = currentSlideCentered ? 105 : 60;
      if (ptr && ptr.y < headerH) {
        openInlineSlideTitleEditor();
      }
    });

    // Drag & Drop from palette
    const dropTargets = [areaEl, stageShellEl, canvas.wrapperEl, canvas.upperCanvasEl].filter(Boolean);
    dropTargets.forEach((t) => {
      t.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        areaEl.classList.add('ed-drop-active');
      });
      t.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        areaEl.classList.remove('ed-drop-active');
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        const imgFile = files.find((f) => f && (String(f.type || '').startsWith('image/') || /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name || '')));
        if (imgFile && typeof FileReader !== 'undefined') {
          const ptr = canvas.getPointer(e);
          const defSize = getRecommendedModuleSize('image', null);
          const px = Math.max(0, Math.min(STAGE_WIDTH - 40, Math.round(ptr.x - defSize.w / 2)));
          const py = Math.max(0, Math.min(STAGE_HEIGHT - 28, Math.round(ptr.y - defSize.h / 2)));
          const reader = new FileReader();
          reader.onload = async () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : '';
            if (!dataUrl) return;
            let src = dataUrl;
            if (typeof window !== 'undefined' && window.location?.protocol !== 'file:' && typeof fetch === 'function') {
              try {
                const res = await fetch('/__assets/upload', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ filename: imgFile.name || 'bild.png', dataUrl })
                });
                if (res.ok) {
                  const json = await res.json();
                  if (json && json.ok && json.src) src = json.src;
                }
              } catch (_) {}
            }
            const cfgOverride = Object.assign(getDefaultConfig('image'), {
              src,
              alt: (imgFile.name || 'Bild').replace(/\.[^.]+$/, ''),
              caption: ''
            });
            callbacks.onDropModule('image', px, py, cfgOverride);
          };
          reader.readAsDataURL(imgFile);
          return;
        }
        const kind = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
        if (!kind || !MODULE_SIZES[kind]) return;
        const ptr = canvas.getPointer(e);
        const defSize = getRecommendedModuleSize(kind, null);
        const px = snapEnabled
          ? Math.round((ptr.x - defSize.w / 2) / GRID_SIZE) * GRID_SIZE
          : Math.round(ptr.x - defSize.w / 2);
        const py = snapEnabled
          ? Math.round((ptr.y - defSize.h / 2) / GRID_SIZE) * GRID_SIZE
          : Math.round(ptr.y - defSize.h / 2);
        callbacks.onDropModule(kind, Math.max(0, Math.min(STAGE_WIDTH - 40, px)), Math.max(0, Math.min(STAGE_HEIGHT - 28, py)));
      });
    });
    areaEl.addEventListener('dragleave', (e) => {
      if (e.target === areaEl) areaEl.classList.remove('ed-drop-active');
    });
    areaEl.addEventListener('scroll', updateFloatToolbar);

    // Wheel zoom (Ctrl/Meta + wheel)
    areaEl.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(zoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    }, { passive: false });

    // Spacebar or middle-button scroll panning, or marquee lasso selection
    areaEl.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && spaceDown)) {
        isPanning = true;
        panLast = { x: e.clientX, y: e.clientY };
        areaEl.style.cursor = 'grabbing';
        e.preventDefault();
        return;
      }
      if (e.button !== 0 || inlineOverlayEl) return;
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('.ed-float-toolbar, .ed-title-pill, .ed-inline-edit-overlay, button, input, textarea, select')) {
        return;
      }
      if (canvas && e.target === canvas.upperCanvasEl && (canvas.findTarget(e, false) || canvas._currentTransform)) {
        return;
      }
      const startStage = clientToStageCoords(e.clientX, e.clientY);
      marqueeState = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startStage,
        active: false,
        additive: Boolean(e.shiftKey),
        baseIds: new Set(selectedIds),
        lastHitIds: []
      };
    });
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onWindowKeyDown);
    window.addEventListener('keyup', onWindowKeyUp);

    // Touch pinch-to-zoom & pan
    areaEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        touchState = { mode: 'pinch', dist: Math.hypot(dx, dy), zoom };
      } else if (e.touches.length === 1) {
        touchState = {
          mode: 'pan',
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          sl: areaEl.scrollLeft,
          st: areaEl.scrollTop
        };
      }
    }, { passive: true });
    areaEl.addEventListener('touchmove', (e) => {
      if (!touchState) return;
      if (touchState.mode === 'pinch' && e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (touchState.dist > 0) setZoom(touchState.zoom * (dist / touchState.dist));
      } else if (touchState.mode === 'pan' && e.touches.length === 1) {
        areaEl.scrollLeft = touchState.sl - (e.touches[0].clientX - touchState.x);
        areaEl.scrollTop = touchState.st - (e.touches[0].clientY - touchState.y);
      }
    }, { passive: true });
    areaEl.addEventListener('touchend', () => { touchState = null; }, { passive: true });

    // Context menu
    areaEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const target = canvas.findTarget(e);
      if (target) {
        const found = objects.find((o) => o.fabricObj === target);
        if (found) {
          selectedId = found.id;
          canvas.setActiveObject(target);
          canvas.renderAll();
          updateFloatToolbar();
          callbacks.onSelect(found);
        }
      }
      callbacks.onContextMenu(e.clientX, e.clientY, selectedId);
    });

    fitToView();
  }

  function clientToStageCoords(clientX, clientY) {
    if (!stageShellEl) return { x: 0, y: 0 };
    const rect = stageShellEl.getBoundingClientRect();
    const z = Math.max(0.01, zoom);
    return { x: (clientX - rect.left) / z, y: (clientY - rect.top) / z };
  }

  function getModuleStageBoxes() {
    return objects.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      return {
        id: o.id,
        x: Math.round(o.fabricObj.left ?? 0),
        y: Math.round(o.fabricObj.top ?? 0),
        w: Math.max(40, dims.w),
        h: Math.max(28, dims.h),
        locked: Boolean(o.locked)
      };
    });
  }

  function finishMarquee(commit = true) {
    if (!marqueeState) return;
    const st = marqueeState;
    marqueeState = null;
    if (marqueeEl) marqueeEl.style.display = 'none';
    if (areaEl) areaEl.style.userSelect = '';
    liveModuleEls.forEach((el) => el.classList.remove('ed-marquee-hit'));
    if (st.active) {
      isInteracting = false;
      if (commit) {
        const hitIds = Array.isArray(st.lastHitIds) ? st.lastHitIds : [];
        if (hitIds.length > 0) selectModules(hitIds);
        else if (!st.additive) selectModuleById(null);
      } else {
        updateFloatToolbar();
      }
    } else if (commit && !st.additive && !pendingMultiCollapseId) {
      selectModuleById(null);
    }
  }

  function onWindowMouseMove(e) {
    if (isPanning && areaEl) {
      areaEl.scrollLeft -= e.clientX - panLast.x;
      areaEl.scrollTop -= e.clientY - panLast.y;
      panLast = { x: e.clientX, y: e.clientY };
      return;
    }
    if (!marqueeState) return;
    const dist = Math.hypot(e.clientX - marqueeState.startClientX, e.clientY - marqueeState.startClientY);
    if (!marqueeState.active && dist >= 4) {
      marqueeState.active = true;
      isInteracting = true;
      if (floatToolbarEl) floatToolbarEl.style.display = 'none';
      if (areaEl) areaEl.style.userSelect = 'none';
      if (headerEl) headerEl.classList.remove('ed-header-hover');
    }
    if (!marqueeState.active) return;
    if (marqueeEl) {
      const left = Math.min(marqueeState.startClientX, e.clientX);
      const top = Math.min(marqueeState.startClientY, e.clientY);
      const width = Math.abs(e.clientX - marqueeState.startClientX);
      const height = Math.abs(e.clientY - marqueeState.startClientY);
      marqueeEl.style.left = Math.round(left) + 'px';
      marqueeEl.style.top = Math.round(top) + 'px';
      marqueeEl.style.width = Math.round(width) + 'px';
      marqueeEl.style.height = Math.round(height) + 'px';
      marqueeEl.style.display = 'block';
    }
    const curStage = clientToStageCoords(e.clientX, e.clientY);
    const hitIds = computeMarqueeHitIds(
      { x1: marqueeState.startStage.x, y1: marqueeState.startStage.y, x2: curStage.x, y2: curStage.y },
      getModuleStageBoxes(),
      { skipLocked: true, additive: marqueeState.additive, baseIds: marqueeState.baseIds }
    );
    marqueeState.lastHitIds = hitIds;
    const hitSet = new Set(hitIds);
    liveModuleEls.forEach((el, id) => {
      el.classList.toggle('ed-marquee-hit', hitSet.has(id));
    });
  }

  function onWindowMouseUp() {
    if (isPanning) {
      isPanning = false;
      if (areaEl) areaEl.style.cursor = '';
    }
    if (marqueeState) finishMarquee(true);
  }

  function onWindowBlur() {
    if (marqueeState) finishMarquee(false);
  }

  function onWindowKeyDown(e) {
    if (e.key === 'Escape' && marqueeState) {
      finishMarquee(false);
      return;
    }
    if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      spaceDown = true;
    }
  }

  function onWindowKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }

  function clearObjects() {
    closeInlineOverlay();
    if (!canvas) return;
    withSuppressedSelection(() => {
      canvas.discardActiveObject();
      objects.forEach((o) => canvas.remove(o.fabricObj));
    });
    objects = [];
    selectedId = null;
    selectedIds.clear();
    multiDragOrigin = null;
    clearSnapLines();
    updateFloatToolbar();
  }

  function applyLockToFabricObj(item) {
    if (!item || !item.fabricObj) return;
    const lck = Boolean(item.locked);
    item.fabricObj.set({
      lockMovementX: lck,
      lockMovementY: lck,
      lockScalingX: lck,
      lockScalingY: lck,
      hasControls: !lck,
      borderDashArray: lck ? [3, 3] : null,
      borderColor: lck ? '#fbbf24' : '#38bdf8'
    });
    item.fabricObj.setCoords();
  }

  function loadSlide(slide, colors, meta = null) {
    if (colors) themeColors = colors;
    if (meta && typeof meta === 'object') {
      currentMeta = {
        topicName: meta.topicName ?? currentMeta.topicName ?? 'Thema',
        topicIndex: meta.topicIndex ?? currentMeta.topicIndex ?? 1,
        topicCount: meta.topicCount ?? currentMeta.topicCount ?? 1,
        slideNum: meta.slideNum ?? currentMeta.slideNum ?? 1,
        totalSlides: meta.totalSlides ?? currentMeta.totalSlides ?? 1,
        theme: meta.theme !== undefined ? meta.theme : currentMeta.theme,
        master: meta.master !== undefined ? meta.master : currentMeta.master,
        topics: meta.topics !== undefined ? meta.topics : currentMeta.topics,
        topicIdx: meta.topicIdx !== undefined ? meta.topicIdx : currentMeta.topicIdx,
        slideIdx: meta.slideIdx !== undefined ? meta.slideIdx : currentMeta.slideIdx,
        speaker: meta.speaker !== undefined ? meta.speaker : '',
        speakerColor: meta.speakerColor !== undefined ? meta.speakerColor : '',
        footerText: meta.footerText !== undefined ? meta.footerText : (slide?.footerText ?? slide?.footer ?? ''),
        hideFooter: meta.hideFooter !== undefined ? Boolean(meta.hideFooter) : Boolean(slide?.hideFooter),
        designStyle: meta.designStyle !== undefined ? meta.designStyle : (slide?.designStyle || ''),
        background: meta.background !== undefined ? meta.background : (slide?.background || null)
      };
    }
    currentSlideTitle = slide?.title || 'Ohne Titel';
    currentSlideCentered = !!slide?.centered;
    if (liveStageEl) {
      const ds = currentMeta.designStyle || slide?.designStyle || '';
      if (ds) liveStageEl.dataset.designStyle = ds;
      else delete liveStageEl.dataset.designStyle;
      const bg = currentMeta.background || slide?.background || null;
      liveStageEl.style.backgroundColor = bg?.color || '';
      const bgImg = bg?.image || bg?.src || bg?.url;
      liveStageEl.style.backgroundImage = bgImg ? `url("${String(bgImg).replace(/"/g, '\\"')}")` : '';
      liveStageEl.style.backgroundSize = bg?.size || bg?.fit || 'cover';
      liveStageEl.style.backgroundPosition = bg?.position || 'center';
      let ov = liveStageEl.querySelector(':scope > .ed-stage-bg-overlay');
      const ovColor = bg?.overlayColor || bg?.overlay;
      if (ovColor) {
        if (!ov) {
          ov = document.createElement('div');
          ov.className = 'ed-stage-bg-overlay';
          ov.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;';
          liveStageEl.insertBefore(ov, liveStageEl.firstChild);
        }
        ov.style.background = ovColor;
        ov.style.opacity = Number.isFinite(Number(bg?.overlayOpacity)) ? String(bg.overlayOpacity) : '1';
      } else if (ov) {
        ov.remove();
      }
    }

    if (!canvas) return;
    canvas.setBackgroundColor('rgba(0,0,0,0)', () => {});
    clearObjects();

    const list = Array.isArray(slide?.modules) ? slide.modules : [];
    const layout = autoLayoutSlideModules(list, { centered: currentSlideCentered, avoidHeaderOverlap: true });

    withSuppressedSelection(() => {
      list.forEach((m, i) => {
        if (!m || typeof m.type !== 'string' || !MODULE_SIZES[m.type]) return;
        const cfg = {};
        for (const k of Object.keys(m)) {
          if (k !== 'type' && k !== '_editor') cfg[k] = deepClone(m[k]);
        }
        const box = layout[i];
        const isLocked = Boolean(m?._editor?.locked);
        const groupId = typeof m?._editor?.groupId === 'string' && m._editor.groupId ? m._editor.groupId : null;
        const group = createLiveModuleHandle(fabricLib, m.type, box.w, box.h, themeColors, { left: box.x, top: box.y });
        const entry = { id: genId(), kind: m.type, cfg, locked: isLocked, groupId, fabricObj: group };
        if (isLocked) applyLockToFabricObj(entry);
        canvas.add(group);
        objects.push(entry);
      });
    });

    drawGrid();
    renderLiveStage();
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onSelect(null);
  }

  function updateSlideMeta(meta = {}) {
    if (meta.title !== undefined) currentSlideTitle = meta.title || 'Ohne Titel';
    if (meta.centered !== undefined) currentSlideCentered = !!meta.centered;
    if (meta.topicName !== undefined) currentMeta.topicName = meta.topicName;
    if (meta.topicIndex !== undefined) currentMeta.topicIndex = meta.topicIndex;
    if (meta.topicCount !== undefined) currentMeta.topicCount = meta.topicCount;
    if (meta.slideNum !== undefined) currentMeta.slideNum = meta.slideNum;
    if (meta.totalSlides !== undefined) currentMeta.totalSlides = meta.totalSlides;
    if (meta.theme !== undefined) currentMeta.theme = meta.theme;
    if (meta.master !== undefined) currentMeta.master = meta.master;
    if (meta.topics !== undefined) currentMeta.topics = meta.topics;
    if (meta.topicIdx !== undefined) currentMeta.topicIdx = meta.topicIdx;
    if (meta.slideIdx !== undefined) currentMeta.slideIdx = meta.slideIdx;
    if (meta.designStyle !== undefined) currentMeta.designStyle = meta.designStyle;
    if (meta.speaker !== undefined) currentMeta.speaker = meta.speaker;
    if (meta.speakerColor !== undefined) currentMeta.speakerColor = meta.speakerColor;
    if (meta.footerText !== undefined) currentMeta.footerText = meta.footerText;
    if (meta.hideFooter !== undefined) currentMeta.hideFooter = Boolean(meta.hideFooter);
    if (meta.background !== undefined) currentMeta.background = meta.background;
    renderLiveStage();
  }

  function restoreSnapshots(snapshots, prevSelectedId = null) {
    if (!canvas) return;
    clearObjects();
    withSuppressedSelection(() => {
      (Array.isArray(snapshots) ? snapshots : []).forEach((s) => {
        if (!s || !MODULE_SIZES[s.kind]) return;
        const ed = s._editor || { x: 40, y: 40, w: MODULE_SIZES[s.kind].w, h: MODULE_SIZES[s.kind].h };
        const cfg = deepClone(s.cfg || getDefaultConfig(s.kind));
        const isLocked = Boolean(s?.locked || ed?.locked);
        const groupId = typeof s?.groupId === 'string' && s.groupId
          ? s.groupId
          : (typeof ed?.groupId === 'string' && ed.groupId ? ed.groupId : null);
        const group = createLiveModuleHandle(fabricLib, s.kind, ed.w, ed.h, themeColors, { left: ed.x, top: ed.y });
        const id = s.id || genId();
        const entry = { id, kind: s.kind, cfg, locked: isLocked, groupId, fabricObj: group };
        if (isLocked) applyLockToFabricObj(entry);
        canvas.add(group);
        objects.push(entry);
      });
    });
    drawGrid();
    renderLiveStage();
    if (prevSelectedId) selectModuleById(prevSelectedId);
    else {
      updateFloatToolbar();
      callbacks.onSelect(null);
    }
    canvas.renderAll();
  }

  function addModuleObject(kind, cfg, editorBounds, customId = null) {
    if (!canvas || !MODULE_SIZES[kind]) return null;
    const defSize = getRecommendedModuleSize(kind, cfg);
    const x = Math.round(editorBounds?.x ?? (80 + (objects.length % 5) * 20));
    const y = Math.round(editorBounds?.y ?? (60 + (objects.length % 5) * 20));
    const w = Math.max(40, Math.round(editorBounds?.w ?? defSize.w));
    const h = Math.max(28, Math.round(editorBounds?.h ?? defSize.h));
    const isLocked = Boolean(editorBounds?.locked);
    const groupId = typeof editorBounds?.groupId === 'string' && editorBounds.groupId ? editorBounds.groupId : null;
    const cleanCfg = deepClone(cfg || getDefaultConfig(kind));

    const id = customId || genId();
    const item = withSuppressedSelection(() => {
      const group = createLiveModuleHandle(fabricLib, kind, w, h, themeColors, { left: x, top: y });
      const entry = { id, kind, cfg: cleanCfg, locked: isLocked, groupId, fabricObj: group };
      if (isLocked) applyLockToFabricObj(entry);
      canvas.add(group);
      objects.push(entry);
      selectedId = id;
      selectedIds.clear();
      selectedIds.add(id);
      canvas.setActiveObject(group);
      return entry;
    });
    renderLiveStage();
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onSelect(item);
    return item;
  }

  function setModuleLocked(id, lockedVal) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return null;
    item.locked = Boolean(lockedVal);
    applyLockToFabricObj(item);
    refreshSingleLiveModule(item);
    canvas.renderAll();
    updateFloatToolbar();
    if (selectedId === id) callbacks.onSelect(item);
    return item;
  }

  function updateModuleVisual(id, newPosOrSize = null, visualOpts = {}) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return null;
    const curDims = calcScaledDimensions(item.fabricObj);
    const left = Math.round(newPosOrSize?.x ?? item.fabricObj.left);
    const top = Math.round(newPosOrSize?.y ?? item.fabricObj.top);
    const w = Math.max(40, Math.round(newPosOrSize?.w ?? curDims.w));
    const h = Math.max(28, Math.round(newPosOrSize?.h ?? curDims.h));
    const sizeChanged = w !== curDims.w || h !== curDims.h;
    const contentChanged = newPosOrSize === null || Boolean(visualOpts?.cfgChanged);

    if (sizeChanged) {
      withSuppressedSelection(() => {
        const stackIdx = canvas.getObjects().indexOf(item.fabricObj);
        const wasSelected = selectedId === id;
        const prevObj = item.fabricObj;
        const rebuilt = createLiveModuleHandle(fabricLib, item.kind, w, h, themeColors, { left, top });
        item.fabricObj = rebuilt;
        if (item.locked) applyLockToFabricObj(item);
        canvas.remove(prevObj);
        canvas.add(rebuilt);
        if (stackIdx >= gridLines.length) canvas.moveTo(rebuilt, stackIdx);
        if (wasSelected) canvas.setActiveObject(rebuilt);
      });
    } else {
      item.fabricObj.set({ left, top });
      item.fabricObj.setCoords();
    }
    if (sizeChanged || contentChanged) {
      refreshSingleLiveModule(item);
      if (contentChanged && !sizeChanged && AUTO_GROW_KINDS.has(item.kind) && !item.locked) {
        fitModuleToContent(item.id, { allowShrink: false });
      }
    } else {
      syncLiveModuleRect(item, false);
    }
    canvas.renderAll();
    updateFloatToolbar();
    return item;
  }

  function removeModuleObject(id) {
    const idx = objects.findIndex((o) => o.id === id);
    if (idx === -1) return false;
    closeInlineOverlay();
    const wasSelected = selectedId === id;
    selectedIds.delete(id);
    withSuppressedSelection(() => {
      if (wasSelected) canvas.discardActiveObject();
      canvas.remove(objects[idx].fabricObj);
      objects.splice(idx, 1);
      if (wasSelected) {
        selectedId = selectedIds.size > 0 ? Array.from(selectedIds)[selectedIds.size - 1] : null;
      }
    });
    renderLiveStage();
    updateFloatToolbar();
    if (wasSelected) callbacks.onSelect(objects.find((o) => o.id === selectedId) || null);
    canvas.renderAll();
    return true;
  }

  function selectModuleById(id) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) {
      selectedId = null;
      selectedIds.clear();
      withSuppressedSelection(() => {
        if (canvas) canvas.discardActiveObject();
      });
      syncMultiSelectVisuals();
      updateFloatToolbar();
      callbacks.onSelect(null);
      return null;
    }
    selectedId = id;
    selectedIds.clear();
    selectedIds.add(id);
    withSuppressedSelection(() => {
      canvas.setActiveObject(item.fabricObj);
    });
    syncMultiSelectVisuals();
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onSelect(item);
    return item;
  }

  function selectModules(ids = []) {
    if (!canvas) return [];
    const valid = (Array.isArray(ids) ? ids : []).filter((id) => objects.some((o) => o.id === id));
    selectedIds.clear();
    valid.forEach((id) => selectedIds.add(id));
    selectedId = valid.length ? valid[valid.length - 1] : null;
    const primary = objects.find((o) => o.id === selectedId) || null;
    withSuppressedSelection(() => {
      if (primary) canvas.setActiveObject(primary.fabricObj);
      else canvas.discardActiveObject();
    });
    syncMultiSelectVisuals();
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onSelect(primary);
    return valid;
  }

  function toggleSelectModule(id, additive = true) {
    if (!additive) return selectModuleById(id);
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return null;
    if (selectedIds.size === 0 && selectedId) selectedIds.add(selectedId);
    if (selectedIds.has(id) && selectedIds.size > 1) {
      selectedIds.delete(id);
      selectedId = Array.from(selectedIds)[selectedIds.size - 1] || null;
    } else {
      selectedIds.add(id);
      selectedId = id;
    }
    const primary = objects.find((o) => o.id === selectedId) || null;
    withSuppressedSelection(() => {
      if (primary) canvas.setActiveObject(primary.fabricObj);
    });
    syncMultiSelectVisuals();
    canvas.renderAll();
    updateFloatToolbar();
    callbacks.onSelect(primary);
    return primary;
  }

  function alignModule(id, alignKind) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas || item.locked) return null;
    const targetIds = (selectedIds.size > 1 && selectedIds.has(id))
      ? Array.from(selectedIds)
      : [id];
    targetIds.forEach((tid) => {
      const tItem = objects.find((o) => o.id === tid);
      if (!tItem || tItem.locked) return;
      const dims = calcScaledDimensions(tItem.fabricObj);
      const next = alignModuleBounds(
        { x: Math.round(tItem.fabricObj.left ?? 0), y: Math.round(tItem.fabricObj.top ?? 0), w: dims.w, h: dims.h },
        alignKind,
        STAGE_WIDTH,
        STAGE_HEIGHT
      );
      updateModuleVisual(tid, next);
    });
    callbacks.onSelect(item);
    return item;
  }

  function distributeModules(axis = 'horizontal', targetIds = null) {
    if (!canvas || objects.length < 2) return [];
    let targets;
    if (Array.isArray(targetIds) && targetIds.length >= 2) {
      targets = objects.filter((o) => !o.locked && targetIds.includes(o.id));
    } else if (selectedIds.size >= 2) {
      targets = objects.filter((o) => !o.locked && selectedIds.has(o.id));
    } else {
      const unlocked = objects.filter((o) => !o.locked);
      if (axis !== 'vertical') {
        const nonFullFoot = unlocked.filter((o) => !(o.kind === 'foot' && calcScaledDimensions(o.fabricObj).w >= STAGE_WIDTH - 120));
        targets = nonFullFoot.length >= 2 ? nonFullFoot : unlocked;
      } else {
        targets = unlocked;
      }
    }
    if (targets.length < 2) return [];

    const boundsList = targets.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      return {
        id: o.id,
        x: Math.round(o.fabricObj.left ?? 0),
        y: Math.round(o.fabricObj.top ?? 0),
        w: dims.w,
        h: dims.h
      };
    });

    const distributed = distributeModuleBounds(boundsList, axis, STAGE_WIDTH, STAGE_HEIGHT);
    distributed.forEach((d) => {
      if (d && d.id) updateModuleVisual(d.id, d);
    });
    return distributed;
  }

  function reorderZ(id, direction) {
    const idx = objects.findIndex((o) => o.id === id);
    if (idx === -1 || !canvas) return false;
    objects = reorderModuleZ(objects, idx, direction);
    withSuppressedSelection(() => {
      objects.forEach((o, i) => {
        canvas.moveTo(o.fabricObj, gridLines.length + i);
      });
    });
    renderLiveStage();
    canvas.renderAll();
    updateFloatToolbar();
    return true;
  }

  function reorderModuleToIndex(id, targetIndex) {
    const idx = objects.findIndex((o) => o.id === id);
    if (idx === -1 || !canvas) return false;
    const clamped = Math.max(0, Math.min(objects.length - 1, Math.round(Number(targetIndex))));
    if (clamped === idx) return false;
    const next = [...objects];
    const [moved] = next.splice(idx, 1);
    next.splice(clamped, 0, moved);
    objects = next;
    withSuppressedSelection(() => {
      objects.forEach((o, i) => {
        canvas.moveTo(o.fabricObj, gridLines.length + i);
      });
    });
    renderLiveStage();
    canvas.renderAll();
    updateFloatToolbar();
    return true;
  }

  function bringToFront(id) {
    return reorderZ(id, 'front');
  }

  function sendToBack(id) {
    return reorderZ(id, 'back');
  }

  function exportSlideModules(includeEditorCoords = true) {
    return objects.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      const out = { type: o.kind, ...deepClone(o.cfg) };
      if (includeEditorCoords || o.locked || o.groupId) {
        out._editor = {
          x: Math.round(o.fabricObj.left),
          y: Math.round(o.fabricObj.top),
          w: Math.max(40, dims.w),
          h: Math.max(28, dims.h)
        };
        if (o.locked) out._editor.locked = true;
        if (o.groupId) out._editor.groupId = o.groupId;
      }
      return out;
    });
  }

  function exportSnapshots() {
    return objects.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      const ed = {
        x: Math.round(o.fabricObj.left),
        y: Math.round(o.fabricObj.top),
        w: Math.max(40, dims.w),
        h: Math.max(28, dims.h)
      };
      if (o.locked) ed.locked = true;
      if (o.groupId) ed.groupId = o.groupId;
      const snap = {
        id: o.id,
        kind: o.kind,
        cfg: deepClone(o.cfg),
        _editor: ed
      };
      if (o.locked) snap.locked = true;
      if (o.groupId) snap.groupId = o.groupId;
      return snap;
    });
  }

  function groupSelected(targetIds = null) {
    const ids = Array.isArray(targetIds) && targetIds.length >= 2
      ? targetIds
      : Array.from(selectedIds);
    const members = objects.filter((o) => ids.includes(o.id));
    if (members.length < 2) return null;
    const gid = 'grp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
    members.forEach((m) => { m.groupId = gid; });
    syncMultiSelectVisuals();
    updateFloatToolbar();
    return gid;
  }

  function ungroupSelected(targetIds = null) {
    const ids = Array.isArray(targetIds) && targetIds.length
      ? targetIds
      : (selectedIds.size ? Array.from(selectedIds) : (selectedId ? [selectedId] : []));
    if (!ids.length) return 0;
    const groupIdsToClear = new Set();
    objects.forEach((o) => {
      if (ids.includes(o.id) && o.groupId) groupIdsToClear.add(o.groupId);
    });
    if (!groupIdsToClear.size) return 0;
    let cleared = 0;
    objects.forEach((o) => {
      if (o.groupId && groupIdsToClear.has(o.groupId)) {
        o.groupId = null;
        cleared++;
      }
    });
    syncMultiSelectVisuals();
    updateFloatToolbar();
    return cleared;
  }

  function updateThemeColors(colors) {
    themeColors = colors;
    currentMeta.theme = colors ? { ...colors } : null;
    if (!canvas) return;
    canvas.setBackgroundColor('rgba(0,0,0,0)', () => {});
    const prevSel = selectedId;
    const snaps = exportSnapshots();
    clearObjects();
    withSuppressedSelection(() => {
      snaps.forEach((s) => {
        if (!s || !MODULE_SIZES[s.kind]) return;
        const ed = s._editor || { x: 40, y: 40, w: MODULE_SIZES[s.kind].w, h: MODULE_SIZES[s.kind].h };
        const cfg = deepClone(s.cfg || getDefaultConfig(s.kind));
        const isLocked = Boolean(s?.locked || ed?.locked);
        const groupId = typeof s?.groupId === 'string' && s.groupId ? s.groupId : (ed?.groupId || null);
        const group = createLiveModuleHandle(fabricLib, s.kind, ed.w, ed.h, themeColors, { left: ed.x, top: ed.y });
        const id = s.id || genId();
        const entry = { id, kind: s.kind, cfg, locked: isLocked, groupId, fabricObj: group };
        if (isLocked) applyLockToFabricObj(entry);
        canvas.add(group);
        objects.push(entry);
        if (prevSel && id === prevSel) {
          selectedId = id;
          selectedIds.add(id);
          canvas.setActiveObject(group);
        }
      });
    });
    drawGrid();
    renderLiveStage();
    updateFloatToolbar();
    canvas.renderAll();
  }

  function exportPngDataUrl(multiplier = 2) {
    if (!canvas) return null;
    const prevZoom = zoom;
    const prevActiveId = selectedId;
    let url = null;
    withSuppressedSelection(() => {
      canvas.discardActiveObject();
      gridLines.forEach((l) => l.set('visible', false));
      clearSnapLines();

      const tempSwaps = objects.map((item) => {
        const dims = calcScaledDimensions(item.fabricObj);
        const opaque = createModuleVisual(fabricLib, item.kind, item.cfg, dims.w, dims.h, themeColors, {
          left: Math.round(item.fabricObj.left),
          top: Math.round(item.fabricObj.top)
        });
        const prev = item.fabricObj;
        const idx = canvas.getObjects().indexOf(prev);
        canvas.remove(prev);
        canvas.add(opaque);
        if (idx >= gridLines.length) canvas.moveTo(opaque, idx);
        return { item, prev, opaque };
      });

      canvas.setBackgroundColor(themeColors.bg || '#070d1a', () => {});
      canvas.setDimensions({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.renderAll();
      url = canvas.toDataURL({ format: 'png', multiplier });

      tempSwaps.forEach(({ item, prev, opaque }) => {
        const idx = canvas.getObjects().indexOf(opaque);
        canvas.remove(opaque);
        canvas.add(prev);
        if (idx >= gridLines.length) canvas.moveTo(prev, idx);
        item.fabricObj = prev;
      });
      canvas.setBackgroundColor('rgba(0,0,0,0)', () => {});
      gridLines.forEach((l) => l.set('visible', true));
      if (prevActiveId) {
        const activeItem = objects.find((o) => o.id === prevActiveId);
        if (activeItem) canvas.setActiveObject(activeItem.fabricObj);
      }
      zoom = prevZoom;
      applyZoom();
    });
    return url;
  }

  function dispose() {
    closeInlineOverlay();
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('keydown', onWindowKeyDown);
    window.removeEventListener('keyup', onWindowKeyUp);
    if (marqueeEl) { marqueeEl.remove(); marqueeEl = null; }
    if (canvas) {
      canvas.dispose();
      canvas = null;
    }
    objects = [];
    liveModuleEls.clear();
    liveStageModulesEl = null;
    gridLines = [];
    snapLines = [];
    stageShellEl = null;
    liveStageEl = null;
    guideLayerEl = null;
    gridOverlayEl = null;
    snapLineXEl = null;
    snapLineYEl = null;
    spacingLayerEl = null;
    titlePillEl = null;
    floatToolbarEl = null;
    isInteracting = false;
  }

  return {
    mount,
    loadSlide,
    updateSlideMeta,
    restoreSnapshots,
    addModuleObject,
    setModuleLocked,
    updateModuleVisual,
    removeModuleObject,
    selectModuleById,
    selectModules,
    toggleSelectModule,
    groupSelected,
    ungroupSelected,
    alignModule,
    fitModuleToContent,
    getOverflowingModules,
    distributeModules,
    reorderZ,
    reorderModuleToIndex,
    bringToFront,
    sendToBack,
    exportSlideModules,
    exportSnapshots,
    updateThemeColors,
    exportPngDataUrl,
    setZoom,
    getZoom: () => zoom,
    zoomIn: () => setZoom(zoom + ZOOM_STEP),
    zoomOut: () => setZoom(zoom - ZOOM_STEP),
    resetZoom: () => setZoom(1),
    fitToView,
    setGridEnabled: (v) => { gridEnabled = !!v; if (gridEnabled) drawGrid(); else clearGrid(); },
    isGridEnabled: () => gridEnabled,
    setSnapEnabled: (v) => { snapEnabled = !!v; },
    isSnapEnabled: () => snapEnabled,
    getObjects: () => objects,
    openChartEditor: (id, initialTab = 'data') => {
      const found = objects.find((o) => o.id === id);
      return openChartEditorByItem(found, initialTab);
    },
    getSelectedModule: () => objects.find((o) => o.id === selectedId) || null,
    getSelectedObjects: () => {
      const sel = objects.filter((o) => selectedIds.has(o.id));
      if (sel.length) return sel;
      const one = objects.find((o) => o.id === selectedId);
      return one ? [one] : [];
    },
    getSelectedId: () => selectedId,
    getSelectedIds: () => Array.from(selectedIds),
    getCanvas: () => canvas,
    dispose
  };
}
