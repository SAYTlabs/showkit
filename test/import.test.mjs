/**
 * @file test/import.test.mjs: Pure-Node Zero-Dependency Test-Suite fuer alle
 * neuen Import-Funktionen (Deklaratives $import/$data/$src, Excel .xlsx,
 * PowerPoint .pptx, LLM-JSON Auto-Repair, Marp/Reveal.js Markdown & Direct-to-Slide).
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

import { hasSpecImports, resolveSpecImports, loadSpecFromFile } from '../src/spec-imports.js';
import { extractZipEntries, parseXlsxBuffer, extractXlsxSheetTable, parsePptxBuffer } from '../src/import-ooxml.js';
import {
  parseMarkdownToSpec,
  parseJsonToSpec,
  detectImportFormat,
  parseImportSource,
  extractModulesFromImport,
  buildImageGalleryModules,
  buildImageSlides
} from '../src/wysiwyg/markdown-import.js';
import { exportSpecHtml, filterSpecBySlideIndices } from '../src/export.js';
import { createDeck, validateAndLint } from '../src/sdk/index.js';

let pass = 0;
let fail = 0;
function A(label, cond, detail = '') {
  if (cond) {
    pass += 1;
    console.log('PASS ', label);
  } else {
    fail += 1;
    console.error('FAIL ', label, detail ? '-> ' + detail : '');
  }
}

/* ------------------------------------------------------------------ ZIP Helper */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP writer supporting Method 0 (STORE) and Method 8 (DEFLATE) for fixtures. */
function buildZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  files.forEach(({ name, content, deflate = true }) => {
    const nameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8');
    const method = deflate ? 8 : 0;
    const compBuf = deflate ? zlib.deflateRawSync(rawBuf) : rawBuf;
    const crc = crc32(rawBuf);

    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compBuf.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);

    locals.push(lh, nameBuf, compBuf);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + compBuf.length;
  });

  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...locals, cdBuf, eocd]);
}

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64'
);

