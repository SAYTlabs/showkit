/**
 * @file src/sdk/repair.js: Smart Auto-Repair-Engine (`normalizeSpec`) und
 * strukturierte Validierung + Pre-Flight-Linter (`validateAndLint`) fuer LLMs.
 *
 * Repariert typische LLM-Patzer (Aliase, fehlende Wrapper, Zahlen-Strings,
 * semantische Layouts, Bühnen-Überlauf) transparent mit `repairs[]`-Protokoll
 * und liefert bei harten Fehlern praezise Korrektur-Vorschlaege (`suggestion`, `allowedValues`).
 */

import { validateSpec } from '../spec.js';
import { moduleKinds } from '../modules.js';
import { chartKinds, CHART_LINE_STYLES } from '../charts.js';
import { THEME_DEFAULTS, THEME_PATTERNS, THEME_FONT_PRESETS, SLIDE_TRANSITIONS, STEP_ANIMATIONS } from '../style.js';
import { DECK_THEMES, getDefaultChartConfig } from '../wysiwyg/defaults.js';
import { lintDeckSpec, applyLintAutoFix } from '../wysiwyg/command-tools.js';
import { applySemanticLayout, clampBoxToStage, resolveLayoutPresetId } from './layouts.js';

const MODULE_TYPE_ALIASES = {
  text: 'paragraph',
  p: 'paragraph',
  body: 'paragraph',
  prose: 'paragraph',
  markdown: 'paragraph',
  title: 'heading',
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  header: 'heading',
  bullets: 'list',
  bulletlist: 'list',
  bullet_list: 'list',
  ul: 'list',
  ol: 'list',
  points: 'list',
  footer: 'foot',
  footnote: 'foot',
  source: 'foot',
  kpi: 'kpiCards',
  kpis: 'kpiCards',
  kpicard: 'kpiCards',
  kpicards: 'kpiCards',
  metrics: 'kpiCards',
  stats: 'kpiCards',
  cards: 'kpiCards',
  graph: 'chart',
  plot: 'chart',
  barchart: 'chart',
  linechart: 'chart',
  piechart: 'chart',
  donutchart: 'chart',
  combochart: 'chart',
  areachart: 'chart',
  radarchart: 'chart',
  bubblechart: 'chart',
  bulletchart: 'chart',
  comparison: 'compare',
  proscons: 'compare',
  beforeafter: 'compare',
  toc: 'agenda',
  contents: 'agenda',
  outline: 'agenda',
  box: 'panel',
  card: 'panel',
  twocol: 'grid2',
  columns: 'grid2',
  grid: 'grid2',
  note: 'callout',
  alert: 'callout',
  tip: 'callout',
  warning: 'callout',
  banner: 'callout',
  blockquote: 'quote',
  testimonial: 'quote',
  roadmap: 'timeline',
  milestones: 'timeline',
  badges: 'tags',
  chips: 'tags',
  pills: 'tags',
  img: 'image',
  picture: 'image',
  photo: 'image',
  youtube: 'video',
  vimeo: 'video',
  loom: 'video',
  mp4: 'video',
  movie: 'video',
  clip: 'video',
  embed: 'video',
  qrcode: 'qr',
  plans: 'pricing',
  tiers: 'pricing',
  pricingtable: 'pricing',
  codeblock: 'code',
  snippet: 'code',
  sliders: 'paramControls',
  params: 'paramControls',
  bilanz: 'balanceSheet',
  balance: 'balanceSheet',
  balancesheet: 'balanceSheet',
  balance_sheet: 'balanceSheet',
  taccount: 'balanceSheet',
  tkonto: 'balanceSheet',
  aktiva: 'balanceSheet',
  measures: 'pillars',
  massnahmen: 'pillars',
  actioncards: 'pillars',
  action_cards: 'pillars',
  actions: 'pillars',
  grid3: 'pillars',
  columns3: 'pillars',
  threecol: 'pillars',
  saeulen: 'pillars',
  flowchart: 'diagram',
  mermaid: 'diagram',
  process: 'diagram',
  workflow: 'diagram',
  math: 'formula',
  equation: 'formula',
  formel: 'formula',
  swot: 'matrix',
  quadrant: 'matrix',
  bcg: 'matrix',
  eisenhower: 'matrix',
  arrow: 'shape',
  svgicon: 'icon',
  lucide: 'icon',
  tabgroup: 'tabs',
  accordion: 'tabs',
  vote: 'poll',
  survey: 'poll'
};

const IMPLICIT_CHART_KIND_FROM_TYPE = {
  barchart: 'bar',
  linechart: 'line',
  piechart: 'pie',
  donutchart: 'donut',
  combochart: 'combo',
  areachart: 'area',
  radarchart: 'radar',
  bubblechart: 'bubble',
  bulletchart: 'bullet'
};

