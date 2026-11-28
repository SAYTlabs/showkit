/**
 * @file sheet-engine.js: Zero-Dependency Excel-Rechen- & Tabellen-Engine fuer das Plot-Studio.
 * Unterstuetzt Formeln (=SUM, =AVG, =MIN, =MAX, =COUNT, =MEDIAN, Zellbezuege wie B2:B6),
 * Auto-Fill, Transponieren, Sortieren, Spalten-Umrechnung, Block-Paste & Live-Statistiken.
 * Kompatibel mit dem ESM-Bundler in src/export.js (nur export function).
 */
import { evaluateMathExpr } from './math-expr.js';
import { parseChartNumber, parseDelimitedChartData } from './chart-data.js';

export function colIndexToLetter(idx) {
  let n = Math.max(0, Math.floor(Number(idx) || 0));
  let s = '';
  while (n >= 0) {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  }
  return s;
}

export function letterToColIndex(letters) {
  const clean = String(letters || '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return -1;
  let n = 0;
  for (let i = 0; i < clean.length; i++) {
    n = n * 26 + (clean.charCodeAt(i) - 64);
  }
  return n - 1;
}

export function parseCellRef(ref) {
  const m = String(ref || '').trim().match(/^\$?([A-Za-z]{1,3})\$?(\d+)$/);
  if (!m) return null;
  const col = letterToColIndex(m[1]);
  const excelRow = Number(m[2]);
  if (col < 0 || !Number.isFinite(excelRow) || excelRow < 2) return null;
  return { col, row: excelRow - 2 };
}

export function formatCellRef(rowIdx, colIdx) {
  return `${colIndexToLetter(colIdx)}${Math.max(0, Math.floor(rowIdx)) + 2}`;
}

function roundCalc(v) {
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 1e6) / 1e6;
}

function expandRangeValues(startRef, endRef, resolveNum) {
  const a = parseCellRef(startRef);
  const b = parseCellRef(endRef);
  if (!a || !b) return [];
  const r0 = Math.min(a.row, b.row);
  const r1 = Math.max(a.row, b.row);
  const c0 = Math.min(a.col, b.col);
  const c1 = Math.max(a.col, b.col);
  const vals = [];
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const v = resolveNum(r, c);
      if (v != null && Number.isFinite(v)) vals.push(v);
    }
  }
  return vals;
}

/**
 * Wertet alle Zellen (inkl. `=`-Formeln) eines Mini-Excel-Gitters aus.
 * @param {string[]} headers
 * @param {Array<Array<string|number>>} rawRows
 * @returns {{ valuesRows: string[][], errors: Record<string, string>, rawRows: string[][] }}
 */