function buildSampleXlsxBuffer() {
  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Umsatz" sheetId="1" r:id="rId1"/>
    <sheet name="Notizen" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;
  const wbRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
</Relationships>`;
  const sharedStringsXml = `<?xml version="1.0" encoding="UTF-8"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="5" uniqueCount="5">
  <si><t>Quartal</t></si>
  <si><t>Umsatz</t></si>
  <si><t>Ziel</t></si>
  <si><t>Q1 &amp; Start</t></si>
  <si><r><t>Q2 </t></r><r><t>Wachstum</t></r></si>
</sst>`;
  const stylesXml = `<?xml version="1.0" encoding="UTF-8"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cellXfs count="2">
    <xf numFmtId="0"/>
    <xf numFmtId="14"/>
  </cellXfs>
</styleSheet>`;
  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="2"><c r="B2" t="s"><v>0</v></c><c r="C2" t="s"><v>1</v></c><c r="D2" t="s"><v>2</v></c></row>
    <row r="3"><c r="B3" t="s"><v>3</v></c><c r="C3"><v>120</v></c><c r="D3"><v>100</v></c></row>
    <row r="4"><c r="B4" t="s"><v>4</v></c><c r="C4"><v>185.5</v></c><c r="D4"><v>150</v></c></row>
    <row r="5"><c r="B5" t="inlineStr"><is><t>Q3 Final</t></is></c><c r="C5"><v>240</v></c><c r="D5"><v>200</v></c></row>
  </sheetData>
</worksheet>`;
  const sheet2Xml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Thema</t></is></c><c r="B1" t="inlineStr"><is><t>Datum</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Board Review</t></is></c><c r="B2" s="1"><v>45300</v></c></row>
  </sheetData>
</worksheet>`;

  return buildZip([
    { name: 'xl/workbook.xml', content: workbookXml, deflate: true },
    { name: 'xl/_rels/workbook.xml.rels', content: wbRels, deflate: false },
    { name: 'xl/sharedStrings.xml', content: sharedStringsXml, deflate: true },
    { name: 'xl/styles.xml', content: stylesXml, deflate: true },
    { name: 'xl/worksheets/sheet1.xml', content: sheet1Xml, deflate: true },
    { name: 'xl/worksheets/sheet2.xml', content: sheet2Xml, deflate: false }
  ]);
}

function buildSamplePptxBuffer() {
  const presXml = `<?xml version="1.0" encoding="UTF-8"?>
<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
</p:presentation>`;
  const presRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
</Relationships>`;
  const slide1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld><p:spTree>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Title 1"/><p:nvPr><p:ph type="ctrTitle"/></p:nvPr></p:nvSpPr>
      <p:txBody><a:p><a:r><a:t>Q4 Strategie &amp; Ausblick</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="3" name="Subtitle 2"/><p:nvPr><p:ph type="subTitle"/></p:nvPr></p:nvSpPr>
      <p:txBody><a:p><a:r><a:t>Native PowerPoint Import</a:t></a:r></a:p></p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
</p:sld>`;
  const slide1Rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdN1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
</Relationships>`;
  const notes1Xml = `<?xml version="1.0" encoding="UTF-8"?>
<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld><p:spTree>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
      <p:txBody><a:p><a:r><a:t>Wichtige Begruessungsnotiz fuer den Vortrag.</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="3" name="Slide Number"/><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr>
      <p:txBody><a:p><a:r><a:t>1</a:t></a:r></a:p></p:txBody>
    </p:sp>
  </p:spTree></p:cSld>
</p:notes>`;
  const slide2Xml = `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <p:cSld><p:spTree>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="2" name="Title"/><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
      <p:txBody><a:p><a:r><a:t>Kennzahlen &amp; Medien</a:t></a:r></a:p></p:txBody>
    </p:sp>
    <p:sp>
      <p:nvSpPr><p:cNvPr id="3" name="Bullets"/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
      <p:spPr><a:xfrm><a:off x="609600" y="1371600"/><a:ext cx="5000000" cy="2400000"/></a:xfrm></p:spPr>
      <p:txBody>
        <a:p><a:pPr><a:buChar char="•"/></a:pPr><a:r><a:rPr b="1"/><a:t>Wachstum:</a:t></a:r><a:r><a:t> +38 % YoY</a:t></a:r></a:p>
        <a:p><a:pPr><a:buChar char="•"/></a:pPr><a:r><a:rPr i="1"/><a:t>Marge stabil</a:t></a:r></a:p>
      </p:txBody>
    </p:sp>
    <p:graphicFrame>
      <p:xfrm><a:off x="609600" y="4000000"/><a:ext cx="5000000" cy="1800000"/></p:xfrm>
      <a:graphic><a:graphicData><a:tbl>
        <a:tr><a:tc><a:txBody><a:p><a:r><a:t>Region</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>ARR</a:t></a:r></a:p></a:txBody></a:tc></a:tr>
        <a:tr><a:tc><a:txBody><a:p><a:r><a:t>DACH</a:t></a:r></a:p></a:txBody></a:tc><a:tc><a:txBody><a:p><a:r><a:t>4.2M</a:t></a:r></a:p></a:txBody></a:tc></a:tr>
      </a:tbl></a:graphicData></a:graphic>
    </p:graphicFrame>
    <p:pic>
      <p:nvPicPr><p:cNvPr id="5" name="Produktbild" descr="Architektur Diagramm"/></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rIdImg1"/></p:blipFill>
      <p:spPr><a:xfrm><a:off x="6400000" y="1371600"/><a:ext cx="5000000" cy="3600000"/></a:xfrm></p:spPr>
    </p:pic>
  </p:spTree></p:cSld>
</p:sld>`;
  const slide2Rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;

  return buildZip([
    { name: 'ppt/presentation.xml', content: presXml },
    { name: 'ppt/_rels/presentation.xml.rels', content: presRels },
    { name: 'ppt/slides/slide1.xml', content: slide1Xml },
    { name: 'ppt/slides/_rels/slide1.xml.rels', content: slide1Rels },
    { name: 'ppt/notesSlides/notesSlide1.xml', content: notes1Xml },
    { name: 'ppt/slides/slide2.xml', content: slide2Xml },
    { name: 'ppt/slides/_rels/slide2.xml.rels', content: slide2Rels },
    { name: 'ppt/media/image1.png', content: TINY_PNG, deflate: false }
  ]);
}

