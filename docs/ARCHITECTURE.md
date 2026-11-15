# ShowKit Architektur (v2.0.0)

**Stand:** November 2026
**Ziel:** Zero-Dependency HTML5/SVG Präsentations- und Dashboard-Framework mit Hybrid-Layout, einem einheitlichen Unified Studio Editor (`/?edit`), integrierter Git-Versionierung (`/__git`), Dev-Server mit automatischem Port-Fallback sowie Single-File HTML-, PDF- und PPTX-Export.

---

## 1. Systemüberblick & Dateibaum

```text
showkit/
├── package.json                  # Scripts (dev, dev:spec, export, export:spec, test*); v2.0.0; 0 Runtime-Deps
├── bin/
│   ├── showkit-dev.js            # HTTP-Dev-Server: /, /?edit, EADDRINUSE-Fallback, PUT /__save, /__git, /__export, /__sse
│   └── showkit-export.js         # CLI: --out (.html), --pdf (.pdf), --pptx (.pptx), --spec, --title
├── src/
│   ├── engine.js                 # Core-Engine (createShow, mount, go, refitAll, dispose, setEditHandler, #editBtn/Taste E, Auto-Fit v5)
│   ├── style.js                  # THEME_DEFAULTS (13 Vars), applyTheme(), Stage-/Flow-/Canvas-CSS
│   ├── dom.js                    # DOM-/SVG-Helper: el(), S(), nf(), pct(), chip()
│   ├── components.js             # UI-Bausteine: panel, cardsRow, table, foot, legend, stackRow, staircase, stackCol, stackLegend, countUp
│   ├── charts.js                 # 11 SVG-Diagramm-Renderer + registerChart() + chartKinds()
│   ├── modules.js                # 13 Spec-Module (render + validate) + registerModule() + renderModule()
│   ├── spec.js                   # validateSpec(), renderSlideBody() (Hybrid Flow / Stage), renderSpec()
│   ├── spec-deck.js              # Boot-Einstiegspunkt für JSON-Spec-Decks (bootSpec, mapGlobalSlideIndex, ?s= Deep-Link)
│   ├── export.js                 # ES-Modul-Bundler + HTML/PDF/PPTX Exporter (exportSpecHtml, buildPptxBuffer)
│   ├── editor.js                 # Kompatibilitäts-Brücke (export * from './editor-wysiwyg.js')
│   ├── editor-wysiwyg.js         # Unified Studio Editor Orchestrator (/?edit, ?edit=1, ?edit=2)
│   └── wysiwyg/
│       ├── defaults.js           # STAGE_WIDTH/HEIGHT (960x540), 13 Modul- & 11 Chart-Defaults, 7 SLIDE_TEMPLATES
│       ├── history.js            # Pure State-/Geometrie-Helfer: History (max 50), Clipboard, alignModuleBounds, reorderModuleZ
│       ├── canvas.js             # Live-Slide-Stage (.ed-live-stage) + transparentes Fabric-Layer + Float-Toolbar + Inline-Edit
│       ├── inspector.js          # Visueller Filmstreifen mit Mini-Thumbnails & DnD, 3-Tab-Inspector inkl. Ausrichten & Ebene
│       └── preview.js            # Echte ShowKit-Live-Vorschau (Split, Modal, renderSlideMiniPreview) + specToMarkdown()
├── vendor/
│   └── fabric.min.js             # Lokal vendoriertes Fabric.js 5.3.1 (offline-fähig)
├── examples/
│   ├── demo/                     # JS-API Demo (deck.js, data.js)
│   ├── spec-demo/                # JSON-Spec Demo (deck-spec.json)
│   └── test/                     # Test-Spec-Deck (deck-spec.json)
└── test/
    ├── engine.test.js            # Core-Engine, dispose(), #editBtn, Auto-Fit, Bundler Tests
    ├── spec.test.js              # Spec-Validierung, alle 13 Module, alle 11 Charts, Hybrid-Layout
    ├── wysiwyg.test.js           # Defaults, 7 SLIDE_TEMPLATES, History, Alignment & Z-Order
    ├── editor-wysiwyg.test.mjs   # Studio-Editor-Integrationstests inkl. editor.js Re-Export-Brücke
    ├── mock.js                   # DOM-Mock für Node-Tests
    └── e2e/wysiwyg.spec.mjs      # Playwright Browser-E2E-Suite
```

Alle Dateien unter `src/` und `bin/` nutzen natives **ES-Modul-JavaScript** (`"type": "module"`, Node `>= 20`). Es existiert kein Transpiler und kein externer Bundler-Laufzeitzwang.

