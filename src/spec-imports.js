/**
 * @file src/spec-imports.js: Deklarative $import-, $data- und $src-Aufloesung
 * fuer ShowKit deck-spec.json, Dev-Server, HTML/PDF-Export, SDK, CLI & MCP.
 *
 * Unterstuetzt:
 * - Kapitel-Includes: { "$import": "./shared/intro.json" | "../deck/deck-spec.json#topic:0" | "#topic:Name" }
 * - Folien-Includes:  { "$import": "./shared/slide.json" | "../deck/deck-spec.json#slide:2" | "#topic:0/slide:1" }
 * - Modul-Includes:   { "$import": "./shared/mod.json" | "../deck/deck-spec.json#slide:0/module:1" }
 * - Daten-Referenzen: { "type": "table"|"chart", "$data": "./data/q4.csv|.tsv|.json|.xlsx#Sheet1" }
 * - Code/Text-Quelle: { "type": "code"|"paragraph"|"foot"|"quote", "$src": "./snippet.js", "$lines": "10-25" }
 */

import fs from 'node:fs';
import path from 'node:path';
import { parseDelimitedChartData, applyTabularDataToChartCfg } from './chart-data.js';
import { extractXlsxSheetTable } from './import-ooxml.js';

const ASSET_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif'
};

const EXT_TO_LANG = {
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.jsx': 'js',
  '.ts': 'ts',
  '.tsx': 'ts',
  '.py': 'python',
  '.sh': 'bash',
  '.bash': 'bash',
  '.zsh': 'bash',
  '.json': 'json',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.sql': 'sql',
  '.yml': 'yaml',
  '.yaml': 'yaml',
  '.md': 'markdown',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.c': 'c',
  '.cpp': 'cpp',
  '.xml': 'xml'
};

let customXlsxTableLoader = extractXlsxSheetTable;

/**
 * Registriert optional einen synchronen .xlsx-Tabellen-Loader (z. B. aus src/import-ooxml.js).
 * @param {(buffer: Buffer, sheetRef?: string) => { headers: string[], rows: string[][], sheetName?: string }} fn
 */
export function registerXlsxTableLoader(fn) {
  customXlsxTableLoader = typeof fn === 'function' ? fn : null;
}

function deepClone(val) {
  return val == null ? val : JSON.parse(JSON.stringify(val));
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function inlineMdToHtml(raw) {
  let s = escHtml(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/\*([^*]+)\*/g, '<i>$1</i>');
  return s;
}

/**
 * Prueft schnell, ob eine Spec mindestens ein $import, $data oder $src enthaelt.
 * @param {any} spec
 * @returns {boolean}
 */
export function hasSpecImports(spec) {
  if (!spec || typeof spec !== 'object') return false;
  if (typeof spec.$import === 'string' || typeof spec.$data === 'string' || typeof spec.$src === 'string') {
    return true;
  }
  if (Array.isArray(spec)) {
    return spec.some((item) => hasSpecImports(item));
  }
  if (Array.isArray(spec.topics) && spec.topics.some((t) => hasSpecImports(t))) return true;
  if (Array.isArray(spec.slides) && spec.slides.some((s) => hasSpecImports(s))) return true;
  if (Array.isArray(spec.modules) && spec.modules.some((m) => hasSpecImports(m))) return true;
  if (Array.isArray(spec.columns) && spec.columns.some((c) => hasSpecImports(c))) return true;
  return false;
}

function splitRef(rawRef) {
  const s = String(rawRef || '').trim();
  const hashIdx = s.indexOf('#');
  if (hashIdx === -1) return { filePart: s, fragment: '' };
  return {
    filePart: s.slice(0, hashIdx).trim(),
    fragment: s.slice(hashIdx + 1).trim()
  };
}

function isInsideRoot(targetReal, rootReal) {
  return targetReal === rootReal || targetReal.startsWith(rootReal + path.sep);
}

function resolveSafeFile(filePart, baseDir, ctx) {
  if (!filePart || filePart.includes('\0')) {
    throw new Error(`Ungueltiger Import-Pfad: "${filePart}"`);
  }
  if (/^[a-zA-Z]+:\/\//.test(filePart)) {
    throw new Error(`Externe URLs sind in $import/$data/$src nicht erlaubt: "${filePart}"`);
  }
  const candidate = path.isAbsolute(filePart)
    ? path.resolve(filePart)
    : path.resolve(baseDir, filePart);

  let real;
  try {
    real = fs.realpathSync(candidate);
  } catch (_) {
    throw new Error(`Import-Datei nicht gefunden: "${filePart}" (aufgeloest: ${candidate})`);
  }

  const allowed = Array.isArray(ctx.allowRoots) && ctx.allowRoots.length > 0
    && ctx.allowRoots.some((root) => isInsideRoot(real, root));
  if (!allowed) {
    throw new Error(`Import-Pfad liegt ausserhalb des erlaubten Bereichs: "${filePart}"`);
  }
  return real;
}

function readJsonCached(realPath, ctx) {
  if (ctx.jsonCache.has(realPath)) {
    return deepClone(ctx.jsonCache.get(realPath));
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(realPath, 'utf8'));
  } catch (err) {
    throw new Error(`Ungueltiges JSON in "${realPath}": ${err.message}`);
  }
  ctx.jsonCache.set(realPath, parsed);
  return deepClone(parsed);
}

