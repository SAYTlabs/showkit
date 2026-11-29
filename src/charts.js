/**
 * @file charts.js: Chart-Registry + eingebaute Inline-SVG-Diagramme.
 *
 * chart(kind, cfg) erzeugt ein Inline-SVG aus einem reinen
 * Konfigurationsobjekt; eigene Chart-Typen per registerChart(kind, factory)
 * ohne Framework-Eingriff.
 */

import { S, nf } from './dom.js';
import { compileMathExpr, sampleMathFunction, computeLinearRegression, computeSmoothSplinePath, computeNiceTicks, formatAxisTick } from './math-expr.js';

let xyClipSeq = 0;

/** @type {Map<string, (cfg: any) => SVGElement>} */
const REGISTRY = new Map();

/**
 * Registriert einen Chart-Typ (Factory(cfg) -> SVGElement).
 * @param {string} kind
 * @param {(cfg: any) => SVGElement} factory
 */
export function registerChart(kind, factory) {
  REGISTRY.set(kind, factory);
}

export const CHART_LINE_STYLES = [
  { id: 'solid', name: 'Durchgezogen', short: '───', dash: '' },
  { id: 'dashed', name: 'Gestrichelt', short: '- - -', dash: '10 6' },
  { id: 'shortDash', name: 'Kurz gestrichelt', short: '-- --', dash: '5 4' },
  { id: 'dotted', name: 'Gepunktet', short: '· · ·', dash: '0.5 7.5' },
  { id: 'dashDot', name: 'Strich-Punkt', short: '-·-·', dash: '12 5 2 5' },
  { id: 'longDash', name: 'Lang gestrichelt', short: '── ──', dash: '18 7' }
];

const CHART_LINE_STYLE_MAP = new Map(CHART_LINE_STYLES.map((s) => [s.id, s]));

/**
 * Loest den effektiven Linienstil einer Serie/Chart-Config auf (rueckwaertskompatibel zu `dashed: true`).
 * @param {Record<string, any>|null|undefined} obj
 * @returns {string}
 */
export function resolveLineStyle(obj) {
  if (obj && typeof obj.lineStyle === 'string' && CHART_LINE_STYLE_MAP.has(obj.lineStyle)) {
    return obj.lineStyle;
  }
  if (obj && obj.dashed) return 'dashed';
  return 'solid';
}

/**
 * Liefert das SVG `stroke-dasharray` fuer eine Serie/Chart-Config (oder '' fuer durchgezogen).
 * @param {Record<string, any>|null|undefined} obj
 * @returns {string}
 */
export function resolveLineDasharray(obj) {
  const styleId = resolveLineStyle(obj);
  return CHART_LINE_STYLE_MAP.get(styleId)?.dash || '';
}

function lineStrokeAttrs(obj, defaultWidth = 3.2) {
  const w = Number(obj?.w ?? obj?.strokeWidth);
  const strokeWidth = Number.isFinite(w) && w > 0 ? Math.max(1, Math.min(12, w)) : defaultWidth;
  const dash = resolveLineDasharray(obj);
  return {
    'stroke-width': strokeWidth,
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
    ...(dash ? { 'stroke-dasharray': dash } : {})
  };
}

/** @returns {string[]} alle registrierten Chart-Typen (fuer den Editor) */
export function chartKinds() {
  return Array.from(REGISTRY.keys());
}

/**
 * Erzeugt ein Diagramm. Wirft bei unbekanntem Typ laut.
 * @param {string} kind
 * @param {any} cfg
 * @returns {SVGElement}
 */
export function chart(kind, cfg) {
  const f = REGISTRY.get(kind);
  if (!f) throw new Error('Unbekannter Chart-Typ: ' + kind + ' (registriert mit registerChart)');
  return f(cfg);
}

/* ------------------------------------------------- eingebaute Diagramme */

const CW = 1240;                              // viewBox-Breite
const GRID = 'var(--line, #22304d)';          // Gridlinien
const AXTXT = 'var(--mut, #93a4bf)';          // Achsentexte
const VLAB = 'var(--txt, #e6edf7)';           // Werte-Labels
const BGCOL = 'var(--bg, #070d1a)';           // Theme-Hintergrund fuer Kontrast-Halos/Pills
const PLOT = { x0: 84, x1: 1156, y0: 36, y1: 394 };
const CHART_PALETTE = [
  'var(--chart1, var(--blue, #38bdf8))',
  'var(--chart2, var(--purple, #818cf8))',
  'var(--chart3, var(--green, #34d399))',
  'var(--chart4, var(--amber, #fbbf24))',
  'var(--chart5, var(--red, #f472b6))',
  'var(--chart6, var(--slate, #94a3b8))'
];

function resolveFmt(cfg, dec, unit) {
  if (cfg && typeof cfg.fmt === 'function') return cfg.fmt;
  if (cfg && cfg.fmt === 'k') {
    return (v) => (v == null || !isFinite(v)) ? '\u2013'
      : Math.round(v / 1000).toLocaleString('de-DE') + 'k';
  }
  const u = unit ? ' ' + unit : '';
  return (v) => nf(v, dec) + u;
}

/**
 * Neues Basis-SVG mit viewBox 1240 x h und Klasse chart.
 * @param {number} h Hoehe 440..480
 */
function chartBase(h) {
  const svg = S('svg', { class: 'chart', viewBox: '0 0 ' + CW + ' ' + h, preserveAspectRatio: 'xMidYMid meet' });
  return svg;
}

/** Gridlinien in 1/4-Abstand inklusive linker Achsenbeschriftung. */
function chartGrid(svg, myMax, y0, y1, x0, x1, dec) {
  const autoDec = dec != null ? dec : (myMax > 0 && myMax < 1 ? 2 : (myMax > 0 && myMax < 5 ? 1 : 0));
  for (let j = 0; j <= 4; j++) {
    const y = y0 + ((y1 - y0) * j) / 4;
    svg.appendChild(S('line', { x1: x0, y1: y, x2: x1, y2: y, stroke: GRID, 'stroke-width': 1 }));
    const val = myMax * (1 - j / 4);
    const t = S('text', {
      x: x0 - 12, y: y + 6, 'text-anchor': 'end', fill: AXTXT,
      'font-size': 16, 'font-weight': 600, 'font-variant-numeric': 'tabular-nums'
    });
    t.textContent = formatAxisTick(val, autoDec);
    svg.appendChild(t);
  }
}

/** Rechter Achsentext (zweiter Massstab, z. B. fuer Linien). */
function chartGridRight(svg, myMax, y0, y1, xRight, dec, unit = '') {
  const u = unit ? ' ' + unit : '';
  for (let j = 0; j <= 4; j++) {
    const y = y0 + ((y1 - y0) * j) / 4;
    const t = S('text', {
      x: xRight, y: y + 6, 'text-anchor': 'start', fill: AXTXT,
      'font-size': 16, 'font-weight': 600, 'font-variant-numeric': 'tabular-nums'
    });
    t.textContent = nf(myMax * (1 - j / 4), dec) + (j === 0 && u ? u : '');
    svg.appendChild(t);
  }
}

/**
 * Einheitliche Achsen-Skala (Nice-Ticks, yMin/yMax/yStep, gezoomte & negative Bereiche).
 */
function resolveAxisScale(vals, minOverride, maxOverride, opts = {}) {
  const clean = (Array.isArray(vals) ? vals : []).map(Number).filter((v) => isFinite(v));
  const hasMin = minOverride != null && minOverride !== '' && isFinite(Number(minOverride));
  const hasMax = maxOverride != null && maxOverride !== '' && isFinite(Number(maxOverride));
  let lo = hasMin ? Number(minOverride) : (clean.length ? Math.min(0, ...clean) : 0);
  let hi = hasMax ? Number(maxOverride) : (clean.length ? Math.max(...clean) : 10);
  if (hi <= lo) hi = lo + (Math.abs(lo) * 0.2 || 1);
  if (!hasMax && clean.length) {
    const pad = (hi - lo) * 0.14 || 1;
    hi += pad;
    if (!hasMin && lo < 0) lo -= pad * 0.6;
  }
  const stepNum = opts.step != null && opts.step !== '' ? Number(opts.step) : NaN;
  if (isFinite(stepNum) && stepNum > 0) {
    const start = hasMin ? lo : Math.floor(lo / stepNum) * stepNum;
    const end = hasMax ? hi : Math.ceil(hi / stepNum) * stepNum;
    const ticks = [];
    for (let v = start; v <= end + stepNum * 1e-6 && ticks.length < 24; v += stepNum) {
      ticks.push(Math.round(v * 1e9) / 1e9);
    }
    if (ticks.length < 2) ticks.push(start, end);
    const dec = stepNum < 0.1 ? 2 : (stepNum < 1 ? 1 : 0);
    return {
      min: start,
      max: ticks[ticks.length - 1] > start ? ticks[ticks.length - 1] : end,
      ticksInfo: { min: start, max: end, step: stepNum, ticks, decimals: dec }
    };
  }
  const count = Math.max(2, Math.min(12, Math.round(Number(opts.tickCount) || 5)));
  const ticksInfo = computeNiceTicks(lo, hi, count, { lockMin: hasMin, lockMax: hasMax || !clean.length });
  return { min: ticksInfo.min, max: ticksInfo.max, ticksInfo };
}

function renderAxisTitles(svg, cfg, box) {
  const { x0, x1, y0, y1 } = box;
  if (cfg.xLabel) {
    chartTxt(svg, (x0 + x1) / 2, y1 + 52, String(cfg.xLabel), 'middle', AXTXT, 14, 600);
  }
  if (cfg.yLabel) {
    const midY = (y0 + y1) / 2;
    const t = chartTxt(svg, 18, midY, String(cfg.yLabel), 'middle', AXTXT, 14, 600);
    t.setAttribute('transform', 'rotate(-90 18 ' + midY + ')');
  }
  if (cfg.y2Label) {
    const midY = (y0 + y1) / 2;
    const t = chartTxt(svg, CW - 18, midY, String(cfg.y2Label), 'middle', AXTXT, 14, 600);
    t.setAttribute('transform', 'rotate(90 ' + (CW - 18) + ' ' + midY + ')');
  }
}

/**
 * Gemeinsamer kartesischer Rahmen (Grid, linke/rechte Y-Achse, X-Labels, Achsentitel).
 */
function renderCartesianFrame(svg, cfg, opts = {}) {
  const x0 = opts.x0 ?? PLOT.x0;
  const x1 = opts.x1 ?? PLOT.x1;
  const y0 = opts.y0 ?? PLOT.y0;
  const y1 = opts.y1 ?? PLOT.y1;
  const labels = opts.labels || [];
  const n = Math.max(labels.length, 1);

  const leftScale = opts.leftScale || resolveAxisScale(
    opts.leftVals || [],
    cfg.yMin ?? cfg.minLeft ?? cfg.min,
    cfg.yMax ?? cfg.maxLeft ?? cfg.max,
    { step: cfg.yStep, tickCount: cfg.yTicks }
  );
  const hasRight = Boolean(opts.hasRight);
  const rightScale = hasRight
    ? (opts.rightScale || resolveAxisScale(
        opts.rightVals || [],
        cfg.y2Min ?? cfg.minRight,
        cfg.y2Max ?? cfg.maxRight,
        { step: cfg.y2Step, tickCount: cfg.y2Ticks || cfg.yTicks }
      ))
    : leftScale;

  const spanL = (leftScale.max - leftScale.min) || 1;
  const spanR = (rightScale.max - rightScale.min) || 1;
  const mapLeftY = (v) => y1 - (y1 - y0) * ((v - leftScale.min) / spanL);
  const mapRightY = (v) => y1 - (y1 - y0) * ((v - rightScale.min) / spanR);
  const showGrid = cfg.yGrid !== false;

  leftScale.ticksInfo.ticks.forEach((tv) => {
    const py = mapLeftY(tv);
    if (py < y0 - 2 || py > y1 + 2) return;
    const isZero = Math.abs(tv) < spanL * 1e-6 && leftScale.min < 0 && leftScale.max > 0;
    if (showGrid || isZero) {
      svg.appendChild(S('line', {
        x1: x0, y1: py, x2: x1, y2: py,
        stroke: isZero ? AXTXT : GRID,
        'stroke-width': isZero ? 1.5 : 1,
        opacity: isZero ? 0.75 : 1
      }));
    }
    chartTxt(svg, x0 - 12, py + 6, formatAxisTick(tv, leftScale.ticksInfo.decimals), 'end', isZero ? VLAB : AXTXT, 16, 600);
  });

  if (hasRight) {
    const unitR = opts.unitRight || cfg.unitRight || cfg.unitLine || '';
    rightScale.ticksInfo.ticks.forEach((tv, ri) => {
      const py = mapRightY(tv);
      if (py < y0 - 2 || py > y1 + 2) return;
      const u = unitR && ri === rightScale.ticksInfo.ticks.length - 1 ? ' ' + unitR : '';
      chartTxt(svg, x1 + 14, py + 6, formatAxisTick(tv, rightScale.ticksInfo.decimals) + u, 'start', AXTXT, 16, 600);
    });
  }

  svg.appendChild(S('line', { x1: x0, y1, x2: x1, y2: y1, stroke: AXTXT, 'stroke-width': 1.5 }));
  const slot = (x1 - x0) / n;
  if (opts.drawLabels !== false) {
    labels.forEach((lb, i) => {
      chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
    });
  }
  renderAxisTitles(svg, cfg, { x0, x1, y0, y1 });
  return { x0, x1, y0, y1, n, slot, left: leftScale, right: rightScale, mapLeftY, mapRightY };
}

function chartTxt(svg, x, y, str, anchor, fill, fs, weight) {
  const attrs = {
    x, y,
    'text-anchor': anchor || 'start',
    fill: fill || AXTXT,
    'font-size': fs || 16
  };
  if (weight) attrs['font-weight'] = weight;
  const t = S('text', attrs);
  t.textContent = str == null ? '' : str;
  svg.appendChild(t);
  return t;
}

function chartVlab(svg, x, y, str, i, opts = {}) {
  const txt = str == null ? '' : String(str);
  const fs = opts.fontSize || 17;
  const minY = opts.minY != null ? opts.minY : 24;
  const maxY = opts.maxY != null ? opts.maxY : 444;
  const safeY = Math.max(minY, Math.min(maxY, y));
  const safeX = Math.max(36, Math.min(CW - 36, x));

  let textX = safeX;
  if (opts.pill && txt) {
    const padX = Math.round(fs * 0.52);
    const w = Math.max(38, Math.round(txt.length * fs * 0.62 + padX * 2));
    const h = Math.round(fs + 10);
    const rx = Math.max(6, Math.min(CW - w - 6, Math.round(safeX - w / 2)));
    const ry = Math.round(safeY - fs * 0.86 - 4);
    textX = rx + w / 2;
    const rectAttrs = {
      class: 'vlab vlab-bg',
      x: rx,
      y: ry,
      width: w,
      height: h,
      rx: 6,
      fill: BGCOL,
      'fill-opacity': 0.92,
      stroke: opts.pillColor || GRID,
      'stroke-width': 1.5,
      style: '--i:' + i
    };
    if (opts.labelKey) rectAttrs['data-label-key'] = opts.labelKey;
    svg.appendChild(S('rect', rectAttrs));
  }

  const textAttrs = {
    x: textX,
    y: safeY,
    'text-anchor': 'middle',
    class: 'vlab',
    fill: opts.color || VLAB,
    'font-size': fs,
    'font-weight': 700,
    'font-variant-numeric': 'tabular-nums',
    style: '--i:' + i
  };
  if (opts.labelKey) textAttrs['data-label-key'] = opts.labelKey;
  if (!opts.pill) {
    textAttrs.stroke = BGCOL;
    textAttrs['stroke-width'] = Math.max(3, Math.round(fs * 0.28));
    textAttrs['stroke-linejoin'] = 'round';
    textAttrs['paint-order'] = 'stroke';
  }
  const t = S('text', textAttrs);
  t.textContent = txt;
  svg.appendChild(t);
  return t;
}

/**
 * Kollisionsfreie vertikale Verteilung von Werte-Pills innerhalb einer X-Spalte.
 */
