/**
 * @file chart-data.js: Pure CSV/Excel-Parser, Tabellen-Adapter & Verknuepfungs-Resolver
 * fuer alle Diagrammtypen (ohne DOM, kompatibel mit src/export.js Bundler).
 */

import { evaluateMathExpr } from './math-expr.js';

const DATA_SERIES_PALETTE = [
  'var(--chart1, var(--blue, #38bdf8))',
  'var(--chart2, var(--purple, #818cf8))',
  'var(--chart3, var(--green, #34d399))',
  'var(--chart4, var(--amber, #fbbf24))',
  'var(--chart5, var(--red, #f472b6))',
  'var(--chart6, var(--slate, #94a3b8))'
];

export function parseChartNumber(raw) {
  if (typeof raw === 'number') return isFinite(raw) ? raw : NaN;
  if (raw == null) return NaN;
  let s = String(raw).trim();
  if (!s || s === '-' || s === '\u2013') return NaN;
  s = s.replace(/\s*(?:EUR|€|%)\s*$/i, '').replace(/\s+/g, '');
  if (!s) return NaN;

  if (/^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^-?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(s)) {
    s = s.replace(/,/g, '');
  } else if (/^-?\d+,\d+$/.test(s)) {
    s = s.replace(',', '.');
  }

  const num = Number(s);
  return isFinite(num) ? num : NaN;
}

