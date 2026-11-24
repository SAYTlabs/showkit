/**
 * @file wysiwyg.test.js: Unit-Tests fuer die modularen WYSIWYG-Bausteine
 * (`src/wysiwyg/defaults.js`, `src/wysiwyg/history.js`, `src/wysiwyg/canvas.js`,
 * `src/wysiwyg/preview.js`, `src/editor-wysiwyg.js`) inkl. Schema-Kompatibilitaet
 * mit `src/spec.js` und `src/modules.js`.
 *
 * Laeuft ohne Installation: /usr/local/bin/node test/wysiwyg.test.js
 */

import './mock.js';
import { mkEl } from './mock.js';
import { BASE_CSS, applyTheme, THEME_PATTERNS } from '../src/style.js';
import { renderNotesMarkdown } from '../src/dom.js';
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
  CHART_CATEGORIES,
  CHART_KIND_META,
  getDefaultChartConfig,
  adaptChartConfig,
  getDefaultConfig,
  getKpiCardsLayout,
  getRecommendedModuleSize,
  computeNextKpiBounds,
  sanitizeRichInlineHtml,
  SLIDE_TEMPLATES,
  createSlideFromTemplate,
  DECK_THEMES,
  DECK_TEMPLATES,
  createDeckFromTemplate
} from '../src/wysiwyg/defaults.js';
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
  createPastedModule,
  alignModuleBounds,
  distributeModuleBounds,
  reorderModuleZ
} from '../src/wysiwyg/history.js';
import {
  GRID_SIZE,
  SNAP_THRESHOLD,
  MIN_ZOOM,
  MAX_ZOOM,
  clampZoom,
  autoLayoutSlideModules
} from '../src/wysiwyg/canvas.js';
import {
  flattenSlides,
  getGlobalSlideIndex,
  specToMarkdown,
  renderSlideIntoContainer,
  renderSlideMiniPreview
} from '../src/wysiwyg/preview.js';
import * as EditorEntry from '../src/editor-wysiwyg.js';
import { validateSpec, renderSlideBody } from '../src/spec.js';
import { moduleKinds, renderModule, applyTextStyle } from '../src/modules.js';
import { chart, chartKinds } from '../src/charts.js';
import { createChartMiniThumb, openChartGalleryModal } from '../src/wysiwyg/chart-gallery.js';
import { updateActiveOutlineSlide, updateInspectorBounds } from '../src/wysiwyg/inspector.js';
import {
  compileMathExpr,
  validateMathExpr,
  sampleMathFunction,
  computeLinearRegression,
  computeNiceTicks,
  formatAxisTick
} from '../src/math-expr.js';
import {
  parseChartNumber,
  parseDelimitedChartData,
  stripTableCellText,
  applyTabularDataToChartCfg,
  chartCfgToTabularGrid,
  resolveChartEffectiveConfig
} from '../src/chart-data.js';

let passCount = 0;
let failCount = 0;

function A(name, cond) {
  if (cond) {
    passCount++;
    console.log('PASS  ' + name);
  } else {
    failCount++;
    console.log('FAIL  ' + name);
    process.exitCode = 1;
  }
}

// ============================================================================
// 1. Defaults & Schema-Kompatibilitaet (alle 13 Module & alle 11 Charts)
// ============================================================================

const EXPECTED_13 = [
  'heading', 'paragraph', 'list', 'foot', 'code', 'quote', 'callout', 'agenda',
  'kpiCards', 'chart', 'table', 'balanceSheet', 'timeline', 'funnel', 'panel', 'grid2', 'compare', 'pillars', 'pricing', 'tags',
  'stackRow', 'staircase', 'stackCol', 'stackLegend', 'image', 'video', 'qr', 'paramControls',
  'icon', 'shape', 'tabs', 'poll'
];

A('def  STAGE_WIDTH=960, STAGE_HEIGHT=540', STAGE_WIDTH === 960 && STAGE_HEIGHT === 540);
A('def  MODULE_KINDS deckt alle 35 Module ab',
  MODULE_KINDS.length === 35 && EXPECTED_13.every((k) => MODULE_KINDS.includes(k)));
A('def  MODULE_KINDS entspricht src/modules.js moduleKinds()',
  moduleKinds().every((k) => MODULE_KINDS.includes(k)));

{
  let allMeta = true;
  let allValid = true;
  let allRender = true;
  for (const kind of EXPECTED_13) {
    const sz = MODULE_SIZES[kind];
    if (!sz || typeof sz.w !== 'number' || sz.w <= 0 || typeof sz.h !== 'number' || sz.h <= 0) allMeta = false;
    if (!MODULE_ICONS[kind] || !MODULE_NAMES[kind] || !MODULE_COLORS[kind]) allMeta = false;

    const cfg = getDefaultConfig(kind);
    const modSpec = { type: kind, ...cfg };
    const errs = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [modSpec] }] }] });
    if (errs.length !== 0) {
      allValid = false;
      console.error('Schema-Fehler fuer Default-Modul', kind, errs);
    }
    try {
      const node = renderModule(modSpec);
      if (!node) allRender = false;
    } catch (e) {
      allRender = false;
      console.error('Render-Fehler fuer Default-Modul', kind, e);
    }
  }
  A('def  MODULE_SIZES, ICONS, NAMES, COLORS fuer alle 13 Module gepflegt', allMeta);
  A('def  alle 13 getDefaultConfig(kind) bestehen validateSpec() ohne Fehler', allValid);
  A('def  alle 13 getDefaultConfig(kind) rendern via renderModule() ohne Fehler', allRender);
}

A('def  paragraph Default nutzt html (nicht text) & kpiCards nutzt items',
  (() => {
    const p = getDefaultConfig('paragraph');
    const k = getDefaultConfig('kpiCards');
    return typeof p.html === 'string' && !('text' in p) && Array.isArray(k.items) && !('cards' in k);
  })());

A('def  getDefaultConfig gibt tiefe Klone zurueck',
  (() => {
    const a = getDefaultConfig('list');
    a.items.push('Mutiert');
    const b = getDefaultConfig('list');
    return !b.items.includes('Mutiert');
  })());

A('def  MODULE_CATEGORIES enthaelt alle 35 Module ohne Luecke',
  (() => {
    const flat = Object.values(MODULE_CATEGORIES).flat();
    return flat.length === 35 && EXPECTED_13.every((k) => flat.includes(k));
  })());

// Alle 12 Chart-Typen
{
  const engineCharts = chartKinds();
  A('def  CHART_KINDS deckt alle 17 Chart-Typen aus src/charts.js ab',
    CHART_KINDS.length === 17 && engineCharts.every((k) => CHART_KINDS.includes(k) && !!CHART_KIND_NAMES[k]));

  let chartsValid = true;
  let chartsRender = true;
  for (const ck of CHART_KINDS) {
    const cfg = getDefaultChartConfig(ck);
    const modSpec = { type: 'chart', kind: ck, cfg };
    const errs = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [modSpec] }] }] });
    if (errs.length !== 0) {
      chartsValid = false;
      console.error('Chart-Schema-Fehler fuer', ck, errs);
    }
    try {
      const el = renderModule(modSpec);
      if (!el || !el.children || el.children[0].tag !== 'svg') chartsRender = false;
    } catch (e) {
      chartsRender = false;
      console.error('Chart-Render-Fehler fuer', ck, e);
    }
  }
  A('def  alle 17 getDefaultChartConfig(ck) bestehen validateSpec()', chartsValid);
  A('def  alle 17 getDefaultChartConfig(ck) rendern ein SVG', chartsRender);
}

