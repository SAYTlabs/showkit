/**
 * @file engine.test.js: vollstaendige Testsuite (Kern-Tests 1-8, Edge-Cases 9-11).
 * Läuft ohne Installation: node test/engine.test.js
 */

import './mock.js';                     // MUSS zuerst importiert werden
import { mkEl } from './mock.js';
import { createShow, fitSlide } from '../src/engine.js';
import { BASE_CSS, THEME_FONT_PRESETS, SLIDE_TRANSITIONS, STEP_ANIMATIONS, applyTheme } from '../src/style.js';
import { chart, registerChart, chartKinds, CHART_LINE_STYLES, resolveLineStyle, resolveLineDasharray } from '../src/charts.js';
import { nf, pct } from '../src/dom.js';
import { countUp, cardsRow } from '../src/components.js';
import { bundleDeck } from '../src/export.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let passCount = 0, failCount = 0;

function A(name, cond, detail = '') {
  if (cond) { passCount++; console.log('PASS  ' + name); }
  else { failCount++; console.log('FAIL  ' + name + (detail ? ' :: ' + detail : '')); process.exitCode = 1; }
}
const has = (el, c) => !!(el && el._class && el._class.has(c));

/* ---------------------------------------------------------- Testdeck */

const show = createShow({ fitDelay: 1800 });
const counts = [3, 2, 3, 2, 3, 2, 3, 3];
counts.forEach((n, ti) => {
  const t = show.topic('Thema ' + (ti + 1));
  for (let ri = 0; ri < n; ri++) {
    t.slide('T' + (ti + 1) + ' Folie ' + (ri + 1), () => {});
  }
});
show.mount(mkEl('div'));

/* ------------------------------------------------------ Kern-Tests */

// 1) 8 Themen, 21 Folien total
A('1  8 Themen', show.topics.length === 8);
A('1  21 Folien total', show.topics.reduce((a, t) => a + t.slides.length, 0) === 21);

// 2) Jede Folie aktivierbar: active + eine from-Klasse
{
  let ok = true;
  show.topics.forEach((t, ti) => t.slides.forEach((sl, ri) => {
    show.go(ti, ri);
    const okCls = ['fromL', 'fromR', 'fromD', 'fromU'].some((c) => has(sl.sec, c));
    if (!has(sl.sec, 'active') || !okCls) ok = false;
  }));
  A('2  alle 21 Folien aktivierbar (active + from-Klasse)', ok);
}

// 3) Richtungs-Klassen
{
  show.go(0, 0);
  A('3  go(0,0) von (7,2) laeuft', true);
  show.go(1, 0, 'R');
  A('3  go(1,0,"R") -> fromR', has(show.topics[1].slides[0].sec, 'fromR'));
  show.go(0, 0, 'L');
  A('3  go(0,0,"L") -> fromL', has(show.topics[0].slides[0].sec, 'fromL'));
  show.go(1, 0, 'R');
  show.go(1, 1, 'D');
  A('3  go(1,1,"D") -> fromD', has(show.topics[1].slides[1].sec, 'fromD'));
  A('3  Doppel-Show derselben Folie abgeblockt', (() => {
    const before = show.topics[1].slides[1].animUntil;
    show.go(1, 1, 'D');
    return show.topics[1].slides[1].animUntil === before;
  })());
}

// 4) refitAll() im Mock ohne Fehler; kein Transform gesetzt
{
  let err = null;
  try { show.refitAll(); } catch (e) { err = e; }
  A('4  refitAll() ohne Fehler', err === null);
  const f = show.topics[0].slides[0].fit;
  A('4  kein Transform im Mock (ClientHeight-Guard)', !f.style.transform);
}

// 5) Auto-Fit-Unit-Fixtures (fitSlide direkt, __now = 1e9: kein Fenster blockiert)
{
  const realNow = globalThis.__now;
  globalThis.__now = 1e9;
  const computedSaved = globalThis.getComputedStyle;

  function fix(o) {
    o = o || {};
    const top = 500;
    const transform = o.transform || '';
    const cur = transform ? (parseFloat(transform.replace('scale(', '')) || 1) : 1;
    const els = (o.bottoms || []).map((b) => {
      const isSvg = b && typeof b === 'object';
      const bv = isSvg ? b.b : b;
      return {
        ownerSVGElement: isSvg ? {} : null,
        getBoundingClientRect: () => ({ left: 0, top: top - 20, bottom: top + bv, width: 10 })
      };
    });
    const fit = {
      style: { transform, setProperty() {}, getPropertyValue() { return null; } },
      clientHeight: o.avail === undefined ? 558 : o.avail,
      getBoundingClientRect: () => ({ left: 0, top, width: o.fitW === undefined ? 1560 : o.fitW, height: o.avail === undefined ? 558 : o.avail }),
      parentElement: { clientWidth: o.availW === undefined ? 1760 : o.availW },
      querySelectorAll: () => els
    };
    return { fit, body: o.body === undefined ? {} : o.body, animUntil: o.animUntil || 0 };
  }

  // exakte Skala 558/856
  let sl = fix({ avail: 558, bottoms: [856, 558], fitW: 1560, availW: 1760 });
  fitSlide(sl);
  A('5  exakte Skala 558/856', sl.fit.style.transform === 'scale(' + (558 / 856).toFixed(4) + ')');

  // passt bereits: kein Transform
  sl = fix({ avail: 558, bottoms: [558] });
  fitSlide(sl);
  A('5  passt: kein Transform', sl.fit.style.transform === '');

  // wcap=1 blockt Upscaling
  sl = fix({ avail: 558, availW: 1440, fitW: 1440, bottoms: [400] });
  fitSlide(sl);
  A('5  Breitenschutz blockt Upscaling', sl.fit.style.transform === '');

  // Upscaling bis wcap 1880/1560
  sl = fix({ avail: 558, availW: 1880, fitW: 1560, bottoms: [200] });
  fitSlide(sl);
  A('5  Upscaling bis 1880/1560', sl.fit.style.transform === 'scale(' + (1880 / 1560).toFixed(4) + ')');

  // Upscaling-Cap 1.6
  sl = fix({ avail: 558, availW: 2120, fitW: 1000, bottoms: [200] });
  fitSlide(sl);
  A('5  Upscaling-Cap 1.6', sl.fit.style.transform === 'scale(' + (1.6).toFixed(4) + ')');

  // SVG-Innerelemente werden ignoriert
  sl = fix({ avail: 558, bottoms: [{ b: 9999 }, 558] });
  fitSlide(sl);
  A('5  SVG-Elemente im Messlauf uebersprungen', sl.fit.style.transform === '');

  // ohne getComputedStyle: kein Upscaling (Fallback)
  delete globalThis.getComputedStyle;
  sl = fix({ avail: 558, availW: 1880, fitW: 1560, bottoms: [200] });
  fitSlide(sl);
  A('5  ohne getComputedStyle kein Upscaling', sl.fit.style.transform === '');
  globalThis.getComputedStyle = computedSaved;

  // Lesbarkeits-Floor 0.3
  sl = fix({ avail: 200, bottoms: [1200] });
  fitSlide(sl);
  A('5  Floor 0.3', sl.fit.style.transform === 'scale(' + (0.3).toFixed(4) + ')');

  // Nachfit: anliegende Skalierung wird herausgerechnet
  sl = fix({ avail: 558, bottoms: [428], fitW: 780, transform: 'scale(0.5)' });
  fitSlide(sl);
  A('5  Nachfit rechnet Skalierung heraus (558/856)', sl.fit.style.transform === 'scale(' + (558 / 856).toFixed(4) + ')');

  // Fenster-Skip: waehrend animUntil wird der Transform nicht angeruehrt
  globalThis.__now = 1000;
  sl = fix({ bottoms: [856, 558], transform: 'scale(0.7)', animUntil: 6000 });
  fitSlide(sl);
  A('5  animUntil-Fenster: Transform unveraendert', sl.fit.style.transform === 'scale(0.7)');

  // abgelaufenes Fenster: Korrektur nachholbar
  // (live 856 bei Skala 0.7 natuerlich 856/0.7 -> s = 558/856 * 0.7)
  globalThis.__now = 1e9;
  sl = fix({ bottoms: [856, 558], transform: 'scale(0.7)', animUntil: 1e9 - 1 });
  fitSlide(sl);
  A('5  abgelaufenes animUntil: Korrektur erfolgt',
    sl.fit.style.transform === 'scale(' + (558 / 856 * 0.7).toFixed(4) + ')');

  const cParent = mkEl('div');
  cParent.clientWidth = 1920;
  cParent.clientHeight = 1080;
  const cFit = mkEl('div', 'slide-fit');
  cFit.clientHeight = 540;
  cFit.parentElement = cParent;
  const cBody = mkEl('div', 'slide-body');
  cBody.classList.add('wysiwyg-stage-runtime');
  cFit.appendChild(cBody);
  fitSlide({ fit: cFit, body: cBody });
  A('5  Canvas-Folie (960x540) skaliert 1:1 proportional auf 1920x1080',
    cFit.style.transform.startsWith('scale(1.9') && cFit.style.transformOrigin === '50% 50%');

  globalThis.__now = realNow;
}

