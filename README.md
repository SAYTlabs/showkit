# showkit

Zero-Dependency-Framework für animierte, auto-fitting 2D-Web-Präsentationen und Dashboards mit Plug-and-Play-Charts. „Das Backbone wie PowerPoint, aber als Code."

- **2D-Navigation**: Themen horizontal (Pfeil rechts/links), Detail-Folien vertikal (Pfeil runter/hoch, Leertaste)
- **Auto-Fit**: jede Folie skaliert sich automatisch ins Fenster, kein Scrollen, kein Abschneiden
- **Charts plug-and-play**: `chart('lineMulti', cfg)` erzeugt ein Inline-SVG aus einem reinen Config-Objekt; eigene Typen per Registry
- **Live-Authoring**: Dev-Server mit Live-Reload, Config im Code
- **Beidseitiges Zielformat**: Entwicklung im Dev-Server, Ergebnis ist eine einzelne, überall teilbare HTML-Datei
- **Zero Dependencies**: kein `npm install`, keine Build-Pipeline. Node >= 20 für Dev-Server/Export/Tests, im Browser laden die Module nativ

showkit ist ein generisches Framework ohne Bezug zu einem konkreten Deck. Das mitgelieferte Demo-Deck ("Demo AG") dient nur der API-Demonstration, alle Zahlen sind frei erfunden.

---

## Schnellstart

```bash
# Demo-Deck im Dev-Server (127.0.0.1:4173, Live-Reload)
npm run dev

# Spec-Demo-Deck (deck-spec.json, mit visuellem Editor nutzbar)
npm run spec-demo

# Tests (ohne Installation)
npm test && node test/spec.test.js

# Single-File-HTML-Export
npm run export
# -> dist/demo.html, laeuft ueberall ohne Server
```

## Ein eigenes Deck

```js
import { createShow } from '../src/engine.js';
import { chart } from '../src/charts.js';
import { panel, cardsRow, foot } from '../src/components.js';

const show = createShow({
  brand: '<b>Meine Firma</b> · Reporting',  // optional, HTML im Topbar
  menuTitle: 'Inhaltsverzeichnis',           // optional
  theme: null,                               // optional, Theme-Overrides
  fitDelay: 1800                             // optional, ms Nachmessung
});

const t = show.topic('Themenname');
t.slide('Titel der Folie', (body) => {
  body.appendChild(panel('Panel-Titel', chart('comboBarLine', { /* ... */ })));
  body.appendChild(foot('Quelle: ...'));
}, {
  centered: false,              // zentrierte Titelfolie (class title-slide)
  menuTitle: 'Kurztitel',       // Kurztitel im Inhaltsverzeichnis
  onShow: null                  // Callback(sec) beim Anzeigen, z. B. countUp
});

show.mount(document.getElementById('show'));
show.go(0, 0, 'R');   // mount() zeigt von selbst nichts an: Startfolie aufrufen
```

Ein komplettes Beispiel liegt in `examples/demo/deck.js`.

### Show-API

| Aufruf | Bedeutung |
|---|---|
| `show.topic(name)` | legt ein Thema an, liefert `.slide(...)` |
| `show.mount(root)` | mountet die Show (idempotenz: zweiter Aufruf wirft); folien werden lazy gebaut |
| `show.go(t, r, dir)` | zeigt Folie (t, r); `dir`: `'L'|'R'|'D'|'U'` erzwingt die Einstiegsrichtung, sonst wird sie aus dem Indexvergleich abgeleitet |
| `show.refitAll()` | alle gebauten Folien neu einpassen |
| `show.topics` | internes Themen-Array (Tests/Zugriff) |

Folieneintritt: Klassen `fromL/fromR/fromD/fromU`, Austritt der alten Folie in Gegenrichtung (`exitR` beim Eintritt von links usw.). Die Engine entfernt Animationsklassen am `animationend` selbst (ohne Listener-Leak).

### Tastatur und Touch

`→` `←` Thema · `↓` `Space` `PageDown` Detail weiter · `↑` `PageUp` Detail zurück · `Home` `(0,0)` · `End` letztes Thema · `O` Menü · `Esc` Menü zu · `F` Fullscreen-Toggle. Touch: Swipe horizontal > 60 px Thema, vertikal > 60 px Detail.

---

## Visueller Editor (kein JS noetig)