// ============================================================================
// 2. Verlustfreies Undo/Redo, Clipboard, Copy/Paste/Duplicate, Skalierung
// ============================================================================

{
  let hist = createHistoryState(50);
  A('hist Initialzustand erlaubt weder Undo noch Redo', !canUndo(hist) && !canRedo(hist));

  const state0 = [
    {
      id: 'm1',
      kind: 'heading',
      cfg: { text: 'Original', level: 2 },
      _editor: { x: 40, y: 40, w: 600, h: 60 }
    }
  ];
  const state1 = [
    {
      id: 'm1',
      kind: 'heading',
      cfg: { text: 'Bearbeitet', level: 1 },
      _editor: { x: 100, y: 80, w: 740, h: 95 }
    },
    {
      id: 'm2',
      kind: 'chart',
      cfg: { kind: 'bar', cfg: { data: [{ label: 'A', value: 99 }] }, legend: [] },
      _editor: { x: 120, y: 200, w: 510, h: 310 }
    }
  ];
  const state2 = [
    {
      id: 'm1',
      kind: 'heading',
      cfg: { text: 'Schritt 2', level: 1 },
      _editor: { x: 100, y: 80, w: 740, h: 95 }
    },
    {
      id: 'm2',
      kind: 'chart',
      cfg: { kind: 'donut', cfg: { data: [{ label: 'X', value: 40 }, { label: 'Y', value: 60 }] }, legend: [] },
      _editor: { x: 140, y: 220, w: 560, h: 330 }
    }
  ];

  hist = pushHistorySnapshot(hist, state0);
  hist = pushHistorySnapshot(hist, state1);
  hist = pushHistorySnapshot(hist, state2);
  A('hist nach 3 Snapshots: canUndo=true, canRedo=false', canUndo(hist) && !canRedo(hist));

  const u1 = undoSnapshot(hist);
  hist = u1.state;
  A('hist Undo behaelt bearbeitetes cfg & w/h exakt bei (kein Verlust)',
    u1.snapshot.length === 2
    && u1.snapshot[0].cfg.text === 'Bearbeitet' && u1.snapshot[0].cfg.level === 1
    && u1.snapshot[0]._editor.w === 740 && u1.snapshot[0]._editor.h === 95
    && u1.snapshot[1].cfg.cfg.data[0].value === 99
    && u1.snapshot[1]._editor.w === 510 && u1.snapshot[1]._editor.h === 310);
  A('hist Undo loescht Redo-Stack NICHT (canRedo bleibt true)',
    canRedo(hist) && hist.entries.length === 3 && hist.index === 1);

  const r1 = redoSnapshot(hist);
  hist = r1.state;
  A('hist Redo stellt state2 mit geaendertem Chart & Groesse exakt wieder her',
    r1.snapshot[1].cfg.kind === 'donut'
    && r1.snapshot[1]._editor.w === 560 && r1.snapshot[1]._editor.h === 330
    && !canRedo(hist));
}

// Copy / Paste / Duplicate
{
  const original = {
    id: 'mod_42',
    kind: 'panel',
    cfg: {
      title: 'Mein Panel',
      modules: [{ type: 'paragraph', html: '<b>Detail</b>' }]
    },
    _editor: { x: 160, y: 120, w: 465, h: 255 }
  };

  const clip = cloneModuleForClipboard(original);
  original.cfg.title = 'Geaendert nach Copy';
  original.cfg.modules[0].html = 'Mutiert';
  original._editor.w = 999;

  A('clip cloneModuleForClipboard kopiert tief und entfernt id',
    clip !== null && !('id' in clip)
    && clip.cfg.title === 'Mein Panel'
    && clip.cfg.modules[0].html === '<b>Detail</b>'
    && clip._editor.w === 465 && clip._editor.h === 255);

  const pasted = createPastedModule(clip, 20, 'mod_43');
  A('clip createPastedModule verschiebt um +20px und erhaelt cfg sowie w/h',
    pasted !== null && pasted.id === 'mod_43'
    && pasted.kind === 'panel'
    && pasted.cfg.title === 'Mein Panel'
    && pasted.cfg.modules[0].html === '<b>Detail</b>'
    && pasted._editor.x === 180 && pasted._editor.y === 140
    && pasted._editor.w === 465 && pasted._editor.h === 255);

  const duplicated = createPastedModule(original);
  A('clip Duplicate-Offset (+20px) auf direktes Modul-Objekt mit neuer Groesse',
    duplicated !== null && !('id' in duplicated)
    && duplicated._editor.x === 180 && duplicated._editor.y === 140
    && duplicated._editor.w === 999 && duplicated._editor.h === 255);
}

// Skalierte Dimensionsberechnung (width * scaleX, height * scaleY)
{
  const d1 = calcScaledDimensions({ width: 480, height: 280, scaleX: 1.5, scaleY: 0.5 });
  const d2 = calcScaledDimensions({ width: 333, height: 201, scaleX: 1.25, scaleY: 0.75 });
  const d3 = calcScaledDimensions({ width: 200, height: 100 });
  const d4 = calcScaledDimensions(null);
  A('dim  calcScaledDimensions berechnet width*scaleX & height*scaleY gerundet',
    d1.w === 720 && d1.h === 140
    && d2.w === 416 && d2.h === 151
    && d3.w === 200 && d3.h === 100
    && d4.w === 0 && d4.h === 0);

  // snapshotModule liest aktive Fabric-Geometrie bevorzugt
  const snapFromFabric = snapshotModule({
    id: 'f1',
    kind: 'chart',
    cfg: { kind: 'bar', cfg: { data: [{ label: 'Q1', value: 10 }] } },
    _editor: { x: 10, y: 10, w: 100, h: 100 },
    fabricObj: { left: 140.4, top: 80.6, width: 400, height: 200, scaleX: 1.25, scaleY: 1.5 }
  });
  A('dim  snapshotModule uebernimmt skalierte Fabric-Groesse & Position',
    snapFromFabric._editor.x === 140 && snapFromFabric._editor.y === 81
    && snapFromFabric._editor.w === 500 && snapFromFabric._editor.h === 300);
}

// ============================================================================
// 3. Canvas-Layout & Preview-Renderer + Re-Exports von src/editor-wysiwyg.js
// ============================================================================

