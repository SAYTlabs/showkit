/**
 * @file charts.js: Chart-Registry + eingebaute Inline-SVG-Diagramme.
 *
 * chart(kind, cfg) erzeugt ein Inline-SVG aus einem reinen
 * Konfigurationsobjekt; eigene Chart-Typen per registerChart(kind, factory)
 * ohne Framework-Eingriff.
 */

import { S, nf } from './dom.js';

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
const PLOT = { x0: 70, x1: 1170, y0: 28, y1: 392 };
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
function chartGrid(svg, myMax, y0, y1, x0, x1) {
  for (let j = 0; j <= 4; j++) {
    const y = y0 + ((y1 - y0) * j) / 4;
    svg.appendChild(S('line', { x1: x0, y1: y, x2: x1, y2: y, stroke: GRID, 'stroke-width': 1 }));
    const val = myMax * (1 - j / 4);
    const t = S('text', { x: x0 - 10, y: y + 5, 'text-anchor': 'end', fill: AXTXT, 'font-size': 14 });
    t.textContent = nf(val, 0);
    svg.appendChild(t);
  }
}

/** Rechter Achsentext (zweiter Massstab, z. B. fuer Linien). */
function chartGridRight(svg, myMax, y0, y1, xRight, dec) {
  for (let j = 0; j <= 4; j++) {
    const y = y0 + ((y1 - y0) * j) / 4;
    const t = S('text', { x: xRight, y: y + 5, 'text-anchor': 'start', fill: AXTXT, 'font-size': 14 });
    t.textContent = nf(myMax * (1 - j / 4), dec);
    svg.appendChild(t);
  }
}

function chartTxt(svg, x, y, str, anchor, fill, fs) {
  const t = S('text', { x, y, 'text-anchor': anchor || 'start', fill: fill || AXTXT, 'font-size': fs || 15 });
  t.textContent = str == null ? '' : str;
  svg.appendChild(t);
  return t;
}

