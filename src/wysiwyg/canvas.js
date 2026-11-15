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
  getDefaultConfig
} from './defaults.js';
import { calcScaledDimensions, deepClone } from './history.js';

export const GRID_SIZE = 20;
export const SNAP_THRESHOLD = 10;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 4.0;
export const ZOOM_STEP = 0.1;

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
      cdn.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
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
  if (Array.isArray(cfg.series) && cfg.series[0]?.values) {
    const labels = cfg.categories || cfg.labels || [];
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
 * @returns {Array<{ x: number, y: number, w: number, h: number }>}
 */
export function autoLayoutSlideModules(modules) {
  const list = Array.isArray(modules) ? modules : [];
  const results = new Array(list.length);
  const footIndices = [];
  const mainIndices = [];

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
    const topMargin = 28;
    const bottomLimit = footIndices.length ? 470 : 510;
    const availH = Math.max(120, bottomLimit - topMargin);
    const desired = mainIndices.map((idx) => {
      const t = list[idx]?.type || 'paragraph';
      if (t === 'heading') return 54;
      if (t === 'paragraph') return 86;
      if (t === 'kpiCards') return 110;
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
    const fs = Math.min(lvl === 1 ? 24 : lvl === 2 ? 20 : lvl === 3 ? 16 : 14, Math.max(12, innerH * 0.72));
    parts.push(new fabricLib.Text(trunc(mCfg.text || 'Überschrift', approxChars(innerW, fs)), {
      left: PAD,
      top: contentTop + Math.max(0, Math.floor((innerH - fs * 1.2) / 2)),
      fontSize: fs,
      fontWeight: 'bold',
      fill: c.txt,
      fontFamily: 'system-ui, sans-serif'
    }));
  } else if (kind === 'paragraph' || kind === 'foot') {
    const plain = stripHtml(mCfg.html) || (kind === 'foot' ? 'Fußzeile' : 'Textabsatz');
    const fs = kind === 'foot' ? 11 : 13;
    const maxLines = Math.max(1, Math.floor(innerH / (fs * 1.35)));
    const charsPerLine = approxChars(innerW, fs);
    const clipped = trunc(plain, maxLines * charsPerLine);
    const tb = new fabricLib.Textbox(clipped, {
      left: PAD,
      top: contentTop,
      width: innerW,
      fontSize: fs,
      lineHeight: 1.25,
      fill: kind === 'foot' ? c.mut : c.txt,
      fontFamily: 'system-ui, sans-serif'
    });
    if (tb.height <= innerH + 4) {
      parts.push(tb);
    } else {
      parts.push(new fabricLib.Text(trunc(plain, charsPerLine), {
        left: PAD,
        top: contentTop,
        fontSize: fs,
        fill: kind === 'foot' ? c.mut : c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
    }
  } else if (kind === 'list') {
    const items = Array.isArray(mCfg.items) ? mCfg.items : [];
    const stepY = 20;
    const maxRows = Math.max(1, Math.floor(innerH / stepY));
    items.slice(0, maxRows).forEach((item, i) => {
      const bullet = mCfg.ordered ? `${i + 1}. ` : '• ';
      parts.push(new fabricLib.Text(trunc(bullet + stripHtml(item), approxChars(innerW, 13)), {
        left: PAD,
        top: contentTop + i * stepY,
        fontSize: 13,
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
    });
  } else if (kind === 'kpiCards') {
    const items = Array.isArray(mCfg.items) ? mCfg.items : [];
    const n = Math.max(1, Math.min(items.length, 4));
    const gap = 8;
    const cardW = Math.max(24, (innerW - gap * (n - 1)) / n);
    const cardH = Math.max(24, Math.min(90, innerH));
    items.slice(0, n).forEach((item, i) => {
      const cx = PAD + i * (cardW + gap);
      parts.push(new fabricLib.Rect({
        left: cx,
        top: contentTop,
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
          top: contentTop + 6,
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
        top: contentTop + (cardH >= 42 ? 22 : 6),
        fontSize: valFs,
        fontWeight: 'bold',
        fill: c.txt,
        fontFamily: 'system-ui, sans-serif'
      }));
      if (cardH >= 64 && (item?.delta != null || item?.extra)) {
        const sub = item?.extra ? String(item.extra) : (Number(item.value) >= Number(item.delta) ? '▲' : '▼');
        parts.push(new fabricLib.Text(trunc(sub, approxChars(cardW - 12, 10)), {
          left: cx + 8,
          top: contentTop + cardH - 18,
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
    } else if (chartKind === 'line' || chartKind === 'lineMulti') {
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
    } else if (chartKind === 'hbars') {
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
    parts.push(new fabricLib.Text(trunc(mCfg.title || 'Panel', approxChars(innerW, 14)), {
      left: PAD,
      top: contentTop,
      fontSize: 14,
      fontWeight: 'bold',
      fill: c.txt,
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

/**
 * Creates and manages the interactive Fabric.js 960x540 canvas stage.
 */
export function createCanvasController(opts = {}) {
  const fabricLib = opts.fabric;
  const callbacks = {
    onSelect: opts.onSelect || (() => {}),
    onChange: opts.onChange || (() => {}),
    onZoomChange: opts.onZoomChange || (() => {}),
    onContextMenu: opts.onContextMenu || (() => {}),
    onDropModule: opts.onDropModule || (() => {}),
    onDoubleClick: opts.onDoubleClick || (() => {})
  };

  let areaEl = null;
  let canvas = null;
  let objects = []; // { id, kind, cfg, fabricObj }
  let selectedId = null;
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
  let nextId = 1;
  let isPanning = false;
  let panLast = { x: 0, y: 0 };
  let spaceDown = false;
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

  function clearSnapLines() {
    if (!canvas || !snapLines.length) return;
    snapLines.forEach((l) => canvas.remove(l));
    snapLines = [];
  }

  function showSnapLines(xs, ys) {
    clearSnapLines();
    if (!canvas) return;
    const stroke = themeColors.accent || '#38bdf8';
    xs.forEach((x) => {
      const line = new fabricLib.Line([x, 0, x, STAGE_HEIGHT], {
        stroke,
        strokeWidth: 1,
        strokeDashArray: [4, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true
      });
      snapLines.push(line);
      canvas.add(line);
    });
    ys.forEach((y) => {
      const line = new fabricLib.Line([0, y, STAGE_WIDTH, y], {
        stroke,
        strokeWidth: 1,
        strokeDashArray: [4, 4],
        selectable: false,
        evented: false,
        excludeFromExport: true
      });
      snapLines.push(line);
      canvas.add(line);
    });
  }

  function clearGrid() {
    if (!canvas || !gridLines.length) return;
    gridLines.forEach((l) => canvas.remove(l));
    gridLines = [];
  }

  function drawGrid() {
    clearGrid();
    if (!canvas || !gridEnabled) return;
    const stroke = themeColors.line || '#22304d';
    for (let x = GRID_SIZE; x < STAGE_WIDTH; x += GRID_SIZE) {
      const l = new fabricLib.Line([x, 0, x, STAGE_HEIGHT], {
        stroke,
        strokeWidth: x === STAGE_WIDTH / 2 ? 1 : 0.5,
        opacity: x === STAGE_WIDTH / 2 ? 0.65 : 0.4,
        selectable: false,
        evented: false,
        excludeFromExport: true
      });
      gridLines.push(l);
      canvas.add(l);
      canvas.sendToBack(l);
    }
    for (let y = GRID_SIZE; y < STAGE_HEIGHT; y += GRID_SIZE) {
      const l = new fabricLib.Line([0, y, STAGE_WIDTH, y], {
        stroke,
        strokeWidth: y === STAGE_HEIGHT / 2 ? 1 : 0.5,
        opacity: y === STAGE_HEIGHT / 2 ? 0.65 : 0.4,
        selectable: false,
        evented: false,
        excludeFromExport: true
      });
      gridLines.push(l);
      canvas.add(l);
      canvas.sendToBack(l);
    }
  }

  function applyZoom() {
    if (!canvas) return;
    canvas.setDimensions({
      width: Math.round(STAGE_WIDTH * zoom),
      height: Math.round(STAGE_HEIGHT * zoom)
    });
    canvas.setViewportTransform([zoom, 0, 0, zoom, 0, 0]);
    canvas.renderAll();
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
    const obj = e.target;
    if (!obj) return;
    if (!snapEnabled) {
      clearSnapLines();
      return;
    }

    const { w, h } = calcScaledDimensions(obj);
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
      if (other.fabricObj === obj) continue;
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

    obj.set({ left: Math.round(snapX), top: Math.round(snapY) });
    showSnapLines(guideX, guideY);
  }

  function handleObjectModified(e) {
    clearSnapLines();
    const obj = e.target;
    const item = objects.find((o) => o.fabricObj === obj);
    if (!item) return;

    const { w, h } = calcScaledDimensions(obj);
    const clampedW = Math.max(40, w);
    const clampedH = Math.max(28, h);
    const left = Math.round(obj.left);
    const top = Math.round(obj.top);

    if (Math.abs((obj.scaleX || 1) - 1) > 0.01 || Math.abs((obj.scaleY || 1) - 1) > 0.01) {
      withSuppressedSelection(() => {
        const idx = canvas.getObjects().indexOf(obj);
        canvas.remove(obj);
        const rebuilt = createModuleVisual(fabricLib, item.kind, item.cfg, clampedW, clampedH, themeColors, { left, top });
        canvas.add(rebuilt);
        if (idx >= gridLines.length) canvas.moveTo(rebuilt, idx);
        item.fabricObj = rebuilt;
        canvas.setActiveObject(rebuilt);
      });
    } else {
      obj.set({ left, top });
    }
    canvas.renderAll();
    callbacks.onSelect(item);
    callbacks.onChange({ reason: 'modified', item });
  }

  function mount(targetAreaEl) {
    areaEl = targetAreaEl;
    areaEl.innerHTML = '';

    const canvasEl = document.createElement('canvas');
    canvasEl.id = 'fabric-canvas';
    areaEl.appendChild(canvasEl);

    canvas = new fabricLib.Canvas('fabric-canvas', {
      width: STAGE_WIDTH,
      height: STAGE_HEIGHT,
      backgroundColor: themeColors.bg || '#070d1a',
      selection: true,
      preserveObjectStacking: true
    });
    window.__showkitCanvas = canvas;

    drawGrid();

    const syncSelection = () => {
      if (suppressSelection > 0) return;
      const active = canvas.getActiveObject();
      const found = objects.find((o) => o.fabricObj === active);
      selectedId = found ? found.id : null;
      callbacks.onSelect(found || null);
    };

    canvas.on('selection:created', syncSelection);
    canvas.on('selection:updated', syncSelection);
    canvas.on('selection:cleared', () => {
      if (suppressSelection > 0) return;
      selectedId = null;
      callbacks.onSelect(null);
    });
    canvas.on('object:moving', handleObjectMoving);
    canvas.on('object:scaling', () => {
      const found = objects.find((o) => o.id === selectedId);
      if (found) callbacks.onSelect(found);
    });
    canvas.on('object:modified', handleObjectModified);
    canvas.on('mouse:up', () => clearSnapLines());
    canvas.on('mouse:dblclick', (e) => {
      const found = objects.find((o) => o.fabricObj === e.target);
      if (found) callbacks.onDoubleClick(found);
    });

    // Drag & Drop from palette
    const dropTargets = [areaEl, canvas.wrapperEl, canvas.upperCanvasEl].filter(Boolean);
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
        const kind = e.dataTransfer ? e.dataTransfer.getData('text/plain') : '';
        if (!kind || !MODULE_SIZES[kind]) return;
        const ptr = canvas.getPointer(e);
        const defSize = MODULE_SIZES[kind];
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

    // Wheel zoom (Ctrl/Meta + wheel)
    areaEl.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setZoom(zoom + (e.deltaY < 0 ? ZOOM_STEP : -ZOOM_STEP));
    }, { passive: false });

    // Spacebar or middle-button scroll panning
    areaEl.addEventListener('mousedown', (e) => {
      if (e.button === 1 || (e.button === 0 && spaceDown)) {
        isPanning = true;
        panLast = { x: e.clientX, y: e.clientY };
        areaEl.style.cursor = 'grabbing';
        e.preventDefault();
      }
    });
    window.addEventListener('mousemove', onWindowMouseMove);
    window.addEventListener('mouseup', onWindowMouseUp);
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
          callbacks.onSelect(found);
        }
      }
      callbacks.onContextMenu(e.clientX, e.clientY, selectedId);
    });

    fitToView();
  }

  function onWindowMouseMove(e) {
    if (!isPanning || !areaEl) return;
    areaEl.scrollLeft -= e.clientX - panLast.x;
    areaEl.scrollTop -= e.clientY - panLast.y;
    panLast = { x: e.clientX, y: e.clientY };
  }

  function onWindowMouseUp() {
    if (!isPanning) return;
    isPanning = false;
    if (areaEl) areaEl.style.cursor = '';
  }

  function onWindowKeyDown(e) {
    if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
      spaceDown = true;
    }
  }

  function onWindowKeyUp(e) {
    if (e.code === 'Space') spaceDown = false;
  }

  function clearObjects() {
    if (!canvas) return;
    withSuppressedSelection(() => {
      canvas.discardActiveObject();
      objects.forEach((o) => canvas.remove(o.fabricObj));
    });
    objects = [];
    selectedId = null;
    clearSnapLines();
  }

  function loadSlide(slide, colors) {
    if (colors) themeColors = colors;
    if (!canvas) return;
    canvas.setBackgroundColor(themeColors.bg || '#070d1a', () => {});
    clearObjects();

    const list = Array.isArray(slide?.modules) ? slide.modules : [];
    const layout = autoLayoutSlideModules(list);

    withSuppressedSelection(() => {
      list.forEach((m, i) => {
        if (!m || typeof m.type !== 'string' || !MODULE_SIZES[m.type]) return;
        const cfg = {};
        for (const k of Object.keys(m)) {
          if (k !== 'type' && k !== '_editor') cfg[k] = deepClone(m[k]);
        }
        const box = layout[i];
        const group = createModuleVisual(fabricLib, m.type, cfg, box.w, box.h, themeColors, { left: box.x, top: box.y });
        canvas.add(group);
        objects.push({ id: genId(), kind: m.type, cfg, fabricObj: group });
      });
    });

    drawGrid();
    canvas.renderAll();
    callbacks.onSelect(null);
  }

  function restoreSnapshots(snapshots, prevSelectedId = null) {
    if (!canvas) return;
    clearObjects();
    withSuppressedSelection(() => {
      (Array.isArray(snapshots) ? snapshots : []).forEach((s) => {
        if (!s || !MODULE_SIZES[s.kind]) return;
        const ed = s._editor || { x: 40, y: 40, w: MODULE_SIZES[s.kind].w, h: MODULE_SIZES[s.kind].h };
        const cfg = deepClone(s.cfg || getDefaultConfig(s.kind));
        const group = createModuleVisual(fabricLib, s.kind, cfg, ed.w, ed.h, themeColors, { left: ed.x, top: ed.y });
        canvas.add(group);
        const id = s.id || genId();
        objects.push({ id, kind: s.kind, cfg, fabricObj: group });
      });
    });
    drawGrid();
    if (prevSelectedId) selectModuleById(prevSelectedId);
    else callbacks.onSelect(null);
    canvas.renderAll();
  }

  function addModuleObject(kind, cfg, editorBounds, customId = null) {
    if (!canvas || !MODULE_SIZES[kind]) return null;
    const defSize = MODULE_SIZES[kind];
    const x = Math.round(editorBounds?.x ?? (80 + (objects.length % 5) * 20));
    const y = Math.round(editorBounds?.y ?? (60 + (objects.length % 5) * 20));
    const w = Math.max(40, Math.round(editorBounds?.w ?? defSize.w));
    const h = Math.max(28, Math.round(editorBounds?.h ?? defSize.h));
    const cleanCfg = deepClone(cfg || getDefaultConfig(kind));

    const id = customId || genId();
    const item = withSuppressedSelection(() => {
      const group = createModuleVisual(fabricLib, kind, cleanCfg, w, h, themeColors, { left: x, top: y });
      canvas.add(group);
      const entry = { id, kind, cfg: cleanCfg, fabricObj: group };
      objects.push(entry);
      selectedId = id;
      canvas.setActiveObject(group);
      return entry;
    });
    canvas.renderAll();
    callbacks.onSelect(item);
    return item;
  }

  function updateModuleVisual(id, newPosOrSize = null) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return null;
    const curDims = calcScaledDimensions(item.fabricObj);
    const left = Math.round(newPosOrSize?.x ?? item.fabricObj.left);
    const top = Math.round(newPosOrSize?.y ?? item.fabricObj.top);
    const w = Math.max(40, Math.round(newPosOrSize?.w ?? curDims.w));
    const h = Math.max(28, Math.round(newPosOrSize?.h ?? curDims.h));

    withSuppressedSelection(() => {
      const stackIdx = canvas.getObjects().indexOf(item.fabricObj);
      const wasSelected = selectedId === id;
      const prevObj = item.fabricObj;
      const rebuilt = createModuleVisual(fabricLib, item.kind, item.cfg, w, h, themeColors, { left, top });
      item.fabricObj = rebuilt;
      canvas.remove(prevObj);
      canvas.add(rebuilt);
      if (stackIdx >= gridLines.length) canvas.moveTo(rebuilt, stackIdx);
      if (wasSelected) canvas.setActiveObject(rebuilt);
    });
    canvas.renderAll();
    return item;
  }

  function removeModuleObject(id) {
    const idx = objects.findIndex((o) => o.id === id);
    if (idx === -1) return false;
    const wasSelected = selectedId === id;
    withSuppressedSelection(() => {
      if (wasSelected) canvas.discardActiveObject();
      canvas.remove(objects[idx].fabricObj);
      objects.splice(idx, 1);
      if (wasSelected) selectedId = null;
    });
    if (wasSelected) callbacks.onSelect(null);
    canvas.renderAll();
    return true;
  }

  function selectModuleById(id) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) {
      selectedId = null;
      withSuppressedSelection(() => {
        if (canvas) canvas.discardActiveObject();
      });
      callbacks.onSelect(null);
      return null;
    }
    selectedId = id;
    withSuppressedSelection(() => {
      canvas.setActiveObject(item.fabricObj);
    });
    canvas.renderAll();
    callbacks.onSelect(item);
    return item;
  }

  function bringToFront(id) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return;
    canvas.bringToFront(item.fabricObj);
    // Keep objects array synced with z-order
    objects = objects.filter((o) => o.id !== id).concat([item]);
    canvas.renderAll();
  }

  function sendToBack(id) {
    const item = objects.find((o) => o.id === id);
    if (!item || !canvas) return;
    canvas.moveTo(item.fabricObj, gridLines.length);
    objects = [item].concat(objects.filter((o) => o.id !== id));
    canvas.renderAll();
  }

  function exportSlideModules(includeEditorCoords = true) {
    return objects.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      const out = { type: o.kind, ...deepClone(o.cfg) };
      if (includeEditorCoords) {
        out._editor = {
          x: Math.round(o.fabricObj.left),
          y: Math.round(o.fabricObj.top),
          w: Math.max(40, dims.w),
          h: Math.max(28, dims.h)
        };
      }
      return out;
    });
  }

  function exportSnapshots() {
    return objects.map((o) => {
      const dims = calcScaledDimensions(o.fabricObj);
      return {
        id: o.id,
        kind: o.kind,
        cfg: deepClone(o.cfg),
        _editor: {
          x: Math.round(o.fabricObj.left),
          y: Math.round(o.fabricObj.top),
          w: Math.max(40, dims.w),
          h: Math.max(28, dims.h)
        }
      };
    });
  }

  function updateThemeColors(colors) {
    themeColors = colors;
    if (!canvas) return;
    canvas.setBackgroundColor(themeColors.bg || '#070d1a', () => {});
    const prevSel = selectedId;
    const snaps = exportSnapshots();
    clearObjects();
    withSuppressedSelection(() => {
      snaps.forEach((s) => {
        if (!s || !MODULE_SIZES[s.kind]) return;
        const ed = s._editor || { x: 40, y: 40, w: MODULE_SIZES[s.kind].w, h: MODULE_SIZES[s.kind].h };
        const cfg = deepClone(s.cfg || getDefaultConfig(s.kind));
        const group = createModuleVisual(fabricLib, s.kind, cfg, ed.w, ed.h, themeColors, { left: ed.x, top: ed.y });
        canvas.add(group);
        const id = s.id || genId();
        objects.push({ id, kind: s.kind, cfg, fabricObj: group });
        if (prevSel && id === prevSel) {
          selectedId = id;
          canvas.setActiveObject(group);
        }
      });
    });
    drawGrid();
    canvas.renderAll();
  }

  function exportPngDataUrl(multiplier = 2) {
    if (!canvas) return null;
    const prevZoom = zoom;
    const prevActive = canvas.getActiveObject();
    let url = null;
    withSuppressedSelection(() => {
      canvas.discardActiveObject();
      gridLines.forEach((l) => l.set('visible', false));
      clearSnapLines();
      canvas.setDimensions({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
      canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
      canvas.renderAll();
      url = canvas.toDataURL({ format: 'png', multiplier });
      gridLines.forEach((l) => l.set('visible', true));
      if (prevActive) canvas.setActiveObject(prevActive);
      zoom = prevZoom;
      applyZoom();
    });
    return url;
  }

  function dispose() {
    window.removeEventListener('mousemove', onWindowMouseMove);
    window.removeEventListener('mouseup', onWindowMouseUp);
    window.removeEventListener('keydown', onWindowKeyDown);
    window.removeEventListener('keyup', onWindowKeyUp);
    if (canvas) {
      canvas.dispose();
      canvas = null;
    }
    objects = [];
    gridLines = [];
    snapLines = [];
  }

  return {
    mount,
    loadSlide,
    restoreSnapshots,
    addModuleObject,
    updateModuleVisual,
    removeModuleObject,
    selectModuleById,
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
    setGridEnabled: (v) => { gridEnabled = !!v; if (gridEnabled) drawGrid(); else clearGrid(); canvas && canvas.renderAll(); },
    isGridEnabled: () => gridEnabled,
    setSnapEnabled: (v) => { snapEnabled = !!v; },
    isSnapEnabled: () => snapEnabled,
    getObjects: () => objects,
    getSelectedModule: () => objects.find((o) => o.id === selectedId) || null,
    getSelectedId: () => selectedId,
    getCanvas: () => canvas,
    dispose
  };
}