const CHART_KIND_ALIASES = {
  barchart: 'bar',
  bar_chart: 'bar',
  column: 'bar',
  columns: 'bar',
  horizontalbar: 'hbars',
  horizontal_bar: 'hbars',
  hbar: 'hbars',
  stacked: 'stackedBar',
  stacked_bar: 'stackedBar',
  grouped: 'groupedBars',
  grouped_bars: 'groupedBars',
  groupedbar: 'groupedBars',
  linechart: 'line',
  line_chart: 'line',
  multiline: 'lineMulti',
  multi_line: 'lineMulti',
  linemulti: 'lineMulti',
  combo_bar_line: 'comboBarLine',
  combobarline: 'comboBarLine',
  combo_chart: 'combo',
  combochart: 'combo',
  layered: 'combo',
  mixed: 'combo',
  piechart: 'pie',
  donutchart: 'donut',
  doughnut: 'donut',
  areachart: 'area',
  area_chart: 'area',
  spider: 'radar',
  web: 'radar',
  radarchart: 'radar',
  scatter: 'xyPlot',
  xy: 'xyPlot',
  xyplot: 'xyPlot',
  xy_plot: 'xyPlot',
  formula: 'xyPlot',
  function: 'xyPlot',
  bubblechart: 'bubble',
  bulletchart: 'bullet',
  tacho: 'gauge',
  speedometer: 'gauge',
  wasserfall: 'waterfall'
};

const LINE_STYLE_ALIASES = {
  normal: 'solid',
  continuous: 'solid',
  dash: 'dashed',
  dashes: 'dashed',
  shortdash: 'shortDash',
  'short-dash': 'shortDash',
  short_dash: 'shortDash',
  dot: 'dotted',
  dots: 'dotted',
  points: 'dotted',
  gepunktet: 'dotted',
  gestrichelt: 'dashed',
  durchgezogen: 'solid',
  dashdot: 'dashDot',
  'dash-dot': 'dashDot',
  dash_dot: 'dashDot',
  'strich-punkt': 'dashDot',
  longdash: 'longDash',
  'long-dash': 'longDash',
  long_dash: 'longDash'
};

const VALID_LINE_STYLES = new Set(CHART_LINE_STYLES.map((s) => s.id));
const VALID_PATTERNS = new Set(THEME_PATTERNS.map((p) => p.id));
const VALID_FONT_PRESETS = new Set(THEME_FONT_PRESETS.map((f) => f.id));
const VALID_TRANSITIONS = new Set(SLIDE_TRANSITIONS.map((t) => t.id));
const VALID_STEP_ANIMS = new Set(STEP_ANIMATIONS.map((a) => a.id));

function levenshtein(a, b) {
  const s = String(a || '').toLowerCase();
  const t = String(b || '').toLowerCase();
  const m = s.length;
  const n = t.length;
  if (!m) return n;
  if (!n) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

/**
 * Findet die aehnlichste gueltige Option fuer einen falsch geschriebenen Wert.
 * @param {string} raw
 * @param {string[]} candidates
 * @returns {string|null}
 */
export function suggestClosest(raw, candidates) {
  if (typeof raw !== 'string' || !raw.trim() || !Array.isArray(candidates) || !candidates.length) return null;
  let best = null;
  let bestDist = Infinity;
  candidates.forEach((c) => {
    const d = levenshtein(raw, c);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  });
  return bestDist <= Math.max(3, Math.floor(raw.length * 0.5)) ? best : null;
}

function coerceNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.trim().replace(/\s+/g, '').replace(',', '.');
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
      const n = Number(cleaned);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function resolveThemePreset(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  const q = name.trim().toLowerCase();
  const exact = DECK_THEMES.find((t) => t.id.toLowerCase() === q || t.name.toLowerCase() === q);
  if (exact) return exact;
  if (q === 'dark' || q === 'default') return DECK_THEMES.find((t) => t.id === 'midnight') || DECK_THEMES[0];
  if (q === 'light' || q === 'white') return DECK_THEMES.find((t) => t.id === 'sand' || t.id === 'sayt') || DECK_THEMES[0];
  if (q === 'mono' || q === 'monochrome' || q === 'minimal') return DECK_THEMES.find((t) => t.id === 'sayt') || null;
  if (q === 'ocean') return DECK_THEMES.find((t) => t.id === 'arctic') || null;
  if (q === 'nord' || q === 'graphite') return DECK_THEMES.find((t) => t.id === 'slate') || null;
  if (q === 'paper') return DECK_THEMES.find((t) => t.id === 'sand' || t.id === 'sayt') || null;
  return DECK_THEMES.find((t) => t.id.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)) || null;
}

function repairLineStyleObj(obj, path, logRepair) {
  if (!obj || typeof obj !== 'object') return;
  const raw = obj.lineStyle ?? obj.lineDash ?? obj.dash ?? obj.strokeStyle;
  if (obj.lineDash !== undefined) { delete obj.lineDash; }
  if (obj.dash !== undefined) { delete obj.dash; }
  if (obj.strokeStyle !== undefined) { delete obj.strokeStyle; }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (VALID_LINE_STYLES.has(trimmed)) {
      obj.lineStyle = trimmed;
    } else {
      const mapped = LINE_STYLE_ALIASES[trimmed.toLowerCase()];
      if (mapped) {
        obj.lineStyle = mapped;
        logRepair(path + '.lineStyle', 'alias-line-style', raw, mapped);
      }
    }
  }
  if (obj.strokeWidth != null && obj.w == null) {
    const rawSw = obj.strokeWidth;
    const n = coerceNumber(rawSw);
    if (n !== null && n > 0) {
      obj.w = n;
      delete obj.strokeWidth;
      logRepair(path + '.w', 'alias-stroke-width', rawSw, n);
    }
  }
}

