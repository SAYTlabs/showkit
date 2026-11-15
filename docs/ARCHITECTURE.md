# ShowKit Architektur (v1.0.0)

**Stand:** November 2026 (`rework-wysiwyg`)
**Ziel:** Zero-Dependency HTML5/SVG Präsentations- und Dashboard-Framework mit Hybrid-Layout, modularem Browser-WYSIWYG-Editor (`?edit=2`), Dev-Server und Single-File HTML-, PDF- sowie PPTX-Export.

---

## 1. Systemüberblick & Dateibaum

```text
showkit/
├── package.json                  # Scripts (dev, dev:spec, export, export:spec, test*); 0 Runtime-Deps; playwright in devDependencies
├── bin/
│   ├── showkit-dev.js            # HTTP-Dev-Server: /, /?edit=1, /?edit=2, PUT /__save, GET /__export, GET /__sse
│   └── showkit-export.js         # CLI: --out (.html), --pdf (.pdf), --pptx (.pptx), --spec, --title
├── src/
│   ├── engine.js                 # Core-Engine (createShow, mount, go, refitAll, dispose, Auto-Fit v5)
│   ├── style.js                  # THEME_DEFAULTS (13 Vars), THEME_ALIASES, applyTheme(), Stage-/Flow-/Canvas-CSS
│   ├── dom.js                    # DOM-/SVG-Helper: el(), S(), nf(), pct(), chip()
│   ├── components.js             # UI-Bausteine: panel, cardsRow, table, foot, legend, stackRow, staircase, stackCol, stackLegend, countUp
│   ├── charts.js                 # 11 SVG-Diagramm-Renderer + registerChart() + getChartRenderer()
│   ├── modules.js                # 13 Spec-Module (render + validate) + registerModule() + renderModule()
│   ├── spec.js                   # validateSpec(), renderSlideBody() (Hybrid Flow / Stage), renderSpec()
│   ├── spec-deck.js              # Boot-Einstiegspunkt für JSON-Spec-Decks (bootSpec)
│   ├── export.js                 # ES-Modul-Bundler + HTML/PDF/PPTX Exporter (exportSpecHtml, buildPptxBuffer)
│   ├── editor.js                 # Klassischer DOM-Inline-Editor (?edit=1)
│   ├── editor-wysiwyg.js         # Modularer WYSIWYG-Editor Orchestrator (?edit=2)
│   └── wysiwyg/
│       ├── defaults.js           # STAGE_WIDTH/HEIGHT (960x540), Defaults für 13 Module & 11 Charts
│       ├── history.js            # Pure State-/Geometrie-Funktionen: deepClone, History (max 50), Clipboard
│       ├── canvas.js             # Fabric.js-Controller, Raster (20px), Smart-Guides, Zoom, Auto-Layout
│       ├── inspector.js          # Outline-Baum + 3-Tab-Inspector (Modul, Folie, Deck) inkl. Nested-Editor
│       └── preview.js            # Echte ShowKit-Live-Vorschau (Split & Modal) + specToMarkdown()
├── vendor/
│   └── fabric.min.js             # Lokal vendoriertes Fabric.js 5.3.1 (311 KB, offline-fähig)
├── examples/
│   ├── demo/                     # JS-API Demo (deck.js, data.js)
│   └── spec-demo/                # JSON-Spec Demo (deck-spec.json)
└── test/
    ├── engine.test.js            # Core-Engine, dispose(), Auto-Fit, Charts, Bundler
    ├── spec.test.js              # Spec-Validierung, alle 13 Module, alle 11 Charts, Hybrid-Layout
    ├── wysiwyg.test.js           # Pure WYSIWYG Defaults, History, Clipboard, Auto-Layout
    ├── editor-wysiwyg.test.mjs   # Workbench-Integrationstests (?edit=2)
    ├── mock.js                   # DOM-Mock für Node-Tests
    └── e2e/wysiwyg.spec.mjs      # Playwright Browser-E2E-Suite
```

Alle Dateien unter `src/` und `bin/` nutzen natives **ES-Modul-JavaScript** (`"type": "module"` in `package.json`, Node `>= 20`). Es existiert kein Transpiler und kein externer Bundler-Laufzeitzwang.

---

## 2. Core-Engine & Rendering-Pipeline (`src/engine.js`, `src/style.js`)

### Lebenszyklus von `createShow(options)`

`createShow(options)` erzeugt eine gekapselte Präsentationsinstanz mit folgender API:

