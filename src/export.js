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
        out.push(line.replace(/^export\s+/, ''));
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

/**
 * Betten lokale Deck-Assets (`assets/...`) als Data-URIs in eine geklonte Spec ein,
 * sodass HTML/PDF/PPTX vollstaendig offline/self-contained funktionieren.
 * @param {Object} rawSpec
 * @param {string} baseDir
 * @returns {Object}
 */
export function inlineSpecAssets(rawSpec, baseDir) {
  if (!rawSpec || typeof rawSpec !== 'object') return rawSpec;
  const spec = JSON.parse(JSON.stringify(rawSpec));
  if (!baseDir) return spec;
  const assetsRoot = path.resolve(baseDir, 'assets');
  if (!fs.existsSync(assetsRoot)) return spec;
  let realAssets;
  try {
    realAssets = fs.realpathSync(assetsRoot);
  } catch (_) {
    return spec;
  }

  const resolveAssetUri = (src) => {
    if (typeof src !== 'string') return src;
    const trimmed = src.trim();
    if (!trimmed.startsWith('assets/') && !trimmed.startsWith('./assets/')) return src;
    const rel = trimmed.replace(/^\.\//, '');
    const candidate = path.resolve(baseDir, rel);
    try {
      const real = fs.realpathSync(candidate);
      if (!real.startsWith(realAssets + path.sep)) return src;
      const ext = path.extname(real).toLowerCase();
      const mime = ASSET_MIME[ext];
      if (!mime) return src;
      const b64 = fs.readFileSync(real).toString('base64');
      return 'data:' + mime + ';base64,' + b64;
    } catch (_) {
      return src;
    }
  };

  if (spec.master && typeof spec.master === 'object' && spec.master.logoSrc) {
    spec.master.logoSrc = resolveAssetUri(spec.master.logoSrc);
  }
  const walkMods = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string') m.src = resolveAssetUri(m.src);
      if (Array.isArray(m.modules)) walkMods(m.modules);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => walkMods(c && c.modules));
    });
  };
  (Array.isArray(spec.topics) ? spec.topics : []).forEach((t) => {
    (Array.isArray(t && t.slides) ? t.slides : []).forEach((s) => walkMods(s && s.modules));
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
  spec = inlineSpecAssets(spec, path.dirname(specAbs));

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
      headScripts: '<script>window.SHOWKIT_SPEC = ' + specJson + ';</script>\n',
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

async function renderHtmlToPdf(html, opts = {}) {
  const browser = await launchExportBrowser();
  try {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1
    });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await waitForPageReady(page);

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

    const info = await page.evaluate(() => ({
      menuCount: document.querySelectorAll('#menuList li.detail').length,
      slideCount: document.querySelectorAll('.slide').length
    }));
    const count = info.menuCount || info.slideCount || 1;
    const slideWaitMs = typeof opts.slideWaitMs === 'number' ? opts.slideWaitMs : 1500;
    const pngs = [];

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
        }
      }
    }

    const buffer = buildPptxBuffer(pngs);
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

function buildZipBuffer(entries) {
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

function xmlContentTypes(count) {
  const slideOverrides = [];
  for (let i = 1; i <= count; i++) {
    slideOverrides.push(
      '  <Override PartName="/ppt/slides/slide' + i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'
    );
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

function xmlPresentation(count) {
  const sldIds = [];
  for (let i = 1; i <= count; i++) {
    sldIds.push('    <p:sldId id="' + (255 + i) + '" r:id="rId' + (i + 1) + '"/>');
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ' +
    'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">\n' +
    '  <p:sldMasterIdLst>\n' +
    '    <p:sldMasterId id="2147483648" r:id="rId1"/>\n' +
    '  </p:sldMasterIdLst>\n' +
    '  <p:sldIdLst>\n' +
    sldIds.join('\n') + '\n' +
    '  </p:sldIdLst>\n' +
    '  <p:sldSz cx="' + SLIDE_CX + '" cy="' + SLIDE_CY + '"/>\n' +
    '  <p:notesSz cx="6858000" cy="9144000"/>\n' +
    '</p:presentation>\n';
}

function xmlPresentationRels(count) {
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

function xmlSlideRels(index) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
    '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>\n' +
    '  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image' + index + '.png"/>\n' +
    '</Relationships>\n';
}

/**
 * Erstellt aus einer Liste von PNG-Slide-Buffern eine valide OpenXML-PPTX-Datei (ZIP-Buffer)
 * im 16:9-Breitbildformat (12192000 x 6858000 EMUs), komplett ohne externe Dependencies.
 * @param {Array<Buffer|Uint8Array>} pngBuffers
 * @returns {Buffer}
 */
export function buildPptxBuffer(pngBuffers) {
  if (!Array.isArray(pngBuffers) || !pngBuffers.length) {
    throw new Error('showkit-export: mindestens ein Slide-PNG fuer PPTX erforderlich');
  }
  const count = pngBuffers.length;
  const entries = [
    { name: '[Content_Types].xml', data: xmlContentTypes(count) },
    { name: '_rels/.rels', data: xmlRootRels() },
    { name: 'ppt/presentation.xml', data: xmlPresentation(count) },
    { name: 'ppt/_rels/presentation.xml.rels', data: xmlPresentationRels(count) },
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

  for (let i = 0; i < count; i++) {
    const idx = i + 1;
    entries.push({ name: 'ppt/slides/slide' + idx + '.xml', data: xmlSlide(idx) });
    entries.push({ name: 'ppt/slides/_rels/slide' + idx + '.xml.rels', data: xmlSlideRels(idx) });
    entries.push({ name: 'ppt/media/image' + idx + '.png', data: Buffer.from(pngBuffers[i]) });
  }

  return buildZipBuffer(entries);
}
