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
  'var(--blue, #38bdf8)',
  'var(--purple, #c084fc)',
  'var(--green, #34d399)',
  'var(--amber, #fbbf24)',
  'var(--red, #f87171)',
  'var(--lime, #a3e635)',
  'var(--slate, #64748b)'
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
    svg.appendChild(S('rect', {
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
    }));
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
  const maxBar = cfg.maxBar || 1;
  const maxLine = cfg.maxLine || 1;
  const barColor = bars.color || 'var(--blue, #38bdf8)';
  const lineColor = line.color || 'var(--amber, #fbbf24)';
  const hasHeader = Boolean(bars.name || line.name);
  const svg = chartBase(480);
  const x0 = PLOT.x0, x1 = PLOT.x1, y0 = hasHeader ? 48 : PLOT.y0, y1 = PLOT.y1;

  if (bars.name) {
    svg.appendChild(S('rect', { x: x0, y: 12, width: 13, height: 13, rx: 3, fill: barColor }));
    chartTxt(svg, x0 + 20, 24, bars.name + (cfg.unitBar ? ' (' + cfg.unitBar + ')' : ''), 'start', VLAB, 15, 600);
  }
  if (line.name) {
    const lineLbl = line.name + (cfg.unitLine ? ' (' + cfg.unitLine + ')' : '');
    chartTxt(svg, x1 - 20, 24, lineLbl, 'end', VLAB, 15, 600);
    svg.appendChild(S('circle', { cx: x1 - 7, cy: 18, r: 5.5, fill: lineColor }));
  }

  chartGrid(svg, maxBar, y0, y1, x0, x1, 0);
  chartGridRight(svg, maxLine, y0, y1, x1 + 14, 0, cfg.unitLine || '');

  const slot = (x1 - x0) / n;
  const bw = Math.min(slot * 0.5, 96);
  const barGeom = [];
  labels.forEach((lb, i) => {
    const rawV = bars.values && bars.values[i];
    const v = rawV || 0;
    const h = Math.max((y1 - y0) * (v / maxBar), v ? 2 : 0);
    const x = x0 + slot * i + (slot - bw) / 2;
    const yTop = y1 - h;
    svg.appendChild(S('rect', {
      class: 'cbar', x, y: yTop, width: bw, height: h, rx: 5,
      fill: barColor, style: '--i:' + i
    }));
    barGeom.push({ rawV, v, h, cx: x0 + slot * i + slot / 2, yTop });
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });

  const pts = [];
  for (let i = 0; i < n; i++) {
    const v = (line.values && line.values[i]) || 0;
    pts.push([x0 + slot * i + slot / 2, y1 - (y1 - y0) * (v / maxLine)]);
  }
  svg.appendChild(S('polyline', {
    points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
    fill: 'none', stroke: lineColor, 'stroke-width': 3.5,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  }));

  const lineLabelYs = pts.map((p) => (p[1] - 18 < y0 + 22 ? p[1] + 28 : p[1] - 18));

  if (cfg.showBarVals !== false && n <= 8) {
    barGeom.forEach((bg, i) => {
      if (bg.rawV == null || !isFinite(Number(bg.rawV))) return;
      const numV = Number(bg.rawV);
      const decBar = Math.abs(numV % 1) > 1e-6 ? 1 : 0;
      const barTxt = nf(numV, decBar) + (cfg.unitBar && n <= 5 ? ' ' + cfg.unitBar : '');
      const lineP = pts[i] || [bg.cx, y1];
      const lineLy = lineLabelYs[i] ?? y0;
      let by = bg.yTop - 13;
      const hitsLine = Math.abs(by - lineLy) < 34 || Math.abs(by - lineP[1]) < 26 || by < y0 + 22;
      if (hitsLine) {
        if (bg.h >= 54 && Math.abs((y1 - 20) - lineP[1]) >= 28 && Math.abs((y1 - 20) - lineLy) >= 34) {
          by = y1 - 20;
        } else if (bg.yTop >= y0 + 50 && Math.abs((bg.yTop - 36) - lineLy) >= 30) {
          by = bg.yTop - 14;
        } else {
          return;
        }
      }
      chartVlab(svg, bg.cx, by, barTxt, i, {
        pill: true,
        pillColor: barColor,
        fontSize: n >= 6 ? 14 : 16,
        minY: y0 + 20,
        maxY: y1 - 12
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
    chartVlab(svg, p[0], lineLabelYs[i], nf(v, decLine) + (cfg.unitLine ? ' ' + cfg.unitLine : ''), i, {
      pill: true,
      pillColor: lineColor,
      fontSize: n >= 7 ? 15 : 17,
      minY: y0 + 22,
      maxY: y1 - 12
    });
  });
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
  const myMin = Number.isFinite(Number(cfg.min)) ? Number(cfg.min) : 0;
  const myMaxV = Number.isFinite(Number(cfg.max)) ? Number(cfg.max) : 1;
  const yInfo = computeNiceTicks(myMin, myMaxV, 5, { lockBounds: true });
  const span = (myMaxV - myMin) || 1;
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;

  yInfo.ticks.forEach((tv) => {
    const frac = (tv - myMin) / span;
    const y = y1 - (y1 - y0) * frac;
    const isZero = Math.abs(tv) < span * 1e-6 && myMin < 0 && myMaxV > 0;
    svg.appendChild(S('line', {
      x1: x0, y1: y, x2: x1, y2: y,
      stroke: isZero ? AXTXT : GRID,
      'stroke-width': isZero ? 1.5 : 1,
      opacity: isZero ? 0.65 : 1
    }));
    chartTxt(svg, x0 - 12, y + 6, formatAxisTick(tv, yInfo.decimals), 'end', AXTXT, 16, 600);
  });

  const slot = (x1 - x0) / n;
  labels.forEach((lb, i) => {
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
  });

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
  series.forEach((s, k) => {
    s = s || {};
    if (s.hidden) return;
    const color = s.color || 'var(--blue, #38bdf8)';
    const pts = seriesPts[k] || [];
    svg.appendChild(S('polyline', {
      points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
      fill: 'none', stroke: color, 'stroke-width': s.w || 3,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round'
    }));
    pts.forEach((p, i) => {
      const v = (s.values && s.values[i]) || 0;
      svg.appendChild(S('circle', {
        class: 'xy-pt',
        cx: p[0], cy: p[1], r: 5.5, fill: color,
        stroke: BGCOL, 'stroke-width': 2,
        'data-series-idx': k, 'data-pt-idx': i,
        'data-label': String(labels[i] ?? ''), 'data-y': String(v)
      }));
      if (s.showVals) {
        const valDec = Math.abs(v % 1) > 1e-6 ? Math.max(1, yInfo.decimals) : 0;
        let preferBelow = p[1] < y0 + 36;
        if (!preferBelow && m > 1) {
          const nearbyOther = seriesPts.some((oPts, ok) => ok !== k && oPts[i] && Math.abs(oPts[i][1] - p[1]) < 28 && ok < k);
          if (nearbyOther) preferBelow = true;
        }
        const ly = preferBelow ? p[1] + 28 : p[1] - 18;
        chartVlab(svg, p[0], ly, formatAxisTick(v, valDec) + (cfg.suffix || ''), i + k * 10, {
          pill: true,
          pillColor: color,
          fontSize: n >= 8 ? 14 : 16,
          minY: y0 + 22,
          maxY: y1 - 12
        });
      }
    });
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
  const max = cfg.max || 1;
  const fmt = cfg.fmt || ((v) => nf(v, 0));
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;

  chartGrid(svg, max, y0, y1, x0, x1);

  const slot = (x1 - x0) / n;
  const bw = (slot * 0.72) / m;
  labels.forEach((lb, i) => {
    for (let k = 0; k < series.length; k++) {
      const s = series[k] || {};
      if (s.hidden) continue;
      const v = (s.values && s.values[i]) || 0;
      const h = Math.max((y1 - y0) * (v / max), v ? 2 : 0);
      const x = x0 + slot * i + slot * 0.14 + k * bw;
      svg.appendChild(S('rect', {
        class: 'cbar', x: x + 1, y: y1 - h, width: Math.max(bw - 2, 2), height: h,
        rx: 4, fill: s.color || 'var(--blue, #38bdf8)', style: '--i:' + (i * m + k),
        'data-series-idx': String(k), 'data-pt-idx': String(i),
        'data-label': String(lb ?? ''), 'data-y': String(v)
      }));
      if (m <= 3 && bw >= 26) {
        chartVlab(svg, x + bw / 2, y1 - h - 10, fmt(v), i * m + k, {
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
  const max = cfg.max || 1;
  const frac = Math.min((cfg.value || 0) / max, 1);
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
  let maxV = 0;
  const calc = steps.map((s) => {
    s = s || {};
    const v = s.v || 0;
    let prev, cum;
    if (s.type === 'base' || s.type === 'total') {
      prev = 0; cum = v; run = v;
    } else {
      prev = run; run = run + v; cum = run;
    }
    maxV = Math.max(maxV, Math.abs(prev), Math.abs(cum));
    return { s, v, prev, cum };
  });
  maxV = maxV || 1;
  maxV *= 1.08;
  const y = (val) => y1 - (y1 - y0) * (Math.max(val, 0) / maxV);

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
    let rawMax = 0;
    series.forEach((s) => {
      const vals = (s && (s.values || s.data)) || [];
      for (let i = 0; i < cats.length; i++) {
        const v = Number(vals[i]) || 0;
        if (v > rawMax) rawMax = v;
      }
    });
    const max = (typeof cfg.max === 'number' && cfg.max > 0) ? cfg.max : (rawMax ? rawMax * 1.15 : 1);

    chartGrid(svg, max, y0, y1, x0, x1);
    svg.appendChild(S('line', { x1: x0, y1, x2: x1, y2: y1, stroke: AXTXT, 'stroke-width': 1.5 }));

    const slot = (x1 - x0) / n;
    const bw = (slot * 0.72) / m;
    cats.forEach((lb, i) => {
      for (let k = 0; k < series.length; k++) {
        const s = series[k] || {};
        if (s.hidden) continue;
        const vals = s.values || s.data || [];
        const v = Math.max(0, Number(vals[i]) || 0);
        const h = Math.max((y1 - y0) * (v / max), v > 0 ? 2 : 0);
        const x = x0 + slot * i + slot * 0.14 + k * bw;
        const y = y1 - h;
        svg.appendChild(S('rect', {
          class: 'bar', x: x + 1, y, width: Math.max(bw - 2, 2), height: h,
          rx: 4, fill: s.color || CHART_PALETTE[k % CHART_PALETTE.length], style: '--i:' + (i * m + k),
          'data-series-idx': k, 'data-pt-idx': i, 'data-label': String(lb ?? ''), 'data-y': String(Number(vals[i]) || 0)
        }));
        if (m <= 3 && bw >= 26) {
          chartVlab(svg, x + bw / 2, y - 10, fmtVal(Number(vals[i]) || 0), i * m + k, {
            fontSize: m >= 3 ? 14 : (n >= 6 ? 14 : 16),
            minY: title ? 56 : 24
          });
        }
      }
      chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, lb, 'middle', AXTXT, 16, 600);
    });
    svg.__plotMeta = { kind: 'bar', x0, x1, y0, y1, yMin: 0, yMax: max, n };
    return svg;
  }

  let items = [];
  if (Array.isArray(cfg.data)) {
    items = cfg.data.map((d, i) => {
      d = d || {};
      const val = Number(d.value != null ? d.value : d.v);
      return {
        label: d.label != null ? String(d.label) : '',
        value: isFinite(val) ? val : 0,
        color: d.color || cfg.color || CHART_PALETTE[i % CHART_PALETTE.length]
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
        color: s0.color || cfg.color || CHART_PALETTE[0]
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
        color: (cfg.colors && cfg.colors[i]) || cfg.color || CHART_PALETTE[i % CHART_PALETTE.length]
      };
    });
  }

  const rawMax = items.reduce((mx, it) => Math.max(mx, Math.max(0, it.value)), 0);
  const max = (typeof cfg.max === 'number' && cfg.max > 0) ? cfg.max : (rawMax ? rawMax * 1.15 : 1);

  chartGrid(svg, max, y0, y1, x0, x1);
  svg.appendChild(S('line', { x1: x0, y1, x2: x1, y2: y1, stroke: AXTXT, 'stroke-width': 1.5 }));

  const n = Math.max(items.length, 1);
  const slot = (x1 - x0) / n;
  const bw = Math.min(slot * 0.54, 110);
  items.forEach((it, i) => {
    const v = Math.max(0, it.value);
    const h = Math.max((y1 - y0) * (v / max), v > 0 ? 2 : 0);
    const x = x0 + slot * i + (slot - bw) / 2;
    const y = y1 - h;
    svg.appendChild(S('rect', {
      class: 'bar', x, y, width: bw, height: h, rx: 5,
      fill: it.color, style: '--i:' + i,
      'data-series-idx': 0, 'data-pt-idx': i, 'data-label': String(it.label ?? ''), 'data-y': String(it.value)
    }));
    chartVlab(svg, x + bw / 2, y - 10, fmtVal(it.value), i, {
      fontSize: n >= 8 ? 15 : 17,
      minY: title ? 56 : 24
    });
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 28, it.label, 'middle', AXTXT, 16, 600);
  });
  svg.__plotMeta = { kind: 'bar', x0, x1, y0, y1, yMin: 0, yMax: max, n };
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
    const cLabel = cfg.centerLabel != null ? cfg.centerLabel : cfg.centerText;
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
        w: s.w
      };
    });
  } else if (Array.isArray(cfg.data)) {
    series = [{
      name: cfg.name || cfg.title || 'Wert',
      values: cfg.data.map((d) => Number(d && (d.value != null ? d.value : d.v)) || 0),
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      w: cfg.w || 3
    }];
  } else if (Array.isArray(cfg.values)) {
    series = [{
      name: cfg.name || cfg.title || 'Wert',
      values: cfg.values,
      color: cfg.color || CHART_PALETTE[0],
      showVals: cfg.showVals !== false,
      w: cfg.w || 3
    }];
  } else {
    series = [];
  }

  let allVals = [];
  series.forEach((s) => {
    (s.values || []).forEach((v) => {
      const num = Number(v);
      if (isFinite(num)) allVals.push(num);
    });
  });

  const min = cfg.min != null ? cfg.min : (allVals.length ? Math.min(0, ...allVals) : 0);
  const rawMax = allVals.length ? Math.max(...allVals) : 0;
  const max = cfg.max != null ? cfg.max : (rawMax > min ? rawMax * 1.15 : min + 1);
  const suffix = cfg.suffix != null ? cfg.suffix : (cfg.unit ? ' ' + cfg.unit : '');

  return lineMulti({ labels, series, min, max, suffix });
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
  const rawMax = totals.reduce((mx, v) => Math.max(mx, v), 0);
  const max = (typeof cfg.max === 'number' && cfg.max > 0) ? cfg.max : (rawMax ? rawMax * 1.15 : 1);

  chartGrid(svg, max, y0, y1, x0, x1);
  svg.appendChild(S('line', { x1: x0, y1, x2: x1, y2: y1, stroke: AXTXT, 'stroke-width': 1.5 }));

  const slot = (x1 - x0) / n;
  const bw = Math.min(slot * 0.54, 110);

  categories.forEach((lb, i) => {
    const x = x0 + slot * i + (slot - bw) / 2;
    let cum = 0;
    let lastTop = y1;
    series.forEach((s, k) => {
      if (s && s.hidden) return;
      const v = Math.max(0, Number(s.values && s.values[i]) || 0);
      if (v <= 0) return;
      const yBot = y1 - (y1 - y0) * (cum / max);
      cum += v;
      const yTop = y1 - (y1 - y0) * (cum / max);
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
      dashed: false,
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
          'stroke-width': s.w,
          ...(s.dashed ? { 'stroke-dasharray': '7 5' } : {}),
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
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
          'stroke-width': s.w,
          ...(s.dashed ? { 'stroke-dasharray': '7 5' } : {}),
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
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

registerChart('comboBarLine', comboBarLine);
registerChart('lineMulti', lineMulti);
registerChart('groupedBars', groupedBars);
registerChart('hbars', hbars);
registerChart('gauge', gauge);
registerChart('waterfall', waterfall);
registerChart('bar', bar);
registerChart('donut', donut);
registerChart('pie', pie);
registerChart('line', line);
registerChart('stackedBar', stackedBar);
registerChart('xyPlot', xyPlot);
