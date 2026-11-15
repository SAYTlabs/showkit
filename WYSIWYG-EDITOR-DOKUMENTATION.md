# ShowKit Unified Studio Editor Dokumentation (`/?edit`)

**Version:** 2.0.0
**Stand:** November 2026
**Zielplattform:** ShowKit v2.0.0, moderner Desktop- & Tablet-Browser

---

## Inhaltsverzeichnis

1. [Überblick & Architektur](#1-überblick--architektur)
2. [Schnellstart & Aufruf](#2-schnellstart--aufruf)
3. [Benutzeroberfläche im Detail](#3-benutzeroberfläche-im-detail)
4. [Alle 13 Module, 11 Chart-Typen & 7 Folien-Vorlagen](#4-alle-13-module-11-chart-typen--7-folien-vorlagen)
5. [Live-Slide-Bühne, Schnell-Toolbar, Inline-Edit & Snapping](#5-live-slide-bühne-schnell-toolbar-inline-edit--snapping)
6. [Inspector, Ausrichten, Nested-Module & Theme-Editor](#6-inspector-ausrichten-nested-module--theme-editor)
7. [Echte ShowKit-Live-Vorschau, Filmstreifen & Markdown](#7-echte-showkit-live-vorschau-filmstreifen--markdown)
8. [Hybrid-Layout, Auto-Save, Git-Versionierung & Export](#8-hybrid-layout-auto-save-git-versionierung--export)
9. [Tastaturkürzel, Maus & Touch](#9-tastaturkürzel-maus--touch)
10. [Browser-Unterstützung, Tests & Status v2.0.0](#10-browser-unterstützung-tests--status-v200)

---

## 1. Überblick & Architektur

Seit ShowKit v2.0.0 existiert genau **ein einheitlicher Unified Studio Editor**: Alle Editor-URLs (`/?edit`, `/?edit=1` und `/?edit=2`) booten [`src/editor-wysiwyg.js`](src/editor-wysiwyg.js) mit den fünf Submodulen unter `src/wysiwyg/`. Die frühere Datei [`src/editor.js`](src/editor.js) fungiert als schlanke ES-Modul-Brücke (`export * from './editor-wysiwyg.js'`), sodass auch direkte Importe auf denselben Studio Editor verweisen.

Das Bearbeitungserlebnis orientiert sich an Canva und PowerPoint: Statt abstrakter Platzhalter-Kästchen siehst du auf der Hauptbühne direkt die echte gerenderte 16:9-ShowKit-Folie (Live-DOM, SVG-Charts, KPIs, Tabellen und Theme-Farben), überlagert von einem transparenten 8-Punkt-Resize-, Snap- und Inline-Edit-Layer.

### Modulare Dateistruktur (v2.0.0)

```text
src/
├── editor.js                # Re-Export-Brücke auf ./editor-wysiwyg.js
├── editor-wysiwyg.js        # Unified Studio Orchestrator: ?s= Deep-Link, Toolbar, Vorlagen-/Git-/Hilfe-Modal, Auto-Save
└── wysiwyg/
    ├── defaults.js          # Stage (960x540), Defaults für 13 Module & 11 Charts, 7 SLIDE_TEMPLATES
    ├── history.js           # Lossless Snapshots, Undo/Redo (max. 50), Clipboard, alignModuleBounds, reorderModuleZ
    ├── canvas.js            # Live-Slide-Stage (.ed-live-stage), Fabric-Handles, .ed-float-toolbar, Inline-Edit
    ├── inspector.js         # Visueller Filmstreifen mit Mini-Thumbnails & DnD, 3-Tab-Inspector inkl. Ausrichten
    └── preview.js           # Echte ShowKit-Live-Vorschau (Split, Modal, renderSlideMiniPreview) + Markdown
vendor/
└── fabric.min.js            # Lokal vendoriertes Fabric.js 5.3.1 (Offline-Betrieb ohne CDN-Zwang)
```

### Wichtige Designprinzipien

- **Offline-fähig ohne Laufzeitabhängigkeiten:** `loadFabric()` in [`src/wysiwyg/canvas.js`](src/wysiwyg/canvas.js) lädt primär `/vendor/fabric.min.js` (`5.3.1`). Nur falls diese lokale Datei nicht erreichbar ist, greift ein CDN-Fallback (`cdnjs.cloudflare.com`, `5.3.1`).
- **Nahtloser Präsentations-Editor-Wechsel:** In der Präsentationsansicht (`/` oder `/?s=<idx>`) öffnet der Button **`✎ Bearbeiten`** (`#editBtn`) in der Topbar oder die Taste **`E`** direkt dieselbe Folie im Studio Editor (`/?edit=1&s=<idx>`). Umgekehrt startet **`▶ Präsentieren`** (`#btn-present`) direkt auf dieser Folie (`/?s=<idx>`).
- **Verlustfreie History:** [`src/wysiwyg/history.js`](src/wysiwyg/history.js) speichert vollständige `deepClone`-Snapshots pro Folie (bis zu 50 Einträge) plus reine Geometrie- und Z-Order-Helfer (`alignModuleBounds`, `reorderModuleZ`).
- **Hybrid-Layout-Kompatibilität:** Hand- oder KI-erstellte Flow-Specs lassen sich direkt laden. Erst beim Verschieben, Skalieren oder Ausrichten auf der Stage (oder bei Vorlagen mit `_editor`) werden `_editor: { x, y, w, h }`-Koordinaten gespeichert.

---

## 2. Schnellstart & Aufruf

```bash
# Spec-Demo-Server starten (Standard-Port 4173)
npm run dev:spec

# Oder eigenes Deck starten (optional mit Wunschport; automatisches Ausweichen bei Belegung)
node bin/showkit-dev.js pfad/zum/deck 4173 --open
```

Ist der gewählte Port belegt (`EADDRINUSE`), weicht [`bin/showkit-dev.js`](bin/showkit-dev.js) automatisch auf den nächsten freien Port aus (`4174`, `4175`, ..., bis zu 15 Versuche) und protokolliert z. B.: `showkit dev: Port 4173 belegt, weiche aus auf Port 4174`.

Anschließend im Browser öffnen:

- **Unified Studio Editor:** `http://127.0.0.1:4173/?edit` (auch `/?edit=1` und `/?edit=2` starten denselben Editor)
- **Studio Editor auf bestimmter Folie:** `http://127.0.0.1:4173/?edit=1&s=2`
- **Präsentationsansicht:** `http://127.0.0.1:4173/` (oder `/?s=<index>`)

Beim Laden prüft [`src/editor-wysiwyg.js`](src/editor-wysiwyg.js) `params.has('edit')`, setzt `window.__SHOWKIT_EDIT = true`, liest `window.SHOWKIT_SPEC` oder lädt `/deck-spec.json` per `fetch`, springt bei gesetztem `?s=<idx>` auf die gewünschte Folie und startet `mountWysiwygEditor(rawSpec, specUrl)`.

---

## 3. Benutzeroberfläche im Detail

Der Editor nutzt eine 3-Spalten-Workbench (`#wysiwyg-editor`) mit fester Top-Toolbar und unterer Statusleiste:

### Top-Toolbar (`.ed-toolbar`)

- **Folien & Vorlagen:** `+ Folie` (`#btn-add-slide`, fügt sofort eine neue Folie ein), `✨ Vorlage...` (`#btn-template`, öffnet den 7-Vorlagen-Dialog), `Duplizieren` (`#btn-dup-slide`), `Löschen` (`#btn-del-slide`)
- **Verlauf:** `↶ Undo` (`#btn-undo`), `↷ Redo` (`#btn-redo`) mit dynamischem Disabled-Status
- **Canvas-Steuerung:** `Raster` (`#btn-grid`, `20px`), `Snap` (`#btn-snap`), `−` (`#btn-zoom-out`), Zoom-Anzeige (`#zoom-val`), `+` (`#btn-zoom-in`), `1:1` (`#btn-zoom-reset` / `fitToView`)
- **Vorschau & Präsentation:** `Split-Vorschau` (`#btn-split-preview`), `Vorschau` (`#btn-preview` Modal), `▶ Präsentieren` (`#btn-present` -> `/?s=<globalIndex>`)
- **Export, Versionierung & Speichern:** `PNG` (`#btn-export-png`, `2x`-Export), `Export ▾` (`#btn-export-more` für `HTML`, `PDF`, `PPTX`, `JSON`), `Auto-Save: Aus / An ✓` (`#btn-autosave`), `Git-Versionen` (`#btn-git`), `?` (`#btn-help`) sowie `Speichern` (`#btn-save`) mit Dirty-Indikator (`#ed-dirty-dot`)

### Linke Seitenleiste (`.ed-left-panel`, 2 Tabs)

1. **Gliederung (`data-tab="outline"`):**
   - Topic-Header (`.ed-topic-header`) mit Inline-Umbenennung per Doppelklick, `+` (Folie im Topic), Hoch/Runter, Duplizieren und Löschen sowie `+ Neues Thema` (`#btn-add-topic`)
   - **Visueller Folien-Filmstreifen (`.ed-slide-item`):** Jede Folienkarte zeigt eine echte 16:9-Miniaturvorschau (`.ed-slide-thumb`), Foliennummer, Titel, Modulanzahl-Badge, Hover-Werkzeuge und unterstützt **HTML5 Drag & Drop** zum Umordnen innerhalb eines Topics oder über Topic-Grenzen hinweg
2. **Module (`data-tab="modules"`):**
   - Gruppierte Modul-Palette (`.ed-palette`) für alle 13 Modultypen (Text, Data, Layout)
   - Unterstützung für **Drag & Drop** direkt auf die gewünschte Stage-Position sowie **Klick zum Einfügen**

### Mittlerer Arbeitsbereich (`.ed-canvas-area`)

- Zentrierte `.ed-stage-shell` mit der `960x540` Live-Slide-Ebene (`.ed-live-stage`) hinter dem transparenten Fabric.js-Interaktionslayer (`#fabric-canvas`), der Schwebenden Schnell-Toolbar (`.ed-float-toolbar`), der Titel-Bearbeitungs-Pill (`.ed-title-edit-pill`) und dem Inline-Texteditor (`.ed-inline-edit-overlay`)
- Optional eingeblendetes rechtsseitiges **Split-Preview-Panel** (`#split-preview-panel`), das Änderungen an Inhalten, Koordinaten und Theme-Farben live mit der echten ShowKit-Engine rendert

### Rechte Seitenleiste (`.ed-inspector`, 3 Tabs)

- **`Modul` (`module`):** Geometrie (`X`, `Y`, `B`, `H`), 9-Button-Grid **Ausrichten & Ebene** (`.ed-align-grid`) und typspezifischer Inhaltseditor des selektierten Moduls
- **`Folie` (`slide`):** Folientitel, Menü-Kurztitel, Checkboxen `centered` / `countUp`, Layout-Modus-Anzeige, Button `Flow-Layout wiederherstellen`, Button `✨ Vorlage...` (`#btn-insp-template`), Themenname und klickbare Liste der Folienmodule
- **`Deck` (`deck`):** Deck-Metadaten (`brand`, `menuTitle`) und Live-Theme-Farbwähler

---

## 4. Alle 13 Module, 11 Chart-Typen & 7 Folien-Vorlagen

### Modul-Katalog (`src/wysiwyg/defaults.js`)

| Kategorie (Palette) | Typ (`type`) | Standardgröße (`MODULE_SIZES`) | Beschreibung & Felder |
|---|---|---|---|
| **Text** | `heading` | `600 x 60` | Überschrift (`text`, `level: 1..4`) |
| **Text** | `paragraph` | `480 x 120` | HTML-Fließtext (`html`) |
| **Text** | `list` | `420 x 140` | Aufzählung oder nummerierte Liste (`items`, `ordered`) |
| **Text** | `foot` | `840 x 40` | Fußnote / Quellenzeile (`html`; in `src/modules.js` unter `Layout` registriert) |
| **Data** | `kpiCards` | `840 x 120` | KPI-Kartenreihe (`items: [{ label, value?, valueText?, dec?, unit?, delta?, sub?, tone? }]`) |
| **Data** | `chart` | `480 x 280` | SVG-Diagramm (`kind`, `cfg`, `legend?`, `fmt?`) |
| **Data** | `table` | `520 x 200` | Datentabelle (`headers`, `rows`) |
| **Data** | `stackRow` | `640 x 60` | Horizontale Stapelzeile (`name`, `parts: [{ nm?, v, color? }]`, `total?`, `fmt?`) |
| **Data** | `staircase` | `480 x 200` | Treppen-/Stufendiagramm (`title?`, `steps`, `color?`, `total?`) |
| **Data** | `stackCol` | `180 x 260` | Vertikale Stapelsäule (`segs: [{ n?, v, c? }]`, `total?`, `height?`) |
| **Data** | `stackLegend` | `520 x 60` | Segment-Legende (`segs: [{ n, v?, c? }]`) |
| **Layout** | `panel` | `440 x 240` | Gerahmter Container (`title?`, `modules: Module[]`, `grow?`) |
| **Layout** | `grid2` | `840 x 280` | 2-Spalten-Layout (`columns: [{ title?, modules: Module[] }]`) |

### Unterstützte Diagrammtypen (`CHART_KINDS`)

Alle 11 Diagrammtypen aus [`src/charts.js`](src/charts.js) werden sowohl auf der Live-Slide-Hauptbühne als auch im visuellen Chart-Editor und der Live-Vorschau vollständig unterstützt:

1. `bar` - Säulendiagramm
2. `donut` - Ringdiagramm (`centerLabel`, `centerSub`, `innerRadius`)
3. `pie` - Kreisdiagramm
4. `line` - Liniendiagramm
5. `stackedBar` - Gestapelte Säulen
6. `comboBarLine` - Kombi Balken + Linie
7. `lineMulti` - Mehrlinien-Diagramm
8. `groupedBars` - Gruppierte Säulen
9. `hbars` - Horizontale Balken
10. `gauge` - Tacho / Gauge
11. `waterfall` - Wasserfalldiagramm

Beim Wechsel des Diagrammtyps im Inspector übernimmt `adaptChartConfig(oldKind, oldCfg, newKind)` vorhandene Datenreihen automatisch in die Zielstruktur, sodass Datenpunkte beim Ausprobieren verschiedener Visualisierungen erhalten bleiben.

### Die 7 Folien-Vorlagen (`SLIDE_TEMPLATES`)

Über **`✨ Vorlage...`** (`#btn-template`, Taste **`T`** oder `#btn-insp-template` im Folien-Inspector) öffnet sich `#template-modal` (`.ed-tpl-modal`) mit Live-Miniaturvorschauen für alle 7 Vorlagen aus [`src/wysiwyg/defaults.js`](src/wysiwyg/defaults.js) (`createSlideFromTemplate(id)`):

| ID | Name | Aufbau / Enthaltene Module |
|---|---|---|
| `blank` | **Leere Folie** | Überschrift (`heading`, H2) + Textabsatz (`paragraph`) |
| `title` | **Titelfolie / Kapitel** | `centered: true`, Kicker (`heading` H4) + Haupttitel (`heading` H1) + Untertitel (`paragraph`) |
| `kpi-dashboard` | **KPI-Dashboard** | `countUp: true`, 4 KPI-Karten (`kpiCards`) + `comboBarLine`-Chart + Fußnote (`foot`) |
| `two-col` | **2-Spalten-Vergleich** | `grid2` mit vorbefüllten linken & rechten Spalten (`paragraph` + `list`) + Fußnote (`foot`) |
| `chart-insights` | **Chart & Kernaussagen** | `bar`-Chart links (`x:40, y:50, w:500, h:370`) + Insights-`panel` rechts (`x:560, y:50, w:360, h:370`) + `foot` |
| `table-summary` | **Datentabelle & Fazit** | `table` oben + Management-Fazit-`panel` unten + Fußnote (`foot`) |
| `architecture` | **Architektur & Prozess** | `staircase` + `stackRow` + `stackLegend` |

Jede Karte bietet **"Als neue Folie"** (fügt die Vorlage direkt nach der aktuellen Folie ein) und bei noch leeren Folien zusätzlich **"Aktuelle füllen"**. Alle 7 Vorlagen erzeugen schema-valide ShowKit-Specs (`validateSpec()` ohne Fehler).

---

## 5. Live-Slide-Bühne, Schnell-Toolbar, Inline-Edit & Snapping

### Zwei-Ebenen-Bühne (`.ed-stage-shell`)

- **`STAGE_WIDTH = 960`, `STAGE_HEIGHT = 540`:** Exaktes 16:9-Koordinatensystem passend zur Runtime-Stage.
- **`.ed-live-stage` (`z-index: 1`, `pointer-events: none`):** Rendert die echte ShowKit-Folie in voller Detailtreue (inkl. `.topic-tag`, `.ed-live-title`, `applyTheme(colors)` und realem `renderModule()`-DOM/SVG) synchron zu `loadSlide(slide, colors, meta)` und `updateSlideMeta(meta)`.
- **Transparentes Fabric-Interaktionslayer (`#fabric-canvas` / `.canvas-container`, `z-index: 2`):** Liegt deckungsgleich über der Live-Folie, hält Modul-Interaktionen (Auswahl, 8 Resize-Handles, Verschieben, `20px`-Raster, `10px`-Smart-Snap-Guides) aktiv und zeigt feine Rahmen statt deckender Platzhalter.
- **Sauberer PNG-Export (`exportPngDataUrl(2)`):** Schaltet die Fabric-Objekte für den Snapshot kurzzeitig auf opake Modul-Visuals (`createModuleVisual`) auf `themeColors.bg` um und stellt danach sofort die transparente Live-Bühne wieder her.

### Schwebende Schnell-Toolbar (`.ed-float-toolbar`)

Sobald ein Modul auf der Bühne selektiert ist, positioniert sich `.ed-float-toolbar` (`z-index: 15`) dynamisch direkt über dem Element und folgt jeder Bewegung, Skalierung, Zoom-Änderung und jedem Scrollen:

| Button | `data-action` | Funktion |
|---|---|---|
| `Links` | `align:left` | Linksbündig auf Bühne (`x = 40`) |
| `Mitte` | `align:center` | Horizontal zentrieren (`(960 - w) / 2`) |
| `Rechts` | `align:right` | Rechtsbündig (`960 - 40 - w`) |
| `Breit` | `align:fullWidth` | Volle Nutzbreite (`x = 40`, `w = 880`) |
| `Vor` | `z:front` | Modul ganz in den Vordergrund |
| `Zurück` | `z:back` | Modul ganz in den Hintergrund |
| `Duplizieren` | `dup` | Modul direkt duplizieren |
| `Löschen` | `del` | Modul entfernen |

### Doppelklick-Inline-Textbearbeitung (`.ed-inline-edit-overlay`, `.ed-title-edit-pill`)

- **Auf Modulen (`mouse:dblclick`):** Ein Doppelklick auf `heading`, `paragraph`, `foot`, `list`, `panel`, `kpiCards` oder `table` öffnet direkt über dem Modul einen gestalteten Inline-Editor (`.ed-inline-edit-overlay`, `z-index: 30`), vorausgefüllt mit dem aktuellen Text/HTML/Listen-/Panel-/KPI-/Tabellen-Inhalt. `Enter` (einzeilig), `Ctrl/Cmd+Enter` oder Fokusverlust übernimmt die Änderung über `onInlineEdit(id, patch)` sofort in Live-Bühne, Inspector und History; `Esc` bricht ab.
- **Folientitel direkt bearbeiten:** Doppelklick im oberen Kopfbereich der Bühne (`y < 48`) oder ein Klick auf die Pill **`✎ Titel`** (`.ed-title-edit-pill`) öffnet den Inline-Editor für `slide.title` (`onSlideTitleEdit(newTitle)`).

### Raster, Smart Guides, Auto-Layout & Zoom

- **Initiales Auto-Layout:** Flow-Folien ohne `_editor`-Koordinaten berechnet `autoLayoutSlideModules(modules)` automatisch als Startanordnung auf der `960x540`-Stage, ohne `deck-spec.json` zu verändern, bis aktiv editiert wird.
- **Mindestgrößen:** `>= 40px` Breite, `>= 28px` Höhe.
- **Raster (`GRID_SIZE = 20`) & Smart-Snap (`SNAP_THRESHOLD = 10`):** Einblendbares `20px`-Hilfsraster; Einrasten am Raster, an der Bühnenmitte sowie an Kanten und Mittelpunkten anderer Module inklusive Hilfslinien.
- **Zoom & Pan:** Stufenlos zwischen `MIN_ZOOM = 0.25` (25 %) und `MAX_ZOOM = 4.0` (400 %) in `ZOOM_STEP = 0.1`-Schritten plus `fitToView()`.
- **Kontextmenü:** Rechtsklick auf ein Modul (`Duplizieren`, `In den Vordergrund`, `In den Hintergrund`, `Kopieren (Ctrl+C)`, `Löschen (Entf)`) oder auf freie Fläche (`Einfügen (Ctrl+V)`).

---

## 6. Inspector, Ausrichten, Nested-Module & Theme-Editor

### Modul-Tab

- **Geometrie & Ausrichten & Ebene:** Eingabefelder für `X`, `Y`, `B`, `H` (`.ed-pos-inp`) sowie das **9-Button-Raster „Ausrichten & Ebene“** (`.ed-align-grid`): `Links`, `Mitte`, `Rechts`, `Oben`, `Vert. Mitte`, `Unten`, `Volle Breite`, `Nach vorn` (`forward`) und `Nach hinten` (`backward`) auf Basis von `alignModuleBounds()` und `reorderModuleZ()` in [`src/wysiwyg/history.js`](src/wysiwyg/history.js).
- **Visueller Tabellen-Editor (`buildVisualTableEditor`):** Spalten hinzufügen/umbenennen/löschen sowie Zellen interaktiv bearbeiten.
- **Visueller Chart-Editor (`buildVisualChartEditor`):** Diagrammtyp, Titel, Zahlenformat (`Standard` / `Tausender (k)`), Donut-Zentrumstexte sowie interaktive Reihen-/Datenpunkt-Editoren je nach Chart-Typ.
- **Nested-Module-Editor (`buildNestedModulesEditor`):** Kindmodule innerhalb von `panel` (`modules[]`) und `grid2` (`columns[0..1].modules[]`) aufklappen, bearbeiten, per `reorderModuleZ` umsortieren (`↑` / `↓`), löschen oder aus `NESTABLE_MODULE_KINDS` neu hinzufügen.

### Folien-Tab

- Bearbeitung von Folientitel, Menü-Kurztitel, `centered` und `countUp`.
- Anzeige, ob die Folie aktuell im Canvas-Modus (`_editor` aktiv) oder im Flow-Modus läuft.
- **`Flow-Layout wiederherstellen`** (`#btn-restore-flow`): Entfernt `_editor` von allen Modulen der Folie und ordnet die Bühne per Auto-Layout neu.
- **`✨ Vorlage...`** (`#btn-insp-template`): Öffnet direkt die Vorlagenauswahl.

### Deck- & Theme-Tab

- Bearbeitung von `brand` und `menuTitle`.
- **Live-Theme-Editor:** Color-Picker + Hex-Anzeige für die 7 primären Theme-Variablen (`bg`, `panel`, `txt`, `mut`, `blue`, `purple`, `line`) inklusive Echtzeit-Aktualisierung auf der Live-Slide-Bühne und Button **`Standardfarben wiederherstellen`**.

---

## 7. Echte ShowKit-Live-Vorschau, Filmstreifen & Markdown

[`src/wysiwyg/preview.js`](src/wysiwyg/preview.js) verwendet `renderModule()` aus [`src/modules.js`](src/modules.js) und `applyTheme()` aus [`src/style.js`](src/style.js):

- **`renderSlideMiniPreview(container, spec, topicIdx, slideIdx)`:** Rendert skalierte 16:9-Live-Miniaturen (`960x540` über `CSS transform: scale(...)` mit `ResizeObserver`) für den linken Folien-Filmstreifen und die Template-Vorschaukarten.
- **`renderSlideIntoContainer(hostEl, spec, topicIdx, slideIdx)`:** Erzeugt eine echte `1280x720`-ShowKit-Stage (Flow oder `.wysiwyg-stage-runtime`) und skaliert sie proportional in den Container.
- **Split-Preview (`P`):** Zeigt rechts neben der Bühne die laufende Live-Vorschau.
- **Vollbild-Vorschau-Modal (`#preview-modal`):** Umschalter zwischen **Live-ShowKit** und **Markdown-Ansicht** (`specToMarkdown`), Foliennavigation (`←` / `→`) und direkter Wechsel in **`Präsentieren`** (`/?s=<globalIndex>`).

---

## 8. Hybrid-Layout, Auto-Save, Git-Versionierung & Export

### Hybrid-Layout in `deck-spec.json`

```json
{
  "type": "kpiCards",
  "items": [
    { "label": "ARR", "value": 4.2, "unit": "M€", "tone": "up" }
  ],
  "_editor": { "x": 40, "y": 110, "w": 880, "h": 120 }
}
```

- Fehlt `_editor` bei allen Modulen einer Folie (oder ist `slide.layout === "flow"` gesetzt), nutzt die Präsentations-Engine das automatische **Flow-Layout** inklusive **Auto-Fit v5**.
- Sind `_editor`-Werte vorhanden (und `layout` nicht `"flow"`), rendert die Engine auf `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) relativ zu `960x540`.

### Manuelles Speichern (`PUT /__save`) & Auto-Save (`#btn-autosave`)

- **`Speichern` / `Ctrl+S`:** Sendet die vollständige Spec per `PUT /__save` an [`bin/showkit-dev.js`](bin/showkit-dev.js) und schreibt formatiertes JSON nach `deck-spec.json` (ohne Dev-Server erfolgt ein JSON-Download).
- **`Auto-Save` (`#btn-autosave`):** Bei aktivem Toggle (`Auto-Save: An ✓`) speichert der Editor jede Änderung automatisch nach ca. `1,2 s` Debounce (`1200 ms`) über `PUT /__save` und bestätigt mit Toast **`Auto-Save ✓`**.

### Integrierte Git-Versionierung (`#btn-git` -> `/__git`)

Ein Klick auf **`Git-Versionen`** in der Top-Toolbar öffnet `#git-modal` (`.ed-git-modal`):
- Lädt über **`GET /__git`** den aktuellen Branch, den Änderungsstatus (`Sauber` / `Ungespeicherte Änderungen`), `specRelPath` sowie die letzten bis zu 20 Commits (`hash`, `shortHash`, `subject`, `date`, `author`).
- Über das Feld **`Snapshot-Nachricht`** (`#git-commit-msg`) und **`Git-Snapshot speichern`** (`#git-commit-btn`) sendet der Editor `POST /__git` (`{ action: 'commit', message, spec }`), schreibt `deck-spec.json`, führt `git add` + `git commit` aus und aktualisiert die Historie sofort.
- Ein Klick auf **`Wiederherstellen`** bei einem beliebigen Commit sendet `POST /__git` (`{ action: 'restore', hash }`), lädt die ältere `deck-spec.json` aus `git show`, schreibt sie zurück und aktualisiert den geöffneten Editor in-place (`applyLoadedSpec`), ohne dass ein Browser-Reload nötig ist.
- Liegt kein Git-Repository vor (oder wird die Datei über `file://` geöffnet), zeigt das Modal sauber **`Kein Git-Repository erkannt`** ohne Fehlerabbruch.

### Export aus dem Editor

- **PNG (Toolbar-Button `#btn-export-png`):** Clientseitiger `2x`-Screenshot der aktiven Canvas-Folie.
- **JSON (Export-Menü):** Download der aktuellen `deck-spec.json`.
- **HTML / PDF / PPTX (Export-Menü):** Ruft `GET /__export?format=html|pdf|pptx` auf dem Dev-Server auf (`HTML` zero-dep, `PDF` und `PPTX` via Playwright-Chromium).

---

## 9. Tastaturkürzel, Maus & Touch

### Tastaturkürzel im Studio Editor (und Präsentation)

Das Hilfe-Modal (`#btn-help` oder Taste **`?`**) zeigt alle Studio-Kürzel direkt im Editor an:

| Kürzel | Aktion | Kontext |
|---|---|---|
| `Ctrl/Cmd + S` | Spec speichern (`PUT /__save` oder JSON-Download) | Global (auch in Eingabefeldern) |
| `Ctrl/Cmd + Z` | Rückgängig (Undo, max. 50 pro Folie) | Canvas / Editor |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Wiederherstellen (Redo) | Canvas / Editor |
| `Ctrl/Cmd + C` | Ausgewähltes Modul kopieren | Modul selektiert |
| `Ctrl/Cmd + V` | Kopiertes Modul einfügen (`+20px` Versatz) | Zwischenablage gefüllt |
| `Ctrl/Cmd + D` | Ausgewähltes Modul direkt duplizieren | Modul selektiert |
| `Entf` / `Backspace` | Ausgewähltes Modul löschen | Modul selektiert |
| `Pfeiltasten` | Modul um `1px` verschieben (`+ Shift`: `10px`) | Modul selektiert |
| `G` / `S` / `F` | Raster (`20px`) / Snap / Bühne einpassen (`fitToView`) | Außerhalb von Textfeldern |
| `P` | Split-Live-Vorschau ein-/ausblenden | Außerhalb von Textfeldern |
| `T` | Folien-Vorlagen (`#template-modal`) öffnen | Außerhalb von Textfeldern |
| `Doppelklick auf Modul / Titel` | Inline-Bearbeitung direkt auf der Live-Folie | Bühne (`#fabric-canvas` / `.ed-title-edit-pill`) |
| `?` | Tastenkürzel-Hilfe (`#help-modal`) öffnen | Außerhalb von Textfeldern |
| `←` / `→` | Vorherige / nächste Folie | Im Vorschau-Modal |
| `Esc` | Inline-Edit, Dialoge, Menüs oder Vorschau schließen | Global |
| `E` (im Präsentationsmodus) | Aktuelle Folie im Studio Editor öffnen (`/?edit=1&s=<idx>`) | Präsentation (`/` oder `/?s=<idx>`) |

### Maus- & Touch-Bedienung

- **Drag & Drop:** Module aus der linken Palette auf die Bühne ziehen; Objekte frei bewegen und an 8 Handles skalieren; Folienkarten im Filmstreifen per Drag & Drop umsortieren.
- **Zoom per Mausrad:** `Ctrl/Cmd + Mausrad` zoomt stufenweise.
- **Panning:** `Leertaste + Ziehen` oder `mittlere Maustaste + Ziehen`.
- **Touch:** Zwei-Finger-Pinch zum Zoomen, Ein-Finger-Wischen zum Scrollen/Pannen auf Tablet-Geräten.

---

## 10. Browser-Unterstützung, Tests & Status v2.0.0

### Browser-Unterstützung

| Browser | Mindestversion | Status |
|---|---|---|
| Google Chrome / Chromium | 100+ | Voll unterstützt |
| Mozilla Firefox | 100+ | Voll unterstützt |
| Apple Safari (macOS / iPadOS) | 15+ | Voll unterstützt |
| Microsoft Edge | 100+ | Voll unterstützt |

### Testabdeckung

Die Studio-Editor-Logik ist über mehrere Testebenen abgesichert:
- [`test/wysiwyg.test.js`](test/wysiwyg.test.js) - Pure Node-Tests für `defaults.js` (inkl. aller 7 `SLIDE_TEMPLATES` & `createSlideFromTemplate`), `history.js` (inkl. `alignModuleBounds` & `reorderModuleZ`), `calcScaledDimensions`, `autoLayoutSlideModules`, Clipboard & Snapshots (`npm run test:wysiwyg`)
- [`test/editor-wysiwyg.test.mjs`](test/editor-wysiwyg.test.mjs) - Integrationstests für `mountWysiwygEditor`, `src/editor.js`-Brücke, Filmstreifen, Inspector, Live-Vorschau, Undo/Redo, Save & Flow-Layout-Wiederherstellung (`npm run test:wysiwyg`)
- [`test/e2e/wysiwyg.spec.mjs`](test/e2e/wysiwyg.spec.mjs) - Playwright-Browser-E2E-Tests im echten Dev-Server: Unified `/?edit` / `/?edit=1` / `/?edit=2`, `#editBtn` + `/?s=<idx>`, Live-Slide-Bühne (`.ed-live-stage`), Floating Toolbar, Template Picker, Git-Modal / `/__git` sowie `EADDRINUSE`-Port-Fallback (`npm run test:e2e`)

### Status v2.0.0

Mit ShowKit v2.0.0 sind alle Unified-Studio-Ziele umgesetzt: ein einziger Editor unter `/?edit`, direkte Live-Slide-Bearbeitung mit schwebender Schnell-Toolbar, Ausrichtungs- & Ebenen-Werkzeugen, Doppelklick-Inline-Edit, visuellem Filmstreifen mit Drag & Drop, 7 Folien-Vorlagen, Auto-Save, Tastenkürzel-Hilfe, automatischem Port-Fallback und integrierter Git-Versionierung (`/__git`).
