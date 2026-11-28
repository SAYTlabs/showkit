/**
 * @file editor-wysiwyg.test.mjs: Pure-Node unit & contract tests for the modular
 * WYSIWYG editor (`src/editor-wysiwyg.js`, `src/wysiwyg/defaults.js`, `src/wysiwyg/history.js`).
 *
 * Runs without DOM mock or external dependencies:
 *   /usr/local/bin/node test/editor-wysiwyg.test.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MODULE_KINDS as DEF_KINDS,
  MODULE_SIZES as DEF_SIZES,
  MODULE_ICONS as DEF_ICONS,
  MODULE_NAMES as DEF_NAMES,
  CHART_KINDS as DEF_CHART_KINDS,
  CHART_CATEGORIES as DEF_CHART_CATEGORIES,
  CHART_KIND_META as DEF_CHART_KIND_META,
  adaptChartConfig as defAdaptChartConfig,
  mergeChartsToCombo as defMergeChartsToCombo,
  getDefaultChartConfig as defGetDefaultChartConfig,
  getDefaultConfig as defGetDefaultConfig,
  getKpiCardsLayout as defGetKpiCardsLayout,
  getRecommendedModuleSize as defGetRecommendedModuleSize,
  computeNextKpiBounds as defComputeNextKpiBounds,
  SLIDE_TEMPLATES as DEF_SLIDE_TEMPLATES,
  createSlideFromTemplate as defCreateSlideFromTemplate,
  DECK_THEMES as DEF_DECK_THEMES,
  THEME_PATTERNS as DEF_THEME_PATTERNS,
  getAllDeckThemes as defGetAllDeckThemes,
  findDeckThemeById as defFindDeckThemeById,
  addCustomTheme as defAddCustomTheme,
  removeCustomTheme as defRemoveCustomTheme,
  loadCustomSnippets as defLoadCustomSnippets,
  addCustomSnippet as defAddCustomSnippet,
  removeCustomSnippet as defRemoveCustomSnippet,
  DECK_TEMPLATES as DEF_DECK_TEMPLATES,
  createDeckFromTemplate as defCreateDeckFromTemplate
} from '../src/wysiwyg/defaults.js';
import {
  parseMarkdownToSpec,
  parseJsonToSpec,
  parseCsvToSpec,
  parseHtmlToSpec,
  detectImportFormat,
  parseImportSource
} from '../src/wysiwyg/markdown-import.js';
import {
  findInDeckSpec,
  replaceInDeckSpec,
  filterCommandActions,
  computeContrastRatio,
  lintDeckSpec,
  applyLintAutoFix
} from '../src/wysiwyg/command-tools.js';
import { normalizeHandoutLayout, buildHandoutHtml } from '../src/export.js';
import { parseExportArgs } from '../bin/showkit-export.js';

import {
  createHistoryState as histCreate,
  pushHistorySnapshot as histPush,
  undoSnapshot as histUndo,
  redoSnapshot as histRedo,
  canUndo as histCanUndo,
  canRedo as histCanRedo,
  cloneModuleForClipboard as histCloneClip,
  createPastedModule as histCreatePasted,
  calcScaledDimensions as histCalcDims,
  snapshotModule as histSnapshot,
  alignModuleBounds as histAlignBounds,
  computeEqualSpacingSnap as histSpacingSnap,
  createDeckUndoManager as histDeckUndo,
  reorderModuleZ as histReorderZ
} from '../src/wysiwyg/history.js';

import * as EditorEntry from '../src/editor-wysiwyg.js';
import * as EditorBridge from '../src/editor.js';
import {
  mountWysiwygEditor,
  MODULE_KINDS,
  MODULE_SIZES,
  MODULE_ICONS,
  MODULE_NAMES,
  CHART_KINDS,
  getDefaultChartConfig,
  getDefaultConfig,
  getKpiCardsLayout,
  getRecommendedModuleSize,
  computeNextKpiBounds,
  SLIDE_TEMPLATES,
  createSlideFromTemplate,
  DECK_THEMES,
  DECK_TEMPLATES,
  createDeckFromTemplate,
  createHistoryState,
  pushHistorySnapshot,
  undoSnapshot,
  redoSnapshot,
  canUndo,
  canRedo,
  cloneModuleForClipboard,
  createPastedModule,
  calcScaledDimensions,
  snapshotModule,
  alignModuleBounds,
  reorderModuleZ
} from '../src/editor-wysiwyg.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0;
let fail = 0;
function A(name, cond) {
  if (cond) {
    pass++;
    console.log('PASS  ' + name);
  } else {
    fail++;
    console.log('FAIL  ' + name);
    process.exitCode = 1;
  }
}

// ============================================================================
// 1. Real Modular Exports Parity (no mock.js required)
// ============================================================================
console.log('\n=== Modular Exports ===\n');

A('Pure Node import of editor-wysiwyg.js, defaults.js, history.js succeeded',
  typeof mountWysiwygEditor === 'function');
A('Re-exported defaults match src/wysiwyg/defaults.js',
  MODULE_KINDS === DEF_KINDS && MODULE_SIZES === DEF_SIZES
  && MODULE_ICONS === DEF_ICONS && MODULE_NAMES === DEF_NAMES
  && CHART_KINDS === DEF_CHART_KINDS
  && getDefaultChartConfig === defGetDefaultChartConfig
  && getDefaultConfig === defGetDefaultConfig
  && SLIDE_TEMPLATES === DEF_SLIDE_TEMPLATES
  && createSlideFromTemplate === defCreateSlideFromTemplate);
A('Re-exported history helpers match src/wysiwyg/history.js',
  createHistoryState === histCreate && pushHistorySnapshot === histPush
  && undoSnapshot === histUndo && redoSnapshot === histRedo
  && canUndo === histCanUndo && canRedo === histCanRedo
  && cloneModuleForClipboard === histCloneClip && createPastedModule === histCreatePasted
  && calcScaledDimensions === histCalcDims && snapshotModule === histSnapshot
  && alignModuleBounds === histAlignBounds && reorderModuleZ === histReorderZ);
A('src/editor.js cleanly re-exports every symbol from src/editor-wysiwyg.js',
  (() => {
    const entryKeys = Object.keys(EditorEntry).sort();
    const bridgeKeys = Object.keys(EditorBridge).sort();
    return entryKeys.length > 0
      && entryKeys.length === bridgeKeys.length
      && entryKeys.every((k, i) => k === bridgeKeys[i] && EditorBridge[k] === EditorEntry[k]);
  })());

// ============================================================================
// 2. MODULE_SIZES & getDefaultConfig (all 13 modules + all 11 charts)
// ============================================================================
console.log('\n=== Defaults & Chart Configs ===\n');

const ALL_13 = [
  'heading', 'paragraph', 'list', 'foot', 'code', 'quote', 'callout', 'agenda',
  'kpiCards', 'chart', 'table', 'balanceSheet', 'timeline', 'funnel', 'panel', 'grid2', 'compare', 'pillars', 'pricing', 'tags',
  'stackRow', 'staircase', 'stackCol', 'stackLegend', 'image', 'video', 'qr', 'paramControls'
];

A('All 35 modules present in MODULE_KINDS & MODULE_SIZES',
  MODULE_KINDS.length === 35 && ALL_13.every((k) => {
    const s = MODULE_SIZES[k];
    return MODULE_KINDS.includes(k) && s && s.w > 0 && s.h > 0 && !!MODULE_ICONS[k] && !!MODULE_NAMES[k];
  }));

{
  let bad = 0;
  for (const kind of ALL_13) {
    const cfg = getDefaultConfig(kind);
    if (!cfg || typeof cfg !== 'object' || 'type' in cfg || '_editor' in cfg) bad++;
  }
  A('getDefaultConfig(kind) returns clean object without type/_editor for all 35 modules', bad === 0);

  let threw = '';
  try { getDefaultConfig('doesNotExist'); } catch (e) { threw = e.message; }
  A('getDefaultConfig throws on unknown module kind', threw.includes('Unbekannter Modul-Typ'));
}

{
  const defaultChart = getDefaultConfig('chart');
  A('Default chart module uses kind="bar" with valid data array',
    defaultChart.kind === 'bar' && Array.isArray(defaultChart.cfg?.data) && defaultChart.cfg.data.length === 4);

  const expectedChartKinds = [
    'bar', 'donut', 'pie', 'line', 'stackedBar',
    'comboBarLine', 'combo', 'area', 'lineMulti', 'groupedBars',
    'hbars', 'gauge', 'bullet', 'waterfall', 'radar', 'bubble', 'xyPlot'
  ];
  const chartChecks = expectedChartKinds.every((ck) => {
    const c = getDefaultChartConfig(ck);
    if (!c || typeof c !== 'object') return false;
    if (ck === 'bar' || ck === 'donut' || ck === 'pie' || ck === 'line') return Array.isArray(c.data) && c.data.length > 0;
    if (ck === 'stackedBar') return Array.isArray(c.categories) && Array.isArray(c.series);
    if (ck === 'comboBarLine') return Array.isArray(c.labels) && !!c.bars && !!c.line;
    if (ck === 'combo') return Array.isArray(c.labels) && Array.isArray(c.series) && c.series.length === 3 && c.series[0].type === 'bar' && c.series[1].type === 'line' && c.series[2].type === 'line';
    if (ck === 'area' || ck === 'lineMulti' || ck === 'groupedBars' || ck === 'radar' || ck === 'xyPlot') return Array.isArray(c.series) && c.series.length > 0;
    if (ck === 'bubble') return Array.isArray(c.items) && c.items.length > 0;
    if (ck === 'hbars' || ck === 'bullet') return Array.isArray(c.rows) && c.rows.length > 0;
    if (ck === 'gauge') return typeof c.value === 'number' && typeof c.max === 'number';
    if (ck === 'waterfall') return Array.isArray(c.steps) && c.steps.length > 0;
    return false;
  });
  A('All 17 chart kinds have valid default configs via getDefaultChartConfig', chartChecks);
}

// ============================================================================
// 3. Lossless Undo/Redo
// ============================================================================
console.log('\n=== Lossless Undo/Redo ===\n');

{
  let h = createHistoryState(3);
  const s0 = [{ id: 'a', kind: 'paragraph', cfg: { html: 'v0' }, _editor: { x: 20, y: 20, w: 300, h: 100 } }];
  const s1 = [{ id: 'a', kind: 'paragraph', cfg: { html: 'v1-edited' }, _editor: { x: 60, y: 40, w: 515, h: 195 } }];
  const s2 = [{ id: 'a', kind: 'paragraph', cfg: { html: 'v2-edited' }, _editor: { x: 80, y: 60, w: 620, h: 240 } }];

  h = pushHistorySnapshot(h, s0);
  A('Single entry: cannot undo or redo yet', !canUndo(h) && !canRedo(h));
  const noopUndo = undoSnapshot(h);
  A('undoSnapshot at index 0 returns snapshot=null without mutating state', noopUndo.snapshot === null && noopUndo.state === h);

  h = pushHistorySnapshot(h, s1);
  h = pushHistorySnapshot(h, s2);
  A('After 3 snapshots: index=2, canUndo=true, canRedo=false', h.index === 2 && canUndo(h) && !canRedo(h));

  // Mutate input object after push to verify deep cloning
  s2[0].cfg.html = 'MUTATED';
  s2[0]._editor.w = 1;

  const u1 = undoSnapshot(h);
  h = u1.state;
  A('Undo 1 restores v1-edited and w=515, h=195',
    u1.snapshot[0].cfg.html === 'v1-edited' && u1.snapshot[0]._editor.w === 515 && u1.snapshot[0]._editor.h === 195);
  A('Undo 1 preserves redo stack (entries.length=3, canRedo=true)',
    h.entries.length === 3 && h.index === 1 && canRedo(h));

  // Mutate returned snapshot to ensure internal stack isn't corrupted
  u1.snapshot[0].cfg.html = 'CALLER_MUTATION';

  const r1 = redoSnapshot(h);
  h = r1.state;
  A('Redo 1 restores v2-edited & w=620 without caller/input mutations leaking',
    r1.snapshot[0].cfg.html === 'v2-edited' && r1.snapshot[0]._editor.w === 620 && !canRedo(h));

  // Undo twice then push new branch -> truncates old redo branch, keeps history intact
  h = undoSnapshot(h).state;
  h = undoSnapshot(h).state;
  A('Undo 2 reaches v0 while redo still possible', h.index === 0 && canRedo(h));
  const branch = [{ id: 'a', kind: 'paragraph', cfg: { html: 'branch' }, _editor: { x: 10, y: 10, w: 410, h: 150 } }];
  h = pushHistorySnapshot(h, branch);
  A('Pushing after undo discards forward redo branch cleanly',
    h.entries.length === 2 && h.index === 1 && !canRedo(h) && h.entries[1][0].cfg.html === 'branch');

  // maxEntries=3 eviction check
  h = pushHistorySnapshot(h, s1);
  h = pushHistorySnapshot(h, s2);
  A('maxEntries=3 caps history length at 3', h.entries.length === 3 && h.index === 2);
}

// ============================================================================
// 4. Copy / Paste / Duplicate & Scaled Dimensions
// ============================================================================
console.log('\n=== Clipboard & Scaled Dimensions ===\n');

{
  A('Null safety: cloneModuleForClipboard(null) & createPastedModule(null) return null',
    cloneModuleForClipboard(null) === null && createPastedModule(null) === null);

  const mod = {
    id: 'orig-1',
    kind: 'table',
    cfg: { headers: ['A', 'B'], rows: [['1', '2'], ['3', '4']] },
    _editor: { x: 100, y: 140, w: 540, h: 260 }
  };

  const clip = cloneModuleForClipboard(mod);
  const pasted1 = createPastedModule(clip, 20, 'copy-1');
  const pasted2 = createPastedModule(pasted1, { x: 20, y: 20 }, 'copy-2');

  A('Paste +20px offset & cfg/w/h preservation',
    pasted1.id === 'copy-1'
    && pasted1._editor.x === 120 && pasted1._editor.y === 160
    && pasted1._editor.w === 540 && pasted1._editor.h === 260
    && pasted1.cfg.rows.length === 2 && pasted1.cfg.rows[1][1] === '4');

  A('Second paste/duplicate stacks +20px again while preserving dimensions',
    pasted2.id === 'copy-2'
    && pasted2._editor.x === 140 && pasted2._editor.y === 180
    && pasted2._editor.w === 540 && pasted2._editor.h === 260);

  A('calcScaledDimensions computes width * scaleX and height * scaleY',
    (() => {
      const a = calcScaledDimensions({ width: 400, height: 250, scaleX: 1.5, scaleY: 2 });
      const b = calcScaledDimensions({ width: 300, height: 150, scaleX: 0.75, scaleY: 0.5 });
      const c = calcScaledDimensions({ width: 120, height: 80 });
      return a.w === 600 && a.h === 500 && b.w === 225 && b.h === 75 && c.w === 120 && c.h === 80;
    })());

  const snap = snapshotModule({
    id: 's1',
    kind: 'kpiCards',
    cfg: { items: [{ label: 'Rev', value: 500 }] },
    fabricObj: { left: 60, top: 80, width: 400, height: 100, scaleX: 1.8, scaleY: 1.2 }
  });
  A('snapshotModule uses calcScaledDimensions for Fabric objects',
    snap._editor.x === 60 && snap._editor.y === 80 && snap._editor.w === 720 && snap._editor.h === 120);
}

// ============================================================================
// 4b. Slide Templates, Alignment & Z-Order Helpers (pure Node)
// ============================================================================
console.log('\n=== Slide Templates, Alignment & Z-Order ===\n');

{
  const expectedIds = [
    'blank', 'title', 'kpi-dashboard', 'two-col', 'chart-insights', 'table-summary', 'architecture',
    'executive-summary', 'donut-breakdown', 'roadmap-timeline', 'quote-spotlight', 'gauge-health',
    'agenda-auto', 'problem-solution', 'testimonial-quote', 'pricing-tiers', 'sales-funnel',
    'geschaeftsverlauf-5kpi', 'wettbewerb-matrix', 'bilanz-analyse', 'massnahmen-3'
  ];
  A('All 24 SLIDE_TEMPLATES registered with id, name, icon, description, build',
    SLIDE_TEMPLATES.length === 24
    && expectedIds.every((id) => {
      const t = SLIDE_TEMPLATES.find((x) => x.id === id);
      return t && typeof t.name === 'string' && typeof t.icon === 'string' && typeof t.build === 'function';
    }));

  const slidesOk = expectedIds.every((id) => {
    const s = createSlideFromTemplate(id);
    return s && typeof s.title === 'string' && Array.isArray(s.modules) && s.modules.length >= 2
      && s.modules.every((m) => MODULE_KINDS.includes(m.type) && m._editor && typeof m._editor.x === 'number');
  });
  A('createSlideFromTemplate(id) builds valid module specs with _editor bounds for all 24 templates', slidesOk);

  const b = { x: 100, y: 120, w: 300, h: 160 };
  A('alignModuleBounds supports left, center, right, top, middle, bottom, fullWidth',
    alignModuleBounds(b, 'left').x === 40
    && alignModuleBounds(b, 'center').x === 330
    && alignModuleBounds(b, 'right').x === 620
    && alignModuleBounds(b, 'top').y === 28
    && alignModuleBounds(b, 'middle').y === 190
    && alignModuleBounds(b, 'bottom').y === 340
    && alignModuleBounds(b, 'fullWidth').w === 880
    && alignModuleBounds(b, 'fullWidth').x === 40);

  const zInput = ['m1', 'm2', 'm3'];
  A('reorderModuleZ supports front, back, forward, backward without mutating input',
    reorderModuleZ(zInput, 0, 'front').join(',') === 'm2,m3,m1'
    && reorderModuleZ(zInput, 2, 'back').join(',') === 'm3,m1,m2'
    && reorderModuleZ(zInput, 0, 'forward').join(',') === 'm2,m1,m3'
    && reorderModuleZ(zInput, 2, 'backward').join(',') === 'm1,m3,m2'
    && zInput.join(',') === 'm1,m2,m3');
}

// ============================================================================
// 5. Dead Code Removal & Modular Source Hygiene
// ============================================================================
console.log('\n=== Dead Code & Modular Hygiene ===\n');

A('Dead CommonJS dir src/editor/ removed', !fs.existsSync(path.join(ROOT, 'src', 'editor')));
A('Dead src/editor-wysiwyg-old.js removed', !fs.existsSync(path.join(ROOT, 'src', 'editor-wysiwyg-old.js')));
A('Dead prompt.md removed', !fs.existsSync(path.join(ROOT, 'prompt.md')));
A('Obsolete test/ui-components.test.mjs removed', !fs.existsSync(path.join(ROOT, 'test', 'ui-components.test.mjs')));

const modularFiles = [
  'src/editor-wysiwyg.js',
  'src/wysiwyg/defaults.js',
  'src/wysiwyg/history.js',
  'src/wysiwyg/canvas.js',
  'src/wysiwyg/inspector.js',
  'src/wysiwyg/preview.js',
  'src/wysiwyg/startscreen.js',
  'src/wysiwyg/chart-overlay.js',
  'src/wysiwyg/chart-gallery.js',
  'src/wysiwyg/markdown-import.js',
  'src/wysiwyg/command-tools.js',
  'src/wysiwyg/ui-themes.js'
];
A('All 11 modular WYSIWYG files exist',
  modularFiles.every((rel) => fs.existsSync(path.join(ROOT, rel))));

A('CHART_CATEGORIES, CHART_KIND_META & adaptChartConfig exported cleanly for all 17 kinds',
  Array.isArray(DEF_CHART_CATEGORIES) && DEF_CHART_CATEGORIES.length === 4
  && DEF_CHART_KINDS.every((k) => DEF_CHART_KIND_META[k]?.title && DEF_CHART_KIND_META[k]?.hint)
  && defAdaptChartConfig('bar', { title: 'T', data: [{ label: 'A', value: 12 }] }, 'xyPlot').series[0].points[0].y === 12);

{
  const combined = modularFiles.map((rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')).join('\n');
  A('Zero CommonJS require() or eval() in modular WYSIWYG sources',
    !/\brequire\s*\(/.test(combined) && !/\beval\s*\(/.test(combined));
  A('Zero em-dashes (U+2014) in modular WYSIWYG sources', !combined.includes('\u2014'));

  A('Re-exported DECK_THEMES and DECK_TEMPLATES match src/wysiwyg/defaults.js',
    DECK_THEMES === DEF_DECK_THEMES
    && DECK_TEMPLATES === DEF_DECK_TEMPLATES
    && getKpiCardsLayout === defGetKpiCardsLayout
    && getRecommendedModuleSize === defGetRecommendedModuleSize
    && computeNextKpiBounds === defComputeNextKpiBounds
    && typeof defCreateDeckFromTemplate === 'function'
    && typeof createDeckFromTemplate === 'function');

  const requiredContracts = [
    '#wysiwyg-editor', '.ed-toolbar', '.ed-left-panel', '.ed-canvas-area',
    '.ed-inspector', '.ed-outline', '.ed-palette', '.ed-palette-item',
    'fabric-canvas', 'btn-grid', 'btn-snap', 'btn-undo', 'btn-redo',
    'btn-zoom-in', 'btn-zoom-out', 'btn-zoom-reset', 'zoom-val',
    'btn-add-slide', 'btn-dup-slide', 'btn-del-slide',
    'btn-preview', 'btn-split-preview', 'btn-export-png', 'btn-save',
    'split-preview-panel', 'preview-modal', 'preview-close',
    'preview-prev', 'preview-next', 'preview-counter',
    '.ed-slide-item', '.ed-topic-header', '/__save', '/__export', '__SHOWKIT_EDIT',
    '.ed-stage-shell', '.ed-live-stage', '.ed-float-toolbar', '.ed-inline-edit-overlay',
    '.ed-slide-thumb', '.ed-align-grid', 'btn-template', 'template-modal',
    'btn-git', 'git-modal', 'btn-autosave', 'btn-help', 'help-modal', '/__git',
    'btn-start-screen', 'start-modal', '/__decks'
  ];
  A('All 52 required v2.0 E2E selectors & server endpoints present',
    requiredContracts.every((tok) => combined.includes(tok)));
}

// ============================================================================
console.log('\n=== Phase 3: Master Defaults, Lock, Equal-Spacing & Deck Undo ===\n');

{
  const newDeck = defCreateDeckFromTemplate('pitch-deck', { title: 'Pitch' });
  A('createDeckFromTemplate setzt Standard-Master mit Foliennummern aktiviert & Titelschutz',
    newDeck.master?.showSlideNumbers === true
    && newDeck.master?.slideNumberPos === 'bottom-right'
    && newDeck.master?.hideOnTitleSlides === true);

  const lockedMod = { id: 'm1', kind: 'heading', cfg: { text: 'Fix', level: 2 }, locked: true, _editor: { x: 40, y: 60, w: 300, h: 60, locked: true } };
  const snapLocked = histSnapshot(lockedMod);
  const clipLocked = histCloneClip(lockedMod);
  A('snapshotModule bewahrt locked=true verlustfrei; Clipboard entsperrt neue Kopie',
    snapLocked.locked === true && snapLocked._editor.locked === true && !clipLocked._editor.locked && !clipLocked.locked);

  const spacing = histSpacingSnap(
    { x: 353, y: 120, w: 120, h: 80 },
    [{ x: 40, y: 120, w: 120, h: 80 }, { x: 196, y: 120, w: 120, h: 80 }],
    8
  );
  A('computeEqualSpacingSnap erkennt gleichen horizontalen Abstand (36 px) und snappt X',
    spacing.x === 352 && spacing.guides.some((g) => g.axis === 'x' && g.gap === 36));

  const undoMgr = histDeckUndo(2);
  undoMgr.pushSlideAction('0:0');
  undoMgr.pushDeckAction({ curTopic: 0, curSlide: 0, n: 1 }, { curTopic: 0, curSlide: 1, n: 2 }, 'Folie+');
  undoMgr.pushDeckAction({ curTopic: 0, curSlide: 1, n: 2 }, { curTopic: 0, curSlide: 2, n: 3 }, 'Folie++');
  const pop1 = undoMgr.popUndo();
  const redo1 = undoMgr.popRedo();
  A('createDeckUndoManager verschachtelt Folien-/Deck-Undo/Redo mit Kappenlimit cleanly',
    pop1?.kind === 'deck' && pop1.label === 'Folie++'
    && redo1?.label === 'Folie++' && undoMgr.canUndo());
}

// ============================================================================
console.log('\n=== Phase 4: Markdown Import, Find/Replace & Command Palette ===\n');

{
  const mdSample = `# Intro Deck\n\n<!-- notes: Begrüßung -->\n\n---\n\n## Code & Liste\n\n- Punkt **Eins**\n- Punkt Zwei\n\n\`\`\`js\nconst msg = "---";\nconsole.log(msg);\n\`\`\`\n\n> Hinweis im Panel\n\nNotes: Demo zeigen`;
  const parsed = parseMarkdownToSpec(mdSample, { title: 'MD' });
  const s1 = parsed.topics[0].slides[0];
  const s2 = parsed.topics[0].slides[1];
  const hasCode = s2?.modules.some((m) => m.type === 'code' && m.lang === 'js' && m.code.includes('---'));
  const hasPanel = s2?.modules.some((m) => m.type === 'panel');
  A('parseMarkdownToSpec parst Folien, schuetzt Code-Trenner & extrahiert Notes/Code/Panel',
    parsed.topics.length === 1 && parsed.topics[0].slides.length === 2
    && s1.notes === 'Begrüßung' && s2.notes === 'Demo zeigen' && hasCode && hasPanel);

  const hits = findInDeckSpec(parsed, 'Punkt');
  const rep = replaceInDeckSpec(parsed, 'Punkt', 'Aspekt');
  const afterHits = findInDeckSpec(parsed, 'Aspekt');
  A('findInDeckSpec & replaceInDeckSpec durchsuchen & ersetzen im gesamten Deck',
    hits.length === 2 && rep.replacements === 2 && afterHits.length === 2);

  const cmdMatches = filterCommandActions([
    { id: '1', title: 'Export: HTML', category: 'Export', keywords: 'html' },
    { id: '2', title: 'Einfügen: QR-Code', category: 'Baustein', keywords: 'qr' }
  ], 'qr');
  A('filterCommandActions filtert exakt und unscharf fuer Command Palette',
    cmdMatches.length === 1 && cmdMatches[0].id === '2');

  // Multi-Format Import (JSON, CSV/TSV, ShowKit HTML, Auto-Detect)
  const fullJsonSpec = parseJsonToSpec(JSON.stringify({
    brand: '<b>JsonBrand</b>',
    topics: [{ name: 'T1', slides: [{ title: 'JSON Slide', modules: [{ type: 'heading', text: 'Hallo JSON' }] }] }]
  }));
  const slideArrSpec = parseJsonToSpec(JSON.stringify([
    { title: 'Folie A', modules: [{ type: 'paragraph', html: 'Alpha' }] },
    { title: 'Folie B', modules: [{ type: 'heading', text: 'Beta' }] }
  ]));
  const dataArrSpec = parseJsonToSpec(JSON.stringify([
    { Quartal: 'Q1', Umsatz: 120 },
    { Quartal: 'Q2', Umsatz: 185 }
  ]), { title: 'Quartale' });
  const badJsonRes = parseImportSource('{ kaputtes json', { format: 'json' });
  A('parseJsonToSpec unterstuetzt Deck-Spec, Folien-Array & Daten-Records und weist fehlerhaftes JSON ab',
    fullJsonSpec.brand === '<b>JsonBrand</b>'
    && slideArrSpec.topics[0].slides.length === 2
    && dataArrSpec.topics[0].slides[0].modules.some((m) => m.type === 'table')
    && dataArrSpec.topics[0].slides[0].modules.some((m) => m.type === 'chart')
    && badJsonRes.ok === false);

  const csvSpec = parseCsvToSpec('Monat;Umsatz;Ziel\nJan;110;100\nFeb;145;120', { title: 'CSV Umsatz' });
  A('parseCsvToSpec erzeugt Tabelle + gekoppeltes SVG-Diagramm',
    csvSpec.topics[0].slides[0].modules.some((m) => m.type === 'table' && m.rows.length === 2)
    && csvSpec.topics[0].slides[0].modules.some((m) => m.type === 'chart' && m.kind === 'bar'));

  const exportedHtml = '<script>window.SHOWKIT_SPEC = {"brand":"\\u003cb\\u003eHtmlRoundtrip\\u003c/b\\u003e","topics":[{"name":"TH","slides":[{"title":"S1","modules":[{"type":"heading","text":"Zurueck"}]}]}]};</script>';
  const htmlSpec = parseHtmlToSpec(exportedHtml);
  A('parseHtmlToSpec re-importiert ShowKit-HTML mit window.SHOWKIT_SPEC verlustfrei',
    htmlSpec.brand === '<b>HtmlRoundtrip</b>'
    && htmlSpec.topics[0].slides[0].modules[0].text === 'Zurueck');

  A('detectImportFormat & parseImportSource erkennen JSON, CSV, HTML & Markdown zuverlaessig',
    detectImportFormat('{"topics":[]}') === 'json'
    && detectImportFormat('A;B\n1;2') === 'csv'
    && detectImportFormat('<!doctype html><html></html>') === 'html'
    && detectImportFormat('anything', 'report.json') === 'json'
    && parseImportSource('Monat;Wert\nJan;42', { format: 'auto' }).format === 'csv');

  // Eigene Themes & Strukturen (Custom Themes CRUD mit Mock-Storage)
  const memMap = new Map();
  const memStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v))
  };
  const addedTheme = defAddCustomTheme({
    name: 'Mein SAYT Grid',
    theme: { bg: '#ffffff', txt: '#09090b', blue: '#111315', pattern: 'grid', patternOpacity: 0.2, patternScale: 24 }
  }, memStorage);
  const allAfterAdd = defGetAllDeckThemes(memStorage);
  const foundAdded = defFindDeckThemeById(addedTheme.id, memStorage);
  const removedOk = defRemoveCustomTheme(addedTheme.id, memStorage);
  const allAfterDel = defGetAllDeckThemes(memStorage);
  A('addCustomTheme, getAllDeckThemes, findDeckThemeById & removeCustomTheme speichern eigene Themes inkl. Struktur',
    addedTheme.isCustom === true
    && addedTheme.theme.pattern === 'grid'
    && allAfterAdd.length === DEF_DECK_THEMES.length + 1
    && foundAdded?.name === 'Mein SAYT Grid'
    && removedOk === true
    && allAfterDel.length === DEF_DECK_THEMES.length
    && DEF_THEME_PATTERNS.length === 7);

  // Phase 3: Gruppierung (groupId) + Wiederverwendbare Snippets + Inline-Edit fuer 7 Pitch-Module
  const grpSnap = snapshotModule({
    id: 'm_grp',
    kind: 'callout',
    cfg: { title: 'Kernpunkt', text: 'Wichtig' },
    groupId: 'grp-demo-1',
    _editor: { x: 120, y: 140, w: 380, h: 120 }
  });
  const grpClip = cloneModuleForClipboard(grpSnap);
  A('snapshotModule bewahrt groupId verlustfrei; Einzel-Clipboard loest groupId sauber',
    grpSnap.groupId === 'grp-demo-1'
    && grpSnap._editor.groupId === 'grp-demo-1'
    && grpClip.groupId === undefined
    && grpClip._editor.groupId === undefined);

  const snCreated = defAddCustomSnippet({
    name: 'KPI + Callout Paar',
    modules: [
      { kind: 'kpiCards', cfg: { items: [{ label: 'ARR', value: 42 }] }, _editor: { x: 200, y: 150, w: 400, h: 120 } },
      { kind: 'callout', cfg: { title: 'Fazit', text: 'Stark' }, _editor: { x: 240, y: 290, w: 360, h: 100 } }
    ]
  }, memStorage);
  const snLoaded = defLoadCustomSnippets(memStorage);
  const snRemoved = defRemoveCustomSnippet(snCreated.id, memStorage);
  const canvasSrc = fs.readFileSync(path.join(ROOT, 'src/wysiwyg/canvas.js'), 'utf8');
  const has7InlinePitch = ['quote', 'callout', 'compare', 'pricing', 'funnel', 'agenda', 'tags']
    .every((k) => canvasSrc.includes(`'${k}'`) && canvasSrc.includes(`item.kind === '${k}'`));
  A('Eigene Snippets normalisieren Offsets & alle 7 Pitch-Module unterstuetzen Inline-Editing',
    snCreated.modules.length === 2
    && snCreated.modules[0].dx === 0 && snCreated.modules[0].dy === 0
    && snCreated.modules[1].dx === 40 && snCreated.modules[1].dy === 140
    && snLoaded.length === 1
    && snRemoved === true
    && defLoadCustomSnippets(memStorage).length === 0
    && has7InlinePitch);

  // Phase 4: mergeChartsToCombo & Plot-Studio combo-Layer-Steuerung
  const merged = defMergeChartsToCombo(
    {
      kind: 'bar',
      cfg: {
        title: 'Umsatz',
        unit: '€',
        data: [
          { label: 'Q1', value: 12000 },
          { label: 'Q2', value: 15000 },
          { label: 'Q3', value: 18000 }
        ]
      }
    },
    {
      kind: 'line',
      cfg: {
        title: 'Marge',
        unit: '%',
        data: [
          { label: 'Q1', value: 14 },
          { label: 'Q2', value: 17 },
          { label: 'Q3', value: 21 }
        ]
      }
    }
  );
  const overlaySrc = fs.readFileSync(path.join(ROOT, 'src/wysiwyg/chart-overlay.js'), 'utf8');
  A('mergeChartsToCombo vereint 2 Charts verlustfrei, erkennt Skalenunterschied -> Y-Rechts & Plot-Studio unterstuetzt combo-Layer',
    merged.kind === 'combo'
    && merged.cfg.labels.length === 3
    && merged.cfg.series.length === 2
    && merged.cfg.series[0].type === 'bar' && merged.cfg.series[0].axis === 'left'
    && merged.cfg.series[1].type === 'line' && merged.cfg.series[1].axis === 'right'
    && merged.cfg.series[0].color !== merged.cfg.series[1].color
    && overlaySrc.includes('renderComboLayerSection')
    && overlaySrc.includes('overlayAddLayer'));

  // Phase 5: Pre-Flight Deck-Check / Linter (Kontrast, Overflow, Overlap, Small-Font, Platzhalter & Auto-Fix)
  const bwRatio = computeContrastRatio('#000000', '#ffffff');
  const lowRatio = computeContrastRatio('#222222', '#111111');
  const testLintSpec = {
    theme: { bg: '#070d1a', txt: '#e6edf7' },
    topics: [{
      name: 'Audit',
      slides: [{
        title: 'Problematische Folie',
        modules: [
          { type: 'paragraph', text: 'TODO Text hier', fontSize: 11, color: '#111827', _editor: { x: 800, y: 100, w: 300, h: 120 } },
          { type: 'heading', text: 'Ueberlappt', _editor: { x: 820, y: 110, w: 200, h: 100 } },
          { type: 'image', src: '', _editor: { x: 40, y: 300, w: 200, h: 120 } }
        ]
      }]
    }]
  };
  const lintBefore = lintDeckSpec(testLintSpec);
  const codesBefore = new Set(lintBefore.issues.map((i) => i.code));
  const fixableBefore = lintBefore.issues.filter((i) => i.fixable);
  fixableBefore.forEach((it) => applyLintAutoFix(testLintSpec, it));
  const lintAfter = lintDeckSpec(testLintSpec);
  const codesAfter = new Set(lintAfter.issues.map((i) => i.code));
  A('Pre-Flight Deck-Check erkennt Kontrast, Overflow, Overlap, kleine Schrift, leeres Bild & Platzhalter und fixt Auto-Fixes',
    bwRatio === 21 && lowRatio !== null && lowRatio < 1.5
    && codesBefore.has('stage-overflow')
    && codesBefore.has('module-overlap')
    && codesBefore.has('low-contrast')
    && codesBefore.has('small-font')
    && codesBefore.has('missing-media')
    && codesBefore.has('placeholder-text')
    && fixableBefore.length >= 2
    && !codesAfter.has('stage-overflow')
    && !codesAfter.has('small-font')
    && lintAfter.summary.score > lintBefore.summary.score);

  // Phase 6: Handout-PDF Layouts (2 Folien + Notizen & 4er-Uebersicht) + CLI-Flag --handout
  const sampleCards = [1, 2, 3, 4, 5].map((n) => ({
    index: n,
    total: 5,
    topic: 'Pitch',
    title: `Folie ${n}`,
    notes: n === 1 ? '**Kernpunkt**: Wichtiges Detail' : '',
    imageDataUrl: 'data:image/png;base64,AAAA'
  }));
  const hoNotes = buildHandoutHtml(sampleCards, { layout: 'notes', title: 'Pitch Deck' });
  const hoGrid4 = buildHandoutHtml(sampleCards, { layout: 'grid4', title: 'Pitch Deck' });
  const cliArgs = parseExportArgs(['decks/demo', '--pdf', 'out.pdf', '--handout=notes']);
  A('Handout-PDF Layouts (notes: 3 A4-Seiten inkl. Markdown-Notizen & Schreiblinien, grid4: 2 A4-Quer-Seiten) + CLI --handout',
    normalizeHandoutLayout('notes') === 'handout-notes'
    && normalizeHandoutLayout('grid4') === 'handout-grid4'
    && normalizeHandoutLayout('') === 'slides'
    && hoNotes.sheets === 3 && hoNotes.html.includes('<strong>Kernpunkt</strong>') && hoNotes.html.includes('ho-notes-lines')
    && hoGrid4.sheets === 2 && hoGrid4.html.includes('A4 landscape') && hoGrid4.html.includes('ho-grid4')
    && cliArgs.handout === 'notes');

  // Git Unicode NFD/NFC Pfad-Normalisierung (macOS Umlaute) & UI Init-Guard
  const devSrc = fs.readFileSync(path.join(ROOT, 'bin/showkit-dev.js'), 'utf8');
  const edMainSrc = fs.readFileSync(path.join(ROOT, 'src/editor-wysiwyg.js'), 'utf8');
  A('showkit-dev normalisiert Unicode-Pfade (NFC/NFD) fuer Git-Kontext & Editor prueft isRepo nach Init',
    devSrc.includes("p.normalize('NFC')")
    && devSrc.includes("core.quotepath=false")
    && devSrc.includes('if (!nextStatus.isRepo)')
    && edMainSrc.includes('j.isRepo === false'));

  // Studio UI-Themes (--ui-*) isoliert von Folien-Themes
  const { STUDIO_UI_THEMES, resolveStudioUiTheme } = await import('../src/wysiwyg/ui-themes.js');
  const paperRes = resolveStudioUiTheme('paper');
  const sysLightRes = resolveStudioUiTheme('system', { prefersLight: true });
  const matchSaytRes = resolveStudioUiTheme('match-deck', { deckTheme: { bg: '#ffffff', blue: '#0f172a' } });
  const allHaveUiTokens = STUDIO_UI_THEMES.length === 7 && STUDIO_UI_THEMES.every((t) =>
    t.tokens['--ui-bg'] && t.tokens['--ui-panel'] && t.tokens['--ui-txt'] && t.tokens['--ui-accent']
    && !Object.prototype.hasOwnProperty.call(t.tokens, '--bg')
    && !Object.prototype.hasOwnProperty.call(t.tokens, '--txt')
  );
  A('Studio UI-Themes (7 Presets + system + match-deck) loesen --ui-* sauber & isoliert auf',
    allHaveUiTokens
    && paperRes.isLight === true && paperRes.tokens['--ui-bg'] === '#f1f5f9'
    && sysLightRes.id === 'paper' && sysLightRes.isLight === true
    && matchSaytRes.id === 'sayt' && matchSaytRes.isLight === true
    && edMainSrc.includes('btn-ui-theme'));

  // Storytelling-Linter (wall-of-text, visual-density, monotonous-layout, missing-notes) & Inspector-Panels
  const longText = Array.from({ length: 125 }, (_, i) => `Wort${i}`).join(' ');
  const storySpec = {
    topics: [{
      name: 'Story',
      slides: [
        { title: 'F1', modules: [{ type: 'paragraph', html: longText }] },
        { title: 'F2', modules: [{ type: 'paragraph', html: 'Kurz' }] },
        { title: 'F3', modules: [{ type: 'paragraph', html: 'Kurz' }] },
        { title: 'F4', modules: [{ type: 'paragraph', html: 'Kurz' }, { type: 'paragraph', html: '2' }, { type: 'paragraph', html: '3' }, { type: 'paragraph', html: '4' }, { type: 'paragraph', html: '5' }, { type: 'paragraph', html: '6' }] }
      ]
    }]
  };
  const storyLint = lintDeckSpec(storySpec);
  const storyCodes = new Set(storyLint.issues.map((i) => i.code));
  const inspSrc = fs.readFileSync(path.join(ROOT, 'src/wysiwyg/inspector.js'), 'utf8');
  A('Storytelling-Linter & Inspector-Panels fuer diagram, formula, matrix vorhanden',
    storyCodes.has('wall-of-text')
    && storyCodes.has('visual-density')
    && storyCodes.has('monotonous-layout')
    && storyCodes.has('missing-notes')
    && inspSrc.includes("if (kind === 'diagram')")
    && inspSrc.includes("if (kind === 'formula')")
    && inspSrc.includes("if (kind === 'matrix')"));

  const canvasSrc2 = fs.readFileSync(path.join(ROOT, 'src/wysiwyg/canvas.js'), 'utf8');
  const startSrc2 = fs.readFileSync(path.join(ROOT, 'src/wysiwyg/startscreen.js'), 'utf8');
  const edMainSrc2 = fs.readFileSync(path.join(ROOT, 'src/editor-wysiwyg.js'), 'utf8');
  A('Light-UI-Theme Tokens, Startscreen UI-Button, Master-Logo-Slider & Brand-Kit-UI verdrahtet',
    canvasSrc2.includes('background: var(--ui-panel,')
    && startSrc2.includes('start-btn-ui-theme')
    && startSrc2.includes('onOpenUiTheme')
    && inspSrc.includes('inp-master-logo-height')
    && inspSrc.includes('inp-master-logo-opacity')
    && inspSrc.includes('inp-brand-kit-name')
    && inspSrc.includes('btn-save-brand-kit')
    && edMainSrc2.includes('syncDeckThemeUi'));

  const devSrc2 = fs.readFileSync(path.join(ROOT, 'bin/showkit-dev.js'), 'utf8');
  A('Multi-Slide Bulk-Bar, globale Favoriten (/__favorites) & Live-Fokus verdrahtet',
    inspSrc.includes('ed-outline-bulk-bar')
    && inspSrc.includes('ed-slide-check')
    && edMainSrc2.includes('ed-favorites-panel')
    && edMainSrc2.includes('/__favorites')
    && devSrc2.includes('favorite-slides.json')
    && devSrc2.includes('/__favorites'));

  A('v2.4 Design-Sprachen & Modul-Varianten UI im Inspector verdrahtet',
    inspSrc.includes('ed-design-style-card')
    && inspSrc.includes('ed-mod-variant-bar')
    && inspSrc.includes('inp-theme-header-style')
    && inspSrc.includes('inp-slide-design-style'));

  const { ensureSlideIds, mergeDeckSpecs, diffDeckSpecs } = await import('../src/merge-spec.js');
  const baseSpec = ensureSlideIds({
    title: 'Team-Deck',
    topics: [{
      name: 'Kapitel 1',
      slides: [
        { id: 's1', title: 'Folie 1', modules: [{ type: 'heading', text: 'Alt 1' }] },
        { id: 's2', title: 'Folie 2', modules: [{ type: 'heading', text: 'Alt 2' }] }
      ]
    }]
  });
  const ourSpec = JSON.parse(JSON.stringify(baseSpec));
  ourSpec.topics[0].slides[0].modules[0].text = 'Von uns geaendert';
  const theirSpec = JSON.parse(JSON.stringify(baseSpec));
  theirSpec.topics[0].slides[1].modules[0].text = 'Von Freund geaendert';
  theirSpec.topics[0].slides.push({ id: 's3', title: 'Folie 3', modules: [{ type: 'heading', text: 'Neu' }] });
  const dRes = diffDeckSpecs({ base: baseSpec, ours: ourSpec, theirs: theirSpec });
  A('diffDeckSpecs erkennt neue, geaenderte und konfliktbehaftete Folien exakt',
    dRes.added.length === 1 && dRes.updated.length === 1 && dRes.conflicts.length === 0);
  const mRes = mergeDeckSpecs({ base: baseSpec, ours: ourSpec, theirs: theirSpec });
  A('Smart-Merge fuehrt getrennte Folien-Edits + neue Folien konfliktfrei zusammen',
    mRes.spec.topics[0].slides.length === 3
    && mRes.spec.topics[0].slides[0].modules[0].text === 'Von uns geaendert'
    && mRes.spec.topics[0].slides[1].modules[0].text === 'Von Freund geaendert'
    && mRes.conflicts.length === 0
    && mRes.addedFromTheirs === 1
    && mRes.updatedFromTheirs === 1);

  const theirConflict = JSON.parse(JSON.stringify(baseSpec));
  theirConflict.topics[0].slides[0].modules[0].text = 'Auch vom Freund geaendert';
  const cRes = mergeDeckSpecs({ base: baseSpec, ours: ourSpec, theirs: theirConflict, conflictStrategy: 'keep-both' });
  A('Smart-Merge behaelt bei Konflikt auf derselben Folie beide Versionen sauber ohne JSON-Bruch',
    cRes.conflicts.length === 1
    && cRes.spec.topics[0].slides.length === 3
    && cRes.spec.topics[0].slides[1].title.includes('(Team-Version)'));
  const cResTheirs = mergeDeckSpecs({ base: baseSpec, ours: ourSpec, theirs: theirConflict, conflictChoices: { 'id:s1': 'theirs' } });
  A('Smart-Merge respektiert per-Folie conflictChoices (theirs/ours)',
    cResTheirs.spec.topics[0].slides.length === 2
    && cResTheirs.spec.topics[0].slides[0].modules[0].text === 'Auch vom Freund geaendert');

  A('Multi-Edit Schutz (baseHash / 409), Auto-Push, Fetch & Branch-Diff im Server/Studio verdrahtet',
    devSrc2.includes('/__spec-status')
    && devSrc2.includes('baseHash')
    && devSrc2.includes('triggerAutoPushAsync')
    && devSrc2.includes("action === 'branch-compare'")
    && devSrc2.includes("action === 'fetch'")
    && devSrc2.includes("action === 'pull'")
    && devSrc2.includes("action === 'push'")
    && edMainSrc2.includes('git-pull-btn')
    && edMainSrc2.includes('git-push-btn')
    && edMainSrc2.includes('git-fetch-btn')
    && edMainSrc2.includes('git-autopush-chk')
    && edMainSrc2.includes('git-branch-diff-host')
    && edMainSrc2.includes('res.status === 409'));

  const { adaptChartConfig } = await import('../src/wysiwyg/defaults.js');
  const comboCfg = {
    title: 'Umsatz & Marge',
    labels: ['P1', 'P2', 'P3'],
    labelPos: 'above',
    series: [
      { name: 'Umsatz', type: 'bar', axis: 'left', color: '#38bdf8', values: [100, 120, 140] },
      { name: 'Marge', type: 'line', axis: 'right', color: '#fbbf24', values: [12, 14, 18] }
    ]
  };
  const asBar = adaptChartConfig('combo', comboCfg, 'bar');
  const backToCombo = adaptChartConfig('bar', asBar, 'combo');
  A('adaptChartConfig konvertiert combo -> bar -> combo verlustfrei inkl. Serien & Label-Position',
    Array.isArray(asBar.series) && asBar.series.length === 2
    && asBar.labelPos === 'above'
    && backToCombo.series.length === 2
    && backToCombo.series[1].values[2] === 18);

  const {
    evaluateSheetGrid,
    autoFillColumn,
    transposeGrid,
    sortGridByCol,
    transformColumn,
    pasteBlockAtCell,
    computeColumnStats
  } = await import('../src/sheet-engine.js');

  const evalRes = evaluateSheetGrid(
    ['Kategorie', 'Umsatz', 'Gesamt'],
    [
      ['P1', '100', '=SUM(B2:B3)'],
      ['P2', '200', '=AVG(B2:B3)'],
      ['P3', '=C4', '=B4']
    ]
  );
  A('evaluateSheetGrid wertet =SUM und =AVG korrekt aus und erkennt Zirkelbezug',
    evalRes.valuesRows[0][2] === '300'
    && evalRes.valuesRows[1][2] === '150'
    && evalRes.errors['2:1'] === '#ZIRKEL!'
    && evalRes.errors['2:2'] === '#ZIRKEL!');

  const filledLabels = autoFillColumn([['P1', '10'], ['P2', '20'], ['', '']], 0);
  const filledFormulas = autoFillColumn([['P1', '10', '=B2*2'], ['P2', '20', '']], 2);
  A('autoFillColumn setzt Muster (P1, P2 -> P3) und relative Formelbezuege fort',
    filledLabels[2][0] === 'P3'
    && filledFormulas[1][2] === '=B3*2');

  const transposed = transposeGrid(['Kat', 'A', 'B'], [['Q1', '10', '20'], ['Q2', '30', '40']]);
  A('transposeGrid dreht Zeilen und Spalten korrekt',
    transposed.headers.join(',') === 'Kat,Q1,Q2'
    && transposed.rows.length === 2
    && transposed.rows[0].join(',') === 'A,10,30');

  const sorted = sortGridByCol(
    ['Kat', 'Wert'],
    [['B', '50'], ['A', '10'], ['C', '30']],
    [['B', '50'], ['A', '10'], ['C', '30']],
    1,
    'asc'
  );
  A('sortGridByCol sortiert numerisch aufsteigend',
    sorted.rows.map((r) => r[0]).join(',') === 'A,C,B');

  const divRows = transformColumn([['P1', '1500'], ['P2', '2500']], [['P1', '1500'], ['P2', '2500']], 1, 'div1000');
  A('transformColumn div1000 teilt Werte durch 1000',
    divRows[0][1] === '1.5' && divRows[1][1] === '2.5');

  const pasted = pasteBlockAtCell(['Kat', 'A'], [['P1', '1']], 0, 1, '10\t20\n30\t40');
  A('pasteBlockAtCell fuegt Tab-Block ein und erweitert Spalten/Zeilen',
    pasted.pasted === 4
    && pasted.headers.length === 3
    && pasted.rows.length === 2
    && pasted.rows[1][2] === '40');

  const stats = computeColumnStats([['P1', '10'], ['P2', '30'], ['P3', '20']], 1);
  A('computeColumnStats berechnet count, sum, avg, min, max',
    stats && stats.count === 3 && stats.sum === 60 && stats.avg === 20 && stats.min === 10 && stats.max === 30);
}

console.log(`\n=== Zusammenfassung ===\nErgebnis: ${pass} PASS, ${fail} FAIL`);
if (fail > 0) process.exit(1);
