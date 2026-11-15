# ShowKit v2.0.0

**Zero-Dependency HTML5/SVG Präsentations- und Dashboard-Framework** (inspiriert von SETTLER) mit **Auto-Fit v5**, **Hybrid-Layout (Flow & 16:9 Canvas Stage)**, **JSON-Spec-Format** (`deck-spec.json`), **einem einheitlichen Unified Studio Editor** (`/?edit`), **integrierter Git-Versionierung** (`/__git`) sowie **Single-File HTML-, PDF- und PPTX-Export**.

- **Zero Runtime Dependencies**: Die komplette Präsentations-Engine, alle 11 Chart-Typen, alle 13 Spec-Module, Dev-Server und HTML-Bundler laufen ohne externe Laufzeitabhängigkeiten unter Node.js (`>= 20`).
- **Offline-fähiger Unified Studio Editor**: Fabric.js `5.3.1` liegt direkt in [`vendor/fabric.min.js`](vendor/fabric.min.js) (CDN nur als Fallback). Alle Editor-URLs (`/?edit`, `/?edit=1`, `/?edit=2`) öffnen denselben Studio Editor.
- **Optionale DevDependency (`playwright`)**: Wird ausschließlich für die Browser-E2E-Tests (`npm run test:e2e`) sowie den PDF- und PPTX-Export (`--pdf`, `--pptx`, `/__export?format=pdf|pptx`) benötigt.

---

## Schnellstart

```bash
# 1. JS-Demo starten (Standardport 4173, automatisches Ausweichen bei EADDRINUSE)
npm run dev

# 2. JSON-Spec-Demo starten
npm run dev:spec

# 3. Unified Studio Editor öffnen (/?edit, /?edit=1 und /?edit=2 sind identisch)
open "http://127.0.0.1:4173/?edit"

# 4. Single-File HTML-Export erstellen
npm run export       # -> dist/demo.html
npm run export:spec  # -> dist/spec-demo.html
```

Eigene Decks starten oder exportieren:

```bash
node bin/showkit-dev.js pfad/zum/deck 4173 --open
node bin/showkit-export.js pfad/zum/deck --out dist/deck.html
```

> Im laufenden Präsentationsmodus (`/?` bzw. `/?s=<idx>`) eines Spec-Decks genügt ein Klick auf **`✎ Bearbeiten`** in der Topbar oder die Taste **`E`**, um direkt auf der aktuellen Folie in den Studio Editor zu springen (`/?edit=1&s=<idx>`).
>
> Für PDF-, PPTX-Export und `test:e2e` einmalig `npm install` (installiert `playwright` aus `devDependencies`) und ggf. `npx playwright install chromium` ausführen.

---

## Zwei Autorenmodi

### 1. Code-basiertes Deck (`deck.js`)

Maximale Flexibilität mit ES-Modulen, Chart-Komponenten (`src/charts.js`), UI-Helfern (`src/components.js`) und `createShow()` aus `src/engine.js`:

```js
import { createShow } from './src/engine.js';
import { chart } from './src/charts.js';

const show = createShow({
  brand: '<b>ShowKit</b> · Quartalsbericht',
  menuTitle: 'Inhalt',
  theme: { blue: '#38bdf8', purple: '#c084fc' }
});

const t1 = show.topic('Überblick');
t1.slide('Umsatzentwicklung', (body) => {
  body.appendChild(chart('bar', {
    data: [
      { label: 'Q1', value: 120 },
      { label: 'Q2', value: 158 },
      { label: 'Q3', value: 192 }
    ],
    unit: 'k €'
  }));
}, { menuTitle: 'Umsatz' });

show.mount('#show');

// Sauberes Aufräumen bei SPA-Unmount oder Neu-Initialisierung:
// show.dispose();
```

