/**
 * @file src/sdk/visual.js: Visual-Verify-Engine fuer multimodale LLMs.
 * Rendert Folien einer ShowKit Deck-Spec via Playwright Chromium als PNG
 * (auf Disk und/oder als Base64 fuer MCP-Image-Antworten) inkl. echtem DOM-Overflow-Check.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exportSpecHtml, filterVisibleSpec, inlineSpecAssets } from '../export.js';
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
    parsedSpec = inlineSpecAssets(norm.spec, opts.baseDir || process.cwd(), opts);
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-visual-'));
    specPath = path.join(tmpDir, 'deck-spec.json');
    fs.writeFileSync(specPath, JSON.stringify(parsedSpec, null, 2), 'utf8');
  } else {
    throw new Error('renderSlidePreviews erwartet einen Dateipfad oder ein Deck-Spec-Objekt');
  }

  if (outDir) fs.mkdirSync(outDir, { recursive: true });

  const visibleSpec = filterVisibleSpec(parsedSpec);
  const flatMeta = [];
  (visibleSpec?.topics || []).forEach((t) => {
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
      } else if (idx > 0) {
        await page.keyboard.press('ArrowRight');
      }
      await page.waitForTimeout(waitMs);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      const domAudit = await page.evaluate(() => {
        const warns = [];
        const issues = [];
        const slide = document.querySelector('.slide.active');
        if (!slide) {
          warns.push('Keine aktive Folie gefunden');
          issues.push({ kind: 'missing-slide', message: 'Keine aktive Folie gefunden' });
          return { warns, issues };
        }
        const sRect = slide.getBoundingClientRect();
        let modEls = Array.from(slide.querySelectorAll('.wysiwyg-module-runtime'));
        if (modEls.length === 0) {
          modEls = Array.from(slide.querySelectorAll('.slide-body > *'));
        }
        const rects = [];

        const hdrEl = slide.querySelector('.slide-fit > h1');
        const hRect = hdrEl ? hdrEl.getBoundingClientRect() : null;

        modEls.forEach((el, mi) => {
          const r = el.getBoundingClientRect();
          rects.push({ mi, r });
          if (r.right > sRect.right + 8 || r.bottom > sRect.bottom + 8 || r.left < sRect.left - 8 || r.top < sRect.top - 4) {
            const msg = `Modul #${mi + 1} ragt sichtbar ueber den Folienrand hinaus.`;
            warns.push(msg);
            issues.push({ kind: 'edge', modIndex: mi, message: msg });
          }
          if (el.scrollHeight > el.clientHeight + 12 && el.clientHeight > 0) {
            const neededStageH = Math.ceil((el.scrollHeight / Math.max(1, sRect.height)) * 540);
            const msg = `Modul #${mi + 1} hat vertikalen Text-Ueberlauf (${el.scrollHeight}px > ${el.clientHeight}px, empfohlene Mindesthoehe: ${neededStageH}px).`;
            warns.push(msg);
            issues.push({ kind: 'overflow', modIndex: mi, neededStageH, message: msg });
          }
          if (hRect && hRect.height > 0 && r.top < hRect.bottom - 2 && r.bottom > hRect.top && r.left < hRect.right && r.right > hRect.left) {
            const overlapPx = Math.round(hRect.bottom - r.top);
            const msg = `Modul #${mi + 1} ueberlappt den Folientitel um ${overlapPx}px.`;
            warns.push(msg);
            issues.push({ kind: 'header-overlap', modIndex: mi, message: msg });
          }
        });

        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i].r;
            const b = rects[j].r;
            const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
            const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            const interArea = ox * oy;
            if (interArea <= 0) continue;
            const minArea = Math.min(a.width * a.height, b.width * b.height);
            const ratio = minArea > 0 ? interArea / minArea : 0;
            if (ratio > 0.12) {
              const msg = `Modul #${rects[i].mi + 1} und #${rects[j].mi + 1} ueberlappen sich im DOM zu ${Math.round(ratio * 100)}%.`;
              warns.push(msg);
              issues.push({ kind: 'overlap', modIndex: rects[j].mi, message: msg });
            }
          }
        }
        return { warns, issues };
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
        domWarnings: domAudit.warns,
        domIssues: domAudit.issues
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
