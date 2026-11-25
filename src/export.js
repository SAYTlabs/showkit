/**
 * @file export.js: ESM-Bundler + HTML-, PDF- und PPTX-Export.
 *
 * Bewusste Einschraenkungen des JS-Bundlers (laut scheitern, nicht still strippen):
 * - Nur einzeilige benannte Importe: import { a, b } from './x.js';
 * - Nur export const / export function; export { name }-Listen werden gestript.
 * - Default-Exports und export * brechen mit klarer Meldung ab, denn still
 *   strippen wuerde aus `export default function(){}` ein ungueltiges Statement
 *   machen und zwei Default-Exports dennoch still kollidieren lassen.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { renderNotesMarkdown } from './dom.js';
import { hasSpecImports, resolveSpecImports } from './spec-imports.js';

const NAMED_IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;?\s*$/;

const SLIDE_CX = 12192000; // 13.333" in EMUs (16:9)
const SLIDE_CY = 6858000;  // 7.5" in EMUs (16:9)

const PDF_PRINT_CSS = `
@page { size: 1920px 1080px; margin: 0; }
html, body {
  width: 1920px !important;
  height: auto !important;
  min-height: 0 !important;
  margin: 0 !important;
  overflow: visible !important;
}
#show {
  width: 1920px !important;
  height: auto !important;
  overflow: visible !important;
}
#deck, .deck, .stage {
  position: static !important;
  inset: auto !important;
  width: 1920px !important;
  height: auto !important;
  overflow: visible !important;
  perspective: none !important;
}
#topbar, #nav, #menu, #progress, #presNotes, #presMode, #presBlackout, #presLaserDot, #presAnnotBar, #presAnnotLayer, .detail-hint,
.topbar, .nav, .menu {
  display: none !important;
}
.slide {
  position: relative !important;
  inset: auto !important;
  width: 1920px !important;
  height: 1080px !important;
  min-height: 1080px !important;
  max-height: 1080px !important;
  background: var(--bg, #070d1a) !important;
  overflow: hidden !important;
  visibility: visible !important;
  opacity: 1 !important;
  transform: none !important;
  pointer-events: auto !important;
  contain: none !important;
  page-break-after: always !important;
  break-after: page !important;
  page-break-inside: avoid !important;
  break-inside: avoid !important;
}
.slide:last-of-type {
  page-break-after: auto !important;
  break-after: auto !important;
}
.slide *, .slide *::before, .slide *::after {
  animation-duration: 0s !important;
  animation-delay: 0s !important;
  transition-duration: 0s !important;
  transition-delay: 0s !important;
}
.slide .vlab {
  opacity: 1 !important;
}
`;

const CHROME_HIDE_CSS = `
#topbar, #nav, #menu, #progress, #presNotes, #presMode, #presBlackout, #presLaserDot, #presAnnotBar, #presAnnotLayer, .detail-hint,
.topbar, .nav, .menu {
  display: none !important;
}
`;

const STEP_REVEAL_ALL_CSS = `
.slide [data-step] {
  opacity: 1 !important;
  transform: none !important;
}
`;

/**
 * Liest eine Moduldatei, entfernt Import-Zeilen, stript `export ` und
 * sammelt relative Abhaengigkeiten. Wirft laut bei nicht unterstuetzter Syntax.
 * @param {string} file absoluter Pfad
 * @returns {{file: string, code: string, deps: string[]}}
 */
function readModule(file) {
  let src;
  try {
    src = fs.readFileSync(file, 'utf8');
  } catch (e) {
    throw new Error('showkit-export: Modul nicht lesbar: ' + file + ' (' + e.message + ')');
  }
  const lines = src.split(/\r?\n/);
  const out = [];
  const deps = [];
  const dir = path.dirname(file);

  lines.forEach((line, i) => {
    const t = line.trim();
    if (!t) { out.push(line); return; }

    if (t.startsWith('import ')) {
      const m = t.match(NAMED_IMPORT_RE);
      if (!m) {
        throw new Error('showkit-export: nicht unterstuetzte Import-Syntax in ' + file + ':' + (i + 1) +
          ' ("' + t + '"). Unterstuetzt: import { a, b } from \'./x.js\';');
      }
      const spec = m[2];
      if (!spec.startsWith('./') && !spec.startsWith('../')) {
        throw new Error('showkit-export: nur relative Importe werden unterstuetzt (' + file + ':' + (i + 1) + '): ' + spec);
      }
      deps.push(path.resolve(dir, spec));
      // Alias-Importe (`a as b`) im gebuendelten Top-Level-Scope bereitstellen
      const aliases = m[1].split(',').map((s) => s.trim()).filter(Boolean)
        .map((s) => s.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/))
        .filter((am) => am && am[1] !== am[2])
        .map((am) => 'var ' + am[2] + ' = ' + am[1] + ';');
      if (aliases.length) out.push(aliases.join(' '));
      return;                                   // Import-Zeile entfernen
    }

    if (/\bexport\s+default\b/.test(t)) {
      throw new Error('showkit-export: Default-Exports werden nicht unterstuetzt, bitte benannten Export verwenden (' + file + ':' + (i + 1) + ')');
    }
    if (/\bexport\s+\*/.test(t)) {
      throw new Error('showkit-export: export * wird nicht unterstuetzt (' + file + ':' + (i + 1) + ')');
    }
    if (/^export\s*\{/.test(t)) {
      return;                                   // benannte Export-Liste: nur strippen, Namen bleiben deklariert
    }
    if (/^export\s+/.test(t)) {
      if (/^export\s+(const|function)\b/.test(t)) {
        out.push(line.replace(/^(\s*)export\s+/, '$1'));
        return;
      }
      throw new Error('showkit-export: nur export const / export function / export {} werden unterstuetzt (' + file + ':' + (i + 1) + '): ' + t);
    }
    out.push(line);
  });

  // Sicherheitsnetz: keine Modul-Rest-Zeilen uebrig.
  out.forEach((line, i) => {
    const t = line.trim();
    if (/^(import|export)\b/.test(t)) {
      throw new Error('showkit-export: Modul-Rest-Zeile uebrig in ' + file + ':' + (i + 1) + ' ("' + t + '")');
    }
  });

  return { file, code: out.join('\n'), deps };
}

/**
 * Buendelt entry und alle relativen Importe in einer Quelle (topologische
 * Reihenfolge: Abhaengigkeiten zuerst).
 * @param {string} entry Pfad zur Deck-Datei
 * @returns {{code: string, modules: Array<{file: string, code: string, deps: string[]}>}}
 */
export function bundleDeck(entry) {
  const entryAbs = path.resolve(entry);
  const order = [];
  const seen = new Set();
  const visiting = new Set();

  function walk(file) {
    if (seen.has(file)) return;
    if (visiting.has(file)) throw new Error('showkit-export: zirkulaerer Import: ' + file);
    visiting.add(file);
    const mod = readModule(file);
    mod.deps.forEach(walk);
    visiting.delete(file);
    seen.add(file);
    order.push(mod);
  }
  walk(entryAbs);

  const base = path.dirname(entryAbs);
  const code = order.map((m) => {
    const rel = path.relative(base, m.file).split(path.sep).join('/');
    return '/* === showkit bundle: ' + rel + ' === */\n' + m.code;
  }).join('\n\n');
  return { code, modules: order };
}

function normalizeOpts(titleOrOpts) {
  if (typeof titleOrOpts === 'string') return { title: titleOrOpts };
  return (titleOrOpts && typeof titleOrOpts === 'object') ? { ...titleOrOpts } : {};
}

function escTitle(title) {
  return (title || 'showkit Präsentation').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
}

function writeOutputFile(outFile, data) {
  const outAbs = path.resolve(outFile);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, data);
  return outAbs;
}

function wrapHtmlDocument({ title, headScripts = '', code }) {
  return '<!DOCTYPE html>\n' +
    '<html lang="de">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + escTitle(title) + '</title>\n' +
    '</head>\n<body style="margin:0">\n' +
    '<div id="show" style="height:100vh"></div>\n' +
    headScripts +
    '<script>\n' + code + '\n</script>\n' +
    '</body>\n</html>\n';
}

function resolveDeckInput(targetPath, opts = {}) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error('showkit-export: Pfad nicht gefunden: ' + abs);
  }
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) {
    const specCandidate = path.join(abs, 'deck-spec.json');
    const jsCandidate = path.join(abs, 'deck.js');
    if (opts.spec) {
      if (!fs.existsSync(specCandidate)) {
        throw new Error('showkit-export: deck-spec.json nicht gefunden in: ' + abs);
      }
      return { mode: 'spec', file: specCandidate };
    }
    if (fs.existsSync(specCandidate)) return { mode: 'spec', file: specCandidate };
    if (fs.existsSync(jsCandidate)) return { mode: 'js', file: jsCandidate };
    throw new Error('showkit-export: weder deck-spec.json noch deck.js gefunden in: ' + abs);
  }
  if (opts.spec || abs.toLowerCase().endsWith('.json')) {
    return { mode: 'spec', file: abs };
  }
  return { mode: 'js', file: abs };
}

/**
 * Erzeugt die vollstaendige, self-contained HTML-Datei aus einer JS-Deck-Datei.
 * @param {string} entry Pfad zur Deck-Datei
 * @param {string|{title?: string, outFile?: string}} [titleOrOpts] Dokumenttitel oder Optionen
 * @returns {{html: string, code: string, modules: Array, bytes: number, outFile?: string}}
 */
export function exportHtml(entry, titleOrOpts) {
  const opts = normalizeOpts(titleOrOpts);
  const { code, modules } = bundleDeck(entry);
  const html = wrapHtmlDocument({ title: opts.title, code });
  const bytes = Buffer.byteLength(html, 'utf8');
  const outFile = opts.outFile ? writeOutputFile(opts.outFile, html) : undefined;
  return outFile ? { html, code, modules, bytes, outFile } : { html, code, modules, bytes };
}