function layoutColumnValueLabels(svg, entries, y0, y1, gap = 4, opts = {}) {
  if (!entries || !entries.length) return;
  const hiddenMap = opts.hiddenLabels && typeof opts.hiddenLabels === 'object' ? opts.hiddenLabels : null;
  const visible = hiddenMap ? entries.filter((e) => !hiddenMap[e.key]) : entries;
  if (!visible.length) return;
  const sorted = [...visible].sort((a, b) => a.dotY - b.dotY);
  const count = sorted.length;
  const minY = y0 + 22;
  const maxY = y1 - 12;

  const baseFs = Number(opts.labelFontSize) > 0 ? Math.max(9, Math.min(28, Number(opts.labelFontSize))) : 0;
  let anyAuto = false;
  sorted.forEach((e, idx) => {
    const fs = baseFs || e.fontSize || 15;
    e._fs = fs;
    const h = Math.round(fs + 10);
    const pos = (opts.labelPositions && opts.labelPositions[e.key]) || e.labelPos || opts.labelPos || 'auto';
    let lx = e.x;
    let ly;
    if (pos === 'above') {
      ly = e.dotY - 18;
    } else if (pos === 'below') {
      ly = e.dotY + 26;
    } else if (pos === 'left') {
      lx = e.x - Math.max(32, Math.round(e.text.length * fs * 0.35 + 22));
      ly = e.dotY + 5;
    } else if (pos === 'right') {
      lx = e.x + Math.max(32, Math.round(e.text.length * fs * 0.35 + 22));
      ly = e.dotY + 5;
    } else if (pos === 'center') {
      ly = e.dotY + 5;
    } else {
      anyAuto = true;
      if (count === 1) {
        ly = e.dotY < y0 + 36 ? e.dotY + 26 : e.dotY - 18;
      } else if (idx === 0) {
        ly = e.dotY - 18;
      } else if (idx === count - 1) {
        ly = e.dotY + 26;
      } else {
        ly = e.dotY - 14;
      }
    }
    e._h = h;
    e._lx = lx;
    e._ly = Math.max(minY, Math.min(maxY, ly));
  });

  if (anyAuto) {
    // Pass 1: top -> bottom separation
    for (let j = 1; j < sorted.length; j++) {
      const prev = sorted[j - 1];
      const cur = sorted[j];
      const prevFs = prev.fontSize || 15;
      const curFs = cur.fontSize || 15;
      const prevBot = Math.round(prev._ly - prevFs * 0.86 - 4) + prev._h;
      const curTop = Math.round(cur._ly - curFs * 0.86 - 4);
      if (curTop < prevBot + gap) {
        cur._ly = Math.min(maxY, prevBot + gap + Math.round(curFs * 0.86 + 4));
      }
    }
    // Pass 2: bottom -> top separation (prevents bottom-clamped pileups)
    for (let j = sorted.length - 2; j >= 0; j--) {
      const cur = sorted[j];
      const next = sorted[j + 1];
      const curFs = cur.fontSize || 15;
      const nextFs = next.fontSize || 15;
      const nextTop = Math.round(next._ly - nextFs * 0.86 - 4);
      const curBot = Math.round(cur._ly - curFs * 0.86 - 4) + cur._h;
      if (curBot + gap > nextTop) {
        cur._ly = Math.max(minY, nextTop - gap - cur._h + Math.round(curFs * 0.86 + 4));
      }
    }
  }

  sorted.forEach((e) => {
    const dx = Number(e.offset?.dx) || 0;
    const dy = Number(e.offset?.dy) || 0;
    const fx = e._lx + dx;
    const fy = e._ly + dy;
    if (Math.hypot(fx - e.x, (fy - 6) - e.dotY) > 26) {
      svg.appendChild(S('line', {
        x1: e.x.toFixed(1),
        y1: e.dotY.toFixed(1),
        x2: fx.toFixed(1),
        y2: (fy - 6).toFixed(1),
        stroke: e.color || GRID,
        'stroke-width': 1,
        'stroke-dasharray': '2 2',
        opacity: 0.5,
        'pointer-events': 'none'
      }));
    }
    chartVlab(svg, fx, fy, e.text, e.i, {
      pill: opts.pill !== false,
      pillColor: e.color,
      fontSize: e._fs || e.fontSize,
      minY: y0 + 18,
      maxY: y1 - 8,
      labelKey: e.key
    });
  });
}

/**
 * Zeichnet 2x2-Positionierungs-Quadranten (Fadenkreuz + 4 optionale Ecken-Labels)
 * fuer bubble & xyPlot.
 */
function renderQuadrants(svg, quadrants, { x0, x1, y0, y1, mapX, mapY }) {
  if (!quadrants) return;
  const q = typeof quadrants === 'object' ? quadrants : {};
  const mxRaw = (q.xMid != null && isFinite(Number(q.xMid)) && typeof mapX === 'function')
    ? mapX(Number(q.xMid))
    : (x0 + x1) / 2;
  const myRaw = (q.yMid != null && isFinite(Number(q.yMid)) && typeof mapY === 'function')
    ? mapY(Number(q.yMid))
    : (y0 + y1) / 2;
  const mx = Math.max(x0 + 20, Math.min(x1 - 20, mxRaw));
  const my = Math.max(y0 + 20, Math.min(y1 - 20, myRaw));
  const stroke = q.color || AXTXT;

  svg.appendChild(S('line', {
    class: 'chart-quadrant-line',
    x1: mx.toFixed(1), y1: y0, x2: mx.toFixed(1), y2: y1,
    stroke, 'stroke-width': 1.5, 'stroke-dasharray': '6 5', opacity: 0.72,
    'pointer-events': 'none'
  }));
  svg.appendChild(S('line', {
    class: 'chart-quadrant-line',
    x1: x0, y1: my.toFixed(1), x2: x1, y2: my.toFixed(1),
    stroke, 'stroke-width': 1.5, 'stroke-dasharray': '6 5', opacity: 0.72,
    'pointer-events': 'none'
  }));

  const drawCorner = (x, y, text, anchor) => {
    if (!text) return;
    const t = S('text', {
      class: 'chart-quadrant-label',
      x: x.toFixed(1),
      y: y.toFixed(1),
      'text-anchor': anchor,
      fill: AXTXT,
      'font-size': 13,
      'font-weight': 700,
      opacity: 0.85,
      'pointer-events': 'none'
    });
    t.textContent = String(text);
    svg.appendChild(t);
  };
  drawCorner(x0 + 12, y0 + 20, q.tl, 'start');
  drawCorner(x1 - 12, y0 + 20, q.tr, 'end');
  drawCorner(x0 + 12, y1 - 12, q.bl, 'start');
  drawCorner(x1 - 12, y1 - 12, q.br, 'end');
}

/**
 * Zeichnet vertikale Entscheidungs-Pins (axis: 'x', at: 'P3' | 2) und horizontale
 * Benchmark-/Ziel-Linien (axis: 'y', value: 120) auf kategorialen Perioden-Charts.
 */
function renderCategoryAnnotations(svg, annotations, { labels, x0, x1, y0, y1, mapSlotX, mapY, mapRightY }) {
  if (!Array.isArray(annotations) || !annotations.length) return;
  const lbls = Array.isArray(labels) ? labels : [];
  let xPinCount = 0;

  annotations.forEach((ann) => {
    if (!ann || typeof ann !== 'object') return;
    const color = ann.color || '#fbbf24';
    const axis = ann.axis === 'x' ? 'x'
      : (ann.axis === 'y' ? 'y' : (ann.at != null ? 'x' : 'y'));

    if (axis === 'x') {
      const rawAt = ann.at != null ? ann.at : ann.value;
      if (rawAt == null || rawAt === '') return;
      let idx = -1;
      if (typeof rawAt === 'number' && isFinite(rawAt)) {
        idx = Math.round(rawAt);
      } else {
        const s = String(rawAt).trim();
        idx = lbls.findIndex((l) => String(l ?? '').trim().toLowerCase() === s.toLowerCase());
        if (idx < 0 && /^\d+$/.test(s)) idx = Number(s);
      }
      if (idx < 0 || idx >= Math.max(lbls.length, 1)) return;
      const px = mapSlotX(idx);
      if (px < x0 - 4 || px > x1 + 4) return;

      svg.appendChild(S('line', {
        class: 'chart-annot-x',
        x1: px.toFixed(1), y1: y0, x2: px.toFixed(1), y2: y1,
        stroke: color, 'stroke-width': 2, 'stroke-dasharray': '5 4', opacity: 0.9,
        'pointer-events': 'none'
      }));
      svg.appendChild(S('circle', {
        class: 'chart-annot-pin',
        cx: px.toFixed(1), cy: (y0 + 3).toFixed(1), r: 4,
        fill: color, stroke: BGCOL, 'stroke-width': 1.5,
        'pointer-events': 'none'
      }));

      if (ann.label) {
        const txt = String(ann.label);
        const fs = 12.5;
        const padX = 8;
        const estW = Math.max(36, Math.round(txt.length * fs * 0.58) + padX * 2);
        const pillH = 22;
        const py = y0 + 18 + (xPinCount % 2) * 25;
        const cx = Math.max(x0 + estW / 2 + 4, Math.min(x1 - estW / 2 - 4, px));
        svg.appendChild(S('rect', {
          class: 'chart-annot-pill',
          x: (cx - estW / 2).toFixed(1),
          y: (py - pillH / 2 - 3).toFixed(1),
          width: estW,
          height: pillH,
          rx: pillH / 2,
          fill: 'var(--panel, #0f182b)',
          'fill-opacity': 0.95,
          stroke: color,
          'stroke-width': 1.5,
          'pointer-events': 'none'
        }));
        const t = S('text', {
          class: 'chart-annot-label',
          x: cx.toFixed(1),
          y: (py + 1).toFixed(1),
          'text-anchor': 'middle',
          fill: color,
          'font-size': fs,
          'font-weight': 700,
          'pointer-events': 'none'
        });
        t.textContent = txt;
        svg.appendChild(t);
      }
      xPinCount++;
    } else {
      const val = Number(ann.value != null ? ann.value : ann.at);
      if (!isFinite(val)) return;
      const fnY = (ann.yAxis === 'right' && typeof mapRightY === 'function') ? mapRightY : mapY;
      if (typeof fnY !== 'function') return;
      const py = fnY(val);
      if (!isFinite(py) || py < y0 - 8 || py > y1 + 8) return;

      svg.appendChild(S('line', {
        class: 'chart-annot-y',
        x1: x0, y1: py.toFixed(1), x2: x1, y2: py.toFixed(1),
        stroke: color, 'stroke-width': 2, 'stroke-dasharray': '6 4', opacity: 0.9,
        'pointer-events': 'none'
      }));

      if (ann.label) {
        const txt = String(ann.label);
        const fs = 12.5;
        const padX = 8;
        const estW = Math.max(36, Math.round(txt.length * fs * 0.58) + padX * 2);
        const pillH = 22;
        const ly = py - 14 < y0 + 12 ? py + 15 : py - 12;
        const rx = x1 - 4;
        svg.appendChild(S('rect', {
          class: 'chart-annot-pill',
          x: (rx - estW).toFixed(1),
          y: (ly - pillH / 2 - 2).toFixed(1),
          width: estW,
          height: pillH,
          rx: pillH / 2,
          fill: 'var(--panel, #0f182b)',
          'fill-opacity': 0.95,
          stroke: color,
          'stroke-width': 1.5,
          'pointer-events': 'none'
        }));
        const t = S('text', {
          class: 'chart-annot-label',
          x: (rx - estW / 2).toFixed(1),
          y: (ly + 2).toFixed(1),
          'text-anchor': 'middle',
          fill: color,
          'font-size': fs,
          'font-weight': 700,
          'pointer-events': 'none'
        });
        t.textContent = txt;
        svg.appendChild(t);
      }
    }
  });
}

/**
 * comboBarLine: Balken (linke Achse) + Linie (rechte Achse).
 * cfg: { labels, bars:{name,values,color}, line:{name,values,color},
 *        maxBar, maxLine, unitBar, unitLine }
 */
function comboBarLine(cfg) {
  cfg = cfg || {};
  const labels = cfg.labels || [];
  const n = Math.max(labels.length, 1);
  const bars = cfg.bars || {};
  const line = cfg.line || {};
  const barColor = bars.color || CHART_PALETTE[0];
  const lineColor = line.color || CHART_PALETTE[1];
  const hasHeader = Boolean(bars.name || line.name);
  const svg = chartBase(480);
  const x0 = PLOT.x0, x1 = PLOT.x1, y0 = hasHeader ? 48 : PLOT.y0, y1 = PLOT.y1;

  if (bars.name) {
    svg.appendChild(S('rect', { x: x0, y: 12, width: 13, height: 13, rx: 3, fill: barColor }));
    chartTxt(svg, x0 + 20, 24, bars.name + (cfg.unitBar ? ' (' + cfg.unitBar + ')' : ''), 'start', VLAB, 15, 600);
  }
  if (line.name) {
    const lineLbl = line.name + (cfg.unitLine ? ' (' + cfg.unitLine + ')' : '');
    const lDash = resolveLineDasharray(line);
    chartTxt(svg, x1 - 30, 24, lineLbl, 'end', VLAB, 15, 600);
    svg.appendChild(S('line', {
      x1: x1 - 24, y1: 18, x2: x1 - 2, y2: 18,
      stroke: lineColor, 'stroke-width': 3, 'stroke-linecap': 'round',
      ...(lDash ? { 'stroke-dasharray': lDash } : {})
    }));
  }

  const barVals = (bars.values || []).map((v) => Number(v) || 0);
  const lineVals = (line.values || []).map((v) => Number(v) || 0);
  const frame = renderCartesianFrame(svg, {
    ...cfg,
    yMax: cfg.yMax ?? cfg.maxLeft ?? cfg.max ?? cfg.maxBar,
    yMin: cfg.yMin ?? cfg.minLeft ?? cfg.min,
    y2Max: cfg.y2Max ?? cfg.maxRight ?? cfg.maxLine,
    y2Min: cfg.y2Min ?? cfg.minRight
  }, {
    x0, x1, y0, y1, labels,
    leftVals: barVals,
    rightVals: lineVals,
    hasRight: true,
    unitRight: cfg.unitRight || cfg.unitLine || '',
    drawLabels: false
  });
  const baseLineY = Math.max(y0, Math.min(y1, frame.mapLeftY(Math.max(frame.left.min, Math.min(frame.left.max, 0)))));

  const slot = frame.slot;
  const bw = Math.min(slot * 0.5, 96);
  const barGeom = [];
  labels.forEach((lb, i) => {
    const rawV = bars.values && bars.values[i];
    const v = rawV || 0;
    const py = frame.mapLeftY(v);
    const yTop = Math.min(py, baseLineY);
    const h = Math.max(Math.abs(baseLineY - py), v ? 2 : 0);
    const x = x0 + slot * i + (slot - bw) / 2;
    svg.appendChild(S('rect', {
      class: 'cbar', x, y: yTop, width: bw, height: h, rx: 5,
      fill: barColor, style: '--i:' + i,
      'data-series-idx': '0', 'data-pt-idx': String(i), 'data-label': String(lb ?? ''), 'data-y': String(v)
    }));
    barGeom.push({ rawV, v, h, cx: x0 + slot * i + slot / 2, yTop });
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });

  const pts = [];
  for (let i = 0; i < n; i++) {
    const v = (line.values && line.values[i]) || 0;
    pts.push([x0 + slot * i + slot / 2, frame.mapRightY(v)]);
  }
  const lineAttrs = lineStrokeAttrs(line, 3.5);
  if (line.smooth && pts.length >= 2) {
    svg.appendChild(S('path', {
      d: computeSmoothSplinePath(pts, 0.35),
      fill: 'none', stroke: lineColor,
      'data-series-idx': '1',
      ...lineAttrs
    }));
  } else {
    svg.appendChild(S('polyline', {
      points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
      fill: 'none', stroke: lineColor,
      'data-series-idx': '1',
      ...lineAttrs
    }));
  }

  const colLabels = Array.from({ length: n }, () => []);
  const showBar = cfg.showVals === false ? false : (cfg.showBarVals !== false && (cfg.showVals === true || n <= 8));
  const showLine = cfg.showVals !== false;

  if (showBar) {
    barGeom.forEach((bg, i) => {
      if (bg.rawV == null || !isFinite(Number(bg.rawV))) return;
      const numV = Number(bg.rawV);
      const decBar = Math.abs(numV % 1) > 1e-6 ? 1 : 0;
      const barTxt = nf(numV, decBar) + (cfg.unitBar && n <= 5 ? ' ' + cfg.unitBar : '');
      colLabels[i].push({
        x: bg.cx,
        dotY: bg.yTop + 5,
        text: barTxt,
        color: barColor,
        fontSize: n >= 6 ? 14 : 16,
        i,
        key: `0:${i}`,
        offset: cfg.labelOffsets?.[`0:${i}`]
      });
    });
  }

  pts.forEach((p, i) => {
    const v = (line.values && line.values[i]) || 0;
    const decLine = Math.abs(Number(v) % 1) > 1e-6 ? 1 : 0;
    svg.appendChild(S('circle', {
      class: 'xy-pt', cx: p[0], cy: p[1], r: 6, fill: lineColor,
      stroke: BGCOL, 'stroke-width': 2.5,
      'data-series-idx': '1', 'data-pt-idx': String(i), 'data-label': String(labels[i] ?? ''), 'data-y': String(v)
    }));
    if (showLine) {
      colLabels[i].push({
        x: p[0],
        dotY: p[1],
        text: nf(v, decLine) + (cfg.unitLine ? ' ' + cfg.unitLine : ''),
        color: lineColor,
        fontSize: n >= 7 ? 15 : 17,
        i,
        key: `1:${i}`,
        offset: cfg.labelOffsets?.[`1:${i}`]
      });
    }
  });
  colLabels.forEach((entries) => layoutColumnValueLabels(svg, entries, y0, y1, 4, {
    labelPos: cfg.labelPos,
    labelPositions: cfg.labelPositions,
    hiddenLabels: cfg.hiddenLabels,
    labelFontSize: cfg.labelFontSize
  }));
  renderCategoryAnnotations(svg, cfg.annotations, {
    labels,
    x0, x1, y0, y1,
    mapSlotX: (i) => x0 + slot * i + slot / 2,
    mapY: frame.mapLeftY,
    mapRightY: frame.mapRightY
  });
  svg.__plotMeta = { kind: 'comboBarLine', x0, x1, y0, y1, yMin: frame.left.min, yMax: frame.left.max, yRightMin: frame.right.min, yRightMax: frame.right.max, hasRight: true, n };
  return svg;
}

