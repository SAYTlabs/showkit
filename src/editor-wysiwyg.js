/**
 * @file src/editor-wysiwyg.js: Modular WYSIWYG editor entry point for ShowKit (?edit=2).
 * Coordinates the Fabric.js stage (`./wysiwyg/canvas.js`), lossless history/clipboard
 * (`./wysiwyg/history.js`), outline & property inspectors (`./wysiwyg/inspector.js`),
 * live DOM/SVG + Markdown preview (`./wysiwyg/preview.js`), and dev-server persistence.
 */

import { BASE_CSS, THEME_DEFAULTS, applyTheme } from './style.js';
import {
  MODULE_KINDS,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  MODULE_COLORS,
  MODULE_CATEGORIES,
  CHART_KINDS,
  CHART_KIND_NAMES,
  getDefaultChartConfig,
  getDefaultConfig
} from './wysiwyg/defaults.js';
import {
  deepClone,
  calcScaledDimensions,
  snapshotModule,
  createHistoryState,
  canUndo,
  canRedo,
  pushHistorySnapshot,
  undoSnapshot,
  redoSnapshot,
  cloneModuleForClipboard,
  createPastedModule
} from './wysiwyg/history.js';
import { loadFabric, createCanvasController } from './wysiwyg/canvas.js';
import { renderOutline, renderInspector } from './wysiwyg/inspector.js';
import { createPreviewController, getGlobalSlideIndex } from './wysiwyg/preview.js';

export {
  MODULE_KINDS,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  MODULE_COLORS,
  MODULE_CATEGORIES,
  CHART_KINDS,
  CHART_KIND_NAMES,
  getDefaultChartConfig,
  getDefaultConfig,
  deepClone,
  calcScaledDimensions,
  snapshotModule,
  createHistoryState,
  canUndo,
  canRedo,
  pushHistorySnapshot,
  undoSnapshot,
  redoSnapshot,
  cloneModuleForClipboard,
  createPastedModule
};