function inlineExternalAssetsInSubtree(node, sourceDir, rootBaseDir) {
  if (!node || typeof node !== 'object') return node;
  if (!sourceDir || path.resolve(sourceDir) === path.resolve(rootBaseDir)) return node;
  const assetsRoot = path.resolve(sourceDir, 'assets');
  if (!fs.existsSync(assetsRoot)) return node;
  let realAssets;
  try {
    realAssets = fs.realpathSync(assetsRoot);
  } catch (_) {
    return node;
  }

  const convertSrc = (src) => {
    if (typeof src !== 'string') return src;
    const trimmed = src.trim();
    if (!trimmed.startsWith('assets/') && !trimmed.startsWith('./assets/')) return src;
    const rel = trimmed.replace(/^\.\//, '');
    const candidate = path.resolve(sourceDir, rel);
    try {
      const real = fs.realpathSync(candidate);
      if (!real.startsWith(realAssets + path.sep)) return src;
      const ext = path.extname(real).toLowerCase();
      const mime = ASSET_MIME[ext];
      if (!mime) return src;
      const b64 = fs.readFileSync(real).toString('base64');
      return `data:${mime};base64,${b64}`;
    } catch (_) {
      return src;
    }
  };

  const walk = (item) => {
    if (!item || typeof item !== 'object') return;
    if (Array.isArray(item)) {
      item.forEach(walk);
      return;
    }
    if (typeof item.src === 'string') item.src = convertSrc(item.src);
    if (typeof item.poster === 'string') item.poster = convertSrc(item.poster);
    if (Array.isArray(item.slides)) walk(item.slides);
    if (Array.isArray(item.modules)) walk(item.modules);
    if (Array.isArray(item.columns)) item.columns.forEach((c) => walk(c && c.modules));
    if (Array.isArray(item.tabs)) item.tabs.forEach((t) => walk(t && t.modules));
  };

  walk(node);
  return node;
}

function findTopicBySelector(topics, selector) {
  if (!Array.isArray(topics) || !topics.length) {
    throw new Error(`Keine Themen fuer Selektor "topic:${selector}" vorhanden.`);
  }
  if (/^\d+$/.test(selector)) {
    const idx = parseInt(selector, 10);
    if (idx >= 0 && idx < topics.length) return topics[idx];
    throw new Error(`Thema-Index #topic:${idx} existiert nicht (verfuegbar: 0..${topics.length - 1}).`);
  }
  const needle = selector.trim().toLowerCase();
  const exact = topics.find((t) => String(t?.name || '').trim().toLowerCase() === needle);
  if (exact) return exact;
  const partial = topics.find((t) => String(t?.name || '').trim().toLowerCase().includes(needle));
  if (partial) return partial;
  throw new Error(`Thema "${selector}" wurde im importierten Deck nicht gefunden.`);
}

function flattenSlides(doc) {
  if (Array.isArray(doc?.topics)) {
    const all = [];
    doc.topics.forEach((t) => {
      (Array.isArray(t?.slides) ? t.slides : []).forEach((s) => all.push(s));
    });
    return all;
  }
  if (Array.isArray(doc?.slides)) return doc.slides;
  if (Array.isArray(doc)) return doc;
  if (doc && typeof doc === 'object' && Array.isArray(doc.modules)) return [doc];
  return [];
}

function findSlideBySelector(slides, selector) {
  if (!Array.isArray(slides) || !slides.length) {
    throw new Error(`Keine Folien fuer Selektor "slide:${selector}" vorhanden.`);
  }
  if (/^\d+$/.test(selector)) {
    const idx = parseInt(selector, 10);
    if (idx >= 0 && idx < slides.length) return slides[idx];
    throw new Error(`Folien-Index #slide:${idx} existiert nicht (verfuegbar: 0..${slides.length - 1}).`);
  }
  const needle = selector.trim().toLowerCase();
  const exact = slides.find((s) => String(s?.title || '').trim().toLowerCase() === needle);
  if (exact) return exact;
  const partial = slides.find((s) => String(s?.title || '').trim().toLowerCase().includes(needle));
  if (partial) return partial;
  throw new Error(`Folie "${selector}" wurde im importierten Deck nicht gefunden.`);
}

function selectTopicsFromDoc(doc, fragment, ref) {
  if (fragment) {
    const m = fragment.match(/^topic:(.+)$/i);
    if (!m) {
      throw new Error(`Ungueltiger Kapitel-Fragment-Selektor "#${fragment}" in "${ref}" (erwartet #topic:<index|name>).`);
    }
    const topics = Array.isArray(doc?.topics) ? doc.topics : (Array.isArray(doc) ? doc : [doc]);
    return [deepClone(findTopicBySelector(topics, m[1]))];
  }
  if (Array.isArray(doc?.topics)) return deepClone(doc.topics);
  if (Array.isArray(doc)) {
    if (doc.every((x) => x && typeof x === 'object' && Array.isArray(x.slides))) return deepClone(doc);
    if (doc.every((x) => x && typeof x === 'object' && (Array.isArray(x.modules) || typeof x.title === 'string'))) {
      return [{ name: 'Import', slides: deepClone(doc) }];
    }
  }
  if (doc && typeof doc === 'object' && Array.isArray(doc.slides)) {
    return [deepClone(doc)];
  }
  throw new Error(`Import "${ref}" enthaelt kein gueltiges Kapitel oder Deck.`);
}

function selectSlidesFromDoc(doc, fragment, ref) {
  if (fragment) {
    // Support #topic:<t>/slide:<s>, #topic:<t>, #slide:<s>
    const combined = fragment.match(/^topic:([^/]+)\/slide:(.+)$/i);
    if (combined) {
      const topics = Array.isArray(doc?.topics) ? doc.topics : [doc];
      const topic = findTopicBySelector(topics, combined[1]);
      return [deepClone(findSlideBySelector(topic.slides || [], combined[2]))];
    }
    const topicOnly = fragment.match(/^topic:(.+)$/i);
    if (topicOnly) {
      const topics = Array.isArray(doc?.topics) ? doc.topics : [doc];
      const topic = findTopicBySelector(topics, topicOnly[1]);
      return deepClone(Array.isArray(topic.slides) ? topic.slides : []);
    }
    const slideOnly = fragment.match(/^slide:(.+)$/i);
    if (slideOnly) {
      const allSlides = flattenSlides(doc);
      return [deepClone(findSlideBySelector(allSlides, slideOnly[1]))];
    }
    throw new Error(`Ungueltiger Folien-Fragment-Selektor "#${fragment}" in "${ref}" (erwartet #slide:<index|titel> oder #topic:<t>/slide:<s>).`);
  }

  const slides = flattenSlides(doc);
  if (!slides.length) {
    throw new Error(`Import "${ref}" enthaelt keine Folien.`);
  }
  return deepClone(slides);
}

function selectModulesFromDoc(doc, fragment, ref) {
  if (fragment) {
    // Support #slide:<s>/module:<m> or #topic:<t>/slide:<s>/module:<m> or #module:<m>
    const full = fragment.match(/^(?:topic:([^/]+)\/)?slide:([^/]+)\/module:(\d+)$/i);
    if (full) {
      let slides;
      if (full[1]) {
        const topics = Array.isArray(doc?.topics) ? doc.topics : [doc];
        slides = findTopicBySelector(topics, full[1]).slides || [];
      } else {
        slides = flattenSlides(doc);
      }
      const slide = findSlideBySelector(slides, full[2]);
      const mods = Array.isArray(slide.modules) ? slide.modules : [];
      const mIdx = parseInt(full[3], 10);
      if (mIdx < 0 || mIdx >= mods.length) {
        throw new Error(`Modul-Index #module:${mIdx} existiert nicht in "${ref}".`);
      }
      return [deepClone(mods[mIdx])];
    }
    const modOnly = fragment.match(/^module:(\d+)$/i);
    if (modOnly) {
      const mods = Array.isArray(doc?.modules) ? doc.modules : (Array.isArray(doc) ? doc : []);
      const mIdx = parseInt(modOnly[1], 10);
      if (mIdx < 0 || mIdx >= mods.length) {
        throw new Error(`Modul-Index #module:${mIdx} existiert nicht in "${ref}".`);
      }
      return [deepClone(mods[mIdx])];
    }
    throw new Error(`Ungueltiger Modul-Fragment-Selektor "#${fragment}" in "${ref}".`);
  }

  if (Array.isArray(doc)) {
    if (doc.every((m) => m && typeof m === 'object' && (typeof m.type === 'string' || typeof m.$import === 'string'))) {
      return deepClone(doc);
    }
  }
  if (doc && typeof doc === 'object') {
    if (typeof doc.type === 'string' || typeof doc.$import === 'string' || typeof doc.$data === 'string' || typeof doc.$src === 'string') {
      return [deepClone(doc)];
    }
    if (Array.isArray(doc.modules)) {
      return deepClone(doc.modules);
    }
  }
  throw new Error(`Import "${ref}" enthaelt kein gueltiges Modul.`);
}

function loadTabularFile(realPath, fragment, opts = {}) {
  const ext = path.extname(realPath).toLowerCase();
  if (ext === '.xlsx') {
    if (!customXlsxTableLoader) {
      throw new Error(`Excel-Datenquelle "${path.basename(realPath)}" erfordert registrierten OOXML-Loader.`);
    }
    const buf = fs.readFileSync(realPath);
    const sheetRef = opts.sheet || fragment || '';
    const parsed = customXlsxTableLoader(buf, sheetRef);
    return {
      headers: parsed.headers || [],
      rows: parsed.rows || []
    };
  }

  const rawText = fs.readFileSync(realPath, 'utf8');
  if (ext === '.json') {
    let data;
    try {
      data = JSON.parse(rawText);
    } catch (err) {
      throw new Error(`Ungueltige JSON-Datenquelle "${realPath}": ${err.message}`);
    }
    if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.headers) && Array.isArray(data.rows)) {
      return {
        headers: data.headers.map((h) => String(h ?? '')),
        rows: data.rows.map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [String(r ?? '')]))
      };
    }
    if (Array.isArray(data) && data.length > 0) {
      if (Array.isArray(data[0])) {
        const headers = data[0].map((c, idx) => String(c ?? `Spalte ${idx + 1}`));
        const rows = data.slice(1).map((r) => (Array.isArray(r) ? r.map((c) => String(c ?? '')) : [String(r ?? '')]));
        return { headers, rows };
      }
      if (typeof data[0] === 'object' && data[0] !== null) {
        const keys = [];
        data.forEach((row) => {
          if (row && typeof row === 'object' && !Array.isArray(row)) {
            Object.keys(row).forEach((k) => {
              if (!keys.includes(k)) keys.push(k);
            });
          }
        });
        const rows = data.map((row) => keys.map((k) => (row && Object.prototype.hasOwnProperty.call(row, k) && row[k] != null ? String(row[k]) : '')));
        return { headers: keys, rows };
      }
    }
    throw new Error(`JSON-Datenquelle "${realPath}" muss ein Objekt-Array, 2D-Array oder { headers, rows } enthalten.`);
  }

  // Default: CSV / TSV / TXT
  const parsed = parseDelimitedChartData(rawText);
  if (!parsed.headers.length && !parsed.rows.length) {
    throw new Error(`CSV/TSV-Datenquelle "${realPath}" enthaelt keine Datenzeilen.`);
  }
  return { headers: parsed.headers, rows: parsed.rows };
}