function repairChartCfg(kind, cfg, path, logRepair) {
  if (!cfg || typeof cfg !== 'object') return getDefaultChartConfig(kind);
  repairLineStyleObj(cfg, path, logRepair);
  if (cfg.line && typeof cfg.line === 'object') {
    repairLineStyleObj(cfg.line, path + '.line', logRepair);
  }
  if (Array.isArray(cfg.data)) {
    cfg.data.forEach((d, i) => {
      if (!d || typeof d !== 'object') return;
      if (d.label == null && d.name != null) {
        d.label = String(d.name);
        delete d.name;
        logRepair(`${path}.data[${i}].label`, 'alias-field', 'name', 'label');
      }
      if (d.value != null && typeof d.value !== 'number') {
        const n = coerceNumber(d.value);
        if (n !== null) {
          logRepair(`${path}.data[${i}].value`, 'coerce-number', d.value, n);
          d.value = n;
        }
      }
    });
  }
  if (Array.isArray(cfg.values)) {
    cfg.values = cfg.values.map((v, i) => {
      const n = coerceNumber(v);
      if (n !== null && typeof v !== 'number') {
        logRepair(`${path}.values[${i}]`, 'coerce-number', v, n);
        return n;
      }
      return v;
    });
  }
  if (Array.isArray(cfg.series)) {
    cfg.series.forEach((s, si) => {
      if (!s || typeof s !== 'object') return;
      repairLineStyleObj(s, `${path}.series[${si}]`, logRepair);
      if (Array.isArray(s.values)) {
        s.values = s.values.map((v, vi) => {
          const n = coerceNumber(v);
          if (n !== null && typeof v !== 'number') {
            logRepair(`${path}.series[${si}].values[${vi}]`, 'coerce-number', v, n);
            return n;
          }
          return v;
        });
      }
      if (Array.isArray(s.points)) {
        s.points.forEach((pt, pi) => {
          if (!pt || typeof pt !== 'object') return;
          const nx = coerceNumber(pt.x);
          const ny = coerceNumber(pt.y);
          if (nx !== null && typeof pt.x !== 'number') {
            logRepair(`${path}.series[${si}].points[${pi}].x`, 'coerce-number', pt.x, nx);
            pt.x = nx;
          }
          if (ny !== null && typeof pt.y !== 'number') {
            logRepair(`${path}.series[${si}].points[${pi}].y`, 'coerce-number', pt.y, ny);
            pt.y = ny;
          }
        });
      }
    });
  }
  return cfg;
}

