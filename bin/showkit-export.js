#!/usr/bin/env node
/**
 * showkit-export: buendelt ein JS- oder Spec-Deck in HTML, 16:9-PDF oder 16:9-PPTX.
 *
 * Usage:
 *   node bin/showkit-export.js <deck-ordner|deck.js|deck-spec.json> --out <out.html|out.pdf|out.pptx> [--title "Text"]
 *   node bin/showkit-export.js <deck-ordner|deck.js|deck-spec.json> --pdf <out.pdf> [--pptx <out.pptx>] [--title "Text"]
 *   node bin/showkit-export.js [--spec] <deck.js|deck-spec.json> <out.html> [--title "Text"]
 */

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildEditablePptxBuffer,
  exportDeckHtml,
  exportDeckPdf,
  exportDeckPptx,
  exportSpecHtml,
  exportSpecPdf,
  exportSpecPptx,
  inlineSpecAssets
} from '../src/export.js';
import { resolveSpecImports } from '../src/spec-imports.js';

function die(msg) {
  console.error('showkit-export: ' + msg);
  process.exit(1);
}

export function printHelp() {
  console.log('Usage: node bin/showkit-export.js <deck-ordner|deck.js|deck-spec.json> [Optionen]');
  console.log('       node bin/showkit-export.js <deck.js> <out.html> [--title "Text"]');
  console.log('       node bin/showkit-export.js --spec <deck-spec.json> <out.html> [--title "Text"]');
  console.log('');
  console.log('Optionen:');
  console.log('  --out <datei>    Ausgabepfad (.html, .pdf oder .pptx wird automatisch erkannt)');
  console.log('  --pdf <datei>    Exportiert als 16:9 Multi-Page-PDF (via Playwright Chromium)');
  console.log('  --handout <typ>  PDF-Handout-Layout: "notes" (2 Folien + Notizen, A4) oder "grid4" (4er-Uebersicht, A4 quer)');
  console.log('  --pptx <datei>   Exportiert als 16:9 OpenXML-PPTX (via Playwright Chromium)');
  console.log('  --step-slides    Exportiert Klick-Schritte (step) jeweils als eigene PDF/PPTX-Folie');
  console.log('  --spec           Erzwingt Spec-Modus (deck-spec.json)');
  console.log('  --title "Text"   Dokumenttitel im HTML-<title>');
  console.log('  -h, --help       Diese Hilfe anzeigen');
}

export function parseExportArgs(argv) {
  let deck = null;
  let out = null;
  let pdf = null;
  let pptx = null;
  let pptxEditable = null;
  let includeHidden = false;
  let title = null;
  let handout = null;
  let specMode = false;
  let stepSlides = false;
  let help = false;

  const takeValue = (flag, inlineVal, i) => {
    if (inlineVal !== undefined) return { val: inlineVal, nextIdx: i };
    if (i + 1 >= argv.length) throw new Error('Wert erwartet nach ' + flag);
    return { val: argv[i + 1], nextIdx: i + 1 };
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') {
      help = true;
      continue;
    }
    if (a === '--spec') {
      specMode = true;
      continue;
    }
    if (a === '--step-slides') {
      stepSlides = true;
      continue;
    }
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inlineVal = eq !== -1 ? a.slice(eq + 1) : undefined;

    if (flag === '--title') {
      const r = takeValue(flag, inlineVal, i);
      title = r.val;
      i = r.nextIdx;
    } else if (flag === '--out' || flag === '-o') {
      const r = takeValue(flag, inlineVal, i);
      out = r.val;
      i = r.nextIdx;
    } else if (flag === '--pdf') {
      const r = takeValue(flag, inlineVal, i);
      pdf = r.val;
      i = r.nextIdx;
    } else if (flag === '--handout') {
      const r = takeValue(flag, inlineVal, i);
      handout = r.val;
      i = r.nextIdx;
    } else if (flag === '--pptx') {
      const r = takeValue(flag, inlineVal, i);
      pptx = r.val;
      i = r.nextIdx;
    } else if (flag === '--pptx-editable') {
      const r = takeValue(flag, inlineVal, i);
      pptxEditable = r.val;
      i = r.nextIdx;
    } else if (flag === '--include-hidden') {
      includeHidden = true;
    } else if (a.startsWith('-')) {
      throw new Error('unbekannte Option: ' + a);
    } else if (!deck) {
      deck = a;
    } else if (!out) {
      out = a;
    } else {
      throw new Error('zu viele Argumente (erwartet: <deck-ordner|deck.js|deck-spec.json> --out <datei>)');
    }
  }

  return { deck, out, pdf, pptx, pptxEditable, includeHidden, title, handout, specMode, stepSlides, help };
}

