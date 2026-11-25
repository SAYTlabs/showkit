/**
 * @file src/import-ooxml.js: Zero-Dependency OOXML Importer fuer Excel (.xlsx)
 * und PowerPoint (.pptx) auf Basis von node:zlib (kein externes npm-Paket).
 *
 * - extractZipEntries(buffer): sicherer ZIP-Reader (STORE + DEFLATE, UTF-8, Zip-Bomb-Guard)
 * - parseXlsxBuffer(buffer, opts): Multi-Sheet Excel -> editierbare ShowKit-Tabellen + Charts
 * - extractXlsxSheetTable(buffer, sheetRef): Tabellen-Extrakt fuer deklaratives $data: "file.xlsx#Sheet"
 * - parsePptxBuffer(buffer, opts): PowerPoint -> native ShowKit-Folien (Titel, Text, Listen, Tabellen, Bilder, Notes)
 */

import zlib from 'node:zlib';
import path from 'node:path';
import { DECK_THEMES } from './wysiwyg/defaults.js';
import { parseChartNumber, applyTabularDataToChartCfg } from './chart-data.js';
import { clampBoxToStage, STAGE_W, STAGE_H } from './sdk/layouts.js';

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LFH_SIG = 0x04034b50;

const IMAGE_MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml'
};

const EXCEL_DATE_FMT_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);

function getDefaultTheme() {
  return JSON.parse(JSON.stringify((DECK_THEMES.find((t) => t.id === 'midnight') || DECK_THEMES[0]).theme));
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function decodeXmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10FFFF && (cp < 0xD800 || cp > 0xDFFF)
        ? String.fromCodePoint(cp)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10FFFF && (cp < 0xD800 || cp > 0xDFFF)
        ? String.fromCodePoint(cp)
        : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function parseXmlAttrs(attrStr) {
  const attrs = {};
  if (!attrStr) return attrs;
  const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr)) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2] != null ? m[2] : m[3]);
  }
  return attrs;
}

function normalizeZipPath(rawName) {
  const cleaned = String(rawName || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('\0')) return null;
  const parts = cleaned.split('/');
  if (parts.some((p) => p === '..')) return null;
  return parts.filter((p) => p && p !== '.').join('/');
}

function resolveRelTarget(partPath, target) {
  const cleanTarget = String(target || '').replace(/\\/g, '/').trim();
  if (!cleanTarget || /^[a-zA-Z]+:\/\//.test(cleanTarget)) return null;
  if (cleanTarget.startsWith('/')) {
    return normalizeZipPath(cleanTarget.slice(1));
  }
  const baseDir = path.posix.dirname(partPath);
  const joined = path.posix.normalize(path.posix.join(baseDir === '.' ? '' : baseDir, cleanTarget));
  return normalizeZipPath(joined);
}

function parseRelsXml(xml) {
  const rels = new Map();
  if (!xml) return rels;
  const re = /<Relationship\b([^>]*)\/?>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    if (attrs.Id && attrs.Target) {
      rels.set(attrs.Id, {
        target: attrs.Target,
        type: attrs.Type || '',
        targetMode: attrs.TargetMode || ''
      });
    }
  }
  return rels;
}

function getRelsPathForPart(partPath) {
  const dir = path.posix.dirname(partPath);
  const base = path.posix.basename(partPath);
  return dir === '.' ? `_rels/${base}.rels` : `${dir}/_rels/${base}.rels`;
}

/**
 * Extrahiert alle Eintraege eines ZIP-Archivs (STORE & DEFLATE) ohne externe Abhaengigkeiten.
 * @param {Buffer|Uint8Array} rawBuf
 * @param {{ maxEntries?: number, maxTotalBytes?: number, maxEntryBytes?: number }} [opts]
 * @returns {Map<string, Buffer>}
 */
