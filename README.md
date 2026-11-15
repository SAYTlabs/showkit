# ShowKit v1.0.0

**Zero-Dependency HTML5/SVG Präsentations- und Dashboard-Framework** (inspiriert von SETTLER) mit **Auto-Fit v5**, **Hybrid-Layout (Flow & 16:9 Canvas Stage)**, **JSON-Spec-Format** (`deck-spec.json`), **modularem WYSIWYG-Editor** (`?edit=2`) und **Single-File HTML-, PDF- sowie PPTX-Export**.

- **Zero Runtime Dependencies**: Die komplette Präsentations-Engine, alle 11 Chart-Typen, alle 13 Spec-Module, Dev-Server und HTML-Bundler laufen ohne externe Laufzeitabhängigkeiten unter Node.js (`>= 20`).
- **Offline-fähiger WYSIWYG-Editor**: Fabric.js `5.3.1` liegt direkt in [`vendor/fabric.min.js`](vendor/fabric.min.js) (CDN nur als Fallback).
- **Optionale DevDependency (`playwright`)**: Wird ausschließlich für die Browser-E2E-Tests (`npm run test:e2e`) sowie den PDF- und PPTX-Export (`--pdf`, `--pptx`, `/__export?format=pdf|pptx`) benötigt.

---

## Schnellstart

```bash
# 1. JS-Demo starten (http://localhost:4173)
npm run dev

# 2. JSON-Spec-Demo starten
npm run dev:spec

# 3. Modularer WYSIWYG-Editor (für Spec-Decks)
open "http://localhost:4173/?edit=2"

# 4. Single-File HTML-Export erstellen
npm run export       # -> dist/demo.html
npm run export:spec  # -> dist/spec-demo.html
```

Eigene Decks starten oder exportieren:

```bash
node bin/showkit-dev.js pfad/zum/deck --port 4173 --open
node bin/showkit-export.js pfad/zum/deck --out dist/deck.html
```

> Für PDF-, PPTX-Export und `test:e2e` einmalig `npm install` (installiert `playwright` aus `devDependencies`) und ggf. `npx playwright install chromium` ausführen.

---

## Zwei Autorenmodi

### 1. Code-basiertes Deck (`deck.js`)

Maximale Flexibilität mit ES-Modulen, Chart-Komponenten (`src/charts.js`), UI-Helfern (`src/components.js`) und `createShow()` aus `src/engine.js`:

```js
import { createShow } from './src/engine.js';
import { bar } from './src/charts.js';

const show = createShow({
  title: 'Quartalsbericht',
  subtitle: 'KPIs & Ausblick',
  brand: 'ShowKit',
  footer: 'Vertraulich',
  theme: { blue: '#38bdf8', purple: '#a855f7' },
  topics: [
    {
      name: 'Überblick',
      slides: [
        {
          title: 'Umsatzentwicklung',
          notes: 'Sprechernotizen für Folie 1',
          render(body) {
            body.appendChild(bar({
              data: [
                { label: 'Q1', value: 120 },
                { label: 'Q2', value: 158 },
                { label: 'Q3', value: 192 }
              ],
              unit: 'k €'
            }));
          }
        }
      ]
    }
  ]
});

show.mount('#app');

// Sauberes Aufräumen bei SPA-Unmount oder Neu-Initialisierung:
// show.dispose();
```

**API von `createShow(options)`:**
- Optionen: `topics`, `title`, `subtitle?`, `brand?`, `badge?`, `footer?`, `theme?`, `defaultTopic?`, `mount?`, `stageWidth?` (Standard `1280`), `stageHeight?` (Standard `720`), `countUpMs?`, `storageKey?`.
- Rückgabeobjekt: `{ topic, mount(selectorOrEl?), go(idx), refitAll(), dispose(), get topics() }`.
- **`dispose()`**: Entfernt alle Event-Listener, Timer, `requestAnimationFrame`-/`requestIdleCallback`-Handles, `ResizeObserver` sowie per-Slide-Cleanups, leert das Mount-Element, entfernt die injizierten `<style>`-Tags (`#showkit-base-css`, `#showkit-deck-css`), sobald keine aktive ShowKit-Instanz mehr gemountet ist, und erlaubt ein erneutes `mount()`.

### 2. Deklaratives JSON-Spec-Deck (`deck-spec.json`)