{
  A('cnv  Konstanten & clampZoom (25%-400%)',
    GRID_SIZE === 20 && SNAP_THRESHOLD === 10
    && clampZoom(0.05) === MIN_ZOOM && clampZoom(1.234) === 1.23 && clampZoom(9) === MAX_ZOOM);

  const laidOut = autoLayoutSlideModules([
    { type: 'heading', text: 'Titel' },
    { type: 'chart', kind: 'bar', cfg: { data: [{ label: 'A', value: 1 }] }, _editor: { x: 300, y: 180, w: 400, h: 240 } },
    { type: 'foot', html: 'Fuss' }
  ]);
  A('cnv  autoLayoutSlideModules behaelt _editor und platziert Flow/Foot sauber',
    laidOut.length === 3
    && laidOut[0].x === 40 && laidOut[0].w === 880
    && laidOut[1].x === 300 && laidOut[1].y === 180 && laidOut[1].w === 400 && laidOut[1].h === 240
    && laidOut[2].y === 480);

  const lowCenteredMod = { type: 'text', html: 'Untertitel', _editor: { x: 80, y: 80, w: 800, h: 90 } };
  const centeredLaidOut = autoLayoutSlideModules(
    [lowCenteredMod, { type: 'paragraph', html: 'Flow darunter', _editor: { x: 120, y: 190, w: 720, h: 100 } }],
    { centered: true, avoidHeaderOverlap: true }
  );
  const flowCentered = autoLayoutSlideModules(
    [{ type: 'paragraph', html: 'Flow auf Titelfolie' }],
    { centered: true, avoidHeaderOverlap: true }
  );
  A('cnv  autoLayoutSlideModules schuetzt Titelfolien-Kopf ohne Input-Mutation',
    lowCenteredMod._editor.y === 80
    && centeredLaidOut[0].y >= 120
    && centeredLaidOut[1].y >= centeredLaidOut[0].y + centeredLaidOut[0].h
    && flowCentered[0].y >= 130);

  const normalLowMod = { type: 'text', html: 'Zu hoch', _editor: { x: 40, y: 20, w: 400, h: 60 } };
  const normalLaidOut = autoLayoutSlideModules(
    [{ type: 'heading', text: 'Neu' }, normalLowMod],
    { centered: false, avoidHeaderOverlap: true }
  );
  A('cnv  autoLayoutSlideModules haelt Kopfabstand bei Normalfolien ein',
    normalLowMod._editor.y === 20
    && normalLaidOut[1].y >= 54
    && normalLaidOut[0].y >= 58);

  const testSpec = {
    brand: '<b>TestMarke</b>',
    theme: { bg: '#070d1a', blue: '#38bdf8' },
    topics: [
      {
        name: 'T1',
        slides: [
          {
            title: 'Folie 1',
            modules: [
              { type: 'heading', text: 'Hallo', level: 2, _editor: { x: 48, y: 54, w: 480, h: 60 } },
              { type: 'chart', kind: 'bar', cfg: { data: [{ label: 'Q1', value: 42 }] }, _editor: { x: 48, y: 140, w: 480, h: 270 } }
            ]
          },
          { title: 'Folie 2', modules: [{ type: 'paragraph', html: 'Flow Text' }] }
        ]
      }
    ]
  };

  A('prv  flattenSlides & getGlobalSlideIndex',
    flattenSlides(testSpec).length === 2 && getGlobalSlideIndex(testSpec, 0, 1) === 1);

  const md = specToMarkdown(testSpec);
  A('prv  specToMarkdown rendert Titel, Folien und Module',
    md.includes('# TestMarke') && md.includes('### Folie 1: Folie 1') && md.includes('Diagramm (bar)'));

  const host = mkEl('div');
  host.clientWidth = 800;
  host.clientHeight = 600;
  renderSlideIntoContainer(host, testSpec, 0, 0);

  function findAll(node, pred, out = []) {
    if (!node) return out;
    if (pred(node)) out.push(node);
    if (Array.isArray(node.children)) node.children.forEach((c) => findAll(c, pred, out));
    return out;
  }
  const hasClass = (n, cls) => Boolean(
    (n._class && n._class.has(cls))
    || String(n.className || '').split(/\s+/).includes(cls)
  );
  const hasStage = findAll(host, (n) => hasClass(n, 'wysiwyg-stage-runtime')).length === 1;
  const modWrappers = findAll(host, (n) => hasClass(n, 'wysiwyg-module-runtime'));
  const hasSvg = findAll(host, (n) => n.tag === 'svg').length === 1;
  const hasHeading = findAll(host, (n) => n.tag === 'h2' && n.textContent === 'Hallo').length === 1;
  A('prv  renderSlideIntoContainer rendert echte ShowKit-DOM & SVG statt Platzhalter',
    hasStage && modWrappers.length === 2 && hasSvg && hasHeading);

  // Mini-Vorschau fuer Slide-Filmstreifen
  const miniHost = mkEl('div');
  miniHost.clientWidth = 192;
  renderSlideMiniPreview(miniHost, testSpec, 0, 0);
  const miniWrapper = findAll(miniHost, (n) => hasClass(n, 'wysiwyg-mini-host'))[0];
  const miniSvgCount = findAll(miniHost, (n) => n.tag === 'svg').length;
  A('prv  renderSlideMiniPreview rendert skalierte 16:9 Live-Miniatur',
    !!miniWrapper && miniWrapper.style.transform === 'scale(0.2000)' && miniSvgCount === 1);

  // Alle 21 SLIDE_TEMPLATES & createSlideFromTemplate
  const expectedTplIds = [
    'blank', 'title', 'kpi-dashboard', 'two-col', 'chart-insights', 'table-summary', 'architecture',
    'executive-summary', 'donut-breakdown', 'roadmap-timeline', 'quote-spotlight', 'gauge-health',
    'agenda-auto', 'problem-solution', 'testimonial-quote', 'pricing-tiers', 'sales-funnel',
    'geschaeftsverlauf-5kpi', 'wettbewerb-matrix', 'bilanz-analyse', 'massnahmen-3'
  ];
  let tplValid = SLIDE_TEMPLATES.length === 24 && expectedTplIds.every((id) => SLIDE_TEMPLATES.some((t) => t.id === id));
  let tplRender = true;
  for (const tpl of SLIDE_TEMPLATES) {
    const slide = createSlideFromTemplate(tpl.id);
    const errs = validateSpec({ topics: [{ name: 'Vorlagen', slides: [slide] }] });
    if (errs.length !== 0) {
      tplValid = false;
      console.error('Template-Schema-Fehler:', tpl.id, errs);
    }
    for (const mod of (slide.modules || [])) {
      try {
        const rendered = renderModule(mod);
        if (!rendered) tplRender = false;
      } catch (e) {
        tplRender = false;
        console.error('Template-Render-Fehler:', tpl.id, mod.type, e);
      }
    }
  }
  const tplA = createSlideFromTemplate('kpi-dashboard');
  tplA.modules[0]._editor.x = 999;
  const tplB = createSlideFromTemplate('kpi-dashboard');
  const tplFallback = createSlideFromTemplate('unbekannt');
  A('tpl  alle 21 SLIDE_TEMPLATES bestehen validateSpec() und renderModule()',
    tplValid && tplRender && tplB.modules[0]._editor.x !== 999
    && tplFallback.title === createSlideFromTemplate('blank').title);

  const tplHeaderClearance = SLIDE_TEMPLATES.every((tpl) => {
    const s = createSlideFromTemplate(tpl.id);
    const minY = s.centered ? 120 : 62;
    return (s.modules || []).every((m) => m._editor && m._editor.y >= minY && (m._editor.y + m._editor.h) <= 530);
  });
  A('tpl  alle 21 SLIDE_TEMPLATES lassen Kopfbereich und Slide-Bottom frei', tplHeaderClearance);

  const deckTplsOk = DECK_TEMPLATES.length === 7
    && DECK_THEMES.length === 12
    && DECK_THEMES.some((th) => th.id === 'sayt' && th.theme?.bg === '#ffffff' && th.theme?.txt === '#09090b' && th.theme?.accentInk === '#ffffff')
    && DECK_TEMPLATES.every((dt) => {
      const ds = createDeckFromTemplate(dt.id, { title: 'Test Deck', themeId: 'sayt' });
      const errs = validateSpec(ds);
      const modsOk = (ds.topics || []).every((t) => (t.slides || []).every((s) => {
        const minY = s.centered ? 120 : 62;
        return (s.modules || []).every((m) => m._editor && m._editor.y >= minY && (m._editor.y + m._editor.h) <= 530);
      }));
      return errs.length === 0 && modsOk && ds.theme?.bg === '#ffffff';
    });
  A('dtpl alle 7 DECK_TEMPLATES + 8 DECK_THEMES (inkl. SAYT Monochrome) bestehen validateSpec() & Kopfbereich-Pruefung', deckTplsOk);

  // alignModuleBounds & reorderModuleZ
  const baseBounds = { x: 120, y: 90, w: 200, h: 100 };
  const aLeft = alignModuleBounds(baseBounds, 'left');
  const aCenter = alignModuleBounds(baseBounds, 'center');
  const aRight = alignModuleBounds(baseBounds, 'right');
  const aTop = alignModuleBounds(baseBounds, 'top');
  const aMiddle = alignModuleBounds(baseBounds, 'middle');
  const aBottom = alignModuleBounds(baseBounds, 'bottom');
  const aFull = alignModuleBounds(baseBounds, 'fullWidth');
  A('lay  alignModuleBounds berechnet left/center/right/top/middle/bottom/fullWidth exakt',
    aLeft.x === 40 && aLeft.y === 90
    && aCenter.x === 380
    && aRight.x === 720
    && aTop.y === 28
    && aMiddle.y === 220
    && aBottom.y === 400
    && aFull.x === 40 && aFull.w === 880
    && baseBounds.x === 120 && baseBounds.w === 200);

  const zArr = ['a', 'b', 'c', 'd'];
  A('lay  reorderModuleZ verschiebt front/back/forward/backward ohne Input-Mutation',
    reorderModuleZ(zArr, 1, 'front').join('') === 'acdb'
    && reorderModuleZ(zArr, 2, 'back').join('') === 'cabd'
    && reorderModuleZ(zArr, 1, 'forward').join('') === 'acbd'
    && reorderModuleZ(zArr, 2, 'backward').join('') === 'acbd'
    && reorderModuleZ(zArr, 0, 'back').join('') === 'abcd'
    && reorderModuleZ(zArr, 3, 'front').join('') === 'abcd'
    && zArr.join('') === 'abcd');

  // Re-Exports auf src/editor-wysiwyg.js pruefen
  const expectedReExports = [
    'mountWysiwygEditor', 'MODULE_KINDS', 'MODULE_SIZES', 'MODULE_ICONS', 'MODULE_NAMES',
    'CHART_KINDS', 'getDefaultChartConfig', 'getDefaultConfig',
    'createHistoryState', 'pushHistorySnapshot', 'undoSnapshot', 'redoSnapshot',
    'cloneModuleForClipboard', 'createPastedModule', 'calcScaledDimensions'
  ];
  A('ent  src/editor-wysiwyg.js exportiert alle erwarteten Editor- & Test-Helfer',
    expectedReExports.every((k) => EditorEntry[k] !== undefined));
  // Typografie & Textausrichtung (applyTextStyle + renderModule + heading inline)
  const sampleNode = mkEl('p');
  applyTextStyle(sampleNode, {
    textAlign: 'justify',
    fontSize: 22,
    fontWeight: '700',
    fontStyle: 'italic',
    textDecoration: 'underline',
    lineHeight: 1.7,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: '#38bdf8'
  });
  A('typ  applyTextStyle setzt Blocksatz (justify + hyphens), Groesse, Schnitt & Farbe',
    sampleNode.style.textAlign === 'justify'
    && sampleNode.style.hyphens === 'auto'
    && sampleNode.style.fontSize === '22px'
    && sampleNode.style.fontWeight === '700'
    && sampleNode.style.fontStyle === 'italic'
    && sampleNode.style.textDecoration === 'underline'
    && sampleNode.style.lineHeight === '1.7'
    && sampleNode.style.letterSpacing === '1.5px'
    && sampleNode.style.textTransform === 'uppercase'
    && sampleNode.style.color === '#38bdf8');

  const pRight = renderModule({ type: 'paragraph', html: '<b>Rechts</b> buendig', textAlign: 'right', fontSize: 18 });
  const hCenter = renderModule({ type: 'heading', text: '<u>Zentriert</u>', level: 2, textAlign: 'center', color: '#fbbf24' });
  const lJustify = renderModule({ type: 'list', items: ['Eins', 'Zwei'], textAlign: 'justify' });
  const fRight = renderModule({ type: 'foot', html: 'Quelle', textAlign: 'right' });
  const pnlCenter = renderModule({ type: 'panel', title: 'Panel', modules: [], textAlign: 'center' });
  const tblLeft = renderModule({ type: 'table', headers: ['A'], rows: [['1']], textAlign: 'right' });
  const kpiCenter = renderModule({ type: 'kpiCards', items: [{ label: 'X', value: 1 }], textAlign: 'center' });
  A('typ  renderModule wendet textAlign & Inline-Formatierung ueber alle Textmodule an',
    pRight.style.textAlign === 'right' && pRight.style.fontSize === '18px'
    && hCenter.style.textAlign === 'center' && hCenter.style.color === '#fbbf24'
    && String(hCenter.innerHTML).includes('<u>Zentriert</u>')
    && lJustify.style.textAlign === 'justify' && lJustify.style.hyphens === 'auto'
    && fRight.style.textAlign === 'right'
    && pnlCenter.style.textAlign === 'center'
    && tblLeft.style.textAlign === 'right'
    && kpiCenter.style.textAlign === 'center');

  const liChild = mkEl('li');
  const boldChild = mkEl('b');
  const titleChild = mkEl('div');
  const listWrap = mkEl('ul');
  listWrap.tagName = 'UL';
  listWrap.querySelectorAll = (sel) => {
    const out = [];
    if (sel.includes('li')) out.push(liChild);
    if (sel.includes('.p-title')) out.push(titleChild);
    if (sel.includes('b')) out.push(boldChild);
    return out;
  };
  applyTextStyle(listWrap, {
    textAlign: 'right',
    fontWeight: 'normal',
    fontSize: 18,
    color: '#38bdf8',
    textDecoration: 'underline line-through'
  });
  A('typ  applyTextStyle propagiert Styles an Kindelemente & setzt listStylePosition inside',
    listWrap.style.listStylePosition === 'inside'
    && liChild.style.textAlign === 'right'
    && liChild.style.fontSize === '18px'
    && liChild.style.textDecoration === 'underline line-through'
    && liChild.style.color === '#38bdf8'
    && titleChild.style.fontWeight === 'normal'
    && boldChild.style.fontWeight === 'normal');

  const distH = distributeModuleBounds([
    { id: 'm1', x: 40, y: 100, w: 200, h: 100 },
    { id: 'm2', x: 90, y: 100, w: 200, h: 100 },
    { id: 'm3', x: 720, y: 100, w: 200, h: 100 }
  ], 'horizontal');
  const distWide2 = distributeModuleBounds([
    { id: 'w1', x: 40, y: 100, w: 620, h: 120 },
    { id: 'w2', x: 100, y: 200, w: 880, h: 120 }
  ], 'horizontal');
  const distTallV = distributeModuleBounds([
    { id: 'v1', x: 40, y: 68, w: 400, h: 300 },
    { id: 'v2', x: 40, y: 200, w: 400, h: 280 }
  ], 'vertical');
  A('dist distributeModuleBounds verteilt 3 Module horizontal gleichmaessig & klemmt breite/hohe Module sauber in die Buehne',
    distH[0].x === 40 && distH[1].x === 380 && distH[2].x === 720
    && distWide2.every((b) => b.x >= 40 && b.x + b.w <= 920)
    && distWide2[0].x + distWide2[0].w < distWide2[1].x
    && distTallV.every((b) => b.y >= 68 && b.y + b.h <= 500)
    && distTallV[0].y + distTallV[0].h < distTallV[1].y);

  const imgMod = renderModule({
    type: 'image',
    src: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"/>',
    alt: 'Architektur',
    caption: 'Abb. 1',
    badge: 'LIVE'
  });
  A('img  image-Modul rendert figure mit Bild, Badge und Caption',
    imgMod && imgMod._class.has('mod-image') && imgMod.children.length === 2);

  const mdWithNotes = specToMarkdown({
    brand: 'TestDeck',
    topics: [{
      name: 'Kapitel 1',
      slides: [{
        title: 'Strategie',
        notes: 'Wichtiger Hinweis fuer den Vortrag',
        modules: [{ type: 'image', src: 'logo.png', alt: 'Firmenlogo', caption: 'Logo 2026' }]
      }]
    }]
  });
  A('notes specToMarkdown enthaelt Sprechernotizen & Bild-Markdown',
    mdWithNotes.includes('**Sprechernotizen:** Wichtiger Hinweis fuer den Vortrag')
    && mdWithNotes.includes('![Firmenlogo](logo.png)'));

  const renderedMd = renderNotesMarkdown([
    '### Kernbotschaft',
    'Bitte **Q4-KPIs** und *Marge* sowie ==Fokus== betonen [⏱ Pause].',
    '- Erster Punkt',
    '- [x] Erledigt',
    '> 💡 Wichtiger Hinweis',
    '`code()`'
  ].join('\n'));
  A('notes renderNotesMarkdown rendert Heading, Fett/Kursiv, Mark, Regie-Cue, Liste, Checkliste, Zitat & Code',
    renderedMd.includes('<h3 class="md-h3">Kernbotschaft</h3>')
    && renderedMd.includes('<strong>Q4-KPIs</strong>')
    && renderedMd.includes('<em>Marge</em>')
    && renderedMd.includes('<mark class="md-mark">Fokus</mark>')
    && renderedMd.includes('<span class="md-cue">[⏱ Pause]</span>')
    && renderedMd.includes('<ul class="md-list">')
    && renderedMd.includes('md-task done')
    && renderedMd.includes('<blockquote class="md-quote">')
    && renderedMd.includes('<code class="md-inline-code">code()</code>'));

  // Dynamisches KPI-Layout & Container-Groessenanpassung
  const kpi2El = renderModule({
    type: 'kpiCards',
    items: [
      { label: 'Umsatz', value: 100 },
      { label: 'Marge', value: 20 }
    ]
  });
  const kpi3El = renderModule({
    type: 'kpiCards',
    items: [
      { label: 'Umsatz', value: 100 },
      { label: 'Marge', value: 20 },
      { label: 'NPS', value: 64 }
    ]
  });
  const kpi6El = renderModule({
    type: 'kpiCards',
    items: [1, 2, 3, 4, 5, 6].map((n) => ({ label: `K${n}`, value: n }))
  });
  const kpiCustomColsEl = renderModule({
    type: 'kpiCards',
    columns: 2,
    items: [1, 2, 3].map((n) => ({ label: `K${n}`, value: n }))
  });
  A('kpi  cardsRow & renderModule passen Spaltenzahl dynamisch an KPI-Anzahl an',
    kpiCenter.dataset.cols === '1'
    && kpi2El.dataset.cols === '2'
    && kpi3El.dataset.cols === '3'
    && kpi6El.dataset.cols === '3'
    && kpiCustomColsEl.dataset.cols === '2');

  const l2 = getKpiCardsLayout({ items: [1, 2] });
  const l3 = getKpiCardsLayout({ items: [1, 2, 3] });
  const l4 = getKpiCardsLayout({ items: [1, 2, 3, 4] });
  const l6 = getKpiCardsLayout({ items: [1, 2, 3, 4, 5, 6] });
  const grow23 = computeNextKpiBounds({ x: 40, y: 66, w: 420, h: 120 }, { items: [1, 2] }, { items: [1, 2, 3] });
  const clampRight = computeNextKpiBounds({ x: 500, y: 66, w: 420, h: 120 }, { items: [1, 2] }, { items: [1, 2, 3] });
  const shrink42 = computeNextKpiBounds({ x: 40, y: 66, w: 840, h: 120 }, { items: [1, 2, 3, 4] }, { items: [1, 2] });
  const keepWide = computeNextKpiBounds({ x: 40, y: 66, w: 880, h: 120 }, { items: [1, 2] }, { items: [1, 2, 3] });
  const twoRows = computeNextKpiBounds({ x: 40, y: 66, w: 840, h: 120 }, { items: [1, 2, 3, 4] }, { items: [1, 2, 3, 4], columns: 2 });
  A('kpi  getKpiCardsLayout & computeNextKpiBounds skalieren Blockbreite/-hoehe dynamisch (inkl. Rand-Clamping)',
    MODULE_SIZES.kpiCards.w === 420
    && getRecommendedModuleSize('kpiCards', { items: [1, 2, 3] }).w === 630
    && l2.w === 420 && l3.w === 630 && l4.w === 840 && l6.cols === 3 && l6.rows === 2 && l6.h === 252
    && grow23 && grow23.w === 630 && grow23.h === 120
    && clampRight && clampRight.w === 630 && clampRight.x + clampRight.w <= STAGE_WIDTH - 20
    && shrink42 && shrink42.w === 420 && shrink42.h === 120
    && keepWide === null
    && twoRows && twoRows.h === 252 && twoRows.w === 420);
}

