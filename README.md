# ShowKit v2.0.0

**Zero-Dependency HTML5/SVG Präsentations- und Dashboard-Framework** mit **Auto-Fit v5**, **Hybrid-Layout (Flow & 16:9 Canvas Stage)**, **JSON-Spec-Format** (`deck-spec.json`), **einem einheitlichen Unified Studio Editor** (`/?edit` & `?home=1`), **integrierter Git-Versionierung** (`/__git`), **Vollbild- & Referentenansicht** sowie **Single-File HTML-, PDF- und PPTX-Export**.

- **Zero Runtime Dependencies**: Die komplette Präsentations-Engine, alle 12 Chart-Typen, alle 15 Spec-Module, Dev-Server und HTML-Bundler laufen ohne externe Laufzeitabhängigkeiten unter Node.js (`>= 20`).
- **Offline-fähiger Unified Studio Editor**: Fabric.js `5.3.1` liegt direkt in [`vendor/fabric.min.js`](vendor/fabric.min.js). Alle Editor-URLs (`/?edit`, `/?edit=1`, `/?edit=2`) öffnen denselben Studio Editor; `/?home=1` (`npm run studio`) startet den Startbildschirm mit Deck-Vorlagen.
- **Optionale DevDependency (`playwright`)**: Wird ausschließlich für die Browser-E2E-Tests (`npm run test:e2e`) sowie den PDF- und PPTX-Export (`--pdf`, `--pptx`, `/__export?format=pdf|pptx`) benötigt.

---

## Schnellstart

```bash
# 1. Studio mit Startbildschirm öffnen (Vorlagen, eigene Decks unter decks/, Auto-Git)
npm run studio

# 2. JS-Demo starten (Standardport 4173, automatisches Ausweichen bei EADDRINUSE)
npm run dev

# 3. JSON-Spec-Demo starten
npm run dev:spec

# 4. Unified Studio Editor direkt öffnen (/?edit, /?edit=1 und /?edit=2 sind identisch)
open "http://127.0.0.1:4173/?edit"

# 5. Single-File HTML-Export erstellen
npm run export       # -> dist/demo.html
npm run export:spec  # -> dist/spec-demo.html
```

Eigene Decks starten oder exportieren:

```bash
node bin/showkit-dev.js pfad/zum/deck 4173 --open
node bin/showkit-export.js pfad/zum/deck --out dist/deck.html
```

> Im laufenden Präsentationsmodus (`/?` bzw. `/?s=<idx>`) eines Spec-Decks genügt ein Klick auf **`✎ Bearbeiten`** in der Topbar oder die Taste **`E`**, um direkt auf der aktuellen Folie in den Studio Editor zu springen (`/?edit=1&s=<idx>`).
>
> Für PDF-, PPTX-Export und `test:e2e` einmalig `npm install` (installiert `playwright` aus `devDependencies`) und ggf. `npx playwright install chromium` ausführen.

---

## Zwei Autorenmodi

### 1. Code-basiertes Deck (`deck.js`)

Maximale Flexibilität mit ES-Modulen, Chart-Komponenten (`src/charts.js`), UI-Helfern (`src/components.js`) und `createShow()` aus `src/engine.js`:

```js
import { createShow } from './src/engine.js';
import { chart } from './src/charts.js';

const show = createShow({
  brand: '<b>ShowKit</b> · Quartalsbericht',
  menuTitle: 'Inhalt',
  theme: { blue: '#38bdf8', purple: '#c084fc' }
});

const t1 = show.topic('Überblick');
t1.slide('Umsatzentwicklung', (body) => {
  body.appendChild(chart('bar', {
    data: [
      { label: 'Q1', value: 120 },
      { label: 'Q2', value: 158 },
      { label: 'Q3', value: 192 }
    ],
    unit: 'k €'
  }));
}, { menuTitle: 'Umsatz', notes: '**Wichtiger Hinweis:** Wachstum beschleunigt sich in Q3.' });

show.mount(document.getElementById('show'));
show.go(0, 0, 'R');
```

