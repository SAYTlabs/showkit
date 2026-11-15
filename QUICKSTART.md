# ShowKit v1.0.0 - Quickstart (5 Minuten)

Mit ShowKit erstellst du interaktive HTML5/SVG-Präsentationen wahlweise als deklarative `deck-spec.json`, per visuellem WYSIWYG-Editor (`?edit=2`) oder programmatisch per JavaScript (`deck.js`) - ganz ohne Build-Schritt oder Laufzeitabhängigkeiten.

---

## Voraussetzungen

- **Node.js `>= 20`**
- **Kein `npm install` nötig** für Dev-Server, Präsentationsmodus, HTML-Export, Node-Tests und Offline-WYSIWYG-Editor (`vendor/fabric.min.js` liegt direkt im Repository).
- **Optional `npm install`**: Installiert `playwright` (`devDependencies`) ausschließlich für E2E-Tests (`npm run test:e2e`) sowie den PDF- und PPTX-Export (`--pdf`, `--pptx`).

---

## 1. Demo-Decks starten

```bash
# JSON-Spec Demo starten (http://localhost:4173)
npm run dev:spec

# Oder JS-Demo starten
npm run dev
```

Im Browser öffnen:
- **Präsentation:** `http://localhost:4173`
- **Modularer WYSIWYG-Editor:** `http://localhost:4173/?edit=2` (funktioniert dank lokalem `vendor/fabric.min.js` auch komplett offline)
- **Klassischer DOM-Editor:** `http://localhost:4173/?edit=1`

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

Im laufenden WYSIWYG-Editor (`?edit=2`) lassen sich HTML, PDF, PPTX, PNG (`2x`) und JSON außerdem direkt über das Export-Menü herunterladen (`/__export` nutzt dieselben Exporter).

---

## 3. Eigenes JSON-Spec-Deck anlegen

Lege einen Ordner z. B. unter `decks/mein-deck/deck-spec.json` an:

```json
{
  "title": "Meine Präsentation",
  "subtitle": "Executive Update",
  "brand": "Mein Team",
  "footer": "Stand 2026",
  "theme": {
    "bg": "#070d1a",
    "panel": "#0f172a",
    "txt": "#e2e8f0",
    "mut": "#94a3b8",
    "blue": "#38bdf8",
    "purple": "#a855f7",
    "line": "#1e293b"
  },
  "topics": [
    {
      "name": "Überblick",
      "slides": [
        {
          "title": "Kernzahlen",
          "notes": "Notiz für Präsentierende",
          "modules": [
            { "type": "heading", "text": "Umsatz & Wachstum", "level": 2 },
            { "type": "paragraph", "html": "Monatlicher Überblick über alle <b>Haupt-KPIs</b>." },
            {
              "type": "kpiCards",
              "items": [
                { "label": "Umsatz", "value": 240, "unit": "k€", "delta": "+14%", "tone": "up" },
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

Starte dein Deck direkt über den Dev-Server:

```bash
node bin/showkit-dev.js decks/mein-deck --open
```

### Flow-Layout vs. Canvas-Positionierung (`_editor`)

- **Ohne `_editor`**: Module fließen automatisch im Grid/Flex-Flow und werden von **Auto-Fit v5** passgenau skaliert.
- **Mit `_editor`**: Im WYSIWYG-Editor positionierte Module erhalten `_editor: { x, y, w, h }` relativ zur `960x540`-Stage und werden im 16:9-Stage-Modus präzise platziert.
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

## 5. Im WYSIWYG-Editor (`?edit=2`) arbeiten

1. **Folien & Topics**: Links im Tab *Outline* Topics umbenennen sowie Folien hinzufügen, duplizieren, verschieben oder löschen.
2. **Module hinzufügen**: Auf den Tab *Module* wechseln und gewünschtes Modul auf die Canvas ziehen (oder per Klick in die Mitte setzen).
3. **Ausrichten**: Drag & Drop auf der `960x540`-Stage mit `20px`-Raster (`G`) und Smart-Snap-Guides (`S`), Z-Order und Größe über die Canvas-Handles oder exakt über den Tab *Modul* rechts.
4. **Inhalte & Nested-Module pflegen**: Rechts im Inspector Titel, HTML-Texte, Tabellen, alle 11 Chart-Typen sowie Kindmodule innerhalb von `panel` und `grid2` direkt bearbeiten.
5. **Live-Vorschau**: Mit `P` die Split-Vorschau mit echtem ShowKit-Rendering öffnen oder per Klick auf *Vorschau* im Vollbild zwischen Live-Folie und Markdown-Export wechseln.
6. **Speichern**: `Ctrl+S` / `Cmd+S` speichert via `PUT /__save` direkt in `deck-spec.json` (ohne laufenden Dev-Server erfolgt ein JSON-Download).

Wichtigste Shortcuts im Editor: `Ctrl/Cmd+Z` (Undo), `Ctrl/Cmd+Shift+Z` / `Ctrl/Cmd+Y` (Redo), `Ctrl/Cmd+C` / `V` / `D` (Kopieren/Einfügen/Duplizieren), `Entf`/`Backspace` (Löschen), `Pfeiltasten` (+ `Shift` für 10px), `P` (Split-Preview), `G` (Grid), `S` (Snap), `F` (Zoom anpassen), `Leertaste+Drag` (Pan), `Ctrl/Cmd+Mausrad` (Zoom).

---

## 6. Tests ausführen

```bash
npm test              # Engine-, Spec- und WYSIWYG-Tests (Node >= 20, ohne npm install)
npm run test:engine   # Nur Engine & Bundler
npm run test:spec     # Nur Spec-Validierung, Module, Charts & Hybrid-Layout
npm run test:wysiwyg  # Nur WYSIWYG-Unit- & Integrationstests
npm run test:e2e      # Playwright E2E-Tests im Browser (benötigt npm install)
```
