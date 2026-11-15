/**
 * @file defaults.js: Pure module metadata, sizes, icons, German names,
 * and schema-compliant default configurations for all 13 ShowKit modules
 * and all 11 chart types. Zero DOM dependencies (runs in Node and Browser).
 */

import { deepClone } from './history.js';

export const STAGE_WIDTH = 960;
export const STAGE_HEIGHT = 540;

export const MODULE_KINDS = [
  'heading',
  'paragraph',
  'list',
  'foot',
  'kpiCards',
  'chart',
  'table',
  'panel',
  'grid2',
  'stackRow',
  'staircase',
  'stackCol',
  'stackLegend'
];

export const MODULE_SIZES = {
  heading: { w: 600, h: 60 },
  paragraph: { w: 480, h: 120 },
  list: { w: 420, h: 140 },
  foot: { w: 840, h: 40 },
  kpiCards: { w: 840, h: 120 },
  chart: { w: 480, h: 280 },
  table: { w: 520, h: 200 },
  panel: { w: 440, h: 240 },
  grid2: { w: 840, h: 280 },
  stackRow: { w: 640, h: 60 },
  staircase: { w: 480, h: 200 },
  stackCol: { w: 180, h: 260 },
  stackLegend: { w: 520, h: 60 }
};

export const MODULE_ICONS = {
  heading: 'H',
  paragraph: 'T',
  list: '≡',
  foot: '⊥',
  kpiCards: '⊞',
  chart: '◔',
  table: '▦',
  panel: '▢',
  grid2: '◫',
  stackRow: '▬',
  staircase: '▁▃▆',
  stackCol: '▮',
  stackLegend: '◉'
};

export const MODULE_NAMES = {
  heading: 'Überschrift',
  paragraph: 'Textabsatz',
  list: 'Liste',
  foot: 'Fußzeile',
  kpiCards: 'KPI-Karten',
  chart: 'Diagramm',
  table: 'Tabelle',
  panel: 'Panel',
  grid2: '2-Spalten',
  stackRow: 'Stapelzeile',
  staircase: 'Treppe',
  stackCol: 'Stapelsäule',
  stackLegend: 'Stapellegende'
};

export const MODULE_COLORS = {
  heading: '#38bdf8',
  paragraph: '#60a5fa',
  list: '#34d399',
  foot: '#94a3b8',
  kpiCards: '#f472b6',
  chart: '#c084fc',
  table: '#2dd4bf',
  panel: '#fbbf24',
  grid2: '#a78bfa',
  stackRow: '#38bdf8',
  staircase: '#22d3ee',
  stackCol: '#818cf8',
  stackLegend: '#a3e635'
};

export const MODULE_CATEGORIES = {
  Text: ['heading', 'paragraph', 'list', 'foot'],
  Data: ['kpiCards', 'chart', 'table', 'stackRow', 'staircase', 'stackCol', 'stackLegend'],
  Layout: ['panel', 'grid2']
};

export const CHART_KINDS = [
  'bar',
  'donut',
  'pie',
  'line',
  'stackedBar',
  'comboBarLine',
  'lineMulti',
  'groupedBars',
  'hbars',
  'gauge',
  'waterfall'
];

export const CHART_KIND_NAMES = {
  bar: 'Säulendiagramm (bar)',
  donut: 'Ringdiagramm (donut)',
  pie: 'Kreisdiagramm (pie)',
  line: 'Liniendiagramm (line)',
  stackedBar: 'Gestapelte Säulen (stackedBar)',
  comboBarLine: 'Kombi Balken + Linie (comboBarLine)',
  lineMulti: 'Mehrlinien (lineMulti)',
  groupedBars: 'Gruppierte Säulen (groupedBars)',
  hbars: 'Horizontale Balken (hbars)',
  gauge: 'Tacho / Gauge (gauge)',
  waterfall: 'Wasserfall (waterfall)'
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
 * 7 Canva/PowerPoint-inspired slide templates returning valid ShowKit slide specs.
 * Pure data builders with zero DOM dependencies.
 * @type {Array<{ id: string, name: string, icon: string, description: string, build: () => Object }>}
 */
export const SLIDE_TEMPLATES = [
  {
    id: 'blank',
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
          _editor: { x: 40, y: 40, w: 880, h: 60 }
        },
        {
          type: 'paragraph',
          html: 'Hier Ihren <b>wichtigsten Text</b> oder eine kurze Zusammenfassung einfügen.',
          _editor: { x: 40, y: 120, w: 880, h: 140 }
        }
      ]
    })
  },
  {
    id: 'title',
    name: 'Titelfolie / Kapitel',
    icon: '★',
    description: 'Zentrierte Titelfolie mit Kicker, Haupttitel und Untertitel',
    build: () => ({
      title: 'Präsentationstitel',
      centered: true,
      modules: [
        {
          type: 'heading',
          text: 'KAPITEL / ÜBERBLICK',
          level: 4,
          _editor: { x: 140, y: 110, w: 680, h: 44 }
        },
        {
          type: 'heading',
          text: 'Strategische Roadmap & Kennzahlen',
          level: 1,
          _editor: { x: 80, y: 170, w: 800, h: 90 }
        },
        {
          type: 'paragraph',
          html: '<p class="sub">Quartalsbericht, Meilensteine und Ausblick für das nächste Geschäftsjahr</p>',
          _editor: { x: 120, y: 280, w: 720, h: 100 }
        }
      ]
    })
  },
  {
    id: 'kpi-dashboard',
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
          _editor: { x: 40, y: 30, w: 880, h: 115 }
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
          _editor: { x: 40, y: 165, w: 880, h: 295 }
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
          _editor: { x: 40, y: 40, w: 880, h: 410 }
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
          _editor: { x: 40, y: 50, w: 500, h: 370 }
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
          _editor: { x: 560, y: 50, w: 360, h: 370 }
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
          _editor: { x: 40, y: 40, w: 880, h: 220 }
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
          _editor: { x: 40, y: 280, w: 880, h: 170 }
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
          _editor: { x: 40, y: 40, w: 880, h: 240 }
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
          _editor: { x: 40, y: 310, w: 880, h: 70 }
        },
        {
          type: 'stackLegend',
          segs: [
            { n: 'Backend & API (45 %)', v: 45, c: '#38bdf8' },
            { n: 'Frontend & UX (30 %)', v: 30, c: '#34d399' },
            { n: 'QA & DevOps (25 %)', v: 25, c: '#c084fc' }
          ],
          _editor: { x: 40, y: 400, w: 880, h: 60 }
        }
      ]
    })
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