const EDITOR_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: #070d1a; color: #e2e8f0;
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    font-size: 13px;
  }
  #wysiwyg-editor {
    position: fixed; inset: 0; display: flex; flex-direction: column;
    background: #070d1a; color: #e2e8f0; overflow: hidden; z-index: 100;
  }
  .ed-toolbar {
    height: 48px; flex-shrink: 0; display: flex; align-items: center; gap: 6px;
    padding: 0 12px; background: #0f172a; border-bottom: 1px solid #1e293b;
    overflow-x: auto; user-select: none;
  }
  .ed-brand {
    font-weight: 700; font-size: 14px; color: #38bdf8;
    margin-right: 6px; white-space: nowrap; display: flex; align-items: center; gap: 6px;
  }
  .ed-dirty-dot {
    width: 8px; height: 8px; border-radius: 50%; background: #f59e0b; display: none;
  }
  .ed-dirty-dot.visible { display: inline-block; }
  .ed-sep { width: 1px; height: 22px; background: #1e293b; margin: 0 2px; flex-shrink: 0; }
  .ed-spacer { flex: 1; min-width: 8px; }
  .ed-btn {
    background: #1e293b; color: #e2e8f0; border: 1px solid #334155;
    border-radius: 6px; padding: 5px 10px; font-size: 12px; font-weight: 500;
    cursor: pointer; white-space: nowrap; transition: background 0.12s, border-color 0.12s;
  }
  .ed-btn:hover:not(:disabled) { background: #334155; border-color: #475569; }
  .ed-btn:disabled { opacity: 0.42; cursor: not-allowed; }
  .ed-btn.active { background: #0369a1; border-color: #38bdf8; color: #fff; }
  .ed-btn.ed-primary { background: #0284c7; border-color: #38bdf8; color: #fff; font-weight: 600; }
  .ed-btn.ed-primary:hover:not(:disabled) { background: #0369a1; }
  .ed-btn.danger, .ed-mini-btn.danger { color: #fca5a5; }
  .ed-btn.danger:hover:not(:disabled) { background: #7f1d1d; border-color: #ef4444; color: #fff; }
  .ed-btn-sm { padding: 4px 8px; font-size: 11px; }
  .ed-btn-xs { padding: 2px 6px; font-size: 11px; }
  .ed-btn-block { width: 100%; }
  .ed-zoom-lbl { font-size: 12px; color: #94a3b8; min-width: 42px; text-align: center; }

  .ed-export-wrap { position: relative; display: inline-flex; }
  .ed-export-menu {
    position: fixed; min-width: 170px; background: #0f172a; border: 1px solid #334155;
    border-radius: 8px; padding: 4px; box-shadow: 0 12px 32px rgba(0,0,0,0.55);
    display: none; flex-direction: column; gap: 2px; z-index: 400;
  }
  .ed-export-menu.open { display: flex; }
  .ed-export-item {
    background: transparent; color: #e2e8f0; border: none; text-align: left;
    padding: 7px 10px; border-radius: 5px; font-size: 12px; cursor: pointer;
  }
  .ed-export-item:hover { background: #1e293b; color: #38bdf8; }

  .ed-workspace { flex: 1; min-height: 0; display: flex; overflow: hidden; }

  .ed-left-panel {
    width: 248px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column;
    background: #0f172a; border-right: 1px solid #1e293b;
  }
  .ed-tabs { display: flex; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
  .ed-tab {
    flex: 1; padding: 9px 6px; background: transparent; border: none;
    color: #94a3b8; font-size: 12px; font-weight: 600; cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  .ed-tab.active { color: #38bdf8; border-bottom-color: #38bdf8; background: rgba(56,189,248,0.06); }
  .ed-left-body { flex: 1; min-height: 0; overflow-y: auto; padding: 10px; }

  .ed-outline-top { margin-bottom: 8px; }
  .ed-topic-group { margin-bottom: 10px; }
  .ed-topic-header {
    display: flex; align-items: center; justify-content: space-between; gap: 4px;
    padding: 6px 8px; border-radius: 6px; background: #162033;
    border: 1px solid #1e293b; font-weight: 600; font-size: 12px; color: #cbd5e1;
    cursor: pointer; margin-bottom: 4px;
  }
  .ed-topic-header.active { border-color: #38bdf8; color: #38bdf8; }
  .ed-topic-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ed-slide-item {
    display: flex; align-items: center; gap: 6px; padding: 6px 8px; margin: 2px 0 2px 8px;
    border-radius: 6px; cursor: pointer; font-size: 12px; color: #cbd5e1;
    border: 1px solid transparent;
  }
  .ed-slide-item:hover { background: #1e293b; }
  .ed-slide-item.active { background: rgba(56,189,248,0.14); border-color: #38bdf8; color: #fff; }
  .ed-slide-num { color: #64748b; font-size: 11px; min-width: 16px; }
  .ed-slide-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ed-slide-count {
    font-size: 10px; color: #94a3b8; background: #1e293b; padding: 1px 5px; border-radius: 99px;
  }
  .ed-outline-tools { display: inline-flex; gap: 2px; opacity: 0.72; }
  .ed-topic-header:hover .ed-outline-tools,
  .ed-slide-item:hover .ed-outline-tools,
  .ed-nested-sum:hover .ed-outline-tools { opacity: 1; }
  .ed-mini-btn {
    background: #1e293b; border: 1px solid #334155; color: #cbd5e1;
    width: 18px; height: 18px; border-radius: 4px; font-size: 11px; line-height: 1;
    cursor: pointer; padding: 0; display: inline-flex; align-items: center; justify-content: center;
  }
  .ed-mini-btn:hover:not(:disabled) { background: #334155; color: #fff; }
  .ed-mini-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .ed-inline-rename {
    flex: 1; min-width: 0; background: #070d1a; border: 1px solid #38bdf8; color: #fff;
    border-radius: 4px; padding: 2px 5px; font-size: 12px;
  }

  .ed-palette-cat {
    font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em;
    color: #64748b; font-weight: 700; margin: 10px 0 6px;
  }
  .ed-palette-cat:first-child { margin-top: 2px; }
  .ed-palette-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .ed-palette-item {
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    padding: 9px 6px; border-radius: 7px; background: #162033; border: 1px solid #1e293b;
    cursor: grab; text-align: center; user-select: none; transition: border-color 0.12s, background 0.12s;
  }
  .ed-palette-item:hover { border-color: #38bdf8; background: #1e293b; }
  .ed-palette-ico { font-size: 16px; line-height: 1; color: #38bdf8; }
  .ed-palette-name { font-size: 11px; color: #cbd5e1; }

  .ed-canvas-area {
    flex: 1; min-width: 0; min-height: 0; overflow: auto;
    display: flex; align-items: center; justify-content: center; padding: 20px;
    background: radial-gradient(circle at 50% 45%, #111c33 0%, #070d1a 100%);
  }
  .ed-canvas-area.ed-drop-active { outline: 2px dashed #38bdf8; outline-offset: -8px; }
  .ed-canvas-area .canvas-container {
    margin: auto; border: 1px solid #334155; box-shadow: 0 16px 48px rgba(0,0,0,0.6);
    border-radius: 4px; overflow: hidden;
  }

  #split-preview-panel {
    width: 420px; min-width: 300px; max-width: 44vw; flex-shrink: 0; min-height: 0;
    background: #0b1324; border-left: 1px solid #1e293b;
    display: flex; flex-direction: column;
  }
  .ed-split-header {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 8px 10px; border-bottom: 1px solid #1e293b; background: #0f172a;
  }
  .ed-split-title { font-size: 12px; font-weight: 600; color: #cbd5e1; }
  .ed-split-tabs { display: flex; gap: 4px; }
  .ed-split-tab.active, .ed-modal-tab.active {
    background: #0369a1; border-color: #38bdf8; color: #fff;
  }
  .ed-split-body {
    flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column;
    align-items: center; justify-content: center; padding: 12px;
  }

  .ed-inspector {
    width: 332px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column;
    background: #0f172a; border-left: 1px solid #1e293b;
  }
  .ed-insp-tabs { display: flex; border-bottom: 1px solid #1e293b; flex-shrink: 0; }
  .ed-insp-tab {
    flex: 1; padding: 9px 4px; background: transparent; border: none;
    color: #94a3b8; font-size: 12px; font-weight: 600; cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  .ed-insp-tab.active { color: #38bdf8; border-bottom-color: #38bdf8; background: rgba(56,189,248,0.06); }
  .ed-insp-tab:disabled { opacity: 0.35; cursor: not-allowed; }
  .ed-insp-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }
  .ed-insp-sec { margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #1e293b; }
  .ed-insp-sec:last-child { border-bottom: none; }
  .ed-insp-sec-title {
    font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
    color: #94a3b8; font-weight: 700; margin-bottom: 8px;
  }
  .ed-subsection-title { font-size: 11px; color: #cbd5e1; font-weight: 600; margin: 10px 0 6px; }
  .ed-insp-hint { color: #94a3b8; font-size: 12px; line-height: 1.45; }
  .ed-layout-status {
    padding: 7px 9px; border-radius: 6px; background: #162033; border: 1px solid #1e293b;
    font-size: 11px; color: #cbd5e1; margin-bottom: 8px;
  }
  .ed-mod-head {
    display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;
    padding-bottom: 10px; border-bottom: 1px solid #1e293b;
  }
  .ed-mod-badge { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 14px; color: #38bdf8; }
  .ed-mod-actions { display: flex; flex-wrap: wrap; gap: 4px; }
  .ed-pos-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .ed-pos-cell { display: flex; flex-direction: column; gap: 3px; }
  .ed-pos-lbl { font-size: 10px; color: #94a3b8; }

  .ed-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
  .ed-field-label { font-size: 11px; color: #94a3b8; }
  .ed-input, .ed-textarea {
    width: 100%; background: #070d1a; color: #e2e8f0; border: 1px solid #334155;
    border-radius: 5px; padding: 5px 7px; font-size: 12px; font-family: inherit;
  }
  .ed-input:focus, .ed-textarea:focus { outline: none; border-color: #38bdf8; }
  .ed-textarea { resize: vertical; }
  .ed-code-ta { font-family: ui-monospace, monospace; font-size: 11px; }
  .ed-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ed-checkbox-row {
    display: flex; align-items: center; gap: 8px; font-size: 12px;
    color: #cbd5e1; margin-bottom: 8px; cursor: pointer;
  }
  .ed-color-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;
  }
  .ed-color-controls { display: flex; align-items: center; gap: 5px; }
  .ed-color-picker {
    width: 30px; height: 26px; padding: 1px; border: 1px solid #334155;
    border-radius: 4px; background: #070d1a; cursor: pointer;
  }
  .ed-cp-sm { width: 24px; height: 24px; flex-shrink: 0; }
  .ed-color-hex { width: 82px; font-family: ui-monospace, monospace; font-size: 11px; }

  .ed-subcard {
    background: #162033; border: 1px solid #1e293b; border-radius: 6px;
    padding: 8px; margin-bottom: 8px;
  }
  .ed-subcard-head {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 11px; font-weight: 700; color: #38bdf8; margin-bottom: 6px;
  }
  .ed-rep-list { display: flex; flex-direction: column; gap: 5px; margin-bottom: 8px; }
  .ed-rep-row { display: flex; align-items: center; gap: 4px; }
  .ed-num-sm { width: 64px; flex-shrink: 0; }
  .ed-sel-sm { width: 72px; flex-shrink: 0; }

  .ed-table-toolbar { display: flex; gap: 6px; margin-bottom: 6px; }
  .ed-table-scroll { overflow-x: auto; border: 1px solid #1e293b; border-radius: 5px; }
  .ed-vis-table { width: 100%; border-collapse: collapse; }
  .ed-vis-table th, .ed-vis-table td { padding: 3px; border: 1px solid #1e293b; }
  .ed-th-wrap { display: flex; align-items: center; gap: 2px; }
  .ed-cell-inp { min-width: 68px; padding: 3px 5px; font-size: 11px; }

  .ed-chip-inputs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
  .ed-chip-inp-wrap { display: inline-flex; align-items: center; gap: 2px; }
  .ed-chip-inp { width: 58px; padding: 3px 5px; font-size: 11px; }
  .ed-series-vals { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 4px; margin-top: 6px; }
  .ed-series-cell { display: flex; flex-direction: column; gap: 2px; }
  .ed-series-clbl { font-size: 10px; color: #94a3b8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .ed-nested-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
  .ed-nested-item { background: #0b1324; border: 1px solid #1e293b; border-radius: 6px; }
  .ed-nested-sum {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 8px; cursor: pointer; font-size: 12px; font-weight: 600;
  }
  .ed-nested-body { padding: 8px; border-top: 1px solid #1e293b; }
  .ed-nested-add { display: flex; gap: 6px; }
  .ed-details { margin-top: 10px; font-size: 11px; color: #94a3b8; }
  .ed-details summary { cursor: pointer; margin-bottom: 6px; }
  .ed-json-err { color: #f87171; font-size: 11px; margin-top: 4px; }

  .ed-slide-mod-list { display: flex; flex-direction: column; gap: 4px; }
  .ed-slide-mod-row {
    display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
    background: #162033; border: 1px solid #1e293b; color: #e2e8f0;
    padding: 6px 8px; border-radius: 5px; cursor: pointer; font-size: 12px;
  }
  .ed-slide-mod-row:hover { border-color: #38bdf8; }
  .ed-slide-mod-ico { color: #38bdf8; }
  .ed-slide-mod-name { flex: 1; }
  .ed-slide-mod-idx { color: #64748b; font-size: 11px; }

  .ed-statusbar {
    height: 26px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
    padding: 0 12px; background: #0f172a; border-top: 1px solid #1e293b;
    font-size: 11px; color: #94a3b8;
  }

  #preview-modal {
    position: fixed; inset: 0; background: rgba(4,8,18,0.94); z-index: 500;
    display: none; flex-direction: column;
  }
  .ed-modal-topbar {
    height: 50px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
    padding: 0 16px; background: #0f172a; border-bottom: 1px solid #1e293b;
  }
  .ed-modal-nav, .ed-modal-modes { display: flex; align-items: center; gap: 8px; }
  #preview-counter { font-size: 13px; color: #cbd5e1; min-width: 56px; text-align: center; }
  .ed-modal-stage {
    flex: 1; min-height: 0; overflow: auto; display: flex;
    align-items: center; justify-content: center; padding: 20px;
  }

  .wysiwyg-preview-scaler {
    position: relative; flex-shrink: 0; overflow: hidden; border-radius: 8px;
    border: 1px solid #334155; box-shadow: 0 12px 36px rgba(0,0,0,0.45);
  }
  .wysiwyg-preview-host {
    position: relative; background: var(--bg, #0b1120); color: var(--txt, #e2e8f0); overflow: hidden;
  }
  .wysiwyg-preview-host .slide {
    position: relative; inset: auto; width: 100%; height: 100%;
    opacity: 1; visibility: visible; padding: 36px 48px;
  }
  .wysiwyg-preview-host .slide * {
    transition-duration: 0.01ms !important; animation-duration: 0.01ms !important;
  }
  .wysiwyg-stage-runtime { position: relative; width: 100%; height: 100%; min-height: 480px; }
  .wysiwyg-module-runtime { position: absolute; box-sizing: border-box; }
  .ed-md-actions { align-self: flex-end; margin-bottom: 8px; }
  .ed-md-modal-wrap { width: 100%; max-width: 900px; display: flex; flex-direction: column; gap: 8px; }
  .ed-md-pre {
    width: 100%; flex: 1; overflow: auto; background: #070d1a; color: #cbd5e1;
    border: 1px solid #1e293b; border-radius: 6px; padding: 12px;
    font-family: ui-monospace, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap;
  }

  .ed-toast {
    position: fixed; bottom: 38px; left: 50%; transform: translateX(-50%) translateY(10px);
    background: #1e293b; color: #f8fafc; border: 1px solid #38bdf8;
    padding: 8px 16px; border-radius: 8px; font-size: 12px; font-weight: 500;
    box-shadow: 0 10px 28px rgba(0,0,0,0.55); opacity: 0; pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; z-index: 600;
  }
  .ed-toast.visible { opacity: 1; transform: translateX(-50%) translateY(0); }

  .ed-ctx-menu {
    position: fixed; min-width: 168px; background: #0f172a; border: 1px solid #334155;
    border-radius: 8px; padding: 4px; box-shadow: 0 12px 32px rgba(0,0,0,0.6);
    display: none; flex-direction: column; gap: 2px; z-index: 550;
  }
  .ed-ctx-menu.open { display: flex; }
`;

function injectStyles() {
  if (!document.getElementById('showkit-base-css')) {
    const baseStyle = document.createElement('style');
    baseStyle.id = 'showkit-base-css';
    baseStyle.textContent = BASE_CSS;
    document.head.appendChild(baseStyle);
  }
  if (!document.getElementById('wysiwyg-editor-css')) {
    const edStyle = document.createElement('style');
    edStyle.id = 'wysiwyg-editor-css';
    edStyle.textContent = EDITOR_CSS;
    document.head.appendChild(edStyle);
  }
}

function normalizeSpec(rawSpec) {
  const spec = rawSpec && typeof rawSpec === 'object' ? deepClone(rawSpec) : {};
  if (!Array.isArray(spec.topics) || !spec.topics.length) {
    spec.topics = [{
      name: 'Thema 1',
      slides: [{
        title: 'Neue Folie',
        modules: [{ type: 'heading', text: 'Neue Folie', level: 1 }]
      }]
    }];
  }
  spec.topics.forEach((t, ti) => {
    if (!t.name) t.name = `Thema ${ti + 1}`;
    if (!Array.isArray(t.slides) || !t.slides.length) {
      t.slides = [{ title: 'Leere Folie', modules: [] }];
    }
    t.slides.forEach((s) => {
      if (!Array.isArray(s.modules)) s.modules = [];
    });
  });
  if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
  return spec;
}

function resolveCanvasColors(theme = {}) {
  return {
    bg: theme.bg || THEME_DEFAULTS.bg,
    panel: theme.panel || THEME_DEFAULTS.panel,
    txt: theme.txt || theme.ink || THEME_DEFAULTS.txt,
    mut: theme.mut || theme.muted || THEME_DEFAULTS.mut,
    blue: theme.blue || theme.accent || THEME_DEFAULTS.blue,
    purple: theme.purple || theme.accent2 || THEME_DEFAULTS.purple,
    line: theme.line || THEME_DEFAULTS.line
  };
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Mounts the modular WYSIWYG editor into `document.body`.
 * @param {Object} rawSpec
 * @param {string} [specUrl='/deck-spec.json']
 */
export async function mountWysiwygEditor(rawSpec, specUrl = '/deck-spec.json') {
  window.__SHOWKIT_EDIT = true;

  const existing = document.getElementById('wysiwyg-editor');
  if (existing) existing.remove();

  injectStyles();
  const fabricLib = await loadFabric();

  const spec = normalizeSpec(rawSpec);
  let curTopic = 0;
  let curSlide = 0;
  let leftTab = 'outline'; // 'outline' | 'modules'
  let inspectorTab = 'slide'; // 'module' | 'slide' | 'deck'
  let dirty = false;
  let slideHasEditor = false;
  let clipboardMod = null;
  let toastTimer = null;

  const historyBySlide = new Map();
  const slideKey = (ti = curTopic, si = curSlide) => `${ti}:${si}`;
  const getTopic = (ti = curTopic) => spec.topics[ti] || spec.topics[0];
  const getSlide = (ti = curTopic, si = curSlide) => getTopic(ti)?.slides?.[si] || getTopic(0)?.slides?.[0];

  // Build root layout
  const root = document.createElement('div');
  root.id = 'wysiwyg-editor';
  root.innerHTML = `
    <div class="ed-toolbar">
      <div class="ed-brand">
        <span>ShowKit Editor</span>
        <span class="ed-dirty-dot" id="ed-dirty-dot" title="Ungespeicherte Änderungen"></span>
      </div>
      <div class="ed-sep"></div>
      <button type="button" id="btn-add-slide" class="ed-btn" title="Neue Folie">+ Folie</button>
      <button type="button" id="btn-dup-slide" class="ed-btn" title="Folie duplizieren">Duplizieren</button>
      <button type="button" id="btn-del-slide" class="ed-btn danger" title="Aktuelle Folie löschen">Löschen</button>
      <div class="ed-sep"></div>
      <button type="button" id="btn-undo" class="ed-btn" title="Rückgängig (Ctrl+Z)" disabled>↶ Undo</button>
      <button type="button" id="btn-redo" class="ed-btn" title="Wiederherstellen (Ctrl+Shift+Z)" disabled>↷ Redo</button>
      <div class="ed-sep"></div>
      <button type="button" id="btn-grid" class="ed-btn active" title="Raster anzeigen (G)">Raster</button>
      <button type="button" id="btn-snap" class="ed-btn active" title="Einrasten (S)">Snap</button>
      <div class="ed-sep"></div>
      <button type="button" id="btn-zoom-out" class="ed-btn" title="Verkleinern">−</button>
      <span id="zoom-val" class="ed-zoom-lbl">100%</span>
      <button type="button" id="btn-zoom-in" class="ed-btn" title="Vergrößern">+</button>
      <button type="button" id="btn-zoom-reset" class="ed-btn" title="Auf Bühnengröße einpassen (F)">1:1</button>
      <div class="ed-spacer"></div>
      <button type="button" id="btn-split-preview" class="ed-btn" title="Split-Vorschau (P)">Split-Vorschau</button>
      <button type="button" id="btn-preview" class="ed-btn" title="Vollbild-Vorschau">Vorschau</button>
      <button type="button" id="btn-present" class="ed-btn" title="Präsentationsmodus starten">Präsentieren</button>
      <div class="ed-export-wrap">
        <button type="button" id="btn-export-png" class="ed-btn" title="Aktuelle Folie als PNG exportieren">PNG</button>
        <button type="button" id="btn-export-more" class="ed-btn" title="Weitere Export-Formate">Export ▾</button>
      </div>
      <button type="button" id="btn-save" class="ed-btn ed-primary" title="Speichern (Ctrl+S)">Speichern</button>
    </div>
    <div class="ed-workspace">
      <aside class="ed-left-panel">
        <div class="ed-tabs">
          <button type="button" class="ed-tab active" data-tab="outline">Gliederung</button>
          <button type="button" class="ed-tab" data-tab="modules">Module</button>
        </div>
        <div class="ed-left-body">
          <div class="ed-outline"></div>
          <div class="ed-palette" style="display:none"></div>
        </div>
      </aside>
      <main class="ed-canvas-area"></main>
      <div id="split-preview-host"></div>
      <aside class="ed-inspector"></aside>
    </div>
    <div class="ed-statusbar">
      <span id="ed-status-slide">Folie 1 / 1</span>
      <span id="ed-status-sel">Keine Auswahl | Entf: Löschen | Ctrl+C/V: Kopieren | P: Vorschau | Ctrl+S: Speichern</span>
    </div>
    <div id="preview-modal-host"></div>
  `;

  document.body.innerHTML = '';
  document.body.appendChild(root);

  const toastEl = document.createElement('div');
  toastEl.className = 'ed-toast';
  root.appendChild(toastEl);

  const exportMenu = document.createElement('div');
  exportMenu.className = 'ed-export-menu';
  exportMenu.innerHTML = `
    <button type="button" class="ed-export-item" data-fmt="html">HTML Export (.html)</button>
    <button type="button" class="ed-export-item" data-fmt="pdf">PDF Export (.pdf)</button>
    <button type="button" class="ed-export-item" data-fmt="pptx">PowerPoint Export (.pptx)</button>
    <button type="button" class="ed-export-item" data-fmt="json">Deck-Spec JSON (.json)</button>
  `;
  root.appendChild(exportMenu);

  const ctxMenu = document.createElement('div');
  ctxMenu.className = 'ed-ctx-menu';
  root.appendChild(ctxMenu);

  const outlineEl = root.querySelector('.ed-outline');
  const paletteEl = root.querySelector('.ed-palette');
  const canvasAreaEl = root.querySelector('.ed-canvas-area');
  const inspectorEl = root.querySelector('.ed-inspector');
  const splitHostEl = root.querySelector('#split-preview-host');
  const modalHostEl = root.querySelector('#preview-modal-host');

  function showToast(msg, ms = 2400) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), ms);
  }

  function setDirty(v = true) {
    dirty = !!v;
    root.querySelector('#ed-dirty-dot')?.classList.toggle('visible', dirty);
  }

  function refreshUndoRedoButtons() {
    const hist = historyBySlide.get(slideKey()) || createHistoryState();
    const uBtn = root.querySelector('#btn-undo');
    const rBtn = root.querySelector('#btn-redo');
    if (uBtn) uBtn.disabled = !canUndo(hist);
    if (rBtn) rBtn.disabled = !canRedo(hist);
  }

  function syncCanvasToSlide(markEditorCoords = false) {
    const slide = getSlide();
    if (!slide) return;
    if (markEditorCoords) slideHasEditor = true;
    slide.modules = canvasCtrl.exportSlideModules(slideHasEditor);
  }

  function commitSlideHistory(markEditorCoords = false) {
    syncCanvasToSlide(markEditorCoords);
    const key = slideKey();
    const hist = historyBySlide.get(key) || createHistoryState(50);
    const snap = canvasCtrl.exportSnapshots();
    historyBySlide.set(key, pushHistorySnapshot(hist, snap));
    setDirty(true);
    refreshUndoRedoButtons();
    refreshPreviewAndStatus();
  }

  function refreshPreviewAndStatus() {
    previewCtrl.refresh();
    const slide = getSlide();
    const totalSlides = spec.topics.reduce((a, t) => a + t.slides.length, 0);
    const globalIdx = getGlobalSlideIndex(spec, curTopic, curSlide) + 1;
    const statusSlide = root.querySelector('#ed-status-slide');
    if (statusSlide) {
      statusSlide.textContent = `Folie ${globalIdx} / ${totalSlides}: ${slide?.title || 'Ohne Titel'}`;
    }
    const sel = canvasCtrl.getSelectedModule();
    const statusSel = root.querySelector('#ed-status-sel');
    if (statusSel) {
      if (sel) {
        const dims = calcScaledDimensions(sel.fabricObj);
        statusSel.textContent = `${MODULE_NAMES[sel.kind] || sel.kind} | X:${Math.round(sel.fabricObj.left)} Y:${Math.round(sel.fabricObj.top)} B:${dims.w} H:${dims.h}`;
      } else {
        statusSel.textContent = 'Entf: Löschen | Ctrl+C/V: Kopieren | P: Vorschau | Ctrl+S: Speichern';
      }
    }
  }

  const previewCtrl = createPreviewController({
    getSpec: () => spec,
    getCurrentIndices: () => ({ ti: curTopic, si: curSlide }),
    onPresent: (globalIdx) => {
      window.location.href = `/?s=${globalIdx}`;
    },
    onToast: (msg) => showToast(msg)
  });
  previewCtrl.mount(splitHostEl, modalHostEl);

  const canvasCtrl = createCanvasController({
    fabric: fabricLib,
    colors: resolveCanvasColors(spec.theme),
    onSelect: (item) => {
      if (item) {
        if (inspectorTab !== 'deck') inspectorTab = 'module';
      } else if (inspectorTab === 'module') {
        inspectorTab = 'slide';
      }
      refreshInspectorPanel();
      refreshPreviewAndStatus();
    },
    onChange: () => {
      commitSlideHistory(true);
      refreshInspectorPanel();
      refreshOutlinePanel();
    },
    onZoomChange: (z) => {
      const zv = root.querySelector('#zoom-val');
      if (zv) zv.textContent = `${Math.round(z * 100)}%`;
    },
    onContextMenu: (cx, cy, id) => {
      openContextMenu(cx, cy, id);
    },
    onDropModule: (kind, x, y) => {
      addModuleAt(kind, x, y);
    },
    onDoubleClick: (item) => {
      if (!item) return;
      inspectorTab = 'module';
      refreshInspectorPanel();
      const firstInput = inspectorEl.querySelector('.ed-insp-body input[type="text"], .ed-insp-body textarea');
      firstInput?.focus();
    }
  });

  canvasCtrl.mount(canvasAreaEl);

  function buildPalette() {
    paletteEl.innerHTML = '';
    Object.entries(MODULE_CATEGORIES).forEach(([catName, kinds]) => {
      const hdr = document.createElement('div');
      hdr.className = 'ed-palette-cat';
      hdr.textContent = catName;
      paletteEl.appendChild(hdr);

      const grid = document.createElement('div');
      grid.className = 'ed-palette-grid';
      kinds.forEach((kind) => {
        const item = document.createElement('div');
        item.className = 'ed-palette-item';
        item.draggable = true;
        item.dataset.kind = kind;
        item.title = `${MODULE_NAMES[kind] || kind} hinzufügen (Ziehen oder Klicken)`;
        item.innerHTML = `
          <span class="ed-palette-ico">${MODULE_ICONS[kind] || '?'}</span>
          <span class="ed-palette-name">${MODULE_NAMES[kind] || kind}</span>
        `;
        item.addEventListener('dragstart', (e) => {
          if (e.dataTransfer) {
            e.dataTransfer.setData('text/plain', kind);
            e.dataTransfer.effectAllowed = 'copy';
          }
        });
        item.addEventListener('click', () => addModuleAt(kind));
        grid.appendChild(item);
      });
      paletteEl.appendChild(grid);
    });
  }

  function addModuleAt(kind, x, y) {
    const cfg = getDefaultConfig(kind);
    const bounds = x !== undefined && y !== undefined ? { x, y, ...MODULE_SIZES[kind] } : undefined;
    canvasCtrl.addModuleObject(kind, cfg, bounds);
    commitSlideHistory(true);
    inspectorTab = 'module';
    refreshOutlinePanel();
    refreshInspectorPanel();
  }

  function selectSlide(ti, si) {
    curTopic = Math.max(0, Math.min(spec.topics.length - 1, ti));
    const slides = getTopic(curTopic).slides;
    curSlide = Math.max(0, Math.min(slides.length - 1, si));

    const slide = getSlide();
    slideHasEditor = (slide?.modules || []).some((m) => m && m._editor);
    canvasCtrl.loadSlide(slide, resolveCanvasColors(spec.theme));

    const key = slideKey();
    if (!historyBySlide.has(key)) {
      historyBySlide.set(key, pushHistorySnapshot(createHistoryState(50), canvasCtrl.exportSnapshots()));
    }

    if (inspectorTab === 'module') inspectorTab = 'slide';
    refreshUndoRedoButtons();
    refreshOutlinePanel();
    refreshInspectorPanel();
    refreshPreviewAndStatus();
  }

  function refreshOutlinePanel() {
    renderOutline(
      outlineEl,
      { spec, curTopic, curSlide },
      {
        onSelectSlide: selectSlide,
        onAddTopic: () => {
          spec.topics.push({
            name: `Thema ${spec.topics.length + 1}`,
            slides: [{ title: 'Neue Folie', modules: [{ type: 'heading', text: 'Neue Folie', level: 1 }] }]
          });
          setDirty(true);
          selectSlide(spec.topics.length - 1, 0);
        },
        onRenameTopic: (ti, nextName, commit = true) => {
          if (!spec.topics[ti]) return;
          spec.topics[ti].name = nextName || `Thema ${ti + 1}`;
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
        },
        onMoveTopic: (ti, delta) => {
          const target = ti + delta;
          if (target < 0 || target >= spec.topics.length) return;
          const [t] = spec.topics.splice(ti, 1);
          spec.topics.splice(target, 0, t);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(target, 0);
        },
        onDuplicateTopic: (ti) => {
          const src = spec.topics[ti];
          if (!src) return;
          const copy = deepClone(src);
          copy.name = `${copy.name} (Kopie)`;
          spec.topics.splice(ti + 1, 0, copy);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(ti + 1, 0);
        },
        onDeleteTopic: (ti) => {
          if (spec.topics.length <= 1) return;
          spec.topics.splice(ti, 1);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(Math.min(ti, spec.topics.length - 1), 0);
        },
        onAddSlideInTopic: (ti) => {
          const t = spec.topics[ti];
          if (!t) return;
          t.slides.push({
            title: 'Neue Folie',
            modules: [{ type: 'heading', text: 'Neue Folie', level: 2 }]
          });
          setDirty(true);
          selectSlide(ti, t.slides.length - 1);
        },
        onMoveSlide: (ti, si, delta) => {
          const slides = spec.topics[ti]?.slides;
          const target = si + delta;
          if (!slides || target < 0 || target >= slides.length) return;
          const [s] = slides.splice(si, 1);
          slides.splice(target, 0, s);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(ti, target);
        },
        onDuplicateSlideAt: (ti, si) => {
          const slides = spec.topics[ti]?.slides;
          if (!slides || !slides[si]) return;
          const copy = deepClone(slides[si]);
          copy.title = `${copy.title || 'Folie'} (Kopie)`;
          slides.splice(si + 1, 0, copy);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(ti, si + 1);
        },
        onDeleteSlideAt: (ti, si) => {
          const slides = spec.topics[ti]?.slides;
          if (!slides) return;
          if (slides.length <= 1 && spec.topics.length <= 1) return;
          if (slides.length <= 1) {
            spec.topics.splice(ti, 1);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(Math.min(ti, spec.topics.length - 1), 0);
            return;
          }
          slides.splice(si, 1);
          historyBySlide.clear();
          setDirty(true);
          selectSlide(ti, Math.min(si, slides.length - 1));
        }
      }
    );
  }

  function refreshInspectorPanel() {
    const sel = canvasCtrl.getSelectedModule();
    let selectedModule = null;
    if (sel) {
      const dims = calcScaledDimensions(sel.fabricObj);
      selectedModule = {
        id: sel.id,
        kind: sel.kind,
        cfg: sel.cfg,
        bounds: {
          x: Math.round(sel.fabricObj.left),
          y: Math.round(sel.fabricObj.top),
          w: dims.w,
          h: dims.h
        }
      };
    }

    renderInspector(
      inspectorEl,
      {
        spec,
        curTopic,
        curSlide,
        selectedModule,
        inspectorTab,
        slideCanvasModified: slideHasEditor
      },
      {
        onSwitchInspectorTab: (tab) => {
          inspectorTab = tab;
          refreshInspectorPanel();
        },
        onUpdateSlideProps: (patch, commit) => {
          const slide = getSlide();
          if (!slide) return;
          Object.assign(slide, patch);
          if (patch.menuTitle === undefined && 'menuTitle' in patch) delete slide.menuTitle;
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
          else refreshPreviewAndStatus();
        },
        onRenameTopic: (ti, name, commit = true) => {
          if (!spec.topics[ti]) return;
          spec.topics[ti].name = name;
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
        },
        onRestoreFlowLayout: () => {
          const slide = getSlide();
          if (!slide) return;
          slideHasEditor = false;
          (slide.modules || []).forEach((m) => {
            if (m && typeof m === 'object') delete m._editor;
          });
          canvasCtrl.loadSlide(slide, resolveCanvasColors(spec.theme));
          const key = slideKey();
          historyBySlide.set(key, pushHistorySnapshot(historyBySlide.get(key) || createHistoryState(), canvasCtrl.exportSnapshots()));
          setDirty(true);
          refreshUndoRedoButtons();
          refreshInspectorPanel();
          refreshPreviewAndStatus();
          showToast('Flow-Layout wiederhergestellt');
        },
        onSelectModuleByIndex: (idx) => {
          const objs = canvasCtrl.getObjects();
          if (objs[idx]) {
            inspectorTab = 'module';
            canvasCtrl.selectModuleById(objs[idx].id);
          }
        },
        onUpdateDeckMeta: (patch, commit) => {
          Object.assign(spec, patch);
          setDirty(true);
          if (commit) previewCtrl.refresh();
        },
        onUpdateThemeColor: (key, val, commit) => {
          spec.theme[key] = val;
          canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
          setDirty(true);
          if (commit) previewCtrl.refresh();
          else previewCtrl.refresh();
        },
        onResetTheme: () => {
          spec.theme = {};
          canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
          setDirty(true);
          refreshInspectorPanel();
          previewCtrl.refresh();
          showToast('Standardfarben wiederhergestellt');
        },
        onBringToFront: (id) => {
          canvasCtrl.bringToFront(id);
          commitSlideHistory(slideHasEditor);
        },
        onSendToBack: (id) => {
          canvasCtrl.sendToBack(id);
          commitSlideHistory(slideHasEditor);
        },
        onDuplicateModule: (id) => {
          duplicateModuleById(id);
        },
        onDeleteModule: (id) => {
          deleteModuleById(id);
        },
        onUpdateModuleBounds: (id, bounds, commit) => {
          canvasCtrl.updateModuleVisual(id, bounds);
          slideHasEditor = true;
          if (commit) {
            commitSlideHistory(true);
          } else {
            syncCanvasToSlide(true);
            refreshPreviewAndStatus();
          }
        },
        onUpdateModuleCfg: (id, nextCfg, commit, rebuildInspector) => {
          const obj = canvasCtrl.getObjects().find((o) => o.id === id);
          if (!obj) return;
          obj.cfg = nextCfg;
          canvasCtrl.updateModuleVisual(id);
          if (commit) {
            commitSlideHistory(slideHasEditor);
            refreshOutlinePanel();
          } else {
            syncCanvasToSlide(slideHasEditor);
            refreshPreviewAndStatus();
          }
          if (rebuildInspector) refreshInspectorPanel();
        }
      }
    );
  }

  function deleteModuleById(id) {
    if (!id) return;
    if (canvasCtrl.removeModuleObject(id)) {
      commitSlideHistory(slideHasEditor);
      refreshOutlinePanel();
      refreshInspectorPanel();
    }
  }

  function duplicateModuleById(id) {
    const target = canvasCtrl.getObjects().find((o) => o.id === id);
    if (!target) return;
    const cloned = cloneModuleForClipboard(target);
    const pasted = createPastedModule(cloned, 20);
    if (!pasted) return;
    canvasCtrl.addModuleObject(pasted.kind, pasted.cfg, pasted._editor);
    commitSlideHistory(true);
    refreshOutlinePanel();
    refreshInspectorPanel();
  }

  function performUndo() {
    const key = slideKey();
    const hist = historyBySlide.get(key);
    if (!hist || !canUndo(hist)) return;
    const { state, snapshot } = undoSnapshot(hist);
    historyBySlide.set(key, state);
    const curSelId = canvasCtrl.getSelectedId();
    canvasCtrl.restoreSnapshots(snapshot, curSelId);
    syncCanvasToSlide(slideHasEditor);
    setDirty(true);
    refreshUndoRedoButtons();
    refreshOutlinePanel();
    refreshInspectorPanel();
    refreshPreviewAndStatus();
  }

  function performRedo() {
    const key = slideKey();
    const hist = historyBySlide.get(key);
    if (!hist || !canRedo(hist)) return;
    const { state, snapshot } = redoSnapshot(hist);
    historyBySlide.set(key, state);
    const curSelId = canvasCtrl.getSelectedId();
    canvasCtrl.restoreSnapshots(snapshot, curSelId);
    syncCanvasToSlide(slideHasEditor);
    setDirty(true);
    refreshUndoRedoButtons();
    refreshOutlinePanel();
    refreshInspectorPanel();
    refreshPreviewAndStatus();
  }

  async function saveDeck() {
    syncCanvasToSlide(slideHasEditor);
    const payload = JSON.stringify(spec, null, 2);
    const isFile = window.location?.protocol === 'file:';

    if (!isFile && typeof fetch === 'function') {
      try {
        const res = await fetch('/__save', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: payload
        });
        if (res.ok) {
          let ok = true;
          try {
            const json = await res.json();
            if (json && json.ok === false) ok = false;
          } catch (_) {}
          if (ok) {
            setDirty(false);
            showToast('Gespeichert ✓');
            return;
          }
        } else if (res.status !== 404 && res.status !== 405 && res.status !== 501) {
          const errText = await res.text().catch(() => '');
          showToast(`Fehler beim Speichern (${res.status}): ${errText || 'Serverfehler'}`, 3500);
          return;
        }
      } catch (_) {
        // Fall through to JSON download fallback when dev server endpoint is unreachable
      }
    }

    const fileName = (specUrl || 'deck-spec.json').split('/').pop() || 'deck-spec.json';
    triggerBlobDownload(new Blob([payload], { type: 'application/json' }), fileName);
    setDirty(false);
    showToast('Server nicht verfügbar: deck-spec.json heruntergeladen');
  }

  async function exportFormat(fmt) {
    if (fmt === 'json') {
      syncCanvasToSlide(slideHasEditor);
      const fileName = (specUrl || 'deck-spec.json').split('/').pop() || 'deck-spec.json';
      triggerBlobDownload(new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' }), fileName);
      showToast('JSON exportiert ✓');
      return;
    }

    try {
      showToast(`Exportiere ${fmt.toUpperCase()}...`);
      const res = await fetch(`/__export?format=${encodeURIComponent(fmt)}`);
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText);
        showToast(`${fmt.toUpperCase()}-Export fehlgeschlagen: ${msg || res.status}`, 3500);
        return;
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const match = /filename="?([^";]+)"?/i.exec(disp);
      const filename = match ? match[1] : `presentation.${fmt}`;
      triggerBlobDownload(blob, filename);
      showToast(`${fmt.toUpperCase()} exportiert ✓`);
    } catch (err) {
      showToast(`${fmt.toUpperCase()}-Export nicht verfügbar: ${err.message}`, 3500);
    }
  }

  function openContextMenu(cx, cy, id) {
    ctxMenu.innerHTML = '';
    if (id) {
      const actions = [
        { label: 'Duplizieren', fn: () => duplicateModuleById(id) },
        { label: 'In den Vordergrund', fn: () => { canvasCtrl.bringToFront(id); commitSlideHistory(slideHasEditor); } },
        { label: 'In den Hintergrund', fn: () => { canvasCtrl.sendToBack(id); commitSlideHistory(slideHasEditor); } },
        {
          label: 'Kopieren (Ctrl+C)',
          fn: () => {
            const item = canvasCtrl.getObjects().find((o) => o.id === id);
            if (item) {
              clipboardMod = cloneModuleForClipboard(item);
              showToast('Modul kopiert');
            }
          }
        },
        { label: 'Löschen (Entf)', danger: true, fn: () => deleteModuleById(id) }
      ];
      actions.forEach((a) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ed-export-item' + (a.danger ? ' danger' : '');
        btn.textContent = a.label;
        btn.addEventListener('click', () => {
          closePopups();
          a.fn();
        });
        ctxMenu.appendChild(btn);
      });
    } else if (clipboardMod) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-export-item';
      btn.textContent = 'Einfügen (Ctrl+V)';
      btn.addEventListener('click', () => {
        closePopups();
        pasteFromClipboard();
      });
      ctxMenu.appendChild(btn);
    } else {
      return;
    }

    ctxMenu.style.left = Math.min(window.innerWidth - 180, Math.max(8, cx)) + 'px';
    ctxMenu.style.top = Math.min(window.innerHeight - 180, Math.max(8, cy)) + 'px';
    ctxMenu.classList.add('open');
  }

  function closePopups() {
    exportMenu.classList.remove('open');
    ctxMenu.classList.remove('open');
  }

  function pasteFromClipboard() {
    if (!clipboardMod) return;
    const pasted = createPastedModule(clipboardMod, 20);
    if (!pasted) return;
    clipboardMod = deepClone(pasted);
    canvasCtrl.addModuleObject(pasted.kind, pasted.cfg, pasted._editor);
    commitSlideHistory(true);
    refreshOutlinePanel();
    refreshInspectorPanel();
  }

  // Wire left tabs
  root.querySelectorAll('.ed-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      leftTab = tabBtn.dataset.tab;
      root.querySelectorAll('.ed-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === leftTab));
      outlineEl.style.display = leftTab === 'outline' ? '' : 'none';
      paletteEl.style.display = leftTab === 'modules' ? '' : 'none';
    });
  });

  // Wire toolbar buttons
  root.querySelector('#btn-add-slide').addEventListener('click', () => {
    const t = getTopic();
    t.slides.splice(curSlide + 1, 0, {
      title: 'Neue Folie',
      modules: [{ type: 'heading', text: 'Neue Folie', level: 2 }]
    });
    historyBySlide.clear();
    setDirty(true);
    selectSlide(curTopic, curSlide + 1);
  });

  root.querySelector('#btn-dup-slide').addEventListener('click', () => {
    const t = getTopic();
    const copy = deepClone(getSlide());
    copy.title = `${copy.title || 'Folie'} (Kopie)`;
    t.slides.splice(curSlide + 1, 0, copy);
    historyBySlide.clear();
    setDirty(true);
    selectSlide(curTopic, curSlide + 1);
  });

  root.querySelector('#btn-del-slide').addEventListener('click', () => {
    const t = getTopic();
    if (t.slides.length <= 1 && spec.topics.length <= 1) {
      showToast('Die letzte verbleibende Folie kann nicht gelöscht werden.');
      return;
    }
    if (t.slides.length <= 1) {
      spec.topics.splice(curTopic, 1);
      historyBySlide.clear();
      setDirty(true);
      selectSlide(Math.min(curTopic, spec.topics.length - 1), 0);
      return;
    }
    t.slides.splice(curSlide, 1);
    historyBySlide.clear();
    setDirty(true);
    selectSlide(curTopic, Math.min(curSlide, t.slides.length - 1));
  });

  root.querySelector('#btn-undo').addEventListener('click', performUndo);
  root.querySelector('#btn-redo').addEventListener('click', performRedo);

  const btnGrid = root.querySelector('#btn-grid');
  btnGrid.addEventListener('click', () => {
    const next = !canvasCtrl.isGridEnabled();
    canvasCtrl.setGridEnabled(next);
    btnGrid.classList.toggle('active', next);
  });

  const btnSnap = root.querySelector('#btn-snap');
  btnSnap.addEventListener('click', () => {
    const next = !canvasCtrl.isSnapEnabled();
    canvasCtrl.setSnapEnabled(next);
    btnSnap.classList.toggle('active', next);
  });

  root.querySelector('#btn-zoom-in').addEventListener('click', () => canvasCtrl.zoomIn());
  root.querySelector('#btn-zoom-out').addEventListener('click', () => canvasCtrl.zoomOut());
  root.querySelector('#btn-zoom-reset').addEventListener('click', () => canvasCtrl.fitToView());

  const btnSplit = root.querySelector('#btn-split-preview');
  btnSplit.addEventListener('click', () => {
    const open = previewCtrl.toggleSplit();
    btnSplit.classList.toggle('active', open);
    requestAnimationFrame(() => canvasCtrl.fitToView());
  });

  root.querySelector('#btn-preview').addEventListener('click', () => previewCtrl.openModal('live'));
  root.querySelector('#btn-present').addEventListener('click', () => {
    window.location.href = `/?s=${getGlobalSlideIndex(spec, curTopic, curSlide)}`;
  });

  root.querySelector('#btn-export-png').addEventListener('click', () => {
    const dataUrl = canvasCtrl.exportPngDataUrl(2);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `slide-${getGlobalSlideIndex(spec, curTopic, curSlide) + 1}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('PNG exportiert ✓');
  });

  const btnExportMore = root.querySelector('#btn-export-more');
  btnExportMore.addEventListener('click', (e) => {
    e.stopPropagation();
    const rect = btnExportMore.getBoundingClientRect();
    exportMenu.style.left = Math.max(8, rect.right - 170) + 'px';
    exportMenu.style.top = rect.bottom + 4 + 'px';
    exportMenu.classList.toggle('open');
  });
  exportMenu.querySelectorAll('.ed-export-item').forEach((item) => {
    item.addEventListener('click', () => {
      closePopups();
      exportFormat(item.dataset.fmt);
    });
  });

  root.querySelector('#btn-save').addEventListener('click', saveDeck);

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ed-export-wrap') && !e.target.closest('.ed-export-menu')) {
      exportMenu.classList.remove('open');
    }
    if (!e.target.closest('.ed-ctx-menu')) {
      ctxMenu.classList.remove('open');
    }
  });

  // Keyboard shortcuts
  const onKeyDown = (e) => {
    const tag = e.target?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Escape') {
      closePopups();
      if (previewCtrl.isModalOpen()) previewCtrl.closeModal();
      return;
    }

    if (previewCtrl.isModalOpen()) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        previewCtrl.stepModal(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        previewCtrl.stepModal(1);
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveDeck();
      return;
    }

    if (isTyping) return;

    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      performUndo();
    } else if ((mod && e.key.toLowerCase() === 'z' && e.shiftKey) || (mod && e.key.toLowerCase() === 'y')) {
      e.preventDefault();
      performRedo();
    } else if (mod && e.key.toLowerCase() === 'c') {
      const sel = canvasCtrl.getSelectedModule();
      if (sel) {
        e.preventDefault();
        clipboardMod = cloneModuleForClipboard(sel);
        showToast('Modul kopiert');
      }
    } else if (mod && e.key.toLowerCase() === 'v') {
      if (clipboardMod) {
        e.preventDefault();
        pasteFromClipboard();
      }
    } else if (mod && e.key.toLowerCase() === 'd') {
      const sel = canvasCtrl.getSelectedModule();
      if (sel) {
        e.preventDefault();
        duplicateModuleById(sel.id);
      }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const sel = canvasCtrl.getSelectedModule();
      if (sel) {
        e.preventDefault();
        deleteModuleById(sel.id);
      }
    } else if (!mod && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      const open = previewCtrl.toggleSplit();
      btnSplit.classList.toggle('active', open);
      requestAnimationFrame(() => canvasCtrl.fitToView());
    } else if (!mod && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      btnGrid.click();
    } else if (!mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      btnSnap.click();
    } else if (!mod && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      canvasCtrl.fitToView();
    } else if (!mod && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const sel = canvasCtrl.getSelectedModule();
      if (!sel) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      canvasCtrl.updateModuleVisual(sel.id, {
        x: Math.round(sel.fabricObj.left) + dx,
        y: Math.round(sel.fabricObj.top) + dy
      });
      commitSlideHistory(true);
      refreshInspectorPanel();
    }
  };
  document.addEventListener('keydown', onKeyDown);

  buildPalette();
  selectSlide(0, 0);
  requestAnimationFrame(() => canvasCtrl.fitToView());
  return { spec, canvas: canvasCtrl, preview: previewCtrl };
}

// Browser auto-boot when loaded via ?edit=2
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const params = new URLSearchParams(window.location?.search || '');
  if (params.get('edit') === '2') {
    window.__SHOWKIT_EDIT = true;
    const boot = () => {
      if (window.SHOWKIT_SPEC) {
        mountWysiwygEditor(window.SHOWKIT_SPEC, '/deck-spec.json');
      } else {
        fetch('/deck-spec.json')
          .then((r) => r.json())
          .then((spec) => mountWysiwygEditor(spec, '/deck-spec.json'))
          .catch(() => mountWysiwygEditor({}, '/deck-spec.json'));
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }
}
