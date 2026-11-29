/**
 * @file style.js: BASE_CSS (Layoutvertrag, Chrome, Komponenten, Charts, Keyframes)
 * und das Theme-System (CSS custom properties auf dem Root).
 */

/**
 * Theme-Defaults: CSS-Custom-Property-Namen auf Default-Werte des Dark-Themes.
 * @type {Record<string, string>}
 */
export const THEME_DEFAULTS = {
  bg: '#070d1a',
  panel: '#0f172a',
  panel2: '#141f36',
  line: '#22304d',
  txt: '#e6edf7',
  mut: '#93a4bf',
  blue: '#38bdf8',
  green: '#34d399',
  lime: '#a3e635',
  amber: '#fbbf24',
  red: '#f87171',
  purple: '#c084fc',
  slate: '#64748b',
  accentInk: '#04121f',
  chart1: '#38bdf8',
  chart2: '#818cf8',
  chart3: '#34d399',
  chart4: '#fbbf24',
  chart5: '#f472b6',
  chart6: '#94a3b8'
};

export const THEME_PATTERNS = [
  { id: 'none', name: 'Glatt', description: 'Einfarbiger Hintergrund ohne Muster' },
  { id: 'dots', name: 'Punktraster', description: 'Feine Geometrie-Punkte im Hintergrund' },
  { id: 'grid', name: 'Raster / Gitter', description: 'Feine Millimeterpapier-Kachellinien' },
  { id: 'tiles', name: 'Kacheln', description: 'Dezente abwechselnde Architektur-Kacheln' },
  { id: 'diagonal', name: 'Diagonal', description: 'Schraege subtile Linien-Schraffur' },
  { id: 'cross', name: 'Kreuzraster (+)', description: 'Minimalistische Eck- und Kreuzmarkierungen' },
  { id: 'glow', name: 'Soft-Glow', description: 'Weicher radialer Schein in Akzentfarbe' }
];