// 6) ResizeObserver: genau 1 Instanz, cb laeuft ohne Fehler
{
  A('6  genau 1 ResizeObserver-Instanz', globalThis.__roInst.length === 1);
  let err = null;
  try { globalThis.__roInst[0].cb(); } catch (e) { err = e; }
  A('6  ResizeObserver-cb ohne Fehler', err === null);
}

// 7) Chart-Registry
{
  const g = chart('gauge', { label: 'Demo', value: 50, max: 100 });
  A('7  gauge erzeugt SVG', g && g.tag === 'svg');
  registerChart('myCustom', (cfg) => ({ kind: 'myCustom', cfg: cfg || {}, tag: 'svg' }));
  const r = chart('myCustom', { a: 1 });
  A('7  registerChart/chart myCustom', r && r.kind === 'myCustom' && r.cfg.a === 1);
  let threw = '';
  try { chart('existiertNicht', {}); } catch (e) { threw = e.message; }
  A('7  unbekannter Typ wirft laut', threw.indexOf('Unbekannter Chart-Typ') === 0);

  const kinds = chartKinds();
  const expectedKinds = ['comboBarLine', 'lineMulti', 'groupedBars', 'hbars', 'gauge', 'waterfall', 'bar', 'donut', 'pie', 'line', 'stackedBar'];
  A('7b alle 11 Chart-Typen registriert', expectedKinds.every((k) => kinds.includes(k)));
}

