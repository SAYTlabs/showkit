#!/usr/bin/env node
/**
 * showkit-export: bündelt eine Deck-Datei plus alle relativen Importe in eine
 * einzelne, überall teilbare HTML-Datei (kein Server nötig).
 *
 * Usage: node bin/showkit-export.js <deck.js> <out.html> [--title "Text"]
 */

import { exportHtml, exportSpecHtml } from '../src/export.js';
import fs from 'node:fs';
import path from 'node:path';

function die(msg) {
  console.error('showkit-export: ' + msg);
  process.exit(1);
}

const args = process.argv.slice(2);
let deck = null, out = null, title = null, specMode = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--title') { title = args[++i]; }
  else if (a === '--spec') { specMode = true; }
  else if (a === '--help' || a === '-h') {
    console.log('Usage: node bin/showkit-export.js <deck.js> <out.html> [--title "Text"]');
    console.log('       node bin/showkit-export.js --spec <deck-spec.json> <out.html> [--title "Text"]');
    process.exit(0);
  } else if (!deck) deck = a;
  else if (!out) out = a;
  else die('zu viele Argumente (erwartet: <deck.js|deck-spec.json> <out.html> [--title "Text"])');
}
if (!deck || !out) die('erwartet: <deck.js|deck-spec.json> <out.html> [--title "Text"]');

try {
  const ok = specMode
    ? exportSpecHtml(deck, title)
    : exportHtml(deck, title);
  const outAbs = path.resolve(out);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, ok.html);
  console.log('showkit-export: ' + ok.modules.length + ' Module, ' + (Buffer.byteLength(ok.html) / 1024).toFixed(1) + ' KB -> ' + outAbs);
} catch (e) {
  die(e.message);
}