function resolveColIndex(specCol, headers) {
  if (typeof specCol === 'number' && Number.isInteger(specCol) && specCol >= 0 && specCol < headers.length) {
    return specCol;
  }
  if (typeof specCol === 'string') {
    const trimmed = specCol.trim();
    if (/^\d+$/.test(trimmed)) {
      const idx = parseInt(trimmed, 10);
      if (idx >= 0 && idx < headers.length) return idx;
    }
    const lower = trimmed.toLowerCase();
    const found = headers.findIndex((h) => String(h || '').trim().toLowerCase() === lower);
    if (found !== -1) return found;
  }
  return -1;
}

function projectTabularData(headers, rows, mod) {
  let outHeaders = headers.slice();
  let outRows = rows.map((r) => r.slice());

  if (Array.isArray(mod.$columns) && mod.$columns.length) {
    const idxs = mod.$columns.map((c) => resolveColIndex(c, headers)).filter((i) => i >= 0);
    if (idxs.length) {
      outHeaders = idxs.map((i) => headers[i] || `Spalte ${i + 1}`);
      outRows = outRows.map((r) => idxs.map((i) => r[i] ?? ''));
    }
  } else if (mod.$xCol != null || Array.isArray(mod.$yCols)) {
    const xIdx = mod.$xCol != null ? resolveColIndex(mod.$xCol, headers) : 0;
    const yIdxs = Array.isArray(mod.$yCols)
      ? mod.$yCols.map((c) => resolveColIndex(c, headers)).filter((i) => i >= 0)
      : headers.map((_, i) => i).filter((i) => i !== xIdx);
    const idxs = [xIdx >= 0 ? xIdx : 0, ...yIdxs];
    outHeaders = idxs.map((i) => headers[i] || `Spalte ${i + 1}`);
    outRows = outRows.map((r) => idxs.map((i) => r[i] ?? ''));
  }

  if (typeof mod.$limit === 'number' && mod.$limit > 0 && outRows.length > mod.$limit) {
    outRows = outRows.slice(0, Math.floor(mod.$limit));
  }
  return { headers: outHeaders, rows: outRows };
}