const ASSET_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif'
};

const VIDEO_ASSET_MIME = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime'
};

export const DEFAULT_MAX_INLINE_VIDEO_BYTES = 15 * 1024 * 1024;

function discoverSharedAssetsDir(baseDir, explicitDir) {
  const candidates = [];
  if (explicitDir) candidates.push(path.resolve(explicitDir));
  if (process.env.SHOWKIT_DECKS_DIR) {
    candidates.push(path.resolve(process.env.SHOWKIT_DECKS_DIR, '_shared', 'assets'));
  }
  if (baseDir) {
    candidates.push(path.resolve(baseDir, '..', '_shared', 'assets'));
    candidates.push(path.resolve(baseDir, '..', '..', 'decks', '_shared', 'assets'));
  }
  candidates.push(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'decks', '_shared', 'assets'));
  for (const cand of candidates) {
    try {
      if (fs.existsSync(cand) && fs.statSync(cand).isDirectory()) {
        return fs.realpathSync(cand);
      }
    } catch (_) {}
  }
  return null;
}

/**
 * Filtert ausgeblendete Folien (`slide.hidden === true`) und Module (`mod.hidden === true`)
 * aus einer Deck-Spec heraus, sofern `includeHidden !== true`.
 * @param {Object} rawSpec
 * @param {{ includeHidden?: boolean }} [opts]
 * @returns {Object}
 */
export function filterVisibleSpec(rawSpec, { includeHidden = false } = {}) {
  if (!rawSpec || typeof rawSpec !== 'object' || includeHidden === true) return rawSpec;
  const spec = JSON.parse(JSON.stringify(rawSpec));
  if (Array.isArray(spec.topics)) {
    spec.topics = spec.topics
      .map((topic) => {
        if (!topic || typeof topic !== 'object') return topic;
        const slides = Array.isArray(topic.slides) ? topic.slides : [];
        const visibleSlides = slides
          .filter((s) => !(s && s.hidden === true))
          .map((s) => {
            if (!s || typeof s !== 'object' || !Array.isArray(s.modules)) return s;
            return { ...s, modules: s.modules.filter((m) => !(m && m.hidden === true)) };
          });
        return { ...topic, slides: visibleSlides };
      })
      .filter((topic) => !Array.isArray(topic?.slides) || topic.slides.length > 0);
  }
  return spec;
}

/**
 * Filtert eine Deck-Spec auf ausgewaehlte globale 0-basierte Folien-Indizes
 * und entfernt dabei leere Kapitel.
 * @param {Object} rawSpec
 * @param {Array<number>|Set<number>|null|undefined} slideIndices
 * @param {{ includeHidden?: boolean }} [opts]
 * @returns {Object}
 */
export function filterSpecBySlideIndices(rawSpec, slideIndices, opts = {}) {
  if (!rawSpec || typeof rawSpec !== 'object') return rawSpec;
  const spec = JSON.parse(JSON.stringify(rawSpec));
  if (!slideIndices) return filterVisibleSpec(spec, opts);
  const idxSet = slideIndices instanceof Set
    ? slideIndices
    : new Set(
      (Array.isArray(slideIndices) ? slideIndices : [])
        .map((n) => parseInt(String(n), 10))
        .filter((n) => Number.isFinite(n) && n >= 0)
    );
  if (!idxSet.size) return filterVisibleSpec(spec, opts);
  let globalIdx = 0;
  const nextTopics = [];
  (Array.isArray(spec.topics) ? spec.topics : []).forEach((topic) => {
    const slides = Array.isArray(topic && topic.slides) ? topic.slides : [];
    const kept = [];
    slides.forEach((s) => {
      if (idxSet.has(globalIdx)) kept.push(s);
      globalIdx += 1;
    });
    if (kept.length) {
      nextTopics.push({ ...topic, slides: kept });
    }
  });
  if (nextTopics.length) {
    spec.topics = nextTopics;
  }
  return filterVisibleSpec(spec, opts);
}

/**
 * Bettet lokale Deck-Assets (`assets/...`) und globale Bibliothek-Assets (`shared-assets/...`)
 * als Data-URIs in eine geklonte Spec ein (Smart-Export: Bilder/Poster immer,
 * lokale Videos bis `maxInlineVideoBytes`, Standard 15 MB, wenn `inlineVideos !== false`).
 * @param {Object} rawSpec
 * @param {string} baseDir
 * @param {{ sharedAssetsDir?: string, inlineVideos?: boolean, maxInlineVideoBytes?: number }} [opts]
 * @returns {Object}
 */
export function inlineSpecAssets(rawSpec, baseDir, opts = {}) {
  if (!rawSpec || typeof rawSpec !== 'object') return rawSpec;
  const spec = JSON.parse(JSON.stringify(rawSpec));
  const inlineVideos = opts.inlineVideos !== false;
  const maxVideoBytes = typeof opts.maxInlineVideoBytes === 'number' && opts.maxInlineVideoBytes >= 0
    ? opts.maxInlineVideoBytes
    : DEFAULT_MAX_INLINE_VIDEO_BYTES;

  let realDeckAssets = null;
  if (baseDir) {
    const assetsRoot = path.resolve(baseDir, 'assets');
    if (fs.existsSync(assetsRoot)) {
      try { realDeckAssets = fs.realpathSync(assetsRoot); } catch (_) {}
    }
  }
  const realSharedAssets = discoverSharedAssetsDir(baseDir, opts.sharedAssetsDir);
  if (!realDeckAssets && !realSharedAssets) return spec;

  const resolveAssetUri = (src, allowVideo = true) => {
    if (typeof src !== 'string') return src;
    const trimmed = src.trim();
    const cleaned = trimmed.replace(/^\.\//, '');
    let rootReal = null;
    let rel = '';
    if (cleaned.startsWith('assets/') && realDeckAssets) {
      rootReal = realDeckAssets;
      rel = cleaned.slice('assets/'.length);
    } else if (cleaned.startsWith('shared-assets/') && realSharedAssets) {
      rootReal = realSharedAssets;
      rel = cleaned.slice('shared-assets/'.length);
    } else {
      return src;
    }
    if (!rel || rel.includes('..') || rel.includes('\\')) return src;

    const candidate = path.resolve(rootReal, rel);
    try {
      const real = fs.realpathSync(candidate);
      if (!real.startsWith(rootReal + path.sep)) return src;
      const ext = path.extname(real).toLowerCase();
      const imgMime = ASSET_MIME[ext];
      if (imgMime) {
        const b64 = fs.readFileSync(real).toString('base64');
        return 'data:' + imgMime + ';base64,' + b64;
      }
      const vidMime = VIDEO_ASSET_MIME[ext];
      if (vidMime && allowVideo && inlineVideos) {
        const st = fs.statSync(real);
        if (st.size > 0 && st.size < maxVideoBytes) {
          const b64 = fs.readFileSync(real).toString('base64');
          return 'data:' + vidMime + ';base64,' + b64;
        }
      }
      return src;
    } catch (_) {
      return src;
    }
  };

  if (spec.master && typeof spec.master === 'object') {
    if (spec.master.logoSrc) spec.master.logoSrc = resolveAssetUri(spec.master.logoSrc, false);
    if (spec.master.logo) spec.master.logo = resolveAssetUri(spec.master.logo, false);
  }
  const walkMods = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string') m.src = resolveAssetUri(m.src, m.type === 'video');
      if (typeof m.poster === 'string') m.poster = resolveAssetUri(m.poster, false);
      if (Array.isArray(m.modules)) walkMods(m.modules);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => walkMods(c && c.modules));
      if (Array.isArray(m.tabs)) m.tabs.forEach((t) => walkMods(t && t.modules));
    });
  };
  (Array.isArray(spec.topics) ? spec.topics : []).forEach((t) => {
    (Array.isArray(t && t.slides) ? t.slides : []).forEach((s) => {
      if (s && s.background && typeof s.background.image === 'string') {
        s.background.image = resolveAssetUri(s.background.image, false);
      }
      walkMods(s && s.modules);
    });
  });
  return spec;
}

/**
 * Erzeugt eine self-contained HTML-Datei aus einer Deck-Spec (deck-spec.json),
 * ganz ohne eigenes deck.js. Kopiert nur src/ in ein Temp-Verzeichnis.
 * @param {string} specPath Pfad zur deck-spec.json
 * @param {string|{title?: string, outFile?: string}} [titleOrOpts] Dokumenttitel oder Optionen
 * @returns {{html: string, code: string, modules: Array, bytes: number, outFile?: string}}
 */
