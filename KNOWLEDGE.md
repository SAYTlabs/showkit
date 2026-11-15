# ShowKit - Projektwissen

## Ursprung & Kontext
- Entstanden aus der Analyse des SETTLER-Decks (Nov 2026) mit dem Ziel, die Präsentations-Engine vom Inhalt zu trennen und als wiederverwendbares Framework auszubauen.
- Arbeitsverzeichnis: `/Users/tobiaspfitzner/Documents/projects/showkit` (aktueller Stand v2.0.0 auf `feat/unified-studio-editor` bzw. `main`).

## Architektur (v2.0.0)
- `bin/showkit-dev.js` - Zero-Dependency HTTP-Dev-Server auf `127.0.0.1` mit automatischem `EADDRINUSE`-Port-Fallback (`4173 -> 4174 ...`, max. 15 Versuche), einheitlichem Studio-Editor-Routing (`/?edit`, `/?edit=1`, `/?edit=2` starten alle `/src/editor-wysiwyg.js`), `PUT /__save`, `GET / POST /__git` (sichere `execFileSync('git', ...)`-Aufrufe ohne Shell-Interpolation), `GET /__export?format=html|pdf|pptx` und `GET /__sse` Live-Reload.
- `bin/showkit-export.js` - Export-CLI (`--out` HTML, `--pdf` PDF, `--pptx` PPTX, `--spec`, `--title`).
- `src/engine.js` - Präsentations-Engine (`createShow`: `mount()`, `go()`, `topic()`, `refitAll()`, `dispose()`, `setEditHandler()`, `globalIdx()`) mit **Auto-Fit v5**, `#editBtn` (`✎ Bearbeiten`) und Taste `E` für den direkten Wechsel in den Editor.
- `src/style.js` - CSS-Basis-Styles, `THEME_DEFAULTS` (13 Variablen), `THEME_ALIASES`, `applyTheme()` sowie Runtime-Styles für Flow- und 16:9-Canvas-Stage (`.wysiwyg-stage-runtime`).
- `src/charts.js` - 11 SVG-Diagrammtypen (`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`, `bar`, `donut`, `pie`, `line`, `stackedBar`) mit CSS-Theme-Variablen plus `registerChart()`.
- `src/components.js` - UI-Komponenten (`panel`, `cardsRow`, `table`, `foot`, `legend`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `countUp`).
- `src/dom.js` - DOM-/SVG-Hilfsfunktionen (`el`, `S`, `nf`, `pct`, `chip`).
- `src/modules.js` - 13 deklarative Spec-Module (`heading`, `paragraph` mit `html`, `list`, `kpiCards` mit `items`, `chart`, `table`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `panel`, `grid2`, `foot`) mit Validierung + `registerModule()`.
- `src/spec.js` & `src/spec-deck.js` - Spec-Validierung (`validateSpec`), Hybrid-Renderer (`renderSlideBody`), `bootSpec()` und `mapGlobalSlideIndex()` für `?s=<idx>` Deep-Linking sowie automatische Verdrahtung von `setEditHandler()` in der Präsentationsansicht.
- `src/export.js` - ES-Modul-Bundler (`bundleDeck`, inkl. Alias-Imports `as`), optimiertes `exportSpecHtml()` (kopiert nur `src/`), sowie Playwright-basierter PDF- und zero-dep OOXML-PPTX-Exporter (`buildPptxBuffer`).
- `src/editor-wysiwyg.js` & `src/wysiwyg/{defaults,history,canvas,inspector,preview}.js` - Einheitlicher Unified Studio Editor (`/?edit`) mit lokalem [`vendor/fabric.min.js`](vendor/fabric.min.js):
  - `defaults.js`: Pure ESM mit 13 Modul-Defaults, 11 Chart-Defaults und 7 `SLIDE_TEMPLATES` (`createSlideFromTemplate()`).
  - `history.js`: Pure ESM für verlustfreie Snapshots, Undo/Redo (max. 50), Clipboard sowie `alignModuleBounds()` und `reorderModuleZ()`.
  - `canvas.js`: Live-Slide-Hauptbühne (`.ed-live-stage` hinter transparentem `#fabric-canvas`), schwebende Schnell-Toolbar (`.ed-float-toolbar`), Doppelklick-Inline-Editor (`.ed-inline-edit-overlay`, `.ed-title-edit-pill`) und opakes `exportPngDataUrl(2)`.
  - `inspector.js`: Visueller Folien-Filmstreifen mit echten Mini-Thumbnails + HTML5-Drag-and-Drop-Sortierung, 9-Button-Grid *Ausrichten & Ebene*, Nested-Editor (`panel`/`grid2`), Chart-/Tabellen- und Theme-Editoren.
  - `preview.js`: Echte ShowKit-Live-Vorschau (Split, Modal, `renderSlideMiniPreview`) und `specToMarkdown()`.
  - `editor-wysiwyg.js`: `?s=<idx>`-Boot, 7-Vorlagen-Modal (`#btn-template`), Auto-Save-Toggle (`#btn-autosave`, 1,2 s Debounce), Git-Versionen-Modal (`#btn-git`) und Tastenkürzel-Hilfe (`#btn-help` / `?`).