function sliceLines(rawText, lineSpec) {
  if (!lineSpec) return rawText;
  const lines = String(rawText).replace(/\r\n/g, '\n').split('\n');
  const m = String(lineSpec).trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
  if (!m) return rawText;
  const start = Math.max(1, parseInt(m[1], 10));
  const end = m[2] ? Math.max(start, parseInt(m[2], 10)) : start;
  return lines.slice(start - 1, end).join('\n');
}

function resolveModuleDirectives(rawMod, curDir, ctx) {
  const mod = deepClone(rawMod);

  if (typeof mod.$data === 'string' && mod.$data.trim()) {
    const ref = mod.$data.trim();
    const { filePart, fragment } = splitRef(ref);
    const realFile = resolveSafeFile(filePart, curDir, ctx);
    const loaded = loadTabularFile(realFile, fragment, { sheet: mod.$sheet });
    const projected = projectTabularData(loaded.headers, loaded.rows, mod);
    const modType = mod.type || 'table';
    mod.type = modType;

    if (modType === 'chart') {
      const kind = mod.kind || 'bar';
      mod.kind = kind;
      mod.cfg = applyTabularDataToChartCfg(kind, mod.cfg || {}, projected.headers, projected.rows, {
        setAxisLabels: true
      });
    } else {
      mod.headers = Array.isArray(mod.headers) && mod.headers.length ? mod.headers : projected.headers;
      mod.rows = projected.rows;
    }

    ctx.resolvedImports.push({
      kind: 'data',
      ref,
      file: realFile,
      fragment,
      count: projected.rows.length
    });

    delete mod.$data;
    delete mod.$sheet;
    delete mod.$columns;
    delete mod.$xCol;
    delete mod.$yCols;
    delete mod.$limit;
  }

  if (typeof mod.$src === 'string' && mod.$src.trim()) {
    const ref = mod.$src.trim();
    const { filePart, fragment } = splitRef(ref);
    const realFile = resolveSafeFile(filePart, curDir, ctx);
    const rawContent = fs.readFileSync(realFile, 'utf8');
    const sliced = sliceLines(rawContent, mod.$lines || fragment);
    const ext = path.extname(realFile).toLowerCase();
    const modType = mod.type || 'code';
    mod.type = modType;

    if (modType === 'code') {
      mod.code = sliced.replace(/\n$/, '');
      if (!mod.lang && EXT_TO_LANG[ext]) mod.lang = EXT_TO_LANG[ext];
      if (!mod.title) mod.title = path.basename(realFile);
    } else if (modType === 'paragraph' || modType === 'foot') {
      const text = sliced.trim();
      mod.html = text
        .split(/\n{2,}/)
        .map((p) => inlineMdToHtml(p.replace(/\n+/g, ' ').trim()))
        .join('<br><br>');
    } else if (modType === 'quote') {
      mod.text = sliced.trim();
    } else if (modType === 'list') {
      mod.items = sliced
        .split(/\r?\n/)
        .map((l) => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim())
        .filter(Boolean)
        .map((l) => inlineMdToHtml(l));
    } else {
      mod.text = sliced.trim();
    }

    ctx.resolvedImports.push({
      kind: 'src',
      ref,
      file: realFile,
      fragment: mod.$lines || fragment,
      count: 1
    });

    delete mod.$src;
    delete mod.$lines;
  }

  if (Array.isArray(mod.modules)) {
    mod.modules = resolveModulesList(mod.modules, curDir, ctx);
  }
  if (Array.isArray(mod.columns)) {
    mod.columns = mod.columns.map((col) => {
      if (!col || typeof col !== 'object') return col;
      return {
        ...col,
        modules: Array.isArray(col.modules) ? resolveModulesList(col.modules, curDir, ctx) : col.modules
      };
    });
  }
  if (Array.isArray(mod.tabs)) {
    mod.tabs = mod.tabs.map((tab) => {
      if (!tab || typeof tab !== 'object') return tab;
      return {
        ...tab,
        modules: Array.isArray(tab.modules) ? resolveModulesList(tab.modules, curDir, ctx) : tab.modules
      };
    });
  }

  return mod;
}

