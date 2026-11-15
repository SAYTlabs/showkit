# ShowKit WYSIWYG-Editor Dokumentation (`?edit=2`)

**Version:** 1.0.0
**Stand:** November 2026
**Branch / Zielplattform:** ShowKit v1.0.0 (`rework-wysiwyg`), moderner Desktop- & Tablet-Browser

---

## Inhaltsverzeichnis

1. [Überblick & Architektur](#1-überblick--architektur)
2. [Schnellstart & Aufruf](#2-schnellstart--aufruf)
3. [Benutzeroberfläche im Detail](#3-benutzeroberfläche-im-detail)
4. [Alle 13 Module & 11 Chart-Typen](#4-alle-13-module--11-chart-typen)
5. [Canvas-Funktionen, Raster & Snapping](#5-canvas-funktionen-raster--snapping)
6. [Inspector, Nested-Module & Theme-Editor](#6-inspector-nested-module--theme-editor)
7. [Echte ShowKit-Live-Vorschau & Markdown](#7-echte-showkit-live-vorschau--markdown)
8. [Hybrid-Layout, Speichern & Export](#8-hybrid-layout-speichern--export)
9. [Tastaturkürzel, Maus & Touch](#9-tastaturkürzel-maus--touch)
10. [Browser-Unterstützung, Tests & Roadmap](#10-browser-unterstützung-tests--roadmap)

---

## 1. Überblick & Architektur

Der ShowKit WYSIWYG-Editor (`?edit=2`) ermöglicht visuelles Gestalten, Anordnen und Bearbeiten von `deck-spec.json`-Präsentationen direkt im Browser. Im Unterschied zur früheren DOM-Variante (`?edit=1`, [`src/editor.js`](src/editor.js)) arbeitet `?edit=2` mit einer modularen `960x540`-Fabric.js-Arbeitsfläche, einer echten ShowKit-Live-Vorschau und direkter Dev-Server-Persistenz (`PUT /__save`).

### Modulare Dateistruktur (v1.0.0)

```text
src/
├── editor-wysiwyg.js        # Orchestrator: Workbench-UI, Toolbar, History/Clipboard, Save/Export, Shortcuts
└── wysiwyg/
    ├── defaults.js          # Stage-Konstanten (960x540), Defaults für alle 13 Module & 11 Charts
    ├── history.js           # Verlustfreie Snapshots, Undo/Redo (max. 50) & Clipboard (+20px Paste)
    ├── canvas.js            # Fabric.js-Controller, Raster (20px), Smart-Guides, Zoom, Auto-Layout
    ├── inspector.js         # Outline + 3-Tab-Inspector (Modul, Folie, Deck) inkl. Nested-Editor
    └── preview.js           # Echte ShowKit-Live-Vorschau (Split & Modal) + Markdown-Export
vendor/
└── fabric.min.js            # Lokal vendoriertes Fabric.js 5.3.1 (Offline-Betrieb ohne CDN-Zwang)
```

### Wichtige Designprinzipien

- **Offline-fähig ohne Laufzeitabhängigkeiten:** `loadFabric()` in [`src/wysiwyg/canvas.js`](src/wysiwyg/canvas.js) lädt primär `/vendor/fabric.min.js` (`5.3.1`). Nur falls diese lokale Datei nicht erreichbar ist, greift ein CDN-Fallback (`cdnjs.cloudflare.com`, `5.3.1`).
- **Verlustfreie History:** [`src/wysiwyg/history.js`](src/wysiwyg/history.js) speichert vollständige `deepClone`-Snapshots pro Folie (bis zu 50 Einträge). Jeder Undo-/Redo-Schritt stellt exakte Modul-Konfigurationen und `_editor`-Koordinaten inklusive Auswahl wieder her.
- **Hybrid-Layout-Kompatibilität:** Bestehende hand- oder KI-erstellte Flow-Specs lassen sich direkt laden. Erst beim Verschieben, Skalieren oder Einfügen auf der Canvas werden `_editor: { x, y, w, h }`-Koordinaten geschrieben.

---

## 2. Schnellstart & Aufruf

```bash
# Spec-Demo-Server starten (Standard-Port 4173)
npm run dev:spec

# Oder eigenes Deck starten
node bin/showkit-dev.js pfad/zum/deck --port 4173
```

Anschließend im Browser öffnen:

- **WYSIWYG-Editor:** `http://localhost:4173/?edit=2`
- **Präsentationsansicht:** `http://localhost:4173/` (bzw. `/?s=<index>` für direkte Folienwahl)
- **Klassischer DOM-Editor:** `http://localhost:4173/?edit=1`

Beim Laden mit `?edit=2` setzt [`src/editor-wysiwyg.js`](src/editor-wysiwyg.js) `window.__SHOWKIT_EDIT = true`, liest `window.SHOWKIT_SPEC` oder lädt `/deck-spec.json` per `fetch` und ruft `mountWysiwygEditor(rawSpec, specUrl)` auf.

---

## 3. Benutzeroberfläche im Detail

Der Editor nutzt eine 3-Spalten-Workbench mit fester Top-Toolbar und unterer Statusleiste:

### Top-Toolbar

- **Folien-Aktionen:** `+ Folie`, `Duplizieren`, `Löschen` (Schutz gegen Löschen der allerletzten Folie)
- **Verlauf:** `Undo` (`#btn-undo`), `Redo` (`#btn-redo`) mit dynamischem Disabled-Status
- **Canvas-Steuerung:** `Grid` (`#btn-grid`, `20px`), `Snap` (`#btn-snap`), `Zoom -` / `Fit` (`#btn-zoom-reset`) / `Zoom +` mit prozentualer Zoom-Anzeige
- **Vorschau & Präsentation:** `Split-Vorschau` (`#btn-split-preview`), `Vorschau` (`#btn-preview` Modal), `Präsentieren` (`#btn-present` wechselt zu `/?s=<globalIndex>`)
- **Export & Speichern:** `PNG` (`#btn-export-png`, `2x`-Export), Dropdown `Export` (`#btn-export-more` für `HTML`, `PDF`, `PPTX`, `JSON`) sowie `Speichern` (`#btn-save`) mit Dirty-Indikator

### Linke Seitenleiste (2 Tabs)

1. **Outline (`outline`):**
   - Baumansicht aller Topics und Folien mit Inline-Umbenennung per Doppelklick
   - Folien pro Topic duplizieren, verschieben und löschen
   - Darunter Liste aller Module der aktuell ausgewählten Folie zur schnellen Selektion
2. **Module (`modules`):**
   - Gruppierte Modul-Palette für alle 13 Modultypen (Text, Daten, Layout)
   - Unterstützung für **Drag & Drop** direkt auf die gewünschte Stage-Position sowie **Klick zum Einfügen**

### Mittlerer Arbeitsbereich

- Zentrierte `960x540` Fabric.js-Canvas (16:9-Verhältnis entsprechend der Runtime-Stage)
- Optional eingeblendetes rechtsseitiges **Split-Preview-Panel** (`#split-preview-panel`), das Änderungen an Inhalten, Koordinaten und Theme-Farben live mit der echten ShowKit-Engine rendert

### Rechte Seitenleiste (3 Inspector-Tabs)

- **`Modul`** (`module`): Geometrie, Z-Order und typspezifischer Inhaltseditor des selektierten Moduls
- **`Folie`** (`slide`): Folientitel, Menü-Titel, Sprechernotizen, Layout-Modus-Anzeige und Rücksetz-Button für Flow-Layout
- **`Deck`** (`deck`): Präsentations-Metadaten und Live-Theme-Farbwähler

---

## 4. Alle 13 Module & 11 Chart-Typen

### Modul-Katalog (`src/wysiwyg/defaults.js`)

| Kategorie (Palette) | Typ (`type`) | Standardgröße (`MODULE_SIZES`) | Beschreibung & Felder |
|---|---|---|---|
| **Text** | `heading` | `880 x 60` | Überschrift (`text`, `level: 1..4`) |
| **Text** | `paragraph` | `560 x 100` | HTML-Fließtext (`html`) |
| **Text** | `list` | `520 x 180` | Aufzählung oder nummerierte Liste (`items`, `ordered`) |
| **Text** | `foot` | `880 x 44` | Fußnote / Quellenzeile (`html`; in `src/modules.js` unter `Layout` registriert) |
| **Daten** | `kpiCards` | `880 x 120` | KPI-Kartenreihe (`items: [{ label, value?, valueText?, dec?, unit?, delta?, sub?, tone? }]`) |
| **Daten** | `chart` | `520 x 300` | SVG-Diagramm (`kind`, `cfg`, `legend?`, `fmt?`) |
| **Daten** | `table` | `640 x 240` | Datentabelle (`headers`, `rows`) |
| **Daten** | `stackRow` | `560 x 72` | Horizontale Stapelzeile (`name`, `parts: [{ nm?, v, color? }]`, `total?`, `fmt?`) |
| **Daten** | `staircase` | `520 x 220` | Treppen-/Stufendiagramm (`title?`, `steps`, `color?`, `total?`) |
| **Daten** | `stackCol` | `180 x 220` | Vertikale Stapelsäule (`segs: [{ n?, v, c? }]`, `total?`, `height?`) |
| **Daten** | `stackLegend` | `460 x 90` | Segment-Legende (`segs: [{ n, v?, c? }]`) |
| **Layout** | `panel` | `420 x 280` | Gerahmter Container (`title?`, `modules: Module[]`, `grow?`) |
| **Layout** | `grid2` | `880 x 320` | 2-Spalten-Layout (`columns: [{ title?, modules: Module[] }]`) |

### Unterstützte Diagrammtypen (`CHART_KINDS`)

Alle 11 Diagrammtypen aus [`src/charts.js`](src/charts.js) werden sowohl im Canvas als auch im visuellen Chart-Editor und der Live-Vorschau vollständig unterstützt:

1. `comboBarLine` - Balken + Linie
2. `lineMulti` - Mehrfach-Liniendiagramm
3. `groupedBars` - Gruppierte Balken
4. `hbars` - Horizontale Balken
5. `gauge` - Halbkreis-Tachometer
6. `waterfall` - Wasserfalldiagramm
7. `bar` - Säulendiagramm
8. `donut` - Ringdiagramm (`centerLabel`, `centerSub`, `innerRadius`)
9. `pie` - Kreisdiagramm
10. `line` - Liniendiagramm
11. `stackedBar` - Gestapelte Balken

Beim Wechsel des Diagrammtyps im Inspector übernimmt `adaptChartConfig(oldKind, oldCfg, newKind)` vorhandene Datenreihen automatisch in die Zielstruktur, sodass Datenpunkte beim Ausprobieren verschiedener Visualisierungen erhalten bleiben.

---

## 5. Canvas-Funktionen, Raster & Snapping

### Koordinatensystem & Auto-Layout

- **Stage-Größe:** `STAGE_WIDTH = 960`, `STAGE_HEIGHT = 540` (exaktes 16:9-Format).
- **Initiales Auto-Layout:** Wird eine Flow-Folie ohne `_editor`-Koordinaten geladen, berechnet `autoLayoutSlideModules(modules)` automatische Startpositionen und -größen auf der Stage, ohne die ursprüngliche JSON-Spec zu verändern, bis aktiv editiert wird.
- **Mindestgrößen:** `>= 40px` Breite, `>= 28px` Höhe; Beim Skalieren über Canvas-Handles wird das Modul-Visual pixelgenau neu gezeichnet (kein verzerrtes CSS-/Canvas-Stretching).

### Raster, Smart Guides & Zoom

- **Raster (`GRID_SIZE = 20`):** Einblendbares `20px`-Hilfsraster auf der Stage.
- **Smart-Snap (`SNAP_THRESHOLD = 10`):** Rastet während des Verschiebens am Raster, an der vertikalen/horizontalen Stage-Mitte sowie an Außenkanten und Mittelpunkten anderer Module auf derselben Folie ein und blendet temporäre Ausrichtungslinien (Guides) ein.
- **Zoom & Pan:** Stufenloses Zoomen zwischen `MIN_ZOOM = 0.25` (25 %) und `MAX_ZOOM = 4.0` (400 %) in `ZOOM_STEP = 0.1`-Schritten sowie automatisches `fitToView()`.
- **Kontextmenü:** Rechtsklick auf ein Modul bietet `Duplizieren`, `In den Vordergrund`, `In den Hintergrund`, `Kopieren (Ctrl+C)` und `Löschen (Entf)`; Rechtsklick auf freie Canvas-Fläche bietet bei gefüllter Zwischenablage `Einfügen (Ctrl+V)`.

---

## 6. Inspector, Nested-Module & Theme-Editor

### Modul-Tab

- **Geometrie & Ebene:** Direkte Eingabe von `X`, `Y`, `B` (Breite), `H` (Höhe), Z-Order (`Vordergrund` / `Hintergrund`), `Duplizieren` und `Löschen`.
- **Visueller Tabellen-Editor (`buildVisualTableEditor`):** Spalten hinzufügen/umbenennen/löschen sowie Zeilen interaktiv bearbeiten.
- **Visueller Chart-Editor (`buildVisualChartEditor`):** Diagrammtyp, Titel, Zahlenformat (`Standard` / `Tausender (k)`), Donut-Zentrumstexte sowie interaktive Reihen-/Datenpunkt-Editoren je nach Chart-Typ.
- **Nested-Module-Editor (`buildNestedModulesEditor`):** Kindmodule innerhalb von `panel` (`modules[]`) und `grid2` (`columns[0..1].modules[]`) direkt aufklappen, bearbeiten, umsortieren (`↑` / `↓`), löschen oder aus `NESTABLE_MODULE_KINDS` (alle Modultypen außer `panel` und `grid2`) neu hinzufügen.

### Folien-Tab

- Bearbeitung von Folientitel, Menü-Titel und Sprechernotizen (`notes`).
- Anzeige, ob die Folie aktuell im Canvas-Modus (`_editor`-Koordinaten aktiv) oder im Flow-Modus läuft.
- Schaltfläche **`Flow-Layout wiederherstellen`**: Entfernt `_editor` von allen Modulen dieser Folie, zeichnet die Canvas im Auto-Layout neu und speichert einen Undo-Snapshot.

### Deck- & Theme-Tab

- Bearbeitung von `title`, `subtitle`, `brand`, `badge` und `footer`.
- **Live-Theme-Editor:** Color-Picker + Hex-Anzeige für die 7 primären Theme-Variablen (`bg`, `panel`, `txt`, `mut`, `blue`, `purple`, `line`) inklusive Vorschau-Update in Echtzeit und Button **`Standardfarben wiederherstellen`**.

---

## 7. Echte ShowKit-Live-Vorschau & Markdown

[`src/wysiwyg/preview.js`](src/wysiwyg/preview.js) nutzt keine künstlichen Nachbauten, sondern `renderModule()` aus [`src/modules.js`](src/modules.js) und `applyTheme()` aus [`src/style.js`](src/style.js):

- **`renderSlideIntoContainer(slide, spec, container)`** erzeugt eine echte `1280x720`-ShowKit-Stage (inklusive Hybrid-Layout: Flow oder `.wysiwyg-stage-runtime` bei `_editor`), rendert reale DOM-Elemente und SVGs und skaliert diese proportional in die verfügbare Containerbreite.
- **Split-Preview (`P`):** Synchronisiert jede Canvas-Bewegung und jede Inspector-Änderung sofort in der rechten Vorschau-Spalte.
- **Vollbild-Vorschau-Modal:** Bietet Umschalter zwischen **Live-ShowKit** und **Markdown-Ansicht** (`specToMarkdown`) sowie Foliennavigation (`←` / `→`) und den Sprung in **`Präsentieren`** (`/?s=<globalIndex>`).

---

## 8. Hybrid-Layout, Speichern & Export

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
- Sind `_editor`-Werte vorhanden (und `layout` nicht `"flow"`), rendert die Präsentations-Engine auf `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) mit prozentualer Positionierung relativ zu `960x540`.

### Speichern (`PUT /__save`)

Beim Auslösen von `Speichern` oder `Ctrl+S` synchronisiert der Editor die aktuellen Canvas-Daten und sendet die vollständige Spec per `PUT /__save` an [`bin/showkit-dev.js`](bin/showkit-dev.js). Der Dev-Server schreibt das formatierte JSON direkt in `deck-spec.json`. Läuft kein Dev-Server (oder wird die Datei lokal geöffnet), löst der Editor automatisch einen sicheren Download als `deck-spec.json` aus.

### Export aus dem Editor

- **PNG (Toolbar-Button):** Clientseitiger `2x`-Screenshot der aktiven Canvas-Folie (`canvas.toDataURL`) ohne Raster-/Snap-Hilfslinien.
- **JSON (Export-Menü):** Download der aktuellen `deck-spec.json`.
- **HTML / PDF / PPTX (Export-Menü):** Ruft `GET /__export?format=html|pdf|pptx` auf dem Dev-Server auf und lädt die erzeugte Datei herunter (`HTML` zero-dep, `PDF` und `PPTX` via Playwright-Chromium).

---

## 9. Tastaturkürzel, Maus & Touch

### Tastaturkürzel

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
| `P` | Split-Live-Vorschau ein-/ausblenden | Außerhalb von Textfeldern |
| `G` | `20px`-Raster ein-/ausblenden | Außerhalb von Textfeldern |
| `S` | Grid-/Smart-Snap ein-/ausblenden | Außerhalb von Textfeldern |
| `F` | Canvas passend in Viewport zoomen (`fitToView`) | Außerhalb von Textfeldern |
| `←` / `→` | Vorherige / nächste Folie | Im Vorschau-Modal |
| `Escape` | Menüs oder Vorschau-Modal schließen | Global |

### Maus- & Touch-Bedienung

- **Drag & Drop:** Module aus der linken Palette direkt auf die Canvas ziehen; Objekte auf der Canvas frei bewegen und an 8 Handles skalieren.
- **Zoom per Mausrad:** `Ctrl/Cmd + Mausrad` zoomt stufenweise.
- **Panning:** `Leertaste + Ziehen` oder `mittlere Maustaste + Ziehen`.
- **Touch:** Zwei-Finger-Pinch zum Zoomen, Ein-Finger-Wischen zum Scrollen/Pannen auf Tablet-Geräten.

---

## 10. Browser-Unterstützung, Tests & Roadmap

### Browser-Unterstützung

| Browser | Mindestversion | Status |
|---|---|---|
| Google Chrome / Chromium | 100+ | Voll unterstützt |
| Mozilla Firefox | 100+ | Voll unterstützt |
| Apple Safari (macOS / iPadOS) | 15+ | Voll unterstützt |
| Microsoft Edge | 100+ | Voll unterstützt |

### Testabdeckung

Die WYSIWYG-Logik ist über mehrere Testebenen abgesichert:
- [`test/wysiwyg.test.js`](test/wysiwyg.test.js) - Unit-Tests für `defaults.js`, `history.js`, `calcScaledDimensions`, `autoLayoutSlideModules`, Clipboard & Snapshot-Integrität (`npm run test:wysiwyg`)
- [`test/editor-wysiwyg.test.mjs`](test/editor-wysiwyg.test.mjs) - Integrationstests für `mountWysiwygEditor`, Outline, Inspector, Live-Vorschau, Undo/Redo, Save & Flow-Layout-Wiederherstellung (`npm run test:wysiwyg`)
- [`test/e2e/wysiwyg.spec.mjs`](test/e2e/wysiwyg.spec.mjs) - Playwright-Browser-E2E-Tests im echten Dev-Server (`npm run test:e2e`)

### Status v1.0.0 & Ausblick (v2+)

Alle Kernziele für ShowKit v1.0.0 sind abgeschlossen und ausgeliefert (modulare `src/wysiwyg/*`-Architektur, vendortes `vendor/fabric.min.js`, alle 13 Module & 11 Chart-Typen, Nested-Editor, echte ShowKit-Live-Vorschau, `PUT /__save`, PNG/JSON/HTML/PDF/PPTX-Export, Unit-/Integrations-/E2E-Tests).

Mögliche Erweiterungen für zukünftige Versionen:
- Multi-Selektion und Gruppen-Ausrichtung auf der Canvas (`Align Left/Center/Right`, `Distribute`)
- Undo/Redo über mehrere Folien hinweg (inkl. Folien-Reordering)
- Optionale Bild-/Asset-Bibliothek mit Upload-Endpunkt im Dev-Server
- Kollaboratives Echtzeit-Editing über WebSockets
