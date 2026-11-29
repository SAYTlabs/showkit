/**
 * @file spec.test.js: Tests fuer Spec-Renderer, Modul-Registry und Spec-Export.
 * Läuft ohne Installation: node test/spec.test.js
 */

import './mock.js';                     // MUSS zuerst importiert werden
import { mkEl } from './mock.js';
import { renderSpec, validateSpec, renderSlideBody } from '../src/spec.js';
import { bootSpec, mapGlobalSlideIndex } from '../src/spec-deck.js';
import { renderModule, registerModule, getModule, moduleKinds, buildAgendaItemsFromTopics } from '../src/modules.js';
import { exportSpecHtml, exportDeckHtml, exportDeckPdf, exportSpecPdf, exportDeckPptx, exportSpecPptx, buildPptxBuffer, inlineSpecAssets } from '../src/export.js';
import { encodeQrMatrix, qrSvgString } from '../src/qr.js';
import {
  generateRemotePin,
  discoverLanIp,
  renderQrTerminal,
  sanitizeRemoteEvent,
  createRemoteSession,
  buildRemoteHtml
} from '../src/remote.js';
import { parseExportArgs } from '../bin/showkit-export.js';
import { el } from '../src/dom.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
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

/* ------------------------------------------------ Module API (alle 35 Module) */

const BUILTIN_35 = [
  'heading', 'paragraph', 'list', 'kpiCards', 'chart', 'paramControls', 'table',
  'stackRow', 'staircase', 'stackCol', 'stackLegend', 'panel', 'grid2', 'foot',
  'image', 'video', 'code', 'timeline', 'qr',
  'quote', 'callout', 'compare', 'agenda', 'pricing', 'funnel', 'tags',
  'balanceSheet', 'pillars', 'diagram', 'formula', 'matrix',
  'icon', 'shape', 'tabs', 'poll'
];
const currentKinds = moduleKinds();
A('modM alle 35 eingebauten Modultypen registriert',
  currentKinds.length === 35 && BUILTIN_35.every((k) => currentKinds.includes(k)));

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

// 4 neue Stack-Module: kanonisches Schema + Alias-Normalisierung
{
  const sr = renderModule({
    type: 'stackRow',
    name: 'Umsatz',
    total: 100,
    parts: [{ nm: 'A', v: 60, color: '#38bdf8' }, { nm: 'B', v: 40, color: '#c084fc' }]
  });
  const srAlias = renderModule({
    type: 'stackRow',
    label: 'Alias',
    items: [{ title: 'T1', value: 25, accent: '#34d399' }]
  });
  A('modM stackRow rendert .srow mit .hbar-Segmenten (inkl. Alias)',
    sr._class.has('srow') && sr.children[1].children.length === 2
    && srAlias._class.has('srow') && srAlias.children[0].textContent === 'Alias');

  const st = renderModule({
    type: 'staircase',
    title: 'Funnel',
    color: '#38bdf8',
    total: 100,
    steps: [['Anfragen', 100], ['Deals', 35]]
  });
  const stAlias = renderModule({
    type: 'staircase',
    title: 'Alias-Funnel',
    steps: [{ label: 'S1', value: 50 }]
  });
  A('modM staircase rendert .panel mit .stair/.srow (inkl. Objekt-Steps)',
    st._class.has('panel') && st.children[1]._class.has('stair') && st.children[1].children.length === 2
    && stAlias.children[1].children.length === 1);

  const sc = renderModule({
    type: 'stackCol',
    height: 180,
    total: 100,
    segs: [{ n: 'A', v: 70, c: '#38bdf8' }, { n: 'B', v: 30, c: '#34d399' }]
  });
  const scAlias = renderModule({
    type: 'stackCol',
    items: [{ title: 'X', value: 40, color: '#fbbf24' }]
  });
  A('modM stackCol rendert .stackcol mit Hoehe und Segmenten (inkl. Alias)',
    sc._class.has('stackcol') && sc.style.height === '180px' && sc.children.length === 2
    && scAlias._class.has('stackcol') && scAlias.children.length === 1);

  const sl = renderModule({
    type: 'stackLegend',
    segs: [{ n: 'A', c: '#38bdf8' }, { n: 'B', c: '#c084fc' }]
  });
  const slAlias = renderModule({
    type: 'stackLegend',
    items: [{ label: 'L1', color: '#34d399' }]
  });
  A('modM stackLegend rendert .hints mit Legendeneintraegen (inkl. Alias)',
    sl._class.has('hints') && sl.children.length === 2
    && slAlias._class.has('hints') && slAlias.children[0].children[1].textContent === 'L1');
}

/* ------------------------------------------------ Hybrid Canvas Layout */

{
  const flowSlide = {
    title: 'Flow',
    modules: [
      { type: 'heading', text: 'Flow Titel', level: 2 },
      { type: 'paragraph', html: 'Absatz' }
    ]
  };
  const flowBody = mkEl('div');
  renderSlideBody(flowSlide, flowBody);
  A('hyb  Folie ohne _editor bleibt Flow-Layout (keine .wysiwyg-stage-runtime)',
    flowBody.children.length === 2 && !flowBody.children.some((c) => c._class && c._class.has('wysiwyg-stage-runtime')));

  const canvasSlide = {
    title: 'Canvas',
    modules: [
      { type: 'heading', text: 'Pos', level: 2, _editor: { x: 48, y: 54, w: 480, h: 108 } },
      { type: 'foot', html: 'Unten' }
    ]
  };
  const canvasBody = mkEl('div');
  renderSlideBody(canvasSlide, canvasBody);
  const stageEl = canvasBody.children[0];
  const modWrap = stageEl && stageEl.children[0];
  A('hyb  Folie mit _editor rendert .wysiwyg-stage-runtime + .wysiwyg-module-runtime in %',
    stageEl && stageEl._class.has('wysiwyg-stage-runtime')
    && modWrap && modWrap._class.has('wysiwyg-module-runtime')
    && modWrap.style.left === ((48 / 960) * 100).toFixed(4) + '%'
    && modWrap.style.top === ((54 / 540) * 100).toFixed(4) + '%'
    && modWrap.style.width === ((480 / 960) * 100).toFixed(4) + '%'
    && modWrap.style.minHeight === ((108 / 540) * 100).toFixed(4) + '%'
    && canvasBody.children.length === 2 && canvasBody.children[1]._edSpec.type === 'foot');

  const forcedFlowBody = mkEl('div');
  renderSlideBody({ title: 'ForcedFlow', layout: 'flow', modules: [{ type: 'heading', text: 'F', _editor: { x: 10, y: 10, w: 100, h: 50 } }] }, forcedFlowBody);
  A('hyb  layout:"flow" uebersteuert _editor-Koordinaten',
    forcedFlowBody.children.length === 1 && !forcedFlowBody.children[0]._class.has('wysiwyg-stage-runtime'));
}