**API von `createShow(o)`:**
- Optionen: `brand?`, `menuTitle?`, `theme?`, `fitDelay?` (Standard `1800` ms), `onEdit?` (`(globalSlideIdx) => void`).
- Rückgabeobjekt: `{ topic(name), mount(selectorOrEl?), go(ti, ri, dir?), refitAll(), dispose(), setEditHandler(fn), globalIdx(), get topics() }`.
- **`setEditHandler(fn)` & `#editBtn`**: Registriert im Spec-Präsentationsmodus den Button `✎ Bearbeiten` (`#editBtn`) neben `#menuBtn` und die Taste `E`.
- **`dispose()`**: Entfernt alle Event-Listener, `#editBtn`, Timer, `requestAnimationFrame`-/`requestIdleCallback`-Handles, `ResizeObserver` sowie per-Slide-Cleanups, leert das Mount-Element, entfernt `#showkit-base-css`/`#showkit-deck-css`, sobald keine aktive ShowKit-Instanz mehr gemountet ist, und erlaubt ein erneutes `mount()`.

### 2. Deklaratives JSON-Spec-Deck (`deck-spec.json`)

Ideal für den Unified Studio Editor, statische Berichte und KI-gestützte Deck-Erzeugung:

```json
{
  "brand": "<b>ShowKit</b> · Executive Brief",
  "menuTitle": "Inhaltsverzeichnis",
  "theme": {
    "bg": "#070d1a",
    "panel": "#0f172a",
    "txt": "#e6edf7",
    "mut": "#93a4bf",
    "blue": "#38bdf8",
    "purple": "#c084fc",
    "line": "#22304d"
  },
  "topics": [
    {
      "name": "Kennzahlen",
      "slides": [
        {
          "title": "Kernmetriken",
          "menuTitle": "KPIs",
          "countUp": true,
          "modules": [
            { "type": "heading", "text": "Wachstum & Marge", "level": 2 },
            { "type": "paragraph", "html": "Stabiles Umsatzplus von <strong>+18 %</strong> im Jahresvergleich." },
            {
              "type": "kpiCards",
              "items": [
                { "label": "ARR", "value": 4.2, "dec": 1, "unit": "M€", "delta": 3.55 },
                { "label": "Net Retention", "value": 114, "dec": 0, "unit": "%", "sub": "Bestandskunden", "tone": "up" }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```

### Hybrid-Layout: Flow-Layout & 16:9 Canvas Stage

ShowKit unterstützt in `src/spec.js` nahtlos zwei Layout-Modi pro Folie:

1. **Flow-Layout (Standard)**: Besitzen die Module einer Folie keine `_editor`-Koordinaten (`x`, `y`), ordnet die Engine sie automatisch im responsive Flexbox-/Grid-Flow an und skaliert Inhalte über **Auto-Fit v5**. Ideal für handgeschriebene und KI-generierte Specs.
2. **16:9 Canvas Stage (`_editor`)**: Sobald Module im Unified Studio Editor (`/?edit`) frei positioniert wurden, speichert der Editor `_editor: { x, y, w, h }` relativ zur `960x540`-Stage. Zur Laufzeit erzeugt `renderSlideBody()` eine `.wysiwyg-stage-runtime` (`aspect-ratio: 16 / 9`) und platziert die `.wysiwyg-module-runtime`-Container prozentgenau. Mit `"layout": "flow"` auf Slide-Ebene lässt sich das Flow-Layout explizit erzwingen; im Editor stellt `"Flow-Layout wiederherstellen"` jederzeit auf Flow zurück (entfernt alle `_editor`-Objekte der Folie).

---

## Alle 13 Spec-Module (`src/modules.js`)

| Typ | Kategorie (`modules.js`) | Pflicht- & Nutzfelder | Hinweise / Normalisierung |
|---|---|---|---|
| `heading` | Text | `text`, `level?` (`1..4`) | Überschrift auf Folienebene |
| `paragraph` | Text | `html` | Verwendet `html` (nicht `text`) |
| `list` | Text | `items` (String-Array), `ordered?` | Geordnete oder ungeordnete Liste |
| `kpiCards` | Data | `items: [{ label, value?, valueText?, dec?, unit?, delta?, invert?, extra?, sub?, tone? }]` | `tone`: `'up' \| 'down' \| 'mut'` (nicht `cards`) |
| `chart` | Data | `kind`, `cfg`, `legend?`, `fmt?` | Unterstützt alle 11 Chart-Typen |
| `table` | Data | `headers`, `rows` | Tabellenkopf + Datenzeilen |
| `stackRow` | Data | `name`, `parts: [{ nm?, v, color? }]`, `total?`, `fmt?` | Aliase `label` -> `name`, `items` -> `parts` |
| `staircase` | Data | `title?`, `steps: [label, wert][] \| { label, value }[]`, `color?`, `total?` | Gestufte Summen-/Aufbau-Visualisierung |
| `stackCol` | Data | `segs: [{ n?, v, c? }]`, `total?`, `height?` | Gestapelte Einzelsäule (`items` -> `segs`) |
| `stackLegend` | Data | `segs: [{ n, v?, c? }]` | Legende passend zu `stackCol` (`items` -> `segs`) |
| `panel` | Layout | `title?`, `modules: Module[]`, `grow?` | Container für verschachtelte Module |
| `grid2` | Layout | `columns: [{ title?, modules: Module[] }]` | 2-Spalten-Container mit Kindmodulen |
| `foot` | Layout* | `html` | Fußzeilen-/Quellenhinweis (*im Editor unter Text gruppiert) |