// ============================================================================
// 11. Partielle Textfarbe & Inline-HTML Bereinigung
// ============================================================================

{
  const sanitized = sanitizeRichInlineHtml(
    '<p>Hallo <font color="#38bdf8">Cyan</font> Welt<script>alert(1)</script></p>'
  );
  A('rich sanitizeRichInlineHtml wandelt <font color> in <span style> und entfernt unsichere Tags',
    sanitized === 'Hallo <span style="color: #38bdf8">Cyan</span> Welt'
    && !sanitized.includes('<script')
    && !sanitized.includes('<font'));

  const wrap = mkEl('div');
  const coloredChild = mkEl('span');
  coloredChild.style.color = '#38bdf8';
  coloredChild.textContent = 'Cyan';
  const plainChild = mkEl('span');
  plainChild.textContent = 'Standard';
  wrap.appendChild(coloredChild);
  wrap.appendChild(plainChild);
  wrap.querySelectorAll = () => [coloredChild, plainChild];
  applyTextStyle(wrap, { color: '#ffffff' });
  A('rich applyTextStyle ueberschreibt keine explizite Kind-Textfarbe',
    wrap.style.color === '#ffffff'
    && coloredChild.style.color === '#38bdf8'
    && plainChild.style.color === '#ffffff');
}