Wer kein JavaScript schreiben will, baut das Deck als **deck-spec.json** und bearbeitet es in einem der beiden eingebauten Editoren:

| Editor | URL-Parameter | Beschreibung | Vorteile |
|--------|---------------|--------------|----------|
| **DOM-Editor** | `?edit=1` | Ursprünglicher Editor: Module in der DOM-Struktur, Klick zum Auswählen, Drag & Drop zum Umsortieren | Einfach, keine Dependencies |
| **WYSIWYG-Editor** | `?edit=2` | **Neu:** Canvas-basiert mit Fabric.js, echte Drag & Drop-Positionierung, Resizing mit Handles, In-Place-Text-Editing | PowerPoint-ähnlich, präzise Kontrolle |

### Workflow

```bash
# 1. Ordner anlegen (leere deck-spec.json reicht, der Editor startet mit leerer Folie)
mkdir examples/mein-deck

# 2. Dev-Server mit Editor
node bin/showkit-dev.js examples/mein-deck -o

# 3. Editor auswaehlen:
#    DOM-Editor:   http://127.0.0.1:4173/?edit=1
#    WYSIWYG:      http://127.0.0.1:4173/?edit=2

# 4. Aenderungen: Strg+S / Cmd+S oder "Speichern"
#    -> PUT /__save schreibt examples/mein-deck/deck-spec.json, Live-Reload folgt

# 5. Präsentieren-Button (oder URL ohne ?edit=1/2) zeigt das fertige Deck
```

**Hinweis zum WYSIWYG-Editor:** Benötigt Internetverbindung für das dynamische Laden von Fabric.js über CDN. Falls offline gearbeitet werden soll, verwenden Sie den DOM-Editor (`?edit=1`).

### WYSIWYG-Editor Features

#### 🎯 Meilenstein 1 (Grundfunktionen)
- **Drag & Drop:** Module frei auf der Folie positionieren
- **Resizing:** Größe der Module mit Handles anpassen
- **In-Place-Editing:** Doppelklick auf Text → direkt bearbeiten
- **Löschen:** Delete-Taste entfernt ausgewählte Module
- **Undo/Redo:** Strg+Z / Strg+Y für Rückgängig/Wiederholen
- **Palette:** Alle Modul-Typen (Text, Daten, Layout) per Klick hinzufügen
- **Gliederung:** Themen und Folien verwalten (hinzufügen, löschen)
- **Inspector:** Moduleigenschaften bearbeiten (Text, Farbe, Position, Größe)
- **Speichern:** Strg+S oder Button → Änderungen werden persistiert

#### 🎯 Meilenstein 2 (Erweiterte Funktionen)
- **Drag & Drop von Palette:** Module per Drag & Drop von der Palette auf den Canvas ziehen
- **Snapping:** Module rasten am 20px-Raster und an anderen Modulen ein (10px Toleranz)
- **Zoom/Pan:** Canvas mit Mouse Wheel zoomen (10% Schritte, 0.1x-3x), mit mittlerer Maustaste oder Leertaste+Drag pannen
- **Copy/Paste/Duplizieren:** Strg+C (Kopieren), Strg+V (Einfügen), Strg+D (Duplizieren)

#### 🎯 Meilenstein 3 (Spezial-Editoren)
- **Generischer Modul-Eigenschaften-Editor:** Alle SPEC-Parameter werden automatisch erkannt und mit passendem Editor dargestellt
- **Erweiterter Farbenpicker:** Farbvorschau, Unterstützung für hex/rgb/rgba, Farbpalette mit 36 Standardfarben
- **Daten-Tabellen-Editor:** Tabellenstruktur visualisieren, Zellen direkt bearbeiten, Zeilen/Spalten hinzufügen/löschen
- **Chart-Daten-Overlay:** Chart-Typ ändern, Chart-spezifische Daten bearbeiten (Gauge, Line/Bar, Pie/Doughnut)

#### 🎯 Meilenstein 4 (Themen & Mobile)
- **Thema-Editor:** Themen umbenennen (Doppelklick), neu ordnen (Drag & Drop), duplizieren, löschen
- **Mobile/Touch-Unterstützung:** Modul-Auswahl per Tap, Verschieben per Long-Press+Drag, Pan per Ein-Finger-Drag, Zoom per Zwei-Finger-Geste