export function exportSpecHtml(specPath, titleOrOpts) {
  const opts = normalizeOpts(titleOrOpts);
  const specAbs = path.resolve(specPath);
  let spec;
  try {
    spec = JSON.parse(fs.readFileSync(specAbs, 'utf8'));
  } catch (e) {
    throw new Error('showkit-export: ungueltige Spec-JSON (' + specAbs + '): ' + e.message);
  }
  if (hasSpecImports(spec)) {
    const resolvedImports = resolveSpecImports(spec, {
      baseDir: path.dirname(specAbs),
      sourceFile: specAbs,
      allowRoots: opts.allowRoots,
      allowRoot: opts.allowRoot
    });
    spec = resolvedImports.spec;
  }
  spec = inlineSpecAssets(spec, path.dirname(specAbs), {
    sharedAssetsDir: opts.sharedAssetsDir,
    inlineVideos: opts.inlineVideos !== false,
    maxInlineVideoBytes: opts.maxInlineVideoBytes
  });
  spec = filterVisibleSpec(spec, { includeHidden: opts.includeHidden });

  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-export-'));
  try {
    fs.cpSync(srcDir, path.join(tmpRoot, 'src'), {
      recursive: true,
      filter: (s) => path.basename(s) !== '.DS_Store'
    });
    const entry = path.join(tmpRoot, 'deck.js');
    fs.writeFileSync(entry, 'import { bootSpec } from \'./src/spec-deck.js\';\nbootSpec();\n');
    const { code, modules } = bundleDeck(entry);
    const specJson = JSON.stringify(spec).replace(/</g, '\\u003c');
    const html = wrapHtmlDocument({
      title: opts.title,
      headScripts: '<script>window.SHOWKIT_STATIC_EXPORT = true;\nwindow.SHOWKIT_SPEC = ' + specJson + ';</script>\n',
      code
    });
    const bytes = Buffer.byteLength(html, 'utf8');
    const outFile = opts.outFile ? writeOutputFile(opts.outFile, html) : undefined;
    return outFile ? { html, code, modules, bytes, outFile } : { html, code, modules, bytes };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

/**
 * Erzeugt eine self-contained HTML-Datei aus einem Deck-Ordner oder einer Einstiegsdatei.
 * @param {string} deckDirOrEntry Deck-Ordner, deck.js oder deck-spec.json
 * @param {string|{title?: string, outFile?: string, spec?: boolean}} [titleOrOpts]
 * @returns {{html: string, code: string, modules: Array, bytes: number, outFile?: string}}
 */
export function exportDeckHtml(deckDirOrEntry, titleOrOpts) {
  const opts = normalizeOpts(titleOrOpts);
  const resolved = resolveDeckInput(deckDirOrEntry, opts);
  return resolved.mode === 'spec'
    ? exportSpecHtml(resolved.file, opts)
    : exportHtml(resolved.file, opts);
}

/* ----------------------------------------------------- Playwright / Browser */

async function launchExportBrowser() {
  let pw;
  try {
    pw = await import('playwright');
  } catch (e) {
    throw new Error(
      'showkit-export: Playwright ist fuer PDF/PPTX-Export erforderlich, aber nicht installiert ' +
      '(npm install -D playwright). Ursache: ' + e.message
    );
  }
  try {
    return await pw.chromium.launch({ headless: true });
  } catch (e) {
    throw new Error(
      'showkit-export: Chromium-Browser konnte nicht gestartet werden ' +
      '(ggf. `npx playwright install chromium` ausfuehren). Ursache: ' + e.message
    );
  }
}

async function waitForPageReady(page) {
  await page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
  });
}

async function waitTwoFrames(page) {
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Normalisiert die Handout-Layout-Option fuer den PDF-Export.
 * @param {string|null|undefined} raw
 * @returns {'slides'|'handout-notes'|'handout-grid4'}
 */
export function normalizeHandoutLayout(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'notes' || v === 'handout-notes' || v === '2up-notes') return 'handout-notes';
  if (v === 'grid4' || v === 'handout-grid4' || v === '4up' || v === 'grid') return 'handout-grid4';
  return 'slides';
}

/**
 * Baut druckfertiges A4-Handout-HTML fuer 2 Folien + Sprechernotizen (Hochformat)
 * oder 4er-Uebersicht (Querformat). Rein deterministisch, ohne DOM-Abhaengigkeit.
 * @param {Array<{ index: number, total: number, topic?: string, title?: string, notes?: string, notesHtml?: string, imageDataUrl: string }>} slideCards
 * @param {{ layout?: string, title?: string }} [opts]
 * @returns {{ html: string, sheets: number, layout: 'handout-notes'|'handout-grid4' }}
 */