// ============================================================================
// 12. Sicherer Mathe-Parser, Regression, Ticks & xyPlot
// ============================================================================

{
  const fn1 = compileMathExpr('f(x) = -x^2 + 2a*x + 1');
  const val1 = fn1.eval({ x: 3, a: 2 }); // -9 + 12 + 1 = 4
  const bad = validateMathExpr('unknownFunc(x)');
  const good = validateMathExpr('a * sin(b * x) + c');
  A('math compileMathExpr wertet Vorzeichen, Potenzen & implizite Multiplikation exakt aus',
    Math.abs(val1 - 4) < 1e-9
    && bad.ok === false
    && good.ok === true && good.params.join(',') === 'a,b,c');

  const sampledPole = sampleMathFunction('1 / x', { xMin: -2, xMax: 2, steps: 40 });
  A('math sampleMathFunction trennt Polstellen (1/x) in separate Segmente',
    sampledPole.segments.length >= 2);

  const reg = computeLinearRegression([
    { x: 1, y: 3 },
    { x: 2, y: 5 },
    { x: 3, y: 7 },
    { x: 4, y: 9 }
  ]);
  A('math computeLinearRegression berechnet perfekte Gerade (m=2, b=1, R2=1)',
    reg && Math.abs(reg.slope - 2) < 1e-9 && Math.abs(reg.intercept - 1) < 1e-9 && Math.abs(reg.r2 - 1) < 1e-9);

  const ticksFrac = computeNiceTicks(-0.8, 0.9, 5);
  const ticksLog = computeNiceTicks(0.5, 500, 5, { log: true });
  A('math computeNiceTicks liefert dezimale & logarithmische Ticks sauber',
    ticksFrac.decimals >= 1 && ticksFrac.ticks.includes(0)
    && formatAxisTick(0.5, ticksFrac.decimals).includes(',')
    && ticksLog.ticks.includes(1) && ticksLog.ticks.includes(100));

  const xyNode = renderModule({
    type: 'chart',
    kind: 'xyPlot',
    cfg: getDefaultChartConfig('xyPlot')
  });
  A('xy   xyPlot rendert SVG mit Koordinaten-Meta & Serien',
    xyNode && xyNode.children && xyNode.children[0].tag === 'svg'
    && xyNode.children[0].__xyMeta && xyNode.children[0].__xyMeta.xMin === 0);
}