function chartVlab(svg, x, y, str, i) {
  const t = S('text', { x, y, 'text-anchor': 'middle', class: 'vlab', fill: VLAB, 'font-size': 14, style: '--i:' + i });
  t.textContent = str == null ? '' : str;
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
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;

  chartGrid(svg, maxBar, y0, y1, x0, x1, 0);
  chartGridRight(svg, maxLine, y0, y1, x1 + 12, 0);

  const slot = (x1 - x0) / n;
  const bw = Math.min(slot * 0.5, 90);
  labels.forEach((lb, i) => {
    const v = (bars.values && bars.values[i]) || 0;
    const h = Math.max((y1 - y0) * (v / maxBar), v ? 2 : 0);
    const x = x0 + slot * i + (slot - bw) / 2;
    svg.appendChild(S('rect', {
      class: 'cbar', x, y: y1 - h, width: bw, height: h, rx: 5,
      fill: bars.color || 'var(--blue, #38bdf8)', style: '--i:' + i
    }));
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, lb, 'middle');
  });

  const pts = [];
  for (let i = 0; i < n; i++) {
    const v = (line.values && line.values[i]) || 0;
    pts.push([x0 + slot * i + slot / 2, y1 - (y1 - y0) * (v / maxLine)]);
  }
  svg.appendChild(S('polyline', {
    points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
    fill: 'none', stroke: line.color || 'var(--amber, #fbbf24)', 'stroke-width': 3.5,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  }));
  pts.forEach((p, i) => {
    const v = (line.values && line.values[i]) || 0;
    svg.appendChild(S('circle', { cx: p[0], cy: p[1], r: 5, fill: line.color || 'var(--amber, #fbbf24)' }));
    chartVlab(svg, p[0], p[1] - 14, nf(v, 0) + (cfg.unitLine ? ' ' + cfg.unitLine : ''), i);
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
  const myMin = cfg.min || 0;
  const myMaxV = cfg.max || 1;
  const span = (myMaxV - myMin) || 1;
  const svg = chartBase(480);
  const { x0, x1, y0, y1 } = PLOT;

  for (let j = 0; j <= 4; j++) {
    const y = y0 + ((y1 - y0) * j) / 4;
    svg.appendChild(S('line', { x1: x0, y1: y, x2: x1, y2: y, stroke: GRID, 'stroke-width': 1 }));
    chartTxt(svg, x0 - 10, y + 5, nf(myMaxV - span * (j / 4), 0), 'end');
  }

  const slot = (x1 - x0) / n;
  labels.forEach((lb, i) => {
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, lb, 'middle');
  });

  const m = Math.max(series.length, 1);
  series.forEach((s, k) => {
    s = s || {};
    const color = s.color || 'var(--blue, #38bdf8)';
    const pts = [];
    for (let i = 0; i < n; i++) {
      const v = (s.values && s.values[i]) || 0;
      const y = y1 - (y1 - y0) * ((v - myMin) / span);
      pts.push([x0 + slot * i + slot / 2, Math.max(y0 - 8, Math.min(y1 + 4, y))]);
    }
    svg.appendChild(S('polyline', {
      points: pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '),
      fill: 'none', stroke: color, 'stroke-width': s.w || 3,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round'
    }));
    pts.forEach((p, i) => {
      svg.appendChild(S('circle', { cx: p[0], cy: p[1], r: 4, fill: color }));
      if (s.showVals) {
        const v = (s.values && s.values[i]) || 0;
        chartVlab(svg, p[0], p[1] - 12, nf(v, 0) + (cfg.suffix || ''), i + k * 10);
      }
    });
  });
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
      const v = (s.values && s.values[i]) || 0;
      const h = Math.max((y1 - y0) * (v / max), v ? 2 : 0);
      const x = x0 + slot * i + slot * 0.14 + k * bw;
      svg.appendChild(S('rect', {
        class: 'cbar', x: x + 1, y: y1 - h, width: Math.max(bw - 2, 2), height: h,
        rx: 4, fill: s.color || 'var(--blue, #38bdf8)', style: '--i:' + (i * m + k)
      }));
      if (m <= 2) chartVlab(svg, x + bw / 2, y1 - h - 10, fmt(v), i * m + k);
    }
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, lb, 'middle');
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

  const x0 = 20, labelW = 210;
  const bx0 = x0 + labelW + 24;
  const bx1 = CW - 170;
  rows.forEach((r, i) => {
    r = r || {};
    const y = 42 + i * rh;
    const v = r.v || 0;
    const wMax = bx1 - bx0;
    const w = Math.max(wMax * (v / max), v ? 3 : 0);
    const barH = Math.round(rh * 0.4);

    chartTxt(svg, bx0 - 24, y + barH / 2 - 3, r.label, 'end', VLAB, 16);
    if (r.sub) chartTxt(svg, bx0 - 24, y + barH / 2 + 17, r.sub, 'end', AXTXT, 13);

    svg.appendChild(S('rect', { x: bx0, y, width: wMax, height: barH, rx: barH / 2, fill: GRID, opacity: .45 }));
    svg.appendChild(S('rect', {
      class: 'hrect', x: bx0, y, width: w, height: barH, rx: barH / 2,
      fill: r.color || 'var(--blue, #38bdf8)', style: '--i:' + i
    }));
    const t = S('text', { x: bx1 + 12, y: y + barH / 2 + 6, 'text-anchor': 'start', class: 'vlab', fill: VLAB, 'font-size': 16, style: '--i:' + i });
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

  chartTxt(svg, cx, cy - 60, nf(cfg.value, cfg.dec == null ? 0 : cfg.dec) + (cfg.unit ? ' ' + cfg.unit : ''), 'middle', VLAB, 64);
  chartTxt(svg, cx, cy + 14, cfg.label, 'middle', AXTXT, 18);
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
      fill: color, style: '--i:' + i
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

    chartVlab(svg, x + bw / 2, yTop - 10,
      type === 'down' ? '\u2212' + nf(Math.abs(v), 0)
        : type === 'up' ? '+' + nf(Math.abs(v), 0)
        : nf(Math.abs(v), 0), i);
    chartTxt(svg, x + bw / 2, y1 + 26, s.label, 'middle');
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
  const x0 = PLOT.x0, x1 = PLOT.x1, y0 = title ? 48 : PLOT.y0, y1 = PLOT.y1;

  if (title) chartTxt(svg, x0, 26, title, 'start', VLAB, 18);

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
        const vals = s.values || s.data || [];
        const v = Math.max(0, Number(vals[i]) || 0);
        const h = Math.max((y1 - y0) * (v / max), v > 0 ? 2 : 0);
        const x = x0 + slot * i + slot * 0.14 + k * bw;
        const y = y1 - h;
        svg.appendChild(S('rect', {
          class: 'bar', x: x + 1, y, width: Math.max(bw - 2, 2), height: h,
          rx: 4, fill: s.color || CHART_PALETTE[k % CHART_PALETTE.length], style: '--i:' + (i * m + k)
        }));
        if (m <= 2) chartVlab(svg, x + bw / 2, y - 10, fmtVal(Number(vals[i]) || 0), i * m + k);
      }
      chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, lb, 'middle');
    });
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
      fill: it.color, style: '--i:' + i
    }));
    chartVlab(svg, x + bw / 2, y - 10, fmtVal(it.value), i);
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, it.label, 'middle');
  });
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
      style: '--i:' + i
    }));

    if (frac >= 0.06) {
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
      stroke: 'rgba(7,13,26,0.75)',
      'stroke-width': 3,
      'paint-order': 'stroke',
      'font-size': 14,
      'font-weight': 600,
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
        'font-size': 32,
        'font-weight': 700
      });
      t.textContent = String(cLabel);
      svg.appendChild(t);
    }
    if (cSub != null && cSub !== '') {
      chartTxt(svg, cx, cLabel ? cy + 22 : cy + 6, String(cSub), 'middle', AXTXT, 16);
    }
  }

  const lx = 630;
  const rowH = Math.min(40, Math.floor(380 / Math.max(segs.length, 1)));
  const startY = Math.max(70, cy - (segs.length * rowH) / 2 + rowH / 2);
  const dec = cfg.dec == null ? 0 : cfg.dec;
  const unit = cfg.unit ? ' ' + cfg.unit : '';
  segs.forEach((s, i) => {
    const ly = startY + i * rowH;
    if (ly > 460) return;
    svg.appendChild(S('rect', {
      x: lx, y: ly - 11, width: 14, height: 14, rx: 4, fill: s.color
    }));
    chartTxt(svg, lx + 24, ly + 1, s.label || ('Segment ' + (i + 1)), 'start', VLAB, 16);
    const pctNum = Math.round((s.value / total) * 100);
    chartTxt(svg, 1180, ly + 1, nf(s.value, dec) + unit + ' (' + pctNum + ' %)', 'end', AXTXT, 15);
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
      const v = Math.max(0, Number(s.values && s.values[i]) || 0);
      if (v <= 0) return;
      const yBot = y1 - (y1 - y0) * (cum / max);
      cum += v;
      const yTop = y1 - (y1 - y0) * (cum / max);
      const h = Math.max(yBot - yTop, 2);
      lastTop = yTop;
      svg.appendChild(S('rect', {
        class: 'cbar', x, y: yTop, width: bw, height: h,
        rx: 2, fill: s.color, style: '--i:' + (i * Math.max(series.length, 1) + k)
      }));
    });
    chartVlab(svg, x + bw / 2, lastTop - 10, fmtVal(totals[i]), i);
    chartTxt(svg, x0 + slot * i + slot / 2, y1 + 26, lb, 'middle');
  });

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
