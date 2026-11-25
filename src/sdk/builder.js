/**
 * @file src/sdk/builder.js: Ergonomische Fluent-Builder-API (`createDeck`, `TopicBuilder`,
 * `SlideBuilder`, `PanelBuilder`) fuer LLMs, Coding-Agenten & Skripte.
 * Unterstuetzt alle 28 Module, alle 17 Diagrammtypen, alle 6 Linienstile,
 * 9 semantische Layout-Presets, 21 Folienvorlagen sowie Save/HTML/PDF/PNG-Export.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DECK_THEMES, createSlideFromTemplate } from '../wysiwyg/defaults.js';
import { exportSpecHtml, exportSpecPdf, inlineSpecAssets } from '../export.js';
import { hasSpecImports, resolveSpecImports } from '../spec-imports.js';
import { applySemanticLayout, clampBoxToStage, resolveLayoutPresetId } from './layouts.js';
import { normalizeSpec } from './repair.js';
import { renderSlidePreviews } from './visual.js';

function applyModCommonOpts(mod, opts = null) {
  if (!opts || typeof opts !== 'object') return mod;
  if (typeof opts.step === 'number' && opts.step > 0) mod.step = Math.round(opts.step);
  if (opts.stepDimPast) mod.stepDimPast = true;
  if (typeof opts.anim === 'string' && opts.anim) mod.anim = opts.anim;
  if (typeof opts.textAlign === 'string' && opts.textAlign) mod.textAlign = opts.textAlign;
  if (typeof opts.fontSize === 'number' && opts.fontSize > 0) mod.fontSize = opts.fontSize;
  if (typeof opts.color === 'string' && opts.color) mod.color = opts.color;
  if (typeof opts.variant === 'string' && opts.variant) mod.variant = opts.variant;
  if (opts.customStyle && typeof opts.customStyle === 'object') mod.customStyle = structuredClone(opts.customStyle);
  if (typeof opts.morphId === 'string' && opts.morphId) mod.morphId = opts.morphId;
  if (typeof opts.label === 'string' && opts.label) mod.label = opts.label;
  if (opts.hidden !== undefined) mod.hidden = Boolean(opts.hidden);
  if (opts.box && typeof opts.box === 'object') mod._editor = clampBoxToStage(opts.box);
  else if (opts._editor && typeof opts._editor === 'object') mod._editor = clampBoxToStage(opts._editor);
  return mod;
}

class ModuleContainerBuilder {
  constructor(targetList) {
    this._modules = targetList;
  }

  /** Fuegt ein beliebiges rohes Modul-Objekt hinzu. */
  raw(modSpec) {
    if (modSpec && typeof modSpec === 'object') {
      this._modules.push(structuredClone(modSpec));
    }
    return this;
  }

  /** Bindet ein externes Modul deklarativ per $import ein (z. B. "./shared/footer.json"). */
  importModule(ref, opts = {}) {
    const mod = { $import: String(ref || '') };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Erstellt eine Tabelle aus externer CSV/TSV/JSON/XLSX-Datei via $data. */
  tableFromFile(dataRef, opts = {}) {
    const mod = { type: 'table', $data: String(dataRef || '') };
    if (opts.sheet) mod.$sheet = opts.sheet;
    if (Array.isArray(opts.columns)) mod.$columns = opts.columns.slice();
    if (opts.limit != null) mod.$limit = Number(opts.limit);
    if (Array.isArray(opts.headers)) mod.headers = opts.headers.map(String);
    if (opts.refId) mod.refId = opts.refId;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Erstellt ein Diagramm aus externer CSV/TSV/JSON/XLSX-Datei via $data. */
  chartFromFile(kind, dataRef, cfg = {}, opts = {}) {
    const mod = {
      type: 'chart',
      kind: String(kind || 'bar'),
      $data: String(dataRef || ''),
      cfg: structuredClone(cfg || {})
    };
    if (opts.sheet) mod.$sheet = opts.sheet;
    if (opts.xCol != null) mod.$xCol = opts.xCol;
    if (Array.isArray(opts.yCols)) mod.$yCols = opts.yCols.slice();
    if (Array.isArray(opts.columns)) mod.$columns = opts.columns.slice();
    if (opts.limit != null) mod.$limit = Number(opts.limit);
    if (Array.isArray(opts.legend)) mod.legend = structuredClone(opts.legend);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Laedt Quellcode fuer einen Code-Block deklarativ aus einer Datei via $src. */
  codeFromFile(srcRef, opts = {}) {
    const mod = { type: 'code', $src: String(srcRef || '') };
    if (opts.lines) mod.$lines = String(opts.lines);
    if (opts.lang) mod.lang = opts.lang;
    if (opts.title) mod.title = opts.title;
    if (opts.highlightLines) mod.highlightLines = opts.highlightLines;
    if (opts.lineNumbers !== undefined) mod.lineNumbers = Boolean(opts.lineNumbers);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Zwischenueberschrift (level 1-4). */
  heading(text, opts = {}) {
    const mod = { type: 'heading', text: String(text ?? '') };
    if (opts.level != null) mod.level = Number(opts.level) || 2;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Fliesstext-Absatz (unterstuetzt <b>, <i>, <mark>, <span style="color:...">). */
  paragraph(html, opts = {}) {
    const mod = { type: 'paragraph', html: String(html ?? '') };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Aufzaehlung oder nummerierte Liste. */
  list(items, opts = {}) {
    const arr = Array.isArray(items) ? items.map((x) => String(x ?? '')) : [];
    const mod = { type: 'list', items: arr };
    if (opts.ordered) mod.ordered = true;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Dezente Fussnote / Quellenangabe. */
  foot(html, opts = {}) {
    const mod = { type: 'foot', html: String(html ?? '') };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Syntax-hervorgehobener Code-Block. */
  code(codeStr, opts = {}) {
    const mod = { type: 'code', code: String(codeStr ?? '') };
    if (opts.lang) mod.lang = opts.lang;
    if (opts.title) mod.title = opts.title;
    if (opts.highlightLines) mod.highlightLines = opts.highlightLines;
    if (opts.lineNumbers !== undefined) mod.lineNumbers = Boolean(opts.lineNumbers);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Zitat / Testimonial mit Autor und Rolle. */
  quote(text, opts = {}) {
    const mod = { type: 'quote', text: String(text ?? '') };
    if (opts.author) mod.author = opts.author;
    if (opts.role) mod.role = opts.role;
    if (opts.style) mod.style = opts.style;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Hinweis- / Kernaussagen-Box (variant: 'info'|'success'|'warning'|'tip'). */
  callout(title, text, opts = {}) {
    const mod = {
      type: 'callout',
      variant: opts.variant || 'info',
      title: String(title ?? ''),
      text: String(text ?? '')
    };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Automatisches, semi-automatisches oder manuelles Inhaltsverzeichnis. */
  agenda(opts = {}) {
    const mod = {
      type: 'agenda',
      mode: opts.mode || (Array.isArray(opts.items) && opts.items.length ? 'manual' : 'auto'),
      title: opts.title || 'Agenda'
    };
    if (opts.includeSlides !== undefined) mod.includeSlides = Boolean(opts.includeSlides);
    if (Array.isArray(opts.items)) mod.items = structuredClone(opts.items);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Kennzahlen-Karten (KPIs). */
  kpiCards(items, opts = {}) {
    const mod = { type: 'kpiCards', items: structuredClone(Array.isArray(items) ? items : []) };
    if (opts.columns != null) mod.columns = Number(opts.columns);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Tabelle mit Kopfzeile und Datenzeilen (inkl. Highlighting & Auto-Badges). */
  table(headers, rows, opts = {}) {
    const mod = {
      type: 'table',
      headers: Array.isArray(headers) ? headers.map(String) : [],
      rows: Array.isArray(rows) ? rows.map((r) => (Array.isArray(r) ? r.slice() : [])) : []
    };
    if (opts.refId) mod.refId = opts.refId;
    if (opts.highlightRow != null) mod.highlightRow = Number(opts.highlightRow);
    if (opts.highlightCol != null) mod.highlightCol = Number(opts.highlightCol);
    if (opts.autoBadges) mod.autoBadges = true;
    if (opts.compact) mod.compact = true;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Bilanz-Waage oder klassisches T-Konto (Aktiva / Passiva + Kennzahlen). */
  balanceSheet(cfg = {}, opts = {}) {
    const mod = {
      type: 'balanceSheet',
      mode: cfg.mode === 'taccount' ? 'taccount' : 'bars',
      aktiva: structuredClone(Array.isArray(cfg.aktiva) ? cfg.aktiva : []),
      passiva: structuredClone(Array.isArray(cfg.passiva) ? cfg.passiva : [])
    };
    if (cfg.title) mod.title = String(cfg.title);
    if (cfg.unit) mod.unit = String(cfg.unit);
    if (cfg.aktivaTitle) mod.aktivaTitle = String(cfg.aktivaTitle);
    if (cfg.passivaTitle) mod.passivaTitle = String(cfg.passivaTitle);
    if (Array.isArray(cfg.ratios)) mod.ratios = structuredClone(cfg.ratios);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Strategische Massnahmen- / Saeulen-Karten (2-4 Spalten). */
  pillars(items, opts = {}) {
    const mod = {
      type: 'pillars',
      items: structuredClone(Array.isArray(items) ? items : [])
    };
    if (opts.title) mod.title = String(opts.title);
    if (opts.columns != null) mod.columns = Math.max(2, Math.min(4, Math.floor(Number(opts.columns) || 3)));
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Prozess- & Ablaufdiagramm (LR/TD). */
  diagram(cfgOrNodes, opts = {}) {
    const base = Array.isArray(cfgOrNodes) ? { nodes: cfgOrNodes } : (cfgOrNodes || {});
    const mod = { type: 'diagram', ...structuredClone(base) };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Typografische Formel- & Kennzahlen-Karte. */
  formula(cfg, opts = {}) {
    const base = typeof cfg === 'string' ? { expr: cfg } : (cfg || {});
    const mod = { type: 'formula', ...structuredClone(base) };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** 2x2 Analyse-Matrix (SWOT, BCG, Eisenhower, Risiko). */
  matrix(quadrants, opts = {}) {
    const mod = { type: 'matrix', quadrants: structuredClone(Array.isArray(quadrants) ? quadrants : []) };
    if (opts.title) mod.title = String(opts.title);
    if (opts.preset) mod.preset = String(opts.preset);
    if (opts.xAxis) mod.xAxis = String(opts.xAxis);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Universelles Diagramm (alle 17 Typen). */
  chart(kind, cfg = {}, opts = {}) {
    const mod = { type: 'chart', kind: String(kind || 'bar'), cfg: structuredClone(cfg || {}) };
    if (Array.isArray(opts.legend)) mod.legend = structuredClone(opts.legend);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Shortcut: Saeulendiagramm. */
  barChart(cfg, opts = {}) { return this.chart('bar', cfg, opts); }
  /** Shortcut: Horizontale Balken. */
  hbarsChart(cfg, opts = {}) { return this.chart('hbars', cfg, opts); }
  /** Shortcut: Gestapelte Balken. */
  stackedBarChart(cfg, opts = {}) { return this.chart('stackedBar', cfg, opts); }
  /** Shortcut: Gruppierte Balken. */
  groupedBarsChart(cfg, opts = {}) { return this.chart('groupedBars', cfg, opts); }
  /** Shortcut: Liniendiagramm (unterstuetzt lineStyle, w, smooth). */
  lineChart(cfg, opts = {}) { return this.chart('line', cfg, opts); }
  /** Shortcut: Mehrlinien-Diagramm (lineStyle, w, smooth pro Serie). */
  lineMultiChart(cfg, opts = {}) { return this.chart('lineMulti', cfg, opts); }
  /** Shortcut: Flaechendiagramm. */
  areaChart(cfg, opts = {}) { return this.chart('area', cfg, opts); }
  /** Shortcut: Modulares Kombi-Chart (beliebige Balken/Stapel/Linien/Flaechen/Stufen/Punkte + 2 Y-Achsen + Linienstile). */
  comboChart(cfg, opts = {}) { return this.chart('combo', cfg, opts); }
  /** Shortcut: Klassisches Balken+Linie Kombi-Chart. */
  comboBarLineChart(cfg, opts = {}) { return this.chart('comboBarLine', cfg, opts); }
  /** Shortcut: Donut-Diagramm. */
  donutChart(cfg, opts = {}) { return this.chart('donut', cfg, opts); }
  /** Shortcut: Kreisdiagramm. */
  pieChart(cfg, opts = {}) { return this.chart('pie', cfg, opts); }
  /** Shortcut: Wasserfall-Diagramm. */
  waterfallChart(cfg, opts = {}) { return this.chart('waterfall', cfg, opts); }
  /** Shortcut: Halbkreis-Tacho. */
  gaugeChart(cfg, opts = {}) { return this.chart('gauge', cfg, opts); }
  /** Shortcut: Wissenschaftlicher XY- & Funktionsplot. */
  xyPlot(cfg, opts = {}) { return this.chart('xyPlot', cfg, opts); }
  /** Shortcut: Netz- / Radar-Diagramm. */
  radarChart(cfg, opts = {}) { return this.chart('radar', cfg, opts); }
  /** Shortcut: Blasen- / Matrix-Diagramm. */
  bubbleChart(cfg, opts = {}) { return this.chart('bubble', cfg, opts); }
  /** Shortcut: Ziel- vs. Ist-Bullet-Chart. */
  bulletChart(cfg, opts = {}) { return this.chart('bullet', cfg, opts); }

  /** Interaktive Parameter-Slider fuer Live-Simulationen. */
  paramControls(params, opts = {}) {
    const mod = {
      type: 'paramControls',
      title: opts.title || 'Parameter',
      params: structuredClone(Array.isArray(params) ? params : [])
    };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Zeitstrahl / Roadmap. */
  timeline(steps, opts = {}) {
    const mod = {
      type: 'timeline',
      title: opts.title || '',
      direction: opts.direction === 'vertical' ? 'vertical' : 'horizontal',
      steps: structuredClone(Array.isArray(steps) ? steps : [])
    };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Conversion- oder Sales-Trichter. */
  funnel(steps, opts = {}) {
    const mod = {
      type: 'funnel',
      title: opts.title || '',
      showRates: opts.showRates !== false,
      steps: structuredClone(Array.isArray(steps) ? steps : [])
    };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Gerahmtes Panel mit beliebigen verschachtelten Modulen via Callback. */
  panel(title, buildFnOrModules, opts = {}) {
    const nested = [];
    if (typeof buildFnOrModules === 'function') {
      const sub = new ModuleContainerBuilder(nested);
      buildFnOrModules(sub);
    } else if (Array.isArray(buildFnOrModules)) {
      nested.push(...structuredClone(buildFnOrModules));
    }
    const mod = { type: 'panel', title: String(title ?? ''), modules: nested };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Zweispaltiger Container mit 2 Spalten-Callbacks oder Spalten-Objekten. */
  grid2(leftSpec, rightSpec, opts = {}) {
    const buildCol = (colIn, defTitle) => {
      if (typeof colIn === 'function') {
        const mods = [];
        colIn(new ModuleContainerBuilder(mods));
        return { title: defTitle, modules: mods };
      }
      if (colIn && typeof colIn === 'object') {
        const mods = [];
        if (typeof colIn.build === 'function') colIn.build(new ModuleContainerBuilder(mods));
        else if (Array.isArray(colIn.modules)) mods.push(...structuredClone(colIn.modules));
        return { title: colIn.title ?? defTitle, modules: mods };
      }
      return { title: defTitle, modules: [] };
    };
    const mod = {
      type: 'grid2',
      columns: [buildCol(leftSpec, 'Links'), buildCol(rightSpec, 'Rechts')]
    };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Vorher/Nachher- oder Pro/Contra-Vergleich. */
  compare(cfg, opts = {}) {
    const mod = {
      type: 'compare',
      leftTitle: cfg?.leftTitle || 'Vorher',
      leftItems: Array.isArray(cfg?.leftItems) ? cfg.leftItems.map(String) : [],
      rightTitle: cfg?.rightTitle || 'Nachher',
      rightItems: Array.isArray(cfg?.rightItems) ? cfg.rightItems.map(String) : []
    };
    if (cfg?.leftTone) mod.leftTone = cfg.leftTone;
    if (cfg?.rightTone) mod.rightTone = cfg.rightTone;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Preis- / Paketvergleich (2-4 Tiers). */
  pricing(tiers, opts = {}) {
    const mod = { type: 'pricing', tiers: structuredClone(Array.isArray(tiers) ? tiers : []) };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Schlagwort-, Tech-Stack- oder Feature-Badges. */
  tags(items, opts = {}) {
    const normalized = (Array.isArray(items) ? items : []).map((it) =>
      typeof it === 'string' ? { label: it } : structuredClone(it)
    );
    const mod = { type: 'tags', items: normalized };
    if (opts.title) mod.title = opts.title;
    if (opts.style) mod.style = opts.style;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Bild-Modul mit Alt-Text und optionaler Caption/Badge. */
  image(src, opts = {}) {
    const mod = { type: 'image', src: String(src ?? ''), alt: String(opts.alt ?? '') };
    if (opts.caption) mod.caption = opts.caption;
    if (opts.badge) mod.badge = opts.badge;
    if (opts.badgeColor) mod.badgeColor = opts.badgeColor;
    if (opts.fit) mod.fit = opts.fit;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Video-Modul fuer lokale MP4/WebM/MOV-Dateien oder YouTube/Vimeo/Loom-Embeds. */
  video(src, opts = {}) {
    const mod = { type: 'video', src: String(src ?? '') };
    if (opts.poster) mod.poster = String(opts.poster);
    if (opts.caption) mod.caption = String(opts.caption);
    if (opts.autoplay !== undefined) mod.autoplay = Boolean(opts.autoplay);
    if (opts.loop !== undefined) mod.loop = Boolean(opts.loop);
    if (opts.muted !== undefined) mod.muted = Boolean(opts.muted);
    if (opts.controls !== undefined) mod.controls = Boolean(opts.controls);
    if (opts.startTime != null) mod.startTime = Math.max(0, Number(opts.startTime) || 0);
    if (opts.endTime != null) mod.endTime = Math.max(0, Number(opts.endTime) || 0);
    if (opts.fit) mod.fit = opts.fit;
    if (opts.rounded !== undefined) mod.rounded = Boolean(opts.rounded);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Offline-Vektor-QR-Code. */
  qr(url, opts = {}) {
    const mod = { type: 'qr', url: String(url ?? '') };
    if (opts.label) mod.label = opts.label;
    if (opts.color) mod.color = opts.color;
    if (opts.bg) mod.bg = opts.bg;
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Anteils-Balkenzeile. */
  stackRow(name, parts, opts = {}) {
    const mod = { type: 'stackRow', name: String(name ?? ''), parts: structuredClone(parts || []) };
    if (opts.total != null) mod.total = Number(opts.total);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Treppen- / Stufen-Visualisierung. */
  staircase(title, steps, opts = {}) {
    const mod = { type: 'staircase', title: String(title ?? ''), steps: structuredClone(steps || []) };
    if (opts.color) mod.color = opts.color;
    if (opts.total != null) mod.total = Number(opts.total);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Vertikale gestapelte Saeule. */
  stackCol(segs, opts = {}) {
    const mod = { type: 'stackCol', segs: structuredClone(segs || []) };
    if (opts.total != null) mod.total = Number(opts.total);
    if (opts.height != null) mod.height = Number(opts.height);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Legende fuer stackRow / stackCol. */
  stackLegend(segs, opts = {}) {
    const mod = { type: 'stackLegend', segs: structuredClone(segs || []) };
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Vektor-Icon aus der eingebauten Icon-Bibliothek. */
  icon(name, opts = {}) {
    const mod = { type: 'icon', name: String(name || 'star') };
    if (opts.size != null) mod.size = Number(opts.size);
    if (opts.color != null) mod.color = String(opts.color);
    if (opts.strokeWidth != null) mod.strokeWidth = Number(opts.strokeWidth);
    if (opts.bg != null) mod.bg = String(opts.bg);
    if (opts.label != null) mod.label = String(opts.label);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Geometrische Vektorform / Pfeil / Linie. */
  shape(kind, opts = {}) {
    const mod = {
      type: 'shape',
      kind: String(kind || 'rect'),
      label: String(opts.label ?? opts.text ?? '')
    };
    if (opts.fill != null) mod.fill = String(opts.fill);
    if (opts.stroke != null) mod.stroke = String(opts.stroke);
    if (opts.strokeWidth != null) mod.strokeWidth = Number(opts.strokeWidth);
    if (opts.strokeStyle != null) mod.strokeStyle = String(opts.strokeStyle);
    if (opts.radius != null) mod.radius = Number(opts.radius);
    if (opts.angle != null) mod.angle = Number(opts.angle);
    if (opts.labelColor != null) mod.labelColor = String(opts.labelColor);
    if (opts.arrowHead != null) mod.arrowHead = String(opts.arrowHead);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Interaktive Tab-Gruppe / Akkordeon-Sektionen. */
  tabs(tabs, opts = {}) {
    const normTabs = (Array.isArray(tabs) ? tabs : []).map((t) => {
      const tab = structuredClone(t || {});
      if (!Array.isArray(tab.modules) && tab.content != null) {
        tab.modules = [{ type: 'paragraph', html: String(tab.content) }];
        delete tab.content;
      }
      return tab;
    });
    const mod = { type: 'tabs', tabs: normTabs };
    if (opts.defaultTab != null) mod.defaultTab = Number(opts.defaultTab);
    else if (opts.activeIndex != null) mod.defaultTab = Number(opts.activeIndex);
    if (opts.style != null) mod.style = String(opts.style);
    else if (opts.variant != null) mod.style = String(opts.variant);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }

  /** Interaktive Live-Abstimmung / Umfrage. */
  poll(question, options, opts = {}) {
    const rawOpts = Array.isArray(options) ? options : [];
    const normOpts = [];
    const normResults = [];
    let hasVotes = false;
    for (const o of rawOpts) {
      if (o && typeof o === 'object') {
        normOpts.push(String(o.label ?? o.text ?? ''));
        if (o.votes != null) {
          hasVotes = true;
          normResults.push(Number(o.votes) || 0);
        } else {
          normResults.push(0);
        }
      } else {
        normOpts.push(String(o ?? ''));
        normResults.push(0);
      }
    }
    const mod = {
      type: 'poll',
      pollId: String(opts.pollId || `poll-${Math.random().toString(36).slice(2, 8)}`),
      question: String(question || ''),
      options: normOpts
    };
    if (Array.isArray(opts.results)) mod.results = structuredClone(opts.results);
    else if (hasVotes) mod.results = normResults;
    if (opts.multi != null) mod.multi = Boolean(opts.multi);
    else if (opts.allowMultiple != null) mod.multi = Boolean(opts.allowMultiple);
    if (opts.showResults != null) mod.showResults = Boolean(opts.showResults);
    this._modules.push(applyModCommonOpts(mod, opts));
    return this;
  }
}

export class SlideBuilder extends ModuleContainerBuilder {
  constructor(slideObj) {
    super(slideObj.modules);
    this._slide = slideObj;
  }

  /** Setzt oder aendert das semantische Layout der Folie. */
  layout(presetId) {
    const resolved = resolveLayoutPresetId(presetId);
    if (resolved) this._slide.layoutPreset = resolved;
    else if (presetId === 'canvas' || presetId === 'flow') this._slide.layout = presetId;
    return this;
  }

  /** Setzt Markdown-Sprechernotizen fuer den Referentenmodus & Handout-PDF. */
  notes(markdown) {
    this._slide.notes = String(markdown ?? '');
    return this;
  }

  /** Ueberschreibt den Folien-Uebergang ('slide'|'fade'|'zoom'|'none'). */
  transition(id) {
    this._slide.transition = id;
    return this;
  }

  /** Aktiviert Zentrierung (Titelfolie) oder KPI Count-Up. */
  centered(val = true) {
    this._slide.centered = Boolean(val);
    return this;
  }

  countUp(val = true) {
    this._slide.countUp = Boolean(val);
    return this;
  }

  /** Setzt einen Folien-spezifischen Sprecher-Override (optional mit Farbe). */
  speaker(name, color) {
    if (name) this._slide.speaker = String(name);
    else delete this._slide.speaker;
    if (color) this._slide.speakerColor = String(color);
    return this;
  }

  /** Setzt einen Folien-Hintergrund (Farbe, Gradient, Bild-URL oder Objekt). */
  background(bg) {
    this._slide.background = typeof bg === 'object' && bg !== null ? structuredClone(bg) : bg;
    return this;
  }

  /** Blendet die Folie in der Praesentation aus oder ein. */
  hidden(flag = true) {
    this._slide.hidden = Boolean(flag);
    return this;
  }

  /** Setzt den Workflow-Status der Folie ('draft'|'review'|'approved'|'final'). */
  status(status) {
    this._slide.status = String(status);
    return this;
  }
}

export class TopicBuilder {
  constructor(topicObj) {
    this._topic = topicObj;
  }

  /**
   * Fuegt eine neue Folie hinzu.
   * Akzeptiert: slide(title, fn) oder slide(title, opts, fn)
   */
  slide(title, optsOrFn, maybeFn) {
    let opts = {};
    let fn = null;
    if (typeof optsOrFn === 'function') {
      fn = optsOrFn;
    } else if (optsOrFn && typeof optsOrFn === 'object') {
      opts = optsOrFn;
      if (typeof maybeFn === 'function') fn = maybeFn;
    }

    const slideObj = {
      title: String(title || `Folie ${this._topic.slides.length + 1}`),
      modules: []
    };
    if (opts.menuTitle) slideObj.menuTitle = opts.menuTitle;
    if (opts.centered) slideObj.centered = true;
    if (opts.hidden) slideObj.hidden = true;
    if (opts.status) slideObj.status = String(opts.status);
    if (opts.background) slideObj.background = opts.background;
    if (opts.countUp) slideObj.countUp = true;
    if (opts.transition) slideObj.transition = opts.transition;
    if (typeof opts.designStyle === 'string' && opts.designStyle) slideObj.designStyle = opts.designStyle;
    if (opts.speaker) slideObj.speaker = String(opts.speaker);
    if (opts.speakerColor) slideObj.speakerColor = String(opts.speakerColor);
    if (typeof opts.notes === 'string') slideObj.notes = opts.notes;
    if (opts.layout) {
      const resolved = resolveLayoutPresetId(opts.layout);
      if (resolved) slideObj.layoutPreset = resolved;
      else slideObj.layout = opts.layout;
    }

    const sb = new SlideBuilder(slideObj);
    if (fn) fn(sb);
    const finalized = slideObj.layoutPreset ? applySemanticLayout(slideObj, slideObj.layoutPreset) : slideObj;
    this._topic.slides.push(finalized);
    return this;
  }

  /** Schnell-Helfer fuer eine saubere Titelfolie / Kapitel-Eroeffnung. */
  heroSlide(title, opts = {}) {
    return this.slide(title, { layout: 'hero', centered: true, notes: opts.notes || '', transition: opts.transition }, (s) => {
      if (opts.kicker) {
        s.paragraph(`<span style="letter-spacing:0.16em;text-transform:uppercase;font-weight:700;opacity:0.8">${opts.kicker}</span>`, { textAlign: 'center' });
      }
      if (opts.subtitle) {
        s.paragraph(opts.subtitle, { textAlign: 'center', fontSize: 20 });
      }
      if (Array.isArray(opts.tags) && opts.tags.length) {
        s.tags(opts.tags, { style: 'pill' });
      }
      if (opts.foot) {
        s.foot(opts.foot, { textAlign: 'center' });
      }
    });
  }

  /** Schnell-Helfer fuer ein automatisches Inhaltsverzeichnis. */
  agendaSlide(title = 'Agenda', opts = {}) {
    return this.slide(title, { layout: 'single', notes: opts.notes || '', transition: opts.transition }, (s) => {
      s.agenda({
        mode: opts.mode || 'auto',
        title: opts.heading || title,
        includeSlides: opts.includeSlides !== false,
        items: opts.items
      });
    });
  }

  /** Fuegt direkt eine der 17 fertigen ShowKit-Folienvorlagen hinzu. */
  templateSlide(templateId, overrides = {}) {
    const built = createSlideFromTemplate(templateId);
    if (overrides.title) built.title = overrides.title;
    if (overrides.notes) built.notes = overrides.notes;
    if (overrides.transition) built.transition = overrides.transition;
    this._topic.slides.push(built);
    return this;
  }

  /** Bindet eine oder mehrere Folien deklarativ per $import ein (z. B. "./shared/slide.json" oder "../deck/deck-spec.json#slide:2"). */
  importSlide(ref, overrides = {}) {
    const entry = { $import: String(ref || '') };
    if (overrides && typeof overrides === 'object') {
      Object.assign(entry, structuredClone(overrides));
    }
    this._topic.slides.push(entry);
    return this;
  }
}

export class DeckBuilder {
  constructor(opts = {}) {
    this._spec = {
      brand: typeof opts.brand === 'string'
        ? opts.brand
        : (opts.title
          ? `<b>${String(opts.title).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')}</b>`
          : '<b>ShowKit</b>'),
      menuTitle: typeof opts.menuTitle === 'string' ? opts.menuTitle : 'Inhalt',
      theme: structuredClone((DECK_THEMES.find((t) => t.id === 'midnight') || DECK_THEMES[0]).theme),
      master: {
        showSlideNumbers: true,
        slideNumberPos: 'bottom-right',
        hideOnTitleSlides: true,
        topicTagMode: 'subtle'
      },
      topics: []
    };
    if (opts.transition) this._spec.transition = opts.transition;
    if (opts.detailHint !== undefined) this._spec.detailHint = Boolean(opts.detailHint);
    if (opts.theme) this.theme(opts.theme);
    if (opts.master) this.master(opts.master);
  }

  /** Setzt Marken-Text in der Topbar. */
  brand(html) {
    this._spec.brand = String(html ?? '');
    return this;
  }

  /** Waehlt ein eingebautes Theme ('midnight', 'sayt', 'paper', ...) oder eigenes Theme-Objekt + Muster/Font-Overrides. */
  theme(presetIdOrObj, overrides = null) {
    if (typeof presetIdOrObj === 'string') {
      const found = DECK_THEMES.find((t) => t.id.toLowerCase() === presetIdOrObj.trim().toLowerCase());
      if (found) {
        this._spec.theme = { ...structuredClone(found.theme), ...(overrides || {}) };
      } else {
        this._spec.theme = { preset: presetIdOrObj, ...(overrides || {}) };
      }
    } else if (presetIdOrObj && typeof presetIdOrObj === 'object') {
      this._spec.theme = { ...this._spec.theme, ...structuredClone(presetIdOrObj), ...(overrides || {}) };
    }
    return this;
  }

  /** Setzt den Standard-Folienuebergang ('slide'|'fade'|'zoom'|'none'). */
  transition(id) {
    this._spec.transition = id;
    return this;
  }

  /** Konfiguriert Master-Layout (Foliennummern, Logo, Footer, Kapitel-Anzeige). */
  master(cfg = {}) {
    this._spec.master = { ...(this._spec.master || {}), ...structuredClone(cfg) };
    return this;
  }

  /**
   * Fuegt ein Kapitel / Thema hinzu.
   * Akzeptiert: topic(name, fn) oder topic(name, { speaker, speakerColor, durationMin }, fn)
   */
  topic(name, optsOrFn, maybeFn) {
    let opts = {};
    let fn = null;
    if (typeof optsOrFn === 'function') {
      fn = optsOrFn;
    } else if (optsOrFn && typeof optsOrFn === 'object') {
      opts = optsOrFn;
      if (typeof maybeFn === 'function') fn = maybeFn;
    }
    const topicObj = { name: String(name || `Thema ${this._spec.topics.length + 1}`), slides: [] };
    if (opts.speaker) topicObj.speaker = String(opts.speaker);
    if (opts.speakerColor) topicObj.speakerColor = String(opts.speakerColor);
    if (opts.durationMin != null && Number(opts.durationMin) > 0) topicObj.durationMin = Number(opts.durationMin);
    const tb = new TopicBuilder(topicObj);
    if (fn) fn(tb);
    this._spec.topics.push(topicObj);
    return this;
  }

  /** Bindet ein komplettes Kapitel oder Deck deklarativ per $import ein (z. B. "./shared/intro.json" oder "../deck/deck-spec.json#topic:0"). */
  importTopic(ref, overrides = {}) {
    const entry = { $import: String(ref || '') };
    if (overrides && typeof overrides === 'object') {
      Object.assign(entry, structuredClone(overrides));
    }
    this._spec.topics.push(entry);
    return this;
  }

  /**
   * Finalisiert das Deck: loest ggf. $import/$data/$src auf, wendet Auto-Repair (optional),
   * Layout-Pruefung, Schema-Validierung und Pre-Flight Deck-Check an.
   * @param {{ mode?: 'repair'|'strict', applyAutoFixes?: boolean, baseDir?: string, resolveImports?: boolean }} [opts]
   */
  build(opts = {}) {
    let source = this._spec;
    let resolvedImports = [];
    if (opts.resolveImports !== false && hasSpecImports(source)) {
      const imp = resolveSpecImports(source, {
        baseDir: opts.baseDir || process.cwd(),
        allowRoots: opts.allowRoots,
        allowRoot: opts.allowRoot
      });
      source = imp.spec;
      resolvedImports = imp.resolvedImports;
    }
    const res = normalizeSpec(source, {
      mode: opts.mode || 'repair',
      applyAutoFixes: opts.applyAutoFixes !== false
    });
    return resolvedImports.length ? { ...res, resolvedImports } : res;
  }

  /** Gibt das finalisierte JSON als String zurueck. */
  toJSON(pretty = true) {
    const res = this.build();
    return JSON.stringify(res.spec, null, pretty ? 2 : 0);
  }

  /** Validiert und speichert die Spec als deck-spec.json auf Disk. */
  save(filePath, opts = {}) {
    const resolved = path.resolve(filePath);
    const buildOpts = { ...opts, baseDir: opts.baseDir || path.dirname(resolved) };
    const res = this.build(buildOpts);
    if (!res.ok) {
      const first = res.errors[0];
      throw new Error(`ShowKit SDK save() fehlgeschlagen (${res.errors.length} Fehler): ${first.path}: ${first.message}` + (first.suggestion ? ` (${first.suggestion})` : ''));
    }
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    const specToWrite = opts.preserveImports ? this._spec : res.spec;
    fs.writeFileSync(resolved, JSON.stringify(specToWrite, null, 2) + '\n', 'utf8');
    return { ...res, filePath: resolved };
  }

  /** Exportiert das Deck direkt als eigenstaendige Offline-HTML-Datei. */
  exportHtml(outFile, opts = {}) {
    const res = this.build(opts);
    if (!res.ok) {
      throw new Error(`ShowKit SDK exportHtml() abgebrochen: ${res.errors[0]?.message || 'ungueltige Spec'}`);
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-sdk-html-'));
    try {
      const inlinedSpec = inlineSpecAssets(res.spec, opts.baseDir || process.cwd(), opts);
      const tmpSpec = path.join(tmpDir, 'deck-spec.json');
      fs.writeFileSync(tmpSpec, JSON.stringify(inlinedSpec, null, 2), 'utf8');
      const exp = exportSpecHtml(tmpSpec, { outFile, title: opts.title });
      return { ...exp, score: res.score, repairs: res.repairs };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  }

  /** Exportiert das Deck als 16:9-PDF oder A4-Handout ('slides'|'handout-notes'|'handout-grid4'). */
  async exportPdf(outFile, opts = {}) {
    const res = this.build(opts);
    if (!res.ok) {
      throw new Error(`ShowKit SDK exportPdf() abgebrochen: ${res.errors[0]?.message || 'ungueltige Spec'}`);
    }
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-sdk-pdf-'));
    try {
      const inlinedSpec = inlineSpecAssets(res.spec, opts.baseDir || process.cwd(), opts);
      const tmpSpec = path.join(tmpDir, 'deck-spec.json');
      fs.writeFileSync(tmpSpec, JSON.stringify(inlinedSpec, null, 2), 'utf8');
      const exp = await exportSpecPdf(tmpSpec, {
        outFile,
        title: opts.title,
        layout: opts.layout || opts.handout,
        stepSlides: Boolean(opts.stepSlides)
      });
      return { ...exp, score: res.score, repairs: res.repairs };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  }

  /** Rendert PNG-Vorschauen via Playwright zur visuellen Pruefung durch multimodale LLMs. */
  async previewPngs(outDir, opts = {}) {
    const res = this.build(opts);
    if (!res.ok) {
      throw new Error(`ShowKit SDK previewPngs() abgebrochen: ${res.errors[0]?.message || 'ungueltige Spec'}`);
    }
    return renderSlidePreviews(res.spec, { ...opts, outDir });
  }
}

/**
 * Erzeugt einen neuen Fluent DeckBuilder fuer ShowKit v2.1.
 * @param {{ title?: string, brand?: string, menuTitle?: string, theme?: string|Object, transition?: string, master?: Object }} [opts]
 * @returns {DeckBuilder}
 */
export function createDeck(opts = {}) {
  return new DeckBuilder(opts);
}

/** Alias fuer createDeck (kurz & intuitiv fuer LLM-Code). */
export const deck = createDeck;