export function extractZipEntries(rawBuf, opts = {}) {
  const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf);
  const maxEntries = opts.maxEntries || 1200;
  const maxTotalBytes = opts.maxTotalBytes || 64 * 1024 * 1024;
  const maxEntryBytes = opts.maxEntryBytes || 20 * 1024 * 1024;

  if (buf.length < 22) {
    throw new Error('Ungueltiges ZIP-Archiv (Datei zu klein).');
  }

  let eocdOffset = -1;
  const minOff = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= minOff; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Ungueltiges ZIP-Archiv (End-of-Central-Directory fehlt).');
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  if (totalEntries > maxEntries) {
    throw new Error(`ZIP-Archiv enthaelt zu viele Eintraege (${totalEntries} > ${maxEntries}).`);
  }
  if (cdOffset + cdSize > buf.length) {
    throw new Error('ZIP-Archiv beschaedigt (Central Directory ausserhalb der Dateigrenzen).');
  }

  const entries = new Map();
  let pos = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (pos + 46 > buf.length || buf.readUInt32LE(pos) !== CD_SIG) {
      throw new Error('ZIP-Archiv beschaedigt (ungueltiger Central-Directory-Eintrag).');
    }
    const flags = buf.readUInt16LE(pos + 8);
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localHeaderOffset = buf.readUInt32LE(pos + 42);
    const rawName = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    pos += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith('/')) continue; // Verzeichnis-Eintrag
    const normPath = normalizeZipPath(rawName);
    if (!normPath) continue;

    if ((flags & 1) !== 0) {
      throw new Error(`Verschluesselter ZIP-Eintrag "${normPath}" wird nicht unterstuetzt.`);
    }
    if (compSize > maxEntryBytes || uncompSize > maxEntryBytes) {
      throw new Error(`ZIP-Eintrag "${normPath}" ueberschreitet Groessenlimit.`);
    }
    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== LFH_SIG) {
      throw new Error(`ZIP-Eintrag "${normPath}" hat ungueltigen Local File Header.`);
    }
    const lfNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lfExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buf.length) {
      throw new Error(`ZIP-Eintrag "${normPath}" abgeschnitten.`);
    }

    const compressed = buf.subarray(dataStart, dataEnd);
    let out;
    if (method === 0) {
      if (compSize !== uncompSize) {
        throw new Error(`ZIP-Eintrag "${normPath}" hat inkonsistente STORE-Groesse.`);
      }
      out = Buffer.from(compressed);
    } else if (method === 8) {
      out = zlib.inflateRawSync(compressed, { maxOutputLength: maxEntryBytes });
    } else {
      throw new Error(`Nicht unterstuetzte ZIP-Kompression (${method}) in "${normPath}".`);
    }

    totalUncompressed += out.length;
    if (totalUncompressed > maxTotalBytes) {
      throw new Error('ZIP-Archiv ueberschreitet maximales entpacktes Gesamtvolumen.');
    }
    entries.set(normPath, out);
  }

  return entries;
}

function getEntryText(entries, key) {
  const b = entries.get(key);
  if (!b) return '';
  return b.toString('utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, inner) => escHtml(inner));
}

/* ============================================================================
 * EXCEL (.xlsx) IMPORTER
 * ============================================================================ */

function colLettersToIndex(letters) {
  let idx = 0;
  const upper = String(letters || '').toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    const code = upper.charCodeAt(i);
    if (code < 65 || code > 90) return -1;
    idx = idx * 26 + (code - 64);
  }
  return idx - 1;
}

function formatExcelDateSerial(serial) {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return String(serial);
  // Excel 1900 epoch (adjusting for Excel's 1900 leap-year bug)
  const utcDays = serial > 59 ? serial - 25569 : serial - 25568;
  const dt = new Date(Math.round(utcDays * 86400 * 1000));
  if (Number.isNaN(dt.getTime())) return String(serial);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseXlsxDateStyleIndices(stylesXml) {
  const dateStyleIdxs = new Set();
  if (!stylesXml) return dateStyleIdxs;

  const customDateFmtIds = new Set();
  const numFmtRe = /<numFmt\b([^>]*)\/?>/g;
  let m;
  while ((m = numFmtRe.exec(stylesXml)) !== null) {
    const a = parseXmlAttrs(m[1]);
    const id = parseInt(a.numFmtId || '', 10);
    const code = String(a.formatCode || '').toLowerCase();
    if (Number.isFinite(id) && /[ymd]/.test(code) && !/\[h\]|0\.00/.test(code)) {
      customDateFmtIds.add(id);
    }
  }

  const cellXfsMatch = stylesXml.match(/<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/);
  if (!cellXfsMatch) return dateStyleIdxs;
  const xfRe = /<xf\b([^>]*)(?:\/>|>[\s\S]*?<\/xf>)/g;
  let xfIdx = 0;
  while ((m = xfRe.exec(cellXfsMatch[1])) !== null) {
    const a = parseXmlAttrs(m[1]);
    const fmtId = parseInt(a.numFmtId || '', 10);
    if (EXCEL_DATE_FMT_IDS.has(fmtId) || customDateFmtIds.has(fmtId)) {
      dateStyleIdxs.add(xfIdx);
    }
    xfIdx += 1;
  }
  return dateStyleIdxs;
}

function parseSharedStrings(xml) {
  const strings = [];
  if (!xml) return strings;
  const siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = siRe.exec(xml)) !== null) {
    const inner = m[1];
    const parts = [];
    const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
    let tm;
    while ((tm = tRe.exec(inner)) !== null) {
      parts.push(decodeXmlEntities(tm[1]));
    }
    strings.push(parts.join(''));
  }
  return strings;
}

function formatExcelNumber(rawVal) {
  const n = Number(rawVal);
  if (!Number.isFinite(n)) return String(rawVal);
  const rounded = Math.round(n * 1e10) / 1e10;
  return String(rounded);
}