/**
 * lineMulti: mehrere Linien ueber einer gemeinsamen Achse.
 * cfg: { labels, series:[{name,values,color,showVals,w}], min, max, suffix }
 */
function lineMulti(cfg) {
  cfg = cfg || {};
  const labels = cfg.labels || [];
  const series = cfg.series || [];
  const n = Math.max(labels.length, 1);
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;
  const allVals = [];
  series.forEach((s) => {
    if (!s || s.hidden) return;
    (s.values || []).forEach((v) => {
      const num = Number(v);
      if (isFinite(num)) allVals.push(num);
    });
  });
  const frame = renderCartesianFrame(svg, {
    ...cfg,
    yMin: cfg.yMin ?? cfg.min,
    yMax: cfg.yMax ?? cfg.max
  }, {
    x0, x1, y0, y1, labels, leftVals: allVals
  });
  const myMin = frame.left.min;
  const myMaxV = frame.left.max;
  const span = (myMaxV - myMin) || 1;
  const slot = frame.slot;

  const seriesPts = [];
  series.forEach((s, k) => {
    s = s || {};
    if (s.hidden) {
      seriesPts.push([]);
      return;
    }
    const pts = [];
    for (let i = 0; i < n; i++) {
      const v = (s.values && s.values[i]) || 0;
      const y = y1 - (y1 - y0) * ((v - myMin) / span);
      pts.push([x0 + slot * i + slot / 2, Math.max(y0 - 8, Math.min(y1 + 4, y))]);
    }
    seriesPts.push(pts);
  });

  const m = Math.max(series.length, 1);
  const colLabels = Array.from({ length: n }, () => []);
  const offsets = cfg.labelOffsets && typeof cfg.labelOffsets === 'object' ? cfg.labelOffsets : {};
  series.forEach((s, k) => {
    s = s || {};
    if (s.hidden) return;
    const color = s.color || 'var(--blue, #38bdf8)';
    const pts = seriesPts[k] || [];
    const sAttrs = lineStrokeAttrs(s, 3);
    if (s.smooth && pts.length >= 2) {
      svg.appendChild(S('path', {
        d: computeSmoothSplinePath(pts, 0.35),
        fill: 'none', stroke: color,
        'data-series-idx': String(k),
        ...sAttrs
      }));
    } else {
      svg.appendChild(S('polyline', {
        points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
        fill: 'none', stroke: color,
        'data-series-idx': String(k),
        ...sAttrs
      }));
    }
    const wantVals = cfg.showVals === false ? false : (cfg.showVals === true ? true : Boolean(s.showVals));
    pts.forEach((p, i) => {
      const v = (s.values && s.values[i]) || 0;
      svg.appendChild(S('circle', {
        class: 'xy-pt',
        cx: p[0], cy: p[1], r: 5.5, fill: color,
        stroke: BGCOL, 'stroke-width': 2,
        'data-series-idx': k, 'data-pt-idx': i,
        'data-label': String(labels[i] ?? ''), 'data-y': String(v)
      }));
      if (wantVals) {
        const valDec = Math.abs(v % 1) > 1e-6 ? Math.max(1, frame.left.ticksInfo.decimals) : 0;
        const key = `${k}:${i}`;
        colLabels[i].push({
          x: p[0],
          dotY: p[1],
          text: formatAxisTick(v, valDec) + (cfg.suffix || ''),
          color,
          fontSize: n >= 8 ? 14 : 16,
          i: i + k * 10,
          key,
          offset: offsets[key] || null
        });
      }
    });
  });
  colLabels.forEach((entries) => layoutColumnValueLabels(svg, entries, y0, y1, 4, {
    labelPos: cfg.labelPos,
    labelPositions: cfg.labelPositions,
    hiddenLabels: cfg.hiddenLabels,
    labelFontSize: cfg.labelFontSize
  }));
  renderCategoryAnnotations(svg, cfg.annotations, {
    labels,
    x0, x1, y0, y1,
    mapSlotX: (i) => x0 + slot * i + slot / 2,
    mapY: (v) => y1 - (y1 - y0) * ((v - myMin) / span)
  });
  svg.__plotMeta = { kind: 'lineMulti', x0, x1, y0, y1, yMin: myMin, yMax: myMaxV, xMin: 0, xMax: Math.max(n - 1, 1), n };
  return svg;
}

/**
 * groupedBars: gruppierte Balken.
 * cfg: { labels, series:[{name,values,color}], max, fmt }
 */
function groupedBars(cfg) {
  cfg = cfg || {};
  const labels = cfg.labels || [];
  const series = cfg.series || [];
  const n = Math.max(labels.length, 1);
  const m = Math.max(series.length, 1);
  const fmt = cfg.fmt || ((v) => nf(v, 0));
  const svg = chartBase(480);
  const allVals = [];
  series.forEach((s) => {
    if (!s || s.hidden) return;
    (s.values || []).forEach((v) => {
      const num = Number(v);
      if (isFinite(num)) allVals.push(num);
    });
  });
  const frame = renderCartesianFrame(svg, cfg, {
    x0: PLOT.x0, x1: PLOT.x1, y0: PLOT.y0, y1: PLOT.y1,
    labels, leftVals: allVals, drawLabels: false
  });
  const { x0, y0, y1, slot } = frame;
  const baseLineY = Math.max(y0, Math.min(y1, frame.mapLeftY(Math.max(frame.left.min, Math.min(frame.left.max, 0)))));
  const bw = (slot * 0.72) / m;
  labels.forEach((lb, i) => {
    for (let k = 0; k < series.length; k++) {
      const s = series[k] || {};
      if (s.hidden) continue;
      const v = (s.values && s.values[i]) || 0;
      const py = frame.mapLeftY(v);
      const yTop = Math.min(py, baseLineY);
      const h = Math.max(Math.abs(baseLineY - py), v ? 2 : 0);
      const x = x0 + slot * i + slot * 0.14 + k * bw;
      svg.appendChild(S('rect', {
        class: 'cbar', x: x + 1, y: yTop, width: Math.max(bw - 2, 2), height: h,
        rx: 4, fill: s.color || CHART_PALETTE[k % CHART_PALETTE.length], style: '--i:' + (i * m + k),
        'data-series-idx': String(k), 'data-pt-idx': String(i),
        'data-label': String(lb ?? ''), 'data-y': String(v)
      }));
      if (m <= 3 && bw >= 26) {
        chartVlab(svg, x + bw / 2, yTop - 10, fmt(v), i * m + k, {
          fontSize: m >= 3 ? 14 : (n >= 6 ? 14 : 16),
          minY: y0 + 18
        });
      }
    }
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });
  return svg;
}

/**
 * hbars: horizontale Balken mit Label, Sublabel und Wert.
 * cfg: { rows:[{label,sub,v,color}], max, unit, rh }
 */
function hbars(cfg) {
  cfg = cfg || {};
  const rows = cfg.rows || [];
  const max = cfg.max || 1;
  const unit = cfg.unit || '';
  const rh = cfg.rh || 78;
  const H = rows.length > 5 ? 480 : 460;
  const svg = chartBase(H);

  const x0 = 20, labelW = 220;
  const bx0 = x0 + labelW + 24;
  const bx1 = CW - 190;
  rows.forEach((r, i) => {
    r = r || {};
    const y = 42 + i * rh;
    const v = r.v || 0;
    const wMax = bx1 - bx0;
    const w = Math.max(wMax * (v / max), v ? 3 : 0);
    const barH = Math.round(rh * 0.4);

    chartTxt(svg, bx0 - 20, y + barH / 2 - 2, r.label, 'end', VLAB, 17, 600);
    if (r.sub) chartTxt(svg, bx0 - 20, y + barH / 2 + 18, r.sub, 'end', AXTXT, 14);

    svg.appendChild(S('rect', { x: bx0, y, width: wMax, height: barH, rx: barH / 2, fill: GRID, opacity: .45 }));
    svg.appendChild(S('rect', {
      class: 'hrect', x: bx0, y, width: w, height: barH, rx: barH / 2,
      fill: r.color || 'var(--blue, #38bdf8)', style: '--i:' + i,
      'data-pt-idx': String(i), 'data-label': String(r.label ?? ''), 'data-y': String(v)
    }));
    const t = S('text', {
      x: bx1 + 14, y: y + barH / 2 + 6, 'text-anchor': 'start',
      class: 'vlab', fill: VLAB, stroke: BGCOL, 'stroke-width': 4, 'paint-order': 'stroke',
      'font-size': 18, 'font-weight': 700, 'font-variant-numeric': 'tabular-nums', style: '--i:' + i
    });
    t.textContent = nf(v, 0) + (unit ? ' ' + unit : '');
    svg.appendChild(t);
  });
  return svg;
}

/**
 * gauge: Halbkreis-Tacho mit stroke-dasharray nach --len/--off.
 * cfg: { label, value, max, color, dec, unit }
 */
function gauge(cfg) {
  cfg = cfg || {};
  const svg = chartBase(480);
  const max = Number(cfg.max) || 1;
  const val = Number(cfg.value);
  const frac = Math.max(0, Math.min((Number.isFinite(val) ? val : 0) / max, 1));
  const cx = 620, cy = 430, r = 300, sw = 44;
  const len = Math.PI * r;

  svg.appendChild(S('path', {
    d: 'M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy,
    fill: 'none', stroke: GRID, 'stroke-width': sw, 'stroke-linecap': 'round'
  }));
  svg.appendChild(S('path', {
    class: 'garc',
    d: 'M ' + (cx - r) + ' ' + cy + ' A ' + r + ' ' + r + ' 0 0 1 ' + (cx + r) + ' ' + cy,
    fill: 'none', stroke: cfg.color || 'var(--blue, #38bdf8)', 'stroke-width': sw, 'stroke-linecap': 'round',
    style: '--len:' + len.toFixed(2) + ';--off:' + (len * (1 - frac)).toFixed(2)
  }));

  chartTxt(svg, cx, cy - 60, nf(cfg.value, cfg.dec == null ? 0 : cfg.dec) + (cfg.unit ? ' ' + cfg.unit : ''), 'middle', VLAB, 68, 800);
  chartTxt(svg, cx, cy + 16, cfg.label, 'middle', AXTXT, 20, 600);
  return svg;
}

/**
 * waterfall: GuV-Wasserfall.
 * cfg: { steps:[{label, v, type:'base'|'up'|'down'|'total'}] }
 *
 * Fallstricke (bewusst so geloest):
 * (a) Achsskalierung: maxV = maxV || 1, dann *1.08, NICHT Math.max(maxV, 1):
 *     ein Floor bei 1 streckt die Achse fuer legitime kleine Werte und alle
 *     Balken < 1 werden zu Mini-Balken.
 * (b) run-Kumulation: base/total setzen run = v, up/down kumulieren;
 *     Hoehe aus min(prev,cum)/max(prev,cum); Math.max(h, 2) gegen Nullhoehen.
 */
function waterfall(cfg) {
  cfg = cfg || {};
  const steps = cfg.steps || [];
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;
  const n = Math.max(steps.length, 1);

  let run = 0;
  let minV = 0;
  let maxV = 0;
  const calc = steps.map((s) => {
    s = s || {};
    const v = Number.isFinite(Number(s.v)) ? Number(s.v) : 0;
    let prev, cum;
    if (s.type === 'base' || s.type === 'total') {
      prev = 0; cum = v; run = v;
    } else {
      prev = run; run = run + v; cum = run;
    }
    minV = Math.min(minV, prev, cum);
    maxV = Math.max(maxV, prev, cum);
    return { s, v, prev, cum };
  });
  if (minV === 0 && maxV === 0) maxV = 1;
  const span = (maxV - minV) || 1;
  const pad = span * 0.08;
  const loV = minV < 0 ? minV - pad : 0;
  const hiV = maxV + pad;
  const y = (val) => y1 - (y1 - y0) * ((val - loV) / ((hiV - loV) || 1));

  const slot = (x1 - x0) / n;
  const bw = Math.min(slot * 0.55, 110);

  calc.forEach((c, i) => {
    const { s, v, prev, cum } = c;
    const x = x0 + slot * i + (slot - bw) / 2;
    const yTop = y(Math.max(prev, cum));
    const yBot = y(Math.min(prev, cum));
    const h = Math.max(yBot - yTop, 2);
    const type = s.type || 'up';
    const color = type === 'base' ? 'var(--slate, #64748b)'
      : type === 'total' ? 'var(--blue, #38bdf8)'
      : type === 'down' ? 'var(--red, #f87171)'
      : 'var(--green, #34d399)';
    svg.appendChild(S('rect', {
      class: 'cbar', x, y: yTop, width: bw, height: h, rx: 4,
      fill: color, style: '--i:' + i,
      'data-pt-idx': String(i), 'data-label': String(s.label ?? ''), 'data-y': String(v)
    }));

    // Verbindungslinie zur vorherigen Stufe (nicht bei base)
    if (i > 0 && type !== 'base') {
      const prevCum = calc[i - 1].cum;
      svg.appendChild(S('line', {
        x1: x0 + slot * (i - 1) + (slot - bw) / 2 + bw, x2: x,
        y1: y(prevCum), y2: y(prevCum),
        stroke: GRID, 'stroke-width': 1.5, 'stroke-dasharray': '4 4'
      }));
    }

    const wfValY = (type === 'down' && yBot + 24 <= y1 + 4) ? yBot + 24 : yTop - 12;
    chartVlab(svg, x + bw / 2, wfValY,
      type === 'down' ? '\u2212' + nf(Math.abs(v), 0)
        : type === 'up' ? '+' + nf(Math.abs(v), 0)
        : nf(Math.abs(v), 0), i, { fontSize: n >= 7 ? 15 : 17, minY: y0 + 18 });
    chartTxt(svg, x + bw / 2, y1 + 28, s.label, 'middle', AXTXT, 16, 600);
  });
  return svg;
}

/**
 * bar: Vertikales Balkendiagramm.
 * Akzeptiert { data: [{ label, value, color? }], title?, unit? },
 * { categories, values } oder { categories, series }.
 */