Neues Deck anlegen: einfach einen leeren Ordner kopieren oder neu erstellen; die deck-spec.json darf minimal beginnen (`{"topics":[{"name":"Thema 1","slides":[{"title":"Erste Folie","modules":[]}]}]}`), der Editor ergänzt den Rest beim Speichern.

### Spec-Schema (deck-spec.json)

```json
{
  "brand": "<b>Firma</b> · Reporting",   // optional, HTML im Topbar
  "menuTitle": "Inhalt",                 // optional
  "theme": { "blue": "#7dd3fc" },        // optional, Theme-Overrides
  "fitDelay": 1800,                      // optional
  "topics": [
    {
      "name": "Themenname",
      "slides": [
        {
          "title": "Folientitel",
          "centered": false,             // zentrierte Titelfolie
          "menuTitle": "Kurztitel",      // optional, sonst title
          "countUp": true,               // optional, countUp() beim Anzeigen
          "modules": [ { "type": "...", ... } ]
        }
      ]
    }
  ]
}
```

`renderSpec(spec)` validiert die Spec mit Pfadangabe (z. B. `topics[1].slides[0].modules[2]: Unbekannter Modul-Typ "donut"`) und rendert sie auf die Engine. Fehlerhafte Specs brechen Dev-Server und Export laut ab.

### Eingebaute Modul-Typen (9, in 3 Kategorien)

| Typ | Kategorie | Felder |
|---|---|---|
| `heading` | Text | `text`, `level` (1..4) |
| `paragraph` | Text | `html` (HTML-String) |
| `list` | Text | `items: [...]`, `ordered: bool` |
| `kpiCards` | Data | `items: [{ label, value, dec, unit, valueText?, delta?, invert?, extra? }]` (Karten mit Delta-Chips und Zaehler-Animation) |
| `chart` | Data | `kind` (Chart-Typ), `cfg` (Chart-Config, siehe Chart-Abschnitt), `legend: [[name, farbe]]` optional |
| `table` | Data | `headers: [...]`, `rows: [[...]]` |
| `panel` | Layout | `title`, `modules: [...]` (Container, schachtelt weitere Module) |
| `grid2` | Layout | `columns: [{ title, modules }]` (2-spaltiges Layout aus Panels) |
| `foot` | Layout | `html` (Folien-Fusszeile) |

Zwei JSON-Spezifika: `fmt` im Chart-Config darf als String-Shortcut `"k"` statt einer Funktion stehen (Tausender-Kurzform), und `kpiCards`-Eintraege koennen `valueText` statt `value`/`dec` setzen (fuer Textwerte wie "BBB").

### Eigene Modul-Typen programmieren (optional)

Wie bei Charts: eine Registry, kein Framework-Eingriff nötig.

```js
import { registerModule } from '../src/modules.js';

registerModule('donut', {
  category: 'Data',
  render(spec) { return /* HTMLElement bauen */; }
});
```

Der Typ erscheint danach automatisch in der Editor-Palette (Kategorie entscheidet die Gruppierung), und `renderSpec` akzeptiert ihn. Der Editor findet Containment (panel/grid2-Schachtelung) und Klick-Zuordnung ueber die `_edSpec`-Referenz, die `renderModule()` an jedes Element haengt.

### Editor-Einschraenkungen

#### DOM-Editor (`?edit=1`)
- Kein Undo/Redo: einzelne Aenderungen im Inspector wirken sofort neu gerendert, eine Speicherung ist jederzeit moeglich, aber alte Staende gibt es nur aus der Dateihistorie (Git).
- Drag & Drop sortiert innerhalb desselben Eltern-Containers um; Module zwischen verschiedenen Containern verschieben geht nicht (Modul loeschen und neu ziehen).
- Große Aenderungen (Folien hinzufuegen/loeschen, Verschieben in der Gliederung) fuehren je nach Aktion zu einem Full-Rebuild der Show, im Editor spuerbar kurzer Neuaufbau, inhaltlich harmlos.
- Die Charts-Configs im Inspector sind bewusst auf die haeufigsten Felder gegliedert; feine Konfiguration (u. a. vollst. `cfg`) bleibt im Inspector per JSON-Feld moeglich.

#### WYSIWYG-Editor (`?edit=2`)
- **Internet erforderlich:** Fabric.js wird über CDN geladen

**Alle Meilenstein 1-4 Funktionen sind implementiert!** ✅