/* ============================================================================
 * 1. ZERO-DEPENDENCY EXCEL (.xlsx) & POWERPOINT (.pptx)
 * ============================================================================ */
console.log('\n=== 1. Zero-Dependency Excel (.xlsx) & PowerPoint (.pptx) ===\n');

const xlsxBuf = buildSampleXlsxBuffer();
{
  const zipMap = extractZipEntries(xlsxBuf);
  A('extractZipEntries entpackt STORE- und DEFLATE-Eintraege sicher',
    zipMap.has('xl/workbook.xml') && zipMap.has('xl/worksheets/sheet1.xml') && zipMap.has('xl/worksheets/sheet2.xml'));

  const res = parseXlsxBuffer(xlsxBuf, { filename: 'Q4-Finanzen.xlsx' });
  const s1 = res.spec.topics[0].slides[0];
  const s2 = res.spec.topics[0].slides[1];
  const tbl1 = s1.modules.find((m) => m.type === 'table');
  const ch1 = s1.modules.find((m) => m.type === 'chart');
  const tbl2 = s2.modules.find((m) => m.type === 'table');
  A('parseXlsxBuffer parst Multi-Sheet Excel (SharedStrings, RichText, InlineStr, Offset B2:D5, Datum) -> Tabelle + Chart',
    res.ok && res.slideCount === 2
    && s1.title === 'Umsatz'
    && tbl1?.headers.join('|') === 'Quartal|Umsatz|Ziel'
    && tbl1?.rows[0][0] === 'Q1 &amp; Start'
    && tbl1?.rows[1][0] === 'Q2 Wachstum'
    && tbl1?.rows[2][0] === 'Q3 Final'
    && ch1?.kind === 'lineMulti'
    && (ch1?.cfg?.source?.tableId === tbl1.refId || ch1?.dataSource?.tableRefId === tbl1.refId)
    && tbl2?.rows[0][1] === '2024-01-09',
    JSON.stringify({ headers: tbl1?.headers, rows: tbl1?.rows, dateCell: tbl2?.rows?.[0]?.[1], chartKind: ch1?.kind }));

  const extracted = extractXlsxSheetTable(xlsxBuf, 'Umsatz');
  A('extractXlsxSheetTable liefert einzelnes Tabellenblatt per Name',
    extracted.sheetName === 'Umsatz' && extracted.headers.length === 3 && extracted.rows.length === 3);
}

{
  const pptxBuf = buildSamplePptxBuffer();
  const savedAssets = [];
  const res = parsePptxBuffer(pptxBuf, {
    filename: 'Board-Deck.pptx',
    onAsset: ({ filename, mime, buffer }) => {
      savedAssets.push({ filename, mime, bytes: buffer.length });
      return `assets/pptx-${filename}`;
    }
  });
  const s1 = res.spec.topics[0].slides[0];
  const s2 = res.spec.topics[0].slides[1];
  const listMod = s2.modules.find((m) => m.type === 'list');
  const tblMod = s2.modules.find((m) => m.type === 'table');
  const imgMod = s2.modules.find((m) => m.type === 'image');

  A('parsePptxBuffer extrahiert Folienreihenfolge, Titel, Notes (ohne sldNum), Bullets (Bold/Italic), Tabelle, Bild & EMU-Boxen',
    res.ok && res.slideCount === 2 && res.assetCount === 1
    && s1.title === 'Q4 Strategie & Ausblick' && s1.centered === true
    && s1.notes === 'Wichtige Begruessungsnotiz fuer den Vortrag.'
    && s2.title === 'Kennzahlen & Medien'
    && listMod?.items?.[0]?.includes('<b>Wachstum:</b>')
    && listMod?.items?.[1]?.includes('<i>Marge stabil</i>')
    && tblMod?.headers?.join('|') === 'Region|ARR' && tblMod?.rows?.[0]?.[0] === 'DACH'
    && imgMod?.src === 'assets/pptx-image1.png' && imgMod?.alt === 'Architektur Diagramm'
    && savedAssets.length === 1 && savedAssets[0].bytes === TINY_PNG.length
    && imgMod?._editor?.x > 400 && imgMod?._editor?.w > 300,
    JSON.stringify({ s1Notes: s1.notes, listItems: listMod?.items, img: imgMod }));
}