**API von `createShow(o)`:**
- Optionen: `brand?`, `menuTitle?`, `theme?`, `fitDelay?` (Standard `1800` ms), `onEdit?` (`(globalSlideIdx) => void`).
- Rückgabeobjekt: `{ topic(name), mount(el), go(ti, ri, dir?), refitAll(), dispose(), setEditHandler(fn), setFullscreen(on, useBrowserFs?), isFullscreen(), setPresenter(open), isPresenter(), globalIdx(), get topics() }`.
- **`setEditHandler(fn)` & `#editBtn`**: Registriert im Spec-Präsentationsmodus den Button `✎ Bearbeiten` (`#editBtn`) im `#topbar` und die Taste `E`.
- **`dispose()`**: Entfernt alle Event-Listener, Timer, Intervalle, `BroadcastChannel`, `requestAnimationFrame`-/`requestIdleCallback`-Handles, `ResizeObserver` sowie per-Slide-Cleanups, leert das Mount-Element, räumt `#showkit-base-css`/`#showkit-deck-css` auf und erlaubt ein erneutes `mount()`.

### 2. Deklaratives JSON-Spec-Deck (`deck-spec.json`)

Ideal für den Unified Studio Editor, statische Berichte und KI-gestützte Deck-Erzeugung:

```json
{
  "brand": "<b>ShowKit</b> · Executive Brief",
  "menuTitle": "Inhaltsverzeichnis",
  "theme": {
    "bg": "#070d1a",
    "panel": "#0f172a",
    "txt": "#e6edf7",
    "mut": "#93a4bf",
    "blue": "#38bdf8",
    "purple": "#c084fc",
    "line": "#22304d"
  },
  "topics": [
    {
      "name": "Kennzahlen",
      "slides": [
        {
          "title": "Kernmetriken",
          "menuTitle": "KPIs",
          "countUp": true,
          "notes": "### Kernbotschaft\n- **ARR** um 18 % gestiegen\n- [CUE: Nachfrage zu Enterprise-Segment]",
          "modules": [
            { "type": "heading", "text": "Wachstum & Marge", "level": 2 },
            { "type": "paragraph", "html": "Stabiles Umsatzplus von <span style=\"color: #38bdf8\"><strong>+18 %</strong></span> im Jahresvergleich." },
            {
              "type": "kpiCards",
              "items": [
                { "label": "ARR", "value": 4.2, "dec": 1, "unit": "M€", "delta": 3.55 },
                { "label": "Net Retention", "value": 114, "dec": 0, "unit": "%", "sub": "Bestandskunden", "tone": "up" }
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

1. **Flow-Layout (Standard)**: Besitzen die Module einer Folie keine `_editor`-Koordinaten (`x`, `y`), ordnet die Engine sie automatisch im responsive Flexbox-/Grid-Flow an und skaliert Inhalte über **Auto-Fit v5**.
2. **16:9 Canvas Stage (`_editor`)**: Sobald Module im Unified Studio Editor frei positioniert wurden, speichert der Editor `_editor: { x, y, w, h }` relativ zur `960x540`-Stage. Zur Laufzeit erzeugt `renderSlideBody()` eine `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) und platziert `.wysiwyg-module-runtime` prozentgenau. Mit `"layout": "flow"` oder **"Flow-Layout wiederherstellen"** lässt sich jederzeit auf Flow zurückschalten.

---

## Alle 15 Spec-Module (`src/modules.js`)

| Typ | Kategorie (`modules.js`) | Pflicht- & Nutzfelder | Hinweise / Normalisierung |
|---|---|---|---|
| `heading` | Text | `text`, `level?` (`1..4`), `html?` | Überschrift auf Folienebene (auch partielles Rich-Text-HTML) |
| `paragraph` | Text | `html` | Verwendet `html` (inkl. Teiltext-Farben/Formatierung) |
| `list` | Text | `items` (String-Array), `ordered?` | Geordnete oder ungeordnete Liste |
| `kpiCards` | Data | `items: [{ label, value?, valueText?, dec?, unit?, delta?, invert?, extra?, sub?, tone? }]` | Dynamische Spalten- & Containerbreite je Kartenanzahl (`1..4`) |
| `chart` | Data | `kind`, `cfg`, `legend?`, `fmt?` | Unterstützt alle 12 Chart-Typen, Tabellen-Link & Slider-Parameter |
| `table` | Data | `headers`, `rows`, `refId?` | Tabellenkopf + Zeilen; per `refId` live mit Charts verknüpfbar |
| `stackRow` | Data | `name`, `parts: [{ nm?, v, color? }]`, `total?`, `fmt?` | Aliase `label` -> `name`, `items` -> `parts` |
| `staircase` | Data | `title?`, `steps: [label, wert][] \| { label, value }[]`, `color?`, `total?` | Gestufte Summen-/Aufbau-Visualisierung |
| `stackCol` | Data | `segs: [{ n?, v, c? }]`, `total?`, `height?` | Gestapelte Einzelsäule (`items` -> `segs`) |
| `stackLegend` | Data | `segs: [{ n, v?, c? }]` | Legende passend zu `stackCol` (`items` -> `segs`) |
| `image` | Media | `src`, `alt?`, `caption?`, `badge?`, `badgeColor?`, `fit?`, `rounded?` | Bild-/Illustrationsmodul inkl. Upload/Data-URL & Badge |
| `paramControls` | Data | `title?`, `params: [{ name, label?, min, max, step?, value }]` | Live-Parameter-Regler zur dynamischen Steuerung von Formeln & Charts |
| `panel` | Layout | `title?`, `modules: Module[]`, `grow?` | Container für verschachtelte Module |
| `grid2` | Layout | `columns: [{ title?, modules: Module[] }]` | 2-Spalten-Container mit Kindmodulen |
| `foot` | Layout* | `html` | Fußzeilen-/Quellenhinweis (*im Editor unter Text gruppiert) |

