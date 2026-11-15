# ShowKit v2.0.0 - Umsetzungsplan (Unified Studio Editor)

**Status:** Abgeschlossen (November 2026)
**Branch:** `feat/unified-studio-editor` (Release `v2.0.0`)
**Ziel:** Ablösung der zweigleisigen Editor-Architektur (`?edit=1` vs. `?edit=2`) durch einen einzigen **Unified Studio Editor**, Aufwertung zur echten Canva/PowerPoint-Live-Slide-Hauptbühne mit Inline-Bearbeitung, 7 Vorlagen, Ausrichtungs-Werkzeugen und Filmstreifen sowie integrierter Git-Versionierung (`/__git`) und robustem Dev-Server-Port-Fallback.

---

## Architektur-Entscheidungen (v2.0.0)

| Bereich | Ziel in v2.0.0 | Umsetzung im Repository |
|---|---|---|
| **Einheitliches Routing** | Ein einziger Studio Editor für `?edit`, `?edit=1`, `?edit=2` | [`bin/showkit-dev.js`](../bin/showkit-dev.js) prüft `searchParams.has('edit')`; [`src/editor.js`](../src/editor.js) re-exportiert [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js) |
| **Präsentations-Brücke** | Direktsprung Folie <-> Editor | `#editBtn` (`✎ Bearbeiten`) + Taste `E` in [`src/engine.js`](../src/engine.js) + `?s=<idx>` Mapping in [`src/spec-deck.js`](../src/spec-deck.js) & [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js) |
| **Live-Slide-Hauptbühne** | Echte 16:9 ShowKit-Folie hinter transparenten Handles | `.ed-live-stage` + transparentes Fabric-Layer + `.ed-float-toolbar` + `.ed-inline-edit-overlay` in [`src/wysiwyg/canvas.js`](../src/wysiwyg/canvas.js) |
| **Vorlagen & Geometrie** | Reine Node-testbare Templates & Ausrichtung | 7 `SLIDE_TEMPLATES` (`defaults.js`), `alignModuleBounds` & `reorderModuleZ` (`history.js`) ohne DOM-Abhängigkeit |
| **Git-Versionierung** | Sichere Snapshots & Ein-Klick-Restore im Browser | `GET/POST /__git` via `execFileSync('git', ...)` + `#btn-git` Modal; automatischer `EADDRINUSE`-Port-Fallback |

---

## Meilenstein-Phasen v2.0.0 (Abgeschlossen)

### Phase 1: Dev-Server, Port-Fallback, Git-API & Präsentations-Brücke ✅
- [x] [`bin/showkit-dev.js`](../bin/showkit-dev.js): Unified `?edit` / `?edit=1` / `?edit=2` Routing auf `/src/editor-wysiwyg.js` vereinheitlicht
- [x] Automatischer `EADDRINUSE`-Port-Fallback (`MAX_PORT_ATTEMPTS = 15`, `4173 -> 4174 -> ...`) vor `listen()` implementiert
- [x] Sichere Git-API (`GET /__git`, `POST /__git` für `commit` und `restore` mit Hash-Validierung `/^[0-9a-f]{4,40}$/i` und `execFileSync` ohne Shell-Interpolation) ergänzt
- [x] [`src/editor.js`](../src/editor.js) auf eine schlanke Re-Export-Brücke (`export * from './editor-wysiwyg.js'`) umgestellt
- [x] [`src/engine.js`](../src/engine.js) (ohne Eingriff in `fitSlide()`) um `onEdit`, `setEditHandler()`, `globalIdx()`, `#editBtn` (`✎ Bearbeiten`), Taste `E` und vollständigen `dispose()`-Cleanup erweitert
- [x] [`src/spec-deck.js`](../src/spec-deck.js) um `mapGlobalSlideIndex()` (`?s=<idx>`) und Editor-Button-Verdrahtung erweitert; `package.json` auf `2.0.0` aktualisiert