---

## 2. Core-Engine, Spec-Boot & Rendering-Pipeline (`src/engine.js`, `src/spec-deck.js`, `src/style.js`)

### Lebenszyklus von `createShow(options)`

`createShow(options)` in [`src/engine.js`](../src/engine.js) akzeptiert optional `brand`, `menuTitle`, `theme`, `fitDelay` sowie `onEdit(globalSlideIdx)` und erzeugt eine gekapselte Präsentationsinstanz mit folgender API:

- `mount(selectorOrEl?)`: Baut Topbar (inkl. `#editBtn` **`✎ Bearbeiten`** neben `#menuBtn`, sofern `onEdit` gesetzt ist), Fortschrittsleiste, `stage`, Folien-Container und Navigations-Drawer ins DOM auf, wendet das Theme über `applyTheme()` an, startet `ResizeObserver` sowie Event-Listener (inkl. Taste `E` für `onEdit(globalIdx())`) und ruft initial `go(0)` + `refitAll()` auf.
- `go(ti, ri, dir?)`: Aktiviert die gewünschte Folie innerhalb des Topics, startet Zahl-Animationen (`countUp`) und passt die Skalierung über `fitSlide()` an.
- `topic(name)`: Legt ein Topic an und liefert das `.slide(title, builder, so)`-API.
- `refitAll()`: Führt Auto-Fit v5 auf allen Folien nach Viewport-Änderungen neu aus.
- `setEditHandler(fn)`: Setzt oder entfernt den Editor-Wechsel-Callback dynamisch (montiert bzw. entfernt `#editBtn` im laufenden `#topbar`).
- `globalIdx()`: Berechnet den 0-basierten globalen Folienindex über alle Topics.
- **`dispose()`**: Sauberer Teardown für Tests, SPAs und Re-Mounts:
  1. Entfernt alle registrierten `window`-/`document`-Listener (inkl. `keydown`), den `#editBtn`-Click-Handler und Touch-Trigger
  2. Stoppt alle laufenden Timer, `requestAnimationFrame`- und `requestIdleCallback`-Handles sowie den `ResizeObserver`
  3. Führt Slide-eigene Cleanup-Callbacks aus und leert `rootEl`
  4. Dekrementiert den globalen Mount-Zähler `engineActiveMounts` und entfernt `#showkit-base-css` / `#showkit-deck-css`, sobald keine aktive Instanz mehr gemountet ist
  5. Setzt internen Zustand zurück, sodass ein erneutes `mount()` problemlos möglich ist

### Spec-Deep-Linking & Präsentation-zu-Editor-Sprung (`src/spec-deck.js`)

- `mapGlobalSlideIndex(topics, raw)` übersetzt `?s=<globalSlideIdx>` auf `[ti, ri]`, sodass Deep-Links aus dem Editor oder geteilte Links exakt zur gewünschten Folie springen.
- `bootSpec()` registriert im Spec-Präsentationsmodus automatisch `show.setEditHandler((idx) => { window.location.href = '/?edit=1&s=' + idx; })` (deaktiviert im Edit-Modus und bei offline geöffneten `file://`-Exports).

### Auto-Fit v5 (`fitSlide(sl)`)

Die unveränderte Kernmessung in `fitSlide(sl)` skaliert `.slide-fit` (`transform-origin: 50% 0`) ohne vorheriges Löschen der anliegenden Skalierung anhand von `deepest / cur` gegen die verfügbare Containerhöhe und -breite (`0.3 .. 1.6`).

### Theme-System (`src/style.js`)

- `THEME_DEFAULTS`: 13 kanonische Farbvariablen (`bg`, `panel`, `panel2`, `line`, `txt`, `mut`, `blue`, `green`, `lime`, `amber`, `red`, `purple`, `slate`).
- `THEME_ALIASES` (intern in `applyTheme`): Kompatibilitäts-Mapping (`ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2`/`accent-2` -> `purple`).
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

Jedes der **13 eingebauten Module** registriert `{ category, validate(m, path), render(m) }`:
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
                                                  width/minHeight analog prozentual