function classifyOutTarget(outPath) {
  const ext = path.extname(outPath).toLowerCase();
  if (ext === '.pdf') return 'pdf';
  if (ext === '.pptx') return 'pptx';
  return 'html';
}

async function runCli(argv) {
  const opts = parseExportArgs(argv);
  if (opts.help) {
    printHelp();
    process.exit(0);
  }
  if (!opts.deck) {
    die('Eingabepfad fehlt (<deck-ordner|deck.js|deck-spec.json>). Siehe --help');
  }

  const targets = [];
  if (opts.out) targets.push({ format: classifyOutTarget(opts.out), outFile: opts.out });
  if (opts.pdf) targets.push({ format: 'pdf', outFile: opts.pdf });
  if (opts.pptx) targets.push({ format: 'pptx', outFile: opts.pptx });
  if (opts.pptxEditable) targets.push({ format: 'pptx-editable', outFile: opts.pptxEditable });

  if (!targets.length) {
    die('Ausgabepfad fehlt (--out, --pdf oder --pptx). Siehe --help');
  }

  const deckResolved = path.resolve(opts.deck);
  const useSpecFn = opts.specMode && (!fs.existsSync(deckResolved) || !fs.statSync(deckResolved).isDirectory());

  for (const t of targets) {
    const expOpts = {
      title: opts.title || undefined,
      outFile: t.outFile,
      spec: opts.specMode,
      stepSlides: opts.stepSlides,
      includeHidden: opts.includeHidden,
      includeHidden: opts.includeHidden,
      layout: opts.handout || undefined
    };
    if (t.format === 'html') {
      const ok = useSpecFn
        ? exportSpecHtml(opts.deck, expOpts)
        : exportDeckHtml(opts.deck, expOpts);
      console.log('showkit-export: HTML ' + ok.modules.length + ' Module, ' + (ok.bytes / 1024).toFixed(1) + ' KB -> ' + ok.outFile);
    } else if (t.format === 'pdf') {
      const ok = useSpecFn
        ? await exportSpecPdf(opts.deck, expOpts)
        : await exportDeckPdf(opts.deck, expOpts);
      console.log('showkit-export: PDF ' + ok.pages + ' Folien, ' + (ok.bytes / 1024).toFixed(1) + ' KB -> ' + ok.outFile);
    } else if (t.format === 'pptx') {
      const ok = useSpecFn
        ? await exportSpecPptx(opts.deck, expOpts)
        : await exportDeckPptx(opts.deck, expOpts);
      console.log('showkit-export: PPTX ' + ok.slides + ' Folien, ' + (ok.bytes / 1024).toFixed(1) + ' KB -> ' + ok.outFile);
    } else if (t.format === 'pptx-editable') {
      const specPath = fs.statSync(deckResolved).isDirectory()
        ? path.join(deckResolved, 'deck-spec.json')
        : deckResolved;
      if (!fs.existsSync(specPath)) {
        die('deck-spec.json fuer --pptx-editable nicht gefunden: ' + specPath);
      }
      const rawSpec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
      const baseDir = path.dirname(specPath);
      const resolved = resolveSpecImports(rawSpec, { baseDir });
      const spec = inlineSpecAssets(resolved && resolved.spec ? resolved.spec : rawSpec, baseDir);
      const buf = buildEditablePptxBuffer(spec, { baseDir, includeHidden: opts.includeHidden });
      fs.mkdirSync(path.dirname(path.resolve(t.outFile)), { recursive: true });
      fs.writeFileSync(t.outFile, buf);
      console.log('showkit-export: PPTX (editierbar) ' + (buf.length / 1024).toFixed(1) + ' KB -> ' + t.outFile);
    }
  }
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch (_) {
    return false;
  }
})();

if (isMain) {
  runCli(process.argv.slice(2)).catch((e) => die(e && e.message ? e.message : String(e)));
}