/* ============================================================================
 * 2. DEKLARATIVE $import / $data / $src REFERENZEN + EXPORT + SDK
 * ============================================================================ */
console.log('\n=== 2. Deklarative $import, $data & $src Referenzen ===\n');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-import-test-'));
try {
  const sharedDir = path.join(tmpDir, 'shared');
  const sharedAssetsDir = path.join(sharedDir, 'assets');
  const dataDir = path.join(tmpDir, 'data');
  const deckDir = path.join(tmpDir, 'main-deck');
  fs.mkdirSync(sharedAssetsDir, { recursive: true });
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(deckDir, { recursive: true });

  fs.writeFileSync(path.join(sharedAssetsDir, 'badge.png'), TINY_PNG);
  fs.writeFileSync(path.join(sharedDir, 'master.json'), JSON.stringify({
    brand: '<b>Shared Master</b>',
    topics: [
      {
        name: 'Unternehmen',
        slides: [
          {
            title: 'Ueber uns',
            modules: [
              { type: 'heading', text: 'Shared Intro', level: 2 },
              { type: 'image', src: 'assets/badge.png', alt: 'Logo' }
            ]
          },
          {
            title: 'Disclaimer',
            modules: [{ type: 'foot', html: 'Vertraulich 2026' }]
          }
        ]
      }
    ]
  }, null, 2));

  fs.writeFileSync(path.join(sharedDir, 'footer-mod.json'), JSON.stringify({
    type: 'foot',
    html: 'Quelle: Interne Auswertung'
  }));

  fs.writeFileSync(path.join(dataDir, 'q4.csv'), 'Monat;Umsatz;Plan\nOkt;110;100\nNov;145;120\nDez;190;150\n', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'kpis.json'), JSON.stringify([
    { Bereich: 'Cloud', Wert: '4.8M' },
    { Bereich: 'AI', Wert: '2.1M' }
  ]));
  fs.writeFileSync(path.join(dataDir, 'budget.xlsx'), xlsxBuf);
  fs.writeFileSync(path.join(dataDir, 'demo.py'), 'import os\ndef calc(x):\n    return x * 2\nprint(calc(21))\n', 'utf8');
  fs.writeFileSync(path.join(dataDir, 'intro.md'), 'Automatisch **geladen** aus externer Datei.', 'utf8');

  const mainSpecPath = path.join(deckDir, 'deck-spec.json');
  const builder = createDeck({ title: 'Modularer Report', theme: 'midnight' })
    .importTopic('../shared/master.json#topic:Unternehmen')
    .topic('Live-Daten', (t) => {
      t.slide('CSV + Excel + Code', { layout: 'flow' }, (s) => {
        s.tableFromFile('../data/q4.csv', { limit: 2 });
        s.chartFromFile('line', '../data/q4.csv', { title: 'Umsatztrend' }, { xCol: 'Monat', yCols: ['Umsatz'] });
        s.tableFromFile('../data/budget.xlsx#Umsatz');
        s.tableFromFile('../data/kpis.json');
        s.codeFromFile('../data/demo.py', { lines: '2-3' });
        s.raw({ type: 'paragraph', $src: '../data/intro.md' });
        s.importModule('../shared/footer-mod.json');
      });
      // DAG reuse: same disclaimer slide imported twice with override!
      t.importSlide('../shared/master.json#slide:Disclaimer', { title: 'Hinweis 1' });
      t.importSlide('../shared/master.json#slide:1', { title: 'Hinweis 2' });
    });

  // Save preserving raw $import directives, then load & export!
  const saved = builder.save(mainSpecPath, { preserveImports: true, allowRoots: [tmpDir] });
  const diskRaw = JSON.parse(fs.readFileSync(mainSpecPath, 'utf8'));
  A('SDK save({ preserveImports: true }) validiert aufgeloest & schreibt deklarative $import/$data/$src auf Disk',
    saved.ok && hasSpecImports(diskRaw) && diskRaw.topics[0].$import === '../shared/master.json#topic:Unternehmen');

  const loaded = loadSpecFromFile(mainSpecPath, { allowRoots: [path.dirname(path.dirname(mainSpecPath))] });
  const resolvedSpec = loaded.spec;
  const liveSlide = resolvedSpec.topics[1].slides[0];
  const imgFromShared = resolvedSpec.topics[0].slides[0].modules.find((m) => m.type === 'image');
  const csvTable = liveSlide.modules[0];
  const csvChart = liveSlide.modules[1];
  const xlsxTable = liveSlide.modules[2];
  const jsonTable = liveSlide.modules[3];
  const pyCode = liveSlide.modules[4];
  const mdPara = liveSlide.modules[5];
  const footMod = liveSlide.modules[6];

  A('resolveSpecImports loest Topic-, Slide- (inkl. DAG-Mehrfachnutzung), Modul-Imports & externe Assets als Data-URI auf',
    !hasSpecImports(resolvedSpec)
    && resolvedSpec.topics.length === 2
    && resolvedSpec.topics[1].slides.length === 3
    && resolvedSpec.topics[1].slides[1].title === 'Hinweis 1'
    && resolvedSpec.topics[1].slides[2].title === 'Hinweis 2'
    && imgFromShared?.src?.startsWith('data:image/png;base64,')
    && footMod?.type === 'foot' && footMod.html.includes('Interne Auswertung'));

  A('resolveSpecImports loest $data (.csv + $limit, Chart $xCol/$yCols, .xlsx#Sheet, .json) & $src (Code $lines + lang, MD)',
    csvTable.rows.length === 2 && csvTable.headers.join(',') === 'Monat,Umsatz,Plan'
    && csvChart.type === 'chart' && csvChart.cfg.data?.length === 3 && csvChart.cfg.data[2].value === 190
    && xlsxTable.rows.length === 3 && xlsxTable.rows[0][0] === 'Q1 & Start'
    && jsonTable.headers.join(',') === 'Bereich,Wert' && jsonTable.rows[0][1] === '4.8M'
    && pyCode.lang === 'python' && pyCode.code === 'def calc(x):\n    return x * 2'
    && mdPara.html.includes('<b>geladen</b>'),
    JSON.stringify({ pyCode, mdPara, csvRows: csvTable.rows.length, xlsxRows: xlsxTable.rows.length }));

  const htmlExp = exportSpecHtml(mainSpecPath, { allowRoots: [path.dirname(path.dirname(mainSpecPath))], title: 'Modular Export' });
  A('exportSpecHtml bundelt Specs mit $import/$data/$src vollstaendig offline (0 offene Referenzen)',
    htmlExp.html.includes('Shared Intro')
    && htmlExp.html.includes('def calc(x):')
    && (htmlExp.html.includes('Q1 &amp; Start') || htmlExp.html.includes('Q1 & Start'))
    && !htmlExp.html.includes('"$import"') && !htmlExp.html.includes('"$data"') && !htmlExp.html.includes('"$src"'));

  // Cycle detection
  fs.writeFileSync(path.join(sharedDir, 'cyc-a.json'), JSON.stringify({ name: 'A', slides: [{ $import: './cyc-b.json' }] }));
  fs.writeFileSync(path.join(sharedDir, 'cyc-b.json'), JSON.stringify({ name: 'B', slides: [{ $import: './cyc-a.json' }] }));
  let cycleErr = '';
  try {
    resolveSpecImports({ topics: [{ $import: './cyc-a.json' }] }, { baseDir: sharedDir });
  } catch (e) {
    cycleErr = e.message;
  }
  A('Zyklischer $import (A -> B -> A) wird sauber erkannt & abgelehnt', /Zyklischer \$import/i.test(cycleErr), cycleErr);

  // Path traversal guard
  let traversalErr = '';
  try {
    resolveSpecImports({ topics: [{ $import: '../shared/master.json' }] }, { baseDir: deckDir, allowRoot: deckDir });
  } catch (e) {
    traversalErr = e.message;
  }
  A('allowRoot blockiert Pfad-Ausbruch ausserhalb des erlaubten Verzeichnisses', /ausserhalb des erlaubten Bereichs/i.test(traversalErr), traversalErr);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