```

---

## 5. Unified Studio Editor (`/?edit`, `/?edit=1`, `/?edit=2`)

Seit v2.0.0 booten alle `?edit`-Varianten denselben Studio Editor in [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js); [`src/editor.js`](../src/editor.js) re-exportiert alle Symbole (`export * from './editor-wysiwyg.js'`). Beim Start liest `mountWysiwygEditor()` den Parameter `?s=<globalSlideIdx>` via `resolveGlobalSlidePos()` aus und öffnet exakt die angeforderte Folie.

### Submodule unter `src/wysiwyg/`

1. **[`src/wysiwyg/defaults.js`](../src/wysiwyg/defaults.js) (Pure ESM):** Definiert `STAGE_WIDTH = 960`, `STAGE_HEIGHT = 540`, `MODULE_KINDS` (13), `CHART_KINDS` (11), Standardgrößen (`MODULE_SIZES`), Farben, Icons, Factory-Funktionen (`getDefaultConfig()`, `getDefaultChartConfig()`) sowie **`SLIDE_TEMPLATES`** (7 Folien-Vorlagen: `blank`, `title`, `kpi-dashboard`, `two-col`, `chart-insights`, `table-summary`, `architecture`) und **`createSlideFromTemplate(id)`**.
2. **[`src/wysiwyg/history.js`](../src/wysiwyg/history.js) (Pure ESM):** Reine, DOM-unabhängige Logik für `deepClone`, `calcScaledDimensions`, Slide-History (Stack bis 50 Snapshots mit Undo/Redo), Clipboard (`cloneModuleForClipboard`, `createPastedModule` mit `+20px` Offset), **`alignModuleBounds(bounds, alignKind, 960, 540)`** (`left`, `center`, `right`, `top`, `middle`, `bottom`, `fullWidth`) sowie **`reorderModuleZ(items, index, direction)`** (`front`, `back`, `forward`, `backward`).
3. **[`src/wysiwyg/canvas.js`](../src/wysiwyg/canvas.js):** Kapselt die Zwei-Ebenen-Bühne in `.ed-stage-shell`:
   - **Live-Slide-Ebene (`.ed-live-stage`, `z-index: 1`, `pointer-events: none`):** Rendert über `loadSlide(slide, colors, meta)` und `updateSlideMeta(meta)` die echte 16:9-Folie (`.topic-tag`, `.ed-live-title`, `applyTheme`, reale `renderModule()`-DOM-/SVG-Inhalte).
   - **Transparentes Fabric-Layer (`.canvas-container` / `#fabric-canvas`, `z-index: 2`):** Liegt mit `backgroundColor: 'rgba(0,0,0,0)'` darüber und verwaltet Auswahl, 8 Resize-Handles, `20px`-Grid, `10px`-Smart-Guides, Zoom (`0.25x..4.0x`, `fitToView`), Drag & Drop und Touch-Gesten. `exportPngDataUrl(2)` rendert für den Screenshot temporär opake `createModuleVisual`-Objekte auf `themeColors.bg`.
   - **Schwebende Schnell-Toolbar (`.ed-float-toolbar`, `z-index: 15`):** Positioniert sich über dem selektierten Modul mit Sofort-Buttons (`Links`, `Mitte`, `Rechts`, `Breit`, `Vor`, `Zurück`, `Duplizieren`, `Löschen`).
   - **Doppelklick-Inline-Editor (`.ed-inline-edit-overlay`, `z-index: 30`, `.ed-title-edit-pill`):** Direkte Textbearbeitung auf Modulen (`heading`, `paragraph`, `foot`, `list`, `panel`, `kpiCards`, `table` -> `onInlineEdit`) sowie Folientitel (`y < 48` oder `.ed-title-edit-pill` -> `onSlideTitleEdit`).
4. **[`src/wysiwyg/inspector.js`](../src/wysiwyg/inspector.js):**
   - `renderOutline()`: Visueller Folien-Filmstreifen (`.ed-slide-item` mit 16:9-Live-Thumbnail `.ed-slide-thumb`, Nummer, Titel, Modulanzahl, Hover-Werkzeugen) inklusive HTML5-Drag-and-Drop zum Sortieren innerhalb und zwischen Topics.
   - `renderInspector()`: 3 Tabs (`module`, `slide`, `deck`) mit Geometrie, 9-Button-Grid **Ausrichten & Ebene** (`.ed-align-grid`), Spezialeditoren für alle 13 Module, visuellem Chart-Editor (11 Typen + `adaptChartConfig`), visuellem Tabellen-Editor, rekursivem `buildNestedModulesEditor` (`panel` & `grid2` inkl. `reorderModuleZ`), `#btn-insp-template`, `"Flow-Layout wiederherstellen"` sowie Deck-Meta- und 7-Farben-Theme-Editor.