function parseWorksheetMatrix(sheetXml, sharedStrings, dateStyleIdxs) {
  const rowsMap = new Map();
  let maxRow = -1;
  let maxCol = -1;
  let nextImplicitRow = 0;

  const rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  let rm;
  while ((rm = rowRe.exec(sheetXml)) !== null) {
    const rowAttrs = parseXmlAttrs(rm[1]);
    const rowIdx = rowAttrs.r ? Math.max(0, parseInt(rowAttrs.r, 10) - 1) : nextImplicitRow;
    nextImplicitRow = rowIdx + 1;
    const rowContent = rm[2];

    const cellRe = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    let nextImplicitCol = 0;
    while ((cm = cellRe.exec(rowContent)) !== null) {
      const cAttrs = parseXmlAttrs(cm[1]);
      const cInner = cm[2] || '';
      let colIdx = nextImplicitCol;
      if (cAttrs.r) {
        const refMatch = cAttrs.r.match(/^([A-Za-z]+)(\d+)$/);
        if (refMatch) colIdx = colLettersToIndex(refMatch[1]);
      }
      if (colIdx < 0) continue;
      nextImplicitCol = colIdx + 1;

      const cellType = cAttrs.t || '';
      let val = '';

      if (cellType === 'inlineStr') {
        const parts = [];
        const tRe = /<t(?:\s+[^>]*)?>([\s\S]*?)<\/t>/g;
        let tm;
        while ((tm = tRe.exec(cInner)) !== null) parts.push(decodeXmlEntities(tm[1]));
        val = parts.join('');
      } else {
        const vMatch = cInner.match(/<v(?:\s+[^>]*)?>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          const sIdx = parseInt(rawV, 10);
          val = Number.isFinite(sIdx) && sharedStrings[sIdx] != null ? sharedStrings[sIdx] : '';
        } else if (cellType === 'b') {
          val = rawV === '1' ? 'Wahr' : 'Falsch';
        } else if (cellType === 'str' || cellType === 'e') {
          val = rawV;
        } else if (rawV !== '') {
          const styleIdx = cAttrs.s != null ? parseInt(cAttrs.s, 10) : -1;
          if (dateStyleIdxs.has(styleIdx) && Number.isFinite(Number(rawV))) {
            val = formatExcelDateSerial(Number(rawV));
          } else {
            val = formatExcelNumber(rawV);
          }
        }
      }

      const trimmed = val.trim();
      if (trimmed !== '') {
        if (!rowsMap.has(rowIdx)) rowsMap.set(rowIdx, new Map());
        rowsMap.get(rowIdx).set(colIdx, trimmed);
        if (rowIdx > maxRow) maxRow = rowIdx;
        if (colIdx > maxCol) maxCol = colIdx;
      }
    }
  }

  if (maxRow < 0 || maxCol < 0) return [];

  // Find first non-empty row and column so tables offset in B2:F10 import cleanly!
  let minRow = maxRow;
  let minCol = maxCol;
  for (const [r, cols] of rowsMap.entries()) {
    if (r < minRow) minRow = r;
    for (const c of cols.keys()) {
      if (c < minCol) minCol = c;
    }
  }

  const matrix = [];
  for (let r = minRow; r <= maxRow; r++) {
    const cols = rowsMap.get(r);
    if (!cols || cols.size === 0) continue;
    const rowArr = [];
    for (let c = minCol; c <= maxCol; c++) {
      rowArr.push(cols.get(c) ?? '');
    }
    matrix.push(rowArr);
  }
  return matrix;
}

function splitSheetMatrixHeaders(matrix) {
  if (!matrix.length) return { headers: [], rows: [] };
  const colCount = matrix[0].length;
  if (matrix.length === 1) {
    return {
      headers: matrix[0].map((c, i) => c || `Spalte ${i + 1}`),
      rows: []
    };
  }
  const row0Nums = matrix[0].slice(1).filter((c) => !Number.isNaN(parseChartNumber(c))).length;
  const row1Nums = matrix[1].slice(1).filter((c) => !Number.isNaN(parseChartNumber(c))).length;
  const looksLikeHeader =
    (row0Nums === 0 && (row1Nums > 0 || matrix[0].every((c) => c.length > 0)))
    || (Number.isNaN(parseChartNumber(matrix[0][0])) && !Number.isNaN(parseChartNumber(matrix[1][0])) && row0Nums === 0);

  if (looksLikeHeader) {
    return {
      headers: matrix[0].map((h, i) => h || `Spalte ${i + 1}`),
      rows: matrix.slice(1)
    };
  }
  return {
    headers: Array.from({ length: colCount }, (_, i) => (i === 0 ? 'Kategorie' : `Wert ${i}`)),
    rows: matrix
  };
}