- `src/editor.js` - Reine Kompatibilitäts-Brücke (`export * from './editor-wysiwyg.js'`), sodass auch direkte Importe auf den Unified Studio Editor zeigen.

## Auto-Fit v5 (das Kronjuwel)
- Problem bei generierten Folien: Inhalt läuft bei kleineren/größeren Viewports oder vielen Datenpunkten aus dem Rahmen.
- Lösung in `fitSlide(sl)`: Berechnet die natürliche unskalierte Inhaltshöhe (mit `transform-origin: 50% 0` und ohne vorheriges Löschen des Transforms), prüft gegen verfügbare Höhe und Breite (`0.3 .. 1.6`) und setzt `fit.style.transform = scale(...)`.
- Bleibt im Flow-Modus Standard; visuell auf `960x540` positionierte Canvas-Folien nutzen `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`). Die Kernmessung in `fitSlide()` bleibt unverändert erhalten.

## Konventionen
- **Zero Runtime Dependencies:** `package.json` hat keine Laufzeitabhängigkeiten. `vendor/fabric.min.js` (`5.3.1`) ist für den Offline-Studio-Editor direkt eingebettet; `playwright` steht nur in `devDependencies` für E2E-Tests und PDF/PPTX-Export.
- **ES-Module überall:** `"type": "module"`, Node.js `>= 20`, kein Transpiler/Webpack nötig.
- **Dark-Theme-Palette (`THEME_DEFAULTS`):** `#070d1a` (`bg`), `#0f172a` (`panel`), `#38bdf8` (`blue`), `#c084fc` (`purple`) sowie Aliasse (`ink`, `muted`, `accent`, `accent2`, `accent-2`).
- **Keine Geviertstriche (Em-Dashes)** in UI-Texten und Beispiel-Copy.
- **Sicherheit im Dev-Server:** Git-Befehle laufen ausschließlich via `execFileSync('git', argsArray)` mit Hash-Validierung (`/^[0-9a-f]{4,40}$/i`), ohne Shell-Interpolation.
- **Tests:** `npm test` (`engine.test.js`, `spec.test.js`, `wysiwyg.test.js`, `editor-wysiwyg.test.mjs`) sowie `npm run test:e2e` (`test/e2e/wysiwyg.spec.mjs`).

## Stand & Meilensteine
- **v0.1.x:** Core-Engine mit Auto-Fit v5, erste Charts/Komponenten, JS-Demo, Dev-Server & HTML-Bundler, DOM-Editor (`?edit=1`) und erstes JSON-Spec-Grundgerüst.
- **v1.0.0 (`rework-wysiwyg`):** Produktreife mit `dispose()`-Lifecycle, allen 11 SVG-Charts mit CSS-Variablen, allen 13 Spec-Modulen, Hybrid-Layout (Flow + 16:9 Canvas Stage `_editor`), modularem WYSIWYG-Editor (`src/wysiwyg/*`), vendortem `vendor/fabric.min.js`, PDF- und PPTX-Export sowie E2E-Testsuite.
- **v2.0.0 (Unified Studio Editor):** Vereinheitlichung auf einen einzigen Studio Editor (`/?edit`, `/?edit=1`, `/?edit=2`, `src/editor.js`-Brücke), Präsentations-Sprung (`#editBtn` / `E`, `?s=<idx>`), Live-Slide-Hauptbühne (`.ed-live-stage` + transparentes Fabric-Layer), schwebende Schnell-Toolbar, Ausrichtungs- & Ebenen-Werkzeuge, Doppelklick-Inline-Edit, visueller Filmstreifen mit Mini-Thumbnails & DnD, 7 Folien-Vorlagen (`SLIDE_TEMPLATES`), Auto-Save, Tastenkürzel-Hilfe (`?`), automatischer Port-Fallback bei `EADDRINUSE` sowie integrierte Git-Versionierung (`GET/POST /__git` + `#btn-git`).