### Phase 2: Studio Stage Engine, Vorlagen, Ausrichtung & Mini-Thumbnails ✅
- [x] [`src/wysiwyg/defaults.js`](../src/wysiwyg/defaults.js): 7 `SLIDE_TEMPLATES` (`blank`, `title`, `kpi-dashboard`, `two-col`, `chart-insights`, `table-summary`, `architecture`) und `createSlideFromTemplate()` ergänzt
- [x] [`src/wysiwyg/history.js`](../src/wysiwyg/history.js): Reine Helper `alignModuleBounds()` (`left`, `center`, `right`, `top`, `middle`, `bottom`, `fullWidth`) und `reorderModuleZ()` (`front`, `back`, `forward`, `backward`) ergänzt
- [x] [`src/wysiwyg/canvas.js`](../src/wysiwyg/canvas.js): Zwei-Ebenen-Bühne (`.ed-live-stage` hinter transparentem `#fabric-canvas`), `.ed-float-toolbar`, Doppelklick-Inline-Texteditor (`.ed-inline-edit-overlay`, `.ed-title-edit-pill`) sowie temporär opakes Rendering für `exportPngDataUrl(2)` umgesetzt
- [x] [`src/wysiwyg/preview.js`](../src/wysiwyg/preview.js): `renderSlideMiniPreview()` für skalierte 16:9-Miniaturen im Filmstreifen und Vorlagen-Picker ergänzt

### Phase 3: Unified Studio UI, Filmstreifen, Modale & Auto-Save ✅
- [x] [`src/wysiwyg/inspector.js`](../src/wysiwyg/inspector.js): Visuelle `.ed-slide-item`-Filmstreifenkarten mit Live-Thumbnails und HTML5-Drag-and-Drop-Sortierung sowie 9-Button-Grid **Ausrichten & Ebene** (`.ed-align-grid`) umgesetzt
- [x] [`src/editor-wysiwyg.js`](../src/editor-wysiwyg.js): `?s=<idx>` Deep-Link-Boot, `#btn-template` Modal (Taste `T`), `#btn-autosave` (1,2 s Debounce), `#btn-git` Historie/Snapshot/Restore-Modal, `#btn-help` Tastenkürzel-Modal (`?`) sowie vollständige Stage-Callback-Verdrahtung ergänzt

### Phase 4: Verifizierung & Dokumentation ✅
- [x] Unit- und Integrations-Tests (`test/engine.test.js`, `test/spec.test.js`, `test/wysiwyg.test.js`, `test/editor-wysiwyg.test.mjs`) sowie Playwright-E2E-Tests (`test/e2e/wysiwyg.spec.mjs`) auf alle v2.0.0-Funktionen erweitert
- [x] Alle 8 Markdown-Dokumente (`README.md`, `QUICKSTART.md`, `KNOWLEDGE.md`, `WYSIWYG-EDITOR-DOKUMENTATION.md`, `docs/ARCHITECTURE.md`, `docs/PLAN.md`, `docs/TODO.md`, `docs/CHANGELOG.md`) auf ShowKit v2.0.0 aktualisiert

---

## Fundament (v1.0.0, Abgeschlossen ✅)
- Zero-Runtime-Dependencies (`vendor/fabric.min.js` lokal eingebettet, `playwright` nur als `devDependency`)
- Core-Engine (`dispose()`), 11 SVG-Charts mit CSS-Theme-Variablen, 13 Spec-Module, Hybrid-Layout (Flow + `.wysiwyg-stage-runtime`), HTML-/PDF-/PPTX-Export-CLI (`src/export.js`, `bin/showkit-export.js`)

---

## Ausblick für v2.1+ (Backlog)

- Multi-Selektion mehrerer Module auf der Stage (gemeinsam verschieben, ausrichten, gruppiert skalieren und gleichmäßig verteilen)
- Folienübergreifende globale Undo-/Redo-History (inklusive Folien-Hinzufügen, Löschen und Filmstreifen-Reordering)
- Bild- und Asset-Modul (`image`) mit lokalem Upload-Endpunkt in `bin/showkit-dev.js`
- Kollaboratives Echtzeit-Editing über WebSockets
