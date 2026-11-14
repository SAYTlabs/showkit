# showkit - Quickstart Guide

## 🚀 Schnellstart

### 1. Installation

```bash
# Repository klonen
git clone <repository-url>
cd showkit

# Abhängigkeiten installieren
npm install
```

### 2. Dev-Server starten

```bash
# Demo-Deck mit SPEC-Unterstützung (empfohlen)
npm run spec-demo
```

### 3. Editor öffnen

| URL | Modus | Beschreibung |
|-----|-------|--------------|
| `http://127.0.0.1:4173/` | Präsentation | Normale Ansichtsmodus |
| `http://127.0.0.1:4173/?edit=1` | DOM-Editor | Ursprünglicher DOM-basierter Editor |
| `http://127.0.0.1:4173/?edit=2` | **WYSIWYG-Editor** | **Neuer Canvas-basierter Editor (empfohlen)** |

---

## 🎨 WYSIWYG-Editor Bedienung

### Grundlegende Funktionen

| Aktion | Tastatur / Maus |
|--------|-----------------|
| Modul verschieben | Drag & Drop mit der Maus |
| Modul skalieren | Ziehe an den Ecken |
| Text bearbeiten | Doppelklick auf Text-Modul |
| Modul löschen | `Delete` oder `Backspace` |
| Rückgängig | `Strg+Z` |
| Wiederherstellen | `Strg+Y` |
| Speichern | `Strg+S` oder Speichern-Button |

### Erweiterte Funktionen (Meilenstein 2)

| Aktion | Tastatur / Maus |
|--------|-----------------|
| Modul von Palette ziehen | Drag & Drop von Palette auf Canvas |
| Modul ausrichten | Module rasten automatisch am 20px-Raster und an anderen Modulen ein |
| Canvas zoomen | Mouse Wheel (10% Schritte, 0.1x-3x) |
| Canvas verschieben | Mittlere Maustaste + Drag oder Leertaste + Drag |
| Modul kopieren | `Strg+C` |
| Modul einfügen | `Strg+V` (Position +20px Offset) |
| Modul duplizieren | `Strg+D` (Position +20px Offset) |

### Spezial-Editoren (Meilenstein 3)

| Modul-Typ | Editor | Funktion |
|-----------|--------|----------|
| Alle Module | **Modul-Eigenschaften-Editor** | Alle SPEC-Parameter werden automatisch erkannt |
| Farben | **Farbenpicker** | Farbvorschau, Hex/RGB/RGBA, 36-Farben-Palette |
| Tabellen | **Tabellen-Editor** | Zellen bearbeiten, Zeilen/Spalten hinzufügen/löschen |
| Charts | **Chart-Daten-Overlay** | Chart-Typ ändern, Daten visuell bearbeiten |

### Themen & Gliederung (Meilenstein 4)

| Aktion | Bedienung |
|--------|-----------|
| Thema umbenennen | Doppelklick auf Thema in der Gliederung |
| Thema duplizieren | Duplizieren-Button in der Gliederung |
| Thema löschen | Löschen-Button in der Gliederung |
| Themen neu ordnen | Drag & Drop in der Gliederung |
| Folie wechseln | Klick auf Folie in der Gliederung |

### Mobile/Touch-Unterstützung (Meilenstein 4)

| Aktion | Geste |
|--------|-------|
| Modul auswählen | Tap |
| Modul verschieben | Long-Press (300ms) + Drag |
| Canvas verschieben | Ein-Finger-Drag (wenn kein Modul ausgewählt) |
| Canvas zoomen | Zwei-Finger-Geste |

---

## 📁 Eigenes Deck erstellen

### 1. Deck-Struktur

```
mein-deck/
├── deck-spec.json    # SPEC-Datei (Hauptkonfiguration)
├── assets/           # Bilder, Styles, etc. (optional)
└── slides/           # HTML-Folien (optional)
```

### 2. Dev-Server für eigenes Deck

```bash
# Dev-Server für ein bestimmtes Deck-Verzeichnis
node bin/showkit-dev.js /pfad/zum/mein-deck --open
```

Dann im Browser öffnen:
- `http://127.0.0.1:4173/?edit=2` für den WYSIWYG-Editor

### 3. SPEC-Datei erstellen

Beispiel `deck-spec.json`:

```json
{
  "brand": "Mein Projekt",
  "menuTitle": "Inhaltsverzeichnis",
  "topics": [
    {
      "name": "Einführung",
      "slides": [
        {
          "title": "Willkommen",
          "centered": true,
          "modules": [
            {
              "type": "heading",
              "text": "Willkommen bei showkit!",
              "level": 1,
              "x": 100,
              "y": 100
            },
            {
              "type": "paragraph",
              "text": "Dies ist ein Beispiel-Text.",
              "x": 100,
              "y": 200
            }
          ]
        }
      ]
    }
  ]
}
```

---

## 🎯 Verwendete Modul-Typen

| Modul-Typ | Beschreibung | Beispiel |
|-----------|--------------|----------|
| `heading` | Überschrift | `{"type": "heading", "text": "Titel", "level": 1}` |
| `paragraph` | Absatz | `{"type": "paragraph", "text": "Text"}` |
| `panel` | Panel mit Titel und Inhalt | `{"type": "panel", "title": "Titel", "items": [...]}` |
| `kpiCards` | KPI-Karten | `{"type": "kpiCards", "cards": [...]}` |
| `chart` | Diagramm | `{"type": "chart", "chart": "gauge", "value": 75}` |
| `table` | Tabelle | `{"type": "table", "header": [...], "rows": [...]}` |
| `grid2` | Raster-Layout | `{"type": "grid2", "cols": 2, "items": [...]}` |
| `stackRow` | Stapel-Layout | `{"type": "stackRow", "parts": [...]}` |
| `foot` | Fußzeile | `{"type": "foot", "text": "Fußzeile"}` |
| `list` | Liste | `{"type": "list", "items": [...], "ordered": false}` |

---

## 📊 Alle Meilensteine erreicht!

| Meilenstein | Status | Funktionen |
|-------------|--------|------------|
| **MS1** | ✅ | Grundlegende Bearbeitung |
| **MS2** | ✅ | Drag & Drop, Snapping, Zoom/Pan, Copy/Paste |
| **MS3** | ✅ | Modul-Editor, Farbenpicker, Tabellen-Editor, Chart-Daten |
| **MS4** | ✅ | Thema-Editor, Mobile/Touch, Dokumentation, Tests |

---

## 🔧 Tests ausführen

```bash
# Alle Tests
npm test

# Engine-Tests (36 Tests)
npm run test:engine

# Spec-Tests (24 Tests)
npm run test:spec

# WYSIWYG-Tests (62 Tests)
# (Tests werden automatisch mit npm test ausgeführt)
```

---

## 📚 Dokumentation

- [README.md](README.md) - Hauptdokumentation
- [WYSIWYG-EDITOR-DOKUMENTATION.md](WYSIWYG-EDITOR-DOKUMENTATION.md) - Detaillierte Editor-Dokumentation

---

## 🎉 Viel Spaß mit showkit!

Bei Fragen oder Problemen:
- Prüfe die Browser-Konsole (`F12`)
- Stelle sicher, dass Fabric.js geladen wird (Internetverbindung erforderlich für WYSIWYG-Editor)
- Siehe [Fehlerbehebung](WYSIWYG-EDITOR-DOKUMENTATION.md#-fehlerbehebung) in der Dokumentation