Ideal für den WYSIWYG-Editor, statische Berichte und KI-gestützte Deck-Erzeugung:

```json
{
  "title": "Executive Brief",
  "subtitle": "Q4 Zahlen",
  "brand": "ShowKit",
  "footer": "Stand November 2026",
  "theme": {
    "bg": "#070d1a",
    "panel": "#0f172a",
    "txt": "#e2e8f0",
    "mut": "#94a3b8",
    "blue": "#38bdf8",
    "purple": "#a855f7",
    "line": "#1e293b"
  },
  "topics": [
    {
      "name": "Kennzahlen",
      "slides": [
        {
          "title": "Kernmetriken",
          "menuTitle": "KPIs",
          "notes": "Kurze Erläuterung im Presenter-Overlay.",
          "modules": [
            { "type": "heading", "text": "Wachstum & Marge", "level": 2 },
            { "type": "paragraph", "html": "Stabiles Umsatzplus von <strong>+18 %</strong> im Jahresvergleich." },
            {
              "type": "kpiCards",
              "items": [
                { "label": "ARR", "value": 4.2, "dec": 1, "unit": "M€", "delta": "+18%", "tone": "up" },
                { "label": "Churn", "value": 1.4, "dec": 1, "unit": "%", "sub": "Net Retention 114%", "tone": "up" }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

### Hybrid-Layout: Flow-Layout & 16:9 Canvas Stage

ShowKit unterstützt in `src/spec.js` nahtlos zwei Layout-Modi pro Folie:

1. **Flow-Layout (Standard)**: Besitzen die Module einer Folie keine `_editor`-Koordinaten (`x`, `y`), ordnet die Engine sie automatisch im responsive Flexbox-/Grid-Flow an und skaliert Inhalte über **Auto-Fit v5** (Faktor `--fit` zwischen `0.58` und `1.00`). Ideal für handgeschriebene und KI-generierte Specs.
2. **16:9 Canvas Stage (`_editor`)**: Sobald Module im WYSIWYG-Editor (`?edit=2`) frei positioniert wurden, speichert der Editor `_editor: { x, y, w, h }` relativ zur `960x540`-Stage. Zur Laufzeit erzeugt `renderSlideBody()` eine `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) und platziert die `.wysiwyg-module-runtime`-Container prozentgenau. Mit `"layout": "flow"` auf Slide-Ebene lässt sich das Flow-Layout explizit erzwingen; im Editor stellt `"Flow-Layout wiederherstellen"` jederzeit auf Flow zurück (entfernt alle `_editor`-Objekte der Folie).

---

## Alle 13 Spec-Module (`src/modules.js`)

| Typ | Kategorie (`modules.js`) | Pflicht- & Nutzfelder | Hinweise / Normalisierung |
|---|---|---|---|
| `heading` | Text | `text`, `level?` (`1..4`) | Überschrift auf Folienebene |
| `paragraph` | Text | `html` | Verwendet `html` (nicht `text`) |
| `list` | Text | `items` (String-Array), `ordered?` | Geordnete oder ungeordnete Liste |
| `kpiCards` | Data | `items: [{ label, value?, valueText?, dec?, unit?, delta?, invert?, extra?, sub?, tone? }]` | `tone`: `'up' \| 'down' \| 'mut'` (nicht `cards`) |
| `chart` | Data | `kind`, `cfg`, `legend?`, `fmt?` | Unterstützt alle 11 Chart-Typen |
| `table` | Data | `headers`, `rows` | Tabellenkopf + Datenzeilen |
| `stackRow` | Data | `name`, `parts: [{ nm?, v, color? }]`, `total?`, `fmt?` | Aliase `label` -> `name`, `items` -> `parts` |
| `staircase` | Data | `title?`, `steps: [label, wert][] \| { label, value }[]`, `color?`, `total?` | Gestufte Summen-/Aufbau-Visualisierung |
| `stackCol` | Data | `segs: [{ n?, v, c? }]`, `total?`, `height?` | Gestapelte Einzelsäule (`items` -> `segs`) |
| `stackLegend` | Data | `segs: [{ n, v?, c? }]` | Legende passend zu `stackCol` (`items` -> `segs`) |
| `panel` | Layout | `title?`, `modules: Module[]`, `grow?` | Container für verschachtelte Module |
| `grid2` | Layout | `columns: [{ title?, modules: Module[] }]` | 2-Spalten-Container mit Kindmodulen |
| `foot` | Layout* | `html` | Fußzeilen-/Quellenhinweis (*im Editor unter Text gruppiert) |

