/**
 * @file spec.test.js: Tests fuer Spec-Renderer, Modul-Registry und Spec-Export.
 * Läuft ohne Installation: node test/spec.test.js
 */

import './mock.js';                     // MUSS zuerst importiert werden
import { mkEl } from './mock.js';
import { renderSpec, validateSpec } from '../src/spec.js';
import { renderModule, registerModule, getModule, moduleKinds } from '../src/modules.js';
import { exportSpecHtml } from '../src/export.js';
import { el } from '../src/dom.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let passCount = 0, failCount = 0;
function A(name, cond) {
  if (cond) { passCount++; console.log('PASS  ' + name); }
  else { failCount++; console.log('FAIL  ' + name); process.exitCode = 1; }
}

const SPEC = {
  brand: '<b>Test</b>',
  topics: [
    {
      name: 'T1',
      slides: [
        { title: 'S1', centered: true, modules: [{ type: 'heading', text: 'Kopf', level: 2 }] },
        {
          title: 'S2', countUp: true,
          modules: [
            { type: 'paragraph', html: '<b>Hallo</b>' },
            { type: 'list', items: ['a', 'b'], ordered: true },
            {
              type: 'kpiCards',
              items: [
                { label: 'U', value: 1500, dec: 0, unit: 'EUR', delta: 1000 },
                { label: 'R', valueText: 'BBB', extra: 'Statisch' }
              ]
            },
            {
              type: 'chart', kind: 'comboBarLine',
              legend: [['A', '#38bdf8']],
              cfg: { labels: ['x', 'y'], bars: { values: [1, 2], color: '#38bdf8' }, line: { values: [3, 4] }, maxBar: 10, maxLine: 10 }
            },
            { type: 'table', headers: ['a', 'b'], rows: [['1', '2']] },
            { type: 'panel', title: 'P', modules: [{ type: 'paragraph', html: 'innen' }] },
            {
              type: 'grid2',
              columns: [
                { title: 'L', modules: [{ type: 'paragraph', html: 'links' }] },
                { title: 'R', modules: [{ type: 'paragraph', html: 'rechts' }] }
              ]
            },
            { type: 'foot', html: 'Fuss' }
          ]
        }
      ]
    },
    { name: 'T2', slides: [{ title: 'S3', modules: [{ type: 'chart', kind: 'gauge', cfg: { value: 50, max: 100 } }] }] }
  ]
};

/* ------------------------------------------------ Renderer */

const show = renderSpec(SPEC);
A('specR 2 Themen', show.topics.length === 2);
A('specR Folien 2+1', show.topics[0].slides.length === 2 && show.topics[1].slides.length === 1);
A('specR countUp als onShow', show.topics[0].slides[1].onShow !== null);
A('specR Titelfolie centered', show.topics[0].slides[0].centered === true);

show.mount(mkEl('div'));
show.go(1, 0, 'R');
const body = show.topics[1].slides[0].body;
A('specR gauge-Chart gerendert (SVG mit arcs)', body
  && body.children.length === 1
  && body.children[0].children[0].tag === 'svg'
  && body.children[0].children[0].children.length >= 4);

// Vollstaendiger Durchnavigieren baut alle Module
let built = true;
show.topics.forEach((t, ti) => t.slides.forEach((sl, ri) => {
  show.go(ti, ri);
  if (!sl.built) built = false;
}));
A('specR alle Folien baubar', built);

/* ------------------------------------------------ Module API */

A('modM 9 Basistypen registriert', moduleKinds().length >= 9);
let threw = '';
try { renderModule({ type: 'gibtsnicht' }); } catch (e) { threw = e.message; }
A('modM unbekannter Typ wirft laut', threw.indexOf('Unbekannter Modul-Typ') === 0);
registerModule('myType', { category: 'Text', render: () => mkEl('div') });
A('modM registerModule erweiterbar', renderModule({ type: 'myType' }).tag === 'div');
A('modM _edSpec-Referenz gesetzt', (() => {
  const e = renderModule({ type: 'heading', text: 'X' });
  return e._edSpec && e._edSpec.type === 'heading';
})());
A('modM getModule unbekannt wirft', (() => {
  try { getModule('x'); return false; } catch (e) { return true; }
})());

/* ------------------------------------------------ Validation */

A('val  gueltige Spec: keine Fehler', validateSpec(SPEC).length === 0);
A('val  fehlende topics erkannt', validateSpec({}).length >= 1);
const errs = validateSpec({ topics: [{ name: 'X', slides: [{ title: 'S', modules: [{ type: 'nope' }] }] }] });
A('val  unbekannter Modul-Typ erkannt', errs.length === 1 && /nope/.test(errs[0]));
A('val  Modul ohne type erkannt', validateSpec({ topics: [{ name: 'X', slides: [{ title: 'S', modules: [42] }] }] }).length === 1);

/* ------------------------------------------------ Demo-Spec (echte Datei) */

{
  const demo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'spec-demo', 'deck-spec.json');
  const ds = JSON.parse(fs.readFileSync(demo, 'utf8'));
  A('demo deck-spec.json parses', typeof ds === 'object' && !!ds.topics);
  A('demo validateSpec ohne Fehler', validateSpec(ds).length === 0);
  const dshow = renderSpec(ds);
  A('demo 3 Themen, 6 Folien', dshow.topics.length === 3 && dshow.topics.reduce((a, t) => a + t.slides.length, 0) === 6);
  let err = null;
  try {
    dshow.mount(mkEl('div'));
    dshow.topics.forEach((t, ti) => t.slides.forEach((sl, ri) => dshow.go(ti, ri)));
  } catch (e) { err = e; }
  A('demo alle Folien senza Fehler baubar', err === null);
}

/* ------------------------------------------------ Spec-Export */

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-spectest-'));
  const specFile = path.join(tmp, 'deck-spec.json');
  fs.writeFileSync(specFile, JSON.stringify(SPEC));
  let err = null, res = null;
  try { res = exportSpecHtml(specFile, 'Test-Deck'); } catch (e) { err = e; }
  A('exp  exportSpecHtml laeuft', err === null && typeof res.html === 'string');
  A('exp  Spec inline gesetzt', err === null && res.html.indexOf('SHOWKIT_SPEC') !== -1);
  A('exp  keine import/export-Rest-Zeilen', err === null && !/^\s*(import|export)\b/m.test(res.code));
  if (err === null) {
    fs.writeFileSync(path.join(tmp, 'out.html'), res.html);
  }
  // kaputte JSON laut abweisen
  fs.writeFileSync(path.join(tmp, 'bad.json'), '{ kaputt');
  let threw2 = '';
  try { exportSpecHtml(path.join(tmp, 'bad.json')); } catch (e) { threw2 = e.message; }
  A('exp  kaputte Spec-JSON bricht ab mit klarer Meldung', threw2.indexOf('ungueltig') !== -1 || threw2.length > 0);
}

/* ------------------------------------------------ el() Mehrfach-Klassen */

{
  // Regression: el('button', 'ed-btn ed-primary') warf im echten Browser
  // InvalidCharacterError (classList-Token mit Leerzeichen). Der Mock hat das
  // damals nicht angezeigt; der Mock wirft jetzt ebenso wie der Browser.
  let err = null;
  try { el('button', 'ed-btn ed-primary'); } catch (e) { err = e; }
  A('el   mehrere Klassen (Space-getrennt) ohne Fehler', err === null);
}

/* ------------------------------------------------ Zusammenfassung */

console.log('\nErgebnis: ' + passCount + ' PASS, ' + failCount + ' FAIL');
process.exit(failCount ? 1 : 0);