function readXlsxSheets(buffer) {
  const entries = extractZipEntries(buffer);
  const sharedStrings = parseSharedStrings(getEntryText(entries, 'xl/sharedStrings.xml'));
  const dateStyleIdxs = parseXlsxDateStyleIndices(getEntryText(entries, 'xl/styles.xml'));

  const workbookXml = getEntryText(entries, 'xl/workbook.xml');
  const wbRels = parseRelsXml(getEntryText(entries, 'xl/_rels/workbook.xml.rels'));

  const sheetSpecs = [];
  if (workbookXml) {
    const shRe = /<sheet\b([^>]*)\/?>/g;
    let m;
    while ((m = shRe.exec(workbookXml)) !== null) {
      const a = parseXmlAttrs(m[1]);
      const name = a.name || `Tabelle ${sheetSpecs.length + 1}`;
      const rId = a['r:id'] || a.id || '';
      const rel = rId ? wbRels.get(rId) : null;
      const target = rel ? resolveRelTarget('xl/workbook.xml', rel.target) : null;
      if (target && entries.has(target)) {
        sheetSpecs.push({ name, target });
      }
    }
  }

  if (!sheetSpecs.length) {
    const fallbackKeys = [...entries.keys()]
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = parseInt(a.match(/(\d+)/)?.[1] || '0', 10);
        const nb = parseInt(b.match(/(\d+)/)?.[1] || '0', 10);
        return na - nb;
      });
    fallbackKeys.forEach((k, idx) => {
      sheetSpecs.push({ name: `Tabelle ${idx + 1}`, target: k });
    });
  }

  if (!sheetSpecs.length) {
    throw new Error('Keine Arbeitsblaetter in der Excel-Datei (.xlsx) gefunden.');
  }

  const parsedSheets = [];
  for (const sh of sheetSpecs) {
    const xml = getEntryText(entries, sh.target);
    const matrix = parseWorksheetMatrix(xml, sharedStrings, dateStyleIdxs);
    if (!matrix.length) continue;
    const { headers, rows } = splitSheetMatrixHeaders(matrix);
    parsedSheets.push({
      name: sh.name,
      headers,
      rows,
      totalRows: rows.length
    });
  }

  if (!parsedSheets.length) {
    throw new Error('Excel-Arbeitsmappe (.xlsx) enthaelt nur leere Blaetter.');
  }
  return parsedSheets;
}

/**
 * Extrahiert ein einzelnes Tabellenblatt aus einer .xlsx-Datei fuer deklaratives `$data: "file.xlsx#Sheet"`.
 * @param {Buffer|Uint8Array} buffer
 * @param {string} [sheetRef] Sheet-Name oder 0-basierter Index (leer = erstes Blatt)
 * @returns {{ sheetName: string, headers: string[], rows: string[][] }}
 */
export function extractXlsxSheetTable(buffer, sheetRef = '') {
  const sheets = readXlsxSheets(buffer);
  if (!sheetRef) {
    return { sheetName: sheets[0].name, headers: sheets[0].headers, rows: sheets[0].rows };
  }
  const ref = String(sheetRef).trim();
  if (/^\d+$/.test(ref)) {
    const idx = parseInt(ref, 10);
    if (idx >= 0 && idx < sheets.length) {
      return { sheetName: sheets[idx].name, headers: sheets[idx].headers, rows: sheets[idx].rows };
    }
    throw new Error(`Excel-Blatt-Index ${idx} nicht gefunden (verfuegbar: 0..${sheets.length - 1}).`);
  }
  const lower = ref.toLowerCase();
  const exact = sheets.find((s) => s.name.toLowerCase() === lower);
  if (exact) return { sheetName: exact.name, headers: exact.headers, rows: exact.rows };
  const partial = sheets.find((s) => s.name.toLowerCase().includes(lower));
  if (partial) return { sheetName: partial.name, headers: partial.headers, rows: partial.rows };
  throw new Error(`Excel-Blatt "${ref}" nicht gefunden (verfuegbar: ${sheets.map((s) => s.name).join(', ')}).`);
}

/**
 * Parst eine Excel-Datei (.xlsx) in eine editierbare ShowKit Deck-Spec (1 Folie pro Blatt,
 * mit Tabelle + automatisch verknuepftem Diagramm bei numerischen Spalten).
 * @param {Buffer|Uint8Array} buffer
 * @param {{ filename?: string, title?: string, maxRowsPerSlide?: number }} [opts]
 */