export function buildHandoutHtml(slideCards, opts = {}) {
  const layout = normalizeHandoutLayout(opts.layout) === 'handout-grid4' ? 'handout-grid4' : 'handout-notes';
  const docTitle = String(opts.title || 'ShowKit Handout');
  const cards = Array.isArray(slideCards) ? slideCards : [];
  const perPage = layout === 'handout-grid4' ? 4 : 2;
  const sheets = [];
  for (let i = 0; i < cards.length; i += perPage) {
    sheets.push(cards.slice(i, i + perPage));
  }
  if (!sheets.length) sheets.push([]);

  const css = layout === 'handout-grid4'
    ? `
      @page { size: A4 landscape; margin: 10mm; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #fff; }
      .ho-sheet { width: 100%; height: 188mm; display: flex; flex-direction: column; page-break-after: always; break-after: page; }
      .ho-sheet:last-child { page-break-after: auto; break-after: auto; }
      .ho-head { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 4mm; margin-bottom: 4mm; border-bottom: 1px solid #cbd5e1; font-size: 11px; color: #475569; }
      .ho-head strong { font-size: 12.5px; color: #0f172a; }
      .ho-grid4 { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 6mm; min-height: 0; }
      .ho-tile { display: flex; flex-direction: column; gap: 2mm; min-height: 0; }
      .ho-frame { flex: 1; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; background: #0f172a; display: flex; align-items: center; justify-content: center; }
      .ho-frame img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .ho-cap { display: flex; justify-content: space-between; gap: 6px; font-size: 10.5px; color: #334155; }
      .ho-cap-title { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ho-cap-num { color: #64748b; flex-shrink: 0; font-variant-numeric: tabular-nums; }
    `
    : `
      @page { size: A4 portrait; margin: 11mm; }
      * { box-sizing: border-box; }
      body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #fff; }
      .ho-sheet { width: 100%; height: 273mm; display: flex; flex-direction: column; page-break-after: always; break-after: page; }
      .ho-sheet:last-child { page-break-after: auto; break-after: auto; }
      .ho-head { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 4mm; margin-bottom: 5mm; border-bottom: 1px solid #cbd5e1; font-size: 11px; color: #475569; }
      .ho-head strong { font-size: 13px; color: #0f172a; }
      .ho-rows { flex: 1; display: flex; flex-direction: column; gap: 7mm; min-height: 0; }
      .ho-row { flex: 1; display: grid; grid-template-columns: 54% 1fr; gap: 5mm; padding-bottom: 5mm; border-bottom: 1px dashed #e2e8f0; min-height: 0; }
      .ho-row:last-child { border-bottom: none; padding-bottom: 0; }
      .ho-slide-col { display: flex; flex-direction: column; gap: 2.5mm; }
      .ho-frame { width: 100%; aspect-ratio: 16 / 9; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; background: #0f172a; }
      .ho-frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
      .ho-meta { font-size: 10.5px; color: #475569; display: flex; justify-content: space-between; gap: 6px; }
      .ho-meta b { color: #0f172a; }
      .ho-notes-col { display: flex; flex-direction: column; gap: 2mm; min-height: 0; overflow: hidden; }
      .ho-notes-title { font-size: 12px; font-weight: 700; color: #0f172a; margin: 0; }
      .ho-notes-body { font-size: 10.5px; line-height: 1.5; color: #1e293b; overflow: hidden; }
      .ho-notes-body h1, .ho-notes-body h2, .ho-notes-body h3, .ho-notes-body h4 { margin: 4px 0 2px; font-size: 11px; color: #0f172a; }
      .ho-notes-body p { margin: 0 0 4px; }
      .ho-notes-body ul, .ho-notes-body ol { margin: 2px 0 4px; padding-left: 16px; }
      .ho-notes-body blockquote { margin: 3px 0; padding: 2px 6px; border-left: 2px solid #0284c7; background: #f8fafc; color: #334155; }
      .ho-notes-lines { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; margin-top: 3mm; }
      .ho-notes-line { border-bottom: 1px solid #cbd5e1; height: 7mm; }
    `;

  const sheetsHtml = sheets.map((group, sIdx) => {
    const header = `<div class="ho-head"><strong>${escHtml(docTitle)}</strong><span>Handout · Seite ${sIdx + 1} / ${sheets.length}</span></div>`;
    if (layout === 'handout-grid4') {
      const tiles = group.map((c) => `
        <div class="ho-tile">
          <div class="ho-frame"><img src="${c.imageDataUrl}" alt="Folie ${c.index}" /></div>
          <div class="ho-cap">
            <span class="ho-cap-title">${escHtml(c.title || `Folie ${c.index}`)}</span>
            <span class="ho-cap-num">${c.topic ? escHtml(c.topic) + ' · ' : ''}#${c.index}</span>
          </div>
        </div>
      `).join('');
      return `<section class="ho-sheet">${header}<div class="ho-grid4">${tiles}</div></section>`;
    }

    const rows = group.map((c) => {
      const notesRendered = typeof c.notesHtml === 'string' && c.notesHtml.trim()
        ? c.notesHtml
        : (typeof c.notes === 'string' && c.notes.trim() ? renderNotesMarkdown(c.notes) : '');
      const notesBlock = notesRendered
        ? `<div class="ho-notes-body">${notesRendered}</div>`
        : `<div class="ho-notes-lines"><div class="ho-notes-line"></div><div class="ho-notes-line"></div><div class="ho-notes-line"></div><div class="ho-notes-line"></div><div class="ho-notes-line"></div><div class="ho-notes-line"></div></div>`;
      return `
        <div class="ho-row">
          <div class="ho-slide-col">
            <div class="ho-frame"><img src="${c.imageDataUrl}" alt="Folie ${c.index}" /></div>
            <div class="ho-meta">
              <b>Folie ${c.index} / ${c.total}</b>
              <span>${escHtml(c.topic || '')}</span>
            </div>
          </div>
          <div class="ho-notes-col">
            <h4 class="ho-notes-title">${escHtml(c.title || `Folie ${c.index}`)}</h4>
            ${notesBlock}
          </div>
        </div>
      `;
    }).join('');
    return `<section class="ho-sheet">${header}<div class="ho-rows">${rows}</div></section>`;
  }).join('\n');

  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8" />
<title>${escHtml(docTitle)}</title>
<style>${css}</style>
</head>
<body>${sheetsHtml}</body>
</html>`;
  return { html, sheets: sheets.length, layout };
}

async function renderHtmlToPdf(html, opts = {}) {
  const layout = normalizeHandoutLayout(opts.layout || opts.handout);
  const browser = await launchExportBrowser();
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1
    });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await waitForPageReady(page);

    if (layout === 'handout-notes' || layout === 'handout-grid4') {
      await page.addStyleTag({ content: CHROME_HIDE_CSS + STEP_REVEAL_ALL_CSS });
      const metaList = await page.evaluate(() => {
        const items = Array.from(document.querySelectorAll('#menuList li.detail'));
        const specTopics = Array.isArray(window.SHOWKIT_SPEC?.topics) ? window.SHOWKIT_SPEC.topics : [];
        const flatMeta = [];
        specTopics.forEach((t) => {
          (t?.slides || []).forEach((s) => {
            flatMeta.push({
              topic: t?.name || '',
              title: s?.title || '',
              notes: typeof s?.notes === 'string' ? s.notes : ''
            });
          });
        });
        const count = items.length || document.querySelectorAll('.slide').length || 1;
        return { count, hasMenu: items.length > 0, flatMeta };
      });

      const waitSlideMs = typeof opts.slideWaitMs === 'number' ? opts.slideWaitMs : 950;
      await page.evaluate(() => document.body.classList.add('showkit-static-export'));
      const cards = [];
      for (let i = 0; i < metaList.count; i++) {
        if (metaList.hasMenu) {
          await page.evaluate((idx) => {
            const items = document.querySelectorAll('#menuList li.detail');
            if (items[idx]) items[idx].click();
          }, i);
        } else if (i > 0) {
          await page.keyboard.press('ArrowRight');
        }
        await page.waitForTimeout(waitSlideMs);
        await waitTwoFrames(page);

        const domMeta = await page.evaluate(() => {
          const active = document.querySelector('.slide.active');
          const h1 = active?.querySelector('h1')?.textContent?.trim() || '';
          const tag = active?.querySelector('.topic-tag')?.textContent?.trim() || '';
          const notes = active?.dataset?.notes?.trim() || '';
          return { title: h1, topic: tag, notes };
        });
        const pngBuf = Buffer.from(await page.screenshot({ type: 'png' }));
        const sm = metaList.flatMeta[i] || {};
        cards.push({
          index: i + 1,
          total: metaList.count,
          topic: sm.topic || domMeta.topic || '',
          title: sm.title || domMeta.title || `Folie ${i + 1}`,
          notes: sm.notes || domMeta.notes || '',
          imageDataUrl: 'data:image/png;base64,' + pngBuf.toString('base64')
        });
      }

      const built = buildHandoutHtml(cards, { layout, title: opts.title || 'ShowKit Handout' });
      const hoPage = await browser.newPage({
        viewport: layout === 'handout-grid4' ? { width: 1123, height: 794 } : { width: 794, height: 1123 }
      });
      await hoPage.setContent(built.html, { waitUntil: 'load' });
      await waitTwoFrames(hoPage);
      const rawPdf = await hoPage.pdf({
        format: 'A4',
        landscape: layout === 'handout-grid4',
        printBackground: true,
        margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' }
      });
      return { buffer: Buffer.from(rawPdf), pages: built.sheets, slides: cards.length, layout };
    }

    // Alle Folien ueber #menuList durchklicken, damit Lazy-Build, fitSlide und countUp laufen.
    const slideCount = await page.evaluate(() => {
      const items = document.querySelectorAll('#menuList li.detail');
      items.forEach((li) => li.click());
      return items.length || document.querySelectorAll('.slide').length;
    });

    const waitMs = typeof opts.waitMs === 'number' ? opts.waitMs : 1750;
    await page.waitForTimeout(waitMs);

    // Nach Ablauf von animUntil (1600 ms) alle gebauten Folien sauber einpassen.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await page.waitForTimeout(150);

    // Druck-CSS injizieren und alle Folien als fertige aktive Seiten darstellen.
    const stepSlides = Boolean(opts.stepSlides);
    let totalPages = slideCount;
    if (stepSlides) {
      totalPages = await page.evaluate(() => {
        const deck = document.getElementById('deck');
        const slides = Array.from(document.querySelectorAll('#deck .slide'));
        const applyCloneStep = (sec, stepNum) => {
          sec.dataset.stepsActive = '1';
          sec.querySelectorAll('[data-step]').forEach((el) => {
            const n = parseInt(el.dataset.step || '0', 10) || 0;
            el.classList.toggle('step-visible', n <= stepNum);
            el.classList.toggle('step-past', n > 0 && n < stepNum);
          });
        };
        let pages = 0;
        slides.forEach((sl) => {
          const stepEls = Array.from(sl.querySelectorAll('[data-step]'));
          const maxStep = stepEls.reduce((m, el) => Math.max(m, parseInt(el.dataset.step || '0', 10) || 0), 0);
          pages += 1;
          if (maxStep <= 0 || !deck) return;
          let anchor = sl;
          for (let s = 1; s <= maxStep; s++) {
            const clone = sl.cloneNode(true);
            applyCloneStep(clone, s);
            deck.insertBefore(clone, anchor.nextSibling);
            anchor = clone;
            pages += 1;
          }
          applyCloneStep(sl, 0);
        });
        return pages;
      });
    }

    await page.addStyleTag({ content: stepSlides ? PDF_PRINT_CSS : (PDF_PRINT_CSS + STEP_REVEAL_ALL_CSS) });
    await page.evaluate(() => {
      const animClasses = ['anim', 'fromL', 'fromR', 'fromD', 'fromU', 'exitL', 'exitR', 'exitU', 'exitD'];
      document.querySelectorAll('.slide').forEach((sl) => {
        animClasses.forEach((c) => sl.classList.remove(c));
        sl.classList.add('active');
      });
    });
    await waitTwoFrames(page);

    const rawPdf = await page.pdf({
      width: '1920px',
      height: '1080px',
      printBackground: true,
      margin: { top: '0px', right: '0px', bottom: '0px', left: '0px' },
      preferCSSPageSize: false
    });
    return { buffer: Buffer.from(rawPdf), pages: totalPages };
  } finally {
    await browser.close();
  }
}

async function renderHtmlToPptx(html, opts = {}) {
  const browser = await launchExportBrowser();
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1
    });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await waitForPageReady(page);
    const stepSlides = Boolean(opts.stepSlides);
    await page.addStyleTag({ content: stepSlides ? CHROME_HIDE_CSS : (CHROME_HIDE_CSS + STEP_REVEAL_ALL_CSS) });
    await page.evaluate(() => document.body.classList.add('showkit-static-export'));

    const info = await page.evaluate(() => ({
      menuCount: document.querySelectorAll('#menuList li.detail').length,
      slideCount: document.querySelectorAll('.slide').length
    }));
    const count = info.menuCount || info.slideCount || 1;
    const slideWaitMs = typeof opts.slideWaitMs === 'number' ? opts.slideWaitMs : 1500;
    const pngs = [];
    const slideNotes = [];
    const readActiveNote = () => page.evaluate(() => {
      const s = document.querySelector('.slide.active');
      if (!s) return '';
      const sp = s.dataset.speaker ? ('Referent: ' + s.dataset.speaker + '\n\n') : '';
      const n = s.dataset.notes || '';
      return n.trim() ? sp + n.trim() : (sp ? sp.trim() : '');
    });

    for (let i = 0; i < count; i++) {
      if (info.menuCount > 0) {
        await page.evaluate((idx) => {
          const items = document.querySelectorAll('#menuList li.detail');
          if (items[idx]) items[idx].click();
        }, i);
      } else if (i > 0) {
        await page.keyboard.press('ArrowRight');
      }
      await page.waitForTimeout(slideWaitMs);
      await waitTwoFrames(page);
      pngs.push(Buffer.from(await page.screenshot({ type: 'png' })));
      slideNotes.push(await readActiveNote());

      if (stepSlides) {
        const slideMax = await page.evaluate(() => Math.max(
          0,
          ...Array.from(document.querySelectorAll('.slide.active [data-step]'))
            .map((el) => parseInt(el.dataset.step || '0', 10) || 0)
        ));
        for (let s = 1; s <= slideMax; s++) {
          await page.keyboard.press('ArrowDown');
          await page.waitForTimeout(320);
          await waitTwoFrames(page);
          pngs.push(Buffer.from(await page.screenshot({ type: 'png' })));
          slideNotes.push(await readActiveNote());
        }
      }
    }

    const buffer = buildPptxBuffer(pngs, { notes: slideNotes });
    return { buffer, slides: pngs.length };
  } finally {
    await browser.close();
  }
}

/**
 * Exportiert ein Deck (Ordner, deck.js oder deck-spec.json) als 16:9-Multi-Page-PDF.
 * @param {string} deckDirOrEntry Deck-Ordner, deck.js oder deck-spec.json
 * @param {{outFile?: string, title?: string, spec?: boolean, waitMs?: number}} [opts]
 * @returns {Promise<{buffer: Buffer, bytes: number, pages: number, outFile?: string}>}
 */
export async function exportDeckPdf(deckDirOrEntry, opts = {}) {
  const o = normalizeOpts(opts);
  const { html } = exportDeckHtml(deckDirOrEntry, { ...o, outFile: undefined });
  const { buffer, pages } = await renderHtmlToPdf(html, o);
  const outFile = o.outFile ? writeOutputFile(o.outFile, buffer) : undefined;
  const res = { buffer, bytes: buffer.length, pages };
  return outFile ? { ...res, outFile } : res;
}

/**
 * Exportiert eine deck-spec.json als 16:9-Multi-Page-PDF.
 * @param {string} specFile Pfad zur deck-spec.json
 * @param {{outFile?: string, title?: string, waitMs?: number}} [opts]
 * @returns {Promise<{buffer: Buffer, bytes: number, pages: number, outFile?: string}>}
 */
export async function exportSpecPdf(specFile, opts = {}) {
  const o = normalizeOpts(opts);
  const { html } = exportSpecHtml(specFile, { ...o, outFile: undefined });
  const { buffer, pages } = await renderHtmlToPdf(html, o);
  const outFile = o.outFile ? writeOutputFile(o.outFile, buffer) : undefined;
  const res = { buffer, bytes: buffer.length, pages };
  return outFile ? { ...res, outFile } : res;
}

/**
 * Exportiert ein Deck (Ordner, deck.js oder deck-spec.json) als 16:9-PPTX.
 * @param {string} deckDirOrEntry Deck-Ordner, deck.js oder deck-spec.json
 * @param {{outFile?: string, title?: string, spec?: boolean, slideWaitMs?: number}} [opts]
 * @returns {Promise<{buffer: Buffer, bytes: number, slides: number, outFile?: string}>}
 */
export async function exportDeckPptx(deckDirOrEntry, opts = {}) {
  const o = normalizeOpts(opts);
  const { html } = exportDeckHtml(deckDirOrEntry, { ...o, outFile: undefined });
  const { buffer, slides } = await renderHtmlToPptx(html, o);
  const outFile = o.outFile ? writeOutputFile(o.outFile, buffer) : undefined;
  const res = { buffer, bytes: buffer.length, slides };
  return outFile ? { ...res, outFile } : res;
}

/**
 * Exportiert eine deck-spec.json als 16:9-PPTX.
 * @param {string} specFile Pfad zur deck-spec.json
 * @param {{outFile?: string, title?: string, slideWaitMs?: number}} [opts]
 * @returns {Promise<{buffer: Buffer, bytes: number, slides: number, outFile?: string}>}
 */
export async function exportSpecPptx(specFile, opts = {}) {
  const o = normalizeOpts(opts);
  const { html } = exportSpecHtml(specFile, { ...o, outFile: undefined });
  const { buffer, slides } = await renderHtmlToPptx(html, o);
  const outFile = o.outFile ? writeOutputFile(o.outFile, buffer) : undefined;
  const res = { buffer, bytes: buffer.length, slides };
  return outFile ? { ...res, outFile } : res;
}

/* ---------------------------------------------- Zero-Dependency PPTX / ZIP */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, 'utf8');
    const crc = crc32(raw);
    const deflated = zlib.deflateRawSync(raw);
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0x5421, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0x5421, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    localParts.push(local, payload);
    centralParts.push(central);
    offset += local.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function escXml(s) {
  return String(s ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanNoteLine(line) {
  return String(line ?? '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/==([^=]+)==/g, '$1')
    .trimEnd();
}

function xmlContentTypes(count, notesIndices = []) {
  const slideOverrides = [];
  for (let i = 1; i <= count; i++) {
    slideOverrides.push(
      '  <Override PartName="/ppt/slides/slide' + i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'
    );
  }
  if (notesIndices.length > 0) {
    slideOverrides.push(
      '  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>'
    );
    notesIndices.forEach((idx) => {
      slideOverrides.push(
        '  <Override PartName="/ppt/notesSlides/notesSlide' + idx + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>'
      );
    });
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n' +
    '  <Default Extension="xml" ContentType="application/xml"/>\n' +
    '  <Default Extension="png" ContentType="image/png"/>\n' +
    '  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>\n' +
    '  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>\n' +
    '  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>\n' +
    '  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>\n' +
    '  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>\n' +
    '  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>\n' +
    '  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>\n' +
    slideOverrides.join('\n') + '\n' +
    '</Types>\n';
}

function xmlRootRels() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>\n' +
    '</Relationships>\n';
}

function xmlPresentation(count, hasNotes = false) {
  const sldIds = [];
  for (let i = 1; i <= count; i++) {
    sldIds.push('    <p:sldId id="' + (255 + i) + '" r:id="rId' + (i + 1) + '"/>');
  }
  const notesMasterXml = hasNotes
    ? '  <p:notesMasterIdLst>\n    <p:notesMasterId r:id="rId' + (count + 5) + '"/>\n  </p:notesMasterIdLst>\n'
    : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:sldMasterIdLst>\n' +
    '    <p:sldMasterId id="2147483648" r:id="rId1"/>\n' +
    '  </p:sldMasterIdLst>\n' +
    notesMasterXml +
    '  <p:sldIdLst>\n' +
    sldIds.join('\n') + '\n' +
    '  </p:sldIdLst>\n' +
    '  <p:sldSz cx="' + SLIDE_CX + '" cy="' + SLIDE_CY + '"/>\n' +
    '  <p:notesSz cx="6858000" cy="9144000"/>\n' +
    '</p:presentation>\n';
}

function xmlPresentationRels(count, hasNotes = false) {
  const rels = [
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>'
  ];
  for (let i = 1; i <= count; i++) {
    rels.push(
      '  <Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide' + i + '.xml"/>'
    );
  }
  rels.push(
    '  <Relationship Id="rId' + (count + 2) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>',
    '  <Relationship Id="rId' + (count + 3) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>',
    '  <Relationship Id="rId' + (count + 4) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>'
  );
  if (hasNotes) {
    rels.push(
      '  <Relationship Id="rId' + (count + 5) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>'
    );
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    rels.join('\n') + '\n' +
    '</Relationships>\n';
}

function xmlSlideMaster() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:cSld>\n' +
    '    <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>\n' +
    '    <p:spTree>\n' +
    '      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>\n' +
    '      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>\n' +
    '    </p:spTree>\n' +
    '  </p:cSld>\n' +
    '  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>\n' +
    '  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>\n' +
    '</p:sldMaster>\n';
}

function xmlSlideMasterRels() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>\n' +
    '  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>\n' +
    '</Relationships>\n';
}

function xmlSlideLayout() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">\n' +
    '  <p:cSld name="Blank">\n' +
    '    <p:spTree>\n' +
    '      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>\n' +
    '      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>\n' +
    '    </p:spTree>\n' +
    '  </p:cSld>\n' +
    '  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>\n' +
    '</p:sldLayout>\n';
}

function xmlSlideLayoutRels() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>\n' +
    '</Relationships>\n';
}

function xmlTheme() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="ShowKit">\n' +
    '  <a:themeElements>\n' +
    '    <a:clrScheme name="ShowKit">\n' +
    '      <a:dk1><a:srgbClr val="070D1A"/></a:dk1>\n' +
    '      <a:lt1><a:srgbClr val="E6EDF7"/></a:lt1>\n' +
    '      <a:dk2><a:srgbClr val="0F172A"/></a:dk2>\n' +
    '      <a:lt2><a:srgbClr val="93A4BF"/></a:lt2>\n' +
    '      <a:accent1><a:srgbClr val="38BDF8"/></a:accent1>\n' +
    '      <a:accent2><a:srgbClr val="34D399"/></a:accent2>\n' +
    '      <a:accent3><a:srgbClr val="FBBF24"/></a:accent3>\n' +
    '      <a:accent4><a:srgbClr val="C084FC"/></a:accent4>\n' +
    '      <a:accent5><a:srgbClr val="F87171"/></a:accent5>\n' +
    '      <a:accent6><a:srgbClr val="A3E635"/></a:accent6>\n' +
    '      <a:hlink><a:srgbClr val="38BDF8"/></a:hlink>\n' +
    '      <a:folHlink><a:srgbClr val="C084FC"/></a:folHlink>\n' +
    '    </a:clrScheme>\n' +
    '    <a:fontScheme name="ShowKit">\n' +
    '      <a:majorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>\n' +
    '      <a:minorFont><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>\n' +
    '    </a:fontScheme>\n' +
    '    <a:fmtScheme name="ShowKit">\n' +
    '      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>\n' +
    '      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>\n' +
    '      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>\n' +
    '      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>\n' +
    '    </a:fmtScheme>\n' +
    '  </a:themeElements>\n' +
    '</a:theme>\n';
}

function xmlSlide(index) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:cSld>\n' +
    '    <p:spTree>\n' +
    '      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>\n' +
    '      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>\n' +
    '      <p:pic>\n' +
    '        <p:nvPicPr>\n' +
    '          <p:cNvPr id="2" name="Slide ' + index + '"/>\n' +
    '          <p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>\n' +
    '          <p:nvPr/>\n' +
    '        </p:nvPicPr>\n' +
    '        <p:blipFill>\n' +
    '          <a:blip r:embed="rId2"/>\n' +
    '          <a:stretch><a:fillRect/></a:stretch>\n' +
    '        </p:blipFill>\n' +
    '        <p:spPr>\n' +
    '          <a:xfrm><a:off x="0" y="0"/><a:ext cx="' + SLIDE_CX + '" cy="' + SLIDE_CY + '"/></a:xfrm>\n' +
    '          <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>\n' +
    '        </p:spPr>\n' +
    '      </p:pic>\n' +
    '    </p:spTree>\n' +
    '  </p:cSld>\n' +
    '  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>\n' +
    '</p:sld>\n';
}

function xmlSlideRels(index, hasNote = false) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>\n' +
    '  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image' + index + '.png"/>\n' +
    (hasNote ? '  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide' + index + '.xml"/>\n' : '') +
    '</Relationships>\n';
}

function xmlNotesMaster() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>\n' +
    '  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>\n' +
    '</p:notesMaster>\n';
}

function xmlNotesMasterRels() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>\n' +
    '</Relationships>\n';
}

function xmlNotesSlide(noteText) {
  const lines = String(noteText || '').split(/\r?\n/).map(cleanNoteLine);
  const paras = lines.map((line) => (line
    ? '          <a:p><a:r><a:rPr lang="de-DE"/><a:t>' + escXml(line) + '</a:t></a:r></a:p>'
    : '          <a:p><a:endParaRPr lang="de-DE"/></a:p>'));
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:cSld>\n' +
    '    <p:spTree>\n' +
    '      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>\n' +
    '      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>\n' +
    '      <p:sp>\n' +
    '        <p:nvSpPr><p:cNvPr id="2" name="Notes Placeholder"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>\n' +
    '        <p:spPr/>\n' +
    '        <p:txBody>\n' +
    '          <a:bodyPr/><a:lstStyle/>\n' +
    paras.join('\n') + '\n' +
    '        </p:txBody>\n' +
    '      </p:sp>\n' +
    '    </p:spTree>\n' +
    '  </p:cSld>\n' +
    '  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>\n' +
    '</p:notes>\n';
}

function xmlNotesSlideRels(index) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>\n' +
    '  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide' + index + '.xml"/>\n' +
    '</Relationships>\n';
}

/**
 * Erstellt aus einer Liste von PNG-Slide-Buffern eine valide OpenXML-PPTX-Datei (ZIP-Buffer)
 * im 16:9-Breitbildformat (12192000 x 6858000 EMUs), komplett ohne externe Dependencies.
 * Optional koennen Sprechernotizen (`opts.notes`) eingebettet werden.
 * @param {Array<Buffer|Uint8Array>} pngBuffers
 * @param {{ notes?: string[] }} [opts]
 * @returns {Buffer}
 */
export function buildPptxBuffer(pngBuffers, opts = {}) {
  if (!Array.isArray(pngBuffers) || !pngBuffers.length) {
    throw new Error('showkit-export: mindestens ein Slide-PNG fuer PPTX erforderlich');
  }
  const count = pngBuffers.length;
  const rawNotes = Array.isArray(opts?.notes) ? opts.notes : [];
  const notesIndices = [];
  for (let i = 0; i < count; i++) {
    if (typeof rawNotes[i] === 'string' && rawNotes[i].trim()) {
      notesIndices.push(i + 1);
    }
  }
  const hasNotes = notesIndices.length > 0;
  const entries = [
    { name: '[Content_Types].xml', data: xmlContentTypes(count, notesIndices) },
    { name: '_rels/.rels', data: xmlRootRels() },
    { name: 'ppt/presentation.xml', data: xmlPresentation(count, hasNotes) },
    { name: 'ppt/_rels/presentation.xml.rels', data: xmlPresentationRels(count, hasNotes) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: xmlSlideMaster() },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: xmlSlideMasterRels() },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: xmlSlideLayout() },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: xmlSlideLayoutRels() },
    { name: 'ppt/theme/theme1.xml', data: xmlTheme() },
    {
      name: 'ppt/presProps.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>\n'
    },
    {
      name: 'ppt/viewProps.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>\n'
    },
    {
      name: 'ppt/tableStyles.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>\n'
    }
  ];

  if (hasNotes) {
    entries.push(
      { name: 'ppt/notesMasters/notesMaster1.xml', data: xmlNotesMaster() },
      { name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: xmlNotesMasterRels() }
    );
  }

  for (let i = 0; i < count; i++) {
    const idx = i + 1;
    const noteText = typeof rawNotes[i] === 'string' && rawNotes[i].trim() ? rawNotes[i].trim() : '';
    entries.push({ name: 'ppt/slides/slide' + idx + '.xml', data: xmlSlide(idx) });
    entries.push({ name: 'ppt/slides/_rels/slide' + idx + '.xml.rels', data: xmlSlideRels(idx, Boolean(noteText)) });
    entries.push({ name: 'ppt/media/image' + idx + '.png', data: Buffer.from(pngBuffers[i]) });
    if (noteText) {
      entries.push({ name: 'ppt/notesSlides/notesSlide' + idx + '.xml', data: xmlNotesSlide(noteText) });
      entries.push({ name: 'ppt/notesSlides/_rels/notesSlide' + idx + '.xml.rels', data: xmlNotesSlideRels(idx) });
    }
  }

  return buildZipBuffer(entries);
}

function normHexColor(raw, fallback = '070D1A') {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^[0-9a-fA-F]{3}$/.test(s)) {
    return (s[0] + s[0] + s[1] + s[1] + s[2] + s[2]).toUpperCase();
  }
  return fallback;
}

function xmlEditablePresentation(count, hasNotes = false) {
  const sldIds = [];
  for (let i = 0; i < count; i++) {
    sldIds.push(`    <p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`);
  }
  const notesMasterXml = hasNotes
    ? '  <p:notesMasterIdLst>\n    <p:notesMasterId r:id="rId' + (count + 5) + '"/>\n  </p:notesMasterIdLst>\n'
    : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:sldMasterIdLst>\n    <p:sldMasterId id="2147483648" r:id="rId1"/>\n  </p:sldMasterIdLst>\n' +
    notesMasterXml +
    '  <p:sldIdLst>\n' + sldIds.join('\n') + '\n  </p:sldIdLst>\n' +
    '  <p:sldSz cx="9144000" cy="5143500" type="screen16x9"/>\n' +
    '  <p:notesSz cx="6858000" cy="9144000"/>\n' +
    '</p:presentation>\n';
}

function xmlEditableContentTypes(count, notesIndices = [], mediaExts = []) {
  const extSet = new Set(['png', ...mediaExts]);
  const defaults = [
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '  <Default Extension="xml" ContentType="application/xml"/>'
  ];
  for (const ext of extSet) {
    if (ext === 'png') defaults.push('  <Default Extension="png" ContentType="image/png"/>');
    else if (ext === 'jpg' || ext === 'jpeg') defaults.push('  <Default Extension="' + ext + '" ContentType="image/jpeg"/>');
    else if (ext === 'webp') defaults.push('  <Default Extension="webp" ContentType="image/webp"/>');
    else if (ext === 'gif') defaults.push('  <Default Extension="gif" ContentType="image/gif"/>');
    else if (ext === 'gif') defaults.push('  <Default Extension="gif" ContentType="image/gif"/>');
  }
  const overrides = [
    '  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>',
    '  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>',
    '  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>',
    '  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>',
    '  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>',
    '  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>',
    '  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>'
  ];
  if (notesIndices.length > 0) {
    overrides.push('  <Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>');
  }
  for (let i = 1; i <= count; i++) {
    overrides.push(`  <Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
  }
  for (const idx of notesIndices) {
    overrides.push(`  <Override PartName="/ppt/notesSlides/notesSlide${idx}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
    defaults.join('\n') + '\n' +
    overrides.join('\n') + '\n' +
    '</Types>\n';
}

function xmlEditableSlideRels(index, hasNote = false, mediaRels = []) {
  const rels = [
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
  ];
  let nextId = 2;
  if (hasNote) {
    rels.push(`  <Relationship Id="rId${nextId++}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${index}.xml"/>`);
  }
  for (const m of mediaRels) {
    rels.push(`  <Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${m.fileName}"/>`);
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    rels.join('\n') + '\n' +
    '</Relationships>\n';
}

function pptxTextBoxXml(id, name, rect, lines, style = {}) {
  const sx = 9525;
  const sy = 9525;
  const x = Math.round(rect.x * sx);
  const y = Math.round(rect.y * sy);
  const cx = Math.max(95250, Math.round(rect.w * sx));
  const cy = Math.max(95250, Math.round(rect.h * sy));
  const fillXml = style.fill ? `<a:solidFill><a:srgbClr val="${style.fill}"/></a:solidFill>` : '<a:noFill/>';
  const borderXml = style.border
    ? `<a:ln w="${style.borderW || 12700}"><a:solidFill><a:srgbClr val="${style.border}"/></a:solidFill></a:ln>`
    : '<a:ln><a:noFill/></a:ln>';
  const fontSize = Math.round((style.fontSize || 14) * 100);
  const color = style.color || 'F8FAFC';
  const boldAttr = style.bold ? ' b="1"' : '';
  const alignAttr = style.align ? ` algn="${style.align}"` : '';
  const prst = style.prst || 'rect';
  const paras = (lines && lines.length ? lines : ['']).map((line) => {
    const txt = String(line || '');
    return txt
      ? `          <a:p><a:pPr${alignAttr}/><a:r><a:rPr lang="de-DE" sz="${fontSize}"${boldAttr}><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:rPr><a:t>${escXml(txt)}</a:t></a:r></a:p>`
      : `          <a:p><a:pPr${alignAttr}/><a:endParaRPr lang="de-DE" sz="${fontSize}"/></a:p>`;
  });
  return `      <p:sp>
        <p:nvSpPr><p:cNvPr id="${id}" name="${escXml(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
          <a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>
          ${fillXml}
          ${borderXml}
        </p:spPr>
        <p:txBody>
          <a:bodyPr wrap="square" lIns="91440" tIns="45720" rIns="91440" bIns="45720"/>
          <a:lstStyle/>
${paras.join('\n')}
        </p:txBody>
      </p:sp>`;
}

function pptxTableXml(id, name, rect, columns, rows, isDark) {
  const sx = 9525;
  const sy = 9525;
  const x = Math.round(rect.x * sx);
  const y = Math.round(rect.y * sy);
  const cx = Math.max(95250, Math.round(rect.w * sx));
  const cy = Math.max(95250, Math.round(rect.h * sy));
  const colCount = Math.max(1, columns.length || (rows[0] ? rows[0].length : 1));
  const colW = Math.round(cx / colCount);
  const allRows = [];
  if (columns.length) allRows.push({ cells: columns, isHeader: true });
  for (const r of rows) {
    allRows.push({ cells: Array.isArray(r) ? r : Object.values(r || {}), isHeader: false });
  }
  if (allRows.length === 0) return '';
  const rowH = Math.max(228600, Math.round(cy / allRows.length));
  const gridCols = Array.from({ length: colCount }, () => `          <a:gridCol w="${colW}"/>`).join('\n');
  const headerFill = isDark ? '1E293B' : 'E2E8F0';
  const rowFill = isDark ? '0F172A' : 'FFFFFF';
  const textColor = isDark ? 'F8FAFC' : '0F172A';
  const trXml = allRows.map((r) => {
    const fill = r.isHeader ? headerFill : rowFill;
    const bold = r.isHeader ? ' b="1"' : '';
    const tcs = Array.from({ length: colCount }, (_, ci) => {
      const cell = r.cells[ci];
      let val = '';
      if (cell && typeof cell === 'object') {
        val = typeof cell.html === 'string'
          ? cell.html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
          : String(cell.text ?? cell.label ?? '');
      } else if (cell != null) {
        val = String(cell);
      }
      return `            <a:tc>
              <a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="de-DE" sz="1200"${bold}><a:solidFill><a:srgbClr val="${textColor}"/></a:solidFill></a:rPr><a:t>${escXml(val)}</a:t></a:r></a:p></a:txBody>
              <a:tcPr><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr>
            </a:tc>`;
    }).join('\n');
    return `          <a:tr h="${rowH}">\n${tcs}\n          </a:tr>`;
  }).join('\n');

  return `      <p:graphicFrame>
        <p:nvGraphicFramePr><p:cNvPr id="${id}" name="${escXml(name)}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>
        <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
        <a:graphic>
          <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
            <a:tbl>
              <a:tblPr firstRow="1" bandRow="1"/>
              <a:tblGrid>
${gridCols}
              </a:tblGrid>
${trXml}
            </a:tbl>
          </a:graphicData>
        </a:graphic>
      </p:graphicFrame>`;
}

function pptxPicXml(id, name, rect, rId) {
  const sx = 9525;
  const sy = 9525;
  const x = Math.round(rect.x * sx);
  const y = Math.round(rect.y * sy);
  const cx = Math.max(95250, Math.round(rect.w * sx));
  const cy = Math.max(95250, Math.round(rect.h * sy));
  return `      <p:pic>
        <p:nvPicPr><p:cNvPr id="${id}" name="${escXml(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>
        <p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
        <p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>
      </p:pic>`;
}

function resolveImageBuffer(src, baseDir, sharedAssetsDir) {
  if (!src || typeof src !== 'string') return null;
  if (src.startsWith('data:image/')) {
    const m = src.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!m) return null;
    const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase().replace('svg+xml', 'svg');
    if (!['png', 'jpg', 'webp', 'gif'].includes(ext)) return null;
    return { buf: Buffer.from(m[2], 'base64'), ext };
  }
  if (baseDir && !/^https?:\/\//i.test(src)) {
    const clean = src.split('?')[0].split('#')[0].replace(/\\/g, '/');
    const isShared = clean.startsWith('shared-assets/');
    const rootDir = isShared
      ? (sharedAssetsDir ? path.resolve(sharedAssetsDir) : path.resolve(baseDir, 'shared-assets'))
      : path.resolve(baseDir, 'assets');
    const rel = isShared
      ? clean.slice('shared-assets/'.length)
      : (clean.startsWith('assets/') ? clean.slice('assets/'.length) : clean);
    const candidate = path.resolve(rootDir, rel);
    try {
      const realRoot = fs.realpathSync(rootDir);
      const realFile = fs.realpathSync(candidate);
      if (realFile !== realRoot && !realFile.startsWith(realRoot + path.sep)) return null;
      if (fs.statSync(realFile).isFile()) {
        const ext = path.extname(realFile).toLowerCase().replace(/^\./, '') || 'png';
        if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
          return { buf: fs.readFileSync(realFile), ext: ext === 'jpeg' ? 'jpg' : ext };
        }
      }
    } catch {
      return null;
    }
  }
  return null;
}