### Eigene Spec-Module registrieren

```js
import { registerModule } from './src/modules.js';

registerModule('callout', {
  category: 'Layout',
  validate(m) {
    return typeof m.text === 'string' && m.text.length > 0;
  },
  render(m) {
    const el = document.createElement('div');
    el.className = 'panel callout';
    el.textContent = m.text;
    return el;
  }
});
```

---

## Alle 11 Chart-Typen (`src/charts.js`) & Theme-Variablen

### Eingebaute Diagramme (`CHART_KINDS`)

1. `comboBarLine` - Kombinierte Balken- und Linienreihe
2. `lineMulti` - Mehrfach-Liniendiagramm
3. `groupedBars` - Gruppierte Balken über mehrere Serien
4. `hbars` - Horizontale Ranking-Balken
5. `gauge` - Halbkreis-Tachometer
6. `waterfall` - Wasserfalldiagramm (Zu-/Abgänge bis Endwert)
7. `bar` - Vertikales Säulendiagramm (`{ data: [{ label, value, color? }] }` oder `categories + values/series`)
8. `donut` - Ringdiagramm mit optionalem `centerLabel` / `centerSub` und anpassbarem `innerRadius`
9. `pie` - Kreisdiagramm (`innerRadius: 0`)
10. `line` - Einfaches Liniendiagramm (Adapter auf `lineMulti`)
11. `stackedBar` - Gestapeltes Säulendiagramm (`categories + series` oder `data` mit Segmenten)

Alle 11 Chart-Renderer nutzen die CSS-Theme-Variablen (`--line`, `--mut`, `--txt`, `--blue`, `--purple`, `--green`, `--amber`, `--red`, `--lime`, `--slate`) direkt in ihren SVG-Elementen und passen sich Theme-Änderungen dynamisch an.

### CSS-Theme-System (`src/style.js`)

`THEME_DEFAULTS` definiert 13 Standard-Variablen:
`bg` (`#070d1a`), `panel` (`#0f172a`), `panel2` (`#111c33`), `line` (`#1e293b`), `txt` (`#e2e8f0`), `mut` (`#94a3b8`), `blue` (`#38bdf8`), `green` (`#22c55e`), `lime` (`#84cc16`), `amber` (`#f59e0b`), `red` (`#ef4444`), `purple` (`#a855f7`), `slate` (`#64748b`).

`THEME_ALIASES` mappt zudem alternative Namen: `ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2` / `accent-2` -> `purple`.

### Eigene Chart-Typen registrieren

```js
import { registerChart } from './src/charts.js';

registerChart('sparkline', (cfg) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 60');
  // eigenes SVG zeichnen ...
  return svg;
});
```

---

## Modularer WYSIWYG-Editor (`?edit=2`) & Legacy-Editor (`?edit=1`)

Mit `/?edit=2` öffnet der Dev-Server den modularen Fabric.js-WYSIWYG-Editor (`src/editor-wysiwyg.js` + `src/wysiwyg/*`), basierend auf der lokal vendorierten [`vendor/fabric.min.js`](vendor/fabric.min.js) (`5.3.1`, ohne Internetzwang).

