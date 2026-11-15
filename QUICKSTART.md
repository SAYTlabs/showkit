# ShowKit v2.0.0 - Quickstart (5 Minuten)

Mit ShowKit erstellst du interaktive HTML5/SVG-Präsentationen wahlweise als deklarative `deck-spec.json`, im einheitlichen **Unified Studio Editor** (`/?edit`) oder programmatisch per JavaScript (`deck.js`) - ganz ohne Build-Schritt oder Laufzeitabhängigkeiten.

---

## Voraussetzungen

- **Node.js `>= 20`**
- **Kein `npm install` nötig** für Dev-Server, Präsentationsmodus, HTML-Export, Git-Versionierung, Node-Tests und den Offline-Studio-Editor (`vendor/fabric.min.js` liegt direkt im Repository).
- **Optional `npm install`**: Installiert `playwright` (`devDependencies`) ausschließlich für E2E-Tests (`npm run test:e2e`) sowie den PDF- und PPTX-Export (`--pdf`, `--pptx`).

---

## 1. Demo-Decks starten

```bash
# JSON-Spec Demo starten (Standardport 4173, automatischer Ausweichport bei Belegung)
npm run dev:spec

# Oder JS-Demo starten
npm run dev
```

Im Browser öffnen:
- **Präsentation:** `http://127.0.0.1:4173/` (oder direkt zu einer Folie via `/?s=<index>`)
- **Unified Studio Editor:** `http://127.0.0.1:4173/?edit` (auch `/?edit=1` und `/?edit=2` öffnen denselben Studio Editor; funktioniert dank lokalem [`vendor/fabric.min.js`](vendor/fabric.min.js) komplett offline)

> **Direktwechsel aus der Präsentation:** In Spec-Decks erscheint oben rechts neben `Menü` der Button **`✎ Bearbeiten`**. Per Klick oder Taste **`E`** landest du auf exakt derselben Folie im Editor; mit **`▶ Präsentieren`** geht es wieder zurück.
>
> **Automatischer Port-Fallback:** Ist Port `4173` belegt (`EADDRINUSE`), weicht `bin/showkit-dev.js` automatisch auf `4174`, `4175`, ... aus und gibt die aktive URL in der Konsole aus.

---

## 2. Exportieren (HTML, PDF, PPTX)

```bash
# Vordefinierte HTML-Exporte
npm run export       # dist/demo.html
npm run export:spec  # dist/spec-demo.html

# Eigene Decks exportieren
node bin/showkit-export.js examples/spec-demo --out dist/spec.html

# PDF & 16:9 PowerPoint (benötigt npm install + Chromium)
node bin/showkit-export.js examples/spec-demo --pdf dist/spec.pdf --pptx dist/spec.pptx
```

Im laufenden Studio Editor (`/?edit`) lassen sich HTML, PDF, PPTX, PNG (`2x`) und JSON außerdem direkt über das Export-Menü herunterladen (`/__export` nutzt dieselben Exporter).

---

## 3. Eigenes JSON-Spec-Deck anlegen

Lege einen Ordner z. B. unter `decks/mein-deck/deck-spec.json` an:

```json
{
  "brand": "<b>Mein Team</b> · Executive Update",
  "menuTitle": "Inhalt",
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
      "name": "Überblick",
      "slides": [
        {
          "title": "Kernzahlen",
          "menuTitle": "KPIs",
          "countUp": true,
          "modules": [
            { "type": "heading", "text": "Umsatz & Wachstum", "level": 2 },
            { "type": "paragraph", "html": "Monatlicher Überblick über alle <b>Haupt-KPIs</b>." },
            {
              "type": "kpiCards",
              "items": [
                { "label": "Umsatz", "value": 240, "unit": "k€", "delta": 210 },
                { "label": "Marge", "value": 31.5, "dec": 1, "unit": "%", "tone": "up" }
              ]
            },
            {
              "type": "chart",
              "kind": "bar",
              "cfg": {
                "data": [
                  { "label": "Q1", "value": 48 },
                  { "label": "Q2", "value": 61 },
                  { "label": "Q3", "value": 74 }
                ],
                "unit": "k€"
              }
            }
          ]
        }
      ]
    }
  ]
}
```

Starte dein Deck direkt über den Dev-Server (optional mit Wunschport):

```bash
node bin/showkit-dev.js decks/mein-deck 4173 --open
```

### Flow-Layout vs. Canvas-Positionierung (`_editor`)

- **Ohne `_editor`**: Module fließen automatisch im Grid/Flex-Flow und werden von **Auto-Fit v5** passgenau skaliert.
- **Mit `_editor`**: Im Studio Editor positionierte Module erhalten `_editor: { x, y, w, h }` relativ zur `960x540`-Stage und werden im 16:9-Stage-Modus präzise platziert.
- Mit `"layout": "flow"` auf Folienebene oder dem Button **"Flow-Layout wiederherstellen"** im Folien-Inspector kehrst du jederzeit zum automatischen Flow-Layout zurück.

---

## 4. Alle 13 Module im Überblick

