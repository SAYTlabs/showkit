#!/usr/bin/env node
/**
 * showkit-dev: zero-dependency Dev-Server mit Live-Reload und Editiermodus.
 *
 * Usage: node bin/showkit-dev.js <deck-ordner> [port] [--open|-o]
 *        task Editor: http://127.0.0.1:4173/?edit=1
 *
 * - bindet ausschliesslich auf 127.0.0.1
 * - Deck per deck.js (Code) oder deck-spec.json (visuell editierbar);
 *   existieren beide, gewinnt deck-spec.json
 * - PUT /__save: der Editor speichert deck-spec.json im Deck-Ordner,
 *   fs.watch loest danach den Live-Reload aus
 * - SSE unter /__sse: jede Datei-Aenderung loest location.reload() aus
 * - fehlender Browser-Opener crasht den Server nicht (p.on('error'))
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import {
  exportDeckHtml,
  exportDeckPdf,
  exportDeckPptx,
  exportSpecHtml,
  exportSpecPdf,
  exportSpecPptx
} from '../src/export.js';

function die(msg) {
  console.error('showkit dev: Fehler: ' + msg);
  process.exit(1);
}

/* ----------------------------------------------------------- Argumente */

const args = process.argv.slice(2);
const flags = new Set();
const pos = [];
for (const a of args) {
  if (a === '--open' || a === '-o') flags.add('open');
  else if (a === '--help' || a === '-h') {
    console.log('Usage: node bin/showkit-dev.js <deck-ordner> [port] [--open|-o]');
    console.log('       DOM-Editor:    http://127.0.0.1:<port>/?edit=1');
    console.log('       WYSIWYG-Editor: http://127.0.0.1:<port>/?edit=2');
    process.exit(0);
  } else pos.push(a);
}
if (!pos.length) die('erwartet: <deck-ordner> [port] [--open|-o]');

const deckDir = path.resolve(pos[0]);
if (!fs.existsSync(deckDir) || !fs.statSync(deckDir).isDirectory()) {
  die('Deck-Ordner nicht gefunden: ' + deckDir);
}
const hasDeckJs = fs.existsSync(path.join(deckDir, 'deck.js'));
const specFile = path.join(deckDir, 'deck-spec.json');
const hasSpec = fs.existsSync(specFile);
if (!hasDeckJs && !hasSpec) {
  die('weder deck.js noch deck-spec.json im Deck-Ordner: ' + deckDir);
}
const port = parseInt(pos[1], 10) || 4173;

/* Repo-Root finden (fuer die statische Auslieferung von src/ usw.) */
function findRoot(start) {
  let dir = start;
  for (let i = 0; i < 12; i++) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return process.cwd();
}
const ROOT = findRoot(deckDir);

const relDeck = hasDeckJs
  ? path.relative(ROOT, path.join(deckDir, 'deck.js')).split(path.sep).join('/')
  : '';
const deckUrl = '/' + relDeck.split('/').map(encodeURIComponent).join('/');

/* --------------------------------------------------------------- MIME */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

function esc(s) {
  return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
}

/** Start-HTML. mode: 'deck' (deck.js) | 'spec' (SHOWKIT_SPEC inline)
 * editMode: null (normal), 1 (DOM-Editor), 2 (WYSIWYG-Editor)
 */
function indexHtml(editMode) {
  const title = path.basename(deckDir) + ' (showkit)';
  let boot;
  if (hasSpec) {
    // Spec-Deck: Spec inline, Erboot ohne Module-Loader-Abhaengigkeit vom Ordner
    const specJson = fs.readFileSync(specFile, 'utf8').replace(/<\//g, '<\\/');
    boot = '<script>window.SHOWKIT_SPEC = ' + specJson + ';</script>\n' +
      (editMode === 2
        ? '<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
        : editMode === 1
          ? '<script type="module" src="/src/editor.js"></script>\n'
          : '<script type="module">import { bootSpec } from \'/src/spec-deck.js\'; bootSpec();</script>\n');
  } else {
    boot = (editMode === 2
      ? '<script>window.SHOWKIT_SPEC = null;</script>\n<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
      : editMode === 1
        ? '<script>window.SHOWKIT_SPEC = null;</script>\n<script type="module" src="/src/editor.js"></script>\n'
        : '<script type="module" src="' + deckUrl + '"></script>\n');
  }
  return '<!DOCTYPE html>\n' +
    '<html lang="de">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + esc(title) + '</title>\n</head>\n' +
    '<body style="margin:0">\n' +
    '<div id="show" style="height:100vh"></div>\n' +
    boot +
    '<script>new EventSource(\'/__sse\').onmessage = () => { if (!window.__SHOWKIT_EDIT) location.reload(); };</script>\n' +
    '</body>\n</html>\n';
}

function serveStatic(req, res, urlPath) {
  let file;
  try {
    file = fs.realpathSync(path.join(ROOT, urlPath));
  } catch (_) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 nicht gefunden');
    return;
  }
  // Pfad-Traversal-Schutz: aufgeloester Pfad muss im Repo-Root bleiben
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 verboten');
    return;
  }
  let stat;
  try { stat = fs.statSync(file); } catch (_) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 nicht gefunden');
    return;
  }
  if (stat.isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 keine Datei');
    return;
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(file).pipe(res);
}

/* ------------------------------------------------------------ Speichern */