| Meilenstein | Funktion | Status |
|-------------|----------|--------|
| **MS1** | Grundlegende Bearbeitung | ✅ |
| **MS2** | Drag & Drop, Snapping, Zoom/Pan, Copy/Paste | ✅ |
| **MS3** | Modul-Editor, Farbenpicker, Tabellen-Editor, Chart-Daten | ✅ |
| **MS4** | Thema-Editor, Mobile/Touch | ✅ |

**Hinweis:** Alle Funktionen sind vollständig implementiert und getestet. Siehe [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md) für detaillierte Informationen.

---

Alle Diagramme sind Inline-SVG (viewBox 1240 x 440..480) aus einem reinen Config-Objekt. Robustheit ist eingebaut: leere Labels/Series, `max: 0`, `min === max`, `values`-Lücken, Series kürzer als Labels werfen nicht.

Eigene Typen ohne Framework-Eingriff:

```js
import { registerChart, chart } from '../src/charts.js';

registerChart('donut', (cfg) => { /* baue SVG, return element */ });
const svg = chart('donut', { ... });
```

Unbekannte Typen werfen laut: `Unbekannter Chart-Typ: donut (registriert mit registerChart)`.

### comboBarLine

```js
chart('comboBarLine', {
  labels: ['Q1', 'Q2'],
  bars:  { name: 'Umsatz', values: [...], color: '#38bdf8' },   // linke Achse
  line:  { name: 'Gewinn', values: [...], color: '#fbbf24' },   // rechte Achse
  maxBar: 24000, maxLine: 1800,
  unitBar: 'EUR', unitLine: 'EUR'
})
```

### lineMulti

```js
chart('lineMulti', {
  labels: [...],
  series: [{ name, values, color, showVals: true, w: 3 }],
  min: 0, max: 100,
  suffix: ' %'
})
```

### groupedBars

```js
chart('groupedBars', {
  labels: [...],
  series: [{ name, values, color }],
  max: 24000,
  fmt: (v) => nf(v, 0)   // optional, Formatierer fuer Wertelabels (ab 2 Serien beschriftet)
})
```

### hbars

```js
chart('hbars', {
  rows: [{ label, sub, v, color }],
  max: 30,
  unit: '%',
  rh: 78   // Zeilenhoehe in px
})
```

### gauge (Halbkreis)

```js
chart('gauge', { label, value, max, color, dec: 1, unit: '%' })
// frac = min(value / max, 1), der Bogen fuellt sich als stroke-dasharray (--len/--off)
```

### waterfall

```js
chart('waterfall', {
  steps: [{ label: 'Umsatz', v: 21362, type: 'base' },
          { label: 'Material', v: -9535, type: 'down' },
          { label: 'Ergebnis', v: 1252, type: 'total' }]
})
```

Achsskalierung: `maxV = maxV || 1` und danach `* 1.08`, bewusst KEIN Floor bei 1 (sonst verfaelscht die Achse kleine legitime Werte).

---

## Komponenten (src/components.js)

| Funktion | Signature/Bemerkung |
|---|---|
| `panel(title, content)` | content: HTMLElement oder HTML-String |
| `cardsRow(items)` | `items: [[labelHtml, wertHtml, extraHtml]]`, Karten mit `--i`-Staffelung (pop-Animation) |
| `table(headers, rows)` | reines `<table>`, Zellen als HTML-Strings, Zeilen animiert (rowIn) |
| `foot(html)` | Folien-Fusszeile (sitzt via margin-top:auto unten) |
| `legend(items)` | `[[name, farbe]]` |
| `stackRow(name, parts, total, fmtV)` | horizontale Anteils-Zeile, `parts: [{nm?, v, color}]`, `.hbar` mit `--w` |
| `staircase(title, steps, color, total)` | `steps: [[label, wert]]`, Anteile in % von total, liefert ein panel() |
| `stackCol(segs, total, height)` | vertikale 100%-Spalte, `segs: [{n, v, c}]`, `--si`-Staffelung |
| `stackLegend(segs)` | Legende mit `--si`-Staffelung |
| `countUp(root)` | animiert alle `[data-v]` von 0 hoch (750 ms, Ease-Out kubisch); `data-d` = Dezimalstellen; Token pro root bricht bei Folienwechsel ab |