export function parseXlsxBuffer(buffer, opts = {}) {
  const sheets = readXlsxSheets(buffer);
  const maxRows = typeof opts.maxRowsPerSlide === 'number' && opts.maxRowsPerSlide > 0 ? opts.maxRowsPerSlide : 25;
  const baseTitle = (opts.title || (opts.filename ? path.basename(opts.filename, path.extname(opts.filename)) : '') || 'Excel Import').trim();

  const slides = sheets.slice(0, 30).map((sh, idx) => {
    const displayRows = sh.rows.slice(0, maxRows);
    const refId = `tbl-xlsx-${idx + 1}`;
    const numericValCols = [];
    for (let c = 1; c < sh.headers.length; c++) {
      const nums = displayRows.filter((r) => !Number.isNaN(parseChartNumber(r[c]))).length;
      if (nums > 0) numericValCols.push(c);
    }
    const canChart = displayRows.length >= 2 && numericValCols.length >= 1;
    const chartKind = numericValCols.length > 1 ? 'lineMulti' : 'bar';

    const tableMod = {
      type: 'table',
      refId,
      headers: sh.headers.slice(0, 12).map((h) => escHtml(h)),
      rows: displayRows.map((r) => r.slice(0, 12).map((c) => escHtml(c))),
      _editor: canChart
        ? { x: 40, y: 84, w: 410, h: 370 }
        : { x: 40, y: 84, w: 880, h: 390 }
    };

    const modules = [tableMod];
    if (canChart) {
      const chartHeaders = [sh.headers[0], ...numericValCols.slice(0, 6).map((c) => sh.headers[c])];
      const chartRows = displayRows.map((r) => [r[0], ...numericValCols.slice(0, 6).map((c) => r[c])]);
      const cfg = applyTabularDataToChartCfg(chartKind, { title: sh.name }, chartHeaders, chartRows, {
        setAxisLabels: true
      });
      cfg.source = { type: 'table', tableId: refId };
      modules.push({
        type: 'chart',
        kind: chartKind,
        cfg,
        _editor: { x: 470, y: 84, w: 450, h: 370 }
      });
    }

    if (sh.totalRows > maxRows) {
      modules.push({
        type: 'foot',
        html: `Excel-Blatt "${escHtml(sh.name)}": ${maxRows} von ${sh.totalRows} Zeilen angezeigt.`,
        _editor: { x: 40, y: 474, w: 880, h: 32 }
      });
    }

    return {
      title: sh.name,
      notes: `Importiert aus Excel-Blatt "${sh.name}" (${sh.totalRows} Zeilen, ${sh.headers.length} Spalten).`,
      modules
    };
  });

  const spec = {
    brand: `<b>${escHtml(baseTitle)}</b>`,
    menuTitle: 'Excel-Daten',
    theme: getDefaultTheme(),
    topics: [{ name: baseTitle, slides }]
  };

  return {
    ok: true,
    format: 'xlsx',
    label: 'Excel (.xlsx)',
    spec,
    sheets,
    topicCount: 1,
    slideCount: slides.length,
    assetCount: 0,
    summary: `Erkannt (Excel .xlsx): ${slides.length} Blatt/Folien, ${sheets.reduce((a, s) => a + s.totalRows, 0)} Datenzeilen.`
  };
}

/* ============================================================================
 * POWERPOINT (.pptx) IMPORTER
 * ============================================================================ */

function parseEmuBox(xmlChunk, slideCx, slideCy) {
  const xfrmMatch = xmlChunk.match(/<a:xfrm\b[^>]*>([\s\S]*?)<\/a:xfrm>/);
  if (!xfrmMatch) return null;
  const offMatch = xfrmMatch[1].match(/<a:off\b([^>]*)\/?>/);
  const extMatch = xfrmMatch[1].match(/<a:ext\b([^>]*)\/?>/);
  if (!offMatch || !extMatch) return null;
  const off = parseXmlAttrs(offMatch[1]);
  const ext = parseXmlAttrs(extMatch[1]);
  const xEmu = Number(off.x);
  const yEmu = Number(off.y);
  const wEmu = Number(ext.cx);
  const hEmu = Number(ext.cy);
  if (!Number.isFinite(xEmu) || !Number.isFinite(yEmu) || !Number.isFinite(wEmu) || !Number.isFinite(hEmu) || wEmu <= 0 || hEmu <= 0) {
    return null;
  }
  const rawBox = {
    x: Math.round((xEmu / slideCx) * STAGE_W),
    y: Math.round((yEmu / slideCy) * STAGE_H),
    w: Math.round((wEmu / slideCx) * STAGE_W),
    h: Math.round((hEmu / slideCy) * STAGE_H)
  };
  return clampBoxToStage({
    x: Math.max(24, rawBox.x),
    y: Math.max(64, rawBox.y),
    w: Math.max(120, Math.min(STAGE_W - 48, rawBox.w)),
    h: Math.max(40, Math.min(STAGE_H - 80, rawBox.h))
  });
}

