# ShowKit - Projektwissen

## Ursprung & Kontext
- Entstanden aus der Analyse des SETTLER-Decks (Nov 2026) mit dem Ziel, die Präsentations-Engine vom Inhalt zu trennen und als wiederverwendbares Framework auszubauen.
- Arbeitsverzeichnis: `/Users/tobiaspfitzner/Documents/projects/showkit` (aktueller Entwicklungsstand v1.0.0 auf `rework-wysiwyg`).

## Architektur (v1.0.0)
- `bin/showkit-dev.js` - Zero-Dependency HTTP-Dev-Server (`/` Präsentation, `/?edit=1` klassischer DOM-Editor, `/?edit=2` modularer WYSIWYG-Editor, `PUT /__save`, `GET /__export?format=html|pdf|pptx`, `GET /__sse` Live-Reload).
- `bin/showkit-export.js` - Export-CLI (`--out` HTML, `--pdf` PDF, `--pptx` PPTX, `--spec`, `--title`).
- `src/engine.js` - Präsentations-Engine (`createShow`: `mount()`, `go()`, `topic()`, `refitAll()`, `dispose()` mit vollständigem Listener-/Timer-/Observer-/CSS-Cleanup) inklusive **Auto-Fit v5**.
- `src/style.js` - CSS-Basis-Styles, `THEME_DEFAULTS` (13 Variablen), `THEME_ALIASES`, `applyTheme()` sowie Runtime-Styles für Flow- und 16:9-Canvas-Stage (`.wysiwyg-stage-runtime`).
- `src/charts.js` - 11 SVG-Diagrammtypen (`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`, `bar`, `donut`, `pie`, `line`, `stackedBar`) mit CSS-Theme-Variablen plus `registerChart()`.
- `src/components.js` - UI-Komponenten (`panel`, `cardsRow`, `table`, `foot`, `legend`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `countUp`).
- `src/dom.js` - DOM-/SVG-Hilfsfunktionen (`el`, `S`, `nf`, `pct`, `chip`).
- `src/modules.js` - 13 deklarative Spec-Module (`heading`, `paragraph` mit `html`, `list`, `kpiCards` mit `items`, `chart`, `table`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `panel`, `grid2`, `foot`) mit Validierung + `registerModule()`.
- `src/spec.js` & `src/spec-deck.js` - Spec-Validierung (`validateSpec`) und Hybrid-Renderer (`renderSlideBody`: automatisches Flow-Layout ohne `_editor` bzw. präzise 16:9-Stage-Positionierung bei `_editor`).
- `src/export.js` - ES-Modul-Bundler (`bundleDeck`, inkl. Alias-Imports `as`), optimiertes `exportSpecHtml()` (kopiert nur `src/`), sowie Playwright-basierter PDF- und zero-dep OOXML-PPTX-Exporter (`buildPptxBuffer`).
- `src/editor-wysiwyg.js` & `src/wysiwyg/{defaults,history,canvas,inspector,preview}.js` - Modularer Fabric.js-WYSIWYG-Editor mit lokalem [`vendor/fabric.min.js`](vendor/fabric.min.js), echter ShowKit-Live-Vorschau, Nested-Module-Editor (`panel`/`grid2`), verlustfreier History (max. 50) & Clipboard.
- `src/editor.js` - Klassischer DOM-Inline-Editor (`?edit=1`).

## Auto-Fit v5 (das Kronjuwel)
- Problem bei generierten Folien: Inhalt läuft bei kleineren/größeren Viewports oder vielen Datenpunkten aus dem `1280x720`-Rahmen.
- Lösung in `fitSlide(sl)`: Binäre Suche (8 Schritte) über den `--fit`-Faktor (`0.58` .. `1.00`), prüft `scrollHeight` gegen verfügbare Höhe (`ch - pt - pb - fH - 2`) und skaliert Typografie, Abstände, `.kpi .v`, `.tchart`, `.hbars` und `.g2` proportional.
- Bleibt im Flow-Modus Standard; visuell auf `960x540` positionierte Canvas-Folien nutzen `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`).

## Konventionen
- **Zero Runtime Dependencies:** `package.json` hat keine Laufzeitabhängigkeiten. `vendor/fabric.min.js` (`5.3.1`) ist für den Offline-WYSIWYG direkt eingebettet; `playwright` steht nur in `devDependencies` für E2E-Tests und PDF/PPTX-Export.
- **ES-Module überall:** `"type": "module"`, Node.js `>= 20`, kein Transpiler/Webpack nötig.
- **Dark-Theme-Palette (`THEME_DEFAULTS`):** `#070d1a` (`bg`), `#0f172a` (`panel`), `#38bdf8` (`blue`), `#a855f7` (`purple`) sowie `THEME_ALIASES` (`ink`, `muted`, `accent`, `accent2`).
- **Keine Geviertstriche (Em-Dashes)** in UI-Texten und Beispiel-Copy.
- **Tests:** `npm test` (`engine.test.js`, `spec.test.js`, `wysiwyg.test.js`, `editor-wysiwyg.test.mjs`) sowie `npm run test:e2e` (`test/e2e/wysiwyg.spec.mjs`).

## Stand & Meilensteine
- **v0.1.x:** Core-Engine mit Auto-Fit v5, erste Charts/Komponenten, JS-Demo, Dev-Server & HTML-Bundler, DOM-Editor (`?edit=1`) und erstes JSON-Spec-Grundgerüst.
- **v1.0.0 (`rework-wysiwyg`):** Vollständige Produktreife mit `dispose()`-Lifecycle, allen 11 SVG-Charts mit CSS-Variablen, allen 13 Spec-Modulen, Hybrid-Layout (Flow + 16:9 Canvas Stage `_editor`), modularem WYSIWYG-Editor (`src/wysiwyg/*`, echte ShowKit-Live-Vorschau, Nested-Editor, `PUT /__save`, Theme-Inspector), vendortem `vendor/fabric.min.js`, PDF- und PPTX-Export sowie E2E-Testsuite (inklusive Bereinigung früherer Editor-Altlasten).