function repairModule(rawMod, path, validModSet, validChartSet, logRepair, centered = false) {
  if (!rawMod || typeof rawMod !== 'object') return rawMod;
  const m = structuredClone(rawMod);

  // 1) Modul-Typ aufloesen / Aliase reparieren
  if (!m.type && typeof m.kind === 'string' && validModSet.has(m.kind)) {
    m.type = m.kind;
    delete m.kind;
    logRepair(path + '.type', 'alias-field', 'kind', m.type);
  }
  let implicitChartKind = null;
  if (typeof m.type === 'string' && !validModSet.has(m.type)) {
    const key = m.type.trim().toLowerCase().replace(/[\s-]+/g, '');
    const mapped = MODULE_TYPE_ALIASES[key];
    if (mapped && validModSet.has(mapped)) {
      implicitChartKind = IMPLICIT_CHART_KIND_FROM_TYPE[key] || null;
      logRepair(path + '.type', 'alias-module-type', m.type, mapped);
      m.type = mapped;
    }
  }

  // 2) Position-Alias `box` -> `_editor` + Clamp
  if (m.box && typeof m.box === 'object' && !m._editor) {
    m._editor = clampBoxToStage(m.box, { centered });
    delete m.box;
    logRepair(path + '._editor', 'alias-box', 'box', m._editor);
  } else if (m._editor && typeof m._editor === 'object') {
    const clamped = clampBoxToStage(m._editor, { centered });
    if (clamped.x !== m._editor.x || clamped.y !== m._editor.y || clamped.w !== m._editor.w || clamped.h !== m._editor.h) {
      logRepair(path + '._editor', 'clamp-stage-bounds', { ...m._editor }, clamped);
      m._editor = { ...m._editor, ...clamped };
    }
  }

  // 3) Step & Anim normalisieren
  if (m.step != null && typeof m.step !== 'number') {
    const n = coerceNumber(m.step);
    if (n !== null && n >= 0) {
      logRepair(path + '.step', 'coerce-number', m.step, Math.round(n));
      m.step = Math.round(n);
    }
  }
  if (typeof m.anim === 'string' && !VALID_STEP_ANIMS.has(m.anim)) {
    const aKey = m.anim.trim().toLowerCase();
    const mapped = aKey === 'slideup' || aKey === 'up' ? 'slide-up' : (aKey === 'scale' ? 'pop' : null);
    if (mapped) {
      logRepair(path + '.anim', 'alias-step-anim', m.anim, mapped);
      m.anim = mapped;
    }
  }

  // 4) Typ-spezifische Feld-Reparaturen
  if (m.type === 'paragraph' || m.type === 'foot') {
    if (typeof m.html !== 'string') {
      const src = m.text ?? m.content ?? m.body;
      if (typeof src === 'string') {
        m.html = src;
        delete m.text;
        delete m.content;
        delete m.body;
        logRepair(path + '.html', 'alias-field', 'text/content', 'html');
      }
    }
  } else if (m.type === 'heading') {
    if (typeof m.text !== 'string' && typeof m.html !== 'string') {
      const src = m.title ?? m.content;
      if (typeof src === 'string') {
        m.text = src;
        delete m.title;
        delete m.content;
        logRepair(path + '.text', 'alias-field', 'title/content', 'text');
      }
    }
  } else if (m.type === 'list') {
    if (!Array.isArray(m.items)) {
      const alt = m.bullets ?? m.points ?? m.lines;
      if (Array.isArray(alt)) {
        m.items = alt;
        delete m.bullets;
        delete m.points;
        delete m.lines;
        logRepair(path + '.items', 'alias-field', 'bullets/points', 'items');
      }
    }
    if (Array.isArray(m.items)) {
      m.items = m.items.map((it) => (typeof it === 'string' ? it : (it && typeof it === 'object' ? String(it.text ?? it.label ?? it.title ?? '') : String(it ?? '')))).filter(Boolean);
    }
  } else if (m.type === 'callout') {
    if (typeof m.text !== 'string') {
      const src = m.body ?? m.content ?? m.message;
      if (typeof src === 'string') {
        m.text = src;
        delete m.body;
        delete m.content;
        delete m.message;
        logRepair(path + '.text', 'alias-field', 'body/content', 'text');
      }
    }
    if (typeof m.variant === 'string') {
      const v = m.variant.trim().toLowerCase();
      if (v === 'warn' || v === 'danger' || v === 'error' || v === 'caution') {
        logRepair(path + '.variant', 'alias-callout-variant', m.variant, 'warning');
        m.variant = 'warning';
      } else if (v === 'note' || v === 'highlight') {
        logRepair(path + '.variant', 'alias-callout-variant', m.variant, 'info');
        m.variant = 'info';
      } else if (v === 'ok' || v === 'positive') {
        logRepair(path + '.variant', 'alias-callout-variant', m.variant, 'success');
        m.variant = 'success';
      }
    }
  } else if (m.type === 'quote') {
    if (typeof m.text !== 'string') {
      const src = m.quote ?? m.content ?? m.body;
      if (typeof src === 'string') {
        m.text = src;
        delete m.quote;
        delete m.content;
        delete m.body;
        logRepair(path + '.text', 'alias-field', 'quote/content', 'text');
      }
    }
    if (m.author == null && (m.source || m.by)) {
      m.author = String(m.source || m.by);
      delete m.source;
      delete m.by;
      logRepair(path + '.author', 'alias-field', 'source/by', 'author');
    }
  } else if (m.type === 'funnel') {
    if (!Array.isArray(m.steps) && (Array.isArray(m.stages) || Array.isArray(m.items))) {
      m.steps = m.stages || m.items;
      delete m.stages;
      delete m.items;
      logRepair(path + '.steps', 'alias-field', 'stages/items', 'steps');
    }
    if (Array.isArray(m.steps)) {
      m.steps.forEach((st, i) => {
        if (!st || typeof st !== 'object') return;
        const n = coerceNumber(st.value);
        if (n !== null && typeof st.value !== 'number') {
          logRepair(`${path}.steps[${i}].value`, 'coerce-number', st.value, n);
          st.value = n;
        }
      });
    }
  } else if (m.type === 'kpiCards') {
    if (!Array.isArray(m.items) && (Array.isArray(m.cards) || Array.isArray(m.metrics))) {
      m.items = m.cards || m.metrics;
      delete m.cards;
      delete m.metrics;
      logRepair(path + '.items', 'alias-field', 'cards/metrics', 'items');
    }
    if (Array.isArray(m.items)) {
      m.items.forEach((it, i) => {
        if (!it || typeof it !== 'object') return;
        if (it.label == null && it.title != null) {
          it.label = String(it.title);
          delete it.title;
          logRepair(`${path}.items[${i}].label`, 'alias-field', 'title', 'label');
        }
        if (it.value != null && typeof it.value !== 'number' && it.valueText == null) {
          const n = coerceNumber(it.value);
          if (n !== null) {
            logRepair(`${path}.items[${i}].value`, 'coerce-number', it.value, n);
            it.value = n;
          } else if (typeof it.value === 'string') {
            it.valueText = it.value;
            delete it.value;
            logRepair(`${path}.items[${i}].valueText`, 'string-kpi-to-valueText', it.valueText, 'valueText');
          }
        }
      });
    }
  } else if (m.type === 'table') {
    if (!Array.isArray(m.headers) && Array.isArray(m.columns)) {
      m.headers = m.columns;
      delete m.columns;
      logRepair(path + '.headers', 'alias-field', 'columns', 'headers');
    }
    if (Array.isArray(m.rows) && Array.isArray(m.headers) && m.rows.length > 0 && !Array.isArray(m.rows[0]) && typeof m.rows[0] === 'object') {
      m.rows = m.rows.map((rowObj) => m.headers.map((h) => String(rowObj?.[h] ?? '')));
      logRepair(path + '.rows', 'objects-to-row-matrix', 'object[]', 'string[][]');
    }
  } else if (m.type === 'compare') {
    if (m.left && typeof m.left === 'object') {
      if (m.leftTitle == null && m.left.title) m.leftTitle = m.left.title;
      if (!Array.isArray(m.leftItems) && Array.isArray(m.left.items)) m.leftItems = m.left.items;
      delete m.left;
      logRepair(path, 'flatten-compare-side', 'left', 'leftTitle/leftItems');
    }
    if (m.right && typeof m.right === 'object') {
      if (m.rightTitle == null && m.right.title) m.rightTitle = m.right.title;
      if (!Array.isArray(m.rightItems) && Array.isArray(m.right.items)) m.rightItems = m.right.items;
      delete m.right;
      logRepair(path, 'flatten-compare-side', 'right', 'rightTitle/rightItems');
    }
  } else if (m.type === 'tags') {
    if (typeof m.items === 'string') {
      m.items = m.items.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean).map((label) => ({ label }));
      logRepair(path + '.items', 'split-tags-string', 'string', 'items[]');
    } else if (Array.isArray(m.items)) {
      m.items = m.items.map((it) => (typeof it === 'string' ? { label: it } : it));
    }
  } else if (m.type === 'timeline') {
    if (!Array.isArray(m.steps) && (Array.isArray(m.items) || Array.isArray(m.milestones))) {
      m.steps = m.items || m.milestones;
      delete m.items;
      delete m.milestones;
      logRepair(path + '.steps', 'alias-field', 'items/milestones', 'steps');
    }
  } else if (m.type === 'agenda') {
    if (!m.mode) {
      m.mode = Array.isArray(m.items) && m.items.length ? 'manual' : 'auto';
      logRepair(path + '.mode', 'default-agenda-mode', undefined, m.mode);
    }
  } else if (m.type === 'chart') {
    if (!m.kind && (m.chartType || m.chartKind || implicitChartKind)) {
      m.kind = m.chartType || m.chartKind || implicitChartKind;
      delete m.chartType;
      delete m.chartKind;
      logRepair(path + '.kind', 'alias-chart-kind-field', 'chartType', m.kind);
    }
    if (typeof m.kind === 'string' && !validChartSet.has(m.kind)) {
      const cKey = m.kind.trim().toLowerCase().replace(/[\s-]+/g, '_');
      const mapped = CHART_KIND_ALIASES[cKey] || CHART_KIND_ALIASES[cKey.replace(/_/g, '')];
      if (mapped && validChartSet.has(mapped)) {
        logRepair(path + '.kind', 'alias-chart-kind', m.kind, mapped);
        m.kind = mapped;
      }
    }
    if (!m.cfg || typeof m.cfg !== 'object') {
      const lifted = {};
      const cfgKeys = ['title', 'labels', 'categories', 'data', 'values', 'series', 'bars', 'line', 'rows', 'axes', 'items', 'unit', 'unitLeft', 'unitRight', 'unitBar', 'unitLine', 'min', 'max', 'maxBar', 'maxLine', 'lineStyle', 'dashed', 'smooth', 'w', 'value', 'target', 'centerLabel', 'centerSub', 'formula', 'expr', 'points', 'xAxis', 'yAxis'];
      let foundAny = false;
      cfgKeys.forEach((k) => {
        if (m[k] !== undefined) {
          lifted[k] = m[k];
          delete m[k];
          foundAny = true;
        }
      });
      m.cfg = foundAny ? lifted : getDefaultChartConfig(validChartSet.has(m.kind) ? m.kind : 'bar');
      logRepair(path + '.cfg', 'lift-flat-chart-cfg', 'top-level', 'cfg');
    }
    m.cfg = repairChartCfg(m.kind || 'bar', m.cfg, path + '.cfg', logRepair);
  } else if (m.type === 'panel' && Array.isArray(m.modules)) {
    m.modules = m.modules.map((cm, ci) =>
      repairModule(cm, `${path}.modules[${ci}]`, validModSet, validChartSet, logRepair, centered)
    );
  } else if (m.type === 'grid2' && Array.isArray(m.columns)) {
    m.columns = m.columns.map((col, ci) => {
      if (!col || typeof col !== 'object') return col;
      const nextCol = { ...col };
      if (Array.isArray(nextCol.modules)) {
        nextCol.modules = nextCol.modules.map((cm, mi) =>
          repairModule(cm, `${path}.columns[${ci}].modules[${mi}]`, validModSet, validChartSet, logRepair, centered)
        );
      }
      return nextCol;
    });
  }

  // Tabs: Kind-Module rekursiv reparieren & content -> modules normalisieren
  if (m.type === 'tabs' && Array.isArray(m.tabs)) {
    m.tabs = m.tabs.map((tab, ti) => {
      if (!tab || typeof tab !== 'object') return tab;
      const nextTab = { ...tab };
      if (!Array.isArray(nextTab.modules) && nextTab.content != null) {
        nextTab.modules = [{ type: 'paragraph', html: String(nextTab.content) }];
        delete nextTab.content;
        logRepair(`${path}.tabs[${ti}].modules`, 'alias-field', 'content', 'modules');
      }
      if (Array.isArray(nextTab.modules)) {
        nextTab.modules = nextTab.modules.map((tm, mi) =>
          repairModule(tm, `${path}.tabs[${ti}].modules[${mi}]`, validModSet, validChartSet, logRepair, centered)
        );
      }
      return nextTab;
    });
  }

  // Poll: pollId auto-generieren, allowMultiple -> multi, { label, votes } -> options[] + results[]
  if (m.type === 'poll') {
    if (!m.pollId) {
      m.pollId = `poll-${Math.random().toString(36).slice(2, 8)}`;
      logRepair(`${path}.pollId`, 'default-poll-id', undefined, m.pollId);
    }
    if (m.allowMultiple !== undefined && m.multi === undefined) {
      m.multi = Boolean(m.allowMultiple);
      delete m.allowMultiple;
      logRepair(`${path}.multi`, 'alias-field', 'allowMultiple', 'multi');
    }
    if (Array.isArray(m.options) && m.options.some((o) => o && typeof o === 'object')) {
      const opts = [];
      const res = [];
      let hasVotes = false;
      for (const o of m.options) {
        if (o && typeof o === 'object') {
          opts.push(String(o.label ?? o.text ?? ''));
          if (o.votes != null) { hasVotes = true; res.push(Number(o.votes) || 0); }
          else res.push(0);
        } else {
          opts.push(String(o ?? ''));
          res.push(0);
        }
      }
      m.options = opts;
      if (hasVotes && !Array.isArray(m.results)) m.results = res;
      logRepair(`${path}.options`, 'normalize-poll-options', 'object[]', 'string[]');
    }
  }

  // Shape: text -> label
  if (m.type === 'shape' && m.text != null && m.label == null) {
    m.label = String(m.text);
    delete m.text;
    logRepair(`${path}.label`, 'alias-field', 'text', 'label');
  }

  return m;
}