function stripImportMeta(obj) {
  const overrides = {};
  Object.keys(obj).forEach((k) => {
    if (k !== '$import') overrides[k] = deepClone(obj[k]);
  });
  return overrides;
}

function resolveModulesList(modules, curDir, ctx) {
  if (!Array.isArray(modules)) return modules;
  const out = [];
  for (const rawMod of modules) {
    if (!rawMod || typeof rawMod !== 'object') continue;
    if (typeof rawMod.$import === 'string' && rawMod.$import.trim()) {
      const ref = rawMod.$import.trim();
      const { filePart, fragment } = splitRef(ref);
      const realFile = resolveSafeFile(filePart, curDir, ctx);
      const visitKey = `mod:${realFile}#${fragment || '*'}`;
      if (ctx.stack.has(visitKey)) {
        throw new Error(`Zyklischer $import erkannt: ${[...ctx.stack, visitKey].join(' -> ')}`);
      }
      if (ctx.depth >= ctx.maxDepth) {
        throw new Error(`Maximale $import-Verschachtelungstiefe (${ctx.maxDepth}) ueberschritten bei "${ref}".`);
      }

      const doc = readJsonCached(realFile, ctx);
      const selected = selectModulesFromDoc(doc, fragment, ref);
      const overrides = stripImportMeta(rawMod);
      const targetDir = path.dirname(realFile);

      ctx.stack.add(visitKey);
      ctx.depth += 1;
      try {
        const resolvedChildren = resolveModulesList(selected, targetDir, ctx);
        resolvedChildren.forEach((m) => {
          const merged = { ...m, ...overrides };
          if (ctx.inlineExternalAssets) {
            inlineExternalAssetsInSubtree(merged, targetDir, ctx.rootBaseDir);
          }
          out.push(merged);
        });
        ctx.resolvedImports.push({
          kind: 'module',
          ref,
          file: realFile,
          fragment,
          count: resolvedChildren.length
        });
      } finally {
        ctx.depth -= 1;
        ctx.stack.delete(visitKey);
      }
    } else {
      out.push(resolveModuleDirectives(rawMod, curDir, ctx));
    }
  }
  return out;
}

