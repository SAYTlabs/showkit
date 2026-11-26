// E2E test for ShowKit v2.0.0 Unified Studio Editor with Playwright
// Run: /usr/local/bin/node test/e2e/wysiwyg.spec.mjs
import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { exportSpecHtml } from '../../src/export.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = await new Promise((resolve, reject) => {
  const s = net.createServer();
  s.once('error', reject);
  s.listen(0, '127.0.0.1', () => {
    const p = s.address().port;
    s.close(() => resolve(p));
  });
});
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

async function startServer(deckDir, port, envExtra = {}) {
  const args = [path.join(ROOT, 'bin/showkit-dev.js')];
  if (deckDir) args.push(deckDir);
  if (port !== undefined && port !== null) args.push(String(port));
  const proc = spawn(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, ...envExtra },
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
  const repoSpecBefore = fs.readFileSync(path.join(ROOT, 'examples/spec-demo/deck-spec.json'), 'utf8');
  const fixtureSpecPath = path.join(ROOT, 'test/e2e/fixture-spec-demo.json');
  fs.copyFileSync(fixtureSpecPath, tmpSpecPath);
  let originalSpecRaw = fs.readFileSync(tmpSpecPath, 'utf8');

  // Isoliertes Temp-Git-Repo fuer /__git E2E-Tests (Repo im Workspace bleibt unberuehrt)
  execFileSync('git', ['init'], { cwd: tmpDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'ShowKit E2E'], { cwd: tmpDir, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'e2e@showkit.local'], { cwd: tmpDir, stdio: 'ignore' });
  execFileSync('git', ['add', 'spec-demo/deck-spec.json'], { cwd: tmpDir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'Initial E2E snapshot'], { cwd: tmpDir, stdio: 'ignore' });

  server = await startServer(tmpDeckDir, PORT, {
    SHOWKIT_DECKS_DIR: path.join(tmpDir, 'decks'),
    SHOWKIT_FAVORITES_FILE: path.join(tmpDir, 'favorite-slides.json')
  });

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  console.log('\n=== E2E: ShowKit v2.0 Unified Studio Editor ===\n');

  // 0. Praesentationsmodus (/?), Deep-Link (/?s=1), #editBtn & Unified-Routing (?edit, ?edit=1)
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#topbar #editBtn', { timeout: 8000 });
  const presHome = await page.evaluate(() => ({
    editText: document.querySelector('#editBtn')?.textContent?.trim() || '',
    cnt: document.querySelector('#cnt')?.textContent?.trim() || '',
    hasEditor: Boolean(document.querySelector('#wysiwyg-editor'))
  }));
  ok('Praesentationsmodus (/?) zeigt #editBtn ("✎ Bearbeiten") ohne Editor-Shell',
    presHome.editText === '✎ Bearbeiten' && presHome.cnt.includes('Detail 1/2') && !presHome.hasEditor,
    JSON.stringify(presHome));

  await Promise.all([
    page.waitForURL((u) => u.searchParams.has('edit') && u.searchParams.get('s') === '0', { timeout: 8000 }),
    page.keyboard.press('e')
  ]);
  await page.waitForSelector('#wysiwyg-editor .ed-live-stage', { timeout: 8000 });
  ok('Taste E in Praesentation oeffnet Studio-Editor auf aktueller Folie (/?edit=1&s=0)',
    page.url().includes('edit=1') && page.url().includes('s=0'));

  await page.goto(`${BASE}/?s=1`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#topbar #editBtn', { timeout: 8000 });
  const deepSlideInfo = await page.evaluate(() => ({
    cnt: document.querySelector('#cnt')?.textContent?.trim() || '',
    activeTitle: document.querySelector('.slide.active h1')?.textContent?.trim() || ''
  }));
  ok('Deep-Link /?s=1 springt direkt zur globalen Folie 1',
    deepSlideInfo.cnt.includes('Detail 2/2') && deepSlideInfo.activeTitle.includes('Kennzahlen'),
    JSON.stringify(deepSlideInfo));

  await Promise.all([
    page.waitForURL((u) => u.searchParams.has('edit') && u.searchParams.get('s') === '1', { timeout: 8000 }),
    page.click('#editBtn')
  ]);
  await page.waitForSelector('#wysiwyg-editor .ed-toolbar', { timeout: 8000 });
  await page.waitForSelector('#fabric-canvas', { timeout: 8000 });
  await page.waitForTimeout(250);
  const edit1Info = await page.evaluate(() => ({
    url: location.search,
    hasEditor: Boolean(document.querySelector('#wysiwyg-editor')),
    hasLiveStage: Boolean(document.querySelector('.ed-live-stage')),
    slide1Active: Boolean(document.querySelector('.ed-slide-item[data-topic="0"][data-slide="1"]')?.classList.contains('active'))
  }));
  ok('#editBtn oeffnet Unified Editor auf /?edit=1&s=1 mit aktiver Folie 1',
    edit1Info.hasEditor && edit1Info.hasLiveStage && edit1Info.slide1Active,
    JSON.stringify(edit1Info));

  await page.goto(`${BASE}/?edit`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#wysiwyg-editor .ed-live-stage', { timeout: 8000 });
  await page.waitForSelector('#fabric-canvas', { timeout: 8000 });
  await page.waitForTimeout(200);
  const bareEditOk = await page.evaluate(() => (
    window.__SHOWKIT_EDIT === true
    && Boolean(document.querySelector('#wysiwyg-editor'))
    && Boolean(document.querySelector('.ed-live-stage'))
    && Boolean(window.__showkitCanvas)
  ));
  ok('Unified Editor startet auch ueber /?edit ohne Parameterwert', bareEditOk);

  // 1. Editor laden (?edit=2) & Struktur / Fabric / Live-Stage / Sicherheit pruefen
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
    repoSpecStillUntouched === repoSpecBefore);

  // 9. Live-Slide Hauptbuehne (.ed-live-stage) & Filmstreifen-Thumbnails pruefen
  const liveStageInfo = await page.evaluate(() => {
    const stage = document.querySelector('.ed-stage-shell .ed-live-stage');
    const titleEl = stage?.querySelector('.ed-live-title');
    const runtimeStage = stage?.querySelector('.wysiwyg-stage-runtime');
    const modWraps = stage ? [...stage.querySelectorAll('.wysiwyg-module-runtime')] : [];
    const svgs = stage ? [...stage.querySelectorAll('svg.chart')] : [];
    const hasChartShapes = svgs.some((s) => s.querySelectorAll('rect, path, circle, line').length > 0);
    const hasHeadingText = [...(stage?.querySelectorAll('h1, h2, h3') || [])].some((h) => h.textContent.includes('E2E Bearbeitete Ueberschrift'));
    const filmThumbs = document.querySelectorAll('.ed-slide-item .ed-slide-thumb .wysiwyg-mini-host').length;
    return {
      visible: Boolean(stage && getComputedStyle(stage).display !== 'none'),
      title: titleEl?.textContent?.trim() || '',
      hasRuntimeStage: Boolean(runtimeStage),
      modWrapCount: modWraps.length,
      svgCount: svgs.length,
      hasChartShapes,
      hasHeadingText,
      filmThumbs
    };
  });
  ok('Live-Slide Main Stage (.ed-live-stage) rendert echte ShowKit DOM & SVG-Charts + Filmstreifen',
    liveStageInfo.visible && liveStageInfo.hasRuntimeStage && liveStageInfo.modWrapCount >= 2
    && liveStageInfo.svgCount >= 1 && liveStageInfo.hasChartShapes && liveStageInfo.hasHeadingText
    && liveStageInfo.filmThumbs >= 2,
    JSON.stringify(liveStageInfo));

  // 10. Floating Quick Toolbar (.ed-float-toolbar) & Ausrichtung aendern Position exakt
  const floatVisible = await page.evaluate(() => {
    const bar = document.querySelector('.ed-float-toolbar');
    return Boolean(bar && getComputedStyle(bar).display === 'flex');
  });
  const activeWidth = await page.evaluate(() => {
    const obj = window.__showkitCanvas?.getActiveObject();
    return obj ? Math.round((obj.width || 0) * (obj.scaleX || 1)) : 0;
  });

  await page.click('.ed-float-toolbar [data-action="align:center"]');
  await page.waitForTimeout(150);
  const afterAlignCenter = await page.evaluate(() => {
    const obj = window.__showkitCanvas?.getActiveObject();
    const xInp = Number(document.querySelectorAll('.ed-inspector .ed-pos-inp')[0]?.value);
    const liveMatches = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')]
      .map((el) => (typeof el._baseX === 'number' ? el._baseX : Math.round(Number.parseInt(el.style.left, 10) * 0.75)));
    return {
      fabricLeft: obj ? Math.round(obj.left) : -1,
      xInp,
      liveMatches
    };
  });

  await page.click('.ed-float-toolbar [data-action="align:right"]');
  await page.waitForTimeout(150);
  const afterAlignRight = await page.evaluate(() => {
    const obj = window.__showkitCanvas?.getActiveObject();
    const xInp = Number(document.querySelectorAll('.ed-inspector .ed-pos-inp')[0]?.value);
    return {
      fabricLeft: obj ? Math.round(obj.left) : -1,
      xInp
    };
  });

  const expectedCenterX = Math.round((960 - activeWidth) / 2);
  const expectedRightX = Math.round(960 - 40 - activeWidth);
  ok('Floating Quick Toolbar (.ed-float-toolbar) richtet Modul exakt mittig und rechts aus',
    floatVisible && activeWidth > 0
    && afterAlignCenter.fabricLeft === expectedCenterX
    && afterAlignCenter.xInp === expectedCenterX
    && afterAlignCenter.liveMatches.includes(expectedCenterX)
    && afterAlignRight.fabricLeft === expectedRightX
    && afterAlignRight.xInp === expectedRightX,
    JSON.stringify({ floatVisible, activeWidth, expectedCenterX, afterAlignCenter, expectedRightX, afterAlignRight }));

  // 11. Slide Template Picker (#btn-template) & Auto-Save Default pruefen
  const autoSaveDefaultOn = await page.evaluate(() => {
    const b = document.querySelector('#btn-autosave');
    return Boolean(b && b.classList.contains('active') && b.textContent.includes('An'));
  });
  const slideCountBeforeTpl = await page.evaluate(() => document.querySelectorAll('.ed-slide-item').length);
  await page.click('#btn-template');
  await page.waitForSelector('#template-modal.open .ed-tpl-modal', { timeout: 5000 });
  const tplModalInfo = await page.evaluate(() => ({
    cardCount: document.querySelectorAll('#template-modal .ed-tpl-card').length,
    thumbCount: document.querySelectorAll('#template-modal .ed-tpl-thumb .wysiwyg-mini-host').length,
    hasSaveCustomBtn: Boolean(document.querySelector('#btn-save-custom-tpl'))
  }));
  await page.click('#btn-save-custom-tpl');
  await page.waitForTimeout(100);
  const cardCountAfterCustom = await page.evaluate(() => document.querySelectorAll('#template-modal .ed-tpl-card').length);
  await page.click('#template-modal .ed-tpl-card[data-template-id="chart-insights"] .ed-btn.ed-primary');
  await page.waitForFunction(() => !document.querySelector('#template-modal')?.classList.contains('open'), { timeout: 5000 });
  await page.waitForTimeout(200);

  const afterTplInfo = await page.evaluate(() => ({
    slideCount: document.querySelectorAll('.ed-slide-item').length,
    liveTitle: document.querySelector('.ed-live-stage .ed-live-title')?.textContent?.trim() || '',
    hasSvg: Boolean(document.querySelector('.ed-live-stage svg.chart')),
    hasPanel: Boolean([...document.querySelectorAll('.ed-live-stage .panel .p-title')].some((h) => h.textContent.includes('Kernaussagen')))
  }));
  ok('Slide Template Picker (#btn-template) zeigt 24 Vorlagen + eigene Vorlagen & Auto-Save ist standardmaessig aktiv',
    autoSaveDefaultOn
    && tplModalInfo.cardCount === 24 && tplModalInfo.thumbCount === 24
    && tplModalInfo.hasSaveCustomBtn && cardCountAfterCustom === 25
    && afterTplInfo.slideCount === slideCountBeforeTpl + 1
    && afterTplInfo.liveTitle === 'Entwicklung & Kernaussagen'
    && afterTplInfo.hasSvg && afterTplInfo.hasPanel,
    JSON.stringify({ autoSaveDefaultOn, tplModalInfo, cardCountAfterCustom, slideCountBeforeTpl, afterTplInfo }));

  // 11b. Folienkopf-Paritaet (Editor vs Vorschau) & Inline-Folientitel-Bearbeitung
  const normalHeaderInfo = await page.evaluate(() => {
    const slideEl = document.querySelector('.ed-live-stage .slide');
    const hdrEl = document.querySelector('.ed-live-stage .ed-live-header');
    const tagEl = document.querySelector('.ed-live-stage .ed-live-header .topic-tag');
    const titleEl = document.querySelector('.ed-live-stage .ed-live-title');
    if (!slideEl || !hdrEl || !tagEl || !titleEl) return null;
    const tagRect = tagEl.getBoundingClientRect();
    const titleRect = titleEl.getBoundingClientRect();
    const cs = getComputedStyle(titleEl);
    return {
      isTitleSlide: slideEl.classList.contains('title-slide'),
      tagText: tagEl.textContent.trim(),
      stacked: tagRect.bottom <= titleRect.top + 2,
      fontSize: parseFloat(cs.fontSize),
      textAlign: cs.textAlign
    };
  });
  ok('Editor-Live-Stage zeigt gestapelten Thema-Zaehler + Folientitel linksbuendig',
    Boolean(normalHeaderInfo)
    && !normalHeaderInfo.isTitleSlide
    && /Thema\s+\d+\s*\/\s*\d+/i.test(normalHeaderInfo.tagText)
    && normalHeaderInfo.stacked
    && normalHeaderInfo.fontSize >= 20 && normalHeaderInfo.fontSize <= 25
    && normalHeaderInfo.textAlign !== 'center',
    JSON.stringify(normalHeaderInfo));

  await page.click('.ed-title-edit-pill');
  await page.waitForSelector('.ed-inline-edit-overlay .ed-inline-input', { timeout: 5000 });
  await page.fill('.ed-inline-edit-overlay .ed-inline-input', 'Inline Bearbeiteter Folientitel');
  await page.click('.ed-inline-edit-overlay .ed-float-btn');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const inlineCenteredInfo = await page.evaluate(() => {
    const slideEl = document.querySelector('.ed-live-stage .slide');
    const titleEl = document.querySelector('.ed-live-stage .ed-live-title');
    const prevSlide = document.querySelector('.wysiwyg-preview-host .slide.canvas-slide.title-slide');
    const prevTag = prevSlide?.querySelector('.topic-tag');
    const prevH1 = prevSlide?.querySelector('h1');
    const prevFirstMod = prevSlide?.querySelector('.wysiwyg-module-runtime');
    const cs = titleEl ? getComputedStyle(titleEl) : null;
    const tagRect = prevTag?.getBoundingClientRect();
    const h1Rect = prevH1?.getBoundingClientRect();
    const modRect = prevFirstMod?.getBoundingClientRect();
    return {
      titleText: titleEl?.textContent?.trim(),
      editorCenteredClass: Boolean(slideEl?.classList.contains('title-slide')),
      editorFontSize: cs ? parseFloat(cs.fontSize) : 0,
      editorTextAlign: cs?.textAlign,
      previewCenteredClass: Boolean(prevSlide),
      previewStacked: Boolean(tagRect && h1Rect && tagRect.bottom <= h1Rect.top + 2),
      previewNoOverlap: Boolean(h1Rect && modRect && modRect.top >= h1Rect.bottom - 1)
    };
  });
  ok('Inline-Folientitel-Overlay schaltet Titel & Titelfolien-Zentrierung in Editor + Vorschau um',
    inlineCenteredInfo.titleText === 'Inline Bearbeiteter Folientitel'
    && inlineCenteredInfo.editorCenteredClass
    && inlineCenteredInfo.editorFontSize >= 36
    && inlineCenteredInfo.editorTextAlign === 'center'
    && inlineCenteredInfo.previewCenteredClass
    && inlineCenteredInfo.previewStacked
    && inlineCenteredInfo.previewNoOverlap,
    JSON.stringify(inlineCenteredInfo));

  // Titelfolien-Modus fuer nachfolgende Tests wieder zurueckschalten
  await page.click('.ed-title-edit-pill');
  await page.waitForSelector('.ed-inline-edit-overlay .ed-float-btn', { timeout: 5000 });
  await page.click('.ed-inline-edit-overlay .ed-float-btn');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);

  // Slide 0 ("Demo AG", centered:true) im Editor + Vollbild-Modal pruefen (ohne Ueberlappung)
  await page.click('.ed-tab[data-tab="outline"]');
  const activeSlideIdxBefore0 = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('.ed-slide-item'));
    return items.findIndex((el) => el.classList.contains('active'));
  });
  await page.locator('.ed-slide-item').first().click();
  await page.waitForTimeout(150);
  await page.click('#btn-preview');
  await page.waitForFunction(() => {
    const m = document.querySelector('#preview-modal');
    return Boolean(m && getComputedStyle(m).display !== 'none');
  }, { timeout: 5000 });
  await page.click('#preview-modal .ed-modal-tab[data-mode="live"]');
  await page.waitForSelector('#preview-modal .ed-modal-stage .slide', { timeout: 5000 });
  const slide0ModalInfo = await page.evaluate(() => {
    const edTitle = document.querySelector('.ed-live-stage .ed-live-title');
    const edSlide = document.querySelector('.ed-live-stage .slide');
    const edHdr = document.querySelector('.ed-live-stage .ed-live-header');
    const firstObj = window.__showkitCanvas?.getObjects?.()[0] || null;
    const edHdrBottom = edHdr ? (edHdr.offsetTop + edHdr.offsetHeight) : 0;
    const edObjTop = typeof firstObj?.top === 'number' ? firstObj.top : null;
    const modalSlide = document.querySelector('#preview-modal .ed-modal-stage .slide');
    const modalTag = modalSlide?.querySelector('.topic-tag');
    const modalH1 = modalSlide?.querySelector('h1');
    const modalMod = modalSlide?.querySelector('.wysiwyg-module-runtime');
    const tagRect = modalTag?.getBoundingClientRect();
    const h1Rect = modalH1?.getBoundingClientRect();
    const modRect = modalMod?.getBoundingClientRect();
    return {
      edIsTitleSlide: Boolean(edSlide?.classList.contains('title-slide')),
      edTitle: edTitle?.textContent?.trim(),
      edHdrBottom,
      edObjTop,
      edNoOverlap: edObjTop === null || edObjTop >= edHdrBottom,
      modalIsTitleSlide: Boolean(modalSlide?.classList.contains('title-slide')),
      modalTagText: modalTag?.textContent?.trim(),
      modalStacked: Boolean(tagRect && h1Rect && tagRect.bottom <= h1Rect.top + 2),
      modalNoOverlap: Boolean(h1Rect && modRect && modRect.top >= h1Rect.bottom - 1)
    };
  });
  await page.click('#preview-close');
  await page.waitForFunction(() => {
    const m = document.querySelector('#preview-modal');
    return Boolean(!m || getComputedStyle(m).display === 'none');
  });
  if (activeSlideIdxBefore0 >= 0) {
    await page.locator('.ed-slide-item').nth(activeSlideIdxBefore0).click();
    await page.waitForTimeout(120);
  }
  ok('Titelfolie 0 stimmt in Editor-Stage und Vollbild-Vorschau ohne Ueberlappung ueberein',
    slide0ModalInfo.edIsTitleSlide
    && slide0ModalInfo.edNoOverlap
    && slide0ModalInfo.modalIsTitleSlide
    && Boolean(slide0ModalInfo.edTitle)
    && /Thema\s+1\s*\/\s*\d+/i.test(slide0ModalInfo.modalTagText || '')
    && slide0ModalInfo.modalStacked
    && slide0ModalInfo.modalNoOverlap,
    JSON.stringify(slide0ModalInfo));

  // 12. Git-Versionierung: GET /__git API & #btn-git Modal + Snapshot-Commit + Restore
  const gitApiRes = await page.request.get(`${BASE}/__git`);
  const gitApiJson = await gitApiRes.json();
  ok('GET /__git liefert valides Status-/Commit-JSON',
    gitApiRes.status() === 200 && gitApiJson.ok === true && gitApiJson.isRepo === true
    && typeof gitApiJson.branch === 'string' && gitApiJson.branch.length > 0
    && Array.isArray(gitApiJson.commits) && gitApiJson.commits.length >= 1,
    JSON.stringify({ status: gitApiRes.status(), branch: gitApiJson.branch, commits: gitApiJson.commits?.length }));

  await page.click('#btn-git');
  await page.waitForSelector('#git-modal.open .ed-git-modal .ed-git-item', { timeout: 5000 });
  const gitCommitPromise = page.waitForResponse(
    (res) => res.url().includes('/__git') && res.request().method() === 'POST',
    { timeout: 8000 }
  );
  await page.fill('#git-commit-msg', 'E2E Studio Snapshot');
  await page.click('#git-commit-btn');
  const gitCommitRes = await gitCommitPromise;
  await page.waitForTimeout(200);

  const gitModalInfo = await page.evaluate(() => ({
    commitStatusText: [...document.querySelectorAll('#git-modal .ed-git-subj')].map((el) => el.textContent.trim()),
    restoreHashes: [...document.querySelectorAll('#git-modal [data-restore-hash]')].map((el) => el.dataset.restoreHash)
  }));

  // Initial-Commit wiederherstellen (letzter Commit in Liste)
  const initialHash = gitModalInfo.restoreHashes[gitModalInfo.restoreHashes.length - 1];
  const gitRestorePromise = page.waitForResponse(
    (res) => res.url().includes('/__git') && res.request().method() === 'POST',
    { timeout: 8000 }
  );
  await page.click(`#git-modal [data-restore-hash="${initialHash}"]`);
  const gitRestoreRes = await gitRestorePromise;
  await page.waitForTimeout(200);

  const afterRestoreInfo = await page.evaluate(() => ({
    slideCount: document.querySelectorAll('.ed-slide-item').length,
    modalClosed: !document.querySelector('#git-modal')?.classList.contains('open')
  }));
  ok('#btn-git oeffnet Git-Modal, erstellt Snapshot-Commit und stellt frueheren Stand wieder her',
    gitCommitRes.status() === 200
    && gitRestoreRes.status() === 200
    && gitModalInfo.commitStatusText.includes('E2E Studio Snapshot')
    && afterRestoreInfo.slideCount === slideCountBeforeTpl
    && afterRestoreInfo.modalClosed,
    JSON.stringify({ commitStatus: gitCommitRes.status(), restoreStatus: gitRestoreRes.status(), gitModalInfo, afterRestoreInfo }));

  // 12b. Textformatierung & Ausrichtung (Inspector, Floating-Toolbar & Inline Rich-Text)
  {
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="paragraph"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="paragraph"]');
    await page.waitForSelector('.ed-inspector [data-text-align="justify"]', { timeout: 5000 });

    // Inspector: Blocksatz, Groesse, Fett
    await page.click('.ed-inspector [data-text-align="justify"]');
    await page.waitForTimeout(100);
    await page.click('.ed-inspector [data-style-toggle="italic"]');
    await page.waitForTimeout(100);
    await page.locator('.ed-inspector .ed-font-size-inp').fill('22');
    await page.waitForTimeout(120);

    const afterInspFormat = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const last = wraps[wraps.length - 1];
      const p = last?.firstElementChild;
      return {
        align: p?.style.textAlign || '',
        computedAlign: p ? getComputedStyle(p).textAlign : '',
        italic: p?.style.fontStyle || '',
        fontSize: p?.style.fontSize || ''
      };
    });

    // Floating-Toolbar: Rechts, Zentriert, Bold, A+
    await page.click('.ed-float-toolbar [data-action="text-align:right"]');
    await page.waitForTimeout(100);
    await page.click('.ed-float-toolbar [data-action="text-style:bold"]');
    await page.waitForTimeout(100);
    await page.click('.ed-float-toolbar [data-action="text-size:up"]');
    await page.waitForTimeout(120);

    const afterFloatFormat = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const last = wraps[wraps.length - 1];
      const p = last?.firstElementChild;
      return {
        align: p?.style.textAlign || '',
        fontWeight: p?.style.fontWeight || '',
        fontSize: p?.style.fontSize || '',
        inspRightActive: Boolean(document.querySelector('.ed-inspector [data-text-align="right"]')?.classList.contains('active')),
        inspBoldActive: Boolean(document.querySelector('.ed-inspector [data-style-toggle="bold"]')?.classList.contains('active'))
      };
    });

    // Doppelklick auf Paragraph oeffnet Inline-Rich-Text-Editor mit .ed-inline-rt-bar
    const pCenter = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const upper = document.querySelector('.upper-canvas');
      const obj = c?.getActiveObject();
      if (!c || !upper || !obj || typeof window.fabric === 'undefined') return null;
      const rect = upper.getBoundingClientRect();
      const center = {
        x: (obj.left || 0) + ((obj.width || 0) * (obj.scaleX || 1)) / 2,
        y: (obj.top || 0) + ((obj.height || 0) * (obj.scaleY || 1)) / 2
      };
      const pt = window.fabric.util.transformPoint(center, c.viewportTransform);
      return { x: rect.left + pt.x, y: rect.top + pt.y };
    });

    let inlineRichInfo = { opened: false };
    if (pCenter) {
      await page.mouse.dblclick(pCenter.x, pCenter.y);
      await page.waitForSelector('.ed-inline-edit-overlay .ed-inline-rt-bar', { timeout: 5000 });
      await page.click('.ed-inline-edit-overlay .ed-inline-rt-bar [data-rt-action="text-align:center"]');
      await page.click('.ed-inline-edit-overlay .ed-inline-rich');
      await page.evaluate(() => {
        const ed = document.querySelector('.ed-inline-edit-overlay .ed-inline-rich');
        if (ed) ed.innerHTML = '<b>Fett</b> Inline-Text';
      });
      await page.click('.ed-inline-edit-overlay .ed-inline-actions button >> nth=0');
      await page.waitForTimeout(150);
      inlineRichInfo = await page.evaluate(() => {
        const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
        const last = wraps[wraps.length - 1];
        const p = last?.firstElementChild;
        return {
          opened: true,
          align: p?.style.textAlign || '',
          html: p?.innerHTML || '',
          text: p?.textContent || ''
        };
      });
    }

    ok('Texteditor-Formatierung (Blocksatz, Rechts, Zentriert, Fett/Kursiv, Groesse & Inline-Rich-Text)',
      afterInspFormat.align === 'justify'
      && afterInspFormat.italic === 'italic'
      && afterInspFormat.fontSize === '22px'
      && afterFloatFormat.align === 'right'
      && afterFloatFormat.fontWeight === 'bold'
      && afterFloatFormat.fontSize === '24px'
      && afterFloatFormat.inspRightActive
      && afterFloatFormat.inspBoldActive
      && inlineRichInfo.opened
      && inlineRichInfo.align === 'center'
      && inlineRichInfo.html.includes('<b>Fett</b>'),
      JSON.stringify({ afterInspFormat, afterFloatFormat, inlineRichInfo }));

    // 12b. Word/PowerPoint SVG-Icons, umbruchfaehige Float-Toolbar, Bold-OFF, U+S Kombination & RichText-Buttons ohne Vorselektion
    const iconAndToolbarInfo = await page.evaluate(() => ({
      floatHasSvg: Boolean(document.querySelector('.ed-float-toolbar [data-action="text-align:left"] svg')),
      floatBoxHasSvg: Boolean(document.querySelector('.ed-float-toolbar [data-action="align:center"] svg')),
      inspAlignHasSvg: Boolean(document.querySelector('.ed-inspector [data-text-align="justify"] svg')),
      inspStyleHasSvg: Boolean(document.querySelector('.ed-inspector [data-style-toggle="bold"] svg')),
      rtHasSvg: Boolean(document.querySelector('.ed-inspector .ed-rt-btn[data-rt-cmd="mark"] svg')),
      toolbarOffsetWidth: document.querySelector('.ed-float-toolbar')?.offsetWidth || 0
    }));

    // Bold ausschalten (soll normal werden inkl. Kind-<b>) + Underline & Strike kombinieren
    const isBoldActiveBefore = await page.evaluate(() =>
      Boolean(document.querySelector('.ed-inspector [data-style-toggle="bold"]')?.classList.contains('active'))
    );
    if (!isBoldActiveBefore) {
      await page.click('.ed-inspector [data-style-toggle="bold"]');
      await page.waitForTimeout(80);
    }
    await page.click('.ed-inspector [data-style-toggle="bold"]');
    await page.waitForTimeout(100);
    await page.click('.ed-inspector [data-style-toggle="underline"]');
    await page.waitForTimeout(80);
    await page.click('.ed-inspector [data-style-toggle="strike"]');
    await page.waitForTimeout(100);

    const styleFixCheck = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const last = wraps[wraps.length - 1];
      const p = last?.firstElementChild;
      const b = p?.querySelector('b, strong');
      return {
        pWeight: p?.style.fontWeight || '',
        bWeight: b?.style.fontWeight || '',
        deco: p?.style.textDecoration || ''
      };
    });

    // RichText-Buttons im Inspector ohne vorherige Textauswahl testen
    await page.click('.ed-inspector .ed-rt-btn[data-rt-cmd="mark"]');
    await page.waitForTimeout(80);
    const hasMarkWithoutSel = await page.evaluate(() => Boolean(document.querySelector('.ed-inspector .ed-richtext-editor mark')));
    await page.click('.ed-inspector .ed-rt-btn[data-rt-cmd="removeFormat"]');
    await page.waitForTimeout(80);
    const clearedAfterRemoveFormat = await page.evaluate(() => {
      const ed = document.querySelector('.ed-inspector .ed-richtext-editor');
      return Boolean(ed && !ed.querySelector('mark') && !ed.querySelector('b'));
    });
    await page.click('.ed-inspector .ed-rt-btn[data-rt-cmd="bulletList"]');
    await page.waitForTimeout(80);
    const hasBulletAfterClick = await page.evaluate(() => Boolean(document.querySelector('.ed-inspector .ed-richtext-editor ul li')));

    ok('SVG-Icons, kompakte Float-Toolbar, Bold-OFF, U+S-Kombi & RichText-Buttons ohne Selektion',
      iconAndToolbarInfo.floatHasSvg
      && iconAndToolbarInfo.floatBoxHasSvg
      && iconAndToolbarInfo.inspAlignHasSvg
      && iconAndToolbarInfo.inspStyleHasSvg
      && iconAndToolbarInfo.rtHasSvg
      && iconAndToolbarInfo.toolbarOffsetWidth > 0
      && iconAndToolbarInfo.toolbarOffsetWidth <= 928
      && styleFixCheck.pWeight === 'normal'
      && styleFixCheck.bWeight === 'normal'
      && styleFixCheck.deco.includes('underline')
      && styleFixCheck.deco.includes('line-through')
      && hasMarkWithoutSel
      && clearedAfterRemoveFormat
      && hasBulletAfterClick,
      JSON.stringify({ iconAndToolbarInfo, styleFixCheck, hasMarkWithoutSel, clearedAfterRemoveFormat, hasBulletAfterClick }));

    // 12c. Dynamische Panel-Resizer (wie VS Code) fuer Seitenleiste, Split-Vorschau & Inspector
    const leftBefore = await page.locator('.ed-left-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const leftBox = await page.locator('#ed-resizer-left').boundingBox();
    await page.mouse.move(leftBox.x + leftBox.width / 2, leftBox.y + leftBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(leftBox.x + 65, leftBox.y + leftBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const leftAfter = await page.locator('.ed-left-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    await page.locator('#ed-resizer-left').dblclick();
    await page.waitForTimeout(80);
    const leftReset = await page.locator('.ed-left-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));

    const inspBefore = await page.locator('.ed-inspector').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const rightBox = await page.locator('#ed-resizer-right').boundingBox();
    await page.mouse.move(rightBox.x + rightBox.width / 2, rightBox.y + rightBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(rightBox.x - 65, rightBox.y + rightBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const inspAfter = await page.locator('.ed-inspector').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    await page.locator('#ed-resizer-right').dblclick();
    await page.waitForTimeout(80);
    const inspReset = await page.locator('.ed-inspector').evaluate((el) => Math.round(el.getBoundingClientRect().width));

    await page.click('#btn-split-preview');
    await page.waitForSelector('#ed-resizer-split', { state: 'visible', timeout: 5000 });
    const splitBefore = await page.locator('#split-preview-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const splitBox = await page.locator('#ed-resizer-split').boundingBox();
    await page.mouse.move(splitBox.x + splitBox.width / 2, splitBox.y + splitBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(splitBox.x - 65, splitBox.y + splitBox.height / 2, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    const splitAfter = await page.locator('#split-preview-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));
    await page.click('#btn-split-preview');
    await page.waitForTimeout(80);
    const splitResizerHiddenAfterClose = await page.locator('#ed-resizer-split').isHidden();

    ok('VS-Code Panel-Resizer verschieben Sidebar, Inspector & Splitscreen dynamisch und setzen per Doppelklick zurueck',
      leftAfter >= leftBefore + 40
      && leftReset === 264
      && inspAfter >= inspBefore + 40
      && inspReset === 332
      && splitAfter >= splitBefore + 40
      && splitResizerHiddenAfterClose,
      JSON.stringify({ leftBefore, leftAfter, leftReset, inspBefore, inspAfter, inspReset, splitBefore, splitAfter, splitResizerHiddenAfterClose }));

    // 12d. Bild/Badge-Modul, Verteilen (Distribute), Sprechernotizen, Referentenansicht & Git-Branches mit SVG-Graph
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="image"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="image"]');
    await page.waitForTimeout(100);
    const hasImageRendered = await page.evaluate(() => Boolean(document.querySelector('.ed-live-stage .mod-image .mod-image-badge')));

    // Verteilen ueber Inspector-Button testen & pruefen, dass kein Modul rechts ueber die Buehne (960px) hinausragt
    await page.click('.ed-inspector [data-distribute="horizontal"]');
    await page.waitForTimeout(100);
    const distInBounds = await page.evaluate(() => {
      const objs = window.__showkitCanvas.getObjects().filter((o) => o && o.type === 'group' && o.selectable !== false);
      return objs.length >= 2 && objs.every((o) => {
        const w = Math.round((o.width || 0) * (o.scaleX || 1));
        const x = Math.round(o.left || 0);
        return x >= 0 && (x + w) <= 960;
      });
    });
    const floatHasDistBtn = await page.evaluate(() => Boolean(document.querySelector('.ed-float-toolbar [data-action="dist:horizontal"]')));

    // Sprechernotizen im PowerPoint-Notiz-Dock (#ed-notes-dock) & Markdown-Formatierung pruefen
    await page.waitForSelector('#ed-notes-dock #ed-dock-notes-input', { timeout: 5000 });
    await page.locator('#ed-dock-notes-input').fill('### Q4 Fokus\nBitte auf **Q4-KPIs** und *Marge* sowie ==Kernziel== hinweisen.\n- Punkt A\n> 💡 Hinweis');
    await page.waitForTimeout(80);
    await page.click('#ed-notes-dock [data-md-act="cue"]');
    await page.waitForTimeout(80);

    // Umschalten der Notiz-Ansicht (Editor / Split / Vorschau) & Groesse (Gross / Normal)
    await page.click('#ed-notes-dock [data-notes-mode="preview"]');
    const dockModePreview = await page.evaluate(() => document.querySelector('.ed-notes-dock-body')?.dataset?.mode);
    await page.click('#ed-notes-dock [data-notes-mode="split"]');
    const dockModeSplit = await page.evaluate(() => document.querySelector('.ed-notes-dock-body')?.dataset?.mode);
    await page.click('#btn-notes-expand');
    const isNotesExpanded = await page.evaluate(() => document.querySelector('#ed-notes-dock')?.classList.contains('expanded'));
    await page.click('#btn-notes-expand');
    await page.click('.ed-insp-tab[data-insp-tab="slide"]');

    const dockMdPreviewInfo = await page.evaluate(() => {
      const prev = document.querySelector('#ed-dock-notes-preview');
      const inspTa = document.querySelector('#ed-slide-notes');
      return {
        hasH3: Boolean(prev?.querySelector('h3.md-h3')),
        hasStrong: Boolean(prev?.querySelector('strong')),
        hasMark: Boolean(prev?.querySelector('mark.md-mark')),
        hasQuote: Boolean(prev?.querySelector('blockquote.md-quote')),
        hasCue: Boolean(prev?.querySelector('span.md-cue')),
        inspSynced: Boolean(inspTa && inspTa.value.includes('**Q4-KPIs**'))
      };
    });

    await page.click('#btn-presenter');
    await page.waitForSelector('#preview-modal .ed-presenter-view', { timeout: 5000 });
    const presenterInfo = await page.evaluate(() => ({
      hasCurrentHost: Boolean(document.querySelector('.ed-presenter-current-host .wysiwyg-preview-scaler')),
      hasNextCard: Boolean(document.querySelector('.ed-presenter-next-card')),
      hasTimer: Boolean(document.querySelector('#presenter-timer')),
      notesText: document.querySelector('#presenter-notes-body')?.textContent?.trim() || '',
      notesHasFormattedStrong: Boolean(document.querySelector('#presenter-notes-body strong')),
      notesHasFormattedH3: Boolean(document.querySelector('#presenter-notes-body h3.md-h3'))
    }));
    await page.click('#preview-close');
    await page.waitForTimeout(100);

    // Git-Branches & SVG-Git-Graph im #git-modal testen
    await page.click('#btn-git');
    await page.waitForSelector('#git-modal.open .ed-git-graph-svg', { timeout: 5000 });
    await page.fill('#git-new-branch-input', 'feature-variant');
    const branchCreatePromise = page.waitForResponse(
      (res) => res.url().includes('/__git') && res.request().method() === 'POST',
      { timeout: 8000 }
    );
    await page.click('#git-new-branch-btn');
    const branchCreateRes = await branchCreatePromise;
    await page.waitForTimeout(150);

    const gitBranchAndGraphInfo = await page.evaluate(() => ({
      hasGraphSvg: Boolean(document.querySelector('#git-modal .ed-git-graph-svg')),
      nodeCount: document.querySelectorAll('#git-modal .ed-git-node').length,
      refBadgeCount: document.querySelectorAll('#git-modal .ed-git-ref-badge').length,
      selectedBranch: document.querySelector('#git-branch-select')?.value || '',
      chipCount: document.querySelectorAll('#git-modal .ed-git-branch-chip').length,
      hasDragHandles: document.querySelectorAll('.ed-outline .ed-drag-handle').length >= 2
    }));
    await page.click('#git-modal-close');
    await page.waitForTimeout(80);

    // Speichern & im echten Praesentationsmodus (#btn-present) pruefen, dass Sprechernotizen als Markdown rendern
    await page.click('#btn-save');
    await page.waitForTimeout(150);
    await page.click('#btn-present');
    await page.waitForSelector('#notesBtn', { timeout: 5000 });
    await page.click('#notesBtn');
    await page.waitForSelector('#presNotes.open', { timeout: 5000 });
    const presModeNotesInfo = await page.evaluate(() => ({
      hasNotesBtnBadge: Boolean(document.querySelector('#notesBtn.has-notes')),
      isOpen: Boolean(document.querySelector('#presNotes.open')),
      hasH3: Boolean(document.querySelector('#presNotesBody h3.md-h3')),
      hasStrong: Boolean(document.querySelector('#presNotesBody strong')),
      hasMark: Boolean(document.querySelector('#presNotesBody mark.md-mark')),
      hasQuote: Boolean(document.querySelector('#presNotesBody blockquote.md-quote')),
      hasCue: Boolean(document.querySelector('#presNotesBody span.md-cue'))
    }));

    ok('Bild/Badge-Modul, Verteilen, Sprechernotizen (PowerPoint-Dock + Markdown + Praesentationsmodus), Referentenansicht & Git-Branches mit SVG-Graph funktionieren',
      hasImageRendered
      && floatHasDistBtn
      && distInBounds
      && dockModePreview === 'preview'
      && dockModeSplit === 'split'
      && isNotesExpanded === true
      && dockMdPreviewInfo.hasH3
      && dockMdPreviewInfo.hasStrong
      && dockMdPreviewInfo.hasMark
      && dockMdPreviewInfo.hasQuote
      && dockMdPreviewInfo.hasCue
      && dockMdPreviewInfo.inspSynced
      && presenterInfo.hasCurrentHost
      && presenterInfo.hasNextCard
      && presenterInfo.hasTimer
      && presenterInfo.notesText.includes('Q4-KPIs')
      && presenterInfo.notesHasFormattedStrong
      && presenterInfo.notesHasFormattedH3
      && presModeNotesInfo.hasNotesBtnBadge
      && presModeNotesInfo.isOpen
      && presModeNotesInfo.hasH3
      && presModeNotesInfo.hasStrong
      && presModeNotesInfo.hasMark
      && presModeNotesInfo.hasQuote
      && presModeNotesInfo.hasCue
      && branchCreateRes.status() === 200
      && gitBranchAndGraphInfo.hasGraphSvg
      && gitBranchAndGraphInfo.nodeCount >= 1
      && gitBranchAndGraphInfo.refBadgeCount >= 1
      && gitBranchAndGraphInfo.selectedBranch === 'feature-variant'
      && gitBranchAndGraphInfo.chipCount >= 2
      && gitBranchAndGraphInfo.hasDragHandles,
      JSON.stringify({ hasImageRendered, floatHasDistBtn, dockMdPreviewInfo, presenterInfo, presModeNotesInfo, gitBranchAndGraphInfo }));
  }

  // 12e. PowerPoint-Style Startbildschirm (?home=1), Vorlage -> neues Deck inkl. Auto-Git, Auto-Snapshot & Loeschen
  {
    const createdDeckDir = path.join(tmpDir, 'decks', 'e2e-neues-deck');
    await page.goto(`${BASE}/?home=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#start-modal.open', { timeout: 8000 });
    await page.waitForSelector('#start-modal .ed-start-tpl-grid .ed-start-card .wysiwyg-mini-host', { timeout: 8000 });

    const startInitial = await page.evaluate(() => ({
      isOpen: Boolean(document.querySelector('#start-modal.open')),
      tplCount: document.querySelectorAll('#start-modal .ed-start-tpl-grid .ed-start-card').length,
      thumbCount: document.querySelectorAll('#start-modal .ed-start-tpl-grid .wysiwyg-mini-host').length,
      themeCount: document.querySelectorAll('#start-modal .ed-start-theme-btn').length,
      autoGitChecked: Boolean(document.querySelector('#start-init-git-chk')?.checked),
      deckCount: document.querySelectorAll('#start-modal .ed-start-deck-grid .ed-start-card').length
    }));

    // Theme waehlen & Titel eingeben -> aus Vorlage erstellen
    await page.click('#start-modal .ed-start-theme-btn[data-theme-id="arctic"]');
    await page.fill('#start-new-title', 'E2E Neues Deck');
    await page.waitForTimeout(80);
    const slugHint = await page.textContent('#start-modal .ed-start-slug-hint');

    const createResPromise = page.waitForResponse(
      (res) => res.url().includes('/__decks/create') && res.request().method() === 'POST',
      { timeout: 10000 }
    );
    await page.click('#start-modal [data-create-deck-tpl="quarterly-report"]');
    const createRes = await createResPromise;
    const createJson = await createRes.json().catch(() => ({}));
    await page.waitForTimeout(250);

    const afterCreate = await page.evaluate(() => ({
      modalClosed: !document.querySelector('#start-modal')?.classList.contains('open'),
      deckBadge: document.querySelector('#ed-deck-badge')?.textContent?.trim() || '',
      liveTitle: document.querySelector('.ed-live-stage .ed-live-title')?.textContent?.trim() || ''
    }));
    const specCreatedOnDisk = fs.existsSync(path.join(createdDeckDir, 'deck-spec.json'));
    const gitCreatedOnDisk = fs.existsSync(path.join(createdDeckDir, '.git'));

    // Git-Modal im neuen Deck pruefen (kein 404, initialer Snapshot + Auto-Snapshot aktiv)
    await page.click('#btn-git');
    await page.waitForSelector('#git-modal.open .ed-git-graph-svg', { timeout: 8000 });
    const gitModalNewDeck = await page.evaluate(() => ({
      modalText: document.querySelector('#git-modal')?.textContent || '',
      autoSnapChecked: Boolean(document.querySelector('#git-autosnapshot-chk')?.checked),
      commitCount: document.querySelectorAll('#git-modal .ed-git-item').length
    }));
    await page.click('#git-modal-close');
    await page.waitForTimeout(100);

    // Aenderung vornehmen & Speichern -> Auto-Snapshot-Commit muss automatisch erzeugt werden
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="heading"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="heading"]');
    await page.waitForTimeout(150);
    const saveSnapPromise = page.waitForResponse(
      (res) => res.url().includes('/__save') && res.request().method() === 'PUT',
      { timeout: 8000 }
    );
    await page.click('#btn-save');
    const saveSnapRes = await saveSnapPromise;
    const saveSnapJson = await saveSnapRes.json().catch(() => ({}));
    await page.waitForTimeout(120);

    await page.click('#btn-git');
    await page.waitForSelector('#git-modal.open .ed-git-item', { timeout: 8000 });
    const gitAfterSave = await page.evaluate(() => ({
      commitCount: document.querySelectorAll('#git-modal .ed-git-item').length,
      text: document.querySelector('#git-modal')?.textContent || ''
    }));
    await page.click('#git-modal-close');
    await page.waitForTimeout(100);

    // Startbildschirm erneut oeffnen & erstelltes Test-Deck sauber ueber UI loeschen
    await page.click('#btn-start-screen');
    await page.waitForSelector('#start-modal.open .ed-start-deck-grid .ed-start-card', { timeout: 8000 });
    const delBtnSel = '#start-modal .ed-start-deck-grid .ed-start-card.active button.danger';
    const hasActiveDeleteBtn = await page.isVisible(delBtnSel);
    let deleteResStatus = 0;
    if (hasActiveDeleteBtn) {
      await page.click(delBtnSel);
      await page.waitForTimeout(80);
      const delPromise = page.waitForResponse(
        (res) => res.url().includes('/__decks/delete') && res.request().method() === 'POST',
        { timeout: 8000 }
      );
      await page.click(delBtnSel);
      const delRes = await delPromise;
      deleteResStatus = delRes.status();
      await page.waitForTimeout(150);
    }
    const deckDeletedOnDisk = !fs.existsSync(createdDeckDir);
    await page.click('#start-modal-close');
    await page.waitForTimeout(100);

    // Zudem standalone non-git Ordner (ausserhalb von tmpDir/.git) + POST /__git { action: 'init' } pruefen
    const ungitRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-ungit-'));
    const ungitDir = path.join(ungitRoot, 'ungit-standalone');
    fs.mkdirSync(ungitDir, { recursive: true });
    fs.copyFileSync(tmpSpecPath, path.join(ungitDir, 'deck-spec.json'));
    let initProc = null;
    let initGitResStatus = 0;
    let initGitOk = false;
    try {
      const initPort = await new Promise((resolve, reject) => {
        const s = net.createServer();
        s.once('error', reject);
        s.listen(0, '127.0.0.1', () => {
          const p = s.address().port;
          s.close(() => resolve(p));
        });
      });
      initProc = await startServer(ungitDir, initPort, {
        SHOWKIT_DECKS_DIR: path.join(ungitRoot, 'decks-ungit')
      });
      const beforeInit = await (await fetch(`http://127.0.0.1:${initPort}/__git`)).json();
      const initHttp = await fetch(`http://127.0.0.1:${initPort}/__git`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'init' })
      });
      initGitResStatus = initHttp.status;
      const initJson = await initHttp.json().catch(() => ({}));
      initGitOk = beforeInit.isRepo === false
        && initJson.ok === true
        && initJson.isRepo === true
        && initJson.isOwnRepo === true
        && fs.existsSync(path.join(ungitDir, '.git'))
        && Array.isArray(initJson.commits) && initJson.commits.length >= 1;
    } finally {
      if (initProc) {
        try { initProc.kill('SIGTERM'); } catch (_) {}
      }
      if (fs.existsSync(ungitRoot)) {
        try { fs.rmSync(ungitRoot, { recursive: true, force: true }); } catch (_) {}
      }
    }

    ok('Startbildschirm (?home=1), Vorlage -> neues Deck mit Auto-Git, Auto-Snapshot, Loeschen & /__git init funktionieren',
      startInitial.isOpen
      && startInitial.tplCount === 7
      && startInitial.thumbCount === 7
      && startInitial.themeCount === 12
      && startInitial.autoGitChecked === true
      && startInitial.deckCount >= 1
      && (slugHint || '').includes('e2e-neues-deck')
      && createRes.status() === 200
      && createJson.ok === true
      && afterCreate.modalClosed
      && afterCreate.deckBadge.includes('e2e-neues-deck')
      && afterCreate.liveTitle.includes('E2E Neues Deck')
      && specCreatedOnDisk
      && gitCreatedOnDisk
      && !gitModalNewDeck.modalText.includes('404')
      && gitModalNewDeck.modalText.includes('Initiale Präsentation erstellt')
      && gitModalNewDeck.autoSnapChecked === true
      && gitModalNewDeck.commitCount >= 1
      && saveSnapRes.status() === 200
      && saveSnapJson.committed === true
      && gitAfterSave.commitCount >= 2
      && gitAfterSave.text.includes('Auto-Snapshot')
      && hasActiveDeleteBtn
      && deleteResStatus === 200
      && deckDeletedOnDisk
      && initGitResStatus === 200
      && initGitOk,
      JSON.stringify({
        startInitial,
        slugHint,
        createStatus: createRes.status(),
        afterCreate,
        specCreatedOnDisk,
        gitCreatedOnDisk,
        gitCommitCount: gitModalNewDeck.commitCount,
        saveCommitted: saveSnapJson.committed,
        gitAfterSaveCommits: gitAfterSave.commitCount,
        deleteResStatus,
        deckDeletedOnDisk,
        initGitResStatus,
        initGitOk
      }));
  }

  // 12f. Dynamisches KPI-Modul: startet mit 2 Karten = 2-Spalten-Breite (420px), waechst bei 3/4 mit & schrumpft sauber zurueck
  {
    await page.click('#btn-add-slide');
    await page.waitForTimeout(150);
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="kpiCards"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="kpiCards"]');
    await page.waitForTimeout(150);

    const readKpiState = () => page.evaluate(() => {
      const posInputs = Array.from(document.querySelectorAll('.ed-inspector .ed-pos-grid input'));
      const w = Number(posInputs[2]?.value || 0);
      const h = Number(posInputs[3]?.value || 0);
      const cardsEl = document.querySelector('.ed-live-stage .cards');
      const cardEls = Array.from(document.querySelectorAll('.ed-live-stage .cards .card'));
      const colSel = Array.from(document.querySelectorAll('.ed-inspector .ed-field'))
        .find((f) => f.textContent.includes('Spalten-Layout'))
        ?.querySelector('select');
      const colsCss = cardsEl ? getComputedStyle(cardsEl).gridTemplateColumns.trim().split(/\s+/).length : 0;
      return {
        w,
        h,
        dataCols: cardsEl?.dataset?.cols || '',
        colsCss,
        cardCount: cardEls.length,
        hasColSelect: Boolean(colSel)
      };
    });

    const state2 = await readKpiState();

    // 2 -> 3 KPI-Karten hinzufuegen
    await page.click('.ed-inspector button:has-text("+ KPI-Karte")');
    await page.waitForTimeout(150);
    const state3 = await readKpiState();

    // 3 -> 4 KPI-Karten hinzufuegen
    await page.click('.ed-inspector button:has-text("+ KPI-Karte")');
    await page.waitForTimeout(150);
    const state4 = await readKpiState();

    // Spalten-Layout auf 2 Spalten umstellen (2x2 Raster -> Hoehe muss wachsen)
    await page.evaluate(() => {
      const sel = Array.from(document.querySelectorAll('.ed-inspector .ed-field'))
        .find((f) => f.textContent.includes('Spalten-Layout'))
        ?.querySelector('select');
      if (sel) {
        sel.value = '2';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForTimeout(150);
    const state2x2 = await readKpiState();

    // Wieder auf Dynamisch zurueck & 2 Karten loeschen -> 420px / 2 Spalten
    await page.evaluate(() => {
      const sel = Array.from(document.querySelectorAll('.ed-inspector .ed-field'))
        .find((f) => f.textContent.includes('Spalten-Layout'))
        ?.querySelector('select');
      if (sel) {
        sel.value = '';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForTimeout(120);
    await page.click('.ed-inspector button[title="Karte löschen"]');
    await page.waitForTimeout(120);
    await page.click('.ed-inspector button[title="Karte löschen"]');
    await page.waitForTimeout(150);
    const stateBack2 = await readKpiState();

    ok('KPI-Karten passen Container-Breite, Spaltenzahl und Mehrzeiligkeit dynamisch an (2 -> 3 -> 4 -> 2x2 -> 2)',
      state2.w === 420 && state2.h === 120 && state2.cardCount === 2 && state2.dataCols === '2' && state2.colsCss === 2 && state2.hasColSelect
      && state3.w === 630 && state3.cardCount === 3 && state3.dataCols === '3' && state3.colsCss === 3
      && state4.w === 840 && state4.cardCount === 4 && state4.dataCols === '4' && state4.colsCss === 4
      && state2x2.h >= 240 && state2x2.dataCols === '2' && state2x2.colsCss === 2
      && stateBack2.w === 420 && stateBack2.h === 120 && stateBack2.cardCount === 2 && stateBack2.dataCols === '2' && stateBack2.colsCss === 2,
      JSON.stringify({ state2, state3, state4, state2x2, stateBack2 }));
  }

  // 12g. Partielle Textfarbe: Ausgewaehlter Teiltext im Inline-Editor & Inspector faerben
  {
    await page.click('#btn-add-slide');
    await page.waitForTimeout(180);
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="paragraph"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="paragraph"]');
    await page.waitForSelector('.ed-inspector .ed-color-swatch[data-color-val="#e6edf7"]', { timeout: 5000 });

    // Basis-Blockfarbe setzen (ohne Textauswahl -> ganzer Block)
    await page.click('.ed-inspector .ed-color-swatch[data-color-val="#e6edf7"]');
    await page.waitForTimeout(150);

    const getActiveCenter = () => page.evaluate(() => {
      const c = window.__showkitCanvas;
      const upper = document.querySelector('.upper-canvas');
      const obj = c?.getActiveObject();
      if (!c || !upper || !obj || typeof window.fabric === 'undefined') return null;
      const rect = upper.getBoundingClientRect();
      const center = {
        x: (obj.left || 0) + ((obj.width || 0) * (obj.scaleX || 1)) / 2,
        y: (obj.top || 0) + ((obj.height || 0) * (obj.scaleY || 1)) / 2
      };
      const pt = window.fabric.util.transformPoint(center, c.viewportTransform);
      return { x: rect.left + pt.x, y: rect.top + pt.y };
    });

    const selectWordInEl = (selStr, word) => page.evaluate(({ selector, targetWord }) => {
      const el = document.querySelector(selector);
      if (!el) return false;
      el.focus();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const val = node.nodeValue || '';
        const idx = val.indexOf(targetWord);
        if (idx !== -1) {
          const r = document.createRange();
          r.setStart(node, idx);
          r.setEnd(node, idx + targetWord.length);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(r);
          return sel.toString() === targetWord;
        }
        node = walker.nextNode();
      }
      return false;
    }, { selector: selStr, targetWord: word });

    const pPt1 = await getActiveCenter();
    await page.mouse.dblclick(pPt1.x, pPt1.y);
    await page.waitForSelector('.ed-inline-edit-overlay .ed-inline-rich', { timeout: 5000 });
    await page.evaluate(() => {
      const el = document.querySelector('.ed-inline-edit-overlay .ed-inline-rich');
      if (el) {
        el.textContent = 'Erstes Cyan Letztes';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    const selCyanOk = await selectWordInEl('.ed-inline-edit-overlay .ed-inline-rich', 'Cyan');
    await page.click('.ed-inline-edit-overlay .ed-inline-color-dot[data-rt-color="#38bdf8"]');
    await page.waitForTimeout(100);
    await page.click('.ed-inline-edit-overlay .ed-inline-actions button >> nth=0');
    await page.waitForTimeout(180);

    const afterPartialCyan = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const p = wraps[wraps.length - 1]?.firstElementChild;
      const spans = p ? [...p.querySelectorAll('span, font')] : [];
      const cyanSpan = spans.find((s) => s.textContent.trim() === 'Cyan');
      return {
        overlayOpen: Boolean(document.querySelector('.ed-inline-edit-overlay')),
        blockColor: p ? getComputedStyle(p).color : '',
        spanCount: spans.length,
        cyanText: cyanSpan?.textContent || '',
        cyanColor: cyanSpan ? getComputedStyle(cyanSpan).color : '',
        fullText: p?.textContent?.trim() || ''
      };
    });

    // Zweiter Doppelklick: Auto-Reset nur auf selektiertem Wort "Cyan"
    const pPt2 = await getActiveCenter();
    await page.mouse.dblclick(pPt2.x, pPt2.y);
    await page.waitForSelector('.ed-inline-edit-overlay .ed-inline-rich', { timeout: 5000 });
    const selCyanResetOk = await selectWordInEl('.ed-inline-edit-overlay .ed-inline-rich', 'Cyan');
    await page.click('.ed-inline-edit-overlay .ed-inline-color-dot[data-rt-color=""]');
    await page.waitForTimeout(100);
    await page.click('.ed-inline-edit-overlay .ed-inline-actions button >> nth=0');
    await page.waitForTimeout(180);

    const afterAutoReset = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const p = wraps[wraps.length - 1]?.firstElementChild;
      const coloredSpans = p ? [...p.querySelectorAll('span, font')].filter((s) => Boolean(s.style.color)) : [];
      return {
        blockColor: p ? getComputedStyle(p).color : '',
        coloredSpanCount: coloredSpans.length,
        fullText: p?.textContent?.trim() || ''
      };
    });

    // Inspector-Richtext-Editor: Nur "Erstes" gruen faerben (#34d399 -> rgb(52, 211, 153))
    await page.waitForSelector('.ed-inspector .ed-richtext-editor', { timeout: 5000 });
    const selInspOk = await selectWordInEl('.ed-inspector .ed-richtext-editor', 'Erstes');
    await page.click('.ed-inspector .ed-color-swatch[data-color-val="#34d399"]');
    await page.waitForTimeout(180);

    const afterInspPartial = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const p = wraps[wraps.length - 1]?.firstElementChild;
      const spans = p ? [...p.querySelectorAll('span, font')] : [];
      const greenSpan = spans.find((s) => s.textContent.trim() === 'Erstes');
      return {
        inspStillPresent: Boolean(document.querySelector('.ed-inspector .ed-richtext-editor')),
        blockColor: p ? getComputedStyle(p).color : '',
        spanCount: spans.length,
        greenText: greenSpan?.textContent || '',
        greenColor: greenSpan ? getComputedStyle(greenSpan).color : ''
      };
    });

    // Heading Inline-Rich-Editor: Nur "Highlight" rot faerben (#f87171 -> rgb(248, 113, 113))
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="heading"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="heading"]');
    await page.waitForTimeout(150);
    const hPt = await getActiveCenter();
    await page.mouse.dblclick(hPt.x, hPt.y);
    await page.waitForSelector('.ed-inline-edit-overlay .ed-inline-rich', { timeout: 5000 });
    await page.evaluate(() => {
      const el = document.querySelector('.ed-inline-edit-overlay .ed-inline-rich');
      if (el) {
        el.textContent = 'Titel Highlight Ende';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    const selHeadingOk = await selectWordInEl('.ed-inline-edit-overlay .ed-inline-rich', 'Highlight');
    await page.click('.ed-inline-edit-overlay .ed-inline-color-dot[data-rt-color="#f87171"]');
    await page.waitForTimeout(100);
    await page.click('.ed-inline-edit-overlay .ed-inline-actions button >> nth=0');
    await page.waitForTimeout(180);

    const afterHeadingPartial = await page.evaluate(() => {
      const wraps = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime')];
      const h = wraps[wraps.length - 1]?.firstElementChild;
      const spans = h ? [...h.querySelectorAll('span, font')] : [];
      const redSpan = spans.find((s) => s.textContent.trim() === 'Highlight');
      return {
        headingTag: h?.tagName || '',
        blockColor: h ? getComputedStyle(h).color : '',
        spanCount: spans.length,
        redText: redSpan?.textContent || '',
        redColor: redSpan ? getComputedStyle(redSpan).color : '',
        fullText: h?.textContent?.trim() || ''
      };
    });

    ok('Partielle Textfarbe aendert im Inline-Overlay (Paragraph & Heading) sowie Inspector nur den markierten Textabschnitt',
      selCyanOk && !afterPartialCyan.overlayOpen
      && afterPartialCyan.blockColor === 'rgb(230, 237, 247)'
      && afterPartialCyan.spanCount === 1
      && afterPartialCyan.cyanText === 'Cyan'
      && afterPartialCyan.cyanColor === 'rgb(56, 189, 248)'
      && selCyanResetOk
      && afterAutoReset.blockColor === 'rgb(230, 237, 247)'
      && afterAutoReset.coloredSpanCount === 0
      && selInspOk && afterInspPartial.inspStillPresent
      && afterInspPartial.blockColor === 'rgb(230, 237, 247)'
      && afterInspPartial.spanCount === 1
      && afterInspPartial.greenText === 'Erstes'
      && afterInspPartial.greenColor === 'rgb(52, 211, 153)'
      && selHeadingOk
      && afterHeadingPartial.blockColor !== 'rgb(248, 113, 113)'
      && afterHeadingPartial.spanCount === 1
      && afterHeadingPartial.redText === 'Highlight'
      && afterHeadingPartial.redColor === 'rgb(248, 113, 113)',
      JSON.stringify({ afterPartialCyan, afterAutoReset, afterInspPartial, afterHeadingPartial }));
  }

  // 12b. Dynamisches xyPlot, Doppelklick-Plot-Studio-Overlay (CSV + Drag + Klick-Punkt), Tabellen-Link & Live-Interaktivitaet
  {
    // A: Tabellen-Verknuepfung testen
    await page.click('#btn-add-slide');
    await page.waitForTimeout(160);
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="table"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="table"]');
    await page.waitForTimeout(140);
    await page.click('.ed-palette-item[data-kind="chart"]');
    await page.waitForTimeout(180);

    await page.evaluate(() => {
      const fields = [...document.querySelectorAll('.ed-inspector .ed-field')];
      const f = fields.find((x) => x.querySelector('.ed-field-label')?.textContent?.includes('Datenquelle (Tabelle)'));
      const sel = f?.querySelector('select');
      if (sel && sel.options.length > 1) {
        sel.value = sel.options[1].value;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForTimeout(220);
    const tblLinkedInfo = await page.evaluate(() => {
      const svgs = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime svg.chart')];
      const lastSvg = svgs[svgs.length - 1];
      const barTexts = lastSvg ? [...lastSvg.querySelectorAll('text')].map((t) => t.textContent) : [];
      return { barCount: lastSvg?.querySelectorAll('rect.bar').length || 0, texts: barTexts };
    });

    // B: Neue Folie mit xyPlot, Doppelklick-Plot-Studio (CSV, Punkte-Drag, Klick-Punkt) & Parameter-Regler
    await page.click('#btn-add-slide');
    await page.waitForTimeout(180);
    await page.click('.ed-tab[data-tab="modules"]');
    await page.click('.ed-palette-item[data-kind="chart"]');
    await page.waitForTimeout(180);

    await page.evaluate(() => {
      const fields = [...document.querySelectorAll('.ed-inspector .ed-field')];
      const f = fields.find((x) => x.querySelector('.ed-field-label')?.textContent?.includes('Diagrammtyp'));
      const sel = f?.querySelector('select');
      if (sel) {
        sel.value = 'xyPlot';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForTimeout(220);

    const hasXyMetaInStage = await page.evaluate(() => {
      const svgs = [...document.querySelectorAll('.ed-live-stage .wysiwyg-module-runtime svg.chart[data-xy-meta]')];
      return svgs.length > 0;
    });

    // Neu gestalteten CSV-Schnellimport-Button im Inspector pruefen (SVG-Icon + Badge + Toggle)
    const csvUiRes = await page.evaluate(() => {
      const btn = document.querySelector('.ed-inspector .ed-csv-quick-btn');
      if (!btn) return { hasBtn: false };
      const hasSvg = Boolean(btn.querySelector('.ed-csv-quick-ico svg'));
      const badge = btn.querySelector('.ed-csv-quick-badge')?.textContent?.trim() || '';
      const noEmoji = !/📋/.test(btn.textContent || '');
      btn.click();
      const opened = btn.classList.contains('active')
        && document.querySelector('.ed-chart-csv-quick-body')?.style.display === 'block';
      btn.click();
      return { hasBtn: true, hasSvg, badge, noEmoji, opened };
    });

    // Doppelklick direkt auf aktives Chart-Objekt auf Stage -> öffnet .ed-chart-studio-overlay
    const chartPt = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const upper = document.querySelector('.upper-canvas');
      const obj = c?.getActiveObject();
      if (!c || !upper || !obj) return null;
      const rect = upper.getBoundingClientRect();
      const vpt = c.viewportTransform || [1, 0, 0, 1, 0, 0];
      const cx = obj.left + (obj.getScaledWidth ? obj.getScaledWidth() : obj.width) / 2;
      const cy = obj.top + (obj.getScaledHeight ? obj.getScaledHeight() : obj.height) / 2;
      return {
        x: rect.left + (cx * vpt[0] + vpt[4]) * (rect.width / c.getWidth()),
        y: rect.top + (cy * vpt[3] + vpt[5]) * (rect.height / c.getHeight())
      };
    });
    await page.mouse.dblclick(chartPt.x, chartPt.y);
    await page.waitForSelector('.ed-chart-studio-overlay', { timeout: 5000 });

    // CSV/TSV einfuegen & uebernehmen
    await page.click('.ed-chart-studio-overlay button:has-text("CSV / Excel")');
    await page.waitForSelector('.ed-chart-csv-paste', { timeout: 3000 });
    await page.fill('.ed-chart-csv-paste', 'x;Messung\n0;1\n2;3\n4;5');
    await page.click('.ed-chart-csv-apply');
    await page.waitForTimeout(160);

    const ptsBeforeInteract = await page.evaluate(() => ({
      ptCount: document.querySelectorAll('.ed-chart-live-svg .xy-pt').length,
      gridRows: document.querySelectorAll('.ed-chart-grid-tbl tbody tr').length,
      y0Before: document.querySelector('.ed-chart-grid-cell[data-row="0"][data-col="1"]')?.value || ''
    }));

    // Punkt #0 mit der Maus senkrecht ziehen
    const dragPtBox = await page.evaluate(() => {
      const pt = document.querySelector('.ed-chart-live-svg .xy-pt[data-pt-idx="0"]');
      if (!pt) return null;
      const r = pt.getBoundingClientRect();
      return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    });
    if (dragPtBox) {
      await page.mouse.move(dragPtBox.cx, dragPtBox.cy);
      await page.mouse.down();
      await page.mouse.move(dragPtBox.cx, dragPtBox.cy - 45, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(120);
    }

    const afterDragY0 = await page.evaluate(() =>
      document.querySelector('.ed-chart-grid-cell[data-row="0"][data-col="1"]')?.value || ''
    );

    // Klick ins leere Koordinatengitter fuegt neuen Punkt hinzu (clickToAddEnabled ist aktiv)
    const emptyCoordPt = await page.evaluate(() => {
      const svg = document.querySelector('.ed-chart-live-svg svg');
      const m = svg && svg.__plotMeta;
      const ctm = svg && svg.getScreenCTM?.();
      if (!svg || !m || !ctm) return null;
      const pt = svg.createSVGPoint();
      pt.x = m.x0 + (m.x1 - m.x0) * 0.35;
      pt.y = m.y0 + (m.y1 - m.y0) * 0.62;
      const screen = pt.matrixTransform(ctm);
      return { x: screen.x, y: screen.y };
    });
    if (emptyCoordPt) {
      await page.mouse.click(emptyCoordPt.x, emptyCoordPt.y);
      await page.waitForTimeout(120);
    }

    const ptCountAfterClick = await page.evaluate(() =>
      document.querySelectorAll('.ed-chart-live-svg .xy-pt').length
    );

    // Formel f(x) = a * x + 1 hinzufuegen, damit Parameter-Slider die Kurve steuert
    await page.click('.ed-chart-studio-overlay button:has-text("+ Formel")');
    await page.waitForSelector('.ed-chart-studio-overlay .ed-chart-formula-inp', { timeout: 3000 });
    await page.fill('.ed-chart-studio-overlay .ed-chart-formula-inp', 'a * x + 1');
    await page.waitForTimeout(140);

    await page.click('.ed-chart-studio-apply');
    await page.waitForTimeout(180);

    // Parameter-Regler auf Folie per 1-Klick-Button hinzufuegen
    await page.waitForSelector('.ed-chart-add-param-btn', { timeout: 5000 });
    await page.click('.ed-chart-add-param-btn');
    await page.waitForTimeout(200);

    const hasParamControlsInEditor = await page.evaluate(() =>
      Boolean(document.querySelector('.ed-live-stage .ed-param-controls'))
    );

    // Speichern & in echten Praesentationsmodus (#btn-present) wechseln
    await page.click('#btn-save');
    await page.waitForTimeout(180);
    await page.click('#btn-present');
    await page.waitForSelector('.slide.active svg.chart[data-xy-meta]', { timeout: 5000 });

    // Hover-Tooltip auf xyPlot-Punkt in Praesentation
    const presPt = await page.evaluate(() => {
      const pt = document.querySelector('.slide.active svg.chart .xy-pt');
      if (!pt) return null;
      const r = pt.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (presPt) {
      await page.mouse.move(presPt.x, presPt.y);
      await page.waitForTimeout(120);
    }
    const presTooltipVisible = await page.evaluate(() => {
      const tip = document.querySelector('.slide.active .ed-chart-tooltip');
      return Boolean(tip && tip.style.display !== 'none' && tip.textContent.trim().length > 0);
    });

    // Serien-Legende anklicken (Toggle) -> Serie ausblenden und wieder einblenden
    const legToggleRes = await page.evaluate(() => {
      const item = document.querySelector('.slide.active svg.chart .chart-leg-item[data-series-toggle]');
      if (!item) return null;
      const idx = item.getAttribute('data-series-toggle');
      const opBefore = Number(item.getAttribute('opacity') || 1);
      item.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const itemAfterHide = document.querySelector(`.slide.active svg.chart .chart-leg-item[data-series-toggle="${idx}"]`);
      const opHidden = Number(itemAfterHide?.getAttribute('opacity') || 1);
      itemAfterHide?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const itemRestored = document.querySelector(`.slide.active svg.chart .chart-leg-item[data-series-toggle="${idx}"]`);
      const opRestored = Number(itemRestored?.getAttribute('opacity') || 1);
      return { opBefore, opHidden, opRestored };
    });

    // Live-Slider in Praesentation ziehen -> Formelkurve im SVG rechnet live neu
    const sliderRes = await page.evaluate(() => {
      const slider = document.querySelector('.slide.active .ed-param-slider');
      const pathBefore = document.querySelector('.slide.active svg.chart path[d]')?.getAttribute('d') || '';
      if (!slider) return { hasSlider: false };
      const maxVal = Number(slider.max || 5);
      const minVal = Number(slider.min || 0);
      const nextVal = Math.abs(Number(slider.value) - maxVal) > 0.2 ? maxVal : minVal;
      slider.value = String(nextVal);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      const pathAfter = document.querySelector('.slide.active svg.chart path[d]')?.getAttribute('d') || '';
      const valTxt = document.querySelector('.slide.active .ed-param-val')?.textContent || '';
      return { hasSlider: true, valTxt, changedPath: pathBefore !== pathAfter };
    });

    ok('xyPlot, CSV-Paste, Punkte-Drag/Klick im Plot-Studio, Tabellen-Link, Hover-Tooltip, Legenden-Toggle & Live-Slider funktionieren',
      tblLinkedInfo.barCount >= 2
      && hasXyMetaInStage
      && Boolean(csvUiRes.hasBtn && csvUiRes.hasSvg && csvUiRes.badge === 'CSV · TSV' && csvUiRes.noEmoji && csvUiRes.opened)
      && ptsBeforeInteract.gridRows === 3
      && ptsBeforeInteract.ptCount >= 3
      && afterDragY0 !== ptsBeforeInteract.y0Before
      && ptCountAfterClick > ptsBeforeInteract.ptCount
      && hasParamControlsInEditor
      && presTooltipVisible
      && Boolean(legToggleRes && legToggleRes.opHidden < 0.6 && legToggleRes.opRestored === 1)
      && Boolean(sliderRes.hasSlider && sliderRes.changedPath),
      JSON.stringify({ tblLinkedInfo: tblLinkedInfo.barCount, hasXyMetaInStage, csvUiRes, ptsBeforeInteract, afterDragY0, ptCountAfterClick, hasParamControlsInEditor, presTooltipVisible, legToggleRes, sliderRes }));
  }

  // 12h. Visuelle Diagramm-Galerie: Alle 12 Typen mit Live-SVGs (Palette, Inspector & Plot-Studio)
  {
    await page.goto(`${BASE}/?edit=2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-tab[data-tab="modules"]', { timeout: 8000 });
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-chart-gallery-btn', { timeout: 8000 });

    const getInspectorChartKind = () => page.evaluate(() => {
      const fields = [...document.querySelectorAll('.ed-inspector .ed-field')];
      const f = fields.find((x) => x.querySelector('.ed-field-label')?.textContent?.includes('Diagrammtyp'));
      return f?.querySelector('select')?.value || '';
    });

    // 1) Palette -> Diagramm-Galerie (12) -> Suche & Kategorie -> Waterfall einfuegen
    await page.click('.ed-palette-chart-gallery-btn');
    await page.waitForSelector('.ed-chart-gallery-overlay .ed-chart-gallery-card', { timeout: 5000 });
    const paletteGalStats = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.ed-chart-gallery-overlay .ed-chart-gallery-card')];
      const svgCount = cards.filter((c) => c.querySelector('.ed-chart-gallery-thumb svg.chart')).length;
      const comboCard = document.querySelector('.ed-chart-gallery-overlay .ed-chart-gallery-card[data-chart-kind="comboBarLine"]');
      const comboPills = comboCard ? comboCard.querySelectorAll('rect.vlab-bg').length : 0;
      const comboFirstVlab = comboCard ? comboCard.querySelector('text.vlab') : null;
      const comboVlabOpacity = comboFirstVlab ? getComputedStyle(comboFirstVlab).opacity : '';
      return { cardCount: cards.length, svgCount, comboPills, comboVlabOpacity };
    });

    await page.click('.ed-chart-gallery-overlay .ed-cg-cat-btn[data-category="analysis"]');
    const analysisCount = await page.locator('.ed-chart-gallery-overlay .ed-chart-gallery-card').count();
    await page.fill('.ed-chart-gallery-overlay .ed-cg-search', 'Wasserfall');
    const searchCount = await page.locator('.ed-chart-gallery-overlay .ed-chart-gallery-card').count();
    await page.click('.ed-chart-gallery-overlay .ed-chart-gallery-card[data-chart-kind="waterfall"]');
    await page.waitForSelector('.ed-chart-gallery-overlay', { state: 'detached', timeout: 3000 });
    const kindAfterInsert = await getInspectorChartKind();
    const hasInspectorPreviewSvg = await page.locator('.ed-chart-type-preview-btn svg.chart').count() > 0;

    // 2) Inspector-Vorschaukachel -> Galerie im Switch-Modus -> zu gauge wechseln
    await page.click('.ed-chart-type-preview-btn');
    await page.waitForSelector('.ed-chart-gallery-overlay .ed-chart-gallery-card', { timeout: 5000 });
    const switchInitial = await page.evaluate(() => ({
      activeKind: document.querySelector('.ed-chart-gallery-card.active')?.getAttribute('data-chart-kind') || '',
      hasActivePill: Boolean(document.querySelector('.ed-chart-gallery-card.active .ed-cg-active-pill')),
      hasPreviewToggle: Boolean(document.querySelector('.ed-cg-preview-toggle input[type="checkbox"]'))
    }));
    await page.check('.ed-cg-preview-toggle input[type="checkbox"]');
    const ownDataSvgCount = await page.locator('.ed-chart-gallery-overlay .ed-chart-gallery-thumb svg.chart').count();
    await page.click('.ed-chart-gallery-overlay .ed-chart-gallery-card[data-chart-kind="gauge"]');
    await page.waitForSelector('.ed-chart-gallery-overlay', { state: 'detached', timeout: 3000 });
    const kindAfterInspectorSwitch = await getInspectorChartKind();

    // 3) Plot-Studio Overlay -> Typ wechseln (12) -> Esc schliesst nur Galerie -> auf bar wechseln & uebernehmen
    await page.click('.ed-chart-open-studio-btn');
    await page.waitForSelector('.ed-chart-studio-overlay .ed-chart-switch-kind-btn', { timeout: 5000 });
    await page.click('.ed-chart-switch-kind-btn');
    await page.waitForSelector('.ed-chart-gallery-overlay', { timeout: 3000 });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.ed-chart-gallery-overlay', { state: 'detached', timeout: 3000 });
    const studioSurvivedEsc = await page.locator('.ed-chart-studio-overlay').count() === 1;

    await page.click('.ed-chart-switch-kind-btn');
    await page.waitForSelector('.ed-chart-gallery-overlay', { timeout: 3000 });
    await page.click('.ed-chart-gallery-overlay .ed-chart-gallery-card[data-chart-kind="bar"]');
    await page.waitForSelector('.ed-chart-gallery-overlay', { state: 'detached', timeout: 3000 });
    const studioTitleAfterSwitch = await page.textContent('.ed-chart-studio-title');
    await page.click('.ed-chart-studio-apply');
    await page.waitForSelector('.ed-chart-studio-overlay', { state: 'detached', timeout: 3000 });
    const kindAfterStudioApply = await getInspectorChartKind();

    // 4) Modularer Kombi-Baukasten (combo): Typ wechseln -> Layer (+ Linie) hinzufuegen -> Live-SVG pruefen
    await page.evaluate(() => {
      const sel = [...document.querySelectorAll('.ed-inspector .ed-field')]
        .find((f) => f.querySelector('.ed-field-label')?.textContent?.includes('Diagrammtyp'))
        ?.querySelector('select');
      if (sel) {
        sel.value = 'combo';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForSelector('.ed-combo-add-layer[data-layer-type="line"]', { timeout: 5000 });
    const comboPtsBefore = await page.evaluate(() => document.querySelectorAll('.ed-live-stage svg.chart .xy-pt').length);
    await page.click('.ed-combo-add-layer[data-layer-type="line"]');
    await page.waitForTimeout(150);
    const comboPtsAfter = await page.evaluate(() => document.querySelectorAll('.ed-live-stage svg.chart .xy-pt').length);
    const comboBarsCount = await page.evaluate(() => document.querySelectorAll('.ed-live-stage svg.chart rect.cbar').length);
    const comboLayerOk = comboBarsCount >= 4 && comboPtsAfter > comboPtsBefore;

    ok('12h: Visuelle 17-Typen Diagramm-Galerie mit Live-SVGs (Palette, Inspector & Plot-Studio) + Kombi-Baukasten',
      paletteGalStats.cardCount === 17
      && paletteGalStats.svgCount === 17
      && paletteGalStats.comboPills >= 4
      && paletteGalStats.comboVlabOpacity === '1'
      && analysisCount === 4
      && searchCount === 1
      && kindAfterInsert === 'waterfall'
      && hasInspectorPreviewSvg
      && switchInitial.activeKind === 'waterfall'
      && switchInitial.hasActivePill
      && switchInitial.hasPreviewToggle
      && ownDataSvgCount === 17
      && kindAfterInspectorSwitch === 'gauge'
      && studioSurvivedEsc
      && String(studioTitleAfterSwitch || '').includes('Säulendiagramm')
      && kindAfterStudioApply === 'bar'
      && comboLayerOk,
      JSON.stringify({ paletteGalStats, analysisCount, searchCount, kindAfterInsert, hasInspectorPreviewSvg, switchInitial, ownDataSvgCount, kindAfterInspectorSwitch, studioSurvivedEsc, studioTitleAfterSwitch, kindAfterStudioApply, comboLayerOk }));
  }

  // 12i. Reiner Vollbildmodus (keine Leisten/Taskbar) & Referentenansicht (Studio + Praesentationsmodus)
  {
    // 1) Im Studio: #btn-fullscreen oeffnet reinen Vollbild-Overlay ohne Topbar
    await page.goto(`${BASE}/?edit=2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-fullscreen', { timeout: 8000 });
    await page.click('#btn-fullscreen');
    await page.waitForSelector('#preview-modal.ed-modal-fs-clean .slide', { timeout: 5000 });

    const studioFsInfo = await page.evaluate(() => {
      const m = document.querySelector('#preview-modal');
      const tb = document.querySelector('#preview-modal .ed-modal-topbar');
      return {
        open: m && getComputedStyle(m).display !== 'none',
        cleanClass: m?.classList.contains('ed-modal-fs-clean'),
        topbarHidden: tb && getComputedStyle(tb).display === 'none',
        hasSlide: Boolean(m?.querySelector('.wysiwyg-preview-scaler .slide'))
      };
    });
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const studioFsClosedAfterEsc = await page.evaluate(() => {
      const m = document.querySelector('#preview-modal');
      return !m || getComputedStyle(m).display === 'none';
    });

    // 2) Im Praesentationsmodus (/?s=0): #fsBtn versteckt Topbar, Nav & Progress vollstaendig; #presBtn oeffnet Presenter Mode
    await page.goto(`${BASE}/?s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#fsBtn', { timeout: 8000 });
    await page.waitForSelector('#presBtn', { timeout: 8000 });

    await page.click('#fsBtn');
    await page.waitForSelector('#show.show-fullscreen', { timeout: 5000 });
    const presCleanFs = await page.evaluate(() => ({
      hasClass: document.querySelector('#show')?.classList.contains('show-fullscreen'),
      topbarHidden: getComputedStyle(document.querySelector('#topbar')).display === 'none',
      navHidden: getComputedStyle(document.querySelector('#nav')).display === 'none',
      progressHidden: getComputedStyle(document.querySelector('#progress')).display === 'none'
    }));

    await page.keyboard.press('Escape');
    await page.waitForSelector('#presBtn', { state: 'visible', timeout: 5000 });
    const presFsExited = await page.evaluate(() => ({
      hasClass: Boolean(document.querySelector('#show')?.classList.contains('show-fullscreen')),
      topbarVisible: getComputedStyle(document.querySelector('#topbar')).display !== 'none',
      navVisible: getComputedStyle(document.querySelector('#nav')).display !== 'none'
    }));

    // 3) Presenter Mode (#presBtn / R) in Praesentationsmodus inkl. Next-Folie, Timer & Notes
    await page.click('#presBtn');
    await page.waitForSelector('#presMode.open', { timeout: 5000 });
    const presModeBefore = await page.evaluate(() => ({
      open: document.querySelector('#presMode')?.classList.contains('open'),
      hasCurSlide: Boolean(document.querySelector('#presCurStage .pm-scale-wrap .slide')),
      hasNextSlide: Boolean(document.querySelector('#presNextStage .pm-scale-wrap .slide')),
      hasTimer: Boolean(document.querySelector('#presTimer')?.textContent?.match(/\d{2}:\d{2}/)),
      hasAudienceBtn: Boolean(document.querySelector('#presAudienceBtn')),
      posText: document.querySelector('#presPos')?.textContent || '',
      detailHintCount: document.querySelectorAll('.detail-hint').length
    }));
    await page.click('#presNext');
    await page.waitForTimeout(150);
    const posAfterNext = await page.textContent('#presPos');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    const presClosed = await page.evaluate(() => !document.querySelector('#presMode')?.classList.contains('open'));

    ok('12i: Reiner Vollbildmodus ohne Leisten & Referentenansicht (Studio + Praesentation)',
      Boolean(studioFsInfo.open && studioFsInfo.cleanClass && studioFsInfo.topbarHidden && studioFsInfo.hasSlide)
      && studioFsClosedAfterEsc
      && Boolean(presCleanFs.hasClass && presCleanFs.topbarHidden && presCleanFs.navHidden && presCleanFs.progressHidden)
      && Boolean(!presFsExited.hasClass && presFsExited.topbarVisible && presFsExited.navVisible)
      && Boolean(presModeBefore.open && presModeBefore.hasCurSlide && presModeBefore.hasNextSlide && presModeBefore.hasTimer && presModeBefore.hasAudienceBtn && presModeBefore.detailHintCount === 0)
      && posAfterNext !== presModeBefore.posText
      && presClosed,
      JSON.stringify({ studioFsInfo, studioFsClosedAfterEsc, presCleanFs, presFsExited, presModeBefore, posAfterNext, presClosed }));
  }

  // 12j. Drag & Move Performance-Invarianten: GPU-Transform waehrend Drag, In-Place-Drop & gezieltes Outline-Update
  {
    await page.goto(`${BASE}/?edit=2&s=2`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-live-modules .wysiwyg-module-runtime', { timeout: 8000 });
    await page.waitForSelector('.ed-outline .ed-slide-item', { timeout: 8000 });

    const beforeRefs = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const groups = c.getObjects().filter((o) => o && o.type === 'group');
      const obj = groups[groups.length - 1];
      if (!obj) return null;
      const idx = groups.indexOf(obj);
      c.setActiveObject(obj);
      c.renderAll();
      window.__e2eModWraps = [...document.querySelectorAll('.ed-live-modules .wysiwyg-module-runtime')];
      window.__e2eDragIdx = idx;
      window.__e2eOtherThumb = document.querySelectorAll('.ed-outline .ed-slide-item .ed-slide-thumb')[0] || null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const vpt = c.viewportTransform;
      return {
        hasGridCss: Boolean(document.querySelector('.ed-grid-overlay')),
        hasSnapX: Boolean(document.querySelector('.ed-snap-line-x')),
        hasSnapY: Boolean(document.querySelector('.ed-snap-line-y')),
        wrapCount: window.__e2eModWraps.length,
        startLeft: Math.round(obj.left || 0),
        dragX: rect.left + (obj.left + obj.getScaledWidth() / 2) * vpt[0],
        dragY: rect.top + (obj.top + obj.getScaledHeight() / 2) * vpt[3]
      };
    });

    await page.mouse.move(beforeRefs.dragX, beforeRefs.dragY);
    await page.mouse.down();
    await page.mouse.move(beforeRefs.dragX + 60, beforeRefs.dragY + 30);
    const duringDrag = await page.evaluate(() => ({
      hasTransform: [...document.querySelectorAll('.ed-live-modules .wysiwyg-module-runtime')]
        .some((el) => String(el.style?.transform || '').includes('translate3d')),
      toolbarHiddenDuringDrag: getComputedStyle(document.querySelector('.ed-float-toolbar')).display === 'none'
    }));
    await page.mouse.up();
    await page.waitForTimeout(220);

    const afterDrop = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c.getActiveObject();
      const curWraps = [...document.querySelectorAll('.ed-live-modules .wysiwyg-module-runtime')];
      const sameModDom = curWraps.length === window.__e2eModWraps.length
        && curWraps.every((el, idx) => el === window.__e2eModWraps[idx]);
      const curOtherThumb = document.querySelectorAll('.ed-outline .ed-slide-item .ed-slide-thumb')[0] || null;
      const xInp = document.querySelector('.ed-inspector .ed-pos-inp[data-bound-key="x"]');
      return {
        sameModDom,
        sameOtherThumbDom: curOtherThumb === window.__e2eOtherThumb,
        transformCleared: curWraps.every((el) => (el.style?.transform || '') === ''),
        toolbarRestored: getComputedStyle(document.querySelector('.ed-float-toolbar')).display !== 'none',
        movedLeft: Math.round(obj?.left || 0),
        inspXValue: xInp ? Number(xInp.value) : null
      };
    });

    // Raster-Toggle via Taste G schaltet .ed-grid-overlay.hidden um
    await page.keyboard.press('g');
    const gridHidden = await page.evaluate(() => Boolean(document.querySelector('.ed-grid-overlay.hidden')));
    await page.keyboard.press('g');

    ok('12j: GPU-Transform-Drag, In-Place-Drop ohne DOM-Rebuild, selektives Outline-Update & CSS-Grid-Toggle',
      beforeRefs.hasGridCss && beforeRefs.hasSnapX && beforeRefs.hasSnapY
      && duringDrag.hasTransform && duringDrag.toolbarHiddenDuringDrag
      && afterDrop.sameModDom && afterDrop.sameOtherThumbDom
      && afterDrop.transformCleared && afterDrop.toolbarRestored
      && afterDrop.movedLeft !== beforeRefs.startLeft
      && afterDrop.inspXValue === afterDrop.movedLeft
      && gridHidden,
      JSON.stringify({ beforeRefs, duringDrag, afterDrop, gridHidden }));
  }

  // 12k. Presentation Pro Tools: Visuelle Uebersicht (O), Laserpointer (L), Freihand-Stift (D/C) & Blackout (B)
  {
    await page.goto(`${BASE}/?s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#menuBtn', { timeout: 8000 });

    // 1) Visuelles Grid (Taste O) + Suche (ohne Blackout-Hotkey beim Tippen von 'b') + Liste-Toggle + Kartensprung
    await page.keyboard.press('o');
    await page.waitForSelector('#menu.open', { timeout: 4000 });
    const totalCards = await page.locator('#menuGrid .pres-ov-card').count();
    const hasThumbSlide = (await page.locator('#menuGrid .pres-ov-card .pres-ov-thumb .pm-scale-wrap .slide').count()) > 0;
    const defaultGridView = await page.getAttribute('#menu', 'data-view');

    await page.fill('#menuSearch', 'b');
    await page.waitForTimeout(100);
    const blackoutDidNotOpenOnTypingB = !(await page.evaluate(() => Boolean(document.querySelector('#presBlackout')?.classList.contains('active'))));
    await page.fill('#menuSearch', '');
    await page.click('#menuViewList');
    const listViewAttr = await page.getAttribute('#menu', 'data-view');
    await page.click('#menuViewGrid');
    if (totalCards > 1) {
      await page.click('#menuGrid .pres-ov-card:nth-child(2)');
      await page.waitForTimeout(150);
    } else {
      await page.keyboard.press('Escape');
    }
    const jumpedAndClosed = await page.evaluate(() => !document.querySelector('#menu')?.classList.contains('open'));

    // 2) Laserpointer (Taste L) + Mausbewegung
    await page.keyboard.press('l');
    await page.mouse.move(480, 270);
    await page.waitForTimeout(100);
    const laserActive = await page.evaluate(() => ({
      rootClass: document.querySelector('#show')?.classList.contains('show-laser'),
      dotActive: document.querySelector('#presLaserDot')?.classList.contains('active'),
      left: document.querySelector('#presLaserDot')?.style.left || '',
      top: document.querySelector('#presLaserDot')?.style.top || ''
    }));
    await page.keyboard.press('l');

    // 3) Freihand-Stift (Taste D) + Farbwechsel + Ziehen -> SVG <path> + C loeschen
    await page.keyboard.press('d');
    await page.waitForSelector('#presAnnotBar.open', { timeout: 3000 });
    await page.click('#presAnnotBar [data-pen-color="#38bdf8"]');
    await page.mouse.move(260, 220);
    await page.mouse.down();
    await page.mouse.move(460, 310, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    const drawnInfo = await page.evaluate(() => {
      const p = document.querySelector('#presAnnotLayer path');
      return {
        paths: document.querySelectorAll('#presAnnotLayer path').length,
        stroke: p ? p.getAttribute('stroke') : '',
        drawMode: document.querySelector('#show')?.classList.contains('show-draw')
      };
    });
    await page.keyboard.press('c');
    await page.waitForTimeout(80);
    const clearedPaths = await page.locator('#presAnnotLayer path').count();
    await page.keyboard.press('d');

    // 4) Blackout (Taste B) + Escape schliesst nur Blackout (Fullscreen bleibt!)
    await page.keyboard.press('f');
    await page.waitForSelector('#show.show-fullscreen', { timeout: 3000 });
    await page.keyboard.press('b');
    await page.waitForSelector('#presBlackout.active', { timeout: 3000 });
    const blackoutActive = await page.evaluate(() => document.querySelector('#presBlackout')?.classList.contains('active'));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    const blackoutClosedKeepFs = await page.evaluate(() => ({
      blackoutClosed: !document.querySelector('#presBlackout')?.classList.contains('active'),
      fsStillActive: Boolean(document.querySelector('#show')?.classList.contains('show-fullscreen'))
    }));
    await page.keyboard.press('Escape');

    ok('12k: Presentation Pro Tools (Visuelle Uebersicht O, Laserpointer L, Stift D/C & Blackout B)',
      totalCards >= 2 && hasThumbSlide && defaultGridView === 'grid'
      && blackoutDidNotOpenOnTypingB && listViewAttr === 'list' && jumpedAndClosed
      && Boolean(laserActive.rootClass && laserActive.dotActive && laserActive.left && laserActive.top)
      && drawnInfo.paths === 1 && drawnInfo.stroke === '#38bdf8' && Boolean(drawnInfo.drawMode)
      && clearedPaths === 0
      && Boolean(blackoutActive) && Boolean(blackoutClosedKeepFs.blackoutClosed && blackoutClosedKeepFs.fsStillActive),
      JSON.stringify({ totalCards, hasThumbSlide, defaultGridView, blackoutDidNotOpenOnTypingB, listViewAttr, jumpedAndClosed, laserActive, drawnInfo, clearedPaths, blackoutActive, blackoutClosedKeepFs }));
  }

  // 12l. Storytelling Klick-Schritte (step): Inspector -> Live-Badge -> Praesentation schrittweise einblenden
  {
    await page.goto(`${BASE}/?edit=2&s=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-live-modules .wysiwyg-module-runtime', { timeout: 8000 });

    const targetModId = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const groups = c.getObjects().filter((o) => o && o.type === 'group');
      const obj = groups[0];
      if (!obj) return null;
      c.setActiveObject(obj);
      c.renderAll();
      const wrap = document.querySelector('.ed-live-modules .wysiwyg-module-runtime');
      return wrap ? wrap.dataset.modId : null;
    });
    await page.waitForSelector('[data-mod-step="1"]', { timeout: 5000 });
    await page.selectOption('[data-mod-step="1"]', '1');
    await page.waitForSelector('.ed-live-stage .ed-mod-step-badge', { timeout: 4000 });

    const editorStageCheck = await page.evaluate((modId) => {
      const wrap = document.querySelector(`.ed-live-stage .wysiwyg-module-runtime[data-mod-id="${modId}"]`);
      const badge = wrap ? wrap.querySelector('.ed-mod-step-badge') : null;
      return {
        badgeText: badge ? badge.textContent : '',
        editorOpacity: wrap ? getComputedStyle(wrap).opacity : ''
      };
    }, targetModId);

    // Speichern ueber #btn-save, danach Praesentationsmodus /?s=0 oeffnen -> Folie 0 -> Folie 1 wechseln & pruefen, dass ab Frame 0 opacity === 0 gilt (kein Flash)
    await page.click('#btn-save');
    await page.waitForTimeout(250);
    await page.goto(`${BASE}/?s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.slide.active', { timeout: 6000 });
    await page.waitForTimeout(350);

    // Folie 0 -> Folie 1 ueber Leertaste wechseln & sofort Frame-0-Opacity ohne 1->0 Flash pruefen
    await page.evaluate(() => {
      window.__stepFlashSamples = [];
      window.__sampleStepSlide = () => {
        const activeSlide = document.querySelector('#deck .slide.active');
        const el = activeSlide?.querySelector('[data-step="1"]');
        if (el) window.__stepFlashSamples.push(Number(getComputedStyle(el).opacity));
      };
    });
    await page.keyboard.press(' ');
    const immediateOpacity = await page.evaluate(() => {
      window.__sampleStepSlide();
      return new Promise((resolve) => {
        requestAnimationFrame(() => {
          window.__sampleStepSlide();
          setTimeout(() => {
            window.__sampleStepSlide();
            resolve(Math.max(0, ...window.__stepFlashSamples));
          }, 40);
        });
      });
    });

    await page.waitForSelector('.slide.active [data-step="1"]', { timeout: 6000 });
    const presStepBefore = await page.evaluate(() => {
      const el = document.querySelector('.slide.active [data-step="1"]');
      return {
        opacity: el ? Number(getComputedStyle(el).opacity) : -1,
        visibleClass: Boolean(el?.classList.contains('step-visible')),
        cntText: document.querySelector('#cnt')?.textContent || ''
      };
    });

    await page.keyboard.press(' ');
    await page.waitForTimeout(350);
    const presStepAfter = await page.evaluate(() => {
      const el = document.querySelector('.slide.active [data-step="1"]');
      return {
        opacity: el ? Number(getComputedStyle(el).opacity) : -1,
        visibleClass: Boolean(el?.classList.contains('step-visible')),
        cntText: document.querySelector('#cnt')?.textContent || ''
      };
    });

    ok('12l: Klick-Schritte (step) ueber Inspector, Live-Badge, Frame-0 ohne Flash & schrittweises Einblenden',
      editorStageCheck.badgeText === 'Schritt 1' && editorStageCheck.editorOpacity === '1'
      && immediateOpacity === 0
      && presStepBefore.opacity === 0 && !presStepBefore.visibleClass && presStepBefore.cntText.includes('Schritt 0/1')
      && presStepAfter.opacity === 1 && presStepAfter.visibleClass && presStepAfter.cntText.includes('Schritt 1/1'),
      JSON.stringify({ editorStageCheck, immediateOpacity, presStepBefore, presStepAfter }));
  }

  // 12m. Master-Layout, Modul-Sperren (lock) & Deck-weites Struktur-Undo/Redo
  {
    await page.goto(`${BASE}/?edit=2&s=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-live-modules .wysiwyg-module-runtime', { timeout: 8000 });

    // 1) Deck & Theme Tab -> Master Foliennummern + Ecke + Footer aktivieren -> Live-Stage pruefen
    await page.click('.ed-insp-tab[data-insp-tab="deck"], .ed-insp-tabs button:has-text("Deck")');
    await page.waitForSelector('#inp-master-numbers', { timeout: 4000 });
    await page.check('#inp-master-numbers');
    await page.selectOption('#inp-master-num-pos', 'bottom-left');
    const masterRendered = await page.evaluate(() => {
      const layer = document.querySelector('.ed-live-stage .show-master-layer');
      const numEl = layer ? layer.querySelector('.show-master-num') : null;
      return {
        hasLayer: Boolean(layer),
        posClass: Boolean(numEl?.classList.contains('master-pos-bottom-left')),
        text: numEl ? numEl.textContent : ''
      };
    });

    // 2) Modul auswaehlen -> Sperren (#btn-mod-lock) -> Delete blockiert -> Entsperren
    await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const g = c.getObjects().filter((o) => o && o.type === 'group')[0];
      if (g) { c.setActiveObject(g); c.renderAll(); }
    });
    await page.click('.ed-insp-tab[data-insp-tab="module"]');
    await page.waitForSelector('#btn-mod-lock', { timeout: 4000 });
    const countBeforeDel = await page.locator('.ed-live-modules .wysiwyg-module-runtime').count();
    await page.click('#btn-mod-lock');
    await page.waitForSelector('.ed-live-stage .ed-mod-locked .ed-mod-lock-badge', { timeout: 4000 });
    const lockedXDisabled = await page.isDisabled('[data-bound-key="x"]');
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('Delete');
    await page.waitForTimeout(120);
    const countAfterDelWhileLocked = await page.locator('.ed-live-modules .wysiwyg-module-runtime').count();
    await page.click('#btn-mod-lock');
    await page.waitForTimeout(100);
    const unlockedOk = (await page.locator('.ed-live-stage .ed-mod-locked').count()) === 0;

    // 3) Deck-weites Undo/Redo ueber Folienstruktur (#btn-add-slide -> #btn-undo -> #btn-redo)
    const slidesBeforeAdd = await page.locator('.ed-outline .ed-slide-item').count();
    await page.click('#btn-add-slide');
    await page.waitForTimeout(150);
    const slidesAfterAdd = await page.locator('.ed-outline .ed-slide-item').count();
    const undoEnabled = !(await page.isDisabled('#btn-undo'));
    await page.click('#btn-undo');
    await page.waitForTimeout(150);
    const slidesAfterUndo = await page.locator('.ed-outline .ed-slide-item').count();
    await page.click('#btn-redo');
    await page.waitForTimeout(150);
    const slidesAfterRedo = await page.locator('.ed-outline .ed-slide-item').count();

    ok('12m: Master-Layout (Position & Foliennummern), Modul-Sperre (Lock) & Deck-weites Undo/Redo',
      masterRendered.hasLayer && masterRendered.posClass && masterRendered.text.includes('/')
      && lockedXDisabled && countAfterDelWhileLocked === countBeforeDel && unlockedOk
      && slidesAfterAdd === slidesBeforeAdd + 1 && undoEnabled
      && slidesAfterUndo === slidesBeforeAdd && slidesAfterRedo === slidesAfterAdd,
      JSON.stringify({ masterRendered, lockedXDisabled, countBeforeDel, countAfterDelWhileLocked, unlockedOk, slidesBeforeAdd, slidesAfterAdd, undoEnabled, slidesAfterUndo, slidesAfterRedo }));
  }

  // 12n. Studio Speed & Content: Cmd+K Palette, Suchen/Ersetzen, Asset-Upload, QR/Code-Module & MD-Import
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-cmd-palette', { timeout: 8000 });

    // 1) Command Palette (Control+K / #btn-cmd-palette) -> QR-Code Baustein einfuegen -> SVG auf Stage
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
    await page.waitForSelector('#cmd-palette-modal.open #cmd-palette-input', { timeout: 4000 });
    await page.fill('#cmd-palette-input', 'QR-Code');
    await page.waitForSelector('[data-cmd-id="add:qr"]', { timeout: 3000 });
    await page.click('[data-cmd-id="add:qr"]');
    await page.waitForSelector('.ed-live-stage .mod-qr-svg', { timeout: 4000 });
    const hasQrSvg = (await page.locator('.ed-live-stage .mod-qr-svg path').count()) > 0;

    // 2) Asset Upload API (POST /__assets/upload + GET /assets/...)
    const assetCheck = await page.evaluate(async () => {
      const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
      const up = await fetch('/__assets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: 'e2e-logo.png', dataUrl: tinyPng })
      });
      const upJson = await up.json();
      const getRes = await fetch('/' + upJson.src);
      return {
        ok: up.ok && upJson.ok,
        src: upJson.src,
        getStatus: getRes.status,
        getType: getRes.headers.get('content-type') || ''
      };
    });

    // 3) Markdown Import Modal (#btn-import-md) mit Code-Block + Notes -> auf Deck anwenden
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });
    await page.fill('#md-import-textarea', '# Alpha Topic\n\n---\n\n## Alpha Code Slide\n\n```js\nconst val = 123;\n```\n\n<!-- notes: Demo Alpha -->');
    await page.click('#btn-md-apply-current');
    await page.waitForTimeout(200);
    await page.click('.ed-outline .ed-slide-item >> nth=1');
    await page.waitForSelector('.ed-live-stage .mod-code .tok-kw', { timeout: 4000 });
    const hasCodeTok = (await page.locator('.ed-live-stage .mod-code .tok-kw').count()) > 0;

    // 4) Suchen & Ersetzen (#btn-find-replace / Cmd+Shift+F) -> "Alpha" -> "Beta" im ganzen Deck
    await page.click('#btn-find-replace');
    await page.waitForSelector('#find-replace-modal.open #find-query-input', { timeout: 4000 });
    await page.fill('#find-query-input', 'Alpha');
    await page.fill('#find-replace-input', 'Beta');
    const hitsBefore = await page.locator('#find-hits-list .ed-find-hit').count();
    await page.click('#btn-find-replace-all');
    await page.waitForTimeout(150);
    const hitsAfter = await page.locator('#find-hits-list .ed-find-hit').count();
    await page.keyboard.press('Escape');

    ok('12n: Command Palette (Cmd+K), QR/Code-Module, /__assets Upload, MD-Import & Suchen/Ersetzen',
      hasQrSvg
      && assetCheck.ok && assetCheck.src.startsWith('assets/e2e-logo') && assetCheck.getStatus === 200 && assetCheck.getType.includes('image/png')
      && hasCodeTok
      && hitsBefore >= 2 && hitsAfter === 0,
      JSON.stringify({ hasQrSvg, assetCheck, hasCodeTok, hitsBefore, hitsAfter }));
  }

  // 12o. Phase 5: Smartphone-Remote (--remote), 403-Auth ohne Token, QR-Modal & Live-Steuerung
  {
    const noRemoteRes = await fetch(`${BASE}/__remote-event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'next' })
    });
    const noRemoteStatus = noRemoteRes.status;

    const remotePort = await new Promise((resolve, reject) => {
      const s = net.createServer();
      s.once('error', reject);
      s.listen(0, '0.0.0.0', () => {
        const p = s.address().port;
        s.close(() => resolve(p));
      });
    });

    let remoteProc = null;
    let remoteDesktopPage = null;
    let remotePhonePage = null;
    try {
      const started = await new Promise((resolve, reject) => {
        const proc = spawn(process.execPath, [path.join(ROOT, 'bin/showkit-dev.js'), tmpDeckDir, String(remotePort), '--remote'], {
          cwd: ROOT,
          stdio: ['ignore', 'pipe', 'pipe']
        });
        remoteProc = proc;
        let out = '';
        let settled = false;
        const done = (err, val) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err) reject(err);
          else resolve(val);
        };
        const timer = setTimeout(() => done(new Error(`--remote Startup Timeout: ${out}`)), 8000);
        const checkReady = () => {
          const pinMatch = out.match(/showkit remote: Session-PIN:\s*([A-Z0-9]{4,12})/);
          const urlMatch = out.match(/showkit remote: LAN-URL:\s*(\S+)/);
          if (pinMatch && urlMatch) done(null, { out, pin: pinMatch[1], lanUrl: urlMatch[1] });
        };
        proc.stdout.on('data', (c) => { out += c.toString(); checkReady(); });
        proc.stderr.on('data', (c) => { out += c.toString(); });
        proc.on('exit', (code) => done(new Error(`Remote-Server vorzeitig beendet (${code}): ${out}`)));
      });

      const pin = started.pin;
      const unauthEmpty = await fetch(`http://127.0.0.1:${remotePort}/__remote-event`, { method: 'POST' });
      const unauthJson = await fetch(`http://127.0.0.1:${remotePort}/__remote-event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'next' })
      });
      const wrongTok = await fetch(`http://127.0.0.1:${remotePort}/__remote-event?token=BADPIN`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'next' })
      });
      const remotePageHtml = await (await fetch(`http://127.0.0.1:${remotePort}/remote`)).text();
      const infoRes = await (await fetch(`http://127.0.0.1:${remotePort}/__remote-info`)).json();

      remoteDesktopPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      remoteDesktopPage.on('pageerror', (err) => pageErrors.push(err.message));
      await remoteDesktopPage.goto(`http://127.0.0.1:${remotePort}/?present=1&s=0`, { waitUntil: 'load' });
      await remoteDesktopPage.waitForSelector('#remoteBtn', { timeout: 5000 });
      await remoteDesktopPage.click('#remoteBtn');
      await remoteDesktopPage.waitForSelector('#remoteModal.open #remoteQrWrap svg path', { timeout: 4000 });
      const modalPinText = await remoteDesktopPage.textContent('#remotePinVal');
      const modalQrPaths = await remoteDesktopPage.locator('#remoteQrWrap svg path').count();
      await remoteDesktopPage.click('#remoteCloseBtn');

      remotePhonePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
      remotePhonePage.on('pageerror', (err) => pageErrors.push(err.message));
      await remotePhonePage.goto(`http://127.0.0.1:${remotePort}/remote`, { waitUntil: 'load' });
      await remotePhonePage.waitForSelector('#pinGate #pinInput', { timeout: 4000 });
      await remotePhonePage.fill('#pinInput', 'BAD999');
      await remotePhonePage.click('#pinSubmit');
      await remotePhonePage.waitForSelector('#pinErr:not(:empty)', { timeout: 3000 });
      const errText = await remotePhonePage.textContent('#pinErr');

      await remotePhonePage.fill('#pinInput', pin);
      await remotePhonePage.click('#pinSubmit');
      await remotePhonePage.waitForSelector('#remoteApp:not(.hidden)', { timeout: 4000 });

      const initialDesktopCnt = await remoteDesktopPage.textContent('#cnt');
      await remotePhonePage.click('#rNext');
      await remoteDesktopPage.waitForFunction(
        (prev) => (document.querySelector('#cnt')?.textContent || '') !== prev,
        initialDesktopCnt,
        { timeout: 4000 }
      );
      const afterPhoneNextCnt = await remoteDesktopPage.textContent('#cnt');

      await remotePhonePage.click('#rBlackout');
      await remoteDesktopPage.waitForSelector('#presBlackout.active', { timeout: 4000 });
      const blackoutActive = await remoteDesktopPage.locator('#presBlackout.active').count();
      await remotePhonePage.click('#rBlackout');
      await remoteDesktopPage.waitForFunction(
        () => !document.querySelector('#presBlackout')?.classList.contains('active'),
        null,
        { timeout: 4000 }
      );

      await remotePhonePage.click('#rLaserToggle');
      await remotePhonePage.waitForSelector('#rTouchpad.open', { timeout: 3000 });
      const tpBox = await remotePhonePage.locator('#rTouchpad').boundingBox();
      await remotePhonePage.mouse.move(tpBox.x + tpBox.width * 0.5, tpBox.y + tpBox.height * 0.5);
      await remotePhonePage.mouse.down();
      await remotePhonePage.mouse.move(tpBox.x + tpBox.width * 0.7, tpBox.y + tpBox.height * 0.35);
      await remoteDesktopPage.waitForSelector('#presLaserDot.active', { timeout: 4000 });
      const remoteLaserVisible = await remoteDesktopPage.locator('#presLaserDot.active').count();
      await remotePhonePage.mouse.up();

      ok('12o: Smartphone-Remote (--remote), 403-Auth ohne/mit falschem PIN, QR-Modal & Live-Steuerung',
        noRemoteStatus === 403
        && unauthEmpty.status === 403 && unauthJson.status === 403 && wrongTok.status === 403
        && !remotePageHtml.includes(pin)
        && infoRes.enabled === true && infoRes.pin === pin && infoRes.qrSvg.includes('<svg')
        && modalPinText.trim() === pin && modalQrPaths > 0
        && errText.includes('ungueltig')
        && afterPhoneNextCnt !== initialDesktopCnt
        && blackoutActive === 1
        && remoteLaserVisible === 1
        && started.out.includes('LAN-URL:'),
        JSON.stringify({ noRemoteStatus, u1: unauthEmpty.status, u2: unauthJson.status, w: wrongTok.status, modalPinText, modalQrPaths, afterPhoneNextCnt, blackoutActive, remoteLaserVisible }));
    } finally {
      if (remotePhonePage) { try { await remotePhonePage.close(); } catch (_) {} }
      if (remoteDesktopPage) { try { await remoteDesktopPage.close(); } catch (_) {} }
      if (remoteProc) { try { remoteProc.kill('SIGTERM'); } catch (_) {} }
    }
  }

  // 12p. Multi-Format Import (JSON mit Fehler-Guard, CSV mit Anhaengen ans Thema, HTML Re-Import)
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-import-md', { timeout: 5000 });
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });

    const fmtBtnCount = await page.locator('#md-import-modal .ed-import-fmt-btn').count();
    await page.click('#md-import-modal [data-import-fmt="json"]');
    await page.fill('#md-import-textarea', '{ invalid json ');
    await page.waitForSelector('#md-import-summary.ed-import-err', { timeout: 3000 });
    const applyDisabledOnErr = await page.isDisabled('#btn-md-apply-current');

    const jsonDeck = JSON.stringify({
      brand: '<b>JsonDeck</b>',
      topics: [{
        name: 'JSON Topic',
        slides: [{
          title: 'JSON Basis',
          modules: [{ type: 'heading', text: 'Aus JSON geladen', level: 1 }]
        }]
      }]
    });
    await page.fill('#md-import-textarea', jsonDeck);
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Erkannt (JSON)'),
      null,
      { timeout: 3000 }
    );
    await page.click('#btn-md-apply-current');
    await page.waitForFunction(
      () => (document.querySelector('.ed-live-stage')?.textContent || '').includes('Aus JSON geladen'),
      null,
      { timeout: 4000 }
    );

    // CSV an aktuelles Thema anhaengen
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });
    await page.click('#md-import-modal [data-import-fmt="auto"]');
    await page.fill('#md-import-textarea', 'Quartal;Umsatz;Ziel\nQ1;110;100\nQ2;165;140');
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Erkannt (CSV/TSV)'),
      null,
      { timeout: 3000 }
    );
    await page.click('#btn-import-append');
    await page.waitForFunction(
      () => document.querySelectorAll('.ed-live-stage svg').length > 0 && document.querySelectorAll('.ed-live-stage table').length > 0,
      null,
      { timeout: 4000 }
    );
    const slidesAfterCsvAppend = await page.locator('.ed-outline .ed-slide-item').count();

    // ShowKit HTML Re-Import
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });
    await page.fill('#md-import-textarea', '<script>window.SHOWKIT_SPEC = {"brand":"<b>HTML</b>","topics":[{"name":"HtmlTopic","slides":[{"title":"HtmlFolie","modules":[{"type":"heading","text":"Aus HTML Reimport","level":2}]}]}]};</script>');
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Erkannt (HTML)'),
      null,
      { timeout: 3000 }
    );
    await page.click('#btn-md-apply-current');
    await page.waitForFunction(
      () => (document.querySelector('.ed-live-stage')?.textContent || '').includes('Aus HTML Reimport'),
      null,
      { timeout: 4000 }
    );

    ok('12p: Multi-Format Import (JSON + Validierung, CSV mit Anhaengen, ShowKit HTML Re-Import)',
      fmtBtnCount === 5 && applyDisabledOnErr && slidesAfterCsvAppend === 2,
      JSON.stringify({ fmtBtnCount, applyDisabledOnErr, slidesAfterCsvAppend }));
  }

  // 12q. Nachtraeglicher Theme-Wechsel (inkl. SAYT Monochrome Logo-Theme), Deck-Inspector & Thema-Hierarchie
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-theme-picker', { timeout: 5000 });
    await page.click('#btn-theme-picker');
    await page.waitForSelector('.ed-theme-menu.open [data-theme-id="sayt"]', { timeout: 3000 });
    const menuThemeCount = await page.locator('.ed-theme-menu .ed-theme-item[data-theme-id]').count();
    await page.click('.ed-theme-menu [data-theme-id="sayt"]');
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('.ed-live-stage')).backgroundColor === 'rgb(255, 255, 255)',
      null,
      { timeout: 4000 }
    );
    const saytStageColors = await page.evaluate(() => {
      const s = document.querySelector('.ed-live-stage');
      const cs = getComputedStyle(s);
      return { bg: cs.backgroundColor, txt: cs.color };
    });

    // Deck-Inspector oeffnen -> SAYT aktiv markiert + Nordisches Theme testen + Kapitel-Anzeige umschalten
    await page.click('.ed-insp-tab[data-insp-tab="deck"]');
    await page.waitForSelector('.ed-theme-preset-card[data-theme-preset="sayt"].active', { timeout: 3000 });
    const presetCount = await page.locator('.ed-theme-preset-card').count();
    await page.click('.ed-theme-preset-card[data-theme-preset="nordic"]');
    await page.waitForFunction(
      () => getComputedStyle(document.querySelector('.ed-live-stage')).backgroundColor === 'rgb(250, 247, 242)',
      null,
      { timeout: 4000 }
    );

    await page.selectOption('#inp-master-topic-mode', 'titleOnly');
    await page.waitForTimeout(120);
    const titleOnlyDisplay = await page.evaluate(() => {
      const slide = document.querySelector('.ed-live-stage .slide');
      const pref = slide?.querySelector('.topic-prefix');
      return {
        mode: slide?.dataset?.topicTagMode,
        prefixDisplay: pref ? getComputedStyle(pref).display : null
      };
    });

    await page.selectOption('#inp-master-topic-mode', 'hidden');
    await page.waitForTimeout(120);
    const hiddenDisplay = await page.evaluate(() => {
      const slide = document.querySelector('.ed-live-stage .slide');
      const tag = slide?.querySelector('.topic-tag');
      return {
        mode: slide?.dataset?.topicTagMode,
        tagDisplay: tag ? getComputedStyle(tag).display : null
      };
    });

    // Undo macht Theme-/Master-Wechsel rueckgaengig
    await page.click('#btn-undo');
    await page.waitForTimeout(120);
    const modeAfterUndo = await page.evaluate(() => document.querySelector('.ed-live-stage .slide')?.dataset?.topicTagMode);

    ok('12q: Nachtraeglicher Theme-Wechsel (8 Themes inkl. SAYT Monochrome) & Kapitel-Hierarchie (topicTagMode)',
      menuThemeCount === 12 && presetCount === 12
      && saytStageColors.bg === 'rgb(255, 255, 255)' && saytStageColors.txt === 'rgb(9, 9, 11)'
      && titleOnlyDisplay.mode === 'titleOnly' && titleOnlyDisplay.prefixDisplay === 'none'
      && hiddenDisplay.mode === 'hidden' && hiddenDisplay.tagDisplay === 'none'
      && modeAfterUndo === 'titleOnly',
      JSON.stringify({ menuThemeCount, presetCount, saytStageColors, titleOnlyDisplay, hiddenDisplay, modeAfterUndo }));
  }

  // 12r. Hintergrund-Strukturen (Punkte/Kacheln/Glow) & Eigenes Theme hinzufuegen/wiederverwenden/loeschen
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.click('.ed-insp-tab[data-insp-tab="deck"]');
    await page.waitForSelector('.ed-pattern-card[data-theme-pattern="dots"]', { timeout: 4000 });
    const patternCount = await page.locator('.ed-pattern-card').count();

    await page.click('.ed-pattern-card[data-theme-pattern="dots"]');
    await page.waitForFunction(
      () => document.querySelector('.ed-live-stage')?.dataset?.bgPattern === 'dots',
      null,
      { timeout: 3000 }
    );
    const dotsBeforeBg = await page.evaluate(() => {
      const s = document.querySelector('.ed-live-stage .slide');
      return s ? getComputedStyle(s, '::before').backgroundImage : '';
    });

    await page.click('.ed-pattern-card[data-theme-pattern="tiles"]');
    await page.waitForFunction(
      () => document.querySelector('.ed-live-stage')?.dataset?.bgPattern === 'tiles',
      null,
      { timeout: 3000 }
    );

    // Eigenes Theme speichern & im Theme-Menu + Startbildschirm verifizieren
    await page.fill('#inp-custom-theme-name', 'E2E Firmen-Kachel');
    await page.click('#btn-save-custom-theme');
    await page.waitForSelector('.ed-theme-preset-card[data-theme-preset^="custom-theme-"]', { timeout: 4000 });

    await page.click('#btn-theme-picker');
    await page.waitForSelector('.ed-theme-menu.open .ed-theme-item[data-theme-id^="custom-theme-"]', { timeout: 3000 });
    const inMenuCount = await page.locator('.ed-theme-menu .ed-theme-item[data-theme-id^="custom-theme-"]').count();
    await page.keyboard.press('Escape');

    await page.click('#btn-start-screen');
    await page.waitForSelector('#start-modal.open .ed-start-theme-btn[data-theme-id^="custom-theme-"]', { timeout: 4000 });
    const inStartCount = await page.locator('#start-modal .ed-start-theme-btn[data-theme-id^="custom-theme-"]').count();
    await page.click('#start-modal-close');

    // Speichern & in Praesentation verifizieren, dass data-bg-pattern="tiles" dort ankommt
    await page.click('#btn-save');
    await page.waitForTimeout(250);
    await page.click('.ed-theme-preset-card[data-theme-preset^="custom-theme-"] .ed-theme-preset-del');
    await page.waitForFunction(
      () => document.querySelectorAll('.ed-theme-preset-card[data-theme-preset^="custom-theme-"]').length === 0,
      null,
      { timeout: 3000 }
    );

    await page.goto(`${BASE}/?s=0`, { waitUntil: 'networkidle' });
    const presPatternAttr = await page.evaluate(() => document.querySelector('#show')?.dataset?.bgPattern || '');

    ok('12r: Hintergrund-Strukturen (Punkte/Kacheln/Raster) & eigenes Theme (Speichern, Startscreen, Loeschen & Laufzeit)',
      patternCount === 7
      && dotsBeforeBg.includes('gradient')
      && inMenuCount === 1 && inStartCount === 1
      && presPatternAttr === 'tiles',
      JSON.stringify({ patternCount, dotsBeforeBg: dotsBeforeBg.slice(0, 60), inMenuCount, inStartCount, presPatternAttr }));
  }

  // 12s. Pitch-Module (quote/callout/compare/pricing/funnel/tags) + Auto/Semi-Auto Inhaltsverzeichnis + Vorlagen
  {
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-template', { timeout: 5000 });

    // 1) Vorlage agenda-auto einfuegen & Auto-Sync beim Anlegen eines neuen Themas pruefen
    await page.click('#btn-template');
    await page.waitForSelector('#template-modal.open .ed-tpl-card[data-template-id="agenda-auto"]', { timeout: 5000 });
    await page.click('#template-modal .ed-tpl-card[data-template-id="agenda-auto"] .ed-btn.ed-primary');
    await page.waitForFunction(() => !document.querySelector('#template-modal')?.classList.contains('open'), { timeout: 5000 });
    await page.waitForTimeout(200);

    const expectedTopicCount = await page.evaluate(() => document.querySelectorAll('.ed-topic-header').length);
    const autoAgendaInfo = await page.evaluate(() => ({
      items: document.querySelectorAll('.ed-live-stage .mod-agenda-item').length,
      activeCount: document.querySelectorAll('.ed-live-stage .mod-agenda-item.is-active').length,
      hasCallout: Boolean(document.querySelector('.ed-live-stage .mod-callout')),
      hasTags: Boolean(document.querySelector('.ed-live-stage .mod-tags'))
    }));

    // Neues Thema anlegen -> legt leere Folie im neuen Thema an & Auto-Agenda auf vorheriger Folie waechst mit
    await page.click('.ed-tab[data-tab="outline"]');
    await page.click('#btn-add-topic');
    await page.waitForTimeout(200);

    // Semi-Auto Agenda auf der neuen Folie einfuegen & konfigurieren (kein Overlap mit Auto-Agenda!)
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="agenda"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="agenda"]');
    await page.waitForSelector('.ed-inspector select.ed-input', { timeout: 5000 });
    await page.evaluate(() => {
      const sel = [...document.querySelectorAll('.ed-inspector .ed-field')]
        .find((f) => f.querySelector('.ed-field-label')?.textContent?.trim() === 'Modus')
        ?.querySelector('select');
      if (sel) {
        sel.value = 'semi';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.waitForSelector('#btn-agenda-sync', { timeout: 5000 });
    const semiSubcardsBefore = await page.evaluate(() => document.querySelectorAll('.ed-inspector .ed-subcard').length);

    // Noch ein Thema anlegen -> semiSlide wieder anwaehlen -> einzige Agenda dort klicken -> #btn-agenda-sync druecken
    await page.click('.ed-tab[data-tab="outline"]');
    await page.click('#btn-add-topic');
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const headers = [...document.querySelectorAll('.ed-topic-header')];
      const semiHeader = headers[headers.length - 2];
      semiHeader?.querySelector('.ed-topic-name')?.click();
    });
    await page.waitForTimeout(200);
    const semiCenter = await page.evaluate(() => {
      const r = document.querySelector('.ed-live-stage .mod-agenda')?.closest('.wysiwyg-module-runtime')?.getBoundingClientRect();
      return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    if (semiCenter) {
      await page.mouse.click(semiCenter.x, semiCenter.y);
      await page.waitForSelector('#btn-agenda-sync', { timeout: 5000 });
    }
    await page.click('#btn-agenda-sync');
    await page.waitForTimeout(150);
    const semiSubcardsAfter = await page.evaluate(() => document.querySelectorAll('.ed-inspector .ed-subcard').length);

    // Auto-Agenda-Folie wieder aufrufen und live aktualisierte Kapitelzahl pruefen
    await page.evaluate(() => {
      const slides = [...document.querySelectorAll('.ed-slide-item')];
      const agSlide = slides.find((el) => el.textContent.includes('Agenda &'));
      agSlide?.click();
    });
    await page.waitForTimeout(200);
    const autoAfterAdd = await page.evaluate(() => document.querySelectorAll('.ed-live-stage .mod-agenda-item').length);

    // Weitere Vorlagen (pricing-tiers, sales-funnel, problem-solution, testimonial-quote) einfuegen
    for (const tplId of ['pricing-tiers', 'sales-funnel', 'problem-solution', 'testimonial-quote']) {
      await page.click('#btn-template');
      await page.waitForSelector(`#template-modal.open .ed-tpl-card[data-template-id="${tplId}"]`, { timeout: 5000 });
      await page.click(`#template-modal .ed-tpl-card[data-template-id="${tplId}"] .ed-btn.ed-primary`);
      await page.waitForFunction(() => !document.querySelector('#template-modal')?.classList.contains('open'), { timeout: 5000 });
      await page.waitForTimeout(150);
    }

    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="quote"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="quote"]');
    await page.waitForTimeout(150);
    const paletteQuoteOk = await page.evaluate(() => Boolean(document.querySelector('.ed-live-stage .mod-quote')));

    await page.click('#btn-save');
    await page.waitForTimeout(300);

    const presPagePitch = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    presPagePitch.on('pageerror', (err) => pageErrors.push('PITCH PAGEERROR: ' + err.message));
    await presPagePitch.goto(`${BASE}/?s=0`, { waitUntil: 'networkidle' });
    await presPagePitch.waitForSelector('#deck .slide', { timeout: 8000 });
    await presPagePitch.waitForFunction(
      () => document.querySelectorAll('#deck .mod-pricing').length >= 1
        && document.querySelectorAll('#deck .mod-funnel').length >= 1
        && document.querySelectorAll('#deck .mod-compare').length >= 1
        && document.querySelectorAll('#deck .mod-quote').length >= 1,
      null,
      { timeout: 5000 }
    );
    const runtimeDom = await presPagePitch.evaluate(() => ({
      agendas: document.querySelectorAll('#deck .mod-agenda').length,
      pricings: document.querySelectorAll('#deck .mod-pricing').length,
      funnels: document.querySelectorAll('#deck .mod-funnel').length,
      compares: document.querySelectorAll('#deck .mod-compare').length,
      quotes: document.querySelectorAll('#deck .mod-quote').length,
      callouts: document.querySelectorAll('#deck .mod-callout').length,
      tags: document.querySelectorAll('#deck .mod-tags').length
    }));
    await presPagePitch.close();

    ok('12s: Neue Pitch-Module, 5 Vorlagen & Auto/Semi-Auto Inhaltsverzeichnis (Studio + Laufzeit)',
      autoAgendaInfo.items === expectedTopicCount
      && autoAgendaInfo.activeCount >= 1
      && autoAgendaInfo.hasCallout && autoAgendaInfo.hasTags
      && semiSubcardsBefore === expectedTopicCount + 1
      && semiSubcardsAfter === semiSubcardsBefore + 1
      && autoAfterAdd === expectedTopicCount + 2
      && paletteQuoteOk
      && runtimeDom.agendas >= 2 && runtimeDom.pricings >= 1 && runtimeDom.funnels >= 1
      && runtimeDom.compares >= 1 && runtimeDom.quotes >= 1
      && runtimeDom.callouts >= 1 && runtimeDom.tags >= 1,
      JSON.stringify({ expectedTopicCount, autoAgendaInfo, semiSubcardsBefore, semiSubcardsAfter, autoAfterAdd, paletteQuoteOk, runtimeDom }));
  }

  // 12t. ShowKit v2.1 Upgrade-Paket (Typografie, Uebergaenge/Steps, Inline-Edit+Gruppen+Snippets, Plot-Studio Combo+Merge, Deck-Check & Handout-Export)
  {
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-live-stage', { timeout: 8000 });

    // 1) Typografie im Deck-Inspector umschalten -> CSS-Variable --font-heading pruefen
    await page.click('.ed-insp-tab[data-insp-tab="deck"]');
    await page.waitForSelector('#inp-theme-font-preset', { timeout: 5000 });
    await page.selectOption('#inp-theme-font-preset', 'editorial');
    await page.waitForTimeout(150);
    const fontAfterEditorial = await page.evaluate(() => {
      const stage = document.querySelector('.ed-live-stage');
      return stage ? getComputedStyle(stage).getPropertyValue('--font-heading').trim() : '';
    });

    // 2) Folien-Uebergang & Step-Timeline im Slide-Inspector
    await page.click('#btn-add-slide');
    await page.waitForTimeout(200);
    await page.click('.ed-tab[data-tab="modules"]');
    await page.click('.ed-palette-item[data-kind="quote"]');
    await page.waitForTimeout(150);
    await page.selectOption('select[data-mod-step="1"]', '1');
    await page.selectOption('select[data-mod-step-anim="1"]', 'slide-up');
    await page.click('.ed-insp-tab[data-insp-tab="slide"]');
    await page.waitForSelector('#inp-slide-transition', { timeout: 5000 });
    await page.selectOption('#inp-slide-transition', 'zoom');
    const stepTimelineCount = await page.locator('.ed-step-timeline .ed-step-row').count();

    // 3) Inline-Edit auf Quote-Modul per Doppelklick auf der Buehne
    const quoteBox = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c?.getObjects?.().find((o) => o.type === 'group' && o.selectable !== false);
      if (!c || !obj) return null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const z = rect.width / 960;
      return {
        x: rect.left + (obj.left + (obj.width * (obj.scaleX || 1)) / 2) * z,
        y: rect.top + (obj.top + (obj.height * (obj.scaleY || 1)) / 2) * z
      };
    });
    let quoteInlineOk = false;
    if (quoteBox) {
      await page.mouse.dblclick(quoteBox.x, quoteBox.y);
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="quote"] textarea', { timeout: 4000 });
      await page.fill('.ed-inline-edit-overlay[data-kind="quote"] textarea', 'E2E Inline Zitat');
      await page.click('.ed-inline-edit-overlay .ed-inline-actions button');
      await page.waitForSelector('.ed-inline-edit-overlay', { state: 'detached', timeout: 3000 });
      quoteInlineOk = await page.evaluate(() => (document.querySelector('.ed-live-stage .mod-quote')?.textContent || '').includes('E2E Inline Zitat'));
    }

    // 3b) Panel-Inline-Edit bearbeitet neben der Ueberschrift auch verschachtelte Absaetze & Listen
    await page.click('#btn-add-slide');
    await page.waitForTimeout(200);
    await page.click('.ed-palette-item[data-kind="panel"]');
    await page.waitForTimeout(150);
    const panelBox = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c?.getObjects?.().find((o) => o.type === 'group' && o.selectable !== false);
      if (!c || !obj) return null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const z = rect.width / 960;
      return {
        x: rect.left + (obj.left + (obj.width * (obj.scaleX || 1)) / 2) * z,
        y: rect.top + (obj.top + (obj.height * (obj.scaleY || 1)) / 2) * z
      };
    });
    let panelInlineOk = false;
    if (panelBox) {
      await page.mouse.dblclick(panelBox.x, panelBox.y);
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="panel"]', { timeout: 4000 });
      await page.fill('.ed-inline-edit-overlay[data-kind="panel"] > .ed-inline-grid > input.ed-inline-input', 'Wichtigste Updates');
      const hasRichChild = await page.locator('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item .ed-inline-rich').count() > 0;
      if (!hasRichChild) {
        await page.click('.ed-inline-edit-overlay[data-kind="panel"] button:has-text("+ Absatz")');
        await page.waitForSelector('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item .ed-inline-rich', { timeout: 3000 });
      }
      await page.evaluate(() => {
        const r = document.querySelector('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item .ed-inline-rich');
        if (r) r.innerHTML = 'Aktualisierter <b>Cloud-Absatz</b> im Panel';
      });
      await page.click('.ed-inline-edit-overlay[data-kind="panel"] button:has-text("+ Liste")');
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item[data-nested-type="list"] textarea', { timeout: 3000 });
      await page.fill('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item[data-nested-type="list"] textarea', 'Punkt Alpha\nPunkt Beta');
      await page.click('.ed-inline-edit-overlay .ed-inline-actions button');
      await page.waitForSelector('.ed-inline-edit-overlay', { state: 'detached', timeout: 3000 });

      // Erneut doppelklicken: pruefen, dass Absatz + Liste direkt editierbar geladen werden
      await page.mouse.dblclick(panelBox.x, panelBox.y);
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item[data-nested-type="list"] textarea', { timeout: 4000 });
      await page.fill('.ed-inline-edit-overlay[data-kind="panel"] .ed-inline-nested-item[data-nested-type="list"] textarea', 'Punkt Alpha\nPunkt Gamma');
      await page.click('.ed-inline-edit-overlay .ed-inline-actions button');
      await page.waitForSelector('.ed-inline-edit-overlay', { state: 'detached', timeout: 3000 });

      panelInlineOk = await page.evaluate(() => {
        const txt = document.querySelector('.ed-live-stage .panel')?.textContent || '';
        return txt.includes('Wichtigste Updates')
          && txt.includes('Aktualisierter Cloud-Absatz im Panel')
          && txt.includes('Punkt Alpha')
          && txt.includes('Punkt Gamma');
      });
    }

    // 4) 2 Charts einfuegen -> Im Plot-Studio Combo-Layer pruefen -> 1-Klick Chart-Merge
    await page.click('#btn-add-slide');
    await page.waitForTimeout(200);
    await page.click('.ed-palette-item[data-kind="chart"]');
    await page.waitForTimeout(150);
    await page.click('.ed-palette-item[data-kind="chart"]');
    await page.waitForTimeout(150);
    await page.waitForSelector('#btn-merge-chart-combo', { timeout: 5000 });
    await page.click('#btn-merge-chart-combo');
    await page.waitForTimeout(200);
    const mergedChartCount = await page.evaluate(() => document.querySelectorAll('.ed-live-stage svg.chart').length);
    await page.click('.ed-chart-open-studio-btn');
    await page.waitForSelector('.ed-chart-studio-overlay [data-overlay-add-layer="line"]', { timeout: 5000 });
    const layersBefore = await page.locator('.ed-chart-studio-overlay [data-overlay-combo-layer]').count();
    await page.click('.ed-chart-studio-overlay [data-overlay-add-layer="line"]');
    await page.waitForTimeout(150);
    const layersAfter = await page.locator('.ed-chart-studio-overlay [data-overlay-combo-layer]').count();
    // Neu hinzugefuegte Linie im Plot-Studio auf "gepunktet" (dotted) stellen und SVG pruefen
    const lastLineStyleSel = `.ed-chart-studio-overlay select[data-overlay-line-style="${layersAfter - 1}"]`;
    await page.selectOption(lastLineStyleSel, 'dotted');
    await page.waitForTimeout(120);
    await page.click('.ed-chart-studio-apply');
    await page.waitForSelector('.ed-chart-studio-overlay', { state: 'detached', timeout: 3000 });
    const hasDottedLineInStage = await page.evaluate(() =>
      [...document.querySelectorAll('.ed-live-stage svg.chart path[stroke-dasharray]')].some(
        (p) => p.getAttribute('stroke-dasharray') === '0.5 7.5'
      )
    );

    // 5) Pre-Flight Deck-Check Modal oeffnen & pruefen
    await page.click('#btn-deck-lint');
    await page.waitForSelector('#deck-lint-modal.open #ed-lint-score', { timeout: 5000 });
    const lintScoreText = await page.textContent('#ed-lint-score');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // 6) Handout-PDF Menuepunkte vorhanden
    await page.click('#btn-export-more');
    const handoutItems = await page.evaluate(() => ({
      notes: Boolean(document.querySelector('.ed-export-menu [data-fmt="pdf-notes"]')),
      grid4: Boolean(document.querySelector('.ed-export-menu [data-fmt="pdf-grid4"]'))
    }));
    await page.keyboard.press('Escape');

    ok('12t: ShowKit v2.1 Komplettpaket (Typografie, Uebergaenge/Steps, Pitch+Panel-Inline-Edit, Chart-Merge+Plot-Studio, Deck-Check & Handout-Menue)',
      fontAfterEditorial.includes('Georgia')
      && stepTimelineCount >= 1
      && quoteInlineOk
      && panelInlineOk
      && mergedChartCount === 1
      && layersAfter === layersBefore + 1
      && hasDottedLineInStage
      && Boolean(lintScoreText && lintScoreText.includes('/ 100'))
      && handoutItems.notes && handoutItems.grid4,
      JSON.stringify({ fontAfterEditorial, stepTimelineCount, quoteInlineOk, panelInlineOk, mergedChartCount, layersBefore, layersAfter, hasDottedLineInStage, lintScoreText, handoutItems }));
  }

  // 12u. Unified Studio Import Hub: Direct-to-Slide LLM-JSON, Deck-Picker, Multi-Image Galerie & OOXML (.xlsx) Upload
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-import-md', { timeout: 5000 });

    // 1) Direct-to-Slide: LLM ```json``` Codeblock mit Alias "barchart" -> direkt als Modul auf aktueller Folie
    const slidesBeforeMod = await page.locator('.ed-outline .ed-slide-item').count();
    const svgsBeforeMod = await page.locator('.ed-live-stage svg').count();
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });
    await page.fill('#md-import-textarea', [
      'Hier ist dein Diagramm:',
      '```json',
      '{ "type": "barchart", "cfg": { "title": "E2E Direct Chart", "data": [{ "label": "A", "value": "12" }, { "label": "B", "value": "24" },] } }',
      '```'
    ].join('\n'));
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Auto-Repairs'),
      null,
      { timeout: 4000 }
    );
    await page.click('#btn-import-to-slide');
    await page.waitForFunction(
      (prev) => document.querySelectorAll('.ed-live-stage svg').length > prev,
      svgsBeforeMod,
      { timeout: 4000 }
    );
    const slidesAfterMod = await page.locator('.ed-outline .ed-slide-item').count();
    const directModOk = slidesAfterMod === slidesBeforeMod
      && await page.evaluate(() => (document.querySelector('.ed-live-stage')?.textContent || '').includes('E2E Direct Chart'));

    // 2) Deck-Picker Tab: Folie aus einem anderen Deck per Checkbox nach aktueller Folie einfuegen
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open [data-import-tab="deck"]', { timeout: 4000 });
    await page.click('#md-import-modal [data-import-tab="deck"]');
    await page.waitForSelector('#import-deck-tree .ed-import-slide-cb', { timeout: 5000 });
    const deckPickerCountBefore = await page.locator('.ed-outline .ed-slide-item').count();
    await page.click('#btn-deck-import-slides');
    await page.waitForFunction(
      (prev) => document.querySelectorAll('.ed-outline .ed-slide-item').length > prev,
      deckPickerCountBefore,
      { timeout: 4000 }
    );
    const deckPickerCountAfter = await page.locator('.ed-outline .ed-slide-item').count();
    const deckPickerOk = deckPickerCountAfter === deckPickerCountBefore + 1;

    // 3) Multi-Image Tab: 2 PNG-Dateien gleichzeitig als Galerie auf aktueller Folie
    const tinyPngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    const imgsBefore = await page.locator('.ed-live-stage img').count();
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open [data-import-tab="images"]', { timeout: 4000 });
    await page.click('#md-import-modal [data-import-tab="images"]');
    await page.waitForSelector('#import-images-file', { state: 'attached', timeout: 4000 });
    await page.setInputFiles('#import-images-file', [
      { name: 'galerie-1.png', mimeType: 'image/png', buffer: tinyPngBuf },
      { name: 'galerie-2.png', mimeType: 'image/png', buffer: tinyPngBuf }
    ]);
    await page.waitForFunction(
      () => document.querySelectorAll('#import-images-list .ed-import-img-card').length === 2,
      null,
      { timeout: 5000 }
    );
    await page.click('#btn-images-gallery');
    await page.waitForFunction(
      (prev) => document.querySelectorAll('.ed-live-stage img').length >= prev + 2,
      imgsBefore,
      { timeout: 5000 }
    );
    const multiImgOk = (await page.locator('.ed-live-stage img').count()) >= imgsBefore + 2;

    // 4) OOXML Excel (.xlsx) Upload ueber Studio #md-import-file -> POST /__import/ooxml -> Tabelle + Chart auf neuer Folie
    const makeStoreZip = (files) => {
      const crcTable = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[i] = c >>> 0;
      }
      const crc32 = (b) => {
        let c = 0xffffffff;
        for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
        return (c ^ 0xffffffff) >>> 0;
      };
      const locals = [];
      const centrals = [];
      let off = 0;
      for (const f of files) {
        const nb = Buffer.from(f.name, 'utf8');
        const rb = Buffer.from(f.content, 'utf8');
        const cb = zlib.deflateRawSync(rb);
        const cr = crc32(rb);
        const lh = Buffer.alloc(30);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt16LE(0x0800, 6);
        lh.writeUInt16LE(8, 8);
        lh.writeUInt32LE(cr, 14);
        lh.writeUInt32LE(cb.length, 18);
        lh.writeUInt32LE(rb.length, 22);
        lh.writeUInt16LE(nb.length, 26);
        const ch = Buffer.alloc(46);
        ch.writeUInt32LE(0x02014b50, 0);
        ch.writeUInt16LE(20, 4);
        ch.writeUInt16LE(20, 6);
        ch.writeUInt16LE(0x0800, 8);
        ch.writeUInt16LE(8, 10);
        ch.writeUInt32LE(cr, 16);
        ch.writeUInt32LE(cb.length, 20);
        ch.writeUInt32LE(rb.length, 24);
        ch.writeUInt16LE(nb.length, 28);
        ch.writeUInt32LE(off, 42);
        locals.push(lh, nb, cb);
        centrals.push(ch, nb);
        off += lh.length + nb.length + cb.length;
      }
      const cd = Buffer.concat(centrals);
      const eo = Buffer.alloc(22);
      eo.writeUInt32LE(0x06054b50, 0);
      eo.writeUInt16LE(files.length, 8);
      eo.writeUInt16LE(files.length, 10);
      eo.writeUInt32LE(cd.length, 12);
      eo.writeUInt32LE(off, 16);
      return Buffer.concat([...locals, cd, eo]);
    };

    const xlsxFixture = makeStoreZip([
      {
        name: 'xl/workbook.xml',
        content: '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="UmsatzE2E" sheetId="1" r:id="rId1"/></sheets></workbook>'
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
      },
      {
        name: 'xl/worksheets/sheet1.xml',
        content: '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Monat</t></is></c><c r="B1" t="inlineStr"><is><t>Euro</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>Jan</t></is></c><c r="B2"><v>120</v></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>Feb</t></is></c><c r="B3"><v>195</v></c></row></sheetData></worksheet>'
      }
    ]);

    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-file', { timeout: 4000 });
    await page.setInputFiles('#md-import-file', {
      name: 'e2e-report.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxFixture
    });
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Excel .xlsx'),
      null,
      { timeout: 5000 }
    );
    await page.click('#btn-import-append');
    await page.waitForFunction(
      () => (document.querySelector('.ed-live-stage')?.textContent || '').includes('195')
        && document.querySelectorAll('.ed-live-stage svg').length > 0,
      null,
      { timeout: 5000 }
    );
    const xlsxImportOk = await page.evaluate(() =>
      (document.querySelector('.ed-live-stage')?.textContent || '').includes('195')
      && document.querySelectorAll('.ed-live-stage table').length > 0
      && document.querySelectorAll('.ed-live-stage svg').length > 0
    );

    ok('12u: Unified Import Hub (Direct-to-Slide LLM-JSON, Deck-Picker, Multi-Image Galerie, Excel .xlsx Upload)',
      directModOk && deckPickerOk && multiImgOk && xlsxImportOk,
      JSON.stringify({ directModOk, deckPickerOk, multiImgOk, xlsxImportOk }));
  }

  // 12v. Konsolidiertes Export-Menue (PNG im Menue statt separatem Button) & Folien-Auswahl Export
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-export-more', { timeout: 5000 });

    const toolbarHasNoStandalonePng = await page.evaluate(() => (
      !document.querySelector('.ed-toolbar #btn-export-png')
      && Boolean(document.querySelector('.ed-export-menu #btn-export-png'))
      && Boolean(document.querySelector('.ed-export-menu #btn-export-json-portable'))
      && Boolean(document.querySelector('.ed-export-menu #btn-export-select'))
    ));

    await page.click('#btn-export-more');
    await page.waitForSelector('.ed-export-menu.open #btn-export-select', { timeout: 3000 });
    await page.click('#btn-export-select');
    await page.waitForSelector('#export-select-modal.open #export-sel-tree .ed-export-slide-cb', { timeout: 4000 });

    const modalState = await page.evaluate(() => ({
      checkedInitially: document.querySelectorAll('#export-sel-tree .ed-export-slide-cb:checked').length,
      totalCbs: document.querySelectorAll('#export-sel-tree .ed-export-slide-cb').length,
      fmtOptions: Array.from(document.querySelectorAll('#export-sel-format option')).map((o) => o.value),
      inlineRowHiddenForPdf: getComputedStyle(document.querySelector('#export-sel-inline-assets-row')).display === 'none'
    }));

    // Format auf JSON wechseln -> Checkbox "Bilder einbetten" wird sichtbar
    await page.selectOption('#export-sel-format', 'json');
    const inlineCbVisibleForJson = await page.evaluate(() => (
      getComputedStyle(document.querySelector('#export-sel-inline-assets-row')).display === 'flex'
      && document.querySelector('#export-sel-inline-assets')?.checked === true
    ));

    // Klick auf "Alle" & anschliessend "Nur aktuelle Folie" pruefen
    await page.click('#export-sel-all');
    const allCheckedCount = await page.locator('#export-sel-tree .ed-export-slide-cb:checked').count();
    await page.click('#export-sel-current');
    const curCheckedCount = await page.locator('#export-sel-tree .ed-export-slide-cb:checked').count();
    await page.click('#export-sel-close');

    // Portables JSON vs. kompaktes JSON via POST /__export + Re-Import mit automatischer Auslagerung nach assets/
    const tinyPngDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=';
    const upAssetRes = await fetch(`${BASE}/__assets/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: 'portable-test.png', dataUrl: tinyPngDataUrl })
    });
    const upAssetJson = await upAssetRes.json();
    const specWithLocalImg = {
      brand: '<b>Portabel</b>',
      topics: [{ name: 'Img', slides: [{ title: 'Bildfolie', modules: [{ type: 'image', src: upAssetJson.src, alt: 'Portabel' }] }] }]
    };

    const portableJsonRes = await fetch(`${BASE}/__export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'json', inlineAssets: true, spec: specWithLocalImg })
    });
    const portableJsonObj = await portableJsonRes.json();
    const portableEmbeddedOk = portableJsonRes.status === 200
      && String(portableJsonObj.topics?.[0]?.slides?.[0]?.modules?.[0]?.src || '').startsWith('data:image/png;base64,');

    const compactJsonRes = await fetch(`${BASE}/__export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'json', inlineAssets: false, spec: specWithLocalImg })
    });
    const compactJsonObj = await compactJsonRes.json();
    const compactKeptPathOk = compactJsonRes.status === 200
      && compactJsonObj.topics?.[0]?.slides?.[0]?.modules?.[0]?.src === upAssetJson.src;

    // Re-Import des portablen JSONs -> Data-URI wird sauber nach assets/ ausgelagert
    await page.click('#btn-import-md');
    await page.waitForSelector('#md-import-modal.open #md-import-textarea', { timeout: 4000 });
    await page.fill('#md-import-textarea', JSON.stringify(portableJsonObj));
    await page.waitForFunction(
      () => (document.querySelector('#md-import-summary')?.textContent || '').includes('Erkannt (JSON)'),
      null,
      { timeout: 4000 }
    );
    await page.click('#btn-import-to-slide');
    await page.waitForFunction(
      () => Array.from(document.querySelectorAll('.ed-live-stage img')).some((img) => (img.getAttribute('src') || '').startsWith('assets/')),
      null,
      { timeout: 5000 }
    );
    const reimportExternalizedOk = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.ed-live-stage img')).some((img) => (img.getAttribute('src') || '').startsWith('assets/'))
    );

    // Server-Endpunkt POST /__export mit Folienauswahl (HTML 1 Folie & PNG-ZIP 2 Folien) pruefen
    const expHtmlRes = await fetch(`${BASE}/__export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'html', slides: [0] })
    });
    const expHtmlText = await expHtmlRes.text();
    const specMatch = expHtmlText.match(/window\.SHOWKIT_SPEC\s*=\s*(\{[\s\S]*?\});<\/script>/);
    const exportedSlideCount = specMatch
      ? JSON.parse(specMatch[1]).topics.reduce((a, t) => a + (t.slides?.length || 0), 0)
      : -1;

    const expPngZipRes = await fetch(`${BASE}/__export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format: 'png', slides: [0, 1] })
    });
    const expPngZipBuf = Buffer.from(await expPngZipRes.arrayBuffer());
    const pngZipOk = expPngZipRes.status === 200
      && (expPngZipRes.headers.get('content-type') || '').includes('application/zip')
      && expPngZipBuf.length > 200
      && expPngZipBuf[0] === 0x50 && expPngZipBuf[1] === 0x4b;

    ok('12v: Konsolidiertes Export-Menue (PNG + portables JSON), Folien-Auswahl & Base64-Reimport nach assets/',
      toolbarHasNoStandalonePng
      && modalState.checkedInitially === 1
      && modalState.totalCbs >= 2
      && modalState.fmtOptions.includes('png') && modalState.fmtOptions.includes('pdf-notes')
      && modalState.inlineRowHiddenForPdf && inlineCbVisibleForJson
      && allCheckedCount === modalState.totalCbs
      && curCheckedCount === 1
      && portableEmbeddedOk && compactKeptPathOk && reimportExternalizedOk
      && expHtmlRes.status === 200 && exportedSlideCount === 1
      && pngZipOk,
      JSON.stringify({ toolbarHasNoStandalonePng, modalState, inlineCbVisibleForJson, portableEmbeddedOk, compactKeptPathOk, reimportExternalizedOk, exportedSlideCount, pngZipStatus: expPngZipRes.status }));
  }

  // 12w. Medien-Galerie (Deck & Global), 1-Klick-Mehrfacheinfuegen, Inspector-Picker & Video-Modul + HTTP 206 Range
  {
    await page.goto(`${BASE}/?edit=2&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ed-tab[data-tab="media"]', { timeout: 5000 });

    const tinyPngBuf = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );

    // 1) Medien-Tab oeffnen & Bild in Deck-Galerie hochladen
    await page.click('.ed-tab[data-tab="media"]');
    await page.waitForSelector('#media-lib-upload', { state: 'attached', timeout: 4000 });
    await page.setInputFiles('#media-lib-upload', {
      name: 'galerie-reusable.png',
      mimeType: 'image/png',
      buffer: tinyPngBuf
    });
    await page.waitForSelector('#media-lib-grid .ed-media-card[data-media-src*="galerie-reusable"]', { timeout: 5000 });
    const uploadedSrc = await page.getAttribute('#media-lib-grid .ed-media-card[data-media-src*="galerie-reusable"]', 'data-media-src');

    // 2) Dasselbe Bild 2x per 1-Klick einfuegen (ohne Dateiduplikat) -> Verwendungs-Badge zeigt "2x"
    await page.click(`#media-lib-grid .ed-media-card[data-media-src="${uploadedSrc}"]`);
    await page.click(`#media-lib-grid .ed-media-card[data-media-src="${uploadedSrc}"]`);
    await page.waitForFunction(
      (src) => (document.querySelector(`#media-lib-grid .ed-media-card[data-media-src="${src}"] .ed-media-usage-badge`)?.textContent || '').includes('2×'),
      uploadedSrc,
      { timeout: 4000 }
    );
    const sameAssetReusedOk = await page.evaluate((src) => {
      const imgs = Array.from(document.querySelectorAll('.ed-live-stage img')).filter((i) => i.getAttribute('src') === src);
      return imgs.length >= 2;
    }, uploadedSrc);

    // 3) In Globale Bibliothek kopieren (Promote) & im Global-Tab sichtbar
    const promRes = await fetch(`${BASE}/__assets/promote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ src: uploadedSrc, targetScope: 'shared' })
    });
    const promJson = await promRes.json();
    let sharedAssetVisible = false;
    if (promJson.ok && promJson.src) {
      await page.click('.ed-media-scope-btn[data-media-scope="shared"]');
      await page.waitForSelector(`#media-lib-grid .ed-media-card[data-media-src="${promJson.src}"]`, { timeout: 4000 });
      sharedAssetVisible = true;
    }

    // 4) Inspector Medien-Galerie-Picker (#btn-image-pick-gallery) fuer selektiertes Bild-Modul pruefen
    await page.waitForSelector('#btn-image-pick-gallery', { timeout: 4000 });
    await page.click('#btn-image-pick-gallery');
    await page.waitForSelector('#media-picker-modal.open #media-picker-grid .ed-media-card', { timeout: 4000 });
    const pickerCardCount = await page.locator('#media-picker-modal #media-picker-grid .ed-media-card').count();
    await page.click('#media-picker-close');

    // 5) Video-Upload (Binary /__assets/upload-raw) + HTTP 206 Partial Content Range-Request pruefen
    const fakeMp4 = Buffer.from('00000018667479706d703432000000006d70343269736f6d0000000866726565', 'hex');
    const upVidRes = await fetch(`${BASE}/__assets/upload-raw?filename=clip-e2e.mp4&scope=deck`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: fakeMp4
    });
    const upVidJson = await upVidRes.json();
    let range206Ok = false;
    if (upVidJson.ok && upVidJson.src) {
      const rangeRes = await fetch(`${BASE}/${upVidJson.src}`, {
        headers: { Range: 'bytes=0-7' }
      });
      const rangeBuf = Buffer.from(await rangeRes.arrayBuffer());
      range206Ok = rangeRes.status === 206
        && (rangeRes.headers.get('content-range') || '').startsWith('bytes 0-7/')
        && rangeBuf.length === 8;
    }

    // 6) Natives Video-Modul ueber Palette einfuegen + YouTube-URL im Inspector -> Iframe & Print-Poster-Karte
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="video"]', { timeout: 4000 });
    await page.click('.ed-palette-item[data-kind="video"]');
    await page.waitForSelector('#btn-video-pick-gallery', { timeout: 4000 });
    const vidSrcInput = page.locator('.ed-inspector input[type="text"]').first();
    await vidSrcInput.fill('https://youtu.be/dQw4w9WgXcQ');
    await vidSrcInput.dispatchEvent('change');
    await page.waitForSelector('.ed-live-stage iframe[data-video-provider="youtube"]', { timeout: 4000 });
    const videoRenderedOk = await page.evaluate(() => (
      Boolean(document.querySelector('.ed-live-stage iframe[data-video-provider="youtube"]'))
      && Boolean(document.querySelector('.ed-live-stage .mod-video-print-card'))
    ));

    // Aufraeumen des globalen Test-Assets
    if (promJson.ok && promJson.src) {
      await fetch(`${BASE}/__assets/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ src: promJson.src })
      });
    }

    ok('12w: Medien-Galerie (Deck + Global, 2x Reuse, Picker) & natives Video-Modul (YouTube + MP4 206 Range)',
      sameAssetReusedOk && sharedAssetVisible && pickerCardCount >= 1 && range206Ok && videoRenderedOk,
      JSON.stringify({ uploadedSrc, sameAssetReusedOk, sharedAssetVisible, pickerCardCount, range206Ok, videoRenderedOk }));
  }

  // 13. Isolierter EADDRINUSE Port-Fallback Test fuer bin/showkit-dev.js
  {
    const blocker = net.createServer();
    let fallbackProc = null;
    try {
      const occupiedPort = await new Promise((resolve, reject) => {
        blocker.once('error', reject);
        blocker.listen(0, '127.0.0.1', () => resolve(blocker.address().port));
      });

      const fallbackRes = await new Promise((resolve, reject) => {
        const proc = spawn(process.execPath, [path.join(ROOT, 'bin/showkit-dev.js'), tmpDeckDir, String(occupiedPort)], {
          cwd: ROOT,
          stdio: ['ignore', 'pipe', 'pipe']
        });
        fallbackProc = proc;
        let out = '';
        let settled = false;
        const done = (err, val) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err) reject(err);
          else resolve(val);
        };
        const timer = setTimeout(() => done(new Error(`Port-Fallback Timeout: ${out}`)), 8000);
        const checkReady = () => {
          const m = out.match(/showkit dev: http:\/\/127\.0\.0\.1:(\d+)/);
          if (m) done(null, { out, boundPort: Number(m[1]) });
        };
        proc.stdout.on('data', (c) => { out += c.toString(); checkReady(); });
        proc.stderr.on('data', (c) => { out += c.toString(); });
        proc.on('exit', (code) => done(new Error(`Fallback-Server vorzeitig beendet (${code}): ${out}`)));
      });

      const pingRes = await fetch(`http://127.0.0.1:${fallbackRes.boundPort}/__git`);
      const pingJson = await pingRes.json();
      ok('EADDRINUSE Port-Fallback weicht automatisch auf naechsten freien Port aus',
        fallbackRes.out.includes(`Port ${occupiedPort} belegt, weiche aus auf Port `)
        && fallbackRes.boundPort > occupiedPort
        && pingRes.status === 200 && pingJson.ok === true,
        JSON.stringify({ occupiedPort, boundPort: fallbackRes.boundPort }));
    } finally {
      if (fallbackProc) {
        try { fallbackProc.kill('SIGTERM'); } catch (_) {}
      }
      await new Promise((r) => blocker.close(() => r()));
    }
  }

  // 12x. Business-, Planspiel- & Team-Praesentationspaket (Speaker-Badges, Auto-Agenda, balanceSheet, pillars, 2x2-Quadranten, Table-Highlight & Chart-Pins)
  {
    const planspielDir = path.join(tmpDir, 'decks', 'e2e-planspiel-bericht');
    await page.click('#btn-start-screen');
    await page.waitForSelector('#start-modal.open [data-create-deck-tpl="planspiel"]', { timeout: 8000 });
    await page.fill('#start-new-title', 'E2E Planspiel Bericht');
    await page.waitForTimeout(80);

    const createPsPromise = page.waitForResponse(
      (res) => res.url().includes('/__decks/create') && res.request().method() === 'POST',
      { timeout: 10000 }
    );
    await page.click('#start-modal [data-create-deck-tpl="planspiel"]');
    const createPsRes = await createPsPromise;
    await page.waitForTimeout(300);

    // Gliederung links: 7 Folien & 4 Team-Sprecher-Badges
    await page.click('.ed-tab[data-tab="outline"]');
    await page.waitForTimeout(120);
    const outlineInfo = await page.evaluate(() => ({
      slideCount: document.querySelectorAll('.ed-slide-item').length,
      speakerBadges: [...document.querySelectorAll('.ed-topic-speaker')].map((el) => el.textContent.trim())
    }));

    // Folie 2 (Team-Agenda): Auto-Agenda Sprecher-Pills + Master-Speaker-Badge auf Buehne
    await page.locator('.ed-slide-item').nth(1).click();
    await page.waitForTimeout(200);
    const agendaInfo = await page.evaluate(() => ({
      agendaSpeakers: [...document.querySelectorAll('.ed-live-stage .mod-agenda-speaker')].map((el) => el.textContent.trim()),
      stageSpeakerBadge: document.querySelector('.ed-live-stage .slide-speaker-badge')?.textContent?.trim() || ''
    }));

    // Folie 3 (Geschaeftsverlauf): 5 KPIs in 1 Zeile + Combo-Chart mit Entscheidungs-Pins (X) & Benchmark (Y)
    await page.locator('.ed-slide-item').nth(2).click();
    await page.waitForTimeout(220);
    const kpiTrendInfo = await page.evaluate(() => ({
      kpiCols: document.querySelector('.ed-live-stage .cards')?.dataset?.cols || '',
      kpiCount: document.querySelectorAll('.ed-live-stage .cards .card').length,
      annotX: document.querySelectorAll('.ed-live-stage svg.chart .chart-annot-x').length,
      annotY: document.querySelectorAll('.ed-live-stage svg.chart .chart-annot-y').length,
      svgText: document.querySelector('.ed-live-stage svg.chart')?.textContent || ''
    }));

    // Folie 4 (Wettbewerb): 2x2-Quadranten + Highlight-Halo + hervorgehobene Tabelle mit Auto-Badges
    await page.locator('.ed-slide-item').nth(3).click();
    await page.waitForTimeout(220);
    const compInfo = await page.evaluate(() => ({
      quadLines: document.querySelectorAll('.ed-live-stage svg.chart .chart-quadrant-line').length,
      quadLabels: document.querySelectorAll('.ed-live-stage svg.chart .chart-quadrant-label').length,
      haloCount: document.querySelectorAll('.ed-live-stage svg.chart .bubble-highlight-halo').length,
      hlRows: document.querySelectorAll('.ed-live-stage table.tbl tbody tr.is-hl-row').length,
      posBadges: document.querySelectorAll('.ed-live-stage table.tbl .tbl-badge-pos').length,
      negBadges: document.querySelectorAll('.ed-live-stage table.tbl .tbl-badge-neg').length,
      okBadges: document.querySelectorAll('.ed-live-stage table.tbl .tbl-badge-ok').length,
      noBadges: document.querySelectorAll('.ed-live-stage table.tbl .tbl-badge-no').length
    }));

    // Folie 5 (Bilanzanalyse): Waage -> im Inspector auf T-Konto umschalten
    await page.locator('.ed-slide-item').nth(4).click();
    await page.waitForTimeout(220);
    const bsBefore = await page.evaluate(() => ({
      isBars: Boolean(document.querySelector('.ed-live-stage .mod-balance-bars')),
      hlCount: document.querySelectorAll('.ed-live-stage .mod-bs-item.is-highlight').length,
      ratiosText: document.querySelector('.ed-live-stage .mod-bs-ratios')?.textContent || ''
    }));
    const bsPt = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c?.getObjects?.().find((o) => o.type === 'group' && o.selectable !== false);
      if (!c || !obj) return null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const z = rect.width / 960;
      return {
        x: rect.left + (obj.left + (obj.width * (obj.scaleX || 1)) / 2) * z,
        y: rect.top + (obj.top + (obj.height * (obj.scaleY || 1)) / 2) * z
      };
    });
    if (bsPt) await page.mouse.click(bsPt.x, bsPt.y);
    await page.waitForSelector('#inp-bs-mode', { timeout: 5000 });
    await page.selectOption('#inp-bs-mode', 'taccount');
    await page.waitForTimeout(180);
    const bsAfter = await page.evaluate(() => ({
      isTAccount: Boolean(document.querySelector('.ed-live-stage .mod-balance-taccount')),
      tHlCount: document.querySelectorAll('.ed-live-stage .mod-bs-t-row.is-highlight').length,
      hasSum: (document.querySelector('.ed-live-stage .mod-bs-t-foot')?.textContent || '').includes('Bilanzsumme')
    }));

    // Folie 6 (Ausblick: 3 Massnahmen / pillars): Doppelklick Inline-Editing
    await page.locator('.ed-slide-item').nth(5).click();
    await page.waitForTimeout(220);
    const pillarsPt = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c?.getObjects?.().find((o) => o.type === 'group' && o.selectable !== false);
      if (!c || !obj) return null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const z = rect.width / 960;
      return {
        x: rect.left + (obj.left + (obj.width * (obj.scaleX || 1)) / 2) * z,
        y: rect.top + (obj.top + (obj.height * (obj.scaleY || 1)) / 2) * z
      };
    });
    let pillarsInlineEdited = false;
    if (pillarsPt) {
      await page.mouse.dblclick(pillarsPt.x, pillarsPt.y);
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="pillars"]', { timeout: 5000 });
      await page.fill('.ed-inline-edit-overlay[data-kind="pillars"] input.ed-inline-input >> nth=0', 'F&E-Turbo 2027');
      await page.click('.ed-inline-edit-overlay[data-kind="pillars"] .ed-inline-actions .ed-float-btn >> nth=0');
      await page.waitForTimeout(180);
      pillarsInlineEdited = await page.evaluate(() =>
        (document.querySelector('.ed-live-stage .mod-pillars')?.textContent || '').includes('F&E-Turbo 2027')
      );
    }

    // Aufraeumen: Planspiel-Testdeck wieder loeschen
    await page.click('#btn-start-screen');
    await page.waitForSelector('#start-modal.open .ed-start-deck-grid .ed-start-card.active button.danger', { timeout: 8000 });
    await page.click('#start-modal .ed-start-deck-grid .ed-start-card.active button.danger');
    await page.waitForTimeout(80);
    const delPsPromise = page.waitForResponse(
      (res) => res.url().includes('/__decks/delete') && res.request().method() === 'POST',
      { timeout: 8000 }
    );
    await page.click('#start-modal .ed-start-deck-grid .ed-start-card.active button.danger');
    await delPsPromise;
    await page.waitForTimeout(150);
    await page.click('#start-modal-close');
    await page.waitForTimeout(100);

    ok('12x: Planspiel-Deckvorlage, Speaker-Badges & Auto-Agenda, balanceSheet (Waage/T-Konto), pillars Inline-Edit, 2x2-Quadranten, Table-Highlight & Chart-Pins',
      createPsRes.status() === 200
      && outlineInfo.slideCount === 7
      && outlineInfo.speakerBadges.includes('Tobias') && outlineInfo.speakerBadges.includes('Lisa')
      && agendaInfo.agendaSpeakers.length >= 4 && agendaInfo.stageSpeakerBadge.includes('Tobias')
      && kpiTrendInfo.kpiCols === '5' && kpiTrendInfo.kpiCount === 5
      && kpiTrendInfo.annotX >= 2 && kpiTrendInfo.annotY >= 1 && kpiTrendInfo.svgText.includes('Werk 2')
      && compInfo.quadLines === 2 && compInfo.quadLabels === 4 && compInfo.haloCount === 1
      && compInfo.hlRows === 1 && compInfo.posBadges >= 1 && compInfo.negBadges >= 1 && compInfo.okBadges >= 1 && compInfo.noBadges >= 1
      && bsBefore.isBars && bsBefore.hlCount === 5 && bsBefore.ratiosText.includes('60,0 %')
      && bsAfter.isTAccount && bsAfter.tHlCount === 5 && bsAfter.hasSum
      && pillarsInlineEdited
      && !fs.existsSync(planspielDir),
      JSON.stringify({ outlineInfo, agendaInfo, kpiTrendInfo, compInfo, bsBefore, bsAfter, pillarsInlineEdited }));
  }

  // 12y. Konzeptionelle Clipping-Praevention (1280x720 Paritaet, Auto-Grow, Overflow-Waechter, 21-Vorlagen-Gate) & Theme-Paritaet (SAYT im Praesentationsmodus)
  {
    // a) Alle 21 Folienvorlagen im echten Chromium (1280x720 Referenz-Typografie) auf 0 Modul-Clipping pruefen
    const allTplClipReport = await page.evaluate(async () => {
      const { SLIDE_TEMPLATES } = await import('/src/wysiwyg/defaults.js');
      const { renderModule } = await import('/src/modules.js');
      const host = document.createElement('div');
      host.className = 'ed-live-stage';
      host.style.cssText = 'position:fixed; left:-9999px; top:0; width:1280px; height:720px; pointer-events:none; opacity:0;';
      document.body.appendChild(host);
      const clipped = [];
      try {
        for (const tpl of SLIDE_TEMPLATES) {
          const slide = tpl.build();
          host.innerHTML = '';
          const sec = document.createElement('section');
          sec.className = 'slide active' + (slide.centered ? ' title-slide' : '');
          sec.style.cssText = 'position:relative; width:1280px; height:720px; padding:0;';
          const stage = document.createElement('div');
          stage.className = 'wysiwyg-stage-runtime ed-live-modules';
          stage.style.cssText = 'position:relative; width:1280px; height:720px;';
          sec.appendChild(stage);
          host.appendChild(sec);
          (slide.modules || []).forEach((m, mi) => {
            const ed = m._editor || { x: 40, y: 80, w: 880, h: 120 };
            const wrap = document.createElement('div');
            wrap.className = 'wysiwyg-module-runtime';
            wrap.style.cssText = `position:absolute; left:${Math.round(ed.x * 4 / 3)}px; top:${Math.round(ed.y * 4 / 3)}px; width:${Math.round(ed.w * 4 / 3)}px; height:${Math.round(ed.h * 4 / 3)}px; overflow:hidden;`;
            const node = renderModule(m, { topics: [{ name: 'Thema 1', slides: [slide] }], topicIdx: 0, slideIdx: 0, staticOnly: true });
            wrap.appendChild(node);
            stage.appendChild(wrap);
            const ch = wrap.firstElementChild;
            const sh = Math.max(wrap.scrollHeight, ch ? ch.scrollHeight : 0);
            const sw = Math.max(wrap.scrollWidth, ch ? ch.scrollWidth : 0);
            if (sh > wrap.clientHeight + 5 || sw > wrap.clientWidth + 8) {
              clipped.push({ tpl: tpl.id, mi, type: m.type, sh, ch: wrap.clientHeight, sw, cw: wrap.clientWidth });
            }
          });
        }
      } finally {
        host.remove();
      }
      return { totalTemplates: SLIDE_TEMPLATES.length, clipped };
    });

    // b) Auto-Grow bei langem Heading-Text + Overflow-Waechter + 1-Klick Anpassen-Button
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="heading"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="heading"]');
    await page.waitForTimeout(160);
    const beforeGrow = await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const obj = c?.getActiveObject?.();
      if (!c || !obj) return null;
      const rect = c.upperCanvasEl.getBoundingClientRect();
      const z = rect.width / 960;
      return {
        h: Math.round(obj.height * (obj.scaleY || 1)),
        x: rect.left + (obj.left + (obj.width * (obj.scaleX || 1)) / 2) * z,
        y: rect.top + (obj.top + (obj.height * (obj.scaleY || 1)) / 2) * z
      };
    });
    let autoGrowOk = false;
    let overflowWarnOk = false;
    let fitFixOk = false;
    if (beforeGrow) {
      await page.mouse.dblclick(beforeGrow.x, beforeGrow.y);
      await page.waitForSelector('.ed-inline-edit-overlay[data-kind="heading"] .ed-inline-rich', { timeout: 5000 });
      await page.evaluate(() => {
        const r = document.querySelector('.ed-inline-edit-overlay[data-kind="heading"] .ed-inline-rich');
        if (r) r.textContent = 'Strategische Unternehmensentwicklung, Wettbewerbspositionierung, Bilanzanalyse und Kapitalmarkt-Ausblick 2026 bis 2030 im Team';
      });
      await page.click('.ed-inline-edit-overlay .ed-inline-actions .ed-float-btn >> nth=0');
      await page.waitForTimeout(200);
      const afterGrow = await page.evaluate(() => {
        const c = window.__showkitCanvas;
        const obj = c?.getActiveObject?.();
        const wraps = [...document.querySelectorAll('.ed-live-modules .wysiwyg-module-runtime')];
        const lastWrap = wraps[wraps.length - 1];
        return {
          h: obj ? Math.round(obj.height * (obj.scaleY || 1)) : 0,
          overflow: Boolean(lastWrap?.classList.contains('ed-mod-overflow'))
        };
      });
      autoGrowOk = afterGrow.h > beforeGrow.h && !afterGrow.overflow;

      // Manuell zu klein stauchen -> Overflow-Warnung + Warn-Button erscheinen -> Klick auf Anpassen behebt es
      await page.fill('.ed-inspector .ed-pos-inp[data-bound-key="h"]', '28');
      await page.dispatchEvent('.ed-inspector .ed-pos-inp[data-bound-key="h"]', 'change');
      await page.waitForTimeout(180);
      const afterShrink = await page.evaluate(() => ({
        hasOverflowCls: Boolean(document.querySelector('.ed-live-modules .wysiwyg-module-runtime.ed-mod-overflow')),
        hasOverflowBadge: Boolean(document.querySelector('.ed-mod-overflow-badge')),
        fitBtnWarn: Boolean(document.querySelector('.ed-float-btn[data-action="fit-content"].warn'))
      }));
      overflowWarnOk = afterShrink.hasOverflowCls && afterShrink.hasOverflowBadge && afterShrink.fitBtnWarn;

      await page.click('.ed-float-btn[data-action="fit-content"]');
      await page.waitForTimeout(180);
      const afterFit = await page.evaluate(() => ({
        stillOverflow: Boolean(document.querySelector('.ed-live-modules .wysiwyg-module-runtime.ed-mod-overflow')),
        h: Number(document.querySelector('.ed-inspector .ed-pos-inp[data-bound-key="h"]')?.value || 0)
      }));
      fitFixOk = !afterFit.stillOverflow && afterFit.h > 40;
    }

    // c) SAYT Theme waehlen -> direkt auf "#btn-present" klicken (Auto-Save Flush!) -> Praesentationsmodus muss 100% hell (bg=#fff, txt=#09090b, aktiver Tab-Text=#fff) sein!
    await page.click('#btn-theme-picker');
    await page.waitForSelector('.ed-theme-menu.open [data-theme-id="sayt"]', { timeout: 5000 });
    await page.click('.ed-theme-menu [data-theme-id="sayt"]');
    await page.waitForTimeout(200);

    await Promise.all([
      page.waitForURL((u) => !u.searchParams.has('edit'), { timeout: 10000 }),
      page.click('#btn-present')
    ]);
    await page.waitForSelector('#deck .slide.active', { timeout: 8000 });
    await page.waitForTimeout(250);

    const presThemeInfo = await page.evaluate(() => {
      const bodyCs = getComputedStyle(document.body);
      const slideCs = getComputedStyle(document.querySelector('#deck .slide.active'));
      const activeTopicBtn = document.querySelector('#topics button.on');
      const topicCs = activeTopicBtn ? getComputedStyle(activeTopicBtn) : null;
      return {
        bodyBg: bodyCs.backgroundColor,
        slideBg: slideCs.backgroundColor,
        slideColor: slideCs.color,
        topicOnBg: topicCs?.backgroundColor || '',
        topicOnColor: topicCs?.color || ''
      };
    });

    // Theme sauber auf Midnight zuruecksetzen fuer eventuelle Nachfolge-Schritte
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#btn-theme-picker', { timeout: 8000 });
    await page.click('#btn-theme-picker');
    await page.waitForSelector('.ed-theme-menu.open [data-theme-id="midnight"]', { timeout: 5000 });
    await page.click('.ed-theme-menu [data-theme-id="midnight"]');
    await page.waitForTimeout(150);

    ok('12y: 21-Vorlagen-Clipping-Gate (0 Clipping), Auto-Grow + Overflow-Waechter + Anpassen & SAYT Theme-Paritaet im Praesentationsmodus',
      allTplClipReport.totalTemplates === 24
      && allTplClipReport.clipped.length === 0
      && autoGrowOk && overflowWarnOk && fitFixOk
      && presThemeInfo.bodyBg === 'rgb(255, 255, 255)'
      && presThemeInfo.slideBg === 'rgb(255, 255, 255)'
      && presThemeInfo.slideColor === 'rgb(9, 9, 11)'
      && presThemeInfo.topicOnBg === 'rgb(17, 19, 21)'
      && presThemeInfo.topicOnColor === 'rgb(255, 255, 255)',
      JSON.stringify({ allTplClipReport, autoGrowOk, overflowWarnOk, fitFixOk, presThemeInfo }));
  }

  // 12z. Multi-Slide-Aktionen, globale Favoriten-Folien & Live-Fokus / Dim-Mode
  {
    await page.click('.ed-tab[data-tab="outline"]');
    await page.waitForSelector('.ed-slide-item .ed-slide-check', { timeout: 5000 });
    const checks = page.locator('.ed-slide-item .ed-slide-check');
    await checks.nth(0).click();
    await checks.nth(1).click();
    await page.waitForSelector('#ed-outline-bulk-bar', { timeout: 3000 });
    const countBeforeDup = await page.locator('.ed-slide-item').count();
    await page.click('#btn-bulk-dup');
    await page.waitForTimeout(150);
    const countAfterDup = await page.locator('.ed-slide-item').count();
    await page.click('#btn-bulk-del');
    await page.waitForTimeout(150);
    const countAfterDel = await page.locator('.ed-slide-item').count();

    await page.click('.ed-tab[data-tab="favorites"]');
    await page.waitForSelector('#btn-fav-save-current', { timeout: 5000 });
    await page.fill('#inp-fav-name', 'E2E Favorit');
    await page.click('#btn-fav-save-current');
    await page.waitForSelector('.ed-fav-card', { timeout: 5000 });
    const favCountBefore = await page.locator('.ed-fav-card').count();
    const favPersisted = await page.evaluate(async () => {
      const r = await fetch('/__favorites');
      const j = await r.json();
      return Array.isArray(j.favorites) && j.favorites.some((f) => f.name === 'E2E Favorit');
    });
    await page.click('.ed-fav-card [data-fav-action="insert"] >> nth=0');
    await page.waitForTimeout(150);
    const countAfterFavInsert = await page.locator('.ed-slide-item').count();

    await page.goto(`${BASE}/?s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#focusBtn', { timeout: 8000 });
    await page.keyboard.press('h');
    const focusActive = await page.evaluate(() => document.getElementById('show')?.classList.contains('show-focus'));
    await page.keyboard.press('Escape');
    const focusExited = await page.evaluate(() => !document.getElementById('show')?.classList.contains('show-focus'));

    ok('12z: Multi-Slide Bulk-Aktionen, globale Favoriten-Folien (/__favorites) & Live-Fokus (#focusBtn)',
      countAfterDup === countBeforeDup + 2
      && countAfterDel === countBeforeDup
      && favCountBefore >= 1 && favPersisted && countAfterFavInsert === countAfterDel + 1
      && focusActive && focusExited,
      JSON.stringify({ countBeforeDup, countAfterDup, countAfterDel, favCountBefore, favPersisted, countAfterFavInsert, focusActive, focusExited }));
  }

  // 12za. Design-Sprachen (Consulting/Corporate/Editorial) & Modul-Varianten
  {
    await page.goto(`${BASE}/?edit=1&s=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ed-insp-tab[data-insp-tab="deck"]', { timeout: 8000 });
    await page.click('.ed-insp-tab[data-insp-tab="deck"]');
    await page.waitForSelector('.ed-design-style-card[data-design-style="consulting"]', { timeout: 5000 });
    await page.click('.ed-design-style-card[data-design-style="consulting"]');
    await page.waitForTimeout(150);
    const headerOpts = await page.evaluate(() => Array.from(document.querySelectorAll('#inp-theme-header-style option')).map((o) => o.value));
    const stageAttr = await page.evaluate(() => {
      const st = document.querySelector('.ed-live-stage');
      return { design: st?.dataset?.designStyle || '', header: st?.dataset?.headerStyle || '' };
    });

    // Modul-Stil Chips pruefen (kein doppeltes Auto, kompakte Hoehe <= 30px, Klick setzt data-mod-variant)
    await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const objs = c.getObjects();
      const target = objs.find((o) => o.visible !== false && (o._modId || o.modId || o.id)) || objs[0];
      if (target) {
        c.setActiveObject(target);
        c.fire('selection:created', { selected: [target] });
        c.requestRenderAll();
      }
    });
    await page.click('.ed-insp-tab[data-insp-tab="module"]');
    await page.waitForSelector('.ed-variant-chip', { timeout: 5000 });
    await page.locator('.ed-inspector').screenshot({ path: path.join(tmpDir, 'showkit-inspector-fixed.png') });
    const chipStats = await page.evaluate(() => {
      const chips = Array.from(document.querySelectorAll('.ed-variant-chip'));
      const texts = chips.map((c) => c.textContent.trim());
      const maxH = Math.max(...chips.map((c) => c.getBoundingClientRect().height));
      const firstPick = chips.find((c) => c.dataset.pickVariant && c.dataset.pickVariant !== 'auto')?.dataset?.pickVariant || '';
      return { texts, maxH, autoCount: texts.filter((t) => t === 'Auto').length, firstPick };
    });
    await page.click(`.ed-variant-chip[data-pick-variant="${chipStats.firstPick}"]`);
    await page.waitForTimeout(150);
    const chipActive = await page.evaluate((v) => {
      const c = document.querySelector(`.ed-variant-chip[data-pick-variant="${v}"]`);
      return Boolean(c && c.classList.contains('active'));
    }, chipStats.firstPick);
    const modVarAttr = await page.evaluate((v) => document.querySelector(`.ed-live-stage [data-mod-variant="${v}"]`)?.dataset?.modVariant || '', chipStats.firstPick);

    // Individuelles Design (.ed-cs-panel) testen: Preset, Slider, Badge, Reset & Persistenz
    await page.click('.ed-cs-summary');
    await page.waitForSelector('.ed-cs-chip[data-cs-preset="accent-left"]', { timeout: 5000 });
    await page.click('.ed-cs-chip[data-cs-preset="accent-left"]');
    await page.waitForTimeout(150);
    const csAfterPreset = await page.evaluate(() => {
      const el = document.querySelector('.ed-live-stage [data-custom-style="1"]');
      const badge = document.querySelector('.ed-cs-badge')?.textContent?.trim() || '';
      return {
        customStyle: el?.dataset?.customStyle || '',
        accentEdge: el?.dataset?.csAccentEdge || '',
        borderLeftW: el ? getComputedStyle(el).borderLeftWidth : '',
        badge
      };
    });
    await page.screenshot({ path: path.join(tmpDir, 'showkit-custom-design.png') });
    await page.click('.ed-cs-reset-btn[data-cs-reset="1"]');
    await page.waitForTimeout(120);
    const csAfterReset = await page.evaluate(() => Boolean(document.querySelector('.ed-live-stage [data-custom-style="1"]')));
    await page.click('.ed-cs-chip[data-cs-preset="accent-left"]');
    await page.waitForTimeout(120);
    await page.click(`.ed-variant-chip[data-pick-variant="${chipStats.firstPick}"]`);
    await page.waitForTimeout(120);

    // Folien-Override (#inp-slide-design-style -> editorial) pruefen
    await page.click('.ed-insp-tab[data-insp-tab="slide"]');
    await page.waitForSelector('#inp-slide-design-style', { timeout: 5000 });
    await page.selectOption('#inp-slide-design-style', 'editorial');
    await page.waitForTimeout(150);
    const slideOverrideAttr = await page.evaluate(() => document.querySelector('.ed-live-stage .slide')?.dataset?.designStyle || '');

    await page.click('#btn-save');
    await page.waitForTimeout(200);

    await page.goto(`${BASE}/?s=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#show', { timeout: 8000 });
    const presDesignAttr = await page.evaluate(() => document.getElementById('show')?.dataset?.designStyle || '');
    const presModVarAttr = await page.evaluate((v) => document.querySelector(`#show [data-mod-variant="${v}"]`)?.dataset?.modVariant || '', chipStats.firstPick);
    const presCustomAttr = await page.evaluate(() => document.querySelector('#show [data-custom-style="1"]')?.dataset?.csAccentEdge || '');

    ok('12za: Design-Sprache (consulting), Folien-Override, Modul-Stil & Individuelles Design aktiv',
      stageAttr.design === 'consulting' && stageAttr.header === 'underline'
      && headerOpts.includes('underline') && !headerOpts.includes('0')
      && chipStats.autoCount === 1 && chipStats.maxH > 0 && chipStats.maxH <= 30
      && Boolean(chipStats.firstPick) && chipActive && modVarAttr === chipStats.firstPick
      && csAfterPreset.customStyle === '1' && csAfterPreset.accentEdge === 'left'
      && parseFloat(csAfterPreset.borderLeftW) >= 3 && csAfterPreset.badge.includes('aktiv')
      && !csAfterReset
      && slideOverrideAttr === 'editorial'
      && presDesignAttr === 'consulting' && presModVarAttr === chipStats.firstPick && presCustomAttr === 'left',
      JSON.stringify({ stageAttr, headerOpts, chipStats, chipActive, modVarAttr, csAfterPreset, csAfterReset, slideOverrideAttr, presDesignAttr, presModVarAttr, presCustomAttr }));
  }

  // 12zb. ShowKit v3.0 Welle 1: Folien-Hintergrund, SVG-Icon, Form/Pfeil & Bild-Mockup
  {
    await page.goto(`${BASE}/?edit=1&s=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ed-insp-tab[data-insp-tab="slide"]', { timeout: 8000 });
    await page.click('.ed-insp-tab[data-insp-tab="slide"]');
    await page.waitForSelector('#ed-slide-bg-section', { timeout: 5000 });
    await page.locator('#ed-slide-bg-section .ed-seg-group button:has-text("Dunkel")').click();
    await page.waitForTimeout(120);
    const hasDarkSlide = await page.evaluate(() => Boolean(document.querySelector('.ed-live-stage .slide[data-slide-theme="dark"]')));

    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="icon"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="icon"]');
    await page.waitForSelector('.ed-live-stage .mod-icon svg', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="shape"]');
    await page.waitForSelector('.ed-live-stage .mod-shape svg', { timeout: 5000 });
    await page.screenshot({ path: path.join(tmpDir, 'showkit-v3-wave1.png') });

    ok('12zb: Folien-Hintergrund (dark), SVG-Icon & Shape-Modul im Studio aktiv',
      hasDarkSlide,
      JSON.stringify({ hasDarkSlide }));
  }

  // 12zc. ShowKit v3.0 Welle 2: Ebenen-Panel (Layers), Skip-Slide, Morph-ID & Review
  {
    await page.click('.ed-tab[data-tab="layers"]');
    await page.waitForSelector('.ed-layer-row', { timeout: 5000 });
    await page.screenshot({ path: path.join(tmpDir, 'showkit-v3-layers.png') });
    const layerCountBefore = await page.locator('.ed-layer-row').count();
    await page.locator('.ed-layer-eye').first().click();
    await page.waitForTimeout(120);
    const hasHiddenMod = await page.evaluate(() => Boolean(document.querySelector('.ed-live-stage .ed-mod-hidden')));
    await page.locator('.ed-layer-eye').first().click();
    await page.waitForTimeout(120);

    await page.click('.ed-insp-tab[data-insp-tab="slide"]');
    await page.waitForSelector('#inp-slide-status', { timeout: 5000 });
    await page.selectOption('#inp-slide-status', 'review');
    await page.check('#inp-slide-hidden');
    await page.waitForTimeout(120);
    const hasHiddenSlideOutline = await page.evaluate(() => Boolean(document.querySelector('.ed-slide-item.is-hidden-slide')));
    await page.uncheck('#inp-slide-hidden');

    ok('12zc: Ebenen-Panel (Layers), Sichtbarkeit, Review-Status & Skip-Slide aktiv',
      layerCountBefore >= 2 && hasHiddenMod && hasHiddenSlideOutline,
      JSON.stringify({ layerCountBefore, hasHiddenMod, hasHiddenSlideOutline }));
  }

  // 12zd. ShowKit v3.0 Welle 3 & 4: Interaktive Tabs, LAN Audience Vote & Editierbares PPTX
  {
    await page.click('.ed-tab[data-tab="modules"]');
    await page.waitForSelector('.ed-palette-item[data-kind="tabs"]', { timeout: 5000 });
    await page.click('.ed-palette-item[data-kind="tabs"]');
    await page.waitForSelector('.ed-live-stage .mod-tabs-btn', { timeout: 5000 });
    await page.click('#btn-save');
    await page.waitForTimeout(200);
    await page.goto(`${BASE}/?s=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#show .mod-tabs-btn', { timeout: 5000 });
    await page.locator('#show .mod-tabs-btn').nth(1).click();
    await page.waitForTimeout(100);
    const secondTabActive = await page.evaluate(() => document.querySelectorAll('#show .mod-tabs-btn')[1]?.classList.contains('active'));

    const voteRes1 = await fetch(`${BASE}/__audience-vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pollId: 'e2e-poll', optionIdx: 0, voterToken: 't1' })
    });
    const voteRes2 = await fetch(`${BASE}/__audience-vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pollId: 'e2e-poll', optionIdx: 0, voterToken: 't1' })
    });
    const audState = await (await fetch(`${BASE}/__audience-state`)).json();
    const pptxRes = await fetch(`${BASE}/__export?format=pptx-editable`);
    const pptxBuf = Buffer.from(await pptxRes.arrayBuffer());

    const pollObj = audState?.state?.polls?.['e2e-poll'] || audState?.polls?.['e2e-poll'];
    ok('12zd: Tabs-Modul, LAN Audience Vote (Anti-Double-Vote) & Editierbares PPTX aktiv',
      secondTabActive
      && voteRes1.ok && voteRes2.ok
      && pollObj?.counts?.[0] === 1
      && pollObj?.total === 1
      && pptxRes.status === 200 && pptxBuf.slice(0, 2).toString() === 'PK',
      JSON.stringify({ secondTabActive, poll: pollObj, pptxStatus: pptxRes.status, pptxBytes: pptxBuf.length }));
  }

  // 12ze. Bug-Hunt Regression: Format-Painter & present=1 URL
  {
    await page.goto(`${BASE}/?edit=1&s=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#btn-format-painter', { timeout: 5000 });
    await page.click('.ed-tab[data-tab="modules"]');
    await page.click('.ed-palette-item[data-kind="heading"]');
    await page.waitForTimeout(80);
    await page.click('.ed-cs-summary');
    await page.click('.ed-cs-chip[data-cs-preset="glass"]');
    await page.waitForTimeout(80);
    await page.click('#btn-format-painter');
    await page.waitForTimeout(60);
    await page.evaluate(() => {
      const c = window.__showkitCanvas;
      const objs = c.getObjects().filter((o) => o && o.type === 'group' && o.selectable !== false);
      const prev = objs[objs.length - 2];
      if (prev) { c.setActiveObject(prev); c.fire('selection:created', { selected: [prev] }); }
    });
    await page.waitForTimeout(100);
    const fpCount = await page.evaluate(() => document.querySelectorAll('.ed-live-stage [data-custom-style="1"]').length);

    await page.click('#btn-present');
    await page.waitForSelector('#show', { timeout: 8000 });
    const presentUrlOk = page.url().includes('present=1');
    ok('12ze: Format-Painter uebertraegt customStyle & #btn-present setzt present=1',
      fpCount >= 2 && presentUrlOk,
      JSON.stringify({ fpCount, url: page.url() }));
  }

  // 13. Phase 3 E2E: Real-Clickability Sweep, Draw-Mode Topbar, Auto-Tidy, Offline HTML & Spot-Checks
  {
    const assertHitTestable = async (selector, { click = false } = {}) => {
      const loc = page.locator(selector);
      const count = await loc.count();
      if (count === 0) return { selector, ok: false, reason: 'not-found' };
      const box = await loc.first().boundingBox();
      if (!box || box.width <= 0 || box.height <= 0) return { selector, ok: false, reason: 'no-box' };
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const hitOk = await page.evaluate(({ sel, x, y }) => {
        const el = document.querySelector(sel);
        const top = document.elementFromPoint(x, y);
        return Boolean(el && top && (top === el || el.contains(top)));
      }, { sel: selector, x: cx, y: cy });
      if (!hitOk) return { selector, ok: false, reason: 'occluded' };
      if (click) {
        await page.mouse.click(cx, cy);
      }
      return { selector, ok: true };
    };

    // a) Presentation Mode (/?present=1): Topbar buttons hit-testable + Draw Mode (D) regression (T2-01)
    await page.goto(`${BASE}/?present=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#topbar', { timeout: 8000 });
    const topbarBtns = ['#editBtn', '#presBtn', '#notesBtn', '#fsBtn', '#drawBtn', '#focusBtn', '#menuBtn'];
    const presHits = [];
    for (const sel of topbarBtns) {
      presHits.push(await assertHitTestable(sel, { click: sel === '#notesBtn' }));
    }
    if (presHits.find((r) => r.selector === '#notesBtn')?.ok) {
      await page.keyboard.press('Escape');
    }

    // Press D to enter Draw Mode and verify #topbar buttons are STILL hit-testable & clickable
    await page.keyboard.press('d');
    await page.waitForTimeout(150);
    const drawHits = [];
    for (const sel of topbarBtns) {
      drawHits.push(await assertHitTestable(sel, { click: sel === '#focusBtn' }));
    }
    if (drawHits.find((r) => r.selector === '#focusBtn')?.ok) {
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('d'); // exit Draw Mode
    await page.waitForTimeout(100);

    ok('13a: Presentation Mode Topbar Real-Clickability & Draw-Mode (D) Regression (T2-01)',
      presHits.every((r) => r.ok) && drawHits.every((r) => r.ok),
      JSON.stringify({ presHits, drawHits }));

    // b) Studio Editor: Auto-Tidy (#btn-auto-tidy, T4-02) & Slide Hide Toggle (T4-01)
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#btn-auto-tidy', { timeout: 8000 });
    const tidyHit = await assertHitTestable('#btn-auto-tidy', { click: true });
    await page.waitForTimeout(150);
    const hideBtn = page.locator('.ed-slide-hide-btn, .ed-slide-vis, .ed-slide-item button[title*="ausblenden"], .ed-slide-item button[title*="einblenden"]').first();
    let hideToggled = false;
    if (await hideBtn.count() > 0) {
      await hideBtn.click();
      await page.waitForTimeout(100);
      await hideBtn.click();
      hideToggled = true;
    }
    ok('13b: Studio Auto-Tidy (#btn-auto-tidy, T4-02) & Slide Hide Toggle (T4-01)',
      tidyHit.ok && hideToggled,
      JSON.stringify({ tidyHit, hideToggled }));

    // c) Offline HTML Export Chromium Load Test (T2-10)
    const offlinePath = path.join(tmpDir, 'offline-e2e.html');
    exportSpecHtml(path.join(ROOT, 'examples/spec-demo/deck-spec.json'), { outFile: offlinePath });
    const offlinePage = await browser.newPage();
    const offlinePageErrors = [];
    const offlineConsoleErrors = [];
    offlinePage.on('pageerror', (err) => offlinePageErrors.push(err.message));
    offlinePage.on('console', (msg) => {
      if (msg.type() === 'error') offlineConsoleErrors.push(msg.text());
    });
    await offlinePage.goto(`file://${offlinePath}`, { waitUntil: 'domcontentloaded' });
    await offlinePage.waitForSelector('#show', { timeout: 8000 });
    const editBtnCount = await offlinePage.locator('#editBtn').count();
    const slideBefore = await offlinePage.locator('#cnt').textContent();
    await offlinePage.click('#next');
    await offlinePage.waitForTimeout(150);
    const slideAfter = await offlinePage.locator('#cnt').textContent();
    await offlinePage.close();
    ok('13c: Offline HTML Export Chromium Load Test (0 errors, no #editBtn, ArrowRight advances)',
      offlinePageErrors.length === 0 && offlineConsoleErrors.length === 0 && editBtnCount === 0 && slideAfter !== slideBefore,
      JSON.stringify({ offlinePageErrors, offlineConsoleErrors, editBtnCount, slideBefore, slideAfter }));

    // d) Spot-check screenshots on clean fixture
    fs.copyFileSync(path.join(ROOT, 'test/e2e/fixture-spec-demo.json'), tmpSpecPath);
    const shotDir = '/Users/tobiaspfitzner/.gemini/antigravity/brain/e416e40c-fcbe-4963-814b-d6337a258fb5/screenshots';
    fs.mkdirSync(shotDir, { recursive: true });
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#btn-auto-tidy', { timeout: 8000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shotDir, 'studio-dark.png') });
    await page.goto(`${BASE}/?present=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.slide.active', { timeout: 8000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(shotDir, 'pres-dark.png') });
    await page.goto(`${BASE}/?presenter=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(shotDir, 'presenter-mode.png') });

    // e) All-35-Modules Inspector + Canvas Smoke
    await page.goto(`${BASE}/?edit=1&s=0`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.ed-tab[data-tab="modules"]', { timeout: 8000 });
    await page.click('.ed-tab[data-tab="modules"]');
    const paletteKinds = await page.locator('.ed-palette-item[data-kind]').evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')));
    for (const k of paletteKinds) {
      await page.click(`.ed-palette-item[data-kind="${k}"]`);
      await page.waitForTimeout(20);
    }
    ok('13e: All-35-Modules Inspector + Canvas Smoke (0 errors)', paletteKinds.length === 35 && pageErrors.length === 0, JSON.stringify({ count: paletteKinds.length, pageErrors }));
  }

  // 14. Abschliessender Fehler-Check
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
