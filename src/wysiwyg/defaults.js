/**
 * @file defaults.js: Pure module metadata, sizes, icons, German names,
 * and schema-compliant default configurations for all 13 ShowKit modules
 * and all 11 chart types. Zero DOM dependencies (runs in Node and Browser).
 */

import { deepClone } from './history.js';
import { resolveCardsColumns } from '../components.js';
import { THEME_PATTERNS, THEME_FONT_PRESETS, THEME_DEFAULTS, THEME_DESIGN_STYLES, THEME_HEADER_STYLES, MODULE_VARIANTS } from '../style.js';
import { CHART_LINE_STYLES, resolveLineStyle } from '../charts.js';

export { THEME_PATTERNS, THEME_FONT_PRESETS, THEME_DESIGN_STYLES, THEME_HEADER_STYLES, MODULE_VARIANTS, CHART_LINE_STYLES, resolveLineStyle };

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;

export const MODULE_KINDS = [
  'heading',
  'paragraph',
  'list',
  'foot',
  'code',
  'quote',
  'callout',
  'agenda',
  'kpiCards',
  'chart',
  'table',
  'balanceSheet',
  'timeline',
  'funnel',
  'panel',
  'grid2',
  'compare',
  'pillars',
  'diagram',
  'formula',
  'matrix',
  'pricing',
  'tags',
  'stackRow',
  'staircase',
  'stackCol',
  'stackLegend',
  'image',
  'video',
  'qr',
  'paramControls',
  'icon',
  'shape',
  'tabs',
  'poll'
];

export const MODULE_SIZES = {
  heading: { w: 600, h: 60 },
  paragraph: { w: 480, h: 120 },
  list: { w: 420, h: 140 },
  foot: { w: 840, h: 40 },
  code: { w: 540, h: 220 },
  quote: { w: 620, h: 200 },
  callout: { w: 620, h: 120 },
  agenda: { w: 780, h: 320 },
  kpiCards: { w: 420, h: 120 },
  chart: { w: 480, h: 280 },
  table: { w: 520, h: 200 },
  balanceSheet: { w: 860, h: 370 },
  timeline: { w: 720, h: 190 },
  funnel: { w: 720, h: 320 },
  panel: { w: 440, h: 240 },
  grid2: { w: 840, h: 280 },
  compare: { w: 860, h: 300 },
  pillars: { w: 880, h: 350 },
  diagram: { w: 860, h: 310 },
  formula: { w: 720, h: 240 },
  matrix: { w: 860, h: 370 },
  pricing: { w: 880, h: 340 },
  tags: { w: 760, h: 160 },
  stackRow: { w: 640, h: 60 },
  staircase: { w: 480, h: 200 },
  stackCol: { w: 180, h: 260 },
  stackLegend: { w: 520, h: 60 },
  image: { w: 420, h: 240 },
  video: { w: 520, h: 310 },
  qr: { w: 220, h: 240 },
  paramControls: { w: 460, h: 115 },
  icon: { w: 160, h: 160 },
  shape: { w: 260, h: 120 },
  tabs: { w: 840, h: 320 },
  poll: { w: 720, h: 300 }
};

export const MODULE_ICONS = {
  heading: 'H',
  paragraph: 'T',
  list: '≡',
  foot: '⊥',
  code: '</>',
  quote: '❝',
  callout: '💡',
  agenda: '📑',
  kpiCards: '⊞',
  chart: '◔',
  table: '▦',
  balanceSheet: '⚖️',
  timeline: '⇢',
  funnel: '▽',
  panel: '▢',
  grid2: '◫',
  compare: '⚖',
  pillars: '🏛',
  diagram: '🔀',
  formula: '∑',
  matrix: '⊞',
  pricing: '💎',
  tags: '✦',
  stackRow: '▬',
  staircase: '▁▃▆',
  stackCol: '▮',
  stackLegend: '◉',
  image: '🖼',
  video: '🎬',
  qr: '▣',
  paramControls: '🎚',
  icon: '★',
  shape: '▱',
  tabs: '🗂',
  poll: '📊'
};

export const MODULE_NAMES = {
  heading: 'Überschrift',
  paragraph: 'Textabsatz',
  list: 'Liste',
  foot: 'Fußzeile',
  code: 'Code-Block',
  quote: 'Zitat / Testimonial',
  callout: 'Callout / Hinweis',
  agenda: 'Inhaltsverzeichnis',
  kpiCards: 'KPI-Karten',
  chart: 'Diagramm',
  table: 'Tabelle',
  balanceSheet: 'Bilanz (Aktiva/Passiva)',
  timeline: 'Timeline',
  funnel: 'Conversion-Funnel',
  panel: 'Panel',
  grid2: '2-Spalten',
  compare: 'Vorher / Nachher',
  pillars: 'Maßnahmen-Karten',
  diagram: 'Ablaufdiagramm',
  formula: 'Formel & Kennzahl',
  matrix: '2×2-Matrix',
  pricing: 'Preise & Pakete',
  tags: 'Tech-Stack / Badges',
  stackRow: 'Stapelzeile',
  staircase: 'Treppe',
  stackCol: 'Stapelsäule',
  stackLegend: 'Stapellegende',
  image: 'Bild / Badge',
  video: 'Video',
  qr: 'QR-Code',
  paramControls: 'Parameter-Regler',
  icon: 'SVG-Icon',
  shape: 'Form / Pfeil',
  tabs: 'Interaktive Tabs',
  poll: 'Live-Umfrage (Poll)'
};

export const MODULE_COLORS = {
  heading: '#38bdf8',
  paragraph: '#60a5fa',
  list: '#34d399',
  foot: '#94a3b8',
  code: '#c084fc',
  quote: '#a78bfa',
  callout: '#fbbf24',
  agenda: '#38bdf8',
  kpiCards: '#f472b6',
  chart: '#c084fc',
  table: '#2dd4bf',
  balanceSheet: '#38bdf8',
  timeline: '#38bdf8',
  funnel: '#fb7185',
  panel: '#fbbf24',
  grid2: '#a78bfa',
  compare: '#34d399',
  pillars: '#34d399',
  diagram: '#38bdf8',
  formula: '#c084fc',
  matrix: '#fbbf24',
  pricing: '#c084fc',
  tags: '#22d3ee',
  stackRow: '#38bdf8',
  staircase: '#22d3ee',
  stackCol: '#818cf8',
  stackLegend: '#a3e635',
  image: '#f43f5e',
  video: '#38bdf8',
  qr: '#e2e8f0',
  paramControls: '#38bdf8',
  icon: '#38bdf8',
  shape: '#a78bfa',
  tabs: '#38bdf8',
  poll: '#34d399'
};

export const MODULE_CATEGORIES = {
  Text: ['heading', 'paragraph', 'list', 'foot', 'code', 'quote', 'callout', 'agenda'],
  Data: ['kpiCards', 'chart', 'table', 'balanceSheet', 'diagram', 'formula', 'timeline', 'funnel', 'stackRow', 'staircase', 'stackCol', 'stackLegend', 'paramControls', 'poll'],
  Layout: ['panel', 'grid2', 'compare', 'pillars', 'matrix', 'pricing', 'tags', 'image', 'video', 'qr', 'icon', 'shape', 'tabs']
};

export const CHART_KINDS = [
  'bar',
  'donut',
  'pie',
  'line',
  'stackedBar',
  'comboBarLine',
  'combo',
  'area',
  'lineMulti',
  'groupedBars',
  'hbars',
  'gauge',
  'bullet',
  'waterfall',
  'radar',
  'bubble',
  'xyPlot'
];

export const CHART_KIND_NAMES = {
  bar: 'Säulendiagramm (bar)',
  donut: 'Ringdiagramm (donut)',
  pie: 'Kreisdiagramm (pie)',
  line: 'Liniendiagramm (line)',
  stackedBar: 'Gestapelte Säulen (stackedBar)',
  comboBarLine: 'Kombi Balken + Linie (comboBarLine)',
  combo: 'Kombi-Baukasten / Layer (combo)',
  area: 'Flächendiagramm (area)',
  lineMulti: 'Mehrlinien (lineMulti)',
  groupedBars: 'Gruppierte Säulen (groupedBars)',
  hbars: 'Horizontale Balken (hbars)',
  gauge: 'Tacho / Gauge (gauge)',
  bullet: 'Zielwert-Bullet (bullet)',
  waterfall: 'Wasserfall (waterfall)',
  radar: 'Netz- / Radar-Chart (radar)',
  bubble: 'Blasen-Matrix (bubble)',
  xyPlot: 'XY- & Funktionsplot (xyPlot)'
};

export const CHART_CATEGORIES = [
  { id: 'all', label: 'Alle (17)' },
  { id: 'compare', label: 'Vergleich & Trend' },
  { id: 'part', label: 'Anteile & KPI' },
  { id: 'analysis', label: 'XY, Formeln & Analyse' }
];

export const CHART_KIND_META = {
  bar: {
    kind: 'bar',
    title: 'Säulendiagramm',
    category: 'compare',
    badge: 'Standard',
    hint: 'Kategorien oder Perioden vertikal vergleichen'
  },
  groupedBars: {
    kind: 'groupedBars',
    title: 'Gruppierte Säulen',
    category: 'compare',
    badge: 'Mehrserie',
    hint: 'Mehrere Reihen je Kategorie nebeneinander darstellen'
  },
  stackedBar: {
    kind: 'stackedBar',
    title: 'Gestapelte Säulen',
    category: 'compare',
    badge: 'Summe + Anteil',
    hint: 'Gesamtwert und einzelne Teilsegmente je Kategorie zeigen'
  },
  hbars: {
    kind: 'hbars',
    title: 'Horizontale Balken',
    category: 'compare',
    badge: 'Ranking',
    hint: 'Rankings, Fortschritte und längere Beschriftungen sauber abbilden'
  },
  line: {
    kind: 'line',
    title: 'Liniendiagramm',
    category: 'compare',
    badge: 'Verlauf',
    hint: 'Zeitreihe oder Trend einer einzelnen Kennzahl'
  },
  lineMulti: {
    kind: 'lineMulti',
    title: 'Mehrlinien-Chart',
    category: 'compare',
    badge: 'Mehrserie',
    hint: 'Mehrere Trends gemeinsam über dieselben Zeitschritte vergleichen'
  },
  comboBarLine: {
    kind: 'comboBarLine',
    title: 'Kombi Balken + Linie',
    category: 'compare',
    badge: 'Dual-Achse',
    hint: 'Absolute Mengen (Balken) und Quote/Marge (Linie) auf zwei Skalen'
  },
  combo: {
    kind: 'combo',
    title: 'Kombi-Baukasten (Layer)',
    category: 'compare',
    badge: 'Frei kombinierbar',
    hint: 'Balken, gestapelte Säulen, mehrere Linien, Flächen & Stufen beliebig mischen'
  },
  area: {
    kind: 'area',
    title: 'Flächendiagramm',
    category: 'compare',
    badge: 'Trend + Volumen',
    hint: 'Gefüllte Kurvenverläufe über die Zeit, überlagert oder gestapelt'
  },
  donut: {
    kind: 'donut',
    title: 'Ringdiagramm',
    category: 'part',
    badge: 'Zentrum-KPI',
    hint: 'Anteile am Ganzen mit Fokus-Kennzahl in der Ringmitte'
  },
  pie: {
    kind: 'pie',
    title: 'Kreisdiagramm',
    category: 'part',
    badge: 'Anteile',
    hint: 'Klassische prozentuale Aufteilung mehrerer Segmente'
  },
  gauge: {
    kind: 'gauge',
    title: 'Tacho / Gauge',
    category: 'part',
    badge: 'Zielgrad',
    hint: 'Einzelner Kennwert im Verhältnis zu Ziel- und Maximalwert'
  },
  bullet: {
    kind: 'bullet',
    title: 'Zielwert-Bullet',
    category: 'part',
    badge: 'Ist vs. Ziel',
    hint: 'KPI-Istwert gegen Zielmarkierung und qualitative Leistungszonen'
  },
  waterfall: {
    kind: 'waterfall',
    title: 'Wasserfall',
    category: 'analysis',
    badge: 'Brücke',
    hint: 'Weg vom Basiswert über Zu- und Abgänge bis zum Endergebnis'
  },
  radar: {
    kind: 'radar',
    title: 'Radar- / Netzdiagramm',
    category: 'analysis',
    badge: 'Mehrdimensional',
    hint: 'Fähigkeiten, Reifegrade oder Produktprofile über mehrere Achsen vergleichen'
  },
  bubble: {
    kind: 'bubble',
    title: 'Blasen- & Portfolio-Matrix',
    category: 'analysis',
    badge: '3D + Quadranten',
    hint: 'Positionierung anhand von X, Y und Blasengröße mit optionalen Quadranten'
  },
  xyPlot: {
    kind: 'xyPlot',
    title: 'XY- & Funktionsplot',
    category: 'analysis',
    badge: 'f(x) · Interaktiv',
    hint: 'Funktionen f(x), Splines, Regression, Log-Skalen & Live-Slider'
  }
};

const CHART_DEFAULTS = {
  bar: {
    data: [
      { label: 'Q1', value: 42 },
      { label: 'Q2', value: 68 },
      { label: 'Q3', value: 55 },
      { label: 'Q4', value: 84 }
    ]
  },
  donut: {
    data: [
      { label: 'Segment A', value: 45, color: '#38bdf8' },
      { label: 'Segment B', value: 35, color: '#34d399' },
      { label: 'Segment C', value: 20, color: '#c084fc' }
    ],
    centerLabel: '100 %',
    centerSub: 'Gesamt'
  },
  pie: {
    data: [
      { label: 'Segment A', value: 45, color: '#38bdf8' },
      { label: 'Segment B', value: 35, color: '#fbbf24' },
      { label: 'Segment C', value: 20, color: '#34d399' }
    ]
  },
  line: {
    data: [
      { label: 'Q1', value: 30 },
      { label: 'Q2', value: 52 },
      { label: 'Q3', value: 48 },
      { label: 'Q4', value: 76 }
    ]
  },
  stackedBar: {
    categories: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { name: 'Basis', values: [30, 40, 35, 50], color: '#38bdf8' },
      { name: 'Wachstum', values: [15, 22, 28, 34], color: '#34d399' }
    ]
  },
  comboBarLine: {
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    bars: { name: 'Umsatz', values: [120, 150, 140, 190], color: '#38bdf8' },
    line: { name: 'Marge', values: [12, 16, 15, 21], color: '#fbbf24' },
    maxBar: 220,
    maxLine: 30,
    unitBar: 'EUR',
    unitLine: '%'
  },
  combo: {
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    unitLeft: 'k EUR',
    unitRight: '%',
    series: [
      { name: 'Umsatz', type: 'bar', axis: 'left', color: '#38bdf8', showVals: true, values: [120, 155, 145, 195] },
      { name: 'Marge Ist', type: 'line', axis: 'right', color: '#fbbf24', showVals: true, values: [14, 17, 16, 21] },
      { name: 'Ziel-Marge', type: 'line', axis: 'right', color: '#34d399', dashed: true, showVals: false, values: [15, 16, 18, 20] }
    ]
  },
  area: {
    labels: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai'],
    stacked: false,
    smooth: true,
    unit: 'k',
    series: [
      { name: 'Wiederkehrend (ARR)', values: [42, 54, 66, 82, 98], color: '#38bdf8', showVals: true },
      { name: 'Services', values: [18, 22, 24, 28, 34], color: '#34d399', showVals: true }
    ]
  },
  radar: {
    title: 'Plattform-Reifegrad',
    axes: ['Tempo', 'UX', 'Skalierung', 'Sicherheit', 'Kosten'],
    max: 100,
    showVals: false,
    series: [
      { name: 'Unsere Lösung', values: [88, 92, 85, 90, 82], color: '#38bdf8' },
      { name: 'Marktdurchschnitt', values: [64, 58, 70, 74, 62], color: '#c084fc' }
    ]
  },
  bubble: {
    title: 'Projekt-Portfolio (Aufwand vs. Wirkung)',
    xLabel: 'Aufwand (Tage)',
    yLabel: 'Wertbeitrag (%)',
    quadrants: true,
    items: [
      { label: 'Core-API', x: 25, y: 82, size: 65, color: '#38bdf8' },
      { label: 'Self-Service', x: 55, y: 74, size: 90, color: '#34d399' },
      { label: 'Legacy-Sync', x: 78, y: 34, size: 40, color: '#f87171' },
      { label: 'KI-Assistent', x: 42, y: 58, size: 55, color: '#c084fc' }
    ]
  },
  bullet: {
    title: 'Quartals-Ziele (Ist vs. Soll)',
    unit: '%',
    rows: [
      { label: 'Umsatz-Ziel', sub: 'Q4', value: 92, target: 85, max: 100, color: '#38bdf8' },
      { label: 'Net Retention', sub: 'SaaS', value: 108, target: 105, max: 120, color: '#34d399' },
      { label: 'Onboarding < 14d', sub: 'Rollout', value: 68, target: 80, max: 100, color: '#fbbf24' }
    ]
  },
  lineMulti: {
    labels: ['Jan', 'Feb', 'Mär', 'Apr'],
    series: [
      { name: 'Serie 1', values: [24, 42, 38, 65], color: '#38bdf8', showVals: true },
      { name: 'Serie 2', values: [18, 28, 45, 54], color: '#c084fc', showVals: true }
    ],
    min: 0,
    max: 80
  },
  groupedBars: {
    labels: ['Nord', 'Süd', 'Ost', 'West'],
    series: [
      { name: 'Vorjahr', values: [40, 55, 48, 62], color: '#64748b' },
      { name: 'Aktuell', values: [52, 68, 59, 80], color: '#38bdf8' }
    ],
    max: 100
  },
  hbars: {
    max: 100,
    unit: '%',
    rows: [
      { label: 'Produkt A', sub: 'Segment 1', v: 78, color: '#38bdf8' },
      { label: 'Produkt B', sub: 'Segment 2', v: 54, color: '#34d399' },
      { label: 'Produkt C', sub: 'Segment 3', v: 36, color: '#c084fc' }
    ]
  },
  gauge: {
    label: 'Zielerreichung',
    value: 75,
    max: 100,
    color: '#38bdf8',
    dec: 0,
    unit: '%'
  },
  waterfall: {
    steps: [
      { label: 'Basis', v: 100, type: 'base' },
      { label: 'Zuwachs', v: 45, type: 'up' },
      { label: 'Kosten', v: -25, type: 'down' },
      { label: 'Ergebnis', v: 120, type: 'total' }
    ]
  },
  xyPlot: {
    title: 'Funktion & Messwerte',
    xAxis: { label: 'x', unit: '', min: 0, max: 10, scale: 'linear' },
    yAxis: { label: 'y', unit: '', scale: 'linear' },
    params: { a: 1.8, b: 0.9, c: 0.25 },
    series: [
      {
        name: 'f(x) = a*sin(b*x)+c*x',
        mode: 'formula',
        expr: 'a * sin(b * x) + c * x',
        area: true,
        color: '#38bdf8'
      },
      {
        name: 'Messwerte',
        mode: 'scatter',
        color: '#fbbf24',
        regression: true,
        points: [
          { x: 1, y: 1.5 },
          { x: 2.5, y: 2.1 },
          { x: 4.5, y: -0.2 },
          { x: 6.5, y: 1.1 },
          { x: 8.5, y: 3.4 }
        ]
      }
    ]
  }
};