Wichtige Fähigkeiten:
- **3-Spalten-Workbench**: Links Outline (Topics & Folien mit Inline-Rename, Duplizieren, Löschen, aktiver Modulliste) sowie Modul-Palette für alle 13 Module per Drag & Drop oder Klick; in der Mitte die `960x540` 16:9-Canvas-Stage mit Raster (`20px`) und Smart-Snap-Guides (`10px`); rechts der Inspector mit Tabs **Modul**, **Folie** und **Deck**.
- **Visuelle Editoren**: Eigene Formulare für alle 13 Modultypen, visueller Chart-Editor mit Live-Typwechsel (`adaptChartConfig`) für alle 11 Diagrammtypen, visueller Tabellen-Editor sowie **Nested-Module-Editor** für verschachtelte Kindmodule in `panel` und `grid2`.
- **Echte ShowKit-Live-Vorschau**: Split-Preview und Vollbild-Vorschau-Modal rendern echte `1280x720` ShowKit-DOM-/SVG-Module (`renderModule()` + `applyTheme()`) statt vereinfachter Platzhalter, inklusive Markdown-Ansicht und direktem Sprung in den Präsentationsmodus (`/?s=<index>`).
- **Verlustfreie History & Zwischenablage**: Pro Folie bis zu 50 Undo-/Redo-Schritte sowie Copy/Paste/Duplicate ohne Datenverlust über [`src/wysiwyg/history.js`](src/wysiwyg/history.js).
- **Theme- & Meta-Editor**: Deck-Metadaten und 7 primäre Theme-Farben (`bg`, `panel`, `txt`, `mut`, `blue`, `purple`, `line`) live im Inspector anpassen oder auf Standard zurücksetzen.
- **Direktes Speichern & Multi-Format-Export**: `Ctrl/Cmd+S` speichert via `PUT /__save` direkt in `deck-spec.json` (Fallback: JSON-Download). Über das Export-Menü stehen PNG (`2x`), HTML, PDF, PPTX und JSON bereit.

Details zur Bedienung und allen Tastenkürzeln stehen in [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md).

Für leichte Inline-Textbearbeitung ohne Canvas bleibt zusätzlich der kompakte DOM-Editor über `/?edit=1` (`src/editor.js`) verfügbar.

---

## Dev-Server & Export-CLI

### Dev-Server (`bin/showkit-dev.js`)

```bash
node bin/showkit-dev.js <deck-verzeichnis> [--port 4173] [--open]
```

Endpunkte im laufenden Dev-Server:
- `/` und `/?s=<index>`: Präsentationsansicht (automatische Erkennung von `deck-spec.json` vs. `deck.js`)
- `/?edit=2`: Modularer WYSIWYG-Editor (`src/editor-wysiwyg.js`)
- `/?edit=1`: Klassischer DOM-Inline-Editor (`src/editor.js`)
- `PUT /__save`: Speichert Spec-Änderungen direkt nach `deck-spec.json` bzw. Override-Block in `deck.js`
- `GET /__export?format=html|pdf|pptx`: Live-Export aus dem laufenden Dev-Server (HTML zero-dep, PDF/PPTX via Playwright)
- `GET /__sse`: Server-Sent Events für automatisches Live-Reload bei Dateiänderungen

### Export-CLI (`bin/showkit-export.js` & `src/export.js`)

```bash
# Eigenständige Single-File HTML-Datei (zero-dep, exportSpecHtml kopiert nur src/)
node bin/showkit-export.js examples/spec-demo --out dist/spec-demo.html

# PDF-Export (benötigt Playwright + Chromium)
node bin/showkit-export.js examples/spec-demo --pdf dist/spec-demo.pdf

# 16:9 OOXML PowerPoint-Export (High-DPI Slide-Screenshots via Playwright, zero-dep ZIP/OOXML-Packer)
node bin/showkit-export.js examples/spec-demo --pptx dist/spec-demo.pptx

# Alle drei Formate in einem Lauf + eigener Titel
node bin/showkit-export.js examples/spec-demo \
  --out dist/spec.html --pdf dist/spec.pdf --pptx dist/spec.pptx \
  --title "Q4 Executive Briefing"
```

---

## Tastatursteuerung im Präsentationsmodus

| Taste | Aktion |
|---|---|
| `→` / `Space` / `Bild↓` | Nächste Folie |
| `←` / `Bild↑` | Vorherige Folie |
| `Pos1` / `Ende` | Erste / letzte Folie des aktuellen Topics |
| `1` .. `9` | Direkt zum Topic `1..9` wechseln |
| `N` | Sprechernotizen-Overlay ein-/ausblenden |
| `F` | Vollbild umschalten |
| `T` | Slide-Drawer / Themenmenü umschalten |

---

## Projektstruktur

