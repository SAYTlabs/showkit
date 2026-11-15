// E2E test for ShowKit WYSIWYG Editor v1.0.0 with Playwright
// Run: node test/e2e/wysiwyg.spec.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4199 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;

let server;
let browser;
let tmpDir;
let failures = 0;
let passes = 0;

function ok(name, cond, detail = '') {
  if (cond) {
    passes++;
    console.log(`  ✅ ${name}`);
  } else {
    failures++;
    console.log(`  ❌ ${name}${detail ? ` (${detail})` : ''}`);
  }
}

async function startServer(deckDir, port) {
  const proc = spawn(process.execPath, [path.join(ROOT, 'bin/showkit-dev.js'), deckDir, String(port)], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    let settled = false;
    let output = '';
    const finish = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error(`Server-Start Timeout: ${output}`)), 8000);
    proc.stdout.on('data', (chunk) => {
      output += chunk.toString();
      if (output.includes(`localhost:${port}`) || output.includes(`127.0.0.1:${port}`)) {
        finish();
      }
    });
    proc.stderr.on('data', (chunk) => {
      output += chunk.toString();
    });
    proc.on('exit', (code) => {
      finish(new Error(`Dev-Server beendet mit Code ${code}: ${output}`));
    });
  });

  return proc;
}

async function main() {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-e2e-'));
  const tmpDeckDir = path.join(tmpDir, 'spec-demo');
  fs.cpSync(path.join(ROOT, 'examples/spec-demo'), tmpDeckDir, { recursive: true });
  const tmpSpecPath = path.join(tmpDeckDir, 'deck-spec.json');
  const originalSpecRaw = fs.readFileSync(tmpSpecPath, 'utf8');

  server = await startServer(tmpDeckDir, PORT);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  console.log('\n=== E2E: ShowKit WYSIWYG Editor ===\n');

  // 1. Editor laden & Struktur / Fabric / Sicherheit pruefen
  await page.goto(`${BASE}/?edit=2`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#wysiwyg-editor .ed-toolbar', { timeout: 8000 });
  await page.waitForSelector('#fabric-canvas', { timeout: 8000 });
  await page.waitForTimeout(300);

  const initInfo = await page.evaluate(() => ({
    fabricLoaded: typeof window.fabric !== 'undefined',
    editMode: window.__SHOWKIT_EDIT === true,
    hasCanvasRef: Boolean(window.__showkitCanvas),
    hasEditorShell: Boolean(document.querySelector('#wysiwyg-editor')),
    hasToolbar: Boolean(document.querySelector('.ed-toolbar')),
    hasLeftPanel: Boolean(document.querySelector('.ed-left-panel')),
    hasCanvasArea: Boolean(document.querySelector('.ed-canvas-area')),
    hasInspector: Boolean(document.querySelector('.ed-inspector')),
    topicCount: document.querySelectorAll('.ed-topic-header').length,
    slideCount: document.querySelectorAll('.ed-slide-item').length,
    scripts: [...document.querySelectorAll('script[src]')].map((s) => s.src),
    canvasEl: (() => {
      const c = document.querySelector('#fabric-canvas');
      return c ? { w: c.width, h: c.height } : null;
    })()
  }));

  ok('Fabric.js & window.__showkitCanvas geladen', initInfo.fabricLoaded && initInfo.hasCanvasRef);
  ok('WYSIWYG-Editor-Layout vollstaendig gemountet',
    initInfo.editMode && initInfo.hasEditorShell && initInfo.hasToolbar
    && initInfo.hasLeftPanel && initInfo.hasCanvasArea && initInfo.hasInspector);
  ok('Outline listet Themen und Folien der Spec', initInfo.topicCount >= 1 && initInfo.slideCount >= 2);
  ok('Canvas-Element mit gueltiger Groesse vorhanden', Boolean(initInfo.canvasEl && initInfo.canvasEl.w > 0 && initInfo.canvasEl.h > 0));
  ok('Keine file:// Script-Quellen', !initInfo.scripts.some((s) => s.startsWith('file://')));
  ok('Keine initialen PageErrors oder file:// Konsolenfehler',
    pageErrors.length === 0 && !consoleErrors.some((e) => e.includes('file://')));

  // 2. Fit-to-View & Zoom-Steuerung
  const checkFitsArea = () => page.evaluate(() => {
    const container = document.querySelector('.canvas-container');
    const area = document.querySelector('.ed-canvas-area');
    if (!container || !area) return null;
    const cr = container.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    return {
      cw: Math.round(cr.width),
      ch: Math.round(cr.height),
      aw: Math.round(ar.width),
      ah: Math.round(ar.height),
      zoomText: document.querySelector('#zoom-val')?.textContent?.trim() || '',
      fits: cr.width <= ar.width + 10 && cr.height <= ar.height + 10
    };
  });

  const initialFit = await checkFitsArea();
  ok('Canvas passt nach Initialisierung in den Viewport', initialFit?.fits === true, JSON.stringify(initialFit));

  const toolbarIds = await page.evaluate(() => (
    ['#btn-undo', '#btn-redo', '#btn-zoom-in', '#btn-zoom-reset', '#btn-split-preview', '#btn-preview', '#btn-present', '#btn-export-png', '#btn-save']
      .every((sel) => Boolean(document.querySelector(sel)))
  ));
  ok('Alle wichtigen Toolbar-Buttons vorhanden', toolbarIds);

  const zoomBefore = initialFit?.zoomText;
  await page.click('#btn-zoom-in');
  await page.waitForTimeout(100);
  const zoomAfterIn = await page.textContent('#zoom-val');
  await page.click('#btn-zoom-reset');
  await page.waitForTimeout(150);
  const afterResetFit = await checkFitsArea();
  ok('Zoom-In aendert Faktor und Fit-Button (#btn-zoom-reset) passt Canvas wieder ein',
    zoomAfterIn !== zoomBefore && afterResetFit?.zoomText === zoomBefore && afterResetFit?.fits === true,
    `${zoomBefore} -> ${zoomAfterIn} -> ${afterResetFit?.zoomText}`);

  // Hilfsfunktion: Liest Inspector- & Statusbar-Zustand des selektierten Moduls
  const readSelectedInspector = () => page.evaluate(() => {
    const textInp = document.querySelector('.ed-inspector input[type="text"]');
    const posInputs = [...document.querySelectorAll('.ed-inspector .ed-pos-inp')];
    const activeObj = window.__showkitCanvas?.getActiveObject();
    return {
      text: textInp ? textInp.value : null,
      x: posInputs[0] ? Number(posInputs[0].value) : null,
      y: posInputs[1] ? Number(posInputs[1].value) : null,
      w: posInputs[2] ? Number(posInputs[2].value) : null,
      h: posInputs[3] ? Number(posInputs[3].value) : null,
      statusSel: document.querySelector('#ed-status-sel')?.textContent?.trim() || '',
      fabricW: activeObj ? Math.round((activeObj.width || 0) * (activeObj.scaleX || 1)) : 0,
      fabricH: activeObj ? Math.round((activeObj.height || 0) * (activeObj.scaleY || 1)) : 0,
      undoDisabled: Boolean(document.querySelector('#btn-undo')?.disabled),
      redoDisabled: Boolean(document.querySelector('#btn-redo')?.disabled),
      dirtyVisible: Boolean(document.querySelector('#ed-dirty-dot')?.classList.contains('visible'))
    };
  });

  // 3. Modul hinzufuegen, bearbeiten & skalieren/resizen
  await page.click('.ed-tab[data-tab="modules"]');
  await page.waitForSelector('.ed-palette-item[data-kind="heading"]', { timeout: 5000 });
  const countBeforeAdd = await page.evaluate(() => (
    window.__showkitCanvas.getObjects().filter((o) => o && o.type === 'group' && o.selectable !== false).length
  ));
  await page.click('.ed-palette-item[data-kind="heading"]');
  await page.waitForTimeout(150);
  const countAfterAdd = await page.evaluate(() => (
    window.__showkitCanvas.getObjects().filter((o) => o && o.type === 'group' && o.selectable !== false).length
  ));
  ok('Palette fuegt neues Heading-Modul zum Canvas hinzu', countAfterAdd === countBeforeAdd + 1, `${countBeforeAdd} -> ${countAfterAdd}`);

  // Editiere Heading-Text & Groesse im Module-Inspector (Playwright fill() loest input + change aus)
  await page.waitForSelector('.ed-inspector input[type="text"]', { timeout: 5000 });
  const headingTextInput = page.locator('.ed-inspector input[type="text"]').first();
  await headingTextInput.fill('E2E Bearbeitete Ueberschrift');
  await page.waitForTimeout(120);

  const posInputs = page.locator('.ed-inspector .ed-pos-inp');
  await posInputs.nth(2).fill('545');
  await page.waitForTimeout(100);
  await posInputs.nth(3).fill('92');
  await page.waitForTimeout(120);

  // Fokus aus Input nehmen vor Undo/Redo & Shortcuts
  await page.evaluate(() => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });

  const editedState = await readSelectedInspector();
  ok('Bearbeitung & Resize aktualisieren Inspector, Fabric-Skalierung, Statusbar & Dirty-Indikator',
    editedState.text === 'E2E Bearbeitete Ueberschrift'
    && editedState.w === 545 && editedState.h === 92
    && editedState.fabricW === 545 && editedState.fabricH === 92
    && editedState.statusSel.includes('B:545 H:92')
    && editedState.dirtyVisible === true,
    JSON.stringify(editedState));

  // 4. Lossless Undo / Redo im laufenden Editor testen
  // Letzter Commit: h=92 (davor w=545, davor Text="E2E Bearbeitete Ueberschrift")
  await page.click('#btn-undo');
  await page.waitForTimeout(150);
  const afterUndo1 = await readSelectedInspector();
  ok('Undo 1 setzt Hoehe zurueck, bewahrt Modultext & w=545 verlustfrei und aktiviert Redo',
    afterUndo1.text === 'E2E Bearbeitete Ueberschrift'
    && afterUndo1.w === 545
    && afterUndo1.h !== 92
    && afterUndo1.redoDisabled === false,
    JSON.stringify(afterUndo1));

  await page.click('#btn-undo');
  await page.waitForTimeout(100);
  await page.click('#btn-undo');
  await page.waitForTimeout(120);
  const afterUndo3 = await readSelectedInspector();
  ok('Mehrfaches Undo macht Textaenderung rueckgaengig und Redo bleibt erhalten',
    afterUndo3.text !== 'E2E Bearbeitete Ueberschrift' && afterUndo3.redoDisabled === false,
    JSON.stringify(afterUndo3));

  // 3x Redo stellt bearbeiteten Text UND exakte Groesse (w=545, h=92) verlustfrei wieder her
  await page.click('#btn-redo');
  await page.waitForTimeout(100);
  await page.click('#btn-redo');
  await page.waitForTimeout(100);
  await page.click('#btn-redo');
  await page.waitForTimeout(150);
  const afterRedo3 = await readSelectedInspector();
  ok('Lossless Redo stellt bearbeiteten Modultext sowie w=545 & h=92 exakt wieder her',
    afterRedo3.text === 'E2E Bearbeitete Ueberschrift'
    && afterRedo3.w === 545 && afterRedo3.h === 92
    && afterRedo3.fabricW === 545 && afterRedo3.fabricH === 92,
    JSON.stringify(afterRedo3));

  // 5. Folienwechsel-Persistenz pruefen (Slide 0 -> Slide 1 -> Slide 0 + Klick auf Canvas-Modul)
  await page.click('.ed-tab[data-tab="outline"]');
  await page.waitForSelector('.ed-slide-item[data-slide="1"]', { timeout: 5000 });
  await page.click('.ed-slide-item[data-topic="0"][data-slide="1"]');
  await page.waitForTimeout(200);
  const onSlide1 = await page.evaluate(() => document.querySelector('.ed-slide-item[data-topic="0"][data-slide="1"]')?.classList.contains('active'));
  await page.click('.ed-slide-item[data-topic="0"][data-slide="0"]');
  await page.waitForTimeout(200);
  const backOnSlide0 = await page.evaluate(() => document.querySelector('.ed-slide-item[data-topic="0"][data-slide="0"]')?.classList.contains('active'));

  // Waehle das zuletzt hinzugefuegte Heading-Modul per realem Mausklick auf dem Upper-Canvas aus
  const targetPoint = await page.evaluate(() => {
    const c = window.__showkitCanvas;
    const upper = document.querySelector('.upper-canvas');
    if (!c || !upper || typeof window.fabric === 'undefined') return null;
    const groups = c.getObjects().filter((o) => o && o.type === 'group' && o.selectable !== false);
    const last = groups[groups.length - 1];
    if (!last) return null;
    const rect = upper.getBoundingClientRect();
    const center = {
      x: (last.left || 0) + ((last.width || 0) * (last.scaleX || 1)) / 2,
      y: (last.top || 0) + ((last.height || 0) * (last.scaleY || 1)) / 2
    };
    const pt = window.fabric.util.transformPoint(center, c.viewportTransform);
    return { x: rect.left + pt.x, y: rect.top + pt.y, groupCount: groups.length };
  });

  if (targetPoint) {
    await page.mouse.click(targetPoint.x, targetPoint.y);
    await page.waitForTimeout(180);
  }
  const persistedAfterSwitch = await readSelectedInspector();
  ok('Bearbeiteter Modultext & Groesse (w=545, h=92) bleiben nach Folienwechsel erhalten',
    onSlide1 && backOnSlide0
    && targetPoint?.groupCount === countAfterAdd
    && persistedAfterSwitch.text === 'E2E Bearbeitete Ueberschrift'
    && persistedAfterSwitch.w === 545 && persistedAfterSwitch.h === 92,
    JSON.stringify({ onSlide1, backOnSlide0, targetPoint, persistedAfterSwitch }));

  // 6. Chart-Modul hinzufuegen & Echte Live-Vorschau (Split-Preview & Modal) testen
  await page.click('.ed-tab[data-tab="modules"]');
  await page.waitForSelector('.ed-palette-item[data-kind="chart"]', { timeout: 5000 });
  await page.click('.ed-palette-item[data-kind="chart"]');
  await page.waitForTimeout(200);

  await page.evaluate(() => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press('p');
  await page.waitForTimeout(350);

  const splitInfo = await page.evaluate(() => {
    const panel = document.querySelector('#split-preview-panel');
    const isVisible = Boolean(panel && getComputedStyle(panel).display !== 'none' && panel.getBoundingClientRect().width > 100);
    const scaler = panel?.querySelector('.wysiwyg-preview-scaler');
    const stageRuntime = scaler?.querySelector('.wysiwyg-stage-runtime');
    const svgs = scaler ? [...scaler.querySelectorAll('svg.chart')] : [];
    const hasChartShapes = svgs.some((s) => s.querySelectorAll('rect, path, circle, line').length > 0);
    const hasHeadingDom = [...(scaler?.querySelectorAll('h1, h2, h3') || [])].some((h) => h.textContent.includes('E2E Bearbeitete Ueberschrift'));
    return { isVisible, svgCount: svgs.length, hasChartShapes, hasHeadingDom, hasStageRuntime: Boolean(stageRuntime) };
  });
  ok('Split-Preview rendert echte ShowKit DOM & Chart-SVGs statt Platzhalter',
    splitInfo.isVisible && splitInfo.hasStageRuntime && splitInfo.svgCount >= 1 && splitInfo.hasChartShapes && splitInfo.hasHeadingDom,
    JSON.stringify(splitInfo));

  await page.click('#split-preview-panel .ed-split-tab[data-mode="markdown"]');
  await page.waitForTimeout(150);
  const splitMdText = await page.textContent('#split-preview-panel pre.ed-md-pre');
  ok('Split-Preview Markdown-Ansicht zeigt aktuelle Spec als Markdown',
    Boolean(splitMdText && splitMdText.includes('#') && splitMdText.includes('E2E Bearbeitete Ueberschrift')));

  await page.click('#btn-split-preview');
  await page.waitForTimeout(200);

  // 7. Vollbild-Vorschau-Modal (#preview-modal) mit Navigation & Markdown-Tab
  await page.click('#btn-preview');
  await page.waitForFunction(() => {
    const m = document.querySelector('#preview-modal');
    return Boolean(m && getComputedStyle(m).display !== 'none');
  }, { timeout: 5000 });
  await page.waitForTimeout(200);

  const modalCounter1 = (await page.textContent('#preview-counter'))?.trim();
  const modalHasLiveSvg = await page.evaluate(() => Boolean(document.querySelector('#preview-modal .ed-modal-stage svg.chart')));
  await page.click('#preview-next');
  await page.waitForTimeout(150);
  const modalCounter2 = (await page.textContent('#preview-counter'))?.trim();
  ok('Vorschau-Modal zeigt echte ShowKit-SVGs & navigiert zwischen Folien',
    modalHasLiveSvg && modalCounter1 !== modalCounter2,
    `${modalCounter1} -> ${modalCounter2}`);

  await page.click('#preview-modal .ed-modal-tab[data-mode="markdown"]');
  await page.waitForTimeout(150);
  const modalMdHasHeading = await page.evaluate(() => (
    document.querySelector('#preview-modal pre.ed-md-pre')?.textContent?.includes('##')
  ));
  ok('Vorschau-Modal Markdown-Tab rendert Markdown', modalMdHasHeading === true);

  await page.click('#preview-close');
  await page.waitForTimeout(150);
  const modalClosed = await page.evaluate(() => {
    const m = document.querySelector('#preview-modal');
    return Boolean(m && getComputedStyle(m).display === 'none');
  });
  ok('Vorschau-Modal schliesst sauber', modalClosed === true);

  // 8. PUT /__save speichert Aenderungen auf Disk (in isolierter Temp-Kopie)
  const savePromise = page.waitForResponse(
    (res) => res.url().includes('/__save') && res.request().method() === 'PUT',
    { timeout: 8000 }
  );
  await page.click('#btn-save');
  const saveRes = await savePromise;
  await page.waitForTimeout(200);

  const uiAfterSave = await page.evaluate(() => ({
    dirtyVisible: Boolean(document.querySelector('#ed-dirty-dot')?.classList.contains('visible')),
    toastText: document.querySelector('.ed-toast')?.textContent?.trim() || ''
  }));
  const savedSpec = JSON.parse(fs.readFileSync(tmpSpecPath, 'utf8'));
  const savedMods = savedSpec.topics?.[0]?.slides?.[0]?.modules || [];
  const savedHeading = savedMods.find((m) => m.type === 'heading' && m.text === 'E2E Bearbeitete Ueberschrift');
  const savedChart = savedMods.find((m) => m.type === 'chart');
  const repoSpecStillUntouched = fs.readFileSync(path.join(ROOT, 'examples/spec-demo/deck-spec.json'), 'utf8');

  ok('PUT /__save liefert 200 und leert Dirty-Indikator',
    saveRes.status() === 200 && uiAfterSave.dirtyVisible === false && uiAfterSave.toastText.includes('Gespeichert'),
    JSON.stringify({ status: saveRes.status(), ...uiAfterSave }));
  ok('Gespeicherte Spec auf Disk enthaelt bearbeiteten Heading (w=545, h=92) & Chart-Modul',
    Boolean(savedHeading && savedHeading._editor?.w === 545 && savedHeading._editor?.h === 92 && savedChart));
  ok('Original examples/spec-demo/deck-spec.json im Repo bleibt unveraendert',
    repoSpecStillUntouched === originalSpecRaw);

  // 9. Abschliessender Fehler-Check
  ok('Keine Laufzeitfehler (PAGEERROR) waehrend gesamtem E2E-Ablauf', pageErrors.length === 0, pageErrors.join('; '));

  console.log(`\n=== E2E Ergebnis: ${passes} PASS, ${failures} FAIL ===`);
  if (consoleErrors.length) {
    console.log('\nConsole errors:');
    consoleErrors.slice(0, 10).forEach((e) => console.log('  ' + e.slice(0, 140)));
  }

  return failures > 0 ? 1 : 0;
}

let exitCode = 1;
try {
  exitCode = await main();
} catch (err) {
  console.error('E2E crashed:', err);
  exitCode = 1;
} finally {
  if (browser) {
    try { await browser.close(); } catch (_) {}
  }
  if (server) {
    try { server.kill('SIGTERM'); } catch (_) {}
  }
  if (tmpDir && fs.existsSync(tmpDir)) {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
  }
}

process.exit(exitCode);