function buildStructuredErrors(rawErrors, spec, validModList, validChartList) {
  return rawErrors.map((msg) => {
    const colon = msg.indexOf(': ');
    const path = colon !== -1 ? msg.slice(0, colon) : 'spec';
    const detail = colon !== -1 ? msg.slice(colon + 2) : msg;
    const err = { path, code: 'schema-error', message: detail };

    const unkMod = /Unbekannter Modul-Typ "([^"]+)"/.exec(detail);
    if (unkMod) {
      err.code = 'unknown-module-type';
      const sug = suggestClosest(unkMod[1], validModList);
      if (sug) err.suggestion = `Meintest du "${sug}"?`;
      err.allowedValues = validModList;
    }
    const unkChart = /Unbekannter Chart-Typ "([^"]+)"/.exec(detail);
    if (unkChart) {
      err.code = 'unknown-chart-kind';
      const sug = suggestClosest(unkChart[1], validChartList);
      if (sug) err.suggestion = `Meintest du "${sug}"?`;
      err.allowedValues = validChartList;
    }
    if (detail.includes('erfordert Feld "html"')) {
      err.code = 'missing-html';
      err.suggestion = 'Verwende das Feld "html" (String, z. B. "<b>Wichtig:</b> Text").';
    } else if (detail.includes('erfordert Array "items"')) {
      err.code = 'missing-items';
      err.suggestion = 'Uebergib ein nicht-leeres Array im Feld "items".';
    } else if (detail.includes('erfordert nicht-leeres Array "steps"')) {
      err.code = 'missing-steps';
      err.suggestion = 'Verwende "steps" (nicht "stages") als nicht-leeres Array.';
    }
    return err;
  });
}

