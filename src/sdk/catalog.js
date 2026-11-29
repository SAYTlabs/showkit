/**
 * @file src/sdk/catalog.js: Single-Source-of-Truth Katalog, JSON-Schema-Generator
 * (Draft 2020-12) und System-Prompt-Generator fuer LLMs & Coding-Agenten.
 */

import { moduleKinds, moduleCategory, getModule } from '../modules.js';
import { chartKinds, CHART_LINE_STYLES } from '../charts.js';
import {
  THEME_PATTERNS,
  THEME_FONT_PRESETS,
  THEME_DESIGN_STYLES,
  THEME_HEADER_STYLES,
  MODULE_VARIANTS,
  SLIDE_TRANSITIONS,
  STEP_ANIMATIONS,
  THEME_DEFAULTS
} from '../style.js';
import {
  MODULE_NAMES,
  CHART_KIND_NAMES,
  CHART_KIND_META,
  DECK_THEMES,
  SLIDE_TEMPLATES,
  DECK_TEMPLATES,
  getDefaultConfig,
  getDefaultChartConfig
} from '../wysiwyg/defaults.js';
import { LAYOUT_PRESETS } from './layouts.js';

const MODULE_DESCRIPTIONS = {
  heading: 'Zwischenueberschrift (level 1-4) mit Text oder Inline-HTML.',
  paragraph: 'Fliesstext-Absatz mit Inline-HTML (<b>, <i>, <mark>, <span style="color:...">). Feld: "html".',
  list: 'Aufzaehlung oder nummerierte Liste. Felder: "items" (string[]), optional "ordered" (boolean).',
  foot: 'Dezente Fussnote / Quellenangabe am unteren Folienrand. Feld: "html".',
  code: 'Syntax-hervorgehobener Code-Block mit optionalem Titel und Zeilen-Highlight. Felder: "code", "lang", "title", "highlightLines".',
  quote: 'Grosses Zitat / Testimonial mit Autor und Rolle. Felder: "text", "author", "role", "style" (accent|centered|card).',
  callout: 'Hervorgehobene Hinweis-Box (Kernaussage, Tipp, Warnung). Felder: "variant" (info|success|warning|tip), "title", "text".',
  agenda: 'Automatisches, semi-automatisches oder manuelles Inhaltsverzeichnis. Felder: "mode" (auto|semi|manual), "title", "includeSlides", "items".',
  kpiCards: 'Kennzahlen-Karten in einer dynamischen Reihe. Felder: "items" ([{label, value, unit?, delta?, color?, valueText?}]), optional "columns".',
  table: 'Strukturierte Vergleichs- oder Datentabelle mit optionalem Zeilen-/Spalten-Highlight und Auto-Delta-Badges. Felder: "headers" (string[]), "rows" (string[][]), optional "highlightRow", "highlightCol", "autoBadges", "compact".',
  balanceSheet: 'Aktiva/Passiva Bilanz-Waage oder klassisches T-Konto mit 5 Analyse-Highlights, Bilanzsummen-Pruefung und Kennzahlen-Streifen (EK-Quote). Felder: "mode" (bars|taccount), "unit", "aktiva", "passiva", optional "ratios".',
  pillars: 'Strategische Massnahmen- / Saeulen-Karten (2-4 Spalten) mit Nummer, Impact-Badge, Begruendung, Argumenten und Wirkung. Felder: "columns" (2-4), "items" ([{num?, title, badge?, tone?, summary?, bullets?, metric?}]).',
  diagram: 'Prozess- & Ablaufdiagramm (LR/TD) als Theme-SVG. Felder: "direction" ("LR"|"TD"), "nodes" ([{id, label, sub?, shape?, tone?}]), "edges" ([{from, to, label?, dashed?}]) oder "dsl".',
  formula: 'Typografische Formel- & Kennzahlen-Karte mit Bruch oder Ausdruck. Felder: "lhs?", "numerator", "denominator" oder "expr", "suffix?", "result?", "legend?" ([{symbol, meaning}]).',
  matrix: '2x2-Analyse-Matrix (SWOT, BCG, Eisenhower, Risiko). Felder: "preset?", "xAxis?", "quadrants" ([{title, badge?, tone?, items}]).',
  chart: 'Inline-SVG-Diagramm (17 Typen inkl. modularem combo-Baukasten & 6 Linienstilen). Felder: "kind", "cfg", optional "legend".',
  paramControls: 'Interaktive Parameter-Slider auf der Folie fuer Live-Simulationen (verbunden mit xyPlot/Charts). Felder: "title", "params".',
  timeline: 'Roadmap / Zeitstrahl horizontal oder vertikal. Felder: "title", "direction" (horizontal|vertical), "steps" ([{date, title, desc, color?}]).',
  funnel: 'Conversion- oder Sales-Trichter mit optionalen Konversionsraten. Felder: "title", "showRates", "steps" ([{label, value, sub?, color?}]).',
  panel: 'Gerahmte Inhalts-Box mit Ueberschrift und verschachtelten Kind-Modulen. Felder: "title", "modules" (Module[]).',
  grid2: 'Zweispaltiger Container mit jeweils eigenem Titel und Kind-Modulen. Feld: "columns" ([{title, modules}, {title, modules}]).',
  compare: 'Vorher/Nachher- oder Pro/Contra-Gegenueberstellung in zwei Spalten. Felder: "leftTitle", "leftItems", "rightTitle", "rightItems", "leftTone", "rightTone".',
  pricing: 'Preis- oder Paket-Vergleichstabelle (2-4 Stufen) mit Featured-Hervorhebung. Feld: "tiers" ([{name, price, period?, badge?, featured?, features[], cta?}]).',
  tags: 'Kompakte Schlagwort-, Tech-Stack- oder Feature-Badges. Felder: "title", "style" (pill|card|outline), "items" ([{label, tone?}|string]).',
  image: 'Bild mit optionaler Bildunterschrift und Badge. Felder: "src", "alt", "caption", "badge", "fit" (contain|cover).',
  video: 'Natives Video-Modul fuer lokale MP4/WebM/MOV (assets/ oder shared-assets/) sowie YouTube-, Vimeo- und Loom-URLs inkl. Poster-Karte fuer PDF/PPTX. Felder: "src", "poster", "caption", "autoplay", "loop", "muted", "controls", "startTime", "endTime", "fit".',
  qr: 'Vektor-QR-Code (offline generiert) fuer Links, Demos oder Feedback-Formulare. Felder: "url", "label", "color", "bg".',
  stackRow: 'Horizontale Anteils-Balkenzeile mit Segmenten. Felder: "name", "parts" ([{nm, v, color?}]), optional "total".',
  staircase: 'Stufen-Aufbau / Treppen-Visualisierung. Felder: "title", "steps" ([{lbl, v}]), "color", "total".',
  stackCol: 'Vertikale gestapelte Anteils-Saeule. Felder: "segs" ([{nm, v, color?}]), "total", "height".',
  stackLegend: 'Legende fuer stackRow/stackCol-Visualisierungen. Feld: "segs" ([{nm, color}]).',
  icon: 'Vektor-Icon aus der eingebauten Icon-Bibliothek. Felder: "name", "size", "color", "strokeWidth", "bg", "label".',
  shape: 'Geometrische Vektorform / Pfeil / Linie. Felder: "kind" (rect|circle|arrow|line|diamond|triangle|badge|pill|star|hexagon), "fill", "stroke", "strokeWidth", "strokeStyle", "radius", "angle", "label", "labelColor", "arrowHead".',
  tabs: 'Interaktive Tab-Gruppe / Akkordeon-Sektionen. Felder: "tabs" ([{label, modules}]), "defaultTab", "style" (tabs|pills|accordion).',
  poll: 'Interaktive Live-Abstimmung / Umfrage. Felder: "pollId", "question", "options" ([string]), "results" ([number]), "multi", "showResults".'
};