/* ------------------------------------------------ Validation */

A('val  gueltige Spec: keine Fehler', validateSpec(SPEC).length === 0);
A('val  fehlende topics erkannt', validateSpec({}).length >= 1);
const errs = validateSpec({ topics: [{ name: 'X', slides: [{ title: 'S', modules: [{ type: 'nope' }] }] }] });
A('val  unbekannter Modul-Typ erkannt', errs.length === 1 && /nope/.test(errs[0]));
A('val  Modul ohne type erkannt', validateSpec({ topics: [{ name: 'X', slides: [{ title: 'S', modules: [42] }] }] }).length === 1);

// Schema-Validierung fuer neue Charts, Stack-Module, Alt-Fehler & rekursive Container
{
  const badParagraph = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'paragraph', text: 'falsch' }] }] }] });
  const badKpi = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'kpiCards', cards: [] }] }] }] });
  const badChart = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'chart', kind: 'bar', cfg: {} }] }] }] });
  const badStack = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', modules: [{ type: 'stackRow', name: 'X', parts: [] }] }] }] });
  const badNested = validateSpec({
    topics: [{
      name: 'T',
      slides: [{
        title: 'S',
        modules: [{ type: 'panel', title: 'P', modules: [{ type: 'paragraph', text: 'nested-bad' }] }]
      }]
    }]
  });
  const badLayout = validateSpec({ topics: [{ name: 'T', slides: [{ title: 'S', layout: 'grid', modules: [] }] }] });
  A('val  ungueltiges paragraph/kpiCards/chart/stackRow/nested/layout erkannt',
    badParagraph.length === 1 && badKpi.length === 1 && badChart.length === 1
    && badStack.length === 1 && badNested.length === 1 && badLayout.length === 1);

  const validAllNew = {
    topics: [{
      name: 'AllNew',
      slides: [{
        title: 'Charts & Stacks',
        layout: 'canvas',
        modules: [
          { type: 'chart', kind: 'bar', cfg: { data: [{ label: 'Q1', value: 10 }] }, _editor: { x: 20, y: 20, w: 300, h: 200 } },
          { type: 'chart', kind: 'donut', cfg: { segments: [{ label: 'A', value: 60 }, { label: 'B', value: 40 }] } },
          { type: 'chart', kind: 'pie', cfg: { categories: ['X', 'Y'], values: [30, 70] } },
          { type: 'chart', kind: 'line', cfg: { data: [{ label: 'Jan', value: 5 }, { label: 'Feb', value: 9 }] } },
          { type: 'chart', kind: 'stackedBar', cfg: { categories: ['A'], series: [{ name: 'S1', values: [12] }] } },
          { type: 'stackRow', name: 'Mix', parts: [{ nm: 'A', v: 10, color: '#38bdf8' }] },
          { type: 'staircase', title: 'Stufen', steps: [['A', 100], ['B', 50]] },
          { type: 'stackCol', segs: [{ n: 'A', v: 100, c: '#38bdf8' }] },
          { type: 'stackLegend', segs: [{ n: 'A', c: '#38bdf8' }] }
        ]
      }]
    }]
  };
  A('val  alle 5 neuen Charts + 4 Stack-Module + layout:"canvas" bestehen validateSpec()',
    validateSpec(validAllNew).length === 0);
}

/* ------------------------------------------------ Demo-Specs (echte Dateien) */

{
  const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const demo = path.join(rootDir, 'examples', 'spec-demo', 'deck-spec.json');
  const ds = JSON.parse(fs.readFileSync(demo, 'utf8'));
  A('demo deck-spec.json parses', typeof ds === 'object' && !!ds.topics);
  A('demo validateSpec ohne Fehler', validateSpec(ds).length === 0);
  const dshow = renderSpec(ds);
  A('demo 5 Themen, 20 Folien', dshow.topics.length === 5 && dshow.topics.reduce((a, t) => a + t.slides.length, 0) === 20);
  let err = null;
  try {
    dshow.mount(mkEl('div'));
    dshow.topics.forEach((t, ti) => t.slides.forEach((sl, ri) => dshow.go(ti, ri)));
    dshow.dispose();
  } catch (e) { err = e; }
  A('demo alle Folien ohne Fehler baubar', err === null);

  const testDeckPath = path.join(rootDir, 'examples', 'test', 'deck-spec.json');
  const td = JSON.parse(fs.readFileSync(testDeckPath, 'utf8'));
  A('test-deck examples/test/deck-spec.json parses & validateSpec 0 Fehler',
    typeof td === 'object' && validateSpec(td).length === 0);
  let tdErr = null;
  try {
    const tshow = renderSpec(td);
    tshow.mount(mkEl('div'));
    tshow.topics.forEach((t, ti) => t.slides.forEach((sl, ri) => tshow.go(ti, ri)));
    tshow.dispose();
  } catch (e) { tdErr = e; }
  A('test-deck alle Folien (inkl. bar/donut/stack*) ohne Fehler baubar', tdErr === null);
}