// ============================================================================
// 13. CSV/Excel-Parser, Tabellen-Verknuepfung & Chart-Studio-Datenfluss
// ============================================================================

{
  A('csv  parseChartNumber erkennt deutsche & internationale Zahlenformate',
    parseChartNumber('1.234,56') === 1234.56
    && parseChartNumber('12,5 %') === 12.5
    && parseChartNumber('-3.5') === -3.5
    && Number.isNaN(parseChartNumber('abc')));

  const parsedSemi = parseDelimitedChartData('Monat;Umsatz;Marge\nJan;1.200,50;15,2%\nFeb;1.450,00;18,0%');
  const parsedTsv = parseDelimitedChartData('0\t2,5\n1\t5\n2\t7,5');
  A('csv  parseDelimitedChartData trennt Semikolon-CSV (mit Header) & Excel-TSV',
    parsedSemi.hasHeader === true
    && parsedSemi.headers.join(',') === 'Monat,Umsatz,Marge'
    && parsedSemi.rows.length === 2
    && parsedTsv.hasHeader === false
    && parsedTsv.rows.length === 3 && parsedTsv.rows[0][1] === '2,5');

  const xyCfg = getDefaultChartConfig('xyPlot');
  const hadFormula = xyCfg.series.some((s) => s.mode === 'formula');
  const nextXy = applyTabularDataToChartCfg('xyPlot', xyCfg, ['x', 'Messung', 'Kontrolle'], [
    ['0', '1,2', '2,0'],
    ['2', '3,4', '4,1']
  ], { preserveFormulas: true, setAxisLabels: true });
  const stillHasFormula = nextXy.series.some((s) => s.mode === 'formula');
  const dataSeries = nextXy.series.filter((s) => s.mode !== 'formula');
  A('csv  applyTabularDataToChartCfg fuer xyPlot behaelt Formeln und erzeugt Datensets',
    hadFormula && stillHasFormula
    && dataSeries.length === 2
    && dataSeries[0].points.length === 2 && dataSeries[0].points[1].x === 2 && dataSeries[0].points[1].y === 3.4);

  const barCfg = getDefaultChartConfig('bar');
  const nextBar = applyTabularDataToChartCfg('bar', barCfg, ['Quartal', 'Umsatz'], [
    ['Q1', '120'],
    ['Q2', '155']
  ]);
  const gridBack = chartCfgToTabularGrid('bar', nextBar);
  A('csv  bar Roundtrip applyTabularDataToChartCfg -> chartCfgToTabularGrid',
    nextBar.data.length === 2 && nextBar.data[1].value === 155
    && gridBack.rows.length === 2 && gridBack.rows[0][0] === 'Q1');

  const multiCfg = getDefaultChartConfig('lineMulti');
  const nextMulti = applyTabularDataToChartCfg('lineMulti', multiCfg, ['Tag', 'Ist', 'Plan'], [
    ['Mo', '10', '12'],
    ['Di', '14', '13']
  ]);
  A('csv  lineMulti uebernimmt Mehrspalten-Serien exakt',
    nextMulti.labels.join(',') === 'Mo,Di'
    && nextMulti.series.length === 2
    && nextMulti.series[1].values[0] === 12);

  const slideMods = [
    {
      type: 'table',
      refId: 'tbl-sales',
      headers: ['x', 'Messwert'],
      rows: [['1', '10'], ['2', '<b>25</b>']]
    },
    {
      type: 'chart',
      kind: 'xyPlot',
      cfg: {
        source: { type: 'table', tableId: 'tbl-sales', xCol: 0, yCols: [1] },
        series: [{ name: 'Alt', mode: 'scatter', points: [{ x: 9, y: 9 }] }]
      }
    }
  ];
  const resolved = resolveChartEffectiveConfig('xyPlot', slideMods[1].cfg, { modules: slideMods });
  const liveNode = renderModule(slideMods[1], { modules: slideMods });
  A('tbl  Live-Verknuepfung Tabelle -> Chart loest HTML-Zellen auf & rendert SVG',
    stripTableCellText('<b>25</b>') === '25'
    && resolved.series[0].points.length === 2
    && resolved.series[0].points[1].y === 25
    && liveNode && liveNode.children && liveNode.children[0].tag === 'svg');
}

// ============================================================================
// 14. Stage 3: Parameter-Bus, paramControls, Direkt-Slider & Business-Skalierung
// ============================================================================

{
  const bodyEl = mkEl('div');
  const slideSpec = {
    title: 'Parameter-Test',
    modules: [
      {
        type: 'chart',
        kind: 'xyPlot',
        cfg: {
          xAxis: { min: 0, max: 4 },
          series: [{ name: 'Parabel', mode: 'formula', expr: 'a * x', color: '#38bdf8' }]
        }
      },
      {
        type: 'paramControls',
        title: 'Regler',
        params: [{ name: 'a', label: 'Steigung a', min: 0, max: 5, step: 0.5, value: 2 }]
      }
    ]
  };
  renderSlideBody(slideSpec, bodyEl);
  const chartWrap = bodyEl.children[0];
  const initialSvg = chartWrap.children[0];
  const initialMaxY = Math.max(...(initialSvg.__xySampledSeries?.[0]?.pts || []).map((p) => p.y));

  // Simuliere Parameter-Update ueber Folien-Bus (_showkitParamListeners)
  bodyEl._showkitParams.a = 4;
  (bodyEl._showkitParamListeners || []).forEach((fn) => fn(bodyEl._showkitParams));
  const updatedSvg = chartWrap.children[0];
  const updatedMaxY = Math.max(...(updatedSvg.__xySampledSeries?.[0]?.pts || []).map((p) => p.y));

  A('prm  renderSlideBody verknuepft paramControls mit xyPlot und aktualisiert SVG live',
    Math.abs(initialMaxY - 8) < 0.25
    && updatedSvg !== initialSvg
    && Math.abs(updatedMaxY - 16) < 0.25);

  const barScaleCfg = resolveChartEffectiveConfig('bar', {
    paramScale: 'faktor',
    valueExpr: 'v * faktor + 5',
    data: [{ label: 'Q1', value: 10 }, { label: 'Q2', value: 20 }]
  }, { params: { faktor: 2 } });
  A('prm  Business-Chart wendet valueExpr / paramScale auf Balkenwerte exakt an',
    barScaleCfg.data[0].value === 25 && barScaleCfg.data[1].value === 45);

  const hiddenCfg = resolveChartEffectiveConfig('lineMulti', {
    labels: ['A', 'B'],
    series: [{ name: 'S1', values: [1, 2] }, { name: 'S2', values: [3, 4] }]
  }, { seriesHiddenOverrides: { 1: true } });
  A('prm  seriesHiddenOverrides blendet einzelne Serien fuer Legenden-Toggle aus',
    Boolean(hiddenCfg.series[0].hidden) === false && hiddenCfg.series[1].hidden === true);

  const directWrap = renderModule({
    type: 'chart',
    kind: 'bar',
    cfg: {
      paramScale: 's',
      controls: [{ name: 's', label: 'Faktor', min: 1, max: 3, step: 0.5, value: 2 }],
      data: [{ label: 'A', value: 10 }, { label: 'B', value: 15 }]
    }
  });
  const md = specToMarkdown({ brand: 'Test', topics: [{ name: 'T', slides: [slideSpec] }] });
  A('prm  Direkt-Slider unter Chart + specToMarkdown fuer paramControls',
    directWrap.children[0].tag === 'svg'
    && directWrap.children.some((c) => c.classList?.contains('chart-direct-controls') || String(c.className || '').includes('chart-direct-controls'))
    && md.includes('Regler') && md.includes('a=2'));
}