const MODULE_REQUIRED_FIELDS = {
  heading: ['text'],
  paragraph: ['html'],
  list: ['items'],
  foot: ['html'],
  code: ['code'],
  quote: ['text'],
  callout: ['title', 'text'],
  agenda: ['mode'],
  kpiCards: ['items'],
  table: ['headers', 'rows'],
  balanceSheet: ['aktiva', 'passiva'],
  pillars: ['items'],
  diagram: [],
  formula: [],
  matrix: ['quadrants'],
  chart: ['kind', 'cfg'],
  paramControls: ['params'],
  timeline: ['steps'],
  funnel: ['steps'],
  panel: ['title', 'modules'],
  grid2: ['columns'],
  compare: ['leftItems', 'rightItems'],
  pricing: ['tiers'],
  tags: ['items'],
  image: ['src', 'alt'],
  video: ['src'],
  qr: ['url'],
  stackRow: ['name', 'parts'],
  staircase: ['steps'],
  stackCol: ['segs'],
  stackLegend: ['segs'],
  icon: ['name'],
  shape: ['kind'],
  tabs: ['tabs'],
  poll: ['question', 'options']
};

/**
 * Liefert den vollstaendigen, maschinenlesbaren ShowKit-Katalog direkt aus den Live-Registries.
 */
