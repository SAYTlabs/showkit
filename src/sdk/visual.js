/**
 * @file src/sdk/visual.js: Visual-Verify-Engine fuer multimodale LLMs.
 * Rendert Folien einer ShowKit Deck-Spec via Playwright Chromium als PNG
 * (auf Disk und/oder als Base64 fuer MCP-Image-Antworten) inkl. echtem DOM-Overflow-Check.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exportSpecHtml } from '../export.js';
import { loadSpecFromFile } from '../spec-imports.js';
import { normalizeSpec } from './repair.js';

const PREVIEW_CHROME_HIDE_CSS = `
#topbar, #nav, #progress, #menuBackdrop, #menu, #presOverlay, #presMode, #remoteModal, .detail-hint {
  display: none !important;
}
.slide { padding: 38px 48px 44px !important; }
.slide[data-steps-active="1"] [data-step] {
  opacity: 1 !important;
  transform: none !important;
  pointer-events: auto !important;
}
.slide .card, .slide .tbl tbody tr, .slide .foot, .slide .notes, .slide .vlab {
  opacity: 1 !important;
  animation: none !important;
}
.slide .hbar { width: var(--w, 0%) !important; transition: none !important; }
`;

async function loadPlaywright() {
  try {
    return await import('playwright');
  } catch (err) {
    throw new Error(
      'showkit-sdk visual-verify: Playwright ist erforderlich, aber nicht installiert (npm install -D playwright && npx playwright install chromium). ' +
      err.message
    );
  }
}

/**
 * Rendert ausgewaehlte oder alle Folien einer Deck-Spec als PNG-Vorschauen via Playwright.
 * @param {string|Object} specOrPath Pfad zur deck-spec.json oder Deck-Spec-Objekt
 * @param {{ outDir?: string, slides?: number[], width?: number, height?: number, waitMs?: number, includeBase64?: boolean, title?: string }} [opts]
 * @returns {Promise<{ totalSlides: number, rendered: Array<{ index: number, topic: string, title: string, filePath?: string, base64?: string, bytes: number, width: number, height: number, domWarnings: string[] }> }>}
 */
export async function renderSlidePreviews(specOrPath, opts = {}) {
  const width = Number(opts.width) > 0 ? Math.round(Number(opts.width)) : 1280;
  const height = Number(opts.height) > 0 ? Math.round(Number(opts.height)) : 720;
  const waitMs = typeof opts.waitMs === 'number' ? opts.waitMs : 550;
  const includeBase64 = Boolean(opts.includeBase64);
  const outDir = opts.outDir ? path.resolve(opts.outDir) : null;

  let tmpDir = null;
  let specPath = null;
  let parsedSpec = null;

  if (typeof specOrPath === 'string') {
    specPath = path.resolve(specOrPath);
    parsedSpec = loadSpecFromFile(specPath).spec;
  } else if (specOrPath && typeof specOrPath === 'object') {
    const norm = normalizeSpec(specOrPath, { mode: 'repair' });
    parsedSpec = norm.spec;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-visual-'));
    specPath = path.join(tmpDir, 'deck-spec.json');
    fs.writeFileSync(specPath, JSON.stringify(parsedSpec, null, 2), 'utf8');
  } else {
    throw new Error('renderSlidePreviews erwartet einen Dateipfad oder ein Deck-Spec-Objekt');
  }

  if (outDir) fs.mkdirSync(outDir, { recursive: true });

  const flatMeta = [];
  (parsedSpec?.topics || []).forEach((t) => {
    (t?.slides || []).forEach((s) => {
      flatMeta.push({ topic: t?.name || '', title: s?.title || '' });
    });
  });

  const { html } = exportSpecHtml(specPath, { title: opts.title || 'ShowKit Preview' });
  const pw = await loadPlaywright();
  const browser = await pw.chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'networkidle' });
    await page.evaluate(async () => {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
    });
    await page.addStyleTag({ content: PREVIEW_CHROME_HIDE_CSS });

    const info = await page.evaluate(() => ({
      menuCount: document.querySelectorAll('#menuList li.detail').length,
      slideCount: document.querySelectorAll('.slide').length
    }));
    const totalSlides = info.menuCount || info.slideCount || flatMeta.length || 1;
    const requested = Array.isArray(opts.slides) && opts.slides.length
      ? [...new Set(opts.slides.map((n) => Number(n) | 0).filter((n) => n >= 0 && n < totalSlides))].sort((a, b) => a - b)
      : Array.from({ length: totalSlides }, (_, i) => i);

    const rendered = [];
    for (const idx of requested) {
      if (info.menuCount > 0) {
        await page.evaluate((i) => {
          const items = document.querySelectorAll('#menuList li.detail');
          if (items[i]) items[i].click();
        }, idx);
      }
      await page.waitForTimeout(waitMs);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      const domWarnings = await page.evaluate(() => {
        const warns = [];
        const slide = document.querySelector('.slide.active');
        if (!slide) return ['Keine aktive Folie gefunden'];
        const sRect = slide.getBoundingClientRect();
        slide.querySelectorAll('.wysiwyg-module-runtime').forEach((el, mi) => {
          const r = el.getBoundingClientRect();
          if (r.right > sRect.right + 8 || r.bottom > sRect.bottom + 8 || r.left < sRect.left - 8) {
            warns.push(`Modul #${mi + 1} ragt sichtbar ueber den Folienrand hinaus.`);
          }
          if (el.scrollHeight > el.clientHeight + 18 && el.clientHeight > 0) {
            warns.push(`Modul #${mi + 1} hat vertikalen Text-Ueberlauf (${el.scrollHeight}px > ${el.clientHeight}px).`);
          }
        });
        return warns;
      });

      const buf = Buffer.from(await page.screenshot({ type: 'png' }));
      const meta = flatMeta[idx] || { topic: '', title: `Folie ${idx + 1}` };
      const entry = {
        index: idx,
        topic: meta.topic,
        title: meta.title,
        bytes: buf.length,
        width,
        height,
        domWarnings
      };
      if (outDir) {
        const fileName = `slide-${String(idx + 1).padStart(2, '0')}.png`;
        const filePath = path.join(outDir, fileName);
        fs.writeFileSync(filePath, buf);
        entry.filePath = filePath;
      }
      if (includeBase64) {
        entry.base64 = buf.toString('base64');
      }
      rendered.push(entry);
    }

    return { totalSlides, rendered };
  } finally {
    await browser.close();
    if (tmpDir && fs.existsSync(tmpDir)) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  }
}