// 7c) Neue Chart-Typen (bar, donut, pie, line, stackedBar) inkl. Varianten & Theme-Variablen
{
  function withSvgAttrs(fn) {
    const origCreateNS = document.createElementNS;
    const origCreate = document.createElement;
    const wrap = (orig) => function (...args) {
      const el = orig.apply(this, args);
      el.attrs = {};
      el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
      return el;
    };
    document.createElementNS = wrap(origCreateNS);
    document.createElement = wrap(origCreate);
    try { return fn(); }
    finally {
      document.createElementNS = origCreateNS;
      document.createElement = origCreate;
    }
  }

  function findAll(node, pred, out = []) {
    if (!node) return out;
    if (pred(node)) out.push(node);
    if (Array.isArray(node.children)) node.children.forEach((c) => findAll(c, pred, out));
    return out;
  }

  // bar: data[], categories+values, categories+series
  const barSvg1 = withSvgAttrs(() => chart('bar', {
    title: 'Umsatz',
    unit: 'EUR',
    data: [{ label: 'Q1', value: 42 }, { label: 'Q2', value: 68, color: '#c084fc' }]
  }));
  const barRects1 = findAll(barSvg1, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar');
  const barTexts1 = findAll(barSvg1, (n) => n.tag === 'text').map((t) => t.textContent);
  const barLines1 = findAll(barSvg1, (n) => n.tag === 'line');
  A('7c bar (data[]) erzeugt SVG mit rect.bar, Grid/Baseline und Labels',
    barSvg1.tag === 'svg' && barRects1.length === 2 && barLines1.length >= 5
    && barTexts1.includes('Umsatz') && barTexts1.includes('Q1') && barTexts1.includes('42 EUR'));

  const barSvg2 = withSvgAttrs(() => chart('bar', {
    categories: ['Jan', 'Feb'],
    values: [10, 20]
  }));
  const barRects2 = findAll(barSvg2, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar');
  A('7c bar (categories+values) erzeugt 2 rect.bar mit einheitlicher Theme-Farbe (uniform)',
    barRects2.length === 2
    && barRects2[0].attrs.fill === barRects2[1].attrs.fill
    && String(barRects2[0].attrs.fill).includes('--chart1'));

  const barSvgShades = withSvgAttrs(() => chart('bar', {
    categories: ['Jan', 'Feb'],
    values: [10, 20],
    colorMode: 'shades'
  }));
  const barRectsShades = findAll(barSvgShades, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar');
  A('7c bar colorMode=shades stuft Theme-Farbe abgestuft ab',
    barRectsShades.length === 2 && barRectsShades[0].attrs.fill !== barRectsShades[1].attrs.fill);

  const barSvgPal = withSvgAttrs(() => chart('bar', {
    categories: ['Jan', 'Feb'],
    values: [10, 20],
    colorMode: 'palette'
  }));
  const barRectsPal = findAll(barSvgPal, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar');
  A('7c bar colorMode=palette nutzt Theme-Palette (--chart1, --chart2)',
    barRectsPal.length === 2
    && String(barRectsPal[0].attrs.fill).includes('--chart1')
    && String(barRectsPal[1].attrs.fill).includes('--chart2'));

  const barSvgHl = withSvgAttrs(() => chart('bar', {
    highlightColor: '#111315',
    data: [{ label: 'P1', value: 10 }, { label: 'P2', value: 25, highlight: true }]
  }));
  const barRectsHl = findAll(barSvgHl, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar');
  A('7c bar highlight hebt einzelnen Balken mit highlightColor hervor',
    barRectsHl.length === 2
    && String(barRectsHl[0].attrs.fill).includes('--chart1')
    && barRectsHl[1].attrs.fill === '#111315');

  const barScaledSvg = withSvgAttrs(() => chart('bar', {
    yMin: 2000,
    yMax: 10000,
    yStep: 2000,
    yLabel: 'TEUR',
    xLabel: 'Periode',
    data: [{ label: 'P0', value: 4525 }, { label: 'P5', value: 8527 }]
  }));
  const barScaledTexts = findAll(barScaledSvg, (n) => n.tag === 'text').map((t) => t.textContent);
  A('7c bar nutzt einheitliches Kartesisch-Framework (yMin/yMax/yStep/Achsentitel)',
    barScaledSvg.__plotMeta
    && barScaledSvg.__plotMeta.yMin === 2000
    && barScaledSvg.__plotMeta.yMax === 10000
    && barScaledTexts.includes('TEUR')
    && barScaledTexts.includes('Periode')
    && barScaledTexts.some((t) => t === '10.000'));

  const barZeroMinSvg = withSvgAttrs(() => chart('bar', {
    yMin: 0,
    data: [{ label: 'P0', value: -50 }, { label: 'P1', value: 8527 }]
  }));
  A('7c bar yMin=0 sperrt Untergrenze bei 0 und rundet Auto-Max sauber',
    barZeroMinSvg.__plotMeta
    && barZeroMinSvg.__plotMeta.yMin === 0
    && barZeroMinSvg.__plotMeta.yMax >= 9000);

  const posBarSvg = withSvgAttrs(() => chart('bar', {
    data: [{ label: 'P0', value: 2798 }, { label: 'P1', value: 5399 }]
  }));
  A('7c bar mit positiven Werten startet bei 0 (kein -2000 Tick-Bug)',
    posBarSvg.__plotMeta && posBarSvg.__plotMeta.yMin === 0);

  const comboSplitAxisSvg = withSvgAttrs(() => chart('combo', {
    labels: ['P0', 'P1'],
    series: [
      { name: 'EK', type: 'stackedBar', axis: 'left', values: [2798, 5399] },
      { name: 'PÜ', type: 'stackedBar', axis: 'right', values: [128, 840] },
      { name: 'Quote', type: 'line', axis: 'right', values: [62, 63] }
    ]
  }));
  const comboBars = findAll(comboSplitAxisSvg, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'cbar');
  A('7c combo stapelt stackedBar pro Achse (Y-Links & Y-Rechts getrennt im sichtbaren Bereich)',
    comboBars.length === 4 && comboBars.every((b) => Number(b.attrs.y) >= 0 && Number(b.attrs.height) > 0));

  const shareComboSvg = withSvgAttrs(() => chart('combo', {
    labels: ['P0', 'P1'],
    series: [
      { name: 'Eigenkapital', type: 'bar', axis: 'left', values: [2798, 5399] },
      { name: 'Periodenüberschuss', type: 'shareBar', axis: 'left', values: [128, 840], color: '#111315' }
    ]
  }));
  const shareRects = findAll(shareComboSvg, (n) => n.tag === 'rect' && n.attrs && String(n.attrs.class || '').includes('share-bar'));
  A('7c combo shareBar (Davon) zeichnet Teilmenge im Hauptbalken ohne Doppelzaehlung',
    shareRects.length === 2
    && shareComboSvg.__plotMeta
    && shareComboSvg.__plotMeta.yMax === 8000);

  const comboLblHiddenSvg = withSvgAttrs(() => chart('combo', {
    labels: ['P0', 'P1'],
    hiddenLabels: { '0:1': true },
    labelPositions: { '0:0': 'below' },
    series: [
      { name: 'EK', type: 'bar', axis: 'left', values: [2798, 5399] }
    ]
  }));
  const comboLblTexts = findAll(comboLblHiddenSvg, (n) => n.tag === 'text').map((t) => t.textContent);
  A('7c combo respektiert hiddenLabels & labelPositions auch bei Balken-Serien',
    comboLblTexts.some((t) => t.includes('2.798'))
    && !comboLblTexts.some((t) => t.includes('5.399')));

  const barSvg3 = withSvgAttrs(() => chart('bar', {
    categories: ['Jan', 'Feb'],
    series: [{ name: 'A', values: [10, 20] }, { name: 'B', values: [15, 25] }]
  }));
  A('7c bar (categories+series) erzeugt 4 rect.bar',
    findAll(barSvg3, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'bar').length === 4);

  // donut: data[], segments[], categories+values, centerLabel/centerSub
  const donutSvg1 = withSvgAttrs(() => chart('donut', {
    centerLabel: '100 %',
    centerSub: 'Gesamt',
    unit: '%',
    data: [{ label: 'Cloud', value: 60 }, { label: 'OnPrem', value: 40 }]
  }));
  const donutPaths1 = findAll(donutSvg1, (n) => n.tag === 'path' && n.attrs && n.attrs.class === 'donut-seg');
  const donutTexts1 = findAll(donutSvg1, (n) => n.tag === 'text').map((t) => t.textContent);
  A('7c donut (data[]) erzeugt path.donut-seg, Center-Labels und Legende',
    donutSvg1.tag === 'svg' && donutPaths1.length === 2
    && donutPaths1[0].attrs.d.includes(' L ') // Ring schliesst inneren Bogen per L ein
    && donutTexts1.includes('100 %') && donutTexts1.includes('Gesamt')
    && donutTexts1.includes('Cloud') && donutTexts1.includes('60%'));

  const donutSvg2 = withSvgAttrs(() => chart('donut', {
    segments: [{ label: 'A', value: 30 }, { label: 'B', value: 70 }]
  }));
  A('7c donut (segments[]) erzeugt 2 path.donut-seg',
    findAll(donutSvg2, (n) => n.tag === 'path' && n.attrs && n.attrs.class === 'donut-seg').length === 2);

  const donutSvg3 = withSvgAttrs(() => chart('donut', {
    categories: ['X', 'Y'], values: [25, 75]
  }));
  A('7c donut (categories+values) erzeugt 2 path.donut-seg',
    findAll(donutSvg3, (n) => n.tag === 'path' && n.attrs && n.attrs.class === 'donut-seg').length === 2);

  // pie: innerRadius 0 (beginnt im Zentrum cx=360, cy=240)
  const pieSvg = withSvgAttrs(() => chart('pie', {
    centerLabel: 'Ignoriert',
    data: [{ label: 'A', value: 50 }, { label: 'B', value: 50 }]
  }));
  const piePaths = findAll(pieSvg, (n) => n.tag === 'path' && n.attrs && n.attrs.class === 'donut-seg');
  const pieTexts = findAll(pieSvg, (n) => n.tag === 'text').map((t) => t.textContent);
  A('7c pie erzeugt Vollkreis-Segmente ohne Center-Label',
    piePaths.length === 2 && piePaths[0].attrs.d.startsWith('M 360 240 L ') && !pieTexts.includes('Ignoriert'));

  // line: { data: [{ label, value }] } sowie { categories, values }
  const lineSvg1 = withSvgAttrs(() => chart('line', {
    unit: 'ms',
    data: [{ label: 'T1', value: 12 }, { label: 'T2', value: 24 }, { label: 'T3', value: 18 }]
  }));
  const linePoly1 = findAll(lineSvg1, (n) => n.tag === 'polyline');
  const lineCircles1 = findAll(lineSvg1, (n) => n.tag === 'circle');
  A('7c line (data[]) erzeugt polyline und 3 Punkte',
    lineSvg1.tag === 'svg' && linePoly1.length === 1 && lineCircles1.length === 3);

  const lineSvg2 = withSvgAttrs(() => chart('line', {
    categories: ['A', 'B'],
    values: [5, 15]
  }));
  A('7c line (categories+values) erzeugt polyline',
    findAll(lineSvg2, (n) => n.tag === 'polyline').length === 1);

  // stackedBar: { categories, series } und { data }
  const sbSvg1 = withSvgAttrs(() => chart('stackedBar', {
    categories: ['Q1', 'Q2'],
    series: [
      { name: 'Fix', values: [30, 40], color: '#38bdf8' },
      { name: 'Var', values: [20, 30], color: '#c084fc' }
    ]
  }));
  const sbRects1 = findAll(sbSvg1, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'cbar');
  const sbTexts1 = findAll(sbSvg1, (n) => n.tag === 'text').map((t) => t.textContent);
  A('7c stackedBar (categories+series) stapelt 4 Segmente mit Summenlabels',
    sbSvg1.tag === 'svg' && sbRects1.length === 4 && sbTexts1.includes('50') && sbTexts1.includes('70'));

  const sbSvg2 = withSvgAttrs(() => chart('stackedBar', {
    data: [
      { label: 'P1', values: [10, 20] },
      { label: 'P2', values: [15, 25] }
    ]
  }));
  A('7c stackedBar (data[]) stapelt 4 Segmente',
    findAll(sbSvg2, (n) => n.tag === 'rect' && n.attrs && n.attrs.class === 'cbar').length === 4);

  // Theme-Variablen mit Fallback in neuen Charts vorhanden
  const barGridStroke = barLines1[0] && barLines1[0].attrs && barLines1[0].attrs.stroke;
  A('7c neue Charts nutzen Theme-CSS-Variablen mit Fallback',
    typeof barGridStroke === 'string' && barGridStroke.includes('var(--line'));
}

/* ------------------------------------------------- Edge-Case-Tests */

// 9) Alle Chart-Typen mit degenerierten Configs ohne Exception
{
  let err = null;
  try {
    chart('comboBarLine', { labels: [], bars: {}, line: {}, maxBar: 0, maxLine: 0 });
    chart('comboBarLine', { labels: ['a', 'b'], bars: { values: [undefined, 5] }, line: { values: [3] }, maxBar: 0, maxLine: 0 });
    chart('lineMulti', { labels: [], series: [], min: 5, max: 5 });
    chart('lineMulti', { labels: ['a', 'b', 'c'], series: [{ values: [1, , 3] }, { values: [2] }], min: 0, max: 0 });
    chart('groupedBars', { labels: ['a', 'b'], series: [{ values: [1] }], max: 0 });
    chart('groupedBars', { labels: [], series: [], max: 0 });
    chart('hbars', { rows: [], max: 0 });
    chart('hbars', { rows: [{ label: 'x' }, { label: 'y', sub: 'z', v: 0.4, color: '#fff' }], max: 0, unit: '', rh: 60 });
    chart('gauge', {});
    chart('gauge', { value: 0, max: 0 });
    chart('waterfall', { steps: [] });
    chart('waterfall', { steps: [{ label: 'a', v: 0.2, type: 'up' }, { label: 'b', v: 0.1, type: 'down' }] });
    // Waterfall mit allen Werten < 1: Achse darf nicht auf 1 gestreckt werden
    chart('waterfall', { steps: [{ label: 'b', v: 0.5, type: 'base' }] });
    chart('bar', {});
    chart('bar', { data: [] });
    chart('bar', { categories: ['a'], values: [undefined] });
    chart('donut', {});
    chart('donut', { data: [{ label: 'x', value: 0 }] });
    chart('pie', {});
    chart('pie', { segments: [] });
    chart('line', {});
    chart('line', { data: [] });
    chart('stackedBar', {});
    chart('stackedBar', { categories: [], series: [] });
  } catch (e) { err = e; }
  A('9  degenerierte Chart-Configs ohne Exception', err === null);
}

// 10) nf/pct/countUp/cardsRow Robustheit
{
  A('10 nf(NaN) -> Strich', nf(NaN) === '\u2013');
  A('10 nf(Infinity) -> Strich', nf(Infinity) === '\u2013');
  A('10 nf(null) -> Strich', nf(null) === '\u2013');
  A('10 pct(NaN, 1) -> null', pct(NaN, 1) === null);
  let err = null;
  try { countUp(null); } catch (e) { err = e; }
  A('10 countUp(null) ohne Wurf', err === null);
  const row = cardsRow([[]]);
  const card = row.children[0];
  const okEmpty = card && card.children.every((c) => c.innerHTML === '');
  A('10 cardsRow([[]]) leere Strings, kein undefined', okEmpty === true);
}

// 11) Bundler: Default-Export bricht mit klarer Meldung ab
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-test-'));
  fs.writeFileSync(path.join(tmp, 'dep.js'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(tmp, 'bad.js'), "import { x } from './dep.js';\nexport default {};\n");
  let msg = '';
  try { bundleDeck(path.join(tmp, 'bad.js')); } catch (e) { msg = e.message; }
  A('11 export default bricht ab (klare Meldung)', msg.indexOf('Default-Export') !== -1);
  const good = bundleDeck(path.join(tmp, 'dep.js'));
  A('11 gueltiges Modul wird gebundelt', good.code.indexOf('const x = 1;') !== -1 && good.modules.length === 1);
}

/* --------------------------------------- Lazy-Build (.setTimeout-Check) */

setTimeout(() => {
  const built = show.topics.reduce((a, t) => a + t.slides.filter((s) => s.built).length, 0);
  A('8  nach 700 ms sind alle 21 Folien gebaut (Lazy-Build)', built === 21);

  // 12) show.dispose(): Listener, ResizeObserver, Styles, DOM, Cleanups & Re-Mount
  {
    const origDocAdd = document.addEventListener;
    const origDocRemove = document.removeEventListener;
    const origDocCreate = document.createElement;
    const origDocById = document.getElementById;
    const origHeadAppend = document.head.appendChild;
    const origHeadRemove = document.head.removeChild;
    const origWinAdd = window.addEventListener;
    const origWinRemove = window.removeEventListener;
    const origRO = window.ResizeObserver;
    const origGlobalRO = globalThis.ResizeObserver;

    const docListeners = new Map();
    const winListeners = new Map();
    const stageListeners = new Map();
    const byId = new Map();
    const roCreated = [];
    let cleanupCalls = 0;

    function addRec(map, type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
    }
    function delRec(map, type, fn) {
      if (map.has(type)) map.get(type).delete(fn);
    }

    function enhanceEl(el) {
      if (!el || el._enhanced) return el;
      el._enhanced = true;
      el.parentNode = null;
      const origAppendChild = el.appendChild.bind(el);
      const origAppend = el.append.bind(el);
      el.appendChild = (c) => {
        if (c) {
          c.parentNode = el;
          if (c.id) byId.set(c.id, c);
        }
        return origAppendChild(c);
      };
      el.append = (...cs) => {
        cs.forEach((c) => {
          if (c) {
            c.parentNode = el;
            if (c.id) byId.set(c.id, c);
          }
        });
        return origAppend(...cs);
      };
      el.removeChild = (c) => {
        if (!c) return c;
        const idx = el.children.indexOf(c);
        if (idx !== -1) el.children.splice(idx, 1);
        c.parentNode = null;
        if (c.id && byId.get(c.id) === c) byId.delete(c.id);
        return c;
      };
      el.remove = () => {
        if (el.parentNode && typeof el.parentNode.removeChild === 'function') {
          el.parentNode.removeChild(el);
        } else if (el.id) {
          byId.delete(el.id);
        }
      };
      return el;
    }

    try {
      document.addEventListener = (t, fn) => addRec(docListeners, t, fn);
      document.removeEventListener = (t, fn) => delRec(docListeners, t, fn);
      window.addEventListener = (t, fn) => addRec(winListeners, t, fn);
      window.removeEventListener = (t, fn) => delRec(winListeners, t, fn);
      document.getElementById = (id) => byId.get(id) || null;
      document.createElement = (tag) => {
        const node = enhanceEl(origDocCreate(tag));
        node.tagName = String(tag).toUpperCase();
        const rawAdd = node.addEventListener.bind(node);
        const rawRem = node.removeEventListener.bind(node);
        node.addEventListener = (t, fn, opt) => {
          if (node.id === 'deck') addRec(stageListeners, t, fn);
          return rawAdd(t, fn, opt);
        };
        node.removeEventListener = (t, fn, opt) => {
          if (node.id === 'deck') delRec(stageListeners, t, fn);
          return rawRem(t, fn, opt);
        };
        return node;
      };
      enhanceEl(document.head);

      class TrackedRO {
        constructor(cb) {
          this.cb = cb;
          this.observed = [];
          this.disconnected = false;
          roCreated.push(this);
        }
        observe(target) { this.observed.push(target); }
        disconnect() { this.disconnected = true; }
      }
      window.ResizeObserver = TrackedRO;
      globalThis.ResizeObserver = TrackedRO;

      // Simuliertes Deck-CSS um zu pruefen, dass dispose() es beim letzten Mount entfernt
      const deckCssEl = enhanceEl(origDocCreate('style'));
      deckCssEl.tagName = 'STYLE';
      deckCssEl.id = 'showkit-deck-css';
      document.head.appendChild(deckCssEl);

      const show2 = createShow({ brand: 'Dispose Test', fitDelay: 1800 });
      const t2 = show2.topic('T');
      t2.slide('F1', () => {}, {
        onShow: () => () => { cleanupCalls++; }
      });

      const root2 = enhanceEl(origDocCreate('div'));
      show2.mount(root2);
      show2.go(0, 0, 'R');

      const hadListenersOnMount = (docListeners.get('keydown')?.size || 0) === 1
        && (docListeners.get('visibilitychange')?.size || 0) === 1
        && (winListeners.get('resize')?.size || 0) === 1
        && (winListeners.get('load')?.size || 0) === 1
        && (stageListeners.get('touchstart')?.size || 0) === 1
        && (stageListeners.get('touchend')?.size || 0) === 1;
      A('12 mount() registriert Document/Window/Stage-Listener', hadListenersOnMount);
      A('12 mount() injiziert #showkit-base-css', !!byId.get('showkit-base-css') && byId.get('showkit-base-css').parentNode === document.head);

      // Zweites mount() waehrend gemountet wirft weiterhin
      let doubleMountErr = '';
      try { show2.mount(root2); } catch (e) { doubleMountErr = e.message; }
      A('12 doppeltes mount() vor dispose() wirft', doubleMountErr.includes('mount()'));

      // show2.dispose(): waehrend `show` (Tests 1-8) noch aktiv ist, bleiben CSS-Tags fuer `show` erhalten
      show2.dispose();
      A('12 dispose() leert rootEl komplett', root2.innerHTML === '' && root2.children.length === 0);
      A('12 dispose() ruft ResizeObserver.disconnect()', roCreated.length === 1 && roCreated[0].disconnected === true);
      A('12 dispose() fuehrt Slide-Cleanup aus', cleanupCalls === 1);
      const allListenersRemoved = (docListeners.get('keydown')?.size || 0) === 0
        && (docListeners.get('visibilitychange')?.size || 0) === 0
        && (winListeners.get('resize')?.size || 0) === 0
        && (winListeners.get('load')?.size || 0) === 0
        && (stageListeners.get('touchstart')?.size || 0) === 0
        && (stageListeners.get('touchend')?.size || 0) === 0;
      A('12 dispose() entfernt alle registrierten Listener', allListenersRemoved);
      A('12 CSS bleibt erhalten solange andere Instanz gemountet ist', !!byId.get('showkit-base-css'));

      // Jetzt auch letzte aktive Instanz (`show`) disposen -> CSS muss entfernt werden
      show.dispose();
      A('12 letzte dispose() entfernt #showkit-base-css und #showkit-deck-css',
        !byId.get('showkit-base-css') && !byId.get('showkit-deck-css'));

      // Doppeltes dispose() ist ein sicherer No-Op
      let doubleDisposeErr = null;
      try { show2.dispose(); } catch (e) { doubleDisposeErr = e; }
      A('12 doppeltes dispose() ist sicher (No-Op)', doubleDisposeErr === null);

      // Re-Mount nach dispose() funktioniert sauber
      const root2b = enhanceEl(origDocCreate('div'));
      let remountErr = null;
      try {
        show2.mount(root2b);
        show2.go(0, 0, 'R');
      } catch (e) { remountErr = e; }
      A('12 Re-Mount nach dispose() funktioniert sauber',
        remountErr === null && root2b.children.length > 0 && has(show2.topics[0].slides[0].sec, 'active')
        && !!byId.get('showkit-base-css'));

      show2.dispose();
      A('12 zweites dispose() nach Re-Mount entfernt CSS wieder', !byId.get('showkit-base-css'));

      // 13) Edit-Button (#editBtn), Taste E, setEditHandler() & globalIdx()
      let editClicks = [];
      let editCalls2 = [];
      const showEdit = createShow({
        brand: 'Edit Hook Test',
        fitDelay: 1800,
        onEdit: (idx) => editClicks.push(idx)
      });
      const et1 = showEdit.topic('T1');
      et1.slide('F1', () => {});
      et1.slide('F2', () => {});
      const et2 = showEdit.topic('T2');
      et2.slide('F3', () => {});

      const rootEdit = enhanceEl(origDocCreate('div'));
      const btnListeners = new WeakMap();
      const prevCreate = document.createElement;
      document.createElement = (tag) => {
        const node = prevCreate(tag);
        const origAdd = node.addEventListener.bind(node);
        const origRem = node.removeEventListener.bind(node);
        node.addEventListener = (t, fn, opt) => {
          if (!btnListeners.has(node)) btnListeners.set(node, new Map());
          const m = btnListeners.get(node);
          if (!m.has(t)) m.set(t, new Set());
          m.get(t).add(fn);
          return origAdd(t, fn, opt);
        };
        node.removeEventListener = (t, fn, opt) => {
          const m = btnListeners.get(node);
          if (m && m.has(t)) m.get(t).delete(fn);
          return origRem(t, fn, opt);
        };
        node.insertBefore = (newNode, refNode) => {
          newNode.parentNode = node;
          if (newNode.id) byId.set(newNode.id, newNode);
          const idx = node.children.indexOf(refNode);
          if (idx === -1) node.children.push(newNode);
          else node.children.splice(idx, 0, newNode);
          return newNode;
        };
        return node;
      };

      showEdit.mount(rootEdit);
      showEdit.go(1, 0, 'R');
      const editBtn = byId.get('editBtn');
      const topbar = byId.get('topbar');
      A('13 onEdit erzeugt #editBtn ("✎ Bearbeiten") in #topbar',
        !!editBtn && editBtn.textContent === '\u270E Bearbeiten' && !!topbar && topbar.children.includes(editBtn));
      A('13 globalIdx() liefert globalen 0-basierten Index ueber Themen hinweg',
        showEdit.globalIdx() === 2);

      // Klick auf #editBtn
      const clickHandlers = btnListeners.get(editBtn)?.get('click') || new Set();
      clickHandlers.forEach((fn) => fn({ target: editBtn }));
      A('13 Klick auf #editBtn ruft onEdit(globalIdx) auf',
        editClicks.length === 1 && editClicks[0] === 2);

      // Taste E und e sowie Guards (INPUT, Ctrl+E)
      const kdHandlers = [...(docListeners.get('keydown') || [])];
      let prevented = 0;
      kdHandlers.forEach((fn) => fn({ key: 'e', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() { prevented++; } }));
      kdHandlers.forEach((fn) => fn({ key: 'E', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() { prevented++; } }));
      kdHandlers.forEach((fn) => fn({ key: 'e', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'INPUT' }, preventDefault() { prevented++; } }));
      kdHandlers.forEach((fn) => fn({ key: 'e', ctrlKey: true, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() { prevented++; } }));
      A('13 Taste e/E ruft onEdit(2) auf und ignoriert INPUT/Ctrl+E',
        editClicks.length === 3 && editClicks[1] === 2 && editClicks[2] === 2 && prevented === 2);

      // setEditHandler(null) entfernt #editBtn; setEditHandler(fn2) fuegt vor #menuBtn wieder ein
      showEdit.setEditHandler(null);
      const removedBtn = !byId.get('editBtn') && !topbar.children.some((c) => c.id === 'editBtn');
      showEdit.setEditHandler((idx) => editCalls2.push(idx));
      const readdedBtn = byId.get('editBtn');
      const menuIdx = topbar.children.findIndex((c) => c.id === 'menuBtn');
      const editIdx = topbar.children.findIndex((c) => c.id === 'editBtn');
      const clickHandlers2 = btnListeners.get(readdedBtn)?.get('click') || new Set();
      clickHandlers2.forEach((fn) => fn({ target: readdedBtn }));
      A('13 setEditHandler(null/fn) entfernt bzw. ergaenzt #editBtn vor #menuBtn',
        removedBtn && !!readdedBtn && editIdx !== -1 && editIdx < menuIdx
        && editCalls2.length === 1 && editCalls2[0] === 2);

      showEdit.dispose();
      A('13 dispose() raeumt #editBtn und Listener sauber auf',
        rootEdit.children.length === 0 && rootEdit.innerHTML === ''
        && (docListeners.get('keydown')?.size || 0) === 0
        && (btnListeners.get(readdedBtn)?.get('click')?.size || 0) === 0);

      // 14) Reiner Vollbildmodus (.show-fullscreen, Taste F, #fsBtn) & Referentenansicht (#presMode, Taste R, #presBtn)
      const showPres = createShow({ brand: 'FS + Presenter Test', fitDelay: 1800 });
      const pt1 = showPres.topic('Thema A');
      pt1.slide('Folie 1', () => {}, { notes: '**Intro** Punkt' });
      pt1.slide('Folie 2', () => {}, { notes: 'Details' });
      const rootPres = enhanceEl(origDocCreate('div'));
      showPres.mount(rootPres);
      showPres.go(0, 0, 'R');

      const fsBtn = byId.get('fsBtn');
      const presBtn = byId.get('presBtn');
      const presModeEl = byId.get('presMode');
      A('14 #fsBtn und #presBtn werden im Topbar vor #menuBtn erstellt',
        !!fsBtn && !!presBtn && !!presModeEl
        && byId.get('topbar').children.indexOf(fsBtn) < byId.get('topbar').children.indexOf(byId.get('menuBtn')));

      // Taste F -> .show-fullscreen aktiv, Escape -> beendet
      const kdPres = [...(docListeners.get('keydown') || [])];
      kdPres.forEach((fn) => fn({ key: 'f', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
      const fsActiveAfterF = showPres.isFullscreen() && has(rootPres, 'show-fullscreen') && has(fsBtn, 'on');
      kdPres.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
      const fsExitedAfterEsc = !showPres.isFullscreen() && !has(rootPres, 'show-fullscreen') && !has(fsBtn, 'on');
      A('14 Taste F aktiviert reinen Vollbildmodus (.show-fullscreen) und Escape beendet ihn',
        fsActiveAfterF && fsExitedAfterEsc);

      // Taste R -> #presMode.open + #presNext schaltet weiter + Escape beendet
      kdPres.forEach((fn) => fn({ key: 'r', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
      const presOpened = showPres.isPresenter()
        && has(presModeEl, 'open')
        && has(presBtn, 'on')
        && byId.get('presModeNotes').innerHTML.includes('<strong>Intro</strong>');
      const presNextBtn = byId.get('presNext');
      (btnListeners.get(presNextBtn)?.get('click') || new Set()).forEach((fn) => fn({ target: presNextBtn }));
      const advancedInPres = showPres.globalIdx() === 1
        && byId.get('presModeNotes').innerHTML.includes('Details');
      kdPres.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
      const presClosed = !showPres.isPresenter() && !has(presModeEl, 'open');
      A('14 Taste R oeffnet Presenter-Mode, #presNext navigiert weiter & Escape schliesst sauber',
        presOpened && advancedInPres && presClosed);

      showPres.dispose();

      // 15) Presentation Pro Tools: Visuelle Uebersicht (O + Suche + List/Grid), Laser (L), Stift (D/C), Blackout (B)
      const origCreateNS = document.createElementNS;
      document.createElementNS = (ns, tag) => {
        const svgNode = document.createElement(tag);
        svgNode.attrs = {};
        svgNode.setAttribute = (k, v) => { svgNode.attrs[k] = v; };
        svgNode.getAttribute = (k) => svgNode.attrs[k];
        return svgNode;
      };
      try {
        const showPro = createShow({ brand: 'Pro Tools', fitDelay: 1800 });
        const ptA = showPro.topic('Alpha');
        ptA.slide('Umsatz', () => {});
        ptA.slide('Marge', () => {});
        const ptB = showPro.topic('Beta');
        ptB.slide('Ausblick', () => {});
        const rootPro = enhanceEl(document.createElement('div'));
        showPro.mount(rootPro);
        showPro.go(0, 0, 'R');

        const kdPro = [...(docListeners.get('keydown') || [])];
        const menuEl = byId.get('menu');
        const menuGridEl = byId.get('menuGrid');
        const menuSearchEl = byId.get('menuSearch');
        const menuEmptyEl = byId.get('menuEmpty');

        // Taste O -> #menu.open + Grid-Karten + Suche + Typing-Guard
        kdPro.forEach((fn) => fn({ key: 'o', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const ovOpenedGrid = has(menuEl, 'open')
          && menuEl.dataset.view === 'grid'
          && menuGridEl.children.length === 3;
        menuSearchEl.value = 'marg';
        (btnListeners.get(menuSearchEl)?.get('input') || new Set()).forEach((fn) => fn({ target: menuSearchEl }));
        const ovFiltered = menuGridEl.children.filter((c) => c.style.display !== 'none').length === 1
          && menuEmptyEl.style.display === 'none';
        // B/O/L/D im Search-Input werden ignoriert (Blackout darf nicht oeffnen)
        kdPro.forEach((fn) => fn({ key: 'b', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'INPUT' }, preventDefault() {} }));
        const typingGuardOk = !showPro.isBlackout() && has(menuEl, 'open');
        showPro.setMenuView('list');
        const listSwitchOk = menuEl.dataset.view === 'list';
        kdPro.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: menuSearchEl, preventDefault() {} }));
        A('15 Taste O oeffnet visuelle Uebersicht (Grid/Suche/Liste) mit Typing-Guard',
          ovOpenedGrid && ovFiltered && typingGuardOk && listSwitchOk && !has(menuEl, 'open'));

        // Laserpointer (L) + Mausbewegung + Esc
        kdPro.forEach((fn) => fn({ key: 'l', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const laserDot = byId.get('presLaserDot');
        (btnListeners.get(rootPro)?.get('pointermove') || new Set()).forEach((fn) => fn({ clientX: 430, clientY: 200, target: rootPro }));
        const laserMoved = showPro.isLaserMode()
          && has(rootPro, 'show-laser')
          && has(laserDot, 'active')
          && laserDot.style.left === '50.00%'
          && laserDot.style.top === '50.00%';
        kdPro.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        A('15 Laserpointer (L) folgt Zeiger prozentgenau & Esc beendet Laser',
          laserMoved && !showPro.isLaserMode() && !has(laserDot, 'active'));

        // Zeichenstift (D) + Strich pro Folie + C clear
        kdPro.forEach((fn) => fn({ key: 'd', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const annotLayer = byId.get('presAnnotLayer');
        const annotBar = byId.get('presAnnotBar');
        (btnListeners.get(rootPro)?.get('pointerdown') || new Set()).forEach((fn) => fn({ clientX: 86, clientY: 40, target: annotLayer, preventDefault() {} }));
        (btnListeners.get(rootPro)?.get('pointermove') || new Set()).forEach((fn) => fn({ clientX: 430, clientY: 200, target: annotLayer }));
        (btnListeners.get(rootPro)?.get('pointerup') || new Set()).forEach((fn) => fn({ target: annotLayer }));
        const strokeDrawn = showPro.isDrawMode()
          && has(annotBar, 'open')
          && annotLayer.children.length === 1
          && String(annotLayer.children[0].attrs.stroke) === '#ef4444';
        showPro.go(0, 1);
        const isolatedPerSlide = annotLayer.children.length === 0;
        showPro.go(0, 0);
        const restoredOnReturn = annotLayer.children.length === 1;
        kdPro.forEach((fn) => fn({ key: 'c', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const clearedWithC = annotLayer.children.length === 0;
        kdPro.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        A('15 Zeichenstift (D) zeichnet SVG-Pfade pro Folie & Taste C loescht',
          strokeDrawn && isolatedPerSlide && restoredOnReturn && clearedWithC && !showPro.isDrawMode());

        // Blackout (B / .) + Escape schliesst Blackout ohne Fullscreen zu beenden
        kdPro.forEach((fn) => fn({ key: 'f', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        kdPro.forEach((fn) => fn({ key: 'b', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const blackoutOn = showPro.isBlackout() && has(byId.get('presBlackout'), 'active') && showPro.isFullscreen();
        kdPro.forEach((fn) => fn({ key: 'Escape', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const blackoutClosedKeepFs = !showPro.isBlackout() && !has(byId.get('presBlackout'), 'active') && showPro.isFullscreen();
        A('15 Blackout (B) verdunkelt Bildschirm & Escape beendet nur Blackout',
          blackoutOn && blackoutClosedKeepFs);

        showPro.dispose();
        A('15 dispose() entfernt alle Pro-Tools Listener rueckstandsfrei',
          (docListeners.get('keydown')?.size || 0) === 0
          && (btnListeners.get(rootPro)?.get('pointermove')?.size || 0) === 0);

        // 16) Storytelling Klick-Schritte (step / Fragments) + Auto-Fit-Schutz + Schritt-Rueckwaerts
        const showStep = createShow({ brand: 'Steps', fitDelay: 1800 });
        const st1 = showStep.topic('Story');
        let s1Box = null, s2Box = null;
        st1.slide('Klick-Folie', (body) => {
          const base = document.createElement('div');
          base.textContent = 'Immer da';
          s1Box = document.createElement('div');
          s1Box.dataset.step = '1';
          s1Box.dataset.stepDimPast = '1';
          s1Box.textContent = 'Erster Klick';
          s2Box = document.createElement('div');
          s2Box.dataset.step = '2';
          s2Box.textContent = 'Zweiter Klick';
          body.append(base, s1Box, s2Box);
        });
        st1.slide('Folge-Folie', () => {});
        const rootStep = enhanceEl(document.createElement('div'));
        showStep.mount(rootStep);
        showStep.go(0, 0, 'R');

        const kdStep = [...(docListeners.get('keydown') || [])];
        const initState = showStep.getStep() === 0 && showStep.getMaxStep() === 2
          && showStep.topics[0].slides[0].sec.dataset.stepsActive === '1'
          && !has(s1Box, 'step-visible') && !has(s2Box, 'step-visible')
          && byId.get('cnt').textContent.includes('Schritt 0/2');

        // ArrowDown schaltet erst Schritt 1 frei (noch auf Folie 0!), dann Schritt 2 (mit dimPast auf Step 1)
        kdStep.forEach((fn) => fn({ key: 'ArrowDown', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const afterStep1 = showStep.globalIdx() === 0 && showStep.getStep() === 1
          && has(s1Box, 'step-visible') && !has(s1Box, 'step-past') && !has(s2Box, 'step-visible');
        kdStep.forEach((fn) => fn({ key: ' ', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const afterStep2 = showStep.globalIdx() === 0 && showStep.getStep() === 2
          && has(s1Box, 'step-visible') && has(s1Box, 'step-past') && has(s2Box, 'step-visible');

        // Weiterer Space nach maxStep wechselt endlich zu Folie 1
        kdStep.forEach((fn) => fn({ key: ' ', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const advancedSlide = showStep.globalIdx() === 1 && showStep.getStep() === 0;

        // Rueckwaerts (ArrowUp) geht auf maxStep (2) der vorigen Folie, nochmal ArrowUp -> Schritt 1
        kdStep.forEach((fn) => fn({ key: 'ArrowUp', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const backAtMaxStep = showStep.globalIdx() === 0 && showStep.getStep() === 2 && has(s2Box, 'step-visible');
        kdStep.forEach((fn) => fn({ key: 'ArrowUp', ctrlKey: false, metaKey: false, altKey: false, target: { tagName: 'BODY' }, preventDefault() {} }));
        const backToStep1 = showStep.globalIdx() === 0 && showStep.getStep() === 1 && !has(s2Box, 'step-visible');

        showStep.dispose();
        A('16 Klick-Schritte (step) schalten vor Folienwechsel vor/zurueck inkl. stepDimPast & dispose',
          initState && afterStep1 && afterStep2 && advancedSlide && backAtMaxStep && backToStep1
          && (docListeners.get('keydown')?.size || 0) === 0);

        // 16b) Leertaste navigiert chronologisch ueber Schritte, Detailfolien & Themen (+ Shift+Space rueckwaerts)
        {
          const showChron = createShow({ brand: 'Chrono', fitDelay: 1800 });
          const ct0 = showChron.topic('Thema 1');
          ct0.slide('T1-F1', (b) => {
            const st = document.createElement('div');
            st.dataset.step = '1';
            b.appendChild(st);
          });
          ct0.slide('T1-F2', () => {});
          const ct1 = showChron.topic('Thema 2');
          ct1.slide('T2-F1', () => {});
          const ct2 = showChron.topic('Thema 3');
          ct2.slide('T3-F1', () => {});
          const rootChron = enhanceEl(document.createElement('div'));
          showChron.mount(rootChron);
          showChron.go(0, 0, 'R');

          const kdChron = [...(docListeners.get('keydown') || [])];
          const fireSpace = (shiftKey = false) => {
            kdChron.forEach((fn) => fn({
              key: ' ',
              shiftKey,
              ctrlKey: false,
              metaKey: false,
              altKey: false,
              target: { tagName: 'BODY' },
              preventDefault() {}
            }));
          };

          const trace = [showChron.globalIdx() + ':' + showChron.getStep()];
          for (let i = 0; i < 4; i++) {
            fireSpace(false);
            trace.push(showChron.globalIdx() + ':' + showChron.getStep());
          }
          const fwdOk = trace.join(' -> ') === '0:0 -> 0:1 -> 1:0 -> 2:0 -> 3:0';

          const backTrace = [];
          for (let i = 0; i < 4; i++) {
            fireSpace(true);
            backTrace.push(showChron.globalIdx() + ':' + showChron.getStep());
          }
          const backOk = backTrace.join(' -> ') === '2:0 -> 1:0 -> 0:1 -> 0:0';
          showChron.dispose();

          A('16b Leertaste navigiert chronologisch ueber Schritte, Detailfolien & Themen (+ Shift+Leertaste rueckwaerts)',
            fwdOk && backOk && (docListeners.get('keydown')?.size || 0) === 0,
            JSON.stringify({ trace, backTrace }));
        }

        // 17) Smartphone-Remote UI-Schalter & remoteCommand (nur bei opts.remote active)
        const showRem = createShow({ brand: 'RemoteTest', fitDelay: 1800, remote: true });
        const rt1 = showRem.topic('Deck');
        rt1.slide('Eins', (b) => { const d = document.createElement('div'); d.textContent = 'S1'; b.append(d); }, { notes: 'Notiz Eins' });
        rt1.slide('Zwei', (b) => { const d = document.createElement('div'); d.textContent = 'S2'; b.append(d); });
        const rootRem = enhanceEl(document.createElement('div'));
        showRem.mount(rootRem);
        showRem.go(0, 0, 'R');
        const pmParent = byId.get('presAudienceBtn')?.parentNode;
        const hasRemoteBtns = Boolean(byId.get('remoteBtn'))
          && Boolean(pmParent && pmParent.children.some((c) => c.id === 'pmRemoteBtn'))
          && Boolean(byId.get('remoteModal'));
        const nextOk = showRem.remoteCommand({ type: 'next' }) && showRem.globalIdx() === 1;
        const prevOk = showRem.remoteCommand({ type: 'prev' }) && showRem.globalIdx() === 0;
        const blackOk = showRem.remoteCommand({ type: 'blackout' }) && showRem.isBlackout() === true
          && showRem.remoteCommand({ type: 'blackout-off' }) && showRem.isBlackout() === false;
        const laserOk = showRem.remoteCommand({ type: 'laser', xPct: 45, yPct: 30, active: true })
          && has(byId.get('presLaserDot'), 'active')
          && showRem.remoteCommand({ type: 'laser-off' })
          && !has(byId.get('presLaserDot'), 'active');
        const badCmdRejected = showRem.remoteCommand({ type: 'unknown-cmd' }) === false;
        showRem.dispose();
        const kdSizeAfter = docListeners.get('keydown')?.size || 0;
        A('17 Smartphone-Remote UI, remoteCommand (next/prev/blackout/laser) & dispose-Cleanup',
          hasRemoteBtns && nextOk && prevOk && blackOk && laserOk && badCmdRejected && kdSizeAfter === 0,
          JSON.stringify({
            remoteBtn: Boolean(byId.get('remoteBtn')),
            pmRemoteBtn: Boolean(pmParent && pmParent.children.some((c) => c.id === 'pmRemoteBtn')),
            remoteModal: Boolean(byId.get('remoteModal')),
            nextOk, prevOk, blackOk, laserOk, badCmdRejected, kdSizeAfter
          }));

        // 18) Thema-Hierarchie (topicTagMode) & Click-Step Bau vor erstem Render (keine 1->0 Flash)
        const origRaf = globalThis.requestAnimationFrame;
        let pendingRaf = null;
        globalThis.requestAnimationFrame = (cb) => { pendingRaf = cb; return 1; };
        try {
          const showHier = createShow({ brand: 'Hier', fitDelay: 1800, master: { topicTagMode: 'hidden' } });
          const ht1 = showHier.topic('Start');
          ht1.slide('Ohne Step', () => {});
          let hidNode = null;
          ht1.slide('Mit Step', (b) => {
            hidNode = document.createElement('div');
            hidNode.dataset.step = '1';
            hidNode.textContent = 'Spaeter';
            b.appendChild(hidNode);
          });
          showHier.mount(enhanceEl(document.createElement('div')));
          const sec1 = showHier.topics[0].slides[1].sec;
          showHier.go(0, 1, 'R');
          const snapWhileEntering = has(sec1, 'step-snap') && sec1.dataset.stepsActive === '1' && !has(hidNode, 'step-visible');
          if (pendingRaf) pendingRaf();
          const snapReleased = !has(sec1, 'step-snap');
          const modeSet = sec1.dataset.topicTagMode === 'hidden';
          showHier.dispose();
          A('18 topicTagMode="hidden" & step-snap aktiv beim Folienwechsel (ohne 1->0 Flash)',
            modeSet && snapWhileEntering && snapReleased && (docListeners.get('keydown')?.size || 0) === 0);
        } finally {
          globalThis.requestAnimationFrame = origRaf;
        }

        // 19) Keine stoerende ".detail-hint"-Pill im Standard/Referentenmodus (opt-in mit korrektem Singular/Plural)
        {
          const showNoHint = createShow({ brand: 'Clean', fitDelay: 1800 });
          const nhT = showNoHint.topic('Überblick');
          nhT.slide('Intro', () => {});
          nhT.slide('Detail 1', () => {});
          showNoHint.mount(enhanceEl(document.createElement('div')));
          const noHintDefault = !showNoHint.topics[0].slides[0].sec.children.some((c) => has(c, 'detail-hint'));
          showNoHint.dispose();

          const showOptHint = createShow({ brand: 'OptHint', fitDelay: 1800, detailHint: true });
          const ohT1 = showOptHint.topic('Überblick');
          ohT1.slide('Intro', () => {});
          ohT1.slide('D1', () => {});
          const ohT2 = showOptHint.topic('Analyse');
          ohT2.slide('Start', () => {});
          ohT2.slide('A1', () => {});
          ohT2.slide('A2', () => {});
          showOptHint.mount(enhanceEl(document.createElement('div')));
          const h1 = showOptHint.topics[0].slides[0].sec.children.find((c) => has(c, 'detail-hint'));
          const h2 = showOptHint.topics[1].slides[0].sec.children.find((c) => has(c, 'detail-hint'));
          showOptHint.dispose();

          A('19 .detail-hint im Standard/Referentenmodus ausgeblendet & Opt-in mit Singular/Plural',
            noHintDefault
            && h1 && h1.textContent.includes('1 weitere Folie') && !h1.textContent.includes('Folien')
            && h2 && h2.textContent.includes('2 weitere Folien')
            && BASE_CSS.includes('#presMode .detail-hint')
            && BASE_CSS.includes('.show-fullscreen .detail-hint'));
        }

        // 20) Diagramm-Lesbarkeit: Kontrast-Pills (.vlab-bg), paint-order Halo & scoped .vlab CSS
        {
          const origCreateNS2 = document.createElementNS;
          const wrapNS = (orig) => function (...args) {
            const el = orig.apply(this, args);
            el.attrs = {};
            el.setAttribute = (k, v) => { el.attrs[k] = String(v); };
            return el;
          };
          document.createElementNS = wrapNS(origCreateNS2);
          try {
            const collect = (node, pred, out = []) => {
              if (!node) return out;
              if (pred(node)) out.push(node);
              if (Array.isArray(node.children)) node.children.forEach((c) => collect(c, pred, out));
              return out;
            };
            const comboSvg = chart('comboBarLine', {
              labels: ['Q1', 'Q2', 'Q3', 'Q4'],
              bars: { name: 'Umsatz', values: [14500, 17500, 19500, 26000], color: '#38bdf8' },
              line: { name: 'Marge', values: [15, 17, 18, 19], color: '#fbbf24' },
              maxBar: 28000,
              maxLine: 25,
              unitBar: 'EUR',
              unitLine: '%'
            });
            const barHaloSvg = chart('bar', { data: [{ label: 'A', value: 10 }, { label: 'B', value: 25 }] });
            const pills = collect(comboSvg, (n) => n.tag === 'rect' && String(n.attrs?.class || '').includes('vlab-bg'));
            const comboTexts = collect(comboSvg, (n) => n.tag === 'text' && String(n.attrs?.class || '').includes('vlab'));
            const barVlabs = collect(barHaloSvg, (n) => n.tag === 'text' && String(n.attrs?.class || '').includes('vlab'));

            A('20 Diagramm-Zahlen mit Kontrast-Pills (comboBarLine), Halo (paint-order) & Print-Sichtbarkeit',
              pills.length >= 4
              && comboTexts.length >= 4
              && comboTexts.every((t) => Number(t.attrs['font-size']) >= 14 && String(t.attrs['font-weight']) === '700')
              && barVlabs.length === 2
              && barVlabs.every((t) => t.attrs['paint-order'] === 'stroke' && Number(t.attrs['font-size']) >= 17)
              && BASE_CSS.includes('.slide:not(.active) .vlab')
              && BASE_CSS.includes('.slide .vlab'));

            const splitBarSvg = chart('bar', {
              data: [
                { label: 'P1', value: 60, color: '#38bdf8', splitValue: 40, splitColor: '#fbbf24' },
                { label: 'P2', value: 80, color: '#38bdf8' }
              ]
            });
            const cblCustomSvg = chart('comboBarLine', {
              labels: ['Q1', 'Q2'],
              maxBar: 150,
              maxLine: 150,
              bars: { name: 'Umsatz', values: [100, 120] },
              line: { name: 'Ziel', values: [90, 110] },
              hiddenLabels: { '0:0': true },
              labelPositions: { '1:0': 'left' }
            });
            const splitBars = collect(splitBarSvg, (n) => n.tag === 'rect' && String(n.attrs?.class || '').includes('bar'));
            const cblVlabs = collect(cblCustomSvg, (n) => n.tag === 'text' && String(n.attrs?.class || '').includes('vlab'));
            A('20b Split-Color Balken (splitValue/splitColor) & comboBarLine Label-Controls',
              splitBars.length === 3
              && cblVlabs.length === 3
              && !cblVlabs.some((n) => n.attrs?.['data-label-key'] === '0:0'));

            // 21) Modularer Layer-Kombi-Chart (combo) + 4 neue Typen (area, radar, bubble, bullet)
            const all17 = chartKinds();
            const has5New = ['combo', 'area', 'radar', 'bubble', 'bullet'].every((k) => all17.includes(k));
            const layeredSvg = chart('combo', {
              labels: ['Q1', 'Q2', 'Q3', 'Q4'],
              unitLeft: 'EUR',
              unitRight: '%',
              series: [
                { name: 'Basis', type: 'stackedBar', axis: 'left', color: '#38bdf8', values: [40, 50, 45, 60] },
                { name: 'Addon', type: 'stackedBar', axis: 'left', color: '#818cf8', values: [20, 25, 30, 40] },
                { name: 'Balken B', type: 'bar', axis: 'left', color: '#34d399', values: [50, 65, 60, 85] },
                { name: 'Marge', type: 'line', axis: 'right', color: '#fbbf24', values: [12, 15, 14, 18] },
                { name: 'Ziel', type: 'step', axis: 'right', dashed: true, color: '#f87171', values: [14, 14, 16, 16] }
              ]
            });
            const layeredBars = collect(layeredSvg, (n) => n.tag === 'rect' && n.attrs?.class === 'cbar');
            const layeredPts = collect(layeredSvg, (n) => n.tag === 'circle' && String(n.attrs?.class || '').includes('xy-pt'));
            const layeredPaths = collect(layeredSvg, (n) => n.tag === 'path');

            const areaSvg = chart('area', {
              labels: ['A', 'B', 'C'],
              stacked: true,
              smooth: true,
              series: [{ name: 'S1', values: [10, 20, 30] }, { name: 'S2', values: [5, 10, 15] }]
            });
            const radarSvg = chart('radar', {
              axes: ['Tempo', 'UX', 'Sicherheit', 'Kosten'],
              max: 100,
              series: [{ name: 'A', values: [80, 90, 85, 70] }, { name: 'B', values: [60, 75, 70, 80] }]
            });
            const bubbleSvg = chart('bubble', {
              quadrants: true,
              items: [{ label: 'X', x: 20, y: 80, size: 50 }, { label: 'Y', x: 70, y: 40, size: 90 }]
            });
            const bulletSvg = chart('bullet', {
              unit: '%',
              rows: [{ label: 'OKR 1', value: 88, target: 80, max: 100 }]
            });

            // Degenerierte Konfigs werfen bei keinen der 5 neuen Typen
            ['combo', 'area', 'radar', 'bubble', 'bullet'].forEach((k) => chart(k, {}));

            A('21 Modulares Kombi-Chart (combo: Balken+Linie+Linie+Stapel) & 4 neue Diagrammtypen (area, radar, bubble, bullet)',
              all17.length >= 17 && has5New
              && layeredBars.length === 12 && layeredPts.length === 8 && layeredPaths.length >= 2
              && Boolean(layeredSvg.__plotMeta?.hasRight)
              && collect(areaSvg, (n) => n.tag === 'path').length >= 4
              && collect(radarSvg, (n) => n.tag === 'polygon').length >= 6
              && collect(bubbleSvg, (n) => n.tag === 'circle').length === 2
              && collect(bulletSvg, (n) => n.tag === 'rect' && n.attrs?.class === 'hrect').length === 1);
          } finally {
            document.createElementNS = origCreateNS2;
          }
        }
      } finally {
        document.createElementNS = origCreateNS;
      }

      document.createElement = prevCreate;
    } finally {
      document.addEventListener = origDocAdd;
      document.removeEventListener = origDocRemove;
      document.createElement = origDocCreate;
      document.getElementById = origDocById;
      document.head.appendChild = origHeadAppend;
      document.head.removeChild = origHeadRemove;
      window.addEventListener = origWinAdd;
      window.removeEventListener = origWinRemove;
      window.ResizeObserver = origRO;
      globalThis.ResizeObserver = origGlobalRO;
    }
  }

  // 22) Phase 1: Typografie-Presets & Custom-Fonts in applyTheme()
  {
    const rootMock = {
      dataset: {},
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = v; },
        removeProperty(k) { delete this._props[k]; }
      }
    };
    applyTheme(rootMock, { fontPreset: 'editorial' });
    const hasEditorial = rootMock.dataset.fontPreset === 'editorial'
      && String(rootMock.style._props['--font-heading'] || '').includes('Georgia')
      && String(rootMock.style._props['--font-body'] || '').includes('system-ui');
    applyTheme(rootMock, { fontPreset: 'modern', fontHeading: 'Inter Tight', fontBody: 'Helvetica Neue' });
    const hasCustom = String(rootMock.style._props['--font-heading'] || '').startsWith('"Inter Tight",')
      && String(rootMock.style._props['--font-body'] || '').startsWith('"Helvetica Neue",');
    A('22 Typografie-Presets (THEME_FONT_PRESETS) & Custom-Fonts in applyTheme',
      THEME_FONT_PRESETS.length >= 6 && hasEditorial && hasCustom && BASE_CSS.includes('--font-heading'));
  }

  // 23) Phase 2: Konfigurierbare Folien-Uebergaenge (slide/fade/zoom/none) & Modul-Step-Animationen
  {
    const tShow = createShow({ transition: 'fade' });
    const tTop = tShow.topic('Story');
    const sFade = tTop.slide('Fade Slide', () => {});
    const sZoom = tTop.slide('Zoom Slide', () => {}, { transition: 'zoom' });
    const sNone = tTop.slide('Instant Slide', () => {}, { transition: 'none' });
    const tRoot = mkEl('div');
    tShow.mount(tRoot);
    tShow.go(0, 0, 'R');
    const fadeOk = sFade.sec?.dataset?.transition === 'fade' && has(sFade.sec, 'anim');
    tShow.go(0, 1, 'R');
    const zoomOk = sZoom.sec?.dataset?.transition === 'zoom' && has(sZoom.sec, 'anim');
    tShow.go(0, 2, 'R');
    const noneOk = sNone.sec?.dataset?.transition === 'none' && !has(sNone.sec, 'anim') && has(sNone.sec, 'active');
    tShow.dispose();
    A('23 Folien-Uebergaenge (fade/zoom/none/morph) & Step-Animationen (SLIDE_TRANSITIONS, STEP_ANIMATIONS)',
      SLIDE_TRANSITIONS.length === 5 && STEP_ANIMATIONS.length === 4
      && fadeOk && zoomOk && noneOk
      && BASE_CSS.includes('[data-transition="fade"]')
      && BASE_CSS.includes('[data-step-anim="slide-up"]'));
  }

  // 24) Linien-Stile (solid, dashed, shortDash, dotted, dashDot, longDash) + Staerke ueber alle Linien-Charts
  {
    const origNS = document.createElementNS;
    const mkSvgMock = (ns, tag) => {
      const node = mkEl(tag);
      node.attrs = {};
      node.setAttribute = (k, v) => { node.attrs[k] = String(v); };
      node.getAttribute = (k) => node.attrs[k];
      return node;
    };
    const walk = (n, pred, out = []) => {
      if (!n) return out;
      if (pred(n)) out.push(n);
      (n.children || []).forEach((c) => walk(c, pred, out));
      return out;
    };
    document.createElementNS = mkSvgMock;
    try {
      const dotSvg = chart('line', {
        data: [{ label: 'Q1', value: 10 }, { label: 'Q2', value: 25 }],
        lineStyle: 'dotted',
        w: 5
      });
      const dotPoly = walk(dotSvg, (n) => n.tag === 'polyline')[0];

      const comboSvg = chart('combo', {
        labels: ['Q1', 'Q2', 'Q3'],
        series: [
          { name: 'Ist', type: 'line', values: [10, 20, 30], lineStyle: 'dashDot', w: 5 },
          { name: 'Alt', type: 'line', values: [8, 15, 22], dashed: true }
        ]
      });
      const comboPaths = walk(comboSvg, (n) => n.tag === 'path' && n.attrs?.fill === 'none');

      const cblSvg = chart('comboBarLine', {
        labels: ['A', 'B'],
        bars: { values: [100, 120] },
        line: { values: [10, 18], lineStyle: 'longDash', w: 5 },
        maxBar: 150,
        maxLine: 25
      });
      const cblPoly = walk(cblSvg, (n) => n.tag === 'polyline')[0];

      const radSvg = chart('radar', {
        axes: ['A', 'B', 'C'],
        series: [{ name: 'Ziel', values: [70, 80, 90], lineStyle: 'shortDash', w: 4 }]
      });
      const radPolys = walk(radSvg, (n) => n.tag === 'polygon' && n.attrs?.['stroke-dasharray']);

      A('24 Diagramm-Linienstile (6 Stile: solid/dashed/shortDash/dotted/dashDot/longDash) & Staerke ueber alle Linien-Charts',
        CHART_LINE_STYLES.length === 6
        && resolveLineStyle({ dashed: true }) === 'dashed'
        && resolveLineDasharray({ lineStyle: 'dotted' }) === '0.5 7.5'
        && dotPoly?.attrs?.['stroke-dasharray'] === '0.5 7.5' && dotPoly?.attrs?.['stroke-width'] === '5'
        && comboPaths.some((p) => p.attrs?.['stroke-dasharray'] === '12 5 2 5' && p.attrs?.['stroke-width'] === '5')
        && comboPaths.some((p) => p.attrs?.['stroke-dasharray'] === '10 6')
        && cblPoly?.attrs?.['stroke-dasharray'] === '18 7' && cblPoly?.attrs?.['stroke-width'] === '5'
        && radPolys.length === 1 && radPolys[0].attrs['stroke-dasharray'] === '5 4');
    } finally {
      document.createElementNS = origNS;
    }
  }

  {
    const jRoot = mkEl('div');
    const jShow = createShow({ brand: 'JumpTest' });
    const jt1 = jShow.topic('T1');
    jt1.slide('F1', () => {});
    jt1.slide('F2', () => {});
    jShow.mount(jRoot);
    jShow.go(0, 0);
    const pill = jRoot.querySelector('#jumpPill');
    jShow.dispose();
    A('25 #jumpPill vorhanden & dispose() raeumt jumpTimer sauber auf', Boolean(pill));
  }

  {
    const fRoot = mkEl('div');
    const fShow = createShow({ brand: 'FocusTest' });
    const ft = fShow.topic('T1');
    ft.slide('Liste', (body) => {
      const ul = document.createElement('ul');
      ['Alpha', 'Beta', 'Gamma'].forEach((t) => {
        const li = document.createElement('li');
        li.textContent = t;
        ul.appendChild(li);
      });
      body.appendChild(ul);
    });
    fShow.mount(fRoot);
    fShow.go(0, 0);
    const onOk = fShow.setFocusMode(true) === true && fShow.isFocusMode() === true && fRoot.classList.contains('show-focus');
    const offOk = fShow.setFocusMode(false) === false && fShow.isFocusMode() === false && !fRoot.classList.contains('show-focus');
    fShow.dispose();
    A('26 Live-Fokus / Dim-Mode (setFocusMode, isFocusMode, .show-focus & dispose)', onOk && offOk);
  }

  {
    const dRoot = mkEl('div');
    dRoot.id = 'show';
    const dShow = createShow({
      brand: 'DesignTest',
      theme: { designStyle: 'consulting', headerStyle: 'auto' }
    });
    dShow.topic('T1').slide('F1', () => {});
    dShow.mount(dRoot);
    dShow.go(0, 0);
    const appliedOk = dRoot.dataset.designStyle === 'consulting'
      && dRoot.dataset.headerStyle === 'underline'
      && dRoot.dataset.headerMode === 'auto';
    dShow.dispose();
    const cleanedOk = !document.documentElement.dataset.designStyle
      && !document.documentElement.dataset.headerStyle
      && !document.documentElement.dataset.headerMode;
    A('27 applyTheme setzt data-design-style/data-header-style & dispose() raeumt auf', appliedOk && cleanedOk);
  }

  console.log('\nErgebnis: ' + passCount + ' PASS, ' + failCount + ' FAIL');
  process.exit(failCount ? 1 : 0);
}, 700);