export function evaluateSheetGrid(headers, rawRows) {
  const rows = Array.isArray(rawRows) ? rawRows : [];
  const colCount = Math.max(Array.isArray(headers) ? headers.length : 0, rows[0]?.length || 0);
  const normalizedRaw = rows.map((r) => Array.from({ length: colCount }, (_, ci) => String(r?.[ci] ?? '')));
  const cache = new Map();
  const visiting = new Set();
  const errors = {};

  function resolveCell(r, c) {
    if (r < 0 || r >= normalizedRaw.length || c < 0 || c >= colCount) return '';
    const key = `${r}:${c}`;
    if (cache.has(key)) return cache.get(key);
    if (visiting.has(key)) {
      errors[key] = '#ZIRKEL!';
      return '#ZIRKEL!';
    }
    const raw = normalizedRaw[r][c];
    const trimmed = raw.trim();
    if (!trimmed.startsWith('=')) {
      cache.set(key, raw);
      return raw;
    }

    visiting.add(key);
    try {
      let expr = trimmed.slice(1).trim();
      if (!expr) {
        cache.set(key, '');
        return '';
      }
      // Komma als Dezimaltrennzeichen zwischen Ziffern (z.B. 1,5 -> 1.5), aber Funktions-Trenner ';' -> ','
      expr = expr.replace(/;/g, ',').replace(/(\d),(\d)/g, '$1.$2');

      const resolveNum = (rr, cc) => {
        const res = resolveCell(rr, cc);
        if (typeof res === 'string' && res.startsWith('#')) throw new Error(res);
        return parseChartNumber(res);
      };

      // Aggregat-Funktionen mit Bereichen oder Einzelzellen: SUM, AVG/AVERAGE, MIN, MAX, COUNT, MEDIAN
      expr = expr.replace(/\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT|MEDIAN)\s*\(([^()]*)\)/gi, (_m, fnRaw, argsRaw) => {
        const fn = fnRaw.toUpperCase();
        const nums = [];
        String(argsRaw || '').split(',').forEach((part) => {
          const p = part.trim();
          if (!p) return;
          const rangeMatch = p.match(/^(\$?[A-Za-z]{1,3}\$?\d+)\s*:\s*(\$?[A-Za-z]{1,3}\$?\d+)$/);
          if (rangeMatch) {
            nums.push(...expandRangeValues(rangeMatch[1], rangeMatch[2], resolveNum));
          } else if (/^\$?[A-Za-z]{1,3}\$?\d+$/.test(p)) {
            const ref = parseCellRef(p);
            if (ref) {
              const v = resolveNum(ref.row, ref.col);
              if (v != null && Number.isFinite(v)) nums.push(v);
            }
          } else {
            const n = Number(p);
            if (Number.isFinite(n)) nums.push(n);
          }
        });
        if (fn === 'COUNT') return String(nums.length);
        if (!nums.length) return '0';
        if (fn === 'SUM') return String(roundCalc(nums.reduce((a, b) => a + b, 0)));
        if (fn === 'AVG' || fn === 'AVERAGE') return String(roundCalc(nums.reduce((a, b) => a + b, 0) / nums.length));
        if (fn === 'MIN') return String(Math.min(...nums));
        if (fn === 'MAX') return String(Math.max(...nums));
        if (fn === 'MEDIAN') {
          const s = [...nums].sort((a, b) => a - b);
          const mid = Math.floor(s.length / 2);
          return String(s.length % 2 ? s[mid] : roundCalc((s[mid - 1] + s[mid]) / 2));
        }
        return '0';
      });

      // Einzelne Zellbezuege aufloesen (z. B. B2, $C$3)
      expr = expr.replace(/\$?([A-Za-z]{1,3})\$?(\d+)\b/g, (full, colL, rowNum, offset) => {
        const prevCh = offset > 0 ? expr[offset - 1] : '';
        const nextCh = expr[offset + full.length] || '';
        if (/[A-Za-z0-9_.]/.test(prevCh) || nextCh === '(') return full;
        const ref = parseCellRef(`${colL}${rowNum}`);
        if (!ref) return full;
        const v = resolveNum(ref.row, ref.col);
        return v != null && Number.isFinite(v) ? String(v) : '0';
      });

      const val = evaluateMathExpr(expr, {});
      if (!Number.isFinite(val)) {
        const errTag = '#FEHLER';
        errors[key] = errTag;
        cache.set(key, errTag);
        return errTag;
      }
      const outStr = String(roundCalc(val));
      cache.set(key, outStr);
      return outStr;
    } catch (err) {
      const msg = String(err?.message || '');
      const tag = msg.startsWith('#') ? msg : '#FEHLER';
      errors[key] = msg || tag;
      cache.set(key, tag);
      return tag;
    } finally {
      visiting.delete(key);
    }
  }

  const valuesRows = normalizedRaw.map((row, ri) => row.map((_, ci) => resolveCell(ri, ci)));
  return { valuesRows, errors, rawRows: normalizedRaw };
}

/**
 * Setzt Muster oder Formeln einer Spalte nach unten fort (Auto-Fill).
 */