const MODULE_DEFAULTS = {
  heading: { text: 'Neue Überschrift', level: 2 },
  paragraph: { html: 'Neuer Textabsatz mit <b>wichtigen</b> Inhalten.' },
  list: { items: ['Erster Punkt', 'Zweiter Punkt', 'Dritter Punkt'], ordered: false },
  foot: { html: 'Quelle: Eigene Darstellung' },
  kpiCards: {
    items: [
      { label: 'Umsatz', value: 12450, dec: 0, unit: 'EUR', delta: 10800 },
      { label: 'Marge', value: 18.4, dec: 1, unit: '%', delta: 16.2 }
    ]
  },
  chart: {
    kind: 'bar',
    cfg: CHART_DEFAULTS.bar,
    legend: []
  },
  table: {
    headers: ['Kategorie', 'Wert', 'Status'],
    rows: [
      ['Bereich A', '120', 'Aktiv'],
      ['Bereich B', '85', 'Geplant']
    ]
  },
  panel: {
    title: 'Neues Panel',
    modules: []
  },
  grid2: {
    columns: [
      { title: 'Linke Spalte', modules: [] },
      { title: 'Rechte Spalte', modules: [] }
    ]
  },
  stackRow: {
    name: 'Budgetverteilung',
    parts: [
      { nm: 'Entwicklung', v: 45, color: '#38bdf8' },
      { nm: 'Marketing', v: 30, color: '#34d399' },
      { nm: 'Betrieb', v: 25, color: '#c084fc' }
    ],
    total: 100
  },
  staircase: {
    title: 'Reifegradstufen',
    steps: [
      ['Stufe 1', 25],
      ['Stufe 2', 55],
      ['Stufe 3', 85]
    ],
    color: '#38bdf8',
    total: 100
  },
  stackCol: {
    segs: [
      { n: 'Kernprodukt', v: 50, c: '#38bdf8' },
      { n: 'Service', v: 30, c: '#34d399' },
      { n: 'Lizenzen', v: 20, c: '#fbbf24' }
    ],
    total: 100,
    height: 240
  },
  stackLegend: {
    segs: [
      { n: 'Kernprodukt', v: 50, c: '#38bdf8' },
      { n: 'Service', v: 30, c: '#34d399' },
      { n: 'Lizenzen', v: 20, c: '#fbbf24' }
    ]
  },
  image: {
    src: '',
    alt: 'Produkt-Illustration oder Logo',
    caption: 'Abb. 1: Systemübersicht & Architektur',
    badge: 'NEU',
    badgeColor: '#38bdf8',
    fit: 'contain',
    rounded: true
  },
  video: {
    src: '',
    poster: '',
    caption: '',
    autoplay: false,
    loop: false,
    muted: false,
    controls: true,
    startTime: 0,
    endTime: 0,
    fit: 'contain',
    rounded: true
  },
  paramControls: {
    title: 'Parameter',
    params: [
      { name: 'a', label: 'Amplitude a', min: 0.2, max: 4, step: 0.1, value: 1.8 },
      { name: 'b', label: 'Frequenz b', min: 0.2, max: 3, step: 0.1, value: 0.9 }
    ]
  },
  code: {
    title: 'Beispiel.js',
    lang: 'js',
    lineNumbers: true,
    highlightLines: '2',
    code: 'export function greet(name) {\n  return `Hallo, ${name}!`;\n}'
  },
  timeline: {
    title: 'Projekt-Roadmap',
    direction: 'horizontal',
    steps: [
      { date: 'Q1', title: 'Analyse', desc: 'Anforderungen & Design', status: 'done' },
      { date: 'Q2', title: 'Umsetzung', desc: 'Kernfunktionen bauen', status: 'active' },
      { date: 'Q3', title: 'Rollout', desc: 'Livebetrieb & Skalierung', status: 'open' }
    ]
  },
  qr: {
    url: 'https://showkit.dev',
    label: 'showkit.dev',
    color: '#0f172a',
    bg: '#ffffff'
  },
  quote: {
    text: 'Gute Präsentationen reduzieren Komplexität auf den einen Gedanken, der hängen bleibt.',
    author: 'Dr. Lena Hartmann',
    role: 'VP Product · Beispiel GmbH',
    style: 'accent'
  },
  callout: {
    variant: 'info',
    title: 'Wichtige Erkenntnis',
    text: 'Automatisierte Abläufe senken die Fehlerquote messbar ab dem ersten Quartal.'
  },
  compare: {
    leftTitle: 'Vorher (Manuell)',
    leftTone: 'negative',
    leftItems: [
      'Verteilte Einzeldokumente ohne Standard',
      'Hoher manueller Pflegeaufwand je Update',
      'Unterschiedliche Designs im Team'
    ],
    rightTitle: 'Nachher (Mit ShowKit)',
    rightTone: 'positive',
    rightItems: [
      'Zentrale Struktur mit Live-Vorschau',
      'Änderungen in Sekunden konsistent ausgerollt',
      'Einheitliches Branding auf Knopfdruck'
    ],
    highlightSide: 'right'
  },
  agenda: {
    mode: 'auto',
    title: 'Agenda & Inhaltsverzeichnis',
    columns: 1,
    includeSlides: true,
    showActive: true,
    activeIndex: 0,
    items: [
      { title: 'Ausgangslage & Ziel', meta: '01', detail: 'Markt, Problem und Fokus' },
      { title: 'Lösung & Architektur', meta: '02', detail: 'Aufbau, Nutzen und Demo' },
      { title: 'Roadmap & Nächste Schritte', meta: '03', detail: 'Zeitplan und Umsetzung' }
    ]
  },
  pricing: {
    tiers: [
      {
        name: 'Starter',
        price: '€ 0',
        period: 'pro Monat',
        badge: '',
        featured: false,
        cta: 'Kostenlos testen',
        features: ['Bis 3 Decks', 'Standard-Themes', 'HTML & JSON Export']
      },
      {
        name: 'Pro',
        price: '€ 29',
        period: 'pro Nutzer / Monat',
        badge: 'Empfohlen',
        featured: true,
        cta: 'Jetzt starten',
        features: ['Unbegrenzte Decks', 'Custom Branding & Themes', 'Live-Präsentation & Notizen']
      },
      {
        name: 'Enterprise',
        price: 'Auf Anfrage',
        period: 'individuell',
        badge: '',
        featured: false,
        cta: 'Kontakt aufnehmen',
        features: ['SSO & Team-Bibliothek', 'Dedizierter Support', 'On-Premise Option']
      }
    ]
  },
  funnel: {
    title: 'Sales & Conversion Funnel',
    showRates: true,
    steps: [
      { label: 'Website-Besucher', value: 10000, unit: '', color: '#38bdf8' },
      { label: 'Registrierte Leads', value: 2400, unit: '', color: '#818cf8' },
      { label: 'Produkt-Demos', value: 620, unit: '', color: '#c084fc' },
      { label: 'Aktive Kunden', value: 185, unit: '', color: '#34d399' }
    ]
  },
  tags: {
    title: 'Technologie & Integrationen',
    style: 'pill',
    items: [
      { label: 'TypeScript / ESM', sub: 'Core', tone: 'blue' },
      { label: 'Playwright E2E', sub: 'QA', tone: 'green' },
      { label: 'REST & Webhooks', sub: 'API', tone: 'purple' },
      { label: 'Zero Lock-In', sub: 'JSON', tone: 'amber' }
    ]
  },
  balanceSheet: {
    title: 'Bilanzanalyse Periode 6',
    unit: 'Mio. EUR',
    mode: 'bars',
    aktivaTitle: 'Aktiva',
    passivaTitle: 'Passiva',
    aktiva: [
      { label: 'Anlagevermögen', value: 42.5, delta: '+18 %', highlight: true, note: 'Werkserweiterung P3', color: '#38bdf8' },
      { label: 'Vorräte', value: 11.2, delta: '-12 %', highlight: true, note: 'Aktiver Lagerabbau', color: '#60a5fa' },
      { label: 'Forderungen', value: 9.8, delta: '+4 %', highlight: false, note: '', color: '#818cf8' },
      { label: 'Liquide Mittel', value: 14.5, delta: '+45 %', highlight: true, note: 'Hoher Free Cashflow', color: '#34d399' }
    ],
    passiva: [
      { label: 'Eigenkapital', value: 46.8, delta: '+24 %', highlight: true, note: 'Gewinnthesaurierung', color: '#34d399' },
      { label: 'Rückstellungen', value: 7.2, delta: '+3 %', highlight: false, note: '', color: '#fbbf24' },
      { label: 'Bankverbindlichkeiten', value: 18.0, delta: '-20 %', highlight: true, note: 'Sondertilgung P5', color: '#f87171' },
      { label: 'Sonstige Verb.', value: 6.0, delta: '-5 %', highlight: false, note: '', color: '#94a3b8' }
    ],
    ratios: [
      { label: 'Bilanzsumme', value: '78,0 Mio. EUR', tone: 'blue' },
      { label: 'EK-Quote', value: '60,0 %', tone: 'green' },
      { label: 'Anlagendeckung I', value: '110 %', tone: 'green' }
    ]
  },
  diagram: {
    title: 'Wertschöpfungs- & Entscheidungsprozess',
    direction: 'LR',
    nodes: [
      { id: 'a', label: 'Marktanalyse', sub: 'Periode 1-3', shape: 'rect', tone: 'blue' },
      { id: 'b', label: 'Marge > 35 %?', shape: 'diamond', tone: 'amber' },
      { id: 'c', label: 'Premium-Ausbau', sub: 'F&E +12 %', shape: 'pill', tone: 'green' }
    ],
    edges: [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c', label: 'Ja' }
    ]
  },
  formula: {
    title: 'Eigenkapitalrentabilität (ROE)',
    lhs: 'ROE',
    numerator: 'Jahresüberschuss',
    denominator: 'Eigenkapital',
    suffix: '× 100 %',
    result: '= 18,4 %',
    legend: [
      { symbol: 'Jahresüberschuss', meaning: 'Periodengewinn nach Steuern (4,6 Mio. EUR)' },
      { symbol: 'Eigenkapital', meaning: 'Gezeichnetes Kapital + Rücklagen (25,0 Mio. EUR)' }
    ]
  },
  matrix: {
    title: 'SWOT-Analyse',
    preset: 'swot',
    xAxis: 'Intern (Unternehmen) ↔ Extern (Markt)',
    quadrants: [
      { title: 'Stärken (S)', badge: 'S', tone: 'green', items: ['Hohe F&E-Kompetenz', 'Starke Eigenkapitalquote (60 %)'] },
      { title: 'Schwächen (W)', badge: 'W', tone: 'amber', items: ['Hohe Fixkosten im Stammwerk', 'Begrenzte Kapazität in Markt 2'] },
      { title: 'Chancen (O)', badge: 'O', tone: 'blue', items: ['Wachsendes Premium-Segment', 'Automatisierung senkt Stückkosten'] },
      { title: 'Risiken (T)', badge: 'T', tone: 'red', items: ['Zunehmender Preiskampf', 'Steigende Rohstoffpreise'] }
    ]
  },
  pillars: {
    title: '3 Maßnahmen zur Steigerung des Aktienkurses',
    columns: 3,
    items: [
      {
        num: '01',
        title: 'F&E-Offensive Premium-Linie',
        badge: 'Hoher Kurshebel',
        tone: 'blue',
        summary: 'Technologieführerschaft sichert Preissetzungsmacht und schützt die Bruttomarge im Kernmarkt.',
        bullets: ['+4 % Technologie-Index je Periode', 'Differenzierung gegen Preiskampf'],
        metric: 'Erwarteter Effekt: +8 bis +12 % Aktienkurs'
      },
      {
        num: '02',
        title: 'Automatisierung & Auslastung',
        badge: 'EBIT-Marge +2,5 pp',
        tone: 'green',
        summary: 'Abbau von Überstunden und gezielte Investition in moderne Fertigungslinien senken die Stückkosten.',
        bullets: ['Stückkosten -9 % ab Periode 7', 'Kapazitätsauslastung stabil bei 94 %'],
        metric: 'Erwarteter Effekt: +3,2 Mio. EUR EBIT'
      },
      {
        num: '03',
        title: 'Kontinuierliche Dividendenpolitik',
        badge: 'Kapitalmarkt-Vertrauen',
        tone: 'purple',
        summary: 'Planbare Ausschüttungsquote kombiniert mit Schuldenabbau erhöht die Attraktivität für Investoren.',
        bullets: ['Ausschüttung von 35 % des Überschusses', 'Eigenkapitalquote bleibt > 55 %'],
        metric: 'Erwarteter Effekt: Rating AAA stabil'
      }
    ]
  },
  icon: {
    name: 'rocket',
    size: 48,
    shape: 'circle',
    label: 'Innovation'
  },
  shape: {
    kind: 'arrow',
    stroke: '#38bdf8',
    strokeWidth: 3,
    arrowHead: 'end',
    label: ''
  },
  tabs: {
    style: 'pills',
    defaultTab: 0,
    tabs: [
      { label: 'Szenario A', modules: [{ type: 'paragraph', html: '<b>Base Case:</b> Solides Wachstum.' }] },
      { label: 'Szenario B', modules: [{ type: 'paragraph', html: '<b>Best Case:</b> +35 % Upside.' }] }
    ]
  },
  poll: {
    pollId: 'poll-1',
    question: 'Welche Priorität hat für Sie oberste Dringlichkeit?',
    options: ['Wachstum', 'Effizienz', 'Innovation'],
    showQr: true
  }
};

/**
 * Returns a fresh deep-cloned default cfg object for a given chart kind.
 * @param {string} chartKind
 * @returns {Object}
 */
export function getDefaultChartConfig(chartKind) {
  const def = CHART_DEFAULTS[chartKind] || CHART_DEFAULTS.bar;
  return deepClone(def);
}

/**
 * Konvertiert eine bestehende Chart-Konfiguration moeglichst verlustfrei auf einen anderen Diagrammtyp.
 * @param {string} oldKind
 * @param {Object} oldCfg
 * @param {string} newKind
 * @returns {Object}
 */
