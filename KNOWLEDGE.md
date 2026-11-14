---
name: showkit-framework
description: "Tobias' Projekt showkit — Zero-Dependency-Präsentationsframework (Backbone wie PowerPoint) für animierte Web-Dashboards mit Plug-and-Play-Charts; aus dem SETTLER-Deck extrahiert; Architektur, API-Entscheidungen, Roadmap und Stand"
display_name: "showkit-Framework"
---

# showkit — Präsentationsframework

## Was ist showkit

Zero-Dependency-Framework für animierte, auto-fitting Web-Präsentationen/Dashboards. Entstanden als Extraktion aus dem SETTLER-Kennzahlen-Deck (TOPSIM-Planspiel, Canvas „settler-kennzahlen-show"). Tobias nannte es: „das Backbone wie PowerPoint, als Framework". Repo liegt lokal unter `/home/user/showkit` (kann umbenannt/verschoben werden).

## Kernentscheidungen (getroffen Nov 2026)

- **Zero Dependencies, kein Build-Zwang**: Vanilla-ESM-Module mit JSDoc-Typen statt npm-Paket mit Build. Grund: sandboxbedingte Verfügbarkeit, aber auch Tobias' Wunsch „möglichst simpel, sehr modular". Node ≥ 20 läuft direkt; npm/vite/TS können lokal später obendrauf.
- **Authoring**: Config im Code + Live-Preview; visueller Editor später (Roadmap).
- **Ziel-Format**: beides: Dev-Server mit Live-Reload **und** Export als self-contained Single-File-HTML.
- **Auto-Fit**: die „v5"-Logik aus dem SETTLER-Deck ist 1:1 portiert: Live-Messung am dargestellten Zustand, aktuelle Skalierung wird herausgerechnet (`nat = deepest/cur`), `sl.animUntil`-Fenster (1,6s) sperrt Messungen während Einblend-Animationen, Nachmessung nach 1,8s korrigiert selbst. ResizeObserver je Folie, visibilitychange/load-Refits.

## Architektur

```
src/engine.js      createShow(): 2D-Nav (Themen x Detail), Lazy-Build-Pump, Chrome (Progress/Topbar/Menu/Nav), fitSlide exportiert für Tests
src/style.js      BASE_CSS (aus dem Deck portiert) + Theme via CSS Custom Properties (THEME_DEFAULTS, applyTheme)
src/components.js panel, cardsRow, table, foot, legend, stackRow, staircase, stackCol, stackLegend, countUp (data-v/data-d)
src/charts.js     Registry: registerChart(kind, factory) + chart(kind, cfg); built-ins: comboBarLine, lineMulti, groupedBars, hbars, gauge, waterfall
src/export.js     ESM-Bundler (Import/Export-Strip, topologische Reihenfolge) + Single-File-HTML-Export
bin/showkit-dev.js    Dev-Server (zero-dep, http+SSE-Live-Reload, bindet 127.0.0.1, recursive fs.watch)
bin/showkit-export.js Export-CLI (--title)
examples/settler-mini  Demo-Deck mit echten SETTLER-P5-Zahlen (3 Themen, 6 Folien)
test/engine.test.js    24 Tests (DOM-Mock, Navigation, Auto-Fit-Unit-Fixtures, Registry, Lazy-Build)
```

API: `const show = createShow({brand, menuTitle, theme, fitDelay}); const t = show.topic(name); t.slide(title, (body)=>{...}, {centered, menuTitle, onShow}); show.mount(root)`.

## Konventionen & Stolpersteine

- Module dürfen nach Bundling keine Namenskollisionen haben (alle Top-Level-Namen eindeutig halten).
- Der Export-Bundler versteht nur einzeilige `import {...} from './x.js';` und `export const/function` (kein default, kein `export {}`).
- Test-Mock: `window.ResizeObserver` muss am Mock-Window-Objekt explizit exposet werden (Browser: window===globalThis, Node-Mock nicht).
- endAnim trägt Handler-Referenz in `el._ea` (kein Listener-Leak bei abgebrochenen Animationen).
- Keine Em-Dashes in nutzerlesbaren Texten (Deck-/Framework-Konvention).

## Stand & Roadmap

v0.1.2-Versuch (Nov 2026): Tobias hat das Übergabe-Prompt einem externen Agenten gegeben, der 11 Robustheits-Fixes meldete (Division-durch-Null-Guards in allen Charts + components + dom.js isFinite-Guards, endAnim-Verfeinerung, Bundler: mehrzeilige Imports + export-default-Strip, 46 Tests grün). Fixes sind NICHT in der Sandbox-Kopie (Reset), sondern in Tobias' lokalem Repo, das seit v0.1.2-Versuch **kanonisch** ist (er commit/pusht dort); ZIP-Artefakte hier sind veraltet und nur Referenz. Meine Review-Flags an den Fix-Stand: (1) waterfall-Guard `Math.max(maxV,1)` verfälscht die Achsskalierung bei kleinen legitimen Werten, besser nur `maxV||1`; (2) `export default` still strippen ist gefährlich: `export default function(){}` wird nach Strip zu ungültigem `function(){}`-Statement; besser laut werfen mit klarer Meldung (Bundler-Philosophie: absichtliche Einschränkungen schlagen fehl, sobald sie nicht unterstützt werden). Noch offen: visueller Editor, TS-Deklarationen, mehr Diagrammtypen, PDF/PPTX-Export, mehrere Shows pro Seite, Chart-Farben auf Theme-Variablen umstellen, dispose-API.

Wichtig für künftige Sessions: Die Sandbox kann zwischen Turns zurückgesetzt werden (dann ist /home/user/showkit weg). Wiederherstellung: `unzip /home/user/artifacts/showkit-v0.1.1.zip -d /home/user/showkit` (Artefakte bleiben erhalten). Tobias' Workflow: Preview soll immer laufen ohne eigenen Terminal-Prozess (kanonisch: VSCode-Background-Task, alternativ systemd).

Verbindung zum Planspiel: das Original-Deck bleibt als Canvas „settler-kennzahlen-show" (v5) bestehen; showkit ist die generalisierte Weiterentwicklung. Das SETTLER-Deck kann später als showkit-Deck nachgebaut werden.

## Neubau-Spezifikation (Nov 2026)

Tobias entschied, showkit **von null in einem neuen lokalen Repo mit einem KI-Agenten neu bauen** zu lassen (kanonisch bleibt sein lokales Repo). Dafür erstellt: Canvas „showkit-neubau-spec" (type text/markdown) mit vollständiger Agenten-Spezifikation: Produktvision, Grundsätze (zero-dep, ESM, JSDoc, laut scheitern), Repo-Struktur + package.json, API, Engine-Details inkl. komplettem v5-Auto-Fit-Code + Fehlergeschichte v1-v5 (scrollHeight, Origin-Bug, avail=0-Bail, noanim-Restart-Doppelrefresh), Chart-Registry + 6 Typen + Robustheitsregeln (korrekt: waterfall `maxV||1`, Bundler wirft bei default export statt still zu strippen; beide Review-Flags eingearbeitet), Komponenten, Theme, generisches Demo-Deck (Beispiel „Demo AG · Quartals-Reporting", alle Zahlen fiktiv; Tobias' Wunsch: showkit soll ein reines Framework ohne SETTLER-Bezug werden, Decks wie das SETTLER-Deck baut er später selbst damit), vollständige Testliste mit Mock-Fallstricken (window.ResizeObserver exposeren, steuerbare performance.now), Export-Regeln, Dev-Server + VSCode-Task + systemd, bewusste Einschränkungen, Roadmap, 6 harte Abnahmekriterien. Zweck: das Dokument dem ausführenden Agenten als Startdatei/Source of Truth geben.