Werte-Formatierung aus `src/dom.js`: `nf(v, dec)` (deutsch, `–` bei NaN/Unendlich), `pct(a, b)` (null wenn nicht berechenbar), `chip(a, b, invert)` (Delta-Chip als HTML-String, invertiert die Farblogik fuer Werte, wo Steigen schlecht ist).

## Theme (src/style.js)

Dark-Theme als CSS-Custom-Properties auf `:root` (`bg`, `panel`, `panel2`, `line`, `txt`, `mut`, `blue`, `green`, `lime`, `amber`, `red`, `purple`, `slate`). Overrides:

```js
createShow({ theme: { blue: '#7dd3fc', bg: '#0a0f1e' } })
```

`applyTheme(root, theme)` setzt `--k` fuer jeden Eintrag auf dem Root; `mount()` injiziert `BASE_CSS` einmalig in den Head.

---

## Dev-Server (bin/showkit-dev.js)

```bash
node bin/showkit-dev.js examples/demo          # Port 4173
node bin/showkit-dev.js examples/demo 5000 -o  # Port + Browser oeffnen
```

- bindet ausschliesslich auf `127.0.0.1` (nie 0.0.0.0)
- `GET /` liefert generierte index.html mit `<div id="show">` und `<script type="module" src="/examples/demo/deck.js">`
- Live-Reload per SSE (`/__sse`), `fs.watch` recursive (Fallback: Ordner einzeln)
- Statische Dateien aus dem Repo-Root, `Cache-Control: no-store`, Pfad-Traversal-Schutz
- `--open`/`-o`: oeffnet den Browser (`start`/`open`/`xdg-open`); ohne Opener läuft der Server weiter (`p.on('error')`-Guard)

### Betrieb ohne offenes Terminal

- **VS Code**: `.vscode/tasks.json` startet beim Ordneröffnen automatisch den Dev-Server als Background-Task (`runOn: folderOpen`; VS Code fragt beim ersten Mal einmalig nach Erlaubnis). Weitere Tasks: Export, Tests.
- **systemd (User-Unit)**: `deploy/showkit-dev.service`, Installations-Schritte stehen als Kommentare in der Datei (`mkdir -p ~/.config/systemd/user`, `daemon-reload`, `enable --now`).

## Export (bin/showkit-export.js)

```bash
node bin/showkit-export.js examples/demo/deck.js dist/demo.html [--title "Titel"]

# Deck aus deck-spec.json exportieren (Spec-Renderer + Bundler):
node bin/showkit-export.js --spec examples/spec-demo/deck-spec.json dist/spec.html
```

Erzeugt eine einzige HTML-Datei mit einem `<script>` ohne Server und ohne Module. Regeln (laut scheitern):

- nur einzeilige benannte Importe `import { a, b } from './x.js';`
- nur `export const` / `export function`; `export { name }`-Listen werden gestript
- **Default-Exports und `export *` brechen mit klarer Meldung ab** (still strippen würde ungültiges JS erzeugen bzw. Kollisionen verstecken)
- topologische Reihenfolge (Abhängigkeiten zuerst), zirkuläre Importe brechen ab
- Konvention: keine überlappenden Top-Level-Namen zwischen Modulen
- legt den Ausgabeordner bei Bedarf an, druckt Modulzahl und Größe

Spec-Export (`--spec`): die Spec wird auf die Engine-Module gerendert, das Bundle enthaelt `window.SHOWKIT_SPEC` inline plus `bootSpec()`; die gleiche Modul-Teilmenge wie beim JS-Bundler gilt. Das Ergebnis ist eine einzelne HTML-Datei ohne Server.

---

## Auto-Fit (der v5-Algorithmus, src/engine.js)

`fitSlide(sl)` (top-level exportiert, damit Tests Fixtures direkt aufrufen koennen):

1. Waehrend der Einblend-Animation (`animUntil`, 1600 ms) wird nicht gemessen: kein Neustart der Animationen, keine Fehlmessung. Danach folgt eine Nachmessung (`fitDelay`, default 1800 ms, mit Sicherheitsabstand).
2. Live-Messung: die anliegende Skala wird herausgerechnet (`nat = deepest / cur`), der Transform wird nie geloescht oder geparkt.
3. `transform-origin: 50% 0` (Anker oben, mittig) macht die Unskalierung exakt.
4. Breitenschutz gegen horizontales Ueberschreiten, Upscaling-Cap 1.6, Lesbarkeits-Floor 0.3.