### Eigene Spec-Module registrieren

```js
import { registerModule } from './src/modules.js';

registerModule('callout', {
  category: 'Layout',
  validate(m, path = 'callout') {
    return typeof m.text === 'string' && m.text.length > 0
      ? []
      : [path + ': callout erfordert Feld "text"'];
  },
  render(m) {
    const el = document.createElement('div');
    el.className = 'panel callout';
    el.textContent = m.text;
    return el;
  }
});
```

---

## Alle 11 Chart-Typen (`src/charts.js`) & Theme-Variablen

### Eingebaute Diagramme (`CHART_KINDS`)

1. `comboBarLine` - Kombinierte Balken- und Linienreihe
2. `lineMulti` - Mehrfach-Liniendiagramm
3. `groupedBars` - Gruppierte Balken über mehrere Serien
4. `hbars` - Horizontale Ranking-Balken
5. `gauge` - Halbkreis-Tachometer
6. `waterfall` - Wasserfalldiagramm (Zu-/Abgänge bis Endwert)
7. `bar` - Vertikales Säulendiagramm (`{ data: [{ label, value, color? }] }` oder `categories + values/series`)
8. `donut` - Ringdiagramm mit optionalem `centerLabel` / `centerSub` und anpassbarem `innerRadius`
9. `pie` - Kreisdiagramm (`innerRadius: 0`)
10. `line` - Einfaches Liniendiagramm (Adapter auf `lineMulti`)
11. `stackedBar` - Gestapeltes Säulendiagramm (`categories + series` oder `data` mit Segmenten)

Alle 11 Chart-Renderer nutzen die CSS-Theme-Variablen (`--line`, `--mut`, `--txt`, `--blue`, `--purple`, `--green`, `--amber`, `--red`, `--lime`, `--slate`) direkt in ihren SVG-Elementen und passen sich Theme-Änderungen dynamisch an.

### CSS-Theme-System (`src/style.js`)

`THEME_DEFAULTS` definiert 13 Standard-Variablen:
`bg` (`#070d1a`), `panel` (`#0f172a`), `panel2` (`#141f36`), `line` (`#22304d`), `txt` (`#e6edf7`), `mut` (`#93a4bf`), `blue` (`#38bdf8`), `green` (`#34d399`), `lime` (`#a3e635`), `amber` (`#fbbf24`), `red` (`#f87171`), `purple` (`#c084fc`), `slate` (`#64748b`).

Zudem mappt `applyTheme()` kompatible Alias-Namen: `ink` -> `txt`, `muted` -> `mut`, `accent` -> `blue`, `accent2` / `accent-2` -> `purple`.

### Eigene Chart-Typen registrieren

```js
import { registerChart } from './src/charts.js';

registerChart('sparkline', (cfg) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 240 60');
  // eigenes SVG zeichnen ...
  return svg;
});
```

---

## Unified Studio Editor (`/?edit`, `/?edit=1`, `/?edit=2`)

In ShowKit v2.0.0 gibt es genau **einen einheitlichen Studio Editor**: `/?edit`, `/?edit=1` und `/?edit=2` laden alle [`src/editor-wysiwyg.js`](src/editor-wysiwyg.js) mit seinen Submodulen unter `src/wysiwyg/*`, basierend auf dem lokal vendorierten [`vendor/fabric.min.js`](vendor/fabric.min.js) (`5.3.1`, offline ohne CDN-Zwang). [`src/editor.js`](src/editor.js) dient als schlanke ES-Modul-Brücke (`export * from './editor-wysiwyg.js'`).

