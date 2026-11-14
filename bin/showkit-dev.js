#!/usr/bin/env node
/**
 * showkit-dev: zero-dependency Dev-Server mit Live-Reload.
 *
 * Usage: node bin/showkit-dev.js <deck-ordner> [port] [--open|-o]
 *
 * - bindet ausschliesslich auf 127.0.0.1
 * - GET / liefert generierte index.html mit <div id="show"> und Modul-Script
 * - SSE unter /__sse: jede Datei-Aenderung loest location.reload() aus
 * - fehlender Browser-Opener crasht den Server nicht (p.on('error'))
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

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
    process.exit(0);
  } else pos.push(a);
}
if (!pos.length) die('erwartet: <deck-ordner> [port] [--open|-o]');

const deckDir = path.resolve(pos[0]);
if (!fs.existsSync(deckDir) || !fs.statSync(deckDir).isDirectory()) {
  die('Deck-Ordner nicht gefunden: ' + deckDir);
}
if (!fs.existsSync(path.join(deckDir, 'deck.js'))) {
  die('keine deck.js im Deck-Ordner: ' + deckDir);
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

const relDeck = path.relative(ROOT, path.join(deckDir, 'deck.js')).split(path.sep).join('/');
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

function indexHtml() {
  const title = path.basename(deckDir) + ' (showkit)';
  return '<!DOCTYPE html>\n' +
    '<html lang="de">\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + title + '</title>\n</head>\n' +
    '<body style="margin:0">\n' +
    '<div id="show" style="height:100vh"></div>\n' +
    '<script type="module" src="' + deckUrl + '"></script>\n' +
    '<script>new EventSource(\'/__sse\').onmessage = () => location.reload();</script>\n' +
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
    res.end(indexHtml());
    return;
  }

  serveStatic(req, res, p);
});

server.listen(port, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + port;
  console.log('showkit dev: ' + url);
  console.log('showkit dev: Deck ' + relDeck + ' (Repo-Root: ' + ROOT + ', Strg+C beendet)');

  if (flags.has('open')) {
    const cmd = process.platform === 'darwin' ? 'open'
      : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const openArgs = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    try {
      const p = spawn(cmd, openArgs, { stdio: 'ignore', detached: true });
      // PFLICHT-Guard: ohne Opener crasht der Server sonst asynchron (ENOENT)
      p.on('error', () => {});
      p.unref();
    } catch (_) { /* kei Opener: Server laeuft weiter */ }
  }

  startWatch();
});