export function autoFillColumn(rawRows, colIdx) {
  const rows = (Array.isArray(rawRows) ? rawRows : []).map((r) => [...r]);
  if (rows.length < 2 || colIdx < 0) return rows;

  // Finde letzte ausgefuellte Zelle
  let lastFilled = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i]?.[colIdx] ?? '').trim() !== '') {
      lastFilled = i;
      break;
    }
  }
  if (lastFilled < 0) return rows;

  const srcVal = String(rows[lastFilled][colIdx]).trim();
  const prevVal = lastFilled > 0 ? String(rows[lastFilled - 1]?.[colIdx] ?? '').trim() : '';

  // Fall 1: Formel -> Zeilenbezuege verschieben
  if (srcVal.startsWith('=')) {
    for (let r = lastFilled + 1; r < rows.length; r++) {
      const delta = r - lastFilled;
      rows[r][colIdx] = srcVal.replace(/(\$?)([A-Za-z]{1,3})(\$?)(\d+)\b/g, (full, d1, colL, d2, rowStr) => {
        if (d2 === '$') return full;
        const n = Number(rowStr);
        if (!Number.isFinite(n) || n < 2) return full;
        return `${d1}${colL}${n + delta}`;
      });
    }
    return rows;
  }

  // Fall 2: Zwei Zahlen -> Schrittweite fortsetzen
  const numLast = parseChartNumber(srcVal);
  const numPrev = parseChartNumber(prevVal);
  if (Number.isFinite(numLast) && Number.isFinite(numPrev)) {
    const step = numLast - numPrev;
    for (let r = lastFilled + 1; r < rows.length; r++) {
      rows[r][colIdx] = String(roundCalc(numLast + step * (r - lastFilled)));
    }
    return rows;
  }

  // Fall 3: Prefix + Zahl (z.B. P1, P2 oder Q1, Q2)
  const pmLast = srcVal.match(/^(.*?)(\d+)$/);
  const pmPrev = prevVal.match(/^(.*?)(\d+)$/);
  if (pmLast) {
    const step = (pmPrev && pmPrev[1] === pmLast[1]) ? (Number(pmLast[2]) - Number(pmPrev[2])) : 1;
    const base = Number(pmLast[2]);
    for (let r = lastFilled + 1; r < rows.length; r++) {
      rows[r][colIdx] = `${pmLast[1]}${base + step * (r - lastFilled)}`;
    }
    return rows;
  }

  // Fallback: Wert kopieren
  for (let r = lastFilled + 1; r < rows.length; r++) {
    rows[r][colIdx] = srcVal;
  }
  return rows;
}

/**
 * Tauscht Zeilen und Spalten (Transponieren).
 */
export function transposeGrid(headers, rawRows) {
  const hdrs = Array.isArray(headers) ? headers : [];
  const rows = Array.isArray(rawRows) ? rawRows : [];
  if (!hdrs.length || !rows.length) return { headers: hdrs, rows };

  const newHeaders = [hdrs[0] || 'Kategorie', ...rows.map((r, i) => String(r?.[0] || `Zeile ${i + 1}`))];
  const newRows = [];
  for (let c = 1; c < hdrs.length; c++) {
    newRows.push([String(hdrs[c] || `Serie ${c}`), ...rows.map((r) => String(r?.[c] ?? ''))]);
  }
  return { headers: newHeaders, rows: newRows };
}

/**
 * Sortiert Datenzeilen nach einer bestimmten Spalte (numerisch oder alphabetisch).
 */
export function sortGridByCol(headers, rawRows, valuesRows, colIdx, dir = 'asc') {
  const indexed = (rawRows || []).map((r, i) => ({
    raw: [...r],
    val: valuesRows?.[i]?.[colIdx] ?? r?.[colIdx] ?? ''
  }));
  const sign = dir === 'desc' ? -1 : 1;
  indexed.sort((a, b) => {
    const na = parseChartNumber(a.val);
    const nb = parseChartNumber(b.val);
    if (Number.isFinite(na) && Number.isFinite(nb)) return (na - nb) * sign;
    return String(a.val).localeCompare(String(b.val), 'de', { numeric: true }) * sign;
  });
  return { headers: [...headers], rows: indexed.map((x) => x.raw) };
}

