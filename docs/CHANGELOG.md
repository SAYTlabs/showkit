# Changelog

Alle wesentlichen Änderungen an ShowKit werden in dieser Datei im Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/) dokumentiert.

---

## [1.0.0] - 2026-11-15

Vollständige Konsolidierung und Überarbeitung auf Basis des Branches `rework-wysiwyg`: modulare WYSIWYG-Architektur, Hybrid-Layout, vollständige 13 Spec-Module & 11 Chart-Typen, `dispose()`-Lifecycle sowie HTML-, PDF- und PPTX-Export.

### Added
- **Core-Engine Lifecycle (`src/engine.js`):** Neue `dispose()`-Methode auf dem Rückgabeobjekt von `createShow()` zum sauberen Aufräumen von Event-Listenern, Timern, `requestAnimationFrame`/Idle-Handles, `ResizeObserver`, Slide-Cleanups sowie `<style>`-Tags (`engineActiveMounts`), inklusive Re-Mount-Unterstützung.
- **5 neue SVG-Chart-Typen (`src/charts.js`):** `bar`, `donut` (mit `innerRadius`, `centerLabel`, `centerSub`), `pie`, `line` (Adapter auf `lineMulti`) und `stackedBar` - zusätzlich zu `comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge` und `waterfall` (insgesamt 11 Built-in-Charts).
- **4 neue Spec-Module (`src/modules.js`):** `stackRow`, `staircase`, `stackCol` und `stackLegend` zusätzlich zu `heading`, `paragraph`, `list`, `kpiCards`, `chart`, `table`, `panel`, `grid2` und `foot` (insgesamt 13 Built-in-Module).
- **Hybrid-Layout (`src/spec.js`, `src/style.js`):** Automatischer Wechsel zwischen Flow-Layout (Standard ohne `_editor`-Koordinaten) und 16:9 Canvas Stage (`.wysiwyg-stage-runtime` / `.wysiwyg-module-runtime` bei gesetzten `_editor: { x, y, w, h }`-Koordinaten) sowie expliziter Override per `slide.layout = "flow"`.
- **Theme-Alias-System (`src/style.js`):** `THEME_DEFAULTS` (13 Variablen) und `THEME_ALIASES` (`ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2`/`accent-2` -> `purple`).
- **Modularer WYSIWYG-Editor (`src/editor-wysiwyg.js` + `src/wysiwyg/*`):**
  - Aufgeteilt in `defaults.js`, `history.js`, `canvas.js`, `inspector.js` und `preview.js`.
  - Lokal vendoriertes [`vendor/fabric.min.js`](../vendor/fabric.min.js) (`5.3.1`, offline-fähig, CDN nur als Fallback).
  - Echte ShowKit-Live-Vorschau (`renderModule()` + `applyTheme()`) in Split-Panel (`P`) und Vollbild-Modal inklusive Markdown-Vorschau (`specToMarkdown`) und Direktstart `Präsentieren` (`/?s=<index>`).
  - Verlustfreie pro-Folie Undo-/Redo-History (bis 50 Einträge) und Zwischenablage (`Ctrl+C/V/D` mit `+20px` Paste-Offset).
  - Visueller Chart-Editor mit Live-Typkonvertierung (`adaptChartConfig`) für alle 11 Diagrammtypen, visueller Tabellen-Editor und rekursiver `buildNestedModulesEditor` für verschachtelte Kindmodule in `panel` und `grid2`.
  - Deck-Meta-Editor, Live-7-Farben-Theme-Inspector und `"Flow-Layout wiederherstellen"`-Aktion.
  - Export-Menü im Editor für PNG (`2x`), JSON, HTML, PDF und PPTX.
- **PDF- & PPTX-Export (`src/export.js`, `bin/showkit-export.js`, `bin/showkit-dev.js`):**
  - CLI-Flags `--pdf <datei.pdf>` und `--pptx <datei.pptx>` via Playwright-Chromium (`exportDeckPdf`, `exportSpecPdf`, `exportDeckPptx`, `exportSpecPptx`) und zero-dep OOXML/ZIP-Packer (`buildPptxBuffer`).
  - Dev-Server-Endpunkt `GET /__export?format=html|pdf|pptx` für direkte Browser-Downloads aus `?edit=2`.
- **Tests:** Erweiterte Node-Tests (`test/engine.test.js`, `test/spec.test.js`, `test/wysiwyg.test.js`, `test/editor-wysiwyg.test.mjs`) sowie Playwright-Browser-E2E-Tests (`test/e2e/wysiwyg.spec.mjs`).

### Changed
- **CSS-Theme-Integration in Charts (`src/charts.js`):** Alle 11 SVG-Charts referenzieren CSS-Theme-Variablen (`--line`, `--mut`, `--txt`, `--blue`, `--purple`, etc.) dynamisch.
- **Spec-Schema-Standardisierung (`src/modules.js`):** Einheitliche Feldnamen (`paragraph.html`, `kpiCards.items`, Normalisierung von Aliases wie `stackRow.label`/`items` und `stackCol`/`stackLegend` `items` -> `segs`).
- **Export-Optimierung & Bundler (`src/export.js`):** `exportSpecHtml()` kopiert beim Bundlen ausschließlich das `src/`-Verzeichnis statt des gesamten Repositories; `bundleDeck()` unterstützt nun auch `import { a as b }` Alias-Bindungen.
- **Dev-Scripts (`package.json`):** Einheitliche Skriptnamen `dev`, `dev:spec`, `export`, `export:spec`, `test`, `test:engine`, `test:spec`, `test:wysiwyg`, `test:e2e`; `playwright` (`^1.65.1`) sauber als `devDependency` geführt bei null Laufzeitabhängigkeiten.
- **Dokumentation:** Alle 8 Markdown-Dateien (`README.md`, `QUICKSTART.md`, `KNOWLEDGE.md`, `WYSIWYG-EDITOR-DOKUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/TODO.md`, `docs/CHANGELOG.md`) auf ShowKit v1.0.0 abgestimmt.

### Removed
- Veraltetes, unbenutztes CommonJS-Editor-Gerüst unter `src/editor/` vollständig entfernt.
- Monolithische Vorgänger-Datei `src/editor-wysiwyg-old.js` entfernt.
- Veraltete Testdatei `test/ui-components.test.mjs` sowie temporäre Arbeitsdatei `prompt.md` entfernt.

---

## [0.1.0] - 2026-11-14

Initiales Release der ShowKit Core-Engine und des CLI-Toolings.

### Added
- `createShow()` Core-Engine (`src/engine.js`) mit **Auto-Fit v5**, Topic-/Slide-Navigation, Fullscreen, Presenter-Notizen und Slide-Drawer.
- Erste 6 SVG-Charts (`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`) und UI-Komponenten (`src/components.js`).
- Zero-Dependency HTTP-Dev-Server (`bin/showkit-dev.js`) mit SSE-Live-Reload und klassischem DOM-Editor (`?edit=1`, `src/editor.js`).
- Single-File HTML-Bundler (`bin/showkit-export.js`, `src/export.js`).
- Erstes deklaratives JSON-Spec-Format (`deck-spec.json`) und Beispiel-Decks (`examples/demo`, `examples/spec-demo`).