export function getCatalog() {
  const modules = moduleKinds().map((kind) => {
    const def = getModule(kind);
    let example = {};
    try {
      example = { type: kind, ...getDefaultConfig(kind) };
    } catch (_) {
      example = { type: kind };
    }
    return {
      type: kind,
      name: MODULE_NAMES[kind] || kind,
      category: moduleCategory(kind) || def?.category || 'Layout',
      description: MODULE_DESCRIPTIONS[kind] || '',
      requiredFields: MODULE_REQUIRED_FIELDS[kind] || [],
      variants: MODULE_VARIANTS[kind] || [],
      example
    };
  });

  const charts = chartKinds().map((kind) => {
    const meta = CHART_KIND_META[kind] || {};
    let exampleCfg = {};
    try {
      exampleCfg = getDefaultChartConfig(kind);
    } catch (_) {
      exampleCfg = {};
    }
    return {
      kind,
      name: CHART_KIND_NAMES[kind] || kind,
      category: meta.category || 'compare',
      description: meta.summary || meta.description || '',
      supportsLineStyle: ['line', 'lineMulti', 'comboBarLine', 'combo', 'area', 'xyPlot', 'radar'].includes(kind),
      example: { type: 'chart', kind, cfg: exampleCfg }
    };
  });

  return {
    version: '3.0.0',
    stage: { width: 960, height: 540, safeArea: { x: 40, y: 76, w: 880, h: 438 } },
    modules,
    charts,
    lineStyles: CHART_LINE_STYLES.map((s) => ({ id: s.id, name: s.name, preview: s.short, dasharray: s.dash })),
    themes: DECK_THEMES.map((t) => ({ id: t.id, name: t.name, description: t.description, colors: t.theme })),
    patterns: THEME_PATTERNS.map((p) => ({ id: p.id, name: p.name, description: p.description })),
    fontPresets: THEME_FONT_PRESETS.map((f) => ({ id: f.id, name: f.name, description: f.description })),
    designStyles: THEME_DESIGN_STYLES,
    headerStyles: THEME_HEADER_STYLES,
    transitions: SLIDE_TRANSITIONS.map((t) => ({ id: t.id, name: t.name })),
    stepAnimations: STEP_ANIMATIONS.map((a) => ({ id: a.id, name: a.name })),
    layouts: LAYOUT_PRESETS.map((l) => ({ id: l.id, name: l.name, description: l.description })),
    slideTemplates: SLIDE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, category: t.category || 'structure', description: t.description })),
    deckTemplates: DECK_TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description }))
  };
}

/**
 * Generiert ein JSON Schema (Draft 2020-12) fuer ShowKit Deck-Specs,
 * direkt einsetzbar fuer OpenAI/Gemini/Anthropic Structured Outputs.
 * @param {{ strict?: boolean }} [opts]
 * @returns {Object}
 */