/**
 * Normalisiert und repariert eine LLM-generierte Deck-Spec (optional im Strict-Mode ohne Reparaturen),
 * loest semantische Layout-Presets auf und fuehrt Schema-Validierung + Pre-Flight Deck-Check aus.
 * @param {any} rawInput
 * @param {{ mode?: 'repair'|'strict', applyAutoFixes?: boolean }} [opts]
 * @returns {{ spec: Object, ok: boolean, score: number, repairs: Array<Object>, errors: Array<Object>, warnings: Array<Object>, infos: Array<Object>, lint: Object }}
 */
export function normalizeSpec(rawInput, opts = {}) {
  const mode = opts.mode === 'strict' ? 'strict' : 'repair';
  const applyAutoFixes = opts.applyAutoFixes !== false;
  const repairs = [];
  const logRepair = (path, action, from, to) => {
    repairs.push({ path, action, from, to });
  };

  const validModList = moduleKinds();
  const validModSet = new Set(validModList);
  const validChartList = chartKinds();
  const validChartSet = new Set(validChartList);

  let spec = rawInput && typeof rawInput === 'object' ? structuredClone(rawInput) : {};

  if (mode === 'repair') {
    // Root-Struktur reparieren (Slide-Array oder { slides: [...] } oder { sections: [...] })
    if (Array.isArray(spec)) {
      logRepair('spec', 'wrap-slide-array', 'Slide[]', 'topics[0].slides');
      spec = { topics: [{ name: 'Präsentation', slides: spec }] };
    } else if (!Array.isArray(spec.topics)) {
      if (Array.isArray(spec.sections)) {
        spec.topics = spec.sections;
        delete spec.sections;
        logRepair('topics', 'alias-field', 'sections', 'topics');
      } else if (Array.isArray(spec.chapters)) {
        spec.topics = spec.chapters;
        delete spec.chapters;
        logRepair('topics', 'alias-field', 'chapters', 'topics');
      } else if (Array.isArray(spec.slides)) {
        const tName = typeof spec.title === 'string' && spec.title.trim() ? spec.title.trim() : 'Präsentation';
        if (!spec.brand && spec.title) spec.brand = `<b>${tName.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}</b>`;
        spec.topics = [{ name: tName, slides: spec.slides }];
        delete spec.slides;
        delete spec.title;
        logRepair('topics', 'wrap-flat-slides', 'slides[]', 'topics[0].slides');
      }
    }

    // Theme als String oder { preset, font, ... } aufloesen
    if (typeof spec.theme === 'string') {
      const preset = resolveThemePreset(spec.theme);
      if (preset) {
        logRepair('theme', 'resolve-theme-preset', spec.theme, preset.id);
        spec.theme = structuredClone(preset.theme);
      }
    } else if (spec.theme && typeof spec.theme === 'object') {
      if (typeof spec.theme.preset === 'string') {
        const preset = resolveThemePreset(spec.theme.preset);
        if (preset) {
          const { preset: pName, ...overrides } = spec.theme;
          spec.theme = { ...structuredClone(preset.theme), ...overrides };
          logRepair('theme', 'merge-theme-preset', pName, preset.id);
        }
      }
      if (typeof spec.theme.font === 'string' && !spec.theme.fontPreset) {
        if (VALID_FONT_PRESETS.has(spec.theme.font)) {
          spec.theme.fontPreset = spec.theme.font;
        } else {
          spec.theme.fontHeading = spec.theme.font;
          spec.theme.fontBody = spec.theme.font;
        }
        logRepair('theme.fontPreset', 'alias-field', 'font', spec.theme.font);
        delete spec.theme.font;
      }
      if (typeof spec.theme.pattern === 'string' && !VALID_PATTERNS.has(spec.theme.pattern)) {
        const pKey = spec.theme.pattern.trim().toLowerCase();
        const pAlias = pKey === 'dot' || pKey === 'punkte' ? 'dots' : (pKey === 'kacheln' ? 'tiles' : (pKey === 'raster' ? 'grid' : null));
        if (pAlias) {
          logRepair('theme.pattern', 'alias-pattern', spec.theme.pattern, pAlias);
          spec.theme.pattern = pAlias;
        }
      }
      if (typeof spec.theme.style === 'string' && !spec.theme.designStyle) {
        logRepair('theme.designStyle', 'alias-field', 'style', spec.theme.style);
        spec.theme.designStyle = spec.theme.style;
        delete spec.theme.style;
      }
      if (typeof spec.theme.designStyle === 'string') {
        const dsKey = spec.theme.designStyle.trim().toLowerCase();
        const DESIGN_STYLE_ALIASES = {
          mckinsey: 'consulting',
          bcg: 'consulting',
          executive: 'consulting',
          keynote: 'editorial',
          minimal: 'editorial',
          powerpoint: 'corporate',
          uni: 'corporate',
          classic: 'corporate'
        };
        if (DESIGN_STYLE_ALIASES[dsKey]) {
          logRepair('theme.designStyle', 'alias-design-style', spec.theme.designStyle, DESIGN_STYLE_ALIASES[dsKey]);
          spec.theme.designStyle = DESIGN_STYLE_ALIASES[dsKey];
        }
      }
    }

    // Transition-Aliase
    if (typeof spec.transition === 'string' && !VALID_TRANSITIONS.has(spec.transition)) {
      const tKey = spec.transition.trim().toLowerCase();
      const tAlias = tKey === 'dissolve' || tKey === 'crossfade' ? 'fade' : (tKey === 'instant' || tKey === 'off' ? 'none' : null);
      if (tAlias) {
        logRepair('transition', 'alias-transition', spec.transition, tAlias);
        spec.transition = tAlias;
      }
    }

    // Master-Aliase
    if (spec.master && typeof spec.master === 'object') {
      if (spec.master.slideNumbers !== undefined && spec.master.showSlideNumbers === undefined) {
        spec.master.showSlideNumbers = Boolean(spec.master.slideNumbers);
        delete spec.master.slideNumbers;
        logRepair('master.showSlideNumbers', 'alias-field', 'slideNumbers', 'showSlideNumbers');
      }
      if (spec.master.logo !== undefined && spec.master.logoSrc === undefined) {
        spec.master.logoSrc = spec.master.logo;
        logRepair('master.logoSrc', 'alias-field', 'logo', 'logoSrc');
      }
      if (spec.master.footer !== undefined && spec.master.footerText === undefined) {
        spec.master.footerText = spec.master.footer;
        logRepair('master.footerText', 'alias-field', 'footer', 'footerText');
      }
      if (spec.master.logo !== undefined && spec.master.logoSrc === undefined) {
        spec.master.logoSrc = String(spec.master.logo);
        delete spec.master.logo;
        logRepair('master.logoSrc', 'alias-field', 'logo', 'logoSrc');
      }
      if (spec.master.footer !== undefined && spec.master.footerText === undefined) {
        spec.master.footerText = String(spec.master.footer);
        delete spec.master.footer;
        logRepair('master.footerText', 'alias-field', 'footer', 'footerText');
      }
    }

    // Topics & Slides reparieren + semantische Layouts aufloesen
    if (Array.isArray(spec.topics)) {
      spec.topics = spec.topics.map((t, ti) => {
        if (!t || typeof t !== 'object') return t;
        const topicOut = { ...t };
        if (!topicOut.name && typeof topicOut.title === 'string') {
          topicOut.name = topicOut.title;
          delete topicOut.title;
          logRepair(`topics[${ti}].name`, 'alias-field', 'title', 'name');
        }
        if (!topicOut.name) {
          topicOut.name = `Kapitel ${ti + 1}`;
          logRepair(`topics[${ti}].name`, 'default-topic-name', undefined, topicOut.name);
        }
        if (Array.isArray(topicOut.slides)) {
          topicOut.slides = topicOut.slides.map((sl, si) => {
            if (!sl || typeof sl !== 'object') return sl;
            const sPath = `topics[${ti}].slides[${si}]`;
            let sOut = { ...sl };
            if (!sOut.title) {
              sOut.title = `Folie ${si + 1}`;
              logRepair(`${sPath}.title`, 'default-slide-title', undefined, sOut.title);
            }
            if (typeof sOut.background === 'string' && sOut.background.trim()) {
              const bg = sOut.background.trim();
              const isImg = /^https?:\/\/|^data:image\/|^assets\/|\.(png|jpe?g|webp|gif|svg)$/i.test(bg);
              sOut.background = isImg ? { image: bg } : { color: bg };
              logRepair(`${sPath}.background`, 'normalize-background', bg, sOut.background);
            }
            if (sOut.notes == null && (typeof sOut.speakerNotes === 'string' || typeof sOut.speaker_notes === 'string')) {
              sOut.notes = sOut.speakerNotes ?? sOut.speaker_notes;
              delete sOut.speakerNotes;
              delete sOut.speaker_notes;
              logRepair(`${sPath}.notes`, 'alias-field', 'speakerNotes', 'notes');
            }
            if (typeof sOut.background === 'string' && sOut.background.trim()) {
              const rawBg = sOut.background.trim();
              sOut.background = rawBg.includes('gradient(')
                ? { type: 'gradient', gradient: rawBg }
                : { type: 'solid', color: rawBg };
              logRepair(`${sPath}.background`, 'normalize-background', rawBg, sOut.background);
            }
            if (!Array.isArray(sOut.modules) && Array.isArray(sOut.content)) {
              sOut.modules = sOut.content;
              delete sOut.content;
              logRepair(`${sPath}.modules`, 'alias-field', 'content', 'modules');
            }
            if (!Array.isArray(sOut.modules)) {
              sOut.modules = [];
              logRepair(`${sPath}.modules`, 'default-empty-modules', undefined, []);
            }
            sOut.modules = sOut.modules.map((m, mi) =>
              repairModule(m, `${sPath}.modules[${mi}]`, validModSet, validChartSet, logRepair, !!sOut.centered)
            );

            // Semantisches Layout anwenden, falls gesetzt (z. B. layout: 'chart-left' oder layoutPreset: 'two-col')
            const rawPres = sOut.layoutPreset || (sOut.layout && sOut.layout !== 'canvas' && sOut.layout !== 'flow' ? sOut.layout : null);
            const resolvedPreset = resolveLayoutPresetId(rawPres);
            if (resolvedPreset) {
              if (rawPres !== resolvedPreset) {
                logRepair(`${sPath}.layout`, 'alias-layout-preset', rawPres, resolvedPreset);
              }
              sOut = applySemanticLayout(sOut, resolvedPreset);
            }
            return sOut;
          });
        }
        return topicOut;
      });
    }
  }

  // Pre-Flight Linter Auto-Fixes (Overflow & kleine Schrift) im Repair-Mode
  let lint = lintDeckSpec(spec, { defaultBg: THEME_DEFAULTS.bg, defaultTxt: THEME_DEFAULTS.txt });
  if (mode === 'repair' && applyAutoFixes && lint.summary.fixable > 0) {
    let fixedAny = false;
    lint.issues.filter((i) => i.fixable).forEach((issue) => {
      if (applyLintAutoFix(spec, issue)) {
        fixedAny = true;
        logRepair(`topics[${issue.topicIdx}].slides[${issue.slideIdx}].modules[${issue.modIdx}]`, `lint-autofix:${issue.code}`, issue.message, 'fixed');
      }
    });
    if (fixedAny) {
      lint = lintDeckSpec(spec, { defaultBg: THEME_DEFAULTS.bg, defaultTxt: THEME_DEFAULTS.txt });
    }
  }

  const rawSchemaErrors = validateSpec(spec);
  const errors = buildStructuredErrors(rawSchemaErrors, spec, validModList, validChartList);
  const warnings = lint.issues.filter((i) => i.severity === 'warn' || i.severity === 'error');
  const infos = lint.issues.filter((i) => i.severity === 'info');

  return {
    spec,
    ok: errors.length === 0,
    score: errors.length === 0 ? lint.summary.score : Math.max(0, lint.summary.score - errors.length * 20),
    repairs,
    errors,
    warnings,
    infos,
    lint
  };
}

/**
 * Validiert und lintet eine Deck-Spec im gewuenschten Modus ('repair' oder 'strict').
 * @param {any} spec
 * @param {{ mode?: 'repair'|'strict', applyAutoFixes?: boolean }} [opts]
 */
export function validateAndLint(spec, opts = {}) {
  return normalizeSpec(spec, {
    mode: opts.mode || 'strict',
    applyAutoFixes: opts.mode === 'repair' ? (opts.applyAutoFixes !== false) : false
  });
}