function stripHtmlTags(s) {
  return String(s ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function moduleToTextLines(mod) {
  const t = mod.type;
  if (t === 'heading' || t === 'paragraph' || t === 'foot') {
    return [mod.text || mod.title || (mod.html ? stripHtmlTags(mod.html) : '')];
  }
  if (t === 'quote') {
    const lines = [mod.text ? `"${mod.text}"` : ''];
    if (mod.author) lines.push(`- ${mod.author}`);
    return lines;
  }
  if (t === 'callout') {
    const lines = [];
    if (mod.title) lines.push(mod.title);
    if (mod.text) lines.push(mod.text);
    else if (mod.html) lines.push(stripHtmlTags(mod.html));
    return lines;
  }
  if (t === 'list') {
    return (mod.items || []).map((it) => `• ${typeof it === 'string' ? it : (it.text || it.title || (it.html ? stripHtmlTags(it.html) : ''))}`);
  }
  if (t === 'code') {
    return String(mod.code || mod.text || '').split(/\r?\n/);
  }
  if (t === 'tags') {
    return [(mod.items || mod.tags || []).map((x) => (typeof x === 'string' ? x : x.label || x.text || '')).join('  |  ')];
  }
  if (t === 'kpiCards') {
    return (mod.items || mod.cards || []).map((c) => {
      const val = c.valueText ?? c.value ?? '';
      const unit = c.unit ? ' ' + c.unit : '';
      return `${c.label || c.title || ''}: ${val}${unit}${c.delta ? ' (' + c.delta + ')' : ''}`;
    });
  }
  if (t === 'pricing') {
    return (mod.tiers || mod.items || []).map((tier) => {
      const name = tier.name || tier.title || tier.label || '';
      const price = tier.price || tier.text || tier.desc || '';
      const feats = Array.isArray(tier.features) && tier.features.length ? ` (${tier.features.join(', ')})` : '';
      return `${name}${price ? ': ' + price : ''}${feats}`;
    });
  }
  if (t === 'pillars' || t === 'timeline' || t === 'agenda') {
    const list = mod.pillars || mod.events || mod.items || mod.steps || mod.entries || [];
    return list.map((it) => `${it.title || it.label || it.time || ''}: ${it.text || it.desc || ''}`);
  }
  if (t === 'compare') {
    const lTitle = mod.leftTitle || mod.left?.title || 'Links';
    const lItems = mod.leftItems || mod.left?.items || [];
    const rTitle = mod.rightTitle || mod.right?.title || 'Rechts';
    const rItems = mod.rightItems || mod.right?.items || [];
    const out = [];
    if (mod.left || mod.leftTitle || mod.leftItems) out.push(`${lTitle}: ${lItems.join(', ')}`);
    if (mod.right || mod.rightTitle || mod.rightItems) out.push(`${rTitle}: ${rItems.join(', ')}`);
    return out;
  }
  if (t === 'matrix') {
    return (mod.quadrants || mod.items || []).map((q) => `${q.title || q.label || ''}: ${q.text || ''}`);
  }
  if (t === 'tabs') {
    const activeIdx = Number.isFinite(mod.activeTab) ? mod.activeTab : 0;
    const tab = (mod.tabs || [])[activeIdx] || (mod.tabs || [])[0];
    return tab ? [tab.title || tab.label || '', tab.text || tab.content || (tab.html ? stripHtmlTags(tab.html) : '')].filter(Boolean) : ['Tabs'];
  }
  if (t === 'panel') {
    const lines = [];
    if (mod.title) lines.push(mod.title);
    if (Array.isArray(mod.modules)) lines.push(...mod.modules.flatMap(moduleToTextLines));
    else if (mod.text) lines.push(mod.text);
    else if (mod.html) lines.push(stripHtmlTags(mod.html));
    return lines;
  }
  if (t === 'grid2') {
    const left = Array.isArray(mod.left) ? mod.left.flatMap(moduleToTextLines) : [];
    const right = Array.isArray(mod.right) ? mod.right.flatMap(moduleToTextLines) : [];
    const cols = Array.isArray(mod.cols) ? mod.cols.flatMap(moduleToTextLines) : [];
    return [...left, ...right, ...cols].filter(Boolean);
  }
  if (t === 'funnel') {
    return (mod.stages || mod.steps || mod.items || []).map((s) => `${s.label || s.title || ''}: ${s.value ?? s.text ?? ''}`);
  }
  if (t === 'poll') {
    const lines = [mod.question || 'Umfrage'];
    for (const opt of (mod.options || [])) {
      lines.push(`• ${typeof opt === 'string' ? opt : (opt.label || opt.text || '')}`);
    }
    return lines;
  }
  if (t === 'chart') return [`[Diagramm: ${mod.title || mod.chartType || 'Chart'}]`];
  if (t === 'diagram') return [`[Schaubild: ${mod.title || mod.diagramType || 'Diagram'}]`];
  if (t === 'balanceSheet') {
    const lines = [mod.title || 'Balance Sheet'];
    for (const a of (mod.assets || [])) lines.push(`${a.label || a.name || ''}: ${a.value ?? ''}`);
    for (const l of (mod.liabilities || [])) lines.push(`${l.label || l.name || ''}: ${l.value ?? ''}`);
    return lines.length > 1 ? lines : [`[Bilanz: ${mod.title || 'Balance Sheet'}]`];
  }
  if (t === 'formula') return [mod.latex || mod.formula || mod.expr || mod.text || '[Formel]'];
  if (t === 'qr') return [`[QR-Code: ${mod.url || mod.text || ''}]`];
  if (t === 'icon') return [`[Icon: ${mod.name || mod.icon || ''}]`];
  return [mod.title || mod.text || (mod.html ? stripHtmlTags(mod.html) : `[${t}]`)];
}

/**
 * Erstellt aus einer ShowKit deck-spec.json eine editierbare OpenXML-PPTX-Datei (ZIP-Buffer)
 * im 16:9-Format (9144000 x 5143500 EMUs = 960x540 Stage * 9525), komplett ohne externe Dependencies.
 * @param {object} rawSpec
 * @param {{ includeHidden?: boolean, baseDir?: string, modulePngs?: Record<string, Buffer|Uint8Array> }} [opts]
 * @returns {Buffer}
 */
export function buildEditablePptxBuffer(rawSpec, opts = {}) {
  const spec = filterVisibleSpec(rawSpec, { includeHidden: Boolean(opts.includeHidden) });
  const slides = Array.isArray(spec?.topics)
    ? spec.topics.flatMap((t) => (Array.isArray(t?.slides) ? t.slides : []))
    : (Array.isArray(spec?.slides) ? spec.slides : []);
  if (!slides.length) {
    throw new Error('showkit-export: mindestens eine Folie fuer editierbares PPTX erforderlich');
  }

  const count = slides.length;
  const rawBg = normHexColor(spec.theme?.bg, spec.theme?.mode === 'light' ? 'F8FAFC' : '070D1A');
  const explicitMode = spec.theme?.mode === 'light' || spec.theme?.mode === 'dark' ? spec.theme.mode : null;
  const lum = (parseInt(rawBg.slice(0, 2), 16) * 0.2126) +
    (parseInt(rawBg.slice(2, 4), 16) * 0.7152) +
    (parseInt(rawBg.slice(4, 6), 16) * 0.0722);
  const isDark = explicitMode ? explicitMode === 'dark' : lum < 128;
  const defaultBg = rawBg;
  const defaultFg = normHexColor(spec.theme?.txt, isDark ? 'F8FAFC' : '0F172A');
  const cardBg = normHexColor(spec.theme?.panel, isDark ? '0F172A' : 'FFFFFF');
  const cardBorder = normHexColor(spec.theme?.line, isDark ? '334155' : 'CBD5E1');

  const notesIndices = [];
  const slideNotes = slides.map((s, i) => {
    const n = typeof s.notes === 'string' && s.notes.trim() ? s.notes.trim() : '';
    if (n) notesIndices.push(i + 1);
    return n;
  });
  const hasNotes = notesIndices.length > 0;

  const mediaEntries = [];
  const mediaExts = new Set();
  let mediaCounter = 1;

  const slideXmls = [];
  const slideRelsXmls = [];

  for (let si = 0; si < count; si++) {
    const slide = slides[si];
    const idx = si + 1;
    const bgHex = normHexColor(slide.background?.color, defaultBg);
    const shapes = [];
    const mediaRels = [];
    let spId = 2;
    let nextRelId = slideNotes[si] ? 3 : 2;

    if (slide.title) {
      shapes.push(pptxTextBoxXml(
        spId++,
        'Slide Title',
        { x: 48, y: 28, w: 864, h: 52 },
        [slide.title],
        { fontSize: 26, bold: true, color: defaultFg }
      ));
    }

    let flowY = slide.title ? 96 : 40;
    const modules = Array.isArray(slide.modules) ? slide.modules : [];
    for (let mi = 0; mi < modules.length; mi++) {
      const mod = modules[mi];
      if (!mod || typeof mod !== 'object') continue;
      const ed = mod._editor && Number.isFinite(mod._editor.x) && Number.isFinite(mod._editor.y)
        ? {
            x: mod._editor.x,
            y: mod._editor.y,
            w: Number.isFinite(mod._editor.w) ? mod._editor.w : 400,
            h: Number.isFinite(mod._editor.h) ? mod._editor.h : 120
          }
        : { x: 48, y: flowY, w: 864, h: 90 };

      if (!mod._editor || !Number.isFinite(mod._editor.y)) {
        flowY += ed.h + 14;
      }

      const key = `${si}:${mi}`;
      const preRenderedPng = opts.modulePngs && opts.modulePngs[key];

      if (preRenderedPng) {
        const fileName = `media${mediaCounter++}.png`;
        const rId = `rId${nextRelId++}`;
        mediaExts.add('png');
        mediaEntries.push({ name: `ppt/media/${fileName}`, data: Buffer.from(preRenderedPng) });
        mediaRels.push({ rId, fileName });
        shapes.push(pptxPicXml(spId++, mod.type || 'Module', ed, rId));
        continue;
      }

      if (mod.type === 'table') {
        const tblXml = pptxTableXml(spId++, 'Table', ed, mod.headers || mod.columns || [], mod.rows || [], isDark);
        if (tblXml) shapes.push(tblXml);
      } else if (mod.type === 'shape') {
        const prstMap = {
          rect: 'rect',
          ellipse: 'ellipse',
          circle: 'ellipse',
          roundRect: 'roundRect',
          pill: 'roundRect',
          diamond: 'diamond',
          rightArrow: 'rightArrow',
          arrow: 'rightArrow',
          'arrow-curved': 'rightArrow',
          'callout-bubble': 'wedgeRoundRectCallout',
          line: 'line'
        };
        const prst = prstMap[mod.kind || mod.shape] || 'rect';
        const shapeLabel = mod.label || mod.text;
        shapes.push(pptxTextBoxXml(
          spId++,
          'Shape',
          ed,
          shapeLabel ? [shapeLabel] : [],
          {
            prst,
            fill: mod.fill ? normHexColor(mod.fill, cardBg) : cardBg,
            border: mod.stroke ? normHexColor(mod.stroke, cardBorder) : cardBorder,
            color: defaultFg,
            align: 'ctr'
          }
        ));
      } else if (mod.type === 'image') {
        const img = resolveImageBuffer(mod.src, opts.baseDir, opts.sharedAssetsDir);
        if (img) {
          const fileName = `media${mediaCounter++}.${img.ext}`;
          const rId = `rId${nextRelId++}`;
          mediaExts.add(img.ext);
          mediaEntries.push({ name: `ppt/media/${fileName}`, data: img.buf });
          mediaRels.push({ rId, fileName });
          shapes.push(pptxPicXml(spId++, mod.alt || 'Image', ed, rId));
        } else {
          shapes.push(pptxTextBoxXml(
            spId++,
            'Image Placeholder',
            ed,
            [`[Bild: ${mod.alt || mod.src || 'ohne Quelle'}]`],
            { fill: cardBg, border: cardBorder, color: defaultFg, align: 'ctr' }
          ));
        }
      } else {
        const lines = moduleToTextLines(mod);
        const isHeading = mod.type === 'heading';
        const hasCardStyle = ['callout', 'quote', 'code', 'kpiCards', 'pillars', 'compare', 'timeline', 'agenda', 'matrix', 'pricing', 'tabs', 'poll'].includes(mod.type);
        shapes.push(pptxTextBoxXml(
          spId++,
          mod.type || 'Text',
          ed,
          lines,
          {
            fontSize: isHeading ? 20 : 13,
            bold: isHeading,
            color: defaultFg,
            fill: hasCardStyle ? cardBg : null,
            border: hasCardStyle ? cardBorder : null
          }
        ));
      }
    }

    const slideXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
      '  <p:cSld>\n' +
      `    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bgHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>\n` +
      '    <p:spTree>\n' +
      '      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>\n' +
      '      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>\n' +
      shapes.join('\n') + '\n' +
      '    </p:spTree>\n' +
      '  </p:cSld>\n' +
      '  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>\n' +
      '</p:sld>\n';

    slideXmls.push(slideXml);
    slideRelsXmls.push(xmlEditableSlideRels(idx, Boolean(slideNotes[si]), mediaRels));
  }

  const entries = [
    { name: '[Content_Types].xml', data: xmlEditableContentTypes(count, notesIndices, Array.from(mediaExts)) },
    { name: '_rels/.rels', data: xmlRootRels() },
    { name: 'ppt/presentation.xml', data: xmlEditablePresentation(count, hasNotes) },
    { name: 'ppt/_rels/presentation.xml.rels', data: xmlPresentationRels(count, hasNotes) },
    { name: 'ppt/slideMasters/slideMaster1.xml', data: xmlSlideMaster() },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', data: xmlSlideMasterRels() },
    { name: 'ppt/slideLayouts/slideLayout1.xml', data: xmlSlideLayout() },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', data: xmlSlideLayoutRels() },
    { name: 'ppt/theme/theme1.xml', data: xmlTheme() },
    {
      name: 'ppt/presProps.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>\n'
    },
    {
      name: 'ppt/viewProps.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>\n'
    },
    {
      name: 'ppt/tableStyles.xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>\n'
    }
  ];

  if (hasNotes) {
    entries.push(
      { name: 'ppt/notesMasters/notesMaster1.xml', data: xmlNotesMaster() },
      { name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', data: xmlNotesMasterRels() }
    );
  }

  for (let i = 0; i < count; i++) {
    const idx = i + 1;
    entries.push({ name: `ppt/slides/slide${idx}.xml`, data: slideXmls[i] });
    entries.push({ name: `ppt/slides/_rels/slide${idx}.xml.rels`, data: slideRelsXmls[i] });
    if (slideNotes[i]) {
      entries.push({ name: `ppt/notesSlides/notesSlide${idx}.xml`, data: xmlNotesSlide(slideNotes[i]) });
      entries.push({ name: `ppt/notesSlides/_rels/notesSlide${idx}.xml.rels`, data: xmlNotesSlideRels(idx) });
    }
  }

  for (const m of mediaEntries) {
    entries.push(m);
  }

  return buildZipBuffer(entries);
}