/**
 * Rechnet alle Werte einer Spalte mit einer Schnell-Transformation um.
 */
export function transformColumn(rawRows, valuesRows, colIdx, mode) {
  const rows = (rawRows || []).map((r) => [...r]);
  const nums = rows.map((_, i) => parseChartNumber(valuesRows?.[i]?.[colIdx] ?? rows[i]?.[colIdx]));
  const total = nums.reduce((acc, n) => acc + (Number.isFinite(n) ? Math.abs(n) : 0), 0) || 1;
  const firstNonNull = nums.find((n) => Number.isFinite(n) && n !== 0) ?? 1;
  let running = 0;

  rows.forEach((r, i) => {
    const n = nums[i];
    if (!Number.isFinite(n)) return;
    let out = n;
    if (mode === 'div1000') out = n / 1000;
    else if (mode === 'mul1000') out = n * 1000;
    else if (mode === 'pctShare') out = (n / total) * 100;
    else if (mode === 'index100') out = (n / firstNonNull) * 100;
    else if (mode === 'cumsum') { running += n; out = running; }
    else if (mode === 'round1') out = Math.round(n * 10) / 10;
    r[colIdx] = String(Math.round(out * 100) / 100);
  });
  return rows;
}

/**
 * Fuegt einen kopierten Excel-/CSV-Block ab einer Zielzelle (startRow, startCol) ein.
 */
export function pasteBlockAtCell(headers, rawRows, startRow, startCol, rawText) {
  const parsed = parseDelimitedChartData(rawText);
  // parseDelimitedChartData interpretiert erste Zeile als Header, fuer reines Block-Paste Zeilen direkt parsen
  const lines = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter((l) => l.length > 0);
  if (!lines.length) return { headers: [...headers], rows: rawRows.map((r) => [...r]), pasted: false };
  const delim = lines[0].includes('\t') ? '\t' : (lines[0].includes(';') ? ';' : ',');
  const block = lines.map((l) => l.split(delim).map((c) => c.trim()));
  const blockCols = Math.max(...block.map((b) => b.length), 1);

  const nextHeaders = [...headers];
  while (nextHeaders.length < startCol + blockCols) {
    nextHeaders.push(`Serie ${nextHeaders.length}`);
  }
  const nextRows = rawRows.map((r) => {
    const copy = [...r];
    while (copy.length < nextHeaders.length) copy.push('');
    return copy;
  });
  while (nextRows.length < startRow + block.length) {
    nextRows.push(Array.from({ length: nextHeaders.length }, (_, ci) => (ci === 0 ? `P${nextRows.length + 1}` : '0')));
  }
  let pastedCount = 0;
  block.forEach((bRow, dr) => {
    bRow.forEach((cellVal, dc) => {
      nextRows[startRow + dr][startCol + dc] = cellVal;
      pastedCount += 1;
    });
  });
  return { headers: nextHeaders, rows: nextRows, pasted: parsed ? pastedCount : pastedCount };
}

/**
 * Berechnet Live-Statistiken (Summe, Durchschnitt, Min, Max) fuer eine Spalte.
 */
export function computeColumnStats(valuesRows, colIdx) {
  const nums = [];
  (valuesRows || []).forEach((r) => {
    const n = parseChartNumber(r?.[colIdx]);
    if (n != null && Number.isFinite(n)) nums.push(n);
  });
  if (!nums.length) return null;
  const sum = nums.reduce((a, b) => a + b, 0);
  return {
    count: nums.length,
    sum: roundCalc(sum),
    avg: roundCalc(sum / nums.length),
    min: Math.min(...nums),
    max: Math.max(...nums)
  };
}

/**
 * Exportiert das Datengitter als sauberes CSV (Semikolon-getrennt).
 */
export function gridToDelimitedCsv(headers, valuesRows) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[;\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    (headers || []).map(esc).join(';'),
    ...(valuesRows || []).map((r) => (r || []).map(esc).join(';'))
  ].join('\n');
}