### Eigene Spec-Module registrieren

```js
import { registerModule } from './src/modules.js';

registerModule('callout', {
  category: 'Layout',
  validate(m, path = 'callout') {
    return typeof m.text === 'string' && m.text.length > 0
      ? []
      : [path + ': callout erfordert Feld "text"'];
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

## Alle 12 Chart-Typen (`src/charts.js`) & Theme-Variablen

### Eingebaute Diagramme (`CHART_KINDS`)

1. `bar` - Vertikales Säulendiagramm (`data[]` oder `categories + values/series`)
2. `groupedBars` - Gruppierte Säulen über mehrere Serien
3. `stackedBar` - Gestapeltes Säulendiagramm (`categories + series` oder `data`)
4. `hbars` - Horizontale Ranking-Balken
5. `line` - Einfaches Liniendiagramm
6. `lineMulti` - Mehrfach-Liniendiagramm
7. `comboBarLine` - Kombinierte Balken- und Linienreihe (Dual-Achse)
8. `donut` - Ringdiagramm mit optionalem `centerLabel` / `centerSub`
9. `pie` - Kreisdiagramm (`innerRadius: 0`)
10. `gauge` - Halbkreis-Tachometer
11. `waterfall` - Wasserfalldiagramm (Basiswert über Zu-/Abgänge bis Ergebnis)
12. `xyPlot` - Dynamischer XY-, Streu-, Spline-, Regressions- und Funktionsplot (`f(x)` per `src/math-expr.js`, Log-Achsen & Live-Slider via `paramControls`)

Alle 12 Chart-Renderer nutzen die CSS-Theme-Variablen (`--line`, `--mut`, `--txt`, `--blue`, `--purple`, `--green`, `--amber`, `--red`, `--lime`, `--slate`) direkt in ihren SVG-Elementen.

### CSS-Theme-System (`src/style.js`)

`THEME_DEFAULTS` definiert 13 Variablen (`bg`, `panel`, `panel2`, `line`, `txt`, `mut`, `blue`, `green`, `lime`, `amber`, `red`, `purple`, `slate`) plus Alias-Mapping (`ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2` / `accent-2` -> `purple`).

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

## Unified Studio Editor (`/?edit`, `?home=1`)

In ShowKit v2.0.0 gibt es einen einheitlichen Studio Editor (`src/editor-wysiwyg.js` + `src/wysiwyg/*`), basierend auf dem lokal vendorierten [`vendor/fabric.min.js`](vendor/fabric.min.js) (`5.3.1`):

- **Startbildschirm (`?home=1` / `npm run studio`)**: Dokument-Manager für eigene Decks unter `decks/` und Beispiele mit **6 Deck-Vorlagen (`DECK_TEMPLATES`)**, **4 Themes (`DECK_THEMES`)**, Auto-Git-Initialisierung beim Erstellen, Duplizieren und Löschen (`/__decks/*`).
- **Live-Slide Hauptbühne & GPU-Drag (`src/wysiwyg/canvas.js`)**: `.ed-live-stage` (`960x540`) rendert die echte HTML/SVG-Folie unter dem transparenten Fabric-Layer; Dragging läuft per `translate3d` mit CSS-Raster/Snap-Linien und gezielten In-Place-Updates, Multi-Selektion inkl. Verteilen (`Distribute H/V`) und Z-Reihenfolge.
- **Visuelle 12-Typen Diagramm-Galerie & Plot-Studio**: Live-Mini-SVGs in Palette (`Diagramm-Galerie (12)`), Inspector und Doppelklick-Plot-Studio (`src/wysiwyg/chart-overlay.js`) mit interaktivem Punkte-Drag/Klick, Formel-Editor `f(x)`, CSV-/Excel-Import (`src/chart-data.js`) und Live-Tabellenverknüpfung.
- **Rich-Text- & Inline-Bearbeitung**: Doppelklick direkt auf Text, Listen, KPIs, Tabellen oder Folientitel; partielle Textfarbe nur für die aktive Textauswahl (`applyRichSelectionColor`), Blocksatz, Fett/Kursiv/Unter-/Durchstreichen und flexible SVG-Toolbar.
- **Sprechernotizen, Referentenansicht & Vollbild**: Markdown-Notizdock unter der Bühne, Vorschau-Modal mit `Live-Folie`, `🎙 Referentenansicht` (aktuelle + nächste Folie, Timer, Uhrzeit, Notizen, Dual-Screen `🖥 Beamer`), `⛶ Vollbild` (`openFullscreen()`, ohne Werkzeugleisten) und `▶ Präsentieren`.
- **12 Folien-Vorlagen (`SLIDE_TEMPLATES`)**, **Git-Versionen & SVG-Branch-Graph (`#btn-git`)**, Auto-Save (`PUT /__save`), Undo/Redo (bis zu 50 Schritte pro Folie) und flexible Panel-Resizer.

---

## Präsentationsmodus: Vollbild & Referentenansicht

Sowohl in der Live-Präsentation (`/?`) als auch in exportierten Standalone-HTML-Decks stehen neben Navigation und Menü folgende Modi bereit:

- **Reiner Vollbildmodus (`#fsBtn`, Taste `F` oder `?fs=1`)**: Wechselt in Browser-Fullscreen und blendet `#topbar`, `#nav` und `#progress` komplett aus (`.show-fullscreen`), sodass ausschließlich die skalierte Folie ohne Leisten sichtbar ist (`Esc` oder `F` beendet).
- **Referentenansicht / Presenter Mode (`#presBtn`, Taste `R` oder `?presenter=1`)**: Integriertes Cockpit (`#presMode`) mit aktueller Folie, klickbarer Vorschau der nächsten Folie, laufendem Timer (`Start`/`Pause`/`Reset`), Uhrzeit, Markdown-Sprechernotizen (`A−`/`A+`) und **`🖥 Beamer-Vollbild`** zum Öffnen eines per `BroadcastChannel` synchronisierten Publikumsfensters.

### Tastatursteuerung im Präsentationsmodus

| Taste | Aktion |
|---|---|
| `→` / `←` | Nächstes / vorheriges Thema |
| `↓` / `Space` / `Bild↓` | Nächste Detail-Folie |
| `↑` / `Bild↑` | Vorherige Detail-Folie |
| `Pos1` / `Ende` | Erstes / letztes Thema |
| `F` | Reinen Vollbildmodus ohne Leisten umschalten |
| `R` | Referentenansicht (Presenter Mode) ein-/ausschalten |
| `N` | Sprechernotizen-Overlay ein-/ausblenden |
| `O` | Inhaltsverzeichnis / Themenmenü öffnen oder schließen |
| `E` | Aktuelle Folie im Unified Studio Editor öffnen (bei Spec-Decks) |
| `Esc` | Aktives Overlay schließen / Vollbild oder Referentenansicht beenden |

---

## Dev-Server & Export-CLI

### Dev-Server (`bin/showkit-dev.js`)

```bash
node bin/showkit-dev.js [deck-ordner] [port] [--open|-o] [--home]
```

- Bindet ausschließlich auf `127.0.0.1` (Standardport `4173`, automatischer Fallback auf freie Folgeports bei `EADDRINUSE`).
- Endpunkte: `/`, `/?s=<idx>`, `/?fs=1`, `/?presenter=1`, `/?home=1`, `/?edit`, `PUT /__save`, `GET/POST /__git`, `/__decks/*`, `GET /__export?format=html|pdf|pptx`, `GET /__sse`.

### Export-CLI (`bin/showkit-export.js` & `src/export.js`)

```bash
# Eigenständige Single-File HTML-Datei (zero-dep)
node bin/showkit-export.js examples/spec-demo --out dist/spec-demo.html

# PDF-Export (benötigt Playwright + Chromium)
node bin/showkit-export.js examples/spec-demo --pdf dist/spec-demo.pdf

# 16:9 OOXML PowerPoint-Export (benötigt Playwright + Chromium)
node bin/showkit-export.js examples/spec-demo --pptx dist/spec-demo.pptx

# Alle drei Formate in einem Lauf + eigener Titel
node bin/showkit-export.js examples/spec-demo \
  --out dist/spec.html --pdf dist/spec.pdf --pptx dist/spec.pptx \
  --title "Q4 Executive Briefing"
```

---

## Projektstruktur

```text
showkit/
├── bin/
│   ├── showkit-dev.js          # Zero-dep Dev-Server: Studio, /__decks, /__save, /__git, /__export, /__sse
│   └── showkit-export.js       # CLI für HTML-, PDF- & PPTX-Export
├── src/
│   ├── engine.js               # Core-Engine (createShow, Auto-Fit v5, Vollbild, #presMode, BroadcastChannel)
│   ├── style.js                # THEME_DEFAULTS, applyTheme, Stage-/Flow-/Vollbild-/Presenter-CSS
│   ├── dom.js                  # DOM-/SVG-/Markdown-Hilfsfunktionen (el, S, nf, pct, renderNotesMarkdown)
│   ├── components.js           # UI-Komponenten (panel, cardsRow, table, stackRow, staircase, ...)
│   ├── math-expr.js            # Sicherer Formel-Parser, Sampling, Regression, Nice-Ticks
│   ├── chart-data.js           # CSV-/Excel-Parser, Tabellen-Link & Parameter-Auflösung
│   ├── charts.js               # 12 SVG-Diagrammtypen (inkl. xyPlot) + registerChart()
│   ├── modules.js              # 15 deklarative Spec-Module + registerModule()
│   ├── spec.js                 # validateSpec(), Hybrid-Layout-Renderer (Flow & _editor Stage)
│   ├── spec-deck.js            # Boot-Loader für Spec-Decks (?s=, ?fs=1, ?presenter=1)
│   ├── export.js               # Bundler + HTML-, PDF- & PPTX-Exporter
│   ├── editor.js               # Kompatibilitäts-Brücke (export * from './editor-wysiwyg.js')
│   ├── editor-wysiwyg.js       # Unified Studio Editor
│   └── wysiwyg/
│       ├── defaults.js         # 15 Modul-Defaults, 12 Chart-Defaults, Chart-Kategorien, 12 Slide- & 6 Deck-Templates
│       ├── history.js          # Lossless Undo/Redo (max 50), Clipboard, alignModuleBounds, reorderModuleZ
│       ├── canvas.js           # Live-Slide-Bühne, GPU-Drag, CSS-Grid/Snap, Float-Toolbar, Inline-Edit
│       ├── inspector.js        # Visueller Filmstreifen + selektives Slide-Update + 3-Tab-Inspector
│       ├── preview.js          # Split-/Modal-/Vollbild-/Presenter-Vorschau + Dual-Screen-Sync
│       ├── startscreen.js      # Startbildschirm (?home=1) mit Vorlagen & Deck-Verwaltung
│       ├── chart-overlay.js    # Doppelklick Plot-, Daten- & Formel-Studio
│       └── chart-gallery.js    # Visuelle 12-Typen Diagramm-Galerie mit Live-Mini-SVGs
├── vendor/
│   └── fabric.min.js           # Lokal vendoriertes Fabric.js 5.3.1 für Offline-WYSIWYG
├── examples/
│   ├── demo/                   # JS-API Demo-Deck
│   ├── spec-demo/              # JSON-Spec Demo-Deck
│   └── test/                   # Test-Spec-Deck für Verifizierung
├── test/
│   ├── engine.test.js          # Core-Engine, Vollbild, Presenter, dispose, Auto-Fit, Bundler Tests
│   ├── spec.test.js            # Spec-Validierung, 15 Module, 12 Charts, ?fs=1/?presenter=1, Export Tests
│   ├── wysiwyg.test.js         # Defaults, Templates, History, Charts, Galerie & Performance-Helfer Tests
│   ├── editor-wysiwyg.test.mjs # Studio-Editor-Integrations- & Hygiene-Tests
│   ├── mock.js                 # Leichtgewichtiger DOM-Mock für Node-Tests
│   └── e2e/
│       └── wysiwyg.spec.mjs    # Playwright E2E-Browser-Tests
├── deploy/
│   └── showkit-dev.service     # Beispiel-systemd-Unit für Dauerbetrieb
├── LICENSE                     # MIT-Lizenz
└── README.md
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