Wichtige Fähigkeiten der v2.0.0-Workbench:
- **Präsentations-Wechsel & Deep-Linking (`?s=<idx>`)**: Aus dem Präsentationsmodus öffnet ein Klick auf `✎ Bearbeiten` (`#editBtn`) oder die Taste `E` exakt die aktuelle Folie im Editor (`/?edit=1&s=<idx>`). Umgekehrt springt `▶ Präsentieren` (`#btn-present`) direkt auf dieselbe Folie zurück (`/?s=<idx>`).
- **Canva / PowerPoint Live-Slide Hauptbühne (`.ed-stage-shell`)**: Hinter dem transparenten Fabric-Interaktionslayer (`#fabric-canvas`, 8 Resize-Handles, `20px`-Raster, `10px`-Smart-Snap) rendert `.ed-live-stage` (`960x540`) die echte ShowKit-Folie in Echtzeit inklusive Topic-Tag, Titel, Live-Theme (`applyTheme`), SVG-Charts, KPIs und Tabellen.
- **Schwebende Schnell-Toolbar & Ausrichtung**: Über dem selektierten Element erscheint `.ed-float-toolbar` mit Sofort-Aktionen (`Links`, `Mitte`, `Rechts`, `Breit`, `Vor`, `Zurück`, `Duplizieren`, `Löschen`). Zusätzlich bietet der Modul-Inspector ein 9-teiliges Raster **Ausrichten & Ebene** (`alignModuleBounds`, `reorderModuleZ`).
- **Doppelklick-Inline-Textbearbeitung**: Doppelklick direkt auf ein Text-, Listen-, Panel-, KPI- oder Tabellenmodul auf der Bühne öffnet einen Inline-Editor (`.ed-inline-edit-overlay`); Doppelklick im oberen Titelbereich (`y < 48`) oder ein Klick auf `✎ Titel` (`.ed-title-edit-pill`) bearbeitet den Folientitel direkt vor Ort.
- **Visueller Folien-Filmstreifen mit Drag & Drop**: Die linke Gliederung zeigt echte skalierte 16:9-Miniaturen (`renderSlideMiniPreview`) je Folie inklusive Modulanzahl, Hover-Aktionen und HTML5-Drag-and-Drop zum Sortieren innerhalb und zwischen Topics.
- **7 Folien-Vorlagen (`SLIDE_TEMPLATES`)**: Über `✨ Vorlage...` (`#btn-template`, Taste `T` oder im Folien-Inspector `#btn-insp-template`) stehen 7 sofort nutzbare Vorlagen bereit (*Leere Folie*, *Titelfolie / Kapitel*, *KPI-Dashboard*, *2-Spalten-Vergleich*, *Chart & Kernaussagen*, *Datentabelle & Fazit*, *Architektur & Prozess*).
- **Auto-Save, Git-Versionierung & Hilfe**: `#btn-autosave` speichert Änderungen automatisch nach ~1,2 s via `PUT /__save` (`Auto-Save ✓`); `#btn-git` öffnet das Modal **Git-Versionen & Snapshots** (`GET/POST /__git`) für Snapshots und Ein-Klick-Wiederherstellung; `?` (`#btn-help`) öffnet die Tastenkürzel-Übersicht.
- **Verlustfreie History, Inspector & Export**: Pro Folie bis zu 50 Undo-/Redo-Schritte, Copy/Paste/Duplicate, Formulare für alle 13 Module inkl. Nested-Editor (`panel`/`grid2`), Live-Chart-Editor (11 Typen), 7-Farben-Theme-Editor, Split-/Modal-Live-Vorschau und Export nach PNG (`2x`), HTML, PDF, PPTX und JSON.

Details zur Bedienung, allen Modalen und Tastenkürzeln stehen in [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md).

---

## Dev-Server & Export-CLI

### Dev-Server (`bin/showkit-dev.js`)