/**
 * PUT /__save: speichert die Spec als deck-spec.json im Deck-Ordner
 * (fester Zielpfad, kein Client-Pfad).
 */
function handleSave(req, res) {
  let body = '';
  let tooBig = false;
  req.on('data', (c) => {
    body += c;
    if (body.length > 4 * 1024 * 1024) { tooBig = true; req.destroy(); }
  });
  req.on('end', () => {
    if (tooBig) return;
    let spec;
    try {
      spec = JSON.parse(body);
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'ungueltiges JSON: ' + e.message }));
      return;
    }
    if (!spec || !Array.isArray(spec.topics)) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Spec ohne topics-Array' }));
      return;
    }
    fs.writeFile(specFile, JSON.stringify(spec, null, 2), (err) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, bytes: Buffer.byteLength(JSON.stringify(spec, null, 2)) }));
    });
  });
}

/* --------------------------------------------------------------- Export */

/**
 * GET /__export?format=html|pdf|pptx: exportiert das aktive Deck on-demand.
 */
async function handleExport(req, res, urlObj) {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '405 nur GET erlaubt' }));
    return;
  }
  const format = (urlObj.searchParams.get('format') || 'html').toLowerCase();
  const isSpec = fs.existsSync(specFile);
  const entryFile = isSpec ? specFile : path.join(deckDir, 'deck.js');
  if (!fs.existsSync(entryFile)) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Deck-Einstiegsdatei nicht gefunden' }));
    return;
  }

  const baseName = path.basename(deckDir).replace(/[^a-zA-Z0-9._-]+/g, '-') || 'showkit-deck';
  const title = path.basename(deckDir) + ' (showkit)';

  try {
    if (format === 'html') {
      const out = isSpec
        ? exportSpecHtml(entryFile, { title })
        : exportDeckHtml(entryFile, { title });
      const buf = Buffer.from(out.html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + baseName + '.html"',
        'Content-Length': String(buf.length),
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    if (format === 'pdf') {
      const out = isSpec
        ? await exportSpecPdf(entryFile, { title })
        : await exportDeckPdf(entryFile, { title });
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="' + baseName + '.pdf"',
        'Content-Length': String(out.buffer.length),
        'Cache-Control': 'no-store'
      });
      res.end(out.buffer);
      return;
    }
    if (format === 'pptx') {
      const out = isSpec
        ? await exportSpecPptx(entryFile, { title })
        : await exportDeckPptx(entryFile, { title });
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': 'attachment; filename="' + baseName + '.pptx"',
        'Content-Length': String(out.buffer.length),
        'Cache-Control': 'no-store'
      });
      res.end(out.buffer);
      return;
    }
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Unbekanntes Export-Format "' + format + '" (erlaubt: html, pdf, pptx)' }));
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err && err.message ? err.message : String(err) }));
    } else {
      res.end();
    }
  }
}

/* ------------------------------------------------------------ Live-Reload */

/** @type {Set<import('node:http').ServerResponse>} */
const sseClients = new Set();
let debounceTimer = null;
function notifyReload() {
  if (debounceTimer) return;
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    sseClients.forEach((c) => {
      try { c.write('data: reload\n\n'); } catch (_) { sseClients.delete(c); }
    });
  }, 100);
}

function startWatch() {
  try {
    fs.watch(ROOT, { recursive: true }, notifyReload);
    return;
  } catch (_) { /* recursive nicht unterstuetzt: Fallback unten */ }
  const dirs = [ROOT, deckDir];
  dirs.forEach((d) => {
    try {
      fs.watch(d, notifyReload);
    } catch (_) { /* Ordner weg: ignorieren */ }
  });
}

/* --------------------------------------------------------------- Server */

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  const p = decodeURIComponent(u.pathname);

  if (p === '/__save') {
    if (req.method !== 'PUT') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('405 nur PUT');
      return;
    }
    handleSave(req, res);
    return;
  }

  if (p === '/__export') {
    handleExport(req, res, u).catch((err) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err && err.message ? err.message : String(err) }));
      } else {
        res.end();
      }
    });
    return;
  }

  if (p === '/__sse') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive'
    });
    res.write(': ok\n\n');
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    // edit=2: WYSIWYG, edit=1: DOM-Editor, sonst: normal
    let editMode = null;
    if (u.searchParams.has('edit')) {
      const val = u.searchParams.get('edit');
      editMode = val === '2' ? 2 : (val === '1' ? 1 : 1);
    }
    res.end(indexHtml(editMode));
    return;
  }

  serveStatic(req, res, p);
});

server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('showkit dev: ' + url);
  console.log('showkit dev: Deck ' + (hasSpec ? 'deck-spec.json (Editor: ' + url + '/?edit=1 | WYSIWYG: ' + url + '/?edit=2)' : relDeck + ' (Repo-Root: ' + ROOT + ')'));
  console.log('showkit dev: Strg+C beendet');

  if (flags.has('open')) {
    const cmd = process.platform === 'darwin' ? 'open'
      : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const openArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    try {
      const proc = spawn(cmd, openArgs, { stdio: 'ignore', detached: true });
      // PFLICHT-Guard: ohne Opener crasht der Server sonst asynchron (ENOENT)
      proc.on('error', () => {});
      proc.unref();
    } catch (_) { /* kein Opener: Server laeuft weiter */ }
  }

  startWatch();
});