export function getJsonSchema(opts = {}) {
  const strict = Boolean(opts.strict);
  const allModuleTypes = moduleKinds();
  const allChartKinds = chartKinds();
  const allLineStyles = CHART_LINE_STYLES.map((s) => s.id);
  const allPatterns = THEME_PATTERNS.map((p) => p.id);
  const allFontPresets = THEME_FONT_PRESETS.map((f) => f.id);
  const allTransitions = SLIDE_TRANSITIONS.map((t) => t.id);
  const allStepAnims = STEP_ANIMATIONS.map((a) => a.id);
  const allLayouts = [...new Set(['flow', 'canvas', ...LAYOUT_PRESETS.map((l) => l.id)])];
  const themeColorProps = {};
  Object.keys(THEME_DEFAULTS).forEach((k) => {
    themeColorProps[k] = { type: 'string', description: `Hex-Farbe fuer Theme-Token "${k}" (Default: ${THEME_DEFAULTS[k]})` };
  });

  const editorBoxSchema = {
    type: 'object',
    description: 'Optionale Position/Groesse auf der 960x540-Buehne (wird bei semantischen Layouts automatisch berechnet).',
    properties: {
      x: { type: 'number', minimum: 0, maximum: 940 },
      y: { type: 'number', minimum: 0, maximum: 520 },
      w: { type: 'number', minimum: 40, maximum: 960 },
      h: { type: 'number', minimum: 28, maximum: 540 },
      locked: { type: 'boolean' },
      groupId: { type: 'string' }
    },
    additionalProperties: !strict
  };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://showkit.dev/schemas/deck-spec.schema.json',
    title: 'ShowKit Deck Spec v3.0',
    description: 'Deklarative Praesentations-Spezifikation fuer ShowKit (35 Module, 17 Diagramme, 6 Linienstile, 12 Themes, 9 semantische Layouts, Team-Sprecher-System).',
    type: 'object',
    required: ['topics'],
    properties: {
      brand: { type: 'string', description: 'Marken-HTML in der Topbar (z. B. "<b>ACME</b> · Q4").' },
      menuTitle: { type: 'string', description: 'Ueberschrift des Inhalts-Menues (Default: "Inhalt").' },
      transition: { type: 'string', enum: allTransitions, description: 'Deck-weiter Folienuebergang.' },
      detailHint: { type: 'boolean', description: 'Optionales Detail-Pill auf Themen-Startfolien (Default: false).' },
      fitDelay: { type: 'number', minimum: 0, description: 'Optionale Verzoegerung fuer Auto-Fit in ms.' },
      team: { type: 'object', description: 'Optionales Team-Sprecher-System (speakers, defaultSpeaker).' },
      theme: {
        description: 'Theme-Objekt mit Hex-Farben, Strukturmuster & Schrift-Paar (oder Preset-ID im Auto-Repair-Modus).',
        oneOf: [
          { type: 'string', enum: DECK_THEMES.map((t) => t.id) },
          {
            type: 'object',
            properties: {
              ...themeColorProps,
              pattern: { type: 'string', enum: allPatterns },
              patternOpacity: { type: 'number', minimum: 0.02, maximum: 0.45 },
              patternScale: { type: 'number', minimum: 12, maximum: 64 },
              fontPreset: { type: 'string', enum: allFontPresets },
              fontHeading: { type: 'string' },
              fontBody: { type: 'string' },
              designStyle: { type: 'string', enum: THEME_DESIGN_STYLES.map((d) => d.id) },
              headerStyle: { type: 'string', enum: THEME_HEADER_STYLES.map((h) => h.id) }
            },
            additionalProperties: !strict
          }
        ]
      },
      master: {
        type: 'object',
        description: 'Master-Layout (Logo, Fusszeile, Foliennummern, Kapitel-Anzeige).',
        properties: {
          logo: { type: 'string' },
          logoSrc: { type: 'string' },
          logoPos: { type: 'string', enum: ['top-left', 'top-right', 'bottom-left', 'bottom-right'] },
          footer: { type: 'string' },
          footerText: { type: 'string' },
          showSlideNumbers: { type: 'boolean' },
          slideNumberPos: { type: 'string', enum: ['top-left', 'top-right', 'bottom-left', 'bottom-right'] },
          slideNumberOffsetX: { type: 'number' },
          slideNumberOffsetY: { type: 'number' },
          hideOnTitleSlides: { type: 'boolean' },
          topicTagMode: { type: 'string', enum: ['subtle', 'titleOnly', 'hidden'] },
          showSpeakerBadge: { type: 'boolean' },
          speakerBadgePos: { type: 'string', enum: ['top-right', 'top-left', 'bottom-left', 'bottom-right', 'header'] },
          speakerBadgeStyle: { type: 'string', enum: ['auto', 'pill', 'text', 'avatar', 'footer'] },
          targetDurationMin: { type: 'number', minimum: 0 }
        },
        additionalProperties: !strict
      },
      topics: {
        type: 'array',
        minItems: 1,
        description: 'Kapitel / Themen der Praesentation (mindestens 1).',
        items: {
          type: 'object',
          required: ['name', 'slides'],
          properties: {
            name: { type: 'string', minLength: 1 },
            speaker: { type: 'string', description: 'Optionaler Sprecher-Name fuer alle Folien dieses Kapitels.' },
            speakerColor: { type: 'string', description: 'Optionale Akzentfarbe fuer das Sprecher-Badge.' },
            durationMin: { type: 'number', minimum: 0, description: 'Optionale Zielzeit in Minuten fuer diesen Abschnitt.' },
            slides: {
              type: 'array',
              minItems: 1,
              items: {
                type: 'object',
                required: ['title', 'modules'],
                properties: {
                  title: { type: 'string', minLength: 1 },
                  menuTitle: { type: 'string' },
                  centered: { type: 'boolean' },
                  countUp: { type: 'boolean' },
                  speaker: { type: 'string', description: 'Optionaler Folien-spezifischer Sprecher-Override.' },
                  speakerColor: { type: 'string' },
                  footerText: { type: 'string', description: 'Optionaler Folien-spezifischer Footer-Override.' },
                  hideFooter: { type: 'boolean' },
                  transition: { type: 'string', enum: allTransitions },
                  layout: { type: 'string', enum: allLayouts },
                  layoutPreset: { type: 'string', enum: LAYOUT_PRESETS.map((l) => l.id) },
                  notes: { type: 'string', description: 'Sprechernotizen im Markdown-Format.' },
                  background: { description: 'Folien-Hintergrund (Farbe, Gradient, Bild-URL oder Objekt).' },
                  hidden: { type: 'boolean', description: 'Blendet die Folie in der Praesentation aus.' },
                  status: { type: 'string', enum: ['draft', 'review', 'approved', 'final'], description: 'Workflow-Status der Folie.' },
                  designStyle: { type: 'string', enum: THEME_DESIGN_STYLES.map((d) => d.id) },
                  rehearsedSec: { type: 'number', minimum: 0 },
                  comments: { type: 'array', description: 'Review-Kommentare zur Folie.' },
                  modules: {
                    type: 'array',
                    items: { $ref: '#/$defs/module' }
                  }
                },
                additionalProperties: !strict
              }
            }
          },
          additionalProperties: !strict
        }
      }
    },
    additionalProperties: !strict,
    $defs: {
      editorBox: editorBoxSchema,
      lineStyle: { type: 'string', enum: allLineStyles },
      chartKind: { type: 'string', enum: allChartKinds },
      module: {
        type: 'object',
        required: ['type'],
        properties: {
          type: { type: 'string', enum: allModuleTypes },
          step: { type: 'integer', minimum: 0, description: 'Klick-Schritt (0 = sofort, 1..N = nacheinander einblenden).' },
          stepDimPast: { type: 'boolean' },
          anim: { type: 'string', enum: allStepAnims },
          textAlign: { type: 'string', enum: ['left', 'center', 'right', 'justify'] },
          fontSize: { type: 'number', minimum: 14, maximum: 96 },
          color: { type: 'string' },
          morphId: { type: 'string', description: 'Eindeutige ID fuer Morph-Uebergaenge zwischen Folien.' },
          label: { type: 'string', description: 'Optionales Element-Label im Editor.' },
          hidden: { type: 'boolean', description: 'Blendet das Modul in der Praesentation aus.' },
          _editor: { $ref: '#/$defs/editorBox' },
          // Haeufigste Modulfelder dokumentiert fuer Structured Output & IntelliSense
          text: { type: 'string' },
          html: { type: 'string' },
          title: { type: 'string' },
          level: { type: 'integer', minimum: 1, maximum: 4 },
          ordered: { type: 'boolean' },
          items: { type: 'array' },
          headers: { type: 'array', items: { type: 'string' } },
          rows: { type: 'array' },
          highlightRow: { type: 'integer', minimum: 0 },
          highlightCol: { type: 'integer', minimum: 0 },
          autoBadges: { type: 'boolean' },
          compact: { type: 'boolean' },
          unit: { type: 'string' },
          aktivaTitle: { type: 'string' },
          passivaTitle: { type: 'string' },
          aktiva: { type: 'array' },
          passiva: { type: 'array' },
          ratios: { type: 'array' },
          kind: { $ref: '#/$defs/chartKind' },
          cfg: { type: 'object' },
          legend: { type: 'array' },
          modules: { type: 'array', items: { $ref: '#/$defs/module' } },
          columns: {
            oneOf: [
              { type: 'integer', minimum: 1, maximum: 6 },
              {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    modules: { type: 'array', items: { $ref: '#/$defs/module' } }
                  }
                }
              }
            ]
          },
          variant: { type: 'string', enum: ['info', 'success', 'warning', 'tip'] },
          customStyle: {
            type: 'object',
            description: 'Individuelle Modul-Gestaltung (bg, bgOpacity, borderStyle, borderWidth, borderColor, accentEdge, accentWidth, accentColor, radius, padding, shadow, textColor, fontFamily, fontScale, blur, opacity, rotate, target)'
          },
          author: { type: 'string' },
          role: { type: 'string' },
          style: { type: 'string' },
          mode: { type: 'string', enum: ['auto', 'semi', 'manual', 'bars', 'taccount'] },
          includeSlides: { type: 'boolean' },
          leftTitle: { type: 'string' },
          leftItems: { type: 'array', items: { type: 'string' } },
          rightTitle: { type: 'string' },
          rightItems: { type: 'array', items: { type: 'string' } },
          tiers: { type: 'array' },
          steps: { type: 'array' },
          showRates: { type: 'boolean' },
          direction: { type: 'string', enum: ['horizontal', 'vertical'] },
          code: { type: 'string' },
          lang: { type: 'string' },
          src: { type: 'string' },
          alt: { type: 'string' },
          poster: { type: 'string' },
          autoplay: { type: 'boolean' },
          loop: { type: 'boolean' },
          muted: { type: 'boolean' },
          controls: { type: 'boolean' },
          startTime: { type: 'number', minimum: 0 },
          endTime: { type: 'number', minimum: 0 },
          fit: { type: 'string', enum: ['contain', 'cover'] },
          rounded: { type: 'boolean' },
          caption: { type: 'string' },
          url: { type: 'string' },
          params: { type: 'array' },
          strokeStyle: { type: 'string', enum: ['solid', 'dashed', 'dotted'] },
          angle: { type: 'number' },
          labelColor: { type: 'string' },
          defaultTab: { type: 'integer', minimum: 0 },
          style: { type: 'string' },
          pollId: { type: 'string' },
          multi: { type: 'boolean' },
          results: { type: 'array' }
        },
        additionalProperties: true
      }
    }
  };
}