/* ------------------------------------------------ Spec-Export & PDF/PPTX Helper */

{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-spectest-'));
  try {
    const specFile = path.join(tmp, 'deck-spec.json');
    fs.writeFileSync(specFile, JSON.stringify(SPEC));
    let err = null, res = null;
    const t0 = Date.now();
    try { res = exportSpecHtml(specFile, 'Test-Deck'); } catch (e) { err = e; }
    const elapsedMs = Date.now() - t0;
    A('exp  exportSpecHtml laeuft schnell (< 2000ms) und liefert HTML+Bytes',
      err === null && typeof res.html === 'string' && res.bytes > 0 && elapsedMs < 2000);
    A('exp  Spec inline gesetzt', err === null && res.html.indexOf('SHOWKIT_SPEC') !== -1);
    A('exp  keine import/export-Rest-Zeilen', err === null && !/^\s*(import|export)\b/m.test(res.code));

    // Bundle-Code syntaktisch gueltig (inkl. var cmpPanel = panel Alias-Aufloesung)
    let vmErr = null;
    try { new vm.Script(res.code); } catch (e) { vmErr = e; }
    A('exp  gebundelter Code syntaktisch gueltig (vm.Script) & Alias-Bindings vorhanden',
      vmErr === null && res.code.includes('var cmpPanel = panel;'));

    const outHtml = path.join(tmp, 'sub', 'out.html');
    const resDir = exportDeckHtml(tmp, { title: 'DirDeck', outFile: outHtml });
    A('exp  exportDeckHtml erkennt Verzeichnis mit deck-spec.json und schreibt outFile',
      resDir.outFile === outHtml && fs.existsSync(outHtml) && resDir.html.includes('DirDeck'));

    // kaputte JSON laut abweisen
    fs.writeFileSync(path.join(tmp, 'bad.json'), '{ kaputt');
    let threw2 = '';
    try { exportSpecHtml(path.join(tmp, 'bad.json')); } catch (e) { threw2 = e.message; }
    A('exp  kaputte Spec-JSON bricht ab mit klarer Meldung', threw2.indexOf('ungueltig') !== -1 || threw2.length > 0);

    // Export-API Vorhandensein
    A('exp  PDF/PPTX Export-Funktionen exportiert',
      typeof exportDeckPdf === 'function' && typeof exportSpecPdf === 'function'
      && typeof exportDeckPptx === 'function' && typeof exportSpecPptx === 'function'
      && typeof buildPptxBuffer === 'function');

    // Zero-Dependency ZIP / OpenXML PPTX Builder pruefen
    let emptyErr = '';
    try { buildPptxBuffer([]); } catch (e) { emptyErr = e.message; }
    A('pptx buildPptxBuffer([]) wirft bei leerem Array', emptyErr.length > 0);

    const fakePng1 = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const fakePng2 = Buffer.from('89504e470d0a1a0a0000000d49484453', 'hex');
    const pptxBuf = buildPptxBuffer([fakePng1, fakePng2]);

    // ZIP EOCD und Central Directory parsen
    const eocdOff = pptxBuf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    const totalEntries = eocdOff !== -1 ? pptxBuf.readUInt16LE(eocdOff + 10) : 0;
    const cdSize = eocdOff !== -1 ? pptxBuf.readUInt32LE(eocdOff + 12) : 0;
    const cdOffset = eocdOff !== -1 ? pptxBuf.readUInt32LE(eocdOff + 16) : 0;
    const zipEntries = new Map();
    let ptr = cdOffset;
    while (eocdOff !== -1 && ptr < cdOffset + cdSize) {
      if (pptxBuf.readUInt32LE(ptr) !== 0x02014b50) break;
      const method = pptxBuf.readUInt16LE(ptr + 10);
      const compSize = pptxBuf.readUInt32LE(ptr + 20);
      const nameLen = pptxBuf.readUInt16LE(ptr + 28);
      const extraLen = pptxBuf.readUInt16LE(ptr + 30);
      const cmtLen = pptxBuf.readUInt16LE(ptr + 32);
      const lfhOff = pptxBuf.readUInt32LE(ptr + 42);
      const name = pptxBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
      const lfhNameLen = pptxBuf.readUInt16LE(lfhOff + 26);
      const lfhExtraLen = pptxBuf.readUInt16LE(lfhOff + 28);
      const dataStart = lfhOff + 30 + lfhNameLen + lfhExtraLen;
      const rawPayload = pptxBuf.subarray(dataStart, dataStart + compSize);
      const content = method === 8 ? zlib.inflateRawSync(rawPayload) : rawPayload;
      zipEntries.set(name, content);
      ptr += 46 + nameLen + extraLen + cmtLen;
    }

    const presXml = zipEntries.get('ppt/presentation.xml')?.toString('utf8') || '';
    const slide2Xml = zipEntries.get('ppt/slides/slide2.xml')?.toString('utf8') || '';
    A('pptx buildPptxBuffer erzeugt valides ZIP mit 18 OpenXML-Eintraegen & 16:9-Folien',
      pptxBuf.readUInt32LE(0) === 0x04034b50
      && eocdOff !== -1 && totalEntries === 18 && zipEntries.size === 18
      && zipEntries.has('[Content_Types].xml')
      && zipEntries.has('_rels/.rels')
      && presXml.includes('cx="12192000" cy="6858000"')
      && slide2Xml.includes('rId2')
      && Buffer.compare(zipEntries.get('ppt/media/image1.png'), fakePng1) === 0
      && Buffer.compare(zipEntries.get('ppt/media/image2.png'), fakePng2) === 0);

    const pptxNotesBuf = buildPptxBuffer([fakePng1, fakePng2], { notes: ['**Kernpunkt** <1> & 2', ''] });
    const parseZipEntries = (buf) => {
      const entries = new Map();
      let off = 0;
      while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
        const method = buf.readUInt16LE(off + 8);
        const compSize = buf.readUInt32LE(off + 18);
        const nameLen = buf.readUInt16LE(off + 26);
        const extraLen = buf.readUInt16LE(off + 28);
        const name = buf.slice(off + 30, off + 30 + nameLen).toString('utf8');
        const dataStart = off + 30 + nameLen + extraLen;
        const rawPayload = buf.slice(dataStart, dataStart + compSize);
        entries.set(name, method === 8 ? zlib.inflateRawSync(rawPayload) : rawPayload);
        off = dataStart + compSize;
      }
      return entries;
    };
    const notesZip = parseZipEntries(pptxNotesBuf);
    A('pptx buildPptxBuffer bettet Sprechernotizen als notesSlide1.xml + notesMaster1.xml ein',
      notesZip.has('ppt/notesMasters/notesMaster1.xml')
      && notesZip.has('ppt/notesSlides/notesSlide1.xml')
      && !notesZip.has('ppt/notesSlides/notesSlide2.xml')
      && notesZip.get('ppt/notesSlides/notesSlide1.xml').toString('utf8').includes('Kernpunkt &lt;1&gt; &amp; 2'));

    // CLI Argument-Parser & --help
    const parsedOutPdf = parseExportArgs(['examples/spec-demo', '--out', 'dist/out.pdf', '--title=Quartal']);
    const parsedMulti = parseExportArgs(['--spec', 'examples/spec-demo/deck-spec.json', '--pdf', 'a.pdf', '--pptx', 'b.pptx']);
    const parsedHelp = parseExportArgs(['--help']);
    let badFlagErr = '';
    try { parseExportArgs(['examples/demo', '--unknown']); } catch (e) { badFlagErr = e.message; }
    let missingValErr = '';
    try { parseExportArgs(['examples/demo', '--out']); } catch (e) { missingValErr = e.message; }
    A('cli  parseExportArgs unterstuetzt --out/--pdf/--pptx/--spec/--title/--help & Fehlerfaelle',
      parsedOutPdf.deck === 'examples/spec-demo' && parsedOutPdf.out === 'dist/out.pdf' && parsedOutPdf.title === 'Quartal'
      && parsedMulti.specMode === true && parsedMulti.pdf === 'a.pdf' && parsedMulti.pptx === 'b.pptx'
      && parsedHelp.help === true && badFlagErr.includes('unbekannte') && missingValErr.includes('Wert erwartet'));

    const cliHelpRun = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'showkit-export.js'), '--help'], { encoding: 'utf8' });
    A('cli  showkit-export.js --help beendet mit 0 und zeigt --pdf/--pptx',
      cliHelpRun.status === 0 && cliHelpRun.stdout.includes('--pdf') && cliHelpRun.stdout.includes('--pptx'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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

/* ------------------------------------------------ Deep-Link (?s=) & bootSpec() */

{
  const topics = [
    { slides: [{}, {}] },
    { slides: [{}] },
    { slides: [{}, {}, {}] }
  ];
  const m0 = mapGlobalSlideIndex(topics, null);
  const m1 = mapGlobalSlideIndex(topics, '1');
  const m2 = mapGlobalSlideIndex(topics, '2');
  const m4 = mapGlobalSlideIndex(topics, 4);
  const mClamp = mapGlobalSlideIndex(topics, '999');
  const mNeg = mapGlobalSlideIndex(topics, '-3');
  const mEmpty = mapGlobalSlideIndex([], '2');
  A('deep mapGlobalSlideIndex bildet ?s=<idx> korrekt ueber Themen ab',
    m0[0] === 0 && m0[1] === 0
    && m1[0] === 0 && m1[1] === 1
    && m2[0] === 1 && m2[1] === 0
    && m4[0] === 2 && m4[1] === 1
    && mClamp[0] === 2 && mClamp[1] === 2
    && mNeg[0] === 0 && mNeg[1] === 0
    && mEmpty[0] === 0 && mEmpty[1] === 0);

  const origGetById = document.getElementById;
  const origCreate = document.createElement;
  const origSpec = window.SHOWKIT_SPEC;
  const origLoc = window.location;

  try {
    const byId = new Map();
    const rootShow = mkEl('div');
    rootShow.id = 'show';
    byId.set('show', rootShow);
    const clickHandlers = new Map();

    document.getElementById = (id) => byId.get(id) || null;
    document.createElement = (tag) => {
      const node = origCreate(tag);
      const rawAppend = node.appendChild.bind(node);
      const rawAdd = node.addEventListener.bind(node);
      node.appendChild = (c) => {
        if (c && c.id) byId.set(c.id, c);
        return rawAppend(c);
      };
      node.addEventListener = (t, fn, opt) => {
        if (t === 'click') clickHandlers.set(node, fn);
        return rawAdd(t, fn, opt);
      };
      return node;
    };

    window.SHOWKIT_SPEC = SPEC;

    // 1) Praesentationsmodus mit ?s=2 (T2 / S3)
    window.location = { search: '?s=2', protocol: 'http:', href: 'http://127.0.0.1:4173/?s=2' };
    const booted = bootSpec();
    const editBtn = byId.get('editBtn');
    if (editBtn && clickHandlers.has(editBtn)) clickHandlers.get(editBtn)({});
    A('bootSpec(?s=2) springt zu Global-Index 2 und #editBtn navigiert zu /?edit=1&s=2',
      !!booted && booted.globalIdx() === 2
      && booted.topics[1].slides[0].sec._class.has('active')
      && !!editBtn && editBtn.textContent === '\u270E Bearbeiten'
      && window.location.href === '/?edit=1&s=2');
    if (booted) booted.dispose();

    // 2) Im Edit-Modus (?edit=1) kein #editBtn
    byId.delete('editBtn');
    window.location = { search: '?edit=1&s=1', protocol: 'http:', href: 'http://127.0.0.1:4173/?edit=1&s=1' };
    const bootedEdit = bootSpec();
    A('bootSpec(?edit=1) erzeugt kein #editBtn', !!bootedEdit && !byId.get('editBtn'));
    if (bootedEdit) bootedEdit.dispose();

    // 3) In Offline-Export (file:) kein #editBtn
    byId.delete('editBtn');
    window.location = { search: '?s=0', protocol: 'file:', href: 'file:///deck.html' };
    const bootedFile = bootSpec();
    A('bootSpec(file:) erzeugt kein #editBtn', !!bootedFile && !byId.get('editBtn'));
    if (bootedFile) bootedFile.dispose();

    // 4) ?fs=1 startet im reinen Vollbildmodus, ?presenter=1 in der Referentenansicht
    byId.clear();
    byId.set('show', rootShow);
    window.location = { search: '?s=1&fs=1', protocol: 'http:', href: 'http://127.0.0.1:4173/?s=1&fs=1' };
    const bootedFs = bootSpec();
    A('bootSpec(?fs=1) startet im reinen Vollbildmodus (.show-fullscreen)',
      !!bootedFs && bootedFs.isFullscreen() && byId.get('show').classList.contains('show-fullscreen'));
    if (bootedFs) bootedFs.dispose();

    byId.clear();
    byId.set('show', rootShow);
    window.location = { search: '?s=0&presenter=1', protocol: 'http:', href: 'http://127.0.0.1:4173/?s=0&presenter=1' };
    const bootedPres = bootSpec();
    const presNode = rootShow.children.find((c) => c && c.id === 'presMode');
    A('bootSpec(?presenter=1) startet direkt in der Referentenansicht',
      !!bootedPres && bootedPres.isPresenter() && !!presNode && presNode.classList.contains('open'));
    if (bootedPres) bootedPres.dispose();
  } finally {
    document.getElementById = origGetById;
    document.createElement = origCreate;
    window.SHOWKIT_SPEC = origSpec;
    if (origLoc === undefined) delete window.location;
    else window.location = origLoc;
  }
}

/* ------------------------------------------------ Klick-Schritte (step) */
{
  const stepSpecValid = validateSpec({
    topics: [{
      name: 'Steps',
      slides: [{
        title: 'Storytelling',
        modules: [
          { type: 'heading', text: 'Intro' },
          { type: 'paragraph', html: 'Punkt 1', step: 1, stepDimPast: true, _editor: { x: 40, y: 80, w: 400, h: 80 } },
          { type: 'paragraph', html: 'Punkt 2', step: 2, _editor: { x: 40, y: 180, w: 400, h: 80 } }
        ]
      }]
    }]
  });
  const stepSpecInvalid = validateSpec({
    topics: [{
      name: 'Steps',
      slides: [{
        title: 'Bad',
        modules: [{ type: 'paragraph', html: 'X', step: -1 }]
      }]
    }]
  });
  A('step validierte positive Ganzzahlen und lehnt step < 0 ab',
    stepSpecValid.length === 0 && stepSpecInvalid.some((e) => e.includes('.step')));

  const flowBody = mkEl('div');
  renderSlideBody({
    title: 'FlowStep',
    modules: [
      { type: 'paragraph', html: 'Sofort' },
      { type: 'paragraph', html: 'Klick 1', step: 1, stepDimPast: true }
    ]
  }, flowBody);
  const canvasBody = mkEl('div');
  renderSlideBody({
    title: 'CanvasStep',
    modules: [
      { type: 'paragraph', html: 'Klick 2', step: 2, _editor: { x: 40, y: 100, w: 300, h: 60 } }
    ]
  }, canvasBody);
  const canvasWrap = canvasBody.children[0] && canvasBody.children[0].children[0];
  A('step setzt data-step & data-step-dim-past im Flow- und Canvas-Layout',
    flowBody.children[0].dataset.step === undefined
    && flowBody.children[1].dataset.step === '1'
    && flowBody.children[1].dataset.stepDimPast === '1'
    && canvasWrap && canvasWrap.dataset.step === '2');

  const parsedStepArgs = parseExportArgs(['deck.json', '--pdf', 'out.pdf', '--step-slides']);
  A('CLI --step-slides wird von parseExportArgs erkannt',
    parsedStepArgs.stepSlides === true && parsedStepArgs.pdf === 'out.pdf');
}

/* ------------------------------------------------ Master-Layout (spec.master) */
{
  const masterSpec = {
    master: {
      showSlideNumbers: true,
      slideNumberPos: 'bottom-left',
      footerText: 'ACME Corp',
      logoSrc: 'assets/logo.png',
      logoPos: 'top-right',
      hideOnTitleSlides: true,
      topicTagMode: 'titleOnly'
    },
    topics: [{
      name: 'M',
      slides: [
        { title: 'Titel', centered: true, modules: [{ type: 'heading', text: 'Hallo' }] },
        { title: 'Content', modules: [{ type: 'paragraph', html: 'Inhalt' }] }
      ]
    }]
  };
  const masterBadSpec = {
    master: { slideNumberPos: 'middle-nowhere', topicTagMode: 'invalid-mode' },
    topics: [{ name: 'M', slides: [{ title: 'X', modules: [] }] }]
  };
  A('master Spec validiert Ecken-Positionen & topicTagMode sauber',
    validateSpec(masterSpec).length === 0
    && validateSpec(masterBadSpec).some((e) => e.includes('master.slideNumberPos'))
    && validateSpec(masterBadSpec).some((e) => e.includes('master.topicTagMode')));

  const mShow = renderSpec(masterSpec);
  mShow.mount(mkEl('div'));
  const titleSec = mShow.topics[0].slides[0].sec;
  const contentSec = mShow.topics[0].slides[1].sec;
  const hasMasterLayerOnContent = contentSec.children.some((c) => c._class && c._class.has('show-master-layer'));
  const masterNumNode = contentSec.children
    .find((c) => c._class && c._class.has('show-master-layer'))
    ?.children.find((c) => c._class && c._class.has('show-master-num'));
  const titleHiddenMaster = !titleSec.children.some((c) => c._class && c._class.has('show-master-layer'));
  A('renderSpec erzeugt .show-master-layer mit Foliennummern, topicTagMode & blendet Titelfolie aus',
    titleHiddenMaster && hasMasterLayerOnContent
    && contentSec.dataset.topicTagMode === 'titleOnly'
    && masterNumNode && masterNumNode._class.has('master-pos-bottom-left') && masterNumNode.textContent === '2 / 2');
  mShow.dispose();
}

/* ------------------------------------------------ Phase 4: code, timeline, qr & Asset-Inlining */
{
  const qr = encodeQrMatrix('https://showkit.dev');
  const topLeftFinderOk = qr.matrix[0][0] === 1 && qr.matrix[0][6] === 1 && qr.matrix[3][3] === 1 && qr.matrix[0][7] === 0;
  const svgOut = qrSvgString('https://showkit.dev');
  A('qr encoder baut gueltige 21x21+ Matrix mit Finder-Pattern und Inline-SVG',
    qr.size >= 21 && topLeftFinderOk && svgOut.includes('<svg') && svgOut.includes('viewBox='));

  const codeEl = renderModule({
    type: 'code',
    lang: 'js',
    title: 'app.js',
    highlightLines: '2',
    code: 'const x = 42;\nreturn x;'
  });
  const tlEl = renderModule({
    type: 'timeline',
    title: 'Roadmap',
    steps: [
      { date: 'Q1', title: 'Alpha', status: 'done' },
      { date: 'Q2', title: 'Beta', status: 'active' }
    ]
  });
  const qrEl = renderModule({ type: 'qr', url: 'https://showkit.dev', label: 'Demo' });
  A('code, timeline & qr Module rendern sauber und bestehen validateSpec',
    codeEl.children.length === 2
    && tlEl._class.has('mod-timeline')
    && qrEl.children[0].innerHTML.includes('<svg')
    && validateSpec({
      topics: [{
        name: 'P4',
        slides: [{
          title: 'Neue Module',
          modules: [
            { type: 'code', code: 'let a = 1;' },
            { type: 'timeline', steps: [{ title: 'Start' }] },
            { type: 'qr', url: 'https://showkit.dev' }
          ]
        }]
      }]
    }).length === 0);

  // inlineSpecAssets + exportSpecHtml bettet assets/... direkt als data:image/png;base64,... ein
  const tmpAssetDeck = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-asset-exp-'));
  try {
    fs.mkdirSync(path.join(tmpAssetDeck, 'assets'), { recursive: true });
    const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
    fs.writeFileSync(path.join(tmpAssetDeck, 'assets', 'hero.png'), png1x1);
    const assetSpec = {
      master: { logoSrc: 'assets/hero.png', showSlideNumbers: true },
      topics: [{
        name: 'Assets',
        slides: [{
          title: 'Mit Asset',
          modules: [{ type: 'image', src: 'assets/hero.png', alt: 'Hero' }]
        }]
      }]
    };
    const specFile = path.join(tmpAssetDeck, 'deck-spec.json');
    fs.writeFileSync(specFile, JSON.stringify(assetSpec), 'utf8');
    const inlined = inlineSpecAssets(assetSpec, tmpAssetDeck);
    const htmlRes = exportSpecHtml(specFile, { title: 'AssetExport' });
    A('inlineSpecAssets & exportSpecHtml betten lokale assets/... als Data-URI ein',
      inlined.master.logoSrc.startsWith('data:image/png;base64,')
      && inlined.topics[0].slides[0].modules[0].src.startsWith('data:image/png;base64,')
      && htmlRes.html.includes('data:image/png;base64,')
      && !htmlRes.html.includes('"assets/hero.png"'));
  } finally {
    fs.rmSync(tmpAssetDeck, { recursive: true, force: true });
  }
}

/* ------------------------------------------------ Pitch-Module & Auto/Semi Agenda */

{
  const qEl = renderModule({ type: 'quote', text: 'Fokus gewinnt.', author: 'Dr. Anna Meyer', role: 'CEO', style: 'card' });
  const cEl = renderModule({ type: 'callout', variant: 'warning', title: 'Achtung', text: 'Limit erreicht' });
  const cmpEl = renderModule({
    type: 'compare',
    leftTitle: 'Alt',
    leftTone: 'negative',
    leftItems: ['Langsam'],
    rightTitle: 'Neu',
    rightTone: 'positive',
    rightItems: ['Schnell'],
    highlightSide: 'right'
  });
  const prEl = renderModule({
    type: 'pricing',
    tiers: [
      { name: 'Basic', price: '0', period: 'mo', features: ['A'] },
      { name: 'Pro', price: '29', period: 'mo', featured: true, badge: 'Top', cta: 'Start', features: ['A', 'B'] }
    ]
  });
  const fnEl = renderModule({
    type: 'funnel',
    title: 'Sales',
    showRates: true,
    steps: [
      { label: 'Visits', value: 1000 },
      { label: 'Wins', value: 100 }
    ]
  });
  const tgEl = renderModule({
    type: 'tags',
    title: 'Stack',
    style: 'pill',
    items: [{ label: 'ESM', sub: 'Core', tone: 'green' }, 'ZeroDeps']
  });

  A('pitchM alle 6 neuen Inhaltsmodule rendern sauber (quote, callout, compare, pricing, funnel, tags)',
    qEl._class.has('mod-quote-card')
    && qEl.children[2].children[0].textContent === 'AM'
    && cEl._class.has('mod-callout-warning')
    && cmpEl._class.has('mod-compare') && cmpEl.children[1]._class.has('is-highlighted')
    && prEl._class.has('mod-pricing-cols-2') && prEl.children[1]._class.has('is-featured')
    && fnEl._class.has('mod-funnel') && fnEl.children[1].children.length === 2
    && tgEl._class.has('mod-tags') && tgEl.children[1].children.length === 2);

  const pitchDeck = {
    brand: 'PitchDeck',
    topics: [
      {
        name: 'Auftakt',
        slides: [{ title: 'Intro & Agenda', modules: [{ type: 'agenda', mode: 'auto', includeSlides: true, showActive: true }] }]
      },
      {
        name: 'Umsetzung',
        slides: [{ title: 'Status Agenda', modules: [{ type: 'agenda', mode: 'auto', includeSlides: true, showActive: true }] }]
      }
    ]
  };
  const valOk = validateSpec(pitchDeck);
  const valBad = validateSpec({
    topics: [{
      name: 'Invalid',
      slides: [{
        title: 'Bad',
        modules: [
          { type: 'quote', text: '' },
          { type: 'callout', title: '', text: '' },
          { type: 'compare', leftItems: [], rightItems: [] },
          { type: 'agenda', mode: 'semi', items: [] },
          { type: 'pricing', tiers: [] },
          { type: 'funnel', steps: [] },
          { type: 'tags', items: [] }
        ]
      }]
    }]
  });
  const pShow = renderSpec(pitchDeck);
  pShow.mount(mkEl('div'));
  pShow.go(0, 0, 'R');
  pShow.go(1, 0, 'R');
  const ag0 = pShow.topics[0].slides[0].body.children[0].children[0];
  const ag1 = pShow.topics[1].slides[0].body.children[0].children[0];
  const synced = buildAgendaItemsFromTopics(pitchDeck.topics, true, [{ title: 'Auftakt', meta: '5 Min.', hidden: false }]);

  A('pitchM Auto-Agenda nutzt Deck-Kapitel + markiert aktives Kapitel & Validation prueft Pflichtfelder',
    valOk.length === 0
    && valBad.length === 7
    && ag0.children.length === 2
    && ag0.children[0]._class.has('is-active')
    && ag1.children[0]._class.has('is-past') && ag1.children[1]._class.has('is-active')
    && synced.length === 2 && synced[0].meta === '5 Min.');

  const modularChartsValid = validateSpec({
    topics: [{
      name: 'Charts',
      slides: [{
        title: 'Neue Charts',
        modules: [
          { type: 'chart', kind: 'combo', cfg: { labels: ['A', 'B'], series: [{ name: 'B', type: 'bar', values: [10, 20] }, { name: 'L', type: 'line', axis: 'right', values: [5, 8] }] } },
          { type: 'chart', kind: 'area', cfg: { labels: ['A', 'B'], series: [{ name: 'F', values: [12, 18] }] } },
          { type: 'chart', kind: 'radar', cfg: { axes: ['X', 'Y', 'Z'], series: [{ name: 'R', values: [70, 80, 90] }] } },
          { type: 'chart', kind: 'bubble', cfg: { items: [{ label: 'P1', x: 10, y: 20, size: 30 }] } },
          { type: 'chart', kind: 'bullet', cfg: { rows: [{ label: 'K1', value: 85, target: 80, max: 100 }] } }
        ]
      }]
    }]
  });
  const modularChartsInvalid = validateSpec({
    topics: [{
      name: 'BadCharts',
      slides: [{
        title: 'Bad',
        modules: [
          { type: 'chart', kind: 'combo', cfg: {} },
          { type: 'chart', kind: 'area', cfg: {} },
          { type: 'chart', kind: 'radar', cfg: {} },
          { type: 'chart', kind: 'bubble', cfg: {} },
          { type: 'chart', kind: 'bullet', cfg: {} }
        ]
      }]
    }]
  });
  const comboNode = renderModule({
    type: 'chart',
    kind: 'combo',
    cfg: {
      labels: ['Q1', 'Q2'],
      series: [
        { name: 'Umsatz', type: 'bar', values: [10, 20] },
        { name: 'Marge', type: 'line', axis: 'right', values: [15, 18] },
        { name: 'Ziel', type: 'line', axis: 'right', dashed: true, values: [16, 17] }
      ]
    }
  });
  A('chartsV combo/area/radar/bubble/bullet bestehen validateSpec() & erzeugen Auto-Legende',
    modularChartsValid.length === 0
    && modularChartsInvalid.length === 5
    && comboNode.children[0].tag === 'svg'
    && comboNode.children.some((c) => c._class && c._class.has('chart-auto-legend')));
}

/* ------------------------------------------- Smartphone-Remote (Phase 5) */

{
  const pin = generateRemotePin(6);
  A('generateRemotePin liefert 6-stelligen eindeutigen PIN ohne 0/O/1/I',
    /^[A-HJ-NP-Z2-9]{6}$/.test(pin));

  const lanIp = discoverLanIp({
    lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    en0: [{ address: '192.168.178.42', family: 'IPv4', internal: false }],
    utun3: [{ address: '10.8.0.5', family: 'IPv4', internal: false }]
  });
  A('discoverLanIp bevorzugt nicht-VPN private IPv4 vor utun/Loopback', lanIp === '192.168.178.42');
  A('discoverLanIp faellt offline auf 127.0.0.1 zurueck', discoverLanIp({}) === '127.0.0.1');

  const session = createRemoteSession(4199, { pin: 'AB7K9P', ip: '192.168.1.20' });
  A('isValidToken akzeptiert exakten & kleingeschriebenen PIN',
    session.isValidToken('AB7K9P') && session.isValidToken(' ab7k9p '));
  A('isValidToken lehnt fehlenden, zu kurzen oder falschen Token strikt ab',
    !session.isValidToken('') && !session.isValidToken('AB7K9') && !session.isValidToken('WRONG1') && !session.isValidToken(null));

  const mockReqHeader = { headers: { 'x-showkit-token': 'HDR123' } };
  const mockUrl = new URL('http://127.0.0.1:4199/remote?token=QRY456');
  A('extractToken liest Token aus Query, Header oder JSON-Body',
    session.extractToken({}, mockUrl, null) === 'QRY456'
    && session.extractToken(mockReqHeader, new URL('http://127.0.0.1:4199/remote'), null) === 'HDR123'
    && session.extractToken({}, new URL('http://127.0.0.1:4199/remote'), { token: 'BDY789' }) === 'BDY789');

  const okLaser = sanitizeRemoteEvent({ type: 'laser', xPct: 145, yPct: -12, active: true });
  const badEv = sanitizeRemoteEvent({ type: 'exec-shell' });
  A('sanitizeRemoteEvent klemmt Laser-Koordinaten [0..100] & weist unbekannte Typen ab',
    okLaser.ok && okLaser.event.xPct === 100 && okLaser.event.yPct === 0 && !badEv.ok);

  const info = session.getInfo(4199, 2);
  A('getInfo liefert QR-SVG, LAN-URL mit PIN & Geraetezaehler',
    info.enabled === true
    && info.url === 'http://192.168.1.20:4199/remote?token=AB7K9P'
    && info.connectedPhones === 2
    && info.qrSvg.includes('<svg') && info.qrSvg.includes('<path'));

  const termQr = renderQrTerminal(info.url);
  A('renderQrTerminal erzeugt kompakte mehrzeilige UTF-8-Bloecke',
    termQr.split('\n').length >= 10 && /[\u2580\u2584\u2588]/.test(termQr));

  const mobileHtml = buildRemoteHtml({ title: 'SecretDeck' });
  A('buildRemoteHtml enthaelt Controller-UI & leakt keinen Session-PIN im HTML',
    mobileHtml.includes('pinGate') && mobileHtml.includes('rTouchpad') && !mobileHtml.includes('AB7K9P'));
}

/* ------------------------------------------------ Zusammenfassung */


  // Chart Animation & Detached Live-Linked Legend
  {
    const multiMod = renderModule({
      type: 'chart',
      kind: 'lineMulti',
      refId: 'ch-anim-1',
      animate: false,
      legendPos: 'top',
      cfg: {
        categories: ['Q1', 'Q2'],
        series: [
          { name: 'Umsatz', color: '#38bdf8', values: [10, 20] },
          { name: 'Marge', color: '#34d399', values: [5, 12] }
        ]
      }
    }, { staticOnly: true });
    A('chart rendert Auto-Legende auch bei staticOnly:true (1:1 Editor)',
      !!multiMod.querySelector('.legend')
      && multiMod.dataset.chartAnimate === 'none'
      && multiMod.dataset.legendPos === 'top');

    const bodyEl = mkEl('div');
    const chartSpec = {
      type: 'chart',
      kind: 'lineMulti',
      refId: 'ch-link-1',
      legendPos: 'none',
      cfg: {
        categories: ['Q1', 'Q2'],
        series: [
          { name: 'A', color: '#38bdf8', values: [10, 20] },
          { name: 'B', color: '#34d399', values: [5, 12] }
        ]
      }
    };
    const legSpec = { type: 'stackLegend', chartRefId: 'ch-link-1', layout: 'vertical' };
    const ctx = { bodyEl, modules: [chartSpec, legSpec] };
    const chEl = renderModule(chartSpec, ctx);
    const lgEl = renderModule(legSpec, ctx);
    A('stackLegend mit chartRefId synct Serien & respektiert layout:vertical',
      !chEl.querySelector('.legend')
      && lgEl.classList.contains('detached-chart-legend')
      && lgEl.dataset.legendLayout === 'vertical'
      && lgEl.querySelectorAll('.sw').length === 2);
  }


  // Collision-free value pills + showVals:false + labelOffsets
  {
    const overlapSvg = renderModule({
      type: 'chart',
      kind: 'lineMulti',
      cfg: {
        labels: ['P1', 'P2'],
        series: [
          { name: 'S1', color: '#111111', showVals: true, values: [241, 241] },
          { name: 'S2', color: '#c2410c', showVals: true, values: [230, 230] }
        ]
      }
    });
    const rects = overlapSvg.querySelectorAll('rect.vlab-bg');
    const r0 = rects[0], r1 = rects[1];
    const y0 = Number(r0?.getAttribute('y')), h0 = Number(r0?.getAttribute('height'));
    const y1 = Number(r1?.getAttribute('y')), h1 = Number(r1?.getAttribute('height'));
    const noOverlap = rects.length === 4 && (y0 + h0 <= y1 || y1 + h1 <= y0);
    A('lineMulti Werte-Pills (241 & 230) ueberlappen sich nicht', noOverlap);

    const hiddenVals = renderModule({
      type: 'chart',
      kind: 'lineMulti',
      cfg: {
        showVals: false,
        labels: ['P1', 'P2'],
        series: [{ name: 'S1', showVals: true, values: [241, 241] }]
      }
    });
    A('chart cfg.showVals=false blendet alle Werte-Pills aus',
      hiddenVals.querySelectorAll('.vlab').length === 0);

    const kpiEl = renderModule({
      type: 'kpiCards',
      items: [{ label: 'Bilanzsumme', value: 8527, unit: 'TEUR', delta: 6030, tone: 'down', sub: 'zu Vorperiode', sparkline: [4525, 5986, 8527] }]
    });
    const cxHtml = kpiEl.querySelector('.cx')?.innerHTML || '';
    A('kpiCards rendert Mini-Sparkline (.kpi-spark), .kpi-sub & ▼ bei tone=down',
      cxHtml.includes('kpi-spark') && cxHtml.includes('kpi-sub') && cxHtml.includes('zu Vorperiode') && cxHtml.includes('\u25BC'));

    const agEl = renderModule({
      type: 'agenda',
      mode: 'manual',
      columns: 2,
      size: 'large',
      items: [{ title: 'Punkt 1' }, { title: 'Punkt 2' }]
    });
    A('agenda rendert mod-agenda-2col & mod-agenda-large',
      agEl.classList.contains('mod-agenda-2col') && agEl.classList.contains('mod-agenda-large'));
  }

console.log('\nErgebnis: ' + passCount + ' PASS, ' + failCount + ' FAIL');
process.exit(failCount ? 1 : 0);