export function adaptChartConfig(oldKind, oldCfg, newKind) {
  if (oldKind === newKind && oldCfg && typeof oldCfg === 'object') {
    return deepClone(oldCfg);
  }
  const next = getDefaultChartConfig(newKind);
  const preserveKeys = [
    'title', 'showVals', 'labelPos', 'labelPositions', 'hiddenLabels',
    'labelOffsets', 'labelFontSize', 'legendPos', 'legend', 'animate',
    'yMin', 'yMax', 'unit', 'format', 'source', 'annotations'
  ];
  preserveKeys.forEach((k) => {
    if (oldCfg && oldCfg[k] !== undefined) next[k] = deepClone(oldCfg[k]);
  });

  const singlePointKinds = new Set(['bar', 'donut', 'pie', 'line']);
  const multiSeriesKinds = new Set(['stackedBar', 'lineMulti', 'groupedBars', 'combo', 'area', 'radar']);

  if (singlePointKinds.has(oldKind) && singlePointKinds.has(newKind)) {
    if (Array.isArray(oldCfg?.data)) {
      next.data = deepClone(oldCfg.data);
      if (oldCfg._savedSeries) next._savedSeries = deepClone(oldCfg._savedSeries);
      if (oldCfg._savedLabels) next._savedLabels = deepClone(oldCfg._savedLabels);
      return next;
    }
    if (Array.isArray(oldCfg?.series) && oldCfg.series.length) {
      const cats = oldCfg.categories || oldCfg.labels || [];
      if (newKind === 'bar') {
        next.categories = deepClone(cats);
        next.series = deepClone(oldCfg.series);
        delete next.data;
        return next;
      }
      const s0 = oldCfg.series[0] || {};
      next.data = (s0.values || []).map((v, i) => ({
        label: String(cats[i] ?? `P${i + 1}`),
        value: Number(v) || 0,
        ...(s0.color ? { color: s0.color } : {})
      }));
      if (oldCfg.series.length > 1) {
        next._savedSeries = deepClone(oldCfg.series);
        next._savedLabels = deepClone(cats);
      }
      return next;
    }
  }

  if (singlePointKinds.has(oldKind) && newKind === 'hbars' && Array.isArray(oldCfg?.data) && oldCfg.data.length) {
    const pal = ['#38bdf8', '#34d399', '#c084fc', '#fbbf24'];
    next.rows = oldCfg.data.map((d, i) => ({
      label: String(d?.label ?? `Punkt ${i + 1}`),
      sub: '',
      v: Number(d?.value ?? d?.v) || 0,
      color: d?.color || pal[i % pal.length]
    }));
    const mx = Math.max(...next.rows.map((r) => r.v), 1);
    next.max = Math.ceil(mx * 1.15);
    next.unit = '';
    return next;
  }

  if (oldKind === 'hbars' && singlePointKinds.has(newKind) && Array.isArray(oldCfg?.rows) && oldCfg.rows.length) {
    next.data = oldCfg.rows.map((r, i) => ({
      label: String(r?.label ?? `Zeile ${i + 1}`),
      value: Number(r?.v ?? r?.value) || 0,
      ...(r?.color ? { color: r.color } : {})
    }));
    return next;
  }

  if (newKind === 'xyPlot' && oldKind !== 'xyPlot') {
    if (Array.isArray(oldCfg?.data) && oldCfg.data.length) {
      next.series = [{
        name: oldCfg.title || 'Daten',
        mode: oldKind === 'line' ? 'line' : 'scatter',
        color: '#38bdf8',
        regression: oldKind !== 'line',
        points: oldCfg.data.map((d, i) => ({
          x: i + 1,
          y: Number(d?.value ?? d?.v) || 0,
          ...(d?.label != null ? { label: String(d.label) } : {})
        }))
      }];
      delete next.xAxis.min;
      delete next.xAxis.max;
      return next;
    }
    if (Array.isArray(oldCfg?.rows) && oldCfg.rows.length) {
      next.series = [{
        name: oldCfg.title || 'Daten',
        mode: 'scatter',
        color: '#38bdf8',
        points: oldCfg.rows.map((r, i) => ({
          x: i + 1,
          y: Number(r?.v ?? r?.value) || 0,
          label: String(r?.label ?? '')
        }))
      }];
      delete next.xAxis.min;
      delete next.xAxis.max;
      return next;
    }
    if (Array.isArray(oldCfg?.series) && oldCfg.series.length) {
      next.series = oldCfg.series.map((s, si) => ({
        name: s?.name || `Serie ${si + 1}`,
        mode: 'line',
        color: s?.color || '#38bdf8',
        points: (Array.isArray(s?.values) ? s.values : []).map((v, i) => ({
          x: i + 1,
          y: Number(v) || 0,
          label: String((oldCfg.labels || oldCfg.categories || [])[i] ?? '')
        }))
      }));
      delete next.xAxis.min;
      delete next.xAxis.max;
      return next;
    }
  }

  if (oldKind === 'xyPlot' && singlePointKinds.has(newKind) && Array.isArray(oldCfg?.series)) {
    const ptSeries = oldCfg.series.find((s) => Array.isArray(s?.points) && s.points.length);
    if (ptSeries) {
      next.data = ptSeries.points.map((p, i) => ({
        label: p.label || String(p.x ?? i + 1),
        value: Number(p.y) || 0
      }));
      return next;
    }
  }

  if (multiSeriesKinds.has(oldKind) && singlePointKinds.has(newKind)) {
    const oldCats = oldCfg?.categories || oldCfg?.labels || oldCfg?.axes || [];
    const oldSer = Array.isArray(oldCfg?.series) ? oldCfg.series : [];
    if (oldSer.length > 1 && newKind === 'bar') {
      // bar unterstuetzt direkt categories + series ohne Datenverlust!
      delete next.data;
      next.categories = deepClone(oldCats);
      next.series = deepClone(oldSer).map((s) => {
        const c = { ...s };
        delete c.type;
        delete c.axis;
        return c;
      });
      return next;
    }
    if (oldSer.length) {
      const s0 = oldSer[0] || {};
      const vals = Array.isArray(s0.values) ? s0.values : [];
      next.data = vals.map((v, i) => ({
        label: String(oldCats[i] ?? `P${i + 1}`),
        value: Number(v) || 0,
        ...(s0.color ? { color: s0.color } : {})
      }));
      if (oldSer.length > 1) {
        next._savedSeries = deepClone(oldSer);
        next._savedLabels = deepClone(oldCats);
      }
      return next;
    }
  }

  if (oldKind === 'comboBarLine' && singlePointKinds.has(newKind)) {
    const oldCats = Array.isArray(oldCfg?.labels) ? oldCfg.labels : [];
    const sList = [];
    if (oldCfg?.bars) sList.push({ name: oldCfg.bars.name || 'Balken', type: 'bar', axis: 'left', color: oldCfg.bars.color || '#38bdf8', values: deepClone(oldCfg.bars.values || []) });
    if (oldCfg?.line) sList.push({ name: oldCfg.line.name || 'Linie', type: 'line', axis: 'right', color: oldCfg.line.color || '#fbbf24', values: deepClone(oldCfg.line.values || []) });
    if (newKind === 'bar' && sList.length) {
      delete next.data;
      next.categories = deepClone(oldCats);
      next.series = sList;
      return next;
    }
    if (sList.length) {
      next.data = (sList[0].values || []).map((v, i) => ({ label: String(oldCats[i] ?? `P${i + 1}`), value: Number(v) || 0, color: sList[0].color }));
      if (sList.length > 1) {
        next._savedSeries = sList;
        next._savedLabels = deepClone(oldCats);
      }
      return next;
    }
  }

  if (singlePointKinds.has(oldKind) && multiSeriesKinds.has(newKind)) {
    if (Array.isArray(oldCfg?._savedSeries) && oldCfg._savedSeries.length) {
      const cats = Array.isArray(oldCfg._savedLabels) ? deepClone(oldCfg._savedLabels) : (oldCfg?.data || []).map((d, i) => String(d?.label ?? `K${i + 1}`));
      if (newKind === 'stackedBar') next.categories = cats;
      else if (newKind === 'radar') next.axes = cats;
      else next.labels = cats;
      next.series = deepClone(oldCfg._savedSeries).map((s) => {
        if (newKind === 'combo' && !s.type) {
          s.type = 'line';
          if (!s.axis) s.axis = 'left';
        }
        return s;
      });
      return next;
    }
    if (Array.isArray(oldCfg?.series) && oldCfg.series.length) {
      const cats = deepClone(oldCfg.categories || oldCfg.labels || []);
      if (newKind === 'stackedBar') next.categories = cats;
      else if (newKind === 'radar') next.axes = cats;
      else next.labels = cats;
      next.series = deepClone(oldCfg.series).map((s) => {
        if (newKind === 'combo' && !s.type) {
          s.type = oldKind === 'line' ? 'line' : 'bar';
          if (!s.axis) s.axis = 'left';
        }
        return s;
      });
      return next;
    }
    if (Array.isArray(oldCfg?.data) && oldCfg.data.length) {
      const cats = oldCfg.data.map((d, i) => String(d?.label ?? `K${i + 1}`));
      if (newKind === 'stackedBar') next.categories = cats;
      else if (newKind === 'radar') next.axes = cats;
      else next.labels = cats;
      next.series = [{
        name: oldCfg.title || 'Werte',
        ...(newKind === 'combo' ? { type: oldKind === 'line' ? 'line' : 'bar', axis: 'left' } : {}),
        color: oldCfg.data[0]?.color || '#38bdf8',
        showVals: true,
        values: oldCfg.data.map((d) => Number(d?.value ?? d?.v) || 0)
      }];
      return next;
    }
  }

  if (oldKind === 'comboBarLine' && multiSeriesKinds.has(newKind)) {
    const labels = Array.isArray(oldCfg?.labels) ? deepClone(oldCfg.labels) : ['Q1', 'Q2', 'Q3', 'Q4'];
    if (newKind === 'stackedBar') next.categories = labels;
    else if (newKind === 'radar') next.axes = labels;
    else next.labels = labels;
    const sList = [];
    if (oldCfg?.bars) {
      sList.push({
        name: oldCfg.bars.name || 'Balken',
        type: newKind === 'combo' ? 'bar' : undefined,
        axis: newKind === 'combo' ? 'left' : undefined,
        color: oldCfg.bars.color || '#38bdf8',
        showVals: true,
        values: deepClone(oldCfg.bars.values || [])
      });
    }
    if (oldCfg?.line) {
      sList.push({
        name: oldCfg.line.name || 'Linie',
        type: newKind === 'combo' ? 'line' : undefined,
        axis: newKind === 'combo' ? 'right' : undefined,
        color: oldCfg.line.color || '#fbbf24',
        lineStyle: oldCfg.line.lineStyle,
        dashed: oldCfg.line.dashed,
        smooth: oldCfg.line.smooth,
        w: oldCfg.line.w,
        showVals: true,
        values: deepClone(oldCfg.line.values || [])
      });
    }
    if (sList.length) next.series = sList.map((x) => {
      Object.keys(x).forEach((k) => { if (x[k] === undefined) delete x[k]; });
      return x;
    });
    if (newKind === 'combo') {
      if (oldCfg?.unitBar) next.unitLeft = oldCfg.unitBar;
      if (oldCfg?.unitLine) next.unitRight = oldCfg.unitLine;
    }
    return next;
  }

  if (newKind === 'comboBarLine' && Array.isArray(oldCfg?.series) && oldCfg.series.length) {
    const oldCats = oldCfg?.labels || oldCfg?.categories || oldCfg?.axes;
    if (Array.isArray(oldCats)) next.labels = deepClone(oldCats);
    const barSer = oldCfg.series.find((s) => s?.type === 'bar' || s?.type === 'stackedBar') || oldCfg.series[0];
    const lineSer = oldCfg.series.find((s) => s !== barSer && (s?.type === 'line' || s?.type === 'area' || s?.type === 'step')) || oldCfg.series[1] || barSer;
    next.bars = { name: barSer.name || 'Balken', color: barSer.color || '#38bdf8', values: deepClone(barSer.values || []) };
    next.line = { name: lineSer.name || 'Linie', color: lineSer.color || '#fbbf24', values: deepClone(lineSer.values || []) };
    next.maxBar = Math.ceil(Math.max(...(next.bars.values || [1]).map(Number), 1) * 1.15);
    next.maxLine = Math.ceil(Math.max(...(next.line.values || [1]).map(Number), 1) * 1.2);
    return next;
  }

  if (multiSeriesKinds.has(oldKind) && multiSeriesKinds.has(newKind)) {
    const oldCats = oldCfg?.categories || oldCfg?.labels || oldCfg?.axes;
    if (Array.isArray(oldCats)) {
      if (newKind === 'stackedBar') next.categories = deepClone(oldCats);
      else if (newKind === 'radar') next.axes = deepClone(oldCats);
      else next.labels = deepClone(oldCats);
    }
    if (Array.isArray(oldCfg?.series)) {
      next.series = deepClone(oldCfg.series).map((s) => {
        if (newKind === 'combo' && !s.type) {
          s.type = oldKind === 'stackedBar' ? 'stackedBar' : ((oldKind === 'groupedBars' || oldKind === 'bar') ? 'bar' : (oldKind === 'area' ? 'area' : 'line'));
          if (!s.axis) s.axis = 'left';
        }
        return s;
      });
    }
    if (oldKind === 'lineMulti' && newKind === 'area' && oldCfg?.max != null) next.max = oldCfg.max;
    return next;
  }

  if (singlePointKinds.has(oldKind) && newKind === 'combo' && Array.isArray(oldCfg?.data)) {
    next.labels = oldCfg.data.map((d, i) => String(d?.label ?? `K${i + 1}`));
    next.series = [{
      name: oldCfg.title || 'Werte',
      type: oldKind === 'line' ? 'line' : 'bar',
      axis: 'left',
      color: '#38bdf8',
      showVals: true,
      values: oldCfg.data.map((d) => Number(d?.value ?? d?.v) || 0)
    }];
    return next;
  }

  if (singlePointKinds.has(oldKind) && newKind === 'area' && Array.isArray(oldCfg?.data)) {
    next.labels = oldCfg.data.map((d, i) => String(d?.label ?? `P${i + 1}`));
    next.series = [{
      name: oldCfg.title || 'Verlauf',
      color: '#38bdf8',
      showVals: true,
      values: oldCfg.data.map((d) => Number(d?.value ?? d?.v) || 0)
    }];
    return next;
  }

  if ((oldKind === 'hbars' && newKind === 'bullet') || (oldKind === 'bullet' && newKind === 'hbars')) {
    if (Array.isArray(oldCfg?.rows)) {
      next.rows = deepClone(oldCfg.rows).map((r) => {
        if (newKind === 'bullet') {
          const val = Number(r.v ?? r.value ?? 0);
          return {
            label: r.label || 'KPI',
            sub: r.sub || '',
            value: val,
            target: r.target ?? Math.round(val * 1.1),
            max: r.max ?? oldCfg.max ?? Math.ceil(Math.max(val, 10) * 1.25),
            color: r.color || '#38bdf8'
          };
        }
        return {
          label: r.label || 'Zeile',
          sub: r.sub || '',
          v: Number(r.value ?? r.v ?? 0),
          color: r.color || '#38bdf8'
        };
      });
    }
    return next;
  }

  if (oldKind === 'hbars' && singlePointKinds.has(newKind)) {
    // fallback handled above or below
  }
  return next;
}

const COMBO_MERGE_PALETTE = [
  'var(--chart1, #38bdf8)',
  'var(--chart2, #818cf8)',
  'var(--chart3, #34d399)',
  'var(--chart4, #fbbf24)',
  'var(--chart5, #f472b6)',
  'var(--chart6, #94a3b8)'
];

/**
 * Fuehrt zwei beliebige Chart-Modul-Konfigurationen verlustfrei in ein gemeinsames
 * modulares Kombi-Chart (`kind: 'combo'`) zusammen. Erkennt stark unterschiedliche
 * Wertebereiche automatisch und weist der zweiten Serie ggf. die rechte Y-Achse zu.
 * @param {{ kind?: string, cfg?: Object }} chartA
 * @param {{ kind?: string, cfg?: Object }} chartB
 * @returns {{ kind: 'combo', cfg: Object, legend: Array }}
 */