/* ============================================================================
 * 3. LLM-JSON AUTO-REPAIR, MARP/REVEAL.JS MARKDOWN & DIRECT-TO-SLIDE
 * ============================================================================ */
console.log('\n=== 3. LLM-JSON Auto-Repair, Marp/Reveal.js Markdown & Direct-to-Slide ===\n');

{
  const llmReply = [
    'Hier ist das gewuenschte Saeulendiagramm als ShowKit-Modul:',
    '```json',
    '{',
    '  "type": "barchart",',
    '  "cfg": {',
    '    "title": "ARR nach Region",',
    '    "data": [',
    '      { "label": "DACH", "value": "4.2" },',
    '      { "label": "US", "value": "6.8" },',
    '    ]',
    '  },',
    '}',
    '```',
    'Sag gerne Bescheid fuer Anpassungen!'
  ].join('\n');

  const detected = detectImportFormat(llmReply);
  const parsed = parseImportSource(llmReply);
  const mod = parsed.spec?.topics?.[0]?.slides?.[0]?.modules?.[0];
  const check = validateAndLint(parsed.spec);

  A('LLM-Antwort mit ```json```-Block, Trailing Commas & Modul-Alias ("barchart") wird auto-erkannt & repariert',
    detected === 'json' && parsed.ok
    && mod?.type === 'chart' && mod?.kind === 'bar'
    && mod?.cfg?.data?.[0]?.value === 4.2
    && parsed.repairs.length >= 2 && check.ok,
    JSON.stringify({ detected, ok: parsed.ok, mod, repairs: parsed.repairs }));

  const directMods = extractModulesFromImport(parsed.spec);
  A('extractModulesFromImport liefert platzierbare Module mit gueltigen _editor-Koordinaten auf 960x540',
    directMods.length === 1 && directMods[0].type === 'chart'
    && directMods[0]._editor.x >= 0 && directMods[0]._editor.w > 0
    && directMods[0]._editor.x + directMods[0]._editor.w <= 960
    && directMods[0]._editor.y + directMods[0]._editor.h <= 540);
}