/**
 * Erzeugt einen kompakten oder ausfuehrlichen System-Prompt, den Entwickler direkt in
 * eigene LLM-Anwendungen oder Coding-Agenten einspeisen koennen.
 * @param {{ format?: 'sdk'|'json', compact?: boolean, language?: 'de'|'en' }} [opts]
 * @returns {string}
 */
export function getSystemPrompt(opts = {}) {
  const format = opts.format === 'json' ? 'json' : 'sdk';
  const compact = Boolean(opts.compact);
  const lang = opts.language === 'en' ? 'en' : 'de';
  const cat = getCatalog();

  const modList = cat.modules.map((m) => `${m.type} (${m.requiredFields.join(', ')})`).join(' | ');
  const chartList = cat.charts.map((c) => c.kind).join(', ');
  const lineStyleList = cat.lineStyles.map((s) => s.id).join(', ');
  const themeList = cat.themes.map((t) => t.id).join(', ');
  const patternList = cat.patterns.map((p) => p.id).join(', ');
  const fontList = cat.fontPresets.map((f) => f.id).join(', ');
  const layoutList = cat.layouts.map((l) => l.id).join(', ');

  if (lang === 'en') {
    const header = [
      'You are creating a presentation with the ShowKit v3.0 SDK.',
      format === 'sdk'
        ? 'Use the fluent JavaScript SDK (`import { createDeck } from "showkit/sdk"`) and call `.build()` to auto-layout, validate, and lint every slide.'
        : 'Output a valid ShowKit Deck-Spec JSON object with `topics: [{ name, slides: [{ title, layout, modules, notes }] }]`.',
      '',
      'CORE RULES (zero layout bugs):',
      `- Prefer semantic slide layouts instead of pixel coordinates: ${layoutList}.`,
      '- Keep slides concise: 1-3 focused modules per slide, max 6 bullets per list, fontSize >= 14.',
      '- `paragraph` and `foot` use field `html` (supports <b>, <i>, <mark>). `funnel` uses `steps` (not stages). `callout` variants: info, success, warning, tip.',
      `- Available themes: ${themeList}. Patterns: ${patternList}. Font presets: ${fontList}.`,
      `- Transitions: ${cat.transitions.map((t) => t.id).join(', ')}. Step animations: ${cat.stepAnimations.map((a) => a.id).join(', ')}.`,
      `- Charts (17 kinds): ${chartList}. Line styles: ${lineStyleList}.`,
      `- Modules (35): ${modList}.`
    ];
    if (!compact) {
      header.push(
        '',
        'COMBO CHARTS (free layering):',
        'Use `kind: "combo"` with `cfg: { title, labels: [...], unitLeft?, unitRight?, series: [{ name, type: "bar"|"stackedBar"|"shareBar"|"line"|"area"|"step"|"scatter", axis: "left"|"right", values: [...], lineStyle?: "solid"|"dashed"|"shortDash"|"dotted"|"dashDot"|"longDash", smooth?: boolean, w?: number }] }`.',
        '',
        'QUALITY LOOP:',
        'Always verify with `result.ok` and `result.score >= 90`. If `previewPngs` / `showkit_preview_slides` is available, inspect rendered PNGs before finalizing.'
      );
    }
    return header.join('\n');
  }

  const lines = [
    'Du erstellst eine Praesentation mit dem ShowKit v3.0 LLM-SDK.',
    format === 'sdk'
      ? 'Nutze die Fluent-Builder-API (`import { createDeck } from "showkit/sdk"`) und schliesse mit `.build()` ab (automatisches Layout, Auto-Repair, Schema-Check & Pre-Flight-Linter).'
      : 'Gib ein gueltiges ShowKit Deck-Spec JSON-Objekt mit `topics: [{ name, slides: [{ title, layout, modules, notes }] }]` aus.',
    '',
    'GOLDENE REGELN (fuer 0 Layout-Fehler):',
    `- Nutze semantische Folien-Layouts statt Pixel-Koordinaten zu raten: ${layoutList}.`,
    '- Halte Folien ruhig: 1-3 starke Module pro Folie, max. 6 Punkte pro Liste, Schriftgroesse >= 14 px.',
    '- Wichtige Feldnamen: `paragraph` und `foot` nutzen `html` (<b>, <i>, <mark>); `funnel` nutzt `steps`; `callout.variant` ist info|success|warning|tip; `agenda` unterstuetzt mode="auto"|"semi"|"manual".',
    `- Themes (12): ${themeList}. Muster (7): ${patternList}. Schrift-Paare (6): ${fontList}.`,
    `- Uebergaenge: ${cat.transitions.map((t) => t.id).join(', ')}. Step-Effekte: ${cat.stepAnimations.map((a) => a.id).join(', ')}.`,
    `- Diagramme (17): ${chartList}. Linienstile (6): ${lineStyleList}.`,
    `- Module (35): ${modList}.`
  ];
  if (!compact) {
    lines.push(
      '',
      'MODULARE KOMBI-DIAGRAMME (`kind: "combo"`):',
      'Kombiniere beliebig viele Balken-, Stapel-, Linien-, Flaechen-, Stufen- und Punkt-Layer auf linker/rechter Y-Achse mit individuellem `lineStyle` (z. B. `dotted` fuer Zielwerte, `dashDot` fuer Prognose) und `w` (Linienstaerke).',
      '',
      'QUALITAETSSCHLEIFE:',
      'Pruefe immer `result.ok === true` und `result.score >= 90`. Falls `previewPngs` / MCP-Tool `showkit_preview_slides` verfuegbar ist, pruefe die gerenderten Folien zusaetzlich visuell.'
    );
  }
  return lines.join('\n');
}