```bash
node bin/showkit-dev.js <deck-ordner> [port] [--open|-o]
```

- **Automatischer Port-Fallback**: Bindet auf `127.0.0.1` (Standardport `4173`). Ist der Zielport belegt (`EADDRINUSE`), weicht der Server automatisch auf den nächsten freien Port (`4174`, `4175`, ..., bis zu 15 Versuche) aus und protokolliert dies in der Konsole.

Endpunkte im laufenden Dev-Server:
- `/` und `/?s=<index>`: Präsentationsansicht (automatische Erkennung von `deck-spec.json` vs. `deck.js`, inkl. `#editBtn` / Taste `E` bei Spec-Decks)
- `/?edit`, `/?edit=1`, `/?edit=2`: Einheitlicher Unified Studio Editor (`src/editor-wysiwyg.js`)
- `PUT /__save`: Speichert Spec-Änderungen direkt nach `deck-spec.json`
- `GET /__git` & `POST /__git`: Git-Branch, Status, Commit-Historie (`commits`), Snapshot-Commits (`action: 'commit'`) und Ein-Klick-Wiederherstellung (`action: 'restore'`) ohne Shell-Interpolation (`execFileSync`)
- `GET /__export?format=html|pdf|pptx`: Live-Export aus dem laufenden Dev-Server (HTML zero-dep, PDF/PPTX via Playwright)
- `GET /__sse`: Server-Sent Events für automatisches Live-Reload bei Dateiänderungen

### Export-CLI (`bin/showkit-export.js` & `src/export.js`)

```bash
# Eigenständige Single-File HTML-Datei (zero-dep, exportSpecHtml kopiert nur src/)
node bin/showkit-export.js examples/spec-demo --out dist/spec-demo.html

# PDF-Export (benötigt Playwright + Chromium)
node bin/showkit-export.js examples/spec-demo --pdf dist/spec-demo.pdf

# 16:9 OOXML PowerPoint-Export (High-DPI Slide-Screenshots via Playwright, zero-dep ZIP/OOXML-Packer)
node bin/showkit-export.js examples/spec-demo --pptx dist/spec-demo.pptx

# Alle drei Formate in einem Lauf + eigener Titel
node bin/showkit-export.js examples/spec-demo \
  --out dist/spec.html --pdf dist/spec.pdf --pptx dist/spec.pptx \
  --title "Q4 Executive Briefing"
```

---

## Tastatursteuerung im Präsentationsmodus

| Taste | Aktion |
|---|---|
| `→` / `←` | Nächstes / vorheriges Thema |
| `↓` / `Space` / `Bild↓` | Nächste Detail-Folie |
| `↑` / `Bild↑` | Vorherige Detail-Folie |
| `Pos1` / `Ende` | Erstes / letztes Thema |
| `O` | Inhaltsverzeichnis / Themenmenü öffnen oder schließen |
| `F` | Vollbild umschalten |
| `E` | Aktuelle Folie im Unified Studio Editor öffnen (bei Spec-Decks) |
| `Esc` | Inhaltsverzeichnis schließen |

---

## Projektstruktur

