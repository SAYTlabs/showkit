/**
 * @file chart-overlay.js: Interaktives Doppelklick-Overlay fuer Charts & Plots
 * (Mini-Excel Gitter, CSV/Excel Copy-Paste, Datei-Import, Folien-Tabellen-Link,
 * Formel-Editor & direktes Punkte-/Balken-Ziehen auf dem Koordinatenfeld).
 */

import { chart } from '../charts.js';
import { validateMathExpr } from '../math-expr.js';
import {
  parseDelimitedChartData,
  applyTabularDataToChartCfg,
  chartCfgToTabularGrid,
  resolveChartEffectiveConfig,
  parseChartNumber,
  stripTableCellText
} from '../chart-data.js';
import {
  colIndexToLetter,
  formatCellRef,
  evaluateSheetGrid,
  autoFillColumn,
  transposeGrid,
  sortGridByCol,
  transformColumn,
  pasteBlockAtCell,
  computeColumnStats,
  gridToDelimitedCsv
} from '../sheet-engine.js';
import { CHART_KIND_NAMES, CHART_LINE_STYLES, resolveLineStyle, getDefaultChartConfig, adaptChartConfig } from './defaults.js';
import { deepClone } from './history.js';
import { openChartGalleryModal } from './chart-gallery.js';

let stylesInjected = false;

function ensureChartOverlayStyles() {
  if (stylesInjected || typeof document === 'undefined') return;
  if (document.getElementById('ed-chart-studio-styles')) {
    stylesInjected = true;
    return;
  }
  const style = document.createElement('style');
  style.id = 'ed-chart-studio-styles';
  style.textContent = `
.ed-chart-studio-overlay {
  position: fixed; inset: 0; z-index: 960;
  background: var(--ui-backdrop, rgba(2, 6, 23, 0.72)); backdrop-filter: blur(5px);
  display: flex; align-items: center; justify-content: center;
  padding: 20px; box-sizing: border-box;
  font-family: system-ui, -apple-system, sans-serif; color: var(--ui-txt, #e2e8f0);
}
.ed-chart-studio-dialog {
  width: min(1120px, 95vw); height: min(720px, 90vh);
  background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155); border-radius: 12px;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65);
  display: flex; flex-direction: column; overflow: hidden;
}
.ed-chart-studio-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; padding: 12px 16px;
  background: var(--ui-bg, #0b1220); border-bottom: 1px solid var(--ui-border, #1e293b);
}
.ed-chart-studio-title {
  font-size: 14px; font-weight: 700; color: var(--ui-txt-strong, #f8fafc);
  display: flex; align-items: center; gap: 8px;
}
.ed-chart-studio-actions { display: flex; gap: 8px; align-items: center; }
.ed-chart-studio-body {
  flex: 1; min-height: 0;
  display: grid; grid-template-columns: minmax(360px, 44%) 1fr;
}
.ed-chart-studio-left {
  display: flex; flex-direction: column; gap: 10px;
  padding: 14px; overflow-y: auto;
  border-right: 1px solid var(--ui-border, #1e293b); background: var(--ui-panel2, #0d1526);
}
.ed-chart-studio-right {
  display: flex; flex-direction: column; gap: 10px;
  padding: 14px; min-width: 0; min-height: 0; background: var(--ui-bg, #070d1a);
}
.ed-chart-section-box {
  background: var(--ui-surface, #111c33); border: 1px solid var(--ui-border, #1e293b); border-radius: 8px;
  padding: 10px; display: flex; flex-direction: column; gap: 8px;
}
.ed-chart-section-lbl {
  font-size: 11px; font-weight: 700; text-transform: uppercase;
  letter-spacing: 0.05em; color: var(--ui-mut, #94a3b8);
}
.ed-chart-toolbar-row {
  display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
}
.ed-chart-btn {
  background: var(--ui-border, #1e293b); color: var(--ui-txt, #e2e8f0); border: 1px solid var(--ui-border-strong, #334155);
  border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer;
  display: inline-flex; align-items: center; gap: 6px; font-weight: 500;
  transition: background 0.14s, border-color 0.14s, color 0.14s;
}
.ed-chart-btn svg {
  width: 13px; height: 13px; stroke: currentColor; fill: none;
  stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0;
}
.ed-chart-btn:hover { background: var(--ui-border-strong, #334155); border-color: var(--ui-accent, #38bdf8); color: #fff; }
.ed-chart-btn.active { background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff; }
.ed-chart-btn.ed-chart-btn-csv {
  background: rgba(14, 116, 144, 0.22); border-color: rgba(56, 189, 248, 0.42); color: #e0f2fe;
}
.ed-chart-btn.ed-chart-btn-csv:hover, .ed-chart-btn.ed-chart-btn-csv.active {
  background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff;
}
.ed-chart-btn.primary { background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff; font-weight: 600; }
.ed-chart-btn.primary:hover { background: #0369a1; }
.ed-chart-btn.danger { color: var(--ui-danger, #f87171); }
.ed-chart-inp, .ed-chart-sel, .ed-chart-ta {
  background: var(--ui-input, #09101f); color: var(--ui-txt-strong, #f1f5f9); border: 1px solid var(--ui-border-strong, #334155);
  border-radius: 6px; padding: 5px 8px; font-size: 12px;
  box-sizing: border-box; font-family: inherit;
}
.ed-chart-inp:focus, .ed-chart-sel:focus, .ed-chart-ta:focus {
  outline: none; border-color: var(--ui-accent, #38bdf8);
}
.ed-chart-ta { width: 100%; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11.5px; resize: vertical; }
.ed-chart-grid-wrap {
  max-height: 270px; overflow: auto;
  border: 1px solid var(--ui-border, #1e293b); border-radius: 6px; background: var(--ui-input, #09101f);
}
.ed-chart-grid-tbl { width: 100%; border-collapse: collapse; font-size: 12px; }
.ed-chart-grid-tbl th, .ed-chart-grid-tbl td {
  border-bottom: 1px solid var(--ui-border, #1e293b); border-right: 1px solid var(--ui-border, #1e293b);
  padding: 2px;
}
.ed-chart-grid-tbl th {
  position: sticky; top: 0; background: var(--ui-surface, #16223a); z-index: 2;
  color: var(--ui-txt, #cbd5e1); font-weight: 600; text-align: left;
}
.ed-chart-grid-cell {
  width: 100%; min-width: 58px; background: transparent; border: none;
  color: var(--ui-txt-strong, #f8fafc); padding: 4px 6px; font-size: 12px; box-sizing: border-box;
}
.ed-chart-grid-cell:focus { outline: 1px solid var(--ui-accent, #38bdf8); background: var(--ui-panel, #0f172a); }
.ed-chart-plot-bar {
  display: flex; align-items: center; justify-content: space-between;
  gap: 8px; flex-wrap: nowrap; min-height: 30px;
}
.ed-chart-coord-badge {
  font-family: ui-monospace, monospace; font-size: 11.5px;
  padding: 3px 8px; border-radius: 999px;
  background: var(--ui-surface, #111c33); border: 1px solid var(--ui-border-strong, #334155); color: var(--ui-accent, #38bdf8);
  min-width: 156px; text-align: center; white-space: nowrap; flex-shrink: 0;
}
.ed-chart-live-svg {
  flex: 1; min-height: 0; border-radius: 10px;
  border: 1px solid var(--ui-border, #1e293b); background: var(--ui-bg, #0b1220);
  padding: 10px; display: flex; align-items: center; justify-content: center;
  position: relative; user-select: none;
}
.ed-chart-live-svg svg { width: 100%; height: 100%; max-height: 100%; }
.ed-chart-live-svg .xy-pt { cursor: grab; }
.ed-chart-live-svg .xy-pt:hover { stroke: #ffffff; stroke-width: 2px; }
.ed-chart-live-svg rect.bar[data-pt-idx], .ed-chart-live-svg rect.cbar[data-pt-idx] { cursor: ns-resize; }
.ed-chart-live-svg rect.bar[data-pt-idx]:hover, .ed-chart-live-svg rect.cbar[data-pt-idx]:hover { stroke: #ffffff; stroke-width: 2px; }
.ed-chart-formula-err { color: var(--ui-danger, #f87171); font-size: 11px; min-height: 14px; }
.ed-chart-studio-tabs {
  display: flex; gap: 6px; padding-bottom: 4px;
  border-bottom: 1px solid var(--ui-border, #1e293b);
}
.ed-chart-tab-btn {
  flex: 1; background: var(--ui-surface, #111c33); color: var(--ui-mut, #94a3b8);
  border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
  padding: 6px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
  transition: background 0.14s, border-color 0.14s, color 0.14s;
}
.ed-chart-tab-btn:hover { color: #fff; border-color: var(--ui-border-strong, #334155); }
.ed-chart-tab-btn.active {
  background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff;
}
.ed-chart-pill-popover {
  position: absolute; z-index: 20;
  display: flex; align-items: center; gap: 4px; flex-wrap: nowrap;
  padding: 5px 6px; border-radius: 8px;
  background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-accent, #38bdf8);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
}
.ed-chart-pill-popover .ed-chart-btn {
  padding: 3px 7px; font-size: 11px; min-width: 24px; justify-content: center;
}
.ed-chart-fx-bar {
  display: flex; align-items: center; gap: 6px;
  padding: 4px 6px; border-radius: 6px;
  background: var(--ui-bg, #09101f); border: 1px solid var(--ui-border, #1e293b);
}
.ed-chart-fx-ref {
  font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700;
  padding: 2px 6px; border-radius: 4px; min-width: 28px; text-align: center;
  background: var(--ui-surface, #16223a); color: var(--ui-accent, #38bdf8);
}
.ed-chart-fx-lbl {
  font-family: Georgia, serif; font-style: italic; font-weight: 700;
  font-size: 12px; color: var(--ui-mut, #94a3b8);
}
.ed-chart-row-num {
  width: 26px; text-align: center; font-size: 10.5px; font-family: ui-monospace, monospace;
  color: var(--ui-mut, #64748b); background: var(--ui-surface, #111c33); user-select: none;
}
.ed-chart-col-meta {
  display: flex; align-items: center; justify-content: space-between; gap: 2px;
  padding: 1px 4px; font-size: 10px; font-family: ui-monospace, monospace;
  color: var(--ui-mut, #94a3b8); background: var(--ui-bg, #0b1220);
  border-bottom: 1px solid var(--ui-border, #1e293b);
}
.ed-chart-grid-cell.is-formula { color: #38bdf8; font-weight: 600; }
.ed-chart-grid-cell.is-err { color: #f87171; font-weight: 700; }
.ed-chart-grid-sum-row td {
  background: var(--ui-surface, #111c33); font-size: 10.5px;
  font-family: ui-monospace, monospace; color: var(--ui-mut, #94a3b8);
  padding: 3px 6px; white-space: nowrap;
}
`;
  document.head.appendChild(style);
  stylesInjected = true;
}

function roundNiceDataVal(v) {
  if (!isFinite(v)) return 0;
  if (Math.abs(v) >= 100) return Math.round(v * 10) / 10;
  if (Math.abs(v) >= 10) return Math.round(v * 100) / 100;
  return Math.round(v * 1000) / 1000;
}

function clientToSvgCoords(svg, clientX, clientY) {
  if (svg && typeof svg.getScreenCTM === 'function' && typeof svg.createSVGPoint === 'function') {
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return { x: transformed.x, y: transformed.y };
    }
  }
  const rect = svg.getBoundingClientRect();
  const vb = (svg.getAttribute('viewBox') || '0 0 1240 480').split(/\s+/).map(Number);
  const vw = vb[2] || 1240;
  const vh = vb[3] || 480;
  return {
    x: ((clientX - rect.left) / Math.max(1, rect.width)) * vw,
    y: ((clientY - rect.top) / Math.max(1, rect.height)) * vh
  };
}

function invertPlotCoords(meta, vx, vy) {
  const tX = (vx - meta.x0) / Math.max(1, meta.x1 - meta.x0);
  const tY = (meta.y1 - vy) / Math.max(1, meta.y1 - meta.y0);
  const xMin = meta.xMin ?? 0;
  const xMax = meta.xMax ?? 10;
  const yMin = meta.yMin ?? 0;
  const yMax = meta.yMax ?? 10;

  let dx;
  if (meta.xLog) {
    dx = Math.pow(10, Math.log10(Math.max(1e-6, xMin)) + tX * (Math.log10(Math.max(1e-5, xMax)) - Math.log10(Math.max(1e-6, xMin))));
  } else {
    dx = xMin + tX * (xMax - xMin);
  }

  let dy;
  if (meta.yLog) {
    dy = Math.pow(10, Math.log10(Math.max(1e-6, yMin)) + tY * (Math.log10(Math.max(1e-5, yMax)) - Math.log10(Math.max(1e-6, yMin))));
  } else {
    dy = yMin + tY * (yMax - yMin);
  }

  return { x: roundNiceDataVal(dx), y: roundNiceDataVal(dy) };
}

function isPointDraggableKind(kind) {
  return ['xyPlot', 'line', 'lineMulti', 'bar', 'stackedBar', 'groupedBars', 'comboBarLine', 'combo', 'area', 'bubble'].includes(kind);
}

/**
 * Oeffnet das grosse Doppelklick-Plot-Overlay ueber dem Studio-Editor.
 */