function bar(cfg) {
  cfg = cfg || {};
  const title = cfg.title || '';
  const unit = cfg.unit || '';
  const dec = cfg.dec == null ? 0 : cfg.dec;
  const fmtVal = resolveFmt(cfg, dec, unit);
  const svg = chartBase(480);
  const x0 = PLOT.x0, x1 = PLOT.x1, y0 = title ? 56 : PLOT.y0, y1 = PLOT.y1;

  if (title) chartTxt(svg, x0, 28, title, 'start', VLAB, 19, 700);

  const hasMultiSeries = Array.isArray(cfg.series) && cfg.series.length > 1;
  if (hasMultiSeries) {
    const cats = cfg.categories || cfg.labels || [];
    const series = cfg.series;
    const n = Math.max(cats.length, 1);
    const m = Math.max(series.length, 1);
    const allVals = [];
    series.forEach((s) => {
      if (s && s.hidden) return;
      const vals = (s && (s.values || s.data)) || [];
      for (let i = 0; i < cats.length; i++) {
        const v = Number(vals[i]);
        if (isFinite(v)) allVals.push(v);
      }
    });
    const frame = renderCartesianFrame(svg, cfg, {
      x0, x1, y0, y1, labels: cats, leftVals: allVals, drawLabels: false
    });
    const baseLineY = Math.max(y0, Math.min(y1, frame.mapLeftY(Math.max(frame.left.min, Math.min(frame.left.max, 0)))));
    const slot = frame.slot;
    const bw = (slot * 0.72) / m;
    cats.forEach((lb, i) => {
      for (let k = 0; k < series.length; k++) {
        const s = series[k] || {};
        if (s.hidden) continue;
        const vals = s.values || s.data || [];
        const rawNum = Number(vals[i]) || 0;
        const py = frame.mapLeftY(rawNum);
        const y = Math.min(py, baseLineY);
        const h = Math.max(Math.abs(baseLineY - py), rawNum !== 0 ? 2 : 0);
        const x = x0 + slot * i + slot * 0.14 + k * bw;
        svg.appendChild(S('rect', {
          class: 'bar', x: x + 1, y, width: Math.max(bw - 2, 2), height: h,
          rx: 4, fill: s.color || CHART_PALETTE[k % CHART_PALETTE.length], style: '--i:' + (i * m + k),
          'data-series-idx': k, 'data-pt-idx': i, 'data-label': String(lb ?? ''), 'data-y': String(rawNum)
        }));
        if (m <= 3 && bw >= 26) {
          chartVlab(svg, x + bw / 2, y - 10, fmtVal(rawNum), i * m + k, {
            fontSize: m >= 3 ? 14 : (n >= 6 ? 14 : 16),
            minY: title ? 56 : 24
          });
        }
      }
      chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
    });
    renderCategoryAnnotations(svg, cfg.annotations, {
      labels: cats,
      x0, x1, y0, y1,
      mapSlotX: (i) => x0 + slot * i + slot / 2,
      mapY: frame.mapLeftY
    });
    svg.__plotMeta = { kind: 'bar', x0, x1, y0, y1, yMin: frame.left.min, yMax: frame.left.max, n };
    return svg;
  }

  let items = [];
  const colorMode = cfg.colorMode === 'palette' || cfg.colorMode === 'shades' ? cfg.colorMode : 'uniform';
  const baseBarColor = cfg.color || CHART_PALETTE[0];
  const highlightColor = cfg.highlightColor || CHART_PALETTE[1];
  const resolveBarColor = (idx, explicitColor, isHighlighted) => {
    if (explicitColor) return explicitColor;
    if (isHighlighted) return highlightColor;
    if (colorMode === 'palette') return CHART_PALETTE[idx % CHART_PALETTE.length];
    if (colorMode === 'shades') {
      const pct = Math.max(32, 100 - (idx % 6) * 12);
      return pct >= 99
        ? baseBarColor
        : 'color-mix(in srgb, ' + baseBarColor + ' ' + pct + '%, var(--panel, #f8fafc))';
    }
    return baseBarColor;
  };

  if (Array.isArray(cfg.data)) {
    items = cfg.data.map((d, i) => {
      d = d || {};
      const barCol = resolveBarColor(i, d.color, Boolean(d.highlight));
      const segs = Array.isArray(d.segments) && d.segments.length >= 2
        ? d.segments.map((sg, si) => ({
            value: Math.max(0, Number(sg?.value ?? sg?.v) || 0),
            color: sg?.color || CHART_PALETTE[(i + si) % CHART_PALETTE.length]
          }))
        : (d.splitValue != null && Number(d.splitValue) > 0
            ? [
                { value: Math.max(0, Number(d.value ?? d.v) || 0), color: barCol },
                { value: Math.max(0, Number(d.splitValue) || 0), color: d.splitColor || CHART_PALETTE[1] }
              ]
            : null);
      const val = segs ? segs.reduce((acc, sg) => acc + sg.value, 0) : Number(d.value != null ? d.value : d.v);
      return {
        label: d.label != null ? String(d.label) : '',
        value: isFinite(val) ? val : 0,
        color: barCol,
        segments: segs
      };
    });
  } else if (Array.isArray(cfg.series) && cfg.series.length === 1) {
    const s0 = cfg.series[0] || {};
    const cats = cfg.categories || cfg.labels || [];
    const vals = s0.values || s0.data || [];
    items = cats.map((lb, i) => {
      const val = Number(vals[i]);
      return {
        label: lb != null ? String(lb) : '',
        value: isFinite(val) ? val : 0,
        color: s0.color || resolveBarColor(i, null)
      };
    });
  } else {
    const cats = cfg.categories || cfg.labels || [];
    const vals = Array.isArray(cfg.values) ? cfg.values : [];
    items = cats.map((lb, i) => {
      const val = Number(vals[i]);
      return {
        label: lb != null ? String(lb) : '',
        value: isFinite(val) ? val : 0,
        color: resolveBarColor(i, cfg.colors && cfg.colors[i])
      };
    });
  }

  const frame = renderCartesianFrame(svg, cfg, {
    x0, x1, y0, y1,
    labels: items.map((it) => it.label),
    leftVals: items.map((it) => it.value),
    drawLabels: false
  });
  const baseLineY = Math.max(y0, Math.min(y1, frame.mapLeftY(Math.max(frame.left.min, Math.min(frame.left.max, 0)))));

  const n = Math.max(items.length, 1);
  const slot = frame.slot;
  const bw = Math.min(slot * 0.54, 110);
  const colEntries = [];
  items.forEach((it, i) => {
    const v = Number(it.value) || 0;
    const py = frame.mapLeftY(v);
    const y = Math.min(py, baseLineY);
    const h = Math.max(Math.abs(baseLineY - py), v !== 0 ? 2 : 0);
    const x = x0 + slot * i + (slot - bw) / 2;
    if (Array.isArray(it.segments) && it.segments.length >= 2 && v > 0) {
      let curY = baseLineY;
      it.segments.forEach((sg, si) => {
        const sh = Math.max(0, h * (sg.value / v));
        curY -= sh;
        svg.appendChild(S('rect', {
          class: 'bar', x, y: curY, width: bw, height: Math.max(sh - (si > 0 ? 1.5 : 0), 1),
          rx: si === it.segments.length - 1 ? 5 : 1,
          fill: sg.color, style: '--i:' + i,
          'data-series-idx': 0, 'data-pt-idx': i, 'data-label': String(it.label ?? ''), 'data-y': String(it.value)
        }));
      });
    } else {
      svg.appendChild(S('rect', {
        class: 'bar', x, y, width: bw, height: h, rx: 5,
        fill: it.color, style: '--i:' + i,
        'data-series-idx': 0, 'data-pt-idx': i, 'data-label': String(it.label ?? ''), 'data-y': String(it.value)
      }));
    }
    if (cfg.showVals !== false) {
      colEntries.push([{
        x: x + bw / 2,
        dotY: y + 8,
        text: fmtVal(it.value),
        color: it.color,
        fontSize: n >= 8 ? 15 : 17,
        i,
        key: `0:${i}`,
        offset: cfg.labelOffsets?.[`0:${i}`]
      }]);
    }
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, it.label, 'middle', AXTXT, 16, 600);
  });
  colEntries.forEach((entries) => layoutColumnValueLabels(svg, entries, y0, y1, 4, {
    pill: false,
    labelPos: cfg.labelPos,
    labelPositions: cfg.labelPositions,
    hiddenLabels: cfg.hiddenLabels,
    labelFontSize: cfg.labelFontSize
  }));
  renderCategoryAnnotations(svg, cfg.annotations, {
    labels: items.map((it) => it.label),
    x0, x1, y0, y1,
    mapSlotX: (i) => x0 + slot * i + slot / 2,
    mapY: frame.mapLeftY
  });
  svg.__plotMeta = { kind: 'bar', x0, x1, y0, y1, yMin: frame.left.min, yMax: frame.left.max, n };
  return svg;
}

/** Extrahiert Segmente fuer Donut/Pie aus data, segments oder categories/values. */
function extractSegments(cfg) {
  const raw = Array.isArray(cfg.data) ? cfg.data
    : (Array.isArray(cfg.segments) ? cfg.segments : null);
  if (raw) {
    return raw.map((d, i) => {
      d = d || {};
      const val = Number(d.value != null ? d.value : d.v);
      return {
        label: d.label != null ? String(d.label) : (d.name != null ? String(d.name) : ''),
        value: isFinite(val) && val > 0 ? val : 0,
        color: d.color || d.c || CHART_PALETTE[i % CHART_PALETTE.length]
      };
    });
  }
  const cats = cfg.categories || cfg.labels || [];
  const vals = Array.isArray(cfg.values) ? cfg.values : [];
  return cats.map((lb, i) => {
    const val = Number(vals[i]);
    return {
      label: lb != null ? String(lb) : '',
      value: isFinite(val) && val > 0 ? val : 0,
      color: (cfg.colors && cfg.colors[i]) || CHART_PALETTE[i % CHART_PALETTE.length]
    };
  });
}

function circularChart(cfg, isPie) {
  cfg = cfg || {};
  const svg = chartBase(480);
  const title = cfg.title || '';
  if (title) chartTxt(svg, 40, 30, title, 'start', VLAB, 18);

  const cx = 360;
  const cy = title ? 256 : 240;
  const r = title ? 164 : 176;
  const ir = isPie
    ? 0
    : (typeof cfg.innerRadius === 'number' && cfg.innerRadius >= 0 ? cfg.innerRadius : Math.round(r * 0.58));

  const segs = extractSegments(cfg);
  const total = segs.reduce((acc, s) => acc + s.value, 0);

  if (!segs.length || total <= 0) {
    if (ir > 0) {
      const mr = (r + ir) / 2;
      svg.appendChild(S('circle', {
        cx, cy, r: mr, fill: 'none', stroke: GRID, 'stroke-width': r - ir, opacity: 0.45
      }));
      if (cfg.centerLabel != null) {
        chartTxt(svg, cx, cy + 8, String(cfg.centerLabel), 'middle', AXTXT, 24);
      }
    } else {
      svg.appendChild(S('circle', { cx, cy, r, fill: GRID, opacity: 0.35 }));
    }
    return svg;
  }

  let angle = -Math.PI / 2;
  const labelPos = [];
  segs.forEach((s, i) => {
    if (s.value <= 0) return;
    const frac = s.value / total;
    const span = frac * Math.PI * 2;
    const a0 = angle;
    const a1 = angle + span;
    angle = a1;

    let d;
    if (frac >= 0.9999) {
      if (ir <= 0) {
        d = 'M ' + cx + ' ' + (cy - r) +
          ' A ' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy + r) +
          ' A ' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy - r) + ' Z';
      } else {
        d = 'M ' + cx + ' ' + (cy - r) +
          ' A ' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy + r) +
          ' A ' + r + ' ' + r + ' 0 1 1 ' + cx + ' ' + (cy - r) +
          ' M ' + cx + ' ' + (cy - ir) +
          ' A ' + ir + ' ' + ir + ' 0 1 0 ' + cx + ' ' + (cy + ir) +
          ' A ' + ir + ' ' + ir + ' 0 1 0 ' + cx + ' ' + (cy - ir) + ' Z';
      }
    } else {
      const large = span > Math.PI ? 1 : 0;
      const ox0 = cx + r * Math.cos(a0);
      const oy0 = cy + r * Math.sin(a0);
      const ox1 = cx + r * Math.cos(a1);
      const oy1 = cy + r * Math.sin(a1);
      if (ir <= 0) {
        d = 'M ' + cx + ' ' + cy +
          ' L ' + ox0.toFixed(2) + ' ' + oy0.toFixed(2) +
          ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + ox1.toFixed(2) + ' ' + oy1.toFixed(2) + ' Z';
      } else {
        const ix1 = cx + ir * Math.cos(a1);
        const iy1 = cy + ir * Math.sin(a1);
        const ix0 = cx + ir * Math.cos(a0);
        const iy0 = cy + ir * Math.sin(a0);
        d = 'M ' + ox0.toFixed(2) + ' ' + oy0.toFixed(2) +
          ' A ' + r + ' ' + r + ' 0 ' + large + ' 1 ' + ox1.toFixed(2) + ' ' + oy1.toFixed(2) +
          ' L ' + ix1.toFixed(2) + ' ' + iy1.toFixed(2) +
          ' A ' + ir + ' ' + ir + ' 0 ' + large + ' 0 ' + ix0.toFixed(2) + ' ' + iy0.toFixed(2) + ' Z';
      }
    }

    svg.appendChild(S('path', {
      class: 'donut-seg',
      d,
      fill: s.color,
      'fill-rule': 'evenodd',
      stroke: 'var(--bg, #070d1a)',
      'stroke-width': 2,
      style: '--i:' + i,
      'data-pt-idx': String(i),
      'data-label': String(s.label ?? ''),
      'data-y': String(s.value),
      'data-pct': String(Math.round(frac * 100))
    }));

    if (frac >= 0.05) {
      const mid = (a0 + a1) / 2;
      const lr = ir > 0 ? (r + ir) / 2 : r * 0.64;
      labelPos.push({
        x: cx + lr * Math.cos(mid),
        y: cy + lr * Math.sin(mid),
        txt: Math.round(frac * 100) + '%',
        i
      });
    }
  });

  labelPos.forEach((lp) => {
    const t = S('text', {
      x: lp.x.toFixed(1),
      y: lp.y.toFixed(1),
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      class: 'vlab',
      fill: '#ffffff',
      stroke: 'rgba(7,13,26,0.86)',
      'stroke-width': 4,
      'stroke-linejoin': 'round',
      'paint-order': 'stroke',
      'font-size': 17,
      'font-weight': 700,
      'font-variant-numeric': 'tabular-nums',
      style: '--i:' + lp.i
    });
    t.textContent = lp.txt;
    svg.appendChild(t);
  });

  if (!isPie) {
    const cLabel = cfg.centerLabel != null ? cfg.centerLabel : (cfg.centerValue != null ? cfg.centerValue : cfg.centerText);
    const cSub = cfg.centerSub;
    if (cLabel != null && cLabel !== '') {
      const t = S('text', {
        x: cx,
        y: cSub ? cy - 8 : cy + 10,
        'text-anchor': 'middle',
        fill: VLAB,
        'font-size': 36,
        'font-weight': 800
      });
      t.textContent = String(cLabel);
      svg.appendChild(t);
    }
    if (cSub != null && cSub !== '') {
      chartTxt(svg, cx, cLabel ? cy + 24 : cy + 6, String(cSub), 'middle', AXTXT, 16, 600);
    }
  }

  const lx = 630;
  const rowH = Math.min(42, Math.floor(380 / Math.max(segs.length, 1)));
  const startY = Math.max(70, cy - (segs.length * rowH) / 2 + rowH / 2);
  const dec = cfg.dec == null ? 0 : cfg.dec;
  const unit = cfg.unit ? ' ' + cfg.unit : '';
  segs.forEach((s, i) => {
    const ly = startY + i * rowH;
    if (ly > 460) return;
    svg.appendChild(S('rect', {
      x: lx, y: ly - 11, width: 15, height: 15, rx: 4, fill: s.color
    }));
    chartTxt(svg, lx + 24, ly + 2, s.label || ('Segment ' + (i + 1)), 'start', VLAB, 17, 600);
    const pctNum = Math.round((s.value / total) * 100);
    chartTxt(svg, 1190, ly + 2, nf(s.value, dec) + unit + ' (' + pctNum + ' %)', 'end', VLAB, 16, 700);
  });

  return svg;
}

/** donut: Ringdiagramm mit optionalem Center-Label/Sublabel und Legende. */
function donut(cfg) {
  return circularChart(cfg, false);
}

/** pie: Kreisdiagramm (innerRadius 0) mit Prozentlabels und Legende. */
function pie(cfg) {
  return circularChart(cfg, true);
}

/**
 * line: Adapter auf lineMulti, der zusaetzlich { data: [{ label, value }] }
 * oder { categories, values } akzeptiert.
 */
function line(cfg) {
  cfg = cfg || {};
  const labels = cfg.labels || cfg.categories ||
    (Array.isArray(cfg.data) ? cfg.data.map((d) => (d && d.label != null ? String(d.label) : '')) : []);

  let series;
  if (Array.isArray(cfg.series)) {
    series = cfg.series.map((s, i) => {
      s = s || {};
      return {
        name: s.name || ('Serie ' + (i + 1)),
        values: Array.isArray(s.values) ? s.values : (Array.isArray(s.data) ? s.data : []),
        color: s.color || CHART_PALETTE[i % CHART_PALETTE.length],
        showVals: s.showVals,
        lineStyle: resolveLineStyle(s.lineStyle || s.dashed ? s : cfg),
        smooth: s.smooth != null ? Boolean(s.smooth) : Boolean(cfg.smooth),
        w: s.w || cfg.w || 3
      };
    });
  } else if (Array.isArray(cfg.data)) {
    series = [{
      name: cfg.name || cfg.title || 'Wert',
      values: cfg.data.map((d) => Number(d && (d.value != null ? d.value : d.v)) || 0),
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      lineStyle: resolveLineStyle(cfg),
      smooth: Boolean(cfg.smooth),
      w: cfg.w || 3
    }];
  } else if (Array.isArray(cfg.values)) {
    series = [{
      name: cfg.name || cfg.title || 'Wert',
      values: cfg.values,
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      lineStyle: resolveLineStyle(cfg),
      smooth: Boolean(cfg.smooth),
      w: cfg.w || 3
    }];
  } else {
    series = [];
  }

  let allVals = [];
  series.forEach((s) => {
    if (s && s.hidden) return;
    (s.values || []).forEach((v) => {
      const num = Number(v);
      if (isFinite(num)) allVals.push(num);
    });
  });

  const scale = resolveAxisScale(allVals, cfg.yMin ?? cfg.min, cfg.yMax ?? cfg.max, { step: cfg.yStep, tickCount: cfg.yTicks });
  const suffix = cfg.suffix != null ? cfg.suffix : (cfg.unit ? ' ' + cfg.unit : '');

  return lineMulti({
    ...cfg,
    labels,
    series,
    min: scale.min,
    max: scale.max,
    suffix
  });
}

/**
 * stackedBar: Gestapeltes vertikales Balkendiagramm.
 * Akzeptiert { categories, series } oder { data }.
 */