- `mount(selectorOrEl?)`: Baut Topbar, Fortschrittsleiste, `stage` (`stageWidth x stageHeight`, Standard `1280x720`), Folien-Container, Presenter-Notizen-Overlay und Navigations-Drawer in das DOM auf, wendet das Theme über `applyTheme()` an, startet `ResizeObserver` sowie Event-Listener und ruft initial `go(0)` + `refitAll()` auf.
- `go(idx)`: Aktiviert die gewünschte Folie innerhalb des aktiven Topics, startet Zahl-Animationen (`countUp`) und passt `--fit` über `fitSlide()` an.
- `topic(name)`: Wechselt das aktive Topic und setzt auf Folie `0` des Topics.
- `refitAll()`: Führt Auto-Fit v5 auf allen Folien nach Viewport-Änderungen neu aus.
- **`dispose()`**: Sauberer Teardown für Tests, SPAs und Re-Mounts:
  1. Entfernt alle registrierten `window`-/`document`-Listener (`keydown`, `resize`, `fullscreenchange`, Navigation-Buttons)
  2. Stoppt alle laufenden Timer, `requestAnimationFrame`- und `requestIdleCallback`-Handles sowie den `ResizeObserver`
  3. Führt Slide-eigene Cleanup-Callbacks aus und leert `rootEl`
  4. Dekrementiert den globalen Mount-Zähler `engineActiveMounts` und entfernt `#showkit-base-css` / `#showkit-deck-css`, sobald keine aktive Instanz mehr gemountet ist
  5. Setzt internen Zustand zurück, sodass ein erneutes `mount()` problemlos möglich ist

### Auto-Fit v5 (`fitSlide(sl)`)

Jede Folie skaliert ihren Content-Container `.fit` über die CSS-Variable `--fit` (`0.58 .. 1.00`):
1. Ausgangsmessung bei `--fit: 1`. Passt `scrollHeight` in die verfügbare Folienhöhe (`ch - pt - pb - fH - 2`), bleibt `--fit = 1`.
2. Bei Überlauf führt `fitSlide` eine binäre Suche (8 Iterationen) über den Bereich `[0.58, 1.0]` durch, bis der Inhalt ohne vertikales Abschneiden passt.
3. Über CSS-Regeln skalieren Typografie, Abstände, KPI-Karten (`.kpi .v`), Diagramm-Container (`.tchart`, `.hbars`) und 2-Spalten-Gitter (`.g2`) proportional mit `--fit`.

### Theme-System (`src/style.js`)

- `THEME_DEFAULTS`: 13 kanonische Farbvariablen (`bg`, `panel`, `panel2`, `line`, `txt`, `mut`, `blue`, `green`, `lime`, `amber`, `red`, `purple`, `slate`).
- `THEME_ALIASES`: Kompatibilitäts-Mapping (`ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2`/`accent-2` -> `purple`).
- `applyTheme(root, theme)` setzt die aufgelösten Werte als CSS Custom Properties (`--bg`, `--blue`, ...).

---

## 3. Chart-Subsystem (`src/charts.js`)

Die Registry in [`src/charts.js`](../src/charts.js) stellt **11 eingebaute SVG-Chart-Typen** bereit und erlaubt Erweiterungen per `registerChart(kind, fn)`:

- **Multi-Dimensionale & Vergleichs-Charts:** `comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `stackedBar`
- **Einfache Datenreihen & KPI-Visuals:** `bar`, `line` (Adapter auf `lineMulti`), `donut`, `pie` (`donut` mit `innerRadius: 0`), `gauge`, `waterfall`

Alle Renderer erzeugen reines, responsives SVG und referenzieren konsistent die Theme-Variablen `--line`, `--mut`, `--txt`, `--blue`, `--purple`, `--green`, `--amber`, `--red`, `--lime`, `--slate`.

---

## 4. Deklaratives Spec-System & Hybrid-Layout (`src/modules.js`, `src/spec.js`)

### Modul-Registry (`src/modules.js`)

Jedes der **13 eingebauten Module** registriert ein Paar `{ category, validate(m), render(m, slide, helpers) }`:
- **Text (`src/modules.js`):** `heading`, `paragraph` (`html`), `list` (`items`, `ordered?`)
- **Data:** `kpiCards` (`items`), `chart` (`kind`, `cfg`, `legend?`, `fmt?`), `table` (`headers`, `rows`), `stackRow` (`name`, `parts`), `staircase` (`steps`, `title?`, `color?`, `total?`), `stackCol` (`segs`, `total?`, `height?`), `stackLegend` (`segs`)
- **Layout:** `panel` (`title?`, `modules`), `grid2` (`columns`), `foot` (`html`)

### Hybrid-Layout (`renderSlideBody(slide, body)` in `src/spec.js`)

```text
Slide aus deck-spec.json
        │
        ▼
  (slide.layout !== 'flow') UND (slide.layout === 'canvas' ODER mind. ein Modul hat numerisches _editor.x/y)
        ├── NEIN (Flow-Layout, Standard) ──▶ Module direkt in body einhängen (Flex/Grid + Auto-Fit v5)
        └── JA   (16:9 Canvas Stage)      ──▶ .wysiwyg-stage-runtime (aspect-ratio: 16 / 9)
                                               └─ .wysiwyg-module-runtime je Modul:
                                                  left = _editor.x / 960 * 100%
                                                  top  = _editor.y / 540 * 100%
                                                  width/height analog prozentual
```

Dadurch arbeiten handgeschriebene oder KI-generierte Flow-Decks und visuell frei positionierte Canvas-Folien in derselben Präsentation problemlos nebeneinander.

---

## 5. Modularer WYSIWYG-Editor (`?edit=2`)

[`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js) koordiniert 5 spezialisierte Submodule unter `src/wysiwyg/`:

1. **[`src/wysiwyg/defaults.js`](../src/wysiwyg/defaults.js):** Definiert `STAGE_WIDTH = 960`, `STAGE_HEIGHT = 540`, `MODULE_KINDS` (13), `CHART_KINDS` (11), Standardgrößen (`MODULE_SIZES`), Farben, Icons und Factory-Funktionen (`getDefaultConfig()`, `getDefaultChartConfig()`).
2. **[`src/wysiwyg/history.js`](../src/wysiwyg/history.js):** Reine, DOM-unabhängige Logik für Deep-Clone, Skalierungsberechnung (`calcScaledDimensions`), Slide-History (Stack bis 50 Snapshots mit Undo/Redo) und Zwischenablage (`cloneModuleForClipboard`, `createPastedModule` mit `+20px` Offset).
3. **[`src/wysiwyg/canvas.js`](../src/wysiwyg/canvas.js):** Kapselt Fabric.js (`vendor/fabric.min.js` lokal, CDN als Fallback). Zeichnet präzise Modul-Previews (inklusive verschachtelter `panel`/`grid2`-Inhalte), übernimmt Auto-Layout für Flow-Folien, `20px`-Grid, Smart-Guides (`10px` Fangradius), Zoom (`0.25x..4.0x`, `fitToView`), Drag & Drop aus der Palette, Touch-Gesten und `2x`-PNG-Export.
4. **[`src/wysiwyg/inspector.js`](../src/wysiwyg/inspector.js):**
   - `renderOutline()`: Topic-/Folien-Navigation mit Inline-Rename, Duplizieren, Verschieben, Löschen und Modulliste.
   - `renderInspector()`: 3 Tabs (`module`, `slide`, `deck`) mit Geometrie-/Z-Order-Steuerung, Spezialeditoren für alle 13 Modultypen, visuellem Chart-Editor (alle 11 Typen + `adaptChartConfig`), visuellem Tabellen-Editor, rekursivem `buildNestedModulesEditor` (`panel` & `grid2`), `"Flow-Layout wiederherstellen"` sowie Deck-Meta- und 7-Farben-Theme-Editor.
5. **[`src/wysiwyg/preview.js`](../src/wysiwyg/preview.js):** Rendert über `renderModule()` + `applyTheme()` eine echte `1280x720`-ShowKit-Folie (dynamisch skaliert in Split-Panel oder Vollbild-Modal), unterstützt Live-/Markdown-Umschaltung (`specToMarkdown`) und den direkten Start in den Präsentationsmodus (`/?s=<index>`).

### Klassischer DOM-Editor (`?edit=1`)

[`src/editor.js`](../src/editor.js) bleibt für schnelle Text- und Notiz-Edits ohne Fabric-Canvas als schlanke Alternative über `/?edit=1` erhalten.

---

## 6. Dev-Server & Export-Pipeline (`bin/`, `src/export.js`)

### Dev-Server (`bin/showkit-dev.js`)

- Erkennt anhand des übergebenen Deck-Verzeichnisses automatisch `deck-spec.json` (Spec-Modus) vs. `deck.js` (Code-Modus).
- Liefert statische Assets aus dem Projekt-Root (u. a. `/src/*` und `/vendor/fabric.min.js`).
- `PUT /__save`: Persistiert das gespeicherte JSON direkt in `deck-spec.json` (bzw. Override-Block in `deck.js`).
- `GET /__export?format=html|pdf|pptx`: Startet den passenden Exporter aus [`src/export.js`](../src/export.js) und liefert die Datei als Download.
- `GET /__sse`: Server-Sent Events bei Änderungen im Deck-Ordner oder `src/` für Live-Reload.

### Single-File HTML-, PDF- & PPTX-Exporter (`src/export.js`, `bin/showkit-export.js`)

- **`bundleDeck(entryFile)`:** Löst den ES-Modul-Graphen von [`src/spec-deck.js`](../src/spec-deck.js) oder `deck.js` rekursiv auf, entfernt `import`/`export`-Syntax sauber (inklusive `import { a as b }` Alias-Bindungen) und verpackt alles zero-dep in ein einziges HTML-Dokument mit `<script type="module">` bzw. IIFE.
- **`exportSpecHtml(specDir, outFile, opts)`:** Kopiert ausschließlich das schlanke `src/`-Verzeichnis in einen temporären Build-Ordner (statt das gesamte Repo inkl. `node_modules/` oder `test/`), bettet `deck-spec.json` als `window.SHOWKIT_SPEC` ein und erzeugt eine eigenständige Offline-HTML-Datei.
- **`exportDeckPdf` / `exportSpecPdf`:** Startet Playwright-Chromium headless, öffnet das gebündelte HTML und druckt exakt `1280x720`-Querformatseiten nach PDF.
- **`exportDeckPptx` / `exportSpecPptx`:** Navigiert automatisiert durch alle Folien in Playwright-Chromium, erstellt hochauflösende PNG-Screenshots und baut mit `buildPptxBuffer()` ohne externe Pakete ein vollständiges 16:9-OOXML-`.pptx`-Archiv.