```text
showkit/
├── bin/
│   ├── showkit-dev.js          # Zero-dep Dev-Server: Unified ?edit, Port-Fallback, /__save, /__git, /__export, /__sse
│   └── showkit-export.js       # CLI für HTML-, PDF- & PPTX-Export
├── src/
│   ├── engine.js               # Core-Engine (createShow, mount, dispose, setEditHandler, #editBtn/Taste E, Auto-Fit v5)
│   ├── style.js                # THEME_DEFAULTS, applyTheme, Stage-/Flow-/Canvas-CSS
│   ├── dom.js                  # DOM-/SVG-Hilfsfunktionen (el, S, nf, pct, chip)
│   ├── components.js           # UI-Komponenten (panel, cardsRow, table, stackRow, staircase, ...)
│   ├── charts.js               # 11 SVG-Diagrammtypen + registerChart()
│   ├── modules.js              # 13 deklarative Spec-Module + registerModule()
│   ├── spec.js                 # validateSpec(), Hybrid-Layout-Renderer (Flow & _editor Stage)
│   ├── spec-deck.js            # Boot-Loader für Spec-Decks (bootSpec, mapGlobalSlideIndex, ?s= Deep-Link)
│   ├── export.js               # Bundler + HTML-, PDF- & PPTX-Exporter (exportSpecHtml, buildPptxBuffer)
│   ├── editor.js               # Kompatibilitäts-Brücke (export * from './editor-wysiwyg.js')
│   ├── editor-wysiwyg.js       # Unified Studio Editor (/?edit, Templates, Auto-Save, Git-Modal, Hilfe-Modal)
│   └── wysiwyg/
│       ├── defaults.js         # 13 Modul-Defaults, 11 Chart-Defaults, 7 SLIDE_TEMPLATES, Stage 960x540
│       ├── history.js          # Lossless Undo/Redo (max 50), Clipboard, alignModuleBounds, reorderModuleZ
│       ├── canvas.js           # Live-Slide-Hauptbühne (.ed-live-stage), Fabric-Layer, Float-Toolbar, Inline-Edit
│       ├── inspector.js        # Visueller Filmstreifen mit DnD, 3-Tab-Inspector inkl. Ausrichten & Ebene
│       └── preview.js          # Echte ShowKit-Live-Vorschau (Split, Modal, renderSlideMiniPreview) + Markdown
├── vendor/
│   └── fabric.min.js           # Lokal vendoriertes Fabric.js 5.3.1 für Offline-WYSIWYG
├── examples/
│   ├── demo/                   # JS-API Demo-Deck
│   ├── spec-demo/              # JSON-Spec Demo-Deck
│   └── test/                   # Test-Spec-Deck für Verifizierung
├── test/
│   ├── engine.test.js          # Core-Engine, dispose, Auto-Fit, #editBtn, Bundler Tests
│   ├── spec.test.js            # Spec-Validierung, 13 Module, 11 Charts, Hybrid-Layout Tests
│   ├── wysiwyg.test.js         # Defaults, 7 Templates, History, Alignment & Z-Order Tests
│   ├── editor-wysiwyg.test.mjs # Studio-Editor-Integrationstests (inkl. editor.js Re-Export)
│   ├── mock.js                 # Leichtgewichtiger DOM-Mock für Node-Tests
│   └── e2e/
│       └── wysiwyg.spec.mjs    # Playwright E2E-Browser-Tests (Unified Editor, Git, Port-Fallback, Live-Stage)
├── deploy/
│   └── showkit-dev.service     # Beispiel-systemd-Unit für Dauerbetrieb
└── docs/
    ├── ARCHITECTURE.md         # System- und Studio-Editor-Architektur
    ├── PLAN.md                 # Umsetzungsplan v2.0.0 & Ausblick
    ├── TODO.md                 # Aufgabenstatus & v2.1+ Backlog
    └── CHANGELOG.md            # Release-Historie inkl. [2.0.0]
```

---

## Tests

```bash
# Gesamte Node-Test-Suite (Engine, Spec, WYSIWYG-Unit & -Integration)
npm test

# Einzelne Teil-Suites
npm run test:engine
npm run test:spec
npm run test:wysiwyg

# Browser-E2E-Tests mit Playwright (benötigt npm install)
npm run test:e2e
```

---

## Systemintegration (VS Code & systemd)

- **VS Code Tasks**: Über [`.vscode/tasks.json`](.vscode/tasks.json) lässt sich der Dev-Server direkt als Background-Task aus dem Editor starten.
- **systemd Service**: Für den Einsatz als dauerhafter Präsentations-/Editor-Dienst auf Linux liegt unter [`deploy/showkit-dev.service`](deploy/showkit-dev.service) eine vorkonfigurierte Unit-Datei.

---

## Weiterführende Dokumentation

- [QUICKSTART.md](QUICKSTART.md) - 5-Minuten-Einstieg für CLI, JSON-Specs und Unified Studio Editor
- [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md) - Detailliertes Handbuch für `/?edit`
- [KNOWLEDGE.md](KNOWLEDGE.md) - Architekturprinzipien, Auto-Fit v5 und Projektwissen
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) - Detaillierte Architektur von Engine, Spec-System, Editor, Git-API und Export
- [docs/CHANGELOG.md](docs/CHANGELOG.md) - Änderungen in ShowKit v2.0.0