export function mergeChartsToCombo(chartA, chartB) {
  const kindA = chartA?.kind || 'bar';
  const kindB = chartB?.kind || 'line';
  const comboA = adaptChartConfig(kindA, chartA?.cfg || getDefaultChartConfig(kindA), 'combo');
  const comboB = adaptChartConfig(kindB, chartB?.cfg || getDefaultChartConfig(kindB), 'combo');

  const labelsA = Array.isArray(comboA.labels) && comboA.labels.length ? comboA.labels.slice() : ['A', 'B', 'C', 'D'];
  const labelsB = Array.isArray(comboB.labels) && comboB.labels.length ? comboB.labels.slice() : [];
  const mergedLabels = labelsA.length >= labelsB.length
    ? labelsA
    : [...labelsA, ...labelsB.slice(labelsA.length)];
  const nCats = mergedLabels.length;

  const seriesA = Array.isArray(comboA.series) ? deepClone(comboA.series) : [];
  const seriesB = Array.isArray(comboB.series) ? deepClone(comboB.series) : [];

  const maxAbs = (list) => {
    let m = 0;
    list.forEach((s) => {
      (s.values || []).forEach((v) => {
        const av = Math.abs(Number(v) || 0);
        if (av > m) m = av;
      });
    });
    return m;
  };
  const maxA = maxAbs(seriesA);
  const maxB = maxAbs(seriesB);
  const scaleMismatch = maxA > 0 && maxB > 0 && (maxA / maxB >= 4 || maxB / maxA >= 4);

  const usedColors = new Set();
  const pickColor = (preferred, idx) => {
    const pref = typeof preferred === 'string' && preferred.trim() ? preferred.trim() : '';
    if (pref && !usedColors.has(pref.toLowerCase())) {
      usedColors.add(pref.toLowerCase());
      return pref;
    }
    const free = COMBO_MERGE_PALETTE.find((c) => !usedColors.has(c.toLowerCase()))
      || COMBO_MERGE_PALETTE[idx % COMBO_MERGE_PALETTE.length];
    usedColors.add(free.toLowerCase());
    return free;
  };

  const normalizeValues = (vals) => {
    const arr = Array.isArray(vals) ? vals.map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)) : [];
    while (arr.length < nCats) arr.push(0);
    return arr.slice(0, nCats);
  };

  const mergedSeries = [];
  seriesA.forEach((s, i) => {
    mergedSeries.push({
      ...s,
      name: s.name || `Serie A${i + 1}`,
      type: s.type || (kindA === 'line' || kindA === 'lineMulti' ? 'line' : (kindA === 'area' ? 'area' : 'bar')),
      axis: s.axis || 'left',
      color: pickColor(s.color, mergedSeries.length),
      showVals: s.showVals !== false,
      values: normalizeValues(s.values)
    });
  });

  const aAllBars = mergedSeries.length > 0 && mergedSeries.every((s) => s.type === 'bar' || s.type === 'stackedBar');
  seriesB.forEach((s, i) => {
    let layerType = s.type || (kindB === 'bar' || kindB === 'groupedBars' ? 'bar' : (kindB === 'area' ? 'area' : 'line'));
    // Wenn Chart A bereits Balken zeigt und Chart B ein einfaches bar war, macht eine Linie oft den Vergleich klarer,
    // es sei denn, der User kombiniert bewusst 2 Balken -> wir behalten Typ bei, schalten aber bei Skalenunterschied auf Linie/Rechts.
    if (scaleMismatch && aAllBars && layerType === 'bar') layerType = 'line';
    mergedSeries.push({
      ...s,
      name: s.name || `Serie B${i + 1}`,
      type: layerType,
      axis: s.axis === 'right' || scaleMismatch ? 'right' : 'left',
      color: pickColor(s.color, mergedSeries.length),
      showVals: s.showVals !== false,
      values: normalizeValues(s.values)
    });
  });

  const titleA = comboA.title || chartA?.cfg?.title || '';
  const titleB = comboB.title || chartB?.cfg?.title || '';
  const combinedTitle = titleA && titleB && titleA !== titleB
    ? `${titleA} + ${titleB}`
    : (titleA || titleB || 'Kombiniertes Diagramm');

  const mergedCfg = {
    title: combinedTitle,
    labels: mergedLabels,
    series: mergedSeries,
    unitLeft: comboA.unitLeft || chartA?.cfg?.unit || '',
    unitRight: comboB.unitRight || (scaleMismatch ? (chartB?.cfg?.unit || comboB.unitLeft || '') : '')
  };
  return { kind: 'combo', cfg: mergedCfg, legend: [] };
}

/**
 * Returns a fresh deep-cloned default config object for any of the 13 module kinds.
 * Does not include `type` or `_editor`.
 * @param {string} kind
 * @returns {Object}
 */
export function getDefaultConfig(kind) {
  const def = MODULE_DEFAULTS[kind];
  if (!def) throw new Error('Unbekannter Modul-Typ: ' + kind);
  return deepClone(def);
}

/**
 * Computes dynamic columns, rows, and recommended canvas dimensions (px) for kpiCards.
 * Matches card count dynamically (2 cards -> 420px / 2 cols, 3 -> 630px / 3 cols, 4 -> 840px / 4 cols, etc.).
 * @param {Array|Object|null} itemsOrCfg
 * @returns {{ count: number, cols: number, rows: number, w: number, h: number }}
 */
export function getKpiCardsLayout(itemsOrCfg) {
  const items = Array.isArray(itemsOrCfg)
    ? itemsOrCfg
    : (Array.isArray(itemsOrCfg?.items) ? itemsOrCfg.items : []);
  const count = Math.max(1, items.length);
  const explicitCols = !Array.isArray(itemsOrCfg) ? itemsOrCfg?.columns : 0;
  const cols = resolveCardsColumns(count, explicitCols);
  const rows = Math.max(1, Math.ceil(count / cols));
  const widthByCols = { 1: 220, 2: 420, 3: 630, 4: 840, 5: 880, 6: 880 };
  const w = widthByCols[cols] || 840;
  const h = rows === 1 ? 120 : (rows * 120 + (rows - 1) * 12);
  return { count, cols, rows, w, h };
}

/**
 * Returns recommended initial canvas dimensions for a module kind + optional config.
 * @param {string} kind
 * @param {Object|null} [cfg]
 * @returns {{ w: number, h: number }}
 */
export function getRecommendedModuleSize(kind, cfg = null) {
  if (kind === 'kpiCards') {
    const { w, h } = getKpiCardsLayout(cfg || MODULE_DEFAULTS.kpiCards);
    return { w, h };
  }
  const base = MODULE_SIZES[kind] || { w: 400, h: 120 };
  return { w: base.w, h: base.h };
}

/**
 * Computes updated module bounds when kpiCards count or column layout changes.
 * Returns null if layout dimensions do not need updating.
 * @param {{ x?: number, y?: number, w?: number, h?: number }|null} curBounds
 * @param {Object|null} prevCfg
 * @param {Object|null} nextCfg
 * @param {number} [stageW]
 * @param {number} [stageH]
 * @returns {{ x: number, y: number, w: number, h: number }|null}
 */
export function computeNextKpiBounds(curBounds, prevCfg, nextCfg, stageW = STAGE_WIDTH, stageH = STAGE_HEIGHT) {
  if (!curBounds) return null;
  const prevLayout = getKpiCardsLayout(prevCfg);
  const nextLayout = getKpiCardsLayout(nextCfg);
  const layoutChanged = prevLayout.cols !== nextLayout.cols
    || prevLayout.rows !== nextLayout.rows
    || prevLayout.count !== nextLayout.count;
  if (!layoutChanged) return null;

  const curW = Math.max(40, Math.round(curBounds.w ?? prevLayout.w));
  const curH = Math.max(28, Math.round(curBounds.h ?? prevLayout.h));
  const curX = Math.round(curBounds.x ?? 40);
  const curY = Math.round(curBounds.y ?? 66);

  let nextW = curW;
  let nextH = curH;

  if (nextLayout.cols !== prevLayout.cols) {
    if (curW <= prevLayout.w + 60 || nextLayout.w > curW) {
      nextW = nextLayout.w;
    }
  }

  if (nextLayout.rows > prevLayout.rows) {
    nextH = Math.max(curH, nextLayout.h);
  } else if (nextLayout.rows < prevLayout.rows && curH <= prevLayout.h + 50) {
    nextH = nextLayout.h;
  }

  if (nextW === curW && nextH === curH) return null;

  const margin = 20;
  const clampedW = Math.min(stageW - margin * 2, nextW);
  const clampedH = Math.min(stageH - margin * 2, nextH);
  const nextX = Math.max(margin, Math.min(curX, stageW - clampedW - margin));
  const nextY = Math.max(margin, Math.min(curY, stageH - clampedH - margin));
  return { x: nextX, y: nextY, w: clampedW, h: clampedH };
}

/**
 * Normalizes `<font color="...">` tags produced by browser contentEditable commands
 * into `<span style="color: ...">...</span>` and strips unsafe tags or event handlers.
 * Pure string helper; safe in Node and Browser.
 * @param {string} raw
 * @returns {string}
 */
export function sanitizeRichInlineHtml(raw) {
  if (typeof raw !== 'string') return '';
  let out = raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<font\b([^>]*)color\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*)>/gi, (_m, _a, q1, q2, q3) => {
      const col = (q1 || q2 || q3 || '').trim();
      return col ? `<span style="color: ${col}">` : '<span>';
    })
    .replace(/<\/font>/gi, '</span>')
    .replace(/<\/?(div|p)(?:\s[^>]*)?>/gi, (m) => (m.startsWith('</') ? '<br>' : ''))
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  out = out.replace(/(<br>\s*)+$/i, '');
  return out.trim();
}

/**
 * Returns the active non-collapsed DOM Range inside `rootEl`, or null if no text is selected.
 * @param {HTMLElement|null} rootEl
 * @returns {Range|null}
 */
export function getSelectionRangeInElement(rootEl) {
  if (!rootEl || typeof window === 'undefined' || !window.getSelection) return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!range || range.collapsed || !rootEl.contains(range.commonAncestorContainer)) return null;
  return range;
}

function unwrapDomElement(el) {
  if (!el || !el.parentNode) return;
  const parent = el.parentNode;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  el.remove();
}

function normalizeFontTagsToSpans(rootEl) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return [];
  const created = [];
  Array.from(rootEl.querySelectorAll('font')).forEach((f) => {
    const col = f.getAttribute('color') || f.style?.color || '';
    const sp = document.createElement('span');
    if (col) sp.style.color = col;
    while (f.firstChild) sp.appendChild(f.firstChild);
    f.replaceWith(sp);
    created.push(sp);
  });
  return created;
}

function clearInlineColorOnNode(el) {
  if (!el) return;
  if (el.tagName === 'FONT') {
    el.removeAttribute('color');
    if (el.style) el.style.color = '';
  } else if (el.style) {
    el.style.color = '';
    if (!el.getAttribute('style')?.trim()) el.removeAttribute('style');
  }
  if ((el.tagName === 'SPAN' || el.tagName === 'FONT') && el.attributes.length === 0) {
    unwrapDomElement(el);
  }
}

/**
 * Applies or resets inline text color strictly on the current selection inside `rootEl`.
 * Returns true if a non-collapsed selection inside `rootEl` was formatted, else false.
 * @param {HTMLElement|null} rootEl
 * @param {string} colorVal Empty string resets inline color on the selection back to block default
 * @returns {boolean}
 */