export function openChartStudioOverlay({
  kind,
  cfg,
  slideModules = [],
  initialTab = 'data',
  onEnsureTableRefId,
  onCommit,
  onCancel
}) {
  ensureChartOverlayStyles();
  const existing = document.querySelector('.ed-chart-studio-overlay');
  if (existing) {
    if (typeof existing._cleanup === 'function') existing._cleanup();
    else if (typeof existing.remove === 'function') existing.remove();
  }

  let draftKind = kind || 'bar';
  let draftCfg = deepClone(cfg || getDefaultChartConfig(draftKind));
  let gridState = chartCfgToTabularGrid(draftKind, draftCfg);
  let clickToAddEnabled = draftKind === 'xyPlot';
  let dragLockAxes = null;

  const tablesOnSlide = (Array.isArray(slideModules) ? slideModules : []).filter((m) => m && m.type === 'table');

  const overlay = document.createElement('div');
  overlay.className = 'ed-chart-studio-overlay';

  const dialog = document.createElement('div');
  dialog.className = 'ed-chart-studio-dialog';
  overlay.appendChild(dialog);

  // Header
  const head = document.createElement('div');
  head.className = 'ed-chart-studio-head';
  const titleEl = document.createElement('div');
  titleEl.className = 'ed-chart-studio-title';
  titleEl.textContent = `Plot-, Daten- & Formel-Editor · ${CHART_KIND_NAMES[draftKind] || draftKind}`;

  const actions = document.createElement('div');
  actions.className = 'ed-chart-studio-actions';
  const switchKindBtn = document.createElement('button');
  switchKindBtn.type = 'button';
  switchKindBtn.className = 'ed-chart-btn ed-chart-switch-kind-btn';
  switchKindBtn.title = 'Diagrammtyp visuell wechseln (alle 17 Typen)';
  switchKindBtn.textContent = 'Diagrammtyp (17)';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ed-chart-btn';
  cancelBtn.textContent = '✕ Abbrechen (Esc)';
  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'ed-chart-btn primary ed-chart-studio-apply';
  applyBtn.textContent = '✓ Übernehmen';
  actions.append(switchKindBtn, cancelBtn, applyBtn);
  head.append(titleEl, actions);
  dialog.appendChild(head);

  // Body
  const body = document.createElement('div');
  body.className = 'ed-chart-studio-body';
  const left = document.createElement('div');
  left.className = 'ed-chart-studio-left';
  const tabBar = document.createElement('div');
  tabBar.className = 'ed-chart-studio-tabs';
  const tabDataBtn = document.createElement('button');
  tabDataBtn.type = 'button';
  tabDataBtn.className = 'ed-chart-tab-btn active';
  tabDataBtn.dataset.studioTab = 'data';
  tabDataBtn.textContent = 'Daten & Stil';
  const tabDetailsBtn = document.createElement('button');
  tabDetailsBtn.type = 'button';
  tabDetailsBtn.className = 'ed-chart-tab-btn';
  tabDetailsBtn.dataset.studioTab = 'details';
  tabDetailsBtn.textContent = 'Labels & Details';
  tabBar.append(tabDataBtn, tabDetailsBtn);
  const dataPane = document.createElement('div');
  dataPane.style.cssText = 'display:flex; flex-direction:column; gap:10px;';
  const detailsPane = document.createElement('div');
  detailsPane.style.cssText = 'display:none; flex-direction:column; gap:10px;';
  left.append(tabBar, dataPane, detailsPane);
  const right = document.createElement('div');
  right.className = 'ed-chart-studio-right';
  body.append(left, right);
  dialog.appendChild(body);

  // --- Linke Spalte: Quelle, Formel, CSV & Mini-Excel ---
  const sourceBox = document.createElement('div');
  sourceBox.className = 'ed-chart-section-box';
  const srcLbl = document.createElement('div');
  srcLbl.className = 'ed-chart-section-lbl';
  srcLbl.textContent = 'Datenquelle & Verknüpfung';
  const srcSel = document.createElement('select');
  srcSel.className = 'ed-chart-sel';
  const optManual = document.createElement('option');
  optManual.value = '';
  optManual.textContent = 'Eigenes Datengitter / CSV-Import';
  srcSel.appendChild(optManual);

  tablesOnSlide.forEach((tbl, ti) => {
    const opt = document.createElement('option');
    const tid = tbl.refId || tbl.id || `__idx_${ti}`;
    opt.value = tid;
    const hdrPreview = (tbl.headers || []).slice(0, 3).map(stripTableCellText).join(', ');
    opt.textContent = `Folien-Tabelle #${ti + 1}${hdrPreview ? ` (${hdrPreview})` : ''}`;
    srcSel.appendChild(opt);
  });

  if (draftCfg.source?.type === 'table') {
    const curTid = draftCfg.source.tableId || (draftCfg.source.tableIndex != null ? `__idx_${draftCfg.source.tableIndex}` : '');
    if (curTid) srcSel.value = curTid;
  }

  const tblMapInfo = document.createElement('div');
  tblMapInfo.style.cssText = 'font-size:11.5px; color:#94a3b8; display:none;';
  sourceBox.append(srcLbl, srcSel, tblMapInfo);
  dataPane.appendChild(sourceBox);

  // Formel- & Analyse-Bereich (fuer xyPlot)
  const formulaBox = document.createElement('div');
  formulaBox.className = 'ed-chart-section-box';
  formulaBox.style.display = draftKind === 'xyPlot' ? 'flex' : 'none';
  dataPane.appendChild(formulaBox);

  // Kombi-Layer-Bereich (fuer combo + 1-Klick-Upgrade aus kartesischen Charts)
  const comboLayerBox = document.createElement('div');
  comboLayerBox.className = 'ed-chart-section-box ed-chart-combo-box';
  dataPane.appendChild(comboLayerBox);

  // CSV / Excel Copy-Paste & Datei-Import Bereich
  const dataBox = document.createElement('div');
  dataBox.className = 'ed-chart-section-box';
  const dataLbl = document.createElement('div');
  dataLbl.className = 'ed-chart-section-lbl';
  dataLbl.textContent = 'Mini-Excel Datengitter & CSV / Excel-Import';

  const gridToolRow = document.createElement('div');
  gridToolRow.className = 'ed-chart-toolbar-row';
  const addRowBtn = document.createElement('button');
  addRowBtn.type = 'button';
  addRowBtn.className = 'ed-chart-btn';
  addRowBtn.textContent = '+ Zeile';

  const addColBtn = document.createElement('button');
  addColBtn.type = 'button';
  addColBtn.className = 'ed-chart-btn';
  addColBtn.textContent = '+ Serie';

  const undoGridBtn = document.createElement('button');
  undoGridBtn.type = 'button';
  undoGridBtn.className = 'ed-chart-btn';
  undoGridBtn.title = 'Letzte Tabellen-Änderung rückgängig machen';
  undoGridBtn.textContent = '↩ Rückgängig';
  undoGridBtn.disabled = true;

  const redoGridBtn = document.createElement('button');
  redoGridBtn.type = 'button';
  redoGridBtn.className = 'ed-chart-btn';
  redoGridBtn.title = 'Rückgängig gemachte Tabellen-Änderung wiederholen';
  redoGridBtn.textContent = '↪ Redo';
  redoGridBtn.disabled = true;

  const transposeBtn = document.createElement('button');
  transposeBtn.type = 'button';
  transposeBtn.className = 'ed-chart-btn';
  transposeBtn.title = 'Zeilen und Spalten tauschen (Transponieren)';
  transposeBtn.textContent = '⇄ Drehen';

  let showSummaryRow = true;
  const sumToggleBtn = document.createElement('button');
  sumToggleBtn.type = 'button';
  sumToggleBtn.className = 'ed-chart-btn active';
  sumToggleBtn.title = 'Live-Summen & Durchschnitt ein-/ausblenden';
  sumToggleBtn.textContent = 'Σ';

  const copyCsvBtn = document.createElement('button');
  copyCsvBtn.type = 'button';
  copyCsvBtn.className = 'ed-chart-btn';
  copyCsvBtn.title = 'Datengitter als CSV in Zwischenablage kopieren';
  copyCsvBtn.textContent = 'CSV';

  const csvToggleBtn = document.createElement('button');
  csvToggleBtn.type = 'button';
  csvToggleBtn.className = 'ed-chart-btn ed-chart-btn-csv';
  csvToggleBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="2.5" width="11.6" height="11" rx="1.8"/><path d="M2.2 6.2h11.6M2.2 9.8h11.6M6.4 6.2v7.3M10.2 6.2v7.3"/></svg><span>CSV / Excel einfügen</span>';

  const fileBtn = document.createElement('button');
  fileBtn.type = 'button';
  fileBtn.className = 'ed-chart-btn';
  fileBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V3M5.3 5.5L8 2.8l2.7 2.7M3 10.8v1.9c0 .7.6 1.3 1.3 1.3h7.4c.7 0 1.3-.6 1.3-1.3v-1.9"/></svg><span>.csv/.tsv laden</span>';
  const fileInp = document.createElement('input');
  fileInp.type = 'file';
  fileInp.accept = '.csv,.tsv,.txt,text/csv,text/tab-separated-values';
  fileInp.style.display = 'none';

  gridToolRow.append(addRowBtn, addColBtn, undoGridBtn, redoGridBtn, transposeBtn, sumToggleBtn, copyCsvBtn, csvToggleBtn, fileBtn, fileInp);

  // Excel Formelleiste (fx) & Tabellen-Historie
  const sortDirByCol = {};
  const gridUndoStack = [];
  const gridRedoStack = [];
  let lastCommittedGridJson = JSON.stringify({ headers: gridState.headers, rows: gridState.rows });
  let isRestoringGridHistory = false;
  let activeCell = { row: 0, col: 1 };
  let lastEvalGrid = evaluateSheetGrid(gridState.headers, gridState.rows);
  const fxBar = document.createElement('div');
  fxBar.className = 'ed-chart-fx-bar';
  const fxRefBadge = document.createElement('span');
  fxRefBadge.className = 'ed-chart-fx-ref';
  fxRefBadge.textContent = 'B2';
  const fxLbl = document.createElement('span');
  fxLbl.className = 'ed-chart-fx-lbl';
  fxLbl.textContent = 'fx';
  const fxInp = document.createElement('input');
  fxInp.type = 'text';
  fxInp.className = 'ed-chart-inp';
  fxInp.style.cssText = 'flex:1;padding:3px 7px;font-family:ui-monospace,monospace;font-size:11.5px;';
  fxInp.placeholder = 'Wert oder Formel (=SUM(B2:B5), =B2*1.1, =AVG(B2:B4))';
  const fxSumChip = document.createElement('button');
  fxSumChip.type = 'button';
  fxSumChip.className = 'ed-chart-btn';
  fxSumChip.style.cssText = 'padding:2px 6px;font-size:10.5px;';
  fxSumChip.textContent = '=SUM';
  fxSumChip.title = 'Summen-Formel ueber obige Zellen der Spalte einfuegen';
  fxBar.append(fxRefBadge, fxLbl, fxInp, fxSumChip);

  const csvBox = document.createElement('div');
  csvBox.style.cssText = 'display:none; flex-direction:column; gap:6px; padding:8px; border-radius:6px; background:var(--ui-bg, #09101f); border:1px solid var(--ui-border-strong, #334155);';
  const csvTa = document.createElement('textarea');
  csvTa.className = 'ed-chart-ta ed-chart-csv-paste';
  csvTa.rows = 4;
  csvTa.placeholder = 'Aus Excel / Numbers / CSV kopieren und hier einfügen:\nz. B.\nMonat;Umsatz;Ziel\nJan;120;100\nFeb;145;110';
  const csvApplyRow = document.createElement('div');
  csvApplyRow.className = 'ed-chart-toolbar-row';
  const csvApplyBtn = document.createElement('button');
  csvApplyBtn.type = 'button';
  csvApplyBtn.className = 'ed-chart-btn primary ed-chart-csv-apply';
  csvApplyBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.5l3.2 3.2 6.4-6.8"/></svg><span>CSV/Excel-Daten übernehmen</span>';
  const csvHint = document.createElement('span');
  csvHint.style.cssText = 'font-size:11px; color:#94a3b8;';
  csvHint.textContent = 'Erkennt Tab, ; und , sowie 12,5 automatisch.';
  csvApplyRow.append(csvApplyBtn, csvHint);
  csvBox.append(csvTa, csvApplyRow);

  const gridWrap = document.createElement('div');
  gridWrap.className = 'ed-chart-grid-wrap';
  dataBox.append(dataLbl, gridToolRow, fxBar, csvBox, gridWrap);
  dataPane.appendChild(dataBox);

  // --- Rechte Spalte: Tool-Leiste & Live SVG ---
  const plotBar = document.createElement('div');
  plotBar.className = 'ed-chart-plot-bar';
  const clickModeBtn = document.createElement('button');
  clickModeBtn.type = 'button';
  clickModeBtn.className = 'ed-chart-btn' + (clickToAddEnabled ? ' active' : '');
  clickModeBtn.textContent = '✎ Klick auf Feld = neuer Punkt';
  clickModeBtn.style.display = draftKind === 'xyPlot' ? 'inline-flex' : 'none';
  clickModeBtn.style.flexShrink = '0';

  const plotHint = document.createElement('span');
  plotHint.style.cssText = 'font-size:11.5px; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; flex:1; min-width:0;';
  plotHint.textContent = draftKind === 'xyPlot'
    ? 'Punkte ziehen · Klick setzt Punkt · Rechtsklick löscht Punkt · Labels anklicken/ziehen'
    : (isPointDraggableKind(draftKind) ? 'Punkte/Balken ziehen · Zahlen-Labels anklicken (Position) oder ziehen' : 'Live-Vorschau');

  const coordBadge = document.createElement('span');
  coordBadge.className = 'ed-chart-coord-badge';
  coordBadge.textContent = 'Bereit';
  plotBar.append(clickModeBtn, plotHint, coordBadge);

  const svgHost = document.createElement('div');
  svgHost.className = 'ed-chart-live-svg';
  svgHost.dataset.chartAnimate = 'none';
  right.append(plotBar, svgHost);

  // --- Render- & Sync-Logik ---
  function getResolvedCfgForPreview() {
    const slideParams = {};
    (Array.isArray(slideModules) ? slideModules : []).forEach((m) => {
      if (m && m.type === 'paramControls' && Array.isArray(m.params)) {
        m.params.forEach((p) => {
          if (p && typeof p.name === 'string' && p.name && typeof p.value === 'number' && isFinite(p.value)) {
            slideParams[p.name] = p.value;
          }
        });
      }
    });
    let previewCfg = resolveChartEffectiveConfig(draftKind, draftCfg, { modules: slideModules, params: slideParams });
    if (dragLockAxes && draftKind === 'xyPlot') {
      previewCfg = deepClone(previewCfg);
      previewCfg.xAxis = Object.assign({}, previewCfg.xAxis || {}, {
        min: dragLockAxes.xMin,
        max: dragLockAxes.xMax
      });
      previewCfg.yAxis = Object.assign({}, previewCfg.yAxis || {}, {
        min: dragLockAxes.yMin,
        max: dragLockAxes.yMax
      });
    }
    return previewCfg;
  }

  function setActiveTab(tab) {
    const isDetails = tab === 'details';
    tabDataBtn.classList.toggle('active', !isDetails);
    tabDetailsBtn.classList.toggle('active', isDetails);
    dataPane.style.display = isDetails ? 'none' : 'flex';
    detailsPane.style.display = isDetails ? 'flex' : 'none';
  }
  tabDataBtn.addEventListener('click', () => setActiveTab('data'));
  tabDetailsBtn.addEventListener('click', () => setActiveTab('details'));

  function renderDetailsSection() {
    detailsPane.innerHTML = '';

    // 1. Globale Zahlen-Labels
    const lblBox = document.createElement('div');
    lblBox.className = 'ed-chart-section-box';
    const lblHead = document.createElement('div');
    lblHead.className = 'ed-chart-section-lbl';
    lblHead.textContent = 'Zahlen-Labels (Global)';
    lblBox.appendChild(lblHead);

    const gRow1 = document.createElement('div');
    gRow1.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:8px;';

    const mkField = (labelText, control) => {
      const wrap = document.createElement('div');
      wrap.style.cssText = 'display:flex; flex-direction:column; gap:3px;';
      const l = document.createElement('span');
      l.style.cssText = 'font-size:11px; color:var(--ui-mut, #94a3b8);';
      l.textContent = labelText;
      wrap.append(l, control);
      return wrap;
    };

    const showValsSel = document.createElement('select');
    showValsSel.className = 'ed-chart-sel';
    [
      ['', 'Auto (pro Serie)'],
      ['on', 'Alle anzeigen'],
      ['off', 'Alle ausblenden']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = txt;
      showValsSel.appendChild(o);
    });
    showValsSel.value = draftCfg.showVals === true ? 'on' : (draftCfg.showVals === false ? 'off' : '');
    showValsSel.addEventListener('change', () => {
      if (showValsSel.value === 'on') draftCfg.showVals = true;
      else if (showValsSel.value === 'off') draftCfg.showVals = false;
      else delete draftCfg.showVals;
      renderPreviewSvg();
    });

    const posSel = document.createElement('select');
    posSel.className = 'ed-chart-sel';
    [
      ['', 'Auto (kollisionsfrei)'],
      ['above', 'Darüber'],
      ['below', 'Darunter'],
      ['left', 'Links'],
      ['right', 'Rechts'],
      ['center', 'Auf Punkt']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = txt;
      posSel.appendChild(o);
    });
    posSel.value = draftCfg.labelPos || '';
    posSel.addEventListener('change', () => {
      if (posSel.value) draftCfg.labelPos = posSel.value;
      else delete draftCfg.labelPos;
      renderPreviewSvg();
    });

    gRow1.append(mkField('Sichtbarkeit', showValsSel), mkField('Standard-Position', posSel));
    lblBox.appendChild(gRow1);

    const gRow2 = document.createElement('div');
    gRow2.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:8px; align-items:end;';

    const fsSel = document.createElement('select');
    fsSel.className = 'ed-chart-sel';
    [
      ['', 'Standard'],
      ['11', 'Klein (11px)'],
      ['13', 'Kompakt (13px)'],
      ['15', 'Normal (15px)'],
      ['17', 'Groß (17px)'],
      ['20', 'Sehr groß (20px)']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = txt;
      fsSel.appendChild(o);
    });
    fsSel.value = draftCfg.labelFontSize ? String(draftCfg.labelFontSize) : '';
    fsSel.addEventListener('change', () => {
      if (fsSel.value) draftCfg.labelFontSize = Number(fsSel.value);
      else delete draftCfg.labelFontSize;
      renderPreviewSvg();
    });

    const resetAllBtn = document.createElement('button');
    resetAllBtn.type = 'button';
    resetAllBtn.className = 'ed-chart-btn';
    resetAllBtn.textContent = '↺ Alle Labels zurücksetzen';
    resetAllBtn.addEventListener('click', () => {
      delete draftCfg.labelOffsets;
      delete draftCfg.hiddenLabels;
      delete draftCfg.labelPositions;
      renderDetailsSection();
      renderPreviewSvg();
    });

    gRow2.append(mkField('Schriftgröße', fsSel), resetAllBtn);
    lblBox.appendChild(gRow2);
    detailsPane.appendChild(lblBox);

    // 2. Darstellung & Achsen
    const dispBox = document.createElement('div');
    dispBox.className = 'ed-chart-section-box';
    const dispHead = document.createElement('div');
    dispHead.className = 'ed-chart-section-lbl';
    dispHead.textContent = 'Darstellung & Achsen';
    dispBox.appendChild(dispHead);

    const titleInp = document.createElement('input');
    titleInp.type = 'text';
    titleInp.className = 'ed-chart-inp';
    titleInp.placeholder = 'Optionaler Diagrammtitel';
    titleInp.value = draftCfg.title || '';
    titleInp.addEventListener('input', () => {
      if (titleInp.value) draftCfg.title = titleInp.value;
      else delete draftCfg.title;
      renderPreviewSvg();
    });
    dispBox.appendChild(mkField('Titel', titleInp));

    const dRow = document.createElement('div');
    dRow.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:8px;';

    const legSel = document.createElement('select');
    legSel.className = 'ed-chart-sel';
    [
      ['bottom', 'Unten'],
      ['top', 'Oben'],
      ['left', 'Links'],
      ['right', 'Rechts'],
      ['none', 'Ausblenden']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = txt;
      legSel.appendChild(o);
    });
    legSel.value = draftCfg.legend === false ? 'none' : (draftCfg.legendPos || 'bottom');
    legSel.addEventListener('change', () => {
      if (legSel.value === 'none') {
        draftCfg.legend = false;
        draftCfg.legendPos = 'none';
      } else {
        delete draftCfg.legend;
        draftCfg.legendPos = legSel.value;
      }
      renderPreviewSvg();
    });

    const animSel = document.createElement('select');
    animSel.className = 'ed-chart-sel';
    [
      ['', 'Standard (Deck)'],
      ['on', 'Ein'],
      ['off', 'Aus']
    ].forEach(([val, txt]) => {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = txt;
      animSel.appendChild(o);
    });
    animSel.value = draftCfg.animate === true ? 'on' : (draftCfg.animate === false ? 'off' : '');
    animSel.addEventListener('change', () => {
      if (animSel.value === 'on') draftCfg.animate = true;
      else if (animSel.value === 'off') draftCfg.animate = false;
      else delete draftCfg.animate;
    });

    dRow.append(mkField('Legende', legSel), mkField('Animation', animSel));
    dispBox.appendChild(dRow);
    detailsPane.appendChild(dispBox);

    // 2b. Universelles Achsen- & Skalen-Panel (fuer alle kartesischen Diagramme)
    const isCartesianKind = ['bar', 'stackedBar', 'groupedBars', 'line', 'lineMulti', 'area', 'comboBarLine', 'combo', 'xyPlot'].includes(draftKind);
    if (isCartesianKind) {
      const axisBox = document.createElement('div');
      axisBox.className = 'ed-chart-section-box';
      const axHead = document.createElement('div');
      axHead.className = 'ed-chart-section-lbl';
      axHead.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:6px;';
      const axTitle = document.createElement('span');
      axTitle.textContent = 'Achsen & Skala';
      const axBtns = document.createElement('span');
      axBtns.style.cssText = 'display:inline-flex; gap:4px; align-items:center;';
      const zeroMinBtn = document.createElement('button');
      zeroMinBtn.type = 'button';
      zeroMinBtn.className = `ed-chart-btn${Number(draftCfg.yMin) === 0 ? ' active' : ''}`;
      zeroMinBtn.style.cssText = 'font-size:10.5px; padding:2px 6px;';
      zeroMinBtn.textContent = 'Ab 0';
      zeroMinBtn.title = 'Y-Achse fest bei 0 starten (keine negativen Werte)';
      zeroMinBtn.addEventListener('click', () => {
        draftCfg.yMin = 0;
        renderDetailsSection();
        renderPreviewSvg();
      });
      const axResetBtn = document.createElement('button');
      axResetBtn.type = 'button';
      axResetBtn.className = 'ed-chart-btn';
      axResetBtn.style.cssText = 'font-size:10.5px; padding:2px 6px;';
      axResetBtn.textContent = '↺ Auto-Skala';
      axResetBtn.title = 'Manuelle Min/Max/Schrittweite zurücksetzen';
      axResetBtn.addEventListener('click', () => {
        ['yMin', 'yMax', 'yStep', 'y2Min', 'y2Max', 'y2Step', 'xMin', 'xMax', 'min', 'max', 'maxBar', 'maxLine', 'minLeft', 'maxLeft', 'minRight', 'maxRight'].forEach((k) => {
          delete draftCfg[k];
        });
        renderDetailsSection();
        renderPreviewSvg();
      });
      axBtns.append(zeroMinBtn, axResetBtn);
      axHead.append(axTitle, axBtns);
      axisBox.appendChild(axHead);

      const mkNumOpt = (lbl, key, fallbackKey) => {
        const inp = document.createElement('input');
        inp.type = 'number';
        inp.step = 'any';
        inp.className = 'ed-chart-inp';
        inp.placeholder = 'Auto';
        const curV = draftCfg[key] ?? (fallbackKey ? draftCfg[fallbackKey] : undefined);
        inp.value = curV != null && curV !== '' ? String(curV) : '';
        inp.addEventListener('input', () => {
          if (inp.value === '') {
            delete draftCfg[key];
            if (fallbackKey) delete draftCfg[fallbackKey];
          } else if (isFinite(Number(inp.value))) {
            draftCfg[key] = Number(inp.value);
          }
          renderPreviewSvg();
        });
        return mkField(lbl, inp);
      };

      const mkTxtOpt = (lbl, key, ph) => {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'ed-chart-inp';
        inp.placeholder = ph;
        inp.value = draftCfg[key] != null ? String(draftCfg[key]) : '';
        inp.addEventListener('input', () => {
          if (!inp.value.trim()) delete draftCfg[key];
          else draftCfg[key] = inp.value;
          renderPreviewSvg();
        });
        return mkField(lbl, inp);
      };

      const yRow1 = document.createElement('div');
      yRow1.style.cssText = 'display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;';
      yRow1.append(
        mkNumOpt('Min Y', 'yMin', 'min'),
        mkNumOpt('Max Y', 'yMax', 'max'),
        mkNumOpt('Schritt (Step)', 'yStep')
      );
      axisBox.appendChild(yRow1);

      const axLblRow = document.createElement('div');
      axLblRow.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;';
      axLblRow.append(
        mkTxtOpt('Titel Y-Achse', 'yLabel', 'z. B. TEUR'),
        mkTxtOpt('Titel X-Achse', 'xLabel', 'z. B. Periode')
      );
      axisBox.appendChild(axLblRow);

      if (draftKind === 'xyPlot') {
        const xRow = document.createElement('div');
        xRow.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;';
        xRow.append(mkNumOpt('Min X', 'xMin'), mkNumOpt('Max X', 'xMax'));
        axisBox.appendChild(xRow);
      }

      const hasRightAxis = draftKind === 'comboBarLine'
        || (draftKind === 'combo' && Array.isArray(draftCfg.series) && draftCfg.series.some((s) => s && s.axis === 'right'));
      if (hasRightAxis) {
        const y2Row = document.createElement('div');
        y2Row.style.cssText = 'display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px; margin-top:6px;';
        y2Row.append(
          mkNumOpt('Min Y2 (Rechts)', 'y2Min', 'minRight'),
          mkNumOpt('Max Y2 (Rechts)', 'y2Max', 'maxRight'),
          mkTxtOpt('Titel Y2', 'y2Label', 'z. B. %')
        );
        axisBox.appendChild(y2Row);
      }

      const gridRow = document.createElement('label');
      gridRow.style.cssText = 'display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ui-muted, #94a3b8); margin-top:6px; cursor:pointer;';
      const gridChk = document.createElement('input');
      gridChk.type = 'checkbox';
      gridChk.checked = draftCfg.yGrid !== false;
      gridChk.addEventListener('change', () => {
        if (gridChk.checked) delete draftCfg.yGrid;
        else draftCfg.yGrid = false;
        renderPreviewSvg();
      });
      gridRow.append(gridChk, document.createTextNode('Horizontale Gitterlinien anzeigen'));
      axisBox.appendChild(gridRow);

      detailsPane.appendChild(axisBox);
    }

    // 3. Einzelne Zahlen-Labels pro Datenpunkt (alle kartesischen Typen inkl. comboBarLine & bar/line)
    const perLabelSeries = Array.isArray(draftCfg.series) && draftCfg.series.length > 0
      ? draftCfg.series
      : (draftKind === 'comboBarLine' && (draftCfg.bars || draftCfg.line)
          ? [
              ...(draftCfg.bars ? [{ name: draftCfg.bars.name || 'Balken', values: draftCfg.bars.values || [] }] : []),
              ...(draftCfg.line ? [{ name: draftCfg.line.name || 'Linie', values: draftCfg.line.values || [] }] : [])
            ]
          : (Array.isArray(draftCfg.data) && draftCfg.data.length > 0
              ? [{ name: draftCfg.title || 'Werte', values: draftCfg.data.map((d) => d?.value ?? d?.v ?? 0) }]
              : []));

    if (draftKind === 'bar' && Array.isArray(draftCfg.data) && draftCfg.data.length > 0) {
      const barSplitBox = document.createElement('div');
      barSplitBox.className = 'ed-chart-section-box';
      const bsHead = document.createElement('div');
      bsHead.className = 'ed-chart-section-lbl';
      bsHead.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:6px;';
      const bsTitle = document.createElement('span');
      bsTitle.textContent = 'Balken-Farben & 2-Gruppen-Teilung (Split-Bar)';
      const resetColsBtn = document.createElement('button');
      resetColsBtn.type = 'button';
      resetColsBtn.className = 'ed-chart-btn';
      resetColsBtn.style.cssText = 'font-size:10.5px; padding:2px 6px;';
      resetColsBtn.textContent = '↺ Theme-Farben';
      resetColsBtn.title = 'Einzelne Balkenfarben zurücksetzen und Theme-Palette nutzen';
      resetColsBtn.addEventListener('click', () => {
        delete draftCfg.color;
        delete draftCfg.colors;
        delete draftCfg.highlightColor;
        draftCfg.data.forEach((item) => {
          if (item && typeof item === 'object') {
            delete item.color;
            delete item.highlight;
          }
        });
        renderDetailsSection();
        renderPreviewSvg();
      });
      bsHead.append(bsTitle, resetColsBtn);
      barSplitBox.appendChild(bsHead);

      const modeSel = document.createElement('select');
      modeSel.className = 'ed-chart-sel';
      modeSel.style.marginBottom = '6px';
      [
        ['uniform', 'Einheitlich (Theme-Hauptfarbe)'],
        ['shades', 'Abgestuft (Monochrom)'],
        ['palette', 'Theme-Palette (Mehrfarbig)']
      ].forEach(([val, lbl]) => {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = lbl;
        modeSel.appendChild(o);
      });
      modeSel.value = draftCfg.colorMode === 'shades' || draftCfg.colorMode === 'palette' ? draftCfg.colorMode : 'uniform';
      modeSel.addEventListener('change', () => {
        draftCfg.colorMode = modeSel.value;
        renderPreviewSvg();
      });
      barSplitBox.appendChild(mkField('Farbgebung (Theme)', modeSel));

      const swatchRow = document.createElement('div');
      swatchRow.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:5px; margin:4px 0 8px;';
      const swatchLbl = document.createElement('span');
      swatchLbl.style.cssText = 'font-size:11px; color:var(--ui-muted, #94a3b8); margin-right:2px;';
      swatchLbl.textContent = 'Basis:';
      swatchRow.appendChild(swatchLbl);
      [
        ['', 'Theme', 'var(--chart1, #8c8e90)'],
        ['#8c8e90', 'Grau', '#8c8e90'],
        ['#111315', 'Schwarz', '#111315'],
        ['#0f766e', 'Petrol', '#0f766e'],
        ['#1d4ed8', 'Blau', '#1d4ed8'],
        ['#15803d', 'Grün', '#15803d'],
        ['#d97706', 'Amber', '#d97706'],
        ['#dc2626', 'Rot', '#dc2626']
      ].forEach(([hex, titleTxt, bgCss]) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.title = `Alle Balken: ${titleTxt}`;
        sw.style.cssText = `width:18px; height:18px; border-radius:4px; border:1px solid rgba(255,255,255,0.28); background:${bgCss}; cursor:pointer; padding:0;`;
        sw.addEventListener('click', () => {
          if (!hex) delete draftCfg.color;
          else draftCfg.color = hex;
          renderPreviewSvg();
        });
        swatchRow.appendChild(sw);
      });
      const basePick = document.createElement('input');
      basePick.type = 'color';
      basePick.title = 'Eigene Basis-Farbe wählen';
      basePick.style.cssText = 'width:22px; height:20px; padding:0; border:none; background:none; cursor:pointer;';
      basePick.value = /^#[0-9a-f]{6}$/i.test(String(draftCfg.color || '')) ? draftCfg.color : '#8c8e90';
      basePick.addEventListener('input', () => {
        draftCfg.color = basePick.value;
        renderPreviewSvg();
      });
      const hlLbl = document.createElement('span');
      hlLbl.style.cssText = 'font-size:11px; color:var(--ui-muted, #94a3b8); margin-left:6px;';
      hlLbl.textContent = '★:';
      const hlPick = document.createElement('input');
      hlPick.type = 'color';
      hlPick.title = 'Highlight-Farbe für ★-Balken';
      hlPick.style.cssText = 'width:22px; height:20px; padding:0; border:none; background:none; cursor:pointer;';
      hlPick.value = /^#[0-9a-f]{6}$/i.test(String(draftCfg.highlightColor || '')) ? draftCfg.highlightColor : '#111315';
      hlPick.addEventListener('input', () => {
        draftCfg.highlightColor = hlPick.value;
        renderPreviewSvg();
      });
      swatchRow.append(basePick, hlLbl, hlPick);
      barSplitBox.appendChild(swatchRow);

      draftCfg.data.forEach((d, bi) => {
        if (!d || typeof d !== 'object') return;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex; align-items:center; gap:6px; padding:3px 0; border-bottom:1px solid rgba(255,255,255,0.05);';
        const lbl = document.createElement('span');
        lbl.style.cssText = 'flex:1; font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
        lbl.textContent = String(d.label ?? `Balken ${bi + 1}`);

        const starBtn = document.createElement('button');
        starBtn.type = 'button';
        starBtn.className = `ed-chart-btn${d.highlight ? ' active' : ''}`;
        starBtn.style.cssText = 'padding:1px 6px; font-size:11px; line-height:1.2;';
        starBtn.title = 'Diesen Balken hervorheben (★)';
        starBtn.textContent = '★';
        starBtn.addEventListener('click', () => {
          d.highlight = !d.highlight;
          if (d.highlight) delete d.color;
          starBtn.classList.toggle('active', Boolean(d.highlight));
          renderPreviewSvg();
        });

        const col1 = document.createElement('input');
        col1.type = 'color';
        col1.title = 'Eigene Balkenfarbe';
        col1.style.cssText = 'width:24px; height:22px; padding:0; border:none; background:none; cursor:pointer;';
        col1.value = /^#[0-9a-f]{6}$/i.test(String(d.color || '')) ? d.color : '#8c8e90';
        col1.addEventListener('input', () => {
          d.color = col1.value;
          delete d.highlight;
          starBtn.classList.remove('active');
          renderPreviewSvg();
        });

        const spInp = document.createElement('input');
        spInp.type = 'number';
        spInp.className = 'ed-chart-inp';
        spInp.style.cssText = 'width:68px; padding:2px 5px; font-size:11px;';
        spInp.placeholder = '+ Teil 2';
        spInp.title = 'Optionaler 2. Gruppen-Wert (teilt den Balken zweifarbig)';
        spInp.value = d.splitValue != null ? String(d.splitValue) : '';
        spInp.addEventListener('input', () => {
          if (spInp.value === '' || Number(spInp.value) <= 0) {
            delete d.splitValue;
            delete d.splitColor;
          } else {
            d.splitValue = Number(spInp.value);
            if (!d.splitColor) d.splitColor = col2.value;
          }
          renderPreviewSvg();
        });

        const col2 = document.createElement('input');
        col2.type = 'color';
        col2.title = 'Farbe 2. Gruppe';
        col2.style.cssText = 'width:24px; height:22px; padding:0; border:none; background:none; cursor:pointer;';
        col2.value = /^#[0-9a-f]{6}$/i.test(String(d.splitColor || '')) ? d.splitColor : '#fbbf24';
        col2.addEventListener('input', () => {
          d.splitColor = col2.value;
          if (d.splitValue == null) {
            const baseV = Number(d.value ?? d.v) || 10;
            d.splitValue = Math.round(baseV * 0.5);
            spInp.value = String(d.splitValue);
          }
          renderPreviewSvg();
        });

        row.append(lbl, starBtn, col1, spInp, col2);
        barSplitBox.appendChild(row);
      });
      detailsPane.appendChild(barSplitBox);
    }

    if (perLabelSeries.length > 0) {
      const ptBox = document.createElement('div');
      ptBox.className = 'ed-chart-section-box';
      const ptHead = document.createElement('div');
      ptHead.className = 'ed-chart-section-lbl';
      ptHead.textContent = 'Einzelne Zahlen-Labels (Sichtbar / Position)';
      ptBox.appendChild(ptHead);

      const cats = Array.isArray(draftCfg.categories) ? draftCfg.categories
        : (Array.isArray(draftCfg.labels) ? draftCfg.labels
          : (Array.isArray(draftCfg.data) ? draftCfg.data.map((d) => d?.label ?? '') : []));
      const posOpts = [
        ['', 'Std'],
        ['above', '↑ Oben'],
        ['below', '↓ Unten'],
        ['left', '← Links'],
        ['right', '→ Rechts'],
        ['center', '● Punkt']
      ];

      perLabelSeries.forEach((s, si) => {
        const sLbl = document.createElement('div');
        sLbl.style.cssText = 'font-size:11.5px; font-weight:700; color:var(--ui-txt-strong, #f8fafc); margin-top:4px;';
        sLbl.textContent = s.name || `Serie ${si + 1}`;
        ptBox.appendChild(sLbl);

        const vals = Array.isArray(s.values) ? s.values : [];
        vals.forEach((v, ci) => {
          const key = `${si}:${ci}`;
          const row = document.createElement('div');
          row.style.cssText = 'display:flex; align-items:center; gap:6px; padding:2px 0; border-bottom:1px solid rgba(255,255,255,0.05);';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !(draftCfg.hiddenLabels && draftCfg.hiddenLabels[key]);
          cb.title = 'Label anzeigen';
          cb.addEventListener('change', () => {
            if (!draftCfg.hiddenLabels || typeof draftCfg.hiddenLabels !== 'object') draftCfg.hiddenLabels = {};
            if (cb.checked) delete draftCfg.hiddenLabels[key];
            else draftCfg.hiddenLabels[key] = true;
            if (Object.keys(draftCfg.hiddenLabels).length === 0) delete draftCfg.hiddenLabels;
            renderPreviewSvg();
          });

          const txt = document.createElement('span');
          txt.style.cssText = 'flex:1; font-size:11.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
          txt.textContent = `${cats[ci] ?? `#${ci + 1}`}: ${v ?? ''}`;

          const sel = document.createElement('select');
          sel.className = 'ed-chart-sel';
          sel.style.cssText = 'width:92px; padding:2px 4px; font-size:11px;';
          const curP = (draftCfg.labelPositions && draftCfg.labelPositions[key]) || '';
          posOpts.forEach(([val, label]) => {
            const o = document.createElement('option');
            o.value = val;
            o.textContent = label;
            if (val === curP) o.selected = true;
            sel.appendChild(o);
          });
          sel.addEventListener('change', () => {
            if (!draftCfg.labelPositions || typeof draftCfg.labelPositions !== 'object') draftCfg.labelPositions = {};
            if (sel.value) draftCfg.labelPositions[key] = sel.value;
            else delete draftCfg.labelPositions[key];
            if (Object.keys(draftCfg.labelPositions).length === 0) delete draftCfg.labelPositions;
            renderPreviewSvg();
          });

          row.append(cb, txt, sel);
          if ((draftCfg.labelOffsets && draftCfg.labelOffsets[key]) || curP) {
            const rst = document.createElement('button');
            rst.type = 'button';
            rst.className = 'ed-chart-btn';
            rst.style.cssText = 'padding:1px 5px; font-size:11px;';
            rst.textContent = '↺';
            rst.title = 'Position/Offset zurücksetzen';
            rst.addEventListener('click', () => {
              if (draftCfg.labelOffsets) delete draftCfg.labelOffsets[key];
              if (draftCfg.labelPositions) delete draftCfg.labelPositions[key];
              renderDetailsSection();
              renderPreviewSvg();
            });
            row.appendChild(rst);
          }
          ptBox.appendChild(row);
        });
      });
      detailsPane.appendChild(ptBox);
    }
  }

  function renderPreviewSvg() {
    svgHost.innerHTML = '';
    try {
      const svg = chart(draftKind, getResolvedCfgForPreview());
      svgHost.appendChild(svg);
    } catch (err) {
      const errDiv = document.createElement('div');
      errDiv.style.color = '#f87171';
      errDiv.textContent = 'Render-Fehler: ' + err.message;
      svgHost.appendChild(errDiv);
    }
  }

  function renderFormulaSection() {
    if (draftKind !== 'xyPlot') return;
    formulaBox.innerHTML = '';
    const fLbl = document.createElement('div');
    fLbl.className = 'ed-chart-section-lbl';
    fLbl.textContent = 'Formeln f(x) & Analyse-Optionen';
    formulaBox.appendChild(fLbl);

    if (!Array.isArray(draftCfg.series)) draftCfg.series = [];
    const formulaList = draftCfg.series
      .map((s, idx) => ({ s, idx }))
      .filter((it) => it.s && (it.s.mode === 'formula' || typeof it.s.expr === 'string' || typeof it.s.formula === 'string'));

    formulaList.forEach(({ s }) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex; flex-direction:column; gap:4px; background:var(--ui-bg, #09101f); padding:6px 8px; border-radius:6px; border:1px solid var(--ui-border, #1e293b);';
      const topR = document.createElement('div');
      topR.className = 'ed-chart-toolbar-row';

      const fInp = document.createElement('input');
      fInp.type = 'text';
      fInp.className = 'ed-chart-inp ed-chart-formula-inp';
      fInp.style.flex = '1';
      fInp.value = String(s.expr ?? s.formula ?? '');
      fInp.placeholder = 'z. B. a * sin(b * x) + c';

      const areaChkLbl = document.createElement('label');
      areaChkLbl.style.cssText = 'font-size:11px; display:inline-flex; align-items:center; gap:4px; cursor:pointer;';
      const areaChk = document.createElement('input');
      areaChk.type = 'checkbox';
      areaChk.checked = Boolean(s.area);
      areaChk.addEventListener('change', () => {
        s.area = areaChk.checked;
        renderPreviewSvg();
      });
      areaChkLbl.append(areaChk, 'Fläche');

      const rmF = document.createElement('button');
      rmF.type = 'button';
      rmF.className = 'ed-chart-btn danger';
      rmF.textContent = '×';
      rmF.title = 'Formel entfernen';
      rmF.addEventListener('click', () => {
        const realIdx = draftCfg.series.indexOf(s);
        if (realIdx >= 0) draftCfg.series.splice(realIdx, 1);
        renderFormulaSection();
        renderPreviewSvg();
      });

      const errEl = document.createElement('div');
      errEl.className = 'ed-chart-formula-err';

      fInp.addEventListener('input', () => {
        s.expr = fInp.value;
        delete s.formula;
        const chk = validateMathExpr(fInp.value);
        errEl.textContent = chk.ok ? '' : chk.error;
        if (chk.ok) {
          if (!draftCfg.params || typeof draftCfg.params !== 'object') draftCfg.params = {};
          chk.params.forEach((p) => {
            if (draftCfg.params[p] == null) draftCfg.params[p] = 1;
          });
        }
        renderPreviewSvg();
      });

      topR.append(fInp, areaChkLbl, rmF);
      row.append(topR, errEl);
      formulaBox.appendChild(row);
    });

    const dataSeriesFirst = draftCfg.series.find((s) => s && s.mode !== 'formula' && typeof s.expr !== 'string');
    const actRow = document.createElement('div');
    actRow.className = 'ed-chart-toolbar-row';

    const addFBtn = document.createElement('button');
    addFBtn.type = 'button';
    addFBtn.className = 'ed-chart-btn';
    addFBtn.textContent = '+ Formel f(x)';
    addFBtn.addEventListener('click', () => {
      draftCfg.series.push({
        name: `f${draftCfg.series.length + 1}(x)`,
        mode: 'formula',
        expr: '0.5 * x',
        color: '#34d399'
      });
      renderFormulaSection();
      renderPreviewSvg();
    });
    actRow.appendChild(addFBtn);

    if (dataSeriesFirst) {
      const regLbl = document.createElement('label');
      regLbl.style.cssText = 'font-size:11.5px; display:inline-flex; align-items:center; gap:4px; cursor:pointer;';
      const regChk = document.createElement('input');
      regChk.type = 'checkbox';
      regChk.checked = Boolean(dataSeriesFirst.regression);
      regChk.addEventListener('change', () => {
        dataSeriesFirst.regression = regChk.checked;
        renderPreviewSvg();
      });
      regLbl.append(regChk, 'Trendlinie (R²)');

      const smLbl = document.createElement('label');
      smLbl.style.cssText = 'font-size:11.5px; display:inline-flex; align-items:center; gap:4px; cursor:pointer;';
      const smChk = document.createElement('input');
      smChk.type = 'checkbox';
      smChk.checked = Boolean(dataSeriesFirst.smooth);
      smChk.addEventListener('change', () => {
        dataSeriesFirst.smooth = smChk.checked;
        if (smChk.checked && dataSeriesFirst.mode === 'scatter') dataSeriesFirst.mode = 'line';
        renderPreviewSvg();
      });
      smLbl.append(smChk, 'Spline glätten');

      const xyStyleSel = document.createElement('select');
      xyStyleSel.className = 'ed-chart-sel';
      xyStyleSel.dataset.overlayLineStyle = '1';
      xyStyleSel.title = 'Linienstil der Hauptserie';
      xyStyleSel.style.cssText = 'width:auto; padding:2px 5px; font-size:11px;';
      CHART_LINE_STYLES.forEach((st) => {
        const o = document.createElement('option');
        o.value = st.id;
        o.textContent = `${st.short} ${st.name}`;
        xyStyleSel.appendChild(o);
      });
      xyStyleSel.value = resolveLineStyle(dataSeriesFirst);
      xyStyleSel.addEventListener('change', () => {
        if (xyStyleSel.value === 'solid') {
          delete dataSeriesFirst.lineStyle;
          delete dataSeriesFirst.dashed;
        } else {
          dataSeriesFirst.lineStyle = xyStyleSel.value;
          if (xyStyleSel.value === 'dashed') dataSeriesFirst.dashed = true;
          else delete dataSeriesFirst.dashed;
        }
        renderPreviewSvg();
      });

      actRow.append(regLbl, smLbl, xyStyleSel);
    }

    formulaBox.appendChild(actRow);
  }

  function syncGridHistoryButtons() {
    const isLinked = draftCfg.source?.type === 'table';
    undoGridBtn.disabled = isLinked || gridUndoStack.length === 0;
    redoGridBtn.disabled = isLinked || gridRedoStack.length === 0;
  }

  function commitGridHistorySnapshot() {
    if (isRestoringGridHistory) return;
    const curJson = JSON.stringify({ headers: gridState.headers, rows: gridState.rows });
    if (curJson === lastCommittedGridJson) return;
    gridUndoStack.push(lastCommittedGridJson);
    if (gridUndoStack.length > 60) gridUndoStack.shift();
    gridRedoStack.length = 0;
    lastCommittedGridJson = curJson;
    syncGridHistoryButtons();
  }

  function applyGridStateToDraft(opts = {}) {
    if (opts.recordHistory) commitGridHistorySnapshot();
    lastEvalGrid = evaluateSheetGrid(gridState.headers, gridState.rows);
    const formulas = {};
    gridState.rows.forEach((r, ri) => {
      (r || []).forEach((cellVal, ci) => {
        if (typeof cellVal === 'string' && cellVal.trim().startsWith('=')) {
          formulas[`${ri}:${ci}`] = cellVal.trim();
        }
      });
    });
    if (Object.keys(formulas).length) draftCfg.gridFormulas = formulas;
    else delete draftCfg.gridFormulas;
    draftCfg = applyTabularDataToChartCfg(draftKind, draftCfg, gridState.headers, lastEvalGrid.valuesRows, {
      preserveFormulas: true
    });
    renderPreviewSvg();
  }

  function restoreGridHistorySnapshot(jsonStr) {
    isRestoringGridHistory = true;
    try {
      const snap = JSON.parse(jsonStr);
      gridState = {
        headers: Array.isArray(snap.headers) ? snap.headers.map(String) : [],
        rows: Array.isArray(snap.rows) ? snap.rows.map((r) => (Array.isArray(r) ? r.map(String) : [])) : []
      };
      lastCommittedGridJson = jsonStr;
      applyGridStateToDraft();
      renderGridTable();
      renderDetailsSection();
      renderFormulaSection();
      renderComboLayerSection();
    } finally {
      isRestoringGridHistory = false;
      syncGridHistoryButtons();
    }
  }

  function undoGrid() {
    if (draftCfg.source?.type === 'table') return;
    const curJson = JSON.stringify({ headers: gridState.headers, rows: gridState.rows });
    if (curJson !== lastCommittedGridJson) {
      gridRedoStack.push(curJson);
      restoreGridHistorySnapshot(lastCommittedGridJson);
      return;
    }
    if (!gridUndoStack.length) return;
    const prevJson = gridUndoStack.pop();
    gridRedoStack.push(lastCommittedGridJson);
    restoreGridHistorySnapshot(prevJson);
  }

  function redoGrid() {
    if (draftCfg.source?.type === 'table' || !gridRedoStack.length) return;
    const nextJson = gridRedoStack.pop();
    gridUndoStack.push(lastCommittedGridJson);
    restoreGridHistorySnapshot(nextJson);
  }

  function importRawCsvText(text) {
    const parsed = parseDelimitedChartData(text);
    if (!parsed.rows.length) return;
    delete draftCfg.source;
    srcSel.value = '';
    gridState = { headers: parsed.headers, rows: parsed.rows };
    commitGridHistorySnapshot();
    draftCfg = applyTabularDataToChartCfg(draftKind, draftCfg, gridState.headers, gridState.rows, {
      preserveFormulas: true,
      setAxisLabels: true
    });
    renderGridTable();
    renderFormulaSection();
    renderComboLayerSection();
    renderPreviewSvg();
  }

  const COMBO_UPGRADEABLE_KINDS = new Set(['bar', 'stackedBar', 'groupedBars', 'line', 'lineMulti', 'area', 'comboBarLine']);
  const COMBO_LAYER_TYPES = [
    ['bar', 'Balken'],
    ['stackedBar', 'Gestapelt'],
    ['shareBar', 'Davon (Anteil)'],
    ['line', 'Linie'],
    ['area', 'Fläche'],
    ['step', 'Stufen'],
    ['scatter', 'Punkte']
  ];
  const COMBO_COLOR_OPTS = [
    ['#38bdf8', 'Blau'],
    ['#fbbf24', 'Amber'],
    ['#34d399', 'Grün'],
    ['#c084fc', 'Lila'],
    ['#f87171', 'Rot'],
    ['#a3e635', 'Lime']
  ];

  function renderComboLayerSection() {
    comboLayerBox.innerHTML = '';
    if (draftKind !== 'combo') {
      if (COMBO_UPGRADEABLE_KINDS.has(draftKind)) {
        comboLayerBox.style.display = 'flex';
        if (['line', 'comboBarLine', 'lineMulti', 'area'].includes(draftKind)) {
          const styleLbl = document.createElement('div');
          styleLbl.className = 'ed-chart-section-lbl';
          styleLbl.textContent = 'Linienstil & Stärke';
          comboLayerBox.appendChild(styleLbl);

          const targets = draftKind === 'comboBarLine'
            ? [draftCfg.line || (draftCfg.line = { name: 'Linie', values: [] })]
            : ((draftKind === 'lineMulti' || draftKind === 'area') && Array.isArray(draftCfg.series) && draftCfg.series.length
              ? draftCfg.series
              : [draftCfg]);

          targets.forEach((tObj, ti) => {
            const sRow = document.createElement('div');
            sRow.className = 'ed-chart-toolbar-row';
            if (targets.length > 1) {
              const nm = document.createElement('span');
              nm.style.cssText = 'font-size:11px; color:#cbd5e1; min-width:68px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;';
              nm.textContent = tObj.name || `Linie ${ti + 1}`;
              sRow.appendChild(nm);
            }
            const stSel = document.createElement('select');
            stSel.className = 'ed-chart-sel';
            stSel.dataset.overlayLineStyle = String(ti);
            stSel.style.cssText = 'width:auto; padding:2px 5px; font-size:11px;';
            CHART_LINE_STYLES.forEach((st) => {
              const o = document.createElement('option');
              o.value = st.id;
              o.textContent = `${st.short} ${st.name}`;
              stSel.appendChild(o);
            });
            stSel.value = resolveLineStyle(tObj);
            stSel.addEventListener('change', () => {
              if (stSel.value === 'solid') {
                delete tObj.lineStyle;
                delete tObj.dashed;
              } else {
                tObj.lineStyle = stSel.value;
                if (stSel.value === 'dashed') tObj.dashed = true;
                else delete tObj.dashed;
              }
              renderPreviewSvg();
            });

            const wSel = document.createElement('select');
            wSel.className = 'ed-chart-sel';
            wSel.style.cssText = 'width:auto; padding:2px 4px; font-size:11px;';
            [['2', '2px'], ['3.2', '3px'], ['5', '5px'], ['7', '7px']].forEach(([v, t]) => {
              const o = document.createElement('option');
              o.value = v;
              o.textContent = t;
              wSel.appendChild(o);
            });
            const curW = Number(tObj.w);
            wSel.value = Number.isFinite(curW) && curW > 0
              ? (['2', '3.2', '5', '7'].find((v) => Math.abs(Number(v) - curW) < 0.5) || '3.2')
              : '3.2';
            wSel.addEventListener('change', () => {
              tObj.w = Number(wSel.value) || 3.2;
              renderPreviewSvg();
            });

            const smBtn = document.createElement('button');
            smBtn.type = 'button';
            smBtn.className = 'ed-chart-btn' + (tObj.smooth ? ' active' : '');
            smBtn.style.cssText = 'padding:2px 6px; font-size:11px;';
            smBtn.textContent = '∿ Glatt';
            smBtn.addEventListener('click', () => {
              tObj.smooth = !tObj.smooth;
              smBtn.classList.toggle('active', Boolean(tObj.smooth));
              renderPreviewSvg();
            });

            sRow.append(stSel, wSel, smBtn);
            comboLayerBox.appendChild(sRow);
          });
        }

        const lbl = document.createElement('div');
        lbl.className = 'ed-chart-section-lbl';
        lbl.textContent = 'Modulare Kombi-Layer';
        const upgBtn = document.createElement('button');
        upgBtn.type = 'button';
        upgBtn.className = 'ed-chart-btn primary ed-chart-upgrade-combo';
        upgBtn.textContent = '+ Als Kombi-Chart erweitern (Balken + Linien mischen)';
        upgBtn.addEventListener('click', () => {
          draftCfg = adaptChartConfig(draftKind, draftCfg, 'combo');
          draftKind = 'combo';
          gridState = chartCfgToTabularGrid(draftKind, draftCfg);
          syncDraftKindUi();
          renderGridTable();
          renderComboLayerSection();
          renderPreviewSvg();
        });
        comboLayerBox.append(lbl, upgBtn);
      } else {
        comboLayerBox.style.display = 'none';
      }
      return;
    }

    comboLayerBox.style.display = 'flex';
    const lbl = document.createElement('div');
    lbl.className = 'ed-chart-section-lbl';
    lbl.textContent = 'Kombi-Layer (Balken, Linien, Flächen frei kombinieren)';
    comboLayerBox.appendChild(lbl);

    if (!Array.isArray(draftCfg.series)) draftCfg.series = [];
    const catCount = Math.max(1, (draftCfg.labels || draftCfg.categories || []).length || gridState.rows.length || 4);

    const addRow = document.createElement('div');
    addRow.className = 'ed-chart-toolbar-row';
    [
      ['bar', '+ Balken', 'left'],
      ['line', '+ Linie', 'right'],
      ['area', '+ Fläche', 'left'],
      ['stackedBar', '+ Stapel', 'left'],
      ['step', '+ Stufen', 'right'],
      ['scatter', '+ Punkte', 'right']
    ].forEach(([lType, lText, defAxis]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-chart-btn';
      btn.dataset.overlayAddLayer = lType;
      btn.textContent = lText;
      btn.addEventListener('click', () => {
        const idx = draftCfg.series.length;
        const pal = COMBO_COLOR_OPTS[idx % COMBO_COLOR_OPTS.length][0];
        const baseVal = defAxis === 'right' ? 18 : 65;
        const vals = Array.from({ length: catCount }, (_, i) => Math.round(baseVal + i * (defAxis === 'right' ? 4 : 15)));
        draftCfg.series.push({
          name: `${lText.replace('+ ', '')} ${idx + 1}`,
          type: lType,
          axis: defAxis,
          color: pal,
          showVals: true,
          values: vals
        });
        gridState = chartCfgToTabularGrid(draftKind, draftCfg);
        renderGridTable();
        renderComboLayerSection();
        renderPreviewSvg();
      });
      addRow.appendChild(btn);
    });
    comboLayerBox.appendChild(addRow);

    const listEl = document.createElement('div');
    listEl.style.cssText = 'display:flex; flex-direction:column; gap:6px; max-height:190px; overflow-y:auto;';
    draftCfg.series.forEach((ser, sIdx) => {
      const card = document.createElement('div');
      card.dataset.overlayComboLayer = String(sIdx);
      card.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:5px; padding:6px; border-radius:6px; background:var(--ui-bg, #09101f); border:1px solid var(--ui-border, #22304d);';

      const nameInp = document.createElement('input');
      nameInp.type = 'text';
      nameInp.className = 'ed-chart-inp';
      nameInp.style.cssText = 'flex:1 1 110px; min-width:90px; padding:3px 6px; font-size:11.5px;';
      nameInp.value = ser.name || `Layer ${sIdx + 1}`;
      nameInp.addEventListener('input', () => {
        ser.name = nameInp.value;
        if (gridState.headers[sIdx + 1] !== undefined) gridState.headers[sIdx + 1] = ser.name;
        renderGridTable();
        renderPreviewSvg();
      });

      const typeSel = document.createElement('select');
      typeSel.className = 'ed-chart-sel';
      typeSel.style.cssText = 'width:auto; padding:3px 5px; font-size:11.5px;';
      COMBO_LAYER_TYPES.forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        typeSel.appendChild(o);
      });
      typeSel.value = ser.type || 'bar';
      typeSel.addEventListener('change', () => {
        ser.type = typeSel.value;
        renderComboLayerSection();
        renderPreviewSvg();
      });

      const axisSel = document.createElement('select');
      axisSel.className = 'ed-chart-sel';
      axisSel.style.cssText = 'width:auto; padding:3px 5px; font-size:11.5px;';
      [['left', 'Y-Links'], ['right', 'Y-Rechts']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        axisSel.appendChild(o);
      });
      axisSel.value = ser.axis === 'right' ? 'right' : 'left';
      axisSel.addEventListener('change', () => {
        ser.axis = axisSel.value;
        renderPreviewSvg();
      });

      const colSel = document.createElement('select');
      colSel.className = 'ed-chart-sel';
      colSel.style.cssText = 'width:auto; padding:3px 5px; font-size:11.5px;';
      const themeColorOpts = [
        ['var(--chart1, var(--blue, #38bdf8))', 'Theme 1'],
        ['var(--chart2, var(--purple, #818cf8))', 'Theme 2'],
        ['var(--chart3, var(--green, #34d399))', 'Theme 3'],
        ['var(--chart4, var(--amber, #fbbf24))', 'Theme 4'],
        ...COMBO_COLOR_OPTS
      ];
      themeColorOpts.forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        colSel.appendChild(o);
      });
      const curCol = ser.color || themeColorOpts[sIdx % themeColorOpts.length][0];
      const matchedOpt = themeColorOpts.find(([v]) => v === curCol || (curCol.startsWith('var(--chart') && v.startsWith(curCol.slice(0, 12))));
      if (!matchedOpt) {
        const customOpt = document.createElement('option');
        customOpt.value = curCol;
        customOpt.textContent = /^#/.test(curCol) ? curCol : 'Eigene Farbe';
        colSel.appendChild(customOpt);
      }
      colSel.value = matchedOpt ? matchedOpt[0] : curCol;
      const colPick = document.createElement('input');
      colPick.type = 'color';
      colPick.title = 'Eigene Serienfarbe wählen';
      colPick.style.cssText = 'width:22px; height:22px; padding:0; border:none; background:none; cursor:pointer;';
      colPick.value = /^#[0-9a-f]{6}$/i.test(curCol) ? curCol : '#8c8e90';
      colPick.addEventListener('input', () => {
        ser.color = colPick.value;
        renderComboLayerSection();
        renderPreviewSvg();
      });
      colSel.addEventListener('change', () => {
        ser.color = colSel.value;
        if (/^#[0-9a-f]{6}$/i.test(colSel.value)) colPick.value = colSel.value;
        renderPreviewSvg();
      });

      const isLineLike = ['line', 'area', 'step'].includes(ser.type || 'bar');
      const styleSel = document.createElement('select');
      styleSel.className = 'ed-chart-sel';
      styleSel.dataset.overlayLineStyle = String(sIdx);
      styleSel.title = 'Linienstil (durchgezogen, gestrichelt, gepunktet, Strich-Punkt...)';
      styleSel.style.cssText = 'width:auto; padding:2px 5px; font-size:11px; display:' + (isLineLike ? 'inline-flex' : 'none');
      CHART_LINE_STYLES.forEach((st) => {
        const o = document.createElement('option');
        o.value = st.id;
        o.textContent = `${st.short} ${st.name}`;
        styleSel.appendChild(o);
      });
      styleSel.value = resolveLineStyle(ser);
      styleSel.addEventListener('change', () => {
        if (styleSel.value === 'solid') {
          delete ser.lineStyle;
          delete ser.dashed;
        } else {
          ser.lineStyle = styleSel.value;
          if (styleSel.value === 'dashed') ser.dashed = true;
          else delete ser.dashed;
        }
        renderPreviewSvg();
      });

      const widthSel = document.createElement('select');
      widthSel.className = 'ed-chart-sel';
      widthSel.dataset.overlayLineWidth = String(sIdx);
      widthSel.title = 'Linienstärke';
      widthSel.style.cssText = 'width:auto; padding:2px 4px; font-size:11px; display:' + (isLineLike ? 'inline-flex' : 'none');
      [['2', '2px'], ['3.2', '3px'], ['5', '5px'], ['7', '7px']].forEach(([v, t]) => {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = t;
        widthSel.appendChild(o);
      });
      const curW = Number(ser.w);
      widthSel.value = Number.isFinite(curW) && curW > 0
        ? (['2', '3.2', '5', '7'].find((v) => Math.abs(Number(v) - curW) < 0.5) || '3.2')
        : '3.2';
      widthSel.addEventListener('change', () => {
        ser.w = Number(widthSel.value) || 3.2;
        renderPreviewSvg();
      });

      const smoothBtn = document.createElement('button');
      smoothBtn.type = 'button';
      smoothBtn.className = 'ed-chart-btn' + (ser.smooth ? ' active' : '');
      smoothBtn.style.cssText = 'padding:2px 6px; font-size:11px; display:' + (['line', 'area'].includes(ser.type || 'bar') ? 'inline-flex' : 'none');
      smoothBtn.textContent = '∿';
      smoothBtn.title = 'Glatte Kurve';
      smoothBtn.addEventListener('click', () => {
        ser.smooth = !ser.smooth;
        smoothBtn.classList.toggle('active', Boolean(ser.smooth));
        renderPreviewSvg();
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'ed-chart-btn danger';
      rmBtn.style.cssText = 'padding:2px 6px; font-size:11px;';
      rmBtn.textContent = '×';
      rmBtn.title = 'Layer entfernen';
      rmBtn.disabled = draftCfg.series.length <= 1;
      rmBtn.addEventListener('click', () => {
        if (draftCfg.series.length <= 1) return;
        draftCfg.series.splice(sIdx, 1);
        gridState = chartCfgToTabularGrid(draftKind, draftCfg);
        renderGridTable();
        renderComboLayerSection();
        renderPreviewSvg();
      });

      card.append(nameInp, typeSel, axisSel, colSel, colPick, styleSel, widthSel, smoothBtn, rmBtn);
      listEl.appendChild(card);
    });
    comboLayerBox.appendChild(listEl);
  }

  function remapLabelMetaByIndex(mapIndexFn) {
    ['labelPositions', 'hiddenLabels', 'labelOffsets'].forEach((prop) => {
      const obj = draftCfg[prop];
      if (!obj || typeof obj !== 'object') return;
      const next = {};
      Object.entries(obj).forEach(([k, val]) => {
        const parts = k.split(':');
        if (parts.length !== 2) return;
        const si = Number(parts[0]);
        const pi = Number(parts[1]);
        const nextPi = mapIndexFn(pi);
        if (nextPi != null && nextPi >= 0) next[`${si}:${nextPi}`] = val;
      });
      if (Object.keys(next).length) draftCfg[prop] = next;
      else delete draftCfg[prop];
    });
  }

  function syncFxBarForCell(ri, ci) {
    activeCell = { row: Math.max(0, ri), col: Math.max(0, ci) };
    fxRefBadge.textContent = formatCellRef(activeCell.row, activeCell.col);
    fxInp.value = String(gridState.rows[activeCell.row]?.[activeCell.col] ?? '');
  }

  function renderGridTable() {
    const isLinked = draftCfg.source?.type === 'table';
    dataBox.style.opacity = isLinked ? '0.62' : '1';
    tblMapInfo.style.display = isLinked ? 'block' : 'none';
    if (isLinked) {
      tblMapInfo.textContent = 'Chart bezieht Daten live aus der verknüpften Folien-Tabelle. Zum manuellen Bearbeiten Quelle wieder auf "Eigenes Datengitter" stellen.';
    }

    lastEvalGrid = evaluateSheetGrid(gridState.headers, gridState.rows);
    fxInp.disabled = isLinked;
    fxSumChip.disabled = isLinked;
    transposeBtn.disabled = isLinked;
    syncGridHistoryButtons();

    const applyColSort = (ci, dir) => {
      sortDirByCol[ci] = dir;
      const sorted = sortGridByCol(gridState.headers, gridState.rows, lastEvalGrid.valuesRows, ci, dir);
      gridState.rows = sorted.rows;
      applyGridStateToDraft({ recordHistory: true });
      renderGridTable();
      renderDetailsSection();
    };

    gridWrap.innerHTML = '';
    const tbl = document.createElement('table');
    tbl.className = 'ed-chart-grid-tbl';

    const thead = document.createElement('thead');
    // Zeile 0: Excel Spaltenbuchstaben + Sortierung + Spalten-Aktionen
    const metaTr = document.createElement('tr');
    const cornerTh = document.createElement('th');
    cornerTh.className = 'ed-chart-row-num';
    cornerTh.textContent = '1';
    metaTr.appendChild(cornerTh);

    gridState.headers.forEach((_, ci) => {
      const th = document.createElement('th');
      th.style.padding = '0';
      const metaDiv = document.createElement('div');
      metaDiv.className = 'ed-chart-col-meta';
      const letterSpan = document.createElement('span');
      letterSpan.textContent = colIndexToLetter(ci);

      const actWrap = document.createElement('span');
      actWrap.style.cssText = 'display:inline-flex;gap:2px;align-items:center;';

      const sortAscBtn = document.createElement('button');
      sortAscBtn.type = 'button';
      sortAscBtn.className = `ed-chart-btn${sortDirByCol[ci] === 'asc' ? ' active' : ''}`;
      sortAscBtn.style.cssText = 'padding:0 4px;font-size:10px;border-radius:3px;';
      sortAscBtn.title = 'Aufsteigend sortieren (Klein → Groß)';
      sortAscBtn.textContent = '↑';
      sortAscBtn.disabled = isLinked;
      sortAscBtn.addEventListener('click', () => applyColSort(ci, 'asc'));

      const sortDescBtn = document.createElement('button');
      sortDescBtn.type = 'button';
      sortDescBtn.className = `ed-chart-btn${sortDirByCol[ci] === 'desc' ? ' active' : ''}`;
      sortDescBtn.style.cssText = 'padding:0 4px;font-size:10px;border-radius:3px;';
      sortDescBtn.title = 'Absteigend sortieren (Groß → Klein)';
      sortDescBtn.textContent = '↓';
      sortDescBtn.disabled = isLinked;
      sortDescBtn.addEventListener('click', () => applyColSort(ci, 'desc'));

      const colActSel = document.createElement('select');
      colActSel.className = 'ed-chart-sel';
      colActSel.style.cssText = 'width:20px;padding:0;font-size:10px;border:none;background:transparent;cursor:pointer;';
      colActSel.title = 'Spalten-Werkzeuge (Sortieren, Auto-Fill, Verschieben, Umrechnen, Löschen)';
      colActSel.disabled = isLinked;
      [
        ['', '⋮'],
        ['sortAsc', '↑ Sortieren: Klein → Groß'],
        ['sortDesc', '↓ Sortieren: Groß → Klein'],
        ['autofill', 'Auto-Fill ↓'],
        ['div1000', '÷ 1000'],
        ['mul1000', '× 1000'],
        ['pctShare', 'Anteile %'],
        ['index100', 'Index = 100'],
        ['cumsum', 'Kumuliert Σ'],
        ['round1', 'Runden (0.1)'],
        ...(ci > 0 ? [['left', '← Links'], ['right', '→ Rechts'], ['dup', 'Duplizieren'], ['del', '× Spalte löschen']] : [])
      ].forEach(([val, lbl]) => {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = lbl;
        colActSel.appendChild(o);
      });
      colActSel.addEventListener('change', () => {
        const op = colActSel.value;
        colActSel.value = '';
        if (!op) return;
        if (op === 'sortAsc') {
          applyColSort(ci, 'asc');
          return;
        }
        if (op === 'sortDesc') {
          applyColSort(ci, 'desc');
          return;
        }
        if (op === 'autofill') {
          gridState.rows = autoFillColumn(gridState.rows, ci);
        } else if (['div1000', 'mul1000', 'pctShare', 'index100', 'cumsum', 'round1'].includes(op)) {
          gridState.rows = transformColumn(gridState.rows, lastEvalGrid.valuesRows, ci, op);
        } else if (op === 'left' && ci > 1) {
          const tmpH = gridState.headers[ci - 1];
          gridState.headers[ci - 1] = gridState.headers[ci];
          gridState.headers[ci] = tmpH;
          gridState.rows.forEach((r) => {
            const t = r[ci - 1];
            r[ci - 1] = r[ci];
            r[ci] = t;
          });
        } else if (op === 'right' && ci < gridState.headers.length - 1) {
          const tmpH = gridState.headers[ci + 1];
          gridState.headers[ci + 1] = gridState.headers[ci];
          gridState.headers[ci] = tmpH;
          gridState.rows.forEach((r) => {
            const t = r[ci + 1];
            r[ci + 1] = r[ci];
            r[ci] = t;
          });
        } else if (op === 'dup') {
          gridState.headers.splice(ci + 1, 0, `${gridState.headers[ci]} (Kopie)`);
          gridState.rows.forEach((r) => r.splice(ci + 1, 0, String(r[ci] ?? '0')));
        } else if (op === 'del' && gridState.headers.length > 2) {
          gridState.headers.splice(ci, 1);
          gridState.rows.forEach((r) => r.splice(ci, 1));
        }
        applyGridStateToDraft({ recordHistory: true });
        renderGridTable();
        renderDetailsSection();
      });

      actWrap.append(sortAscBtn, sortDescBtn, colActSel);
      metaDiv.append(letterSpan, actWrap);
      th.appendChild(metaDiv);
      metaTr.appendChild(th);
    });
    const actMetaTh = document.createElement('th');
    actMetaTh.style.width = '98px';
    metaTr.appendChild(actMetaTh);
    thead.appendChild(metaTr);

    // Zeile 1: Editierbare Spaltentitel
    const hTr = document.createElement('tr');
    const hdrRowNum = document.createElement('th');
    hdrRowNum.className = 'ed-chart-row-num';
    hdrRowNum.textContent = '';
    hTr.appendChild(hdrRowNum);
    gridState.headers.forEach((hTxt, ci) => {
      const th = document.createElement('th');
      const hInp = document.createElement('input');
      hInp.type = 'text';
      hInp.className = 'ed-chart-grid-cell';
      hInp.value = String(hTxt ?? '');
      hInp.style.fontWeight = '700';
      hInp.disabled = isLinked;
      hInp.addEventListener('input', () => {
        gridState.headers[ci] = hInp.value;
        applyGridStateToDraft();
      });
      hInp.addEventListener('change', commitGridHistorySnapshot);
      th.appendChild(hInp);
      hTr.appendChild(th);
    });
    const actTh = document.createElement('th');
    actTh.style.width = '98px';
    hTr.appendChild(actTh);
    thead.appendChild(hTr);
    tbl.appendChild(thead);

    const focusCell = (r, c) => {
      const target = gridWrap.querySelector(`input[data-row="${r}"][data-col="${c}"]`);
      if (target) {
        target.focus();
        target.select?.();
      }
    };

    const tbody = document.createElement('tbody');
    gridState.rows.forEach((row, ri) => {
      const tr = document.createElement('tr');
      const rNumTd = document.createElement('td');
      rNumTd.className = 'ed-chart-row-num';
      rNumTd.textContent = String(ri + 2);
      tr.appendChild(rNumTd);

      gridState.headers.forEach((_, ci) => {
        const td = document.createElement('td');
        const rawVal = String(row[ci] ?? '');
        const isFormula = rawVal.trim().startsWith('=');
        const evalVal = String(lastEvalGrid.valuesRows[ri]?.[ci] ?? rawVal);
        const isErr = Boolean(lastEvalGrid.errors?.[`${ri}:${ci}`]);

        const cInp = document.createElement('input');
        cInp.type = 'text';
        cInp.className = 'ed-chart-grid-cell' + (isFormula ? ' is-formula' : '') + (isErr ? ' is-err' : '');
        cInp.dataset.row = String(ri);
        cInp.dataset.col = String(ci);
        cInp.value = isFormula ? evalVal : rawVal;
        if (isFormula) cInp.title = isErr ? `${rawVal} -> ${lastEvalGrid.errors[`${ri}:${ci}`]}` : `Formel: ${rawVal}`;
        cInp.disabled = isLinked;

        cInp.addEventListener('focus', () => {
          syncFxBarForCell(ri, ci);
          const curRaw = String(row[ci] ?? '');
          if (curRaw.trim().startsWith('=')) cInp.value = curRaw;
        });
        cInp.addEventListener('blur', () => {
          const curRaw = String(row[ci] ?? '');
          if (curRaw.trim().startsWith('=')) {
            const ev = evaluateSheetGrid(gridState.headers, gridState.rows);
            lastEvalGrid = ev;
            cInp.value = String(ev.valuesRows[ri]?.[ci] ?? curRaw);
            cInp.classList.toggle('is-formula', true);
            cInp.classList.toggle('is-err', Boolean(ev.errors?.[`${ri}:${ci}`]));
          } else {
            cInp.classList.remove('is-formula', 'is-err');
          }
        });
        cInp.addEventListener('input', () => {
          row[ci] = cInp.value;
          fxInp.value = cInp.value;
          applyGridStateToDraft();
        });
        cInp.addEventListener('change', commitGridHistorySnapshot);
        cInp.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            if (ri + 1 < gridState.rows.length) {
              commitGridHistorySnapshot();
              focusCell(ri + 1, ci);
            } else if (!isLinked) {
              const newRow = gridState.headers.map((_, colI) => (colI === 0 ? `P${gridState.rows.length + 1}` : '0'));
              gridState.rows.push(newRow);
              applyGridStateToDraft({ recordHistory: true });
              renderGridTable();
              focusCell(ri + 1, ci);
            }
          } else if (ev.key === 'ArrowDown' && ri + 1 < gridState.rows.length) {
            ev.preventDefault();
            focusCell(ri + 1, ci);
          } else if (ev.key === 'ArrowUp' && ri > 0) {
            ev.preventDefault();
            focusCell(ri - 1, ci);
          }
        });
        cInp.addEventListener('paste', (ev) => {
          const clip = ev.clipboardData?.getData('text/plain') || '';
          if (clip.includes('\n') || clip.includes('\t')) {
            ev.preventDefault();
            const pasted = pasteBlockAtCell(gridState.headers, gridState.rows, ri, ci, clip);
            gridState.headers = pasted.headers;
            gridState.rows = pasted.rows;
            applyGridStateToDraft({ recordHistory: true });
            renderGridTable();
            renderDetailsSection();
          }
        });
        td.appendChild(cInp);
        tr.appendChild(td);
      });

      const actTd = document.createElement('td');
      actTd.style.cssText = 'white-space:nowrap;display:flex;gap:2px;align-items:center;';

      const insBtn = document.createElement('button');
      insBtn.type = 'button';
      insBtn.className = 'ed-chart-btn';
      insBtn.style.padding = '2px 5px';
      insBtn.title = 'Zwischenpunkt darunter einfügen';
      insBtn.textContent = '+';
      insBtn.disabled = isLinked;
      insBtn.addEventListener('click', () => {
        const nextRow = gridState.rows[ri + 1];
        const newRow = gridState.headers.map((_, ci) => {
          if (ci === 0) return `${String(row[0] ?? '').trim() || 'Punkt'}b`;
          const a = parseChartNumber(lastEvalGrid.valuesRows[ri]?.[ci] ?? row[ci]);
          const b = nextRow ? parseChartNumber(lastEvalGrid.valuesRows[ri + 1]?.[ci] ?? nextRow[ci]) : null;
          if (a != null && b != null) return String(roundNiceDataVal((a + b) / 2));
          if (a != null) return String(a);
          return '0';
        });
        gridState.rows.splice(ri + 1, 0, newRow);
        remapLabelMetaByIndex((pi) => (pi > ri ? pi + 1 : pi));
        applyGridStateToDraft({ recordHistory: true });
        renderGridTable();
        renderDetailsSection();
      });

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'ed-chart-btn';
      upBtn.style.padding = '2px 5px';
      upBtn.title = 'Zeile nach oben verschieben';
      upBtn.textContent = '↑';
      upBtn.disabled = isLinked || ri === 0;
      upBtn.addEventListener('click', () => {
        if (ri <= 0) return;
        const tmp = gridState.rows[ri - 1];
        gridState.rows[ri - 1] = gridState.rows[ri];
        gridState.rows[ri] = tmp;
        remapLabelMetaByIndex((pi) => (pi === ri ? ri - 1 : (pi === ri - 1 ? ri : pi)));
        applyGridStateToDraft({ recordHistory: true });
        renderGridTable();
        renderDetailsSection();
      });

      const dnBtn = document.createElement('button');
      dnBtn.type = 'button';
      dnBtn.className = 'ed-chart-btn';
      dnBtn.style.padding = '2px 5px';
      dnBtn.title = 'Zeile nach unten verschieben';
      dnBtn.textContent = '↓';
      dnBtn.disabled = isLinked || ri >= gridState.rows.length - 1;
      dnBtn.addEventListener('click', () => {
        if (ri >= gridState.rows.length - 1) return;
        const tmp = gridState.rows[ri + 1];
        gridState.rows[ri + 1] = gridState.rows[ri];
        gridState.rows[ri] = tmp;
        remapLabelMetaByIndex((pi) => (pi === ri ? ri + 1 : (pi === ri + 1 ? ri : pi)));
        applyGridStateToDraft({ recordHistory: true });
        renderGridTable();
        renderDetailsSection();
      });

      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'ed-chart-btn danger';
      rmBtn.style.padding = '2px 5px';
      rmBtn.textContent = '×';
      rmBtn.disabled = isLinked || gridState.rows.length <= 1;
      rmBtn.addEventListener('click', () => {
        gridState.rows.splice(ri, 1);
        remapLabelMetaByIndex((pi) => (pi === ri ? -1 : (pi > ri ? pi - 1 : pi)));
        applyGridStateToDraft({ recordHistory: true });
        renderGridTable();
        renderDetailsSection();
      });
      actTd.append(insBtn, upBtn, dnBtn, rmBtn);
      tr.appendChild(actTd);
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);

    if (showSummaryRow && gridState.rows.length > 0) {
      const tfoot = document.createElement('tfoot');
      const sumTr = document.createElement('tr');
      sumTr.className = 'ed-chart-grid-sum-row';
      const sumLblTd = document.createElement('td');
      sumLblTd.className = 'ed-chart-row-num';
      sumLblTd.textContent = 'Σ';
      sumTr.appendChild(sumLblTd);

      gridState.headers.forEach((_, ci) => {
        const td = document.createElement('td');
        if (ci === 0) {
          td.textContent = `${gridState.rows.length} Zeilen`;
        } else {
          const st = computeColumnStats(lastEvalGrid.valuesRows, ci);
          if (st) {
            td.textContent = `Σ ${st.sum} · Ø ${st.avg}`;
            td.title = `Summe: ${st.sum} | Durchschnitt: ${st.avg} | Min: ${st.min} | Max: ${st.max}`;
          } else {
            td.textContent = '-';
          }
        }
        sumTr.appendChild(td);
      });
      sumTr.appendChild(document.createElement('td'));
      tfoot.appendChild(sumTr);
      tbl.appendChild(tfoot);
    }

    gridWrap.appendChild(tbl);
    syncFxBarForCell(
      Math.min(activeCell.row, Math.max(0, gridState.rows.length - 1)),
      Math.min(activeCell.col, Math.max(0, gridState.headers.length - 1))
    );
  }

  fxInp.addEventListener('input', () => {
    const r = activeCell.row;
    const c = activeCell.col;
    if (!gridState.rows[r]) return;
    gridState.rows[r][c] = fxInp.value;
    const cellEl = gridWrap.querySelector(`input[data-row="${r}"][data-col="${c}"]`);
    if (cellEl) cellEl.value = fxInp.value;
    applyGridStateToDraft();
  });
  fxInp.addEventListener('change', commitGridHistorySnapshot);
  fxInp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      commitGridHistorySnapshot();
      renderGridTable();
    }
  });
  fxSumChip.addEventListener('click', () => {
    const r = activeCell.row;
    const c = activeCell.col;
    if (r <= 0 || !gridState.rows[r]) return;
    const colL = colIndexToLetter(c);
    const expr = `=SUM(${colL}2:${colL}${r + 1})`;
    gridState.rows[r][c] = expr;
    fxInp.value = expr;
    applyGridStateToDraft({ recordHistory: true });
    renderGridTable();
  });

  undoGridBtn.addEventListener('click', undoGrid);
  redoGridBtn.addEventListener('click', redoGrid);

  transposeBtn.addEventListener('click', () => {
    if (draftCfg.source?.type === 'table') return;
    const res = transposeGrid(gridState.headers, gridState.rows);
    gridState.headers = res.headers;
    gridState.rows = res.rows;
    applyGridStateToDraft({ recordHistory: true });
    renderGridTable();
    renderDetailsSection();
  });

  sumToggleBtn.addEventListener('click', () => {
    showSummaryRow = !showSummaryRow;
    sumToggleBtn.classList.toggle('active', showSummaryRow);
    renderGridTable();
  });

  copyCsvBtn.addEventListener('click', () => {
    const ev = evaluateSheetGrid(gridState.headers, gridState.rows);
    const csv = gridToDelimitedCsv(gridState.headers, ev.valuesRows);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(csv).catch(() => {});
    }
    coordBadge.textContent = 'CSV kopiert ✓';
  });

  // Event-Bindings linke Spalte
  srcSel.addEventListener('change', () => {
    const val = srcSel.value;
    if (!val) {
      delete draftCfg.source;
      gridState = chartCfgToTabularGrid(draftKind, draftCfg);
      renderGridTable();
      renderPreviewSvg();
      return;
    }
    let tblMod = null;
    if (val.startsWith('__idx_')) {
      const ti = Number(val.slice(6));
      tblMod = tablesOnSlide[ti] || null;
      if (tblMod && typeof onEnsureTableRefId === 'function') {
        const assigned = onEnsureTableRefId(ti, tblMod);
        draftCfg.source = { type: 'table', tableId: assigned };
      } else {
        draftCfg.source = { type: 'table', tableIndex: ti };
      }
    } else {
      draftCfg.source = { type: 'table', tableId: val };
    }
    renderGridTable();
    renderPreviewSvg();
  });

  addRowBtn.addEventListener('click', () => {
    if (draftCfg.source?.type === 'table') return;
    const cols = gridState.headers.length;
    const nextRow = Array.from({ length: cols }, (_, ci) => {
      if (ci === 0) {
        if (draftKind === 'xyPlot') {
          const prevX = parseChartNumber(gridState.rows[gridState.rows.length - 1]?.[0]);
          return isFinite(prevX) ? String(roundNiceDataVal(prevX + 1)) : String(gridState.rows.length + 1);
        }
        return `Punkt ${gridState.rows.length + 1}`;
      }
      return '25';
    });
    gridState.rows.push(nextRow);
    applyGridStateToDraft({ recordHistory: true });
    renderGridTable();
  });

  addColBtn.addEventListener('click', () => {
    if (draftCfg.source?.type === 'table') return;
    if (!['xyPlot', 'bar', 'line', 'lineMulti', 'stackedBar', 'groupedBars', 'comboBarLine', 'combo', 'area', 'radar'].includes(draftKind)) return;
    gridState.headers.push(`Serie ${gridState.headers.length}`);
    gridState.rows.forEach((r) => r.push('20'));
    applyGridStateToDraft({ recordHistory: true });
    renderGridTable();
    renderFormulaSection();
    renderComboLayerSection();
  });

  csvToggleBtn.addEventListener('click', () => {
    const open = csvBox.style.display === 'flex';
    const nextOpen = !open;
    csvBox.style.display = nextOpen ? 'flex' : 'none';
    csvToggleBtn.classList.toggle('active', nextOpen);
    if (nextOpen) csvTa.focus();
  });

  csvApplyBtn.addEventListener('click', () => {
    if (!csvTa.value.trim()) return;
    importRawCsvText(csvTa.value);
    csvBox.style.display = 'none';
    csvToggleBtn.classList.remove('active');
  });

  fileBtn.addEventListener('click', () => fileInp.click());
  fileInp.addEventListener('change', () => {
    const file = fileInp.files && fileInp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      importRawCsvText(String(reader.result || ''));
    };
    reader.readAsText(file);
  });

  clickModeBtn.addEventListener('click', () => {
    clickToAddEnabled = !clickToAddEnabled;
    clickModeBtn.classList.toggle('active', clickToAddEnabled);
  });

  // --- Interaktives Punkte- & Balken-Ziehen + Pill-Popover auf dem SVG ---
  let dragState = null;
  let activePopover = null;

  function closePillPopover() {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
  }

  function openPillPopover(key, clientX, clientY) {
    closePillPopover();
    const pop = document.createElement('div');
    pop.className = 'ed-chart-pill-popover';
    const hostRect = svgHost.getBoundingClientRect();
    const leftPx = Math.max(8, Math.min(hostRect.width - 260, clientX - hostRect.left - 90));
    const topPx = Math.max(8, Math.min(hostRect.height - 44, clientY - hostRect.top - 42));
    pop.style.left = `${Math.round(leftPx)}px`;
    pop.style.top = `${Math.round(topPx)}px`;

    const curPos = (draftCfg.labelPositions && draftCfg.labelPositions[key]) || '';
    const posBtns = [
      ['above', '↑', 'Darüber'],
      ['below', '↓', 'Darunter'],
      ['left', '←', 'Links'],
      ['right', '→', 'Rechts'],
      ['center', '●', 'Auf Punkt'],
      ['', 'Auto', 'Standard-Position']
    ];
    posBtns.forEach(([posVal, lbl, title]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-chart-btn' + (curPos === posVal ? ' active' : '');
      b.textContent = lbl;
      b.title = title;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (!draftCfg.labelPositions || typeof draftCfg.labelPositions !== 'object') draftCfg.labelPositions = {};
        if (posVal) draftCfg.labelPositions[key] = posVal;
        else delete draftCfg.labelPositions[key];
        if (Object.keys(draftCfg.labelPositions).length === 0) delete draftCfg.labelPositions;
        closePillPopover();
        renderDetailsSection();
        renderPreviewSvg();
      });
      pop.appendChild(b);
    });

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'ed-chart-btn danger';
    hideBtn.textContent = 'Ausblenden';
    hideBtn.title = 'Dieses Label ausblenden';
    hideBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!draftCfg.hiddenLabels || typeof draftCfg.hiddenLabels !== 'object') draftCfg.hiddenLabels = {};
      draftCfg.hiddenLabels[key] = true;
      closePillPopover();
      renderDetailsSection();
      renderPreviewSvg();
    });
    pop.appendChild(hideBtn);

    if ((draftCfg.labelOffsets && draftCfg.labelOffsets[key]) || curPos) {
      const rstBtn = document.createElement('button');
      rstBtn.type = 'button';
      rstBtn.className = 'ed-chart-btn';
      rstBtn.textContent = '↺';
      rstBtn.title = 'Position & Offset zurücksetzen';
      rstBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (draftCfg.labelOffsets) delete draftCfg.labelOffsets[key];
        if (draftCfg.labelPositions) delete draftCfg.labelPositions[key];
        closePillPopover();
        renderDetailsSection();
        renderPreviewSvg();
      });
      pop.appendChild(rstBtn);
    }

    pop.addEventListener('mousedown', (ev) => ev.stopPropagation());
    svgHost.appendChild(pop);
    activePopover = pop;
  }

  function applyDraggedPointToDraft(seriesIdx, ptIdx, newX, newY, tY = null) {
    if (draftKind === 'bubble') {
      const list = Array.isArray(draftCfg.items) ? draftCfg.items : (Array.isArray(draftCfg.points) ? draftCfg.points : []);
      const it = list[ptIdx];
      if (!it) return;
      it.x = newX;
      it.y = newY;
      gridState = chartCfgToTabularGrid(draftKind, draftCfg);
      const cellX = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="1"]`);
      const cellY = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="2"]`);
      if (cellX) cellX.value = String(newX);
      if (cellY) cellY.value = String(newY);
    } else if (draftKind === 'xyPlot') {
      const ser = draftCfg.series && draftCfg.series[seriesIdx];
      if (!ser || !Array.isArray(ser.points) || !ser.points[ptIdx]) return;
      ser.points[ptIdx].x = newX;
      ser.points[ptIdx].y = newY;
      gridState = chartCfgToTabularGrid(draftKind, draftCfg);
      const cellX = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="0"]`);
      const dataSeriesIdx = draftCfg.series.slice(0, seriesIdx + 1).filter((s) => s && s.mode !== 'formula' && typeof s.expr !== 'string').length;
      const cellY = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="${dataSeriesIdx}"]`);
      if (cellX) cellX.value = String(newX);
      if (cellY) cellY.value = String(newY);
    } else if ((draftKind === 'bar' || draftKind === 'line' || draftKind === 'area') && Array.isArray(draftCfg.data) && draftCfg.data[ptIdx]) {
      const clampedY = draftKind === 'bar' ? Math.max(0, newY) : newY;
      draftCfg.data[ptIdx].value = clampedY;
      if (gridState.rows[ptIdx]) gridState.rows[ptIdx][1] = String(clampedY);
      const cell = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="1"]`);
      if (cell) cell.value = String(clampedY);
    } else if (Array.isArray(draftCfg.series) && draftCfg.series[seriesIdx] && Array.isArray(draftCfg.series[seriesIdx].values)) {
      const ser = draftCfg.series[seriesIdx];
      let valY = newY;
      if (draftKind === 'combo' && ser.axis === 'right' && tY != null && svgHost.querySelector('svg')?.__plotMeta?.hasRight) {
        const pm = svgHost.querySelector('svg').__plotMeta;
        valY = roundNiceDataVal((pm.yRightMin ?? 0) + tY * ((pm.yRightMax ?? 10) - (pm.yRightMin ?? 0)));
      }
      ser.values[ptIdx] = valY;
      if (gridState.rows[ptIdx]) gridState.rows[ptIdx][seriesIdx + 1] = String(valY);
      const cell = gridWrap.querySelector(`input[data-row="${ptIdx}"][data-col="${seriesIdx + 1}"]`);
      if (cell) cell.value = String(valY);
    }
  }

  svgHost.addEventListener('dblclick', (e) => {
    if (draftCfg.source?.type === 'table') return;
    const lblTarget = e.target.closest?.('[data-label-key]');
    if (!lblTarget) return;
    const key = lblTarget.getAttribute('data-label-key');
    if (!key) return;
    if (!draftCfg.hiddenLabels || typeof draftCfg.hiddenLabels !== 'object') draftCfg.hiddenLabels = {};
    draftCfg.hiddenLabels[key] = true;
    closePillPopover();
    renderDetailsSection();
    renderPreviewSvg();
    e.preventDefault();
  });

  svgHost.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || draftCfg.source?.type === 'table') return;
    const svg = svgHost.querySelector('svg');
    const meta = svg && svg.__plotMeta;
    if (!svg || !meta) return;

    const lblTarget = e.target.closest?.('[data-label-key]');
    if (lblTarget) {
      const key = lblTarget.getAttribute('data-label-key');
      if (key) {
        const loc = clientToSvgCoords(svg, e.clientX, e.clientY);
        const curOff = (draftCfg.labelOffsets && draftCfg.labelOffsets[key]) || { dx: 0, dy: 0 };
        dragState = {
          type: 'labelDrag',
          key,
          startSvgX: loc.x,
          startSvgY: loc.y,
          startClientX: e.clientX,
          startClientY: e.clientY,
          moved: false,
          baseDx: Number(curOff.dx) || 0,
          baseDy: Number(curOff.dy) || 0
        };
        e.preventDefault();
        return;
      }
    }
    closePillPopover();

    let ptTarget = e.target.closest?.('.xy-pt, rect.bar[data-pt-idx], rect.cbar[data-pt-idx]');
    if (!ptTarget && draftKind === 'xyPlot') {
      let bestDist = 8;
      svg.querySelectorAll('.xy-pt').forEach((ptEl) => {
        const pr = ptEl.getBoundingClientRect?.();
        if (!pr) return;
        const d = Math.hypot(e.clientX - (pr.left + pr.width / 2), e.clientY - (pr.top + pr.height / 2));
        if (d <= bestDist) {
          bestDist = d;
          ptTarget = ptEl;
        }
      });
    }
    if (ptTarget) {
      const sIdx = Number(ptTarget.dataset.seriesIdx ?? 0);
      const pIdx = Number(ptTarget.dataset.ptIdx ?? -1);
      if (pIdx >= 0) {
        dragLockAxes = { xMin: meta.xMin, xMax: meta.xMax, yMin: meta.yMin, yMax: meta.yMax };
        dragState = {
          type: 'drag',
          seriesIdx: sIdx,
          ptIdx: pIdx,
          startX: e.clientX,
          startY: e.clientY
        };
        e.preventDefault();
        return;
      }
    }

    if (draftKind === 'xyPlot' && clickToAddEnabled) {
      const loc = clientToSvgCoords(svg, e.clientX, e.clientY);
      if (loc.x >= meta.x0 && loc.x <= meta.x1 && loc.y >= meta.y0 && loc.y <= meta.y1) {
        dragState = {
          type: 'maybeAdd',
          startX: e.clientX,
          startY: e.clientY,
          svgX: loc.x,
          svgY: loc.y
        };
      }
    }
  });

  const onWindowMouseMove = (e) => {
    const svg = svgHost.querySelector('svg');
    const meta = svg && svg.__plotMeta;
    if (!svg || !meta) return;
    const loc = clientToSvgCoords(svg, e.clientX, e.clientY);
    if (dragState && dragState.type === 'labelDrag') {
      if (!dragState.moved && Math.hypot(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY) > 3) {
        dragState.moved = true;
        closePillPopover();
      }
      if (dragState.moved) {
        if (!draftCfg.labelOffsets || typeof draftCfg.labelOffsets !== 'object') draftCfg.labelOffsets = {};
        const dx = Math.round(dragState.baseDx + (loc.x - dragState.startSvgX));
        const dy = Math.round(dragState.baseDy + (loc.y - dragState.startSvgY));
        draftCfg.labelOffsets[dragState.key] = { dx, dy };
        coordBadge.textContent = `Label: dx ${dx}, dy ${dy}`;
        renderPreviewSvg();
      }
      return;
    }
    if (loc.x >= meta.x0 && loc.x <= meta.x1 && loc.y >= meta.y0 && loc.y <= meta.y1) {
      const coords = invertPlotCoords(meta, loc.x, loc.y);
      if (draftKind === 'xyPlot') {
        coordBadge.textContent = `x: ${coords.x} | y: ${coords.y}`;
      } else {
        coordBadge.textContent = `Wert: ${coords.y}`;
      }
    }

    if (!dragState || dragState.type !== 'drag') return;
    const coords = invertPlotCoords(meta, loc.x, loc.y);
    const tY = (meta.y1 - loc.y) / Math.max(1, meta.y1 - meta.y0);
    applyDraggedPointToDraft(dragState.seriesIdx, dragState.ptIdx, coords.x, coords.y, tY);
    renderPreviewSvg();
  };

  const onWindowMouseUp = (e) => {
    if (!dragState) return;
    const cur = dragState;
    dragState = null;
    dragLockAxes = null;

    if (cur.type === 'labelDrag') {
      if (!cur.moved) {
        openPillPopover(cur.key, e.clientX, e.clientY);
      } else {
        renderDetailsSection();
      }
      return;
    }

    if (cur.type === 'drag') {
      renderGridTable();
      renderPreviewSvg();
      return;
    }

    if (cur.type === 'maybeAdd' && Math.hypot(e.clientX - cur.startX, e.clientY - cur.startY) <= 4) {
      const svg = svgHost.querySelector('svg');
      const meta = svg && svg.__plotMeta;
      if (!svg || !meta) return;
      const coords = invertPlotCoords(meta, cur.svgX, cur.svgY);
      if (!Array.isArray(draftCfg.series)) draftCfg.series = [];
      let ptSeries = draftCfg.series.find((s) => s && s.mode !== 'formula' && typeof s.expr !== 'string');
      if (!ptSeries) {
        ptSeries = {
          name: 'Messreihe',
          mode: 'scatter',
          color: '#fbbf24',
          points: []
        };
        draftCfg.series.push(ptSeries);
      }
      if (!Array.isArray(ptSeries.points)) ptSeries.points = [];
      ptSeries.points.push({ x: coords.x, y: coords.y });
      gridState = chartCfgToTabularGrid(draftKind, draftCfg);
      renderGridTable();
      renderFormulaSection();
      renderPreviewSvg();
    }
  };

  window.addEventListener('mousemove', onWindowMouseMove);
  window.addEventListener('mouseup', onWindowMouseUp);

  svgHost.addEventListener('contextmenu', (e) => {
    const ptTarget = e.target.closest?.('.xy-pt');
    if (!ptTarget || draftKind !== 'xyPlot' || draftCfg.source?.type === 'table') return;
    e.preventDefault();
    const sIdx = Number(ptTarget.dataset.seriesIdx ?? 0);
    const pIdx = Number(ptTarget.dataset.ptIdx ?? -1);
    const ser = draftCfg.series && draftCfg.series[sIdx];
    if (ser && Array.isArray(ser.points) && pIdx >= 0 && pIdx < ser.points.length) {
      ser.points.splice(pIdx, 1);
      gridState = chartCfgToTabularGrid(draftKind, draftCfg);
      renderGridTable();
      renderPreviewSvg();
    }
  });

  // Cleanup + Commit/Cancel
  let closed = false;
  function cleanup() {
    if (closed) return;
    closed = true;
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
      window.removeEventListener('keydown', onKeyDown, true);
    }
    if (typeof overlay.remove === 'function') overlay.remove();
    else if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  }
  overlay._cleanup = cleanup;

  function handleCancel() {
    cleanup();
    onCancel?.();
  }

  function syncDraftKindUi() {
    titleEl.textContent = `Plot-, Daten- & Formel-Editor · ${CHART_KIND_NAMES[draftKind] || draftKind}`;
    formulaBox.style.display = draftKind === 'xyPlot' ? 'flex' : 'none';
    clickModeBtn.style.display = draftKind === 'xyPlot' ? 'inline-flex' : 'none';
    clickToAddEnabled = draftKind === 'xyPlot';
    clickModeBtn.classList.toggle('active', clickToAddEnabled);
    plotHint.textContent = draftKind === 'xyPlot'
      ? 'Punkte ziehen · Klick setzt Punkt · Rechtsklick löscht Punkt'
      : (isPointDraggableKind(draftKind) ? 'Punkte/Balken direkt per Maus ziehen' : 'Live-Vorschau');
  }

  function handleCommit() {
    cleanup();
    onCommit?.(deepClone(draftCfg), draftKind);
  }

  function onKeyDown(e) {
    const galEl = typeof document !== 'undefined' && typeof document.querySelector === 'function'
      ? document.querySelector('.ed-chart-gallery-overlay')
      : null;
    if (galEl && String(galEl.className || '').includes('ed-chart-gallery-overlay')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (activePopover) {
        closePillPopover();
        return;
      }
      handleCancel();
    }
  }

  window.addEventListener('keydown', onKeyDown, true);
  switchKindBtn.addEventListener('click', () => {
    openChartGalleryModal({
      mode: 'switch',
      currentKind: draftKind,
      currentCfg: draftCfg,
      zIndex: 985,
      onSelect: (nextKind, nextCfg) => {
        draftKind = nextKind;
        draftCfg = deepClone(nextCfg);
        dragLockAxes = null;
        gridState = chartCfgToTabularGrid(draftKind, draftCfg);
        syncDraftKindUi();
        renderGridTable();
        renderFormulaSection();
        renderComboLayerSection();
        renderDetailsSection();
        renderPreviewSvg();
      }
    });
  });
  cancelBtn.addEventListener('click', handleCancel);
  applyBtn.addEventListener('click', handleCommit);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) handleCancel();
  });

  // Initial render
  renderFormulaSection();
  renderComboLayerSection();
  renderGridTable();
  renderDetailsSection();
  setActiveTab(initialTab === 'details' ? 'details' : 'data');
  renderPreviewSvg();
  document.body.appendChild(overlay);
  return overlay;
}
