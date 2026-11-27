/**
 * @file src/editor-wysiwyg.js: Unified Studio WYSIWYG editor entry point for ShowKit (?edit, ?edit=1, ?edit=2).
 * Coordinates the live-slide Fabric.js stage (`./wysiwyg/canvas.js`), lossless history/clipboard/alignment
 * (`./wysiwyg/history.js`), filmstrip outline & property inspectors (`./wysiwyg/inspector.js`),
 * live DOM/SVG + Markdown preview (`./wysiwyg/preview.js`), and dev-server/Git persistence.
 */

import { BASE_CSS, THEME_DEFAULTS, THEME_DESIGN_STYLES, THEME_HEADER_STYLES, MODULE_VARIANTS, applyTheme } from './style.js';
import { renderNotesMarkdown, resolveSlideSpeaker } from './dom.js';
import { mergeDeckSpecs } from './merge-spec.js';
import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  MODULE_KINDS,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  MODULE_COLORS,
  MODULE_CATEGORIES,
  CHART_KINDS,
  CHART_KIND_NAMES,
  getDefaultChartConfig,
  mergeChartsToCombo,
  getDefaultConfig,
  getKpiCardsLayout,
  getRecommendedModuleSize,
  computeNextKpiBounds,
  SLIDE_TEMPLATES,
  createSlideFromTemplate,
  DECK_THEMES,
  THEME_PATTERNS,
  THEME_FONT_PRESETS,
  getAllDeckThemes,
  findDeckThemeById,
  addCustomTheme,
  removeCustomTheme,
  loadCustomSnippets,
  addCustomSnippet,
  removeCustomSnippet,
  DECK_TEMPLATES,
  createDeckFromTemplate,
  saveBrandKit,
  removeBrandKit
} from './wysiwyg/defaults.js';
import { openChartGalleryModal } from './wysiwyg/chart-gallery.js';
import {
  deepClone,
  calcScaledDimensions,
  snapshotModule,
  createHistoryState,
  createDeckUndoManager,
  canUndo,
  canRedo,
  pushHistorySnapshot,
  undoSnapshot,
  redoSnapshot,
  cloneModuleForClipboard,
  createPastedModule,
  alignModuleBounds,
  computeEqualSpacingSnap,
  reorderModuleZ,
  reorderSlidesInSpec,
  duplicateSlidesInSpec,
  deleteSlidesInSpec
} from './wysiwyg/history.js';
import { loadFabric, createCanvasController } from './wysiwyg/canvas.js';
import {
  renderOutline,
  updateActiveOutlineSlide,
  renderInspector,
  updateInspectorBounds,
  renderLayersPanel
} from './wysiwyg/inspector.js';
import { createPreviewController, getGlobalSlideIndex, renderSlideMiniPreview } from './wysiwyg/preview.js';
import { applySemanticLayout, pickAutoLayoutPreset } from './sdk/layouts.js';
import { START_SCREEN_CSS, createStartScreenController } from './wysiwyg/startscreen.js';
import {
  STUDIO_UI_THEMES,
  STUDIO_UI_DYNAMIC_MODES,
  STUDIO_UI_ACCENT_PRESETS,
  resolveStudioUiTheme,
  loadStudioUiThemePref,
  saveStudioUiThemePref,
  applyStudioUiTheme
} from './wysiwyg/ui-themes.js';
import {
  parseMarkdownToSpec,
  parseImportSource,
  detectImportFormat,
  extractModulesFromImport,
  buildImageGalleryModules,
  buildImageSlides
} from './wysiwyg/markdown-import.js';
import {
  findInDeckSpec,
  replaceInDeckSpec,
  filterCommandActions,
  computeContrastRatio,
  lintDeckSpec,
  applyLintAutoFix
} from './wysiwyg/command-tools.js';

export {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  MODULE_KINDS,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  MODULE_COLORS,
  MODULE_CATEGORIES,
  CHART_KINDS,
  CHART_KIND_NAMES,
  getDefaultChartConfig,
  mergeChartsToCombo,
  getDefaultConfig,
  getKpiCardsLayout,
  getRecommendedModuleSize,
  computeNextKpiBounds,
  SLIDE_TEMPLATES,
  createSlideFromTemplate,
  DECK_THEMES,
  THEME_PATTERNS,
  THEME_FONT_PRESETS,
  getAllDeckThemes,
  findDeckThemeById,
  addCustomTheme,
  removeCustomTheme,
  loadCustomSnippets,
  addCustomSnippet,
  removeCustomSnippet,
  DECK_TEMPLATES,
  createDeckFromTemplate,
  deepClone,
  calcScaledDimensions,
  snapshotModule,
  createHistoryState,
  createDeckUndoManager,
  canUndo,
  canRedo,
  pushHistorySnapshot,
  undoSnapshot,
  redoSnapshot,
  cloneModuleForClipboard,
  createPastedModule,
  alignModuleBounds,
  computeEqualSpacingSnap,
  reorderModuleZ,
  computeContrastRatio,
  lintDeckSpec,
  applyLintAutoFix,
  STUDIO_UI_THEMES,
  resolveStudioUiTheme,
  applyStudioUiTheme
};

const EDITOR_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; height: 100%; overflow: hidden;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0);
    font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    font-size: 13px;
  }
  #wysiwyg-editor {
    position: fixed; inset: 0; display: flex; flex-direction: column;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0); overflow: hidden; z-index: 100;
  }
  .ed-toolbar {
    flex-shrink: 0; display: flex; flex-direction: column;
    background: var(--ui-panel, #0f172a); border-bottom: 1px solid var(--ui-border, #1e293b);
    overflow: visible; user-select: none;
  }
  .ed-toolbar-row {
    min-height: 40px; display: flex; align-items: center; flex-wrap: wrap; gap: 6px;
    padding: 5px 12px;
  }
  .ed-toolbar-row + .ed-toolbar-row {
    min-height: 36px; padding: 4px 12px;
    background: var(--ui-panel-alt, #0b1324); border-top: 1px solid var(--ui-border, #1e293b);
  }
  .ed-brand {
    font-weight: 700; font-size: 14px; color: var(--ui-accent, #38bdf8);
    margin-right: 6px; white-space: nowrap; display: flex; align-items: center; gap: 6px;
  }
  .ed-dirty-dot {
    width: 8px; height: 8px; border-radius: 50%; background: #f59e0b; display: none;
  }
  .ed-dirty-dot.visible { display: inline-block; }
  .ed-sep { width: 1px; height: 22px; background: var(--ui-border, #1e293b); margin: 0 2px; flex-shrink: 0; }
  .ed-spacer { flex: 1; min-width: 8px; }
  .ed-btn {
    background: var(--ui-border, #1e293b); color: var(--ui-txt, #e2e8f0); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 6px; padding: 5px 10px; font-size: 12px; font-weight: 500;
    cursor: pointer; white-space: nowrap; transition: background 0.12s, border-color 0.12s;
  }
  .ed-btn:hover:not(:disabled) { background: var(--ui-border-strong, #334155); border-color: #475569; }
  .ed-btn:disabled { opacity: 0.42; cursor: not-allowed; }
  .ed-btn.active { background: #0369a1; border-color: var(--ui-accent, #38bdf8); color: #fff; }
  .ed-btn.ed-primary { background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff; font-weight: 600; }
  .ed-btn.ed-primary:hover:not(:disabled) { background: #0369a1; }
  .ed-btn.ed-btn-accent {
    background: rgba(14, 116, 144, 0.22); border-color: rgba(56, 189, 248, 0.42); color: #e0f2fe;
  }
  .ed-btn.ed-btn-accent:hover:not(:disabled) {
    background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: #fff;
  }
  .ed-btn.danger, .ed-mini-btn.danger { color: #fca5a5; }
  .ed-btn.danger:hover:not(:disabled) { background: #7f1d1d; border-color: #ef4444; color: #fff; }
  .ed-btn-sm { padding: 4px 8px; font-size: 11px; }
  .ed-btn-xs { padding: 2px 6px; font-size: 11px; }
  .ed-btn-block { width: 100%; }
  .ed-btn-ico-row { display: inline-flex; align-items: center; justify-content: center; gap: 7px; }
  .ed-btn-block.ed-btn-ico-row { display: flex; }

  .ed-csv-quick-btn {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    width: 100%; padding: 6px 9px; margin-bottom: 6px;
    background: linear-gradient(180deg, rgba(30, 41, 59, 0.88), rgba(15, 23, 42, 0.96));
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 7px; color: var(--ui-txt, #e2e8f0);
    font-size: 11.5px; font-weight: 500; text-align: left;
  }
  .ed-csv-quick-btn:hover:not(:disabled) {
    border-color: var(--ui-accent, #38bdf8); color: var(--ui-txt-strong, #f8fafc);
    background: linear-gradient(180deg, rgba(14, 116, 144, 0.22), rgba(15, 23, 42, 0.98));
  }
  .ed-csv-quick-btn.active {
    border-color: var(--ui-accent, #38bdf8); background: rgba(2, 132, 199, 0.14); color: var(--ui-txt-strong, #f8fafc);
    box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.18);
  }
  .ed-csv-quick-left { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
  .ed-csv-quick-ico {
    width: 22px; height: 22px; border-radius: 5px; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
    background: rgba(56, 189, 248, 0.14); border: 1px solid rgba(56, 189, 248, 0.28);
    color: var(--ui-accent, #38bdf8);
  }
  .ed-csv-quick-ico svg { width: 13px; height: 13px; }
  .ed-csv-quick-right { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .ed-csv-quick-badge {
    font-size: 9.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase;
    padding: 1px 6px; border-radius: 999px;
    background: rgba(15, 23, 42, 0.85); border: 1px solid var(--ui-border-strong, #334155); color: var(--ui-muted, #94a3b8);
  }
  .ed-csv-quick-chev { width: 12px; height: 12px; color: var(--ui-muted, #94a3b8); transition: transform 0.15s; }
  .ed-csv-quick-btn.active .ed-csv-quick-chev { transform: rotate(180deg); color: var(--ui-accent, #38bdf8); }
  .ed-chart-csv-quick-body {
    margin-bottom: 8px; padding: 8px; border-radius: 7px;
    background: #09101f; border: 1px solid var(--ui-border-strong, #334155);
  }
  .ed-csv-quick-ta {
    font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11.5px;
  }
  .ed-chart-csv-quick-actions {
    display: flex; align-items: center; gap: 6px; margin-top: 6px; flex-wrap: wrap;
  }
  .ed-git-hint-code {
    margin-top: 8px; padding: 6px 10px; border-radius: 6px;
    background: #09101f; border: 1px solid var(--ui-border-strong, #334155); color: var(--ui-accent, #38bdf8);
    font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11.5px;
    user-select: all; word-break: break-all;
  }
  .ed-zoom-lbl { font-size: 12px; color: var(--ui-muted, #94a3b8); min-width: 42px; text-align: center; }

  .ed-export-wrap { position: relative; display: inline-flex; }
  .ed-export-menu {
    position: fixed; min-width: 230px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 8px; padding: 4px; box-shadow: 0 12px 32px rgba(0,0,0,0.55);
    display: none; flex-direction: column; gap: 2px; z-index: 400;
  }
  .ed-export-menu.open { display: flex; }
  .ed-export-item {
    background: transparent; color: var(--ui-txt, #e2e8f0); border: none; text-align: left;
    padding: 7px 10px; border-radius: 5px; font-size: 12px; cursor: pointer;
  }
  .ed-export-item:hover { background: var(--ui-border, #1e293b); color: var(--ui-accent, #38bdf8); }
  .ed-export-sep { height: 1px; background: var(--ui-border, #1e293b); margin: 3px 6px; }
  .ed-export-item-accent { color: var(--ui-accent, #38bdf8); font-weight: 600; }

  .ed-theme-wrap { position: relative; display: inline-flex; }
  .ed-theme-menu {
    position: fixed; min-width: 230px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 8px; padding: 6px; box-shadow: 0 12px 32px rgba(0,0,0,0.55);
    display: none; flex-direction: column; gap: 3px; z-index: 400;
  }
  .ed-theme-menu.open { display: flex; }
  .ed-theme-item {
    display: flex; align-items: center; gap: 8px; width: 100%;
    background: transparent; color: var(--ui-txt, #e2e8f0); border: 1px solid transparent; text-align: left;
    padding: 6px 9px; border-radius: 6px; font-size: 12px; cursor: pointer;
  }
  .ed-theme-item:hover { background: var(--ui-border, #1e293b); border-color: var(--ui-border-strong, #334155); }
  .ed-theme-item.active { background: #172554; border-color: var(--ui-accent, #38bdf8); color: #ffffff; font-weight: 600; }
  .ed-theme-dot {
    width: 16px; height: 16px; border-radius: 99px; border: 1px solid rgba(148,163,184,0.45); flex-shrink: 0;
  }
  .ed-design-style-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-bottom: 6px;
  }
  .ed-design-style-card {
    display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
    padding: 7px 8px; border-radius: 6px; cursor: pointer; text-align: left;
    background: var(--ui-bg, #0d1117); border: 1px solid var(--ui-border-strong, #334155);
    color: var(--ui-txt, #e6edf3); transition: border-color 0.12s, background 0.12s;
  }
  .ed-design-style-card:hover { border-color: var(--ui-accent, #38bdf8); }
  .ed-design-style-card.active {
    border-color: var(--ui-accent, #38bdf8);
    background: var(--ui-accent-soft, rgba(56, 189, 248, 0.14));
  }
  .ed-design-style-name { font-size: 11px; font-weight: 700; color: var(--ui-txt, #e6edf3); }
  .ed-design-style-desc { font-size: 10px; color: var(--ui-muted, #8b949e); line-height: 1.25; }
  .ed-mod-variant-bar {
    display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 0 8px;
    border-bottom: 1px solid var(--ui-border-strong, #334155); margin-bottom: 8px;
  }
  .ed-variant-chip { padding: 4px 10px; min-height: 24px; line-height: 1.2; border-radius: 6px; border: 1px solid var(--ui-border-strong, #334155); background: transparent; color: var(--ui-muted, #94a3b8); font-size: 11px; font-weight: 600; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: all 0.12s; }
  .ed-variant-chip:hover { color: var(--ui-txt, #e6edf3); border-color: var(--ui-accent, #38bdf8); }
  .ed-variant-chip.active {
    background: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8);
    color: var(--ui-accent-ink, #04121f); font-weight: 600;
  }
  .ed-cs-panel {
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 8px;
    background: rgba(15, 23, 42, 0.45); margin: 6px 0 10px; overflow: hidden;
  }
  .ed-cs-summary {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 7px 10px; font-size: 11.5px; font-weight: 700; color: var(--ui-txt, #e6edf3);
    cursor: pointer; list-style: none; user-select: none;
  }
  .ed-cs-summary::-webkit-details-marker { display: none; }
  .ed-cs-summary-left { display: flex; align-items: center; gap: 6px; }
  .ed-cs-badge {
    font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px;
    background: var(--ui-accent-soft, rgba(56, 189, 248, 0.16)); color: var(--ui-accent, #38bdf8);
  }
  .ed-cs-reset-btn {
    font-size: 10px; font-weight: 600; padding: 2px 6px; border-radius: 5px;
    border: 1px solid var(--ui-border-strong, #334155); background: transparent;
    color: var(--ui-muted, #94a3b8); cursor: pointer;
  }
  .ed-cs-reset-btn:hover { color: #f87171; border-color: #f87171; }
  .ed-cs-body {
    padding: 8px 10px 10px; border-top: 1px solid var(--ui-border-strong, #334155);
    display: flex; flex-direction: column; gap: 9px;
  }
  .ed-cs-group { display: flex; flex-direction: column; gap: 5px; }
  .ed-cs-group-title {
    font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em;
    color: var(--ui-muted, #94a3b8);
  }
  .ed-cs-chips { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
  .ed-cs-chip {
    padding: 3px 8px; min-height: 22px; border-radius: 5px;
    border: 1px solid var(--ui-border-strong, #334155); background: transparent;
    color: var(--ui-muted, #94a3b8); font-size: 10.5px; font-weight: 600; cursor: pointer;
  }
  .ed-cs-chip:hover { color: var(--ui-txt, #e6edf3); border-color: var(--ui-accent, #38bdf8); }
  .ed-cs-chip.active {
    background: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8);
    color: var(--ui-accent-ink, #04121f);
  }
  .ed-cs-slider-row {
    display: grid; grid-template-columns: 92px 1fr 42px; align-items: center; gap: 6px;
    font-size: 10.5px; color: var(--ui-muted, #94a3b8);
  }
  .ed-cs-slider-row input[type="range"] { width: 100%; accent-color: var(--ui-accent, #38bdf8); }
  .ed-cs-val-btn {
    background: transparent; border: none; color: var(--ui-txt, #e6edf3);
    font-size: 10.5px; font-variant-numeric: tabular-nums; text-align: right; cursor: pointer; padding: 0;
  }
  .ed-cs-swatches { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
  .ed-cs-swatch {
    width: 18px; height: 18px; border-radius: 999px; border: 1.5px solid var(--ui-border-strong, #334155);
    cursor: pointer; padding: 0;
  }
  .ed-cs-swatch.active { box-shadow: 0 0 0 2px var(--ui-accent, #38bdf8); }
  .ed-cs-color-inp {
    width: 24px; height: 22px; padding: 0; border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; background: transparent; cursor: pointer;
  }
  .ed-theme-preset-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px;
  }
  .ed-theme-preset-card {
    display: flex; flex-direction: column; align-items: flex-start; gap: 5px;
    padding: 7px 8px; border-radius: 7px; border: 1px solid var(--ui-border-strong, #334155);
    background: var(--ui-panel-alt, #0b1324); color: var(--ui-txt, #e2e8f0); cursor: pointer; text-align: left;
  }
  .ed-theme-preset-card:hover { border-color: var(--ui-accent, #38bdf8); background: #131f38; }
  .ed-theme-preset-card.active { border-color: var(--ui-accent, #38bdf8); background: #172554; box-shadow: 0 0 0 1px var(--ui-accent, #38bdf8); }
  .ed-theme-swatches { display: flex; gap: 3px; width: 100%; }
  .ed-theme-swatch {
    flex: 1; height: 8px; border-radius: 3px; border: 1px solid rgba(148,163,184,0.28);
  }
  .ed-theme-preset-name {
    font-size: 11px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
  }
  .ed-theme-preset-head {
    display: flex; align-items: center; justify-content: space-between; gap: 4px; width: 100%; min-width: 0;
  }
  .ed-theme-preset-del {
    font-size: 10px; color: var(--ui-muted, #94a3b8); padding: 0 3px; border-radius: 3px; line-height: 1.2; flex-shrink: 0;
  }
  .ed-theme-preset-del:hover { color: var(--ui-danger, #f87171); background: rgba(248,113,113,0.16); }
  .ed-custom-theme-row {
    display: flex; gap: 6px; align-items: center; margin-top: 2px;
  }
  .ed-custom-theme-row .ed-input { flex: 1; min-width: 0; }
  .ed-pattern-grid {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin-bottom: 10px;
  }
  .ed-pattern-card {
    display: flex; align-items: center; gap: 7px; padding: 5px 7px;
    border-radius: 7px; border: 1px solid var(--ui-border-strong, #334155); background: var(--ui-panel-alt, #0b1324);
    color: var(--ui-txt, #e2e8f0); cursor: pointer; text-align: left;
  }
  .ed-pattern-card:hover { border-color: var(--ui-accent, #38bdf8); background: #131f38; }
  .ed-pattern-card.active { border-color: var(--ui-accent, #38bdf8); background: #172554; box-shadow: 0 0 0 1px var(--ui-accent, #38bdf8); }
  .ed-pattern-thumb {
    position: relative; width: 30px; height: 22px; border-radius: 4px; overflow: hidden;
    border: 1px solid rgba(148,163,184,0.3); flex-shrink: 0; display: block;
  }
  .ed-pattern-thumb .slide {
    position: absolute; inset: 0; width: 100%; height: 100%; padding: 0;
    opacity: 1; visibility: visible; transform: none; contain: none;
  }
  .ed-pattern-name {
    font-size: 11px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }

  .ed-workspace { flex: 1; min-height: 0; display: flex; overflow: hidden; }

  .ed-left-panel {
    width: 264px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column;
    background: var(--ui-panel, #0f172a); border-right: 1px solid var(--ui-border, #1e293b);
  }
  .ed-tabs { display: flex; border-bottom: 1px solid var(--ui-border, #1e293b); flex-shrink: 0; }
  .ed-tab {
    flex: 1; min-width: 0; padding: 8px 3px; background: transparent; border: none;
    color: var(--ui-muted, #94a3b8); font-size: 11px; font-weight: 600; cursor: pointer;
    border-bottom: 2px solid transparent; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .ed-tab.active { color: var(--ui-accent, #38bdf8); border-bottom-color: var(--ui-accent, #38bdf8); background: rgba(56,189,248,0.06); }
  .ed-left-body { flex: 1; min-height: 0; overflow-y: auto; padding: 10px; }

  .ed-outline-top { margin-bottom: 8px; }
  .ed-topic-group { margin-bottom: 12px; }
  .ed-topic-header {
    display: flex; align-items: center; justify-content: space-between; gap: 4px;
    padding: 6px 8px; border-radius: 6px; background: #162033;
    border: 1px solid var(--ui-border, #1e293b); font-weight: 600; font-size: 12px; color: var(--ui-txt, #cbd5e1);
    cursor: pointer; margin-bottom: 6px; transition: border-color 0.12s, background 0.12s;
  }
  .ed-topic-header.active { border-color: var(--ui-accent, #38bdf8); color: var(--ui-accent, #38bdf8); }
  .ed-topic-header.ed-drop-into { border-color: var(--ui-accent, #38bdf8); background: rgba(56,189,248,0.16); }
  .ed-topic-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ed-topic-speaker {
    flex: none; font-size: 10px; font-weight: 700; padding: 1px 6px; border-radius: 999px;
    background: rgba(56,189,248,0.14); border: 1px solid rgba(56,189,248,0.38); color: #bae6fd;
    max-width: 78px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ed-slide-item {
    display: flex; flex-direction: column; gap: 5px; padding: 6px; margin: 4px 0 7px 6px;
    border-radius: 7px; cursor: pointer; font-size: 12px; color: var(--ui-txt, #cbd5e1);
    background: var(--ui-surface, #131d31); border: 1px solid var(--ui-border, #1e293b); transition: border-color 0.12s, background 0.12s;
  }
  .ed-slide-item:hover { background: #1a2740; border-color: var(--ui-border-strong, #334155); }
  .ed-slide-item.active { background: rgba(56,189,248,0.14); border-color: var(--ui-accent, #38bdf8); color: #fff; }
  .ed-slide-item.selected { background: var(--ui-accent-soft, rgba(56,189,248,0.12)); border-color: var(--ui-accent, #38bdf8); box-shadow: inset 3px 0 0 var(--ui-accent, #38bdf8); }
  .ed-slide-item.ed-dragging { opacity: 0.45; }
  .ed-slide-item.ed-drop-before { box-shadow: 0 -2px 0 0 var(--ui-accent, #38bdf8); }
  .ed-slide-item.ed-drop-after { box-shadow: 0 2px 0 0 var(--ui-accent, #38bdf8); }
  .ed-topic-group.ed-drop-into { outline: 1.5px dashed var(--ui-accent, #38bdf8); outline-offset: 2px; border-radius: 7px; }
  .ed-slide-card-top { position: relative; width: 100%; }
  .ed-slide-check {
    position: absolute; top: 5px; left: 5px; z-index: 4; width: 15px; height: 15px;
    margin: 0; cursor: pointer; accent-color: var(--ui-accent, #38bdf8);
    opacity: 0; transition: opacity 0.12s;
  }
  .ed-slide-item:hover .ed-slide-check,
  .ed-slide-item.selected .ed-slide-check,
  .ed-slide-check:checked { opacity: 1; }
  .ed-outline-bulk-bar {
    position: sticky; top: 0; z-index: 8; margin-bottom: 8px; padding: 7px 8px;
    background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-accent, #38bdf8);
    border-radius: 8px; display: flex; flex-direction: column; gap: 6px;
    box-shadow: 0 8px 20px var(--ui-shadow, rgba(0,0,0,0.45));
  }
  .ed-outline-bulk-count { font-size: 11px; font-weight: 700; color: var(--ui-accent, #38bdf8); }
  .ed-outline-bulk-row { display: flex; align-items: center; gap: 4px; }
  .ed-outline-bulk-row .ed-input { flex: 1; min-width: 0; font-size: 11px; padding: 3px 5px; }
  .ed-slide-fav-btn { color: var(--ui-warn, #fbbf24); }
  .ed-slide-thumb {
    position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden;
    border-radius: 5px; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b);
  }
  .ed-slide-card-tools {
    position: absolute; top: 4px; right: 4px; z-index: 3;
    background: rgba(15, 23, 42, 0.9); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; padding: 2px; opacity: 0; transition: opacity 0.12s;
  }
  .ed-slide-item:hover .ed-slide-card-tools,
  .ed-slide-item.active .ed-slide-card-tools { opacity: 1; }
  .ed-slide-meta { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ed-slide-num { color: var(--ui-muted, #94a3b8); font-size: 11px; font-weight: 600; min-width: 16px; }
  .ed-slide-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ed-slide-count {
    font-size: 10px; color: var(--ui-muted, #94a3b8); background: var(--ui-border, #1e293b); padding: 1px 5px; border-radius: 99px;
  }
  .ed-outline-tools { display: inline-flex; gap: 2px; opacity: 0.72; }
  .ed-topic-header:hover .ed-outline-tools,
  .ed-slide-item:hover .ed-outline-tools,
  .ed-nested-sum:hover .ed-outline-tools { opacity: 1; }
  .ed-slide-fav-btn.active { color: #fbbf24; }
  .ed-mini-btn {
    background: var(--ui-border, #1e293b); border: 1px solid var(--ui-border-strong, #334155); color: var(--ui-txt, #cbd5e1);
    width: 18px; height: 18px; border-radius: 4px; font-size: 11px; line-height: 1;
    cursor: pointer; padding: 0; display: inline-flex; align-items: center; justify-content: center;
  }
  .ed-mini-btn:hover:not(:disabled) { background: var(--ui-border-strong, #334155); color: #fff; }
  .ed-mini-btn:disabled { opacity: 0.35; cursor: not-allowed; }
  .ed-inline-rename {
    flex: 1; min-width: 0; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-accent, #38bdf8); color: #fff;
    border-radius: 4px; padding: 2px 5px; font-size: 12px;
  }

  .ed-palette-cat {
    font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em;
    color: var(--ui-dim, #64748b); font-weight: 700; margin: 10px 0 6px;
  }
  .ed-palette-cat:first-child { margin-top: 2px; }
  .ed-palette-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .ed-palette-item {
    display: flex; flex-direction: column; align-items: center; gap: 4px;
    padding: 9px 6px; border-radius: 7px; background: #162033; border: 1px solid var(--ui-border, #1e293b);
    cursor: grab; text-align: center; user-select: none; transition: border-color 0.12s, background 0.12s;
  }
  .ed-palette-item:hover { border-color: var(--ui-accent, #38bdf8); background: var(--ui-border, #1e293b); }
  .ed-palette-ico { font-size: 16px; line-height: 1; color: var(--ui-accent, #38bdf8); }
  .ed-palette-name { font-size: 11px; color: var(--ui-txt, #cbd5e1); }
  .ed-palette-chart-gallery-btn {
    width: 100%;
    margin-top: 6px;
    padding: 7px 8px;
    border-radius: 7px;
    border: 1px dashed var(--ui-border-strong, #334155);
    background: rgba(56, 189, 248, 0.08);
    color: #7dd3fc;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    transition: border-color 0.12s, background 0.12s, color 0.12s;
  }
  .ed-palette-chart-gallery-btn:hover {
    border-color: var(--ui-accent, #38bdf8);
    background: rgba(56, 189, 248, 0.16);
    color: #e0f2fe;
  }

  .ed-canvas-area {
    flex: 1; min-width: 0; min-height: 0; overflow: auto;
    display: flex; align-items: center; justify-content: center; padding: 20px;
    background: radial-gradient(circle at 50% 45%, var(--ui-surface, #111c33) 0%, var(--ui-bg, #070d1a) 100%);
  }
  .ed-canvas-area.ed-drop-active { outline: 2px dashed var(--ui-accent, #38bdf8); outline-offset: -8px; }
  .ed-canvas-area .canvas-container {
    margin: auto; border: 1px solid var(--ui-border-strong, #334155); box-shadow: 0 16px 48px rgba(0,0,0,0.6);
    border-radius: 4px; overflow: hidden;
  }

  #split-preview-host {
    display: flex; min-height: 0; flex-shrink: 0;
  }
  #split-preview-panel {
    width: 420px; min-width: 220px; max-width: 70vw; flex-shrink: 0; min-height: 0;
    background: var(--ui-panel-alt, #0b1324); border-left: 1px solid var(--ui-border, #1e293b);
    display: flex; flex-direction: column;
  }
  .ed-resizer {
    width: 6px; flex-shrink: 0; cursor: col-resize; position: relative;
    background: var(--ui-panel-alt, #0b1324); user-select: none; touch-action: none;
    transition: background 0.12s;
  }
  .ed-resizer::after {
    content: ''; position: absolute; left: 2px; top: 0; bottom: 0; width: 2px;
    background: var(--ui-border, #1e293b); transition: background 0.12s;
  }
  .ed-resizer:hover::after, .ed-resizer.dragging::after { background: var(--ui-accent, #38bdf8); }
  .ed-workspace.ed-resizing { user-select: none; cursor: col-resize; }
  .ed-workspace.ed-resizing .ed-canvas-area,
  .ed-workspace.ed-resizing #split-preview-host { pointer-events: none; }
  .ed-split-header {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
    padding: 8px 10px; border-bottom: 1px solid var(--ui-border, #1e293b); background: var(--ui-panel, #0f172a);
  }
  .ed-split-title { font-size: 12px; font-weight: 600; color: var(--ui-txt, #cbd5e1); }
  .ed-split-tabs { display: flex; gap: 4px; }
  .ed-split-tab.active, .ed-modal-tab.active {
    background: #0369a1; border-color: var(--ui-accent, #38bdf8); color: #fff;
  }
  .ed-split-body {
    flex: 1; min-height: 0; overflow: auto; display: flex; flex-direction: column;
    align-items: center; justify-content: center; padding: 12px;
  }

  .ed-inspector {
    width: 332px; flex-shrink: 0; min-height: 0; display: flex; flex-direction: column;
    background: var(--ui-panel, #0f172a); border-left: 1px solid var(--ui-border, #1e293b);
  }
  .ed-insp-tabs { display: flex; border-bottom: 1px solid var(--ui-border, #1e293b); flex-shrink: 0; }
  .ed-insp-tab {
    flex: 1; padding: 9px 4px; background: transparent; border: none;
    color: var(--ui-muted, #94a3b8); font-size: 12px; font-weight: 600; cursor: pointer;
    border-bottom: 2px solid transparent;
  }
  .ed-insp-tab.active { color: var(--ui-accent, #38bdf8); border-bottom-color: var(--ui-accent, #38bdf8); background: rgba(56,189,248,0.06); }
  .ed-insp-tab:disabled { opacity: 0.35; cursor: not-allowed; }
  .ed-insp-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }
  .ed-insp-sec { margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--ui-border, #1e293b); }
  .ed-insp-sec:last-child { border-bottom: none; }
  .ed-icon-picker-grid {
    display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px;
    max-height: 180px; overflow-y: auto; padding: 4px;
    background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
  }
  .ed-icon-picker-btn {
    display: flex; align-items: center; justify-content: center;
    height: 34px; border-radius: 5px; border: 1px solid transparent;
    background: rgba(148,163,184,0.06); color: var(--ui-txt, #e6edf7);
    cursor: pointer; transition: background 0.12s, border-color 0.12s;
  }
  .ed-icon-picker-btn:hover { background: rgba(56,189,248,0.14); border-color: rgba(56,189,248,0.4); }
  .ed-icon-picker-btn.active { background: rgba(56,189,248,0.22); border-color: var(--ui-accent, #38bdf8); color: var(--ui-accent, #38bdf8); }
  .ed-bg-preset-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 6px; }
  .ed-focus-grid-3x3 {
    display: grid; grid-template-columns: repeat(3, 24px); grid-template-rows: repeat(3, 24px);
    gap: 3px; padding: 4px; background: var(--ui-bg, #070d1a);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 6px; width: fit-content;
  }
  .ed-focus-cell {
    width: 24px; height: 24px; border-radius: 4px; border: 1px solid var(--ui-border, #1e293b);
    background: rgba(148,163,184,0.08); cursor: pointer; padding: 0;
  }
  .ed-focus-cell:hover { border-color: rgba(56,189,248,0.5); }
  .ed-focus-cell.active { background: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8); }
  .ed-insp-sec-title {
    font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em;
    color: var(--ui-muted, #94a3b8); font-weight: 700; margin-bottom: 8px;
  }
  .ed-subsection-title { font-size: 11px; color: var(--ui-txt, #cbd5e1); font-weight: 600; margin: 10px 0 6px; }
  .ed-insp-hint { color: var(--ui-muted, #94a3b8); font-size: 12px; line-height: 1.45; }
  .ed-layout-status {
    padding: 7px 9px; border-radius: 6px; background: #162033; border: 1px solid var(--ui-border, #1e293b);
    font-size: 11px; color: var(--ui-txt, #cbd5e1); margin-bottom: 8px;
  }
  .ed-mod-head {
    display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px;
    padding-bottom: 10px; border-bottom: 1px solid var(--ui-border, #1e293b);
  }
  .ed-mod-badge { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 14px; color: var(--ui-accent, #38bdf8); }
  .ed-mod-actions { display: flex; flex-wrap: wrap; gap: 4px; }
  .ed-pos-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .ed-pos-cell { display: flex; flex-direction: column; gap: 3px; }
  .ed-pos-lbl { font-size: 10px; color: var(--ui-muted, #94a3b8); }

  .ed-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
  .ed-field-label { font-size: 11px; color: var(--ui-muted, #94a3b8); }
  .ed-input, .ed-textarea {
    width: 100%; background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; padding: 5px 7px; font-size: 12px; font-family: inherit;
  }
  .ed-input:focus, .ed-textarea:focus { outline: none; border-color: var(--ui-accent, #38bdf8); }
  .ed-textarea { resize: vertical; }
  .ed-code-ta { font-family: ui-monospace, monospace; font-size: 11px; }
  .ed-two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ed-checkbox-row {
    display: flex; align-items: center; gap: 8px; font-size: 12px;
    color: var(--ui-txt, #cbd5e1); margin-bottom: 8px; cursor: pointer;
  }
  .ed-color-row {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px;
  }
  .ed-color-controls { display: flex; align-items: center; gap: 5px; }
  .ed-font-preview {
    background: #0b1222; border: 1px solid #22304d; border-radius: 8px;
    padding: 9px 11px; margin: 6px 0 8px; display: flex; flex-direction: column; gap: 3px;
  }
  .ed-font-preview-h { font-size: 15px; font-weight: 700; color: #f1f5f9; line-height: 1.25; }
  .ed-font-preview-b { font-size: 12px; color: var(--ui-muted, #94a3b8); line-height: 1.4; }
  .ed-step-timeline { display: flex; flex-direction: column; gap: 5px; }
  .ed-step-row {
    display: flex; align-items: center; gap: 4px;
    background: #0b1222; border: 1px solid #22304d; border-radius: 6px; padding: 4px 6px;
  }
  .ed-step-badge {
    min-width: 20px; height: 20px; border-radius: 999px; background: #1d4ed8; color: #fff;
    font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .ed-step-name {
    flex: 1; min-width: 0; background: none; border: none; color: var(--ui-txt, #e2e8f0);
    font-size: 11.5px; text-align: left; cursor: pointer; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; padding: 0 2px;
  }
  .ed-step-name:hover { color: var(--ui-accent, #38bdf8); }
  .ed-step-anim-sel { width: 72px !important; padding: 2px 4px !important; font-size: 11px !important; flex-shrink: 0; }
  .ed-color-picker {
    width: 30px; height: 26px; padding: 1px; border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 4px; background: var(--ui-bg, #070d1a); cursor: pointer;
  }
  .ed-cp-sm { width: 24px; height: 24px; flex-shrink: 0; }
  .ed-color-hex { width: 82px; font-family: ui-monospace, monospace; font-size: 11px; }

  .ed-subcard {
    background: #162033; border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
    padding: 8px; margin-bottom: 8px;
  }
  .ed-subcard-head {
    display: flex; align-items: center; justify-content: space-between;
    font-size: 11px; font-weight: 700; color: var(--ui-accent, #38bdf8); margin-bottom: 6px;
  }
  .ed-rep-list { display: flex; flex-direction: column; gap: 5px; margin-bottom: 8px; }
  .ed-rep-row { display: flex; align-items: center; gap: 4px; }
  .ed-num-sm { width: 64px; flex-shrink: 0; }
  .ed-sel-sm { width: 72px; flex-shrink: 0; }

  .ed-table-toolbar { display: flex; gap: 6px; margin-bottom: 6px; }
  .ed-table-scroll { overflow-x: auto; border: 1px solid var(--ui-border, #1e293b); border-radius: 5px; }
  .ed-vis-table { width: 100%; border-collapse: collapse; }
  .ed-vis-table th, .ed-vis-table td { padding: 3px; border: 1px solid var(--ui-border, #1e293b); }
  .ed-th-wrap { display: flex; align-items: center; gap: 2px; }
  .ed-cell-inp { min-width: 68px; padding: 3px 5px; font-size: 11px; }

  .ed-chip-inputs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
  .ed-chip-inp-wrap { display: inline-flex; align-items: center; gap: 2px; }
  .ed-chip-inp { width: 58px; padding: 3px 5px; font-size: 11px; }
  .ed-series-vals { display: grid; grid-template-columns: repeat(auto-fill, minmax(56px, 1fr)); gap: 4px; margin-top: 6px; }
  .ed-series-cell { display: flex; flex-direction: column; gap: 2px; }
  .ed-series-clbl { font-size: 10px; color: var(--ui-muted, #94a3b8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

  .ed-nested-list { display: flex; flex-direction: column; gap: 6px; margin-bottom: 8px; }
  .ed-nested-item { background: var(--ui-panel-alt, #0b1324); border: 1px solid var(--ui-border, #1e293b); border-radius: 6px; }
  .ed-nested-sum {
    display: flex; align-items: center; justify-content: space-between;
    padding: 6px 8px; cursor: pointer; font-size: 12px; font-weight: 600;
  }
  .ed-nested-body { padding: 8px; border-top: 1px solid var(--ui-border, #1e293b); }
  .ed-nested-add { display: flex; gap: 6px; }
  .ed-details { margin-top: 10px; font-size: 11px; color: var(--ui-muted, #94a3b8); }
  .ed-details summary { cursor: pointer; margin-bottom: 6px; }
  .ed-json-err { color: var(--ui-danger, #f87171); font-size: 11px; margin-top: 4px; }

  .ed-slide-mod-list { display: flex; flex-direction: column; gap: 4px; }
  .ed-slide-mod-row {
    display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
    background: #162033; border: 1px solid var(--ui-border, #1e293b); color: var(--ui-txt, #e2e8f0);
    padding: 6px 8px; border-radius: 5px; cursor: pointer; font-size: 12px;
  }
  .ed-slide-mod-row:hover { border-color: var(--ui-accent, #38bdf8); }
  .ed-slide-mod-ico { color: var(--ui-accent, #38bdf8); }
  .ed-slide-mod-name { flex: 1; }
  .ed-slide-mod-idx { color: var(--ui-dim, #64748b); font-size: 11px; }

  .ed-statusbar {
    height: 26px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
    padding: 0 12px; background: var(--ui-panel, #0f172a); border-top: 1px solid var(--ui-border, #1e293b);
    font-size: 11px; color: var(--ui-muted, #94a3b8);
  }

  #preview-modal {
    position: fixed; inset: 0; background: rgba(4,8,18,0.94); z-index: 500;
    display: none; flex-direction: column;
  }
  .ed-modal-topbar {
    height: 50px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
    padding: 0 16px; background: var(--ui-panel, #0f172a); border-bottom: 1px solid var(--ui-border, #1e293b);
  }
  .ed-modal-nav, .ed-modal-modes { display: flex; align-items: center; gap: 8px; }
  #preview-counter { font-size: 13px; color: var(--ui-txt, #cbd5e1); min-width: 56px; text-align: center; }
  .ed-modal-stage {
    flex: 1; min-height: 0; overflow: auto; display: flex;
    align-items: center; justify-content: center; padding: 20px;
  }
  #preview-modal.ed-modal-fs-clean {
    background: var(--bg, var(--ui-bg, #070d1a));
  }
  #preview-modal.ed-modal-fs-clean .ed-modal-topbar {
    display: none !important;
  }
  #preview-modal.ed-modal-fs-clean .ed-modal-stage {
    padding: 0;
    overflow: hidden;
  }
  #preview-modal.ed-modal-fs-clean .wysiwyg-preview-scaler {
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  .wysiwyg-preview-scaler {
    position: relative; flex-shrink: 0; overflow: hidden; border-radius: 8px;
    border: 1px solid var(--ui-border-strong, #334155); box-shadow: 0 12px 36px rgba(0,0,0,0.45);
  }
  .wysiwyg-preview-host {
    position: relative; background: var(--bg, #0b1120); color: var(--txt, var(--ui-txt, #e2e8f0)); overflow: hidden;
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
    width: 100%; flex: 1; overflow: auto; background: var(--ui-bg, #070d1a); color: var(--ui-txt, #cbd5e1);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 6px; padding: 12px;
    font-family: ui-monospace, monospace; font-size: 12px; line-height: 1.5; white-space: pre-wrap;
  }

  .ed-drag-handle {
    cursor: grab; color: var(--ui-dim, #64748b); font-size: 12px; line-height: 1;
    padding: 0 3px; user-select: none; flex-shrink: 0;
  }
  .ed-drag-handle:hover { color: var(--ui-accent, #38bdf8); }
  .ed-slide-note-badge { font-size: 10px; flex-shrink: 0; }

  .ed-presenter-view {
    display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(290px, 0.95fr);
    gap: 16px; width: 100%; max-width: 1360px; height: 100%; max-height: 82vh;
    align-items: stretch; box-sizing: border-box;
  }
  .ed-presenter-main {
    display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0;
    background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border, #1e293b); border-radius: 10px; padding: 12px;
  }
  .ed-presenter-current-host {
    flex: 1; min-height: 260px; display: flex; align-items: center; justify-content: center;
    overflow: hidden; background: var(--ui-bg, #070d1a); border-radius: 8px;
  }
  .ed-presenter-sidebar {
    display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0;
  }
  .ed-presenter-clock-bar {
    display: flex; align-items: center; gap: 8px; padding: 10px 12px;
    background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border, #1e293b); border-radius: 10px;
  }
  .ed-presenter-timer {
    font-family: ui-monospace, monospace; font-size: 20px; font-weight: 800;
    color: var(--ui-accent, #38bdf8); letter-spacing: 0.04em;
  }
  .ed-presenter-wall-clock {
    margin-left: auto; font-family: ui-monospace, monospace; font-size: 13px; color: var(--ui-muted, #94a3b8);
  }
  .ed-presenter-next-card {
    background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border, #1e293b); border-radius: 10px; padding: 10px 12px;
    display: flex; flex-direction: column; gap: 8px;
  }
  .ed-presenter-next-thumb {
    position: relative; width: 100%; aspect-ratio: 16 / 9; max-height: 160px;
    overflow: hidden; border-radius: 6px; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b);
  }
  .ed-presenter-notes-card {
    flex: 1; min-height: 150px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border, #1e293b);
    border-radius: 10px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;
    overflow: hidden;
  }
  .ed-presenter-notes-head {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
  }
  .ed-presenter-label {
    font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ui-muted, #94a3b8);
  }
  .ed-presenter-notes-body {
    flex: 1; overflow-y: auto; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; padding: 12px; color: var(--ui-txt-strong, #f8fafc); line-height: 1.55;
    word-break: break-word;
  }
  .ed-presenter-notes-body.empty { color: var(--ui-dim, #64748b); font-style: italic; }

  .ed-center-col {
    flex: 1; display: flex; flex-direction: column; min-width: 240px; min-height: 0; overflow: hidden;
  }
  .ed-resizer-h {
    height: 6px; width: 100%; flex-shrink: 0; cursor: row-resize;
    background: var(--ui-panel, #0f172a); position: relative; z-index: 25;
    border-top: 1px solid var(--ui-border, #1e293b);
    transition: background 0.12s;
  }
  .ed-resizer-h::after {
    content: ""; position: absolute; left: 50%; top: 2px; width: 36px; height: 2px;
    transform: translateX(-50%); border-radius: 2px; background: var(--ui-border-strong, #334155);
    transition: background 0.12s, width 0.12s;
  }
  .ed-resizer-h:hover, .ed-resizer-h.dragging { background: rgba(56, 189, 248, 0.18); }
  .ed-resizer-h:hover::after, .ed-resizer-h.dragging::after { background: var(--ui-accent, #38bdf8); width: 56px; }

  .ed-notes-dock {
    height: 156px; min-height: 92px; max-height: 520px; flex-shrink: 0;
    background: var(--ui-panel, #0f172a); border-top: 1px solid var(--ui-border, #1e293b);
    display: flex; flex-direction: column; overflow: hidden;
  }
  .ed-notes-dock.expanded { height: 320px; }
  .ed-notes-dock.collapsed {
    height: 32px !important; min-height: 32px !important;
  }
  .ed-notes-dock.collapsed .ed-notes-dock-body,
  .ed-notes-dock.collapsed .ed-notes-mode-tabs,
  .ed-notes-dock.collapsed .ed-notes-md-bar {
    display: none !important;
  }
  .ed-notes-dock-header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 6px; padding: 4px 10px; min-height: 32px; box-sizing: border-box;
    background: var(--ui-surface, #111c33); border-bottom: 1px solid var(--ui-border, #1e293b);
  }
  .ed-notes-dock-left { display: flex; align-items: center; gap: 8px; }
  .ed-notes-meta { font-size: 10px; color: var(--ui-dim, #64748b); white-space: nowrap; }
  .ed-notes-mode-tabs { display: flex; align-items: center; gap: 3px; }
  .ed-notes-md-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; }
  .ed-notes-dock-body {
    flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr;
    gap: 8px; padding: 8px 10px; background: #09101f; overflow: hidden;
  }
  .ed-notes-dock-body[data-mode="edit"] { grid-template-columns: 1fr; }
  .ed-notes-dock-body[data-mode="edit"] .ed-dock-notes-preview { display: none; }
  .ed-notes-dock-body[data-mode="preview"] { grid-template-columns: 1fr; }
  .ed-notes-dock-body[data-mode="preview"] .ed-dock-notes-textarea { display: none; }
  .ed-dock-notes-textarea {
    width: 100%; height: 100%; min-height: 0; resize: none; box-sizing: border-box;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc); border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
    padding: 8px 10px; font: 12.5px/1.5 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    outline: none;
  }
  .ed-dock-notes-textarea:focus { border-color: var(--ui-accent, #38bdf8); }
  .ed-dock-notes-preview {
    width: 100%; height: 100%; min-height: 0; overflow-y: auto; box-sizing: border-box;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0); border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
    padding: 8px 12px; font-size: 13px; line-height: 1.5;
  }
  .ed-dock-notes-preview.empty { color: var(--ui-dim, #64748b); font-style: italic; font-size: 12px; }

  .ed-insp-notes-head {
    display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 4px;
  }
  .ed-insp-notes-tabs { display: flex; gap: 3px; }
  .ed-insp-notes-preview {
    min-height: 68px; max-height: 190px; overflow-y: auto;
    background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border-strong, #334155); border-radius: 6px;
    padding: 8px 10px; font-size: 12.5px; line-height: 1.5; color: var(--ui-txt, #e2e8f0);
  }
  .ed-insp-notes-preview.empty { color: var(--ui-dim, #64748b); font-style: italic; }

  .ed-toast {
    position: fixed; bottom: 38px; left: 50%; transform: translateX(-50%) translateY(10px);
    background: var(--ui-border, #1e293b); color: var(--ui-txt-strong, #f8fafc); border: 1px solid var(--ui-accent, #38bdf8);
    padding: 8px 16px; border-radius: 8px; font-size: 12px; font-weight: 500;
    box-shadow: 0 10px 28px rgba(0,0,0,0.55); opacity: 0; pointer-events: none;
    transition: opacity 0.18s, transform 0.18s; z-index: 600;
  }
  .ed-toast.visible { opacity: 1; transform: translateX(-50%) translateY(0); }

  .ed-ctx-menu {
    position: fixed; min-width: 168px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 8px; padding: 4px; box-shadow: 0 12px 32px rgba(0,0,0,0.6);
    display: none; flex-direction: column; gap: 2px; z-index: 550;
  }
  .ed-ctx-menu.open { display: flex; }

  .ed-stage-shell {
    position: relative; flex-shrink: 0; margin: auto;
    box-shadow: 0 18px 50px rgba(0,0,0,0.62); border-radius: 6px;
  }
  .ed-live-stage {
    position: absolute; left: 0; top: 0; width: 960px; height: 540px;
    transform-origin: top left; pointer-events: none; z-index: 1;
    overflow: hidden; border-radius: 6px;
  }
  .ed-live-stage .mod-video-el, .ed-live-stage .mod-video-iframe { pointer-events: none !important; }
  .ed-media-panel { display: flex; flex-direction: column; gap: 8px; padding: 8px; }
  .ed-media-scope-bar {
    display: flex; gap: 4px; padding: 3px; background: var(--ui-bg, #070d1a);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 8px;
  }
  .ed-media-scope-btn {
    flex: 1; border: 1px solid transparent; background: transparent; color: var(--ui-muted, #94a3b8);
    border-radius: 6px; padding: 5px 6px; font-size: 11px; font-weight: 600; cursor: pointer;
  }
  .ed-media-scope-btn.active { background: var(--ui-border, #1e293b); border-color: var(--ui-accent, #38bdf8); color: var(--ui-txt-strong, #f8fafc); }
  .ed-media-filter-row { display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
  .ed-media-pill {
    border: 1px solid var(--ui-border-strong, #334155); background: var(--ui-panel, #0f172a); color: var(--ui-muted, #94a3b8);
    border-radius: 999px; padding: 3px 8px; font-size: 10.5px; font-weight: 600; cursor: pointer;
  }
  .ed-media-pill.active { background: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8); color: #082f49; }
  .ed-media-drop {
    border: 1.5px dashed var(--ui-border-strong, #334155); border-radius: 8px; padding: 10px 8px; text-align: center;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt, #cbd5e1); cursor: pointer; font-size: 11px;
    display: flex; flex-direction: column; gap: 2px; align-items: center;
  }
  .ed-media-drop:hover, .ed-media-drop.dragover { border-color: var(--ui-accent, #38bdf8); background: #0c1f3a; color: #ffffff; }
  .ed-media-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .ed-media-picker-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 8px;
    max-height: 320px; overflow-y: auto; padding: 4px;
  }
  .ed-media-card {
    position: relative; border: 1px solid #22304d; border-radius: 8px; overflow: hidden;
    background: var(--ui-panel, #0f172a); display: flex; flex-direction: column; cursor: pointer;
    transition: border-color .12s, transform .12s;
  }
  .ed-media-card:hover { border-color: var(--ui-accent, #38bdf8); transform: translateY(-1px); }
  .ed-media-thumb {
    width: 100%; height: 68px; background: #020617; display: flex; align-items: center;
    justify-content: center; overflow: hidden; position: relative;
  }
  .ed-media-thumb img, .ed-media-thumb video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .ed-media-video-badge {
    position: absolute; bottom: 4px; left: 4px; padding: 1px 6px; border-radius: 999px;
    background: rgba(56, 189, 248, 0.92); color: #082f49; font-size: 9.5px; font-weight: 800;
  }
  .ed-media-usage-badge {
    position: absolute; top: 4px; left: 4px; padding: 1px 5px; border-radius: 999px;
    background: rgba(15, 23, 42, 0.88); border: 1px solid var(--ui-border-strong, #334155); color: var(--ui-accent, #38bdf8);
    font-size: 9px; font-weight: 700;
  }
  .ed-media-meta { padding: 4px 6px; display: flex; flex-direction: column; gap: 2px; }
  .ed-media-name {
    font-size: 10.5px; color: var(--ui-txt, #e2e8f0); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .ed-media-sub { font-size: 9.5px; color: var(--ui-dim, #64748b); display: flex; justify-content: space-between; align-items: center; }
  .ed-media-card-acts {
    position: absolute; top: 3px; right: 3px; display: flex; gap: 3px;
  }
  .ed-media-mini-btn {
    width: 20px; height: 20px; border-radius: 5px; border: 1px solid var(--ui-border-strong, #334155);
    background: rgba(7, 13, 26, 0.88); color: var(--ui-txt, #cbd5e1); font-size: 10px; line-height: 1;
    cursor: pointer; padding: 0; display: inline-flex; align-items: center; justify-content: center;
  }
  .ed-media-mini-btn:hover { border-color: var(--ui-accent, #38bdf8); color: #ffffff; }
  .ed-media-mini-btn.danger:hover { border-color: #ef4444; background: #ef4444; color: #ffffff; }
  .ed-inline-edit-overlay {
    position: absolute; z-index: 30; background: rgba(10, 17, 34, 0.96);
    border: 2px solid var(--ui-accent, #38bdf8); border-radius: 8px; padding: 8px;
    box-shadow: 0 14px 36px rgba(0,0,0,0.68); display: flex; flex-direction: column; gap: 6px;
  }

  .ed-align-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
  .ed-align-btn { text-align: center; padding: 5px 4px; }
  .ed-insp-tpl-btn { margin-top: 6px; }

  .ed-dialog-backdrop {
    position: fixed; inset: 0; background: rgba(4, 8, 18, 0.82); z-index: 520;
    display: none; align-items: center; justify-content: center; padding: 20px;
  }
  .ed-dialog-backdrop.open { display: flex; }
  .ed-git-modal, .ed-tpl-modal, .ed-help-modal, .ed-dialog-modal {
    background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155); border-radius: 10px;
    box-shadow: 0 22px 64px rgba(0,0,0,0.72); width: 100%; max-height: 86vh;
    display: flex; flex-direction: column; overflow: hidden; color: var(--ui-txt, #e2e8f0);
  }
  .ed-tpl-modal { max-width: 960px; }
  .ed-git-modal { max-width: 780px; }
  .ed-help-modal { max-width: 620px; }
  .ed-dialog-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 12px 16px; border-bottom: 1px solid var(--ui-border, #1e293b); background: var(--ui-surface, #111c33);
  }
  .ed-dialog-title { font-size: 14px; font-weight: 700; color: var(--ui-txt-strong, #f8fafc); }
  .ed-dialog-body { padding: 14px 16px; overflow-y: auto; flex: 1; min-height: 0; }

  .ed-tpl-toolbar {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 8px; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--ui-border, #1e293b);
  }
  .ed-tpl-filter-group { display: flex; flex-wrap: wrap; gap: 5px; }
  .ed-tpl-filter-btn {
    border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 600;
  }
  .ed-tpl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(245px, 1fr)); gap: 12px; }
  .ed-tpl-card {
    background: #162033; border: 1px solid var(--ui-border, #1e293b); border-radius: 8px; padding: 10px;
    display: flex; flex-direction: column; gap: 8px; cursor: pointer;
    transition: border-color 0.14s, background 0.14s;
  }
  .ed-tpl-card:hover { border-color: var(--ui-accent, #38bdf8); background: #1a2740; }
  .ed-tpl-thumb {
    position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden;
    border-radius: 5px; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b);
  }
  .ed-tpl-head { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; color: var(--ui-txt-strong, #f8fafc); }
  .ed-tpl-head-spacer { flex: 1; }
  .ed-tpl-del-btn {
    background: transparent; border: none; color: var(--ui-muted, #94a3b8); cursor: pointer;
    font-size: 12px; padding: 1px 5px; border-radius: 4px;
  }
  .ed-tpl-del-btn:hover { background: #7f1d1d; color: #fca5a5; }
  .ed-tpl-ico { color: var(--ui-accent, #38bdf8); }
  .ed-tpl-desc { font-size: 11px; color: var(--ui-muted, #94a3b8); line-height: 1.4; flex: 1; }
  .ed-tpl-actions { display: flex; gap: 6px; margin-top: 2px; }
  .ed-tpl-actions .ed-btn { flex: 1; }

  .ed-git-status {
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
    padding: 8px 10px; background: #162033; border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; margin-bottom: 12px; font-size: 12px;
  }
  .ed-git-pill {
    padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600;
    background: var(--ui-border, #1e293b); color: var(--ui-accent, #38bdf8); border: 1px solid var(--ui-border-strong, #334155);
  }
  .ed-git-pill.dirty { color: var(--ui-warn, #fbbf24); border-color: #f59e0b; }
  .ed-git-pill.clean { color: var(--ui-ok, #34d399); border-color: #10b981; }
  .ed-git-branch-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
    padding: 9px 10px; background: #131c31; border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; margin-bottom: 10px;
  }
  .ed-git-branch-bar .ed-select { width: auto; min-width: 150px; flex: 0 1 190px; }
  .ed-git-branch-bar .ed-input { width: auto; min-width: 140px; flex: 1 1 150px; }
  .ed-git-branch-chips {
    display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px;
  }
  .ed-git-branch-chip {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 3px 8px; border-radius: 6px; font-size: 11px;
    background: #162033; border: 1px solid #293548; color: var(--ui-txt, #cbd5e1);
  }
  .ed-git-branch-chip.current {
    background: rgba(56, 189, 248, 0.14); border-color: var(--ui-accent, #38bdf8); color: var(--ui-accent, #38bdf8); font-weight: 700;
  }
  .ed-git-commit-row { display: flex; gap: 8px; margin-bottom: 14px; }
  .ed-git-commit-row .ed-input { flex: 1; }
  .ed-git-graph-wrap {
    display: flex; align-items: stretch; gap: 8px; position: relative;
  }
  .ed-git-graph-rail {
    flex-shrink: 0; background: var(--ui-panel-alt, #0b1324); border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; overflow: hidden; display: flex; align-items: flex-start;
  }
  .ed-git-graph-svg { display: block; }
  .ed-git-list { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 0; }
  .ed-git-item {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 8px 10px; min-height: 52px; box-sizing: border-box;
    background: #162033; border: 1px solid var(--ui-border, #1e293b); border-radius: 7px;
  }
  .ed-git-meta { min-width: 0; flex: 1; }
  .ed-git-subj-row {
    display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-bottom: 3px;
  }
  .ed-git-subj { font-weight: 600; font-size: 12px; color: var(--ui-txt-strong, #f8fafc); word-break: break-word; }
  .ed-git-ref-badge {
    display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 999px;
    font-size: 10px; font-weight: 700; font-family: ui-monospace, monospace;
    background: rgba(56, 189, 248, 0.16); color: var(--ui-accent, #38bdf8); border: 1px solid rgba(56, 189, 248, 0.45);
  }
  .ed-git-ref-badge.head {
    background: rgba(52, 211, 153, 0.18); color: var(--ui-ok, #34d399); border-color: rgba(52, 211, 153, 0.5);
  }
  .ed-git-sub { font-size: 11px; color: var(--ui-muted, #94a3b8); display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .ed-git-hash {
    font-family: ui-monospace, monospace; font-size: 11px; color: var(--ui-accent, #38bdf8);
    background: var(--ui-panel-alt, #0b1324); padding: 1px 5px; border-radius: 4px;
  }
  .ed-git-empty {
    padding: 18px; text-align: center; color: var(--ui-muted, #94a3b8); background: #162033;
    border: 1px solid var(--ui-border, #1e293b); border-radius: 8px; font-size: 12px; line-height: 1.5;
  }

  .ed-cmd-modal { width: min(640px, 94vw); max-height: 78vh; }
  .ed-cmd-search {
    width: 100%; background: var(--ui-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 8px; padding: 9px 12px; font-size: 14px; outline: none; margin-bottom: 10px;
  }
  .ed-cmd-search:focus { border-color: var(--ui-accent, #38bdf8); }
  .ed-cmd-list { display: flex; flex-direction: column; gap: 4px; max-height: 50vh; overflow-y: auto; }
  .ed-cmd-item {
    width: 100%; text-align: left; background: var(--ui-surface, #131d31); border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; padding: 8px 11px; color: var(--ui-txt, #e2e8f0); cursor: pointer;
    display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12.5px;
  }
  .ed-cmd-item:hover, .ed-cmd-item.active {
    background: var(--ui-surface-hover, #17243d); border-color: var(--ui-accent, #38bdf8); color: #ffffff;
  }
  .ed-cmd-cat { font-size: 10.5px; color: var(--ui-accent, #38bdf8); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }

  .ed-find-modal { width: min(680px, 94vw); max-height: 82vh; }
  .ed-find-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
  .ed-find-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .ed-find-hits { display: flex; flex-direction: column; gap: 5px; max-height: 44vh; overflow-y: auto; }
  .ed-find-hit {
    width: 100%; text-align: left; background: var(--ui-surface, #131d31); border: 1px solid var(--ui-border, #1e293b);
    border-radius: 7px; padding: 7px 10px; color: var(--ui-txt, #cbd5e1); cursor: pointer;
    display: flex; flex-direction: column; gap: 3px; font-size: 12px;
  }
  .ed-find-hit:hover, .ed-find-hit.active { border-color: var(--ui-accent, #38bdf8); background: var(--ui-surface-hover, #17243d); color: #ffffff; }
  .ed-find-hit-meta { font-size: 11px; color: var(--ui-accent, #38bdf8); font-weight: 600; }

  .ed-md-modal { width: min(820px, 95vw); max-height: 90vh; }
  .ed-import-tabs {
    display: flex; gap: 4px; padding: 3px; background: var(--ui-bg, #070d1a);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 10px;
  }
  .ed-import-tab-btn {
    flex: 1; border: 1px solid transparent; background: transparent; color: var(--ui-muted, #94a3b8);
    border-radius: 7px; padding: 7px 10px; font-size: 12px; font-weight: 600; cursor: pointer;
    transition: background .12s, color .12s, border-color .12s;
  }
  .ed-import-tab-btn:hover { color: var(--ui-txt-strong, #f8fafc); background: #132038; }
  .ed-import-tab-btn.active { background: var(--ui-border, #1e293b); border-color: var(--ui-accent, #38bdf8); color: var(--ui-txt-strong, #f8fafc); }
  .ed-import-formats { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .ed-import-fmt-btn {
    border: 1px solid var(--ui-border-strong, #334155); background: var(--ui-panel, #0f172a); color: var(--ui-txt, #cbd5e1);
    border-radius: 999px; padding: 4px 11px; font-size: 11.5px; font-weight: 600; cursor: pointer;
  }
  .ed-import-fmt-btn:hover { border-color: var(--ui-accent, #38bdf8); color: #ffffff; }
  .ed-import-fmt-btn.active { background: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8); color: #082f49; }
  .ed-md-textarea {
    width: 100%; min-height: 200px; background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0);
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 8px; padding: 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12.5px; resize: vertical;
  }
  .ed-import-err { color: var(--ui-danger, #f87171) !important; }
  .ed-import-hint { font-size: 11px; color: var(--ui-muted, #94a3b8); }
  .ed-import-deck-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .ed-import-deck-tree {
    max-height: 280px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;
    padding: 8px; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b); border-radius: 8px;
  }
  .ed-import-topic-box {
    border: 1px solid var(--ui-border, #1e293b); border-radius: 8px; padding: 8px; background: var(--ui-panel, #0f172a);
    display: flex; flex-direction: column; gap: 5px;
  }
  .ed-import-topic-head {
    display: flex; align-items: center; gap: 8px; font-size: 12.5px; font-weight: 700; color: var(--ui-txt, #e2e8f0);
    cursor: pointer;
  }
  .ed-import-slide-row {
    display: flex; align-items: center; gap: 8px; padding: 4px 8px 4px 22px;
    border-radius: 6px; font-size: 12px; color: var(--ui-txt, #cbd5e1); cursor: pointer;
  }
  .ed-import-slide-row:hover { background: var(--ui-surface-hover, #17243d); color: #ffffff; }
  .ed-import-slide-meta { margin-left: auto; font-size: 10.5px; color: var(--ui-dim, #64748b); }
  .ed-import-img-drop {
    border: 2px dashed var(--ui-border-strong, #334155); border-radius: 10px; padding: 18px; text-align: center;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt, #cbd5e1); cursor: pointer; font-size: 12.5px;
    display: flex; flex-direction: column; gap: 6px; align-items: center;
  }
  .ed-import-img-drop.dragover { border-color: var(--ui-accent, #38bdf8); background: #0c1f3a; color: #ffffff; }
  .ed-import-img-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px;
    max-height: 210px; overflow-y: auto;
  }
  .ed-import-img-card {
    position: relative; border: 1px solid var(--ui-border-strong, #334155); border-radius: 8px; overflow: hidden;
    background: var(--ui-panel, #0f172a); display: flex; flex-direction: column;
  }
  .ed-import-img-card img { width: 100%; height: 74px; object-fit: cover; display: block; background: #020617; }
  .ed-import-img-name {
    font-size: 10.5px; color: var(--ui-txt, #cbd5e1); padding: 4px 6px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .ed-import-img-rm {
    position: absolute; top: 4px; right: 4px; width: 20px; height: 20px; border-radius: 999px;
    border: 1px solid #475569; background: rgba(15, 23, 42, 0.88); color: var(--ui-txt-strong, #f8fafc);
    font-size: 11px; line-height: 1; cursor: pointer; padding: 0;
  }
  .ed-import-img-rm:hover { background: #ef4444; border-color: #ef4444; }

  .ed-help-list { display: flex; flex-direction: column; gap: 6px; }
  .ed-help-row {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 6px 10px; background: #162033; border: 1px solid var(--ui-border, #1e293b); border-radius: 6px;
  }
  .ed-help-key {
    font-family: ui-monospace, monospace; font-size: 11px; font-weight: 600;
    color: var(--ui-accent, #38bdf8); background: var(--ui-panel-alt, #0b1324); border: 1px solid var(--ui-border-strong, #334155);
    padding: 2px 7px; border-radius: 4px; white-space: nowrap;
  }
  .ed-help-desc { font-size: 12px; color: var(--ui-txt, #cbd5e1); text-align: right; }

  .ed-btn svg {
    width: 13px; height: 13px; display: inline-block; vertical-align: middle;
    stroke: currentColor; fill: none; stroke-width: 1.8;
    stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; pointer-events: none;
  }
  .ed-richtext-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 3px;
    padding: 5px 6px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155);
    border-bottom: none; border-radius: 6px 6px 0 0;
  }
  .ed-rt-btn {
    min-width: 26px; height: 24px; padding: 2px 5px; font-size: 11px;
    line-height: 1; font-weight: 600;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .ed-richtext-editor {
    min-height: 78px; max-height: 220px; overflow-y: auto;
    padding: 8px 10px; background: var(--ui-bg, #070d1a); color: var(--ui-txt, #e2e8f0);
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 0 0 6px 6px;
    font-size: 13px; line-height: 1.5; outline: none; word-break: break-word;
  }
  .ed-richtext-editor ul, .ed-inline-rich ul {
    margin: 4px 0; padding-left: 18px; list-style: disc;
  }
  .ed-richtext-editor:focus {
    border-color: var(--ui-accent, #38bdf8); box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35);
  }
  .ed-richtext-editor:empty::before {
    content: attr(data-placeholder); color: var(--ui-dim, #64748b); pointer-events: none;
  }
  .ed-richtext-editor mark {
    background: rgba(56, 189, 248, 0.25); color: inherit;
    padding: 0 2px; border-radius: 2px;
  }

  .ed-text-format-sec {
    margin-top: 10px; padding: 9px; background: var(--ui-panel-alt, #0b1324);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 7px;
  }
  .ed-text-align-group {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin-bottom: 6px;
  }
  .ed-text-align-btn {
    padding: 4px 3px; font-size: 11px; text-align: center; white-space: nowrap;
    display: inline-flex; align-items: center; justify-content: center; gap: 3px;
  }
  .ed-text-style-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 4px; margin-bottom: 8px;
  }
  .ed-text-style-btn {
    min-width: 28px; min-height: 24px; font-weight: 700;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .ed-font-size-inp { width: 72px; }
  .ed-color-swatches {
    display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-bottom: 6px;
  }
  .ed-color-swatch {
    width: 22px; height: 22px; border-radius: 999px;
    border: 2px solid var(--ui-border-strong, #334155); cursor: pointer; padding: 0;
    transition: transform 0.1s, border-color 0.1s;
  }
  .ed-color-swatch:hover { transform: scale(1.1); border-color: var(--ui-muted, #94a3b8); }
  .ed-color-swatch.active {
    border-color: var(--ui-accent, #38bdf8); box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.35);
  }
  .ed-color-swatch.ed-swatch-auto {
    width: auto; padding: 0 7px; border-radius: 999px;
    background: var(--ui-border, #1e293b); color: var(--ui-txt, #cbd5e1); font-size: 10px; font-weight: 600;
  }

  .ed-float-sep {
    display: inline-block; width: 1px; height: 16px;
    background: var(--ui-border-strong, #334155); margin: 0 2px; flex-shrink: 0;
  }
  .ed-float-btn.active {
    background: var(--ui-accent-strong, #0284c7); border-color: var(--ui-accent, #38bdf8); color: var(--ui-accent-ink, #ffffff);
  }
  .ed-inline-rt-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 3px;
    padding: 4px 5px; background: var(--ui-panel, #0f172a); border: 1px solid var(--ui-border-strong, #334155); border-radius: 6px;
  }
  .ed-inline-rt-bar .ed-float-btn { font-size: 11px; padding: 3px 6px; }
  .ed-inline-color-dot {
    width: 15px; height: 15px; border-radius: 999px;
    border: 1.5px solid #475569; padding: 0; cursor: pointer;
  }
  .ed-inline-color-dot.active { border-color: var(--ui-accent, #38bdf8); box-shadow: 0 0 0 1px var(--ui-accent, #38bdf8); }
  .ed-inline-rich {
    width: 100%; min-height: 76px; max-height: 220px; overflow-y: auto;
    background: var(--ui-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc); border: 1px solid var(--ui-border-strong, #334155);
    border-radius: 5px; padding: 7px 9px; font-size: 13px; line-height: 1.45;
    outline: none; box-sizing: border-box;
  }
  .ed-inline-rich:focus { border-color: var(--ui-accent, #38bdf8); }
  .ed-deck-badge {
    font-size: 10.5px; font-weight: 600; color: var(--ui-muted, #94a3b8); background: var(--ui-surface, #162033);
    border: 1px solid var(--ui-border, #1e293b); border-radius: 999px; padding: 2px 8px;
    max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ed-git-auto-row {
    display: flex; align-items: center; gap: 6px; margin-left: auto;
    font-size: 11px; color: var(--ui-txt, #cbd5e1); cursor: pointer; user-select: none;
  }
  .ed-git-init-actions {
    margin-top: 12px; display: flex; justify-content: center; gap: 8px; flex-wrap: wrap;
  }
  .ed-empty-hint {
    font-size: 11px; color: var(--ui-muted, #94a3b8); padding: 8px 6px; text-align: center;
  }
  .ed-layers-list { display: flex; flex-direction: column; gap: 4px; }
  .ed-layers-row {
    display: flex; align-items: center; gap: 6px; padding: 5px 7px; border-radius: 6px;
    background: var(--ui-surface, #111c33); border: 1px solid var(--ui-border, #1e293b);
    color: var(--ui-txt, #e2e8f0); font-size: 11.5px; cursor: pointer;
  }
  .ed-layers-row:hover { border-color: var(--ui-border-strong, #334155); }
  .ed-layers-row.active { border-color: var(--ui-accent, #38bdf8); background: var(--ui-accent-soft, rgba(56,189,248,0.14)); }
  .ed-layers-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ed-layers-actions { display: inline-flex; gap: 3px; }
  .ed-slide-status-dot {
    width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; display: inline-block;
    background: var(--ui-muted, #64748b);
  }
  .ed-slide-status-dot.status-draft { background: #f59e0b; }
  .ed-slide-status-dot.status-review { background: #38bdf8; }
  .ed-slide-status-dot.status-final { background: #22c55e; }
  .is-hidden-slide { opacity: 0.48; }
  .ed-slide-comments { display: flex; flex-direction: column; gap: 6px; }
  .ed-comment-item {
    padding: 6px 8px; border-radius: 6px; background: var(--ui-surface, #111c33);
    border: 1px solid var(--ui-border, #1e293b); font-size: 11.5px; color: var(--ui-txt, #e2e8f0);
  }
  .ed-comment-meta { font-size: 10px; color: var(--ui-muted, #94a3b8); margin-bottom: 3px; display: flex; justify-content: space-between; }
  .ed-comment-text { white-space: pre-wrap; word-break: break-word; }
  .ed-select {
    width: 100%; background: var(--ui-input-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc);
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 5px; padding: 5px 7px; font-size: 12px;
  }
  .ed-seg-group { display: inline-flex; gap: 2px; background: var(--ui-surface, #111c33); padding: 2px; border-radius: 6px; border: 1px solid var(--ui-border, #1e293b); }
  .ed-row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .ed-row-gap { display: flex; align-items: center; gap: 6px; }
  .ed-check-row { display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ui-txt, #cbd5e1); cursor: pointer; }
  .ed-btn-danger { background: rgba(220, 38, 38, 0.16); border-color: rgba(239, 68, 68, 0.55); color: #fca5a5; }
  .ed-btn-danger:hover { background: #dc2626; border-color: #ef4444; color: #ffffff; }
  .ed-btn-add { background: var(--ui-accent-soft, rgba(56, 189, 248, 0.14)); border-color: var(--ui-accent, #38bdf8); color: var(--ui-txt-strong, #f8fafc); }
  ${START_SCREEN_CSS}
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
    line: theme.line || THEME_DEFAULTS.line,
    accentInk: theme.accentInk || THEME_DEFAULTS.accentInk,
    pattern: theme.pattern || 'none',
    patternOpacity: theme.patternOpacity,
    patternScale: theme.patternScale,
    fontPreset: theme.fontPreset || 'modern',
    fontHeading: theme.fontHeading || '',
    fontBody: theme.fontBody || ''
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

function resolveGlobalSlidePos(spec, rawIdx) {
  const idx = parseInt(rawIdx, 10);
  if (!Number.isFinite(idx) || idx < 0) return { ti: 0, si: 0 };
  let cur = 0;
  for (let ti = 0; ti < (spec.topics || []).length; ti++) {
    const slides = spec.topics[ti]?.slides || [];
    if (idx < cur + slides.length) {
      return { ti, si: idx - cur };
    }
    cur += slides.length;
  }
  const lastTi = Math.max(0, (spec.topics || []).length - 1);
  const lastSi = Math.max(0, (spec.topics[lastTi]?.slides || []).length - 1);
  return { ti: lastTi, si: lastSi };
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
  const bootParams = typeof window !== 'undefined'
    ? new URLSearchParams(window.location?.search || '')
    : new URLSearchParams();
  const initialPos = bootParams.has('s')
    ? resolveGlobalSlidePos(spec, bootParams.get('s'))
    : { ti: 0, si: 0 };

  let curTopic = 0;
  let curSlide = 0;
  let leftTab = 'outline'; // 'outline' | 'modules'
  let inspectorTab = 'slide'; // 'module' | 'slide' | 'deck'
  let dirty = false;
  let editSeq = 0;
  let slideHasEditor = false;
  let clipboardMod = null;
  let toastTimer = null;
  let autoSaveEnabled = true;
  let autoSaveTimer = null;
  let saveInFlight = false;
  let saveQueue = Promise.resolve();
  let deckLoadSeq = 0;
  let deckMeta = (typeof window !== 'undefined' && window.SHOWKIT_DECK_META) || null;
  let lastAutoGitCommitAt = 0;

  const AUTO_GIT_KEY = 'showkit_auto_git_snapshot_v1';
  let autoGitSnapshot = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTO_GIT_KEY) : null;
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (_) {}
    return true;
  })();

  const AUTO_PUSH_KEY = 'showkit_auto_push_v1';
  let autoPushEnabled = (() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTO_PUSH_KEY) : null;
      if (saved === '0') return false;
      if (saved === '1') return true;
    } catch (_) {}
    return true;
  })();

  const historyBySlide = new Map();
  const deckUndo = createDeckUndoManager(25);
  const slideKey = (ti = curTopic, si = curSlide) => `${ti}:${si}`;
  const getTopic = (ti = curTopic) => spec.topics[ti] || spec.topics[0];
  const getSlide = (ti = curTopic, si = curSlide) => getTopic(ti)?.slides?.[si] || getTopic(0)?.slides?.[0];
  const getTotalSlideCount = () => Math.max(1, (spec.topics || []).reduce((a, t) => a + (t.slides?.length || 0), 0));
  const getSlideMeta = () => {
    const t = getTopic(curTopic);
    const s = getSlide(curTopic, curSlide);
    const sp = resolveSlideSpeaker(t, s);
    return {
      topicName: t?.name || `Thema ${curTopic + 1}`,
      topicIndex: curTopic + 1,
      topicCount: Math.max(1, (spec.topics || []).length),
      slideNum: getGlobalSlideIndex(spec, curTopic, curSlide) + 1,
      totalSlides: getTotalSlideCount(),
      theme: spec.theme,
      master: spec.master || null,
      topics: spec.topics,
      topicIdx: curTopic,
      slideIdx: curSlide,
      speaker: sp.name,
      speakerColor: sp.color,
      footerText: s?.footerText ?? s?.footer ?? '',
      hideFooter: Boolean(s?.hideFooter),
      background: s?.background || null,
      designStyle: s?.designStyle || spec.theme?.designStyle || null
    };
  };

  // Build root layout
  const root = document.createElement('div');
  root.id = 'wysiwyg-editor';
  root.innerHTML = `
    <div class="ed-toolbar">
      <div class="ed-toolbar-row ed-toolbar-top">
        <button type="button" id="btn-start-screen" class="ed-btn" title="Startbildschirm: Neue Präsentation &amp; Dokumente öffnen (H)">⌂ Start</button>
        <div class="ed-brand">
          <span>ShowKit Editor</span>
          <span id="ed-deck-badge" class="ed-deck-badge" title="Aktives Dokument"></span>
          <span class="ed-dirty-dot" id="ed-dirty-dot" title="Ungespeicherte Änderungen"></span>
        </div>
        <div class="ed-sep"></div>
        <button type="button" id="btn-undo" class="ed-btn" title="Rückgängig (Ctrl+Z)" disabled>↶ Undo</button>
        <button type="button" id="btn-redo" class="ed-btn" title="Wiederherstellen (Ctrl+Shift+Z)" disabled>↷ Redo</button>
        <div class="ed-sep"></div>
        <button type="button" id="btn-autosave" class="ed-btn active" title="Automatisches Speichern umschalten (Standard: Aktiv)">Auto-Save: An ✓</button>
        <button type="button" id="btn-git" class="ed-btn" title="Git-Versionen & Snapshots">Git-Versionen</button>
        <div class="ed-spacer"></div>
        <button type="button" id="btn-split-preview" class="ed-btn" title="Split-Vorschau (P)">Split-Vorschau</button>
        <button type="button" id="btn-preview" class="ed-btn" title="Vollbild-Vorschau">Vorschau</button>
        <button type="button" id="btn-presenter" class="ed-btn" title="Referentenansicht mit Sprechernotizen & Timer (R)">🎙 Referent</button>
        <button type="button" id="btn-fullscreen" class="ed-btn" title="Reiner Vollbildmodus ohne Leisten (Fullscreen)">⛶ Vollbild</button>
        <button type="button" id="btn-present" class="ed-btn" title="Präsentationsmodus starten">▶ Präsentieren</button>
        <div class="ed-sep"></div>
        <div class="ed-export-wrap">
          <button type="button" id="btn-export-more" class="ed-btn" title="Exportieren (HTML, PDF, PPTX, PNG, JSON oder Folien-Auswahl)">Export ▾</button>
        </div>
        <button type="button" id="btn-ui-theme" class="ed-btn" title="ShowKit Studio-Oberfläche (UI-Theme wechseln)">◐ UI</button>
        <button type="button" id="btn-help" class="ed-btn" title="Tastenkürzel (?)">?</button>
        <button type="button" id="btn-save" class="ed-btn ed-primary" title="Speichern (Ctrl+S)">Speichern</button>
      </div>
      <div class="ed-toolbar-row ed-toolbar-sub">
        <button type="button" id="btn-add-slide" class="ed-btn" title="Neue Folie">+ Folie</button>
        <button type="button" id="btn-template" class="ed-btn" title="Folienvorlage wählen (T)">✨ Vorlage...</button>
        <button type="button" id="btn-dup-slide" class="ed-btn" title="Folie duplizieren">Duplizieren</button>
        <button type="button" id="btn-del-slide" class="ed-btn danger" title="Aktuelle Folie löschen">Löschen</button>
        <div class="ed-sep"></div>
        <div class="ed-theme-wrap">
          <button type="button" id="btn-theme-picker" class="ed-btn" title="Design-Theme für das gesamte Deck wechseln">🎨 Theme ▾</button>
        </div>
        <button type="button" id="btn-notes-toggle" class="ed-btn active" title="Sprechernotizen unter der Folie ein-/ausblenden (N)">📝 Notizen</button>
        <div class="ed-sep"></div>
        <button type="button" id="btn-cmd-palette" class="ed-btn" title="Befehlspalette öffnen (Ctrl/Cmd+K)">⌘K Befehle</button>
        <button type="button" id="btn-find-replace" class="ed-btn" title="Suchen &amp; Ersetzen im gesamten Deck (Ctrl/Cmd+Shift+F)">🔍 Suchen</button>
        <button type="button" id="btn-import-md" class="ed-btn" title="In-Deck Import: Folien aus anderem Deck, Excel (.xlsx), PowerPoint (.pptx), Bilder-Stapel, JSON, Markdown, CSV oder HTML">📥 Import</button>
        <button type="button" id="btn-deck-lint" class="ed-btn" title="Pre-Flight Deck-Check (Layout, Kontrast, Lesbarkeit, Platzhalter)">✓ Deck-Check</button>
        <div class="ed-spacer"></div>
        <button type="button" id="btn-grid" class="ed-btn active" title="Raster anzeigen (G)">Raster</button>
        <button type="button" id="btn-snap" class="ed-btn active" title="Einrasten (S)">Snap</button>
        <button type="button" id="btn-auto-tidy" class="ed-btn" title="Folie automatisch sauber anordnen (Auto-Layout)">✨ Aufräumen</button>
        <button type="button" id="btn-format-painter" class="ed-btn" title="Format übertragen: Stil kopieren und auf nächstes Modul anwenden">🖌 Format</button>
        <div class="ed-sep"></div>
        <button type="button" id="btn-zoom-out" class="ed-btn" title="Verkleinern">−</button>
        <span id="zoom-val" class="ed-zoom-lbl">100%</span>
        <button type="button" id="btn-zoom-in" class="ed-btn" title="Vergrößern">+</button>
        <button type="button" id="btn-zoom-reset" class="ed-btn" title="Auf Bühnengröße einpassen (F)">1:1</button>
      </div>
    </div>
    <div class="ed-workspace">
      <aside class="ed-left-panel">
        <div class="ed-tabs">
          <button type="button" class="ed-tab active" data-tab="outline">Gliederung</button>
          <button type="button" class="ed-tab" data-tab="modules">Module</button>
          <button type="button" class="ed-tab" data-tab="layers" data-sb-tab="layers">Ebenen</button>
          <button type="button" class="ed-tab" data-tab="media">Medien</button>
          <button type="button" class="ed-tab" data-tab="favorites" title="Wiederverwendbare Favoriten-Folien (global über alle Decks)">★ Favoriten</button>
        </div>
        <div class="ed-left-body">
          <div class="ed-outline"></div>
          <div class="ed-palette" style="display:none"></div>
          <div class="ed-layers-panel" style="display:none"></div>
          <div class="ed-media-panel" style="display:none"></div>
          <div class="ed-favorites-panel" style="display:none"></div>
        </div>
      </aside>
      <div id="ed-resizer-left" class="ed-resizer" role="separator" aria-orientation="vertical" title="Seitenleiste anpassen (Doppelklick: Zurücksetzen)"></div>
      <div class="ed-center-col">
        <main class="ed-canvas-area"></main>
        <div id="ed-resizer-notes" class="ed-resizer-h" role="separator" aria-orientation="horizontal" title="Sprechernotizen-Höhe anpassen (Doppelklick: Standardgröße)"></div>
        <section id="ed-notes-dock" class="ed-notes-dock">
          <div class="ed-notes-dock-header">
            <div class="ed-notes-dock-left">
              <button type="button" id="btn-notes-collapse" class="ed-btn ed-btn-xs" title="Sprechernotizen ein-/ausklappen (N)">▾ 📝 Sprechernotizen</button>
              <span id="ed-notes-meta" class="ed-notes-meta">Markdown aktiv</span>
            </div>
            <div class="ed-notes-mode-tabs">
              <button type="button" class="ed-btn ed-btn-xs" data-notes-mode="edit" title="Nur Markdown-Editor">✎ Editor</button>
              <button type="button" class="ed-btn ed-btn-xs active" data-notes-mode="split" title="Markdown-Editor & Live-Vorschau nebeneinander">◫ Split</button>
              <button type="button" class="ed-btn ed-btn-xs" data-notes-mode="preview" title="Gerenderte Markdown-Vorschau">👁 Vorschau</button>
            </div>
            <div class="ed-notes-md-bar">
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="bold" title="Fett (**Text**)"><b>B</b></button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="italic" title="Kursiv (*Text*)"><i>I</i></button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="heading" title="Überschrift (### )">H3</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="ul" title="Aufzählung (- )">• Liste</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="ol" title="Nummerierte Liste (1. )">1. Liste</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="task" title="Checkliste (- [ ] )">☑ Check</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="quote" title="Zitat / Callout (> )">❝ Zitat</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="mark" title="Hervorheben (==Text==)">==Mark==</button>
              <button type="button" class="ed-btn ed-btn-xs" data-md-act="cue" title="Regieanweisung ([⏱ Pause])">⏱ Regie</button>
              <span class="ed-sep"></span>
              <button type="button" id="btn-notes-expand" class="ed-btn ed-btn-xs" title="Notiz-Editor vergrößern / verkleinern">⤢ Groß</button>
            </div>
          </div>
          <div class="ed-notes-dock-body" data-mode="split">
            <textarea id="ed-dock-notes-input" class="ed-dock-notes-textarea" placeholder="Sprechernotizen im Markdown-Format eingeben (z. B. **Fett**, ### Überschrift, - Stichpunkt, > 💡 Hinweis, [⏱ Pause])..."></textarea>
            <div id="ed-dock-notes-preview" class="ed-dock-notes-preview md-notes-rendered"></div>
          </div>
        </section>
      </div>
      <div id="ed-resizer-split" class="ed-resizer" role="separator" aria-orientation="vertical" style="display:none" title="Split-Vorschau anpassen (Doppelklick: Zurücksetzen)"></div>
      <div id="split-preview-host"></div>
      <div id="ed-resizer-right" class="ed-resizer" role="separator" aria-orientation="vertical" title="Eigenschaften anpassen (Doppelklick: Zurücksetzen)"></div>
      <aside class="ed-inspector"></aside>
    </div>
    <div class="ed-statusbar">
      <span id="ed-status-slide">Folie 1 / 1</span>
      <span id="ed-status-sel">Keine Auswahl | Entf: Löschen | Ctrl+C/V: Kopieren | P: Vorschau | ?: Hilfe | Ctrl+S: Speichern</span>
    </div>
    <div id="preview-modal-host"></div>
    <div id="start-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="template-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="git-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="help-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="cmd-palette-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="find-replace-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="md-import-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="deck-lint-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="export-select-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
    <div id="media-picker-modal" class="ed-dialog-backdrop" aria-hidden="true"></div>
  `;

  document.body.innerHTML = '';
  document.body.appendChild(root);

  let uiThemePref = loadStudioUiThemePref();
  const syncStudioUiTheme = () => applyStudioUiTheme(uiThemePref.modeId, root, {
    deckTheme: spec?.theme,
    customAccent: uiThemePref.customAccent
  });
  const syncDeckThemeUi = () => {
    if (uiThemePref.modeId === 'match-deck') syncStudioUiTheme();
  };
  syncStudioUiTheme();
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    try {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', () => {
          if (uiThemePref.modeId === 'system') syncStudioUiTheme();
        });
      }
    } catch (_) {}
  }

  const uiThemeBtn = root.querySelector('#btn-ui-theme');
  let uiThemePopover = null;
  let uiThemePopoverAnchor = null;
  const closeUiThemePopover = () => {
    if (uiThemePopover) {
      uiThemePopover.remove();
      uiThemePopover = null;
      uiThemePopoverAnchor = null;
    }
  };
  const toggleUiThemePopover = (anchorEl) => {
    if (uiThemePopover && uiThemePopoverAnchor === anchorEl) {
      closeUiThemePopover();
      return;
    }
    closePopups();
    closeUiThemePopover();
    const pop = document.createElement('div');
    pop.id = 'ui-theme-popover';
    pop.className = 'ed-menu-pop';
    let posCss = 'right:14px;top:46px;';
    if (anchorEl && typeof anchorEl.getBoundingClientRect === 'function') {
      const r = anchorEl.getBoundingClientRect();
      const topPx = Math.min(window.innerHeight - 360, Math.max(8, Math.round(r.bottom + 6)));
      const rightPx = Math.max(8, Math.round(window.innerWidth - r.right));
      posCss = `right:${rightPx}px;top:${topPx}px;`;
    }
    pop.style.cssText = `position:fixed;${posCss}z-index:3200;width:270px;padding:10px;background:var(--ui-panel,#0f172a);border:1px solid var(--ui-border-strong,#334155);border-radius:10px;box-shadow:0 16px 40px var(--ui-shadow,rgba(0,0,0,0.65));display:flex;flex-direction:column;gap:6px;`;
    const hd = document.createElement('div');
    hd.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--ui-muted,#94a3b8);margin-bottom:2px;';
    hd.textContent = 'ShowKit UI-Theme';
    pop.appendChild(hd);

    const addChoice = (id, label, desc, preview) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-btn';
      b.dataset.uiThemePick = id;
      const active = uiThemePref.modeId === id;
      b.style.cssText = `justify-content:flex-start;gap:8px;padding:6px 8px;width:100%;text-align:left;${active ? 'border-color:var(--ui-accent,#38bdf8);background:var(--ui-accent-soft,rgba(56,189,248,0.14));' : ''}`;
      if (preview) {
        const sw = document.createElement('span');
        sw.style.cssText = `display:inline-flex;width:22px;height:14px;border-radius:4px;overflow:hidden;border:1px solid var(--ui-border-strong,#334155);flex-shrink:0;background:linear-gradient(135deg, ${preview[0]} 50%, ${preview[2]} 50%);`;
        b.appendChild(sw);
      } else {
        const ic = document.createElement('span');
        ic.textContent = id === 'system' ? '💻' : '🎨';
        b.appendChild(ic);
      }
      const tx = document.createElement('span');
      tx.style.cssText = 'display:flex;flex-direction:column;line-height:1.2;';
      const nm = document.createElement('strong');
      nm.style.fontSize = '12px';
      nm.textContent = label;
      const ds = document.createElement('span');
      ds.style.cssText = 'font-size:10px;color:var(--ui-muted,#94a3b8);font-weight:400;';
      ds.textContent = desc;
      tx.append(nm, ds);
      b.appendChild(tx);
      b.addEventListener('click', () => {
        uiThemePref.modeId = id;
        saveStudioUiThemePref(id, uiThemePref.customAccent);
        syncStudioUiTheme();
        closeUiThemePopover();
        showToast(`Studio-UI: ${label}`);
      });
      pop.appendChild(b);
    };

    STUDIO_UI_THEMES.forEach((t) => addChoice(t.id, t.name, t.description, t.preview));
    const sep = document.createElement('div');
    sep.style.cssText = 'height:1px;background:var(--ui-border,#1e293b);margin:2px 0;';
    pop.appendChild(sep);
    STUDIO_UI_DYNAMIC_MODES.forEach((m) => addChoice(m.id, m.name, m.description, null));

    const accRow = document.createElement('div');
    accRow.style.cssText = 'display:flex;align-items:center;gap:6px;padding-top:4px;border-top:1px solid var(--ui-border,#1e293b);';
    const accLbl = document.createElement('span');
    accLbl.style.cssText = 'font-size:10.5px;color:var(--ui-muted,#94a3b8);margin-right:auto;';
    accLbl.textContent = 'Akzent:';
    accRow.appendChild(accLbl);
    STUDIO_UI_ACCENT_PRESETS.forEach((ap) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.title = ap.label;
      dot.style.cssText = `width:16px;height:16px;border-radius:50%;border:1px solid var(--ui-border-strong,#334155);cursor:pointer;padding:0;background:${ap.color || 'transparent'};${uiThemePref.customAccent === ap.color ? 'outline:2px solid var(--ui-accent,#38bdf8);outline-offset:1px;' : ''}`;
      if (!ap.color) { dot.textContent = '↺'; dot.style.fontSize = '10px'; dot.style.color = 'var(--ui-muted,#94a3b8)'; }
      dot.addEventListener('click', () => {
        uiThemePref.customAccent = ap.color;
        saveStudioUiThemePref(uiThemePref.modeId, ap.color);
        syncStudioUiTheme();
        closeUiThemePopover();
      });
      accRow.appendChild(dot);
    });
    pop.appendChild(accRow);
    pop.addEventListener('click', (ev) => ev.stopPropagation());
    document.body.appendChild(pop);
    uiThemePopover = pop;
    uiThemePopoverAnchor = anchorEl || null;
  };
  if (uiThemeBtn) {
    uiThemeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleUiThemePopover(uiThemeBtn);
    });
    document.addEventListener('click', closeUiThemePopover);
  }

  const toastEl = document.createElement('div');
  toastEl.className = 'ed-toast';
  root.appendChild(toastEl);

  const exportMenu = document.createElement('div');
  exportMenu.className = 'ed-export-menu';
  exportMenu.innerHTML = `
    <button type="button" class="ed-export-item" data-fmt="html">HTML Export (.html)</button>
    <button type="button" class="ed-export-item" data-fmt="pdf">PDF Export (16:9 Folien)</button>
    <button type="button" class="ed-export-item" data-fmt="pdf-notes">PDF Handout (Folien + Notizen)</button>
    <button type="button" class="ed-export-item" data-fmt="pdf-grid4">PDF Handout (4er-Übersicht)</button>
    <button type="button" class="ed-export-item" data-fmt="pptx">PowerPoint Export (.pptx)</button>
    <button type="button" class="ed-export-item" data-fmt="pptx-editable">PowerPoint (.pptx, editierbar)</button>
    <button type="button" id="btn-export-png" class="ed-export-item" data-fmt="png">Aktuelle Folie als PNG (.png)</button>
    <button type="button" class="ed-export-item" data-fmt="json">Deck-Spec JSON (.json)</button>
    <button type="button" id="btn-export-json-portable" class="ed-export-item" data-fmt="json-portable">Deck-Spec JSON portabel (inkl. Bilder)</button>
    <div class="ed-export-sep"></div>
    <button type="button" id="btn-export-select" class="ed-export-item ed-export-item-accent" data-fmt="select">✂️ Folien-Auswahl exportieren…</button>
  `;
  root.appendChild(exportMenu);

  const themeMenu = document.createElement('div');
  themeMenu.className = 'ed-theme-menu';
  root.appendChild(themeMenu);

  const ctxMenu = document.createElement('div');
  ctxMenu.className = 'ed-ctx-menu';
  root.appendChild(ctxMenu);

  const workspaceEl = root.querySelector('.ed-workspace');
  const leftPanelEl = root.querySelector('.ed-left-panel');
  const resizerLeftEl = root.querySelector('#ed-resizer-left');
  const resizerSplitEl = root.querySelector('#ed-resizer-split');
  const resizerRightEl = root.querySelector('#ed-resizer-right');
  const outlineEl = root.querySelector('.ed-outline');
  const paletteEl = root.querySelector('.ed-palette');
  const mediaPanelEl = root.querySelector('.ed-media-panel');
  const favoritesPanelEl = root.querySelector('.ed-favorites-panel');
  const layersPanelEl = root.querySelector('.ed-layers-panel');
  const canvasAreaEl = root.querySelector('.ed-canvas-area');
  const notesDockEl = root.querySelector('#ed-notes-dock');
  const resizerNotesEl = root.querySelector('#ed-resizer-notes');
  const dockNotesBodyEl = root.querySelector('.ed-notes-dock-body');
  const dockNotesInputEl = root.querySelector('#ed-dock-notes-input');
  const dockNotesPreviewEl = root.querySelector('#ed-dock-notes-preview');
  const notesMetaEl = root.querySelector('#ed-notes-meta');
  const btnNotesToggle = root.querySelector('#btn-notes-toggle');
  const btnNotesCollapse = root.querySelector('#btn-notes-collapse');
  const btnNotesExpand = root.querySelector('#btn-notes-expand');
  const inspectorEl = root.querySelector('.ed-inspector');
  const splitHostEl = root.querySelector('#split-preview-host');
  const modalHostEl = root.querySelector('#preview-modal-host');
  const startModalEl = root.querySelector('#start-modal');
  const deckBadgeEl = root.querySelector('#ed-deck-badge');
  const templateModalEl = root.querySelector('#template-modal');
  const gitModalEl = root.querySelector('#git-modal');
  const helpModalEl = root.querySelector('#help-modal');
  const cmdPaletteModalEl = root.querySelector('#cmd-palette-modal');
  const findReplaceModalEl = root.querySelector('#find-replace-modal');
  const mdImportModalEl = root.querySelector('#md-import-modal');
  const deckLintModalEl = root.querySelector('#deck-lint-modal');
  const exportSelectModalEl = root.querySelector('#export-select-modal');
  const mediaPickerModalEl = root.querySelector('#media-picker-modal');
  const btnAutoSave = root.querySelector('#btn-autosave');

  function updateDeckBadge(meta = deckMeta) {
    if (meta && typeof meta === 'object') {
      deckMeta = meta;
      if (typeof window !== 'undefined') window.SHOWKIT_DECK_META = meta;
    }
    if (!deckBadgeEl) return;
    const label = deckMeta?.relPath || deckMeta?.name || '';
    deckBadgeEl.textContent = label;
    deckBadgeEl.style.display = label ? 'inline-block' : 'none';
    if (deckMeta?.name && typeof document !== 'undefined') {
      document.title = `${deckMeta.name} (showkit)`;
    }
  }
  updateDeckBadge();

  function showToast(msg, ms = 2400) {
    toastEl.textContent = msg;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('visible'), ms);
  }

  function updateAutoSaveButton() {
    if (!btnAutoSave) return;
    btnAutoSave.classList.toggle('active', autoSaveEnabled);
    btnAutoSave.textContent = autoSaveEnabled ? 'Auto-Save: An ✓' : 'Auto-Save: Aus';
  }

  function setDirty(v = true) {
    dirty = !!v;
    if (dirty) editSeq += 1;
    root.querySelector('#ed-dirty-dot')?.classList.toggle('visible', dirty);
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
    if (dirty && autoSaveEnabled) {
      autoSaveTimer = setTimeout(() => {
        saveDeck({ isAuto: true });
      }, 1200);
    }
  }

  function refreshUndoRedoButtons() {
    const hist = historyBySlide.get(slideKey()) || createHistoryState();
    const uBtn = root.querySelector('#btn-undo');
    const rBtn = root.querySelector('#btn-redo');
    if (uBtn) uBtn.disabled = !(deckUndo.canUndo() || canUndo(hist));
    if (rBtn) rBtn.disabled = !(deckUndo.canRedo() || canRedo(hist));
  }

  function runDeckUndoable(label, mutatorFn) {
    syncCanvasToSlide(slideHasEditor);
    const before = { spec: deepClone(spec), curTopic, curSlide, slideHasEditor };
    mutatorFn();
    syncCanvasToSlide(slideHasEditor);
    const after = { spec: deepClone(spec), curTopic, curSlide, slideHasEditor };
    deckUndo.pushDeckAction(before, after, label);
    refreshUndoRedoButtons();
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
    deckUndo.pushSlideAction(key);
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
      window.location.href = `/?present=1&s=${globalIdx}`;
    },
    onToast: (msg) => showToast(msg)
  });
  previewCtrl.mount(splitHostEl, modalHostEl);

  let outlineSyncTimer = null;
  function scheduleActiveOutlineSync(immediate = false) {
    clearTimeout(outlineSyncTimer);
    outlineSyncTimer = null;
    const run = () => {
      if (!updateActiveOutlineSlide(outlineEl, { spec, curTopic, curSlide })) {
        refreshOutlinePanel();
      }
    };
    if (immediate) {
      run();
    } else {
      outlineSyncTimer = setTimeout(run, 80);
    }
  }

  let liveBoundsRaf = 0;
  let pendingLiveBounds = null;
  function applyLiveBounds(item, bounds) {
    pendingLiveBounds = { item, bounds };
    if (liveBoundsRaf) return;
    liveBoundsRaf = requestAnimationFrame(() => {
      liveBoundsRaf = 0;
      const payload = pendingLiveBounds;
      pendingLiveBounds = null;
      if (!payload || !payload.item) return;
      const { item: it, bounds: b } = payload;
      const statusSel = root.querySelector('#ed-status-sel');
      if (statusSel) {
        statusSel.textContent = `${MODULE_NAMES[it.kind] || it.kind} | X:${Math.round(b.x)} Y:${Math.round(b.y)} B:${Math.round(b.w)} H:${Math.round(b.h)}`;
      }
      if (inspectorTab === 'module') {
        updateInspectorBounds(inspectorEl, b);
      }
    });
  }

  const canvasCtrl = createCanvasController({
    fabric: fabricLib,
    colors: resolveCanvasColors(spec.theme),
    onSelect: (item) => {
      if (painterStyle && item && item.id && item.id !== painterSourceId) {
        const nextCfg = { ...(item.cfg || {}), ...painterStyle };
        item.cfg = deepClone(nextCfg);
        canvasCtrl.updateModuleVisual(item.id, null, { cfgChanged: true });
        painterStyle = null;
        painterSourceId = null;
        root.querySelector('#btn-format-painter')?.classList.remove('active');
        commitSlideHistory(true);
        showToast('Format übertragen ✓');
      }
      if (item) {
        if (inspectorTab !== 'deck') inspectorTab = 'module';
      } else if (inspectorTab === 'module') {
        inspectorTab = 'slide';
      }
      refreshInspectorPanel();
      refreshPreviewAndStatus();
    },
    onLiveBounds: (item, bounds) => {
      applyLiveBounds(item, bounds);
    },
    onChange: (info = {}) => {
      commitSlideHistory(true);
      const r = info?.reason;
      const item = info?.item;
      if ((r === 'moved' || r === 'modified' || r === 'align' || r === 'distribute') && inspectorTab === 'module' && item?.fabricObj) {
        const dims = calcScaledDimensions(item.fabricObj);
        const patched = updateInspectorBounds(inspectorEl, {
          x: Math.round(item.fabricObj.left ?? 0),
          y: Math.round(item.fabricObj.top ?? 0),
          w: dims.w,
          h: dims.h
        });
        if (!patched) refreshInspectorPanel();
      } else {
        refreshInspectorPanel();
      }
      scheduleActiveOutlineSync();
    },
    onZoomChange: (z) => {
      const zv = root.querySelector('#zoom-val');
      if (zv) zv.textContent = `${Math.round(z * 100)}%`;
    },
    onContextMenu: (cx, cy, id) => {
      openContextMenu(cx, cy, id);
    },
    onDropModule: (kind, x, y, cfgOverride) => {
      addModuleAt(kind, x, y, cfgOverride);
    },
    onDoubleClick: (item) => {
      if (!item) return;
      inspectorTab = 'module';
      refreshInspectorPanel();
      if (item.kind !== 'chart') {
        const firstInput = inspectorEl.querySelector('.ed-insp-body input[type="text"], .ed-insp-body textarea');
        firstInput?.focus();
      }
    },
    onInlineEdit: () => {
      refreshLinkedCharts();
      commitSlideHistory(slideHasEditor);
      refreshInspectorPanel();
      scheduleActiveOutlineSync();
    },
    onSlideTitleEdit: (nextTitle, nextCentered) => {
      const slide = getSlide();
      if (!slide) return;
      slide.title = nextTitle;
      if (typeof nextCentered === 'boolean') {
        slide.centered = nextCentered;
      }
      setDirty(true);
      scheduleActiveOutlineSync();
      refreshInspectorPanel();
      refreshPreviewAndStatus();
    },
    onAlignModule: (id, alignKind) => alignModuleWithHistory(id, alignKind),
    onDistributeModules: (axis) => distributeModulesWithHistory(axis),
    onReorderZ: (id, dir) => reorderModuleZWithHistory(id, dir),
    onDuplicateModule: (id) => duplicateModuleById(id),
    onDeleteModule: (id) => deleteModuleById(id),
    onToggleLockModule: (id) => toggleModuleLock(id),
    onToggleGroupSelection: (mode) => toggleGroupSelection(mode),
    onSaveSnippet: () => promptSaveSelectionAsSnippet()
  });

  function toggleGroupSelection(mode = 'auto') {
    const selObjs = canvasCtrl.getSelectedObjects?.() || [];
    if (!selObjs.length) {
      showToast('Zuerst Module auswählen (Shift+Klick für Mehrfachauswahl)');
      return;
    }
    const hasGroup = selObjs.some((o) => Boolean(o.groupId));
    const shouldUngroup = mode === 'ungroup' || (mode === 'auto' && hasGroup);
    if (shouldUngroup) {
      const cnt = canvasCtrl.ungroupSelected();
      if (cnt > 0) {
        commitSlideHistory(true);
        refreshInspectorPanel();
        showToast(`Gruppe aufgehoben (${cnt} Module)`);
      }
      return;
    }
    if (selObjs.length < 2) {
      showToast('Mindestens 2 Module mit Shift+Klick auswählen zum Gruppieren');
      return;
    }
    const gid = canvasCtrl.groupSelected();
    if (gid) {
      slideHasEditor = true;
      commitSlideHistory(true);
      refreshInspectorPanel();
      showToast(`${selObjs.length} Module gruppiert ✓`);
    }
  }

  function promptSaveSelectionAsSnippet(customName = null) {
    const selObjs = canvasCtrl.getSelectedObjects?.() || [];
    if (!selObjs.length) {
      showToast('Wähle mindestens 1 Modul aus, um ein Snippet zu speichern');
      return null;
    }
    const defaultName = selObjs.length === 1
      ? (MODULE_NAMES[selObjs[0].kind] || selObjs[0].kind)
      : `Block (${selObjs.length} Module)`;
    const chosen = typeof customName === 'string' && customName.trim()
      ? customName.trim()
      : (typeof window !== 'undefined' && typeof window.prompt === 'function'
        ? window.prompt('Name für das wiederverwendbare Snippet:', defaultName)
        : defaultName);
    if (!chosen || !chosen.trim()) return null;
    try {
      const snaps = selObjs.map((o) => snapshotModule(o));
      const created = addCustomSnippet({ name: chosen.trim(), modules: snaps });
      buildPalette();
      showToast(`Snippet "${created.name}" gespeichert ★`);
      return created;
    } catch (err) {
      showToast(err?.message || 'Snippet konnte nicht gespeichert werden');
      return null;
    }
  }

  function mergeChartsOnSlide(primaryId = null, secondaryId = null) {
    const objs = canvasCtrl.getObjects();
    const chartObjs = objs.filter((o) => o.kind === 'chart');
    if (chartObjs.length < 2) {
      showToast('Für das Zusammenführen werden mindestens 2 Diagramme auf der Folie benötigt');
      return false;
    }
    const selCharts = (canvasCtrl.getSelectedObjects?.() || []).filter((o) => o.kind === 'chart');
    const chartA = (primaryId && chartObjs.find((o) => o.id === primaryId)) || selCharts[0] || chartObjs[0];
    const chartB = (secondaryId && chartObjs.find((o) => o.id === secondaryId && o.id !== chartA.id))
      || selCharts.find((o) => o.id !== chartA.id)
      || chartObjs.find((o) => o.id !== chartA.id);
    if (!chartA || !chartB) return false;
    if (chartA.locked || chartB.locked) {
      showToast('Gesperrtes Diagramm zuerst entsperren');
      return false;
    }
    const mergedModCfg = mergeChartsToCombo(chartA.cfg, chartB.cfg);
    const dimsA = calcScaledDimensions(chartA.fabricObj);
    const dimsB = calcScaledDimensions(chartB.fabricObj);
    const mergedW = Math.min(880, Math.max(dimsA.w, dimsB.w, 640));
    const mergedH = Math.min(440, Math.max(dimsA.h, dimsB.h, 300));
    chartA.cfg = mergedModCfg;
    canvasCtrl.removeModuleObject(chartB.id);
    canvasCtrl.updateModuleVisual(chartA.id, {
      x: Math.max(20, Math.min(STAGE_WIDTH - mergedW - 20, Math.round(chartA.fabricObj.left ?? 40))),
      y: Math.max(54, Math.min(STAGE_HEIGHT - mergedH - 20, Math.round(chartA.fabricObj.top ?? 90))),
      w: mergedW,
      h: mergedH
    }, { cfgChanged: true });
    canvasCtrl.selectModuleById(chartA.id);
    slideHasEditor = true;
    commitSlideHistory(true);
    refreshOutlinePanel();
    refreshInspectorPanel();
    showToast('2 Diagramme zu Kombi-Chart zusammengeführt ✓');
    return true;
  }

  function insertSnippet(snippet) {
    if (!snippet || !Array.isArray(snippet.modules) || !snippet.modules.length) return;
    const baseX = 60;
    const baseY = 100;
    const newGroupId = snippet.modules.length > 1
      ? ('grp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6))
      : null;
    const addedIds = [];
    snippet.modules.forEach((m) => {
      if (!m || !MODULE_SIZES[m.kind]) return;
      const nx = Math.max(0, Math.min(STAGE_WIDTH - 40, baseX + (m.dx || 0)));
      const ny = Math.max(0, Math.min(STAGE_HEIGHT - 28, baseY + (m.dy || 0)));
      const added = canvasCtrl.addModuleObject(m.kind, deepClone(m.cfg || getDefaultConfig(m.kind)), {
        x: nx,
        y: ny,
        w: m.w,
        h: m.h,
        groupId: newGroupId
      });
      if (added) addedIds.push(added.id);
    });
    if (addedIds.length > 1) canvasCtrl.selectModules?.(addedIds);
    if (addedIds.length > 0) {
      slideHasEditor = true;
      commitSlideHistory(true);
      refreshOutlinePanel();
      refreshInspectorPanel();
      showToast(`Snippet "${snippet.name}" eingefügt ✓`);
    }
  }

  function toggleModuleLock(id) {
    if (!id) return;
    const item = canvasCtrl.getObjects().find((o) => o.id === id);
    if (!item) return;
    const nextLocked = !item.locked;
    canvasCtrl.setModuleLocked(id, nextLocked);
    if (nextLocked) slideHasEditor = true;
    commitSlideHistory(slideHasEditor);
    refreshInspectorPanel();
    showToast(nextLocked ? 'Modul gesperrt' : 'Modul entsperrt');
  }

  function alignModuleWithHistory(id, alignKind) {
    if (!id || !alignKind) return;
    const item = canvasCtrl.alignModule(id, alignKind);
    if (!item) return;
    slideHasEditor = true;
    commitSlideHistory(true);
    scheduleActiveOutlineSync();
    if (inspectorTab === 'module' && item.fabricObj) {
      const dims = calcScaledDimensions(item.fabricObj);
      if (!updateInspectorBounds(inspectorEl, {
        x: Math.round(item.fabricObj.left ?? 0),
        y: Math.round(item.fabricObj.top ?? 0),
        w: dims.w,
        h: dims.h
      })) {
        refreshInspectorPanel();
      }
    } else {
      refreshInspectorPanel();
    }
  }

  function distributeModulesWithHistory(axis = 'horizontal') {
    const changed = canvasCtrl.distributeModules(axis);
    if (!changed || !changed.length) return;
    slideHasEditor = true;
    commitSlideHistory(true);
    scheduleActiveOutlineSync();
    const sel = canvasCtrl.getSelectedModule();
    if (inspectorTab === 'module' && sel?.fabricObj) {
      const dims = calcScaledDimensions(sel.fabricObj);
      if (!updateInspectorBounds(inspectorEl, {
        x: Math.round(sel.fabricObj.left ?? 0),
        y: Math.round(sel.fabricObj.top ?? 0),
        w: dims.w,
        h: dims.h
      })) {
        refreshInspectorPanel();
      }
    } else {
      refreshInspectorPanel();
    }
    showToast(axis === 'vertical' ? 'Module vertikal verteilt ✓' : 'Module horizontal verteilt ✓');
  }

  function reorderModuleZWithHistory(id, dir) {
    if (!id || !dir) return;
    if (!canvasCtrl.reorderZ(id, dir)) return;
    commitSlideHistory(slideHasEditor);
    scheduleActiveOutlineSync();
    refreshInspectorPanel();
  }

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
      if (catName === 'Data') {
        const galBtn = document.createElement('button');
        galBtn.type = 'button';
        galBtn.className = 'ed-palette-chart-gallery-btn';
        galBtn.title = 'Visuelle Übersicht aller 17 Diagrammtypen öffnen';
        galBtn.innerHTML =
          '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<rect x="3" y="3" width="7" height="7" rx="1"/>' +
          '<rect x="14" y="3" width="7" height="7" rx="1"/>' +
          '<rect x="3" y="14" width="7" height="7" rx="1"/>' +
          '<path d="M14 20l2-3 2 2 3-4"/>' +
          '</svg>' +
          '<span>Diagramm-Galerie (17)</span>';
        galBtn.addEventListener('click', () => {
          openChartGalleryModal({
            mode: 'insert',
            onSelect: (nextKind, nextCfg) => {
              addModuleAt('chart', undefined, undefined, {
                kind: nextKind,
                cfg: nextCfg,
                legend: []
              });
            }
          });
        });
        paletteEl.appendChild(galBtn);
      }
    });

    // Eigene Snippets (wiederverwendbare Modul-Gruppen)
    const snipHdr = document.createElement('div');
    snipHdr.className = 'ed-palette-cat';
    snipHdr.textContent = 'Eigene Snippets';
    paletteEl.appendChild(snipHdr);

    const saveSnipBtn = document.createElement('button');
    saveSnipBtn.type = 'button';
    saveSnipBtn.id = 'btn-save-snippet';
    saveSnipBtn.className = 'ed-palette-chart-gallery-btn';
    saveSnipBtn.textContent = '★ Auswahl als Snippet speichern';
    saveSnipBtn.addEventListener('click', () => promptSaveSelectionAsSnippet());
    paletteEl.appendChild(saveSnipBtn);

    const snippets = loadCustomSnippets();
    if (snippets.length) {
      const snipList = document.createElement('div');
      snipList.className = 'ed-snippet-list';
      snipList.style.cssText = 'display: flex; flex-direction: column; gap: 4px; margin-top: 6px;';
      snippets.forEach((sn) => {
        const row = document.createElement('div');
        row.style.cssText = 'display: flex; align-items: center; gap: 4px;';
        const insBtn = document.createElement('button');
        insBtn.type = 'button';
        insBtn.className = 'ed-btn ed-btn-xs';
        insBtn.style.cssText = 'flex: 1; text-align: left; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;';
        insBtn.dataset.snippetId = sn.id;
        insBtn.textContent = `★ ${sn.name} (${sn.modules.length})`;
        insBtn.title = `Snippet "${sn.name}" einfügen`;
        insBtn.addEventListener('click', () => insertSnippet(sn));
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'ed-btn ed-btn-xs';
        delBtn.textContent = '×';
        delBtn.title = 'Snippet entfernen';
        delBtn.addEventListener('click', () => {
          if (removeCustomSnippet(sn.id)) {
            buildPalette();
            showToast(`Snippet "${sn.name}" gelöscht`);
          }
        });
        row.append(insBtn, delBtn);
        snipList.appendChild(row);
      });
      paletteEl.appendChild(snipList);
    }
  }

  function addModuleAt(kind, x, y, cfgOverride) {
    const cfg = cfgOverride ? deepClone(cfgOverride) : getDefaultConfig(kind);
    const bounds = x !== undefined && y !== undefined ? { x, y, ...getRecommendedModuleSize(kind, cfg) } : undefined;
    canvasCtrl.addModuleObject(kind, cfg, bounds);
    commitSlideHistory(true);
    inspectorTab = 'module';
    refreshOutlinePanel();
    refreshInspectorPanel();
  }

  let selectedSlideKeys = new Set();

  function selectSlide(ti, si, opts = {}) {
    if (!opts?.preserveMultiSelect) selectedSlideKeys.clear();
    curTopic = Math.max(0, Math.min(spec.topics.length - 1, ti));
    const slides = getTopic(curTopic).slides;
    curSlide = Math.max(0, Math.min(slides.length - 1, si));

    const slide = getSlide();
    slideHasEditor = (slide?.modules || []).some((m) => m && m._editor);
    canvasCtrl.loadSlide(slide, resolveCanvasColors(spec.theme), getSlideMeta());

    const key = slideKey();
    if (!historyBySlide.has(key)) {
      historyBySlide.set(key, pushHistorySnapshot(createHistoryState(50), canvasCtrl.exportSnapshots()));
    }

    if (inspectorTab === 'module') inspectorTab = 'slide';
    refreshUndoRedoButtons();
    refreshOutlinePanel();
    refreshInspectorPanel();
    syncNotesDock();
    refreshPreviewAndStatus();
  }

  function refreshOutlinePanel() {
    const scrollParent = outlineEl.parentElement;
    const prevScroll = scrollParent ? scrollParent.scrollTop : 0;
    renderOutline(
      outlineEl,
      { spec, curTopic, curSlide, selectedSlideKeys },
      {
        onSelectSlide: selectSlide,
        onToggleSlideHidden: (ti, si) => {
          const s = spec.topics?.[ti]?.slides?.[si];
          if (!s) return;
          runDeckUndoable(s.hidden ? 'Folie einblenden' : 'Folie ausblenden', () => {
            if (s.hidden) delete s.hidden;
            else s.hidden = true;
            refreshOutlinePanel();
            refreshInspectorPanel();
            setDirty(true);
            previewCtrl.refresh();
            refreshPreviewAndStatus();
          });
        },
        onBulkToggleSlideHidden: (refs) => {
          if (!Array.isArray(refs) || !refs.length) return;
          const allHidden = refs.every((r) => spec.topics?.[r.ti]?.slides?.[r.si]?.hidden);
          runDeckUndoable(allHidden ? 'Folien einblenden' : 'Folien ausblenden', () => {
            refs.forEach((r) => {
              const s = spec.topics?.[r.ti]?.slides?.[r.si];
              if (!s) return;
              if (allHidden) delete s.hidden;
              else s.hidden = true;
            });
            refreshOutlinePanel();
            refreshInspectorPanel();
            setDirty(true);
            previewCtrl.refresh();
            refreshPreviewAndStatus();
          });
        },
        onToggleSlideSelect: (ti, si, mode = 'toggle') => {
          const key = `${ti}:${si}`;
          if (mode === 'shift') {
            const flat = [];
            (spec.topics || []).forEach((t, tIdx) => {
              (t.slides || []).forEach((_, sIdx) => flat.push(`${tIdx}:${sIdx}`));
            });
            const aIdx = flat.indexOf(`${curTopic}:${curSlide}`);
            const bIdx = flat.indexOf(key);
            if (aIdx >= 0 && bIdx >= 0) {
              const lo = Math.min(aIdx, bIdx);
              const hi = Math.max(aIdx, bIdx);
              for (let k = lo; k <= hi; k++) selectedSlideKeys.add(flat[k]);
            } else {
              selectedSlideKeys.add(key);
            }
          } else if (mode === 'cmd') {
            if (selectedSlideKeys.size === 0 && (ti !== curTopic || si !== curSlide)) {
              selectedSlideKeys.add(`${curTopic}:${curSlide}`);
            }
            if (selectedSlideKeys.has(key)) selectedSlideKeys.delete(key);
            else selectedSlideKeys.add(key);
          } else {
            if (selectedSlideKeys.has(key)) selectedSlideKeys.delete(key);
            else selectedSlideKeys.add(key);
          }
          refreshOutlinePanel();
        },
        onClearSlideSelection: () => {
          selectedSlideKeys.clear();
          refreshOutlinePanel();
        },
        onBulkMoveSlidesToTopic: (refs, toTi) => {
          const dstLen = spec.topics[toTi]?.slides?.length || 0;
          if (!Array.isArray(refs) || !refs.length || !spec.topics[toTi]) return;
          runDeckUndoable('Folien verschieben', () => {
            const res = reorderSlidesInSpec(spec, refs, toTi, dstLen);
            if (!res.movedCount) return;
            selectedSlideKeys = new Set(res.selectedKeys || []);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(res.nextTopicIdx, res.nextSlideIdx, { preserveMultiSelect: true });
            showToast(`${res.movedCount} ${res.movedCount === 1 ? 'Folie' : 'Folien'} verschoben ✓`);
          });
        },
        onBulkDuplicateSlides: (refs) => {
          if (!Array.isArray(refs) || !refs.length) return;
          runDeckUndoable('Folien duplizieren', () => {
            const res = duplicateSlidesInSpec(spec, refs);
            if (!res.duplicatedCount) return;
            selectedSlideKeys = new Set(res.selectedKeys || []);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(res.nextTopicIdx, res.nextSlideIdx, { preserveMultiSelect: true });
            showToast(`${res.duplicatedCount} ${res.duplicatedCount === 1 ? 'Folie' : 'Folien'} dupliziert ✓`);
          });
        },
        onBulkDeleteSlides: (refs) => {
          if (!Array.isArray(refs) || !refs.length) return;
          let blocked = false;
          runDeckUndoable('Folien löschen', () => {
            const res = deleteSlidesInSpec(spec, refs);
            if (res.blocked) { blocked = true; return; }
            if (!res.deletedCount) return;
            selectedSlideKeys.clear();
            historyBySlide.clear();
            setDirty(true);
            selectSlide(res.nextTopicIdx, res.nextSlideIdx);
            showToast(`${res.deletedCount} ${res.deletedCount === 1 ? 'Folie' : 'Folien'} gelöscht`);
          });
          if (blocked) showToast('Mindestens eine Folie muss im Deck bleiben');
        },
        isSlideFavorite: (slideObj) => Boolean(findFavoriteForSlide(slideObj)),
        onSaveSlideAsFavorite: (ti, si) => {
          if (ti === curTopic && si === curSlide) syncCanvasToSlide(slideHasEditor);
          const targetSlide = spec.topics[ti]?.slides?.[si];
          if (!targetSlide) return;
          const existing = findFavoriteForSlide(targetSlide);
          if (existing) {
            deleteFavoriteById(existing.id);
            showToast(`Favorit "${existing.name}" entfernt ☆`);
          } else {
            saveSlideAsFavorite(targetSlide);
          }
          refreshOutlinePanel();
        },
        onAddTopic: () => {
          runDeckUndoable('Thema hinzufügen', () => {
            spec.topics.push({
              name: `Thema ${spec.topics.length + 1}`,
              slides: [{ title: 'Neue Folie', modules: [{ type: 'heading', text: 'Neue Folie', level: 1 }] }]
            });
            setDirty(true);
            selectSlide(spec.topics.length - 1, 0);
          });
        },
        onRenameTopic: (ti, nextName, commit = true) => {
          if (!spec.topics[ti]) return;
          if (commit) {
            runDeckUndoable('Thema umbenennen', () => {
              spec.topics[ti].name = nextName || `Thema ${ti + 1}`;
              canvasCtrl.updateSlideMeta?.({
                topicName: ti === curTopic ? spec.topics[ti].name : undefined,
                topics: spec.topics
              });
              setDirty(true);
              refreshOutlinePanel();
              previewCtrl.refresh();
            });
          } else {
            spec.topics[ti].name = nextName || `Thema ${ti + 1}`;
            canvasCtrl.updateSlideMeta?.({
              topicName: ti === curTopic ? spec.topics[ti].name : undefined,
              topics: spec.topics
            });
            setDirty(true);
            refreshOutlinePanel();
          }
        },
        onMoveTopic: (ti, delta) => {
          const target = ti + delta;
          if (target < 0 || target >= spec.topics.length) return;
          runDeckUndoable('Thema verschieben', () => {
            const [t] = spec.topics.splice(ti, 1);
            spec.topics.splice(target, 0, t);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(target, 0);
          });
        },
        onReorderTopic: (fromTi, toIndex) => {
          if (fromTi < 0 || fromTi >= spec.topics.length) return;
          if (fromTi === toIndex || fromTi + 1 === toIndex) return;
          runDeckUndoable('Thema umsortieren', () => {
            const [moved] = spec.topics.splice(fromTi, 1);
            if (!moved) return;
            let insertIdx = Number.isFinite(toIndex) ? toIndex : spec.topics.length;
            if (fromTi < insertIdx) insertIdx -= 1;
            insertIdx = Math.max(0, Math.min(spec.topics.length, insertIdx));
            spec.topics.splice(insertIdx, 0, moved);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(insertIdx, 0);
            showToast('Thema verschoben');
          });
        },
        onDuplicateTopic: (ti) => {
          const src = spec.topics[ti];
          if (!src) return;
          runDeckUndoable('Thema duplizieren', () => {
            const copy = deepClone(src);
            copy.name = `${copy.name} (Kopie)`;
            spec.topics.splice(ti + 1, 0, copy);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(ti + 1, 0);
          });
        },
        onDeleteTopic: (ti) => {
          if (spec.topics.length <= 1) return;
          runDeckUndoable('Thema löschen', () => {
            spec.topics.splice(ti, 1);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(Math.min(ti, spec.topics.length - 1), 0);
          });
        },
        onAddSlideInTopic: (ti) => {
          const t = spec.topics[ti];
          if (!t) return;
          runDeckUndoable('Folie hinzufügen', () => {
            t.slides.push({
              title: 'Neue Folie',
              modules: [{ type: 'heading', text: 'Neue Folie', level: 2 }]
            });
            setDirty(true);
            selectSlide(ti, t.slides.length - 1);
          });
        },
        onMoveSlide: (ti, si, delta) => {
          const slides = spec.topics[ti]?.slides;
          const target = si + delta;
          if (!slides || target < 0 || target >= slides.length) return;
          runDeckUndoable('Folie verschieben', () => {
            const [s] = slides.splice(si, 1);
            slides.splice(target, 0, s);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(ti, target);
          });
        },
        onReorderSlide: (fromTi, fromSi, toTi, toIndex) => {
          const srcTopic = spec.topics[fromTi];
          const dstTopic = spec.topics[toTi];
          if (!srcTopic || !dstTopic || !srcTopic.slides?.[fromSi]) return;
          if (fromTi === toTi && (fromSi === toIndex || fromSi + 1 === toIndex)) return;
          runDeckUndoable('Folie umsortieren', () => {
            const res = reorderSlidesInSpec(spec, [{ ti: fromTi, si: fromSi }], toTi, toIndex);
            if (!res.movedCount) return;
            historyBySlide.clear();
            setDirty(true);
            selectSlide(res.nextTopicIdx, res.nextSlideIdx);
            showToast('Folie verschoben');
          });
        },
        onReorderSlides: (refs, toTi, toIndex) => {
          if (!Array.isArray(refs) || !refs.length || !spec.topics[toTi]) return;
          runDeckUndoable('Folien umsortieren', () => {
            const res = reorderSlidesInSpec(spec, refs, toTi, toIndex);
            if (!res.movedCount) return;
            selectedSlideKeys = new Set(res.selectedKeys || []);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(res.nextTopicIdx, res.nextSlideIdx, { preserveMultiSelect: refs.length > 1 });
            showToast(`${res.movedCount} ${res.movedCount === 1 ? 'Folie' : 'Folien'} verschoben`);
          });
        },
        onDuplicateSlideAt: (ti, si) => {
          const slides = spec.topics[ti]?.slides;
          if (!slides || !slides[si]) return;
          runDeckUndoable('Folie duplizieren', () => {
            const copy = deepClone(slides[si]);
            copy.title = `${copy.title || 'Folie'} (Kopie)`;
            slides.splice(si + 1, 0, copy);
            historyBySlide.clear();
            setDirty(true);
            selectSlide(ti, si + 1);
          });
        },
        onDeleteSlideAt: (ti, si) => {
          const slides = spec.topics[ti]?.slides;
          if (!slides) return;
          if (slides.length <= 1 && spec.topics.length <= 1) return;
          runDeckUndoable('Folie löschen', () => {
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
          });
        }
      }
    );
    if (scrollParent) scrollParent.scrollTop = prevScroll;
  }

  function refreshLinkedCharts() {
    const objs = canvasCtrl.getObjects?.() || [];
    objs.forEach((o) => {
      if (o.kind === 'chart') {
        canvasCtrl.updateModuleVisual(o.id, null);
      }
    });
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
        locked: Boolean(sel.locked),
        bounds: {
          x: Math.round(sel.fabricObj.left),
          y: Math.round(sel.fabricObj.top),
          w: dims.w,
          h: dims.h
        }
      };
    }

    const slideModules = (canvasCtrl.getObjects?.() || []).map((o) => ({
      id: o.id,
      kind: o.kind,
      cfg: o.cfg
    }));

    if (leftTab === 'layers') refreshLayersPanel();

    renderInspector(
      inspectorEl,
      {
        spec,
        curTopic,
        curSlide,
        selectedModule,
        inspectorTab,
        slideCanvasModified: slideHasEditor,
        slideModules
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
          if (patch.notes === undefined && 'notes' in patch) delete slide.notes;
          if ((patch.speaker === undefined || patch.speaker === '') && 'speaker' in patch) delete slide.speaker;
          if ((patch.speakerColor === undefined || patch.speakerColor === '') && 'speakerColor' in patch) delete slide.speakerColor;
          if ((patch.footerText === undefined || patch.footerText === '') && 'footerText' in patch) delete slide.footerText;
          if ((patch.hideFooter === undefined || patch.hideFooter === false) && 'hideFooter' in patch) delete slide.hideFooter;
          if ((patch.designStyle === undefined || patch.designStyle === '' || patch.designStyle === 'auto') && 'designStyle' in patch) delete slide.designStyle;
          if ((patch.hidden === undefined || patch.hidden === false) && 'hidden' in patch) delete slide.hidden;
          if ((patch.status === undefined || patch.status === '') && 'status' in patch) delete slide.status;
          if ((patch.comments === undefined || (Array.isArray(patch.comments) && patch.comments.length === 0)) && 'comments' in patch) delete slide.comments;
          if ((patch.transition === undefined || patch.transition === '') && 'transition' in patch) delete slide.transition;
          if ('background' in patch) {
            if (!patch.background) delete slide.background;
            else slide.background = patch.background;
          }
          const sp = resolveSlideSpeaker(getTopic(curTopic), slide);
          canvasCtrl.updateSlideMeta?.({
            title: slide.title,
            centered: !!slide.centered,
            designStyle: slide.designStyle || '',
            speaker: sp.name,
            speakerColor: sp.color,
            footerText: slide.footerText ?? slide.footer ?? '',
            hideFooter: Boolean(slide.hideFooter),
            background: slide.background || null,
            topics: (patch.title !== undefined || patch.menuTitle !== undefined || patch.speaker !== undefined) ? spec.topics : undefined
          });
          setDirty(true);
          refreshOutlinePanel();
          syncNotesDock();
          if (commit) previewCtrl.refresh();
          else refreshPreviewAndStatus();
        },
        onRenameTopic: (ti, name, commit = true) => {
          if (!spec.topics[ti]) return;
          spec.topics[ti].name = name;
          canvasCtrl.updateSlideMeta?.({
            topicName: ti === curTopic ? name : undefined,
            topics: spec.topics
          });
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
        },
        onUpdateTopicProps: (ti, patch, commit = true) => {
          const topic = spec.topics[ti];
          if (!topic || !patch) return;
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === '' || (k === 'durationMin' && !(Number(v) > 0))) {
              delete topic[k];
            } else {
              topic[k] = k === 'durationMin' ? Number(v) : v;
            }
          }
          const sp = resolveSlideSpeaker(getTopic(curTopic), getSlide(curTopic, curSlide));
          canvasCtrl.updateSlideMeta?.({
            topicName: ti === curTopic ? topic.name : undefined,
            speaker: sp.name,
            speakerColor: sp.color,
            topics: spec.topics
          });
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
          else refreshPreviewAndStatus();
        },
        onOpenTemplates: () => openTemplateModal(),
        onOpenNotesDock: () => openAndExpandNotesDock(),
        onOpenPresenter: () => previewCtrl.openModal('presenter'),
        onRestoreFlowLayout: () => {
          const slide = getSlide();
          if (!slide) return;
          slideHasEditor = false;
          (slide.modules || []).forEach((m) => {
            if (m && typeof m === 'object') delete m._editor;
          });
          canvasCtrl.loadSlide(slide, resolveCanvasColors(spec.theme), getSlideMeta());
          const key = slideKey();
          historyBySlide.set(key, pushHistorySnapshot(historyBySlide.get(key) || createHistoryState(), canvasCtrl.exportSnapshots()));
          setDirty(true);
          refreshUndoRedoButtons();
          refreshOutlinePanel();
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
        onUpdateSlideStep: (modIdx, patch) => {
          const objs = canvasCtrl.getObjects();
          const target = objs[modIdx];
          if (!target) return;
          const nextCfg = deepClone(target.cfg || {});
          if (patch.step !== undefined) {
            const n = parseInt(patch.step, 10) || 0;
            if (n > 0) nextCfg.step = n;
            else {
              delete nextCfg.step;
              delete nextCfg.stepDimPast;
              delete nextCfg.anim;
            }
          }
          if (patch.anim !== undefined) {
            if (patch.anim) nextCfg.anim = patch.anim;
            else delete nextCfg.anim;
          }
          target.cfg = nextCfg;
          canvasCtrl.updateModuleVisual(target.id, null, { cfgChanged: true });
          syncCanvasToSlide(slideHasEditor);
          const key = slideKey();
          historyBySlide.set(key, pushHistorySnapshot(historyBySlide.get(key) || createHistoryState(), canvasCtrl.exportSnapshots()));
          setDirty(true);
          refreshUndoRedoButtons();
          refreshInspectorPanel();
          previewCtrl.refresh();
        },
        onReorderSlideStep: (modIdx, delta) => {
          const objs = canvasCtrl.getObjects();
          const stepped = objs
            .map((o, idx) => ({ o, idx, step: Number.isInteger(o.cfg?.step) && o.cfg.step > 0 ? o.cfg.step : 0 }))
            .filter((x) => x.step > 0)
            .sort((a, b) => (a.step - b.step) || (a.idx - b.idx));
          const pos = stepped.findIndex((x) => x.idx === modIdx);
          const swapPos = pos + delta;
          if (pos < 0 || swapPos < 0 || swapPos >= stepped.length) return;
          const [moved] = stepped.splice(pos, 1);
          stepped.splice(swapPos, 0, moved);
          stepped.forEach((entry, i) => {
            const nextCfg = deepClone(entry.o.cfg || {});
            nextCfg.step = i + 1;
            entry.o.cfg = nextCfg;
            canvasCtrl.updateModuleVisual(entry.o.id, null, { cfgChanged: true });
          });
          syncCanvasToSlide(slideHasEditor);
          const key = slideKey();
          historyBySlide.set(key, pushHistorySnapshot(historyBySlide.get(key) || createHistoryState(), canvasCtrl.exportSnapshots()));
          setDirty(true);
          refreshUndoRedoButtons();
          refreshInspectorPanel();
          previewCtrl.refresh();
        },
        onUpdateDeckMeta: (patch, commit) => {
          Object.assign(spec, patch);
          setDirty(true);
          if (commit) previewCtrl.refresh();
        },
        onOpenMediaPicker: (opts) => openMediaPickerModal(opts),
        onRefreshMediaLibrary: () => refreshMediaLibrary(),
        onUpdateMaster: (nextMaster, commit = true) => {
          if (commit) {
            runDeckUndoable('Master-Layout', () => {
              spec.master = nextMaster ? deepClone(nextMaster) : {};
              canvasCtrl.updateSlideMeta?.(getSlideMeta());
            });
          } else {
            spec.master = nextMaster ? deepClone(nextMaster) : {};
            canvasCtrl.updateSlideMeta?.(getSlideMeta());
          }
          setDirty(true);
          refreshOutlinePanel();
          if (commit) previewCtrl.refresh();
        },
        onToggleLockModule: (id) => toggleModuleLock(id),
        onApplyThemePreset: (th) => {
          if (th?.id) applyThemePresetById(th.id);
        },
        onUpdateThemeMeta: (patch, commit = true) => {
          const applyMeta = () => {
            if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
            for (const [k, v] of Object.entries(patch || {})) {
              if (v === undefined || v === '') delete spec.theme[k];
              else spec.theme[k] = v;
            }
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
            syncDeckThemeUi();
          };
          if (commit) {
            runDeckUndoable('Theme-Design', applyMeta);
            refreshOutlinePanel();
            refreshInspectorPanel();
            previewCtrl.refresh();
          } else {
            applyMeta();
          }
          setDirty(true);
        },
        onSaveCustomTheme: (name) => {
          try {
            const created = addCustomTheme({ name, theme: spec.theme });
            refreshInspectorPanel();
            showToast(`Eigenes Theme "${created.name}" gespeichert ★`);
          } catch (err) {
            showToast(err?.message || 'Theme konnte nicht gespeichert werden');
          }
        },
        onDeleteCustomTheme: (id) => {
          if (removeCustomTheme(id)) {
            refreshInspectorPanel();
            showToast('Eigenes Theme entfernt');
          }
        },
        onSaveBrandKit: (kit) => {
          saveBrandKit(kit);
          refreshInspectorPanel();
          showToast(`Brand-Kit "${kit.name}" gespeichert ★`);
        },
        onApplyBrandKit: (kit) => {
          if (!kit) return;
          runDeckUndoable(`Brand-Kit: ${kit.name}`, () => {
            spec.theme = deepClone(kit.theme || {});
            spec.master = deepClone(kit.master || {});
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.(getSlideMeta());
            syncDeckThemeUi();
          });
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
          showToast(`Brand-Kit "${kit.name}" angewendet ✓`);
        },
        onDeleteBrandKit: (id) => {
          removeBrandKit(id);
          refreshInspectorPanel();
          showToast('Brand-Kit entfernt');
        },
        onUpdateThemeColor: (key, val, commit) => {
          spec.theme[key] = val;
          canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
          canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
          syncDeckThemeUi();
          setDirty(true);
          if (commit) refreshOutlinePanel();
          previewCtrl.refresh();
        },
        onResetTheme: () => {
          spec.theme = {};
          canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
          canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
          syncDeckThemeUi();
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
          showToast('Standardfarben wiederhergestellt');
        },
        onAlignModule: (id, alignKind) => alignModuleWithHistory(id, alignKind),
        onDistributeModules: (axis) => distributeModulesWithHistory(axis),
        onReorderZ: (id, dir) => reorderModuleZWithHistory(id, dir),
        onBringToFront: (id) => {
          canvasCtrl.bringToFront(id);
          commitSlideHistory(slideHasEditor);
          refreshOutlinePanel();
          refreshInspectorPanel();
        },
        onSendToBack: (id) => {
          canvasCtrl.sendToBack(id);
          commitSlideHistory(slideHasEditor);
          refreshOutlinePanel();
          refreshInspectorPanel();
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
            scheduleActiveOutlineSync();
          } else {
            syncCanvasToSlide(true);
            refreshPreviewAndStatus();
          }
        },
        onUpdateModuleCfg: (id, nextCfg, commit, rebuildInspector) => {
          const obj = canvasCtrl.getObjects().find((o) => o.id === id);
          if (!obj) return;
          const prevCfg = obj.cfg;
          let nextBounds = null;
          if (obj.kind === 'kpiCards' && obj.fabricObj) {
            const dims = calcScaledDimensions(obj.fabricObj);
            nextBounds = computeNextKpiBounds(
              { x: obj.fabricObj.left ?? 0, y: obj.fabricObj.top ?? 0, w: dims.w, h: dims.h },
              prevCfg,
              nextCfg,
              STAGE_WIDTH,
              STAGE_HEIGHT
            );
          }
          obj.cfg = nextCfg;
          canvasCtrl.updateModuleVisual(id, nextBounds, { cfgChanged: true });
          if (obj.kind === 'table' || obj.kind === 'paramControls') refreshLinkedCharts();
          if (nextBounds) slideHasEditor = true;
          if (commit) {
            commitSlideHistory(slideHasEditor);
            scheduleActiveOutlineSync();
          } else {
            syncCanvasToSlide(slideHasEditor);
            refreshPreviewAndStatus();
          }
          if (rebuildInspector) refreshInspectorPanel();
        },
        onOpenChartEditor: (id, initialTab) => {
          canvasCtrl.openChartEditor?.(id, initialTab);
        },
        onMergeCharts: (aId, bId) => mergeChartsOnSlide(aId, bId),
        onAddParamControlsModule: (paramDefs, anchorChartId) => {
          const objs = canvasCtrl.getObjects?.() || [];
          const anchorObj = objs.find((o) => o.id === anchorChartId);
          const nextCfg = {
            title: 'Parameter',
            params: Array.isArray(paramDefs) && paramDefs.length
              ? deepClone(paramDefs)
              : getDefaultConfig('paramControls').params
          };
          const defSize = getRecommendedModuleSize('paramControls', nextCfg);
          let bx = 60;
          let by = STAGE_HEIGHT - defSize.h - 20;
          if (anchorObj && anchorObj.fabricObj) {
            const dims = calcScaledDimensions(anchorObj.fabricObj);
            bx = Math.max(20, Math.min(STAGE_WIDTH - defSize.w - 20, Math.round(anchorObj.fabricObj.left)));
            const belowY = Math.round(anchorObj.fabricObj.top + dims.h + 12);
            by = belowY + defSize.h <= STAGE_HEIGHT - 10
              ? belowY
              : Math.max(46, Math.round(anchorObj.fabricObj.top - defSize.h - 12));
          }
          canvasCtrl.addModuleObject('paramControls', nextCfg, { x: bx, y: by, w: defSize.w, h: defSize.h });
          refreshLinkedCharts();
          commitSlideHistory(true);
          inspectorTab = 'module';
          refreshOutlinePanel();
          refreshInspectorPanel();
          showToast('Parameter-Regler auf Folie hinzugefügt');
        },
        onDetachChartLegend: (chartCanvasId) => {
          const objs = canvasCtrl.getObjects?.() || [];
          const chartItem = objs.find((o) => o.id === chartCanvasId) || objs.find((o) => o.kind === 'chart');
          if (!chartItem) return;
          if (!chartItem.cfg || typeof chartItem.cfg !== 'object') chartItem.cfg = {};
          const cc = (chartItem.cfg.cfg && typeof chartItem.cfg.cfg === 'object') ? chartItem.cfg.cfg : chartItem.cfg;
          let refId = chartItem.cfg.refId || cc.refId;
          if (!refId) {
            refId = `chart-${Date.now().toString(36).slice(-4)}`;
            chartItem.cfg.refId = refId;
          }
          const existingLeg = objs.find((o) => o.kind === 'stackLegend' && o.cfg?.chartRefId === refId);
          if (existingLeg) {
            chartItem.cfg.legendPos = 'none';
            canvasCtrl.updateModuleVisual(chartItem.id, null, { cfgChanged: true });
            canvasCtrl.selectModuleById?.(existingLeg.id);
            refreshInspectorPanel();
            showToast('Verknüpfte Legende ausgewählt');
            return;
          }
          const segs = Array.isArray(cc.series) && cc.series.length
            ? cc.series.map((s, idx) => ({ n: s?.name || `Serie ${idx + 1}`, c: s?.color || '#38bdf8' }))
            : (Array.isArray(chartItem.cfg.legend)
              ? chartItem.cfg.legend.map((l) => Array.isArray(l) ? { n: l[0] || '', c: l[1] || '#38bdf8' } : { n: l?.n || l?.label || '', c: l?.c || l?.color || '#38bdf8' })
              : (Array.isArray(cc.data || cc.segments) ? (cc.data || cc.segments).map((d, idx) => ({ n: d?.label || d?.name || `Teil ${idx + 1}`, c: d?.color || '#38bdf8' })) : []));
          chartItem.cfg.legendPos = 'none';
          canvasCtrl.updateModuleVisual(chartItem.id, null, { cfgChanged: true });
          const dims = chartItem.fabricObj ? calcScaledDimensions(chartItem.fabricObj) : { w: 480, h: 280 };
          const cLeft = chartItem.fabricObj ? Math.round(chartItem.fabricObj.left ?? 40) : 40;
          const cTop = chartItem.fabricObj ? Math.round(chartItem.fabricObj.top ?? 120) : 120;
          const legW = Math.min(Math.max(220, Math.round(dims.w)), 480);
          const legH = 42;
          const legX = Math.max(16, Math.min(STAGE_WIDTH - legW - 16, cLeft));
          const legY = Math.max(54, Math.min(STAGE_HEIGHT - legH - 12, Math.round(cTop + dims.h + 8)));
          const newLeg = canvasCtrl.addModuleObject('stackLegend', { chartRefId: refId, layout: 'horizontal', segs }, { x: legX, y: legY, w: legW, h: legH });
          refreshOutlinePanel();
          refreshLinkedCharts();
          commitSlideHistory(true);
          if (newLeg?.id) canvasCtrl.selectModuleById(newLeg.id);
          refreshInspectorPanel();
          showToast('Legende gelöst - frei auf der Folie platzierbar');
        },
        onEnsureTableRefId: (tableCanvasId, tblIdx = 0) => {
          const objs = canvasCtrl.getObjects?.() || [];
          const tblObj = (tableCanvasId && objs.find((o) => o.id === tableCanvasId))
            || objs.filter((o) => o.kind === 'table')[tblIdx];
          if (!tblObj) return `tbl-${tblIdx + 1}`;
          if (!tblObj.cfg) tblObj.cfg = {};
          if (!tblObj.cfg.refId) {
            tblObj.cfg.refId = `tbl-${tblIdx + 1}-${Date.now().toString(36).slice(-4)}`;
            syncCanvasToSlide(slideHasEditor);
          }
          return tblObj.cfg.refId;
        }
      }
    );
  }

  function deleteModuleById(id) {
    if (!id) return;
    const selIds = canvasCtrl.getSelectedIds?.() || [];
    const idsToDelete = selIds.length > 1 && selIds.includes(id) ? selIds.slice() : [id];
    const objs = canvasCtrl.getObjects();
    let blockedLocked = 0;
    let removedAny = false;
    idsToDelete.forEach((tid) => {
      const target = objs.find((o) => o.id === tid);
      if (target && target.locked) {
        blockedLocked += 1;
        return;
      }
      if (canvasCtrl.removeModuleObject(tid)) removedAny = true;
    });
    if (blockedLocked > 0 && !removedAny) {
      showToast('Gesperrtes Modul kann nicht gelöscht werden');
      return;
    }
    if (removedAny) {
      commitSlideHistory(slideHasEditor);
      refreshOutlinePanel();
      refreshInspectorPanel();
    }
  }

  function duplicateModuleById(id) {
    const selIds = canvasCtrl.getSelectedIds?.() || [];
    const idsToDup = selIds.length > 1 && selIds.includes(id) ? selIds.slice() : [id];
    const objs = canvasCtrl.getObjects();
    const srcItems = idsToDup.map((tid) => objs.find((o) => o.id === tid)).filter(Boolean);
    const sharedGroup = srcItems.length > 1 && srcItems[0].groupId && srcItems.every((o) => o.groupId === srcItems[0].groupId);
    const dupGroupId = sharedGroup
      ? ('grp-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6))
      : null;
    const newIds = [];
    srcItems.forEach((target) => {
      const cloned = cloneModuleForClipboard(target);
      const pasted = createPastedModule(cloned, 20);
      if (!pasted) return;
      if (dupGroupId) pasted._editor.groupId = dupGroupId;
      const added = canvasCtrl.addModuleObject(pasted.kind, pasted.cfg, pasted._editor);
      if (added) newIds.push(added.id);
    });
    if (newIds.length > 1) canvasCtrl.selectModules?.(newIds);
    if (newIds.length > 0) {
      commitSlideHistory(true);
      refreshOutlinePanel();
      refreshInspectorPanel();
    }
  }

  function applyDeckUndoSnapshot(snap) {
    if (!snap || !snap.spec) return;
    const nextSpec = deepClone(snap.spec);
    Object.keys(spec).forEach((k) => delete spec[k]);
    Object.assign(spec, nextSpec);
    historyBySlide.clear();
    canvasCtrl?.updateThemeColors?.(resolveCanvasColors(spec.theme));
    syncDeckThemeUi();
    const maxTi = Math.max(0, (spec.topics?.length || 1) - 1);
    const nextTi = Math.max(0, Math.min(maxTi, snap.curTopic ?? 0));
    const maxSi = Math.max(0, (spec.topics?.[nextTi]?.slides?.length || 1) - 1);
    const nextSi = Math.max(0, Math.min(maxSi, snap.curSlide ?? 0));
    selectSlide(nextTi, nextSi);
    setDirty(true);
    refreshUndoRedoButtons();
  }

  function performUndo() {
    const topAction = deckUndo.peekUndo();
    if (topAction && topAction.kind === 'deck') {
      const popped = deckUndo.popUndo();
      if (popped && popped.before) {
        applyDeckUndoSnapshot(popped.before);
        showToast(`Rückgängig: ${popped.label}`);
        return;
      }
    }
    if (topAction && topAction.kind === 'slide') {
      const targetKey = topAction.key || slideKey();
      const targetHist = historyBySlide.get(targetKey);
      if (targetHist && canUndo(targetHist)) {
        deckUndo.popUndo();
        if (targetKey !== slideKey()) {
          const [tiStr, siStr] = targetKey.split(':');
          selectSlide(Number(tiStr) || 0, Number(siStr) || 0);
        }
        const { state, snapshot } = undoSnapshot(targetHist);
        historyBySlide.set(targetKey, state);
        const curSelId = canvasCtrl.getSelectedId();
        canvasCtrl.restoreSnapshots(snapshot, curSelId);
        syncCanvasToSlide(slideHasEditor);
        setDirty(true);
        refreshUndoRedoButtons();
        refreshOutlinePanel();
        refreshInspectorPanel();
        refreshPreviewAndStatus();
        return;
      }
    }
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
    const topAction = deckUndo.peekRedo();
    if (topAction && topAction.kind === 'deck') {
      const popped = deckUndo.popRedo();
      if (popped && popped.after) {
        applyDeckUndoSnapshot(popped.after);
        showToast(`Wiederhergestellt: ${popped.label}`);
        return;
      }
    }
    if (topAction && topAction.kind === 'slide') {
      const targetKey = topAction.key || slideKey();
      const targetHist = historyBySlide.get(targetKey);
      if (targetHist && canRedo(targetHist)) {
        deckUndo.popRedo();
        if (targetKey !== slideKey()) {
          const [tiStr, siStr] = targetKey.split(':');
          selectSlide(Number(tiStr) || 0, Number(siStr) || 0);
        }
        const { state, snapshot } = redoSnapshot(targetHist);
        historyBySlide.set(targetKey, state);
        const curSelId = canvasCtrl.getSelectedId();
        canvasCtrl.restoreSnapshots(snapshot, curSelId);
        syncCanvasToSlide(slideHasEditor);
        setDirty(true);
        refreshUndoRedoButtons();
        refreshOutlinePanel();
        refreshInspectorPanel();
        refreshPreviewAndStatus();
        return;
      }
    }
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

  function flushAutoSaveKeepalive() {
    if (!dirty || !autoSaveEnabled) return;
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') return;
    try {
      syncCanvasToSlide(slideHasEditor);
      const payload = JSON.stringify(spec, null, 2);
      fetch('/__save', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true
      }).catch(() => {});
    } catch (_) {}
  }

  window.addEventListener('pagehide', flushAutoSaveKeepalive);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushAutoSaveKeepalive();
  });

  function saveDeck(opts = {}) {
    const isAuto = !!(opts && opts.isAuto);
    if (!isAuto) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
    }
    if (saveInFlight && isAuto) {
      if (autoSaveEnabled) {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = setTimeout(() => saveDeck({ isAuto: true }), 600);
      }
      return saveQueue;
    }
    saveQueue = saveQueue.then(() => runSaveDeck(opts), () => runSaveDeck(opts));
    return saveQueue;
  }

  let lastDiskHash = '';
  let conflictPromptOpen = false;
  async function syncDiskHash() {
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') return;
    try {
      const r = await fetch('/__spec-status');
      if (!r.ok) return;
      const j = await r.json().catch(() => null);
      if (j && typeof j.hash === 'string') lastDiskHash = j.hash;
    } catch (_) {}
  }
  syncDiskHash();

  async function runSaveDeck(opts = {}) {
    const isAuto = !!(opts && opts.isAuto);
    const forceSave = !!(opts && opts.force);
    saveInFlight = true;
    const seqAtStart = editSeq;
    const loadSeqAtStart = deckLoadSeq;
    try {
      syncCanvasToSlide(slideHasEditor);
      if (loadSeqAtStart !== deckLoadSeq) return;
      const payload = JSON.stringify(spec, null, 2);
      const isFile = window.location?.protocol === 'file:';

      if (!isFile && typeof fetch === 'function') {
        try {
          const now = Date.now();
          const canAutoCommit = Boolean(
            deckMeta?.isOwnRepo &&
            autoGitSnapshot &&
            (!isAuto || (now - lastAutoGitCommitAt >= 30000))
          );
          const qp = [];
          if (canAutoCommit) {
            qp.push(`autoCommit=1&reason=${isAuto ? 'auto' : 'manual'}`);
            if (autoPushEnabled) qp.push('autoPush=1');
          }
          if (forceSave) qp.push('force=1');
          else if (lastDiskHash) qp.push(`baseHash=${encodeURIComponent(lastDiskHash)}`);
          const saveEndpoint = qp.length ? `/__save?${qp.join('&')}` : '/__save';
          const res = await fetch(saveEndpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: payload
          });
          if (res.status === 409) {
            const cJson = await res.json().catch(() => ({}));
            if (cJson.diskSpec && !conflictPromptOpen) {
              conflictPromptOpen = true;
              const doMerge = window.confirm(
                'Achtung: deck-spec.json wurde auf der Festplatte geaendert (z. B. durch git pull).\n\n'
                + 'OK = Folien intelligent zusammenfuehren (Merge)\n'
                + 'Abbrechen = Menue zum Neu-Laden oder Ueberschreiben'
              );
              if (doMerge) {
                const resMerge = mergeDeckSpecs({ ours: spec, theirs: cJson.diskSpec, conflictStrategy: 'keep-both' });
                lastDiskHash = cJson.diskHash || lastDiskHash;
                applyLoadedSpec(resMerge.spec, { resetPosition: false });
                setDirty(true);
                conflictPromptOpen = false;
                showToast(`Merge: +${resMerge.addedFromTheirs} neu, ${resMerge.updatedFromTheirs} aktualisiert`);
                await runSaveDeck({ isAuto: false, force: true });
                return;
              }
              const doReload = window.confirm(
                'OK = Stand von Festplatte neu laden (eigene ungespeicherte Aenderungen verwerfen)\n'
                + 'Abbrechen = Meinen Stand behalten & Festplatte ueberschreiben'
              );
              conflictPromptOpen = false;
              if (doReload) {
                lastDiskHash = cJson.diskHash || lastDiskHash;
                applyLoadedSpec(cJson.diskSpec, { resetPosition: false });
                setDirty(false);
                showToast('Stand von Festplatte geladen ✓');
                return;
              }
              await runSaveDeck({ isAuto: false, force: true });
              return;
            }
          }
          if (res.ok) {
            let ok = true;
            let committed = false;
            try {
              const json = await res.json();
              if (json && json.ok === false) ok = false;
              if (json && json.committed) committed = true;
              if (json && typeof json.diskHash === 'string') lastDiskHash = json.diskHash;
              if (json && json.git) {
                updateDeckBadge({ ...(deckMeta || {}), isRepo: !!json.git.isRepo, isOwnRepo: !!json.git.isOwnRepo });
              }
            } catch (_) {}
            if (ok) {
              if (loadSeqAtStart !== deckLoadSeq) return;
              if (committed) lastAutoGitCommitAt = Date.now();
              if (editSeq === seqAtStart) setDirty(false);
              showToast(
                committed
                  ? (isAuto ? 'Auto-Save + Git ✓' : 'Gespeichert + Git-Snapshot ✓')
                  : (isAuto ? 'Auto-Save ✓' : 'Gespeichert ✓')
              );
              return;
            }
          } else if (res.status !== 404 && res.status !== 405 && res.status !== 501) {
            const errText = await res.text().catch(() => '');
            showToast(
              isAuto
                ? `Auto-Save fehlgeschlagen (${res.status}): ${errText || 'Serverfehler'}`
                : `Fehler beim Speichern (${res.status}): ${errText || 'Serverfehler'}`,
              3500
            );
            return;
          }
        } catch (_) {
          if (isAuto) {
            showToast('Auto-Save fehlgeschlagen (Netzwerkfehler)', 3000);
            return;
          }
          // Fall through to JSON download fallback when dev server endpoint is unreachable
        }
      }

      if (isAuto) return;
      const fileName = (specUrl || 'deck-spec.json').split('/').pop() || 'deck-spec.json';
      triggerBlobDownload(new Blob([payload], { type: 'application/json' }), fileName);
      if (editSeq === seqAtStart) setDirty(false);
      showToast('Server nicht verfügbar: deck-spec.json heruntergeladen');
    } finally {
      saveInFlight = false;
    }
  }

  function exportCurrentSlidePng() {
    const dataUrl = canvasCtrl.exportPngDataUrl(2);
    if (!dataUrl) return false;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `slide-${getGlobalSlideIndex(spec, curTopic, curSlide) + 1}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('PNG exportiert ✓');
    return true;
  }

  function buildFilteredSpecForSelection(selectedKeys, opts = {}) {
    const includeHidden = !!opts.includeHidden;
    syncCanvasToSlide(slideHasEditor);
    const cloned = deepClone(spec);
    const nextTopics = [];
    const slideIndices = [];
    let gIdx = 0;
    (cloned.topics || []).forEach((t, ti) => {
      const kept = [];
      (t?.slides || []).forEach((s, si) => {
        if (selectedKeys.has(`${ti}:${si}`) && (includeHidden || !s?.hidden)) {
          kept.push(s);
          slideIndices.push(gIdx);
        }
        gIdx += 1;
      });
      if (kept.length) nextTopics.push({ ...t, slides: kept });
    });
    cloned.topics = nextTopics;
    return { filteredSpec: cloned, slideIndices };
  }

  async function exportFormat(fmt, opts = {}) {
    if (fmt === 'select') {
      openSelectiveExportModal();
      return;
    }

    const hasSelection = Array.isArray(opts.slideIndices) && opts.slideIndices.length > 0 && opts.filteredSpec;

    if (fmt === 'png' && !hasSelection) {
      exportCurrentSlidePng();
      return;
    }

    if (fmt === 'json' || fmt === 'json-portable') {
      syncCanvasToSlide(slideHasEditor);
      const wantInlineAssets = fmt === 'json-portable' || Boolean(opts.inlineAssets);
      const exportObj = hasSelection ? opts.filteredSpec : spec;
      const baseFile = (specUrl || 'deck-spec.json').split('/').pop() || 'deck-spec.json';
      const stem = baseFile.replace(/\.json$/i, '');
      const fallbackName = stem + (hasSelection ? '-auswahl' : '') + (wantInlineAssets ? '-portabel' : '') + '.json';

      if (wantInlineAssets && window.location?.protocol !== 'file:' && typeof fetch === 'function') {
        try {
          showToast('Bette Bilder in portables JSON ein...');
          const res = await fetch('/__export', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              format: 'json',
              inlineAssets: true,
              slides: hasSelection ? opts.slideIndices : undefined,
              spec: exportObj
            })
          });
          if (!res.ok) {
            const msg = await res.text().catch(() => res.statusText);
            showToast(`Portabler JSON-Export fehlgeschlagen: ${msg || res.status}`, 3500);
            return;
          }
          const blob = await res.blob();
          const disp = res.headers.get('content-disposition') || '';
          const match = /filename="?([^";]+)"?/i.exec(disp);
          triggerBlobDownload(blob, match ? match[1] : fallbackName);
          showToast(hasSelection
            ? `Portables JSON (${opts.slideIndices.length} Folien, inkl. Bilder) exportiert ✓`
            : 'Portables JSON (inkl. Bilder) exportiert ✓');
          return;
        } catch (err) {
          showToast(`Portabler JSON-Export fehlgeschlagen: ${err.message}`, 3500);
          return;
        }
      }

      triggerBlobDownload(new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' }), fallbackName);
      showToast(hasSelection ? `JSON-Auswahl (${opts.slideIndices.length} Folien) exportiert ✓` : 'JSON exportiert ✓');
      return;
    }

    if (fmt === 'png' && hasSelection && window.location?.protocol === 'file:') {
      if (opts.slideIndices.length === 1 && opts.slideIndices[0] === getGlobalSlideIndex(spec, curTopic, curSlide)) {
        exportCurrentSlidePng();
        return;
      }
      showToast('PNG-Stapel-Export benötigt den lokalen ShowKit Dev-Server', 3500);
      return;
    }

    try {
      const isHandoutNotes = fmt === 'pdf-notes';
      const isHandoutGrid4 = fmt === 'pdf-grid4';
      const serverFmt = (isHandoutNotes || isHandoutGrid4) ? 'pdf' : fmt;
      const layout = isHandoutNotes ? 'handout-notes' : (isHandoutGrid4 ? 'handout-grid4' : 'slides');
      const labelBase = isHandoutNotes
        ? 'PDF-Handout (Notizen)'
        : (isHandoutGrid4 ? 'PDF-Handout (4er-Übersicht)' : fmt.toUpperCase());
      const label = hasSelection ? `${labelBase} (${opts.slideIndices.length} Folien)` : labelBase;
      showToast(`Exportiere ${label}...`);

      let res;
      if (hasSelection) {
        res = await fetch('/__export', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            format: serverFmt,
            layout,
            slides: opts.slideIndices,
            spec: opts.filteredSpec,
            inlineVideos: opts.inlineVideos !== false
          })
        });
      } else {
        if (dirty) await saveDeck({ isAuto: false });
        const query = isHandoutNotes
          ? 'format=pdf&layout=handout-notes'
          : (isHandoutGrid4 ? 'format=pdf&layout=handout-grid4' : `format=${encodeURIComponent(fmt)}`);
        res = await fetch(`/__export?${query}`);
      }
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText);
        showToast(`${label}-Export fehlgeschlagen: ${msg || res.status}`, 3500);
        return;
      }
      const blob = await res.blob();
      const disp = res.headers.get('content-disposition') || '';
      const match = /filename="?([^";]+)"?/i.exec(disp);
      const fallbackExt = (isHandoutNotes || isHandoutGrid4)
        ? 'pdf'
        : (fmt === 'png' && hasSelection && opts.slideIndices.length > 1 ? 'zip' : fmt);
      const filename = match ? match[1] : `presentation${hasSelection ? '-auswahl' : ''}.${fallbackExt}`;
      triggerBlobDownload(blob, filename);
      showToast(`${label} exportiert ✓`);
    } catch (err) {
      showToast(`${fmt.toUpperCase()}-Export nicht verfügbar: ${err.message}`, 3500);
    }
  }

  function openContextMenu(cx, cy, id) {
    ctxMenu.innerHTML = '';
    if (id) {
      const targetItem = canvasCtrl.getObjects().find((o) => o.id === id);
      const selObjs = canvasCtrl.getSelectedObjects?.() || [];
      const hasGrp = selObjs.some((o) => Boolean(o.groupId));
      const slideCharts = canvasCtrl.getObjects().filter((o) => o.kind === 'chart');
      const canMergeCharts = targetItem?.kind === 'chart' && slideCharts.length >= 2;
      const actions = [
        { label: targetItem?.locked ? '\uD83D\uDD13 Entsperren' : '\uD83D\uDD12 Sperren', fn: () => toggleModuleLock(id) },
        { label: 'Duplizieren', fn: () => duplicateModuleById(id) },
        ...(canMergeCharts ? [{ label: '⊕ Mit anderem Chart kombinieren', fn: () => mergeChartsOnSlide(id) }] : []),
        ...(selObjs.length >= 2 && !hasGrp ? [{ label: 'Gruppieren (Strg+G)', fn: () => toggleGroupSelection('group') }] : []),
        ...(hasGrp ? [{ label: 'Gruppe aufheben (Strg+Shift+G)', fn: () => toggleGroupSelection('ungroup') }] : []),
        { label: '★ Als Snippet speichern', fn: () => promptSaveSelectionAsSnippet() },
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
    themeMenu.classList.remove('open');
    ctxMenu.classList.remove('open');
    closeUiThemePopover();
  }

  function applyThemePresetById(themeId) {
    const entry = findDeckThemeById(themeId);
    if (!entry) return false;
    runDeckUndoable(`Theme: ${entry.name}`, () => {
      spec.theme = deepClone(entry.theme);
      canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
      canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
      syncDeckThemeUi();
    });
    setDirty(true);
    refreshOutlinePanel();
    refreshInspectorPanel();
    previewCtrl.refresh();
    showToast(`Theme "${entry.name}" übernommen ✓`);
    return true;
  }

  function renderThemeMenuPopup() {
    const curBg = (spec.theme?.bg || THEME_DEFAULTS.bg).toLowerCase();
    const curBlue = (spec.theme?.blue || spec.theme?.accent || THEME_DEFAULTS.blue).toLowerCase();
    const curPat = spec.theme?.pattern || 'none';
    themeMenu.innerHTML = '';
    getAllDeckThemes().forEach((th) => {
      const isAct = th.theme.bg.toLowerCase() === curBg
        && th.theme.blue.toLowerCase() === curBlue
        && (th.theme.pattern || 'none') === curPat;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-theme-item' + (isAct ? ' active' : '');
      btn.dataset.themeId = th.id;
      btn.title = th.description;
      const dot = document.createElement('span');
      dot.className = 'ed-theme-dot';
      dot.style.background = `linear-gradient(135deg, ${th.theme.bg} 48%, ${th.theme.blue} 52%)`;
      const lbl = document.createElement('span');
      lbl.textContent = (th.isCustom ? '\u2605 ' : '') + th.name + (isAct ? ' ✓' : '');
      btn.append(dot, lbl);
      btn.addEventListener('click', () => {
        closePopups();
        applyThemePresetById(th.id);
      });
      themeMenu.appendChild(btn);
    });
    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.className = 'ed-theme-item';
    customBtn.style.borderTop = '1px solid var(--ui-border, #1e293b)';
    customBtn.style.marginTop = '3px';
    customBtn.textContent = '★ Struktur, Farben & eigenes Theme...';
    customBtn.addEventListener('click', () => {
      closePopups();
      inspectorTab = 'deck';
      refreshInspectorPanel();
      root.querySelector('#inp-custom-theme-name')?.focus();
    });
    themeMenu.appendChild(customBtn);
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

  function refreshLayersPanel() {
    if (!layersPanelEl || !canvasCtrl) return;
    const objects = canvasCtrl.getObjects ? canvasCtrl.getObjects() : [];
    const activeId = canvasCtrl.getSelectedModule?.()?.id || null;
    renderLayersPanel(layersPanelEl, objects, activeId, {
      onSelectLayer: (id) => {
        canvasCtrl.selectModuleById?.(id);
        refreshLayersPanel();
      },
      onReorderLayer: (id, targetIdx) => {
        if (canvasCtrl.reorderModuleToIndex?.(id, targetIdx)) {
          commitSlideHistory(slideHasEditor);
          refreshOutlinePanel();
          refreshInspectorPanel();
          refreshLayersPanel();
        }
      },
      onRenameLayer: (id, nextLabel) => {
        const obj = (canvasCtrl.getObjects?.() || []).find((o) => o.id === id);
        if (!obj) return;
        const nextCfg = { ...deepClone(obj.cfg), label: nextLabel || undefined };
        if (!nextLabel) delete nextCfg.label;
        obj.cfg = nextCfg;
        canvasCtrl.updateModuleVisual?.(id, null, { cfgChanged: true });
        commitSlideHistory(slideHasEditor);
        refreshOutlinePanel();
        refreshInspectorPanel();
        refreshLayersPanel();
      },
      onToggleHidden: (id, nextHidden) => {
        const obj = (canvasCtrl.getObjects?.() || []).find((o) => o.id === id);
        if (!obj) return;
        const nextCfg = { ...deepClone(obj.cfg), hidden: Boolean(nextHidden) };
        if (!nextHidden) delete nextCfg.hidden;
        obj.cfg = nextCfg;
        canvasCtrl.updateModuleVisual?.(id, null, { cfgChanged: true });
        commitSlideHistory(slideHasEditor);
        refreshOutlinePanel();
        refreshInspectorPanel();
        refreshLayersPanel();
      },
      onToggleLock: (id) => {
        toggleModuleLock(id);
        refreshLayersPanel();
      }
    });
  }

  function switchLeftTab(nextTab) {
    leftTab = ['outline', 'modules', 'layers', 'media', 'favorites'].includes(nextTab) ? nextTab : 'outline';
    root.querySelectorAll('.ed-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === leftTab));
    outlineEl.style.display = leftTab === 'outline' ? '' : 'none';
    paletteEl.style.display = leftTab === 'modules' ? '' : 'none';
    if (layersPanelEl) layersPanelEl.style.display = leftTab === 'layers' ? 'block' : 'none';
    if (mediaPanelEl) mediaPanelEl.style.display = leftTab === 'media' ? 'flex' : 'none';
    if (favoritesPanelEl) favoritesPanelEl.style.display = leftTab === 'favorites' ? 'flex' : 'none';
    if (leftTab === 'layers') refreshLayersPanel();
    if (leftTab === 'media') refreshMediaLibrary();
    if (leftTab === 'favorites') renderFavoritesPanel();
  }

  // Wire left tabs
  root.querySelectorAll('.ed-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => switchLeftTab(tabBtn.dataset.tab));
  });

  // Wire toolbar buttons
  root.querySelector('#btn-add-slide').addEventListener('click', () => {
    runDeckUndoable('Folie hinzufügen', () => {
      const t = getTopic();
      t.slides.splice(curSlide + 1, 0, {
        title: 'Neue Folie',
        modules: [{ type: 'heading', text: 'Neue Folie', level: 2 }]
      });
      historyBySlide.clear();
      setDirty(true);
      selectSlide(curTopic, curSlide + 1);
    });
  });

  root.querySelector('#btn-dup-slide').addEventListener('click', () => {
    runDeckUndoable('Folie duplizieren', () => {
      const t = getTopic();
      const copy = deepClone(getSlide());
      copy.title = `${copy.title || 'Folie'} (Kopie)`;
      t.slides.splice(curSlide + 1, 0, copy);
      historyBySlide.clear();
      setDirty(true);
      selectSlide(curTopic, curSlide + 1);
    });
  });

  root.querySelector('#btn-del-slide').addEventListener('click', () => {
    const t = getTopic();
    if (t.slides.length <= 1 && spec.topics.length <= 1) {
      showToast('Die letzte verbleibende Folie kann nicht gelöscht werden.');
      return;
    }
    runDeckUndoable('Folie löschen', () => {
      const topicRef = getTopic();
      if (topicRef.slides.length <= 1) {
        spec.topics.splice(curTopic, 1);
        historyBySlide.clear();
        setDirty(true);
        selectSlide(Math.min(curTopic, spec.topics.length - 1), 0);
        return;
      }
      topicRef.slides.splice(curSlide, 1);
      historyBySlide.clear();
      setDirty(true);
      selectSlide(curTopic, Math.min(curSlide, topicRef.slides.length - 1));
    });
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
  function syncSplitUi(open) {
    btnSplit.classList.toggle('active', open);
    if (resizerSplitEl) resizerSplitEl.style.display = open ? 'block' : 'none';
  }

  function setupPanelResizer({ resizerEl, getTargetEl, dir, minW, maxW, defaultW }) {
    if (!resizerEl) return;
    resizerEl.addEventListener('mousedown', (downEv) => {
      if (downEv.button !== 0) return;
      const targetEl = getTargetEl();
      if (!targetEl) return;
      downEv.preventDefault();
      const startX = downEv.clientX;
      const startW = targetEl.getBoundingClientRect().width;
      const wsW = workspaceEl ? workspaceEl.getBoundingClientRect().width : (window.innerWidth || 1280);
      resizerEl.classList.add('dragging');

      const getOtherPanelsWidth = () => {
        const splitEl = root.querySelector('#split-preview-panel');
        let sum = 0;
        if (leftPanelEl && leftPanelEl !== targetEl) sum += leftPanelEl.getBoundingClientRect().width;
        if (inspectorEl && inspectorEl !== targetEl) sum += inspectorEl.getBoundingClientRect().width;
        if (splitEl && splitEl !== targetEl && splitEl.style.display !== 'none') {
          sum += splitEl.getBoundingClientRect().width;
        }
        return sum;
      };

      let moved = false;
      const onMove = (moveEv) => {
        if (!moved && Math.abs(moveEv.clientX - startX) < 2) return;
        if (!moved) {
          moved = true;
          if (workspaceEl) workspaceEl.classList.add('ed-resizing');
        }
        const dx = (moveEv.clientX - startX) * dir;
        const maxByWs = Math.max(minW, wsW - getOtherPanelsWidth() - 220);
        const clamped = Math.round(Math.max(minW, Math.min(maxW, maxByWs, startW + dx)));
        targetEl.style.width = clamped + 'px';
        canvasCtrl.fitToView();
      };

      const onUp = () => {
        resizerEl.classList.remove('dragging');
        if (workspaceEl) workspaceEl.classList.remove('ed-resizing');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) canvasCtrl.fitToView();
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    resizerEl.addEventListener('dblclick', () => {
      const targetEl = getTargetEl();
      if (!targetEl) return;
      targetEl.style.width = defaultW + 'px';
      canvasCtrl.fitToView();
    });
  }

  setupPanelResizer({
    resizerEl: resizerLeftEl,
    getTargetEl: () => leftPanelEl,
    dir: 1,
    minW: 180,
    maxW: 480,
    defaultW: 264
  });
  setupPanelResizer({
    resizerEl: resizerSplitEl,
    getTargetEl: () => root.querySelector('#split-preview-panel'),
    dir: -1,
    minW: 220,
    maxW: 900,
    defaultW: 420
  });
  setupPanelResizer({
    resizerEl: resizerRightEl,
    getTargetEl: () => inspectorEl,
    dir: -1,
    minW: 240,
    maxW: 620,
    defaultW: 332
  });

  // PowerPoint-Style Speaker Notes Dock (Markdown Editor + Live Preview + Vertical Resizer)
  function syncNotesDock() {
    const slide = getSlide();
    const raw = slide?.notes ? String(slide.notes) : '';
    if (dockNotesInputEl && dockNotesInputEl.value !== raw) {
      dockNotesInputEl.value = raw;
    }
    if (dockNotesPreviewEl) {
      const trimmed = raw.trim();
      if (trimmed) {
        dockNotesPreviewEl.classList.remove('empty');
        dockNotesPreviewEl.innerHTML = renderNotesMarkdown(trimmed);
      } else {
        dockNotesPreviewEl.classList.add('empty');
        dockNotesPreviewEl.textContent = 'Live-Vorschau (Markdown wird hier sowie in der Präsentation & Referentenansicht formatiert gerendert)';
      }
    }
    if (notesMetaEl) {
      const words = raw.trim() ? raw.trim().split(/\s+/).length : 0;
      notesMetaEl.textContent = words > 0 ? `${words} ${words === 1 ? 'Wort' : 'Wörter'} · Markdown` : 'Markdown aktiv';
    }
  }

  function applyDockNotesChange(commit = false) {
    const slide = getSlide();
    if (!slide || !dockNotesInputEl) return;
    const val = dockNotesInputEl.value;
    if (val) slide.notes = val;
    else delete slide.notes;
    syncNotesDock();
    const inspTa = inspectorEl?.querySelector('#ed-slide-notes');
    if (inspTa && inspTa.value !== val) inspTa.value = val;
    const inspPrev = inspectorEl?.querySelector('#ed-insp-notes-preview');
    if (inspPrev) {
      if (val.trim()) {
        inspPrev.classList.remove('empty');
        inspPrev.innerHTML = renderNotesMarkdown(val.trim());
      } else {
        inspPrev.classList.add('empty');
        inspPrev.textContent = 'Noch keine Sprechernotizen eingetragen.';
      }
    }
    setDirty(true);
    refreshOutlinePanel();
    if (commit) previewCtrl.refresh();
    else refreshPreviewAndStatus();
  }

  function toggleNotesDockCollapse(forceOpen = null) {
    if (!notesDockEl) return;
    const willBeOpen = forceOpen !== null ? !!forceOpen : notesDockEl.classList.contains('collapsed');
    notesDockEl.classList.toggle('collapsed', !willBeOpen);
    if (resizerNotesEl) resizerNotesEl.style.display = willBeOpen ? 'block' : 'none';
    if (btnNotesToggle) btnNotesToggle.classList.toggle('active', willBeOpen);
    if (btnNotesCollapse) {
      btnNotesCollapse.textContent = willBeOpen ? '▾ 📝 Sprechernotizen' : '▸ 📝 Sprechernotizen (Ausklappen)';
    }
    requestAnimationFrame(() => canvasCtrl.fitToView());
  }

  function openAndExpandNotesDock() {
    if (!notesDockEl) return;
    toggleNotesDockCollapse(true);
    notesDockEl.style.height = '';
    notesDockEl.classList.add('expanded');
    if (btnNotesExpand) btnNotesExpand.textContent = '⤡ Normal';
    requestAnimationFrame(() => {
      canvasCtrl.fitToView();
      dockNotesInputEl?.focus();
    });
  }

  btnNotesToggle?.addEventListener('click', () => toggleNotesDockCollapse());
  btnNotesCollapse?.addEventListener('click', () => toggleNotesDockCollapse());
  btnNotesExpand?.addEventListener('click', () => {
    if (!notesDockEl) return;
    if (notesDockEl.classList.contains('collapsed')) {
      openAndExpandNotesDock();
      return;
    }
    notesDockEl.style.height = '';
    const isExp = notesDockEl.classList.toggle('expanded');
    btnNotesExpand.textContent = isExp ? '⤡ Normal' : '⤢ Groß';
    requestAnimationFrame(() => canvasCtrl.fitToView());
  });

  notesDockEl?.querySelectorAll('[data-notes-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.notesMode || 'split';
      if (dockNotesBodyEl) dockNotesBodyEl.dataset.mode = mode;
      notesDockEl.querySelectorAll('[data-notes-mode]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      syncNotesDock();
    });
  });

  dockNotesInputEl?.addEventListener('input', () => applyDockNotesChange(false));
  dockNotesInputEl?.addEventListener('change', () => applyDockNotesChange(true));

  notesDockEl?.querySelectorAll('[data-md-act]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!dockNotesInputEl) return;
      if (dockNotesBodyEl && dockNotesBodyEl.dataset.mode === 'preview') {
        dockNotesBodyEl.dataset.mode = 'split';
        notesDockEl.querySelectorAll('[data-notes-mode]').forEach((b) => {
          b.classList.toggle('active', b.dataset.notesMode === 'split');
        });
      }
      const act = btn.dataset.mdAct;
      const val = dockNotesInputEl.value;
      const start = typeof dockNotesInputEl.selectionStart === 'number' ? dockNotesInputEl.selectionStart : val.length;
      const end = typeof dockNotesInputEl.selectionEnd === 'number' ? dockNotesInputEl.selectionEnd : val.length;
      const sel = val.slice(start, end);
      let replacement = sel;

      if (act === 'bold') {
        replacement = `**${sel || 'Wichtiger Punkt'}**`;
      } else if (act === 'italic') {
        replacement = `*${sel || 'Betonung'}*`;
      } else if (act === 'mark') {
        replacement = `==${sel || 'Hervorhebung'}==`;
      } else if (act === 'cue') {
        replacement = sel ? `[⏱ ${sel}]` : '[⏱ Pause]';
      } else if (act === 'heading') {
        const prefix = start > 0 && val[start - 1] !== '\n' ? '\n' : '';
        replacement = `${prefix}### ${sel || 'Abschnitt'}`;
      } else if (act === 'ul') {
        const lines = (sel || 'Stichpunkt').split('\n').map((l) => `- ${l.replace(/^[-*+]\s+/, '')}`);
        const prefix = start > 0 && val[start - 1] !== '\n' ? '\n' : '';
        replacement = prefix + lines.join('\n');
      } else if (act === 'ol') {
        const lines = (sel || 'Erster Punkt').split('\n').map((l, idx) => `${idx + 1}. ${l.replace(/^\d+\.\s+/, '')}`);
        const prefix = start > 0 && val[start - 1] !== '\n' ? '\n' : '';
        replacement = prefix + lines.join('\n');
      } else if (act === 'task') {
        const lines = (sel || 'Aufgabe prüfen').split('\n').map((l) => `- [ ] ${l.replace(/^- \[[ xX]\]\s+/, '')}`);
        const prefix = start > 0 && val[start - 1] !== '\n' ? '\n' : '';
        replacement = prefix + lines.join('\n');
      } else if (act === 'quote') {
        const lines = (sel || '💡 Moderationshinweis').split('\n').map((l) => `> ${l.replace(/^>\s?/, '')}`);
        const prefix = start > 0 && val[start - 1] !== '\n' ? '\n' : '';
        replacement = prefix + lines.join('\n');
      }

      dockNotesInputEl.value = val.slice(0, start) + replacement + val.slice(end);
      dockNotesInputEl.focus();
      const newCursor = start + replacement.length;
      try { dockNotesInputEl.setSelectionRange(newCursor, newCursor); } catch (_) {}
      applyDockNotesChange(true);
    });
  });

  if (resizerNotesEl && notesDockEl) {
    resizerNotesEl.addEventListener('mousedown', (downEv) => {
      if (downEv.button !== 0) return;
      downEv.preventDefault();
      const startY = downEv.clientY;
      const startH = notesDockEl.getBoundingClientRect().height;
      resizerNotesEl.classList.add('dragging');
      notesDockEl.classList.remove('collapsed', 'expanded');
      if (btnNotesExpand) btnNotesExpand.textContent = '⤢ Groß';

      const onMove = (moveEv) => {
        const dy = startY - moveEv.clientY;
        const clamped = Math.round(Math.max(92, Math.min(500, startH + dy)));
        notesDockEl.style.height = clamped + 'px';
        canvasCtrl.fitToView();
      };
      const onUp = () => {
        resizerNotesEl.classList.remove('dragging');
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        canvasCtrl.fitToView();
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
    resizerNotesEl.addEventListener('dblclick', () => {
      notesDockEl.classList.remove('collapsed', 'expanded');
      notesDockEl.style.height = '156px';
      if (btnNotesExpand) btnNotesExpand.textContent = '⤢ Groß';
      canvasCtrl.fitToView();
    });
  }

  splitHostEl.addEventListener('click', (e) => {
    if (e.target.closest('.ed-split-close')) {
      syncSplitUi(false);
      requestAnimationFrame(() => canvasCtrl.fitToView());
    }
  });

  btnSplit.addEventListener('click', () => {
    const open = previewCtrl.toggleSplit();
    syncSplitUi(open);
    requestAnimationFrame(() => canvasCtrl.fitToView());
  });

  root.querySelector('#btn-preview').addEventListener('click', () => previewCtrl.openModal('live'));
  root.querySelector('#btn-presenter')?.addEventListener('click', () => previewCtrl.openModal('presenter'));
  root.querySelector('#btn-fullscreen')?.addEventListener('click', () => previewCtrl.openFullscreen());
  root.querySelector('#btn-present').addEventListener('click', async () => {
    if (dirty) {
      try { await saveDeck(); } catch (_) {}
    }
    window.location.href = `/?present=1&s=${getGlobalSlideIndex(spec, curTopic, curSlide)}`;
  });

  const btnExportMore = root.querySelector('#btn-export-more');
  btnExportMore.addEventListener('click', (e) => {
    e.stopPropagation();
    themeMenu.classList.remove('open');
    ctxMenu.classList.remove('open');
    const rect = btnExportMore.getBoundingClientRect();
    exportMenu.style.left = Math.max(8, Math.min(window.innerWidth - 240, rect.right - 230)) + 'px';
    exportMenu.style.top = rect.bottom + 4 + 'px';
    exportMenu.classList.toggle('open');
  });
  const btnThemePicker = root.querySelector('#btn-theme-picker');
  btnThemePicker?.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu.classList.remove('open');
    ctxMenu.classList.remove('open');
    renderThemeMenuPopup();
    const rect = btnThemePicker.getBoundingClientRect();
    themeMenu.style.left = Math.max(8, rect.left) + 'px';
    themeMenu.style.top = rect.bottom + 4 + 'px';
    themeMenu.classList.toggle('open');
  });
  exportMenu.querySelectorAll('.ed-export-item').forEach((item) => {
    item.addEventListener('click', () => {
      closePopups();
      exportFormat(item.dataset.fmt);
    });
  });

  root.querySelector('#btn-save').addEventListener('click', () => saveDeck());
  root.querySelector('#btn-template').addEventListener('click', openTemplateModal);
  btnAutoSave?.addEventListener('click', () => {
    autoSaveEnabled = !autoSaveEnabled;
    updateAutoSaveButton();
    if (!autoSaveEnabled) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = null;
      showToast('Auto-Save deaktiviert');
    } else if (dirty) {
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => saveDeck({ isAuto: true }), 1200);
      showToast('Auto-Save aktiviert');
    } else {
      showToast('Auto-Save aktiviert');
    }
  });
  root.querySelector('#btn-git').addEventListener('click', openGitModal);
  const btnAutoTidy = root.querySelector('#btn-auto-tidy');
  if (btnAutoTidy) {
    btnAutoTidy.addEventListener('click', () => {
      const slide = getSlide();
      if (!slide) return;
      syncCanvasToSlide(slideHasEditor);
      const preset = pickAutoLayoutPreset(slide);
      applySemanticLayout(slide, preset, { force: true });
      slideHasEditor = true;
      selectSlide(curTopic, curSlide);
      commitSlideHistory(true);
      refreshOutlinePanel();
      refreshInspectorPanel();
      showToast(`Folie aufgeräumt (${preset}) ✓`);
    });
  }

  let painterStyle = null;
  let painterSourceId = null;
  const btnFormatPainter = root.querySelector('#btn-format-painter');
  if (btnFormatPainter) {
    btnFormatPainter.addEventListener('click', () => {
      if (painterStyle) {
        painterStyle = null;
        painterSourceId = null;
        btnFormatPainter.classList.remove('active');
        showToast('Format-Painter beendet');
        return;
      }
      const sel = canvasCtrl?.getSelectedModule?.();
      if (!sel || !sel.cfg) {
        showToast('Bitte zuerst ein Quell-Modul auswählen');
        return;
      }
      const keys = ['color', 'fontSize', 'textAlign', 'fontWeight', 'fontStyle', 'textDecoration', 'anim', 'step', 'stepDimPast', 'tone', 'variant', 'customStyle'];
      const cap = {};
      keys.forEach((k) => {
        if (sel.cfg[k] !== undefined) {
          cap[k] = k === 'customStyle' && typeof sel.cfg[k] === 'object' ? structuredClone(sel.cfg[k]) : sel.cfg[k];
        }
      });
      painterStyle = cap;
      painterSourceId = sel.id;
      btnFormatPainter.classList.add('active');
      showToast('Stil kopiert · Ziel-Modul auf der Bühne anklicken');
    });
  }

  root.querySelector('#btn-help').addEventListener('click', openHelpModal);

  function closeTemplateModal() {
    if (!templateModalEl) return;
    templateModalEl.querySelectorAll?.('.ed-tpl-thumb').forEach((thumb) => {
      thumb._miniRo?.disconnect?.();
    });
    templateModalEl.classList.remove('open');
    templateModalEl.setAttribute('aria-hidden', 'true');
    templateModalEl.innerHTML = '';
  }

  function closeGitModal() {
    if (!gitModalEl) return;
    gitModalEl.classList.remove('open');
    gitModalEl.setAttribute('aria-hidden', 'true');
    gitModalEl.innerHTML = '';
  }

  function closeHelpModal() {
    if (!helpModalEl) return;
    helpModalEl.classList.remove('open');
    helpModalEl.setAttribute('aria-hidden', 'true');
    helpModalEl.innerHTML = '';
  }

  const startScreenCtrl = createStartScreenController({
    modalEl: startModalEl,
    onCloseOtherDialogs: () => {
      closePopups();
      closeAllDialogs();
    },
    onDeckActivated: (nextSpec, nextMeta, resetPos = true) => {
      lastAutoGitCommitAt = Date.now();
      applyLoadedSpec(nextSpec, { resetPosition: resetPos, nextDeckMeta: nextMeta });
    },
    onLocalFallbackSpec: (nextSpec, nextMeta) => {
      applyLoadedSpec(nextSpec, { resetPosition: true, nextDeckMeta: nextMeta });
    },
    onOpenMarkdownImport: () => {
      openMdImportModal();
    },
    onOpenUiTheme: (btn) => {
      toggleUiThemePopover(btn);
    },
    showToast
  });

  function closeStartModal() {
    startScreenCtrl.close();
  }

  function closeCommandPaletteModal() {
    if (!cmdPaletteModalEl) return;
    cmdPaletteModalEl.classList.remove('open');
    cmdPaletteModalEl.setAttribute('aria-hidden', 'true');
    cmdPaletteModalEl.innerHTML = '';
  }

  function closeFindReplaceModal() {
    if (!findReplaceModalEl) return;
    findReplaceModalEl.classList.remove('open');
    findReplaceModalEl.setAttribute('aria-hidden', 'true');
    findReplaceModalEl.innerHTML = '';
  }

  function closeMdImportModal() {
    if (!mdImportModalEl) return;
    mdImportModalEl.classList.remove('open');
    mdImportModalEl.setAttribute('aria-hidden', 'true');
    mdImportModalEl.innerHTML = '';
  }

  function closeExportSelectModal() {
    if (!exportSelectModalEl) return;
    exportSelectModalEl.classList.remove('open');
    exportSelectModalEl.setAttribute('aria-hidden', 'true');
    exportSelectModalEl.innerHTML = '';
  }

  function closeMediaPickerModal() {
    if (!mediaPickerModalEl) return;
    mediaPickerModalEl.classList.remove('open');
    mediaPickerModalEl.setAttribute('aria-hidden', 'true');
    mediaPickerModalEl.innerHTML = '';
  }

  function closeAllDialogs() {
    closeStartModal();
    closeTemplateModal();
    closeGitModal();
    closeHelpModal();
    closeCommandPaletteModal();
    closeFindReplaceModal();
    closeMdImportModal();
    closeDeckLintModal();
    closeExportSelectModal();
    closeMediaPickerModal();
    if (typeof document !== 'undefined') {
      document.querySelectorAll('.ed-chart-studio-overlay, .ed-chart-gallery-overlay').forEach((el) => el.remove());
    }
  }

  function isAnyDialogOpen() {
    return (
      startModalEl?.classList.contains('open') ||
      templateModalEl?.classList.contains('open') ||
      gitModalEl?.classList.contains('open') ||
      helpModalEl?.classList.contains('open') ||
      cmdPaletteModalEl?.classList.contains('open') ||
      findReplaceModalEl?.classList.contains('open') ||
      mdImportModalEl?.classList.contains('open') ||
      deckLintModalEl?.classList.contains('open') ||
      exportSelectModalEl?.classList.contains('open') ||
      mediaPickerModalEl?.classList.contains('open') ||
      (typeof document !== 'undefined' && !!document.querySelector('.ed-chart-studio-overlay, .ed-chart-gallery-overlay'))
    );
  }

  root.querySelector('#btn-start-screen')?.addEventListener('click', () => startScreenCtrl.open());
  root.querySelector('#btn-cmd-palette')?.addEventListener('click', () => openCommandPaletteModal());
  root.querySelector('#btn-find-replace')?.addEventListener('click', () => openFindReplaceModal());
  root.querySelector('#btn-import-md')?.addEventListener('click', () => openMdImportModal());
  root.querySelector('#btn-deck-lint')?.addEventListener('click', () => openDeckLintModal());

  function applyLoadedSpec(nextRawSpec, opts = {}) {
    const resetPosition = !!(opts && opts.resetPosition);
    if (opts && opts.nextDeckMeta) {
      updateDeckBadge(opts.nextDeckMeta);
    }
    const normalized = normalizeSpec(nextRawSpec);
    Object.keys(spec).forEach((k) => delete spec[k]);
    Object.assign(spec, normalized);
    historyBySlide.clear();
    deckUndo.clear();
    clearTimeout(autoSaveTimer);
    autoSaveTimer = null;
    setDirty(false);
    lastDiskHash = typeof opts.diskHash === 'string' ? opts.diskHash : '';
    if (!lastDiskHash) syncDiskHash();
    canvasCtrl?.updateThemeColors?.(resolveCanvasColors(spec.theme));
    syncDeckThemeUi();
    const nextTi = resetPosition ? 0 : Math.max(0, Math.min(spec.topics.length - 1, curTopic));
    const nextSlides = spec.topics[nextTi]?.slides || [];
    const nextSi = resetPosition ? 0 : Math.max(0, Math.min(nextSlides.length - 1, curSlide));
    selectSlide(nextTi, nextSi);
    previewCtrl.refresh();
  }

  const CUSTOM_TPL_STORAGE_KEY = 'showkit_custom_templates_v1';
  let activeTemplateFilter = 'all';

  function loadCustomTemplates() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_TPL_STORAGE_KEY) : null;
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((t) => t && t.id && t.slide && Array.isArray(t.slide.modules)) : [];
    } catch (_) {
      return [];
    }
  }

  function saveCustomTemplates(list) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CUSTOM_TPL_STORAGE_KEY, JSON.stringify(list));
      }
    } catch (_) {}
  }

  let customTemplates = loadCustomTemplates();
  let favSearchQuery = '';
  let favActiveCat = 'Alle';

  function inferFavoriteCategory(slide) {
    const title = String(slide?.title || '').toLowerCase();
    const mods = Array.isArray(slide?.modules) ? slide.modules : [];
    if (mods.some((m) => m?.type === 'agenda') || /agenda|inhalt|gliederung/.test(title)) return 'Agenda';
    if (/team|sprecher|vorstellung|ueber uns|über uns/.test(title)) return 'Team';
    if (/quelle|literatur|referenz|impressum/.test(title)) return 'Quellen';
    if (/danke|fragen|abschluss|kontakt|fazit/.test(title)) return 'Abschluss';
    return 'Allgemein';
  }

  function slideFavSignature(slideObj) {
    if (!slideObj || typeof slideObj !== 'object') return '';
    try {
      return `${String(slideObj.title || '').trim()}::${JSON.stringify(slideObj.modules || [])}`;
    } catch (_) {
      return String(slideObj.title || '').trim();
    }
  }

  function findFavoriteForSlide(slideObj) {
    const sig = slideFavSignature(slideObj);
    if (!sig) return null;
    return customTemplates.find((f) => f && f.slide && slideFavSignature(f.slide) === sig) || null;
  }

  function mergeGlobalFavorites(remoteList) {
    if (!Array.isArray(remoteList) || !remoteList.length) return;
    const byId = new Map();
    remoteList.forEach((f) => {
      if (f && f.id && f.slide && Array.isArray(f.slide.modules)) byId.set(f.id, f);
    });
    customTemplates.forEach((f) => {
      if (f && f.id && !byId.has(f.id)) byId.set(f.id, f);
    });
    customTemplates = [...byId.values()].slice(0, 60);
    saveCustomTemplates(customTemplates);
    refreshOutlinePanel();
    if (leftTab === 'favorites') renderFavoritesPanel();
  }

  async function fetchGlobalFavorites() {
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') return;
    try {
      const res = await fetch('/__favorites');
      if (!res.ok) return;
      const j = await res.json().catch(() => null);
      if (j && j.ok && Array.isArray(j.favorites)) mergeGlobalFavorites(j.favorites);
    } catch (_) {}
  }

  function saveSlideAsFavorite(slideObj, opts = {}) {
    if (!slideObj || typeof slideObj !== 'object') return null;
    const baseName = (opts.name || slideObj.title || 'Eigene Folie').trim() || 'Eigene Folie';
    const existing = !opts.allowDuplicate ? findFavoriteForSlide(slideObj) : null;
    if (existing && (!opts.name || existing.name === baseName)) {
      showToast(`Favorit "${existing.name}" bereits gespeichert ★`);
      refreshOutlinePanel();
      if (leftTab === 'favorites') renderFavoritesPanel();
      return existing;
    }
    const cat = opts.category && opts.category !== 'Auto' ? opts.category : inferFavoriteCategory(slideObj);
    const modCount = (slideObj.modules || []).length;
    const entry = {
      id: 'fav-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      category: cat,
      isCustom: true,
      name: baseName,
      icon: '★',
      description: `${cat} (${modCount} ${modCount === 1 ? 'Modul' : 'Module'})`,
      slide: deepClone(slideObj)
    };
    customTemplates.unshift(entry);
    saveCustomTemplates(customTemplates);
    showToast(`Favorit "${baseName}" global gespeichert ★`);
    refreshOutlinePanel();
    if (leftTab === 'favorites') renderFavoritesPanel();
    if (templateModalEl?.classList.contains('open')) openTemplateModal();
    if (window.location?.protocol !== 'file:' && typeof fetch === 'function') {
      fetch('/__favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id, name: entry.name, category: cat, slide: entry.slide })
      }).then((r) => (r.ok ? r.json() : null)).then((j) => {
        if (j && j.ok && Array.isArray(j.favorites)) mergeGlobalFavorites(j.favorites);
      }).catch(() => {});
    }
    return entry;
  }

  function deleteFavoriteById(id) {
    if (!id) return;
    customTemplates = customTemplates.filter((x) => x.id !== id);
    saveCustomTemplates(customTemplates);
    refreshOutlinePanel();
    if (leftTab === 'favorites') renderFavoritesPanel();
    if (templateModalEl?.classList.contains('open')) openTemplateModal();
    if (window.location?.protocol !== 'file:' && typeof fetch === 'function') {
      fetch('/__favorites/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      }).catch(() => {});
    }
  }

  function renderFavoritesPanel() {
    if (!favoritesPanelEl) return;
    favoritesPanelEl.querySelectorAll('.ed-fav-thumb').forEach((th) => th._miniRo?.disconnect?.());
    favoritesPanelEl.innerHTML = '';
    favoritesPanelEl.style.flexDirection = 'column';
    favoritesPanelEl.style.gap = '10px';

    const saveBox = document.createElement('div');
    saveBox.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:var(--ui-surface,#131d31);border:1px solid var(--ui-border,#1e293b);';
    const saveTitle = document.createElement('div');
    saveTitle.style.cssText = 'font-size:11px;font-weight:700;color:var(--ui-txt-strong,#f8fafc);';
    saveTitle.textContent = '★ Aktuelle Folie global merken';
    const nameInp = document.createElement('input');
    nameInp.type = 'text';
    nameInp.id = 'inp-fav-name';
    nameInp.className = 'ed-input';
    nameInp.placeholder = 'Name (z.B. Team-Folie, Quellen, Danke)...';
    const row2 = document.createElement('div');
    row2.style.cssText = 'display:flex;gap:4px;';
    const catSel = document.createElement('select');
    catSel.id = 'sel-fav-category';
    catSel.className = 'ed-input';
    catSel.style.width = '105px';
    ['Auto', 'Team', 'Agenda', 'Quellen', 'Abschluss', 'Allgemein'].forEach((c) => {
      const o = document.createElement('option');
      o.value = c;
      o.textContent = c;
      catSel.appendChild(o);
    });
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.id = 'btn-fav-save-current';
    saveBtn.className = 'ed-btn ed-btn-xs ed-primary';
    saveBtn.style.flex = '1';
    saveBtn.textContent = '+ Speichern';
    saveBtn.addEventListener('click', () => {
      syncCanvasToSlide(slideHasEditor);
      const cur = getSlide();
      if (!cur) return;
      saveSlideAsFavorite(cur, { name: nameInp.value.trim(), category: catSel.value });
      nameInp.value = '';
    });
    row2.append(catSel, saveBtn);
    saveBox.append(saveTitle, nameInp, row2);
    favoritesPanelEl.appendChild(saveBox);

    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.id = 'inp-fav-search';
    searchInp.className = 'ed-input';
    searchInp.placeholder = 'Favoriten durchsuchen...';
    searchInp.value = favSearchQuery;
    searchInp.addEventListener('input', () => {
      favSearchQuery = searchInp.value;
      renderFavoritesPanel();
    });
    favoritesPanelEl.appendChild(searchInp);

    const catBar = document.createElement('div');
    catBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
    ['Alle', 'Team', 'Agenda', 'Quellen', 'Abschluss', 'Allgemein'].forEach((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-btn ed-btn-xs' + (favActiveCat === c ? ' active' : '');
      b.textContent = c;
      b.addEventListener('click', () => {
        favActiveCat = c;
        renderFavoritesPanel();
      });
      catBar.appendChild(b);
    });
    favoritesPanelEl.appendChild(catBar);

    const q = favSearchQuery.trim().toLowerCase();
    const list = customTemplates.filter((f) => {
      const cat = f.category === 'custom' ? 'Allgemein' : (f.category || 'Allgemein');
      if (favActiveCat !== 'Alle' && cat !== favActiveCat) return false;
      if (q && !`${f.name} ${cat} ${f.description || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!list.length) {
      const emp = document.createElement('div');
      emp.style.cssText = 'padding:18px 8px;text-align:center;font-size:11.5px;color:var(--ui-muted,#94a3b8);';
      emp.textContent = 'Noch keine Favoriten. Speichere eine Folie oben oder per ★ in der Gliederung.';
      favoritesPanelEl.appendChild(emp);
      return;
    }

    const previewTopicName = getTopic(curTopic)?.name || 'Favorit';
    list.forEach((fav) => {
      const card = document.createElement('div');
      card.className = 'ed-fav-card';
      card.dataset.favId = fav.id;
      card.style.cssText = 'display:flex;flex-direction:column;gap:5px;padding:7px;border-radius:8px;background:var(--ui-surface,#131d31);border:1px solid var(--ui-border,#1e293b);';

      const thumb = document.createElement('div');
      thumb.className = 'ed-fav-thumb';
      thumb.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border-radius:5px;background:var(--ui-bg,#070d1a);border:1px solid var(--ui-border,#1e293b);';
      renderSlideMiniPreview(
        thumb,
        { theme: spec.theme, topics: [{ name: previewTopicName, slides: [deepClone(fav.slide)] }] },
        0,
        0
      );

      const hd = document.createElement('div');
      hd.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';
      const nm = document.createElement('span');
      nm.style.cssText = 'font-size:12px;font-weight:700;color:var(--ui-txt-strong,#f8fafc);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      nm.textContent = fav.name;
      const catTag = document.createElement('span');
      catTag.style.cssText = 'font-size:10px;padding:1px 6px;border-radius:999px;background:var(--ui-border,#1e293b);color:var(--ui-muted,#94a3b8);flex-shrink:0;';
      catTag.textContent = fav.category === 'custom' ? 'Allgemein' : (fav.category || 'Allgemein');
      hd.append(nm, catTag);

      const acts = document.createElement('div');
      acts.style.cssText = 'display:flex;gap:4px;';
      const insBtn = document.createElement('button');
      insBtn.type = 'button';
      insBtn.className = 'ed-btn ed-btn-xs ed-primary';
      insBtn.dataset.favAction = 'insert';
      insBtn.style.flex = '1';
      insBtn.textContent = '+ Einfügen';
      insBtn.addEventListener('click', () => insertTemplateSlide(fav.id, false));

      const appBtn = document.createElement('button');
      appBtn.type = 'button';
      appBtn.className = 'ed-btn ed-btn-xs';
      appBtn.dataset.favAction = 'apply';
      appBtn.textContent = 'Anwenden';
      appBtn.addEventListener('click', () => insertTemplateSlide(fav.id, true));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ed-btn ed-btn-xs danger';
      delBtn.dataset.favAction = 'delete';
      delBtn.textContent = '×';
      delBtn.title = 'Favorit löschen';
      delBtn.addEventListener('click', () => deleteFavoriteById(fav.id));

      acts.append(insBtn, appBtn, delBtn);
      card.append(thumb, hd, acts);
      favoritesPanelEl.appendChild(card);
    });
  }

  fetchGlobalFavorites();

  function buildSlideFromAnyTemplate(tplId) {
    const custom = customTemplates.find((x) => x.id === tplId);
    if (custom && custom.slide) return deepClone(custom.slide);
    return createSlideFromTemplate(tplId);
  }

  function saveCurrentSlideAsCustomTemplate() {
    syncCanvasToSlide(slideHasEditor);
    const cur = getSlide();
    if (!cur) return;
    saveSlideAsFavorite(cur);
  }

  function insertTemplateSlide(tplId, replaceCurrent = false) {
    const t = getTopic();
    if (!t) return;
    const templated = buildSlideFromAnyTemplate(tplId);
    const tplMeta = SLIDE_TEMPLATES.find((x) => x.id === tplId) || customTemplates.find((x) => x.id === tplId);
    const label = tplMeta?.name || tplId;
    runDeckUndoable(`Vorlage ${label}`, () => {
      const topicRef = getTopic();
      if (replaceCurrent) {
        const cur = getSlide();
        if (cur) {
          cur.title = templated.title;
          if (templated.centered) cur.centered = true;
          else delete cur.centered;
          if (templated.countUp) cur.countUp = true;
          else delete cur.countUp;
          cur.modules = deepClone(templated.modules || []);
          historyBySlide.clear();
          setDirty(true);
          closeTemplateModal();
          selectSlide(curTopic, curSlide);
          showToast(`Vorlage "${label}" angewendet`);
          return;
        }
      }
      topicRef.slides.splice(curSlide + 1, 0, templated);
      historyBySlide.clear();
      setDirty(true);
      closeTemplateModal();
      selectSlide(curTopic, curSlide + 1);
      showToast(`Vorlage "${label}" eingefügt`);
    });
  }

  function openTemplateModal() {
    closePopups();
    closeAllDialogs();
    if (!templateModalEl) return;

    const modal = document.createElement('div');
    modal.className = 'ed-tpl-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Folienvorlage wählen oder eigene speichern';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'tpl-modal-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeTemplateModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';

    const toolbar = document.createElement('div');
    toolbar.className = 'ed-tpl-toolbar';
    const filterGroup = document.createElement('div');
    filterGroup.className = 'ed-tpl-filter-group';

    const categories = [
      { id: 'all', label: `Alle (${SLIDE_TEMPLATES.length + customTemplates.length})` },
      { id: 'structure', label: 'Basis & Struktur' },
      { id: 'data', label: 'Daten & KPIs' },
      { id: 'strategy', label: 'Strategie & Roadmap' },
      { id: 'custom', label: `Eigene (${customTemplates.length})` }
    ];

    const grid = document.createElement('div');
    grid.className = 'ed-tpl-grid';
    const previewTopicName = getTopic(curTopic)?.name || 'Vorschau';

    const renderCards = () => {
      grid.querySelectorAll('.ed-tpl-thumb').forEach((th) => th._miniRo?.disconnect?.());
      grid.innerHTML = '';
      const allTpls = [...customTemplates, ...SLIDE_TEMPLATES];
      const filtered = activeTemplateFilter === 'all'
        ? allTpls
        : allTpls.filter((tpl) => (tpl.category || 'structure') === activeTemplateFilter);

      if (filtered.length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.style.cssText = 'grid-column: 1 / -1; text-align: center; padding: 28px 12px; color: #94a3b8; font-size: 12px;';
        emptyMsg.textContent = 'Noch keine eigenen Vorlagen gespeichert. Klicken Sie oben rechts auf "+ Aktuelle Folie als Vorlage speichern".';
        grid.appendChild(emptyMsg);
        return;
      }

      filtered.forEach((tpl) => {
        const card = document.createElement('div');
        card.className = 'ed-tpl-card';
        card.dataset.templateId = tpl.id;
        card.dataset.templateCategory = tpl.category || 'structure';

        const thumb = document.createElement('div');
        thumb.className = 'ed-tpl-thumb';
        const previewSlide = buildSlideFromAnyTemplate(tpl.id);
        renderSlideMiniPreview(
          thumb,
          { theme: spec.theme, topics: [{ name: previewTopicName, slides: [previewSlide] }] },
          0,
          0
        );

        const cardHead = document.createElement('div');
        cardHead.className = 'ed-tpl-head';
        const ico = document.createElement('span');
        ico.className = 'ed-tpl-ico';
        ico.textContent = tpl.icon || '+';
        const nameEl = document.createElement('span');
        nameEl.textContent = tpl.name;
        cardHead.append(ico, nameEl);

        if (tpl.isCustom) {
          const spacer = document.createElement('span');
          spacer.className = 'ed-tpl-head-spacer';
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'ed-tpl-del-btn';
          delBtn.title = 'Eigene Vorlage löschen';
          delBtn.textContent = '✕';
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteFavoriteById(tpl.id);
          });
          cardHead.append(spacer, delBtn);
        }

        const desc = document.createElement('div');
        desc.className = 'ed-tpl-desc';
        desc.textContent = tpl.description || '';

        const actions = document.createElement('div');
        actions.className = 'ed-tpl-actions';
        const insertBtn = document.createElement('button');
        insertBtn.type = 'button';
        insertBtn.className = 'ed-btn ed-btn-sm ed-primary';
        insertBtn.textContent = 'Als neue Folie';
        insertBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          insertTemplateSlide(tpl.id, false);
        });
        actions.appendChild(insertBtn);

        const applyBtn = document.createElement('button');
        applyBtn.type = 'button';
        applyBtn.className = 'ed-btn ed-btn-sm';
        applyBtn.textContent = 'Auf aktuelle anwenden';
        applyBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          insertTemplateSlide(tpl.id, true);
        });
        actions.appendChild(applyBtn);

        card.addEventListener('click', () => insertTemplateSlide(tpl.id, false));
        card.append(thumb, cardHead, desc, actions);
        grid.appendChild(card);
      });
    };

    categories.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-btn ed-btn-xs ed-tpl-filter-btn' + (activeTemplateFilter === cat.id ? ' active' : '');
      btn.dataset.tplCategory = cat.id;
      btn.textContent = cat.label;
      btn.addEventListener('click', () => {
        activeTemplateFilter = cat.id;
        filterGroup.querySelectorAll('.ed-tpl-filter-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.tplCategory === cat.id);
        });
        renderCards();
      });
      filterGroup.appendChild(btn);
    });

    const saveCurrentBtn = document.createElement('button');
    saveCurrentBtn.type = 'button';
    saveCurrentBtn.id = 'btn-save-custom-tpl';
    saveCurrentBtn.className = 'ed-btn ed-btn-sm';
    saveCurrentBtn.textContent = '+ Aktuelle Folie als Vorlage speichern';
    saveCurrentBtn.addEventListener('click', () => {
      activeTemplateFilter = 'all';
      saveCurrentSlideAsCustomTemplate();
    });

    toolbar.append(filterGroup, saveCurrentBtn);
    renderCards();
    body.append(toolbar, grid);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    templateModalEl.innerHTML = '';
    templateModalEl.appendChild(modal);
    templateModalEl.onclick = (e) => {
      if (e.target === templateModalEl) closeTemplateModal();
    };
    templateModalEl.classList.add('open');
    templateModalEl.setAttribute('aria-hidden', 'false');
  }

  function formatGitDate(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw);
    return d.toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  }

  function buildGitGraphSvg(commits) {
    const LANE_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#f472b6', '#fbbf24', '#22d3ee'];
    const ROW_H = 58;
    const LANE_W = 16;
    const PAD_X = 12;

    const hashToRow = new Map();
    commits.forEach((c, idx) => {
      if (c && c.hash) hashToRow.set(c.hash, idx);
    });

    const activeLanes = [];
    const nodes = [];
    const edges = [];
    let maxCol = 0;

    commits.forEach((c, rowIdx) => {
      let col = activeLanes.indexOf(c.hash);
      if (col === -1) {
        const emptySlot = activeLanes.indexOf(null);
        if (emptySlot !== -1) {
          col = emptySlot;
          activeLanes[col] = c.hash;
        } else {
          col = activeLanes.length;
          activeLanes.push(c.hash);
        }
      }
      if (col > maxCol) maxCol = col;

      const color = LANE_COLORS[col % LANE_COLORS.length];
      nodes.push({ row: rowIdx, col, color, hash: c.hash, isHead: (c.refs || []).some((r) => r.includes('HEAD')) });

      // Clear any duplicate slots pointing to this commit
      for (let i = 0; i < activeLanes.length; i++) {
        if (i !== col && activeLanes[i] === c.hash) {
          edges.push({ fromRow: rowIdx - 1, fromCol: i, toRow: rowIdx, toCol: col, color: LANE_COLORS[i % LANE_COLORS.length] });
          activeLanes[i] = null;
        }
      }

      const parents = Array.isArray(c.parents) ? c.parents : [];
      if (parents.length === 0) {
        activeLanes[col] = null;
      } else {
        parents.forEach((pHash, pIdx) => {
          const targetRow = hashToRow.get(pHash);
          if (pIdx === 0) {
            const existingLane = activeLanes.indexOf(pHash);
            if (existingLane !== -1 && existingLane !== col) {
              if (targetRow !== undefined) {
                edges.push({ fromRow: rowIdx, fromCol: col, toRow: targetRow, toCol: existingLane, color });
              }
              activeLanes[col] = null;
            } else {
              activeLanes[col] = pHash;
              if (targetRow !== undefined) {
                edges.push({ fromRow: rowIdx, fromCol: col, toRow: targetRow, toCol: col, color });
              }
            }
          } else {
            let pCol = activeLanes.indexOf(pHash);
            if (pCol === -1) {
              const slot = activeLanes.indexOf(null);
              if (slot !== -1) {
                pCol = slot;
                activeLanes[pCol] = pHash;
              } else {
                pCol = activeLanes.length;
                activeLanes.push(pHash);
              }
            }
            if (pCol > maxCol) maxCol = pCol;
            const pColor = LANE_COLORS[pCol % LANE_COLORS.length];
            if (targetRow !== undefined) {
              edges.push({ fromRow: rowIdx, fromCol: col, toRow: targetRow, toCol: pCol, color: pColor });
            }
          }
        });
      }
    });

    const width = Math.max(36, PAD_X * 2 + (maxCol + 1) * LANE_W);
    const height = Math.max(ROW_H, commits.length * ROW_H);
    const cx = (col) => PAD_X + col * LANE_W + 4;
    const cy = (row) => row * ROW_H + Math.round(ROW_H / 2);

    const pathParts = edges.map((e) => {
      const x1 = cx(e.fromCol);
      const y1 = cy(e.fromRow);
      const x2 = cx(e.toCol);
      const y2 = cy(e.toRow);
      if (x1 === x2) {
        return `<path class="ed-git-edge" d="M ${x1} ${y1} L ${x2} ${y2}" stroke="${e.color}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
      }
      const midY = Math.round((y1 + y2) / 2);
      return `<path class="ed-git-edge" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" stroke="${e.color}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    });

    const nodeParts = nodes.map((n) => {
      const x = cx(n.col);
      const y = cy(n.row);
      const r = n.isHead ? 5.5 : 4.2;
      const ring = n.isHead
        ? `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="${n.color}" stroke-width="1.5" opacity="0.55"/>`
        : '';
      return `${ring}<circle class="ed-git-node" cx="${x}" cy="${y}" r="${r}" fill="${n.color}" stroke="#0b1324" stroke-width="1.8" data-commit-hash="${n.hash}"/>`;
    });

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ed-git-graph-svg');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.innerHTML = pathParts.join('') + nodeParts.join('');
    return svg;
  }

  function openGitModal() {
    closePopups();
    closeAllDialogs();
    if (!gitModalEl) return;

    const modal = document.createElement('div');
    modal.className = 'ed-git-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Git-Versionen, Branches & Graph';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'git-modal-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeGitModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    body.id = 'git-modal-body';
    body.innerHTML = '<div class="ed-git-empty">Lade Git-Verlauf...</div>';

    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    gitModalEl.innerHTML = '';
    gitModalEl.appendChild(modal);
    gitModalEl.onclick = (e) => {
      if (e.target === gitModalEl) closeGitModal();
    };
    gitModalEl.classList.add('open');
    gitModalEl.setAttribute('aria-hidden', 'false');

    const renderGitEmpty = (headingText, detailText = '', options = {}) => {
      body.innerHTML = '';
      const box = document.createElement('div');
      box.className = 'ed-git-empty';
      const strong = document.createElement('div');
      strong.style.fontWeight = '700';
      strong.style.color = '#f8fafc';
      strong.style.marginBottom = detailText ? '6px' : '0';
      strong.textContent = headingText;
      box.appendChild(strong);
      if (detailText) {
        const sub = document.createElement('div');
        sub.textContent = detailText;
        box.appendChild(sub);
      }
      if (options.codeText) {
        const codeEl = document.createElement('div');
        codeEl.className = 'ed-git-hint-code';
        codeEl.textContent = options.codeText;
        box.appendChild(codeEl);
      }
      if (options.canInit || typeof options.onRetry === 'function') {
        const actRow = document.createElement('div');
        actRow.className = 'ed-git-init-actions';
        if (options.canInit) {
          const initBtn = document.createElement('button');
          initBtn.type = 'button';
          initBtn.id = 'git-init-btn';
          initBtn.className = 'ed-btn ed-primary';
          initBtn.textContent = '⚡ Git-Repository initialisieren & Snapshot erstellen';
          initBtn.addEventListener('click', async () => {
            initBtn.disabled = true;
            initBtn.textContent = 'Initialisiere...';
            try {
              syncCanvasToSlide(slideHasEditor);
              const r = await fetch('/__git', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'init', standalone: true })
              });
              const j = await r.json().catch(() => ({}));
              if (!r.ok || j.ok === false || j.isRepo === false) {
                showToast(`Git-Initialisierung fehlgeschlagen: ${j.error || (j.isRepo === false ? 'Repository nicht erkannt' : r.status)}`, 3500);
                initBtn.disabled = false;
                initBtn.textContent = '⚡ Git-Repository initialisieren & Snapshot erstellen';
                return;
              }
              updateDeckBadge({ ...(deckMeta || {}), isRepo: true, isOwnRepo: !!j.isOwnRepo });
              showToast('Git-Repository initialisiert ✓');
              renderGitBody(j);
            } catch (err) {
              showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
              initBtn.disabled = false;
              initBtn.textContent = '⚡ Git-Repository initialisieren & Snapshot erstellen';
            }
          });
          actRow.appendChild(initBtn);
        }
        if (typeof options.onRetry === 'function') {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'ed-btn';
          retryBtn.textContent = 'Erneut prüfen';
          retryBtn.addEventListener('click', () => options.onRetry());
          actRow.appendChild(retryBtn);
        }
        box.appendChild(actRow);
      }
      body.appendChild(box);
    };

    const switchBranch = async (branchName) => {
      if (!branchName) return;
      try {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
        const res = await fetch('/__git', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'branch-switch', name: branchName })
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.ok === false) {
          showToast(`Branch-Wechsel fehlgeschlagen: ${json.error || res.status}`, 3500);
          return;
        }
        if (json.spec) {
          applyLoadedSpec(json.spec);
        }
        showToast(`Branch "${branchName}" aktiv ✓`);
        renderGitBody(json);
      } catch (err) {
        showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
      }
    };

    const mergeBranchIntoCurrent = async (sourceBranch, conflictChoices = null) => {
      if (!sourceBranch) return;
      try {
        clearTimeout(autoSaveTimer);
        autoSaveTimer = null;
        const payload = { action: 'branch-merge', name: sourceBranch };
        if (conflictChoices && typeof conflictChoices === 'object') payload.conflictChoices = conflictChoices;
        const res = await fetch('/__git', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.ok === false) {
          showToast(`Merge fehlgeschlagen: ${json.error || res.status}`, 3500);
          return;
        }
        if (json.spec) {
          if (typeof json.diskHash === 'string') lastDiskHash = json.diskHash;
          applyLoadedSpec(json.spec);
        }
        if (json.smartMerged && json.mergeReport) {
          const r = json.mergeReport;
          showToast(`Smart-Merge "${sourceBranch}": +${r.addedFromTheirs} neu, ${r.updatedFromTheirs} aktualisiert, ${r.conflicts?.length || 0} Konflikt-Kopien`, 4000);
        } else {
          showToast(`Branch "${sourceBranch}" gemerged ✓`);
        }
        renderGitBody(json);
      } catch (err) {
        showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
      }
    };

    const renderGitBody = (data) => {
      if (!gitModalEl.classList.contains('open')) return;
      if (!data || data.isRepo === false) {
        renderGitEmpty(
          'Noch kein Git-Repository für diese Präsentation',
          'Mit einem Klick wird im Deck-Ordner automatisch ein Git-Repository inkl. erstem Snapshot angelegt (danach funktioniert Auto-Save direkt mit Git-Verlauf).',
          { canInit: true }
        );
        return;
      }

      if (data.isOwnRepo !== undefined) {
        updateDeckBadge({ ...(deckMeta || {}), isRepo: true, isOwnRepo: !!data.isOwnRepo });
      }

      body.innerHTML = '';

      const statusBar = document.createElement('div');
      statusBar.className = 'ed-git-status';

      const branchPill = document.createElement('span');
      branchPill.className = 'ed-git-pill';
      branchPill.textContent = `Branch: ${data.branch || 'HEAD'}`;
      statusBar.appendChild(branchPill);

      const isRepoDirty = !!(data.dirty || dirty);
      const statePill = document.createElement('span');
      statePill.className = 'ed-git-pill';
      statePill.classList.add(isRepoDirty ? 'dirty' : 'clean');
      statePill.textContent = isRepoDirty ? 'Ungespeicherte Änderungen' : 'Sauber';
      statusBar.appendChild(statePill);

      if (data.specRelPath) {
        const pathEl = document.createElement('span');
        pathEl.style.color = '#94a3b8';
        pathEl.style.fontSize = '11px';
        pathEl.textContent = data.specRelPath;
        statusBar.appendChild(pathEl);
      }
      if (data.hasRemote) {
        const remPill = document.createElement('span');
        remPill.className = 'ed-git-pill';
        remPill.title = data.remoteUrl || 'Remote';
        remPill.textContent = `Remote${data.behind ? ` ↓${data.behind}` : ''}${data.ahead ? ` ↑${data.ahead}` : ''}`;
        statusBar.appendChild(remPill);

        const pullBtn = document.createElement('button');
        pullBtn.type = 'button';
        pullBtn.id = 'git-pull-btn';
        pullBtn.className = 'ed-btn ed-btn-sm';
        pullBtn.textContent = '⬇ Pull';
        pullBtn.addEventListener('click', async () => {
          pullBtn.disabled = true;
          try {
            const r = await fetch('/__git', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'pull' })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.ok === false) {
              showToast(`Pull fehlgeschlagen: ${j.error || r.status}`, 3500);
              return;
            }
            if (j.spec) {
              if (typeof j.diskHash === 'string') lastDiskHash = j.diskHash;
              applyLoadedSpec(j.spec);
            }
            if (j.smartMerged && j.mergeReport) {
              const mr = j.mergeReport;
              showToast(`Pull + Smart-Merge: +${mr.addedFromTheirs} neu, ${mr.updatedFromTheirs} aktualisiert`, 4000);
            } else {
              showToast('Git Pull erfolgreich ✓');
            }
            renderGitBody(j);
          } finally {
            pullBtn.disabled = false;
          }
        });
        statusBar.appendChild(pullBtn);

        const pushBtn = document.createElement('button');
        pushBtn.type = 'button';
        pushBtn.id = 'git-push-btn';
        pushBtn.className = 'ed-btn ed-btn-sm';
        pushBtn.textContent = '⬆ Push';
        pushBtn.addEventListener('click', async () => {
          pushBtn.disabled = true;
          try {
            const r = await fetch('/__git', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'push' })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.ok === false) {
              showToast(`Push fehlgeschlagen: ${j.error || r.status}`, 3500);
              return;
            }
            showToast('Git Push erfolgreich ✓');
            renderGitBody(j);
          } finally {
            pushBtn.disabled = false;
          }
        });
        statusBar.appendChild(pushBtn);

        const fetchBtn = document.createElement('button');
        fetchBtn.type = 'button';
        fetchBtn.id = 'git-fetch-btn';
        fetchBtn.className = 'ed-btn ed-btn-sm';
        fetchBtn.title = 'Team-Branches vom Remote laden (ohne eigenen Stand zu ueberschreiben)';
        fetchBtn.textContent = '↻ Fetch';
        fetchBtn.addEventListener('click', async () => {
          fetchBtn.disabled = true;
          try {
            const r = await fetch('/__git', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'fetch' })
            });
            const j = await r.json().catch(() => ({}));
            if (!r.ok || j.ok === false) {
              showToast(`Fetch fehlgeschlagen: ${j.error || r.status}`, 3500);
              return;
            }
            showToast('Team-Branches aktualisiert ✓');
            renderGitBody(j);
          } finally {
            fetchBtn.disabled = false;
          }
        });
        statusBar.appendChild(fetchBtn);

        if (data.pushState && data.pushState.state && data.pushState.state !== 'idle') {
          const psPill = document.createElement('span');
          psPill.className = 'ed-git-pill';
          if (data.pushState.state === 'synced') psPill.textContent = '☁️ Synced';
          else if (data.pushState.state === 'pushing') psPill.textContent = '☁️ Pushing...';
          else if (data.pushState.state === 'error') {
            psPill.textContent = '⚠️ Push-Fehler';
            psPill.title = data.pushState.error || '';
          }
          statusBar.appendChild(psPill);
        }
      }

      if (data.isOwnRepo) {
        const autoLbl = document.createElement('label');
        autoLbl.className = 'ed-git-auto-row';
        autoLbl.title = 'Speichert beim Auto-Save automatisch einen Git-Snapshot (max. alle 30s) sowie sofort bei Ctrl+S';
        const autoChk = document.createElement('input');
        autoChk.type = 'checkbox';
        autoChk.id = 'git-autosnapshot-chk';
        autoChk.checked = autoGitSnapshot;
        autoChk.addEventListener('change', () => {
          autoGitSnapshot = autoChk.checked;
          try { localStorage.setItem(AUTO_GIT_KEY, autoGitSnapshot ? '1' : '0'); } catch (_) {}
          showToast(autoGitSnapshot ? 'Git Auto-Snapshot aktiviert ✓' : 'Git Auto-Snapshot pausiert');
        });
        const autoTxt = document.createElement('span');
        autoTxt.textContent = 'Auto-Snapshot';
        autoLbl.append(autoChk, autoTxt);
        statusBar.appendChild(autoLbl);

        if (data.hasRemote) {
          const apLbl = document.createElement('label');
          apLbl.className = 'ed-git-auto-row';
          apLbl.title = 'Pusht nach jedem Snapshot automatisch im Hintergrund (wie PowerPoint Cloud-Sync)';
          const apChk = document.createElement('input');
          apChk.type = 'checkbox';
          apChk.id = 'git-autopush-chk';
          apChk.checked = autoPushEnabled;
          apChk.addEventListener('change', () => {
            autoPushEnabled = apChk.checked;
            try { localStorage.setItem(AUTO_PUSH_KEY, autoPushEnabled ? '1' : '0'); } catch (_) {}
            showToast(autoPushEnabled ? 'Auto-Push (Cloud-Sync) aktiviert ✓' : 'Auto-Push deaktiviert');
          });
          const apTxt = document.createElement('span');
          apTxt.textContent = '☁️ Auto-Push';
          apLbl.append(apChk, apTxt);
          statusBar.appendChild(apLbl);
        }
      }
      body.appendChild(statusBar);

      // Branch Management Bar
      const branches = Array.isArray(data.branches) && data.branches.length
        ? data.branches
        : (data.branch ? [{ name: data.branch, current: true }] : []);

      const branchBar = document.createElement('div');
      branchBar.className = 'ed-git-branch-bar';

      const branchSelect = document.createElement('select');
      branchSelect.id = 'git-branch-select';
      branchSelect.className = 'ed-select';
      branchSelect.title = 'Aktiven Git-Branch wechseln';
      branches.forEach((b) => {
        const opt = document.createElement('option');
        opt.value = b.name;
        opt.textContent = `${b.current ? '● ' : ''}${b.name}${b.shortHash ? ' (' + b.shortHash + ')' : ''}`;
        if (b.current || b.name === data.branch) opt.selected = true;
        branchSelect.appendChild(opt);
      });
      branchSelect.addEventListener('change', () => {
        if (branchSelect.value && branchSelect.value !== data.branch) {
          switchBranch(branchSelect.value);
        }
      });

      const newBranchInput = document.createElement('input');
      newBranchInput.type = 'text';
      newBranchInput.id = 'git-new-branch-input';
      newBranchInput.className = 'ed-input';
      newBranchInput.placeholder = 'Neuer Branch-Name (z.B. variante-b)';

      const newBranchBtn = document.createElement('button');
      newBranchBtn.type = 'button';
      newBranchBtn.id = 'git-new-branch-btn';
      newBranchBtn.className = 'ed-btn';
      newBranchBtn.textContent = '+ Neuer Branch';

      const createNewBranch = async () => {
        const name = newBranchInput.value.trim();
        if (!name) {
          showToast('Bitte einen Branch-Namen eingeben');
          return;
        }
        newBranchBtn.disabled = true;
        try {
          syncCanvasToSlide(slideHasEditor);
          const res = await fetch('/__git', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'branch-create', name, checkout: true, spec })
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || json.ok === false) {
            showToast(`Branch-Erstellung fehlgeschlagen: ${json.error || res.status}`, 3500);
            newBranchBtn.disabled = false;
            return;
          }
          showToast(`Branch "${name}" erstellt & aktiviert ✓`);
          renderGitBody(json);
        } catch (err) {
          showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
          newBranchBtn.disabled = false;
        }
      };

      newBranchBtn.addEventListener('click', createNewBranch);
      newBranchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          createNewBranch();
        }
      });

      branchBar.append(branchSelect, newBranchInput, newBranchBtn);
      body.appendChild(branchBar);

      if (branches.length >= 1) {
        const chipsWrap = document.createElement('div');
        chipsWrap.className = 'ed-git-branch-chips';
        branches.forEach((b) => {
          const chip = document.createElement('div');
          chip.className = 'ed-git-branch-chip' + (b.current ? ' current' : '');
          chip.dataset.branchName = b.name;

          const nameSpan = document.createElement('span');
          nameSpan.textContent = `⎇ ${b.name}`;
          chip.appendChild(nameSpan);

          if (!b.current) {
            const swBtn = document.createElement('button');
            swBtn.type = 'button';
            swBtn.className = 'ed-btn ed-btn-xs ed-git-switch-btn';
            swBtn.dataset.switchBranch = b.name;
            swBtn.textContent = 'Wechseln';
            swBtn.addEventListener('click', () => switchBranch(b.name));

            const cmpBtn = document.createElement('button');
            cmpBtn.type = 'button';
            cmpBtn.className = 'ed-btn ed-btn-xs ed-git-compare-btn';
            cmpBtn.dataset.compareBranch = b.name;
            cmpBtn.title = `Folien-Diff mit "${b.name}" vor dem Merge pruefen`;
            cmpBtn.textContent = '🔍 Diff';
            cmpBtn.addEventListener('click', () => openBranchCompareView(b.name));

            const mgBtn = document.createElement('button');
            mgBtn.type = 'button';
            mgBtn.className = 'ed-btn ed-btn-xs ed-git-merge-btn';
            mgBtn.dataset.mergeBranch = b.name;
            mgBtn.title = `Branch "${b.name}" in "${data.branch}" zusammenführen`;
            mgBtn.textContent = 'Mergen';
            mgBtn.addEventListener('click', () => mergeBranchIntoCurrent(b.name));

            chip.append(swBtn, cmpBtn, mgBtn);
          }
          chipsWrap.appendChild(chip);
        });
        const remoteList = Array.isArray(data.remoteBranches) ? data.remoteBranches : [];
        remoteList.forEach((rb) => {
          const chip = document.createElement('div');
          chip.className = 'ed-git-branch-chip';
          chip.dataset.branchName = rb;
          const nameSpan = document.createElement('span');
          nameSpan.textContent = `☁️ ${rb}`;
          const cmpBtn = document.createElement('button');
          cmpBtn.type = 'button';
          cmpBtn.className = 'ed-btn ed-btn-xs ed-git-compare-btn';
          cmpBtn.dataset.compareBranch = rb;
          cmpBtn.textContent = '🔍 Diff';
          cmpBtn.addEventListener('click', () => openBranchCompareView(rb));
          const mgBtn = document.createElement('button');
          mgBtn.type = 'button';
          mgBtn.className = 'ed-btn ed-btn-xs ed-git-merge-btn';
          mgBtn.dataset.mergeBranch = rb;
          mgBtn.textContent = 'Mergen';
          mgBtn.addEventListener('click', () => mergeBranchIntoCurrent(rb));
          chip.append(nameSpan, cmpBtn, mgBtn);
          chipsWrap.appendChild(chip);
        });
        body.appendChild(chipsWrap);

        const diffHost = document.createElement('div');
        diffHost.id = 'git-branch-diff-host';
        body.appendChild(diffHost);
      }

      async function openBranchCompareView(targetBranch) {
        const diffHost = body.querySelector('#git-branch-diff-host');
        if (!diffHost) return;
        diffHost.innerHTML = '<div style="padding:8px;font-size:12px;color:#94a3b8;">Vergleiche Folien mit ' + targetBranch + '...</div>';
        try {
          const r = await fetch('/__git', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'branch-compare', name: targetBranch })
          });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.ok || !j.diff) {
            diffHost.innerHTML = `<div style="padding:8px;font-size:12px;color:#f87171;">Vergleich fehlgeschlagen: ${j.error || r.status}</div>`;
            return;
          }
          const d = j.diff;
          diffHost.innerHTML = '';
          const box = document.createElement('div');
          box.style.cssText = 'margin:6px 0 10px;padding:10px;border-radius:8px;background:#09101f;border:1px solid #334155;display:flex;flex-direction:column;gap:6px;';
          const hdr = document.createElement('div');
          hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;color:#f8fafc;';
          hdr.textContent = `Folien-Diff: ${targetBranch} -> ${data.branch || 'HEAD'} (+${d.added.length} neu, ~${d.updated.length} geändert, ${d.conflicts.length} Konflikte)`;
          box.appendChild(hdr);

          d.added.forEach((it) => {
            const row = document.createElement('div');
            row.style.cssText = 'font-size:11.5px;color:#4ade80;';
            row.textContent = `+ Neu: ${it.topic} / ${it.title} (${it.modulesCount} Module)`;
            box.appendChild(row);
          });
          d.updated.forEach((it) => {
            const row = document.createElement('div');
            row.style.cssText = 'font-size:11.5px;color:#fbbf24;';
            row.textContent = `~ Geändert: ${it.topic} / ${it.title} (${it.ourModules} -> ${it.theirModules} Module)`;
            box.appendChild(row);
          });

          const conflictChoices = {};
          d.conflicts.forEach((it) => {
            conflictChoices[it.key] = 'keep-both';
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:11.5px;color:#f87171;';
            const lbl = document.createElement('span');
            lbl.style.flex = '1';
            lbl.textContent = `! Konflikt: ${it.topic} / ${it.title}`;
            const sel = document.createElement('select');
            sel.className = 'ed-select';
            sel.style.cssText = 'width:auto;padding:2px 6px;font-size:11px;';
            [
              ['keep-both', 'Beide behalten (Team-Version)'],
              ['theirs', 'Team-Version nehmen'],
              ['ours', 'Meine behalten']
            ].forEach(([val, txt]) => {
              const o = document.createElement('option');
              o.value = val;
              o.textContent = txt;
              sel.appendChild(o);
            });
            sel.addEventListener('change', () => { conflictChoices[it.key] = sel.value; });
            row.append(lbl, sel);
            box.appendChild(row);
          });

          if (!d.added.length && !d.updated.length && !d.conflicts.length) {
            const eq = document.createElement('div');
            eq.style.cssText = 'font-size:11.5px;color:#94a3b8;';
            eq.textContent = 'Keine Folien-Unterschiede gefunden.';
            box.appendChild(eq);
          }

          const actRow = document.createElement('div');
          actRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:4px;';
          const closeDiff = document.createElement('button');
          closeDiff.type = 'button';
          closeDiff.className = 'ed-btn ed-btn-xs';
          closeDiff.textContent = 'Schließen';
          closeDiff.addEventListener('click', () => { diffHost.innerHTML = ''; });
          const doMerge = document.createElement('button');
          doMerge.type = 'button';
          doMerge.className = 'ed-btn ed-btn-xs ed-primary';
          doMerge.textContent = '✓ Jetzt zusammenführen';
          doMerge.addEventListener('click', () => mergeBranchIntoCurrent(targetBranch, conflictChoices));
          actRow.append(closeDiff, doMerge);
          box.appendChild(actRow);
          diffHost.appendChild(box);
        } catch (err) {
          diffHost.innerHTML = `<div style="padding:8px;font-size:12px;color:#f87171;">Fehler: ${err.message}</div>`;
        }
      }

      const commitRow = document.createElement('div');
      commitRow.className = 'ed-git-commit-row';
      const msgInput = document.createElement('input');
      msgInput.type = 'text';
      msgInput.id = 'git-commit-msg';
      msgInput.className = 'ed-input';
      msgInput.placeholder = 'Snapshot-Nachricht';

      const commitBtn = document.createElement('button');
      commitBtn.type = 'button';
      commitBtn.id = 'git-commit-btn';
      commitBtn.className = 'ed-btn ed-primary';
      commitBtn.textContent = 'Git-Snapshot speichern';

      const submitCommit = async () => {
        const message = msgInput.value.trim() || 'ShowKit Snapshot';
        commitBtn.disabled = true;
        commitBtn.textContent = 'Speichere...';
        try {
          syncCanvasToSlide(slideHasEditor);
          clearTimeout(autoSaveTimer);
          autoSaveTimer = null;
          const res = await fetch('/__git', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'commit', message, spec })
          });
          const json = await res.json().catch(() => ({}));
          if (!res.ok || json.ok === false) {
            showToast(`Git-Snapshot fehlgeschlagen: ${json.error || res.status}`, 3500);
            commitBtn.disabled = false;
            commitBtn.textContent = 'Git-Snapshot speichern';
            return;
          }
          editSeq += 1;
          setDirty(false);
          if (json.noChanges) {
            showToast(json.message || 'Keine Änderungen zum Speichern');
          } else {
            showToast(`Snapshot ${json.shortHash || ''} gespeichert ✓`.trim());
          }
          renderGitBody(json);
        } catch (err) {
          showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
          commitBtn.disabled = false;
          commitBtn.textContent = 'Git-Snapshot speichern';
        }
      };

      commitBtn.addEventListener('click', submitCommit);
      msgInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitCommit();
        }
      });
      commitRow.append(msgInput, commitBtn);
      body.appendChild(commitRow);

      const graphWrap = document.createElement('div');
      graphWrap.className = 'ed-git-graph-wrap';

      const list = document.createElement('div');
      list.className = 'ed-git-list';
      const commits = Array.isArray(data.commits) ? data.commits : [];
      if (!commits.length) {
        const empty = document.createElement('div');
        empty.className = 'ed-git-empty';
        empty.textContent = 'Noch keine Git-Commits für dieses Deck vorhanden.';
        list.appendChild(empty);
        graphWrap.appendChild(list);
      } else {
        const rail = document.createElement('div');
        rail.className = 'ed-git-graph-rail';
        rail.appendChild(buildGitGraphSvg(commits));
        graphWrap.appendChild(rail);

        commits.forEach((c) => {
          const item = document.createElement('div');
          item.className = 'ed-git-item';

          const meta = document.createElement('div');
          meta.className = 'ed-git-meta';

          const subjRow = document.createElement('div');
          subjRow.className = 'ed-git-subj-row';

          const refs = Array.isArray(c.refs) ? c.refs : [];
          refs.forEach((refText) => {
            const refBadge = document.createElement('span');
            refBadge.className = 'ed-git-ref-badge' + (refText.includes('HEAD') ? ' head' : '');
            refBadge.textContent = refText;
            subjRow.appendChild(refBadge);
          });

          const subj = document.createElement('div');
          subj.className = 'ed-git-subj';
          subj.textContent = c.subject || '(Ohne Nachricht)';
          subjRow.appendChild(subj);

          const sub = document.createElement('div');
          sub.className = 'ed-git-sub';
          const hashBadge = document.createElement('span');
          hashBadge.className = 'ed-git-hash';
          hashBadge.textContent = c.shortHash || (c.hash || '').slice(0, 7);
          sub.appendChild(hashBadge);

          if (c.author) {
            const authorEl = document.createElement('span');
            authorEl.textContent = c.author;
            sub.appendChild(authorEl);
          }
          if (c.date) {
            const dateEl = document.createElement('span');
            dateEl.textContent = formatGitDate(c.date);
            sub.appendChild(dateEl);
          }

          meta.append(subjRow, sub);

          const actGroup = document.createElement('div');
          actGroup.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';

          const diffBtn = document.createElement('button');
          diffBtn.type = 'button';
          diffBtn.className = 'ed-btn ed-btn-sm';
          diffBtn.dataset.diffHash = c.hash;
          diffBtn.textContent = 'Diff';
          let diffBox = null;
          diffBtn.addEventListener('click', async () => {
            if (diffBox) { diffBox.remove(); diffBox = null; return; }
            diffBtn.disabled = true;
            try {
              const r = await fetch('/__git', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'diff', hash: c.hash })
              });
              const dj = await r.json().catch(() => ({}));
              diffBtn.disabled = false;
              if (!r.ok || dj.ok === false) { showToast(`Diff-Fehler: ${dj.error || r.status}`, 3000); return; }
              diffBox = document.createElement('div');
              diffBox.className = 'ed-git-diff-box';
              diffBox.style.cssText = 'margin:4px 0 8px 12px;padding:8px 10px;border-radius:8px;background:var(--ui-bg,#070d1a);border:1px solid var(--ui-border-strong,#334155);font-size:11.5px;display:flex;flex-direction:column;gap:4px;';
              const sum = dj.summary || {};
              const headLine = document.createElement('div');
              headLine.style.fontWeight = '700';
              headLine.textContent = `+${sum.addedSlides || 0} / ~${sum.changedSlides || 0} / -${sum.removedSlides || 0} Folien`;
              diffBox.appendChild(headLine);
              const dItems = Array.isArray(dj.items) ? dj.items : [];
              if (!dItems.length) {
                const noDiff = document.createElement('div');
                noDiff.style.color = 'var(--ui-muted,#94a3b8)';
                noDiff.textContent = 'Keine Unterschiede zum aktuellen Stand.';
                diffBox.appendChild(noDiff);
              } else {
                dItems.slice(0, 8).forEach((it) => {
                  const row = document.createElement('div');
                  row.textContent = `${it.label}${it.detail ? ' (' + it.detail + ')' : ''}`;
                  diffBox.appendChild(row);
                });
              }
              item.insertAdjacentElement('afterend', diffBox);
            } catch (_) {
              diffBtn.disabled = false;
            }
          });

          const restoreBtn = document.createElement('button');
          restoreBtn.type = 'button';
          restoreBtn.className = 'ed-btn ed-btn-sm';
          restoreBtn.dataset.restoreHash = c.hash;
          restoreBtn.textContent = 'Wiederherstellen';
          restoreBtn.addEventListener('click', async () => {
            restoreBtn.disabled = true;
            restoreBtn.textContent = 'Lädt...';
            try {
              const res = await fetch('/__git', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action: 'restore', hash: c.hash })
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok || json.ok === false || !json.spec) {
                showToast(`Wiederherstellen fehlgeschlagen: ${json.error || res.status}`, 3500);
                restoreBtn.disabled = false;
                restoreBtn.textContent = 'Wiederherstellen';
                return;
              }
              closeGitModal();
              await applyLoadedSpec(json.spec);
              showToast(`Version ${c.shortHash || (c.hash || '').slice(0, 7)} wiederhergestellt ✓`);
            } catch (err) {
              showToast(`Git-Fehler: ${err.message || 'Unbekannt'}`, 3500);
              restoreBtn.disabled = false;
              restoreBtn.textContent = 'Wiederherstellen';
            }
          });

          actGroup.append(diffBtn, restoreBtn);
          item.append(meta, actGroup);
          list.appendChild(item);
        });
        graphWrap.appendChild(list);
      }
      body.appendChild(graphWrap);
    };

    const loadGitStatus = () => {
      if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
        renderGitEmpty(
          'Kein Git-Repository erkannt',
          'Git-Versionierung erfordert den ShowKit Dev-Server.'
        );
        return;
      }

      body.innerHTML = '<div class="ed-git-empty">Lade Git-Verlauf...</div>';
      fetch('/__git')
        .then(async (res) => {
          const json = await res.json().catch(() => ({}));
          if (!gitModalEl.classList.contains('open')) return;
          if (res.status === 404) {
            const origin = window.location?.origin || 'http://127.0.0.1:4173';
            renderGitEmpty(
              'Git-Endpunkt nicht verfügbar (404)',
              `Unter ${origin} läuft noch eine ältere Server-Instanz oder ein statischer Datei-Server ohne /__git (oder ein neuer Start ist auf einen anderen Port 4174+ ausgewichen). Alte Server im Terminal beenden und neu starten:`,
              {
                codeText: 'pkill -f "showkit-dev.js"; npm run studio',
                onRetry: loadGitStatus
              }
            );
            return;
          }
          if (!res.ok || json.ok === false) {
            renderGitEmpty(
              'Kein Git-Repository erkannt',
              json.error || `Git-Status nicht verfügbar (${res.status}).`,
              { canInit: false, onRetry: loadGitStatus }
            );
            return;
          }
          renderGitBody(json);
        })
        .catch(() => {
          if (!gitModalEl.classList.contains('open')) return;
          renderGitEmpty(
            'Kein Git-Repository erkannt',
            'Der Git-Endpunkt konnte nicht erreicht werden.',
            { onRetry: loadGitStatus }
          );
        });
    };

    loadGitStatus();
  }

  function openHelpModal() {
    closePopups();
    closeAllDialogs();
    if (!helpModalEl) return;

    const modal = document.createElement('div');
    modal.className = 'ed-help-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Tastenkürzel & Bedienung';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'help-modal-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeHelpModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    const list = document.createElement('div');
    list.className = 'ed-help-list';

    const shortcuts = [
      ['Ctrl / Cmd + K', 'Befehlspalette öffnen (Folien, Bausteine, Export)'],
      ['Ctrl / Cmd + Shift + F', 'Deck-weites Suchen & Ersetzen'],
      ['Ctrl / Cmd + S', 'Deck speichern'],
      ['Ctrl / Cmd + Z', 'Rückgängig (Undo)'],
      ['Ctrl / Cmd + Shift + Z', 'Wiederherstellen (Redo)'],
      ['Ctrl / Cmd + C / V', 'Ausgewähltes Modul kopieren / einfügen'],
      ['Ctrl / Cmd + D', 'Ausgewähltes Modul duplizieren'],
      ['Entf / Backspace', 'Ausgewähltes Modul löschen'],
      ['Pfeiltasten (+ Shift)', 'Modul um 1 px (oder 10 px) verschieben'],
      ['G / S / F', 'Raster / Einrasten / Bühne einpassen'],
      ['P / R', 'Split-Vorschau / Referentenansicht (Presenter Mode)'],
      ['T', 'Folienvorlagen öffnen'],
      ['H', 'Startbildschirm (Neue Präsentation & Dokumente)'],
      ['Doppelklick auf Text / Titel', 'Direkt auf der Live-Folie bearbeiten'],
      ['?', 'Diese Tastenkürzel anzeigen'],
      ['Esc', 'Dialog oder Auswahl schließen']
    ];

    shortcuts.forEach(([keyLabel, descText]) => {
      const row = document.createElement('div');
      row.className = 'ed-help-row';
      const k = document.createElement('span');
      k.className = 'ed-help-key';
      k.textContent = keyLabel;
      const d = document.createElement('span');
      d.className = 'ed-help-desc';
      d.textContent = descText;
      row.append(k, d);
      list.appendChild(row);
    });

    body.appendChild(list);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    helpModalEl.innerHTML = '';
    helpModalEl.appendChild(modal);
    helpModalEl.onclick = (e) => {
      if (e.target === helpModalEl) closeHelpModal();
    };
    helpModalEl.classList.add('open');
    helpModalEl.setAttribute('aria-hidden', 'false');
  }

  function openCommandPaletteModal() {
    closePopups();
    closeAllDialogs();
    if (!cmdPaletteModalEl) return;

    syncCanvasToSlide(slideHasEditor);
    const actions = [];
    (spec.topics || []).forEach((t, ti) => {
      (t.slides || []).forEach((sl, si) => {
        actions.push({
          id: `go:${ti}:${si}`,
          category: 'Folie',
          title: `Gehe zu: ${t.name || `Thema ${ti + 1}`} / ${sl.title || `Folie ${si + 1}`}`,
          keywords: `${t.name || ''} ${sl.title || ''} slide ${si + 1}`,
          run: () => selectSlide(ti, si)
        });
      });
    });
    MODULE_KINDS.forEach((kind) => {
      actions.push({
        id: `add:${kind}`,
        category: 'Baustein',
        title: `Einfügen: ${MODULE_NAMES[kind] || kind}`,
        keywords: `${kind} ${MODULE_NAMES[kind] || ''}`,
        run: () => addModuleAt(kind)
      });
    });
    actions.push(
      { id: 'act:template', category: 'Aktion', title: 'Folienvorlage anwenden (T)', keywords: 'template vorlage', run: () => openTemplateModal() },
      {
        id: 'act:gallery',
        category: 'Aktion',
        title: 'Diagramm-Galerie öffnen (17 Typen)',
        keywords: 'chart diagramm plot galerie',
        run: () => openChartGalleryModal({
          mode: 'insert',
          onSelect: (k, c) => addModuleAt('chart', undefined, undefined, { kind: k, cfg: c, legend: [] })
        })
      },
      {
        id: 'act:master',
        category: 'Aktion',
        title: 'Master & Branding bearbeiten (Foliennummern, Logo, Footer)',
        keywords: 'master branding footer logo seitenzahl',
        run: () => { inspectorTab = 'deck'; refreshInspectorPanel(); }
      },
      { id: 'act:find', category: 'Aktion', title: 'Suchen & Ersetzen im gesamten Deck (Cmd+Shift+F)', keywords: 'find replace suchen ersetzen', run: () => openFindReplaceModal() },
      { id: 'act:deck-lint', category: 'Qualität', title: 'Deck-Check starten (Layout, Kontrast, Lesbarkeit, Platzhalter)', keywords: 'lint check pruefen kontrast overflow qualitaet preflight', run: () => openDeckLintModal() },
      { id: 'act:md-import', category: 'Import', title: 'Importieren: Datei / Text (XLSX, PPTX, JSON, Markdown, CSV, HTML)', keywords: 'import json markdown md csv tsv html xlsx excel pptx powerpoint deck', run: () => openMdImportModal('auto', 'text') },
      { id: 'act:deck-import', category: 'Import', title: 'Folien aus anderem Deck importieren (Deck-Picker)', keywords: 'import deck picker folien kapitel anderes deck uebernehmen', run: () => openMdImportModal('auto', 'deck') },
      { id: 'act:images-import', category: 'Import', title: 'Bilder-Stapel importieren (Galerie oder 1 Bild pro Folie)', keywords: 'import bilder fotos images galerie stapel multi', run: () => openMdImportModal('auto', 'images') },
      { id: 'act:media-library', category: 'Medien', title: 'Medien-Galerie öffnen (Deck & Globale Bibliothek)', keywords: 'medien galerie bilder videos assets bibliothek global logo', run: () => switchLeftTab('media') },
      { id: 'act:fav-panel', category: 'Favoriten', title: 'Favoriten-Folien öffnen (global)', keywords: 'favorit favoriten vorlage folie global wiederverwenden', run: () => switchLeftTab('favorites') },
      { id: 'act:fav-save', category: 'Favoriten', title: 'Favorit: Aktuelle Folie global speichern', keywords: 'favorit speichern global vorlage', run: () => saveCurrentSlideAsCustomTemplate() },
      ...customTemplates.slice(0, 15).map((fav) => ({
        id: `fav:${fav.id}`,
        category: 'Favorit',
        title: `Favorit einfügen: ${fav.name}`,
        keywords: `favorit einfuegen ${fav.name} ${fav.category || ''}`,
        run: () => insertTemplateSlide(fav.id, false)
      })),
      ...STUDIO_UI_THEMES.map((ut) => ({
        id: `act:ui-theme:${ut.id}`,
        category: 'Studio-UI',
        title: `UI-Theme: ${ut.name}`,
        keywords: `ui theme studio oberflaeche ${ut.id} ${ut.name}`,
        run: () => {
          uiThemePref.modeId = ut.id;
          saveStudioUiThemePref(ut.id, uiThemePref.customAccent);
          syncStudioUiTheme();
          showToast(`Studio-UI: ${ut.name}`);
        }
      })),
      ...STUDIO_UI_DYNAMIC_MODES.map((dm) => ({
        id: `act:ui-theme:${dm.id}`,
        category: 'Studio-UI',
        title: `UI-Theme: ${dm.name}`,
        keywords: `ui theme studio oberflaeche ${dm.id} ${dm.name}`,
        run: () => {
          uiThemePref.modeId = dm.id;
          saveStudioUiThemePref(dm.id, uiThemePref.customAccent);
          syncStudioUiTheme();
          showToast(`Studio-UI: ${dm.name}`);
        }
      })),
      { id: 'act:json-import', category: 'Import', title: 'JSON / LLM-Codeblock importieren (mit Auto-Repair)', keywords: 'json spec deck folie modul llm repair daten import', run: () => openMdImportModal('json', 'text') },
      { id: 'act:csv-import', category: 'Import', title: 'CSV / Excel-Tabelle als Modul oder Daten-Folie importieren', keywords: 'csv tsv excel xlsx tabelle diagramm import', run: () => openMdImportModal('csv', 'text') },
      { id: 'act:html-import', category: 'Import', title: 'ShowKit HTML-Export (.html) re-importieren', keywords: 'html reimport showkit spec import', run: () => openMdImportModal('html', 'text') },
      { id: 'act:present', category: 'Aktion', title: 'Präsentieren im Browser starten', keywords: 'present play fullscreen', run: () => root.querySelector('#btn-present')?.click() },
      { id: 'act:presenter', category: 'Aktion', title: 'Referentenansicht öffnen (R)', keywords: 'presenter referent timer notizen', run: () => previewCtrl.openModal('presenter') },
      { id: 'act:save', category: 'Aktion', title: 'Deck speichern (Cmd+S)', keywords: 'save speichern', run: () => saveDeck() },
      { id: 'act:export-html', category: 'Export', title: 'Export: HTML (Single-File)', keywords: 'export html', run: () => root.querySelector('[data-fmt="html"]')?.click() },
      { id: 'act:export-pdf', category: 'Export', title: 'Export: 16:9 PDF', keywords: 'export pdf drucken', run: () => root.querySelector('[data-fmt="pdf"]')?.click() },
      { id: 'act:export-pdf-notes', category: 'Export', title: 'Export: PDF Handout (Folien + Sprechernotizen, A4)', keywords: 'export pdf handout notizen drucken a4', run: () => root.querySelector('[data-fmt="pdf-notes"]')?.click() },
      { id: 'act:export-pdf-grid4', category: 'Export', title: 'Export: PDF Handout (4er-Übersicht, A4 Querformat)', keywords: 'export pdf handout 4er uebersicht grid drucken', run: () => root.querySelector('[data-fmt="pdf-grid4"]')?.click() },
      { id: 'act:group-sel', category: 'Bearbeiten', title: 'Auswahl gruppieren / Gruppe aufheben', keywords: 'gruppe gruppieren entgruppieren group cmd+g', run: () => toggleGroupSelection('auto') },
      { id: 'act:save-snippet', category: 'Bearbeiten', title: 'Auswahl als wiederverwendbares Snippet speichern', keywords: 'snippet block vorlage speichern wiederverwenden', run: () => promptSaveSelectionAsSnippet() },
      { id: 'act:merge-charts', category: 'Diagramme', title: '2 Diagramme auf Folie zu Kombi-Chart zusammenführen', keywords: 'chart diagramm combo kombinieren zusammenfuehren merge', run: () => mergeChartsOnSlide() },
      { id: 'act:export-pptx', category: 'Export', title: 'Export: PowerPoint PPTX', keywords: 'export pptx powerpoint', run: () => root.querySelector('[data-fmt="pptx"]')?.click() },
      { id: 'act:export-png', category: 'Export', title: 'Export: Aktuelle Folie als PNG (.png)', keywords: 'export png bild screenshot folie', run: () => exportFormat('png') },
      { id: 'act:export-json', category: 'Export', title: 'Export: Deck-Spec JSON (.json)', keywords: 'export json spec', run: () => root.querySelector('[data-fmt="json"]')?.click() },
      { id: 'act:export-json-portable', category: 'Export', title: 'Export: Deck-Spec JSON portabel (inkl. eingebetteter Bilder)', keywords: 'export json portabel bilder base64 backup assets', run: () => exportFormat('json-portable') },
      { id: 'act:export-select', category: 'Export', title: 'Export: Folien-Auswahl exportieren (HTML, PDF, PPTX, PNG, JSON)', keywords: 'export auswahl folien selektiv teil deck pdf html pptx png', run: () => openSelectiveExportModal() }
    );
    getAllDeckThemes().forEach((th) => {
      actions.push({
        id: 'theme:' + th.id,
        category: 'Theme',
        title: `Design-Theme: ${(th.isCustom ? '\u2605 ' : '') + th.name}`,
        keywords: `theme farbe design muster struktur ${th.id} ${th.name} ${th.description}`,
        run: () => applyThemePresetById(th.id)
      });
    });
    THEME_DESIGN_STYLES.forEach((meta) => {
      actions.push({
        id: 'design-style:' + meta.id,
        category: 'Design-Stil',
        title: `Design-Stil: ${meta.name || meta.id}`,
        keywords: `design style stil architektur ${meta.id} ${meta.name || ''} ${meta.description || ''}`,
        run: () => {
          runDeckUndoable(`Design-Stil: ${meta.name || meta.id}`, () => {
            if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
            spec.theme.designStyle = meta.id;
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
            syncDeckThemeUi();
          });
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
        }
      });
    });
    THEME_HEADER_STYLES.forEach((meta) => {
      actions.push({
        id: 'header-style:' + meta.id,
        category: 'Header-Stil',
        title: `Folien-Header: ${meta.name || meta.id}`,
        keywords: `header stil ueberschrift ${meta.id} ${meta.name || ''}`,
        run: () => {
          runDeckUndoable(`Header-Stil: ${meta.name || meta.id}`, () => {
            if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
            spec.theme.headerStyle = meta.id;
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
            syncDeckThemeUi();
          });
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
        }
      });
    });
    THEME_PATTERNS.forEach((pat) => {
      actions.push({
        id: 'pattern:' + pat.id,
        category: 'Struktur',
        title: `Hintergrund-Struktur: ${pat.name}`,
        keywords: `muster struktur kacheln punkte raster pattern ${pat.id} ${pat.name}`,
        run: () => {
          runDeckUndoable(`Struktur: ${pat.name}`, () => {
            if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
            spec.theme.pattern = pat.id;
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
          });
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
          showToast(`Struktur "${pat.name}" aktiv ✓`);
        }
      });
    });
    THEME_FONT_PRESETS.forEach((fp) => {
      actions.push({
        id: 'font:' + fp.id,
        category: 'Typografie',
        title: `Schriftart: ${fp.name}`,
        keywords: `font schrift typografie ${fp.id} ${fp.name} ${fp.description}`,
        run: () => {
          runDeckUndoable(`Schriftart: ${fp.name}`, () => {
            if (!spec.theme || typeof spec.theme !== 'object') spec.theme = {};
            spec.theme.fontPreset = fp.id;
            canvasCtrl.updateThemeColors(resolveCanvasColors(spec.theme));
            canvasCtrl.updateSlideMeta?.({ theme: spec.theme });
          });
          setDirty(true);
          refreshOutlinePanel();
          refreshInspectorPanel();
          previewCtrl.refresh();
          showToast(`Schriftart "${fp.name}" aktiv ✓`);
        }
      });
    });

    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-cmd-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Befehlspalette (Cmd / Ctrl + K)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'cmd-palette-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeCommandPaletteModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.id = 'cmd-palette-input';
    searchInp.className = 'ed-cmd-search';
    searchInp.placeholder = 'Folie, Baustein, Master, Export oder Befehl eingeben...';

    const listEl = document.createElement('div');
    listEl.id = 'cmd-palette-list';
    listEl.className = 'ed-cmd-list';

    let activeIdx = 0;
    let filtered = actions.slice();

    const runAction = (act) => {
      if (!act) return;
      closeCommandPaletteModal();
      act.run();
    };

    const renderList = () => {
      filtered = filterCommandActions(actions, searchInp.value);
      if (activeIdx >= filtered.length) activeIdx = Math.max(0, filtered.length - 1);
      listEl.innerHTML = '';
      if (!filtered.length) {
        listEl.innerHTML = '<div class="ed-git-empty">Keine passenden Befehle gefunden.</div>';
        return;
      }
      filtered.slice(0, 40).forEach((act, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ed-cmd-item' + (idx === activeIdx ? ' active' : '');
        btn.dataset.cmdId = act.id;
        const lbl = document.createElement('span');
        lbl.textContent = act.title;
        const cat = document.createElement('span');
        cat.className = 'ed-cmd-cat';
        cat.textContent = act.category;
        btn.append(lbl, cat);
        btn.addEventListener('click', () => runAction(act));
        listEl.appendChild(btn);
      });
    };

    searchInp.addEventListener('input', () => {
      activeIdx = 0;
      renderList();
    });
    searchInp.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        if (filtered.length) {
          activeIdx = (activeIdx + 1) % Math.min(filtered.length, 40);
          renderList();
        }
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const lim = Math.min(filtered.length, 40);
        if (lim) {
          activeIdx = (activeIdx - 1 + lim) % lim;
          renderList();
        }
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        runAction(filtered[activeIdx] || filtered[0]);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeCommandPaletteModal();
      }
    });

    body.append(searchInp, listEl);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    cmdPaletteModalEl.innerHTML = '';
    cmdPaletteModalEl.appendChild(modal);
    cmdPaletteModalEl.onclick = (e) => {
      if (e.target === cmdPaletteModalEl) closeCommandPaletteModal();
    };
    cmdPaletteModalEl.classList.add('open');
    cmdPaletteModalEl.setAttribute('aria-hidden', 'false');
    renderList();
    searchInp.focus();
  }

  function openFindReplaceModal() {
    closePopups();
    closeAllDialogs();
    if (!findReplaceModalEl) return;

    syncCanvasToSlide(slideHasEditor);
    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-find-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Deck-weites Suchen & Ersetzen (Cmd / Ctrl + Shift + F)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'find-replace-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeFindReplaceModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';

    const grid = document.createElement('div');
    grid.className = 'ed-find-grid';
    const findInp = document.createElement('input');
    findInp.type = 'text';
    findInp.id = 'find-query-input';
    findInp.className = 'ed-input';
    findInp.placeholder = 'Suchbegriff...';
    const repInp = document.createElement('input');
    repInp.type = 'text';
    repInp.id = 'find-replace-input';
    repInp.className = 'ed-input';
    repInp.placeholder = 'Ersetzen durch...';
    grid.append(findInp, repInp);

    const bar = document.createElement('div');
    bar.className = 'ed-find-bar';
    const caseLbl = document.createElement('label');
    caseLbl.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#cbd5e1;margin-right:auto;cursor:pointer;';
    const caseChk = document.createElement('input');
    caseChk.type = 'checkbox';
    caseChk.id = 'find-case-chk';
    caseLbl.append(caseChk, document.createTextNode('Groß-/Kleinschreibung'));

    const btnOne = document.createElement('button');
    btnOne.type = 'button';
    btnOne.id = 'btn-find-replace-one';
    btnOne.className = 'ed-btn ed-btn-sm';
    btnOne.textContent = 'Auswahl ersetzen';

    const btnAll = document.createElement('button');
    btnAll.type = 'button';
    btnAll.id = 'btn-find-replace-all';
    btnAll.className = 'ed-btn ed-btn-sm ed-primary';
    btnAll.textContent = 'Alle ersetzen';

    bar.append(caseLbl, btnOne, btnAll);

    const statusLine = document.createElement('div');
    statusLine.id = 'find-hits-status';
    statusLine.style.cssText = 'font-size:11.5px;color:#94a3b8;margin-bottom:8px;';

    const hitsEl = document.createElement('div');
    hitsEl.id = 'find-hits-list';
    hitsEl.className = 'ed-find-hits';

    let hits = [];
    let selectedHitIdx = 0;

    const renderHits = () => {
      const q = findInp.value;
      hits = findInDeckSpec(spec, q, { caseSensitive: caseChk.checked });
      if (selectedHitIdx >= hits.length) selectedHitIdx = Math.max(0, hits.length - 1);
      statusLine.textContent = q
        ? `${hits.length} ${hits.length === 1 ? 'Treffer' : 'Treffer'} im Deck gefunden`
        : 'Suchbegriff eingeben, um alle Folien, Module & Sprechernotizen zu durchsuchen.';
      hitsEl.innerHTML = '';
      hits.forEach((h, idx) => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'ed-find-hit' + (idx === selectedHitIdx ? ' active' : '');
        const meta = document.createElement('div');
        meta.className = 'ed-find-hit-meta';
        meta.textContent = `${h.topicName} / ${h.slideTitle} (${h.label})`;
        const snip = document.createElement('div');
        snip.textContent = h.snippet;
        row.append(meta, snip);
        row.addEventListener('click', () => {
          selectedHitIdx = idx;
          selectSlide(h.ti, h.si);
          renderHits();
        });
        hitsEl.appendChild(row);
      });
    };

    findInp.addEventListener('input', () => {
      selectedHitIdx = 0;
      renderHits();
    });
    caseChk.addEventListener('change', renderHits);

    btnOne.addEventListener('click', () => {
      if (!findInp.value || !hits.length) return;
      let res = { replacements: 0 };
      runDeckUndoable('Ersetzen', () => {
        res = replaceInDeckSpec(spec, findInp.value, repInp.value, {
          caseSensitive: caseChk.checked,
          targetIndex: selectedHitIdx
        });
        historyBySlide.clear();
        selectSlide(curTopic, curSlide);
        setDirty(true);
      });
      renderHits();
      showToast(`${res.replacements} Ersetzung durchgeführt`);
    });

    btnAll.addEventListener('click', () => {
      if (!findInp.value || !hits.length) return;
      let res = { replacements: 0 };
      runDeckUndoable('Alle ersetzen', () => {
        res = replaceInDeckSpec(spec, findInp.value, repInp.value, {
          caseSensitive: caseChk.checked
        });
        historyBySlide.clear();
        selectSlide(curTopic, curSlide);
        setDirty(true);
      });
      renderHits();
      showToast(`${res.replacements} Treffer im gesamten Deck ersetzt`);
    });

    body.append(grid, bar, statusLine, hitsEl);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    findReplaceModalEl.innerHTML = '';
    findReplaceModalEl.appendChild(modal);
    findReplaceModalEl.onclick = (e) => {
      if (e.target === findReplaceModalEl) closeFindReplaceModal();
    };
    findReplaceModalEl.classList.add('open');
    findReplaceModalEl.setAttribute('aria-hidden', 'false');
    renderHits();
    findInp.focus();
  }

  function collectLocalAssetSrcs(slidesOrMods) {
    const found = new Set();
    const walkMod = (m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string') {
        const s = m.src.trim();
        if (s.startsWith('assets/') || s.startsWith('./assets/')) found.add(m.src);
      }
      if (Array.isArray(m.modules)) m.modules.forEach(walkMod);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => (c?.modules || []).forEach(walkMod));
    };
    (Array.isArray(slidesOrMods) ? slidesOrMods : []).forEach((item) => {
      if (!item || typeof item !== 'object') return;
      if (Array.isArray(item.modules)) item.modules.forEach(walkMod);
      else walkMod(item);
    });
    return [...found];
  }

  function rewriteLocalAssetSrcs(slidesOrMods, mapping) {
    if (!mapping || typeof mapping !== 'object' || !Object.keys(mapping).length) return;
    const walkMod = (m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string' && mapping[m.src]) m.src = mapping[m.src];
      if (Array.isArray(m.modules)) m.modules.forEach(walkMod);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => (c?.modules || []).forEach(walkMod));
    };
    (Array.isArray(slidesOrMods) ? slidesOrMods : []).forEach((item) => {
      if (!item || typeof item !== 'object') return;
      if (Array.isArray(item.modules)) item.modules.forEach(walkMod);
      else walkMod(item);
    });
  }

  async function externalizeDataUriImagesInSpec(targetSpec) {
    if (!targetSpec || typeof targetSpec !== 'object') return targetSpec;
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') return targetSpec;
    const DATA_IMG_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml|gif);base64,/i;
    const targets = [];

    const collectTarget = (obj, prop, hintName) => {
      if (obj && typeof obj[prop] === 'string' && DATA_IMG_RE.test(obj[prop].trim())) {
        targets.push({ obj, prop, dataUrl: obj[prop].trim(), hintName: hintName || 'import-image' });
      }
    };
    if (targetSpec.master && typeof targetSpec.master === 'object') {
      collectTarget(targetSpec.master, 'logoSrc', 'logo');
      collectTarget(targetSpec.master, 'logo', 'logo');
    }
    const walkMod = (m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string') collectTarget(m, 'src', m.alt || m.caption || 'import-image');
      if (Array.isArray(m.modules)) m.modules.forEach(walkMod);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => (c?.modules || []).forEach(walkMod));
    };
    if (Array.isArray(targetSpec.topics)) {
      targetSpec.topics.forEach((t) => (t?.slides || []).forEach((s) => (s?.modules || []).forEach(walkMod)));
    } else if (Array.isArray(targetSpec.modules)) {
      targetSpec.modules.forEach(walkMod);
    } else if (Array.isArray(targetSpec)) {
      targetSpec.forEach((item) => {
        if (item && Array.isArray(item.modules)) item.modules.forEach(walkMod);
        else walkMod(item);
      });
    }

    if (!targets.length) return targetSpec;
    const uploadedCache = new Map();
    for (const t of targets) {
      if (uploadedCache.has(t.dataUrl)) {
        t.obj[t.prop] = uploadedCache.get(t.dataUrl);
        continue;
      }
      try {
        const resp = await fetch('/__assets/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: t.hintName, dataUrl: t.dataUrl })
        });
        const json = await resp.json().catch(() => ({}));
        if (resp.ok && json?.ok && json.src) {
          uploadedCache.set(t.dataUrl, json.src);
          t.obj[t.prop] = json.src;
        }
      } catch (_) {}
    }
    return targetSpec;
  }

  function insertImportedModulesOntoCurrentSlide(modList, label = 'Import') {
    if (!Array.isArray(modList) || !modList.length || !canvasCtrl) return 0;
    const addedIds = [];
    modList.forEach((rawMod) => {
      if (!rawMod || typeof rawMod !== 'object') return;
      const kind = rawMod.type;
      if (!kind || !MODULE_SIZES[kind]) return;
      const cloned = deepClone(rawMod);
      const ed = cloned._editor && typeof cloned._editor === 'object' ? cloned._editor : {};
      delete cloned.type;
      delete cloned._editor;
      const added = canvasCtrl.addModuleObject(kind, cloned, {
        x: typeof ed.x === 'number' ? ed.x : 48,
        y: typeof ed.y === 'number' ? ed.y : 96,
        w: typeof ed.w === 'number' ? ed.w : undefined,
        h: typeof ed.h === 'number' ? ed.h : undefined
      });
      if (added) addedIds.push(added.id);
    });
    if (addedIds.length > 1) canvasCtrl.selectModules?.(addedIds);
    if (addedIds.length > 0) {
      slideHasEditor = true;
      commitSlideHistory(true);
      refreshOutlinePanel();
      refreshInspectorPanel();
      showToast(`${addedIds.length} Modul(e) (${label}) auf aktueller Folie eingefügt ✓`);
    }
    return addedIds.length;
  }

  function insertSlidesAfterCurrent(incomingSlides, label = 'Import') {
    if (!Array.isArray(incomingSlides) || !incomingSlides.length) return 0;
    const targetTi = Math.max(0, Math.min((spec.topics?.length || 1) - 1, curTopic));
    let insertStartIdx = 0;
    runDeckUndoable(`${label}-Folien eingefügt`, () => {
      const topic = spec.topics[targetTi];
      if (!Array.isArray(topic.slides)) topic.slides = [];
      insertStartIdx = Math.min(topic.slides.length, Math.max(0, curSlide + 1));
      topic.slides.splice(insertStartIdx, 0, ...incomingSlides.map((s) => deepClone(s)));
      setDirty(true);
      selectSlide(targetTi, insertStartIdx);
    });
    showToast(`${incomingSlides.length} Folie(n) (${label}) nach aktueller Folie eingefügt ✓`);
    return incomingSlides.length;
  }

  function appendTopicsToDeck(incomingTopics, label = 'Import') {
    const valid = (Array.isArray(incomingTopics) ? incomingTopics : [])
      .filter((t) => t && Array.isArray(t.slides) && t.slides.length > 0)
      .map((t, idx) => ({
        name: String(t.name || `${label} ${idx + 1}`).trim(),
        slides: t.slides.map((s) => deepClone(s))
      }));
    if (!valid.length) return 0;
    let firstNewTi = 0;
    runDeckUndoable(`${label}-Kapitel angehängt`, () => {
      firstNewTi = spec.topics.length;
      spec.topics.push(...valid);
      setDirty(true);
      selectSlide(firstNewTi, 0);
    });
    const totalSlides = valid.reduce((a, t) => a + t.slides.length, 0);
    showToast(`${valid.length} Kapitel (${totalSlides} Folien) angehängt ✓`);
    return totalSlides;
  }

  function openMdImportModal(initialFormat = 'auto', initialTab = 'text') {
    closePopups();
    closeAllDialogs();
    if (!mdImportModalEl) return;

    let activeTab = ['text', 'deck', 'images'].includes(initialTab) ? initialTab : 'text';
    let activeFormat = ['auto', 'json', 'markdown', 'csv', 'html'].includes(initialFormat) ? initialFormat : 'auto';
    let selectedFilename = '';
    let binaryImportResult = null;

    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-md-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Import-Hub (In-Deck, Deck-Picker, Excel, PowerPoint, Bilder, JSON/MD/CSV/HTML)';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'md-import-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeMdImportModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    body.style.cssText = 'display:flex;flex-direction:column;gap:10px;overflow-y:auto;';

    // Top-level Source Tabs
    const tabBar = document.createElement('div');
    tabBar.className = 'ed-import-tabs';
    const TAB_DEFS = [
      { id: 'text', label: '📄 Datei & Text (XLSX / PPTX / JSON / MD / CSV / HTML)' },
      { id: 'deck', label: '📚 Aus anderem Deck' },
      { id: 'images', label: '🖼 Bilder-Stapel' }
    ];
    const tabBtns = new Map();
    const tabPanels = new Map();

    // =========================================================================
    // TAB 1: DATEI & TEXT (XLSX, PPTX, LLM-JSON, Marp/Reveal MD, CSV, HTML)
    // =========================================================================
    const textPanel = document.createElement('div');
    textPanel.dataset.importPanel = 'text';
    textPanel.style.cssText = 'display:flex;flex-direction:column;gap:9px;';

    const FORMAT_OPTIONS = [
      { id: 'auto', label: 'Auto-Erkennung' },
      { id: 'json', label: 'JSON (.json)' },
      { id: 'markdown', label: 'Markdown (.md)' },
      { id: 'csv', label: 'CSV / TSV' },
      { id: 'html', label: 'ShowKit HTML' }
    ];
    const PLACEHOLDERS = {
      auto: 'JSON / LLM-```json```-Block (mit Auto-Repair), Markdown (inkl. Marp/Reveal.js/Obsidian), CSV/TSV oder ShowKit-HTML einfuegen - oder .xlsx / .pptx / Textdatei waehlen bzw. per Drag & Drop ablegen...',
      json: '{\n  "type": "barchart",\n  "cfg": { "title": "Umsatz", "data": [{ "label": "Q1", "value": 120 }, { "label": "Q2", "value": 165 }] }\n}\n(Deck-Spec, Thema, Folie, einzelnes Modul oder ```json```-Antwort aus einem LLM)',
      markdown: '---\ntitle: Mein Deck\ntheme: midnight\ntransition: fade\n---\n\n# Kapitel 1\n\n---\n\n## Folie 2\n- Punkt A\n- Punkt B\n\n<!-- note: Sprechernotiz -->',
      csv: 'Monat;Umsatz;Ziel\nJan;120;100\nFeb;148;120\nMrz;175;140',
      html: 'Exportierte ShowKit-HTML-Datei (enthaelt window.SHOWKIT_SPEC) oder <section>-HTML einfuegen...'
    };

    const fmtBar = document.createElement('div');
    fmtBar.className = 'ed-import-formats';
    const fmtBtns = new Map();

    const fileRow = document.createElement('div');
    fileRow.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;';
    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.id = 'md-import-file';
    fileInp.accept = '.xlsx,.pptx,.json,.md,.markdown,.txt,.csv,.tsv,.html,.htm,application/json,text/markdown,text/csv,text/html,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation';
    fileInp.className = 'ed-input';
    fileInp.style.flex = '1';
    const fileHint = document.createElement('span');
    fileHint.className = 'ed-import-hint';
    fileHint.textContent = 'Dateien: .xlsx, .pptx, .json, .md, .csv, .tsv, .html';
    fileRow.append(fileInp, fileHint);

    const textarea = document.createElement('textarea');
    textarea.id = 'md-import-textarea';
    textarea.className = 'ed-md-textarea';
    textarea.placeholder = PLACEHOLDERS[activeFormat] || PLACEHOLDERS.auto;

    const llmBar = document.createElement('div');
    llmBar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;';
    const copyPrompt = async (url, label) => {
      try {
        const r = await fetch(url);
        const j = await r.json().catch(() => ({}));
        const txt = j.prompt || JSON.stringify(j, null, 2);
        await navigator.clipboard.writeText(txt);
        showToast(`${label} in Zwischenablage kopiert ✓`);
      } catch (err) {
        showToast(`Kopieren fehlgeschlagen: ${err?.message || 'Clipboard nicht verfuegbar'}`, 3000);
      }
    };
    const btnPromptCompact = document.createElement('button');
    btnPromptCompact.type = 'button';
    btnPromptCompact.id = 'btn-copy-llm-prompt-compact';
    btnPromptCompact.className = 'ed-btn ed-btn-sm';
    btnPromptCompact.textContent = '📋 LLM-Prompt kopieren (kompakt)';
    btnPromptCompact.addEventListener('click', () => copyPrompt('/__sdk/prompt?format=json&compact=1', 'Kompakter LLM-Prompt'));

    const btnPromptFull = document.createElement('button');
    btnPromptFull.type = 'button';
    btnPromptFull.id = 'btn-copy-llm-prompt-full';
    btnPromptFull.className = 'ed-btn ed-btn-sm';
    btnPromptFull.textContent = '📋 Vollständigen Prompt kopieren';
    btnPromptFull.addEventListener('click', () => copyPrompt('/__sdk/prompt?format=json&compact=0', 'Vollständiger LLM-Prompt'));

    const btnPromptSchema = document.createElement('button');
    btnPromptSchema.type = 'button';
    btnPromptSchema.id = 'btn-copy-llm-schema';
    btnPromptSchema.className = 'ed-btn ed-btn-sm';
    btnPromptSchema.textContent = '📄 JSON-Schema kopieren';
    btnPromptSchema.addEventListener('click', () => copyPrompt('/__sdk/schema', 'JSON-Schema'));

    llmBar.append(btnPromptCompact, btnPromptFull, btnPromptSchema);

    const summaryEl = document.createElement('div');
    summaryEl.id = 'md-import-summary';
    summaryEl.style.cssText = 'font-size:12px;color:var(--ui-accent,#38bdf8);';

    const btnToSlide = document.createElement('button');
    btnToSlide.type = 'button';
    btnToSlide.id = 'btn-import-to-slide';
    btnToSlide.className = 'ed-btn';
    btnToSlide.textContent = 'Auf aktuelle Folie (als Modul)';
    btnToSlide.title = 'Fuegt erkannte Module (z. B. Tabelle + Diagramm, JSON-Modul, Markdown-Inhalt) direkt auf die aktive Folie ein';

    const btnAppendCur = document.createElement('button');
    btnAppendCur.type = 'button';
    btnAppendCur.id = 'btn-import-append';
    btnAppendCur.className = 'ed-btn';
    btnAppendCur.textContent = 'Nach aktueller Folie einfügen';

    const btnNewTopic = document.createElement('button');
    btnNewTopic.type = 'button';
    btnNewTopic.id = 'btn-import-new-topic';
    btnNewTopic.className = 'ed-btn';
    btnNewTopic.textContent = 'Als neues Kapitel anhängen';

    const btnApplyCur = document.createElement('button');
    btnApplyCur.type = 'button';
    btnApplyCur.id = 'btn-md-apply-current';
    btnApplyCur.className = 'ed-btn ed-primary';
    btnApplyCur.textContent = 'In aktuelles Deck übernehmen';

    const btnCreateNew = document.createElement('button');
    btnCreateNew.type = 'button';
    btnCreateNew.id = 'btn-md-create-new';
    btnCreateNew.className = 'ed-btn';
    btnCreateNew.textContent = 'Als neues Deck anlegen';

    const deriveImportTitle = () => {
      if (selectedFilename) {
        return selectedFilename.replace(/\.[^.]+$/, '').trim() || 'Importiertes Deck';
      }
      return '';
    };

    const setTextButtonsEnabled = (enabled) => {
      [btnToSlide, btnAppendCur, btnNewTopic, btnApplyCur, btnCreateNew].forEach((b) => {
        b.disabled = !enabled;
        b.style.opacity = enabled ? '' : '0.45';
      });
    };

    const updateSummary = () => {
      if (binaryImportResult && binaryImportResult.ok) {
        summaryEl.classList.remove('ed-import-err');
        summaryEl.textContent = binaryImportResult.summary;
        setTextButtonsEnabled(true);
        return binaryImportResult;
      }
      const val = textarea.value;
      if (!val.trim()) {
        summaryEl.classList.remove('ed-import-err');
        summaryEl.textContent = 'Inhalt einfügen, Datei (.xlsx, .pptx, .json, .md, .csv, .html) wählen oder per Drag & Drop ablegen.';
        setTextButtonsEnabled(false);
        return null;
      }
      const res = parseImportSource(val, {
        format: activeFormat,
        filename: selectedFilename,
        title: deriveImportTitle()
      });
      if (!res.ok) {
        summaryEl.classList.add('ed-import-err');
        summaryEl.textContent = `Fehler (${res.label || res.format}): ${res.error}`;
        setTextButtonsEnabled(false);
        return null;
      }
      summaryEl.classList.remove('ed-import-err');
      summaryEl.textContent = res.summary;
      setTextButtonsEnabled(true);
      return res;
    };

    FORMAT_OPTIONS.forEach((opt) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-import-fmt-btn' + (activeFormat === opt.id ? ' active' : '');
      b.dataset.importFmt = opt.id;
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        binaryImportResult = null;
        activeFormat = opt.id;
        fmtBtns.forEach((btn, id) => btn.classList.toggle('active', id === activeFormat));
        textarea.placeholder = PLACEHOLDERS[activeFormat] || PLACEHOLDERS.auto;
        updateSummary();
      });
      fmtBtns.set(opt.id, b);
      fmtBar.appendChild(b);
    });

    const loadOoxmlFile = (f) => {
      binaryImportResult = null;
      if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
        summaryEl.classList.add('ed-import-err');
        summaryEl.textContent = 'Excel (.xlsx) und PowerPoint (.pptx) Import benoetigt den lokalen ShowKit Dev-Server.';
        setTextButtonsEnabled(false);
        return;
      }
      summaryEl.classList.remove('ed-import-err');
      summaryEl.textContent = `Importiere ${f.name} ...`;
      setTextButtonsEnabled(false);
      const r = new FileReader();
      r.onload = async () => {
        try {
          const dataUrl = typeof r.result === 'string' ? r.result : '';
          const resp = await fetch('/__import/ooxml', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: f.name,
              dataBase64: dataUrl,
              title: deriveImportTitle()
            })
          });
          const json = await resp.json().catch(() => ({}));
          if (!resp.ok || !json?.ok) {
            throw new Error(json?.error || `HTTP ${resp.status}`);
          }
          binaryImportResult = json;
          const slideTitles = (json.spec?.topics || [])
            .flatMap((t) => (t.slides || []).map((s, idx) => `${idx + 1}. ${s.title} (${(s.modules || []).length} Module)`))
            .slice(0, 12);
          textarea.value = `[${json.label}: ${f.name}]\n` + slideTitles.join('\n');
          updateSummary();
        } catch (err) {
          binaryImportResult = null;
          summaryEl.classList.add('ed-import-err');
          summaryEl.textContent = `Fehler (${f.name}): ${err && err.message ? err.message : String(err)}`;
          setTextButtonsEnabled(false);
        }
      };
      r.readAsDataURL(f);
    };

    const loadFileObj = (f) => {
      if (!f || typeof FileReader === 'undefined') return;
      selectedFilename = f.name || '';
      const lowerName = selectedFilename.toLowerCase();
      if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.pptx')) {
        loadOoxmlFile(f);
        return;
      }
      binaryImportResult = null;
      const sniffed = detectImportFormat('', selectedFilename);
      if (activeFormat === 'auto' && selectedFilename) {
        textarea.placeholder = PLACEHOLDERS[sniffed] || PLACEHOLDERS.auto;
      }
      const r = new FileReader();
      r.onload = () => {
        if (typeof r.result === 'string') {
          textarea.value = r.result;
          updateSummary();
        }
      };
      r.readAsText(f);
    };

    fileInp.addEventListener('change', () => {
      loadFileObj(fileInp.files?.[0]);
    });
    textarea.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    textarea.addEventListener('drop', (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (f) {
        e.preventDefault();
        loadFileObj(f);
      }
    });
    textarea.addEventListener('input', () => {
      selectedFilename = '';
      binaryImportResult = null;
      updateSummary();
    });

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;';

    btnToSlide.addEventListener('click', async () => {
      const res = updateSummary();
      if (!res) return;
      const clonedSpec = deepClone(res.spec);
      await externalizeDataUriImagesInSpec(clonedSpec);
      const mods = extractModulesFromImport(clonedSpec, { maxModules: 12 });
      if (!mods.length) {
        showToast('Keine einfuegbaren Module erkannt', true);
        return;
      }
      const count = insertImportedModulesOntoCurrentSlide(mods, res.label);
      if (count > 0) closeMdImportModal();
    });

    btnAppendCur.addEventListener('click', async () => {
      const res = updateSummary();
      if (!res) return;
      const clonedSpec = deepClone(res.spec);
      await externalizeDataUriImagesInSpec(clonedSpec);
      const incomingSlides = [];
      (clonedSpec.topics || []).forEach((t) => {
        (t.slides || []).forEach((s) => incomingSlides.push(deepClone(s)));
      });
      if (!incomingSlides.length) return;
      insertSlidesAfterCurrent(incomingSlides, res.label);
      closeMdImportModal();
    });

    btnNewTopic.addEventListener('click', async () => {
      const res = updateSummary();
      if (!res) return;
      const clonedSpec = deepClone(res.spec);
      await externalizeDataUriImagesInSpec(clonedSpec);
      appendTopicsToDeck(clonedSpec.topics || [], res.label);
      closeMdImportModal();
    });

    btnApplyCur.addEventListener('click', async () => {
      const res = updateSummary();
      if (!res) return;
      const clonedSpec = deepClone(res.spec);
      await externalizeDataUriImagesInSpec(clonedSpec);
      runDeckUndoable(`${res.label}-Import`, () => {
        Object.keys(spec).forEach((k) => delete spec[k]);
        Object.assign(spec, normalizeSpec(clonedSpec));
        historyBySlide.clear();
        canvasCtrl?.updateThemeColors?.(resolveCanvasColors(spec.theme));
        syncDeckThemeUi();
        setDirty(true);
        selectSlide(0, 0);
      });
      closeMdImportModal();
      showToast(`${res.label}-Deck importiert ✓`);
    });

    btnCreateNew.addEventListener('click', async () => {
      const res = updateSummary();
      if (!res) return;
      const deckTitle = deriveImportTitle() || res.spec.topics?.[0]?.name || `${res.label}-Deck`;
      if (window.location?.protocol !== 'file:' && typeof fetch === 'function') {
        try {
          const resp = await fetch('/__decks/create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: deckTitle, spec: res.spec, initGit: true })
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok) {
            const nextDeck = json.deck || json.activeDeck || null;
            closeMdImportModal();
            applyLoadedSpec(json.spec || res.spec, { resetPosition: true, nextDeckMeta: nextDeck });
            showToast(`Neues ${res.label}-Deck "${nextDeck?.name || deckTitle}" erstellt ✓`);
            return;
          }
        } catch (_) {}
      }
      closeMdImportModal();
      applyLoadedSpec(res.spec, { resetPosition: true });
      showToast(`${res.label}-Deck geladen ✓`);
    });

    btnRow.append(btnToSlide, btnAppendCur, btnNewTopic, btnCreateNew, btnApplyCur);
    textPanel.append(fmtBar, fileRow, llmBar, textarea, summaryEl, btnRow);

    // =========================================================================
    // TAB 2: AUS ANDEREM DECK (DECK-PICKER MIT KAPITEL-/FOLIEN-CHECKBOXEN)
    // =========================================================================
    const deckPanel = document.createElement('div');
    deckPanel.dataset.importPanel = 'deck';
    deckPanel.style.cssText = 'display:none;flex-direction:column;gap:9px;';

    const deckBar = document.createElement('div');
    deckBar.className = 'ed-import-deck-bar';

    const deckSelect = document.createElement('select');
    deckSelect.id = 'import-deck-select';
    deckSelect.className = 'ed-input';
    deckSelect.style.flex = '1';

    const deckFilter = document.createElement('input');
    deckFilter.type = 'search';
    deckFilter.id = 'import-deck-filter';
    deckFilter.className = 'ed-input';
    deckFilter.placeholder = 'Folien filtern...';
    deckFilter.style.width = '180px';

    const btnSelAll = document.createElement('button');
    btnSelAll.type = 'button';
    btnSelAll.id = 'import-deck-select-all';
    btnSelAll.className = 'ed-btn ed-btn-sm';
    btnSelAll.textContent = 'Alle';

    const btnSelNone = document.createElement('button');
    btnSelNone.type = 'button';
    btnSelNone.id = 'import-deck-deselect-all';
    btnSelNone.className = 'ed-btn ed-btn-sm';
    btnSelNone.textContent = 'Keine';

    deckBar.append(deckSelect, deckFilter, btnSelAll, btnSelNone);

    const deckTree = document.createElement('div');
    deckTree.id = 'import-deck-tree';
    deckTree.className = 'ed-import-deck-tree';

    const deckSummary = document.createElement('div');
    deckSummary.id = 'import-deck-summary';
    deckSummary.style.cssText = 'font-size:12px;color:#38bdf8;';

    const btnDeckModules = document.createElement('button');
    btnDeckModules.type = 'button';
    btnDeckModules.id = 'btn-deck-import-modules';
    btnDeckModules.className = 'ed-btn';
    btnDeckModules.textContent = 'Module auf aktuelle Folie';

    const btnDeckSlides = document.createElement('button');
    btnDeckSlides.type = 'button';
    btnDeckSlides.id = 'btn-deck-import-slides';
    btnDeckSlides.className = 'ed-btn ed-primary';
    btnDeckSlides.textContent = 'Auswahl nach aktueller Folie einfügen';

    const btnDeckTopic = document.createElement('button');
    btnDeckTopic.type = 'button';
    btnDeckTopic.id = 'btn-deck-import-topic';
    btnDeckTopic.className = 'ed-btn';
    btnDeckTopic.textContent = 'Als neues Kapitel anhängen';

    const deckBtnRow = document.createElement('div');
    deckBtnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;';
    deckBtnRow.append(btnDeckModules, btnDeckTopic, btnDeckSlides);

    let deckPickerLoaded = false;
    let sourceDeckRelPath = '';
    let sourceDeckSpec = null;
    const selectedSlideKeys = new Set();

    const updateDeckSummary = () => {
      const count = selectedSlideKeys.size;
      const enabled = Boolean(sourceDeckSpec && count > 0);
      [btnDeckModules, btnDeckSlides, btnDeckTopic].forEach((b) => {
        b.disabled = !enabled;
        b.style.opacity = enabled ? '' : '0.45';
      });
      if (!sourceDeckSpec) return;
      deckSummary.classList.remove('ed-import-err');
      deckSummary.textContent = count > 0
        ? `${count} Folie(n) aus "${sourceDeckRelPath}" ausgewählt.`
        : 'Mindestens eine Folie oder ein Kapitel per Checkbox auswählen.';
    };

    const renderDeckTree = () => {
      deckTree.innerHTML = '';
      if (!sourceDeckSpec || !Array.isArray(sourceDeckSpec.topics)) {
        const empty = document.createElement('div');
        empty.className = 'ed-import-hint';
        empty.textContent = 'Kein Deck geladen.';
        deckTree.appendChild(empty);
        updateDeckSummary();
        return;
      }
      const q = deckFilter.value.trim().toLowerCase();
      sourceDeckSpec.topics.forEach((topic, ti) => {
        const slides = Array.isArray(topic?.slides) ? topic.slides : [];
        const visibleSlides = slides
          .map((s, si) => ({ s, si }))
          .filter(({ s }) => !q || String(s?.title || '').toLowerCase().includes(q) || String(topic?.name || '').toLowerCase().includes(q));
        if (!visibleSlides.length) return;

        const box = document.createElement('div');
        box.className = 'ed-import-topic-box';

        const topicHead = document.createElement('label');
        topicHead.className = 'ed-import-topic-head';
        const topicCb = document.createElement('input');
        topicCb.type = 'checkbox';
        topicCb.dataset.topicIdx = String(ti);
        topicCb.checked = visibleSlides.every(({ si }) => selectedSlideKeys.has(`${ti}:${si}`));
        topicCb.addEventListener('change', () => {
          visibleSlides.forEach(({ si }) => {
            if (topicCb.checked) selectedSlideKeys.add(`${ti}:${si}`);
            else selectedSlideKeys.delete(`${ti}:${si}`);
          });
          renderDeckTree();
        });
        const topicLbl = document.createElement('span');
        topicLbl.textContent = `${topic.name || `Kapitel ${ti + 1}`} (${slides.length} Folien)`;
        topicHead.append(topicCb, topicLbl);
        box.appendChild(topicHead);

        visibleSlides.forEach(({ s, si }) => {
          const row = document.createElement('label');
          row.className = 'ed-import-slide-row';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'ed-import-slide-cb';
          cb.dataset.ti = String(ti);
          cb.dataset.si = String(si);
          cb.checked = selectedSlideKeys.has(`${ti}:${si}`);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedSlideKeys.add(`${ti}:${si}`);
            else selectedSlideKeys.delete(`${ti}:${si}`);
            topicCb.checked = visibleSlides.every((item) => selectedSlideKeys.has(`${ti}:${item.si}`));
            updateDeckSummary();
          });
          const sTitle = document.createElement('span');
          sTitle.textContent = s?.title || `Folie ${si + 1}`;
          const meta = document.createElement('span');
          meta.className = 'ed-import-slide-meta';
          meta.textContent = `${(s?.modules || []).length} Module`;
          row.append(cb, sTitle, meta);
          box.appendChild(row);
        });
        deckTree.appendChild(box);
      });
      if (!deckTree.children.length) {
        const noHit = document.createElement('div');
        noHit.className = 'ed-import-hint';
        noHit.textContent = 'Keine Folien passen zum Filter.';
        deckTree.appendChild(noHit);
      }
      updateDeckSummary();
    };

    const loadSelectedDeckSpec = async (relPath) => {
      sourceDeckRelPath = relPath;
      sourceDeckSpec = null;
      selectedSlideKeys.clear();
      deckTree.innerHTML = '<div class="ed-import-hint">Lade Folienstruktur ...</div>';
      deckSummary.classList.remove('ed-import-err');
      deckSummary.textContent = 'Lade Deck-Spec ...';
      updateDeckSummary();
      if (!relPath) return;
      try {
        const resp = await fetch(`/__decks/spec?relPath=${encodeURIComponent(relPath)}`);
        const json = await resp.json().catch(() => ({}));
        if (!resp.ok || !json?.ok || !json.spec) {
          throw new Error(json?.error || `HTTP ${resp.status}`);
        }
        sourceDeckSpec = json.spec;
        // Pre-select first slide so user can import in 1 click or customize checkboxes
        if (sourceDeckSpec.topics?.[0]?.slides?.length) {
          selectedSlideKeys.add('0:0');
        }
        renderDeckTree();
      } catch (err) {
        deckSummary.classList.add('ed-import-err');
        deckSummary.textContent = `Fehler beim Laden: ${err && err.message ? err.message : String(err)}`;
        deckTree.innerHTML = '';
        updateDeckSummary();
      }
    };

    const initDeckPicker = async () => {
      if (deckPickerLoaded) return;
      deckPickerLoaded = true;
      if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
        deckSummary.classList.add('ed-import-err');
        deckSummary.textContent = 'Der Deck-Picker benoetigt den lokalen ShowKit Dev-Server.';
        updateDeckSummary();
        return;
      }
      deckSummary.textContent = 'Lade verfuegbare Decks ...';
      try {
        const resp = await fetch('/__decks');
        const json = await resp.json().catch(() => ({}));
        const allDecks = (json?.decks || []).filter((d) => d && d.hasSpec);
        deckSelect.innerHTML = '';
        if (!allDecks.length) {
          deckSummary.textContent = 'Keine Decks mit deck-spec.json im Workspace gefunden.';
          updateDeckSummary();
          return;
        }
        // Prefer another deck first if available
        const sorted = allDecks.slice().sort((a, b) => Number(Boolean(a.isActive)) - Number(Boolean(b.isActive)));
        sorted.forEach((d) => {
          const opt = document.createElement('option');
          opt.value = d.relPath;
          const badge = d.isActive ? ' (aktuell)' : d.isExample ? ' [Beispiel]' : '';
          opt.textContent = `${d.title || d.name} - ${d.slideCount || 0} Folien${badge}`;
          deckSelect.appendChild(opt);
        });
        await loadSelectedDeckSpec(deckSelect.value);
      } catch (err) {
        deckSummary.classList.add('ed-import-err');
        deckSummary.textContent = `Decks konnten nicht geladen werden: ${err && err.message ? err.message : String(err)}`;
        updateDeckSummary();
      }
    };

    const gatherSelectedDeckSlides = async () => {
      if (!sourceDeckSpec) return { slides: [], groupedTopics: [] };
      const slides = [];
      const groupedTopics = [];
      (sourceDeckSpec.topics || []).forEach((topic, ti) => {
        const picked = [];
        (topic?.slides || []).forEach((s, si) => {
          if (selectedSlideKeys.has(`${ti}:${si}`)) {
            const copy = deepClone(s);
            slides.push(copy);
            picked.push(copy);
          }
        });
        if (picked.length) {
          groupedTopics.push({ name: topic.name || `Kapitel ${ti + 1}`, slides: picked });
        }
      });
      const assetSrcs = collectLocalAssetSrcs(slides);
      if (assetSrcs.length && sourceDeckRelPath && window.location?.protocol !== 'file:') {
        try {
          const resp = await fetch('/__decks/import-assets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sourceRelPath: sourceDeckRelPath, assetSrcs })
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok && json.mapping) {
            rewriteLocalAssetSrcs(slides, json.mapping);
          }
        } catch (_) {}
      }
      return { slides, groupedTopics };
    };

    deckSelect.addEventListener('change', () => loadSelectedDeckSpec(deckSelect.value));
    deckFilter.addEventListener('input', renderDeckTree);
    btnSelAll.addEventListener('click', () => {
      if (!sourceDeckSpec) return;
      (sourceDeckSpec.topics || []).forEach((t, ti) => {
        (t?.slides || []).forEach((_, si) => selectedSlideKeys.add(`${ti}:${si}`));
      });
      renderDeckTree();
    });
    btnSelNone.addEventListener('click', () => {
      selectedSlideKeys.clear();
      renderDeckTree();
    });

    btnDeckSlides.addEventListener('click', async () => {
      const { slides } = await gatherSelectedDeckSlides();
      if (!slides.length) return;
      insertSlidesAfterCurrent(slides, 'Deck-Picker');
      closeMdImportModal();
    });

    btnDeckTopic.addEventListener('click', async () => {
      const { groupedTopics } = await gatherSelectedDeckSlides();
      if (!groupedTopics.length) return;
      appendTopicsToDeck(groupedTopics, 'Deck-Picker');
      closeMdImportModal();
    });

    btnDeckModules.addEventListener('click', async () => {
      const { slides } = await gatherSelectedDeckSlides();
      if (!slides.length) return;
      const mods = extractModulesFromImport({ topics: [{ name: 'Pick', slides }] }, { allSlides: true, maxModules: 12 });
      const count = insertImportedModulesOntoCurrentSlide(mods, 'Deck-Picker');
      if (count > 0) closeMdImportModal();
    });

    deckPanel.append(deckBar, deckTree, deckSummary, deckBtnRow);

    // =========================================================================
    // TAB 3: BILDER-STAPEL (MULTI-IMAGE GALERIE ODER 1 BILD PRO FOLIE)
    // =========================================================================
    const imagesPanel = document.createElement('div');
    imagesPanel.dataset.importPanel = 'images';
    imagesPanel.style.cssText = 'display:none;flex-direction:column;gap:9px;';

    const imgInput = document.createElement('input');
    imgInput.type = 'file';
    imgInput.id = 'import-images-file';
    imgInput.accept = 'image/png,image/jpeg,image/webp,image/svg+xml,image/gif,image/*';
    imgInput.multiple = true;
    imgInput.style.display = 'none';

    const imgDrop = document.createElement('div');
    imgDrop.id = 'import-images-drop';
    imgDrop.className = 'ed-import-img-drop';
    imgDrop.innerHTML = '<strong>Mehrere Bilder auswählen oder hierher ziehen</strong><span class="ed-import-hint">PNG, JPG, WebP, SVG, GIF - werden automatisch im Deck-Ordner (assets/) gespeichert</span>';
    imgDrop.addEventListener('click', () => imgInput.click());

    const imgListEl = document.createElement('div');
    imgListEl.id = 'import-images-list';
    imgListEl.className = 'ed-import-img-grid';

    const imgSummary = document.createElement('div');
    imgSummary.id = 'import-images-summary';
    imgSummary.style.cssText = 'font-size:12px;color:#38bdf8;';

    const btnImgGallery = document.createElement('button');
    btnImgGallery.type = 'button';
    btnImgGallery.id = 'btn-images-gallery';
    btnImgGallery.className = 'ed-btn ed-primary';
    btnImgGallery.textContent = 'Als Galerie auf aktueller Folie';

    const btnImgSlides = document.createElement('button');
    btnImgSlides.type = 'button';
    btnImgSlides.id = 'btn-images-slides';
    btnImgSlides.className = 'ed-btn';
    btnImgSlides.textContent = '1 Bild pro neuer Folie';

    const imgBtnRow = document.createElement('div');
    imgBtnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;';
    imgBtnRow.append(btnImgSlides, btnImgGallery);

    const pendingImages = [];

    const renderImagesGrid = () => {
      imgListEl.innerHTML = '';
      pendingImages.forEach((img, idx) => {
        const card = document.createElement('div');
        card.className = 'ed-import-img-card';
        const thumb = document.createElement('img');
        thumb.src = img.previewUrl || img.src;
        thumb.alt = img.filename || `Bild ${idx + 1}`;
        const nameEl = document.createElement('div');
        nameEl.className = 'ed-import-img-name';
        nameEl.textContent = img.filename || `Bild ${idx + 1}`;
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'ed-import-img-rm';
        rmBtn.textContent = '×';
        rmBtn.title = 'Entfernen';
        rmBtn.addEventListener('click', () => {
          pendingImages.splice(idx, 1);
          renderImagesGrid();
        });
        card.append(thumb, nameEl, rmBtn);
        imgListEl.appendChild(card);
      });
      const hasAny = pendingImages.length > 0;
      [btnImgGallery, btnImgSlides].forEach((b) => {
        b.disabled = !hasAny;
        b.style.opacity = hasAny ? '' : '0.45';
      });
      imgSummary.classList.remove('ed-import-err');
      imgSummary.textContent = hasAny
        ? `${pendingImages.length} Bild(er) bereit: als Raster-Galerie auf dieser Folie oder je 1 Folie einfügen.`
        : 'Noch keine Bilder ausgewählt.';
    };

    const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
      r.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
      r.readAsDataURL(file);
    });

    const addImageFiles = async (fileList) => {
      const files = Array.from(fileList || []).filter((f) => f && (/^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name || '')));
      if (!files.length) return;
      imgSummary.textContent = `Lade ${files.length} Bild(er) hoch ...`;
      for (const f of files) {
        try {
          const dataUrl = await readFileAsDataUrl(f);
          if (!dataUrl) continue;
          let finalSrc = dataUrl;
          if (window.location?.protocol !== 'file:' && typeof fetch === 'function') {
            try {
              const resp = await fetch('/__assets/upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ filename: f.name, dataUrl })
              });
              const json = await resp.json().catch(() => ({}));
              if (resp.ok && json?.ok && json.src) finalSrc = json.src;
            } catch (_) {}
          }
          pendingImages.push({
            src: finalSrc,
            previewUrl: dataUrl,
            filename: f.name
          });
        } catch (_) {}
      }
      renderImagesGrid();
    };

    imgInput.addEventListener('change', () => {
      addImageFiles(imgInput.files);
      imgInput.value = '';
    });
    imgDrop.addEventListener('dragover', (e) => {
      e.preventDefault();
      imgDrop.classList.add('dragover');
    });
    imgDrop.addEventListener('dragleave', () => imgDrop.classList.remove('dragover'));
    imgDrop.addEventListener('drop', (e) => {
      e.preventDefault();
      imgDrop.classList.remove('dragover');
      addImageFiles(e.dataTransfer?.files);
    });

    btnImgGallery.addEventListener('click', () => {
      const mods = buildImageGalleryModules(pendingImages);
      if (!mods.length) return;
      const count = insertImportedModulesOntoCurrentSlide(mods, 'Bildergalerie');
      if (count > 0) closeMdImportModal();
    });

    btnImgSlides.addEventListener('click', () => {
      const slides = buildImageSlides(pendingImages);
      if (!slides.length) return;
      insertSlidesAfterCurrent(slides, 'Bilder-Stapel');
      closeMdImportModal();
    });

    imagesPanel.append(imgInput, imgDrop, imgListEl, imgSummary, imgBtnRow);

    // Wire Source Tabs
    tabPanels.set('text', textPanel);
    tabPanels.set('deck', deckPanel);
    tabPanels.set('images', imagesPanel);

    const switchImportTab = (nextId) => {
      activeTab = nextId;
      tabBtns.forEach((btn, id) => btn.classList.toggle('active', id === activeTab));
      tabPanels.forEach((panel, id) => {
        panel.style.display = id === activeTab ? 'flex' : 'none';
      });
      if (activeTab === 'deck') initDeckPicker();
      if (activeTab === 'images') renderImagesGrid();
      if (activeTab === 'text') textarea.focus();
    };

    TAB_DEFS.forEach((def) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-import-tab-btn' + (activeTab === def.id ? ' active' : '');
      b.dataset.importTab = def.id;
      b.textContent = def.label;
      b.addEventListener('click', () => switchImportTab(def.id));
      tabBtns.set(def.id, b);
      tabBar.appendChild(b);
    });

    body.append(tabBar, textPanel, deckPanel, imagesPanel);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    mdImportModalEl.innerHTML = '';
    mdImportModalEl.appendChild(modal);
    mdImportModalEl.onclick = (e) => {
      if (e.target === mdImportModalEl) closeMdImportModal();
    };
    mdImportModalEl.classList.add('open');
    mdImportModalEl.setAttribute('aria-hidden', 'false');
    updateSummary();
    renderImagesGrid();
    switchImportTab(activeTab);
  }

  function openSelectiveExportModal(initialFmt = 'pdf') {
    closePopups();
    closeAllDialogs();
    if (!exportSelectModalEl) return;
    syncCanvasToSlide(slideHasEditor);

    const FORMAT_LIST = [
      { id: 'html', label: 'HTML (Single-File .html)' },
      { id: 'pdf', label: 'PDF (16:9 Folien .pdf)' },
      { id: 'pdf-notes', label: 'PDF Handout (Folien + Notizen, A4)' },
      { id: 'pdf-grid4', label: 'PDF Handout (4er-Übersicht, A4)' },
      { id: 'pptx', label: 'PowerPoint (.pptx)' },
      { id: 'pptx-editable', label: 'PowerPoint (.pptx, editierbar)' },
      { id: 'png', label: 'PNG (Einzelbild oder ZIP bei mehreren Folien)' },
      { id: 'json', label: 'Deck-Spec JSON (.json)' }
    ];

    const selectedKeys = new Set();
    // Standardmaessig aktuelle Folie vorselektieren fuer 1-Klick-Export der aktuellen Folie
    selectedKeys.add(`${curTopic}:${curSlide}`);
    const totalSlidesCount = (spec.topics || []).reduce((a, t) => a + (t?.slides?.length || 0), 0);

    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-md-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const title = document.createElement('span');
    title.className = 'ed-dialog-title';
    title.textContent = 'Folien-Auswahl exportieren';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'export-sel-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeExportSelectModal);
    head.append(title, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    body.style.cssText = 'display:flex;flex-direction:column;gap:10px;overflow-y:auto;';

    const topBar = document.createElement('div');
    topBar.className = 'ed-import-deck-bar';

    const btnOnlyCur = document.createElement('button');
    btnOnlyCur.type = 'button';
    btnOnlyCur.id = 'export-sel-current';
    btnOnlyCur.className = 'ed-btn ed-btn-sm';
    btnOnlyCur.textContent = 'Nur aktuelle Folie';

    const btnCurTopic = document.createElement('button');
    btnCurTopic.type = 'button';
    btnCurTopic.id = 'export-sel-topic';
    btnCurTopic.className = 'ed-btn ed-btn-sm';
    btnCurTopic.textContent = 'Aktuelles Kapitel';

    const btnAll = document.createElement('button');
    btnAll.type = 'button';
    btnAll.id = 'export-sel-all';
    btnAll.className = 'ed-btn ed-btn-sm';
    btnAll.textContent = 'Alle';

    const btnNone = document.createElement('button');
    btnNone.type = 'button';
    btnNone.id = 'export-sel-none';
    btnNone.className = 'ed-btn ed-btn-sm';
    btnNone.textContent = 'Keine';

    const filterInp = document.createElement('input');
    filterInp.type = 'search';
    filterInp.id = 'export-sel-filter';
    filterInp.className = 'ed-input';
    filterInp.placeholder = 'Folien filtern...';
    filterInp.style.cssText = 'flex:1;min-width:140px;';

    topBar.append(btnOnlyCur, btnCurTopic, btnAll, btnNone, filterInp);

    const treeEl = document.createElement('div');
    treeEl.id = 'export-sel-tree';
    treeEl.className = 'ed-import-deck-tree';

    const fmtRow = document.createElement('div');
    fmtRow.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;';
    const fmtLbl = document.createElement('label');
    fmtLbl.textContent = 'Export-Format:';
    fmtLbl.style.cssText = 'font-size:12px;font-weight:600;color:#cbd5e1;';
    fmtLbl.setAttribute('for', 'export-sel-format');
    const fmtSel = document.createElement('select');
    fmtSel.id = 'export-sel-format';
    fmtSel.className = 'ed-input';
    fmtSel.style.flex = '1';
    FORMAT_LIST.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.label;
      if (f.id === initialFmt) opt.selected = true;
      fmtSel.appendChild(opt);
    });
    fmtRow.append(fmtLbl, fmtSel);

    const inlineAssetsRow = document.createElement('label');
    inlineAssetsRow.id = 'export-sel-inline-assets-row';
    inlineAssetsRow.style.cssText = 'display:none;align-items:center;gap:8px;font-size:12px;color:#cbd5e1;padding:6px 10px;background:#0f172a;border:1px solid #1e293b;border-radius:7px;cursor:pointer;';
    const inlineAssetsCb = document.createElement('input');
    inlineAssetsCb.type = 'checkbox';
    inlineAssetsCb.id = 'export-sel-inline-assets';
    inlineAssetsCb.checked = true;
    const inlineAssetsText = document.createElement('span');
    inlineAssetsText.textContent = 'Bilder direkt im JSON einbetten (portabel / Base64, ideal zum Weitergeben oder Re-Import in andere Decks)';
    inlineAssetsRow.append(inlineAssetsCb, inlineAssetsText);

    const inlineVideosRow = document.createElement('label');
    inlineVideosRow.id = 'export-sel-inline-videos-row';
    inlineVideosRow.style.cssText = 'display:none;align-items:center;gap:8px;font-size:12px;color:#cbd5e1;padding:6px 10px;background:#0f172a;border:1px solid #1e293b;border-radius:7px;cursor:pointer;';
    const inlineVideosCb = document.createElement('input');
    inlineVideosCb.type = 'checkbox';
    inlineVideosCb.id = 'export-sel-inline-videos';
    inlineVideosCb.checked = true;
    const inlineVideosText = document.createElement('span');
    inlineVideosText.textContent = 'Lokale Videos (< 15 MB) im Offline-HTML einbetten (groessere Videos bleiben verlinkt)';
    inlineVideosRow.append(inlineVideosCb, inlineVideosText);

    const summaryEl = document.createElement('div');
    summaryEl.id = 'export-sel-summary';
    summaryEl.style.cssText = 'font-size:12px;color:#38bdf8;';

    const btnRun = document.createElement('button');
    btnRun.type = 'button';
    btnRun.id = 'btn-export-sel-run';
    btnRun.className = 'ed-btn ed-primary';
    btnRun.textContent = 'Auswahl exportieren';

    const btnCancel = document.createElement('button');
    btnCancel.type = 'button';
    btnCancel.className = 'ed-btn';
    btnCancel.textContent = 'Abbrechen';
    btnCancel.addEventListener('click', closeExportSelectModal);

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;';
    btnRow.append(btnCancel, btnRun);

    const updateSummary = () => {
      const cnt = selectedKeys.size;
      btnRun.disabled = cnt === 0;
      btnRun.style.opacity = cnt === 0 ? '0.45' : '';
      const isJsonFmt = fmtSel.value === 'json';
      const isHtmlFmt = fmtSel.value === 'html';
      inlineAssetsRow.style.display = isJsonFmt ? 'flex' : 'none';
      inlineVideosRow.style.display = isHtmlFmt ? 'flex' : 'none';
      const fmtObj = FORMAT_LIST.find((f) => f.id === fmtSel.value) || FORMAT_LIST[0];
      const extraNote = isJsonFmt
        ? (inlineAssetsCb.checked ? ' (inkl. eingebetteter Bilder)' : ' (kompakt mit assets/-Pfaden)')
        : (isHtmlFmt ? (inlineVideosCb.checked ? ' (inkl. Videos < 15 MB)' : ' (Videos verlinkt)') : '');
      summaryEl.textContent = cnt > 0
        ? `${cnt} von ${totalSlidesCount} Folie(n) ausgewählt · Format: ${fmtObj.label}${extraNote}`
        : 'Mindestens eine Folie zum Exportieren auswählen.';
    };

    const renderTree = () => {
      treeEl.innerHTML = '';
      const q = filterInp.value.trim().toLowerCase();
      let globalNr = 0;
      (spec.topics || []).forEach((topic, ti) => {
        const slides = Array.isArray(topic?.slides) ? topic.slides : [];
        const indexed = slides.map((s, si) => ({ s, si, num: ++globalNr }));
        const visible = indexed.filter(({ s }) =>
          !q || String(s?.title || '').toLowerCase().includes(q) || String(topic?.name || '').toLowerCase().includes(q)
        );
        if (!visible.length) return;

        const box = document.createElement('div');
        box.className = 'ed-import-topic-box';

        const topicHead = document.createElement('label');
        topicHead.className = 'ed-import-topic-head';
        const topicCb = document.createElement('input');
        topicCb.type = 'checkbox';
        topicCb.checked = visible.every(({ si }) => selectedKeys.has(`${ti}:${si}`));
        topicCb.addEventListener('change', () => {
          visible.forEach(({ si }) => {
            if (topicCb.checked) selectedKeys.add(`${ti}:${si}`);
            else selectedKeys.delete(`${ti}:${si}`);
          });
          renderTree();
        });
        const topicName = document.createElement('span');
        topicName.textContent = `${topic.name || `Kapitel ${ti + 1}`} (${slides.length} Folien)`;
        topicHead.append(topicCb, topicName);
        box.appendChild(topicHead);

        visible.forEach(({ s, si, num }) => {
          const row = document.createElement('label');
          row.className = 'ed-import-slide-row';
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'ed-export-slide-cb';
          cb.dataset.ti = String(ti);
          cb.dataset.si = String(si);
          cb.checked = selectedKeys.has(`${ti}:${si}`);
          cb.addEventListener('change', () => {
            if (cb.checked) selectedKeys.add(`${ti}:${si}`);
            else selectedKeys.delete(`${ti}:${si}`);
            topicCb.checked = visible.every((item) => selectedKeys.has(`${ti}:${item.si}`));
            updateSummary();
          });
          const sTitle = document.createElement('span');
          const isCur = ti === curTopic && si === curSlide;
          sTitle.textContent = `${num}. ${s?.title || `Folie ${si + 1}`}${isCur ? ' (aktuell)' : ''}`;
          const meta = document.createElement('span');
          meta.className = 'ed-import-slide-meta';
          meta.textContent = `${(s?.modules || []).length} Module`;
          row.append(cb, sTitle, meta);
          box.appendChild(row);
        });
        treeEl.appendChild(box);
      });
      if (!treeEl.children.length) {
        const empty = document.createElement('div');
        empty.className = 'ed-import-hint';
        empty.textContent = 'Keine Folien passen zum Filter.';
        treeEl.appendChild(empty);
      }
      updateSummary();
    };

    btnOnlyCur.addEventListener('click', () => {
      selectedKeys.clear();
      selectedKeys.add(`${curTopic}:${curSlide}`);
      renderTree();
    });
    btnCurTopic.addEventListener('click', () => {
      selectedKeys.clear();
      (spec.topics?.[curTopic]?.slides || []).forEach((_, si) => selectedKeys.add(`${curTopic}:${si}`));
      renderTree();
    });
    btnAll.addEventListener('click', () => {
      (spec.topics || []).forEach((t, ti) => {
        (t?.slides || []).forEach((_, si) => selectedKeys.add(`${ti}:${si}`));
      });
      renderTree();
    });
    btnNone.addEventListener('click', () => {
      selectedKeys.clear();
      renderTree();
    });
    filterInp.addEventListener('input', renderTree);
    fmtSel.addEventListener('change', updateSummary);
    inlineAssetsCb.addEventListener('change', updateSummary);
    inlineVideosCb.addEventListener('change', updateSummary);

    btnRun.addEventListener('click', async () => {
      if (!selectedKeys.size) return;
      const { filteredSpec, slideIndices } = buildFilteredSpecForSelection(selectedKeys, {
        includeHidden: !!includeHiddenCb.checked
      });
      const chosenFmt = fmtSel.value;
      const inlineAssets = chosenFmt === 'json' && inlineAssetsCb.checked;
      const inlineVideos = chosenFmt === 'html' ? inlineVideosCb.checked : true;
      closeExportSelectModal();
      await exportFormat(chosenFmt, { filteredSpec, slideIndices, inlineAssets, inlineVideos });
    });

    const includeHiddenRow = document.createElement('label');
    includeHiddenRow.id = 'export-sel-include-hidden-row';
    includeHiddenRow.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:12px;color:#cbd5e1;padding:6px 10px;background:#0f172a;border:1px solid #1e293b;border-radius:7px;cursor:pointer;';
    const includeHiddenCb = document.createElement('input');
    includeHiddenCb.type = 'checkbox';
    includeHiddenCb.id = 'export-sel-include-hidden';
    const includeHiddenText = document.createElement('span');
    includeHiddenText.textContent = 'Ausgeblendete Folien einschließen';
    includeHiddenRow.append(includeHiddenCb, includeHiddenText);

    body.append(topBar, treeEl, fmtRow, inlineAssetsRow, inlineVideosRow, includeHiddenRow, summaryEl, btnRow);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    exportSelectModalEl.innerHTML = '';
    exportSelectModalEl.appendChild(modal);
    exportSelectModalEl.onclick = (e) => {
      if (e.target === exportSelectModalEl) closeExportSelectModal();
    };
    exportSelectModalEl.classList.add('open');
    exportSelectModalEl.setAttribute('aria-hidden', 'false');
    renderTree();
  }

  /* =========================================================================
   * MEDIEN-GALERIE (PRO DECK & GLOBALE BIBLIOTHEK) + INSPECTOR MEDIA PICKER
   * ========================================================================= */
  let mediaLibScope = 'deck';
  let mediaLibFilter = 'all';
  let mediaLibQuery = '';
  let mediaLibItems = [];
  let mediaLibCounts = { deck: 0, shared: 0 };

  function formatAssetBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function countAssetUsageInSpec(src) {
    if (!src || !spec) return 0;
    let count = 0;
    const norm = String(src).trim().replace(/^\.\//, '');
    const matchVal = (v) => typeof v === 'string' && v.trim().replace(/^\.\//, '') === norm;
    if (spec.master && (matchVal(spec.master.logoSrc) || matchVal(spec.master.logo))) count += 1;
    const walkMod = (m) => {
      if (!m || typeof m !== 'object') return;
      if (matchVal(m.src)) count += 1;
      if (matchVal(m.poster)) count += 1;
      if (Array.isArray(m.modules)) m.modules.forEach(walkMod);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => (c?.modules || []).forEach(walkMod));
    };
    (spec.topics || []).forEach((t) => {
      (t?.slides || []).forEach((s) => (s?.modules || []).forEach(walkMod));
    });
    return count;
  }

  async function fetchMediaAssets(scope = 'all') {
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
      return { ok: false, items: [], deckCount: 0, sharedCount: 0 };
    }
    try {
      const resp = await fetch(`/__assets?scope=${encodeURIComponent(scope)}`);
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json?.ok) return json;
    } catch (_) {}
    return { ok: false, items: [], deckCount: 0, sharedCount: 0 };
  }

  async function uploadMediaFilesToScope(fileList, scope = 'deck') {
    const files = Array.from(fileList || []).filter((f) => f);
    if (!files.length) return [];
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
      showToast('Medien-Upload benötigt den lokalen ShowKit Dev-Server', 3000);
      return [];
    }
    const uploaded = [];
    for (const f of files) {
      const nameLower = String(f.name || '').toLowerCase();
      const isVid = /^video\//i.test(f.type || '') || /\.(mp4|m4v|webm|mov)$/i.test(nameLower);
      const isImg = /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|svg|gif)$/i.test(nameLower);
      if (!isVid && !isImg) continue;
      try {
        if (isVid) {
          const qs = `filename=${encodeURIComponent(f.name || 'video.mp4')}&scope=${encodeURIComponent(scope)}`;
          const resp = await fetch(`/__assets/upload-raw?${qs}`, {
            method: 'POST',
            headers: { 'Content-Type': f.type || 'video/mp4' },
            body: f
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok) uploaded.push(json);
        } else {
          const dataUrl = await new Promise((resolve) => {
            const r = new FileReader();
            r.onload = () => resolve(typeof r.result === 'string' ? r.result : '');
            r.onerror = () => resolve('');
            r.readAsDataURL(f);
          });
          if (!dataUrl) continue;
          const resp = await fetch('/__assets/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: f.name || 'image.png', dataUrl, scope })
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok) uploaded.push(json);
        }
      } catch (_) {}
    }
    return uploaded;
  }

  function insertMediaAssetOntoSlide(item) {
    if (!item?.src || !canvasCtrl) return;
    const isVid = item.kind === 'video';
    const label = String(item.name || '').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    const offset = (canvasCtrl.getObjects().length % 6) * 18;
    const kind = isVid ? 'video' : 'image';
    const cfg = isVid
      ? { ...getDefaultConfig('video'), src: item.src, caption: label }
      : { ...getDefaultConfig('image'), src: item.src, alt: label || 'Bild', caption: '', badge: '' };
    const defSz = MODULE_SIZES[kind] || { w: 420, h: 240 };
    const added = canvasCtrl.addModuleObject(kind, cfg, {
      x: Math.min(STAGE_WIDTH - defSz.w - 20, 60 + offset),
      y: Math.min(STAGE_HEIGHT - defSz.h - 20, 96 + offset),
      w: defSz.w,
      h: defSz.h
    });
    if (added) {
      slideHasEditor = true;
      commitSlideHistory(true);
      refreshOutlinePanel();
      refreshInspectorPanel();
      if (leftTab === 'media') renderMediaLibraryPanel();
      showToast(`${isVid ? 'Video' : 'Bild'} "${item.name || item.src}" eingefügt ✓`);
    }
  }

  function buildMediaCardElement(item, { onSelect, allowManage = true } = {}) {
    const card = document.createElement('div');
    card.className = 'ed-media-card';
    card.dataset.mediaSrc = item.src;
    card.dataset.mediaKind = item.kind;
    card.title = `${item.name} (${formatAssetBytes(item.bytes)}) - Klicken zum Einfügen`;

    const thumb = document.createElement('div');
    thumb.className = 'ed-media-thumb';
    if (item.kind === 'video') {
      const vid = document.createElement('video');
      vid.src = item.src;
      vid.muted = true;
      vid.preload = 'metadata';
      vid.playsInline = true;
      thumb.appendChild(vid);
      const badge = document.createElement('span');
      badge.className = 'ed-media-video-badge';
      badge.textContent = '▶ VIDEO';
      thumb.appendChild(badge);
    } else {
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.name || 'Bild';
      img.loading = 'lazy';
      thumb.appendChild(img);
    }

    const usage = countAssetUsageInSpec(item.src);
    if (usage > 0) {
      const uBadge = document.createElement('span');
      uBadge.className = 'ed-media-usage-badge';
      uBadge.textContent = `${usage}×`;
      uBadge.title = `Wird ${usage}× in diesem Deck verwendet`;
      thumb.appendChild(uBadge);
    }

    if (allowManage) {
      const acts = document.createElement('div');
      acts.className = 'ed-media-card-acts';

      const promBtn = document.createElement('button');
      promBtn.type = 'button';
      promBtn.className = 'ed-media-mini-btn';
      promBtn.textContent = item.scope === 'shared' ? '📁' : '🌐';
      promBtn.title = item.scope === 'shared' ? 'In dieses Deck kopieren' : 'In Globale Bibliothek kopieren';
      promBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        try {
          const resp = await fetch('/__assets/promote', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ src: item.src, targetScope: item.scope === 'shared' ? 'deck' : 'shared' })
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok) {
            showToast(item.scope === 'shared' ? 'In Deck-Galerie kopiert ✓' : 'In Globale Bibliothek kopiert ✓');
            refreshMediaLibrary();
          }
        } catch (_) {}
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ed-media-mini-btn danger';
      delBtn.textContent = '×';
      delBtn.title = 'Medium aus Bibliothek löschen';
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const usedNow = countAssetUsageInSpec(item.src);
        if (usedNow > 0 && !window.confirm(`"${item.name}" wird aktuell ${usedNow}× im Deck verwendet. Trotzdem löschen?`)) {
          return;
        }
        try {
          const resp = await fetch('/__assets/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ src: item.src })
          });
          const json = await resp.json().catch(() => ({}));
          if (resp.ok && json?.ok) {
            showToast(`"${item.name}" gelöscht`);
            refreshMediaLibrary();
          }
        } catch (_) {}
      });

      acts.append(promBtn, delBtn);
      thumb.appendChild(acts);
    }

    const meta = document.createElement('div');
    meta.className = 'ed-media-meta';
    const nameEl = document.createElement('div');
    nameEl.className = 'ed-media-name';
    nameEl.textContent = item.name || item.src;
    const subEl = document.createElement('div');
    subEl.className = 'ed-media-sub';
    subEl.innerHTML = `<span>${formatAssetBytes(item.bytes)}</span><span>${item.scope === 'shared' ? 'Global' : 'Deck'}</span>`;
    meta.append(nameEl, subEl);

    card.append(thumb, meta);
    card.addEventListener('click', () => {
      if (typeof onSelect === 'function') onSelect(item);
    });
    return card;
  }

  function renderMediaLibraryPanel() {
    if (!mediaPanelEl) return;
    mediaPanelEl.innerHTML = '';

    const scopeBar = document.createElement('div');
    scopeBar.className = 'ed-media-scope-bar';
    [
      { id: 'deck', label: `Dieses Deck (${mediaLibCounts.deck})` },
      { id: 'shared', label: `Global (${mediaLibCounts.shared})` }
    ].forEach((s) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-media-scope-btn' + (mediaLibScope === s.id ? ' active' : '');
      b.dataset.mediaScope = s.id;
      b.textContent = s.label;
      b.addEventListener('click', () => {
        mediaLibScope = s.id;
        renderMediaLibraryPanel();
        refreshMediaLibrary();
      });
      scopeBar.appendChild(b);
    });

    const filterRow = document.createElement('div');
    filterRow.className = 'ed-media-filter-row';
    [
      { id: 'all', label: 'Alle' },
      { id: 'image', label: 'Bilder' },
      { id: 'video', label: 'Videos' }
    ].forEach((f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ed-media-pill' + (mediaLibFilter === f.id ? ' active' : '');
      b.dataset.mediaFilter = f.id;
      b.textContent = f.label;
      b.addEventListener('click', () => {
        mediaLibFilter = f.id;
        renderMediaLibraryPanel();
      });
      filterRow.appendChild(b);
    });

    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.id = 'media-lib-search';
    searchInp.className = 'ed-input';
    searchInp.placeholder = 'Medien suchen...';
    searchInp.value = mediaLibQuery;
    searchInp.addEventListener('input', () => {
      mediaLibQuery = searchInp.value;
      renderMediaLibraryPanel();
      const nextInp = mediaPanelEl.querySelector('#media-lib-search');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(mediaLibQuery.length, mediaLibQuery.length);
      }
    });

    const uploadInp = document.createElement('input');
    uploadInp.type = 'file';
    uploadInp.id = 'media-lib-upload';
    uploadInp.accept = 'image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v';
    uploadInp.multiple = true;
    uploadInp.style.display = 'none';

    const dropEl = document.createElement('div');
    dropEl.id = 'media-lib-drop';
    dropEl.className = 'ed-media-drop';
    dropEl.innerHTML = `<strong>+ Bilder / Videos speichern</strong><span class="ed-import-hint">${mediaLibScope === 'shared' ? 'Globale Bibliothek (alle Decks)' : 'Deck-Galerie (mehrfach einfügbar)'}</span>`;
    dropEl.addEventListener('click', () => uploadInp.click());

    const handleFiles = async (fl) => {
      const saved = await uploadMediaFilesToScope(fl, mediaLibScope);
      if (saved.length) {
        showToast(`${saved.length} Medium/Medien gespeichert ✓`);
        await refreshMediaLibrary();
      }
    };
    uploadInp.addEventListener('change', () => {
      handleFiles(uploadInp.files);
      uploadInp.value = '';
    });
    dropEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropEl.classList.add('dragover');
    });
    dropEl.addEventListener('dragleave', () => dropEl.classList.remove('dragover'));
    dropEl.addEventListener('drop', (e) => {
      e.preventDefault();
      dropEl.classList.remove('dragover');
      handleFiles(e.dataTransfer?.files);
    });

    const q = mediaLibQuery.trim().toLowerCase();
    const visible = mediaLibItems.filter((item) => {
      if (item.scope !== mediaLibScope) return false;
      if (mediaLibFilter !== 'all' && item.kind !== mediaLibFilter) return false;
      if (q && !String(item.name || '').toLowerCase().includes(q)) return false;
      return true;
    });

    const grid = document.createElement('div');
    grid.id = 'media-lib-grid';
    grid.className = 'ed-media-grid';
    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'ed-import-hint';
      empty.style.cssText = 'grid-column:1/-1;text-align:center;padding:12px 4px;';
      empty.textContent = mediaLibItems.filter((i) => i.scope === mediaLibScope).length
        ? 'Keine Medien passen zum Filter.'
        : (mediaLibScope === 'shared'
          ? 'Globale Bibliothek ist leer. Lade Logos, Icons oder Videos hoch.'
          : 'Deck-Galerie ist leer. Ziehe Bilder oder Videos hierher.');
      grid.appendChild(empty);
    } else {
      visible.forEach((item) => {
        grid.appendChild(buildMediaCardElement(item, {
          onSelect: (chosen) => insertMediaAssetOntoSlide(chosen),
          allowManage: true
        }));
      });
    }

    mediaPanelEl.append(scopeBar, filterRow, searchInp, uploadInp, dropEl, grid);
  }

  async function refreshMediaLibrary() {
    const res = await fetchMediaAssets('all');
    mediaLibItems = Array.isArray(res.items) ? res.items : [];
    mediaLibCounts = { deck: res.deckCount || 0, shared: res.sharedCount || 0 };
    if (leftTab === 'media') renderMediaLibraryPanel();
  }

  async function openMediaPickerModal(opts = {}) {
    if (typeof opts === 'function') opts = { onSelect: opts };
    else if (!opts || typeof opts !== 'object') opts = {};
    closePopups();
    closeAllDialogs();
    if (!mediaPickerModalEl) return;

    const filterKind = opts.filterKind || 'all';
    let pickerScope = 'all';
    let pickerQuery = '';
    const data = await fetchMediaAssets('all');
    let items = Array.isArray(data.items) ? data.items : [];

    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-md-modal';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const titleEl = document.createElement('span');
    titleEl.className = 'ed-dialog-title';
    titleEl.textContent = opts.title || 'Aus Medien-Galerie wählen';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'media-picker-close';
    closeBtn.className = 'ed-btn ed-btn-sm';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeMediaPickerModal);
    head.append(titleEl, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    body.style.cssText = 'display:flex;flex-direction:column;gap:10px;overflow-y:auto;';

    const bar = document.createElement('div');
    bar.className = 'ed-import-deck-bar';

    const scopeSel = document.createElement('select');
    scopeSel.id = 'media-picker-scope';
    scopeSel.className = 'ed-input';
    [
      { v: 'all', l: 'Alle (Deck + Global)' },
      { v: 'deck', l: 'Nur dieses Deck' },
      { v: 'shared', l: 'Nur Globale Bibliothek' }
    ].forEach((o) => {
      const opt = document.createElement('option');
      opt.value = o.v;
      opt.textContent = o.l;
      scopeSel.appendChild(opt);
    });

    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.id = 'media-picker-search';
    searchInp.className = 'ed-input';
    searchInp.placeholder = 'Suchen...';
    searchInp.style.flex = '1';

    const upInp = document.createElement('input');
    upInp.type = 'file';
    upInp.id = 'media-picker-upload';
    upInp.accept = filterKind === 'video'
      ? 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v'
      : (filterKind === 'image' ? 'image/*' : 'image/*,video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v');
    upInp.multiple = true;
    upInp.style.display = 'none';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'ed-btn ed-btn-sm';
    upBtn.textContent = '+ Hochladen';
    upBtn.addEventListener('click', () => upInp.click());

    bar.append(scopeSel, searchInp, upInp, upBtn);

    const grid = document.createElement('div');
    grid.id = 'media-picker-grid';
    grid.className = 'ed-media-picker-grid';

    const renderPickerGrid = () => {
      grid.innerHTML = '';
      const q = pickerQuery.trim().toLowerCase();
      const filtered = items.filter((it) => {
        if (pickerScope !== 'all' && it.scope !== pickerScope) return false;
        if (filterKind !== 'all' && it.kind !== filterKind) return false;
        if (q && !String(it.name || '').toLowerCase().includes(q)) return false;
        return true;
      });
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'ed-import-hint';
        empty.style.cssText = 'grid-column:1/-1;text-align:center;padding:24px;';
        empty.textContent = 'Keine passenden Medien vorhanden. Nutze "+ Hochladen", um Dateien hinzuzufügen.';
        grid.appendChild(empty);
        return;
      }
      filtered.forEach((it) => {
        grid.appendChild(buildMediaCardElement(it, {
          allowManage: false,
          onSelect: (chosen) => {
            closeMediaPickerModal();
            if (typeof opts.onPick === 'function') opts.onPick(chosen);
            refreshMediaLibrary();
          }
        }));
      });
    };

    scopeSel.addEventListener('change', () => {
      pickerScope = scopeSel.value;
      renderPickerGrid();
    });
    searchInp.addEventListener('input', () => {
      pickerQuery = searchInp.value;
      renderPickerGrid();
    });
    upInp.addEventListener('change', async () => {
      const targetScope = pickerScope === 'shared' ? 'shared' : 'deck';
      const saved = await uploadMediaFilesToScope(upInp.files, targetScope);
      upInp.value = '';
      if (saved.length) {
        const refreshed = await fetchMediaAssets('all');
        items = Array.isArray(refreshed.items) ? refreshed.items : [];
        mediaLibItems = items;
        mediaLibCounts = { deck: refreshed.deckCount || 0, shared: refreshed.sharedCount || 0 };
        renderPickerGrid();
        showToast(`${saved.length} Datei(en) hochgeladen ✓`);
      }
    });

    body.append(bar, grid);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());

    mediaPickerModalEl.innerHTML = '';
    mediaPickerModalEl.appendChild(modal);
    mediaPickerModalEl.onclick = (e) => {
      if (e.target === mediaPickerModalEl) closeMediaPickerModal();
    };
    mediaPickerModalEl.classList.add('open');
    mediaPickerModalEl.setAttribute('aria-hidden', 'false');
    renderPickerGrid();
  }

  function closeDeckLintModal() {
    if (!deckLintModalEl) return;
    deckLintModalEl.classList.remove('open');
    deckLintModalEl.setAttribute('aria-hidden', 'true');
    deckLintModalEl.innerHTML = '';
  }

  function openDeckLintModal() {
    if (!deckLintModalEl) return;
    closePopups();
    closeAllDialogs();
    syncCanvasToSlide(slideHasEditor);

    let activeFilter = 'all';
    const modal = document.createElement('div');
    modal.className = 'ed-dialog-modal ed-lint-modal';
    modal.style.maxWidth = '720px';
    modal.style.width = '92vw';

    const head = document.createElement('div');
    head.className = 'ed-dialog-head';
    const titleEl = document.createElement('h3');
    titleEl.textContent = 'Pre-Flight Deck-Check';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ed-btn ed-btn-xs';
    closeBtn.textContent = '× Schließen';
    closeBtn.addEventListener('click', closeDeckLintModal);
    head.append(titleEl, closeBtn);

    const body = document.createElement('div');
    body.className = 'ed-dialog-body';
    body.style.cssText = 'display:flex; flex-direction:column; gap:10px; max-height:72vh; overflow:hidden;';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;';
    const scorePill = document.createElement('span');
    scorePill.id = 'ed-lint-score';
    scorePill.style.cssText = 'font-weight:700; font-size:13px; padding:4px 10px; border-radius:999px; background:#0f172a; border:1px solid #334155;';

    const filterRow = document.createElement('div');
    filterRow.style.cssText = 'display:flex; flex-wrap:wrap; align-items:center; gap:5px;';
    const fixAllBtn = document.createElement('button');
    fixAllBtn.type = 'button';
    fixAllBtn.id = 'btn-lint-fix-all';
    fixAllBtn.className = 'ed-btn ed-btn-xs ed-primary';

    topBar.append(scorePill, filterRow, fixAllBtn);

    const listEl = document.createElement('div');
    listEl.className = 'ed-lint-list';
    listEl.style.cssText = 'display:flex; flex-direction:column; gap:7px; overflow-y:auto; padding-right:2px;';

    const renderLint = () => {
      syncCanvasToSlide(slideHasEditor);
      const report = lintDeckSpec(spec, {
        defaultBg: THEME_DEFAULTS.bg,
        defaultTxt: THEME_DEFAULTS.txt
      });
      const { issues, summary } = report;
      const scoreColor = summary.score >= 90 ? '#34d399' : (summary.score >= 70 ? '#fbbf24' : '#f87171');
      scorePill.style.color = scoreColor;
      scorePill.style.borderColor = scoreColor;
      scorePill.textContent = summary.total === 0
        ? '100 / 100 · Bereit für den Vortrag ✓'
        : `Score: ${summary.score} / 100 (${summary.errors} Fehler · ${summary.warnings} Warnungen · ${summary.infos} Hinweise)`;

      filterRow.innerHTML = '';
      [
        ['all', `Alle (${summary.total})`],
        ['error', `Fehler (${summary.errors})`],
        ['warn', `Warnungen (${summary.warnings})`],
        ['info', `Hinweise (${summary.infos})`]
      ].forEach(([fid, flbl]) => {
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'ed-btn ed-btn-xs' + (activeFilter === fid ? ' active' : '');
        fb.dataset.lintFilter = fid;
        fb.textContent = flbl;
        fb.addEventListener('click', () => {
          activeFilter = fid;
          renderLint();
        });
        filterRow.appendChild(fb);
      });

      if (summary.fixable > 0) {
        fixAllBtn.style.display = '';
        fixAllBtn.textContent = `Alle Auto-Fixes (${summary.fixable})`;
        fixAllBtn.onclick = () => {
          let fixedCount = 0;
          runDeckUndoable('Deck-Check Auto-Fixes', () => {
            issues.filter((it) => it.fixable).forEach((it) => {
              if (applyLintAutoFix(spec, it)) fixedCount++;
            });
          });
          if (fixedCount > 0) {
            selectSlide(curTopic, curSlide);
            setDirty(true);
            refreshOutlinePanel();
            refreshInspectorPanel();
            previewCtrl.refresh();
            showToast(`${fixedCount} Problem(e) automatisch behoben ✓`);
            renderLint();
          }
        };
      } else {
        fixAllBtn.style.display = 'none';
      }

      listEl.innerHTML = '';
      const visible = activeFilter === 'all' ? issues : issues.filter((it) => it.severity === activeFilter);
      if (!visible.length) {
        const okBox = document.createElement('div');
        okBox.style.cssText = 'padding:20px; text-align:center; border-radius:8px; background:#0b1222; border:1px solid #1e293b; color:#34d399; font-size:13px;';
        okBox.textContent = summary.total === 0
          ? 'Keine Auffälligkeiten gefunden. Alle Folien, Kontraste und Positionen sehen sauber aus!'
          : 'Keine Einträge in dieser Kategorie.';
        listEl.appendChild(okBox);
        return;
      }

      const sevMeta = {
        error: { label: 'FEHLER', bg: 'rgba(248,113,113,0.16)', fg: '#f87171', border: '#f87171' },
        warn: { label: 'WARNUNG', bg: 'rgba(251,191,36,0.14)', fg: '#fbbf24', border: '#fbbf24' },
        info: { label: 'HINWEIS', bg: 'rgba(56,189,248,0.14)', fg: '#38bdf8', border: '#38bdf8' }
      };

      visible.forEach((it) => {
        const sm = sevMeta[it.severity] || sevMeta.info;
        const card = document.createElement('div');
        card.className = 'ed-lint-item';
        card.dataset.lintCode = it.code;
        card.style.cssText = 'display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:9px 11px; border-radius:8px; background:#0b1222; border:1px solid #22304d;';

        const leftCol = document.createElement('div');
        leftCol.style.cssText = 'display:flex; flex-direction:column; gap:4px; min-width:0; flex:1;';
        const metaRow = document.createElement('div');
        metaRow.style.cssText = 'display:flex; align-items:center; gap:6px; flex-wrap:wrap;';
        const badge = document.createElement('span');
        badge.style.cssText = `font-size:10px; font-weight:700; padding:1px 6px; border-radius:999px; background:${sm.bg}; color:${sm.fg}; border:1px solid ${sm.border};`;
        badge.textContent = sm.label;
        const loc = document.createElement('span');
        loc.style.cssText = 'font-size:12px; font-weight:600; color:#e2e8f0;';
        loc.textContent = it.topicIdx >= 0 ? `Folie "${it.slideTitle}"` : it.slideTitle;
        metaRow.append(badge, loc);

        const msg = document.createElement('div');
        msg.style.cssText = 'font-size:12px; color:#cbd5e1; line-height:1.4;';
        msg.textContent = it.message;
        leftCol.append(metaRow, msg);

        const btnCol = document.createElement('div');
        btnCol.style.cssText = 'display:flex; align-items:center; gap:5px; flex-shrink:0;';

        if (it.fixable) {
          const fixBtn = document.createElement('button');
          fixBtn.type = 'button';
          fixBtn.className = 'ed-btn ed-btn-xs ed-primary';
          fixBtn.textContent = 'Auto-Fix';
          fixBtn.addEventListener('click', () => {
            let ok = false;
            runDeckUndoable('Deck-Check Auto-Fix', () => {
              ok = applyLintAutoFix(spec, it);
            });
            if (ok) {
              selectSlide(curTopic, curSlide);
              setDirty(true);
              refreshOutlinePanel();
              refreshInspectorPanel();
              previewCtrl.refresh();
              showToast('Problem behoben ✓');
              renderLint();
            }
          });
          btnCol.appendChild(fixBtn);
        }

        if (it.topicIdx >= 0 && it.slideIdx >= 0) {
          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'ed-btn ed-btn-xs';
          jumpBtn.textContent = 'Zur Folie →';
          jumpBtn.addEventListener('click', () => {
            closeDeckLintModal();
            selectSlide(it.topicIdx, it.slideIdx);
            if (it.modIdx >= 0) {
              const objs = canvasCtrl.getObjects();
              if (objs[it.modIdx]) {
                inspectorTab = 'module';
                canvasCtrl.selectModuleById(objs[it.modIdx].id);
              }
            }
          });
          btnCol.appendChild(jumpBtn);
        } else if (it.code === 'theme-contrast') {
          const thBtn = document.createElement('button');
          thBtn.type = 'button';
          thBtn.className = 'ed-btn ed-btn-xs';
          thBtn.textContent = 'Theme prüfen →';
          thBtn.addEventListener('click', () => {
            closeDeckLintModal();
            inspectorTab = 'deck';
            refreshInspectorPanel();
          });
          btnCol.appendChild(thBtn);
        }

        card.append(leftCol, btnCol);
        listEl.appendChild(card);
      });
    };

    body.append(topBar, listEl);
    modal.append(head, body);
    modal.addEventListener('click', (e) => e.stopPropagation());
    deckLintModalEl.innerHTML = '';
    deckLintModalEl.appendChild(modal);
    deckLintModalEl.onclick = (e) => {
      if (e.target === deckLintModalEl) closeDeckLintModal();
    };
    deckLintModalEl.classList.add('open');
    deckLintModalEl.setAttribute('aria-hidden', 'false');
    renderLint();
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.ed-export-wrap') && !e.target.closest('.ed-export-menu')) {
      exportMenu.classList.remove('open');
    }
    if (!e.target.closest('.ed-theme-wrap') && !e.target.closest('.ed-theme-menu')) {
      themeMenu.classList.remove('open');
    }
    if (!e.target.closest('.ed-ctx-menu')) {
      ctxMenu.classList.remove('open');
    }
  });

  // Keyboard shortcuts
  const onKeyDown = (e) => {
    const activeRoot = typeof document.getElementById === 'function'
      ? document.getElementById('wysiwyg-editor')
      : root;
    if (activeRoot && activeRoot !== root) return;

    const tag = e.target?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable;
    const mod = e.ctrlKey || e.metaKey;

    if (e.key === 'Escape') {
      closePopups();
      if (isAnyDialogOpen()) {
        closeAllDialogs();
        return;
      }
      if (previewCtrl.isModalOpen()) {
        if (previewCtrl.isFullscreen()) previewCtrl.setFullscreen(false);
        else previewCtrl.closeModal();
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'k' && !e.shiftKey) {
      e.preventDefault();
      if (cmdPaletteModalEl?.classList.contains('open')) closeCommandPaletteModal();
      else openCommandPaletteModal();
      return;
    }

    if (mod && e.key.toLowerCase() === 'f' && e.shiftKey) {
      e.preventDefault();
      if (findReplaceModalEl?.classList.contains('open')) closeFindReplaceModal();
      else openFindReplaceModal();
      return;
    }

    if (isAnyDialogOpen()) return;

    if (previewCtrl.isModalOpen()) {
      if (e.key === ' ') {
        e.preventDefault();
        previewCtrl.stepModal(e.shiftKey ? -1 : 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        previewCtrl.stepModal(-1);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        previewCtrl.stepModal(1);
      } else if (!mod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        previewCtrl.toggleFullscreen();
      } else if (!mod && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        if (previewCtrl.isFullscreen()) previewCtrl.setFullscreen(false);
        previewCtrl.setModalTab('presenter');
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveDeck();
      return;
    }

    if (isTyping) return;

    if (e.key === '?' || (!mod && e.shiftKey && e.key === '/')) {
      e.preventDefault();
      openHelpModal();
      return;
    }

    if (!mod && e.key.toLowerCase() === 't') {
      e.preventDefault();
      openTemplateModal();
      return;
    }

    if (!mod && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      startScreenCtrl.open();
      return;
    }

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
    } else if (mod && e.key.toLowerCase() === 'g') {
      e.preventDefault();
      toggleGroupSelection(e.shiftKey ? 'ungroup' : 'auto');
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      const sel = canvasCtrl.getSelectedModule();
      if (sel) {
        e.preventDefault();
        deleteModuleById(sel.id);
      }
    } else if (!mod && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      const open = previewCtrl.toggleSplit();
      syncSplitUi(open);
      requestAnimationFrame(() => canvasCtrl.fitToView());
    } else if (!mod && e.key.toLowerCase() === 'r') {
      e.preventDefault();
      previewCtrl.openModal('presenter');
    } else if (!mod && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      toggleNotesDockCollapse();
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
      const selObjs = (canvasCtrl.getSelectedObjects?.() || []).filter((o) => !o.locked);
      if (!selObjs.length) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      selObjs.forEach((o) => {
        const nx = Math.round(o.fabricObj.left) + dx;
        const ny = Math.round(o.fabricObj.top) + dy;
        canvasCtrl.updateModuleVisual(o.id, { x: nx, y: ny });
      });
      commitSlideHistory(true);
      scheduleActiveOutlineSync();
      const primary = canvasCtrl.getSelectedModule() || selObjs[0];
      const dims = calcScaledDimensions(primary.fabricObj);
      const px = Math.round(primary.fabricObj.left);
      const py = Math.round(primary.fabricObj.top);
      if (inspectorTab !== 'module' || !updateInspectorBounds(inspectorEl, { x: px, y: py, w: dims.w, h: dims.h })) {
        refreshInspectorPanel();
      }
    }
  };
  document.addEventListener('keydown', onKeyDown);

  buildPalette();
  selectSlide(initialPos.ti, initialPos.si);
  requestAnimationFrame(() => canvasCtrl.fitToView());
  if ((typeof window !== 'undefined' && window.__SHOWKIT_HOME) || bootParams.has('home')) {
    startScreenCtrl.open();
  }
  return { spec, canvas: canvasCtrl, preview: previewCtrl, startScreen: startScreenCtrl };
}

// Browser auto-boot whenever ?edit or ?home is present (?edit, ?edit=1, ?edit=2, ?home=1)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const params = new URLSearchParams(window.location?.search || '');
  if (params.has('edit') || params.has('home') || window.__SHOWKIT_HOME) {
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
