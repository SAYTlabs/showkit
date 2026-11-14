/**
 * @file export.js: ESM-Bundler + Single-File-HTML-Export.
 *
 * Bewusste Einschränkungen (laut scheitern, nicht still strippen):
 * - Nur einzeilige benannte Importe: import { a, b } from './x.js';
 * - Nur export const / export function; export { name }-Listen werden gestript.
 * - Default-Exports und export * brechen mit klarer Meldung ab, denn still
 *   strippen würde aus `export default function(){}` ein ungültiges Statement
 *   machen und zwei Default-Exports dennoch still kollidieren lassen.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const NAMED_IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]\s*;?\s*$/;

/**
 * Liest eine Moduldatei, entfernt Import-Zeilen, stript `export ` und
 * sammelt relative Abhängigkeiten. Wirft laut bei nicht unterstützter Syntax.
 * @param {string} file absoluter Pfad
 * @returns {{file: string, code: string, deps: string[]}}
 */
function readModule(file) {
  let src;
  try {
    src = fs.readFileSync(file, 'utf8');
  } catch (e) {
    throw new Error('showkit-export: Modul nicht lesbar: ' + file + ' (' + e.message + ')');
  }
  const lines = src.split(/\r?\n/);
  const out = [];
  const deps = [];
  const dir = path.dirname(file);

  lines.forEach((line, i) => {
    const t = line.trim();
    if (!t) { out.push(line); return; }

    if (t.startsWith('import ')) {
      const m = t.match(NAMED_IMPORT_RE);
      if (!m) {
        throw new Error('showkit-export: nicht unterstützte Import-Syntax in ' + file + ':' + (i + 1) +
          ' ("' + t + '"). Unterstützt: import { a, b } from \'./x.js\';');
      }
      const spec = m[2];
      if (!spec.startsWith('./') && !spec.startsWith('../')) {
        throw new Error('showkit-export: nur relative Importe werden unterstützt (' + file + ':' + (i + 1) + '): ' + spec);
      }
      deps.push(path.resolve(dir, spec));
      return;                                   // Import-Zeile entfernen
    }

    if (/\bexport\s+default\b/.test(t)) {
      throw new Error('showkit-export: Default-Exports werden nicht unterstützt, bitte benannten Export verwenden (' + file + ':' + (i + 1) + ')');
    }
    if (/\bexport\s+\*/.test(t)) {
      throw new Error('showkit-export: export * wird nicht unterstützt (' + file + ':' + (i + 1) + ')');
    }
    if (/^export\s*\{/.test(t)) {
      return;                                   // benannte Export-Liste: nur strippen, Namen bleiben deklariert
    }
    if (/^export\s+/.test(t)) {
      if (/^export\s+(const|function)\b/.test(t)) {
        out.push(line.replace(/^export\s+/, ''));
        return;
      }
      throw new Error('showkit-export: nur export const / export function / export {} werden unterstützt (' + file + ':' + (i + 1) + '): ' + t);
    }
    out.push(line);
  });

  // Sicherheitsnetz: keine Modul-Rest-Zeilen übrig.
  out.forEach((line, i) => {
    const t = line.trim();
    if (/^(import|export)\b/.test(t)) {
      throw new Error('showkit-export: Modul-Rest-Zeile übrig in ' + file + ':' + (i + 1) + ' ("' + t + '")');
    }
  });

  return { file, code: out.join('\n'), deps };
}

/**
 * Bündelt entry und alle relativen Importe in einer Quelle (topologische
 * Reihenfolge: Abhängigkeiten zuerst).
 * @param {string} entry Pfad zur Deck-Datei
 * @returns {{code: string, modules: Array<{file: string, code: string, deps: string[]}>}}
 */
export function bundleDeck(entry) {
  const entryAbs = path.resolve(entry);
  const order = [];
  const seen = new Set();
  const visiting = new Set();

  function walk(file) {
    if (seen.has(file)) return;
    if (visiting.has(file)) throw new Error('showkit-export: zirkulärer Import: ' + file);
    visiting.add(file);
    const mod = readModule(file);
    mod.deps.forEach(walk);
    visiting.delete(file);
    seen.add(file);
    order.push(mod);
  }
  walk(entryAbs);

  const base = path.dirname(entryAbs);
  const code = order.map((m) => {
    const rel = path.relative(base, m.file).split(path.sep).join('/');
    return '/* === showkit bundle: ' + rel + ' === */\n' + m.code;
  }).join('\n\n');
  return { code, modules: order };
}

/**
 * Erzeugt die vollständige, self-contained HTML-Datei.
 * @param {string} entry Pfad zur Deck-Datei
 * @param {string} [title] Dokumenttitel (CLI-Flag --title)
 * @returns {{html: string, code: string, modules: Array}}
 */
export function exportHtml(entry, title) {
  const { code, modules } = bundleDeck(entry);
  const t = title || 'showkit Präsentation';
  const html = '<!DOCTYPE html>\n' +
    '<html lang="de">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + t.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) + '</title>\n' +
    '</head>\n<body style="margin:0">\n' +
    '<div id="show" style="height:100vh"></div>\n' +
    '<script>\n' + code + '\n</script>\n' +
    '</body>\n</html>\n';
  return { html, code, modules };
}

/**
 * Erzeugt eine self-contained HTML-Datei aus einer Deck-Spec (deck-spec.json),
 * ganz ohne eigenes deck.js. Bootstrapping: window.SHOWKIT_SPEC wird inline
 * gesetzt, das generierte Bundle endet mit dem Aufruf von bootSpec().
 * @param {string} specPath Pfad zur deck-spec.json
 * @param {string} [title] Dokumenttitel
 * @returns {{html: string, code: string, modules: Array}}
 */
export function exportSpecHtml(specPath, title) {
  const specAbs = path.resolve(specPath);
  let spec;
  try {
    spec = JSON.parse(fs.readFileSync(specAbs, 'utf8'));
  } catch (e) {
    throw new Error('showkit-export: ungueltige Spec-JSON (' + specAbs + '): ' + e.message);
  }

  // Laufzeit (src) in ein Temp-Verzeichnis spiegeln, damit alle relativen
  // Importe konsistent bleiben, dann normal bundeln.
  const srcDir = path.dirname(fileURLToPath(import.meta.url));
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-export-'));
  try {
    fs.cpSync(path.join(srcDir, '..'), tmpRoot, {
      recursive: true,
      filter: (s) => !/[\\\/]node_modules([\\\/]|$)/.test(s) && !/[\\\/]dist([\\\/]|$)/.test(s)
    });
    const entry = path.join(tmpRoot, 'deck-spec-entry.js');
    fs.writeFileSync(entry, 'import { bootSpec } from \'./src/spec-deck.js\';\nbootSpec();\n');
    const { code, modules } = bundleDeck(entry);
    const specJson = JSON.stringify(spec).replace(/</g, '\\u003c');
    const t = title || 'showkit Präsentation';
    const html = '<!DOCTYPE html>\n' +
      '<html lang="de">\n<head>\n' +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + t.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])) + '</title>\n' +
      '</head>\n<body style="margin:0">\n' +
      '<div id="show" style="height:100vh"></div>\n' +
      '<script>window.SHOWKIT_SPEC = ' + specJson + ';</script>\n' +
      '<script>\n' + code + '\n</script>\n' +
      '</body>\n</html>\n';
    return { html, code, modules };
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}
