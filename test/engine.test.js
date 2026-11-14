/**
 * @file engine.test.js: vollstaendige Testsuite (Kern-Tests 1-8, Edge-Cases 9-11).
 * Läuft ohne Installation: node test/engine.test.js
 */

import './mock.js';                     // MUSS zuerst importiert werden
import { mkEl } from './mock.js';
import { createShow, fitSlide } from '../src/engine.js';
import { chart, registerChart } from '../src/charts.js';
import { nf, pct } from '../src/dom.js';
import { countUp, cardsRow } from '../src/components.js';
import { bundleDeck } from '../src/export.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let passCount = 0, failCount = 0;

function A(name, cond) {
  if (cond) { passCount++; console.log('PASS  ' + name); }
  else { failCount++; console.log('FAIL  ' + name); process.exitCode = 1; }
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
  console.log('\nErgebnis: ' + passCount + ' PASS, ' + failCount + ' FAIL');
  process.exit(failCount ? 1 : 0);
}, 700);