function resolveSlidesList(slides, curDir, ctx) {
  if (!Array.isArray(slides)) return slides;
  const out = [];
  for (const rawSlide of slides) {
    if (!rawSlide || typeof rawSlide !== 'object') continue;
    if (typeof rawSlide.$import === 'string' && rawSlide.$import.trim()) {
      const ref = rawSlide.$import.trim();
      const { filePart, fragment } = splitRef(ref);
      const realFile = resolveSafeFile(filePart, curDir, ctx);
      const visitKey = `slide:${realFile}#${fragment || '*'}`;
      if (ctx.stack.has(visitKey)) {
        throw new Error(`Zyklischer $import erkannt: ${[...ctx.stack, visitKey].join(' -> ')}`);
      }
      if (ctx.depth >= ctx.maxDepth) {
        throw new Error(`Maximale $import-Verschachtelungstiefe (${ctx.maxDepth}) ueberschritten bei "${ref}".`);
      }

      const doc = readJsonCached(realFile, ctx);
      const selected = selectSlidesFromDoc(doc, fragment, ref);
      const overrides = stripImportMeta(rawSlide);
      const targetDir = path.dirname(realFile);

      ctx.stack.add(visitKey);
      ctx.depth += 1;
      try {
        const resolvedSlides = resolveSlidesList(selected, targetDir, ctx);
        resolvedSlides.forEach((s) => {
          const merged = { ...s, ...overrides };
          if (ctx.inlineExternalAssets) {
            inlineExternalAssetsInSubtree(merged, targetDir, ctx.rootBaseDir);
          }
          out.push(merged);
        });
        ctx.resolvedImports.push({
          kind: 'slide',
          ref,
          file: realFile,
          fragment,
          count: resolvedSlides.length
        });
      } finally {
        ctx.depth -= 1;
        ctx.stack.delete(visitKey);
      }
    } else {
      const slide = deepClone(rawSlide);
      if (Array.isArray(slide.modules)) {
        slide.modules = resolveModulesList(slide.modules, curDir, ctx);
      }
      out.push(slide);
    }
  }
  return out;
}