function stackedBar(cfg) {
  cfg = cfg || {};
  const title = cfg.title || '';
  const unit = cfg.unit || '';
  const dec = cfg.dec == null ? 0 : cfg.dec;
  const fmtVal = resolveFmt(cfg, dec, unit);
  const svg = chartBase(480);
  const x0 = PLOT.x0, x1 = PLOT.x1, y0 = title ? 48 : PLOT.y0, y1 = PLOT.y1;

  if (title) chartTxt(svg, x0, 26, title, 'start', VLAB, 18);

  let categories = cfg.categories || cfg.labels || [];
  let series = [];

  if (Array.isArray(cfg.series)) {
    series = cfg.series.map((s, k) => {
      s = s || {};
      return {
        name: s.name || ('Serie ' + (k + 1)),
        values: Array.isArray(s.values) ? s.values : (Array.isArray(s.data) ? s.data : []),
        color: s.color || CHART_PALETTE[k % CHART_PALETTE.length]
      };
    });
  } else if (Array.isArray(cfg.data)) {
    categories = cfg.data.map((d) => (d && d.label != null ? String(d.label) : ''));
    const first = cfg.data[0] || {};
    const segArr = first.values || first.segments || first.parts;
    if (Array.isArray(segArr)) {
      const m = segArr.length;
      for (let k = 0; k < m; k++) {
        const sample = segArr[k];
        const isObj = sample && typeof sample === 'object';
        series.push({
          name: isObj ? (sample.name || sample.label || ('Serie ' + (k + 1))) : ('Serie ' + (k + 1)),
          color: (isObj && (sample.color || sample.c)) || CHART_PALETTE[k % CHART_PALETTE.length],
          values: cfg.data.map((d) => {
            const arr = (d && (d.values || d.segments || d.parts)) || [];
            const item = arr[k];
            if (item && typeof item === 'object') return Number(item.value != null ? item.value : item.v) || 0;
            return Number(item) || 0;
          })
        });
      }
    } else {
      series = [{
        name: cfg.name || 'Wert',
        color: cfg.color || CHART_PALETTE[0],
        values: cfg.data.map((d) => Number(d && (d.value != null ? d.value : d.v)) || 0)
      }];
    }
  }

  const n = Math.max(categories.length, 1);
  const totals = categories.map((_, i) =>
    series.reduce((acc, s) => acc + Math.max(0, Number(s.values && s.values[i]) || 0), 0)
  );
  const frame = renderCartesianFrame(svg, cfg, {
    x0, x1, y0, y1, labels: categories, leftVals: totals, drawLabels: false
  });
  const baseLineY = Math.max(y0, Math.min(y1, frame.mapLeftY(Math.max(frame.left.min, Math.min(frame.left.max, 0)))));
  const slot = frame.slot;
  const bw = Math.min(slot * 0.54, 110);

  categories.forEach((lb, i) => {
    const x = x0 + slot * i + (slot - bw) / 2;
    let cum = 0;
    let lastTop = baseLineY;
    series.forEach((s, k) => {
      if (s && s.hidden) return;
      const v = Math.max(0, Number(s.values && s.values[i]) || 0);
      if (v <= 0) return;
      const yBot = frame.mapLeftY(cum);
      cum += v;
      const yTop = frame.mapLeftY(cum);
      const h = Math.max(yBot - yTop, 2);
      lastTop = yTop;
      svg.appendChild(S('rect', {
        class: 'cbar', x, y: yTop, width: bw, height: h,
        rx: 2, fill: s.color, style: '--i:' + (i * Math.max(series.length, 1) + k),
        'data-series-idx': String(k), 'data-pt-idx': String(i),
        'data-label': String(lb ?? ''), 'data-y': String(v)
      }));
    });
    chartVlab(svg, x + bw / 2, lastTop - 10, fmtVal(totals[i]), i, {
      fontSize: n >= 8 ? 15 : 17,
      minY: title ? 56 : 24
    });
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });

  return svg;
}

function normalizeXyPoints(rawPts) {
  if (!rawPts) return [];
  if (!Array.isArray(rawPts) && Array.isArray(rawPts.x) && Array.isArray(rawPts.y)) {
    const out = [];
    const len = Math.min(rawPts.x.length, rawPts.y.length);
    for (let i = 0; i < len; i++) {
      const x = Number(rawPts.x[i]);
      const y = Number(rawPts.y[i]);
      if (isFinite(x) && isFinite(y)) out.push({ x, y });
    }
    return out;
  }
  if (!Array.isArray(rawPts)) return [];
  const out = [];
  rawPts.forEach((p, idx) => {
    if (Array.isArray(p) && p.length >= 2) {
      const x = Number(p[0]);
      const y = Number(p[1]);
      if (isFinite(x) && isFinite(y)) out.push({ x, y, idx });
    } else if (p && typeof p === 'object') {
      const xVal = p.x != null ? p.x : (p.label != null && isFinite(Number(p.label)) ? Number(p.label) : idx + 1);
      const yVal = p.y != null ? p.y : (p.value != null ? p.value : p.v);
      const x = Number(xVal);
      const y = Number(yVal);
      if (isFinite(x) && isFinite(y)) {
        out.push({ x, y, label: p.label != null ? String(p.label) : undefined, idx });
      }
    }
  });
  return out;
}

function normalizeXySeriesList(cfg) {
  if (Array.isArray(cfg.series) && cfg.series.length) {
    return cfg.series.map((s, idx) => {
      s = s || {};
      const expr = typeof s.expr === 'string' ? s.expr : (typeof s.formula === 'string' ? s.formula : '');
      const mode = s.mode || (expr ? 'formula' : 'line');
      return {
        idx,
        name: s.name || (mode === 'formula' ? ('f' + (idx + 1) + '(x)') : ('Serie ' + (idx + 1))),
        mode,
        expr,
        points: normalizeXyPoints(s.points || s.data),
        smooth: Boolean(s.smooth),
        area: Boolean(s.area) || mode === 'area',
        regression: Boolean(s.regression),
        showPoints: s.showPoints !== undefined ? Boolean(s.showPoints) : (mode === 'scatter' || mode === 'line' || mode === 'area'),
        pointRadius: Number(s.pointRadius) > 0 ? Number(s.pointRadius) : (mode === 'scatter' ? 5.5 : 4),
        pointShape: s.pointShape || 'circle',
        lineStyle: resolveLineStyle(s),
        dashed: Boolean(s.dashed),
        w: Number(s.w) > 0 ? Number(s.w) : 3,
        color: s.color || CHART_PALETTE[idx % CHART_PALETTE.length],
        hidden: Boolean(s.hidden),
        showVals: Boolean(s.showVals),
        xMin: s.xMin != null && s.xMin !== '' ? Number(s.xMin) : null,
        xMax: s.xMax != null && s.xMax !== '' ? Number(s.xMax) : null,
        steps: Number(s.steps) > 0 ? Number(s.steps) : 160
      };
    });
  }
  if (typeof cfg.formula === 'string' || typeof cfg.expr === 'string') {
    return [{
      idx: 0,
      name: cfg.name || 'f(x)',
      mode: 'formula',
      expr: cfg.formula || cfg.expr,
      points: [],
      smooth: false,
      area: Boolean(cfg.area),
      regression: false,
      showPoints: false,
      pointRadius: 4,
      pointShape: 'circle',
      lineStyle: resolveLineStyle(cfg),
      dashed: Boolean(cfg.dashed),
      w: Number(cfg.w) > 0 ? Number(cfg.w) : 3,
      color: cfg.color || CHART_PALETTE[0],
      hidden: false,
      showVals: false,
      xMin: null,
      xMax: null,
      steps: 160
    }];
  }
  if (Array.isArray(cfg.data) || Array.isArray(cfg.points)) {
    const pts = normalizeXyPoints(cfg.points || cfg.data);
    return [{
      idx: 0,
      name: cfg.name || 'Daten',
      mode: cfg.mode || 'line',
      expr: '',
      points: pts,
      smooth: Boolean(cfg.smooth),
      area: Boolean(cfg.area),
      regression: Boolean(cfg.regression),
      showPoints: cfg.showPoints !== false,
      pointRadius: 5,
      pointShape: 'circle',
      dashed: false,
      w: 3,
      color: cfg.color || CHART_PALETTE[0],
      hidden: false,
      showVals: Boolean(cfg.showVals),
      xMin: null,
      xMax: null,
      steps: 160
    }];
  }
  return [];
}

function xyRobustBounds(vals) {
  const clean = vals.filter((v) => isFinite(v)).sort((a, b) => a - b);
  if (!clean.length) return [-1, 1];
  const lo = clean[0];
  const hi = clean[clean.length - 1];
  if (clean.length < 20 || (hi - lo) < 50) return [lo, hi];
  const q05 = clean[Math.floor(clean.length * 0.05)];
  const q95 = clean[Math.min(clean.length - 1, Math.ceil(clean.length * 0.95))];
  const iqrSpan = Math.max(q95 - q05, 1e-3);
  const clampedLo = lo < q05 - iqrSpan * 4 ? q05 - iqrSpan * 0.25 : lo;
  const clampedHi = hi > q95 + iqrSpan * 4 ? q95 + iqrSpan * 0.25 : hi;
  return [clampedLo, clampedHi];
}

function xyDrawMarker(svgParent, px, py, r, shape, color, attrs) {
  if (shape === 'square') {
    const el = S('rect', Object.assign({
      x: (px - r).toFixed(1), y: (py - r).toFixed(1),
      width: (r * 2).toFixed(1), height: (r * 2).toFixed(1),
      rx: 1.5, fill: color, stroke: BGCOL, 'stroke-width': 2
    }, attrs));
    svgParent.appendChild(el);
    return el;
  }
  if (shape === 'diamond') {
    const d = r * 1.25;
    const el = S('polygon', Object.assign({
      points: `${px.toFixed(1)},${(py - d).toFixed(1)} ${(px + d).toFixed(1)},${py.toFixed(1)} ${px.toFixed(1)},${(py + d).toFixed(1)} ${(px - d).toFixed(1)},${py.toFixed(1)}`,
      fill: color, stroke: BGCOL, 'stroke-width': 2
    }, attrs));
    svgParent.appendChild(el);
    return el;
  }
  const el = S('circle', Object.assign({
    cx: px.toFixed(1), cy: py.toFixed(1), r: r.toFixed(1), fill: color, stroke: BGCOL, 'stroke-width': 2
  }, attrs));
  svgParent.appendChild(el);
  return el;
}

/**
 * xyPlot: Universelles XY- & Funktionsdiagramm (Scatter, Linien, Flaechen, Formeln f(x),
 * lineare Regression, Spline-Glaettung, Log-Skalen & Nulllinien).
 */