5. **[`src/wysiwyg/preview.js`](../src/wysiwyg/preview.js):** Rendert über `renderModule()` + `applyTheme()` sowohl kompakte 16:9-Filmstreifen-Miniaturen (**`renderSlideMiniPreview`** mit `ResizeObserver`) als auch die `1280x720`-Live-Vorschau (`renderSlideIntoContainer`) im Split-Panel (`P`) und Vollbild-Modal inklusive Markdown-Ansicht (`specToMarkdown`) und Sprung in **`▶ Präsentieren`** (`/?s=<index>`).

### Zusätzliche Studio-Funktionen (`src/editor-wysiwyg.js`)

- **Vorlagen-Modal (`#template-modal` via `#btn-template` / Taste `T`):** Zeigt alle 7 `SLIDE_TEMPLATES` mit Live-Thumbnails (als neue Folie einfügen oder leere Folie füllen).
- **Auto-Save (`#btn-autosave`):** Debounced `PUT /__save` (~1,2 s nach Änderungen, Toast `"Auto-Save ✓"`).
- **Git-Versionen-Modal (`#git-modal` via `#btn-git`):** Bindet `GET /__git` und `POST /__git` (`commit`, `restore`) an und wendet wiederhergestellte Specs in-place per `applyLoadedSpec()` an (inkl. Fallback `"Kein Git-Repository erkannt"`).
- **Tastenkürzel-Hilfe (`#help-modal` via `#btn-help` / Taste `?`):** Übersicht aller Editor-Shortcuts.

---

## 6. Dev-Server, Git-API & Export-Pipeline (`bin/`, `src/export.js`)

### Dev-Server (`bin/showkit-dev.js`)

- **Unified Editor Routing:** `u.searchParams.has('edit')` (`/?edit`, `/?edit=1`, `/?edit=2`) bootet einheitlich `/src/editor-wysiwyg.js`.
- **Automatischer Port-Fallback:** Hängt `server.on('error', ...)` vor `listen()` ein; bei `EADDRINUSE` inkrementiert der Server den Port bis zu `MAX_PORT_ATTEMPTS = 15` Mal (`4173 -> 4174 -> ...`).
- **Sichere Git-Versionierungs-API (`/__git`):**
  - Führt Git ausschließlich per `execFileSync('git', argsArray, { cwd })` ohne Shell-Interpolation aus; validiert Hashes strikt gegen `/^[0-9a-f]{4,40}$/i` und prüft JSON-Bodies bis max. 4 MB.
  - `GET /__git`: Liefert `{ ok: true, isRepo, branch, dirty, specRelPath, commits }` (Fallback auf `{ isRepo: false }` außerhalb von Git-Repos oder bei JS-Decks).
  - `POST /__git` (`action: 'commit'`): Schreibt optional übergebene `spec`, führt `git add` + `git commit` auf `specRelPath` aus (oder meldet `noChanges: true`).
  - `POST /__git` (`action: 'restore'`): Liest `git show <hash>:<specRelPath>`, validiert das `topics`-Array, schreibt `deck-spec.json` zurück und liefert `{ ok: true, spec, ... }`.
- **Weitere Endpunkte:** `PUT /__save` (Spec-Persistenz), `GET /__export?format=html|pdf|pptx`, `GET /__sse` (Live-Reload bei Dateiänderungen) sowie statische Auslieferung mit Path-Traversal-Schutz.

### Single-File HTML-, PDF- & PPTX-Exporter (`src/export.js`, `bin/showkit-export.js`)

- **`bundleDeck(entryFile)`:** Löst den ES-Modul-Graphen von [`src/spec-deck.js`](../src/spec-deck.js) oder `deck.js` rekursiv auf, entfernt `import`/`export`-Syntax sauber (inklusive `import { a as b }` Alias-Bindungen) und verpackt alles zero-dep in ein einziges HTML-Dokument.
- **`exportSpecHtml(specDir, outFile, opts)`:** Kopiert ausschließlich das schlanke `src/`-Verzeichnis in einen temporären Build-Ordner, bettet `deck-spec.json` als `window.SHOWKIT_SPEC` ein und erzeugt eine eigenständige Offline-HTML-Datei.
- **`exportDeckPdf` / `exportSpecPdf`:** Startet Playwright-Chromium headless und druckt `1280x720`-Querformatseiten nach PDF.
- **`exportDeckPptx` / `exportSpecPptx`:** Erstellt in Playwright-Chromium hochauflösende Slide-Screenshots und packt mit `buildPptxBuffer()` ohne externe Pakete ein vollständiges 16:9-OOXML-`.pptx`-Archiv.