function resolveTopicsList(topics, curDir, ctx) {
  if (!Array.isArray(topics)) return topics;
  const out = [];
  for (const rawTopic of topics) {
    if (!rawTopic || typeof rawTopic !== 'object') continue;
    if (typeof rawTopic.$import === 'string' && rawTopic.$import.trim()) {
      const ref = rawTopic.$import.trim();
      const { filePart, fragment } = splitRef(ref);
      const realFile = resolveSafeFile(filePart, curDir, ctx);
      const visitKey = `topic:${realFile}#${fragment || '*'}`;
      if (ctx.stack.has(visitKey)) {
        throw new Error(`Zyklischer $import erkannt: ${[...ctx.stack, visitKey].join(' -> ')}`);
      }
      if (ctx.depth >= ctx.maxDepth) {
        throw new Error(`Maximale $import-Verschachtelungstiefe (${ctx.maxDepth}) ueberschritten bei "${ref}".`);
      }

      const doc = readJsonCached(realFile, ctx);
      const selected = selectTopicsFromDoc(doc, fragment, ref);
      const overrides = stripImportMeta(rawTopic);
      const targetDir = path.dirname(realFile);

      ctx.stack.add(visitKey);
      ctx.depth += 1;
      try {
        const resolvedTopics = resolveTopicsList(selected, targetDir, ctx);
        resolvedTopics.forEach((t) => {
          const merged = { ...t, ...overrides };
          if (ctx.inlineExternalAssets) {
            inlineExternalAssetsInSubtree(merged, targetDir, ctx.rootBaseDir);
          }
          out.push(merged);
        });
        ctx.resolvedImports.push({
          kind: 'topic',
          ref,
          file: realFile,
          fragment,
          count: resolvedTopics.length
        });
      } finally {
        ctx.depth -= 1;
        ctx.stack.delete(visitKey);
      }
    } else {
      const topic = deepClone(rawTopic);
      if (Array.isArray(topic.slides)) {
        topic.slides = resolveSlidesList(topic.slides, curDir, ctx);
      }
      out.push(topic);
    }
  }
  return out;
}

