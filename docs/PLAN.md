# ShowKit v1.0.0 - Umsetzungsplan (`rework-wysiwyg`)

**Status:** Abgeschlossen (November 2026)
**Branch:** `rework-wysiwyg`
**Ziel:** Konsolidierung der ShowKit-Engine, Vervollständigung des JSON-Spec- & Chart-Ökosystems, vollständige Modularisierung des WYSIWYG-Editors (`?edit=2`), Offline-Bereitstellung von Fabric.js, Multi-Format-Export (HTML/PDF/PPTX) sowie Absicherung durch Unit-, Integrations- und E2E-Tests.

---

## Architektur-Entscheidungen

| Bereich | Ziel in v1.0.0 | Umsetzung im Repository |
|---|---|---|
| **Runtime-Abhängigkeiten** | Zero Runtime Dependencies, Offline-Editor | `package.json` ohne `dependencies`; `fabric.min.js` (`5.3.1`) in [`vendor/fabric.min.js`](../vendor/fabric.min.js); `playwright` nur als `devDependency` |
| **Module-Format** | Einheitliche ES-Module (Node >= 20, Browser) | Sämtlicher Code in `src/` und `bin/` als ES-Module (`"type": "module"`) statt CommonJS-Mischung |
| **WYSIWYG-Editor** | Modulare 5-Datei-Subarchitektur + Orchestrator | [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js) + `src/wysiwyg/{defaults,history,canvas,inspector,preview}.js` |
| **Layout-Modell** | Hybrid: Flow-Default + optionale 16:9 Canvas Stage | `src/spec.js` & `src/style.js`: Flow ohne `_editor`, `.wysiwyg-stage-runtime` bei `_editor` |
| **Test-Runner** | Schnelle Zero-Dep Node-Tests + Playwright E2E | `node test/*.test.{js,mjs}` via `npm test` + `node test/e2e/wysiwyg.spec.mjs` via `npm run test:e2e` |

---

## Phasenübersicht (Abgeschlossen)

### Phase 0: Inventur, Cleanup & Vendoring ✅
- [x] `vendor/fabric.min.js` (`5.3.1`, 311 KB) lokal im Repository eingebettet (`loadFabric()` primär lokal, CDN als Fallback)
- [x] Obsoleten/toten Code bereinigt: früheres CommonJS-Editor-Gerüst, monolithischen WYSIWYG-Vorgänger sowie veraltete Arbeitsdateien entfernt
- [x] `package.json` bereinigt: Scripts (`dev`, `dev:spec`, `export`, `export:spec`, `test`, `test:engine`, `test:spec`, `test:wysiwyg`, `test:e2e`) und `playwright` in `devDependencies` festgelegt

### Phase 1: Core-Engine & Theme-Härtung ✅
- [x] `createShow()` in [`src/engine.js`](../src/engine.js) um vollständige `dispose()`-Lifecycle-Methode erweitert (Listener, Timer, `rAF`/`requestIdleCallback`, `ResizeObserver`, `#showkit-base-css`/`#showkit-deck-css` Cleanup bei 0 aktiven Mounts, Re-Mount-Fähigkeit)
- [x] `THEME_DEFAULTS` (13 kanonische Variablen) und `THEME_ALIASES` (`ink`, `muted`, `accent`, `accent2`) in [`src/style.js`](../src/style.js) standardisiert

### Phase 2: Chart-Erweiterung & Spec-Module ✅
- [x] [`src/charts.js`](../src/charts.js) auf alle **11 Chart-Typen** erweitert (`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`, `bar`, `donut`, `pie`, `line`, `stackedBar`) mit durchgängiger CSS-Variablen-Unterstützung
- [x] [`src/modules.js`](../src/modules.js) auf alle **13 Spec-Module** mit konsistenten Schemas & Aliases erweitert (`heading`, `paragraph` mit `html`, `list`, `kpiCards` mit `items`, `chart`, `table`, `stackRow`, `staircase`, `stackCol`, `stackLegend`, `panel`, `grid2`, `foot`)

### Phase 3: Hybrid-Layout (Flow + 16:9 Canvas Stage) ✅
- [x] `renderSlideBody()` in [`src/spec.js`](../src/spec.js) implementiert automatische Erkennung: Flow-Layout als Default (100 % kompatibel zu manuellen/KI-Specs) und `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) bei `_editor: { x, y, w, h }`
- [x] Explizites `"layout": "flow"` sowie Editor-Button `"Flow-Layout wiederherstellen"` integriert

### Phase 4: Modularer WYSIWYG-Editor (`?edit=2`) ✅
- [x] Monolithische Editor-Struktur in [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js) + 5 klar getrennte Submodule unter `src/wysiwyg/` zerlegt (`defaults.js`, `history.js`, `canvas.js`, `inspector.js`, `preview.js`)
- [x] Alle 13 Modul-Editoren, visueller Chart-Editor (alle 11 Typen mit `adaptChartConfig`), visueller Tabellen-Editor und `buildNestedModulesEditor` (`panel` & `grid2`) implementiert
- [x] Echte ShowKit-Live-Vorschau (`renderSlideIntoContainer` mit `renderModule()` + `applyTheme()`) im Split-Panel (`P`) und Vollbild-Modal inklusive Markdown-Ansicht und `"Präsentieren"`-Link integriert
- [x] Verlustfreie pro-Folie Undo-/Redo-History (max. 50) & Clipboard (`Ctrl+C/V/D`) in `history.js` implementiert
- [x] `PUT /__save` Server-Persistenz (mit JSON-Download-Fallback) und Theme-/Deck-Inspector aufgebaut

### Phase 5: Export-CLI & Dev-Server-Endpunkte ✅
- [x] [`src/export.js`](../src/export.js): `exportSpecHtml()` optimiert (kopiert nur `src/` statt Gesamt-Repo) und ES-Bundler um `import { a as b }` Alias-Bindungen erweitert
- [x] PDF-Export (`exportDeckPdf` / `exportSpecPdf`) via Playwright-Chromium implementiert
- [x] PPTX-Export (`exportDeckPptx` / `exportSpecPptx`) inklusive zero-dep OOXML/ZIP-Packer (`buildPptxBuffer`) implementiert
- [x] [`bin/showkit-export.js`](../bin/showkit-export.js) um `--pdf` und `--pptx` sowie [`bin/showkit-dev.js`](../bin/showkit-dev.js) um `GET /__export?format=html|pdf|pptx` erweitert

### Phase 6: Test-Suite & Dokumentation ✅
- [x] Unit- und Integrationstests aktualisiert und ausgebaut (`test/engine.test.js`, `test/spec.test.js`, `test/wysiwyg.test.js`, `test/editor-wysiwyg.test.mjs`)
- [x] Playwright E2E-Testsuite unter `test/e2e/wysiwyg.spec.mjs` eingerichtet (`npm run test:e2e`)
- [x] Alle 8 Markdown-Dokumente auf v1.0.0 vereinheitlicht

---

## Ausblick für v2+ (Backlog)

- Multi-Selektion und Ausrichtungs-Toolbar (links/mittig/rechts, gleichmäßig verteilen) auf der Canvas
- Folienübergreifende Undo-/Redo-History inklusive Outline-Reordering
- Upload-/Asset-Verwaltung für lokale Bilder im Dev-Server
- Echtzeit-Kollaboration über WebSockets