function splitDelimitedLine(line, sep) {
  if (sep === '\t') {
    return line.split('\t').map((c) => c.trim());
  }
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQ = !inQ;
      }
    } else if (ch === sep && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function detectDelimiter(lines) {
  const sample = lines.slice(0, 6);
  const candidates = ['\t', ';', ','];
  let best = ';';
  let bestScore = -1;
  candidates.forEach((sep) => {
    const counts = sample.map((ln) => splitDelimitedLine(ln, sep).length);
    const cols = counts[0] || 1;
    if (cols <= 1) return;
    const consistent = counts.every((c) => c === cols) ? 10 : 0;
    const score = cols + consistent + (sep === '\t' ? 2 : sep === ';' ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = sep;
    }
  });
  return bestScore > 0 ? best : '\t';
}

/**
 * Parst CSV/TSV/Excel Copy-Paste Text inkl. deutscher Kommazahlen & Auto-Header-Erkennung.
 * @param {string} rawText
 * @returns {{ delimiter: string, headers: string[], rows: string[][], hasHeader: boolean }}
 */
export function parseDelimitedChartData(rawText) {
  const lines = String(rawText || '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (!lines.length) {
    return { delimiter: ';', headers: [], rows: [], hasHeader: false };
  }

  const delimiter = detectDelimiter(lines);
  const matrix = lines.map((ln) => splitDelimitedLine(ln, delimiter));
  const maxCols = matrix.reduce((mx, r) => Math.max(mx, r.length), 0);
  const norm = matrix.map((r) => {
    const copy = r.slice();
    while (copy.length < maxCols) copy.push('');
    return copy;
  });

  let hasHeader = false;
  if (norm.length >= 2 && maxCols >= 2) {
    const row0Nums = norm[0].slice(1).filter((c) => !isNaN(parseChartNumber(c))).length;
    const row1Nums = norm[1].slice(1).filter((c) => !isNaN(parseChartNumber(c))).length;
    if (row0Nums === 0 && row1Nums > 0) hasHeader = true;
    else if (isNaN(parseChartNumber(norm[0][0])) && !isNaN(parseChartNumber(norm[1][0])) && row0Nums === 0) hasHeader = true;
  }

  const headers = hasHeader
    ? norm[0].map((h, i) => h || `Spalte ${i + 1}`)
    : Array.from({ length: maxCols }, (_, i) => (i === 0 ? 'Label / X' : `Wert ${i}`));
  const rows = hasHeader ? norm.slice(1) : norm;

  return { delimiter, headers, rows, hasHeader };
}

export function stripTableCellText(cell) {
  if (cell && typeof cell === 'object') {
    return String(cell.html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return String(cell ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function cloneJsonSafe(val) {
  return val == null ? val : JSON.parse(JSON.stringify(val));
}

/**
 * Schreibt tabellarische Spalten/Zeilen sauber in die Config eines beliebigen Chart-Typs.
 */
export function applyTabularDataToChartCfg(kind, rawCfg, headers, rows, opts = {}) {
  const cfg = cloneJsonSafe(rawCfg || {});
  const hdrs = Array.isArray(headers) ? headers : [];
  const cleanRows = (Array.isArray(rows) ? rows : []).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
  if (!cleanRows.length) return cfg;

  const colCount = Math.max(2, hdrs.length, cleanRows.reduce((m, r) => Math.max(m, r.length), 0));
  const valColCount = Math.max(1, colCount - 1);
  const numOrZero = (v) => {
    const n = parseChartNumber(v);
    return isFinite(n) ? n : 0;
  };

  if (kind === 'xyPlot') {
    const existing = Array.isArray(cfg.series) ? cfg.series : [];
    const preservedFormulas = opts.preserveFormulas !== false
      ? existing.filter((s) => s && (s.mode === 'formula' || typeof s.expr === 'string' || typeof s.formula === 'string'))
      : [];
    const oldDataSeries = existing.filter((s) => s && s.mode !== 'formula' && typeof s.expr !== 'string' && typeof s.formula !== 'string');

    const newDataSeries = [];
    for (let c = 1; c < colCount; c++) {
      const prev = oldDataSeries[c - 1] || {};
      const pts = [];
      cleanRows.forEach((r, ri) => {
        const xv = parseChartNumber(r[0]);
        const yv = parseChartNumber(r[c]);
        if (isFinite(xv) && isFinite(yv)) {
          pts.push({ x: xv, y: yv });
        } else if (isFinite(yv) && isNaN(xv)) {
          pts.push({ x: ri + 1, y: yv, label: String(r[0] ?? '') });
        }
      });
      newDataSeries.push({
        name: hdrs[c] || prev.name || `Serie ${c}`,
        mode: prev.mode && prev.mode !== 'formula' ? prev.mode : 'scatter',
        color: prev.color || DATA_SERIES_PALETTE[(c - 1) % DATA_SERIES_PALETTE.length],
        regression: Boolean(prev.regression),
        smooth: Boolean(prev.smooth),
        area: prev.mode === 'area' || Boolean(prev.area),
        points: pts
      });
    }
    cfg.series = [...preservedFormulas, ...newDataSeries];
    if (!cfg.xAxis || typeof cfg.xAxis !== 'object') cfg.xAxis = { scale: 'linear' };
    if (opts.setAxisLabels && hdrs[0] && hdrs[0] !== 'Label / X') cfg.xAxis.label = hdrs[0];
    return cfg;
  }

  if (kind === 'bar' || kind === 'line') {
    if (valColCount > 1) {
      const existing = Array.isArray(cfg.series) ? cfg.series : [];
      if (kind === 'bar') {
        cfg.categories = cleanRows.map((r) => String(r[0] ?? ''));
        delete cfg.labels;
      } else {
        cfg.labels = cleanRows.map((r) => String(r[0] ?? ''));
        delete cfg.categories;
      }
      cfg.series = Array.from({ length: valColCount }, (_, idx) => ({
        name: hdrs[idx + 1] || existing[idx]?.name || `Serie ${idx + 1}`,
        color: existing[idx]?.color || DATA_SERIES_PALETTE[idx % DATA_SERIES_PALETTE.length],
        values: cleanRows.map((r) => numOrZero(r[idx + 1]))
      }));
      delete cfg.data;
    } else {
      const existingData = Array.isArray(cfg.data) ? cfg.data : [];
      cfg.data = cleanRows.map((r, ri) => ({
        label: String(r[0] ?? `Punkt ${ri + 1}`),
        value: numOrZero(r[1]),
        ...(existingData[ri]?.color ? { color: existingData[ri].color } : {})
      }));
      delete cfg.series;
      delete cfg.categories;
      delete cfg.labels;
    }
    return cfg;
  }

  if (kind === 'donut' || kind === 'pie') {
    const existingData = Array.isArray(cfg.data) ? cfg.data : [];
    cfg.data = cleanRows.map((r, ri) => ({
      label: String(r[0] ?? `Segment ${ri + 1}`),
      value: Math.max(0, numOrZero(r[1])),
      color: existingData[ri]?.color || DATA_SERIES_PALETTE[ri % DATA_SERIES_PALETTE.length]
    }));
    return cfg;
  }

  if (kind === 'stackedBar' || kind === 'lineMulti' || kind === 'groupedBars' || kind === 'combo' || kind === 'area' || kind === 'radar') {
    const existing = Array.isArray(cfg.series) ? cfg.series : [];
    const cats = cleanRows.map((r) => String(r[0] ?? ''));
    if (kind === 'stackedBar') cfg.categories = cats;
    else if (kind === 'radar') cfg.axes = cats;
    else cfg.labels = cats;

    const allNums = [];
    cfg.series = Array.from({ length: valColCount }, (_, idx) => {
      const vals = cleanRows.map((r) => {
        const v = numOrZero(r[idx + 1]);
        allNums.push(v);
        return v;
      });
      const prev = existing[idx] || {};
      const nextSer = {
        name: hdrs[idx + 1] || prev.name || `Serie ${idx + 1}`,
        color: prev.color || DATA_SERIES_PALETTE[idx % DATA_SERIES_PALETTE.length],
        values: vals
      };
      if (kind === 'lineMulti') nextSer.showVals = prev.showVals !== false;
      if (kind === 'combo') {
        nextSer.type = prev.type || (idx === 0 ? 'bar' : 'line');
        nextSer.axis = prev.axis || (idx > 0 && idx === valColCount - 1 ? 'right' : 'left');
        if (prev.dashed) nextSer.dashed = true;
        if (prev.smooth) nextSer.smooth = true;
        if (prev.showVals !== undefined) nextSer.showVals = prev.showVals;
      }
      if (kind === 'area') {
        nextSer.showVals = prev.showVals !== false;
        if (prev.smooth) nextSer.smooth = true;
      }
      return nextSer;
    });

    if ((kind === 'lineMulti' || kind === 'area') && allNums.length) {
      const lo = Math.min(0, ...allNums);
      const hi = Math.max(...allNums);
      cfg.min = lo < 0 ? Math.floor(lo * 1.1) : 0;
      cfg.max = hi > cfg.min ? Math.ceil(hi * 1.15) : cfg.min + 10;
    } else if (kind === 'groupedBars' && allNums.length) {
      const hi = Math.max(...allNums);
      if (hi > 0) cfg.max = Math.ceil(hi * 1.15);
    } else if (kind === 'radar' && allNums.length) {
      const hi = Math.max(...allNums);
      if (hi > 0) cfg.max = Math.ceil(hi * 1.1);
    }
    return cfg;
  }

  if (kind === 'bubble') {
    const existing = Array.isArray(cfg.items) ? cfg.items : [];
    cfg.items = cleanRows.map((r, ri) => ({
      label: String(r[0] ?? `P${ri + 1}`),
      x: numOrZero(r[1]),
      y: valColCount >= 2 ? numOrZero(r[2]) : numOrZero(r[1]),
      size: valColCount >= 3 ? Math.max(1, numOrZero(r[3])) : (existing[ri]?.size || 30),
      color: existing[ri]?.color || DATA_SERIES_PALETTE[ri % DATA_SERIES_PALETTE.length]
    }));
    if (opts.setAxisLabels) {
      if (hdrs[1]) cfg.xLabel = hdrs[1];
      if (hdrs[2]) cfg.yLabel = hdrs[2];
    }
    return cfg;
  }

  if (kind === 'bullet') {
    const oldRows = Array.isArray(cfg.rows) ? cfg.rows : [];
    cfg.rows = cleanRows.map((r, ri) => {
      const val = numOrZero(r[1]);
      const target = valColCount >= 2 ? numOrZero(r[2]) : (oldRows[ri]?.target ?? Math.round(val * 1.1));
      const max = valColCount >= 3 ? Math.max(1, numOrZero(r[3])) : Math.max(val, target, oldRows[ri]?.max || 100);
      return {
        label: String(r[0] ?? `KPI ${ri + 1}`),
        sub: oldRows[ri]?.sub || '',
        value: val,
        target,
        max: Math.ceil(max * 1.1),
        color: oldRows[ri]?.color || DATA_SERIES_PALETTE[ri % DATA_SERIES_PALETTE.length]
      };
    });
    return cfg;
  }

  if (kind === 'comboBarLine') {
    cfg.labels = cleanRows.map((r) => String(r[0] ?? ''));
    const barVals = cleanRows.map((r) => numOrZero(r[1]));
    const lineVals = valColCount >= 2 ? cleanRows.map((r) => numOrZero(r[2])) : barVals.map(() => 0);
    cfg.bars = {
      name: hdrs[1] || cfg.bars?.name || 'Balken',
      color: cfg.bars?.color || '#38bdf8',
      values: barVals
    };
    cfg.line = {
      name: hdrs[2] || cfg.line?.name || 'Linie',
      color: cfg.line?.color || '#fbbf24',
      values: lineVals
    };
    const mxB = Math.max(...barVals, 1);
    const mxL = Math.max(...lineVals, 1);
    cfg.maxBar = Math.ceil(mxB * 1.15);
    cfg.maxLine = Math.ceil(mxL * 1.2);
    return cfg;
  }

  if (kind === 'hbars') {
    const oldRows = Array.isArray(cfg.rows) ? cfg.rows : [];
    cfg.rows = cleanRows.map((r, ri) => ({
      label: String(r[0] ?? `Zeile ${ri + 1}`),
      v: numOrZero(r[1]),
      sub: r[2] != null ? String(r[2]) : (oldRows[ri]?.sub || ''),
      color: oldRows[ri]?.color || DATA_SERIES_PALETTE[ri % DATA_SERIES_PALETTE.length]
    }));
    const mx = Math.max(...cfg.rows.map((r) => r.v), 1);
    cfg.max = Math.ceil(mx * 1.1);
    return cfg;
  }

  if (kind === 'waterfall') {
    cfg.steps = cleanRows.map((r, ri) => {
      const v = numOrZero(r[1]);
      const rawType = String(r[2] ?? '').trim().toLowerCase();
      const type = ['base', 'up', 'down', 'total'].includes(rawType)
        ? rawType
        : (ri === 0 ? 'base' : (v < 0 ? 'down' : 'up'));
      return {
        label: String(r[0] ?? `Schritt ${ri + 1}`),
        v,
        type
      };
    });
    return cfg;
  }

  if (kind === 'gauge') {
    const first = cleanRows[0];
    if (first) {
      const v1 = parseChartNumber(first[1]);
      const v0 = parseChartNumber(first[0]);
      if (isFinite(v1)) {
        cfg.label = String(first[0] || cfg.label || 'Wert');
        cfg.value = v1;
      } else if (isFinite(v0)) {
        cfg.value = v0;
      }
    }
    return cfg;
  }

  return cfg;
}

/**
 * Konvertiert eine bestehende Chart-Config in ein Mini-Excel Raster { headers, rows }.
 * Ueberlagert gespeicherte Zell-Formeln aus cfg.gridFormulas.
 */
export function chartCfgToTabularGrid(kind, cfg) {
  const res = chartCfgToTabularGridRaw(kind, cfg);
  const formulas = cfg && cfg.gridFormulas && typeof cfg.gridFormulas === 'object' ? cfg.gridFormulas : null;
  if (formulas && Array.isArray(res.rows)) {
    Object.entries(formulas).forEach(([k, expr]) => {
      const [rs, cs] = String(k).split(':');
      const r = Number(rs);
      const c = Number(cs);
      if (Number.isInteger(r) && Number.isInteger(c) && res.rows[r] && c >= 0 && c < res.rows[r].length && typeof expr === 'string' && expr.trim().startsWith('=')) {
        res.rows[r][c] = expr;
      }
    });
  }
  return res;
}

function chartCfgToTabularGridRaw(kind, cfg) {
  cfg = cfg || {};
  if (kind === 'xyPlot') {
    const allSeries = Array.isArray(cfg.series) ? cfg.series : [];
    const dataSeries = allSeries.filter((s) => s && s.mode !== 'formula' && typeof s.expr !== 'string' && typeof s.formula !== 'string');
    if (!dataSeries.length) {
      return {
        headers: [cfg.xAxis?.label || 'x', 'Messreihe 1'],
        rows: [['1', '1'], ['2', '2.5'], ['3', '3.2']]
      };
    }
    const maxLen = dataSeries.reduce((mx, s) => Math.max(mx, Array.isArray(s.points) ? s.points.length : 0), 0);
    const headers = [cfg.xAxis?.label || 'x', ...dataSeries.map((s, i) => s.name || `Serie ${i + 1}`)];
    const rows = [];
    for (let r = 0; r < maxLen; r++) {
      const leadPt = dataSeries.find((s) => Array.isArray(s.points) && s.points[r])?.points[r];
      const row = [leadPt ? String(leadPt.x ?? r + 1) : String(r + 1)];
      dataSeries.forEach((s) => {
        const pt = Array.isArray(s.points) ? s.points[r] : null;
        row.push(pt && pt.y != null ? String(pt.y) : '');
      });
      rows.push(row);
    }
    return { headers, rows };
  }

  if ((kind === 'bar' || kind === 'donut' || kind === 'pie' || kind === 'line') && Array.isArray(cfg.data)) {
    return {
      headers: ['Kategorie', cfg.title || 'Wert'],
      rows: cfg.data.map((d) => [String(d?.label ?? ''), String(d?.value ?? d?.v ?? 0)])
    };
  }

  if (kind === 'stackedBar' || kind === 'lineMulti' || kind === 'groupedBars' || kind === 'combo' || kind === 'area' || kind === 'radar' || ((kind === 'bar' || kind === 'line') && Array.isArray(cfg.series))) {
    const cats = cfg.axes || cfg.categories || cfg.labels || [];
    const series = Array.isArray(cfg.series) ? cfg.series : [];
    const headers = [kind === 'radar' ? 'Achse' : 'Kategorie', ...series.map((s, i) => s?.name || `Serie ${i + 1}`)];
    const rows = cats.map((cat, ci) => [
      String(cat ?? ''),
      ...series.map((s) => String((s?.values && s.values[ci]) ?? 0))
    ]);
    return { headers, rows };
  }

  if (kind === 'bubble') {
    const items = Array.isArray(cfg.items) ? cfg.items : (Array.isArray(cfg.points) ? cfg.points : []);
    return {
      headers: ['Name', cfg.xLabel || 'X', cfg.yLabel || 'Y', 'Größe'],
      rows: items.map((it) => [String(it?.label ?? ''), String(it?.x ?? 0), String(it?.y ?? 0), String(it?.size ?? it?.r ?? 20)])
    };
  }

  if (kind === 'bullet') {
    return {
      headers: ['KPI', 'Ist', 'Ziel', 'Max'],
      rows: (cfg.rows || []).map((r) => [String(r?.label ?? ''), String(r?.value ?? r?.v ?? 0), String(r?.target ?? 0), String(r?.max ?? 100)])
    };
  }

  if (kind === 'comboBarLine') {
    const labels = cfg.labels || [];
    const bVals = cfg.bars?.values || [];
    const lVals = cfg.line?.values || [];
    return {
      headers: ['Kategorie', cfg.bars?.name || 'Balken', cfg.line?.name || 'Linie'],
      rows: labels.map((lb, i) => [String(lb ?? ''), String(bVals[i] ?? 0), String(lVals[i] ?? 0)])
    };
  }

  if (kind === 'hbars') {
    return {
      headers: ['Bezeichnung', 'Wert', 'Zusatz'],
      rows: (cfg.rows || []).map((r) => [String(r?.label ?? ''), String(r?.v ?? 0), String(r?.sub ?? '')])
    };
  }

  if (kind === 'waterfall') {
    return {
      headers: ['Schritt', 'Wert', 'Typ'],
      rows: (cfg.steps || []).map((st) => [String(st?.label ?? ''), String(st?.v ?? 0), String(st?.type || 'up')])
    };
  }

  if (kind === 'gauge') {
    return {
      headers: ['Bezeichnung', 'Wert'],
      rows: [[String(cfg.label || 'Zielerreichung'), String(cfg.value ?? 0)]]
    };
  }

  return { headers: ['Label', 'Wert'], rows: [['A', '10'], ['B', '20']] };
}

function mergeChartParamDefaults(baseCfg, ctx) {
  const out = {};
  if (baseCfg && baseCfg.params && typeof baseCfg.params === 'object') {
    Object.assign(out, baseCfg.params);
  }
  if (baseCfg && Array.isArray(baseCfg.controls)) {
    baseCfg.controls.forEach((ctrl) => {
      if (ctrl && typeof ctrl.name === 'string' && ctrl.name && typeof ctrl.value === 'number' && isFinite(ctrl.value)) {
        if (out[ctrl.name] === undefined) out[ctrl.name] = ctrl.value;
      }
    });
  }
  if (ctx && ctx.params && typeof ctx.params === 'object') {
    Object.keys(ctx.params).forEach((k) => {
      const v = Number(ctx.params[k]);
      if (isFinite(v)) out[k] = v;
    });
  }
  return out;
}

function scaleChartNumericValue(val, idx, scaleFactor, valueExpr, params) {
  const num = Number(val);
  if (!isFinite(num)) return val;
  if (valueExpr) {
    const res = evaluateMathExpr(valueExpr, Object.assign({ v: num, x: idx, i: idx }, params));
    return isFinite(res) ? res : num;
  }
  return num * scaleFactor;
}

function applyParamScalingToChartCfg(kind, cfg, params) {
  if (!cfg || typeof cfg !== 'object' || kind === 'xyPlot') return cfg;
  const valueExpr = typeof cfg.valueExpr === 'string' && cfg.valueExpr.trim() ? cfg.valueExpr.trim() : '';
  const scaleKey = typeof cfg.paramScale === 'string' && cfg.paramScale.trim() ? cfg.paramScale.trim() : '';
  const scaleFactor = scaleKey && isFinite(Number(params[scaleKey])) ? Number(params[scaleKey]) : NaN;
  if (!valueExpr && !isFinite(scaleFactor)) return cfg;

  const mult = isFinite(scaleFactor) ? scaleFactor : 1;
  let maxVal = 0;
  const tx = (v, i) => {
    const n = scaleChartNumericValue(v, i, mult, valueExpr, params);
    if (isFinite(n) && Math.abs(n) > maxVal) maxVal = Math.abs(n);
    return n;
  };

  if (Array.isArray(cfg.data)) {
    cfg.data = cfg.data.map((d, i) => {
      if (d && typeof d === 'object') {
        const patch = {};
        if (d.value != null) patch.value = tx(d.value, i);
        if (d.v != null) patch.v = tx(d.v, i);
        if (d.value == null && d.v == null) patch.value = tx(d.value, i);
        return Object.assign({}, d, patch);
      }
      return tx(d, i);
    });
  }
  if (Array.isArray(cfg.segments)) {
    cfg.segments = cfg.segments.map((d, i) => (d && typeof d === 'object'
      ? Object.assign({}, d, { value: tx(d.value != null ? d.value : d.v, i) })
      : tx(d, i)));
  }
  if (Array.isArray(cfg.values)) {
    cfg.values = cfg.values.map((v, i) => tx(v, i));
  }
  if (Array.isArray(cfg.series)) {
    cfg.series = cfg.series.map((s) => {
      if (!s || typeof s !== 'object') return s;
      const copy = Object.assign({}, s);
      if (Array.isArray(copy.values)) copy.values = copy.values.map((v, i) => tx(v, i));
      if (Array.isArray(copy.data)) copy.data = copy.data.map((v, i) => tx(v, i));
      return copy;
    });
  }
  if (Array.isArray(cfg.bars)) {
    cfg.bars = cfg.bars.map((b, i) => (b && typeof b === 'object'
      ? Object.assign({}, b, { v: tx(b.v != null ? b.v : b.value, i) })
      : tx(b, i)));
  } else if (cfg.bars && Array.isArray(cfg.bars.values)) {
    cfg.bars = Object.assign({}, cfg.bars, { values: cfg.bars.values.map((v, i) => tx(v, i)) });
  }
  if (Array.isArray(cfg.lines)) {
    cfg.lines = cfg.lines.map((l) => {
      if (!l || typeof l !== 'object') return l;
      const copy = Object.assign({}, l);
      if (Array.isArray(copy.values)) copy.values = copy.values.map((v, i) => tx(v, i));
      return copy;
    });
  }
  if (cfg.line && Array.isArray(cfg.line.values)) {
    cfg.line = Object.assign({}, cfg.line, { values: cfg.line.values.map((v, i) => tx(v, i)) });
  }
  if (Array.isArray(cfg.rows)) {
    cfg.rows = cfg.rows.map((r, i) => {
      if (!r || typeof r !== 'object') return r;
      const patch = {};
      if (r.v != null) patch.v = tx(r.v, i);
      if (r.value != null) patch.value = tx(r.value, i);
      return Object.assign({}, r, patch);
    });
  }
  if (Array.isArray(cfg.steps)) {
    cfg.steps = cfg.steps.map((st, i) => {
      if (!st || typeof st !== 'object') return st;
      const patch = {};
      if (st.v != null) patch.v = tx(st.v, i);
      if (st.value != null) patch.value = tx(st.value, i);
      return Object.assign({}, st, patch);
    });
  }
  if (Array.isArray(cfg.points)) {
    cfg.points = cfg.points.map((pt, i) => {
      if (!pt || typeof pt !== 'object') return pt;
      const patch = {};
      if (pt.v != null) patch.v = tx(pt.v, i);
      if (pt.value != null) patch.value = tx(pt.value, i);
      return Object.assign({}, pt, patch);
    });
  }
  if ((kind === 'gauge' || kind === 'bullet') && typeof cfg.value === 'number') {
    cfg.value = tx(cfg.value, 0);
  }
  if (kind === 'bullet' && typeof cfg.target === 'number') {
    cfg.target = tx(cfg.target, 0);
  }
  if (typeof cfg.max === 'number' && maxVal > cfg.max && typeof cfg.fixedMax !== 'number') {
    cfg.max = Math.ceil(maxVal * 1.1);
  }
  return cfg;
}

/**
 * Loest bei source.type === 'table' die Daten live aus dem verknuepften table-Modul auf derselben Folie auf
 * und wendet Parameter/Regler-Werte sowie temporaere Sichtbarkeits-Toggles an.
 */
export function resolveChartEffectiveConfig(kind, rawCfg, ctx = {}) {
  const baseCfg = rawCfg || {};
  let effCfg = baseCfg;
  const src = baseCfg.source;

  if (src && typeof src === 'object' && src.type === 'table' && Array.isArray(ctx.modules)) {
    const tables = ctx.modules.filter((m) => m && m.type === 'table');
    if (tables.length) {
      let targetTable = null;
      if (src.tableId === '__first__') {
        targetTable = tables[0];
      } else if (src.tableId) {
        targetTable = tables.find((m) => (m.refId || m.id) === src.tableId) || null;
      }
      if (!targetTable && typeof src.tableIndex === 'number') {
        targetTable = tables[src.tableIndex] || null;
      }
      if (targetTable) {
        const tHeaders = (Array.isArray(targetTable.headers) ? targetTable.headers : []).map(stripTableCellText);
        const tRows = (Array.isArray(targetTable.rows) ? targetTable.rows : []).map((row) =>
          (Array.isArray(row) ? row : []).map(stripTableCellText)
        );
        const colCount = Math.max(tHeaders.length, tRows[0]?.length || 0);
        if (tRows.length && colCount >= 2) {
          const xCol = typeof src.xCol === 'number' && src.xCol >= 0 && src.xCol < colCount ? src.xCol : 0;
          let yCols = Array.isArray(src.yCols) && src.yCols.length
            ? src.yCols.filter((c) => typeof c === 'number' && c >= 0 && c < colCount)
            : [];
          if (!yCols.length) {
            for (let c = 0; c < colCount; c++) {
              if (c === xCol) continue;
              if (tRows.some((r) => isFinite(parseChartNumber(r[c])))) yCols.push(c);
            }
            if (!yCols.length && colCount >= 2) yCols = [xCol === 0 ? 1 : 0];
          }
          const pickedCols = [xCol, ...yCols];
          const subHeaders = pickedCols.map((ci) => tHeaders[ci] || `Spalte ${ci + 1}`);
          const subRows = tRows.map((r) => pickedCols.map((ci) => r[ci] ?? ''));
          effCfg = applyTabularDataToChartCfg(kind, baseCfg, subHeaders, subRows, {
            preserveFormulas: true,
            setAxisLabels: true
          });
        }
      }
    }
  }

  const mergedParams = mergeChartParamDefaults(baseCfg, ctx);
  const hasParams = Object.keys(mergedParams).length > 0;
  const hasOverrides = Boolean(ctx && ctx.seriesHiddenOverrides && typeof ctx.seriesHiddenOverrides === 'object');
  const hasScaling = Boolean(baseCfg.valueExpr || baseCfg.paramScale);

  if (!hasParams && !hasOverrides && !hasScaling) {
    return effCfg;
  }

  const outCfg = effCfg === baseCfg ? cloneJsonSafe(baseCfg) : effCfg;
  if (hasParams) {
    outCfg.params = mergedParams;
  }
  if (hasOverrides && Array.isArray(outCfg.series)) {
    outCfg.series = outCfg.series.map((s, idx) => {
      if (!s || typeof s !== 'object') return s;
      if (Object.prototype.hasOwnProperty.call(ctx.seriesHiddenOverrides, idx)) {
        return Object.assign({}, s, { hidden: Boolean(ctx.seriesHiddenOverrides[idx]) });
      }
      return s;
    });
  }
  if (hasScaling) {
    applyParamScalingToChartCfg(kind, outCfg, mergedParams);
  }
  return outCfg;
}