{
  const marpRevealMd = [
    '---',
    'marp: true',
    'title: Marp & Reveal Demo',
    'theme: gaia',
    'transition: fade',
    'footer: ShowKit 2026',
    '---',
    '',
    '<!-- _class: lead -->',
    '# Hauptkapitel',
    '',
    '<!-- note: Eroffnung sprechen -->',
    '',
    '===',
    '',
    '## Vergleichstabelle',
    '',
    '| Feature | Status |',
    '| --- | --- |',
    '| Excel | Fertig |',
    '| PPTX | Fertig |',
    '',
    '<!-- _transition: zoom -->',
    '<!-- _paginate: false -->',
    'Note: Zweite Folie kompakt erklaeren'
  ].join('\n');

  const spec = parseMarkdownToSpec(marpRevealMd);
  const s1 = spec.topics[0].slides[0];
  const s2 = spec.topics[0].slides[1];
  const tbl = s2?.modules?.find((m) => m.type === 'table');

  A('Marp/Reveal.js Markdown: Frontmatter (theme/transition/footer), === Trenner, Direktiven ohne Notes-Leak & Pipe-Tabelle',
    spec.transition === 'fade'
    && (spec.master?.footerText || spec.master?.footer) === 'ShowKit 2026'
    && spec.topics[0].slides.length === 2
    && s1.centered === true && s1.notes === 'Eroffnung sprechen'
    && s2.transition === 'zoom' && s2.notes === 'Zweite Folie kompakt erklaeren'
    && tbl?.headers?.join('|') === 'Feature|Status' && tbl?.rows?.length === 2,
    JSON.stringify({ transition: spec.transition, s1Notes: s1.notes, s2Notes: s2.notes, s2Trans: s2?.transition, tbl }));
}