Trigger: nach jedem Builder-Lauf, vor dem Klassensetzen in `go()`, rAF-gedrosselt bei `resize` (+ zweiter Durchlauf nach 650 ms), **`ResizeObserver` auf jedem `.slide-fit`** (der wichtigste Fix: feuert auch, wenn die Folie erst spaeter eine Hoehe bekommt, z. B. bei unsichtbar gemounteten Panels), bei Tab-Rueckkehr (`visibilitychange`) und bei `load`.

Fehlergeschichte (warum genau diese Form):

| Version | Ansatz | Fehler |
|---|---|---|
| v1 | `scrollHeight`-Messung | unzuverlaessig bei verschachtelten Flex-Containern |
| v2 | `transform-origin: 50% 50%` | Anker-Bug: oben wird abgeschnitten |
| v3 | Messung mit geleertem Transform | Flackern; Abbruch bei `avail == 0` ohne Wiederanstoss: Folien blieben unskaliert/abgeschnitten |
| v4 | `.noanim`-Klasse zur Messung | Entfernen startete CSS-Animationen neu: sichtbares Doppel-Abspielen |
| v5 | Live-Messung + animUntil-Fenster + Nachmessung + ResizeObserver | stabil; CSS wird waehrend der Messung nie angeruehrt |

---

## Bewusste Einschraenkungen von v1 (nicht "fixen")

1. **Auto-Fit-Floor 0.3**: auf extrem kleinen Fenstern kann Inhalt trotzdem abgeschnitten werden (Lesbarkeit wurde der Vollstaendigkeit vorgezogen).
2. `.foot` hat `padding-right: 340px` (Ausweichraum, damit absolut positionierte Overlay-Chips wie Delta-Badges den Fusstext nicht ueberlappen; Design-Entscheidung).
3. Feste Chrome-IDs (`#deck`, `#nav`, `#menu`, ...): nur **eine** Show pro Seite; `mount()` wirft beim zweiten Aufruf.
4. Chart-Farben teils hartcodiert statt Theme-Variablen (die API verlangt explizite Farben; Theme-Integration ist Roadmap).
5. Keine dispose/destroy-API: Listener und ResizeObserver leben bis zum Seitenende.
6. Bundler: nur die beschriebene Modul-Teilmenge (benannte Importe, `export const`/`function`).

Weitere Offene Entscheidungen dieses Neubaus:

- `mount()` zeigt keine Startfolie von selbst; Decks rufen `show.go(0, 0, 'R')` auf. Dem Testdeck (Spezifikation) folgt die Engine damit exakt.
- `chip()` (Delta-Badge) liefert als einzige Funktion einen HTML-String (dokumentiert).
- Werteformatierung ist deutsch (`nf` via `de-DE`), UI-Grundtexte deutsch, Bezeichner englisch.

## Roadmap (v2+, nicht Teil dieses Neubaus)

TypeScript-Deklarationen (JSDoc-first), Donut/Heatmap/Sparklines/Karten, PDF/PPTX-Export via Headless-Browser, mehrere Shows pro Seite (Chrome-IDs prefixen), Chart-Farben auf Theme umstellen.

## Tests

```bash
node test/engine.test.js     # 36 Assertions: Kern-Tests 1-8, Edge-Cases 9-11
node test/spec.test.js       # 24 Assertions: Spec-Renderer, Modul-Registry, Editor-/Export-Bausteine
```

Abgedeckt: 2D-Navigation inkl. Richtungs-Klassen und Doppel-Show-Schutz, Auto-Fit-Unit-Fixtures (exakte Skala, Breitenschutz, Upscaling-Cap, SVG-Skip, Floor, Nachfit, animUntil-Fenster), ResizeObserver-Verdrahtung, Chart-Registry, Lazy-Build, degenerierte Chart-Configs, `nf`/`pct`/`countUp`/`cardsRow`-Robustheit, Bundler-Abbruch bei `export default`.

---

## Dokumentation

- **[WYSIWYG-Editor Dokumentation](WYSIWYG-EDITOR-DOKUMENTATION.md)** - Ausführliche Anleitung zum neuen Canvas-basierten Editor
- **[Roadmap & Todo-Liste](WYSIWYG-EDITOR-DOKUMENTATION.md#-roadmap)** - Geplante Features und Prioritäten

## Lizenz

MIT