function xyPlot(cfg) {
  cfg = cfg || {};
  const xAxis = cfg.xAxis && typeof cfg.xAxis === 'object' ? cfg.xAxis : {};
  const yAxis = cfg.yAxis && typeof cfg.yAxis === 'object' ? cfg.yAxis : {};
  const xLog = xAxis.scale === 'log';
  const yLog = yAxis.scale === 'log';
  const params = Object.assign({}, cfg.params || {});
  const series = normalizeXySeriesList(cfg);
  const title = cfg.title || '';
  const xLabel = xAxis.label ? (xAxis.unit ? `${xAxis.label} (${xAxis.unit})` : xAxis.label) : '';
  const yLabel = yAxis.label ? (yAxis.unit ? `${yAxis.label} (${yAxis.unit})` : yAxis.label) : '';

  const svg = chartBase(480);
  const x0 = yLabel ? 98 : 84;
  const x1 = 1166;
  const y0 = title ? 56 : 34;
  const y1 = xLabel ? 374 : 400;

  if (title) chartTxt(svg, x0, 28, title, 'start', VLAB, 19, 700);

  // X-Domain bestimmen
  const allPtsX = [];
  series.forEach((s) => {
    if (s.hidden || s.mode === 'formula') return;
    s.points.forEach((p) => {
      if (!xLog || p.x > 0) allPtsX.push(p.x);
    });
  });

  const hasExpXMin = xAxis.min != null && xAxis.min !== '' && isFinite(Number(xAxis.min));
  const hasExpXMax = xAxis.max != null && xAxis.max !== '' && isFinite(Number(xAxis.max));
  let rawXMin = hasExpXMin ? Number(xAxis.min) : (allPtsX.length ? Math.min(...allPtsX) : (xLog ? 0.1 : -5));
  let rawXMax = hasExpXMax ? Number(xAxis.max) : (allPtsX.length ? Math.max(...allPtsX) : (xLog ? 100 : 5));
  if (xLog && rawXMin <= 0) rawXMin = 0.1;
  if (rawXMax <= rawXMin) rawXMax = rawXMin + (xLog ? 10 : 1);
  if (!hasExpXMin && !hasExpXMax && allPtsX.length) {
    const pad = xLog ? 0 : (rawXMax - rawXMin) * 0.06 || 1;
    if (!xLog) {
      rawXMin -= pad;
      rawXMax += pad;
    }
  }

  const xTicks = computeNiceTicks(rawXMin, rawXMax, 6, {
    log: xLog,
    lockBounds: hasExpXMin || hasExpXMax || !allPtsX.length
  });
  const xMin = xTicks.min;
  const xMax = xTicks.max;

  // Formeln abtasten + Regressionen + Y-Domain sammeln
  const computed = series.map((s) => {
    const item = {
      series: s,
      segments: [],
      points: s.points,
      reg: null,
      error: ''
    };
    if (s.hidden) return item;
    if (s.mode === 'formula' && s.expr) {
      try {
        const sXMin = s.xMin != null && isFinite(s.xMin) ? s.xMin : xMin;
        const sXMax = s.xMax != null && isFinite(s.xMax) ? s.xMax : xMax;
        const sampled = sampleMathFunction(s.expr, {
          xMin: sXMin,
          xMax: sXMax,
          steps: s.steps,
          logX: xLog,
          params
        });
        item.segments = sampled.segments;
        item.points = sampled.points;
      } catch (err) {
        item.error = err && err.message ? err.message : 'Formelfehler';
      }
    } else if (s.regression && s.points.length >= 2) {
      item.reg = computeLinearRegression(s.points);
    }
    return item;
  });

  const allY = [];
  computed.forEach((it) => {
    if (it.series.hidden) return;
    it.points.forEach((p) => {
      if (!yLog || p.y > 0) allY.push(p.y);
    });
    if (it.reg) {
      const yA = it.reg.predict(xMin);
      const yB = it.reg.predict(xMax);
      if ((!yLog || yA > 0) && isFinite(yA)) allY.push(yA);
      if ((!yLog || yB > 0) && isFinite(yB)) allY.push(yB);
    }
  });

  const hasExpYMin = yAxis.min != null && yAxis.min !== '' && isFinite(Number(yAxis.min));
  const hasExpYMax = yAxis.max != null && yAxis.max !== '' && isFinite(Number(yAxis.max));
  const [robustLo, robustHi] = allY.length ? xyRobustBounds(allY) : (yLog ? [0.1, 100] : [-1, 1]);
  let rawYMin = hasExpYMin ? Number(yAxis.min) : robustLo;
  let rawYMax = hasExpYMax ? Number(yAxis.max) : robustHi;
  if (yLog && rawYMin <= 0) rawYMin = 0.1;
  if (rawYMax <= rawYMin) {
    const bump = Math.abs(rawYMin) * 0.2 || 1;
    if (!hasExpYMin && !yLog) rawYMin -= bump;
    rawYMax = rawYMin + bump * 2;
  } else if (!hasExpYMin && !hasExpYMax && !yLog) {
    const padY = (rawYMax - rawYMin) * 0.08;
    rawYMin -= padY;
    rawYMax += padY;
  }

  const yTicks = computeNiceTicks(rawYMin, rawYMax, 5, {
    log: yLog,
    includeZero: Boolean(yAxis.showZero) && !hasExpYMin && !hasExpYMax && !yLog,
    lockBounds: hasExpYMin || hasExpYMax
  });
  const yMin = yTicks.min;
  const yMax = yTicks.max;

  const xDen = xLog ? (Math.log10(xMax) - Math.log10(xMin) || 1) : ((xMax - xMin) || 1);
  const yDen = yLog ? (Math.log10(yMax) - Math.log10(yMin) || 1) : ((yMax - yMin) || 1);
  const mapX = (xv) => {
    const num = xLog ? (Math.log10(Math.max(xv, 1e-9)) - Math.log10(xMin)) : (xv - xMin);
    return x0 + ((x1 - x0) * num) / xDen;
  };
  const mapY = (yv) => {
    const num = yLog ? (Math.log10(Math.max(yv, 1e-9)) - Math.log10(yMin)) : (yv - yMin);
    return y1 - ((y1 - y0) * num) / yDen;
  };

  // Rasterlinien & Achsenbeschriftung Y
  yTicks.ticks.forEach((tv) => {
    if (yLog && tv <= 0) return;
    const py = mapY(tv);
    if (py < y0 - 2 || py > y1 + 2) return;
    const isZero = !yLog && Math.abs(tv) < yDen * 1e-6 && yMin < 0 && yMax > 0;
    svg.appendChild(S('line', {
      x1: x0, y1: py, x2: x1, y2: py,
      stroke: isZero ? AXTXT : GRID,
      'stroke-width': isZero ? 1.5 : 1,
      opacity: isZero ? 0.7 : 1,
      'pointer-events': 'none'
    }));
    chartTxt(svg, x0 - 12, py + 5, formatAxisTick(tv, yTicks.decimals), 'end', isZero ? VLAB : AXTXT, 15, 600);
  });

  // Rasterlinien & Achsenbeschriftung X
  xTicks.ticks.forEach((tv) => {
    if (xLog && tv <= 0) return;
    const px = mapX(tv);
    if (px < x0 - 2 || px > x1 + 2) return;
    const isZero = !xLog && Math.abs(tv) < xDen * 1e-6 && xMin < 0 && xMax > 0;
    svg.appendChild(S('line', {
      x1: px, y1: y0, x2: px, y2: y1,
      stroke: isZero ? AXTXT : GRID,
      'stroke-width': isZero ? 1.5 : 1,
      opacity: isZero ? 0.7 : 0.65,
      'pointer-events': 'none'
    }));
    chartTxt(svg, px, y1 + 24, formatAxisTick(tv, xTicks.decimals), 'middle', isZero ? VLAB : AXTXT, 15, 600);
  });

  // Plot-Rahmen (unten + links)
  svg.appendChild(S('rect', {
    x: x0, y: y0, width: x1 - x0, height: y1 - y0,
    fill: 'none', stroke: GRID, 'stroke-width': 1,
    'pointer-events': 'none'
  }));

  if (xLabel) {
    chartTxt(svg, (x0 + x1) / 2, y1 + 48, xLabel, 'middle', AXTXT, 16, 600);
  }
  if (yLabel) {
    const yl = S('text', {
      x: 24,
      y: (y0 + y1) / 2,
      'text-anchor': 'middle',
      fill: AXTXT,
      'font-size': 16,
      'font-weight': 600,
      transform: `rotate(-90 24 ${(y0 + y1) / 2})`
    });
    yl.textContent = yLabel;
    svg.appendChild(yl);
  }

  // Clip-Path fuer Kurvenbereich
  const clipId = 'xy-clip-' + (++xyClipSeq);
  const defs = S('defs');
  const cp = S('clipPath', { id: clipId });
  cp.appendChild(S('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }));
  defs.appendChild(cp);
  svg.appendChild(defs);

  const plotGroup = S('g', { class: 'xy-plot-area', 'clip-path': `url(#${clipId})` });
  svg.appendChild(plotGroup);
  const markerLayer = S('g', { class: 'xy-marker-layer' });
  svg.appendChild(markerLayer);

  if (cfg.quadrants) {
    renderQuadrants(svg, cfg.quadrants, { x0, x1, y0, y1, mapX, mapY });
  }

  // Optionale Annotationen / Referenzlinien
  if (Array.isArray(cfg.annotations)) {
    cfg.annotations.forEach((ann) => {
      if (!ann || !isFinite(Number(ann.value))) return;
      const val = Number(ann.value);
      const col = ann.color || '#fbbf24';
      if (ann.axis === 'x') {
        if (xLog && val <= 0) return;
        const px = mapX(val);
        plotGroup.appendChild(S('line', {
          x1: px, y1: y0, x2: px, y2: y1,
          stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': '5 4', 'pointer-events': 'none'
        }));
        if (ann.label) chartTxt(svg, px + 6, y0 + 16, String(ann.label), 'start', col, 12);
      } else {
        if (yLog && val <= 0) return;
        const py = mapY(val);
        plotGroup.appendChild(S('line', {
          x1: x0, y1: py, x2: x1, y2: py,
          stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': '5 4', 'pointer-events': 'none'
        }));
        if (ann.label) chartTxt(svg, x1 - 6, py - 6, String(ann.label), 'end', col, 12);
      }
    });
  }

  const baseZeroY = yLog ? y1 : Math.max(y0, Math.min(y1, mapY(0)));

  // Serien zeichnen
  const firstErr = computed.find((it) => it.error)?.error || '';
  computed.forEach((it) => {
    const s = it.series;
    if (s.hidden) return;
    const sGroup = S('g', { 'data-series-group': String(s.idx) });
    plotGroup.appendChild(sGroup);

    if (s.mode === 'formula') {
      it.segments.forEach((seg) => {
        const pxPts = seg
          .filter((p) => (!xLog || p.x > 0) && (!yLog || p.y > 0))
          .map((p) => [mapX(p.x), Math.max(y0 - 400, Math.min(y1 + 400, mapY(p.y)))]);
        if (pxPts.length < 2) return;
        const dLine = computeSmoothSplinePath(pxPts, 0.35);
        if (s.area) {
          const dArea = dLine + ` L ${pxPts[pxPts.length - 1][0].toFixed(1)} ${baseZeroY.toFixed(1)} L ${pxPts[0][0].toFixed(1)} ${baseZeroY.toFixed(1)} Z`;
          sGroup.appendChild(S('path', { d: dArea, fill: s.color, opacity: 0.16, 'pointer-events': 'none' }));
        }
        sGroup.appendChild(S('path', {
          d: dLine,
          fill: 'none',
          stroke: s.color,
          ...lineStrokeAttrs(s, 3),
          'pointer-events': 'none'
        }));
      });
    } else {
      const validPts = it.points.filter((p) => (!xLog || p.x > 0) && (!yLog || p.y > 0));
      const sortedForLine = s.mode === 'line' || s.mode === 'area'
        ? [...validPts].sort((a, b) => a.x - b.x)
        : validPts;
      const pxPts = sortedForLine.map((p) => [mapX(p.x), mapY(p.y)]);

      if ((s.mode === 'line' || s.mode === 'area') && pxPts.length >= 2) {
        const dLine = s.smooth
          ? computeSmoothSplinePath(pxPts, 0.5)
          : ('M ' + pxPts.map((pt) => pt[0].toFixed(1) + ' ' + pt[1].toFixed(1)).join(' L '));
        if (s.area) {
          const dArea = dLine + ` L ${pxPts[pxPts.length - 1][0].toFixed(1)} ${baseZeroY.toFixed(1)} L ${pxPts[0][0].toFixed(1)} ${baseZeroY.toFixed(1)} Z`;
          sGroup.appendChild(S('path', { d: dArea, fill: s.color, opacity: 0.16, 'pointer-events': 'none' }));
        }
        sGroup.appendChild(S('path', {
          d: dLine,
          fill: 'none',
          stroke: s.color,
          ...lineStrokeAttrs(s, 3),
          'pointer-events': 'none'
        }));
      }

      if (it.reg) {
        const rx1 = xMin;
        const rx2 = xMax;
        const ry1 = it.reg.predict(rx1);
        const ry2 = it.reg.predict(rx2);
        if ((!yLog || (ry1 > 0 && ry2 > 0)) && isFinite(ry1) && isFinite(ry2)) {
          sGroup.appendChild(S('line', {
            x1: mapX(rx1).toFixed(1),
            y1: mapY(ry1).toFixed(1),
            x2: mapX(rx2).toFixed(1),
            y2: mapY(ry2).toFixed(1),
            stroke: s.color,
            'stroke-width': 2,
            'stroke-dasharray': '7 5',
            opacity: 0.85,
            'pointer-events': 'none'
          }));
        }
      }

      if (s.showPoints) {
        validPts.forEach((p, pi) => {
          const px = mapX(p.x);
          const py = mapY(p.y);
          if (px < x0 - 6 || px > x1 + 6 || py < y0 - 6 || py > y1 + 6) return;
          xyDrawMarker(markerLayer, px, py, s.pointRadius, s.pointShape, s.color, {
            class: 'xy-pt',
            'data-series-idx': String(s.idx),
            'data-pt-idx': String(p.idx != null ? p.idx : pi),
            'data-x': String(p.x),
            'data-y': String(p.y),
            ...(p.label ? { 'data-label': p.label } : {})
          });
          if (s.showVals) {
            const lbl = p.label || `(${formatAxisTick(p.x, xTicks.decimals)} | ${formatAxisTick(p.y, yTicks.decimals)})`;
            const xyLy = py < y0 + 36 ? py + 26 : py - 15;
            chartVlab(svg, px, xyLy, lbl, pi + s.idx * 10, {
              pill: true,
              pillColor: s.color,
              fontSize: 15,
              minY: y0 + 22,
              maxY: y1 - 12
            });
          }
        });
      }
    }
  });

  if (firstErr) {
    chartTxt(svg, (x0 + x1) / 2, (y0 + y1) / 2, 'Formelfehler: ' + firstErr, 'middle', '#f87171', 15);
  }

  // Kompakte interne Legende unten rechts / oberhalb wenn Mehrserie oder Regression
  const legItems = [];
  computed.forEach((it) => {
    const s = it.series;
    const regTxt = it.reg ? ` · ${it.reg.label}` : '';
    legItems.push({ idx: s.idx, name: s.name + regTxt, color: s.color, hidden: s.hidden, hasReg: s.regression });
  });
  if (legItems.length > 1 || legItems.some((l) => l.hidden || l.hasReg || l.name.includes('R\u00b2='))) {
    let curLx = x0;
    const ly = 456;
    legItems.forEach((li) => {
      const gLeg = S('g', {
        class: 'chart-leg-item',
        'data-series-toggle': String(li.idx),
        opacity: li.hidden ? 0.38 : 1
      });
      gLeg.appendChild(S('rect', { x: curLx, y: ly - 11, width: 13, height: 13, rx: 3, fill: li.color }));
      const txt = chartTxt(svg, curLx + 19, ly, li.name, 'start', VLAB, 15, 600);
      gLeg.appendChild(txt);
      svg.appendChild(gLeg);
      curLx += Math.min(300, Math.max(115, li.name.length * 8.4 + 36));
    });
  }

  const meta = { x0, x1, y0, y1, xMin, xMax, yMin, yMax, xLog, yLog, xDec: xTicks.decimals, yDec: yTicks.decimals };
  svg.__xyMeta = meta;
  svg.__plotMeta = meta;
  svg.__xySampledSeries = computed
    .filter((it) => !it.series.hidden)
    .map((it) => ({
      idx: it.series.idx,
      name: it.series.name,
      color: it.series.color,
      mode: it.series.mode,
      pts: it.series.mode === 'formula'
        ? (Array.isArray(it.points) ? it.points : (Array.isArray(it.segments) ? it.segments.flat() : []))
        : it.series.points
    }));
  if (svg.dataset) svg.dataset.xyMeta = JSON.stringify(meta);

  return svg;
}

/* ------------------------------------------------- Modularer Layer-Baukasten & neue Diagrammtypen */

function normalizeCartesianSeries(cfg, defaultType = 'line') {
  cfg = cfg || {};
  let labels = Array.isArray(cfg.labels) ? cfg.labels.slice()
    : (Array.isArray(cfg.categories) ? cfg.categories.slice() : null);

  let rawSeries = [];
  if (Array.isArray(cfg.series) && cfg.series.length) {
    rawSeries = cfg.series;
    if (!labels) {
      const mx = rawSeries.reduce((m, s) => Math.max(m, Array.isArray(s?.values) ? s.values.length : 0), 0);
      labels = Array.from({ length: mx }, (_, i) => `K${i + 1}`);
    }
  } else if (cfg.bars || cfg.line) {
    if (!labels) labels = [];
    if (cfg.bars) {
      rawSeries.push({
        name: cfg.bars.name || 'Balken',
        type: 'bar',
        axis: 'left',
        values: cfg.bars.values || [],
        color: cfg.bars.color || CHART_PALETTE[0],
        showVals: true
      });
    }
    if (cfg.line) {
      rawSeries.push({
        name: cfg.line.name || 'Linie',
        type: 'line',
        axis: 'right',
        values: cfg.line.values || [],
        color: cfg.line.color || CHART_PALETTE[3],
        showVals: true
      });
    }
  } else if (Array.isArray(cfg.data)) {
    labels = cfg.data.map((d, i) => (d && d.label != null ? String(d.label) : `Punkt ${i + 1}`));
    rawSeries = [{
      name: cfg.name || cfg.title || 'Wert',
      type: defaultType,
      axis: 'left',
      values: cfg.data.map((d) => Number(d && (d.value != null ? d.value : d.v)) || 0),
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      smooth: Boolean(cfg.smooth)
    }];
  } else if (Array.isArray(cfg.values)) {
    if (!labels) labels = cfg.values.map((_, i) => `Punkt ${i + 1}`);
    rawSeries = [{
      name: cfg.name || cfg.title || 'Wert',
      type: defaultType,
      axis: 'left',
      values: cfg.values,
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      smooth: Boolean(cfg.smooth)
    }];
  } else {
    labels = labels || [];
  }

  const validTypes = new Set(['bar', 'stackedBar', 'shareBar', 'line', 'area', 'step', 'scatter']);
  const series = rawSeries.map((s, idx) => {
    s = s || {};
    const t = validTypes.has(s.type) ? s.type : defaultType;
    return {
      idx,
      name: s.name || `Layer ${idx + 1}`,
      type: t,
      axis: s.axis === 'right' ? 'right' : 'left',
      values: Array.isArray(s.values) ? s.values : (Array.isArray(s.data) ? s.data : []),
      color: s.color || CHART_PALETTE[idx % CHART_PALETTE.length],
      lineStyle: resolveLineStyle(s.lineStyle || s.dashed ? s : cfg),
      dashed: Boolean(s.dashed),
      smooth: s.smooth != null ? Boolean(s.smooth) : Boolean(cfg.smooth),
      showVals: s.showVals !== undefined ? Boolean(s.showVals) : (t === 'line' || t === 'area' || t === 'bar' || t === 'step'),
      hidden: Boolean(s.hidden),
      w: Number(s.w) > 0 ? Number(s.w) : (Number(cfg.w) > 0 ? Number(cfg.w) : 3.2)
    };
  });
  return { labels, series };
}

function computeAxisDomain(seriesList, catCount, minOverride, maxOverride, opts = {}) {
  const stackedSum = Boolean(opts.stackedSum);
  const stackedArea = Boolean(opts.stackedArea);
  const hasMin = minOverride != null && minOverride !== '' && isFinite(Number(minOverride));
  const hasMax = maxOverride != null && maxOverride !== '' && isFinite(Number(maxOverride));
  const vals = [];

  for (let i = 0; i < catCount; i++) {
    let stackBarSum = 0;
    let stackAreaSum = 0;
    let hasStackBar = false;
    let hasStackArea = false;
    seriesList.forEach((s) => {
      if (s.hidden) return;
      const num = Number(s.values && s.values[i]);
      if (!isFinite(num)) return;
      if (s.type === 'stackedBar' || (stackedSum && s.type === 'bar')) {
        stackBarSum += Math.max(0, num);
        hasStackBar = true;
      } else if (stackedArea && s.type === 'area') {
        stackAreaSum += Math.max(0, num);
        hasStackArea = true;
      } else {
        vals.push(num);
      }
    });
    if (hasStackBar) vals.push(stackBarSum);
    if (hasStackArea) vals.push(stackAreaSum);
  }

  return resolveAxisScale(vals, minOverride, maxOverride, { step: opts.step, tickCount: opts.tickCount });
}

function buildStepPath(pts) {
  if (!pts.length) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const midX = ((pts[i - 1][0] + pts[i][0]) / 2).toFixed(1);
    d += ` H ${midX} V ${pts[i][1].toFixed(1)} H ${pts[i][0].toFixed(1)}`;
  }
  return d;
}

function renderCartesianLayers(svg, labels, series, cfg, opts = {}) {
  const n = Math.max(labels.length, 1);
  const visible = series.filter((s) => !s.hidden);
  const leftList = visible.filter((s) => s.axis !== 'right');
  const rightList = visible.filter((s) => s.axis === 'right');
  const hasRight = rightList.length > 0;
  const title = cfg.title || '';
  const showHeader = Boolean(opts.showAxisHeader && (title || visible.length > 0));

  const x0 = PLOT.x0;
  const x1 = PLOT.x1;
  const y0 = showHeader ? 54 : PLOT.y0;
  const y1 = PLOT.y1;

  if (showHeader) {
    if (title) {
      chartTxt(svg, x0, 26, title, 'start', VLAB, 18, 700);
    } else {
      let lx = x0;
      leftList.slice(0, 3).forEach((s) => {
        const isLineT = s.type === 'line' || s.type === 'area' || s.type === 'step';
        if (isLineT) {
          const ld = resolveLineDasharray(s);
          svg.appendChild(S('line', {
            x1: lx, y1: 19, x2: lx + 18, y2: 19,
            stroke: s.color, 'stroke-width': 3, 'stroke-linecap': 'round',
            ...(ld ? { 'stroke-dasharray': ld } : {})
          }));
        } else {
          svg.appendChild(S('rect', { x: lx, y: 13, width: 12, height: 12, rx: 3, fill: s.color }));
        }
        const sUnit = s.unit != null ? s.unit : cfg.unitLeft;
        const lbl = s.name + (sUnit && !String(s.name || '').includes('(') ? ` (${sUnit})` : '');
        chartTxt(svg, lx + (isLineT ? 24 : 18), 24, lbl, 'start', VLAB, 14, 600);
        lx += Math.min(235, Math.max(88, lbl.length * 8 + 34));
      });
    }
    if (hasRight) {
      let rx = x1;
      rightList.slice(0, 2).reverse().forEach((s) => {
        const isLineT = s.type === 'line' || s.type === 'area' || s.type === 'step';
        const sUnit = s.unit != null ? s.unit : (isLineT ? cfg.unitRight : '');
        const lbl = s.name + (sUnit && !String(s.name || '').includes('(') ? ` (${sUnit})` : '');
        const ld = resolveLineDasharray(s);
        chartTxt(svg, rx - 26, 24, lbl, 'end', VLAB, 14, 600);
        if (isLineT) {
          svg.appendChild(S('line', {
            x1: rx - 20, y1: 19, x2: rx - 2, y2: 19,
            stroke: s.color, 'stroke-width': 3, 'stroke-linecap': 'round',
            ...(ld ? { 'stroke-dasharray': ld } : {})
          }));
        } else {
          svg.appendChild(S('rect', { x: rx - 16, y: 13, width: 12, height: 12, rx: 3, fill: s.color }));
        }
        rx -= Math.min(235, Math.max(88, lbl.length * 8 + 38));
      });
    }
  }

  const leftDom = computeAxisDomain(
    leftList.length ? leftList : visible,
    labels.length,
    cfg.yMin ?? cfg.minLeft ?? cfg.min,
    cfg.yMax ?? cfg.maxLeft ?? cfg.max,
    { stackedArea: opts.stackedArea, step: cfg.yStep, tickCount: cfg.yTicks }
  );
  const rightDom = hasRight
    ? computeAxisDomain(rightList, labels.length, cfg.y2Min ?? cfg.minRight, cfg.y2Max ?? cfg.maxRight, { stackedArea: false, step: cfg.y2Step, tickCount: cfg.y2Ticks || cfg.yTicks })
    : leftDom;

  const spanL = (leftDom.max - leftDom.min) || 1;
  const spanR = (rightDom.max - rightDom.min) || 1;
  const mapLeftY = (v) => y1 - (y1 - y0) * ((v - leftDom.min) / spanL);
  const mapRightY = (v) => y1 - (y1 - y0) * ((v - rightDom.min) / spanR);
  const mapY = (s, v) => (s.axis === 'right' && hasRight ? mapRightY(v) : mapLeftY(v));
  const showGrid = cfg.yGrid !== false;

  leftDom.ticksInfo.ticks.forEach((tv) => {
    const py = mapLeftY(tv);
    if (py < y0 - 2 || py > y1 + 2) return;
    const isZero = Math.abs(tv) < spanL * 1e-6 && leftDom.min < 0 && leftDom.max > 0;
    if (showGrid || isZero) {
      svg.appendChild(S('line', {
        x1: x0, y1: py, x2: x1, y2: py,
        stroke: isZero ? AXTXT : GRID,
        'stroke-width': isZero ? 1.5 : 1,
        opacity: isZero ? 0.7 : 1
      }));
    }
    chartTxt(svg, x0 - 12, py + 6, formatAxisTick(tv, leftDom.ticksInfo.decimals), 'end', isZero ? VLAB : AXTXT, 16, 600);
  });

  if (hasRight) {
    rightDom.ticksInfo.ticks.forEach((tv, ri) => {
      const py = mapRightY(tv);
      if (py < y0 - 2 || py > y1 + 2) return;
      const u = cfg.unitRight && ri === rightDom.ticksInfo.ticks.length - 1 ? ' ' + cfg.unitRight : '';
      chartTxt(svg, x1 + 14, py + 6, formatAxisTick(tv, rightDom.ticksInfo.decimals) + u, 'start', AXTXT, 16, 600);
    });
  }

  svg.appendChild(S('line', { x1: x0, y1, x2: x1, y2: y1, stroke: AXTXT, 'stroke-width': 1.5 }));
  renderAxisTitles(svg, cfg, { x0, x1, y0, y1 });
  const slot = (x1 - x0) / n;
  labels.forEach((lb, i) => {
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });

  // 1) Stacked Bar Layer (strikt pro Achse gestapelt, damit Y-Links & Y-Rechts nie gemischt werden)
  const stackedLeft = visible.filter((s) => s.type === 'stackedBar' && s.axis !== 'right');
  const stackedRight = visible.filter((s) => s.type === 'stackedBar' && s.axis === 'right');
  const groupedBarsList = visible.filter((s) => s.type === 'bar');
  const shareBars = visible.filter((s) => s.type === 'shareBar');
  const stackGroupCount = (stackedLeft.length ? 1 : 0) + (stackedRight.length ? 1 : 0);
  const barGroupCount = groupedBarsList.length + stackGroupCount;
  const primaryBarBoxes = Array.from({ length: labels.length }, () => null);
  const comboColLabels = Array.from({ length: n }, () => []);
  const comboOffsets = cfg.labelOffsets && typeof cfg.labelOffsets === 'object' ? cfg.labelOffsets : {};

  const drawStackedGroup = (stackList, groupIdx, isRightAxis) => {
    if (!stackList.length) return;
    const bw = Math.min((slot * 0.72) / Math.max(barGroupCount, 1), 104);
    const groupOffset = barGroupCount === 1 ? (slot - bw) / 2 : slot * 0.14 + groupIdx * bw;
    for (let i = 0; i < labels.length; i++) {
      let cum = 0;
      let lastTop = y1;
      const bx = x0 + slot * i + groupOffset;
      stackList.forEach((s) => {
        const v = Math.max(0, Number(s.values[i]) || 0);
        if (v <= 0) return;
        const yBot = mapY(s, cum);
        cum += v;
        const yTop = mapY(s, cum);
        const h = Math.max(yBot - yTop, 2);
        lastTop = yTop;
        svg.appendChild(S('rect', {
          class: 'cbar', x: bx + 1, y: yTop, width: Math.max(bw - 2, 2), height: h,
          rx: 3, fill: s.color, style: '--i:' + (i * stackList.length + s.idx),
          'data-series-idx': String(s.idx), 'data-pt-idx': String(i),
          'data-label': String(labels[i] ?? ''), 'data-y': String(v)
        }));
      });
      if (!isRightAxis && cum > 0 && !primaryBarBoxes[i]) {
        primaryBarBoxes[i] = { x: bx + 1, w: Math.max(bw - 2, 2), baseVal: cum, s: stackList[0] };
      }
      if (cum > 0 && cfg.showVals !== false && stackList.some((s) => s.showVals !== false)) {
        const rawU = isRightAxis ? cfg.unitRight : cfg.unitLeft;
        const u = rawU ? ' ' + rawU : '';
        const key = `${stackList[0].idx}:${i}`;
        comboColLabels[i].push({
          x: bx + bw / 2,
          dotY: lastTop + 8,
          text: formatAxisTick(cum, 0) + u,
          color: stackList[0].color,
          fontSize: n >= 8 ? 14 : 16,
          i: i + stackList[0].idx * 8,
          key,
          offset: comboOffsets[key] || null
        });
      }
    }
  };
  let nextStackGroup = 0;
  if (stackedLeft.length) drawStackedGroup(stackedLeft, nextStackGroup++, false);
  if (stackedRight.length) drawStackedGroup(stackedRight, nextStackGroup++, true);

  // 2) Grouped Bar Layer
  const barTopsPerSlot = Array.from({ length: labels.length }, () => []);
  if (groupedBarsList.length) {
    const startIdx = stackGroupCount;
    const bw = Math.min((slot * 0.74) / Math.max(barGroupCount, 1), 98);
    const totalW = bw * barGroupCount;
    const basePad = (slot - totalW) / 2;
    groupedBarsList.forEach((s, gi) => {
      const posIdx = startIdx + gi;
      const zeroPx = Math.max(y0, Math.min(y1, mapY(s, 0)));
      for (let i = 0; i < labels.length; i++) {
        const v = Number(s.values[i]) || 0;
        const vy = mapY(s, v);
        const yTop = Math.min(vy, zeroPx);
        const h = Math.max(Math.abs(zeroPx - vy), v !== 0 ? 2 : 0);
        const bx = x0 + slot * i + basePad + posIdx * bw;
        svg.appendChild(S('rect', {
          class: 'cbar', x: bx + 1, y: yTop, width: Math.max(bw - 2, 2), height: h,
          rx: 4, fill: s.color, style: '--i:' + (i * groupedBarsList.length + gi),
          'data-series-idx': String(s.idx), 'data-pt-idx': String(i),
          'data-label': String(labels[i] ?? ''), 'data-y': String(v)
        }));
        if (gi === 0 && v > 0 && !primaryBarBoxes[i]) {
          primaryBarBoxes[i] = { x: bx + 1, w: Math.max(bw - 2, 2), baseVal: v, s };
        }
        barTopsPerSlot[i].push({ cx: bx + bw / 2, yTop, h, v, s });
      }
    });
  }

  // 2b) Davon-Anteil Layer (shareBar): hebt Teilmenge im Hauptbalken hervor, ohne doppelt zu zaehlen
  if (shareBars.length) {
    const fallbackBw = Math.min(slot * 0.56, 98);
    for (let i = 0; i < labels.length; i++) {
      let usedTop = 0;
      const box = primaryBarBoxes[i];
      shareBars.forEach((s) => {
        const v = Math.max(0, Number(s.values[i]) || 0);
        if (v <= 0) return;
        const bx = box ? box.x : (x0 + slot * i + (slot - fallbackBw) / 2);
        const bw = box ? box.w : fallbackBw;
        let yTop;
        let yBot;
        if (box && box.baseVal > 0) {
          const topVal = Math.max(0, box.baseVal - usedTop);
          const botVal = Math.max(0, topVal - v);
          yTop = mapY(box.s, topVal);
          yBot = mapY(box.s, botVal);
          usedTop += v;
        } else {
          yBot = mapY(s, 0);
          yTop = mapY(s, v);
        }
        const h = Math.max(yBot - yTop, 2);
        svg.appendChild(S('rect', {
          class: 'cbar share-bar', x: bx, y: yTop, width: bw, height: h,
          rx: 3, fill: s.color, style: '--i:' + (i * shareBars.length + s.idx),
          'data-series-idx': String(s.idx), 'data-pt-idx': String(i),
          'data-label': String(labels[i] ?? ''), 'data-y': String(v)
        }));
        if (cfg.showVals !== false && s.showVals !== false && (h >= 12 || cfg.labelPositions?.[`${s.idx}:${i}`])) {
          const dec = Math.abs(v % 1) > 1e-6 ? 1 : 0;
          const key = `${s.idx}:${i}`;
          comboColLabels[i].push({
            x: bx + bw / 2,
            dotY: yTop + h / 2,
            text: nf(v, dec),
            color: s.color,
            pill: true,
            fontSize: 12.5,
            i: i + s.idx * 8,
            key,
            offset: comboOffsets[key] || null
          });
        }
      });
    }
  }

  // 3) Area / Line / Step / Scatter Layers
  const lineLike = visible.filter((s) => s.type === 'area' || s.type === 'line' || s.type === 'step' || s.type === 'scatter');
  const computedLinePts = [];
  const cumArea = labels.map(() => 0);

  lineLike.forEach((s) => {
    const pts = [];
    const basePts = [];
    for (let i = 0; i < labels.length; i++) {
      const rawV = Number(s.values[i]) || 0;
      const effV = (opts.stackedArea && s.type === 'area') ? cumArea[i] + Math.max(0, rawV) : rawV;
      const py = Math.max(y0 - 4, Math.min(y1 + 4, mapY(s, effV)));
      const px = x0 + slot * i + slot / 2;
      pts.push([px, py, rawV]);
      if (opts.stackedArea && s.type === 'area') {
        basePts.push([px, Math.max(y0 - 4, Math.min(y1 + 4, mapY(s, cumArea[i])))]);
        cumArea[i] = effV;
      }
    }
    computedLinePts.push({ s, pts, basePts });
  });

  // Bar labels via layoutColumnValueLabels (unterstuetzt labelPos, labelPositions, hiddenLabels & labelOffsets)
  if (groupedBarsList.length) {
    barTopsPerSlot.forEach((barEntries, i) => {
      barEntries.forEach((be) => {
        if (cfg.showVals === false || !be.s.showVals || be.h < 2) return;
        const unit = be.s.axis === 'right' ? (cfg.unitRight || '') : (cfg.unitLeft || cfg.unit || '');
        const dec = Math.abs(be.v % 1) > 1e-6 ? 1 : 0;
        const txt = nf(be.v, dec) + (unit && labels.length <= 5 ? ' ' + unit : '');
        const key = `${be.s.idx}:${i}`;
        const hasExplicitPos = Boolean(cfg.labelPositions?.[key] || cfg.labelPos);
        const lineNearby = !hasExplicitPos && computedLinePts.some((lp) => lp.pts[i] && Math.abs(lp.pts[i][1] - (be.yTop - 13)) < 32);
        const usePill = lineNearby && be.h >= 50;
        comboColLabels[i].push({
          x: be.cx,
          dotY: usePill ? (y1 - 24) : (be.yTop + 8),
          text: txt,
          color: be.s.color,
          pill: usePill,
          fontSize: barGroupCount > 1 ? 14 : (n >= 7 ? 14 : 16),
          i: i + be.s.idx * 8,
          key,
          offset: comboOffsets[key] || null
        });
      });
    });
  }

  // Draw area polygons first, then line strokes, then markers & labels
  computedLinePts.forEach(({ s, pts, basePts }) => {
    if (!pts.length) return;
    if (s.type === 'area' && pts.length >= 2) {
      const topPath = s.smooth
        ? computeSmoothSplinePath(pts, 0.35)
        : ('M ' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L '));
      let dArea;
      if (basePts.length === pts.length) {
        const rev = [...basePts].reverse().map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ');
        dArea = `${topPath} L ${rev} Z`;
      } else {
        const zeroY = Math.max(y0, Math.min(y1, mapY(s, 0)));
        dArea = `${topPath} L ${pts[pts.length - 1][0].toFixed(1)} ${zeroY.toFixed(1)} L ${pts[0][0].toFixed(1)} ${zeroY.toFixed(1)} Z`;
      }
      svg.appendChild(S('path', {
        d: dArea,
        fill: s.color,
        'fill-opacity': opts.stackedArea ? 0.38 : 0.22,
        'data-series-idx': String(s.idx),
        'pointer-events': 'none'
      }));
    }

    if ((s.type === 'line' || s.type === 'area' || s.type === 'step') && pts.length >= 2) {
      const d = s.type === 'step'
        ? buildStepPath(pts)
        : (s.smooth ? computeSmoothSplinePath(pts, 0.35) : ('M ' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L ')));
      svg.appendChild(S('path', {
        d,
        fill: 'none',
        stroke: s.color,
        'data-series-idx': String(s.idx),
        ...lineStrokeAttrs(s, 3.2),
        'pointer-events': 'none'
      }));
    }
  });

  computedLinePts.forEach(({ s, pts }, lIdx) => {
    const unit = s.axis === 'right' ? (cfg.unitRight || '') : (cfg.unitLeft || cfg.unit || '');
    const wantVals = cfg.showVals === false ? false : (cfg.showVals === true ? true : Boolean(s.showVals));
    pts.forEach((p, i) => {
      const v = p[2];
      const markerShape = s.type === 'scatter' ? 'diamond' : 'circle';
      xyDrawMarker(svg, p[0], p[1], s.type === 'scatter' ? 6.5 : 5.5, markerShape, s.color, {
        class: 'xy-pt',
        'data-series-idx': String(s.idx),
        'data-pt-idx': String(i),
        'data-label': String(labels[i] ?? ''),
        'data-y': String(v)
      });
      if (wantVals) {
        const dec = Math.abs(v % 1) > 1e-6 ? 1 : 0;
        const key = `${s.idx}:${i}`;
        comboColLabels[i] = comboColLabels[i] || [];
        comboColLabels[i].push({
          x: p[0],
          dotY: p[1],
          text: nf(v, dec) + (unit ? ' ' + unit : ''),
          color: s.color,
          fontSize: n >= 8 ? 14 : 16,
          i: i + s.idx * 8,
          key,
          offset: comboOffsets[key] || null
        });
      }
    });
  });
  comboColLabels.forEach((entries) => layoutColumnValueLabels(svg, entries, y0, y1, 4, {
    labelPos: cfg.labelPos,
    labelPositions: cfg.labelPositions,
    hiddenLabels: cfg.hiddenLabels,
    labelFontSize: cfg.labelFontSize
  }));

  renderCategoryAnnotations(svg, cfg.annotations, {
    labels,
    x0, x1, y0, y1,
    mapSlotX: (i) => x0 + slot * i + slot / 2,
    mapY: mapLeftY,
    mapRightY: hasRight ? mapRightY : null
  });

  svg.__plotMeta = {
    kind: opts.kind || 'combo',
    x0, x1, y0, y1,
    yMin: leftDom.min,
    yMax: leftDom.max,
    hasRight,
    yRightMin: rightDom.min,
    yRightMax: rightDom.max,
    n
  };
  return svg;
}

/**
 * combo: Modularer Layer-Kombi-Chart (beliebige Kombination aus Balken, Stapel, Linie, Flaeche, Stufe, Punkten).
 */
function combo(cfg) {
  const { labels, series } = normalizeCartesianSeries(cfg, 'line');
  const svg = chartBase(480);
  return renderCartesianLayers(svg, labels, series, cfg || {}, { kind: 'combo', showAxisHeader: true });
}

/**
 * area: Flaechendiagramm (ueberlagert oder gestapelt, optional geglaettet).
 */
function area(cfg) {
  const { labels, series } = normalizeCartesianSeries(cfg, 'area');
  const svg = chartBase(480);
  return renderCartesianLayers(svg, labels, series, cfg || {}, {
    kind: 'area',
    stackedArea: Boolean(cfg && cfg.stacked),
    showAxisHeader: Boolean(cfg && cfg.title)
  });
}

/**
 * radar: Netz- / Polardiagramm fuer mehrdimensionale Vergleiche.
 */
function radar(cfg) {
  cfg = cfg || {};
  const svg = chartBase(480);
  const title = cfg.title || '';
  if (title) chartTxt(svg, 40, 30, title, 'start', VLAB, 19, 700);

  const axes = Array.isArray(cfg.axes) ? cfg.axes
    : (Array.isArray(cfg.labels) ? cfg.labels
      : (Array.isArray(cfg.categories) ? cfg.categories : ['Achse 1', 'Achse 2', 'Achse 3', 'Achse 4', 'Achse 5']));
  const n = Math.max(axes.length, 3);
  const rawSeries = Array.isArray(cfg.series) && cfg.series.length
    ? cfg.series
    : (Array.isArray(cfg.values) ? [{ name: cfg.name || 'Wert', values: cfg.values, color: cfg.color }]
      : [{ name: 'Ist', values: axes.map(() => 60), color: CHART_PALETTE[0] }]);

  const allVals = [];
  rawSeries.forEach((s) => {
    if (s && !s.hidden && Array.isArray(s.values)) {
      s.values.forEach((v) => {
        const num = Number(v);
        if (isFinite(num) && num > 0) allVals.push(num);
      });
    }
  });
  const max = (typeof cfg.max === 'number' && cfg.max > 0)
    ? cfg.max
    : (allVals.length ? Math.ceil(Math.max(...allVals) * 1.1) : 100);

  const cx = rawSeries.length > 1 ? 430 : 620;
  const cy = title ? 256 : 244;
  const r = title ? 156 : 168;
  const rings = 4;

  // Konzentrische Ringe + Achsenstrahlen
  for (let ring = 1; ring <= rings; ring++) {
    const rr = (r * ring) / rings;
    const pts = [];
    for (let i = 0; i < n; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
      pts.push(`${(cx + rr * Math.cos(ang)).toFixed(1)},${(cy + rr * Math.sin(ang)).toFixed(1)}`);
    }
    svg.appendChild(S('polygon', {
      points: pts.join(' '),
      fill: ring === rings ? 'var(--panel, #0f182b)' : 'none',
      'fill-opacity': ring === rings ? 0.25 : 0,
      stroke: GRID,
      'stroke-width': ring === rings ? 1.5 : 1
    }));
    const ringVal = (max * ring) / rings;
    const tTick = S('text', {
      x: cx + 6,
      y: (cy - rr + 5).toFixed(1),
      'text-anchor': 'start',
      fill: AXTXT,
      stroke: BGCOL,
      'stroke-width': 3.5,
      'paint-order': 'stroke',
      'font-size': 13,
      'font-weight': 600
    });
    tTick.textContent = formatAxisTick(ringVal, max <= 5 ? 1 : 0);
    svg.appendChild(tTick);
  }

  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
    const axX = cx + r * Math.cos(ang);
    const axY = cy + r * Math.sin(ang);
    svg.appendChild(S('line', { x1: cx, y1: cy, x2: axX.toFixed(1), y2: axY.toFixed(1), stroke: GRID, 'stroke-width': 1 }));

    const lx = cx + (r + 22) * Math.cos(ang);
    const ly = cy + (r + 22) * Math.sin(ang);
    const cosA = Math.cos(ang);
    const anchor = Math.abs(cosA) < 0.2 ? 'middle' : (cosA > 0 ? 'start' : 'end');
    chartTxt(svg, lx, ly + 5, String(axes[i] ?? `A${i + 1}`), anchor, VLAB, 16, 600);
  }

  rawSeries.forEach((s, si) => {
    if (!s || s.hidden) return;
    const color = s.color || CHART_PALETTE[si % CHART_PALETTE.length];
    const pts = [];
    for (let i = 0; i < n; i++) {
      const val = Math.max(0, Number(s.values && s.values[i]) || 0);
      const frac = Math.min(1, val / max);
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / n;
      pts.push([cx + r * frac * Math.cos(ang), cy + r * frac * Math.sin(ang), val]);
    }
    svg.appendChild(S('polygon', {
      points: pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '),
      fill: color,
      'fill-opacity': 0.22,
      stroke: color,
      'data-series-idx': String(si),
      ...lineStrokeAttrs(s, 3)
    }));
    pts.forEach((p, i) => {
      svg.appendChild(S('circle', {
        class: 'xy-pt',
        cx: p[0].toFixed(1),
        cy: p[1].toFixed(1),
        r: 5.5,
        fill: color,
        stroke: BGCOL,
        'stroke-width': 2,
        'data-series-idx': String(si),
        'data-pt-idx': String(i),
        'data-label': String(axes[i] ?? ''),
        'data-y': String(p[2])
      }));
      if (cfg.showVals || s.showVals) {
        chartVlab(svg, p[0], p[1] - 14, formatAxisTick(p[2], 0), i + si * 8, {
          pill: true,
          pillColor: color,
          fontSize: 14,
          minY: 22,
          maxY: 460
        });
      }
    });
  });

  if (rawSeries.length > 1) {
    const legX = 760;
    const startY = Math.max(90, cy - (rawSeries.length * 42) / 2 + 16);
    rawSeries.forEach((s, si) => {
      const ly = startY + si * 44;
      const color = s?.color || CHART_PALETTE[si % CHART_PALETTE.length];
      const g = S('g', {
        class: 'chart-leg-item',
        'data-series-toggle': String(si),
        opacity: s?.hidden ? 0.38 : 1
      });
      g.appendChild(S('rect', { x: legX, y: ly - 12, width: 16, height: 16, rx: 4, fill: color }));
      g.appendChild(chartTxt(svg, legX + 26, ly + 2, s?.name || `Serie ${si + 1}`, 'start', VLAB, 17, 600));
      const avg = Array.isArray(s?.values) && s.values.length
        ? s.values.reduce((a, b) => a + (Number(b) || 0), 0) / s.values.length
        : 0;
      g.appendChild(chartTxt(svg, 1185, ly + 2, `Ø ${formatAxisTick(avg, 1)}`, 'end', AXTXT, 15, 600));
      svg.appendChild(g);
    });
  }
  return svg;
}

/**
 * bubble: Portfolio- & Blasenmatrix (X, Y, Groesse + optionale Quadranten).
 */
function bubble(cfg) {
  cfg = cfg || {};
  const svg = chartBase(480);
  const title = cfg.title || '';
  const xLabel = cfg.xLabel || cfg.xAxis?.label || '';
  const yLabel = cfg.yLabel || cfg.yAxis?.label || '';
  const x0 = yLabel ? 98 : PLOT.x0;
  const x1 = PLOT.x1;
  const y0 = title ? 56 : 36;
  const y1 = xLabel ? 378 : 404;

  if (title) chartTxt(svg, x0, 28, title, 'start', VLAB, 19, 700);

  const rawItems = Array.isArray(cfg.items) ? cfg.items
    : (Array.isArray(cfg.points) ? cfg.points
      : (Array.isArray(cfg.data) ? cfg.data : []));
  const items = rawItems.map((it, idx) => {
    it = it || {};
    return {
      label: it.label != null ? String(it.label) : (it.name != null ? String(it.name) : `P${idx + 1}`),
      x: Number(it.x) || 0,
      y: Number(it.y != null ? it.y : it.value) || 0,
      size: Math.max(1, Number(it.size != null ? it.size : (it.r != null ? it.r : (it.z != null ? it.z : 20))) || 20),
      color: it.color || CHART_PALETTE[idx % CHART_PALETTE.length],
      highlight: Boolean(it.highlight)
    };
  });

  const xs = items.map((i) => i.x);
  const ys = items.map((i) => i.y);
  const xLo = cfg.xMin != null && isFinite(Number(cfg.xMin)) ? Number(cfg.xMin) : (xs.length ? Math.min(0, ...xs) : 0);
  const xHi = cfg.xMax != null && isFinite(Number(cfg.xMax)) ? Number(cfg.xMax) : (xs.length ? Math.max(...xs) * 1.15 || 10 : 100);
  const yLo = cfg.yMin != null && isFinite(Number(cfg.yMin)) ? Number(cfg.yMin) : (ys.length ? Math.min(0, ...ys) : 0);
  const yHi = cfg.yMax != null && isFinite(Number(cfg.yMax)) ? Number(cfg.yMax) : (ys.length ? Math.max(...ys) * 1.15 || 10 : 100);

  const xTicks = computeNiceTicks(xLo, xHi <= xLo ? xLo + 10 : xHi, 5, { lockBounds: cfg.xMin != null || cfg.xMax != null });
  const yTicks = computeNiceTicks(yLo, yHi <= yLo ? yLo + 10 : yHi, 5, { lockBounds: cfg.yMin != null || cfg.yMax != null });
  const xSpan = (xTicks.max - xTicks.min) || 1;
  const ySpan = (yTicks.max - yTicks.min) || 1;
  const mapX = (xv) => x0 + ((x1 - x0) * (xv - xTicks.min)) / xSpan;
  const mapY = (yv) => y1 - ((y1 - y0) * (yv - yTicks.min)) / ySpan;

  yTicks.ticks.forEach((tv) => {
    const py = mapY(tv);
    svg.appendChild(S('line', { x1: x0, y1: py, x2: x1, y2: py, stroke: GRID, 'stroke-width': 1 }));
    chartTxt(svg, x0 - 12, py + 5, formatAxisTick(tv, yTicks.decimals), 'end', AXTXT, 15, 600);
  });
  xTicks.ticks.forEach((tv) => {
    const px = mapX(tv);
    svg.appendChild(S('line', { x1: px, y1: y0, x2: px, y2: y1, stroke: GRID, 'stroke-width': 1, opacity: 0.7 }));
    chartTxt(svg, px, y1 + 24, formatAxisTick(tv, xTicks.decimals), 'middle', AXTXT, 15, 600);
  });

  if (cfg.quadrants) {
    renderQuadrants(svg, cfg.quadrants, { x0, x1, y0, y1, mapX, mapY });
  }

  if (xLabel) chartTxt(svg, (x0 + x1) / 2, y1 + 48, xLabel, 'middle', AXTXT, 16, 600);
  if (yLabel) {
    const yl = S('text', {
      x: 24, y: (y0 + y1) / 2, 'text-anchor': 'middle', fill: AXTXT, 'font-size': 16, 'font-weight': 600,
      transform: `rotate(-90 24 ${(y0 + y1) / 2})`
    });
    yl.textContent = yLabel;
    svg.appendChild(yl);
  }

  const maxSize = Math.max(...items.map((it) => it.size), 1);
  items.forEach((it, idx) => {
    const px = Math.max(x0 + 18, Math.min(x1 - 18, mapX(it.x)));
    const py = Math.max(y0 + 18, Math.min(y1 - 18, mapY(it.y)));
    const rad = Math.round(16 + Math.sqrt(it.size / maxSize) * 36);
    if (it.highlight) {
      svg.appendChild(S('circle', {
        class: 'bubble-highlight-halo',
        cx: px.toFixed(1),
        cy: py.toFixed(1),
        r: rad + 8,
        fill: 'none',
        stroke: it.color,
        'stroke-width': 2.5,
        'stroke-dasharray': '5 4',
        opacity: 0.9,
        'pointer-events': 'none'
      }));
    }
    svg.appendChild(S('circle', {
      class: 'xy-pt' + (it.highlight ? ' is-highlight' : ''),
      cx: px.toFixed(1),
      cy: py.toFixed(1),
      r: rad,
      fill: it.color,
      'fill-opacity': it.highlight ? 0.46 : 0.34,
      stroke: it.color,
      'stroke-width': it.highlight ? 3.5 : 2.5,
      'data-pt-idx': String(idx),
      'data-label': it.label,
      'data-x': String(it.x),
      'data-y': String(it.y)
    }));
    const ly = py - rad - 12 < y0 + 22 ? py + 5 : py - rad - (it.highlight ? 16 : 10);
    const labelText = (it.highlight ? '\u2605 ' : '') + `${it.label} (${nf(it.size, 0)})`;
    chartVlab(svg, px, ly, labelText, idx, {
      pill: true,
      pillColor: it.color,
      fontSize: it.highlight ? 16 : 15,
      minY: y0 + 20,
      maxY: y1 - 10
    });
  });

  svg.__plotMeta = { kind: 'bubble', x0, x1, y0, y1, xMin: xTicks.min, xMax: xTicks.max, yMin: yTicks.min, yMax: yTicks.max, n: items.length };
  return svg;
}

/**
 * bullet: Zielwert-Bullet (Ist-Balken + Zielmarkierung + Qualitative Leistungszonen).
 */
function bullet(cfg) {
  cfg = cfg || {};
  const rows = Array.isArray(cfg.rows) ? cfg.rows : [];
  const unit = cfg.unit ? ' ' + cfg.unit : '';
  const title = cfg.title || '';
  const svg = chartBase(rows.length > 5 ? 480 : 460);
  if (title) chartTxt(svg, 20, 28, title, 'start', VLAB, 19, 700);

  const x0 = 20;
  const labelW = 220;
  const bx0 = x0 + labelW + 20;
  const bx1 = CW - 230;
  const wMax = bx1 - bx0;
  const topPad = title ? 56 : 42;
  const rh = Math.min(82, Math.floor((420 - topPad) / Math.max(rows.length, 1)));

  rows.forEach((r, i) => {
    r = r || {};
    const val = Number(r.value != null ? r.value : r.v) || 0;
    const target = Number(r.target ?? 0);
    const rowMax = Math.max(1, Number(r.max) || Math.max(val, target, 100) * 1.15);
    const y = topPad + i * rh;
    const barH = Math.max(22, Math.round(rh * 0.44));
    const color = r.color || CHART_PALETTE[i % CHART_PALETTE.length];

    chartTxt(svg, bx0 - 18, y + barH / 2 - 2, r.label || `KPI ${i + 1}`, 'end', VLAB, 17, 600);
    if (r.sub) chartTxt(svg, bx0 - 18, y + barH / 2 + 18, r.sub, 'end', AXTXT, 14);

    // Qualitative Zonen (schwach / mittel / stark)
    const ranges = Array.isArray(r.ranges) && r.ranges.length >= 2
      ? r.ranges
      : [rowMax * 0.55, rowMax * 0.82, rowMax];
    const opacities = [0.55, 0.34, 0.18];
    const sortedR = ranges.slice(0, 3).map((rv) => Math.max(0, Math.min(rowMax, Number(rv) || 0))).sort((a, b) => a - b);
    for (let z = sortedR.length - 1; z >= 0; z--) {
      const zw = wMax * (sortedR[z] / rowMax);
      svg.appendChild(S('rect', {
        x: bx0, y, width: zw, height: barH, rx: 4,
        fill: GRID, opacity: opacities[z] ?? 0.25
      }));
    }

    // Ist-Wert Balken
    const vw = Math.max(4, wMax * Math.min(1, Math.max(0, val / rowMax)));
    const innerH = Math.round(barH * 0.54);
    const innerY = y + Math.round((barH - innerH) / 2);
    svg.appendChild(S('rect', {
      class: 'hrect',
      x: bx0,
      y: innerY,
      width: vw,
      height: innerH,
      rx: 3,
      fill: color,
      style: '--i:' + i,
      'data-pt-idx': String(i),
      'data-label': String(r.label ?? ''),
      'data-y': String(val)
    }));

    // Ziel-Markierung (vertikale Marker-Linie)
    if (isFinite(target) && target > 0) {
      const tx = bx0 + wMax * Math.min(1, target / rowMax);
      svg.appendChild(S('line', {
        x1: tx.toFixed(1), x2: tx.toFixed(1),
        y1: y - 4, y2: y + barH + 4,
        stroke: VLAB, 'stroke-width': 4, 'stroke-linecap': 'round'
      }));
    }

    const diff = val - target;
    const hasTarget = isFinite(target) && target > 0;
    const diffStr = hasTarget
      ? `Ziel: ${nf(target, 0)}${unit} (${diff >= 0 ? '+' : ''}${nf(diff, Math.abs(diff % 1) > 1e-6 ? 1 : 0)})`
      : '';
    const diffColor = diff >= 0 ? 'var(--green, #34d399)' : 'var(--red, #f87171)';
    chartTxt(svg, bx1 + 14, hasTarget ? y + barH / 2 : y + barH / 2 + 6, `${nf(val, 0)}${unit}`, 'start', VLAB, 18, 700);
    if (diffStr) {
      chartTxt(svg, bx1 + 14, y + barH / 2 + 19, diffStr, 'start', diffColor, 14, 700);
    }
  });
  return svg;
}

registerChart('comboBarLine', comboBarLine);
registerChart('combo', combo);
registerChart('lineMulti', lineMulti);
registerChart('groupedBars', groupedBars);
registerChart('hbars', hbars);
registerChart('gauge', gauge);
registerChart('waterfall', waterfall);
registerChart('bar', bar);
registerChart('area', area);
registerChart('donut', donut);
registerChart('pie', pie);
registerChart('line', line);
registerChart('stackedBar', stackedBar);
registerChart('radar', radar);
registerChart('bubble', bubble);
registerChart('bullet', bullet);
registerChart('xyPlot', xyPlot);