```text
showkit/
├── bin/
│   ├── showkit-dev.js          # Zero-dep Dev-Server, Live-Reload, /__save & /__export
│   └── showkit-export.js       # CLI für HTML-, PDF- & PPTX-Export
├── src/
│   ├── engine.js               # Core-Engine (createShow, mount, dispose, Auto-Fit v5)
│   ├── style.js                # THEME_DEFAULTS, THEME_ALIASES, applyTheme, Stage/Flow CSS
│   ├── dom.js                  # DOM-/SVG-Hilfsfunktionen (el, S, nf, pct, chip)
│   ├── components.js           # UI-Komponenten (panel, cardsRow, table, stackRow, staircase, ...)
│   ├── charts.js               # 11 SVG-Diagrammtypen + registerChart()
│   ├── modules.js              # 13 deklarative Spec-Module + registerModule()
│   ├── spec.js                 # validateSpec(), Hybrid-Layout-Renderer (Flow & _editor Stage)
│   ├── spec-deck.js            # Boot-Loader für Spec-Decks (bootSpec)
│   ├── export.js               # Bundler + HTML-, PDF- & PPTX-Exporter (exportSpecHtml, buildPptxBuffer)
│   ├── editor.js               # Klassischer DOM-Editor (?edit=1)
│   ├── editor-wysiwyg.js       # WYSIWYG-Editor Orchestrator (?edit=2)
│   └── wysiwyg/
│       ├── defaults.js         # 13 Modul-Defaults, 11 Chart-Defaults, Stage 960x540
│       ├── history.js          # Lossless Undo/Redo (max 50) & Clipboard-Hilfsfunktionen
│       ├── canvas.js           # Fabric.js-Controller, Grid, Smart-Snap, Zoom, Auto-Layout
│       ├── inspector.js        # Outline, Modul-/Folie-/Deck-Inspector, Chart/Table/Nested Editor
│       └── preview.js          # Echte ShowKit-Live-Vorschau (Split & Modal) + Markdown
├── vendor/
│   └── fabric.min.js           # Vendoriertes Fabric.js 5.3.1 für Offline-WYSIWYG
├── examples/
│   ├── demo/                   # JS-API Demo-Deck
│   └── spec-demo/              # JSON-Spec Demo-Deck
├── test/
│   ├── engine.test.js          # Core-Engine, dispose, Auto-Fit, Bundler Tests
│   ├── spec.test.js            # Spec-Validierung, 13 Module, 11 Charts, Hybrid-Layout Tests
│   ├── wysiwyg.test.js         # WYSIWYG Defaults, History & Canvas-Helper Tests
│   ├── editor-wysiwyg.test.mjs # Editor-Integrationstests (Workbench, Live-Preview, Save)
│   ├── mock.js                 # Leichtgewichtiger DOM-Mock für Node-Tests
│   └── e2e/
│       └── wysiwyg.spec.mjs    # Playwright E2E-Browser-Tests
├── deploy/
│   └── showkit-dev.service     # Beispiel-systemd-Unit für Dauerbetrieb
└── docs/
    ├── ARCHITECTURE.md         # System- und Editor-Architektur
    ├── PLAN.md                 # Umsetzungsplan v1.0.0 & Ausblick
    ├── TODO.md                 # Aufgabenstatus & v2-Backlog
    └── CHANGELOG.md            # Release-Historie
```

---

## Tests

```bash
# Gesamte Node-Test-Suite (Engine, Spec, WYSIWYG-Unit & -Integration)
npm test

# Einzelne Teil-Suites
npm run test:engine
npm run test:spec
npm run test:wysiwyg

# Browser-E2E-Tests mit Playwright (benötigt npm install)
npm run test:e2e
```

---

## Systemintegration (VS Code & systemd)

- **VS Code Tasks**: Über [`.vscode/tasks.json`](.vscode/tasks.json) lässt sich der Dev-Server direkt als Background-Task aus dem Editor starten.
- **systemd Service**: Für den Einsatz als dauerhafter Präsentations-/Editor-Dienst auf Linux liegt unter [`deploy/showkit-dev.service`](deploy/showkit-dev.service) eine vorkonfigurierte Unit-Datei.

---

## Weiterführende Dokumentation

- [QUICKSTART.md](QUICKSTART.md) - 5-Minuten-Einstieg für CLI, JSON-Specs und WYSIWYG-Editor
- [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md) - Detailliertes Handbuch für `?edit=2`
- [KNOWLEDGE.md](KNOWLEDGE.md) - Architekturprinzipien, Auto-Fit v5 und Projektwissen
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - Detaillierte Architektur von Engine, Spec-System, Editor und Export
- [docs/CHANGELOG.md](docs/CHANGELOG.md) - Änderungen in ShowKit v1.0.0