function extractParagraphsFromTxBody(txBodyXml) {
  const paragraphs = [];
  if (!txBodyXml) return paragraphs;
  const pRe = /<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g;
  let pm;
  while ((pm = pRe.exec(txBodyXml)) !== null) {
    const pXml = pm[1];
    const pPrMatch = pXml.match(/<a:pPr\b([^>]*)(?:\/>|>([\s\S]*?)<\/a:pPr>)/);
    const pPrInner = pPrMatch ? (pPrMatch[2] || '') : '';
    const pPrAttrs = pPrMatch ? parseXmlAttrs(pPrMatch[1]) : {};
    const hasBuNone = /<a:buNone\b/.test(pPrInner);
    const isOrdered = /<a:buAutoNum\b/.test(pPrInner);
    const hasBullet = !hasBuNone && (/<a:buChar\b/.test(pPrInner) || isOrdered || Number(pPrAttrs.lvl || 0) > 0);

    const htmlParts = [];
    const plainParts = [];
    const tokenRe = /<a:r\b[^>]*>([\s\S]*?)<\/a:r>|<a:fld\b[^>]*>([\s\S]*?)<\/a:fld>|<a:br\b[^>]*\/?>/g;
    let tm;
    while ((tm = tokenRe.exec(pXml)) !== null) {
      if (tm[0].startsWith('<a:br')) {
        htmlParts.push('<br>');
        plainParts.push('\n');
        continue;
      }
      const runXml = tm[1] || tm[2] || '';
      const tMatch = runXml.match(/<a:t(?:\s+[^>]*)?>([\s\S]*?)<\/a:t>/);
      if (!tMatch) continue;
      const rawText = decodeXmlEntities(tMatch[1]);
      if (!rawText) continue;
      plainParts.push(rawText);

      const rPrMatch = runXml.match(/<a:rPr\b([^>]*)(?:\/>|>[\s\S]*?<\/a:rPr>)/);
      const rPrAttrs = rPrMatch ? parseXmlAttrs(rPrMatch[1]) : {};
      let formatted = escHtml(rawText);
      if (rPrAttrs.b === '1' || rPrAttrs.b === 'true') formatted = `<b>${formatted}</b>`;
      if (rPrAttrs.i === '1' || rPrAttrs.i === 'true') formatted = `<i>${formatted}</i>`;
      htmlParts.push(formatted);
    }

    const plain = plainParts.join('').trim();
    const html = htmlParts.join('').trim();
    if (plain) {
      paragraphs.push({
        plain,
        html,
        hasBullet,
        isOrdered,
        hasBuNone,
        align: pPrAttrs.algn === 'ctr' ? 'center' : pPrAttrs.algn === 'r' ? 'right' : ''
      });
    }
  }
  return paragraphs;
}

function extractPptxNotes(entries, slidePath, slideRels) {
  let notesTarget = null;
  for (const rel of slideRels.values()) {
    if (/notesSlide/i.test(rel.type) || /notesSlides\//i.test(rel.target)) {
      notesTarget = resolveRelTarget(slidePath, rel.target);
      break;
    }
  }
  if (!notesTarget || !entries.has(notesTarget)) return '';
  const xml = getEntryText(entries, notesTarget);
  const lines = [];
  const spRe = /<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g;
  let sm;
  while ((sm = spRe.exec(xml)) !== null) {
    const spXml = sm[1];
    const phMatch = spXml.match(/<p:ph\b([^>]*)\/?>/);
    const phAttrs = phMatch ? parseXmlAttrs(phMatch[1]) : {};
    if (phAttrs.type && ['sldNum', 'sldImg', 'hdr', 'ftr', 'dt'].includes(phAttrs.type)) continue;
    const txMatch = spXml.match(/<p:txBody\b[^>]*>([\s\S]*?)<\/p:txBody>/);
    if (!txMatch) continue;
    const paras = extractParagraphsFromTxBody(txMatch[1]);
    paras.forEach((p) => {
      if (p.plain) lines.push(p.plain);
    });
  }
  return lines.join('\n').trim();
}

function extractPptxTable(tblXml, box) {
  const matrix = [];
  const trRe = /<a:tr\b[^>]*>([\s\S]*?)<\/a:tr>/g;
  let trm;
  while ((trm = trRe.exec(tblXml)) !== null) {
    const row = [];
    const tcRe = /<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g;
    let tcm;
    while ((tcm = tcRe.exec(trm[1])) !== null) {
      const txMatch = tcm[1].match(/<a:txBody\b[^>]*>([\s\S]*?)<\/a:txBody>/);
      const paras = txMatch ? extractParagraphsFromTxBody(txMatch[1]) : [];
      row.push(paras.map((p) => p.plain).join(' ').trim());
    }
    if (row.length) matrix.push(row);
  }
  if (!matrix.length) return null;
  const maxCols = matrix.reduce((m, r) => Math.max(m, r.length), 0);
  const norm = matrix.map((r) => {
    const copy = r.slice();
    while (copy.length < maxCols) copy.push('');
    return copy;
  });
  const headers = norm[0].map((c, i) => escHtml(c || `Spalte ${i + 1}`));
  const rows = norm.length > 1 ? norm.slice(1).map((r) => r.map((c) => escHtml(c))) : [];
  return {
    type: 'table',
    headers,
    rows,
    ...(box ? { _editor: box } : {})
  };
}