// ============================================================================
// 15. Diagramm-Galerie (CHART_CATEGORIES, CHART_KIND_META, Mini-SVGs, adaptChartConfig)
// ============================================================================

{
  const validCatIds = new Set(CHART_CATEGORIES.map((c) => c.id));
  const allMetaOk = CHART_KINDS.length === 17
    && CHART_KINDS.every((k) => {
      const m = CHART_KIND_META[k];
      return m
        && m.kind === k
        && typeof m.title === 'string' && m.title.length > 0
        && validCatIds.has(m.category) && m.category !== 'all'
        && typeof m.badge === 'string' && m.badge.length > 0
        && typeof m.hint === 'string' && m.hint.length > 0
        && !`${m.title}${m.badge}${m.hint}`.includes('\u2014');
    });
  A('gal  CHART_KIND_META & CHART_CATEGORIES decken alle 17 Typen vollstaendig und ohne Em-Dash ab', allMetaOk);

  const allThumbsOk = CHART_KINDS.every((k) => {
    const svg = chart(k, getDefaultChartConfig(k));
    const thumb = createChartMiniThumb(k, getDefaultChartConfig(k));
    return svg?.tag === 'svg'
      && thumb
      && thumb.children?.[0]?.tag === 'svg';
  });
  A('gal  Alle 17 Diagrammtypen rendern live Mini-SVGs via chart() und createChartMiniThumb()', allThumbsOk);

  const comboAdapted = adaptChartConfig('comboBarLine', getDefaultChartConfig('comboBarLine'), 'combo');
  const comboRoundtripGrid = chartCfgToTabularGrid('combo', comboAdapted);
  const comboReapplied = applyTabularDataToChartCfg('combo', comboAdapted, ['Kat', 'Balken', 'Linie 1', 'Linie 2'], [['Q1', '10', '5', '6'], ['Q2', '20', '7', '8']]);
  A('gal  adaptChartConfig(comboBarLine -> combo) & CSV/Tabellen-Layer-Erhalt funktionieren',
    comboAdapted.series.length === 2
    && comboAdapted.series[0].type === 'bar' && comboAdapted.series[1].type === 'line'
    && comboRoundtripGrid.headers.length === 3
    && comboReapplied.series.length === 3
    && comboReapplied.series[0].type === 'bar' && comboReapplied.series[2].type === 'line');

  const barSrc = { title: 'Umsatz', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 180 }] };
  const asDonut = adaptChartConfig('bar', barSrc, 'donut');
  const asHbars = adaptChartConfig('bar', barSrc, 'hbars');
  const hbarsToPie = adaptChartConfig('hbars', asHbars, 'pie');
  const hbarsToXy = adaptChartConfig('hbars', asHbars, 'xyPlot');
  const xyToLine = adaptChartConfig('xyPlot', hbarsToXy, 'line');
  const multiConv = adaptChartConfig('stackedBar', {
    title: 'Mix',
    categories: ['Jan', 'Feb'],
    series: [{ name: 'S1', values: [10, 20] }]
  }, 'groupedBars');

  A('gal  adaptChartConfig erhaelt Titel & Daten ueber Typwechsel (inkl. hbars <-> xyPlot)',
    asDonut.title === 'Umsatz' && asDonut.data?.[1]?.value === 180
    && asHbars.rows?.length === 2 && asHbars.rows[1].v === 180 && asHbars.rows[0].label === 'Q1'
    && hbarsToPie.data?.length === 2 && hbarsToPie.data[1].value === 180
    && hbarsToXy.series?.[0]?.points?.length === 2 && hbarsToXy.series[0].points[1].y === 180
    && xyToLine.data?.length === 2 && xyToLine.data[0].value === 120
    && multiConv.labels?.[1] === 'Feb' && multiConv.series?.[0]?.values?.[1] === 20);

  const overlay = openChartGalleryModal({ mode: 'insert' });
  A('gal  openChartGalleryModal erstellt Gallery-Overlay sicher im DOM',
    Boolean(overlay) && String(overlay.className).includes('ed-chart-gallery-overlay'));
}

// ============================================================================
// 16. Performance: Inkrementelle Inspector-Bounds & aktives Outline-Thumbnail
// ============================================================================

