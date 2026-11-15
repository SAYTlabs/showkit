# ShowKit v1.0.0 - Aufgabenliste (`rework-wysiwyg`)

**Status:** Release v1.0.0 abgeschlossen (November 2026)

---

## Abgeschlossene Meilensteine (v1.0.0)

### 1. Bereinigung, Dependencies & Vendoring
- [x] `vendor/fabric.min.js` (`5.3.1`, 311 KB) lokal eingebettet und Offline-Laden in `loadFabric()` (mit CDN-Fallback) umgesetzt
- [x] Veraltete Dateien bereinigt: früheres CommonJS-Editor-Gerüst, monolithischen WYSIWYG-Vorgänger sowie obsolete Arbeits-/Testdateien entfernt
- [x] `package.json` finalisiert: Zero runtime `dependencies`, `playwright` (`^1.65.1`) nur in `devDependencies`, konsistente npm-Scripts (`dev`, `dev:spec`, `export`, `export:spec`, `test`, `test:engine`, `test:spec`, `test:wysiwyg`, `test:e2e`)

### 2. Core-Engine, Charts & Spec-Module
- [x] `createShow().dispose()` in `src/engine.js` inklusive Cleanup aller Listener, Timer, `rAF`/Idle-Handles, `ResizeObserver` und dynamischer `<style>`-Tags (`engineActiveMounts`)
- [x] `THEME_DEFAULTS` (13 Variablen) und `THEME_ALIASES` in `src/style.js` vereinheitlicht
- [x] Alle **11 Chart-Typen** in `src/charts.js` implementiert (`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`, `bar`, `donut`, `pie`, `line`, `stackedBar`) mit CSS-Theme-Variablen
- [x] Alle **13 Spec-Module** in `src/modules.js` implementiert und validiert (`heading`, `paragraph` (`html`), `list`, `kpiCards` (`items`), `chart`, `table`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `panel`, `grid2`, `foot`)
- [x] Hybrid-Layout (Flow-Default + 16:9 Canvas Stage `.wysiwyg-stage-runtime` bei `_editor`) in `src/spec.js` implementiert

### 3. Modularer WYSIWYG-Editor (`?edit=2`)
- [x] Aufteilung in `src/editor-wysiwyg.js` + `src/wysiwyg/{defaults,history,canvas,inspector,preview}.js`
- [x] `960x540` Fabric.js-Stage mit `20px`-Grid, `10px`-Smart-Snap-Guides, Zoom (`0.25x..4.0x`, `fitToView`), Drag & Drop und Touch-Gesten
- [x] Verlustfreie History (`history.js`, max. 50 Schritte pro Folie) und Clipboard (`Ctrl+C/V/D`, `+20px` Paste-Offset)
- [x] Inspector mit 3 Tabs (`Modul`, `Folie`, `Deck`), visuellem Chart- & Tabellen-Editor, `buildNestedModulesEditor` (`panel`/`grid2`), `"Flow-Layout wiederherstellen"` und 7-Farben-Theme-Editor
- [x] Echte ShowKit-Live-Vorschau (`preview.js`: Split-Panel & Modal mit `renderModule()` + `applyTheme()`, Markdown-Ansicht, `"Präsentieren"` -> `/?s=<idx>`)
- [x] Persistenz über `PUT /__save` mit JSON-Download-Fallback sowie PNG-/HTML-/PDF-/PPTX-/JSON-Export-Menü

### 4. Export CLI & Dev-Server
- [x] `exportSpecHtml()` in `src/export.js` optimiert (kopiert nur `src/`) und Bundler-Unterstützung für Alias-Imports (`import { a as b }`) ergänzt
- [x] Playwright-gestützten PDF- (`--pdf`) und OOXML-PPTX-Export (`--pptx`, `buildPptxBuffer()`) in `src/export.js` und `bin/showkit-export.js` ergänzt
- [x] Dev-Server-Export-Endpunkt `GET /__export?format=html|pdf|pptx` in `bin/showkit-dev.js` ergänzt

### 5. Qualitätssicherung & Dokumentation
- [x] Tests in `test/engine.test.js`, `test/spec.test.js`, `test/wysiwyg.test.js`, `test/editor-wysiwyg.test.mjs` aktualisiert
- [x] Playwright E2E-Tests unter `test/e2e/wysiwyg.spec.mjs` eingerichtet
- [x] Alle 8 Markdown-Dokumente (`README.md`, `QUICKSTART.md`, `KNOWLEDGE.md`, `WYSIWYG-EDITOR-DOKUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/TODO.md`, `docs/CHANGELOG.md`) auf ShowKit v1.0.0 abgeglichen

---

## Offener Backlog für v2+ (Optional)

- [ ] **Multi-Selektion & Alignment:** Mehrere Module gleichzeitig selektieren, verschieben und zueinander ausrichten (Links, Mitte, Rechts, Verteilen)
- [ ] **Globale Folien-History:** Undo/Redo für Folien-Hinzufügen, Löschen und Topic-/Slide-Reihenfolge über Slide-Grenzen hinweg
- [ ] **Bild-/Asset-Management:** Eigenes Bild-Modul (`image`) mit lokalem Asset-Upload-Endpunkt in `bin/showkit-dev.js`
- [ ] **Kollaboratives Editing:** Gemeinsame Live-Bearbeitung mehrerer Clients über WebSockets