export function applyRichSelectionColor(rootEl, colorVal) {
  const range = getSelectionRangeInElement(rootEl);
  if (!range || typeof document === 'undefined') return false;
  const sel = window.getSelection();

  if (!colorVal) {
    // 1. Wenn die Auswahl innerhalb eines einzelnen gefaerbten Vorfahren liegt und nur einen Teil umfasst, sauber aufsplitten
    let coloredAncestor = null;
    let cur = range.commonAncestorContainer;
    if (cur && cur.nodeType !== 1) cur = cur.parentElement;
    while (cur && cur !== rootEl) {
      if ((cur.style && cur.style.color) || (cur.tagName === 'FONT' && cur.hasAttribute('color'))) {
        coloredAncestor = cur;
        break;
      }
      cur = cur.parentElement;
    }

    if (coloredAncestor && (coloredAncestor.textContent || '') !== range.toString()) {
      const beforeRange = document.createRange();
      beforeRange.setStart(coloredAncestor, 0);
      beforeRange.setEnd(range.startContainer, range.startOffset);
      const afterRange = document.createRange();
      afterRange.setStart(range.endContainer, range.endOffset);
      afterRange.setEnd(coloredAncestor, coloredAncestor.childNodes.length);

      const midFrag = range.extractContents();
      const beforeFrag = beforeRange.extractContents();
      const afterFrag = afterRange.extractContents();

      Array.from(midFrag.querySelectorAll?.('font, [style*="color"]') || []).forEach(clearInlineColorOnNode);

      const frag = document.createDocumentFragment();
      if (beforeFrag.textContent || beforeFrag.firstChild) {
        const bWrap = coloredAncestor.cloneNode(false);
        bWrap.appendChild(beforeFrag);
        frag.appendChild(bWrap);
      }
      const midSpan = document.createElement('span');
      midSpan.appendChild(midFrag);
      frag.appendChild(midSpan);
      if (afterFrag.textContent || afterFrag.firstChild) {
        const aWrap = coloredAncestor.cloneNode(false);
        aWrap.appendChild(afterFrag);
        frag.appendChild(aWrap);
      }
      coloredAncestor.replaceWith(frag);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(midSpan);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      unwrapDomElement(midSpan);
      return true;
    }

    // 2. Ansonsten alle schneidenden/umfassenden gefaerbten Elemente innerhalb der Auswahl bereinigen
    Array.from(rootEl.querySelectorAll('font, [style*="color"]')).forEach((el) => {
      try {
        if (range.intersectsNode(el)) clearInlineColorOnNode(el);
      } catch (_) {}
    });
    return true;
  }

  let applied = false;
  if (typeof document.execCommand === 'function') {
    try {
      document.execCommand('styleWithCSS', false, true);
    } catch (_) {}
    try {
      applied = Boolean(document.execCommand('foreColor', false, colorVal));
    } catch (_) {
      applied = false;
    }
  }
  const replaced = normalizeFontTagsToSpans(rootEl);
  if (replaced.length && sel) {
    const r = document.createRange();
    r.selectNodeContents(replaced[replaced.length - 1]);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  if (!applied) {
    const span = document.createElement('span');
    span.style.color = colorVal;
    try {
      range.surroundContents(span);
    } catch (_) {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    }
    if (sel) {
      const r = document.createRange();
      r.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(r);
    }
  }
  return true;
}

/**
 * 12 Canva/PowerPoint-inspired slide templates returning valid ShowKit slide specs.
 * Pure data builders with zero DOM dependencies.
 * @type {Array<{ id: string, category: string, name: string, icon: string, description: string, build: () => Object }>}
 */
export const SLIDE_TEMPLATES = [
  {
    id: 'blank',
    category: 'structure',
    name: 'Leere Folie',
    icon: '□',
    description: 'Schlichte Folie mit Überschrift und Textabsatz',
    build: () => ({
      title: 'Neue Folie',
      modules: [
        {
          type: 'heading',
          text: 'Kernaussage dieser Folie',
          level: 2,
          _editor: { x: 40, y: 66, w: 880, h: 60 }
        },
        {
          type: 'paragraph',
          html: 'Hier Ihren <b>wichtigsten Text</b> oder eine kurze Zusammenfassung einfügen.',
          _editor: { x: 40, y: 142, w: 880, h: 140 }
        }
      ]
    })
  },
  {
    id: 'title',
    category: 'structure',
    name: 'Titelfolie / Kapitel',
    icon: '★',
    description: 'Zentrierte Titelfolie mit Kicker, Untertitel und Fußzeile (ohne doppelte Überschrift)',
    build: () => ({
      title: 'Präsentationstitel',
      centered: true,
      modules: [
        {
          type: 'heading',
          text: 'ÜBERBLICK · EINSTIEG',
          level: 4,
          _editor: { x: 140, y: 152, w: 680, h: 42 }
        },
        {
          type: 'paragraph',
          html: '<p class="sub">Zentrale Ergebnisse, Analyse und Ausblick auf einen Blick</p>',
          _editor: { x: 120, y: 214, w: 720, h: 96 }
        },
        {
          type: 'foot',
          html: 'Team / Autor · Datum',
          textAlign: 'center',
          _editor: { x: 140, y: 448, w: 680, h: 40 }
        }
      ]
    })
  },
  {
    id: 'kpi-dashboard',
    category: 'data',
    name: 'KPI-Dashboard',
    icon: '⊞',
    description: '4 KPI-Karten, Kombi-Diagramm (Balken + Linie) und Fußnote',
    build: () => ({
      title: 'KPI-Dashboard im Überblick',
      countUp: true,
      modules: [
        {
          type: 'kpiCards',
          items: [
            { label: 'Umsatz', value: 24800, dec: 0, unit: 'EUR', delta: 21200 },
            { label: 'Marge', value: 19.4, dec: 1, unit: '%', delta: 17.8 },
            { label: 'Aktive Kunden', value: 1420, dec: 0, delta: 1280 },
            { label: 'NPS Score', value: 64, dec: 0, delta: 58 }
          ],
          _editor: { x: 40, y: 66, w: 880, h: 110 }
        },
        {
          type: 'chart',
          kind: 'comboBarLine',
          cfg: {
            labels: ['Q1', 'Q2', 'Q3', 'Q4'],
            bars: { name: 'Umsatz', values: [18500, 20400, 22100, 24800], color: '#38bdf8' },
            line: { name: 'Marge', values: [15.2, 16.8, 18.1, 19.4], color: '#fbbf24' },
            maxBar: 28000,
            maxLine: 25,
            unitBar: 'EUR',
            unitLine: '%'
          },
          legend: [
            ['Umsatz (EUR)', '#38bdf8'],
            ['Marge (%)', '#fbbf24']
          ],
          _editor: { x: 40, y: 190, w: 880, h: 270 }
        },
        {
          type: 'foot',
          html: 'Quelle: Internes Controlling, Stand aktuelles Quartal',
          _editor: { x: 40, y: 475, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'two-col',
    category: 'structure',
    name: '2-Spalten-Vergleich',
    icon: '◫',
    description: 'Zweispaltiger Vergleich mit vorbefüllten Inhalten und Fußnote',
    build: () => ({
      title: 'Vergleich im Detail',
      modules: [
        {
          type: 'grid2',
          columns: [
            {
              title: 'Option A: Status Quo',
              modules: [
                { type: 'paragraph', html: 'Bewährte Architektur mit geringem Umstellungsaufwand im Bestand.' },
                {
                  type: 'list',
                  ordered: false,
                  items: ['Niedrige Initialkosten', 'Stabile Laufzeit', 'Begrenzte Skalierbarkeit']
                }
              ]
            },
            {
              title: 'Option B: Zielplattform',
              modules: [
                { type: 'paragraph', html: 'Modulare Cloud-Struktur für schnelleres Wachstum und Automatisierung.' },
                {
                  type: 'list',
                  ordered: false,
                  items: ['Hohe Flexibilität', 'Automatisierte Deployments', 'Messbare Effizienzgewinne']
                }
              ]
            }
          ],
          _editor: { x: 40, y: 66, w: 880, h: 392 }
        },
        {
          type: 'foot',
          html: 'Bewertung basierend auf Architektur-Review und TCO-Analyse',
          _editor: { x: 40, y: 475, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'chart-insights',
    category: 'data',
    name: 'Chart & Kernaussagen',
    icon: '◔',
    description: 'Säulendiagramm links kombiniert mit Insights-Panel rechts',
    build: () => ({
      title: 'Entwicklung & Kernaussagen',
      modules: [
        {
          type: 'chart',
          kind: 'bar',
          cfg: {
            title: 'Quartalswachstum (Index)',
            unit: 'Pkt',
            data: [
              { label: 'Q1', value: 42, color: '#38bdf8' },
              { label: 'Q2', value: 64, color: '#38bdf8' },
              { label: 'Q3', value: 58, color: '#818cf8' },
              { label: 'Q4', value: 88, color: '#34d399' }
            ]
          },
          legend: [],
          _editor: { x: 40, y: 66, w: 500, h: 384 }
        },
        {
          type: 'panel',
          title: 'Kernaussagen',
          modules: [
            { type: 'paragraph', html: '<b>Q4 markiert den Jahreshöchststand</b> durch verbesserte Conversion.' },
            {
              type: 'list',
              ordered: false,
              items: ['+38 % gegenüber Jahresbeginn', 'Stabiler Trend im Kernsegment', 'Nächster Fokus: Retention']
            }
          ],
          _editor: { x: 560, y: 66, w: 360, h: 384 }
        },
        {
          type: 'foot',
          html: 'Quelle: Produkt-Analytics und Quartalsauswertung',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'table-summary',
    category: 'data',
    name: 'Datentabelle & Fazit',
    icon: '▦',
    description: 'Strukturierte Datentabelle oben mit Fazit-Panel darunter',
    build: () => ({
      title: 'Kennzahlen-Vergleich & Fazit',
      modules: [
        {
          type: 'table',
          headers: ['Bereich', 'Ist-Wert', 'Zielwert', 'Status'],
          rows: [
            ['Vertrieb DACH', '142.000 EUR', '135.000 EUR', 'Über Plan'],
            ['Kundenservice', '94,5 %', '92,0 %', 'Im Ziel'],
            ['Produktentwicklung', '18 Releases', '20 Releases', 'Auf Kurs']
          ],
          _editor: { x: 40, y: 66, w: 880, h: 210 }
        },
        {
          type: 'panel',
          title: 'Management-Fazit',
          modules: [
            { type: 'paragraph', html: 'Alle Kernbereiche liefern solide Ergebnisse; zwei Maßnahmen sichern das Q4-Ziel:' },
            {
              type: 'list',
              ordered: true,
              items: ['Release-Kadenz im letzten Sprint stabilisieren', 'Best-Practice-Prozesse aus DACH skalieren']
            }
          ],
          _editor: { x: 40, y: 292, w: 880, h: 162 }
        },
        {
          type: 'foot',
          html: 'Datenstand: Monatsabschluss, alle Angaben vorläufig',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'architecture',
    category: 'strategy',
    name: 'Architektur & Prozess',
    icon: '▁▃▆',
    description: 'Reifegrad-Treppe, Ressourcen-Stapelzeile und Legende',
    build: () => ({
      title: 'Architektur & Reifegrad',
      modules: [
        {
          type: 'staircase',
          title: 'Implementierungsfortschritt nach Phase',
          steps: [
            ['1. Analyse & Design', 100],
            ['2. Kern-Plattform', 80],
            ['3. Integrationen', 55],
            ['4. Rollout & Betrieb', 30]
          ],
          color: '#38bdf8',
          total: 100,
          _editor: { x: 40, y: 66, w: 880, h: 230 }
        },
        {
          type: 'stackRow',
          name: 'Aufwandsverteilung',
          parts: [
            { nm: 'Backend & API', v: 45, color: '#38bdf8' },
            { nm: 'Frontend & UX', v: 30, color: '#34d399' },
            { nm: 'QA & DevOps', v: 25, color: '#c084fc' }
          ],
          total: 100,
          _editor: { x: 40, y: 314, w: 880, h: 70 }
        },
        {
          type: 'stackLegend',
          segs: [
            { n: 'Backend & API (45 %)', v: 45, c: '#38bdf8' },
            { n: 'Frontend & UX (30 %)', v: 30, c: '#34d399' },
            { n: 'QA & DevOps (25 %)', v: 25, c: '#c084fc' }
          ],
          _editor: { x: 40, y: 404, w: 880, h: 60 }
        }
      ]
    })
  },
  {
    id: 'executive-summary',
    category: 'strategy',
    name: 'Executive Summary (3 Säulen)',
    icon: 'Ⅲ',
    description: 'Leitaussage oben mit 3 parallelen Strategie-Säulen und Fußnote',
    build: () => ({
      title: 'Executive Summary',
      modules: [
        {
          type: 'paragraph',
          html: '<b>Kernergebnis:</b> Die Transformation liegt im Zeitplan und liefert ab Q3 wiederkehrende Effizienzgewinne.',
          _editor: { x: 40, y: 66, w: 880, h: 54 }
        },
        {
          type: 'panel',
          title: '1. Fokus & Strategie',
          modules: [
            { type: 'paragraph', html: 'Standardisierung der Kernprozesse über alle Standorte.' },
            { type: 'list', ordered: false, items: ['Einheitliche Datenbasis', 'Klare Governance', 'Schnelles Onboarding'] }
          ],
          _editor: { x: 40, y: 136, w: 280, h: 318 }
        },
        {
          type: 'panel',
          title: '2. Erreichte Meilensteine',
          modules: [
            { type: 'paragraph', html: 'Operative Stabilität und erste Einsparungen realisiert.' },
            { type: 'list', ordered: false, items: ['Pilotphase abgeschlossen', '99,9 % Verfügbarkeit', '+22 % Durchsatz'] }
          ],
          _editor: { x: 340, y: 136, w: 280, h: 318 }
        },
        {
          type: 'panel',
          title: '3. Nächste Entscheidungen',
          modules: [
            { type: 'paragraph', html: 'Freigabe für den internationalen Rollout im kommenden Quartal.' },
            { type: 'list', ordered: true, items: ['Budgetfreigabe Welle 2', 'Schulungsplan aktivieren', 'Go-Live Monitoring'] }
          ],
          _editor: { x: 640, y: 136, w: 280, h: 318 }
        },
        {
          type: 'foot',
          html: 'Vorstandsvorlage | Zusammenfassung der Projektleitung',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'donut-breakdown',
    category: 'data',
    name: 'Budget- & Umsatz-Split (Donut)',
    icon: '◎',
    description: 'Donut-Diagramm links mit Schwerpunkt-Analyse und KPI-Karten rechts',
    build: () => ({
      title: 'Budget- & Umsatzverteilung',
      countUp: true,
      modules: [
        {
          type: 'chart',
          kind: 'donut',
          cfg: {
            title: 'Anteil nach Geschäftsbereich',
            centerLabel: '100%',
            centerSub: 'Gesamtvolumen',
            data: [
              { label: 'Cloud & SaaS', value: 45, color: '#38bdf8' },
              { label: 'Enterprise', value: 30, color: '#34d399' },
              { label: 'Services', value: 15, color: '#fbbf24' },
              { label: 'Partner', value: 10, color: '#c084fc' }
            ]
          },
          legend: [],
          _editor: { x: 40, y: 66, w: 450, h: 388 }
        },
        {
          type: 'kpiCards',
          items: [
            { label: 'Wachstumstreiber', value: 45, dec: 0, unit: '% Cloud', delta: 36 },
            { label: 'Wiederkehrend', value: 75, dec: 0, unit: '% ARR', delta: 68 }
          ],
          _editor: { x: 510, y: 66, w: 410, h: 118 }
        },
        {
          type: 'panel',
          title: 'Wichtigste Verschiebungen',
          modules: [
            { type: 'paragraph', html: 'Der Bereich <b>Cloud & SaaS</b> wächst überproportional und trägt fast die Hälfte des Volumens.' },
            { type: 'list', ordered: false, items: ['Höhere Skaleneffekte im Betrieb', 'Ausbau des Partner-Ökosystems', 'Rückgang einmaliger Projektkosten'] }
          ],
          _editor: { x: 510, y: 200, w: 410, h: 254 }
        },
        {
          type: 'foot',
          html: 'Quelle: Finanzbericht & Segmentrechnung',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'roadmap-timeline',
    category: 'strategy',
    name: 'Roadmap & Meilensteine (Q1-Q4)',
    icon: '↦',
    description: '4 Quartals-Spalten nebeneinander mit Fortschritts-Leiste darunter',
    build: () => ({
      title: 'Produkt- & Projekt-Roadmap',
      modules: [
        {
          type: 'panel',
          title: 'Q1 | Fundament',
          modules: [
            { type: 'paragraph', html: '<b>Architektur & Setup</b>' },
            { type: 'list', ordered: false, items: ['Design-System', 'API-Spezifikation', 'Basis-Security'] }
          ],
          _editor: { x: 40, y: 66, w: 208, h: 276 }
        },
        {
          type: 'panel',
          title: 'Q2 | Beta-Launch',
          modules: [
            { type: 'paragraph', html: '<b>Pilotkunden-Start</b>' },
            { type: 'list', ordered: false, items: ['Kern-Workflows live', 'Feedback-Schleife', 'Reporting v1'] }
          ],
          _editor: { x: 264, y: 66, w: 208, h: 276 }
        },
        {
          type: 'panel',
          title: 'Q3 | Skalierung',
          modules: [
            { type: 'paragraph', html: '<b>Automatisierung</b>' },
            { type: 'list', ordered: false, items: ['Self-Service Portal', 'Multi-Mandanten', 'Performance-Tuning'] }
          ],
          _editor: { x: 488, y: 66, w: 208, h: 276 }
        },
        {
          type: 'panel',
          title: 'Q4 | Enterprise',
          modules: [
            { type: 'paragraph', html: '<b>Voll-Rollout</b>' },
            { type: 'list', ordered: false, items: ['SSO & Audit-Logs', 'SLA 99,95 %', 'Internationalisierung'] }
          ],
          _editor: { x: 712, y: 66, w: 208, h: 276 }
        },
        {
          type: 'stackRow',
          name: 'Kapazitätsfokus im Jahresverlauf',
          parts: [
            { nm: 'Plattform-Kern', v: 40, color: '#38bdf8' },
            { nm: 'Kunden-Features', v: 35, color: '#34d399' },
            { nm: 'Enterprise & Compliance', v: 25, color: '#fbbf24' }
          ],
          total: 100,
          _editor: { x: 40, y: 360, w: 880, h: 90 }
        },
        {
          type: 'foot',
          html: 'Roadmap-Stand: Quartalsplanung Produkt & Engineering',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'quote-spotlight',
    category: 'structure',
    name: 'Key Statement & Callout',
    icon: '❝',
    description: 'Prägnantes Zitat- oder Leitbild-Panel mit Wirkungs-KPIs daneben',
    build: () => ({
      title: 'Kundenstimme & Wirkung',
      countUp: true,
      modules: [
        {
          type: 'panel',
          title: 'Key Statement',
          modules: [
            {
              type: 'paragraph',
              html: '<b>„Mit der neuen Plattform haben wir unsere Abstimmungszyklen halbiert und liefern Ergebnisse in Echtzeit.“</b>',
              fontSize: 22
            },
            {
              type: 'paragraph',
              html: 'Bereichsleitung Strategie & Operations'
            }
          ],
          _editor: { x: 40, y: 66, w: 530, h: 388 }
        },
        {
          type: 'kpiCards',
          items: [
            { label: 'Zeitersparnis', value: 50, dec: 0, unit: '%', delta: 25 },
            { label: 'Zufriedenheit', value: 4.8, dec: 1, unit: '/ 5' }
          ],
          _editor: { x: 590, y: 66, w: 330, h: 120 }
        },
        {
          type: 'panel',
          title: 'Erfolgsfaktoren',
          modules: [
            {
              type: 'list',
              ordered: false,
              items: [
                'Direkte Live-Bearbeitung ohne Medienbruch',
                'Konsistente Vorlagen für alle Teams',
                'Versionssicherheit durch Git-Snapshots'
              ]
            }
          ],
          _editor: { x: 590, y: 202, w: 330, h: 252 }
        },
        {
          type: 'foot',
          html: 'Referenzbericht aus dem Pilotprogramm',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'gauge-health',
    category: 'data',
    name: 'Projekt-Status & Health-Check',
    icon: '◕',
    description: 'Gauge-Fortschrittsanzeige, KPI-Kurzstatus und Maßnahmen-Tabelle',
    build: () => ({
      title: 'Projekt-Status & Risiko-Radar',
      countUp: true,
      modules: [
        {
          type: 'chart',
          kind: 'gauge',
          cfg: {
            value: 78,
            max: 100,
            unit: '%',
            label: 'Gesamt-Zielerreichung',
            color: '#34d399'
          },
          legend: [],
          _editor: { x: 40, y: 66, w: 340, h: 234 }
        },
        {
          type: 'panel',
          title: 'Ampel-Einschätzung',
          modules: [
            { type: 'paragraph', html: 'Gesamtstatus <b>Grün-Gelb (78 %)</b>: Kritischer Pfad ist abgesichert.' }
          ],
          _editor: { x: 40, y: 316, w: 340, h: 138 }
        },
        {
          type: 'kpiCards',
          items: [
            { label: 'Meilensteine erledigt', value: 14, dec: 0, unit: 'von 18' },
            { label: 'Offene Risiken', value: 2, dec: 0, unit: 'in Klärung' }
          ],
          _editor: { x: 400, y: 66, w: 520, h: 114 }
        },
        {
          type: 'table',
          headers: ['Teilprojekt', 'Verantwortung', 'Status', 'Nächste Maßnahme'],
          rows: [
            ['Kernplattform', 'Engineering', 'Im Plan', 'Release-Kandidat abnehmen'],
            ['Datenmigration', 'Data Team', 'Fokus', 'Generalprobe am Freitag'],
            ['Rollout & Training', 'Enablement', 'Im Plan', 'Schulungsunterlagen finalisieren']
          ],
          _editor: { x: 400, y: 196, w: 520, h: 258 }
        },
        {
          type: 'foot',
          html: 'Lenkungsausschuss | Statusbericht aktuelle Kalenderwoche',
          _editor: { x: 40, y: 470, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'agenda-auto',
    category: 'structure',
    name: 'Auto-Inhaltsverzeichnis & Agenda',
    icon: '📑',
    description: 'Dynamische Kapitel-Agenda aus dem Deck plus Fokus-Callout und Themen-Tags',
    build: () => ({
      title: 'Agenda & Überblick',
      modules: [
        {
          type: 'agenda',
          mode: 'auto',
          title: 'Automatisch synchronisierte Kapitel',
          columns: 1,
          includeSlides: true,
          showActive: true,
          items: [
            { title: 'Ausgangslage', meta: '01', detail: 'Markt & Problemstellung' },
            { title: 'Lösung', meta: '02', detail: 'Architektur & Live-Demo' },
            { title: 'Nächste Schritte', meta: '03', detail: 'Roadmap & Pilotstart' }
          ],
          _editor: { x: 40, y: 66, w: 580, h: 388 }
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'Live-Synchronisation',
          text: 'Dieser Block übernimmt Kapitelnamen, Folienzahl und aktiven Abschnitt automatisch aus Ihrem Deck.',
          _editor: { x: 640, y: 66, w: 280, h: 170 }
        },
        {
          type: 'tags',
          title: 'Session-Fokus',
          style: 'pill',
          items: [
            { label: '45 Min.', sub: 'Dauer', tone: 'blue' },
            { label: 'Live-Demo', sub: 'Q&A', tone: 'green' },
            { label: 'Entscheidung', sub: 'Ziel', tone: 'purple' }
          ],
          _editor: { x: 640, y: 252, w: 280, h: 202 }
        },
        {
          type: 'foot',
          html: 'Hinweis: Im Modus "Semi-Auto" können Zeiten und Details zusätzlich pro Kapitel editiert werden',
          _editor: { x: 40, y: 472, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'problem-solution',
    category: 'strategy',
    name: 'Problem vs. Lösung (Vorher/Nachher)',
    icon: '⚖',
    description: 'Gegenüberstellung von Status quo und Zielbild mit hervorgehobener Lösungsseite',
    build: () => ({
      title: 'Ausgangslage vs. Zielbild',
      modules: [
        {
          type: 'compare',
          leftTitle: 'Heute: Fragmentierte Prozesse',
          leftTone: 'negative',
          leftItems: [
            'Manuelles Kopieren über E-Mails und Einzeldokumente',
            'Veraltete Zahlen bei Rückfragen im Meeting',
            'Inkonsistente Foliendesigns zwischen Teams'
          ],
          rightTitle: 'Zielbild: Einheitliche Plattform',
          rightTone: 'positive',
          rightItems: [
            'Eine Datenquelle für alle Reports und Pitches',
            'Interaktive Szenarien und Live-Updates im Termin',
            'Freigegebene Brand-Themes auf Knopfdruck'
          ],
          highlightSide: 'right',
          _editor: { x: 40, y: 66, w: 880, h: 292 }
        },
        {
          type: 'callout',
          variant: 'success',
          title: 'Direkter Mehrwert ab Tag 1',
          text: 'Durch den Wegfall manueller Abstimmungsschleifen spart das Team durchschnittlich 6 Stunden pro Woche.',
          _editor: { x: 40, y: 374, w: 880, h: 92 }
        },
        {
          type: 'foot',
          html: 'Vorher-Nachher-Analyse | Interne Prozessbewertung',
          _editor: { x: 40, y: 476, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'testimonial-quote',
    category: 'strategy',
    name: 'Kundenstimme & Social Proof',
    icon: '❞',
    description: 'Prominentes Testimonial-Zitat mit Kennzahlen und vertrauten Partner-Badges',
    build: () => ({
      title: 'Stimmen aus der Praxis',
      countUp: true,
      modules: [
        {
          type: 'quote',
          style: 'card',
          text: 'Wir bereiten unsere Executive Reviews jetzt in einem Drittel der Zeit vor und können Rückfragen direkt live am Zahlenmodell beantworten.',
          author: 'Dr. Lena Hartmann',
          role: 'VP Operations · Beispiel AG',
          _editor: { x: 40, y: 66, w: 560, h: 266 }
        },
        {
          type: 'kpiCards',
          items: [
            { label: 'Vorbereitungszeit', value: 65, dec: 0, unit: '% weniger', delta: 40 },
            { label: 'Team-Akzeptanz', value: 94, dec: 0, unit: '%', delta: 12 }
          ],
          _editor: { x: 620, y: 66, w: 300, h: 266 }
        },
        {
          type: 'tags',
          title: 'Vertraut von Partnern & Teams',
          style: 'outline',
          items: [
            { label: 'FinTech Nord', sub: 'Enterprise', tone: 'blue' },
            { label: 'MedCore Group', sub: '120 Sitze', tone: 'green' },
            { label: 'Logistik24', sub: 'Rollout Q2', tone: 'purple' },
            { label: 'AlphaCloud', sub: 'ISO-konform', tone: 'neutral' }
          ],
          _editor: { x: 40, y: 348, w: 880, h: 114 }
        },
        {
          type: 'foot',
          html: 'Kundenbefragung nach 6 Monaten produktiver Nutzung',
          _editor: { x: 40, y: 474, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'pricing-tiers',
    category: 'strategy',
    name: 'Preise & Pakete (3 Stufen)',
    icon: '💎',
    description: 'Dreistufiger Paketvergleich mit Empfehlung und Hinweis-Box für Rollout',
    build: () => ({
      title: 'Pakete & Konditionen',
      modules: [
        {
          type: 'pricing',
          tiers: [
            {
              name: 'Starter',
              price: '€ 0',
              period: 'pro Monat',
              badge: '',
              featured: false,
              cta: 'Kostenlos testen',
              features: ['Bis 3 Präsentationen', 'Alle Basis-Module', 'HTML & JSON Export']
            },
            {
              name: 'Business Pro',
              price: '€ 29',
              period: 'pro Nutzer / Monat',
              badge: 'Empfohlen',
              featured: true,
              cta: 'Pilot starten',
              features: ['Unbegrenzte Decks', 'Eigene Brand-Themes & Logos', 'Auto-Agenda & Live-Notizen']
            },
            {
              name: 'Enterprise',
              price: 'Individuell',
              period: 'ab 25 Sitzen',
              badge: '',
              featured: false,
              cta: 'Angebot anfordern',
              features: ['SSO & zentrale Templates', 'Dediziertes Onboarding', 'Self-Hosting / On-Premise']
            }
          ],
          _editor: { x: 40, y: 66, w: 880, h: 332 }
        },
        {
          type: 'callout',
          variant: 'tip',
          title: 'Pilotprogramm: 30 Tage unverbindlich testen',
          text: 'Inklusive Vorlagen-Setup für Ihr Team und Übernahme bestehender Markenfarben.',
          _editor: { x: 40, y: 412, w: 880, h: 98 }
        }
      ]
    })
  },
  {
    id: 'sales-funnel',
    category: 'data',
    name: 'Conversion-Funnel & Zielmetriken',
    icon: '▽',
    description: 'Mehrstufiger Sales-Funnel mit Quoten, KPI-Karten und Handlungsempfehlung',
    build: () => ({
      title: 'Pipeline & Conversion Funnel',
      countUp: true,
      modules: [
        {
          type: 'funnel',
          title: 'Q3 Neukunden-Pipeline',
          showRates: true,
          steps: [
            { label: 'Reichweite / Besucher', value: 12000, unit: '', color: '#38bdf8' },
            { label: 'Qualifizierte Leads', value: 2880, unit: '', color: '#818cf8' },
            { label: 'Durchgeführte Demos', value: 740, unit: '', color: '#c084fc' },
            { label: 'Abgeschlossene Verträge', value: 222, unit: '', color: '#34d399' }
          ],
          _editor: { x: 40, y: 66, w: 580, h: 388 }
        },
        {
          type: 'kpiCards',
          items: [
            { label: 'Lead-to-Win', value: 1.85, dec: 2, unit: '%', delta: 0.4 },
            { label: 'Ø Dealgröße', value: 18.4, dec: 1, unit: 'k EUR', delta: 2.1 }
          ],
          _editor: { x: 640, y: 66, w: 280, h: 212 }
        },
        {
          type: 'callout',
          variant: 'success',
          title: 'Größter Hebel: Demo-Quote',
          text: 'Interaktive Produkt-Demos erhöhen den Abschluss von Qualifiziert auf Kunde um +30%.',
          _editor: { x: 640, y: 294, w: 280, h: 160 }
        },
        {
          type: 'foot',
          html: 'CRM-Auswertung Q3 | Stand Monatsende',
          _editor: { x: 40, y: 472, w: 880, h: 40 }
        }
      ]
    })
  },
  {
    id: 'geschaeftsverlauf-5kpi',
    category: 'data',
    name: 'Geschäftsverlauf (5 KPIs + Trend)',
    icon: '📈',
    description: '5 kompakte Kennzahlen in einer Zeile plus Perioden-Kombi-Chart mit Entscheidungs-Pins',
    build: () => ({
      title: 'Geschäftsverlauf: Strategie & 5 Kernkennzahlen',
      countUp: true,
      modules: [
        {
          type: 'kpiCards',
          columns: 5,
          items: [
            { label: 'Umsatz P6', value: 84.2, dec: 1, unit: 'Mio.', delta: 24.5, deltaUnit: '%' },
            { label: 'EBIT-Marge', value: 14.8, dec: 1, unit: '%', delta: 3.6, deltaUnit: 'pp' },
            { label: 'Aktienkurs', value: 248, dec: 0, unit: 'EUR', delta: 42.0, deltaUnit: '%' },
            { label: 'Marktanteil', value: 28.4, dec: 1, unit: '%', delta: 5.2, deltaUnit: 'pp' },
            { label: 'F&E-Quote', value: 7.5, dec: 1, unit: '%', delta: 1.5, deltaUnit: 'pp' }
          ],
          _editor: { x: 40, y: 68, w: 880, h: 112 }
        },
        {
          type: 'chart',
          kind: 'combo',
          cfg: {
            labels: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'],
            unitLeft: 'Mio.',
            unitRight: 'EUR',
            series: [
              { name: 'Umsatz', type: 'bar', axis: 'left', color: '#38bdf8', values: [58, 63, 69, 75, 79, 84.2], showVals: true },
              { name: 'Aktienkurs', type: 'line', axis: 'right', color: '#34d399', values: [175, 184, 198, 214, 232, 248], showVals: true, smooth: true }
            ],
            annotations: [
              { axis: 'x', at: 'P3', label: 'Werk 2 + F&E-Boost', color: '#fbbf24' },
              { axis: 'x', at: 'P5', label: 'Schuldentilgung', color: '#c084fc' },
              { axis: 'y', value: 70, label: 'Branchenschnitt Umsatz', color: '#94a3b8' }
            ]
          },
          _editor: { x: 40, y: 192, w: 880, h: 274 }
        },
        {
          type: 'foot',
          html: 'Qualitätsführerschaft konsequent umgesetzt: Hohe F&E-Investitionen zahlen sich ab Periode 3 aus.',
          _editor: { x: 40, y: 476, w: 880, h: 38 }
        }
      ]
    })
  },
  {
    id: 'wettbewerb-matrix',
    category: 'data',
    name: 'Wettbewerbs-Vergleich & Positionierung',
    icon: '◎',
    description: '2x2-Positionierungs-Matrix mit eigenem Highlight-Ring plus Wettbewerbs-Tabelle mit Auto-Badges',
    build: () => ({
      title: 'Wettbewerbsanalyse: Positionierung & Vergleich',
      modules: [
        {
          type: 'chart',
          kind: 'bubble',
          cfg: {
            title: 'Marktpositionierung (Preis vs. Technologie)',
            xLabel: 'Preisniveau (Index)',
            yLabel: 'Technologie-Index',
            quadrants: {
              xMid: 100,
              yMid: 105,
              tl: 'Preis-Leistungs-Sieger',
              tr: 'Premium-Führer',
              bl: 'Preisführer',
              br: 'Überteuert'
            },
            items: [
              { label: 'Unser Unternehmen', x: 112, y: 122, size: 28, color: '#38bdf8', highlight: true },
              { label: 'Wettbewerber B', x: 106, y: 110, size: 24, color: '#c084fc' },
              { label: 'Wettbewerber C', x: 90, y: 98, size: 22, color: '#fbbf24' },
              { label: 'Wettbewerber D', x: 84, y: 92, size: 15, color: '#f87171' }
            ]
          },
          _editor: { x: 40, y: 68, w: 460, h: 392 }
        },
        {
          type: 'table',
          headers: ['Unternehmen', 'Umsatz', 'EBIT', 'Kurs-Delta', 'Status'],
          rows: [
            ['Unser Unternehmen', '84,2 Mio.', '14,8 %', '+42 %', '✓ Marktführer'],
            ['Wettbewerber B', '76,5 Mio.', '11,2 %', '+19 %', '✓ Solide'],
            ['Wettbewerber C', '68,0 Mio.', '7,4 %', '-4 %', '✗ Preisdruck'],
            ['Wettbewerber D', '54,1 Mio.', '3,1 %', '-18 %', '✗ Lagerstau']
          ],
          highlightRow: 0,
          autoBadges: true,
          compact: true,
          _editor: { x: 516, y: 68, w: 404, h: 256 }
        },
        {
          type: 'callout',
          variant: 'info',
          title: 'Auswirkung auf unser Unternehmen',
          text: 'Aggressive Preissenkungen von C & D schmälerten deren Marge, während wir im Premium-Segment Marktanteile gewannen.',
          _editor: { x: 516, y: 336, w: 404, h: 124 }
        },
        {
          type: 'foot',
          html: 'Wettbewerbsvergleich Periode 6 | Quelle: Planspiel-Marktbericht',
          _editor: { x: 40, y: 474, w: 880, h: 38 }
        }
      ]
    })
  },
  {
    id: 'bilanz-analyse',
    category: 'data',
    name: 'Bilanzanalyse (Aktiva / Passiva)',
    icon: '⚖️',
    description: 'Proportionale Aktiva/Passiva Bilanz-Waage (oder T-Konto) mit 5 hervorgehobenen Kernpositionen & Kennzahlen',
    build: () => ({
      title: 'Bilanzanalyse: 5 Kernpositionen im Fokus',
      modules: [
        {
          type: 'balanceSheet',
          title: 'Bilanz Periode 6 (Aktiva vs. Passiva)',
          unit: 'Mio. EUR',
          mode: 'bars',
          aktivaTitle: 'Aktiva',
          passivaTitle: 'Passiva',
          aktiva: [
            { label: 'Anlagevermögen', value: 42.5, delta: '+18 %', highlight: true, note: 'Werkserweiterung P3', color: '#38bdf8' },
            { label: 'Vorräte', value: 11.2, delta: '-12 %', highlight: true, note: 'Lagerabbau P4-P6', color: '#60a5fa' },
            { label: 'Forderungen', value: 9.8, delta: '+4 %', highlight: false, note: '', color: '#818cf8' },
            { label: 'Liquide Mittel', value: 14.5, delta: '+45 %', highlight: true, note: 'Starker Free Cashflow', color: '#34d399' }
          ],
          passiva: [
            { label: 'Eigenkapital', value: 46.8, delta: '+24 %', highlight: true, note: 'Thesaurierte Gewinne', color: '#34d399' },
            { label: 'Rückstellungen', value: 7.2, delta: '+3 %', highlight: false, note: '', color: '#fbbf24' },
            { label: 'Bankverbindlichkeiten', value: 18.0, delta: '-20 %', highlight: true, note: 'Tilgung P5 reduziert Zinsen', color: '#f87171' },
            { label: 'Sonstige Verb.', value: 6.0, delta: '-5 %', highlight: false, note: '', color: '#94a3b8' }
          ],
          ratios: [
            { label: 'Bilanzsumme', value: '78,0 Mio. EUR', tone: 'blue' },
            { label: 'EK-Quote', value: '60,0 %', tone: 'green' },
            { label: 'Anlagendeckung I', value: '110 %', tone: 'green' },
            { label: 'Liquidität 1. Grades', value: '60,4 %', tone: 'blue' }
          ],
          _editor: { x: 40, y: 68, w: 880, h: 392 }
        },
        {
          type: 'foot',
          html: '★ 5 analysierte Kernpositionen: Anlagevermögen, Vorräte, Liquide Mittel, Eigenkapital & Bankverbindlichkeiten.',
          _editor: { x: 40, y: 474, w: 880, h: 38 }
        }
      ]
    })
  },
  {
    id: 'massnahmen-3',
    category: 'strategy',
    name: '3 Maßnahmen / Ausblick',
    icon: '🏛',
    description: '3 ausführliche strategische Maßnahmen-Karten mit Impact-Badge, Begründung und erwartetem Effekt',
    build: () => ({
      title: 'Ausblick: 3 Maßnahmen zur Steigerung des Aktienkurses',
      modules: [
        {
          type: 'pillars',
          columns: 3,
          items: [
            {
              num: '01',
              title: 'F&E-Offensive Premium-Linie',
              badge: 'Hoher Kurshebel',
              tone: 'blue',
              summary: 'Ausbau der Technologieführerschaft sichert höhere Zahlungsbereitschaft und stabile Bruttomargen.',
              bullets: ['+4 % Technologie-Index je Periode', 'Schutz vor Preiskampf im Massenmarkt'],
              metric: 'Effekt: +8 bis +12 % Aktienkurs'
            },
            {
              num: '02',
              title: 'Fertigung automatisieren',
              badge: 'EBIT +2,5 pp',
              tone: 'green',
              summary: 'Ersatz veralteter Anlagen senkt Stückkosten und eliminiert teure Überstundenzuschläge dauerhaft.',
              bullets: ['Stückkosten -9 % ab nächster Periode', 'Optimale Auslastung von 94 %'],
              metric: 'Effekt: +3,2 Mio. EUR EBIT p.a.'
            },
            {
              num: '03',
              title: 'Dividende & Schuldenabbau',
              badge: 'Investoren-Vertrauen',
              tone: 'purple',
              summary: 'Verlässliche Ausschüttungsquote und weitere Tilgung steigern Attraktivität am Kapitalmarkt.',
              bullets: ['35 % Ausschüttung aus Free Cashflow', 'EK-Quote bleibt stabil über 55 %'],
              metric: 'Effekt: Rating AAA & niedrigere Zinsen'
            }
          ],
          _editor: { x: 40, y: 68, w: 880, h: 334 }
        },
        {
          type: 'callout',
          variant: 'tip',
          title: 'Umsetzungs-Fazit',
          text: 'Alle drei Maßnahmen sind vollständig aus dem laufenden Cashflow finanzierbar und erhöhen den Unternehmenswert nachhaltig.',
          _editor: { x: 40, y: 414, w: 880, h: 98 }
        }
      ]
    })
  },
  {
    id: 'diagram-flow',
    name: 'Prozess & Ablauf',
    icon: '🔀',
    description: 'Ablaufdiagramm mit Entscheidungspunkt und Begleittext',
    build() {
      return {
        title: 'Entscheidungs- & Wertschöpfungsprozess',
        notes: '### Ablauf\n- Klarer Entscheidungsbaum von Analyse bis Umsetzung',
        modules: [
          {
            type: 'diagram',
            ...getDefaultConfig('diagram'),
            _editor: { x: 40, y: 92, w: 880, h: 320 }
          },
          {
            type: 'foot',
            html: 'Quelle: Interne Prozessanalyse',
            _editor: { x: 40, y: 472, w: 880, h: 36 }
          }
        ]
      };
    }
  },
  {
    id: 'formula-kpi',
    name: 'Kennzahl & Formel',
    icon: '∑',
    description: 'Strukturierte Formel-Herleitung mit Variablen-Legende',
    build() {
      return {
        title: 'Kennzahlen-Herleitung',
        notes: '### Formel\n- Herleitung und Ergebnis kurz erläutern',
        modules: [
          {
            type: 'formula',
            ...getDefaultConfig('formula'),
            _editor: { x: 80, y: 110, w: 800, h: 270 }
          }
        ]
      };
    }
  },
  {
    id: 'swot-matrix',
    name: 'SWOT / 2×2-Matrix',
    icon: '⊞',
    description: 'Vier Quadranten für SWOT, BCG, Eisenhower oder Risiko',
    build() {
      return {
        title: 'Strategische 2×2-Analyse',
        notes: '### Matrix\n- Stärken gegen Chancen und Risiken abwägen',
        modules: [
          {
            type: 'matrix',
            ...getDefaultConfig('matrix'),
            _editor: { x: 40, y: 84, w: 880, h: 406 }
          }
        ]
      };
    }
  }
];

/**
 * Creates a fresh deep-cloned slide specification from one of `SLIDE_TEMPLATES`.
 * Falls back to `'blank'` if `templateId` is unknown.
 * @param {string} [templateId='blank']
 * @returns {{ title: string, centered?: boolean, countUp?: boolean, modules: Array<Object> }}
 */
export function createSlideFromTemplate(templateId = 'blank') {
  const tpl = SLIDE_TEMPLATES.find((t) => t.id === templateId) || SLIDE_TEMPLATES[0];
  return deepClone(tpl.build());
}

/**
 * Curated presentation color themes selectable on the Studio Start Screen.
 * @type {Array<{ id: string, name: string, description: string, theme: Record<string, string> }>}
 */
export const DECK_THEMES = [
  {
    id: 'midnight',
    name: 'Midnight Dark',
    description: 'Tiefes Marineblau mit klarem Cyan-Akzent (ShowKit Standard)',
    theme: {
      bg: '#070d1a',
      panel: '#0f172a',
      panel2: '#141f36',
      line: '#22304d',
      txt: '#e6edf7',
      mut: '#93a4bf',
      blue: '#38bdf8',
      green: '#34d399',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#f87171',
      purple: '#c084fc',
      slate: '#64748b',
      accentInk: '#04121f',
      chart1: '#38bdf8',
      chart2: '#818cf8',
      chart3: '#34d399',
      chart4: '#fbbf24',
      chart5: '#f472b6',
      chart6: '#94a3b8'
    }
  },
  {
    id: 'sayt',
    name: 'SAYT Monochrome',
    description: 'Reines Architektur-Weiss mit Logo-Schwarz, Anthrazit und Mittelgrau',
    theme: {
      bg: '#ffffff',
      panel: '#f5f6f7',
      panel2: '#ebedf0',
      line: '#d2d5db',
      txt: '#09090b',
      mut: '#52555a',
      blue: '#111315',
      green: '#15803d',
      lime: '#65a30d',
      amber: '#b45309',
      red: '#b91c1c',
      purple: '#46484b',
      slate: '#8c8e90',
      accentInk: '#ffffff',
      chart1: '#111315',
      chart2: '#3f434a',
      chart3: '#6b7280',
      chart4: '#9ca3af',
      chart5: '#cbd5e1',
      chart6: '#1e293b'
    }
  },
  {
    id: 'arctic',
    name: 'Clean Light',
    description: 'Helles Business-Design fuer Tageslicht & Ausdrucke',
    theme: {
      bg: '#f8fafc',
      panel: '#ffffff',
      panel2: '#f1f5f9',
      line: '#cbd5e1',
      txt: '#0f172a',
      mut: '#475569',
      blue: '#0284c7',
      green: '#059669',
      lime: '#65a30d',
      amber: '#d97706',
      red: '#dc2626',
      purple: '#7c3aed',
      slate: '#64748b',
      accentInk: '#ffffff',
      chart1: '#0284c7',
      chart2: '#2563eb',
      chart3: '#0d9488',
      chart4: '#6366f1',
      chart5: '#64748b',
      chart6: '#0369a1'
    }
  },
  {
    id: 'nordic',
    name: 'Nordic Paper',
    description: 'Warmes Editorial-Papier mit tiefem Petroleum-Teal',
    theme: {
      bg: '#faf7f2',
      panel: '#f2ece1',
      panel2: '#e8e0d1',
      line: '#d6ccb9',
      txt: '#1c242b',
      mut: '#5c6670',
      blue: '#0f766e',
      green: '#15803d',
      lime: '#4d7c0f',
      amber: '#b45309',
      red: '#be123c',
      purple: '#475569',
      slate: '#64748b',
      accentInk: '#ffffff',
      chart1: '#0f766e',
      chart2: '#1e3a5f',
      chart3: '#334155',
      chart4: '#854d0e',
      chart5: '#64748b',
      chart6: '#115e59'
    }
  },
  {
    id: 'emerald',
    name: 'Emerald Slate',
    description: 'Dunkles Schiefergruen mit Smaragd- und Eisblau-Kontrast',
    theme: {
      bg: '#061318',
      panel: '#0b1e25',
      panel2: '#102a33',
      line: '#1b3f4a',
      txt: '#ecfdf5',
      mut: '#94b8b4',
      blue: '#34d399',
      green: '#22c55e',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#fb7185',
      purple: '#38bdf8',
      slate: '#64748b',
      accentInk: '#041f18',
      chart1: '#34d399',
      chart2: '#38bdf8',
      chart3: '#2dd4bf',
      chart4: '#a7f3d0',
      chart5: '#818cf8',
      chart6: '#64748b'
    }
  },
  {
    id: 'royal',
    name: 'Royal Indigo',
    description: 'Edles Nachtviolett mit Magenta- und Violett-Akzenten',
    theme: {
      bg: '#0c091a',
      panel: '#161130',
      panel2: '#1e1740',
      line: '#2f2559',
      txt: '#f3e8ff',
      mut: '#b3a3d9',
      blue: '#a78bfa',
      green: '#34d399',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#f472b6',
      purple: '#f472b6',
      slate: '#7c7399',
      accentInk: '#160d2e',
      chart1: '#a78bfa',
      chart2: '#f472b6',
      chart3: '#60a5fa',
      chart4: '#c4b5fd',
      chart5: '#38bdf8',
      chart6: '#7c7399'
    }
  },
  {
    id: 'sunset',
    name: 'Warm Amber',
    description: 'Dunkles Espresso-Braun mit warmem Gold-Bernstein',
    theme: {
      bg: '#130e0b',
      panel: '#1f1611',
      panel2: '#2b1e17',
      line: '#453024',
      txt: '#fef3e7',
      mut: '#c9ad96',
      blue: '#f59e0b',
      green: '#34d399',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#fb7185',
      purple: '#fb923c',
      slate: '#8c7666',
      accentInk: '#1f1204',
      chart1: '#f59e0b',
      chart2: '#fb923c',
      chart3: '#fbbf24',
      chart4: '#f87171',
      chart5: '#d97706',
      chart6: '#a8a29e'
    }
  },
  {
    id: 'crimson',
    name: 'Obsidian Crimson',
    description: 'Tiefes Studio-Grau mit modernem Korallenrot fuer Tech-Decks',
    theme: {
      bg: '#0b0d11',
      panel: '#14171f',
      panel2: '#1d222e',
      line: '#2d3345',
      txt: '#f1f5f9',
      mut: '#94a3b8',
      blue: '#fb7185',
      green: '#34d399',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#f43f5e',
      purple: '#38bdf8',
      slate: '#64748b',
      accentInk: '#1f060d',
      chart1: '#fb7185',
      chart2: '#38bdf8',
      chart3: '#f43f5e',
      chart4: '#fda4af',
      chart5: '#818cf8',
      chart6: '#94a3b8'
    }
  },
  {
    id: 'executive-consulting',
    name: 'Executive Consulting',
    description: 'Klares Beratungspapier mit Navy-Akzent und Unterstreichung',
    theme: {
      designStyle: 'consulting',
      headerStyle: 'underline',
      fontPreset: 'modern',
      bg: '#ffffff',
      panel: '#f8fafc',
      panel2: '#f1f5f9',
      line: '#cbd5e1',
      txt: '#0f172a',
      mut: '#475569',
      blue: '#0f2942',
      green: '#0f766e',
      lime: '#65a30d',
      amber: '#b45309',
      red: '#b91c1c',
      purple: '#4338ca',
      slate: '#64748b',
      accentInk: '#ffffff',
      chart1: '#0f2942',
      chart2: '#1d4ed8',
      chart3: '#0f766e',
      chart4: '#475569',
      chart5: '#94a3b8',
      chart6: '#334155'
    }
  },
  {
    id: 'boardroom-uni',
    name: 'Boardroom & Uni',
    description: 'Strukturiertes Corporate-Layout mit linksseitigem Akzentbalken',
    theme: {
      designStyle: 'corporate',
      headerStyle: 'accent-bar',
      fontPreset: 'humanist',
      bg: '#ffffff',
      panel: '#f8fafc',
      panel2: '#eff6ff',
      line: '#cbd5e1',
      txt: '#1e293b',
      mut: '#475569',
      blue: '#1d4ed8',
      green: '#059669',
      lime: '#65a30d',
      amber: '#d97706',
      red: '#dc2626',
      purple: '#6d28d9',
      slate: '#64748b',
      accentInk: '#ffffff',
      chart1: '#1d4ed8',
      chart2: '#0f766e',
      chart3: '#4338ca',
      chart4: '#0284c7',
      chart5: '#64748b',
      chart6: '#1e40af'
    }
  },
  {
    id: 'keynote-editorial',
    name: 'Keynote Editorial',
    description: 'Warmes Papier mit Serif-Typografie und ruhigem Petrol-Akzent',
    theme: {
      designStyle: 'editorial',
      headerStyle: 'editorial',
      fontPreset: 'editorial',
      bg: '#faf8f5',
      panel: '#f3efe8',
      panel2: '#eae3d7',
      line: '#d6cfc2',
      txt: '#141413',
      mut: '#5c5852',
      blue: '#0f766e',
      green: '#15803d',
      lime: '#4d7c0f',
      amber: '#b45309',
      red: '#b91c1c',
      purple: '#6d28d9',
      slate: '#78716c',
      accentInk: '#ffffff',
      chart1: '#0f766e',
      chart2: '#374151',
      chart3: '#b45309',
      chart4: '#6d28d9',
      chart5: '#78716c',
      chart6: '#115e59'
    }
  },
  {
    id: 'dark-keynote',
    name: 'Dark Keynote',
    description: 'Neutrales Anthrazit mit warmem Gold-Akzent fuer Buehnen-Keynotes',
    theme: {
      designStyle: 'editorial',
      headerStyle: 'clean',
      fontPreset: 'geometric',
      bg: '#111214',
      panel: '#191b1f',
      panel2: '#22252a',
      line: '#2e323a',
      txt: '#f4f4f5',
      mut: '#a1a1aa',
      blue: '#d4a373',
      green: '#34d399',
      lime: '#a3e635',
      amber: '#fbbf24',
      red: '#f87171',
      purple: '#c084fc',
      slate: '#71717a',
      accentInk: '#111214',
      chart1: '#d4a373',
      chart2: '#e4e4e7',
      chart3: '#94a3b8',
      chart4: '#a3a3a3',
      chart5: '#fbbf24',
      chart6: '#52525b'
    }
  }
];

function cloneTplSlide(templateId, title, extra = {}) {
  const s = createSlideFromTemplate(templateId);
  return Object.assign(s, { title }, extra);
}

export const BRAND_KITS_KEY = 'showkit:brand-kits:v1';

export function loadBrandKits() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = JSON.parse(localStorage.getItem(BRAND_KITS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((k) => k && typeof k.id === 'string' && typeof k.name === 'string') : [];
  } catch (_) {
    return [];
  }
}

export function saveBrandKit(kit) {
  if (!kit || typeof kit !== 'object' || !kit.name) return loadBrandKits();
  const list = loadBrandKits();
  const id = kit.id || ('bk-' + Date.now());
  const next = [{ ...deepClone(kit), id }, ...list.filter((k) => k.id !== id)].slice(0, 12);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

export function removeBrandKit(id) {
  const next = loadBrandKits().filter((k) => k.id !== id);
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

/**
 * Complete PowerPoint-style starter presentation decks for the Start Screen.
 * Every template produces a schema-valid ShowKit deck spec with header-safe bounds.
 * @type {Array<{ id: string, category: string, name: string, icon: string, description: string, badge: string, defaultThemeId: string, build: (title?: string) => Object }>}
 */
export const DECK_TEMPLATES = [
  {
    id: 'blank-deck',
    category: 'starter',
    name: 'Leere Präsentation',
    icon: '□',
    badge: '2 Folien',
    description: 'Minimaler Neustart mit Titelfolie und einer freien Arbeitsfolie.',
    defaultThemeId: 'midnight',
    build: (title = 'Neue Präsentation') => ({
      brand: `<b>${title}</b>`,
      menuTitle: 'Inhalt',
      topics: [
        {
          name: 'Einstieg',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Titel',
              notes: '### Begrüßung\n- Thema kurz vorstellen\n- Ziel der Präsentation nennen'
            }),
            cloneTplSlide('blank', 'Überblick', {
              menuTitle: 'Überblick',
              notes: '### Kernaussagen\n- Hauptpunkt 1\n- Hauptpunkt 2'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'planspiel',
    category: 'business',
    name: 'Unternehmens- & Planspiel-Bericht',
    icon: '⚖️',
    badge: '7 Folien',
    description: 'Team-Präsentation mit Sprecher-Badges, 5 KPIs & Trend-Pins, 2x2-Wettbewerb, Bilanz-Waage und 3 Ausblick-Maßnahmen.',
    defaultThemeId: 'midnight',
    build: (title = 'Unternehmensbericht') => ({
      brand: `<b>${title}</b> · Team-Präsentation`,
      menuTitle: 'Bericht',
      master: {
        showSlideNumbers: true,
        slideNumberPos: 'bottom-right',
        hideOnTitleSlides: true,
        logoPos: 'top-left',
        showSpeakerBadge: true,
        speakerBadgePos: 'top-right',
        targetDurationMin: 10
      },
      topics: [
        {
          name: 'Überblick & Team',
          speaker: 'Tobias',
          speakerColor: '#38bdf8',
          durationMin: 1.5,
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Titel',
              modules: [
                {
                  type: 'heading',
                  text: 'KURZPRÄSENTATION · UNTERNEHMENSPLANSPIEL',
                  level: 4,
                  _editor: { x: 120, y: 148, w: 720, h: 42 }
                },
                {
                  type: 'paragraph',
                  html: '<p class="sub">Geschäftsverlauf, Wettbewerbsanalyse, Bilanz &amp; 3 strategische Maßnahmen für den Aktienkurs</p>',
                  _editor: { x: 110, y: 204, w: 740, h: 86 }
                },
                {
                  type: 'tags',
                  title: 'Präsentationsteam',
                  style: 'pill',
                  items: [
                    { label: 'Tobias', sub: 'Geschäftsverlauf', tone: 'blue' },
                    { label: 'Anna', sub: 'Wettbewerb', tone: 'green' },
                    { label: 'Max', sub: 'Bilanzanalyse', tone: 'amber' },
                    { label: 'Lisa', sub: 'Ausblick & Fazit', tone: 'purple' }
                  ],
                  _editor: { x: 80, y: 320, w: 800, h: 112 }
                }
              ],
              notes: '### Begrüßung\n- Kurze Vorstellung von Unternehmen und Team\n- [⏱ 0,5 Min] Übergang zur Team-Agenda'
            }),
            cloneTplSlide('agenda-auto', 'Agenda & Team-Aufteilung', {
              menuTitle: 'Team-Agenda',
              notes: '### Team-Aufteilung\n- Jedes Mitglied stellt seinen Abschnitt namentlich vor\n- Zielzeit insgesamt: 10 Minuten'
            })
          ]
        },
        {
          name: 'Geschäftsverlauf',
          speaker: 'Tobias',
          speakerColor: '#38bdf8',
          durationMin: 2.5,
          slides: [
            cloneTplSlide('geschaeftsverlauf-5kpi', 'Geschäftsverlauf: Strategie & 5 Kennzahlen', {
              menuTitle: '5 Kennzahlen & Trend',
              notes: '### Geschäftsverlauf\n- Qualitätsführerschaft konsequent verfolgt\n- 5 Entscheidungen/Kennzahlen im Überblick\n- Übergabe an **Anna** für den Wettbewerbsvergleich'
            })
          ]
        },
        {
          name: 'Wettbewerb',
          speaker: 'Anna',
          speakerColor: '#34d399',
          durationMin: 2,
          slides: [
            cloneTplSlide('wettbewerb-matrix', 'Wettbewerb: Positionierung & Vergleich', {
              menuTitle: 'Wettbewerbsanalyse',
              notes: '### Wettbewerb\n- Was Wettbewerber besser/schlechter machten\n- Auswirkungen auf unseren Marktanteil & Preisdurchsetzung\n- Übergabe an **Max** für die Bilanzanalyse'
            })
          ]
        },
        {
          name: 'Bilanzanalyse',
          speaker: 'Max',
          speakerColor: '#fbbf24',
          durationMin: 2,
          slides: [
            cloneTplSlide('bilanz-analyse', 'Bilanzanalyse: 5 Positionen im Fokus', {
              menuTitle: 'Bilanz (5 Positionen)',
              notes: '### Bilanzanalyse\n- 5 hervorgehobene Bilanzpositionen erläutern\n- Hohe EK-Quote (60 %) und starke Liquidität\n- Übergabe an **Lisa** für den Ausblick'
            })
          ]
        },
        {
          name: 'Ausblick & Fazit',
          speaker: 'Lisa',
          speakerColor: '#c084fc',
          durationMin: 2,
          slides: [
            cloneTplSlide('massnahmen-3', 'Ausblick: 3 Maßnahmen für den Aktienkurs', {
              menuTitle: '3 Kurs-Maßnahmen',
              notes: '### Ausblick\n- Alle 3 Maßnahmen ausführlich begründen und erwarteten Kurseffekt benennen'
            }),
            cloneTplSlide('executive-summary', 'Fazit & Diskussion (Q&A)', {
              menuTitle: 'Fazit & Q&A',
              notes: '### Abschluss\n- Kernbotschaft zusammenfassen und für Fragen öffnen'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'quarterly-report',
    category: 'business',
    name: 'Quartals-Reporting',
    icon: '▦',
    badge: '4 Folien',
    description: 'Management-Update mit KPI-Karten, Umsatzchart, Segmentanteil und Maßnahmen.',
    defaultThemeId: 'midnight',
    build: (title = 'Quartals-Reporting Q4') => ({
      brand: `<b>${title}</b> · Business Review`,
      menuTitle: 'Reporting',
      topics: [
        {
          name: 'Überblick',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Titelfolie',
              notes: '### Executive Einstieg\n- Kurze Zusammenfassung der Quartalsentwicklung\n- [⏱ 1 Min] Übergang zu den Kennzahlen'
            }),
            cloneTplSlide('kpi-dashboard', 'Kennzahlen & Quartalsverlauf', {
              menuTitle: 'KPI-Dashboard',
              countUp: true,
              notes: '### Wichtige Zahlen\n- Umsatz deutlich über Vorjahr\n- **Marge** trotz Wachstum stabil'
            })
          ]
        },
        {
          name: 'Analyse',
          slides: [
            cloneTplSlide('donut-breakdown', 'Umsatzanteile nach Bereich', {
              menuTitle: 'Segmente',
              notes: '### Segment-Verteilung\n- Kernprodukt bleibt stärkster Treiber'
            })
          ]
        },
        {
          name: 'Ausblick',
          slides: [
            cloneTplSlide('executive-summary', 'Prioritäten nächstes Quartal', {
              menuTitle: 'Prioritäten',
              notes: '### Nächste Schritte\n- Fokus auf Profitabilität & Skalierung'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'executive-pitch',
    category: 'business',
    name: 'Produkt- & Startup-Pitch',
    icon: '★',
    badge: '5 Folien',
    description: 'Überzeugendes Pitch-Deck mit Vision, Marktpotenzial, Traktion, System und Roadmap.',
    defaultThemeId: 'royal',
    build: (title = 'Produkt-Pitch') => ({
      brand: `<b>${title}</b> · Pitch Deck`,
      menuTitle: 'Storyline',
      topics: [
        {
          name: 'Vision',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Vision',
              notes: '### Hook\n- Warum dieses Problem jetzt gelöst werden muss'
            }),
            cloneTplSlide('quote-spotlight', 'Warum jetzt & Kundenstimme', {
              menuTitle: 'Problem & Wirkung'
            })
          ]
        },
        {
          name: 'Markt & Produkt',
          slides: [
            cloneTplSlide('chart-insights', 'Wachstum & Markttraktion', {
              menuTitle: 'Traktion'
            }),
            cloneTplSlide('architecture', 'Lösungsarchitektur', {
              menuTitle: 'Produkt'
            })
          ]
        },
        {
          name: 'Planung',
          slides: [
            cloneTplSlide('roadmap-timeline', 'Meilensteine & Rollout', {
              menuTitle: 'Roadmap'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'project-roadmap',
    category: 'planning',
    name: 'Projektstatus & Roadmap',
    icon: '▥',
    badge: '4 Folien',
    description: 'Status-Ampel, 4-Phasen-Zeitplan, Meilenstein-Tabelle und To-dos.',
    defaultThemeId: 'emerald',
    build: (title = 'Projektstatus & Roadmap') => ({
      brand: `<b>${title}</b> · PMO`,
      menuTitle: 'Projektplan',
      topics: [
        {
          name: 'Status',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Start'
            }),
            cloneTplSlide('gauge-health', 'Projektstatus & Ampel', {
              menuTitle: 'Status-Ampel',
              notes: '### Ampel-Review\n- Kritischer Pfad im Plan\n- Offene Entscheidungen am Ende klären'
            })
          ]
        },
        {
          name: 'Zeitplan',
          slides: [
            cloneTplSlide('roadmap-timeline', '4-Phasen-Zeitstrahl', {
              menuTitle: 'Zeitstrahl'
            }),
            cloneTplSlide('table-summary', 'Risiken & Maßnahmen', {
              menuTitle: 'Maßnahmen'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'tech-showcase',
    category: 'tech',
    name: 'Technik & Architektur',
    icon: '◫',
    badge: '4 Folien',
    description: 'Systemaufbau, Stack-Anteile, Vergleichsmatrix und Entscheidungszusammenfassung.',
    defaultThemeId: 'midnight',
    build: (title = 'Systemarchitektur') => ({
      brand: `<b>${title}</b> · Engineering`,
      menuTitle: 'Architektur',
      topics: [
        {
          name: 'Konzept',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Titel'
            }),
            cloneTplSlide('architecture', 'Komponenten & Datenfluss', {
              menuTitle: 'Architektur'
            })
          ]
        },
        {
          name: 'Bewertung',
          slides: [
            cloneTplSlide('two-col', 'Option A vs. Option B', {
              menuTitle: 'Vergleich'
            }),
            cloneTplSlide('table-summary', 'SLAs & Betriebsmetriken', {
              menuTitle: 'Metriken'
            })
          ]
        }
      ]
    })
  },
  {
    id: 'workshop-deck',
    category: 'starter',
    name: 'Workshop & Agenda',
    icon: '☰',
    badge: '4 Folien',
    description: 'Helles oder dunkles Workshop-Deck mit Agenda, Leitfragen und Ergebnissen.',
    defaultThemeId: 'arctic',
    build: (title = 'Team-Workshop') => ({
      brand: `<b>${title}</b> · Workshop`,
      menuTitle: 'Agenda',
      topics: [
        {
          name: 'Einstieg',
          slides: [
            cloneTplSlide('title', title, {
              menuTitle: 'Willkommen',
              notes: '### Check-in\n- Erwartungen abfragen\n- Timeboxing erklären'
            }),
            cloneTplSlide('two-col', 'Agenda & Spielregeln', {
              menuTitle: 'Agenda'
            })
          ]
        },
        {
          name: 'Erarbeitung',
          slides: [
            cloneTplSlide('quote-spotlight', 'Leitfrage & Fokus', {
              menuTitle: 'Leitfrage'
            }),
            cloneTplSlide('executive-summary', 'Ergebnisse & Action Items', {
              menuTitle: 'Ergebnisse'
            })
          ]
        }
      ]
    })
  }
];

export const CUSTOM_THEMES_STORAGE_KEY = 'showkit_custom_themes_v1';

function resolveThemeStorage(storage) {
  if (storage && typeof storage.getItem === 'function') return storage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (_) {
    return null;
  }
}

/**
 * Laedt benutzerdefinierte Themes aus localStorage (oder injiziertem Storage).
 * @param {Storage|null} [storage]
 * @returns {Array<{ id: string, name: string, description: string, isCustom: true, theme: Record<string, any> }>}
 */
export function loadCustomThemes(storage = null) {
  const st = resolveThemeStorage(storage);
  if (!st) return [];
  try {
    const raw = st.getItem(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string' && t.theme && typeof t.theme === 'object')
      .map((t) => ({ ...t, isCustom: true }));
  } catch (_) {
    return [];
  }
}

export function saveCustomThemes(list, storage = null) {
  const st = resolveThemeStorage(storage);
  if (!st || typeof st.setItem !== 'function') return;
  try {
    st.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch (_) {}
}

export function getAllDeckThemes(storage = null) {
  return [...DECK_THEMES, ...loadCustomThemes(storage)];
}

export function findDeckThemeById(id, storage = null) {
  if (!id) return null;
  return getAllDeckThemes(storage).find((t) => t.id === id) || null;
}

/**
 * Speichert ein neues eigenes Theme (inkl. Hintergrundstruktur) im localStorage.
 * @param {{ name: string, description?: string, theme: Record<string, any> }} input
 * @param {Storage|null} [storage]
 */
export function addCustomTheme(input, storage = null) {
  const rawName = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!rawName) throw new Error('Theme-Name darf nicht leer sein');
  const mergedTheme = Object.assign({}, THEME_DEFAULTS, deepClone(input?.theme || {}));
  if (!mergedTheme.pattern) mergedTheme.pattern = 'none';
  const entry = {
    id: 'custom-theme-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    name: rawName,
    description: (typeof input?.description === 'string' && input.description.trim())
      ? input.description.trim()
      : 'Eigenes Design-Theme',
    isCustom: true,
    theme: mergedTheme
  };
  const current = loadCustomThemes(storage);
  current.unshift(entry);
  saveCustomThemes(current, storage);
  return entry;
}

export function removeCustomTheme(id, storage = null) {
  if (!id) return false;
  const current = loadCustomThemes(storage);
  const next = current.filter((t) => t.id !== id);
  if (next.length === current.length) return false;
  saveCustomThemes(next, storage);
  return true;
}

export const CUSTOM_SNIPPETS_STORAGE_KEY = 'showkit.snippets.v1';

export function loadCustomSnippets(storage = null) {
  const st = resolveThemeStorage(storage);
  if (!st) return [];
  try {
    const raw = st.getItem(CUSTOM_SNIPPETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && Array.isArray(s.modules) && s.modules.length > 0
    );
  } catch (_) {
    return [];
  }
}

export function saveCustomSnippets(list, storage = null) {
  const st = resolveThemeStorage(storage);
  if (!st || typeof st.setItem !== 'function') return;
  try {
    st.setItem(CUSTOM_SNIPPETS_STORAGE_KEY, JSON.stringify(Array.isArray(list) ? list : []));
  } catch (_) {}
}

/**
 * Speichert 1 oder mehrere selektierte Module als wiederverwendbares Snippet (normalisiert auf relative Offsets).
 * @param {{ name: string, modules: Array<Object> }} input
 * @param {Storage|null} [storage]
 */
export function addCustomSnippet(input, storage = null) {
  const rawName = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!rawName) throw new Error('Snippet-Name darf nicht leer sein');
  const rawMods = Array.isArray(input?.modules) ? input.modules.filter((m) => m && (m.kind || m.type)) : [];
  if (!rawMods.length) throw new Error('Mindestens ein Modul erforderlich');

  let minX = Infinity;
  let minY = Infinity;
  const cloned = rawMods.map((m) => {
    const kind = m.kind || m.type;
    const ed = m._editor || { x: m.x ?? 40, y: m.y ?? 80, w: m.w ?? 360, h: m.h ?? 140 };
    const x = Math.round(ed.x ?? 40);
    const y = Math.round(ed.y ?? 80);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    let cfg;
    if (m.cfg && typeof m.cfg === 'object') {
      cfg = deepClone(m.cfg);
    } else {
      cfg = {};
      for (const k of Object.keys(m)) {
        if (k !== 'type' && k !== 'kind' && k !== '_editor' && k !== 'id' && k !== 'locked' && k !== 'groupId') {
          cfg[k] = deepClone(m[k]);
        }
      }
    }
    return {
      kind,
      cfg,
      dx: x,
      dy: y,
      w: Math.max(40, Math.round(ed.w ?? 360)),
      h: Math.max(28, Math.round(ed.h ?? 140))
    };
  });
  if (!Number.isFinite(minX)) minX = 0;
  if (!Number.isFinite(minY)) minY = 0;
  const normalized = cloned.map((c) => ({
    kind: c.kind,
    cfg: c.cfg,
    dx: c.dx - minX,
    dy: c.dy - minY,
    w: c.w,
    h: c.h
  }));

  const entry = {
    id: 'snippet-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    name: rawName.slice(0, 44),
    modules: normalized,
    createdAt: Date.now()
  };
  const current = loadCustomSnippets(storage);
  current.unshift(entry);
  saveCustomSnippets(current, storage);
  return entry;
}

export function removeCustomSnippet(id, storage = null) {
  if (!id) return false;
  const current = loadCustomSnippets(storage);
  const next = current.filter((s) => s.id !== id);
  if (next.length === current.length) return false;
  saveCustomSnippets(next, storage);
  return true;
}

/**
 * Builds a complete deep-cloned deck spec from a `DECK_TEMPLATES` entry and optional theme/title.
 * Falls back to `'blank-deck'` if `templateId` is unknown.
 * @param {string} [templateId='blank-deck']
 * @param {{ title?: string, brand?: string, themeId?: string, theme?: Record<string, string> }} [opts={}]
 * @returns {Object}
 */
export function createDeckFromTemplate(templateId = 'blank-deck', opts = {}) {
  const tpl = DECK_TEMPLATES.find((t) => t.id === templateId) || DECK_TEMPLATES[0];
  const title = typeof opts.title === 'string' && opts.title.trim() ? opts.title.trim() : tpl.name;
  const spec = deepClone(tpl.build(title));
  if (typeof opts.brand === 'string' && opts.brand.trim()) {
    spec.brand = opts.brand.trim();
  }
  const resolvedThemeId = opts.themeId || tpl.defaultThemeId || 'midnight';
  const themeEntry = findDeckThemeById(resolvedThemeId) || DECK_THEMES[0];
  spec.theme = deepClone(opts.theme && typeof opts.theme === 'object' ? opts.theme : themeEntry.theme);
  if (!spec.master || typeof spec.master !== 'object') {
    spec.master = {
      showSlideNumbers: true,
      slideNumberPos: 'bottom-right',
      hideOnTitleSlides: true,
      logoPos: 'top-right'
    };
  }
  return spec;
}