| Modul | Erforderliche Felder | Beispiel-Ausschnitt |
|---|---|---|
| `heading` | `text`, `level?` (`1..4`) | `{ "type": "heading", "text": "Titel", "level": 2 }` |
| `paragraph` | `html` | `{ "type": "paragraph", "html": "Text mit <b>HTML</b>" }` |
| `list` | `items`, `ordered?` | `{ "type": "list", "items": ["Punkt A", "Punkt B"] }` |
| `kpiCards` | `items` (`label`, `value`/`valueText`, `unit?`, `delta?`, `tone?`) | `{ "type": "kpiCards", "items": [{ "label": "NPS", "value": 64, "tone": "up" }] }` |
| `chart` | `kind`, `cfg`, `legend?` | `{ "type": "chart", "kind": "donut", "cfg": { "data": [...] } }` |
| `table` | `headers`, `rows` | `{ "type": "table", "headers": ["Name", "Wert"], "rows": [["A", 10]] }` |
| `stackRow` | `name`, `parts` (`[{ nm, v, color? }]`) | `{ "type": "stackRow", "name": "Mix", "parts": [{ "nm": "Cloud", "v": 70 }] }` |
| `staircase` | `steps` (`[[label, wert]]` / `{label, value}`), `title?` | `{ "type": "staircase", "title": "Bridge", "steps": [["Start", 10], ["Plus", 5]] }` |
| `stackCol` | `segs` (`[{ n, v, c? }]`), `total?`, `height?` | `{ "type": "stackCol", "segs": [{ "n": "Fix", "v": 40 }] }` |
| `stackLegend` | `segs` (`[{ n, v?, c? }]`) | `{ "type": "stackLegend", "segs": [{ "n": "Fix", "v": 40 }] }` |
| `panel` | `title?`, `modules`, `grow?` | `{ "type": "panel", "title": "Box", "modules": [...] }` |
| `grid2` | `columns: [{ title?, modules }]` | `{ "type": "grid2", "columns": [{ "modules": [...] }, { "modules": [...] }] }` |
| `foot` | `html` | `{ "type": "foot", "html": "Quelle: Interner Bericht" }` |

Unterstützte `chart.kind`-Werte (alle 11 Typen):
`comboBarLine`, `lineMulti`, `groupedBars`, `hbars`, `gauge`, `waterfall`, `bar`, `donut`, `pie`, `line`, `stackedBar`.

---

## 5. Im Unified Studio Editor (`/?edit`) arbeiten

1. **Folien-Filmstreifen & Vorlagen**: Links in der *Gliederung* siehst du Live-Miniaturvorschauen aller Folien, sortierst Folien per Drag & Drop und wählst über **`✨ Vorlage...`** (Taste `T`) eine der 7 Vorlagen (*Leere Folie*, *Titelfolie / Kapitel*, *KPI-Dashboard*, *2-Spalten-Vergleich*, *Chart & Kernaussagen*, *Datentabelle & Fazit*, *Architektur & Prozess*). `+ Folie` legt direkt eine neue Folie an.
2. **Live-Slide Hauptbühne & Inline-Edit**: In der Mitte bearbeitest du die echte 16:9-ShowKit-Folie (SVG-Charts, KPIs, Tabellen, Theme). Ein Doppelklick auf Text, Liste, Panel, KPIs, Tabelle oder auf den Folientitel (`✎ Titel`) öffnet direkt die Inline-Bearbeitung auf der Bühne.
3. **Schnell-Toolbar & Ausrichten**: Am ausgewählten Modul schwebt die Schnell-Toolbar (`Links`, `Mitte`, `Rechts`, `Breit`, `Vor`, `Zurück`, `Duplizieren`, `Löschen`). Noch mehr Ausrichtungsoptionen (`Oben`, `Vert. Mitte`, `Unten`, `Volle Breite`) findest du rechts unter *Ausrichten & Ebene*.
4. **Module & Nested-Editoren**: Im Tab *Module* ziehst du beliebige Module per Drag & Drop auf die Bühne; rechts im Inspector pflegst du Datenreihen, Tabellen, alle 11 Chart-Typen, Theme-Farben und Kindmodule in `panel` / `grid2`.
5. **Speichern, Auto-Save & Git-Versionen**: `Ctrl/Cmd+S` (oder aktiver `Auto-Save`-Toggle) speichert direkt nach `deck-spec.json` (`PUT /__save`). Über **`Git-Versionen`** (`/__git`) speicherst du Snapshot-Commits und stellst frühere Deck-Stände mit einem Klick wieder her.

Wichtigste Shortcuts im Studio Editor: `Ctrl/Cmd+S` (Speichern), `Ctrl/Cmd+Z` (Undo), `Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` (Redo), `Ctrl/Cmd+C` / `V` / `D` (Kopieren/Einfügen/Duplizieren), `Entf`/`Backspace` (Löschen), `Pfeiltasten` (+ `Shift` für 10px), `T` (Vorlagen), `P` (Split-Vorschau), `G` (Raster), `S` (Snap), `F` (Bühne einpassen), `?` (Tastenkürzel-Hilfe).

Weitere Details enthält [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md).

---

## 6. Tests ausführen

```bash
npm test              # Engine-, Spec- und WYSIWYG-Tests (Node >= 20, ohne npm install)
npm run test:engine   # Nur Engine & Bundler
npm run test:spec     # Nur Spec-Validierung, Module, Charts & Hybrid-Layout
npm run test:wysiwyg  # Nur WYSIWYG-Unit- & Integrationstests
npm run test:e2e      # Playwright E2E-Tests im Browser (benötigt npm install)
```