{
  const imgs = [
    { src: 'assets/a.png', filename: '01-dashboard.png' },
    { src: 'assets/b.png', filename: '02-architektur.png' },
    { src: 'assets/c.png', filename: '03-roadmap.png' },
    { src: 'assets/d.png', filename: '04-team.png' }
  ];
  const gallery = buildImageGalleryModules(imgs);
  const boxesOverlap = (a, b) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
  let anyOverlap = false;
  for (let i = 0; i < gallery.length; i++) {
    for (let j = i + 1; j < gallery.length; j++) {
      if (boxesOverlap(gallery[i]._editor, gallery[j]._editor)) anyOverlap = true;
    }
  }
  const imgSlides = buildImageSlides(imgs);
  A('buildImageGalleryModules & buildImageSlides erzeugen 0-Ueberlappungs-Galerie & 1-Bild-pro-Folie',
    gallery.length === 4 && !anyOverlap
    && gallery.every((m) => m._editor.x + m._editor.w <= 960 && m._editor.y + m._editor.h <= 540)
    && imgSlides.length === 4 && imgSlides[0].title === '01 dashboard');

  const multiTopicSpec = {
    brand: '<b>FilterTest</b>',
    topics: [
      { name: 'T1', slides: [{ title: 'S0', modules: [] }, { title: 'S1', modules: [] }] },
      { name: 'T2', slides: [{ title: 'S2', modules: [] }] },
      { name: 'T3', slides: [{ title: 'S3', modules: [] }, { title: 'S4', modules: [] }] }
    ]
  };
  const filtered = filterSpecBySlideIndices(multiTopicSpec, [1, 4]);
  A('filterSpecBySlideIndices filtert selektierte Folien und entfernt leere Kapitel',
    filtered.topics.length === 2
    && filtered.topics[0].name === 'T1' && filtered.topics[0].slides.length === 1 && filtered.topics[0].slides[0].title === 'S1'
    && filtered.topics[1].name === 'T3' && filtered.topics[1].slides.length === 1 && filtered.topics[1].slides[0].title === 'S4');

  const { buildEditablePptxBuffer } = await import('../src/export.js');
  const pptxSpec = {
    brand: 'EditableTest',
    topics: [{
      name: 'Kapitel 1',
      slides: [{
        title: 'Editierbare Folie',
        modules: [
          { type: 'heading', text: 'Hallo PowerPoint', _editor: { x: 40, y: 80, w: 400, h: 50 } },
          { type: 'table', headers: ['A', 'B'], rows: [['1', '2']], _editor: { x: 40, y: 160, w: 400, h: 160 } }
        ]
      }]
    }]
  };
  const pptxBuf = buildEditablePptxBuffer(pptxSpec);
  const parsedPptx = parsePptxBuffer(pptxBuf);
  const pSlide = parsedPptx.spec?.topics?.[0]?.slides?.[0];
  A('buildEditablePptxBuffer Roundtrip via parsePptxBuffer liefert Titel, Text & Tabelle',
    Boolean(pSlide)
    && pSlide.title === 'Editierbare Folie'
    && pSlide.modules.some((m) => m.type === 'table'));
}

console.log(`\n=== Import Zusammenfassung ===\nErgebnis: ${pass} PASS, ${fail} FAIL\n`);
if (fail > 0) process.exit(1);