/**
 * Parst eine PowerPoint-Datei (.pptx) in native, voll editierbare ShowKit-Folien.
 * @param {Buffer|Uint8Array} buffer
 * @param {{ filename?: string, title?: string, onAsset?: (asset: { filename: string, mime: string, buffer: Buffer }) => string }} [opts]
 */
export function parsePptxBuffer(buffer, opts = {}) {
  const entries = extractZipEntries(buffer);
  const presXml = getEntryText(entries, 'ppt/presentation.xml');
  const presRels = parseRelsXml(getEntryText(entries, 'ppt/_rels/presentation.xml.rels'));

  let slideCx = 12192000;
  let slideCy = 6858000;
  const sldSzMatch = presXml.match(/<p:sldSz\b([^>]*)\/?>/);
  if (sldSzMatch) {
    const a = parseXmlAttrs(sldSzMatch[1]);
    if (Number(a.cx) > 0) slideCx = Number(a.cx);
    if (Number(a.cy) > 0) slideCy = Number(a.cy);
  }

  const slidePaths = [];
  if (presXml) {
    const idRe = /<p:sldId\b([^>]*)\/?>/g;
    let m;
    while ((m = idRe.exec(presXml)) !== null) {
      const a = parseXmlAttrs(m[1]);
      const rId = a['r:id'] || a.id || '';
      const rel = rId ? presRels.get(rId) : null;
      const target = rel ? resolveRelTarget('ppt/presentation.xml', rel.target) : null;
      if (target && entries.has(target)) slidePaths.push(target);
    }
  }

  if (!slidePaths.length) {
    const fallback = [...entries.keys()]
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = parseInt(a.match(/(\d+)/)?.[1] || '0', 10);
        const nb = parseInt(b.match(/(\d+)/)?.[1] || '0', 10);
        return na - nb;
      });
    slidePaths.push(...fallback);
  }

  if (!slidePaths.length) {
    throw new Error('Keine Folien in der PowerPoint-Datei (.pptx) gefunden.');
  }

  let assetCount = 0;
  const slides = [];

  for (let si = 0; si < slidePaths.length; si++) {
    const slidePath = slidePaths[si];
    const slideXml = getEntryText(entries, slidePath);
    const slideRels = parseRelsXml(getEntryText(entries, getRelsPathForPart(slidePath)));
    const notes = extractPptxNotes(entries, slidePath, slideRels);

    let slideTitle = '';
    let isCentered = false;
    const modules = [];

    // 1. Text shapes (<p:sp>)
    const spRe = /<p:sp\b[^>]*>([\s\S]*?)<\/p:sp>/g;
    let sm;
    while ((sm = spRe.exec(slideXml)) !== null) {
      const spXml = sm[1];
      const phMatch = spXml.match(/<p:ph\b([^>]*)\/?>/);
      const phAttrs = phMatch ? parseXmlAttrs(phMatch[1]) : {};
      const phType = phAttrs.type || '';
      if (['sldNum', 'dt', 'ftr', 'hdr'].includes(phType)) continue;

      const txMatch = spXml.match(/<p:txBody\b[^>]*>([\s\S]*?)<\/p:txBody>/);
      if (!txMatch) continue;
      const paras = extractParagraphsFromTxBody(txMatch[1]);
      if (!paras.length) continue;

      if (phType === 'title' || phType === 'ctrTitle') {
        const joinedTitle = paras.map((p) => p.plain).join(' ').trim();
        if (!slideTitle) {
          slideTitle = joinedTitle;
          if (phType === 'ctrTitle') isCentered = true;
          continue;
        }
      }

      const box = parseEmuBox(spXml, slideCx, slideCy);
      const anyBullet = paras.some((p) => p.hasBullet);
      const anyOrdered = paras.some((p) => p.isOrdered);
      const looksLikeList = paras.length >= 2 && (anyBullet || !paras.every((p) => p.hasBuNone) && phType !== 'subTitle');

      if (phType === 'subTitle') {
        const mod = {
          type: 'paragraph',
          html: paras.map((p) => p.html).join('<br>'),
          ...(isCentered ? { textAlign: 'center', fontSize: 20 } : {}),
          ...(box ? { _editor: box } : {})
        };
        modules.push(mod);
      } else if (looksLikeList) {
        const mod = {
          type: 'list',
          items: paras.map((p) => p.html),
          ...(anyOrdered ? { ordered: true } : {}),
          ...(box ? { _editor: box } : {})
        };
        modules.push(mod);
      } else {
        const mod = {
          type: 'paragraph',
          html: paras.map((p) => p.html).join('<br><br>'),
          ...(paras[0]?.align ? { textAlign: paras[0].align } : {}),
          ...(box ? { _editor: box } : {})
        };
        modules.push(mod);
      }
    }

    // 2. Tables (<p:graphicFrame> containing <a:tbl>)
    const gfRe = /<p:graphicFrame\b[^>]*>([\s\S]*?)<\/p:graphicFrame>/g;
    let gfm;
    while ((gfm = gfRe.exec(slideXml)) !== null) {
      const gfXml = gfm[1];
      const tblMatch = gfXml.match(/<a:tbl\b[^>]*>([\s\S]*?)<\/a:tbl>/);
      if (!tblMatch) continue;
      const box = parseEmuBox(gfXml, slideCx, slideCy);
      const tblMod = extractPptxTable(tblMatch[1], box);
      if (tblMod) modules.push(tblMod);
    }

    // 3. Embedded images (<p:pic>)
    const picRe = /<p:pic\b[^>]*>([\s\S]*?)<\/p:pic>/g;
    let pim;
    while ((pim = picRe.exec(slideXml)) !== null) {
      const picXml = pim[1];
      const blipMatch = picXml.match(/<a:blip\b([^>]*)\/?>/);
      if (!blipMatch) continue;
      const blipAttrs = parseXmlAttrs(blipMatch[1]);
      const rId = blipAttrs['r:embed'] || blipAttrs.embed || '';
      const rel = rId ? slideRels.get(rId) : null;
      const mediaPath = rel ? resolveRelTarget(slidePath, rel.target) : null;
      if (!mediaPath || !entries.has(mediaPath)) continue;

      const ext = path.posix.extname(mediaPath).toLowerCase();
      const mime = IMAGE_MIME_BY_EXT[ext];
      if (!mime) continue;

      const imgBuf = entries.get(mediaPath);
      const baseName = path.posix.basename(mediaPath);
      const cNvPrMatch = picXml.match(/<p:cNvPr\b([^>]*)\/?>/);
      const cNvAttrs = cNvPrMatch ? parseXmlAttrs(cNvPrMatch[1]) : {};
      const alt = cNvAttrs.descr || cNvAttrs.name || baseName;

      let src;
      if (typeof opts.onAsset === 'function') {
        src = opts.onAsset({ filename: baseName, mime, buffer: imgBuf });
      }
      if (!src) {
        src = `data:${mime};base64,${imgBuf.toString('base64')}`;
      }
      assetCount += 1;

      const box = parseEmuBox(picXml, slideCx, slideCy);
      modules.push({
        type: 'image',
        src,
        alt,
        fit: 'contain',
        ...(box ? { _editor: box } : {})
      });
    }

    // Assign clean non-overlapping fallback boxes for any modules missing EMU coords
    let cursorY = 92;
    modules.forEach((mod) => {
      if (!mod._editor) {
        const h = mod.type === 'table' || mod.type === 'image' ? 240 : 120;
        mod._editor = clampBoxToStage({ x: 48, y: cursorY, w: 864, h });
        cursorY = Math.min(390, cursorY + h + 18);
      }
    });

    if (!slideTitle) {
      if (modules.length && modules[0].type === 'paragraph') {
        const plainFirst = String(modules[0].html || '').replace(/<[^>]+>/g, '').trim();
        slideTitle = plainFirst.slice(0, 64) || `Folie ${si + 1}`;
      } else {
        slideTitle = `Folie ${si + 1}`;
      }
    }

    if (!modules.length) {
      modules.push({
        type: 'heading',
        text: slideTitle,
        level: 2,
        _editor: { x: 48, y: 200, w: 864, h: 80 }
      });
    }

    const slideObj = {
      title: slideTitle,
      modules
    };
    if (isCentered) slideObj.centered = true;
    if (notes) slideObj.notes = notes;
    slides.push(slideObj);
  }

  const baseTitle = (opts.title || (opts.filename ? path.basename(opts.filename, path.extname(opts.filename)) : '') || slides[0]?.title || 'PowerPoint Import').trim();
  const spec = {
    brand: `<b>${escHtml(baseTitle)}</b>`,
    menuTitle: 'Inhalt',
    theme: getDefaultTheme(),
    topics: [{ name: baseTitle, slides }]
  };

  return {
    ok: true,
    format: 'pptx',
    label: 'PowerPoint (.pptx)',
    spec,
    topicCount: 1,
    slideCount: slides.length,
    assetCount,
    summary: `Erkannt (PowerPoint .pptx): ${slides.length} Folien` + (assetCount ? `, ${assetCount} Bild(er)` : '') + '.'
  };
}
