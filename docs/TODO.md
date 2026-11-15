# ShowKit v2.0.0 - Aufgabenliste (Unified Studio Editor)

**Status:** Release v2.0.0 abgeschlossen (November 2026)

---

## Abgeschlossene Meilensteine (v2.0.0)

### 1. Unified Studio Routing, Dev-Server & Git-API
- [x] `bin/showkit-dev.js`: Einheitliches Routing (`/?edit`, `/?edit=1`, `/?edit=2` starten alle `/src/editor-wysiwyg.js`)
- [x] `bin/showkit-dev.js`: Automatischer `EADDRINUSE`-Port-Fallback (`4173 -> 4174 -> ...`, bis zu 15 Versuche)
- [x] `bin/showkit-dev.js`: Sichere Git-Endpunkte `GET /__git` & `POST /__git` (`commit`, `restore`, `execFileSync('git', ...)`, Hash-Check `/^[0-9a-f]{4,40}$/i`, Non-Git-Fallback)
- [x] `src/editor.js`: Bereinigt zur reinen ES-Modul-Brücke (`export * from './editor-wysiwyg.js'`)
- [x] `src/engine.js` & `src/spec-deck.js`: `?s=<idx>` Deep-Link-Mapping (`mapGlobalSlideIndex`), `#editBtn` (`✎ Bearbeiten`) im `#topbar`, Taste `E` zum direkten Wechsel in den Editor und sauberer `dispose()`-Cleanup (Auto-Fit v5 unangetastet)
- [x] `package.json`: Version auf `2.0.0` angehoben

### 2. Canva / PowerPoint Live-Slide-Hauptbühne & Studio-Funktionen
- [x] `src/wysiwyg/canvas.js`: Echte 16:9 Live-Slide-Bühne (`.ed-live-stage` mit `renderModule()`, `applyTheme()`, `.topic-tag`, `.ed-live-title`) hinter transparentem Fabric-Layer (`#fabric-canvas`), opaker Snapshot-Pfad für `exportPngDataUrl(2)`
- [x] `src/wysiwyg/canvas.js`: Schwebende Schnell-Toolbar (`.ed-float-toolbar`: `Links`, `Mitte`, `Rechts`, `Breit`, `Vor`, `Zurück`, `Duplizieren`, `Löschen`)
- [x] `src/wysiwyg/canvas.js`: Doppelklick-Inline-Textbearbeitung auf Modulen (`.ed-inline-edit-overlay`) und Folientitel (`y < 48` / `.ed-title-edit-pill`)
- [x] `src/wysiwyg/history.js`: Pure Geometrie- & Ebenen-Helfer `alignModuleBounds()` und `reorderModuleZ()`
- [x] `src/wysiwyg/defaults.js`: 7 `SLIDE_TEMPLATES` (`blank`, `title`, `kpi-dashboard`, `two-col`, `chart-insights`, `table-summary`, `architecture`) + `createSlideFromTemplate()`
- [x] `src/wysiwyg/preview.js` & `src/wysiwyg/inspector.js`: Visueller Folien-Filmstreifen mit echten Mini-Thumbnails (`renderSlideMiniPreview`) und HTML5-Drag-and-Drop-Sortierung sowie 9-Button-Grid **Ausrichten & Ebene** (`.ed-align-grid`)
- [x] `src/editor-wysiwyg.js`: `?s=<idx>` Startfolie, Vorlagen-Modal (`#btn-template` / Taste `T`), Auto-Save-Toggle (`#btn-autosave`, 1,2 s Debounce), Git-Versionen-Modal (`#btn-git`) und Tastenkürzel-Hilfe (`#btn-help` / Taste `?`)

### 3. Fundament aus v1.0.0 (Beibehalten)
- [x] Zero Runtime Dependencies + lokal vendoriertes `vendor/fabric.min.js` (`5.3.1`)
- [x] Alle 11 SVG-Chart-Typen (`src/charts.js`), alle 13 Spec-Module (`src/modules.js`), Hybrid-Layout (`src/spec.js`), `THEME_DEFAULTS` (`src/style.js`)
- [x] Single-File HTML-, PDF- und PPTX-Exporter (`src/export.js`, `bin/showkit-export.js`)

### 4. Qualitätssicherung & Dokumentation (v2.0.0)
- [x] Unit- und Integrationstests (`test/engine.test.js`, `test/spec.test.js`, `test/wysiwyg.test.js`, `test/editor-wysiwyg.test.mjs`) sowie E2E-Suite (`test/e2e/wysiwyg.spec.mjs`) aktualisiert
- [x] Alle 8 Markdown-Dokumente (`README.md`, `QUICKSTART.md`, `KNOWLEDGE.md`, `WYSIWYG-EDITOR-DOKUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/TODO.md`, `docs/CHANGELOG.md`) auf ShowKit v2.0.0 aktualisiert

---

## Offener Backlog für v2.1+ (Optional)

- [ ] **Multi-Selektion & Gruppen-Verteilung:** Mehrere Module gleichzeitig auf der Bühne selektieren, verschieben und gleichmäßig verteilen (`Distribute H/V`)
- [ ] **Globale Folien-History:** Undo/Redo für Folien-Hinzufügen, Löschen und Filmstreifen-Reihenfolge über Slide-Grenzen hinweg
- [ ] **Bild-/Asset-Management:** Eigenes Bild-Modul (`image`) mit lokalem Asset-Upload-Endpunkt in `bin/showkit-dev.js`
- [ ] **Kollaboratives Editing:** Gemeinsame Live-Bearbeitung mehrerer Clients über WebSockets
