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

const CW = 1240;                    // viewBox-Breite
const GRID = '#22304d';             // Gridlinien
const AXTXT = '#93a4bf';            // Achsentexte
const VLAB = '#e6edf7';             // Werte-Labels
const PLOT = { x0: 70, x1: 1170, y0: 28, y1: 392 };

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
      fill: bars.color || '#38bdf8', style: '--i:' + i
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
    fill: 'none', stroke: line.color || '#fbbf24', 'stroke-width': 3.5,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round'
  }));
  pts.forEach((p, i) => {
    const v = (line.values && line.values[i]) || 0;
    svg.appendChild(S('circle', { cx: p[0], cy: p[1], r: 5, fill: line.color || '#fbbf24' }));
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
    const color = s.color || '#38bdf8';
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
        rx: 4, fill: s.color || '#38bdf8', style: '--i:' + (i * m + k)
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

    chartTxt(svg, bx0 - 24, y + barH / 2 - 3, r.label, 'end', '#e6edf7', 16);
    if (r.sub) chartTxt(svg, bx0 - 24, y + barH / 2 + 17, r.sub, 'end', AXTXT, 13);

    svg.appendChild(S('rect', { x: bx0, y, width: wMax, height: barH, rx: barH / 2, fill: GRID, opacity: .45 }));
    svg.appendChild(S('rect', {
      class: 'hrect', x: bx0, y, width: w, height: barH, rx: barH / 2,
      fill: r.color || '#38bdf8', style: '--i:' + i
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
    fill: 'none', stroke: cfg.color || '#38bdf8', 'stroke-width': sw, 'stroke-linecap': 'round',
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
    const color = type === 'base' ? '#64748b'
      : type === 'total' ? '#38bdf8'
      : type === 'down' ? '#f87171'
      : '#34d399';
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

registerChart('comboBarLine', comboBarLine);
registerChart('lineMulti', lineMulti);
registerChart('groupedBars', groupedBars);
registerChart('hbars', hbars);
registerChart('gauge', gauge);
registerChart('waterfall', waterfall);