{
  const inpX = mkEl('input'); inpX.dataset = { boundKey: 'x' }; inpX.value = '10';
  const inpY = mkEl('input'); inpY.dataset = { boundKey: 'y' }; inpY.value = '20';
  const inpW = mkEl('input'); inpW.dataset = { boundKey: 'w' }; inpW.value = '300';
  const inpH = mkEl('input'); inpH.dataset = { boundKey: 'h' }; inpH.value = '120';
  const inspBox = mkEl('div');
  inspBox.querySelectorAll = (sel) => (sel.includes('data-bound-key') ? [inpX, inpY, inpW, inpH] : []);
  const patched = updateInspectorBounds(inspBox, { x: 145, y: 88, w: 420, h: 165 });
  A('perf updateInspectorBounds patcht X/Y/B/H-Inputs direkt ohne DOM-Neuaufbau',
    patched && inpX.value === '145' && inpY.value === '88' && inpW.value === '420' && inpH.value === '165');

  const thumb0 = mkEl('div');
  const thumb1 = mkEl('div');
  const untouchedMarker = mkEl('span');
  thumb1.appendChild(untouchedMarker);
  const count0 = mkEl('span'); count0.textContent = '1';
  const title0 = mkEl('span'); title0.textContent = 'Alt';
  const slide0Item = mkEl('div');
  slide0Item.querySelector = (sel) => {
    if (sel === '.ed-slide-thumb') return thumb0;
    if (sel === '.ed-slide-count') return count0;
    if (sel === '.ed-slide-title') return title0;
    return null;
  };
  const outBox = mkEl('div');
  outBox.querySelector = (sel) => (sel === '.ed-slide-item[data-topic="0"][data-slide="0"]' ? slide0Item : null);
  const perfSpec = {
    topics: [{
      name: 'T1',
      slides: [
        { title: 'Neu', modules: [{ type: 'heading', text: 'Hi' }, { type: 'paragraph', html: 'A' }] },
        { title: 'Unveraendert', modules: [{ type: 'heading', text: 'F2' }] }
      ]
    }]
  };
  const outOk = updateActiveOutlineSlide(outBox, { spec: perfSpec, curTopic: 0, curSlide: 0 });
  A('perf updateActiveOutlineSlide aktualisiert gezielt nur die aktive Folie im Filmstreifen',
    outOk && thumb0.children.length > 0 && count0.textContent === '2' && title0.textContent === 'Neu' && thumb1.children[0] === untouchedMarker);

  // Hintergrund-Strukturen (Patterns) & applyTheme
  const patHost = mkEl('div');
  applyTheme(patHost, { bg: '#ffffff', pattern: 'dots', patternOpacity: 0.25, patternScale: 20 });
  const patApplied = patHost.dataset.bgPattern === 'dots'
    && patHost.style.getPropertyValue('--pattern-alpha') === '0.25'
    && patHost.style.getPropertyValue('--pattern-size') === '20px';
  applyTheme(patHost, { pattern: 'unknown-pat' });
  const patFallback = patHost.dataset.bgPattern === 'none';
  A('pat  THEME_PATTERNS & applyTheme setzen data-bg-pattern, Alpha, Scale & BASE_CSS-Regeln sauber',
    THEME_PATTERNS.length === 7
    && ['none', 'dots', 'grid', 'tiles', 'diagonal', 'cross', 'glow'].every((id) => THEME_PATTERNS.some((p) => p.id === id))
    && BASE_CSS.includes('.slide::before')
    && BASE_CSS.includes('[data-bg-pattern="tiles"]')
    && patApplied && patFallback);

  const pitchMd = specToMarkdown({
    brand: 'Pitch',
    topics: [
      { name: 'Kapitel A', slides: [createSlideFromTemplate('agenda-auto')] },
      { name: 'Kapitel B', slides: [createSlideFromTemplate('pricing-tiers'), createSlideFromTemplate('sales-funnel')] }
    ]
  });
  A('md   specToMarkdown exportiert Auto-Agenda, Pricing & Funnel lesbar',
    pitchMd.includes('Kapitel A') && pitchMd.includes('Kapitel B')
    && pitchMd.includes('Business Pro') && pitchMd.includes('Q3 Neukunden-Pipeline'));
}

{
  const {
    reorderSlidesInSpec,
    duplicateSlidesInSpec,
    deleteSlidesInSpec
  } = await import('../src/wysiwyg/history.js');

  const mSpec = {
    topics: [
      { name: 'T1', slides: [{ title: 'A1' }, { title: 'A2' }, { title: 'A3' }] },
      { name: 'T2', slides: [{ title: 'B1' }] }
    ]
  };
  const r1 = reorderSlidesInSpec(mSpec, [{ ti: 0, si: 0 }, { ti: 0, si: 2 }], 1, 1);
  A('multi reorderSlidesInSpec verschiebt 2 Folien zwischen Kapiteln exakt',
    r1.movedCount === 2
    && mSpec.topics[0].slides.map((s) => s.title).join(',') === 'A2'
    && mSpec.topics[1].slides.map((s) => s.title).join(',') === 'B1,A1,A3');

  const d1 = duplicateSlidesInSpec(mSpec, [{ ti: 1, si: 1 }, { ti: 1, si: 2 }]);
  A('multi duplicateSlidesInSpec dupliziert Mehrfachauswahl geschlossen',
    d1.duplicatedCount === 2
    && mSpec.topics[1].slides.length === 5
    && mSpec.topics[1].slides[3].title === 'A1 (Kopie)');

  const delBlocked = deleteSlidesInSpec({ topics: [{ name: 'Solo', slides: [{ title: 'Only' }] }] }, [{ ti: 0, si: 0 }]);
  const delOk = deleteSlidesInSpec(mSpec, [{ ti: 1, si: 3 }, { ti: 1, si: 4 }]);
  A('multi deleteSlidesInSpec loescht Mehrfachauswahl & schuetzt letzte Folie',
    delBlocked.blocked === true && delBlocked.deletedCount === 0
    && delOk.deletedCount === 2 && mSpec.topics[1].slides.length === 3);
}

{
  const {
    THEME_DESIGN_STYLES,
    THEME_HEADER_STYLES,
    MODULE_VARIANTS
  } = await import('../src/style.js');
  const { moduleKinds } = await import('../src/modules.js');
  const allMods = moduleKinds();
  A('v2.4 THEME_DESIGN_STYLES (4), THEME_HEADER_STYLES (6) & MODULE_VARIANTS fuer alle 31 Module',
    THEME_DESIGN_STYLES.length === 4
    && THEME_HEADER_STYLES.length === 6
    && allMods.every((k) => Array.isArray(MODULE_VARIANTS[k]) && MODULE_VARIANTS[k].includes('auto'))
    && ['executive-consulting', 'boardroom-uni', 'keynote-editorial', 'dark-keynote'].every((id) => DECK_THEMES.some((t) => t.id === id)));
}

{
  const { MODULE_STYLE_PRESETS } = await import('../src/style.js');
  const { renderModule } = await import('../src/modules.js');
  const { validateSpec } = await import('../src/spec.js');

  const hNode = renderModule({
    type: 'heading',
    text: 'Custom Heading',
    customStyle: {
      bg: '#1e293b',
      bgOpacity: 80,
      borderStyle: 'dashed',
      borderWidth: 2,
      accentEdge: 'left',
      accentColor: '#f59e0b',
      radius: 16,
      padding: 20,
      shadow: 'glow',
      fontFamily: 'serif',
      opacity: 90,
      rotate: 2
    }
  });
  A('customStyle setzt data-custom-style, data-cs-* und CSS-Variablen auf Modul',
    hNode.dataset.customStyle === '1'
    && hNode.dataset.csTarget === 'container'
    && hNode.dataset.csAccentEdge === 'left'
    && hNode.dataset.csFont === 'serif'
    && hNode.dataset.csRadius === '1'
    && hNode.dataset.csRotate === '1');

  const kpiItems = renderModule({
    type: 'kpiCards',
    items: [{ label: 'Umsatz', value: 100 }],
    customStyle: { bg: 'glass', radius: 12 }
  });
  const kpiCont = renderModule({
    type: 'kpiCards',
    items: [{ label: 'Umsatz', value: 100 }],
    customStyle: { bg: 'glass', radius: 12, target: 'container' }
  });
  A('customStyle target default=items fuer kpiCards und explizit container moeglich',
    kpiItems.dataset.csTarget === 'items' && kpiCont.dataset.csTarget === 'container' && MODULE_STYLE_PRESETS.length === 8);

  const validErrs = validateSpec({
    topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'heading', text: 'Hi', customStyle: { shadow: 'glow', accentEdge: 'left' } }] }] }]
  });
  const badErrs = validateSpec({
    topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'heading', text: 'Hi', customStyle: { shadow: 'invalid-shadow', accentEdge: 'middle' } }] }] }]
  });
  A('validateSpec prueft customStyle-Enums sauber', validErrs.length === 0 && badErrs.length >= 2);
}

// ============================================================================
// Zusammenfassung
// ============================================================================

console.log('\n=== Zusammenfassung ===');
console.log('Ergebnis: ' + passCount + ' PASS, ' + failCount + ' FAIL');
if (failCount > 0) process.exit(1);