export const THEME_FONT_PRESETS = [
  {
    id: 'modern',
    name: 'Modern Sans',
    description: 'Klare System-Grotesk fuer moderne Business- und Tech-Decks',
    heading: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    body: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  {
    id: 'editorial',
    name: 'Editorial (Serif + Sans)',
    description: 'Ausdrucksstarke Serif-Ueberschriften kombiniert mit ruhigem Sans-Fliesstext',
    heading: 'Georgia, "Iowan Old Style", "Palatino Linotype", Palatino, serif',
    body: 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  {
    id: 'geometric',
    name: 'Geometric',
    description: 'Geometrische Agentur-Typografie mit klaren Proportionen',
    heading: '"Avenir Next", Avenir, "Century Gothic", Futura, system-ui, sans-serif',
    body: '"Avenir Next", Avenir, "Segoe UI", system-ui, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  {
    id: 'tech',
    name: 'Tech & Mono',
    description: 'Technische Monospace-Headlines fuer Engineering- und Produkt-Pitches',
    heading: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    body: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  {
    id: 'humanist',
    name: 'Humanist',
    description: 'Warme, sehr gut lesbare Praesentations-Typografie',
    heading: '"Gill Sans", Optima, "Segoe UI", system-ui, sans-serif',
    body: '"Segoe UI", Optima, "Helvetica Neue", Arial, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  },
  {
    id: 'classic',
    name: 'Classic Serif',
    description: 'Zeitlose Buch- und Keynote-Typografie fuer Vortraege und Essays',
    heading: '"Palatino Linotype", Palatino, Georgia, serif',
    body: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  }
];

export const SLIDE_TRANSITIONS = [
  { id: 'slide', name: 'Slide (Standard)' },
  { id: 'fade', name: 'Sanftes Überblenden (Fade)' },
  { id: 'zoom', name: 'Zoom-Übergang' },
  { id: 'morph', name: 'Magic Move (Morph)' },
  { id: 'none', name: 'Direkt (Keiner)' }
];

export const STEP_ANIMATIONS = [
  { id: 'fade', name: 'Sanft (Fade)' },
  { id: 'slide-up', name: 'Von unten (Slide-Up)' },
  { id: 'pop', name: 'Pop (Scale)' },
  { id: 'zoom', name: 'Zoom' }
];

export const THEME_DESIGN_STYLES = [
  { id: 'dashboard', name: 'Dashboard (Standard)', description: 'Karten, Rahmen & klare Daten-Panels' },
  { id: 'consulting', name: 'Consulting (McKinsey / BCG)', description: 'Scharfe Linien, Tabellen-Fokus, kompakt' },
  { id: 'corporate', name: 'Corporate (Clean Business)', description: 'Ruhig, weich abgerundet, viel Weißraum' },
  { id: 'editorial', name: 'Editorial (Magazin / Serif)', description: 'Große Typo, kaum Rahmen, viel Luft' }
];

export const THEME_HEADER_STYLES = [
  { id: 'auto', name: 'Automatisch (nach Design-Stil)' },
  { id: 'clean', name: 'Clean (Standard)' },
  { id: 'underline', name: 'Underline (Unterstrichen)' },
  { id: 'accent-bar', name: 'Accent Bar (Linker Akzentbalken)' },
  { id: 'band', name: 'Band (Kopfband)' },
  { id: 'editorial', name: 'Editorial (Redaktionell)' }
];

export const MODULE_VARIANTS = {
  kpiCards: ['auto', 'card', 'minimal', 'metric-strip', 'accent-top'],
  table: ['auto', 'card', 'minimal', 'executive', 'striped'],
  chart: ['auto', 'card', 'frameless', 'minimal'],
  balanceSheet: ['auto', 'card', 'executive', 'minimal'],
  funnel: ['auto', 'card', 'minimal', 'flat'],
  stackRow: ['auto', 'card', 'minimal', 'flat'],
  staircase: ['auto', 'card', 'minimal'],
  stackCol: ['auto', 'card', 'minimal'],
  stackLegend: ['auto', 'card', 'minimal'],
  formula: ['auto', 'card', 'minimal', 'inline'],
  paramControls: ['auto', 'card', 'minimal', 'compact'],
  panel: ['auto', 'card', 'frameless', 'accent-left', 'tinted'],
  grid2: ['auto', 'card', 'divided', 'minimal'],
  pillars: ['auto', 'card', 'minimal', 'numbered', 'accent-top'],
  compare: ['auto', 'card', 'minimal', 'clean-split'],
  timeline: ['auto', 'card', 'minimal', 'horizontal-line'],
  agenda: ['auto', 'card', 'minimal', 'clean-list'],
  matrix: ['auto', 'card', 'minimal', 'clean-grid'],
  pricing: ['auto', 'card', 'minimal', 'featured'],
  diagram: ['auto', 'card', 'frameless', 'minimal'],
  heading: ['auto', 'clean', 'underline', 'accent-bar', 'kicker'],
  paragraph: ['auto', 'lead', 'muted', 'card'],
  list: ['auto', 'clean', 'spaced', 'card'],
  quote: ['auto', 'card', 'editorial', 'minimal'],
  callout: ['auto', 'info', 'success', 'warning', 'tip', 'card', 'accent-left', 'minimal'],
  tags: ['auto', 'pill', 'outline', 'minimal'],
  foot: ['auto', 'minimal', 'rule-top'],
  code: ['auto', 'card', 'minimal'],
  image: ['auto', 'card', 'frameless', 'shadow'],
  video: ['auto', 'card', 'frameless'],
  qr: ['auto', 'card', 'minimal'],
  icon: ['auto', 'minimal', 'card', 'glow'],
  shape: ['auto', 'filled', 'outline', 'dashed'],
  tabs: ['auto', 'pills', 'underline', 'segmented'],
  poll: ['auto', 'card', 'minimal', 'bars']
};

export const MODULE_STYLE_PRESETS = [
  { id: 'glass', name: 'Glass', style: { bg: 'glass', blur: 14, borderStyle: 'solid', borderWidth: 1, radius: 14, padding: 16, shadow: 'soft' } },
  { id: 'soft-card', name: 'Soft Card', style: { bg: 'panel', borderStyle: 'solid', borderWidth: 1, radius: 14, padding: 18, shadow: 'medium' } },
  { id: 'clean-outline', name: 'Clean Rahmen', style: { bg: 'transparent', borderStyle: 'solid', borderWidth: 1, radius: 6, padding: 14, shadow: 'none' } },
  { id: 'accent-left', name: 'Akzent links', style: { bg: 'accent-tint', borderStyle: 'none', accentEdge: 'left', accentWidth: 4, radius: 8, padding: 16, shadow: 'none' } },
  { id: 'accent-top', name: 'Akzent oben', style: { bg: 'panel', borderStyle: 'solid', borderWidth: 1, accentEdge: 'top', accentWidth: 4, radius: 8, padding: 16, shadow: 'soft' } },
  { id: 'editorial', name: 'Editorial', style: { bg: 'transparent', borderStyle: 'none', accentEdge: 'top', accentWidth: 2, radius: 0, padding: 12, fontFamily: 'serif', shadow: 'none' } },
  { id: 'glow', name: 'Glow', style: { bg: 'gradient', borderStyle: 'solid', borderWidth: 1, borderColor: 'accent', radius: 14, padding: 16, shadow: 'glow' } },
  { id: 'flat-clean', name: 'Minimal Flach', style: { bg: 'transparent', borderStyle: 'none', radius: 0, padding: 4, shadow: 'none' } }
];

const rootVars = Object.keys(THEME_DEFAULTS)
  .map((k) => '--' + k + ': ' + THEME_DEFAULTS[k] + ';')
  .join('\n  ');

/**
 * Komplettes Basestylesheet. Der Layoutvertrag (html/body, #deck, .slide,
 * .slide-fit mit transform-origin: 50% 0, .slide-body) ist fuer das Auto-Fit
 * kritisch und darf nicht veraendert werden.
 * @type {string}
 */
export const BASE_CSS = `
:root {
  ${rootVars}
  --font-heading: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-body: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

* { box-sizing: border-box }

html, body {
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--txt);
  font-family: var(--font-body);
  font-size: 15px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}

#show {
  position: relative;
  background: var(--bg);
  color: var(--txt);
}

#deck {
  position: absolute; inset: 0; perspective: 1500px;
  background: var(--bg);
  color: var(--txt);
}

/* ===== Folien: Layoutvertrag (kritisch fuer Auto-Fit) ===== */

.slide {
  position: absolute; inset: 0;
  display: flex; flex-direction: column;
  padding: 66px 60px 96px;
  overflow: hidden;
  visibility: hidden; opacity: 0;
  transform: translateX(60px);
  contain: layout paint;
  background: var(--bg);
  color: var(--txt);
  font-family: var(--font-body);
}
.slide::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
}
[data-bg-pattern="dots"] .slide::before {
  background-image: radial-gradient(circle, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.20) * 100%), transparent) 1.35px, transparent 1.45px);
  background-size: var(--pattern-size, 24px) var(--pattern-size, 24px);
}
[data-bg-pattern="grid"] .slide::before {
  background-image:
    linear-gradient(to right, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.14) * 100%), transparent) 1px, transparent 1px),
    linear-gradient(to bottom, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.14) * 100%), transparent) 1px, transparent 1px);
  background-size: var(--pattern-size, 30px) var(--pattern-size, 30px);
}
[data-bg-pattern="tiles"] .slide::before {
  background-image:
    linear-gradient(45deg, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.10) * 100%), transparent) 25%, transparent 25%, transparent 75%, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.10) * 100%), transparent) 75%),
    linear-gradient(45deg, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.10) * 100%), transparent) 25%, transparent 25%, transparent 75%, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.10) * 100%), transparent) 75%);
  background-size: calc(var(--pattern-size, 28px) * 2) calc(var(--pattern-size, 28px) * 2);
  background-position: 0 0, var(--pattern-size, 28px) var(--pattern-size, 28px);
}
[data-bg-pattern="diagonal"] .slide::before {
  background-image: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.12) * 100%), transparent) 0 1px,
    transparent 1px calc(var(--pattern-size, 24px) * 0.65)
  );
}
[data-bg-pattern="cross"] .slide::before {
  background-image:
    radial-gradient(circle at 1.5px 1.5px, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.24) * 100%), transparent) 1.2px, transparent 1.3px),
    conic-gradient(from 90deg at 1.5px 1.5px, transparent 90deg, color-mix(in srgb, var(--mut) calc(var(--pattern-alpha, 0.22) * 100%), transparent) 0);
  background-size: var(--pattern-size, 28px) var(--pattern-size, 28px);
}
[data-bg-pattern="glow"] .slide::before {
  background-image:
    radial-gradient(circle at 86% 14%, color-mix(in srgb, var(--blue) calc(var(--pattern-alpha, 0.18) * 100%), transparent) 0%, transparent 52%),
    radial-gradient(circle at 14% 86%, color-mix(in srgb, var(--blue, #a855f7) calc(var(--pattern-alpha, 0.12) * 100%), transparent) 0%, transparent 48%);
}
.slide.active { opacity: 1; visibility: visible; transform: none }
.slide.anim { opacity: 1; visibility: visible; transform: none }

.slide-fit {
  position: relative; z-index: 1;
  flex: 1;
  display: flex; flex-direction: column;
  min-height: 0; width: 100%; max-width: 1560px; margin: 0 auto;
  transform-origin: 50% 0;   /* ANKER OBEN, MITTIG (nicht veraendern!) */
}
.slide-body {
  flex: 1;
  display: flex; flex-direction: column;
  gap: 16px; min-height: 0; overflow: hidden;
  width: 100%;
}

.topic-tag {
  color: var(--mut); opacity: .58; font-size: 11px; font-weight: 500;
  letter-spacing: .12em; text-transform: uppercase; margin-bottom: 5px;
}
.topic-tag b { color: inherit; font-weight: 600; opacity: .92 }
.title-slide .topic-tag { opacity: .45; font-size: 10.5px; letter-spacing: .14em }
.slide[data-topic-tag-mode="titleOnly"] .topic-prefix { display: none }
.slide[data-topic-tag-mode="hidden"] .topic-tag { display: none }
.slide > .slide-fit > h1 { font-family: var(--font-heading); font-size: 30px; line-height: 1.2; margin: 0 0 18px; font-weight: 650; color: var(--txt) }
.slide h2, .slide h3, .slide .mod-heading, .slide .quote-text, .slide .kpi-val { font-family: var(--font-heading) }
.mod-heading { margin: 0; line-height: 1.2; color: var(--txt) }
h1.mod-heading { font-size: 32px; font-weight: 700 }
h2.mod-heading { font-size: 24px; font-weight: 650 }
h3.mod-heading { font-size: 19px; font-weight: 650 }
h4.mod-heading { font-size: 14px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: var(--blue) }

.title-slide { justify-content: center; text-align: center }
.title-slide .slide-fit { align-items: center; justify-content: center }
.title-slide:not(:has(.wysiwyg-stage-runtime)) .slide-body { flex: 0 1 auto; margin-top: 18px }
.title-slide > .slide-fit > h1 { font-size: 54px; margin: 10px 0 0 }
.kicker { color: var(--blue); text-transform: uppercase; letter-spacing: .35em; font-size: 14px; font-weight: 600 }
.sub { color: var(--mut); margin-top: 14px; font-size: 17px }

.detail-hint {
  position: absolute; right: 60px; bottom: 68px;
  color: var(--mut); font-size: 13px;
  background: var(--panel); border: 1px solid var(--line);
  border-radius: 999px; padding: 6px 14px;
}
.slide.active .detail-hint { animation: hintBounce 2.4s ease 1.2s infinite }

/* ===== Chrome (fixiert ueber den Folien) ===== */

#progress {
  position: absolute; top: 0; left: 0; width: 100%; height: 4px;
  background: var(--blue);
  transform: scaleX(0.001); transform-origin: 0 50%;
  transition: transform .45s ease;
  z-index: 30;
}

#topbar {
  position: absolute; top: 0; left: 0; right: 0; height: 52px;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 60px; z-index: 20; pointer-events: none;
}
#topbar .brand { font-weight: 600; opacity: .9; margin-right: auto }
#topbar .brand b { color: var(--blue) }
#topbar button { pointer-events: auto; }
#presBtn, #notesBtn, #fsBtn, #drawBtn, #focusBtn, #remoteBtn, #menuBtn {
  pointer-events: auto;
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--line); border-radius: 8px;
  padding: 6px 14px; font: inherit; font-size: 13px; cursor: pointer;
}
#presBtn, #notesBtn, #fsBtn, #drawBtn, #focusBtn, #remoteBtn { margin-right: 8px; opacity: .88 }
#notesBtn.has-notes { border-color: rgba(56, 189, 248, .55); color: var(--blue) }
#presBtn.on, #notesBtn.on, #fsBtn.on, #drawBtn.on, #focusBtn.on, #remoteBtn.on { background: var(--blue); border-color: var(--blue); color: var(--accentInk, #04121f); font-weight: 600; opacity: 1 }
#presBtn:hover, #notesBtn:hover, #fsBtn:hover, #drawBtn:hover, #focusBtn:hover, #remoteBtn:hover, #menuBtn:hover { border-color: var(--blue) }

/* ===== Reiner Vollbildmodus (ohne Topbar / Taskleiste / Progress) ===== */

.show-fullscreen #topbar,
.show-fullscreen #nav,
.show-fullscreen #progress {
  display: none !important;
}
.show-fullscreen.show-cursor-hidden,
.show-fullscreen.show-cursor-hidden *,
.show-laser #deck {
  cursor: none !important;
}
.show-draw #deck,
.show-draw #presAnnotLayer,
.show-draw .pm-slide-stage {
  cursor: crosshair !important;
}
.show-fullscreen .slide {
  padding: 36px 52px;
}
.show-fullscreen #presAnnotBar {
  bottom: 22px;
}
.show-fullscreen .detail-hint,
#presMode .detail-hint {
  display: none !important;
}
.show-fullscreen #presNotes {
  bottom: 24px;
  left: 48px;
  right: 48px;
}

/* ===== Referentenansicht (Presenter Mode Overlay) ===== */

#presMode {
  position: fixed; inset: 0; z-index: 60;
  background: var(--bg); color: var(--txt);
  display: none; flex-direction: column;
}
#presMode.open { display: flex }
.pm-topbar {
  height: 50px; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between;
  gap: 12px; padding: 0 20px; background: var(--panel); border-bottom: 1px solid var(--line);
}
.pm-title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 10px }
.pm-title b { color: var(--blue) }
.pm-pos { font-size: 13px; color: var(--mut); font-weight: 500; font-variant-numeric: tabular-nums }
.pm-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
.pm-btn {
  background: var(--panel2); color: var(--txt); border: 1px solid var(--line);
  border-radius: 7px; padding: 6px 11px; font: inherit; font-size: 12.5px; cursor: pointer;
}
.pm-btn:hover { border-color: var(--blue) }
.pm-btn.on { background: var(--blue); border-color: var(--blue); color: var(--accentInk, #04121f); font-weight: 600 }
.pm-btn.primary { background: var(--blue); border-color: var(--blue); color: var(--accentInk, #04121f); font-weight: 600 }
.pm-grid {
  flex: 1; min-height: 0; display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(300px, 0.95fr);
  gap: 16px; padding: 16px 20px; overflow: hidden;
}
.pm-main {
  display: flex; flex-direction: column; gap: 8px; min-width: 0; min-height: 0;
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 12px;
}
.pm-label {
  font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--mut);
}
.pm-slide-stage {
  flex: 1; min-height: 0; position: relative; overflow: hidden;
  background: var(--bg); border: 1px solid var(--line); border-radius: 8px;
  display: flex; align-items: center; justify-content: center;
}
.pm-scale-wrap {
  position: relative; width: 1280px; height: 720px; flex-shrink: 0;
  transform-origin: center center; overflow: hidden; background: var(--bg);
}
.pm-scale-wrap .slide {
  position: relative !important; inset: auto !important;
  width: 1280px !important; height: 720px !important;
  opacity: 1 !important; visibility: visible !important;
  transform: none !important; padding: 40px 48px !important;
}
.pm-scale-wrap .slide *, .pm-scale-wrap .slide *::before, .pm-scale-wrap .slide *::after {
  transition-duration: 0.01ms !important; animation-duration: 0.01ms !important;
}
.pm-side {
  display: flex; flex-direction: column; gap: 12px; min-width: 0; min-height: 0;
}
.pm-clock-card {
  display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 10px 14px;
}
.pm-timer {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 22px; font-weight: 800; color: var(--blue); font-variant-numeric: tabular-nums;
}
.pm-clock {
  margin-left: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px; color: var(--mut); font-variant-numeric: tabular-nums;
}
.pm-next-card {
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
  padding: 10px 14px; display: flex; flex-direction: column; gap: 8px;
}
.pm-next-stage {
  position: relative; width: 100%; aspect-ratio: 16 / 9; max-height: 190px;
  overflow: hidden; background: var(--bg); border: 1px solid var(--line); border-radius: 8px;
  display: flex; align-items: center; justify-content: center;
}
.pm-notes-card {
  flex: 1; min-height: 150px; background: var(--panel); border: 1px solid var(--line);
  border-radius: 12px; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px;
  overflow: hidden;
}
.pm-notes-head { display: flex; align-items: center; justify-content: space-between; gap: 8px }
.pm-notes-body {
  flex: 1; overflow-y: auto; background: var(--bg); border: 1px solid var(--line);
  border-radius: 8px; padding: 12px 14px; color: var(--txt); line-height: 1.55; word-break: break-word;
}
.pm-notes-body.empty { color: var(--mut); font-style: italic }

#presNotes {
  position: absolute; left: 60px; right: 60px; bottom: 64px;
  max-height: 36vh; min-height: 110px;
  background: color-mix(in srgb, var(--panel) 96%, transparent);
  color: var(--txt);
  border: 1px solid var(--line); border-top: 2px solid var(--blue);
  border-radius: 12px;
  box-shadow: 0 18px 42px rgba(0, 0, 0, .32);
  backdrop-filter: blur(10px);
  display: none; flex-direction: column;
  z-index: 28; overflow: hidden;
}
#presNotes.open { display: flex }
.pres-notes-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 8px 14px; background: var(--panel2);
  border-bottom: 1px solid var(--line); font-size: 12px; color: var(--mut);
}
.pres-notes-head b { color: var(--blue); font-weight: 600 }
.pres-notes-ctrls { display: flex; align-items: center; gap: 6px }
.pres-notes-ctrls button {
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--line); border-radius: 6px;
  padding: 3px 8px; font: inherit; font-size: 11px; cursor: pointer;
}
.pres-notes-ctrls button:hover { border-color: var(--blue) }
.pres-notes-body {
  padding: 12px 16px; overflow-y: auto;
  font-size: 15px; line-height: 1.55; color: var(--txt);
}
.pres-notes-body.empty { color: var(--mut); font-style: italic }

/* ===== Markdown Speaker Notes Formatierung ===== */
.md-notes-rendered h1, .md-notes-rendered h2, .md-notes-rendered h3, .md-notes-rendered h4 {
  margin: 0.45em 0 0.25em; line-height: 1.25; color: var(--txt); font-weight: 700;
}
.md-notes-rendered h1:first-child, .md-notes-rendered h2:first-child,
.md-notes-rendered h3:first-child, .md-notes-rendered h4:first-child,
.md-notes-rendered p:first-child, .md-notes-rendered ul:first-child,
.md-notes-rendered ol:first-child, .md-notes-rendered blockquote:first-child { margin-top: 0 }
.md-notes-rendered .md-h1 { font-size: 1.25em; color: var(--blue, #38bdf8) }
.md-notes-rendered .md-h2 { font-size: 1.12em; color: var(--txt) }
.md-notes-rendered .md-h3 { font-size: 1.02em; color: var(--txt) }
.md-notes-rendered .md-h4 { font-size: 0.95em; color: var(--mut); text-transform: uppercase; letter-spacing: .04em }
.md-notes-rendered .md-p { margin: 0 0 0.55em }
.md-notes-rendered .md-p:last-child { margin-bottom: 0 }
.md-notes-rendered .md-list { margin: 0.25em 0 0.6em; padding-left: 1.35em }
.md-notes-rendered .md-list li { margin: 0.2em 0 }
.md-notes-rendered .md-list li.md-task { list-style: none; margin-left: -1.1em; display: flex; align-items: baseline; gap: 6px }
.md-notes-rendered .md-list li.md-task.done { color: var(--mut); text-decoration: line-through }
.md-notes-rendered .md-checkbox { color: var(--blue, #38bdf8); font-weight: 700 }
.md-notes-rendered .md-quote {
  margin: 0.4em 0 0.6em; padding: 6px 12px;
  border-left: 3px solid var(--blue, #38bdf8);
  background: color-mix(in srgb, var(--blue) 10%, transparent); border-radius: 0 6px 6px 0;
  color: var(--txt);
}
.md-notes-rendered .md-inline-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.88em; padding: 1px 5px; border-radius: 4px;
  background: var(--panel2); border: 1px solid var(--line); color: var(--blue);
}
.md-notes-rendered .md-code-block {
  margin: 0.4em 0 0.6em; padding: 8px 10px; border-radius: 6px;
  background: var(--panel2); border: 1px solid var(--line, #22304d);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.86em; overflow-x: auto; color: var(--txt);
}
.md-notes-rendered .md-mark {
  background: color-mix(in srgb, var(--amber) 30%, transparent); color: var(--txt);
  padding: 0 4px; border-radius: 3px;
}
.md-notes-rendered .md-cue {
  display: inline-block; padding: 1px 6px; border-radius: 999px;
  font-size: 0.82em; font-weight: 700;
  background: color-mix(in srgb, var(--blue, #a855f7) 18%, transparent); border: 1px solid color-mix(in srgb, var(--blue, #a855f7) 45%, transparent); color: var(--blue, #a855f7);
}
.md-notes-rendered .md-link { color: var(--blue, #38bdf8); text-decoration: underline }
.md-notes-rendered .md-hr { border: none; border-top: 1px solid var(--line, #22304d); margin: 0.6em 0 }

#nav {
  position: absolute; left: 0; right: 0; bottom: 0; height: 58px;
  display: flex; align-items: center; gap: 10px;
  padding: 0 24px; z-index: 20;
  background: linear-gradient(transparent, color-mix(in srgb, var(--bg) 85%, transparent));
}
#nav button {
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--line); border-radius: 8px;
  padding: 7px 13px; font: inherit; font-size: 14px; cursor: pointer;
  flex: none;
}
#nav button:hover { border-color: var(--blue) }

#topics {
  display: flex; gap: 8px;
  flex-wrap: nowrap; overflow-x: auto;
  flex: 1 1 auto; min-width: 0;
  scrollbar-width: none;
}
#topics::-webkit-scrollbar { display: none }
#topics button { white-space: nowrap; font-size: 13px; color: var(--mut) }
#topics button.on { background: var(--blue); border-color: var(--blue); color: var(--accentInk, #04121f); font-weight: 600 }

#rowdots { display: flex; gap: 6px; flex: none }
#rowdots button { width: 14px; height: 14px; padding: 0; border-radius: 50% }
#rowdots button.on { background: var(--blue); border-color: var(--blue) }

#cnt { color: var(--mut); font-size: 13px; white-space: nowrap; font-variant-numeric: tabular-nums }

#menu {
  position: absolute; inset: 0;
  background: color-mix(in srgb, var(--bg) 78%, transparent);
  backdrop-filter: blur(8px);
  display: none; align-items: center; justify-content: center;
  z-index: 40; padding: 24px;
}
#menu.open { display: flex }
.pres-ov-panel {
  width: min(1160px, 94vw); max-height: 86vh;
  background: var(--panel); border: 1px solid var(--line);
  border-radius: 16px; display: flex; flex-direction: column;
  overflow: hidden; box-shadow: 0 24px 64px rgba(0, 0, 0, .35);
}
.pres-ov-head {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 12px 18px; border-bottom: 1px solid var(--line);
  background: var(--panel2); flex-shrink: 0;
}
.pres-ov-title { font-weight: 700; font-size: 14.5px; color: var(--txt); margin-right: auto }
.pres-ov-search {
  background: var(--bg); color: var(--txt); border: 1px solid var(--line);
  border-radius: 8px; padding: 6px 11px; font: inherit; font-size: 13px;
  width: min(250px, 44vw); outline: none;
}
.pres-ov-search:focus { border-color: var(--blue) }
.pres-ov-toggle {
  display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden;
  background: var(--bg);
}
.pres-ov-mode-btn {
  background: transparent; color: var(--mut); border: none;
  padding: 5px 10px; font: inherit; font-size: 12px; cursor: pointer;
}
.pres-ov-mode-btn.on { background: var(--blue); color: var(--accentInk, #04121f); font-weight: 600 }
.pres-ov-close {
  background: var(--panel2); color: var(--txt); border: 1px solid var(--line);
  border-radius: 7px; padding: 5px 10px; font: inherit; font-size: 13px; cursor: pointer;
}
.pres-ov-close:hover { border-color: var(--blue) }
.pres-ov-body { flex: 1; overflow-y: auto; padding: 16px 18px }
.pres-ov-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px;
}
.pres-ov-card {
  background: var(--bg); border: 1px solid var(--line); border-radius: 10px;
  padding: 8px; display: flex; flex-direction: column; gap: 6px;
  cursor: pointer; text-align: left; color: var(--txt); font: inherit;
  transition: border-color .15s, transform .12s;
}
.pres-ov-card:hover { border-color: var(--blue); transform: translateY(-2px) }
.pres-ov-card.on { border-color: var(--blue); box-shadow: 0 0 0 2px rgba(56, 189, 248, .35) }
.pres-ov-thumb {
  position: relative; width: 100%; aspect-ratio: 16 / 9; min-height: 108px;
  overflow: hidden; background: var(--panel2); border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, .06);
  display: flex; align-items: center; justify-content: center;
  pointer-events: none;
}
.pres-ov-meta { display: flex; align-items: baseline; justify-content: space-between; gap: 6px }
.pres-ov-num { color: var(--blue); font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums }
.pres-ov-topic {
  color: var(--mut); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pres-ov-name {
  font-size: 12.5px; font-weight: 600; color: var(--txt);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.pres-ov-empty { text-align: center; padding: 28px 16px; color: var(--mut); font-size: 13.5px }
#menu[data-view="grid"] #menuList { display: none }
#menu[data-view="list"] .pres-ov-grid { display: none }
#menuList {
  margin: 0; padding: 0; list-style: none;
}
#menuList li {
  list-style: none; padding: 7px 10px; border-radius: 8px; cursor: pointer;
}
#menuList li:hover { background: var(--panel2) }
#menuList li.topic { font-weight: 600; margin-top: 10px; color: var(--txt) }
#menuList li.topic b { color: var(--blue); margin-right: 10px; font-weight: 600 }
#menuList li.detail { padding-left: 38px; color: var(--mut); font-size: 14px }
#menuList li.on { background: var(--panel2); outline: 1px solid var(--line) }

/* ===== Presentation Pro Tools (Laser, Stift, Blackout) ===== */

#presAnnotLayer {
  position: fixed; inset: 0; width: 100%; height: 100%;
  z-index: 15; pointer-events: none; display: block;
}
.pres-pm-annot {
  position: absolute; inset: 0; width: 100%; height: 100%;
  z-index: 8; pointer-events: none;
}
.show-draw #presAnnotLayer,
.show-draw .pres-pm-annot {
  pointer-events: auto; touch-action: none; cursor: crosshair;
}
#presLaserDot, .pres-pm-laser {
  position: fixed; width: 18px; height: 18px; border-radius: 50%;
  background: radial-gradient(circle, #ffffff 0%, #ef4444 45%, rgba(239, 68, 68, 0) 76%);
  box-shadow: 0 0 18px 5px rgba(239, 68, 68, .82);
  transform: translate(-50%, -50%);
  pointer-events: none; z-index: 52; display: none;
}
.pres-pm-laser { position: absolute; z-index: 10 }
#presLaserDot.active, .pres-pm-laser.active { display: block }
#presAnnotBar {
  position: fixed; left: 50%; bottom: 68px; transform: translateX(-50%);
  z-index: 68; display: none; align-items: center; gap: 8px;
  padding: 6px 12px; border-radius: 999px;
  background: color-mix(in srgb, var(--panel) 94%, transparent); border: 1px solid var(--line);
  box-shadow: 0 10px 28px rgba(0, 0, 0, .32); backdrop-filter: blur(8px);
}
#presAnnotBar.open { display: flex }
.pres-pen-swatch {
  width: 20px; height: 20px; border-radius: 50%;
  border: 2px solid transparent; cursor: pointer; padding: 0;
}
.pres-pen-swatch.on { border-color: #fff; box-shadow: 0 0 0 2px rgba(56, 189, 248, .55) }
.pres-annot-btn {
  background: var(--panel); color: var(--txt); border: 1px solid var(--line);
  border-radius: 999px; padding: 4px 10px; font: inherit; font-size: 12px; cursor: pointer;
}
.pres-annot-btn:hover { border-color: var(--blue) }
#presBlackout {
  position: fixed; inset: 0; background: #000; z-index: 80;
  display: none; align-items: flex-end; justify-content: center;
  padding-bottom: 24px; cursor: pointer;
}
#presBlackout.active { display: flex }
#presBlackout span {
  color: rgba(255, 255, 255, .28); font-size: 12px; user-select: none;
}

/* ===== Storytelling Klick-Schritte (Fragments, Auto-Fit v5 kompatibel) ===== */

.slide[data-steps-active="1"]:not(.step-snap) [data-step] {
  transition: opacity .28s ease, transform .3s cubic-bezier(.2,.8,.25,1);
}
.slide.step-snap [data-step] {
  transition: none !important;
}
.slide[data-steps-active="1"] [data-step]:not(.step-visible) {
  opacity: 0;
  transform: scale(0.98);
  pointer-events: none;
}
.slide[data-steps-active="1"] [data-step][data-step-anim="fade"]:not(.step-visible) {
  opacity: 0;
  transform: none;
}
.slide[data-steps-active="1"] [data-step][data-step-anim="slide-up"]:not(.step-visible) {
  opacity: 0;
  transform: translateY(18px);
}
.slide[data-steps-active="1"] [data-step][data-step-anim="pop"]:not(.step-visible) {
  opacity: 0;
  transform: scale(0.92);
}
.slide[data-steps-active="1"] [data-step][data-step-anim="zoom"]:not(.step-visible) {
  opacity: 0;
  transform: scale(0.84);
}
.slide[data-steps-active="1"] [data-step][data-step-dim-past="1"].step-past {
  opacity: 0.42;
}
.pres-ov-thumb .slide [data-step],
.pm-next-stage .slide [data-step] {
  opacity: 1 !important;
  transform: none !important;
}

/* ===== Master-Layout & Branding (.show-master-layer) ===== */

.show-master-layer {
  position: absolute; inset: 0; pointer-events: none; z-index: 4;
}
.show-master-logo {
  position: absolute; max-width: 140px; max-height: 44px;
  display: flex; align-items: center;
}
.show-master-logo img {
  max-width: 100%; max-height: 44px; object-fit: contain; display: block;
}
.show-master-footer {
  position: absolute; left: 52px; bottom: 18px;
  font-size: 12px; color: var(--mut); opacity: 0.84;
  max-width: 60%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.show-master-num {
  position: absolute; font-size: 12px; font-weight: 600;
  color: var(--mut); opacity: 0.88; font-variant-numeric: tabular-nums;
}
.show-master-num.master-pos-bottom-right { bottom: 12px; right: 24px }
.show-master-num.master-pos-bottom-left { bottom: 12px; left: 24px }
.show-master-num.master-pos-top-right { top: 14px; right: 24px }
.show-master-num.master-pos-top-left { top: 14px; left: 24px }
.master-pos-top-left { top: 18px; left: 52px }
.master-pos-top-right { top: 18px; right: 52px }
.master-pos-bottom-left { bottom: 18px; left: 52px }
.master-pos-bottom-right { bottom: 18px; right: 52px }
#show:not(.show-fullscreen) #deck .slide .show-master-footer,
#show:not(.show-fullscreen) #deck .slide .master-pos-bottom-left,
#show:not(.show-fullscreen) #deck .slide .master-pos-bottom-right {
  bottom: 62px;
}
#show:not(.show-fullscreen) #deck .slide .master-pos-top-left,
#show:not(.show-fullscreen) #deck .slide .master-pos-top-right {
  top: 52px;
}

/* ===== Ein-/Ausblende-Animationen ===== */

@keyframes slideInL { from { opacity: 0; transform: translateX(-60px) } to { opacity: 1; transform: none } }
@keyframes slideInR { from { opacity: 0; transform: translateX(60px) } to { opacity: 1; transform: none } }
@keyframes slideInD { from { opacity: 0; transform: translateY(48px) } to { opacity: 1; transform: none } }
@keyframes slideInU { from { opacity: 0; transform: translateY(-48px) } to { opacity: 1; transform: none } }
@keyframes slideOutL { from { opacity: 1; transform: none } to { opacity: 0; transform: translateX(-60px) } }
@keyframes slideOutR { from { opacity: 1; transform: none } to { opacity: 0; transform: translateX(60px) } }
@keyframes slideOutU { from { opacity: 1; transform: none } to { opacity: 0; transform: translateY(-48px) } }
@keyframes slideOutD { from { opacity: 1; transform: none } to { opacity: 0; transform: translateY(48px) } }
@keyframes slideFadeIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes slideFadeOut { from { opacity: 1 } to { opacity: 0 } }
@keyframes slideZoomIn { from { opacity: 0; transform: scale(.94) } to { opacity: 1; transform: none } }
@keyframes slideZoomOut { from { opacity: 1; transform: none } to { opacity: 0; transform: scale(1.04) } }
@keyframes fadeUp { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
@keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes pop { from { opacity: 0; transform: translateY(12px) scale(.96) } to { opacity: 1; transform: none } }
@keyframes rowIn { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@keyframes hintBounce { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-4px) } }

.slide.anim.fromL { animation: slideInL .5s cubic-bezier(.2,.8,.25,1) both }
.slide.anim.fromR { animation: slideInR .5s cubic-bezier(.2,.8,.25,1) both }
.slide.anim.fromD { animation: slideInD .5s cubic-bezier(.2,.8,.25,1) both }
.slide.anim.fromU { animation: slideInU .5s cubic-bezier(.2,.8,.25,1) both }
.slide.anim.exitL { animation: slideOutL .45s ease both }
.slide.anim.exitR { animation: slideOutR .45s ease both }
.slide.anim.exitU { animation: slideOutU .45s ease both }
.slide.anim.exitD { animation: slideOutD .45s ease both }

.slide[data-transition="fade"].anim.fromL,
.slide[data-transition="fade"].anim.fromR,
.slide[data-transition="fade"].anim.fromD,
.slide[data-transition="fade"].anim.fromU { animation: slideFadeIn .38s ease both }
.slide[data-transition="fade"].anim.exitL,
.slide[data-transition="fade"].anim.exitR,
.slide[data-transition="fade"].anim.exitU,
.slide[data-transition="fade"].anim.exitD { animation: slideFadeOut .32s ease both }

.slide[data-transition="zoom"].anim.fromL,
.slide[data-transition="zoom"].anim.fromR,
.slide[data-transition="zoom"].anim.fromD,
.slide[data-transition="zoom"].anim.fromU { animation: slideZoomIn .42s cubic-bezier(.2,.8,.25,1) both }
.slide[data-transition="zoom"].anim.exitL,
.slide[data-transition="zoom"].anim.exitR,
.slide[data-transition="zoom"].anim.exitU,
.slide[data-transition="zoom"].anim.exitD { animation: slideZoomOut .34s ease both }

.slide[data-transition="none"].anim { animation: none !important }

@media (prefers-reduced-motion: reduce) {
  .slide.anim, .slide[data-steps-active="1"] [data-step] {
    animation-duration: 0.001ms !important;
    transition-duration: 0.001ms !important;
  }
}

/* ===== Innere Animationen (nur unter .slide.active) ===== */

.card { opacity: 0 }
.slide.active .card { animation: pop .5s cubic-bezier(.2,.8,.25,1) both; animation-delay: calc(var(--i,0) * 70ms) }

.tbl tbody tr { opacity: 0 }
.slide.active .tbl tbody tr { animation: rowIn .45s ease both; animation-delay: calc(var(--i,0) * 60ms) }

.slide .foot, .slide .notes { opacity: 0 }
.slide.active .foot, .slide.active .notes { animation: fadeUp .6s ease .3s forwards }

.slide:not(.active) .vlab { opacity: 0 }
.slide.active .vlab { animation: fadeIn .32s ease .12s both }

.hbar { width: 0; transition: width .8s cubic-bezier(.2,.8,.25,1) }
.slide.active .hbar { width: var(--w, 0%) }

.bar { transform: scaleY(0); transform-box: fill-box; transform-origin: 50% 100%; transition: transform .7s cubic-bezier(.2,.8,.25,1); transition-delay: calc(var(--i,0) * 60ms) }
.slide.active .bar { transform: scaleY(1) }

.slide path.donut-seg { opacity: 0; transition: opacity .45s ease; transition-delay: calc(var(--i,0) * 70ms) }
.slide.active path.donut-seg { opacity: 1 }

.pbar { transform: scaleX(0); transform-origin: 0 50%; transition: transform .8s cubic-bezier(.2,.8,.25,1) }
.slide.active .pbar { transform: scaleX(1) }

.xbar { transform: scaleX(0); transform-origin: 0 50%; transition: transform .8s cubic-bezier(.2,.8,.25,1); transition-delay: calc(var(--i,0) * 60ms) }
.slide.active .xbar { transform: scaleX(var(--x, 1)) }

.garc { stroke-dasharray: var(--len); stroke-dashoffset: var(--len); transition: stroke-dashoffset 1.1s cubic-bezier(.2,.8,.25,1) .25s }
.slide.active .garc { stroke-dashoffset: var(--off, 0) }

rect.cbar { transform-box: fill-box; transform-origin: 50% 100%; transform: scaleY(0); transition: transform .7s cubic-bezier(.2,.8,.25,1); transition-delay: calc(var(--i,0) * 60ms) }
.slide.active rect.cbar { transform: scaleY(1) }

rect.hrect { transform-box: fill-box; transform-origin: 0 50%; transform: scaleX(0); transition: transform .8s cubic-bezier(.2,.8,.25,1); transition-delay: calc(var(--i,0) * 60ms) }
.slide.active rect.hrect { transform: scaleX(1) }

.stackcol div { transform: scaleY(0); transform-origin: 50% 100%; transition: transform .6s cubic-bezier(.2,.8,.25,1); transition-delay: calc(var(--si,0) * 70ms) }
.slide.active .stackcol div { transform: scaleY(1) }

.ticker .t { opacity: 0 }
.slide.active .ticker .t { animation: fadeUp .5s ease both; animation-delay: calc(var(--t,0) * 90ms) }

.hints span { opacity: 0; display: inline-flex; align-items: center; gap: 8px }
.slide.active .hints span { animation: fadeUp .5s ease both; animation-delay: calc(var(--si,0) * 80ms) }

[data-chart-animate="none"] .vlab,
[data-chart-animate="none"] .bar,
[data-chart-animate="none"] rect.cbar,
[data-chart-animate="none"] rect.hrect,
[data-chart-animate="none"] path.donut-seg,
[data-chart-animate="none"] .garc,
[data-chart-animate="none"] .hbar,
[data-chart-animate="none"] .pbar,
[data-chart-animate="none"] .xbar,
[data-chart-animate="none"] .stackcol div {
  animation: none !important;
  transition: none !important;
  opacity: 1 !important;
  transform: none !important;
}
[data-chart-animate="none"] .garc { stroke-dashoffset: var(--off, 0) !important; }
[data-chart-animate="none"] .hbar { width: var(--w, 0%) !important; }
[data-chart-animate="none"] .xbar { transform: scaleX(var(--x, 1)) !important; }

/* ===== Komponenten ===== */

.panel {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 16px 18px;
  display: flex; flex-direction: column;
  min-height: 0; min-width: 0;
}
.p-title { font-size: 16px; font-weight: 650; margin: 0 0 10px; flex: none }
.panel > :not(.p-title) { flex: 1 1 auto; min-height: 0 }

.cards {
  display: grid;
  grid-template-columns: repeat(var(--cards-cols, 4), minmax(0, 1fr));
  gap: 12px;
  flex: none;
}
.card {
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
  padding: 14px 16px;
  display: flex; flex-direction: column; justify-content: space-between; gap: 6px;
  min-height: 0;
}
.card .cl { color: var(--mut); font-size: 12.5px; font-weight: 600; text-transform: uppercase; letter-spacing: .06em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.card .cv { font-size: 27px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.02em; line-height: 1.18; margin: 2px 0 }
.card .cx { min-height: 18px; font-size: 12.5px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 8px;
  padding-top: 8px; margin-top: 4px; border-top: 1px solid color-mix(in srgb, var(--line) 68%, transparent) }
.card .cx:empty { display: none; min-height: 0; padding-top: 0; margin-top: 0; border-top: none }
.card .kpi-sub { font-size: 12px; font-weight: 600; color: var(--mut); letter-spacing: .01em }
.card .kpi-spark { display: block; width: 100%; height: 26px; margin: 2px 0 0 }
.cards[data-cols="5"] { gap: 9px }
.cards[data-cols="5"] .card { padding: 10px 11px; gap: 2px; border-radius: 10px }
.cards[data-cols="5"] .card .cl { font-size: 11px; letter-spacing: .04em }
.cards[data-cols="5"] .card .cv { font-size: 20.5px; line-height: 1.18 }
.cards[data-cols="5"] .card .cx { min-height: 16px; font-size: 11.5px }
.cards[data-cols="5"] .chip { font-size: 11px; padding: 1px 7px }

.chip {
  display: inline-flex; align-items: center; gap: 4px;
  border-radius: 999px; padding: 2px 9px;
  font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums;
  border: 1px solid var(--line);
}
.chip.up { color: var(--green); border-color: rgba(52, 211, 153, .4); background: rgba(52, 211, 153, .08) }
.chip.down { color: var(--red); border-color: rgba(248, 113, 113, .4); background: rgba(248, 113, 113, .08) }
.chip.mut { color: var(--mut) }

table.tbl { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums }
table.tbl th {
  text-align: left; font-size: 12.5px; text-transform: uppercase; letter-spacing: .05em;
  color: var(--mut); padding: 7px 10px; border-bottom: 1px solid var(--line);
}
table.tbl td { padding: 8px 10px; border-bottom: 1px solid var(--line) }
table.tbl tbody tr:last-child td { border-bottom: none }
table.tbl td.num, table.tbl th.num { text-align: right }
table.tbl.tbl-compact th { padding: 5px 8px; font-size: 11.5px }
table.tbl.tbl-compact td { padding: 5px 8px; font-size: 13px }
table.tbl tbody tr.is-hl-row td {
  background: color-mix(in srgb, var(--blue) 14%, var(--panel));
  border-top: 1px solid color-mix(in srgb, var(--blue) 45%, var(--line));
  border-bottom: 1px solid color-mix(in srgb, var(--blue) 45%, var(--line));
  font-weight: 700;
  color: var(--txt);
}
table.tbl tbody tr.is-hl-row td:first-child {
  border-left: 3px solid var(--blue);
}
table.tbl th.is-hl-col {
  color: var(--blue);
  background: color-mix(in srgb, var(--blue) 10%, transparent);
}
table.tbl td.is-hl-col {
  background: color-mix(in srgb, var(--blue) 8%, transparent);
  font-weight: 600;
}
.tbl-badge {
  display: inline-flex; align-items: center; gap: 3px;
  padding: 2px 8px; border-radius: 999px;
  font-size: 11.5px; font-weight: 700; white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.tbl-badge-pos, .tbl-badge-ok {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 15%, transparent);
  border: 1px solid color-mix(in srgb, var(--green) 38%, transparent);
}
.tbl-badge-neg, .tbl-badge-no {
  color: var(--red);
  background: color-mix(in srgb, var(--red) 15%, transparent);
  border: 1px solid color-mix(in srgb, var(--red) 38%, transparent);
}

.foot {
  margin-top: auto; flex: none;
  padding-top: 10px; padding-right: 340px;   /* Ausweichraum fuer Overlay-Chips (Design-Entscheidung) */
  color: var(--mut); font-size: 13px;
  border-top: 1px solid var(--line);
}
.notes { margin-top: auto; color: var(--mut); font-size: 14px }

.legend { display: flex; flex-wrap: wrap; gap: 14px; flex: none; font-size: 13px; color: var(--mut) }
.legend .sw {
  display: inline-flex; align-items: center; gap: 7px;
}
.legend i {
  width: 11px; height: 11px; border-radius: 3px; display: inline-block; flex: none;
}

.srow {
  display: flex; align-items: center; gap: 12px;
}
.srow .sname { width: 170px; flex: none; color: var(--txt); font-size: 14px;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis }
.hbar-track { flex: 1 1 auto; display: flex; min-width: 0; height: 14px; border-radius: 7px; overflow: hidden }
.hbar { height: 100%; flex: none }
.srow .sval { flex: none; min-width: 76px; text-align: right; color: var(--mut); font-size: 13px; font-variant-numeric: tabular-nums }

.stair { display: flex; flex-direction: column; gap: 10px }

.stackcol {
  display: flex; flex-direction: column;
  width: 100%; border-radius: 10px; overflow: hidden;
  flex: none;
}
.stackcol div { min-height: 2px }

.hints { display: flex; flex-wrap: wrap; gap: 12px; flex: none; font-size: 13px; color: var(--mut) }
.hints i { width: 11px; height: 11px; border-radius: 3px; display: inline-block }

.big { font-size: 34px ; font-weight: 700 }

/* ===== Grid-Layouts ===== */

.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
  flex: 1 1 auto; min-height: 0;
}

/* ===== Modul-Container (Spec/Editor) ===== */

.mod-col {
  flex: 1 1 auto;
  display: flex; flex-direction: column;
  gap: 12px; min-height: 0; overflow: hidden;
}
ul.ed-list, ol.ed-list { margin: 0; padding-left: 22px }
ul.ed-list li, ol.ed-list li { margin: 4px 0 }

/* ===== Neue Module: Code, Timeline, QR-Code ===== */

.mod-code {
  display: flex; flex-direction: column;
  background: rgba(7, 13, 26, .92); border: 1px solid var(--line);
  border-radius: 12px; overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.mod-code-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 7px 14px; background: var(--panel); border-bottom: 1px solid var(--line);
  font-size: 12px; font-weight: 600;
}
.mod-code-title { color: var(--txt) }
.mod-code-lang {
  font-size: 10.5px; color: var(--blue); padding: 1px 7px;
  border-radius: 999px; background: rgba(56, 189, 248, .14);
}
.mod-code-pre {
  margin: 0; padding: 10px 0; overflow: auto; font-size: 13px; line-height: 1.5; color: #e2e8f0;
}
.mod-code-line { display: flex; padding: 0 14px }
.mod-code-line.hl { background: rgba(56, 189, 248, .16); border-left: 3px solid var(--blue); padding-left: 11px }
.mod-code-ln {
  user-select: none; min-width: 28px; padding-right: 12px;
  color: var(--mut); opacity: .65; text-align: right; font-variant-numeric: tabular-nums;
}
.mod-code-src { white-space: pre }
.tok-kw { color: #c084fc; font-weight: 600 }
.tok-str { color: #34d399 }
.tok-num { color: #fbbf24 }
.tok-cmt { color: #64748b; font-style: italic }

.mod-timeline { display: flex; flex-direction: column; gap: 12px }
.mod-timeline-title { font-weight: 700; font-size: 16px; color: var(--txt) }
.mod-timeline.dir-horizontal .mod-timeline-track {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 14px; position: relative;
}
.mod-timeline.dir-vertical .mod-timeline-track {
  display: flex; flex-direction: column; gap: 12px;
}
.mod-tl-step {
  background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
  padding: 12px; display: flex; align-items: flex-start; gap: 10px;
}
.mod-tl-step.status-active { border-color: var(--blue); box-shadow: 0 0 0 1px rgba(56, 189, 248, .35) }
.mod-tl-step.status-done { border-color: rgba(52, 211, 153, .55) }
.mod-tl-dot {
  width: 26px; height: 26px; border-radius: 50%; flex: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700; background: var(--panel2); color: var(--mut); border: 1px solid var(--line);
}
.status-done .mod-tl-dot { background: rgba(52, 211, 153, .16); color: var(--green); border-color: var(--green) }
.status-active .mod-tl-dot { background: rgba(56, 189, 248, .2); color: var(--blue); border-color: var(--blue) }
.mod-tl-body { display: flex; flex-direction: column; gap: 3px; min-width: 0 }
.mod-tl-date { font-size: 11px; color: var(--blue); font-weight: 700; text-transform: uppercase; letter-spacing: .04em }
.mod-tl-head { font-size: 14px; font-weight: 700; color: var(--txt) }
.mod-tl-desc { font-size: 12.5px; color: var(--mut); line-height: 1.4 }

.mod-qr {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 8px; padding: 12px; background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
  height: 100%; box-sizing: border-box;
}
.mod-qr-box {
  width: min(190px, 100%); aspect-ratio: 1 / 1; background: #fff; padding: 8px;
  border-radius: 8px; display: flex; align-items: center; justify-content: center;
}
.mod-qr-svg { width: 100%; height: 100%; display: block }
.mod-qr-label {
  font-size: 12px; color: var(--mut); text-align: center; word-break: break-all; max-width: 100%;
}

/* ===== Pitch- & Praesentations-Module ===== */

/* Quote / Testimonial */
.mod-quote {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 10px;
  padding: 18px 22px;
  border-radius: 12px;
  color: var(--txt);
  box-sizing: border-box;
  height: 100%;
}
.mod-quote-accent {
  border-left: 4px solid var(--blue);
  background: color-mix(in srgb, var(--panel) 84%, transparent);
  padding-left: 22px;
}
.mod-quote-centered {
  text-align: center;
  align-items: center;
  padding: 20px 28px;
}
.mod-quote-card {
  background: var(--panel);
  border: 1px solid var(--line);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14);
}
.mod-quote-mark {
  font-size: 40px;
  line-height: 0.72;
  font-weight: 800;
  color: var(--blue);
  opacity: 0.85;
  font-family: Georgia, serif;
}
.mod-quote-text {
  font-size: clamp(16px, 1.5vw, 22px);
  line-height: 1.42;
  font-weight: 500;
  color: var(--txt);
}
.mod-quote-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
}
.mod-quote-centered .mod-quote-meta {
  justify-content: center;
}
.mod-quote-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 700;
  background: color-mix(in srgb, var(--blue) 18%, var(--panel2));
  color: var(--blue);
  border: 1px solid color-mix(in srgb, var(--blue) 42%, var(--line));
  flex: 0 0 auto;
}
.mod-quote-who {
  display: flex;
  flex-direction: column;
  gap: 1px;
  text-align: left;
}
.mod-quote-centered .mod-quote-who {
  text-align: center;
}
.mod-quote-author {
  font-size: 13px;
  font-weight: 700;
  color: var(--txt);
}
.mod-quote-role {
  font-size: 11.5px;
  color: var(--mut);
}

/* Callout / Highlight */
.mod-callout {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 10px;
  border: 1px solid var(--line);
  border-left: 4px solid var(--blue);
  background: color-mix(in srgb, var(--blue) 10%, var(--panel));
  box-sizing: border-box;
  height: 100%;
}
.mod-callout-success {
  border-left-color: var(--green);
  border-color: color-mix(in srgb, var(--green) 35%, var(--line));
  background: color-mix(in srgb, var(--green) 10%, var(--panel));
}
.mod-callout-warning {
  border-left-color: var(--amber);
  border-color: color-mix(in srgb, var(--amber) 38%, var(--line));
  background: color-mix(in srgb, var(--amber) 11%, var(--panel));
}
.mod-callout-tip {
  border-left-color: var(--blue, #a855f7);
  border-color: color-mix(in srgb, var(--blue, #a855f7) 36%, var(--line));
  background: color-mix(in srgb, var(--blue, #a855f7) 10%, var(--panel));
}
.mod-callout-icon {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 800;
  flex: 0 0 auto;
  color: var(--blue);
  background: color-mix(in srgb, var(--blue) 16%, transparent);
}
.mod-callout-success .mod-callout-icon {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 16%, transparent);
}
.mod-callout-warning .mod-callout-icon {
  color: var(--amber);
  background: color-mix(in srgb, var(--amber) 18%, transparent);
}
.mod-callout-tip .mod-callout-icon {
  color: var(--blue, #a855f7);
  background: color-mix(in srgb, var(--blue, #a855f7) 16%, transparent);
}
.mod-callout-body {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.mod-callout-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--txt);
}
.mod-callout-text {
  font-size: 13px;
  line-height: 1.45;
  color: var(--mut);
}

/* Compare (Vorher/Nachher & Pro/Contra) */
.mod-compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.mod-compare-col {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  min-width: 0;
}
.mod-compare-col.is-highlighted {
  border-color: var(--blue);
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--blue) 35%, transparent), 0 8px 22px rgba(0, 0, 0, 0.16);
}
.mod-compare-tone-positive {
  border-top: 3px solid var(--green);
}
.mod-compare-tone-negative {
  border-top: 3px solid var(--red);
}
.mod-compare-tone-accent {
  border-top: 3px solid var(--blue);
}
.mod-compare-tone-neutral {
  border-top: 3px solid var(--mut);
}
.mod-compare-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: var(--txt);
}
.mod-compare-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 11px;
  font-weight: 800;
  flex: 0 0 auto;
  background: color-mix(in srgb, var(--mut) 16%, transparent);
  color: var(--mut);
}
.mod-compare-tone-positive .mod-compare-badge {
  background: color-mix(in srgb, var(--green) 18%, transparent);
  color: var(--green);
}
.mod-compare-tone-negative .mod-compare-badge {
  background: color-mix(in srgb, var(--red) 18%, transparent);
  color: var(--red);
}
.mod-compare-tone-accent .mod-compare-badge {
  background: color-mix(in srgb, var(--blue) 18%, transparent);
  color: var(--blue);
}
.mod-compare-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mod-compare-list li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 13px;
  line-height: 1.42;
  color: var(--txt);
}
.mod-compare-item-glyph {
  flex: 0 0 auto;
  font-weight: 700;
  color: var(--mut);
  margin-top: 1px;
}
.mod-compare-tone-positive .mod-compare-item-glyph { color: var(--green); }
.mod-compare-tone-negative .mod-compare-item-glyph { color: var(--red); }
.mod-compare-tone-accent .mod-compare-item-glyph { color: var(--blue); }

/* Agenda / Inhaltsverzeichnis */
.mod-agenda {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
}
.mod-agenda-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
}
.mod-agenda-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--txt);
}
.mod-agenda-sub {
  font-size: 11px;
  color: var(--mut);
}
.mod-agenda-list {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.mod-agenda-2col .mod-agenda-list {
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-auto-rows: minmax(0, 1fr);
  gap: 8px 12px;
}
.mod-agenda-item {
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  flex: 1;
  min-height: 0;
  gap: 12px;
  padding: 10px 14px;
  border-radius: 10px;
  background: var(--panel);
  border: 1px solid var(--line);
  transition: border-color 0.2s, background 0.2s;
}
.mod-agenda-compact .mod-agenda-item { padding: 7px 11px; gap: 9px; }
.mod-agenda-large .mod-agenda-item { padding: 16px 20px; gap: 14px; }
.mod-agenda-large .mod-agenda-item-title { font-size: 16.5px; }
.mod-agenda-large .mod-agenda-detail { font-size: 13.5px; }
.mod-agenda-item.is-active {
  border-color: var(--blue);
  background: color-mix(in srgb, var(--blue) 12%, var(--panel));
}
.mod-agenda-item.is-past {
  opacity: 0.7;
}
.mod-agenda-num {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 800;
  background: var(--panel2);
  color: var(--mut);
  border: 1px solid var(--line);
  font-variant-numeric: tabular-nums;
}
.mod-agenda-item.is-active .mod-agenda-num {
  background: var(--blue);
  color: var(--accentInk, #04121f);
  border-color: var(--blue);
}
.mod-agenda-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.mod-agenda-item-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--txt);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-agenda-detail {
  font-size: 11.5px;
  color: var(--mut);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-agenda-meta {
  font-size: 11px;
  font-weight: 600;
  color: var(--mut);
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--panel2);
  border: 1px solid var(--line);
  white-space: nowrap;
}
.mod-agenda-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.mod-agenda-speaker {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 700;
  color: var(--blue);
  background: color-mix(in srgb, var(--blue) 12%, var(--panel2));
  border: 1px solid color-mix(in srgb, var(--blue) 45%, var(--line));
  border-radius: 999px;
  padding: 2px 10px;
  white-space: nowrap;
}
.slide-speaker-badge {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px 3px 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  border: 1px solid var(--line);
  color: var(--txt);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.01em;
  pointer-events: none;
  z-index: 4;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
}
.slide-speaker-badge.master-pos-top-right.has-logo-offset { top: 44px; }
.slide-speaker-badge.master-pos-top-left.has-logo-offset { top: 44px; }
.slide-speaker-badge.master-pos-bottom-left.has-num-offset,
.slide-speaker-badge.master-pos-bottom-right.has-num-offset { bottom: 38px; }
#show:not(.show-fullscreen) #deck .slide .slide-speaker-badge.master-pos-bottom-left.has-num-offset,
#show:not(.show-fullscreen) #deck .slide .slide-speaker-badge.master-pos-bottom-right.has-num-offset { bottom: 82px; }
.slide-speaker-badge.is-avatar-only { padding: 3px; }
.slide-speaker-badge.is-text-only { padding: 4px 10px; }
.slide-speaker-badge.is-footer {
  background: none;
  border: none;
  box-shadow: none;
  border-radius: 0;
  padding: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--mut);
  opacity: 0.88;
}
.slide-speaker-avatar {
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: var(--blue, #38bdf8);
  color: var(--bg, #ffffff);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
}
.pm-speaker-bar {
  display: none;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--blue) 14%, var(--panel));
  border: 1px solid color-mix(in srgb, var(--blue) 45%, var(--line));
  color: var(--txt);
  font-size: 11.5px;
  font-weight: 700;
}
.pm-speaker-bar.pm-handoff-soon {
  background: color-mix(in srgb, var(--amber) 18%, var(--panel));
  border-color: color-mix(in srgb, var(--amber) 72%, var(--line));
  color: var(--amber);
}
.pm-pacing {
  display: none;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}
.pm-pacing.ok { background: color-mix(in srgb, var(--green) 15%, var(--panel)); color: var(--green); border: 1px solid color-mix(in srgb, var(--green) 45%, var(--line)); }
.pm-pacing.warn { background: color-mix(in srgb, var(--amber) 16%, var(--panel)); color: var(--amber); border: 1px solid color-mix(in srgb, var(--amber) 48%, var(--line)); }
.pm-pacing.over { background: color-mix(in srgb, var(--red) 18%, var(--panel)); color: var(--red); border: 1px solid color-mix(in srgb, var(--red) 55%, var(--line)); }
.mod-agenda-item.is-active .mod-agenda-meta {
  color: var(--blue);
  border-color: color-mix(in srgb, var(--blue) 45%, var(--line));
}

/* Pricing / Pakete */
.mod-pricing {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  align-items: stretch;
}
.mod-pricing-cols-1 { grid-template-columns: minmax(0, 1fr); }
.mod-pricing-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.mod-pricing-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.mod-pricing-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
.mod-pricing-tier {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 16px 14px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  min-width: 0;
}
.mod-pricing-tier.is-featured {
  border-color: var(--blue);
  background: color-mix(in srgb, var(--blue) 8%, var(--panel));
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.2);
}
.mod-pricing-badge {
  align-self: flex-start;
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--blue);
  color: var(--accentInk, #04121f);
}
.mod-pricing-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--txt);
}
.mod-pricing-price-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}
.mod-pricing-price {
  font-size: 26px;
  font-weight: 800;
  color: var(--txt);
  line-height: 1.1;
}
.mod-pricing-period {
  font-size: 11px;
  color: var(--mut);
}
.mod-pricing-features {
  margin: 2px 0 auto;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.mod-pricing-features li {
  font-size: 12px;
  line-height: 1.35;
  color: var(--mut);
  display: flex;
  align-items: flex-start;
  gap: 6px;
}
.mod-pricing-check {
  color: var(--green);
  font-weight: 800;
  flex: 0 0 auto;
}
.mod-pricing-cta {
  margin-top: 6px;
  text-align: center;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 11.5px;
  font-weight: 700;
  background: var(--panel2);
  border: 1px solid var(--line);
  color: var(--txt);
}
.mod-pricing-tier.is-featured .mod-pricing-cta {
  background: var(--blue);
  border-color: var(--blue);
  color: var(--accentInk, #04121f);
}

/* Funnel */
.mod-funnel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  box-sizing: border-box;
  height: 100%;
}
.mod-funnel-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--txt);
}
.mod-funnel-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1 1 auto;
  justify-content: center;
}
.mod-funnel-row {
  display: grid;
  grid-template-columns: minmax(110px, 1.1fr) minmax(140px, 2.2fr) minmax(96px, auto);
  align-items: center;
  gap: 12px;
}
.mod-funnel-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--txt);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-funnel-track {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 26px;
  background: color-mix(in srgb, var(--panel2) 70%, transparent);
  border-radius: 7px;
  padding: 2px;
  overflow: hidden;
}
.mod-funnel-bar {
  height: 100%;
  border-radius: 5px;
  transition: width 0.35s ease;
  min-width: 14%;
}
.mod-funnel-val {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 6px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.mod-funnel-num {
  font-size: 13px;
  font-weight: 700;
  color: var(--txt);
}
.mod-funnel-rate {
  font-size: 11px;
  color: var(--mut);
}

/* Tags / Tech-Stack / Badges */
.mod-tags {
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
}
.mod-tags-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--mut);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.mod-tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  align-content: flex-start;
}
.mod-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 8px 14px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--blue) 12%, var(--panel));
  border: 1px solid color-mix(in srgb, var(--blue) 36%, var(--line));
  color: var(--txt);
}
.mod-tags-style-card .mod-tag-chip {
  border-radius: 10px;
  padding: 10px 14px;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  min-width: 130px;
}
.mod-tag-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--txt);
}
.mod-tag-sub {
  font-size: 11px;
  color: var(--mut);
  padding: 1px 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--txt) 8%, transparent);
}
.mod-tags-style-card .mod-tag-sub {
  padding: 0;
  background: transparent;
}
.mod-tag-tone-green {
  background: color-mix(in srgb, var(--green) 12%, var(--panel));
  border-color: color-mix(in srgb, var(--green) 38%, var(--line));
}
.mod-tag-tone-purple {
  background: color-mix(in srgb, var(--blue, #a855f7) 12%, var(--panel));
  border-color: color-mix(in srgb, var(--blue, #a855f7) 38%, var(--line));
}
.mod-tag-tone-amber {
  background: color-mix(in srgb, var(--amber) 12%, var(--panel));
  border-color: color-mix(in srgb, var(--amber) 40%, var(--line));
}
.mod-tag-tone-red {
  background: color-mix(in srgb, var(--red) 12%, var(--panel));
  border-color: color-mix(in srgb, var(--red) 38%, var(--line));
}
.mod-tag-tone-neutral {
  background: var(--panel);
  border-color: var(--line);
}
.mod-tags-style-outline .mod-tag-chip {
  background: transparent;
}

/* Balance Sheet (Aktiva / Passiva Bilanz-Waage & T-Konto) */
.mod-balance {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  color: var(--txt);
}
.mod-bs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: none;
}
.mod-bs-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--txt);
}
.mod-bs-unit {
  font-size: 11.5px;
  color: var(--mut);
  font-weight: 600;
}
.mod-bs-diff {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--amber);
  background: color-mix(in srgb, var(--amber) 14%, var(--panel));
  border: 1px solid color-mix(in srgb, var(--amber) 45%, var(--line));
  padding: 2px 9px;
  border-radius: 999px;
}
.mod-bs-bars-grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(88px, 0.72fr) minmax(88px, 0.72fr) minmax(0, 1.35fr);
  gap: 12px;
  align-items: stretch;
}
.mod-bs-list {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  overflow: auto;
}
.mod-bs-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 9px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--panel) 80%, transparent);
  border: 1px solid var(--line);
  border-left: 3px solid var(--bs-accent, var(--blue));
}
.mod-bs-item.is-highlight {
  background: color-mix(in srgb, var(--bs-accent, var(--blue)) 13%, var(--panel));
  border-color: color-mix(in srgb, var(--bs-accent, var(--blue)) 55%, var(--line));
  box-shadow: 0 3px 12px rgba(0, 0, 0, 0.16);
}
.mod-bs-item-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.mod-bs-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex: none;
}
.mod-bs-item-lbl {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--txt);
  flex: 1 1 auto;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-bs-item.is-highlight .mod-bs-item-lbl {
  font-weight: 750;
}
.mod-bs-item-val {
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex: none;
}
.mod-bs-item-sub {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-left: 14px;
  font-size: 11px;
  color: var(--mut);
  min-width: 0;
}
.mod-bs-item-pct {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  flex: none;
}
.mod-bs-item-note {
  color: var(--txt);
  opacity: 0.86;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-bs-delta {
  font-size: 10.5px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 999px;
  white-space: nowrap;
  flex: none;
  font-variant-numeric: tabular-nums;
}
.mod-bs-delta-pos {
  color: var(--green);
  background: color-mix(in srgb, var(--green) 16%, transparent);
}
.mod-bs-delta-neg {
  color: var(--red);
  background: color-mix(in srgb, var(--red) 16%, transparent);
}
.mod-bs-delta-neu {
  color: var(--mut);
  background: color-mix(in srgb, var(--txt) 10%, transparent);
}
.mod-bs-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 0;
}
.mod-bs-col-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  flex: none;
}
.mod-bs-col-title {
  font-size: 11.5px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--mut);
}
.mod-bs-col-sum {
  font-size: 13px;
  font-weight: 750;
  color: var(--txt);
  font-variant-numeric: tabular-nums;
}
.mod-bs-stack-track {
  flex: 1 1 auto;
  min-height: 120px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: color-mix(in srgb, var(--panel2) 55%, transparent);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 3px;
  box-sizing: border-box;
}
.mod-bs-stack {
  width: 100%;
  display: flex;
  flex-direction: column;
  border-radius: 7px;
  overflow: hidden;
  gap: 2px;
}
.mod-bs-seg {
  width: 100%;
  min-height: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 5px;
  box-sizing: border-box;
  position: relative;
  border-radius: 3px;
}
.mod-bs-seg.is-highlight {
  box-shadow: inset 0 0 0 2px rgba(255, 255, 255, 0.72);
}
.mod-bs-seg-lbl {
  font-size: 10.5px;
  font-weight: 750;
  color: #0b1220;
  text-align: center;
  line-height: 1.15;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 0 rgba(255, 255, 255, 0.35);
}

/* Balance Sheet T-Account Mode */
.mod-bs-taccount {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
.mod-bs-t-head {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-bottom: 2px solid color-mix(in srgb, var(--blue) 55%, var(--line));
  background: color-mix(in srgb, var(--panel2) 82%, transparent);
  flex: none;
}
.mod-bs-t-hcell {
  padding: 8px 14px;
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--txt);
}
.mod-bs-t-hcell:first-child {
  border-right: 2px solid color-mix(in srgb, var(--blue) 55%, var(--line));
}
.mod-bs-t-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 1fr 1fr;
  overflow: auto;
}
.mod-bs-t-col {
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
  gap: 5px;
  min-width: 0;
}
.mod-bs-t-left {
  border-right: 2px solid color-mix(in srgb, var(--blue) 55%, var(--line));
}
.mod-bs-t-row {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 8px;
  border-radius: 7px;
  border-left: 3px solid transparent;
}
.mod-bs-t-row.is-highlight {
  background: color-mix(in srgb, var(--bs-accent, var(--blue)) 13%, transparent);
  border-left-color: var(--bs-accent, var(--blue));
}
.mod-bs-t-main {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.mod-bs-t-lbl {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--txt);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mod-bs-t-row.is-highlight .mod-bs-t-lbl {
  font-weight: 750;
}
.mod-bs-t-pct {
  font-size: 11px;
  color: var(--mut);
  font-variant-numeric: tabular-nums;
  flex: none;
}
.mod-bs-t-val {
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex: none;
}
.mod-bs-t-note {
  padding-left: 15px;
  font-size: 11px;
  color: var(--mut);
}
.mod-bs-t-foot {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-top: 2px double var(--line);
  background: color-mix(in srgb, var(--panel2) 70%, transparent);
  flex: none;
}
.mod-bs-t-fcell {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 14px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.mod-bs-t-fcell:first-child {
  border-right: 2px solid color-mix(in srgb, var(--blue) 55%, var(--line));
}

/* Balance Sheet Ratios Footer Strip */
.mod-bs-ratios {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: none;
}
.mod-bs-ratio {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 999px;
  background: var(--panel);
  border: 1px solid var(--line);
  font-size: 12px;
}
.mod-bs-ratio-lbl {
  color: var(--mut);
  font-weight: 600;
}
.mod-bs-ratio-val {
  color: var(--txt);
  font-weight: 750;
  font-variant-numeric: tabular-nums;
}
.mod-bs-ratio-blue {
  border-color: color-mix(in srgb, var(--blue) 42%, var(--line));
}
.mod-bs-ratio-green {
  border-color: color-mix(in srgb, var(--green) 48%, var(--line));
  background: color-mix(in srgb, var(--green) 10%, var(--panel));
}
.mod-bs-ratio-green .mod-bs-ratio-val { color: var(--green) }
.mod-bs-ratio-amber {
  border-color: color-mix(in srgb, var(--amber) 48%, var(--line));
  background: color-mix(in srgb, var(--amber) 10%, var(--panel));
}
.mod-bs-ratio-amber .mod-bs-ratio-val { color: var(--amber) }
.mod-bs-ratio-red {
  border-color: color-mix(in srgb, var(--red) 48%, var(--line));
  background: color-mix(in srgb, var(--red) 10%, var(--panel));
}
.mod-bs-ratio-red .mod-bs-ratio-val { color: var(--red) }
.mod-bs-ratio-purple {
  border-color: color-mix(in srgb, var(--blue, #a855f7) 45%, var(--line));
}

/* Pillars (2-4 strategische Massnahmen- / Saeulen-Karten) */
.mod-pillars {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  color: var(--txt);
}
.mod-pillars-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--txt);
  flex: none;
}
.mod-pillars-grid {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(var(--pillars-cols, 3), minmax(0, 1fr));
  gap: 14px;
  align-items: stretch;
}
.mod-pillar-card {
  --pillar-accent: var(--blue);
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--panel);
  border: 1px solid var(--line);
  border-top: 4px solid var(--pillar-accent);
  min-width: 0;
  box-sizing: border-box;
}
.mod-pillar-tone-blue { --pillar-accent: var(--blue); }
.mod-pillar-tone-green { --pillar-accent: var(--green); }
.mod-pillar-tone-purple { --pillar-accent: var(--blue, #a855f7); }
.mod-pillar-tone-amber { --pillar-accent: var(--amber); }
.mod-pillar-tone-red { --pillar-accent: var(--red); }
.mod-pillar-tone-neutral { --pillar-accent: var(--mut); }
.mod-pillar-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex: none;
}
.mod-pillar-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 28px;
  height: 24px;
  padding: 0 7px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  color: var(--pillar-accent);
  background: color-mix(in srgb, var(--pillar-accent) 16%, transparent);
}
.mod-pillar-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
  color: var(--pillar-accent);
  background: color-mix(in srgb, var(--pillar-accent) 13%, var(--panel2));
  border: 1px solid color-mix(in srgb, var(--pillar-accent) 36%, var(--line));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 72%;
}
.mod-pillar-title {
  font-size: 16px;
  font-weight: 750;
  line-height: 1.25;
  color: var(--txt);
}
.mod-pillar-summary {
  font-size: 13px;
  line-height: 1.45;
  color: var(--mut);
}
.mod-pillar-bullets {
  margin: 2px 0 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12.5px;
  line-height: 1.4;
  color: var(--txt);
}
.mod-pillar-bullets li::marker {
  color: var(--pillar-accent);
}
.mod-pillar-metric {
  margin-top: auto;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 700;
  color: var(--pillar-accent);
  background: color-mix(in srgb, var(--pillar-accent) 12%, var(--panel2));
  border: 1px solid color-mix(in srgb, var(--pillar-accent) 32%, var(--line));
}

/* ===== Charts ===== */

svg.chart { flex: 1 1 auto; min-height: 160px; width: 100% }
svg text { font-family: inherit }
svg .axis { color: var(--mut) }

/* ===== Hybrid Canvas Stage (WYSIWYG-Positionierung) ===== */

.wysiwyg-stage-runtime {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
}
.wysiwyg-preview-host .slide.canvas-slide,
.slide:has(.wysiwyg-stage-runtime) {
  padding: 0 !important;
  display: flex;
  align-items: center;
  justify-content: center;
}
.wysiwyg-preview-host .slide.canvas-slide .slide-fit,
.slide:has(.wysiwyg-stage-runtime) .slide-fit {
  position: relative;
  flex: none;
  width: 960px;
  height: 540px;
  max-width: none;
  margin: 0;
  display: block;
  transform-origin: 50% 50%;
}
.wysiwyg-preview-host .slide.canvas-slide > .slide-fit > .topic-tag,
.slide:has(.wysiwyg-stage-runtime) > .slide-fit > .topic-tag {
  position: absolute;
  top: 2.22%;
  left: 4.1667%;
  right: 12%;
  margin: 0;
  z-index: 2;
  pointer-events: none;
}
.wysiwyg-preview-host .slide.canvas-slide > .slide-fit > h1,
.slide:has(.wysiwyg-stage-runtime) > .slide-fit > h1 {
  position: absolute;
  top: 4.85%;
  left: 4.1667%;
  right: 12%;
  margin: 0;
  z-index: 2;
  pointer-events: none;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wysiwyg-preview-host .slide.title-slide.canvas-slide > .slide-fit > .topic-tag,
.slide.title-slide:has(.wysiwyg-stage-runtime) > .slide-fit > .topic-tag {
  top: 5.2%;
  left: 4.1667%;
  right: 4.1667%;
  text-align: center;
}
.wysiwyg-preview-host .slide.title-slide.canvas-slide > .slide-fit > h1,
.slide.title-slide:has(.wysiwyg-stage-runtime) > .slide-fit > h1 {
  top: 8.6%;
  left: 4.1667%;
  right: 4.1667%;
  text-align: center;
  margin: 0;
}
.wysiwyg-preview-host .slide.canvas-slide .slide-body,
.slide:has(.wysiwyg-stage-runtime) .slide-body {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.wysiwyg-preview-host .slide.canvas-slide .wysiwyg-stage-runtime,
.slide:has(.wysiwyg-stage-runtime) .wysiwyg-stage-runtime {
  width: 100%;
  height: 100%;
  aspect-ratio: auto;
}
.wysiwyg-preview-host .slide.title-slide .wysiwyg-module-runtime,
#deck .slide.title-slide .wysiwyg-module-runtime {
  text-align: center;
  align-items: center;
  justify-content: center;
}
.wysiwyg-module-runtime {
  position: absolute;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.wysiwyg-module-runtime > * {
  flex: 1 1 auto;
  min-height: 0;
}
.wysiwyg-module-runtime svg.chart {
  min-height: 0;
  height: 100%;
}

/* ===== Interaktive Charts & Parameter-Regler ===== */

.chart-wrap-interactive {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
}
.chart-wrap-interactive > svg.chart,
.wysiwyg-module-runtime .chart-wrap-interactive > svg.chart {
  flex: 1 1 0;
  min-height: 0;
  min-width: 0;
  width: 100%;
  height: 100%;
  max-height: 100%;
}
.chart-wrap-interactive > .legend {
  flex: 0 0 auto;
  justify-content: center;
  gap: 6px 14px;
  padding: 2px 4px;
  line-height: 1.25;
}
.chart-wrap-interactive[data-legend-pos="top"] {
  flex-direction: column-reverse;
}
.chart-wrap-interactive[data-legend-pos="right"] {
  flex-direction: row;
  align-items: center;
}
.chart-wrap-interactive[data-legend-pos="left"] {
  flex-direction: row-reverse;
  align-items: center;
}
.chart-wrap-interactive[data-legend-pos="left"] > .legend,
.chart-wrap-interactive[data-legend-pos="right"] > .legend {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  max-width: 34%;
  gap: 6px;
}
.detached-chart-legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  width: 100%;
  height: 100%;
  align-content: center;
}
.detached-chart-legend[data-legend-layout="vertical"],
.hints[data-legend-layout="vertical"] {
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
}
.chart-svg-host {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
}
.ed-chart-studio-overlay svg.chart [data-label-key] {
  cursor: grab;
  pointer-events: auto;
}
.ed-chart-studio-overlay svg.chart [data-label-key]:active {
  cursor: grabbing;
}
.ed-chart-tooltip {
  position: absolute;
  pointer-events: none;
  z-index: 40;
  display: none;
  padding: 6px 10px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--panel) 95%, transparent);
  border: 1px solid color-mix(in srgb, var(--blue) 48%, var(--line));
  color: var(--txt);
  font-size: 12px;
  line-height: 1.35;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.24);
  white-space: nowrap;
}
svg.chart .chart-leg-item[data-series-toggle],
.legend .sw[data-series-toggle] {
  cursor: pointer;
  user-select: none;
  transition: opacity .15s;
}
svg.chart .chart-leg-item[data-series-toggle]:hover,
.legend .sw[data-series-toggle]:hover {
  opacity: 0.85;
}
.legend .sw[data-series-toggle][data-hidden="true"] {
  opacity: 0.36;
  text-decoration: line-through;
}
svg.chart .xy-pt,
svg.chart rect.bar,
svg.chart rect.cbar,
svg.chart rect.hrect,
svg.chart path.donut-seg {
  transition: filter .12s;
}
svg.chart .xy-pt:hover,
svg.chart rect.bar:hover,
svg.chart rect.cbar:hover,
svg.chart rect.hrect:hover,
svg.chart path.donut-seg:hover {
  filter: brightness(1.18);
}
.ed-param-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 14px;
  background: color-mix(in srgb, var(--panel) 88%, transparent);
  border: 1px solid var(--line);
  border-radius: 10px;
  flex: none;
}
.ed-param-controls-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--txt);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.ed-param-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 8px 14px;
}
.ed-param-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
}
.ed-param-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--mut);
}
.ed-param-val {
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: var(--blue);
}
.ed-param-slider {
  width: 100%;
  accent-color: var(--blue);
  cursor: pointer;
  margin: 0;
}
.ed-param-reset {
  background: transparent;
  border: 1px solid var(--line);
  color: var(--mut);
  border-radius: 5px;
  font-size: 11px;
  padding: 2px 7px;
  cursor: pointer;
}
.ed-param-reset:hover {
  color: var(--txt);
  border-color: var(--blue);
}
#remoteModal {
  position: fixed; inset: 0; z-index: 95;
  display: none; align-items: center; justify-content: center;
  background: rgba(8, 12, 24, .76);
  backdrop-filter: blur(12px);
  padding: 20px;
}
#remoteModal.open { display: flex }
.remote-card {
  width: min(420px, 100%);
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 20px;
  color: var(--txt);
  box-shadow: 0 24px 60px rgba(0, 0, 0, .55);
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.remote-head {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
}
.remote-head h3 { margin: 0; font-size: 16px; font-weight: 700 }
.remote-close {
  border: 1px solid var(--line); background: transparent; color: var(--mut);
  border-radius: 8px; padding: 4px 10px; font-size: 13px; cursor: pointer;
}
.remote-close:hover { color: var(--txt); border-color: var(--blue) }
.remote-qr-wrap {
  width: 184px; height: 184px; margin: 0 auto; padding: 10px;
  background: #ffffff; border-radius: 12px;
  display: flex; align-items: center; justify-content: center;
}
.remote-pin-box {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  background: rgba(15, 23, 42, .45); border: 1px solid var(--line);
  border-radius: 10px; padding: 10px 14px;
}
.remote-pin-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 22px; font-weight: 800; letter-spacing: .24em; color: var(--blue);
}
.remote-url {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px; color: var(--mut); word-break: break-all;
  background: rgba(15, 23, 42, .35); border: 1px solid var(--line);
  border-radius: 8px; padding: 8px 10px;
}
.remote-meta {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; color: var(--mut);
}

.mod-video-print-card {
  display: none;
  position: relative;
  width: 100%;
  height: 100%;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: linear-gradient(135deg, #0b1324 0%, #172554 100%);
}
.mod-video-print-poster {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0.72;
}
.mod-video-print-overlay {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 14px 20px;
  border-radius: 12px;
  background: rgba(7, 13, 26, 0.76);
  border: 1px solid rgba(56, 189, 248, 0.45);
  color: #f8fafc;
  max-width: 86%;
  text-align: center;
}
.mod-video-play-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--blue, #38bdf8);
  color: var(--accentInk, #07101f);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.03em;
}
.mod-video-print-title {
  font-size: 13px;
  font-weight: 600;
  color: #e2e8f0;
  word-break: break-word;
}
.showkit-static-export .mod-video-player { display: none !important; }
.showkit-static-export .mod-video-print-card { display: flex !important; }

/* ---------- Header Styles ---------- */
[data-header-style="underline"] .slide > .slide-fit > h1 {
  padding-bottom: 10px;
  border-bottom: 2px solid var(--blue);
}
[data-header-style="accent-bar"] .slide > .slide-fit > h1 {
  padding-left: 16px;
  border-left: 5px solid var(--blue);
}
[data-header-style="band"] .slide > .slide-fit > h1 {
  padding: 10px 16px;
  background: color-mix(in srgb, var(--blue) 12%, var(--panel));
  border-radius: 8px;
  border-left: 4px solid var(--blue);
}
[data-header-style="editorial"] .slide > .slide-fit > h1 {
  font-weight: 600;
  letter-spacing: -0.02em;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

/* ---------- Design Style: Consulting ---------- */
[data-design-style="consulting"] .slide .panel,
.slide[data-design-style="consulting"] .panel,
[data-design-style="consulting"] .slide .cards .card,
.slide[data-design-style="consulting"] .cards .card,
[data-design-style="consulting"] .slide table.tbl,
.slide[data-design-style="consulting"] table.tbl,
[data-design-style="consulting"] .slide .mod-pillar-card,
.slide[data-design-style="consulting"] .mod-pillar-card,
[data-design-style="consulting"] .slide .mod-compare-col,
.slide[data-design-style="consulting"] .mod-compare-col,
[data-design-style="consulting"] .slide .mod-tl-step,
.slide[data-design-style="consulting"] .mod-tl-step,
[data-design-style="consulting"] .slide .mod-agenda-item,
.slide[data-design-style="consulting"] .mod-agenda-item,
[data-design-style="consulting"] .slide .mod-matrix-cell,
.slide[data-design-style="consulting"] .mod-matrix-cell,
[data-design-style="consulting"] .slide .mod-pricing-tier,
.slide[data-design-style="consulting"] .mod-pricing-tier,
[data-design-style="consulting"] .slide .mod-callout,
.slide[data-design-style="consulting"] .mod-callout,
[data-design-style="consulting"] .slide .mod-quote,
.slide[data-design-style="consulting"] .mod-quote,
[data-design-style="consulting"] .slide .mod-balance,
.slide[data-design-style="consulting"] .mod-balance,
[data-design-style="consulting"] .slide .mod-funnel,
.slide[data-design-style="consulting"] .mod-funnel,
[data-design-style="consulting"] .slide .mod-diagram,
.slide[data-design-style="consulting"] .mod-diagram,
[data-design-style="consulting"] .slide .mod-formula,
.slide[data-design-style="consulting"] .mod-formula,
[data-design-style="consulting"] .slide .mod-code,
.slide[data-design-style="consulting"] .mod-code,
[data-design-style="consulting"] .slide .mod-qr,
.slide[data-design-style="consulting"] .mod-qr,
[data-design-style="consulting"] .slide .ed-param-controls,
.slide[data-design-style="consulting"] .ed-param-controls,
[data-design-style="consulting"] .slide figure,
.slide[data-design-style="consulting"] figure,
[data-design-style="consulting"] .slide video,
.slide[data-design-style="consulting"] video {
  border-radius: 2px;
  box-shadow: none;
}
[data-design-style="consulting"] .slide .panel,
.slide[data-design-style="consulting"] .panel,
[data-design-style="consulting"] .slide .cards .card,
.slide[data-design-style="consulting"] .cards .card,
[data-design-style="consulting"] .slide .mod-pillar-card,
.slide[data-design-style="consulting"] .mod-pillar-card,
[data-design-style="consulting"] .slide .mod-compare-col,
.slide[data-design-style="consulting"] .mod-compare-col,
[data-design-style="consulting"] .slide .mod-matrix-cell,
.slide[data-design-style="consulting"] .mod-matrix-cell,
[data-design-style="consulting"] .slide .mod-pricing-tier,
.slide[data-design-style="consulting"] .mod-pricing-tier {
  border-width: 1px;
  border-color: var(--line);
  background: var(--panel);
}
[data-design-style="consulting"] .slide .cards .card,
.slide[data-design-style="consulting"] .cards .card {
  border-top: 2px solid var(--blue);
}
[data-design-style="consulting"] .slide table.tbl th,
.slide[data-design-style="consulting"] table.tbl th {
  border-bottom: 2px solid var(--txt);
  text-transform: uppercase;
  font-size: 0.78em;
  letter-spacing: 0.04em;
}
[data-design-style="consulting"] .slide > .slide-fit > h1,
.slide[data-design-style="consulting"] > .slide-fit > h1,
[data-design-style="consulting"] .slide .ed-live-title,
.slide[data-design-style="consulting"] .ed-live-title {
  font-weight: 700;
  letter-spacing: -0.02em;
}

/* ---------- Design Style: Corporate ---------- */
[data-design-style="corporate"] .slide .panel,
.slide[data-design-style="corporate"] .panel,
[data-design-style="corporate"] .slide .cards .card,
.slide[data-design-style="corporate"] .cards .card,
[data-design-style="corporate"] .slide .mod-pillar-card,
.slide[data-design-style="corporate"] .mod-pillar-card,
[data-design-style="corporate"] .slide .mod-compare-col,
.slide[data-design-style="corporate"] .mod-compare-col,
[data-design-style="corporate"] .slide .mod-tl-step,
.slide[data-design-style="corporate"] .mod-tl-step,
[data-design-style="corporate"] .slide .mod-agenda-item,
.slide[data-design-style="corporate"] .mod-agenda-item,
[data-design-style="corporate"] .slide .mod-matrix-cell,
.slide[data-design-style="corporate"] .mod-matrix-cell,
[data-design-style="corporate"] .slide .mod-pricing-tier,
.slide[data-design-style="corporate"] .mod-pricing-tier,
[data-design-style="corporate"] .slide .mod-callout,
.slide[data-design-style="corporate"] .mod-callout,
[data-design-style="corporate"] .slide .mod-quote,
.slide[data-design-style="corporate"] .mod-quote,
[data-design-style="corporate"] .slide .mod-balance,
.slide[data-design-style="corporate"] .mod-balance,
[data-design-style="corporate"] .slide .mod-funnel,
.slide[data-design-style="corporate"] .mod-funnel,
[data-design-style="corporate"] .slide .mod-diagram,
.slide[data-design-style="corporate"] .mod-diagram {
  border-radius: 14px;
  border-color: color-mix(in srgb, var(--line) 70%, transparent);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.04);
}
[data-design-style="corporate"] .slide .cards .card,
.slide[data-design-style="corporate"] .cards .card,
[data-design-style="corporate"] .slide .panel,
.slide[data-design-style="corporate"] .panel {
  padding: 18px 20px;
}

/* ---------- Design Style: Editorial ---------- */
[data-design-style="editorial"] .slide > .slide-fit > h1,
.slide[data-design-style="editorial"] > .slide-fit > h1,
[data-design-style="editorial"] .slide .ed-live-title,
.slide[data-design-style="editorial"] .ed-live-title {
  font-family: Georgia, "Times New Roman", serif;
  font-weight: 600;
  letter-spacing: -0.025em;
}
[data-design-style="editorial"] .slide .panel,
.slide[data-design-style="editorial"] .panel,
[data-design-style="editorial"] .slide .cards .card,
.slide[data-design-style="editorial"] .cards .card,
[data-design-style="editorial"] .slide .mod-pillar-card,
.slide[data-design-style="editorial"] .mod-pillar-card,
[data-design-style="editorial"] .slide .mod-compare-col,
.slide[data-design-style="editorial"] .mod-compare-col,
[data-design-style="editorial"] .slide .mod-agenda-item,
.slide[data-design-style="editorial"] .mod-agenda-item,
[data-design-style="editorial"] .slide .mod-matrix-cell,
.slide[data-design-style="editorial"] .mod-matrix-cell,
[data-design-style="editorial"] .slide .mod-quote,
.slide[data-design-style="editorial"] .mod-quote {
  background: transparent;
  border: none;
  border-top: 1px solid var(--line);
  border-radius: 0;
  box-shadow: none;
  padding-left: 0;
  padding-right: 0;
}
[data-design-style="editorial"] .slide .cards .card,
.slide[data-design-style="editorial"] .cards .card {
  border-top: 2px solid var(--txt);
}

/* ---------- Design Style: Dashboard (Slide-Level Reset) ---------- */
.slide[data-design-style="dashboard"] > .slide-fit > h1,
.slide[data-design-style="dashboard"] .ed-live-title {
  font-family: var(--font-heading);
  font-weight: 700;
  letter-spacing: -0.015em;
}
.slide[data-design-style="dashboard"] .panel,
.slide[data-design-style="dashboard"] .cards .card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
}

/* ---------- Module Variants (scoped inside .slide) ---------- */
.slide [data-mod-type][data-mod-variant="frameless"] {
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  padding: 0 !important;
  border-radius: 0 !important;
}
.slide [data-mod-type][data-mod-variant="minimal"]:not([data-mod-type="kpiCards"]):not([data-mod-type="grid2"]):not([data-mod-type="pillars"]):not([data-mod-type="compare"]):not([data-mod-type="timeline"]):not([data-mod-type="agenda"]):not([data-mod-type="matrix"]):not([data-mod-type="pricing"]):not([data-mod-type="tags"]):not([data-mod-type="table"]) {
  background: transparent !important;
  border: 1px solid var(--line) !important;
  border-radius: 6px !important;
  box-shadow: none !important;
  padding: 10px 12px !important;
}
.slide [data-mod-type][data-mod-variant="card"]:not([data-mod-type="kpiCards"]):not([data-mod-type="grid2"]):not([data-mod-type="pillars"]):not([data-mod-type="compare"]):not([data-mod-type="timeline"]):not([data-mod-type="agenda"]):not([data-mod-type="matrix"]):not([data-mod-type="pricing"]):not([data-mod-type="tags"]):not([data-mod-type="table"]) {
  background: var(--panel) !important;
  border: 1px solid var(--line) !important;
  border-radius: 12px !important;
  padding: 14px 16px !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14) !important;
}

/* Chart variants */
.slide [data-mod-type="chart"][data-mod-variant="card"] {
  background: var(--panel) !important;
  border: 1px solid var(--line) !important;
  border-radius: 12px !important;
  padding: 12px 14px !important;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14) !important;
}
.slide [data-mod-type="chart"][data-mod-variant="frameless"] svg.chart line.grid,
.slide [data-mod-type="chart"][data-mod-variant="frameless"] svg.chart .grid {
  opacity: 0 !important;
}
.slide [data-mod-type="chart"][data-mod-variant="minimal"] {
  background: transparent !important;
  border: none !important;
  border-top: 2px solid var(--blue) !important;
  border-bottom: 1px solid var(--line) !important;
  border-radius: 0 !important;
  padding: 8px 2px !important;
  box-shadow: none !important;
}
.slide [data-mod-type="chart"][data-mod-variant="minimal"] svg.chart line.grid,
.slide [data-mod-type="chart"][data-mod-variant="minimal"] svg.chart .grid {
  opacity: 0.2 !important;
}

/* kpiCards variants */
.slide [data-mod-type="kpiCards"][data-mod-variant] {
  background: transparent !important;
  border: none !important;
  padding: 0 !important;
  box-shadow: none !important;
}
.slide [data-mod-type="kpiCards"][data-mod-variant="card"] .card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
}
.slide [data-mod-type="kpiCards"][data-mod-variant="minimal"] .card {
  background: transparent;
  border: none;
  border-top: 2px solid var(--blue);
  border-radius: 0;
  padding: 10px 4px 6px 0;
  box-shadow: none;
}
.slide [data-mod-type="kpiCards"][data-mod-variant="metric-strip"] {
  gap: 0 !important;
  border-top: 1px solid var(--line) !important;
  border-bottom: 1px solid var(--line) !important;
  padding: 8px 0 !important;
}
.slide [data-mod-type="kpiCards"][data-mod-variant="metric-strip"] .card {
  background: transparent;
  border: none;
  border-right: 1px solid var(--line);
  border-radius: 0;
  box-shadow: none;
  padding: 4px 14px;
}
.slide [data-mod-type="kpiCards"][data-mod-variant="metric-strip"] .card:last-child {
  border-right: none;
}
.slide [data-mod-type="kpiCards"][data-mod-variant="accent-top"] .card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-top: 4px solid var(--blue);
  border-radius: 8px;
}

/* Table variants (data-mod-type="table" is on table.tbl itself) */
.slide table.tbl[data-mod-type="table"][data-mod-variant="card"] {
  background: var(--panel);
  border: 1px solid var(--line);
  border-collapse: separate;
  border-spacing: 0;
  border-radius: 10px;
  overflow: hidden;
}
.slide table.tbl[data-mod-type="table"][data-mod-variant="minimal"] th,
.slide table.tbl[data-mod-type="table"][data-mod-variant="minimal"] td {
  border-left: none;
  border-right: none;
  border-top: none;
  border-bottom: 1px solid var(--line);
  background: transparent;
}
.slide table.tbl[data-mod-type="table"][data-mod-variant="executive"] {
  background: transparent;
  border-top: 2px solid var(--txt);
  border-bottom: 2px solid var(--txt);
  border-radius: 0;
}
.slide table.tbl[data-mod-type="table"][data-mod-variant="executive"] th {
  background: transparent;
  border-bottom: 2px solid var(--txt);
  text-transform: uppercase;
  font-size: 0.78em;
  letter-spacing: 0.05em;
}
.slide table.tbl[data-mod-type="table"][data-mod-variant="executive"] td {
  border-bottom: 1px solid color-mix(in srgb, var(--line) 65%, transparent);
}
.slide table.tbl[data-mod-type="table"][data-mod-variant="striped"] tbody tr:nth-child(even) td {
  background: color-mix(in srgb, var(--panel2) 65%, transparent);
}

/* Panel variants */
.slide [data-mod-type="panel"][data-mod-variant="frameless"] .p-title {
  border-bottom: 1px solid var(--line);
  padding-bottom: 6px;
}
.slide [data-mod-type="panel"][data-mod-variant="accent-left"] {
  background: color-mix(in srgb, var(--panel) 55%, transparent) !important;
  border: none !important;
  border-left: 4px solid var(--blue) !important;
  border-radius: 0 8px 8px 0 !important;
  padding-left: 16px !important;
}
.slide [data-mod-type="panel"][data-mod-variant="tinted"] {
  background: color-mix(in srgb, var(--blue) 12%, var(--panel)) !important;
  border: 1px solid color-mix(in srgb, var(--blue) 35%, var(--line)) !important;
}

/* Grid2 variants */
.slide [data-mod-type="grid2"][data-mod-variant="divided"] .panel {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
}
.slide [data-mod-type="grid2"][data-mod-variant="divided"] .panel:not(:first-child) {
  border-left: 1px solid var(--line);
  padding-left: 20px;
}
.slide [data-mod-type="grid2"][data-mod-variant="minimal"] .panel {
  background: transparent;
  border: none;
  border-top: 2px solid var(--line);
  border-radius: 0;
  padding: 12px 0 0;
  box-shadow: none;
}

/* Pillars variants */
.slide [data-mod-type="pillars"][data-mod-variant="minimal"] .mod-pillar-card {
  background: transparent;
  border: none;
  border-top: 2px solid var(--line);
  border-radius: 0;
  box-shadow: none;
}
.slide [data-mod-type="pillars"][data-mod-variant="numbered"] .mod-pillar-num {
  font-size: 1.8em;
  color: var(--blue);
  background: transparent;
  border: none;
  font-weight: 800;
}
.slide [data-mod-type="pillars"][data-mod-variant="accent-top"] .mod-pillar-card {
  border-top: 4px solid var(--blue);
}

/* Compare variants */
.slide [data-mod-type="compare"][data-mod-variant="minimal"] .mod-compare-col {
  background: transparent;
  border: none;
  border-top: 2px solid var(--line);
  border-radius: 0;
  box-shadow: none;
}
.slide [data-mod-type="compare"][data-mod-variant="clean-split"] .mod-compare-col {
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
}
.slide [data-mod-type="compare"][data-mod-variant="clean-split"] .mod-compare-col:not(:first-child) {
  border-left: 1px solid var(--line);
  padding-left: 20px;
}

/* Timeline variants */
.slide [data-mod-type="timeline"][data-mod-variant="minimal"] .mod-tl-step {
  background: transparent;
  border: 1px solid var(--line);
  box-shadow: none;
}
.slide [data-mod-type="timeline"][data-mod-variant="horizontal-line"] .mod-tl-step {
  background: transparent;
  border: none;
  border-top: 3px solid var(--blue);
  border-radius: 0;
  box-shadow: none;
}

/* Agenda variants */
.slide [data-mod-type="agenda"][data-mod-variant="minimal"] .mod-agenda-item,
.slide [data-mod-type="agenda"][data-mod-variant="clean-list"] .mod-agenda-item {
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--line);
  border-radius: 0;
  box-shadow: none;
}
.slide [data-mod-type="agenda"][data-mod-variant="clean-list"] .mod-agenda-item {
  padding-top: 6px;
  padding-bottom: 6px;
}

/* Matrix variants */
.slide [data-mod-type="matrix"][data-mod-variant="minimal"] .mod-matrix-cell {
  background: transparent;
  border: 1px solid var(--line);
  box-shadow: none;
}
.slide [data-mod-type="matrix"][data-mod-variant="clean-grid"] .mod-matrix-grid {
  gap: 0;
}
.slide [data-mod-type="matrix"][data-mod-variant="clean-grid"] .mod-matrix-cell {
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 0;
  box-shadow: none;
}

/* Pricing variants */
.slide [data-mod-type="pricing"][data-mod-variant="minimal"] .mod-pricing-tier {
  background: transparent;
  border: 1px solid var(--line);
  box-shadow: none;
}
.slide [data-mod-type="pricing"][data-mod-variant="featured"] .mod-pricing-tier.is-featured {
  border: 2px solid var(--blue);
  background: color-mix(in srgb, var(--blue) 10%, var(--panel));
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.22);
}

/* BalanceSheet variants */
.slide [data-mod-type="balanceSheet"][data-mod-variant="executive"] {
  background: transparent !important;
  border: none !important;
  border-top: 2px solid var(--txt) !important;
  border-bottom: 2px solid var(--txt) !important;
  border-radius: 0 !important;
  box-shadow: none !important;
}

/* Funnel, StackRow, Staircase, StackCol variants */
.slide [data-mod-type="funnel"][data-mod-variant="flat"] .mod-funnel-bar,
.slide [data-mod-type="stackRow"][data-mod-variant="flat"] .sbar,
.slide [data-mod-type="stackCol"][data-mod-variant="flat"] .scol {
  border-radius: 0 !important;
  box-shadow: none !important;
}

/* Formula & ParamControls variants */
.slide [data-mod-type="formula"][data-mod-variant="inline"] {
  background: transparent !important;
  border: none !important;
  border-left: 3px solid var(--blue) !important;
  border-radius: 0 !important;
  padding: 6px 14px !important;
}
.slide [data-mod-type="paramControls"][data-mod-variant="compact"] {
  padding: 6px 10px !important;
  gap: 6px !important;
  font-size: 0.88em !important;
}

/* Heading, Paragraph, List, Quote, Tags, Foot, Image, Code variants */
.slide [data-mod-type="heading"][data-mod-variant="clean"] {
  border: none;
  padding: 0;
}
.slide [data-mod-type="heading"][data-mod-variant="underline"] {
  border-bottom: 2px solid var(--blue);
  padding-bottom: 6px;
}
.slide [data-mod-type="heading"][data-mod-variant="accent-bar"] {
  border-left: 4px solid var(--blue);
  padding-left: 12px;
}
.slide [data-mod-type="heading"][data-mod-variant="kicker"] {
  text-transform: uppercase;
  letter-spacing: 0.1em;
  font-size: 0.78em !important;
  color: var(--blue) !important;
  font-weight: 700;
}
.slide [data-mod-type="paragraph"][data-mod-variant="lead"] {
  font-size: 1.18em;
  line-height: 1.5;
  font-weight: 500;
}
.slide [data-mod-type="paragraph"][data-mod-variant="muted"] {
  color: var(--mut) !important;
  font-size: 0.92em;
}
.slide [data-mod-type="list"][data-mod-variant="clean"] li {
  margin-bottom: 4px;
}
.slide [data-mod-type="list"][data-mod-variant="spaced"] li {
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid color-mix(in srgb, var(--line) 50%, transparent);
}
.slide [data-mod-type="list"][data-mod-variant="card"] {
  padding-left: 32px !important;
}
.slide [data-mod-type="quote"][data-mod-variant="editorial"] {
  border: none !important;
  border-left: 3px solid var(--blue) !important;
  border-radius: 0 !important;
  font-family: Georgia, "Times New Roman", serif;
  font-style: italic;
  background: transparent !important;
}
.slide [data-mod-type="quote"][data-mod-variant="minimal"] {
  background: transparent !important;
  border: none !important;
  border-top: 1px solid var(--line) !important;
  border-bottom: 1px solid var(--line) !important;
  border-radius: 0 !important;
}
.slide [data-mod-type="tags"][data-mod-variant="pill"] .mod-tag-chip {
  border-radius: 999px !important;
}
.slide [data-mod-type="tags"][data-mod-variant="outline"] .mod-tag-chip {
  background: transparent !important;
  border: 1px solid var(--line) !important;
}
.slide [data-mod-type="tags"][data-mod-variant="minimal"] .mod-tag-chip {
  background: transparent !important;
  border: none !important;
  padding: 2px 6px !important;
  color: var(--mut) !important;
}
.slide [data-mod-type="foot"][data-mod-variant="minimal"] {
  border: none !important;
  background: transparent !important;
  opacity: 0.75;
}
.slide [data-mod-type="foot"][data-mod-variant="rule-top"] {
  border-top: 1px solid var(--line) !important;
  padding-top: 8px !important;
}
.slide [data-mod-type="image"][data-mod-variant="shadow"] img,
.slide [data-mod-type="image"][data-mod-variant="shadow"] .mod-image-media {
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.38) !important;
}
.slide [data-mod-type="code"][data-mod-variant="minimal"] {
  background: transparent !important;
  border: none !important;
  border-left: 3px solid var(--blue) !important;
  border-radius: 0 !important;
}

/* ---------- Custom Module Design ([data-custom-style="1"]) ---------- */
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-bg="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-bg="1"] .mod-tag-chip {
  background: var(--mod-bg) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-border="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="1"] .mod-tag-chip {
  border: var(--mod-border-w, 1px) var(--mod-border-style, solid) var(--mod-border-color, var(--line)) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-border="none"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-border="none"] .mod-tag-chip {
  border: none !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-accent-edge="left"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="left"] .mod-tag-chip {
  border-left: var(--mod-accent-w, 4px) solid var(--mod-accent, var(--blue)) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-accent-edge="top"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="top"] .mod-tag-chip {
  border-top: var(--mod-accent-w, 4px) solid var(--mod-accent, var(--blue)) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-accent-edge="bottom"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="bottom"] .mod-tag-chip {
  border-bottom: var(--mod-accent-w, 4px) solid var(--mod-accent, var(--blue)) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-accent-edge="right"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-accent-edge="right"] .mod-tag-chip {
  border-right: var(--mod-accent-w, 4px) solid var(--mod-accent, var(--blue)) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-radius="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-radius="1"] .mod-tag-chip {
  border-radius: var(--mod-radius) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-pad="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-pricing-tier,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-pad="1"] .mod-tag-chip {
  padding: var(--mod-pad) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-shadow="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-shadow="1"] .mod-pricing-tier {
  box-shadow: var(--mod-shadow) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-target="container"][data-cs-blur="1"],
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .panel,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-pillar-card,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-compare-col,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-tl-step,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-agenda-item,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-matrix-cell,
.slide [data-mod-type][data-custom-style="1"][data-cs-target="items"][data-cs-blur="1"] .mod-pricing-tier {
  backdrop-filter: blur(var(--mod-blur));
  -webkit-backdrop-filter: blur(var(--mod-blur));
}
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] {
  color: var(--mod-text) !important;
  --txt: var(--mod-text);
}
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .p-title,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .cl,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .cv,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .cx,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] th,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] td,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] li,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] p,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .mod-quote-text,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .mod-pillar-title,
.slide [data-mod-type][data-custom-style="1"][data-cs-text="1"] .mod-tl-head {
  color: var(--mod-text) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-font="sans"] {
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif !important;
  --font-body: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  --font-heading: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-font="serif"] {
  font-family: Georgia, "Times New Roman", serif !important;
  --font-body: Georgia, "Times New Roman", serif;
  --font-heading: Georgia, "Times New Roman", serif;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-font="mono"] {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace !important;
  --font-body: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --font-heading: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-font="display"] {
  font-family: "Avenir Next", "Trebuchet MS", system-ui, sans-serif !important;
  --font-body: "Avenir Next", "Trebuchet MS", system-ui, sans-serif;
  --font-heading: "Avenir Next", "Trebuchet MS", system-ui, sans-serif;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-scale="1"] {
  font-size: var(--mod-font-scale) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-opacity="1"] {
  opacity: var(--mod-opacity) !important;
}
.slide [data-mod-type][data-custom-style="1"][data-cs-rotate="1"] {
  transform: rotate(var(--mod-rotate)) !important;
  transform-origin: center center;
}

/* ── Slide Backgrounds & Per-Slide Theme ── */
.slide-bg-layer {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  overflow: hidden;
}
.slide-bg-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.slide-bg-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.slide[data-slide-theme="dark"] {
  --bg: #070d1a;
  --panel: #0f172a;
  --panel2: #162036;
  --txt: #e6edf7;
  --mut: #93a4bf;
  --line: #22304d;
  color: var(--txt);
}
.slide[data-slide-theme="light"] {
  --bg: #f8fafc;
  --panel: #ffffff;
  --panel2: #f1f5f9;
  --txt: #0f172a;
  --mut: #475569;
  --line: #cbd5e1;
  color: var(--txt);
}

/* ── Icon & Shape Modules + Inline Icons ── */
.sk-inline-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  vertical-align: middle;
  margin-right: 6px;
  color: var(--blue, #38bdf8);
  flex-shrink: 0;
}
.mod-icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
  width: 100%;
  height: 100%;
}
.mod-icon-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 1;
}
.mod-icon-badge.mod-icon-shape-circle {
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.14);
}
.mod-icon-badge.mod-icon-shape-rounded {
  border-radius: 14px;
  background: rgba(56, 189, 248, 0.14);
}
.mod-icon-badge.mod-icon-shape-square {
  border-radius: 4px;
  background: rgba(56, 189, 248, 0.14);
}
.mod-icon-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--txt, #e6edf7);
}
.mod-icon-sub {
  font-size: 12px;
  color: var(--mut, #93a4bf);
}
.mod-shape {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.mod-shape svg {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
}
.mod-shape-label {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 8px 14px;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  color: var(--txt, #e6edf7);
  pointer-events: none;
}

/* ── Image Frames ── */
.mod-image.mod-image-frame-circle {
  border-radius: 999px !important;
  aspect-ratio: 1 / 1;
}
.mod-image.mod-image-frame-rounded-xl {
  border-radius: 22px !important;
}
.mod-image.mod-image-frame-browser .mod-image-chrome {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  background: var(--panel2, #162036);
  border-bottom: 1px solid var(--line, #22304d);
}
.mod-image.mod-image-frame-browser .mod-image-chrome span {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: var(--mut, #93a4bf);
  opacity: 0.65;
}
.mod-image.mod-image-frame-phone {
  border-radius: 28px !important;
  border-width: 4px !important;
  padding-top: 14px;
}
.mod-image.mod-image-frame-phone .mod-image-notch {
  position: absolute;
  top: 6px;
  left: 50%;
  transform: translateX(-50%);
  width: 64px;
  height: 6px;
  border-radius: 999px;
  background: var(--line, #22304d);
  z-index: 2;
}
.mod-image.mod-image-frame-laptop {
  border-bottom-left-radius: 4px !important;
  border-bottom-right-radius: 4px !important;
}
.mod-image.mod-image-frame-laptop .mod-image-base {
  height: 10px;
  background: var(--panel2, #162036);
  border-top: 2px solid var(--line, #22304d);
  border-radius: 0 0 8px 8px;
}
.mod-image.mod-image-frame-polaroid {
  padding: 10px 10px 24px 10px;
  background: #f8fafc !important;
  color: #0f172a;
  border-radius: 4px !important;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
}
.mod-image.mod-image-frame-polaroid .mod-image-caption {
  background: transparent !important;
  color: #334155 !important;
  border-top: none !important;
}

.slide [data-mod-hidden="1"] { display: none !important; }
.ed-live-stage .wysiwyg-module-runtime.ed-mod-hidden { opacity: 0.28; }
.ed-live-stage [data-mod-hidden="1"] { display: block !important; }
.slide[data-transition="morph"] {
  transition: opacity 0.42s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0.42s;
}
.slide[data-transition="morph"].active {
  transition: opacity 0.42s ease, transform 0.55s cubic-bezier(0.22, 1, 0.36, 1), visibility 0s linear 0s;
}
#pmRehearseSummary {
  display: none;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--line, #22304d);
  background: rgba(15, 23, 42, 0.86);
  color: var(--fg, #e2e8f0);
  font-size: 12px;
  line-height: 1.45;
}
#pmRehearseSummary.open { display: block; }
#pmRehearseSummary .pm-reh-head { font-weight: 700; margin-bottom: 6px; color: var(--blue, #38bdf8); }
#pmRehearseSummary .pm-reh-list { margin: 4px 0 0 16px; padding: 0; }

/* ---- Tabs & Live Poll & Q&A Stage Banner ---- */
.mod-tabs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.mod-tabs-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.mod-tabs--underline .mod-tabs-nav {
  border-bottom: 1px solid var(--line, #22304d);
  gap: 14px;
}
.mod-tabs--segmented .mod-tabs-nav {
  display: inline-flex;
  background: rgba(15, 23, 42, 0.45);
  border: 1px solid var(--line, #22304d);
  border-radius: 10px;
  padding: 3px;
  align-self: flex-start;
}
.mod-tabs-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 14px;
  border-radius: 999px;
  border: 1px solid var(--line, #22304d);
  background: transparent;
  color: var(--muted, #94a3b8);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.mod-tabs--underline .mod-tabs-btn {
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  padding: 6px 4px;
}
.mod-tabs--segmented .mod-tabs-btn {
  border: none;
  border-radius: 7px;
  padding: 5px 12px;
}
.mod-tabs-btn.active {
  background: var(--accent, #38bdf8);
  color: #0b1220;
  border-color: var(--accent, #38bdf8);
}
.mod-tabs--underline .mod-tabs-btn.active {
  background: transparent;
  color: var(--accent, #38bdf8);
  border-bottom-color: var(--accent, #38bdf8);
}
.mod-tabs--segmented .mod-tabs-btn.active {
  background: var(--accent, #38bdf8);
  color: #0b1220;
}
.mod-tabs-panel {
  display: none;
}
.mod-tabs-panel.active {
  display: block;
}

.mod-poll {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  padding: 16px 18px;
  border-radius: 12px;
  border: 1px solid var(--line, #22304d);
  background: rgba(15, 23, 42, 0.45);
}
.mod-poll-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.mod-poll-question {
  font-size: 16px;
  font-weight: 700;
  color: var(--fg, #e2e8f0);
}
.mod-poll-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mod-poll-option {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.mod-poll-option-head {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: var(--fg, #e2e8f0);
}
.mod-poll-option-stats {
  color: var(--muted, #94a3b8);
  font-variant-numeric: tabular-nums;
}
.mod-poll-track {
  height: 10px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  overflow: hidden;
}
.mod-poll-bar {
  height: 100%;
  width: 0%;
  border-radius: 999px;
  background: var(--accent, #38bdf8);
  transition: width 0.28s ease;
}
.mod-poll-total {
  font-size: 12px;
  color: var(--muted, #94a3b8);
}
.mod-poll-qr {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.mod-poll-qr-box {
  padding: 6px;
  border-radius: 8px;
  background: #ffffff;
  line-height: 0;
}
.mod-poll-qr-label {
  font-size: 11px;
  color: var(--muted, #94a3b8);
}

.sk-qa-stage-banner {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 950;
  max-width: min(760px, 90vw);
  padding: 12px 20px;
  border-radius: 12px;
  border: 1px solid var(--accent, #38bdf8);
  background: rgba(11, 18, 32, 0.92);
  color: #f8fafc;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
  font-size: 15px;
  line-height: 1.4;
}
.sk-qa-stage-banner .sk-qa-author {
  font-size: 12px;
  color: var(--accent, #38bdf8);
  font-weight: 700;
  margin-bottom: 2px;
}

#spotlightOverlay .tbl tbody tr, #spotlightOverlay .bar, #spotlightOverlay rect.cbar, #spotlightOverlay rect.hrect, #spotlightOverlay .pbar, #spotlightOverlay .xbar, #spotlightOverlay .garc, #spotlightOverlay .hbar { opacity: 1 !important; transform: none !important; animation: none !important; }
@media print {
  .showkit-static-export .mod-tabs[data-print-all="1"] .mod-tabs-panel { display: block !important; }
  .mod-tabs[data-print-all="1"] .mod-tabs-panel { display: block !important; }
  .mod-video-player { display: none !important; }
  .mod-video-print-card { display: flex !important; }
  .ed-chart-tooltip,
  .ed-param-reset,
  #presBlackout,
  #presLaserDot,
  #presAnnotBar,
  #presAnnotLayer,
  #remoteModal {
    display: none !important;
  }
  .slide [data-step] {
    opacity: 1 !important;
    transform: none !important;
  }
  .slide .vlab {
    opacity: 1 !important;
    animation: none !important;
  }
}

/* ===== Media Query < 900px ===== */

@media (max-width: 899px) {
  .slide { padding: 46px 22px 92px }
  .show-fullscreen .slide { padding: 24px 22px }
  #topbar { padding: 0 22px }
  #topbar button { padding: 5px 9px; font-size: 12px }
  .pm-grid { grid-template-columns: 1fr; overflow-y: auto }
  .cards { grid-template-columns: repeat(2, minmax(0, 1fr)) }
  .cards[data-cols="1"] { grid-template-columns: 1fr }
  .grid2 { grid-template-columns: 1fr }
  .slide > .slide-fit > h1 { font-size: 24px }
  .title-slide > .slide-fit > h1 { font-size: 36px }
  #topics { display: none }
  #cnt { display: none }
  .foot { padding-right: 0 }
  .detail-hint { right: 22px; bottom: 66px }
}
/* Phase 3: Shortcut Help Overlay, Numeric Jump Pill & Spotlight Zoom */
#helpOverlay, #spotlightOverlay {
  position: fixed; inset: 0; z-index: 950;
  display: none; align-items: center; justify-content: center;
  background: rgba(2, 6, 23, 0.72); backdrop-filter: blur(8px);
  padding: 24px;
}
#helpOverlay.open, #spotlightOverlay.open { display: flex; }

/* Live-Fokus / Dim-Mode */
#pmFocusBtn.on {
  border-color: var(--blue); color: var(--blue);
  background: color-mix(in srgb, var(--blue) 14%, transparent);
}
#presFocusBar {
  position: fixed; left: 50%; bottom: 56px; transform: translateX(-50%); z-index: 190;
  display: none; align-items: center; gap: 8px; padding: 6px 12px;
  border-radius: 999px; background: var(--panel);
  border: 1px solid var(--blue); box-shadow: 0 10px 30px rgba(0,0,0,0.35);
  font-size: 12px; color: var(--txt);
}
#presFocusBar button {
  background: var(--panel2); color: var(--txt); border: 1px solid var(--line);
  border-radius: 999px; padding: 3px 10px; font: inherit; font-size: 11px; cursor: pointer;
}
#presFocusBar button:hover { border-color: var(--blue); }
#presFocusBar.open { display: flex; }
.show-focus .slide.active li,
.show-focus .slide.active tbody tr,
.show-focus .slide.active .card,
.show-focus .slide.active .mod-pillar-card,
.show-focus .slide.active .mod-pillars-col,
.show-focus .slide.active .mod-tl-step,
.show-focus .slide.active .mod-tl-item,
.show-focus .slide.active .mod-matrix-cell,
.show-focus .slide.active .mod-matrix-quad,
.show-focus .slide.active .mod-pricing-tier,
.show-focus .slide.active .mod-pricing-card,
.show-focus .slide.active .mod-compare-col,
.show-focus .slide.active .mod-tag-chip,
.show-focus .slide.active .mod-agenda-item,
.show-focus .slide.active .wysiwyg-module-runtime,
.show-focus .slide.active svg.chart [data-series-idx],
.show-focus .slide.active svg.chart [data-pt-idx],
.show-focus .slide.active [data-series-toggle] {
  cursor: pointer;
  transition: opacity 0.22s ease, transform 0.22s ease, background-color 0.22s ease, box-shadow 0.22s ease;
}
.show-focus svg.chart path[data-series-idx],
.show-focus svg.chart polyline[data-series-idx],
.show-focus svg.chart polygon[data-series-idx] {
  pointer-events: stroke; cursor: pointer;
}
.show-focus .slide.active li:hover,
.show-focus .slide.active tbody tr:hover {
  outline: 1px dashed var(--blue); outline-offset: 2px; border-radius: 4px;
}
.focus-dim { opacity: 0.2 !important; filter: saturate(0.35); }
li.focus-hit {
  opacity: 1 !important;
  background: color-mix(in srgb, var(--blue) 14%, transparent);
  box-shadow: inset 3px 0 0 var(--blue);
  border-radius: 6px; padding-left: 8px;
}
tr.focus-hit {
  opacity: 1 !important;
  background: color-mix(in srgb, var(--blue) 16%, transparent) !important;
  box-shadow: inset 3px 0 0 var(--blue);
}
.card.focus-hit,
.mod-pillars-col.focus-hit,
.mod-tl-item.focus-hit,
.mod-matrix-quad.focus-hit,
.mod-pricing-card.focus-hit,
.mod-compare-col.focus-hit {
  opacity: 1 !important;
  box-shadow: 0 0 0 2px var(--blue), 0 10px 28px rgba(0,0,0,0.28);
  transform: translateY(-2px);
}
svg.chart .focus-hit {
  opacity: 1 !important;
  filter: drop-shadow(0 0 6px color-mix(in srgb, var(--blue) 60%, transparent));
}
[data-series-toggle].focus-hit {
  opacity: 1 !important;
  outline: 1.5px solid var(--blue); outline-offset: 2px; border-radius: 4px;
}
.pres-help-card {
  width: min(560px, 94vw); max-height: 86vh; overflow-y: auto;
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--line); border-radius: 14px;
  padding: 18px 20px; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.48);
}
.pres-help-head {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid var(--line);
}
.pres-help-title { font-size: 15px; font-weight: 800; }
.pres-help-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 8px 14px;
}
.pres-help-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  font-size: 12.5px; padding: 5px 8px; border-radius: 8px;
  background: color-mix(in srgb, var(--panel2) 70%, transparent);
}
.pres-help-key {
  font-family: ui-monospace, monospace; font-size: 11px; font-weight: 700;
  padding: 2px 7px; border-radius: 5px; border: 1px solid var(--line);
  background: var(--bg); color: var(--blue); white-space: nowrap;
}
#jumpPill {
  position: fixed; right: 20px; bottom: 64px; z-index: 920;
  display: none; align-items: center; gap: 8px;
  padding: 8px 14px; border-radius: 999px;
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--blue); font-size: 13px; font-weight: 700;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.35);
}
#jumpPill.open { display: inline-flex; }
.pres-spotlight-card {
  position: relative; max-width: 92vw; max-height: 88vh; overflow: auto;
  background: var(--panel); color: var(--txt);
  border: 1px solid var(--line); border-radius: 16px;
  padding: 24px 28px; box-shadow: 0 28px 80px rgba(0, 0, 0, 0.55);
}
.pres-spotlight-card .chart, .pres-spotlight-card svg {
  width: min(82vw, 1080px) !important; height: auto !important; max-height: 76vh !important;
}
.pres-spotlight-close {
  position: absolute; top: 10px; right: 12px;
  border: 1px solid var(--line); background: var(--bg); color: var(--txt);
  border-radius: 8px; padding: 4px 10px; cursor: pointer; font-size: 13px; font-weight: 700;
}
/* Phase 4: diagram, formula & matrix */
.mod-diagram, .mod-formula, .mod-matrix {
  display: flex; flex-direction: column; gap: 10px; width: 100%;
}
.mod-diagram-title, .mod-formula-title, .mod-matrix-title {
  font-size: 16px; font-weight: 800; color: var(--txt);
}
.mod-diagram-svg { width: 100%; height: auto; max-height: 360px; display: block; }
.mod-formula {
  background: var(--panel); border: 1px solid var(--line); border-radius: 14px;
  padding: 18px 22px;
}
.mod-formula-eq {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px;
  font-size: 24px; font-weight: 700; color: var(--txt); padding: 6px 0;
}
.mod-formula-frac {
  display: inline-flex; flex-direction: column; align-items: center; text-align: center;
}
.mod-formula-num { padding: 0 10px 4px; border-bottom: 2px solid var(--blue); }
.mod-formula-den { padding: 4px 10px 0; }
.mod-formula-result {
  padding: 4px 12px; border-radius: 999px; font-size: 16px; font-weight: 800;
  background: color-mix(in srgb, var(--green) 16%, transparent);
  color: var(--green); border: 1px solid color-mix(in srgb, var(--green) 42%, transparent);
}
.mod-formula-legend {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px 14px;
  border-top: 1px solid var(--line); padding-top: 10px;
}
.mod-formula-leg-item { display: flex; align-items: baseline; gap: 8px; font-size: 13px; }
.mod-formula-leg-sym { font-weight: 700; color: var(--blue); white-space: nowrap; }
.mod-formula-leg-mean { color: var(--mut); }
.mod-matrix-xaxis {
  text-align: center; font-size: 12px; font-weight: 700; color: var(--mut);
  text-transform: uppercase; letter-spacing: 0.05em;
}
.mod-matrix-grid {
  display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px;
}
.mod-matrix-cell {
  background: var(--panel); border: 1px solid var(--line); border-radius: 12px;
  padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;
}
.mod-matrix-cell-head { display: flex; align-items: center; gap: 8px; }
.mod-matrix-badge {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; border-radius: 6px; font-size: 12px; font-weight: 800;
  background: color-mix(in srgb, var(--blue) 18%, transparent); color: var(--blue);
}
.mod-matrix-tone-green .mod-matrix-badge { background: color-mix(in srgb, var(--green) 18%, transparent); color: var(--green); }
.mod-matrix-tone-amber .mod-matrix-badge { background: color-mix(in srgb, var(--amber) 18%, transparent); color: var(--amber); }
.mod-matrix-tone-red .mod-matrix-badge { background: color-mix(in srgb, var(--red) 18%, transparent); color: var(--red); }
.mod-matrix-tone-purple .mod-matrix-badge { background: color-mix(in srgb, var(--blue, #a855f7) 18%, transparent); color: var(--blue, #a855f7); }
.mod-matrix-cell-title { font-size: 15px; font-weight: 800; color: var(--txt); }
.mod-matrix-list { margin: 0; padding-left: 18px; font-size: 13.5px; color: var(--txt); line-height: 1.45; }

.slide[data-transition="morph"].anim.fromR,
.slide[data-transition="morph"].anim.fromL,
.slide[data-transition="morph"].anim.fromD,
.slide[data-transition="morph"].anim.fromU,
.slide[data-transition="morph"].anim.exitL,
.slide[data-transition="morph"].anim.exitR,
.slide[data-transition="morph"].anim.exitU,
.slide[data-transition="morph"].anim.exitD { transform: none !important; }

.chart-wrap-interactive.focus-hit { outline: 2px solid var(--blue, #38bdf8); outline-offset: 4px; border-radius: 8px; }

`;

const THEME_ALIASES = {
  ink: 'txt',
  muted: 'mut',
  accent: 'blue',
  accent2: 'purple',
  'accent-2': 'purple'
};

const THEME_PATTERN_IDS = new Set(THEME_PATTERNS.map((p) => p.id));
const THEME_FONT_PRESET_MAP = new Map(THEME_FONT_PRESETS.map((f) => [f.id, f]));

function normalizeFontStack(raw, fallback) {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (s.includes(',')) return s;
  const quoted = /\s/.test(s) && !/^["'].*["']$/.test(s) ? `"${s.replace(/"/g, '')}"` : s;
  return `${quoted}, ${fallback}`;
}

/**
 * Wendet Theme-Overrides als CSS-Custom-Properties sowie Hintergrund-Struktur (Pattern)
 * und Typografie (Font-Preset / Custom-Fonts) auf ein Element an.
 * @param {HTMLElement} root Ziel-Element (.Show-Root)
 * @param {Record<string, any>|null|undefined} theme Mapping Custom-Prop-Name -> Wert
 */
export function applyTheme(root, theme) {
  if (!root || !theme) return;
  for (const k in theme) {
    if (Object.prototype.hasOwnProperty.call(THEME_DEFAULTS, k)) {
      root.style.setProperty('--' + k, theme[k]);
    } else if (Object.prototype.hasOwnProperty.call(THEME_ALIASES, k)) {
      root.style.setProperty('--' + THEME_ALIASES[k], theme[k]);
    }
  }
  const customAccent = theme.blue || theme.accent;
  if (customAccent && !theme.chart1) {
    root.style.setProperty('--chart1', customAccent);
    root.style.setProperty('--chart2', `color-mix(in srgb, ${customAccent} 74%, var(--txt, #e6edf7))`);
    root.style.setProperty('--chart3', `color-mix(in srgb, ${customAccent} 58%, var(--bg, #070d1a))`);
    root.style.setProperty('--chart4', `color-mix(in srgb, ${customAccent} 45%, var(--mut, #94a3b8))`);
    root.style.setProperty('--chart5', `color-mix(in srgb, ${customAccent} 30%, var(--txt, #e6edf7))`);
    root.style.setProperty('--chart6', theme.slate || 'var(--slate, #64748b)');
  }
  const pat = typeof theme.pattern === 'string' && THEME_PATTERN_IDS.has(theme.pattern)
    ? theme.pattern
    : 'none';
  if (root.dataset) root.dataset.bgPattern = pat;
  if (theme.patternOpacity != null && theme.patternOpacity !== '' && isFinite(Number(theme.patternOpacity))) {
    const clampedAlpha = Math.max(0.02, Math.min(0.45, Number(theme.patternOpacity)));
    root.style.setProperty('--pattern-alpha', String(clampedAlpha));
  } else if (typeof root.style.removeProperty === 'function') {
    root.style.removeProperty('--pattern-alpha');
  }
  if (theme.patternScale != null && theme.patternScale !== '' && isFinite(Number(theme.patternScale))) {
    const clampedSize = Math.max(12, Math.min(64, Math.round(Number(theme.patternScale))));
    root.style.setProperty('--pattern-size', clampedSize + 'px');
  } else if (typeof root.style.removeProperty === 'function') {
    root.style.removeProperty('--pattern-size');
  }
  const preset = (typeof theme.fontPreset === 'string' && THEME_FONT_PRESET_MAP.get(theme.fontPreset))
    || THEME_FONT_PRESET_MAP.get('modern');
  const hasCustomHeading = typeof theme.fontHeading === 'string' && theme.fontHeading.trim().length > 0;
  const hasCustomBody = typeof theme.fontBody === 'string' && theme.fontBody.trim().length > 0;
  if (preset || hasCustomHeading || hasCustomBody) {
    const headingStack = hasCustomHeading
      ? normalizeFontStack(theme.fontHeading, preset.heading)
      : preset.heading;
    const bodyStack = hasCustomBody
      ? normalizeFontStack(theme.fontBody, preset.body)
      : preset.body;
    root.style.setProperty('--font-heading', headingStack);
    root.style.setProperty('--font-body', bodyStack);
    root.style.setProperty('--font-mono', preset.mono);
    if (root.dataset) root.dataset.fontPreset = preset.id;
  }
  const validDesignStyles = new Set(['dashboard', 'consulting', 'corporate', 'editorial']);
  const designStyle = typeof theme.designStyle === 'string' && validDesignStyles.has(theme.designStyle)
    ? theme.designStyle
    : 'dashboard';
  const headerByDesign = {
    consulting: 'underline',
    corporate: 'accent-bar',
    editorial: 'editorial',
    dashboard: 'clean'
  };
  const validHeaderStyles = new Set(['clean', 'underline', 'accent-bar', 'band', 'editorial']);
  const rawHeader = typeof theme.headerStyle === 'string' ? theme.headerStyle : 'auto';
  const headerStyle = (rawHeader === 'auto' || !validHeaderStyles.has(rawHeader))
    ? (headerByDesign[designStyle] || 'clean')
    : rawHeader;
  if (root.dataset) {
    root.dataset.designStyle = designStyle;
    root.dataset.headerStyle = headerStyle;
    root.dataset.headerMode = rawHeader === 'auto' || !validHeaderStyles.has(rawHeader) ? 'auto' : rawHeader;
  }
}