/**
 * Loest alle deklarativen $import-, $data- und $src-Referenzen einer Deck-Spec auf.
 *
 * @param {Object} rawSpec
 * @param {{
 *   baseDir?: string,
 *   allowRoot?: string,
 *   allowRoots?: string[],
 *   maxDepth?: number,
 *   inlineExternalAssets?: boolean,
 *   sourceFile?: string
 * }} [opts]
 * @returns {{ spec: Object, resolvedImports: Array<{ kind: string, ref: string, file: string, fragment: string, count: number }>, warnings: string[] }}
 */
export function resolveSpecImports(rawSpec, opts = {}) {
  if (!rawSpec || typeof rawSpec !== 'object') {
    return { spec: rawSpec, resolvedImports: [], warnings: [] };
  }
  const baseDir = path.resolve(opts.baseDir || process.cwd());
  const rawRoots = [];
  if (typeof opts.allowRoot === 'string' && opts.allowRoot) rawRoots.push(opts.allowRoot);
  if (Array.isArray(opts.allowRoots)) rawRoots.push(...opts.allowRoots.filter(Boolean));
  if (rawRoots.length === 0) rawRoots.push(baseDir);
  const allowRoots = rawRoots
    .map((r) => {
      try { return fs.realpathSync(path.resolve(r)); } catch (_) { return path.resolve(r); }
    });

  const ctx = {
    rootBaseDir: baseDir,
    allowRoots,
    maxDepth: typeof opts.maxDepth === 'number' && opts.maxDepth > 0 ? opts.maxDepth : 10,
    inlineExternalAssets: opts.inlineExternalAssets !== false,
    stack: new Set(),
    depth: 0,
    jsonCache: new Map(),
    resolvedImports: [],
    warnings: []
  };

  if (opts.sourceFile) {
    try {
      const realSelf = fs.realpathSync(path.resolve(opts.sourceFile));
      ctx.stack.add(`topic:${realSelf}#*`);
      ctx.stack.add(`slide:${realSelf}#*`);
      ctx.stack.add(`mod:${realSelf}#*`);
    } catch (_) {}
  }

  const spec = deepClone(rawSpec);
  if (Array.isArray(spec.topics)) {
    spec.topics = resolveTopicsList(spec.topics, baseDir, ctx);
  } else if (Array.isArray(spec.slides)) {
    spec.slides = resolveSlidesList(spec.slides, baseDir, ctx);
  } else if (Array.isArray(spec.modules)) {
    spec.modules = resolveModulesList(spec.modules, baseDir, ctx);
  }

  return {
    spec,
    resolvedImports: ctx.resolvedImports,
    warnings: ctx.warnings
  };
}

/**
 * Laedt eine deck-spec.json von Disk und loest optional alle $import/$data/$src-Referenzen auf.
 * @param {string} specPath
 * @param {{ resolveImports?: boolean, allowRoot?: string, allowRoots?: string[], maxDepth?: number, inlineExternalAssets?: boolean }} [opts]
 */
export function loadSpecFromFile(specPath, opts = {}) {
  const abs = path.resolve(specPath);
  const rawSpec = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (opts.resolveImports === false || !hasSpecImports(rawSpec)) {
    return {
      spec: rawSpec,
      rawSpec,
      filePath: abs,
      resolvedImports: [],
      warnings: []
    };
  }
  const res = resolveSpecImports(rawSpec, {
    ...opts,
    baseDir: path.dirname(abs),
    sourceFile: abs
  });
  return {
    spec: res.spec,
    rawSpec,
    filePath: abs,
    resolvedImports: res.resolvedImports,
    warnings: res.warnings
  };
}
