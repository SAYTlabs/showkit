#!/usr/bin/env node
/**
 * showkit-dev: zero-dependency Dev-Server mit Live-Reload, Studio-Editor und Git-Versionierung.
 *
 * Usage: node bin/showkit-dev.js <deck-ordner> [port] [--open|-o]
 *        Studio-Editor: http://127.0.0.1:4173/?edit
 *
 * - bindet ausschliesslich auf 127.0.0.1 (mit automatischem Port-Fallback bei EADDRINUSE)
 * - Deck per deck.js (Code) oder deck-spec.json (visuell editierbar);
 *   existieren beide, gewinnt deck-spec.json
 * - PUT /__save: der Editor speichert deck-spec.json im Deck-Ordner,
 *   fs.watch loest danach den Live-Reload aus
 * - GET/POST /__git: Git-Status, Commit-Historie, Snapshots & Wiederherstellung
 * - SSE unter /__sse: jede Datei-Aenderung loest location.reload() aus
 * - fehlender Browser-Opener crasht den Server nicht (p.on('error'))
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFile, execFileSync } from 'node:child_process';
import { ensureSlideIds, mergeDeckSpecs, diffDeckSpecs } from '../src/merge-spec.js';
import {
  buildEditablePptxBuffer,
  exportDeckHtml,
  exportDeckPdf,
  exportDeckPptx,
  exportSpecHtml,
  exportSpecPdf,
  exportSpecPptx,
  inlineSpecAssets,
  filterSpecBySlideIndices,
  buildZipBuffer
} from '../src/export.js';
import { renderSlidePreviews } from '../src/sdk/visual.js';
import {
  createRemoteSession,
  buildRemoteHtml,
  buildAudienceHtml,
  renderQrTerminal,
  sanitizeRemoteEvent,
  isLoopbackRequest
} from '../src/remote.js';
import { hasSpecImports, resolveSpecImports } from '../src/spec-imports.js';
import { parseXlsxBuffer, parsePptxBuffer } from '../src/import-ooxml.js';
import { getSystemPrompt, getJsonSchema } from '../src/sdk/index.js';

function die(msg) {
  console.error('showkit dev: Fehler: ' + msg);
  process.exit(1);
}

/* ----------------------------------------------------------- Argumente */

const PKG_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flags = new Set();
const pos = [];
for (const a of args) {
  if (a === '--open' || a === '-o') flags.add('open');
  else if (a === '--home') flags.add('home');
  else if (a === '--remote') flags.add('remote');
  else if (a === '--help' || a === '-h') {
    console.log('Usage: node bin/showkit-dev.js [deck-ordner] [port] [--open|-o] [--home] [--remote]');
    console.log('       Startbildschirm: http://127.0.0.1:<port>/?home=1');
    console.log('       Studio-Editor:   http://127.0.0.1:<port>/?edit');
    console.log('       Remote-Modus:    node bin/showkit-dev.js --remote');
    process.exit(0);
  } else pos.push(a);
}

let explicitDeckArg = null;
let portArg = null;
if (pos.length === 1) {
  if (/^\d+$/.test(pos[0])) portArg = pos[0];
  else explicitDeckArg = pos[0];
} else if (pos.length >= 2) {
  explicitDeckArg = pos[0];
  portArg = pos[1];
}

const port = parseInt(portArg || '4173', 10) || 4173;
const remoteSession = flags.has('remote') ? createRemoteSession(port) : null;
const audienceSession = remoteSession || createRemoteSession(port);
const audienceClients = new Set();

function broadcastAudience(payload) {
  const line = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of audienceClients) {
    try {
      if (client.destroyed || client.writableEnded) {
        audienceClients.delete(client);
        continue;
      }
      client.write(line);
    } catch (_) {
      audienceClients.delete(client);
    }
  }
}

function handleAudienceRoute(req, res, u, p) {
  if (p === '/audience') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(buildAudienceHtml({ title: path.basename(deckDir) }));
    return;
  }
  if (p === '/__audience-state' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, state: audienceSession.getAudienceState() });
    return;
  }
  if (p === '/__audience-vote' && req.method === 'POST') {
    readJsonBody(req).then((body) => {
      const result = audienceSession.castVote(body && body.pollId, body && body.optionIdx, body && body.voterToken);
      broadcastAudience({ type: 'poll', ...result });
      sendJson(res, 200, { ok: true, result });
    }).catch((err) => {
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err ? err.message : 'Ungueltiges JSON' });
    });
    return;
  }
  if (p === '/__audience-qa' && req.method === 'POST') {
    readJsonBody(req).then((body) => {
      const q = audienceSession.submitQuestion(body && body.text, body && body.author);
      if (!q) {
        sendJson(res, 400, { ok: false, error: 'Leere Frage' });
        return;
      }
      broadcastAudience({ type: 'qa', question: q, state: audienceSession.getAudienceState() });
      sendJson(res, 200, { ok: true, question: q });
    }).catch((err) => {
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err ? err.message : 'Ungueltiges JSON' });
    });
    return;
  }
  if (p === '/__audience-qa-stage' && req.method === 'POST') {
    readJsonBody(req).then((body) => {
      const tok = remoteSession ? remoteSession.extractToken(req, u, body) : null;
      if (!isLoopbackRequest(req) && !(remoteSession && remoteSession.isValidToken(tok))) {
        sendJson(res, 403, { ok: false, error: 'PIN-Token oder Loopback erforderlich' });
        return;
      }
      const q = audienceSession.toggleQuestionOnStage(body && body.id);
      broadcastAudience({ type: 'qa-stage', question: q, state: audienceSession.getAudienceState() });
      sendJson(res, 200, { ok: true, question: q, state: audienceSession.getAudienceState() });
    }).catch((err) => {
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err ? err.message : 'Ungueltiges JSON' });
    });
    return;
  }
  if (p === '/__audience-stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive'
    });
    res.write(': ok\n\n');
    audienceClients.add(res);
    const keepalive = setInterval(() => {
      if (res.destroyed || res.writableEnded) { cleanup(); return; }
      try { res.write(': ping\n\n'); } catch (_) { cleanup(); }
    }, 25000);
    if (keepalive.unref) keepalive.unref();
    const cleanup = () => {
      clearInterval(keepalive);
      audienceClients.delete(res);
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return;
  }
  sendJson(res, 404, { ok: false, error: 'Unbekannte Audience-Route' });
}
const remoteDeckClients = new Set();
const remotePhoneClients = new Set();

function broadcastRemoteClients(clients, eventName, data) {
  const frame = 'event: ' + eventName + '\ndata: ' + JSON.stringify(data) + '\n\n';
  for (const client of clients) {
    try {
      if (client.destroyed || client.writableEnded) {
        clients.delete(client);
        continue;
      }
      client.write(frame);
    } catch (_) {
      clients.delete(client);
    }
  }
}

function handleRemoteRoute(req, res, u, p) {
  if (!remoteSession) {
    sendJson(res, 403, { ok: false, error: 'Smartphone-Remote nicht aktiviert (--remote verwenden)' });
    return;
  }

  if (p === '/remote') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(buildRemoteHtml({ title: path.basename(deckDir) }));
    return;
  }

  if (p === '/__remote-info') {
    const tok = remoteSession.extractToken(req, u, null);
    if (!remoteSession.isValidToken(tok) && !isLoopbackRequest(req)) {
      sendJson(res, 403, { ok: false, error: 'Session-PIN oder lokaler Desktop-Zugriff erforderlich' });
      return;
    }
    const addr = server.address();
    const activePort = (addr && typeof addr === 'object' && addr.port) ? addr.port : currentPort;
    sendJson(res, 200, remoteSession.getInfo(activePort, remotePhoneClients.size));
    return;
  }

  if (p === '/__remote-state') {
    if (req.method === 'GET') {
      const tok = remoteSession.extractToken(req, u, null);
      if (!remoteSession.isValidToken(tok) && !isLoopbackRequest(req)) {
        sendJson(res, 403, { ok: false, error: 'Ungueltiger oder fehlender Session-PIN' });
        return;
      }
      sendJson(res, 200, { ok: true, state: remoteSession.getState() });
      return;
    }
    if (req.method === 'POST') {
      readJsonBody(req, 256 * 1024).then((body) => {
        const tok = remoteSession.extractToken(req, u, body);
        if (!remoteSession.isValidToken(tok) && !isLoopbackRequest(req)) {
          sendJson(res, 403, { ok: false, error: 'Ungueltiger oder fehlender Session-PIN' });
          return;
        }
        const st = remoteSession.updateState(body);
        broadcastRemoteClients(remotePhoneClients, 'state', st);
        sendJson(res, 200, { ok: true });
      }).catch((err) => {
        sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err ? err.message : 'Ungueltiges JSON' });
      });
      return;
    }
    sendJson(res, 405, { ok: false, error: '405 nur GET oder POST erlaubt' });
    return;
  }

  if (p === '/__remote-event') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '405 nur POST erlaubt' });
      return;
    }
    const earlyTok = remoteSession.extractToken(req, u, null);
    readJsonBody(req, 64 * 1024).then((body) => {
      const tok = remoteSession.extractToken(req, u, body);
      if (!remoteSession.isValidToken(tok)) {
        sendJson(res, 403, { ok: false, error: 'Ungueltiger oder fehlender Session-PIN' });
        return;
      }
      const parsed = sanitizeRemoteEvent(body);
      if (!parsed.ok) {
        sendJson(res, 400, { ok: false, error: parsed.error });
        return;
      }
      const payload = { ...parsed.event, id: remoteSession.nextEventId() };
      broadcastRemoteClients(remoteDeckClients, 'remote', payload);
      sendJson(res, 200, { ok: true, id: payload.id, clients: remoteDeckClients.size });
    }).catch((err) => {
      if (!remoteSession.isValidToken(earlyTok)) {
        sendJson(res, 403, { ok: false, error: 'Ungueltiger oder fehlender Session-PIN' });
        return;
      }
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err ? err.message : 'Ungueltiges JSON' });
    });
    return;
  }

  if (p === '/__remote-stream') {
    const role = u.searchParams.get('role') === 'deck' ? 'deck' : 'phone';
    const tok = remoteSession.extractToken(req, u, null);
    const allowed = role === 'deck'
      ? (remoteSession.isValidToken(tok) || isLoopbackRequest(req))
      : remoteSession.isValidToken(tok);
    if (!allowed) {
      sendJson(res, 403, { ok: false, error: 'Ungueltiger oder fehlender Session-PIN' });
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      'Connection': 'keep-alive'
    });
    res.write(': ok\n\n');
    const set = role === 'deck' ? remoteDeckClients : remotePhoneClients;
    set.add(res);
    if (role === 'phone') {
      try {
        res.write('event: state\ndata: ' + JSON.stringify(remoteSession.getState()) + '\n\n');
      } catch (_) {}
      broadcastRemoteClients(remoteDeckClients, 'phones', { count: remotePhoneClients.size });
    } else {
      try {
        res.write('event: phones\ndata: ' + JSON.stringify({ count: remotePhoneClients.size }) + '\n\n');
      } catch (_) {}
    }
    let cleaned = false;
    const keepalive = setInterval(() => {
      if (res.destroyed || res.writableEnded) { cleanup(); return; }
      try { res.write(': ping\n\n'); } catch (_) { cleanup(); }
    }, 25000);
    if (keepalive.unref) keepalive.unref();
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(keepalive);
      set.delete(res);
      if (role === 'phone') {
        broadcastRemoteClients(remoteDeckClients, 'phones', { count: remotePhoneClients.size });
      }
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Unbekannter Remote-Endpunkt' });
}

/* Repo-Root finden (fuer die statische Auslieferung von src/ usw.) */
function findRoot(start) {
  if (start) {
    let dir = start;
    for (let i = 0; i < 12; i++) {
      if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
      const up = path.dirname(dir);
      if (up === dir) break;
      dir = up;
    }
  }
  return PKG_ROOT;
}

const initialSeedDir = explicitDeckArg ? path.resolve(explicitDeckArg) : null;
const ROOT = fs.existsSync(path.join(findRoot(initialSeedDir), 'src'))
  ? findRoot(initialSeedDir)
  : PKG_ROOT;
const DECKS_DIR = process.env.SHOWKIT_DECKS_DIR
  ? path.resolve(process.env.SHOWKIT_DECKS_DIR)
  : path.join(ROOT, 'decks');
const EXAMPLES_DIR = path.join(ROOT, 'examples');
const defaultHomeMode = flags.has('home') || !explicitDeckArg;

function findDefaultDeckDir() {
  const candidates = [];
  if (fs.existsSync(DECKS_DIR)) {
    try {
      const entries = fs.readdirSync(DECKS_DIR, { withFileTypes: true });
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const d = path.join(DECKS_DIR, e.name);
        const sf = path.join(d, 'deck-spec.json');
        if (fs.existsSync(sf)) {
          candidates.push({ dir: d, mtime: fs.statSync(sf).mtimeMs });
        }
      }
      candidates.sort((a, b) => b.mtime - a.mtime);
    } catch (_) {}
  }
  if (candidates.length) return candidates[0].dir;
  const specDemo = path.join(EXAMPLES_DIR, 'spec-demo');
  if (fs.existsSync(path.join(specDemo, 'deck-spec.json'))) return specDemo;
  const jsDemo = path.join(EXAMPLES_DIR, 'demo');
  if (fs.existsSync(path.join(jsDemo, 'deck.js'))) return jsDemo;
  return null;
}

let deckDir = explicitDeckArg ? path.resolve(explicitDeckArg) : findDefaultDeckDir();
if (!deckDir || !fs.existsSync(deckDir) || !fs.statSync(deckDir).isDirectory()) {
  die('Deck-Ordner nicht gefunden: ' + (deckDir || '(kein Standard-Deck vorhanden)'));
}
const initialDeckDir = deckDir;

let hasDeckJs = false;
let specFile = '';
let hasSpec = false;
let relDeck = '';
let deckUrl = '';

function setActiveDeck(nextDir) {
  const resolved = path.resolve(nextDir);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error('Deck-Ordner nicht gefunden: ' + resolved);
  }
  const nextHasJs = fs.existsSync(path.join(resolved, 'deck.js'));
  const nextSpecFile = path.join(resolved, 'deck-spec.json');
  const nextHasSpec = fs.existsSync(nextSpecFile);
  if (!nextHasJs && !nextHasSpec) {
    throw new Error('weder deck.js noch deck-spec.json im Deck-Ordner: ' + resolved);
  }
  deckDir = resolved;
  hasDeckJs = nextHasJs;
  specFile = nextSpecFile;
  hasSpec = nextHasSpec;
  relDeck = hasDeckJs
    ? path.relative(ROOT, path.join(deckDir, 'deck.js')).split(path.sep).join('/')
    : '';
  deckUrl = '/' + relDeck.split('/').map(encodeURIComponent).join('/');
}

try {
  setActiveDeck(deckDir);
  if (isExternalDeckDir(deckDir)) recordRecentDeck(deckDir);
} catch (err) {
  die(err.message);
}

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
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

const SHARED_ASSETS_DIR = path.join(DECKS_DIR, '_shared', 'assets');
const MEDIA_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']);
const MEDIA_VIDEO_EXTS = new Set(['.mp4', '.m4v', '.webm', '.mov']);

function esc(s) {
  return String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
}

/** Start-HTML.
 * isEdit: false (Praesentation), true (Unified Studio Editor via /src/editor-wysiwyg.js)
 * isHome: true (oeffnet direkt den PowerPoint-Startbildschirm)
 */
function buildActiveDeckMeta() {
  const ctx = resolveGitContext();
  const relFromRoot = path.relative(ROOT, deckDir).split(path.sep).join('/');
  const relFromDecks = path.relative(DECKS_DIR, deckDir).split(path.sep).join('/');
  let relPath = path.basename(deckDir);
  if (relFromDecks && !relFromDecks.startsWith('..') && !path.isAbsolute(relFromDecks)) {
    relPath = 'decks/' + relFromDecks;
  } else if (relFromRoot && !relFromRoot.startsWith('..') && !path.isAbsolute(relFromRoot)) {
    relPath = relFromRoot;
  }
  return {
    name: path.basename(deckDir),
    relPath,
    hasSpec: fs.existsSync(specFile),
    isRepo: ctx.isRepo,
    isOwnRepo: ctx.isOwnRepo
  };
}

function indexHtml(isEdit, isHome = false) {
  const title = path.basename(deckDir) + ' (showkit)';
  const currentHasSpec = fs.existsSync(specFile);
  const deckMetaJson = JSON.stringify(buildActiveDeckMeta()).replace(/<\//g, '<\\/');
  const homeFlag = isHome ? 'window.__SHOWKIT_HOME = true;\n' : '';
  const remoteFlag = remoteSession ? 'window.__SHOWKIT_REMOTE = { enabled: true };\n' : '';
  let boot;
  if (currentHasSpec) {
    // Spec-Deck: Spec inline, Erboot ohne Module-Loader-Abhaengigkeit vom Ordner
    const rawSpecText = fs.readFileSync(specFile, 'utf8');
    let specJson = rawSpecText.replace(/<\//g, '<\\/');
    let importMetaJs = '';
    try {
      const parsed = JSON.parse(rawSpecText);
      if (hasSpecImports(parsed)) {
        const resolved = resolveSpecImports(parsed, {
          baseDir: deckDir,
          sourceFile: specFile,
          allowRoots: [ROOT, DECKS_DIR, deckDir]
        });
        specJson = JSON.stringify(resolved.spec).replace(/<\//g, '<\\/');
        importMetaJs = 'window.SHOWKIT_RESOLVED_IMPORTS = ' + JSON.stringify(resolved.resolvedImports).replace(/<\//g, '<\\/') + '; ';
      }
    } catch (err) {
      console.warn('showkit dev: Warnung beim Aufloesen von $import/$data/$src:', err && err.message ? err.message : String(err));
    }
    boot = '<script>window.SHOWKIT_SPEC = ' + specJson + '; window.SHOWKIT_DECK_META = ' + deckMetaJson + '; ' + importMetaJs + homeFlag + remoteFlag + '</script>\n' +
      (isEdit
        ? '<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
        : '<script type="module">import { bootSpec } from \'/src/spec-deck.js\'; bootSpec();</script>\n');
  } else {
    boot = isEdit
      ? '<script>window.SHOWKIT_SPEC = null; window.SHOWKIT_DECK_META = ' + deckMetaJson + '; ' + homeFlag + remoteFlag + '</script>\n<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
      : (remoteFlag ? '<script>' + remoteFlag + '</script>\n' : '') + '<script type="module" src="' + deckUrl + '"></script>\n';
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

let lastPushState = { state: 'idle', error: '', at: '', branch: '' };
let autoPushInFlight = false;
let autoPushQueued = false;

function triggerAutoPushAsync(ctx) {
  if (!ctx || !ctx.isRepo || !ctx.isOwnRepo || !ctx.gitRoot) return;
  if (autoPushInFlight) {
    autoPushQueued = true;
    return;
  }
  let rem = '';
  try {
    rem = runGit(ctx.gitRoot, ['remote']).trim().split(/\r?\n/).filter(Boolean)[0] || '';
  } catch (_) {
    rem = '';
  }
  if (!rem) return;
  let curBranch = 'main';
  try {
    curBranch = runGit(ctx.gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']).trim() || 'main';
  } catch (_) {}

  autoPushInFlight = true;
  autoPushQueued = false;
  lastPushState = { state: 'pushing', error: '', at: new Date().toISOString(), branch: curBranch };

  const done = (ok, errMsg = '') => {
    autoPushInFlight = false;
    lastPushState = {
      state: ok ? 'synced' : 'error',
      error: ok ? '' : errMsg,
      at: new Date().toISOString(),
      branch: curBranch
    };
    if (autoPushQueued) {
      autoPushQueued = false;
      triggerAutoPushAsync(ctx);
    }
  };

  execFile('git', ['-C', ctx.gitRoot, 'push', '-u', rem, curBranch], { timeout: 20000 }, (err, _out, stderr) => {
    if (!err) {
      done(true);
      return;
    }
    const errTxt = String(stderr || err.message || '').trim();
    if (/rejected|non-fast-forward|fetch first/i.test(errTxt)) {
      try {
        ensureGitIdentity(ctx.gitRoot);
        runGit(ctx.gitRoot, ['fetch', rem]);
        try {
          runGit(ctx.gitRoot, ['merge', '--no-edit', `${rem}/${curBranch}`]);
        } catch (mErr) {
          const unmerged = runGit(ctx.gitRoot, ['diff', '--name-only', '--diff-filter=U']).trim().split(/\r?\n/).filter(Boolean);
          if (ctx.specRelPath && unmerged.includes(ctx.specRelPath)) {
            const readStage = (st) => {
              try { return JSON.parse(runGit(ctx.gitRoot, ['show', `:${st}:${ctx.specRelPath}`])); } catch (_) { return null; }
            };
            const ours = readStage(2);
            const theirs = readStage(3);
            if (!ours || !theirs) throw mErr;
            const resM = mergeDeckSpecs({ base: readStage(1), ours, theirs, conflictStrategy: 'keep-both' });
            fs.writeFileSync(specFile, JSON.stringify(ensureSlideIds(resM.spec), null, 2), 'utf8');
            runGit(ctx.gitRoot, ['add', '--', ctx.specRelPath]);
            runGit(ctx.gitRoot, ['commit', '--no-edit']);
          } else {
            throw mErr;
          }
        }
        execFile('git', ['-C', ctx.gitRoot, 'push', '-u', rem, curBranch], { timeout: 20000 }, (err2, _o2, se2) => {
          done(!err2, err2 ? String(se2 || err2.message || '').trim() : '');
        });
      } catch (eMerge) {
        try { runGit(ctx.gitRoot, ['merge', '--abort']); } catch (_) {}
        done(false, eMerge?.message || errTxt);
      }
      return;
    }
    done(false, errTxt);
  });
}

function getSpecDiskHash() {
  try {
    if (!fs.existsSync(specFile)) return '';
    return crypto.createHash('sha256').update(fs.readFileSync(specFile)).digest('hex').slice(0, 16);
  } catch (_) {
    return '';
  }
}

/**
 * PUT /__save: speichert die Spec als deck-spec.json im aktiven Deck-Ordner
 * (fester Zielpfad, kein Client-Pfad). Optional ?autoCommit=1 bei eigenem Deck-Git-Repo.
 * Prueft optional ?baseHash=<sha16> gegen externe Disk-Aenderungen (409 Conflict).
 */
function handleSave(req, res, urlObj) {
  let body = '';
  let bytes = 0;
  let tooBig = false;
  req.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: 'Request-Fehler' }));
    }
  });
  req.on('data', (c) => {
    if (tooBig) return;
    bytes += Buffer.byteLength(c);
    if (bytes > 4 * 1024 * 1024) {
      tooBig = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Connection': 'close' });
      res.end(JSON.stringify({ ok: false, error: 'Payload zu gross (max 4 MB)' }), () => req.destroy());
      return;
    }
    body += c;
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
    const baseHash = urlObj && urlObj.searchParams.get('baseHash');
    const forceSave = urlObj && urlObj.searchParams.get('force') === '1';
    if (baseHash && !forceSave) {
      const curHash = getSpecDiskHash();
      if (curHash && curHash !== baseHash) {
        let diskSpec = null;
        try { diskSpec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (_) {}
        res.writeHead(409, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({
          ok: false,
          conflict: true,
          diskHash: curHash,
          diskSpec,
          error: 'deck-spec.json wurde auf Disk extern geaendert (z. B. durch git pull).'
        }));
        return;
      }
    }
    ensureSlideIds(spec);
    const serialized = JSON.stringify(spec, null, 2);
    fs.writeFile(specFile, serialized, (err) => {
      if (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
        return;
      }
      hasSpec = true;
      let committed = false;
      let commitHash = '';
      let gitState = null;
      let gitError = null;
      const wantAutoCommit = urlObj && urlObj.searchParams.get('autoCommit') === '1';
      if (wantAutoCommit) {
        const ctx = resolveGitContext();
        if (ctx.isRepo && ctx.isOwnRepo && ctx.specExists && ctx.specRelPath) {
          try {
            ensureGitIdentity(ctx.gitRoot);
            const pathspecs = [ctx.specRelPath];
            const assetsRelRaw = path.join(path.dirname(ctx.specRelPath), 'assets').split(path.sep).join('/');
            const assetsRel = assetsRelRaw === './assets' ? 'assets' : assetsRelRaw;
            if (fs.existsSync(path.join(deckDir, 'assets'))) {
              pathspecs.push(assetsRel);
            }
            runGit(ctx.gitRoot, ['add', '--', ...pathspecs]);
            const st = runGit(ctx.gitRoot, ['status', '--porcelain', '--', ...pathspecs]).trim();
            if (st) {
              const nowStr = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
              const reason = urlObj.searchParams.get('reason') === 'manual' ? 'Speichern' : 'Auto-Save';
              runGit(ctx.gitRoot, ['commit', '-m', 'Auto-Snapshot (' + reason + ' ' + nowStr + ')', '--', ...pathspecs]);
              committed = true;
              try {
                commitHash = runGit(ctx.gitRoot, ['rev-parse', '--short', 'HEAD']).trim();
              } catch (_) {}
            }
            gitState = getGitStatusAndLog(ctx);
            if (urlObj && urlObj.searchParams.get('autoPush') === '1') {
              triggerAutoPushAsync(ctx);
              gitState.pushState = lastPushState;
            }
          } catch (err) {
            gitError = err && err.message ? err.message : String(err);
          }
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({
        ok: true,
        bytes: Buffer.byteLength(serialized),
        diskHash: getSpecDiskHash(),
        pushState: lastPushState,
        committed,
        ...(gitError ? { gitError } : {}),
        commitHash,
        git: gitState
      }));
    });
  });
}

/* --------------------------------------------------------------- Export */

/**
 * GET/POST /__export: exportiert das aktive Deck (oder eine Folienauswahl) on-demand
 * als HTML, PDF (16:9 / Handout), PPTX oder PNG (Einzelbild / ZIP).
 */
async function handleExport(req, res, urlObj) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: '405 nur GET oder POST erlaubt' }));
    return;
  }

  let postBody = null;
  if (req.method === 'POST') {
    try {
      postBody = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { error: err && err.message ? err.message : 'Ungueltiges JSON' });
      return;
    }
  }

  const format = String((postBody && postBody.format) || urlObj.searchParams.get('format') || 'html').toLowerCase();
  const isSpec = fs.existsSync(specFile);
  const entryFile = isSpec ? specFile : path.join(deckDir, 'deck.js');
  if (!postBody?.spec && !fs.existsSync(entryFile)) {
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Deck-Einstiegsdatei nicht gefunden' }));
    return;
  }

  const baseName = path.basename(deckDir).replace(/[^a-zA-Z0-9._-]+/g, '-') || 'showkit-deck';
  const title = (postBody && typeof postBody.title === 'string' && postBody.title.trim())
    ? postBody.title.trim()
    : (path.basename(deckDir) + ' (showkit)');
  const stepSlides = Boolean(postBody?.stepSlides)
    || urlObj.searchParams.get('stepSlides') === '1'
    || urlObj.searchParams.get('stepSlides') === 'true';

  const rawSlidesParam = postBody && Array.isArray(postBody.slides)
    ? postBody.slides
    : (urlObj.searchParams.get('slides')
      ? urlObj.searchParams.get('slides').split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n) && n >= 0)
      : null);
  const hasSlideFilter = Array.isArray(rawSlidesParam) && rawSlidesParam.length > 0;
  const selSuffix = hasSlideFilter ? '-auswahl' : '';
  const inlineVideos = postBody && postBody.inlineVideos === false
    ? false
    : (urlObj.searchParams.get('inlineVideos') === '0' || urlObj.searchParams.get('inlineVideos') === 'false' ? false : true);

  let tmpSpecDir = null;
  let effectiveEntry = entryFile;
  let effectiveIsSpec = isSpec;

  try {
    if (format === 'json') {
      const inlineAssets = Boolean(postBody?.inlineAssets)
        || urlObj.searchParams.get('inlineAssets') === '1'
        || urlObj.searchParams.get('inlineAssets') === 'true';
      let workingSpec = postBody?.spec
        ? JSON.parse(JSON.stringify(postBody.spec))
        : (isSpec ? JSON.parse(fs.readFileSync(specFile, 'utf8')) : null);
      if (!workingSpec) {
        sendJson(res, 400, { error: 'JSON-Export benoetigt eine deck-spec.json' });
        return;
      }
      if (hasSpecImports(workingSpec)) {
        workingSpec = resolveSpecImports(workingSpec, {
          baseDir: deckDir,
          sourceFile: isSpec ? specFile : undefined,
          allowRoots: [ROOT, DECKS_DIR, deckDir]
        }).spec;
      }
      if (hasSlideFilter && !postBody?.spec) {
        workingSpec = filterSpecBySlideIndices(workingSpec, rawSlidesParam);
      }
      if (inlineAssets) {
        workingSpec = inlineSpecAssets(workingSpec, deckDir, {
          sharedAssetsDir: SHARED_ASSETS_DIR,
          inlineVideos: false
        });
      }
      const jsonBuf = Buffer.from(JSON.stringify(workingSpec, null, 2) + '\n', 'utf8');
      const portableSuffix = inlineAssets ? '-portabel' : '';
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + portableSuffix + '.json"',
        'Content-Length': String(jsonBuf.length),
        'Cache-Control': 'no-store'
      });
      res.end(jsonBuf);
      return;
    }

    if (postBody?.spec || (isSpec && hasSlideFilter)) {
      let workingSpec = postBody?.spec
        ? JSON.parse(JSON.stringify(postBody.spec))
        : JSON.parse(fs.readFileSync(specFile, 'utf8'));
      if (hasSpecImports(workingSpec)) {
        workingSpec = resolveSpecImports(workingSpec, {
          baseDir: deckDir,
          sourceFile: isSpec ? specFile : undefined,
          allowRoots: [ROOT, DECKS_DIR, deckDir]
        }).spec;
      }
      if (hasSlideFilter && !postBody?.spec) {
        workingSpec = filterSpecBySlideIndices(workingSpec, rawSlidesParam);
      }
      workingSpec = inlineSpecAssets(workingSpec, deckDir, {
        sharedAssetsDir: SHARED_ASSETS_DIR,
        inlineVideos: format === 'html' ? inlineVideos : false
      });
      tmpSpecDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-dev-exp-'));
      effectiveEntry = path.join(tmpSpecDir, 'deck-spec.json');
      fs.writeFileSync(effectiveEntry, JSON.stringify(workingSpec, null, 2), 'utf8');
      effectiveIsSpec = true;
    }

    if (format === 'html') {
      const out = effectiveIsSpec
        ? exportSpecHtml(effectiveEntry, { title, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos })
        : exportDeckHtml(effectiveEntry, { title, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos });
      const buf = Buffer.from(out.html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + '.html"',
        'Content-Length': String(buf.length),
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    if (format === 'pdf') {
      const layout = (postBody && (postBody.layout || postBody.handout))
        || urlObj.searchParams.get('layout')
        || urlObj.searchParams.get('handout')
        || 'slides';
      const out = effectiveIsSpec
        ? await exportSpecPdf(effectiveEntry, { title, stepSlides, layout, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos: false })
        : await exportDeckPdf(effectiveEntry, { title, stepSlides, layout, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos: false });
      const suffix = layout === 'handout-notes' || layout === 'notes'
        ? '-handout-notizen'
        : (layout === 'handout-grid4' || layout === 'grid4' ? '-handout-4er' : '');
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + suffix + '.pdf"',
        'Content-Length': String(out.buffer.length),
        'Cache-Control': 'no-store'
      });
      res.end(out.buffer);
      return;
    }
    if (format === 'pptx-editable') {
      if (!effectiveIsSpec) {
        sendJson(res, 400, { error: 'Editierbarer PPTX-Export wird fuer deck-spec.json unterstuetzt' });
        return;
      }
      const includeHidden = urlObj.searchParams.get('includeHidden') === '1'
        || Boolean(postBody && postBody.includeHidden);
      const spec = JSON.parse(fs.readFileSync(effectiveEntry, 'utf8'));
      const buf = buildEditablePptxBuffer(spec, {
        baseDir: path.dirname(effectiveEntry),
        includeHidden
      });
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + '-editierbar.pptx"',
        'Content-Length': String(buf.length),
        'Cache-Control': 'no-store'
      });
      res.end(buf);
      return;
    }
    if (format === 'pptx') {
      const out = effectiveIsSpec
        ? await exportSpecPptx(effectiveEntry, { title, stepSlides, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos: false })
        : await exportDeckPptx(effectiveEntry, { title, stepSlides, sharedAssetsDir: SHARED_ASSETS_DIR, inlineVideos: false });
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + '.pptx"',
        'Content-Length': String(out.buffer.length),
        'Cache-Control': 'no-store'
      });
      res.end(out.buffer);
      return;
    }
    if (format === 'png') {
      if (!effectiveIsSpec) {
        sendJson(res, 400, { error: 'PNG-Stapel-Export wird fuer deck-spec.json unterstuetzt' });
        return;
      }
      const preview = await renderSlidePreviews(effectiveEntry, {
        width: 1920,
        height: 1080,
        includeBase64: true
      });
      const rendered = preview.rendered || [];
      if (!rendered.length) {
        sendJson(res, 400, { error: 'Keine Folien zum Rendern gefunden' });
        return;
      }
      if (rendered.length === 1) {
        const pngBuf = Buffer.from(rendered[0].base64, 'base64');
        const idxLabel = hasSlideFilter ? (rawSlidesParam[0] + 1) : 1;
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Disposition': 'attachment; filename="' + baseName + '-folie-' + idxLabel + '.png"',
          'Content-Length': String(pngBuf.length),
          'Cache-Control': 'no-store'
        });
        res.end(pngBuf);
        return;
      }
      const zipEntries = rendered.map((r, i) => {
        const num = String(i + 1).padStart(2, '0');
        const safeTitle = slugifyDeckName(r.title || ('folie-' + num));
        return {
          name: `${num}-${safeTitle}.png`,
          data: Buffer.from(r.base64, 'base64')
        };
      });
      const zipBuf = buildZipBuffer(zipEntries);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="' + baseName + selSuffix + '-png.zip"',
        'Content-Length': String(zipBuf.length),
        'Cache-Control': 'no-store'
      });
      res.end(zipBuf);
      return;
    }
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Unbekanntes Export-Format "' + format + '" (erlaubt: html, pdf, pptx, pptx-editable, png, json)' }));
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: err && err.message ? err.message : String(err) }));
    } else {
      res.end();
    }
  } finally {
    if (tmpSpecDir) {
      try { fs.rmSync(tmpSpecDir, { recursive: true, force: true }); } catch (_) {}
    }
  }
}

/* -------------------------------------------------------- Git-Versionierung */

const HASH_RE = /^[0-9a-f]{4,40}$/i;
const BRANCH_RE = /^[a-zA-Z0-9._/-]{1,64}$/;
const GIT_LOG_FORMAT = '--format=%H%x1f%h%x1f%P%x1f%D%x1f%s%x1f%ai%x1f%an';

function isValidBranchName(name) {
  if (typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!BRANCH_RE.test(trimmed)) return false;
  if (trimmed.startsWith('-') || trimmed.startsWith('/') || trimmed.endsWith('/') || trimmed.endsWith('.lock')) return false;
  if (trimmed.includes('..') || trimmed.includes('//') || trimmed.includes('@{')) return false;
  return true;
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function normPath(p) {
  return typeof p === 'string' ? p.normalize('NFC') : '';
}

function getRecentDecksFile() {
  return process.env.SHOWKIT_RECENT_FILE
    ? path.resolve(process.env.SHOWKIT_RECENT_FILE)
    : path.join(os.homedir(), '.showkit', 'recent-decks.json');
}

function getFavoriteSlidesFile() {
  return process.env.SHOWKIT_FAVORITES_FILE
    ? path.resolve(process.env.SHOWKIT_FAVORITES_FILE)
    : path.join(os.homedir(), '.showkit', 'favorite-slides.json');
}

function loadFavoriteSlides() {
  const file = getFavoriteSlidesFile();
  try {
    if (!fs.existsSync(file)) return [];
    const arr = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(arr)
      ? arr.filter((f) => f && typeof f.id === 'string' && f.slide && Array.isArray(f.slide.modules))
      : [];
  } catch (_) {
    return [];
  }
}

function saveFavoriteSlides(list) {
  const file = getFavoriteSlidesFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify((Array.isArray(list) ? list : []).slice(0, 60), null, 2) + '\n', 'utf8');
  } catch (_) {}
}

function inlineFavoriteSlideAssets(slide, activeDeckDir) {
  if (!slide || !activeDeckDir) return slide;
  const MIME_EXT = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
  };
  const tryInline = (rel) => {
    if (typeof rel !== 'string' || !rel.startsWith('assets/')) return rel;
    const abs = path.resolve(activeDeckDir, rel);
    if (!isInsideDir(abs, activeDeckDir) || !fs.existsSync(abs)) return rel;
    try {
      const stat = fs.statSync(abs);
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) return rel;
      const ext = path.extname(abs).toLowerCase();
      const mime = MIME_EXT[ext];
      if (!mime) return rel;
      const b64 = fs.readFileSync(abs).toString('base64');
      return `data:${mime};base64,${b64}`;
    } catch (_) {
      return rel;
    }
  };
  const walkMods = (mods) => {
    if (!Array.isArray(mods)) return;
    mods.forEach((m) => {
      if (!m || typeof m !== 'object') return;
      if (typeof m.src === 'string') m.src = tryInline(m.src);
      if (typeof m.poster === 'string') m.poster = tryInline(m.poster);
      if (Array.isArray(m.modules)) walkMods(m.modules);
      if (Array.isArray(m.columns)) m.columns.forEach((c) => walkMods(c?.modules));
    });
  };
  walkMods(slide.modules);
  return slide;
}

async function handleFavorites(req, res, pathname, urlObj) {
  if (pathname === '/__favorites' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, favorites: loadFavoriteSlides() });
    return;
  }
  if (pathname === '/__favorites' && req.method === 'POST') {
    const body = await readJsonBody(req, 6 * 1024 * 1024);
    if (!body || !body.slide || typeof body.slide !== 'object' || !Array.isArray(body.slide.modules)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltige Folie (slide.modules erforderlich)' });
      return;
    }
    const slideCopy = JSON.parse(JSON.stringify(body.slide));
    inlineFavoriteSlideAssets(slideCopy, deckDir);
    const name = String(body.name || slideCopy.title || 'Favorit').trim() || 'Favorit';
    const id = String(body.id || ('fav-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6)));
    const entry = {
      id,
      name,
      category: String(body.category || 'Allgemein'),
      icon: '★',
      isCustom: true,
      modCount: slideCopy.modules.length,
      description: `Globaler Favorit (${slideCopy.modules.length} ${slideCopy.modules.length === 1 ? 'Modul' : 'Module'})`,
      createdAt: new Date().toISOString(),
      slide: slideCopy
    };
    const next = [entry, ...loadFavoriteSlides().filter((f) => f.id !== id)].slice(0, 60);
    saveFavoriteSlides(next);
    sendJson(res, 200, { ok: true, favorite: entry, favorites: next });
    return;
  }
  if ((pathname === '/__favorites/delete' && req.method === 'POST') || (pathname === '/__favorites' && req.method === 'DELETE')) {
    let id = urlObj?.searchParams?.get('id') || '';
    if (!id && req.method === 'POST') {
      const body = await readJsonBody(req, 64 * 1024);
      id = String(body?.id || '');
    }
    const next = loadFavoriteSlides().filter((f) => f.id !== id);
    saveFavoriteSlides(next);
    sendJson(res, 200, { ok: true, favorites: next });
    return;
  }
  sendJson(res, 404, { ok: false, error: 'Unbekannter Favoriten-Endpunkt' });
}

function loadRecentDecks() {
  const file = getRecentDecksFile();
  try {
    if (!fs.existsSync(file)) return [];
    const arr = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(arr) ? arr.filter((e) => e && typeof e.path === 'string') : [];
  } catch (_) {
    return [];
  }
}

function saveRecentDecks(list) {
  const file = getRecentDecksFile();
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(list.slice(0, 20), null, 2) + '\n', 'utf8');
  } catch (_) {}
}

function isExternalDeckDir(dirPath) {
  return !isInsideDir(dirPath, DECKS_DIR) && !isInsideDir(dirPath, EXAMPLES_DIR);
}

function recordRecentDeck(dirPath) {
  if (!dirPath || !isExternalDeckDir(dirPath)) return;
  let real = '';
  try { real = normPath(fs.realpathSync(dirPath)); } catch (_) { return; }
  if (!fs.existsSync(path.join(real, 'deck-spec.json'))) return;
  const list = loadRecentDecks();
  const existing = list.find((e) => normPath(e.path) === real);
  const next = [
    { path: real, pinned: Boolean(existing?.pinned), lastOpenedMs: Date.now() },
    ...list.filter((e) => normPath(e.path) !== real)
  ];
  next.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return (b.lastOpenedMs || 0) - (a.lastOpenedMs || 0);
  });
  saveRecentDecks(next);
}

function runGit(cwd, gitArgs) {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...gitArgs], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function ensureGitIdentity(repoDir) {
  try {
    const name = runGit(repoDir, ['config', 'user.name']).trim();
    if (name) return;
  } catch (_) {}
  try { runGit(repoDir, ['config', 'user.name', 'ShowKit Studio']); } catch (_) {}
  try {
    const email = runGit(repoDir, ['config', 'user.email']).trim();
    if (!email) runGit(repoDir, ['config', 'user.email', 'studio@showkit.local']);
  } catch (_) {
    try { runGit(repoDir, ['config', 'user.email', 'studio@showkit.local']); } catch (_2) {}
  }
}

function initDeckGitRepo(targetDir, commitMsg = 'Initiale Präsentation erstellt') {
  const realTarget = fs.realpathSync(targetDir);
  if (normPath(realTarget) === normPath(fs.realpathSync(ROOT))) {
    throw new Error('Framework-Wurzelordner kann nicht neu initialisiert werden');
  }
  const existingCtx = resolveGitContext(realTarget);
  const useParentDecksRepo = existingCtx.isRepo && existingCtx.isOwnRepo && existingCtx.gitRoot && normPath(existingCtx.gitRoot) !== normPath(realTarget);
  const gitCwd = useParentDecksRepo ? existingCtx.gitRoot : realTarget;
  const hasOwnGit = fs.existsSync(path.join(realTarget, '.git'));
  if (!hasOwnGit && !useParentDecksRepo) {
    try {
      runGit(realTarget, ['init', '-b', 'main']);
    } catch (_) {
      runGit(realTarget, ['init']);
      try { runGit(realTarget, ['symbolic-ref', 'HEAD', 'refs/heads/main']); } catch (_2) {}
    }
  }
  ensureGitIdentity(gitCwd);
  const gitignorePath = path.join(realTarget, '.gitignore');
  if (!fs.existsSync(gitignorePath)) {
    fs.writeFileSync(gitignorePath, '.DS_Store\n', 'utf8');
  }
  const prefix = useParentDecksRepo ? path.relative(gitCwd, realTarget).split(path.sep).join('/') : '';
  const rel = (f) => (prefix ? `${prefix}/${f}` : f);
  const filesToAdd = [];
  if (fs.existsSync(path.join(realTarget, 'deck-spec.json'))) filesToAdd.push(rel('deck-spec.json'));
  if (fs.existsSync(path.join(realTarget, 'deck.js'))) filesToAdd.push(rel('deck.js'));
  if (fs.existsSync(gitignorePath)) filesToAdd.push(rel('.gitignore'));
  if (filesToAdd.length) {
    runGit(gitCwd, ['add', '--', ...filesToAdd]);
    const st = runGit(gitCwd, ['status', '--porcelain', '--', ...filesToAdd]).trim();
    if (st) {
      runGit(gitCwd, ['commit', '-m', commitMsg, '--', ...filesToAdd]);
    }
  }
}

function resolveGitContext(targetDir = deckDir) {
  const targetSpecFile = path.join(targetDir, 'deck-spec.json');
  const specExists = fs.existsSync(targetSpecFile);
  const fallbackRel = specExists
    ? path.relative(normPath(ROOT), normPath(targetSpecFile)).split(path.sep).join('/')
    : '';
  const safeFallbackRel = fallbackRel && !fallbackRel.startsWith('..') && !path.isAbsolute(fallbackRel)
    ? fallbackRel
    : (specExists ? path.basename(targetSpecFile) : '');

  let realDeckDir;
  try {
    realDeckDir = fs.realpathSync(targetDir);
  } catch (_) {
    return { isRepo: false, isOwnRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }

  let gitRoot;
  try {
    gitRoot = runGit(realDeckDir, ['rev-parse', '--show-toplevel']).trim();
  } catch (_) {
    return { isRepo: false, isOwnRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }
  if (!gitRoot) {
    return { isRepo: false, isOwnRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }
  let realGitRoot = gitRoot;
  try { realGitRoot = fs.realpathSync(gitRoot); } catch (_) {}
  const normDeckDir = normPath(realDeckDir);
  const normGitRoot = normPath(realGitRoot);
  const decksHasOwnGit = fs.existsSync(path.join(DECKS_DIR, '.git'));
  const isOwnRepo = normGitRoot === normDeckDir || (decksHasOwnGit && normGitRoot === normPath(fs.realpathSync(DECKS_DIR)));
  if (normGitRoot === normDeckDir) realGitRoot = realDeckDir;

  let specRelPath = '';
  if (specExists) {
    try {
      const realSpec = fs.realpathSync(targetSpecFile);
      specRelPath = path.relative(normGitRoot, normPath(realSpec)).split(path.sep).join('/');
    } catch (_) {
      specRelPath = safeFallbackRel;
    }
    if (!specRelPath || specRelPath.startsWith('..') || path.isAbsolute(specRelPath)) {
      return { isRepo: false, isOwnRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
    }
  }

  return { isRepo: true, isOwnRepo, gitRoot: realGitRoot, specExists, specRelPath };
}

function getGitStatusAndLog(ctx = resolveGitContext()) {
  if (!ctx.isRepo) {
    return {
      ok: true,
      isRepo: false,
      isOwnRepo: false,
      branch: '',
      branches: [],
      dirty: false,
      specRelPath: ctx.specRelPath,
      commits: []
    };
  }

  let branch = '';
  try {
    branch = runGit(ctx.gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  } catch (_) {
    try {
      branch = runGit(ctx.gitRoot, ['symbolic-ref', '--short', 'HEAD']).trim();
    } catch (_2) {
      branch = '';
    }
  }

  let branches = [];
  try {
    const brOut = runGit(ctx.gitRoot, [
      'branch',
      '--format=%(HEAD)\t%(refname:short)\t%(objectname:short)\t%(contents:subject)'
    ]);
    branches = brOut
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((line) => {
        const [headMark = '', name = '', shortHash = '', ...subjectParts] = line.split('\t');
        return {
          name: name.trim(),
          current: headMark.trim() === '*',
          shortHash: shortHash.trim(),
          subject: subjectParts.join('\t').trim()
        };
      })
      .filter((b) => b.name);
  } catch (_) {
    branches = branch ? [{ name: branch, current: true, shortHash: '', subject: '' }] : [];
  }

  let dirty = false;
  if (ctx.specExists && ctx.specRelPath) {
    try {
      const statusOut = runGit(ctx.gitRoot, ['status', '--porcelain', '--', ctx.specRelPath]);
      dirty = statusOut.trim().length > 0;
    } catch (_) {
      dirty = false;
    }
  }

  let logOut = '';
  try {
    logOut = runGit(ctx.gitRoot, ['log', '--all', '--topo-order', '-n', '35', GIT_LOG_FORMAT]);
  } catch (_) {
    logOut = '';
  }
  if (!logOut.trim() && ctx.specExists && ctx.specRelPath) {
    try {
      logOut = runGit(ctx.gitRoot, ['log', '-n', '25', GIT_LOG_FORMAT, '--', ctx.specRelPath]);
    } catch (_) {
      logOut = '';
    }
  }

  const commits = logOut
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [hash = '', shortHash = '', parentsRaw = '', refsRaw = '', subject = '', date = '', author = ''] = line.split('\x1f');
      const parents = parentsRaw
        .trim()
        .split(/\s+/)
        .filter((p) => HASH_RE.test(p));
      const refs = refsRaw
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      return { hash, shortHash, parents, refs, subject, date, author };
    })
    .filter((c) => HASH_RE.test(c.hash));

  let hasRemote = false;
  let remoteUrl = '';
  let ahead = 0;
  let behind = 0;
  try {
    const rem = runGit(ctx.gitRoot, ['remote']).trim().split(/\r?\n/).filter(Boolean);
    if (rem.length) {
      hasRemote = true;
      try { remoteUrl = runGit(ctx.gitRoot, ['remote', 'get-url', rem[0]]).trim(); } catch (_) {}
      try {
        const counts = runGit(ctx.gitRoot, ['rev-list', '--left-right', '--count', '@{u}...HEAD']).trim().split(/\s+/);
        if (counts.length >= 2) {
          behind = Number(counts[0]) || 0;
          ahead = Number(counts[1]) || 0;
        }
      } catch (_) {}
    }
  } catch (_) {}

  let remoteBranches = [];
  if (hasRemote) {
    try {
      remoteBranches = runGit(ctx.gitRoot, ['branch', '-r', '--format=%(refname:short)'])
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s && !s.endsWith('/HEAD') && s !== `origin/${branch}`);
    } catch (_) {
      remoteBranches = [];
    }
  }

  return {
    ok: true,
    isRepo: true,
    isOwnRepo: !!ctx.isOwnRepo,
    branch,
    branches,
    remoteBranches,
    dirty,
    hasRemote,
    remoteUrl,
    ahead,
    behind,
    pushState: lastPushState,
    specRelPath: ctx.specRelPath,
    commits
  };
}

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error('Request-Body zu gross (max 4 MB)');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        const err = new Error('Leerer JSON-Body');
        err.statusCode = 400;
        reject(err);
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        const err = new Error('Ungueltiges JSON: ' + e.message);
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      err.statusCode = 400;
      reject(err);
    });
  });
}

async function handleGit(req, res) {
  if (req.method === 'GET') {
    try {
      sendJson(res, 200, getGitStatusAndLog());
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: '405 nur GET oder POST erlaubt' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
    return;
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { ok: false, error: 'JSON-Objekt erwartet' });
    return;
  }

  const bodyAction = body.action;
  if (bodyAction === 'init') {
    try {
      const realDeckDir = fs.realpathSync(deckDir);
      if (normPath(realDeckDir) === normPath(fs.realpathSync(ROOT))) {
        sendJson(res, 400, { ok: false, error: 'Framework-Wurzelordner kann nicht initialisiert werden' });
        return;
      }
      const existingCtx = resolveGitContext();
      if (!existingCtx.isRepo || (body.standalone === true && !existingCtx.isOwnRepo)) {
        const msg = typeof body.message === 'string' && body.message.trim()
          ? body.message.trim()
          : 'Initiale Präsentation erstellt';
        initDeckGitRepo(deckDir, msg);
      }
      const nextStatus = getGitStatusAndLog(resolveGitContext());
      if (!nextStatus.isRepo) {
        sendJson(res, 500, { ok: false, error: 'Git-Repository wurde angelegt, konnte aber nicht erkannt werden' });
        return;
      }
      sendJson(res, 200, {
        ok: true,
        initialized: true,
        ...nextStatus
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  const ctx = resolveGitContext();
  if (!ctx.specExists) {
    sendJson(res, 400, { ok: false, error: 'Keine deck-spec.json im Deck-Ordner vorhanden' });
    return;
  }
  if (!ctx.isRepo) {
    sendJson(res, 400, { ok: false, error: 'Kein Git-Repository erkannt' });
    return;
  }

  const action = bodyAction;
  if (action === 'commit') {
    if (body.spec !== undefined) {
      if (!body.spec || typeof body.spec !== 'object' || Array.isArray(body.spec) || !Array.isArray(body.spec.topics)) {
        sendJson(res, 400, { ok: false, error: 'Spec ohne gueltiges topics-Array' });
        return;
      }
      try {
        fs.writeFileSync(specFile, JSON.stringify(body.spec, null, 2), 'utf8');
      } catch (err) {
        sendJson(res, 500, { ok: false, error: 'Spec konnte nicht geschrieben werden: ' + err.message });
        return;
      }
    }

    try {
      const pathspecs = [ctx.specRelPath];
      const assetsRelRaw = path.join(path.dirname(ctx.specRelPath), 'assets').split(path.sep).join('/');
      const assetsRel = assetsRelRaw === './assets' ? 'assets' : assetsRelRaw;
      if (fs.existsSync(path.join(deckDir, 'assets'))) {
        pathspecs.push(assetsRel);
      }
      runGit(ctx.gitRoot, ['add', '--', ...pathspecs]);
      const statusOut = runGit(ctx.gitRoot, ['status', '--porcelain', '--', ...pathspecs]).trim();
      if (!statusOut) {
        sendJson(res, 200, {
          ok: true,
          noChanges: true,
          message: 'Keine neuen Änderungen zum Committen.',
          ...getGitStatusAndLog(ctx)
        });
        return;
      }

      const rawMsg = typeof body.message === 'string' ? body.message.trim() : '';
      const commitMsg = rawMsg || ('Update ' + path.basename(deckDir));
      runGit(ctx.gitRoot, ['commit', '-m', commitMsg, '--', ctx.specRelPath]);

      let hash = '';
      let shortHash = '';
      let subject = commitMsg;
      try {
        const headLine = runGit(ctx.gitRoot, ['log', '-n', '1', '--format=%H%x1f%h%x1f%s', '--', ctx.specRelPath]).trim();
        if (headLine) {
          const parts = headLine.split('\x1f');
          hash = parts[0] || '';
          shortHash = parts[1] || '';
          subject = parts[2] || commitMsg;
        }
      } catch (_) {}

      sendJson(res, 200, {
        ok: true,
        noChanges: false,
        hash,
        shortHash,
        subject,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'diff') {
    const hash = typeof body.hash === 'string' ? body.hash.trim() : '';
    if (!HASH_RE.test(hash)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Commit-Hash' });
      return;
    }
    let oldSpec;
    try {
      oldSpec = JSON.parse(runGit(ctx.gitRoot, ['show', hash + ':' + ctx.specRelPath]));
    } catch (_) {
      sendJson(res, 404, { ok: false, error: 'Commit oder Spec-Stand nicht gefunden: ' + hash });
      return;
    }
    let curSpec = {};
    try { curSpec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (_) {}
    const items = [];
    const themeChanged = JSON.stringify(oldSpec.theme || null) !== JSON.stringify(curSpec.theme || null);
    const brandChanged = String(oldSpec.brand || '') !== String(curSpec.brand || '');
    const teamChanged = JSON.stringify(oldSpec.team || []) !== JSON.stringify(curSpec.team || []);
    if (themeChanged) items.push({ kind: 'meta', label: 'Theme geaendert', detail: `${typeof oldSpec.theme === 'string' ? oldSpec.theme : 'custom'} -> ${typeof curSpec.theme === 'string' ? curSpec.theme : 'custom'}` });
    if (brandChanged) items.push({ kind: 'meta', label: 'Brand geaendert', detail: 'Titel/Brand angepasst' });
    if (teamChanged) items.push({ kind: 'meta', label: 'Team geaendert', detail: `${(oldSpec.team || []).length} -> ${(curSpec.team || []).length} Mitglieder` });

    const flatten = (sp) => {
      const out = [];
      (sp.topics || []).forEach((t, ti) => (t.slides || []).forEach((s, si) => out.push({
        key: `${ti}:${si}`,
        title: s.title || `Folie ${si + 1}`,
        topic: t.name || `Kapitel ${ti + 1}`,
        mods: (s.modules || []).length,
        notes: String(s.notes || '').length,
        sig: JSON.stringify(s.modules || []) + '|' + String(s.notes || '') + '|' + String(s.title || '')
      })));
      return out;
    };
    const oldSlides = flatten(oldSpec);
    const curSlides = flatten(curSpec);
    const maxLen = Math.max(oldSlides.length, curSlides.length);
    let addedSlides = 0, removedSlides = 0, changedSlides = 0;
    for (let i = 0; i < maxLen; i++) {
      const o = oldSlides[i], c = curSlides[i];
      if (!o && c) { addedSlides += 1; items.push({ kind: 'added', label: `+ ${c.title}`, detail: `${c.topic} (${c.mods} Module)` }); }
      else if (o && !c) { removedSlides += 1; items.push({ kind: 'removed', label: `- ${o.title}`, detail: `${o.topic}` }); }
      else if (o && c && o.sig !== c.sig) { changedSlides += 1; items.push({ kind: 'changed', label: `~ ${c.title}`, detail: `${o.mods} -> ${c.mods} Module` }); }
    }
    sendJson(res, 200, {
      ok: true,
      hash,
      shortHash: hash.slice(0, 7),
      summary: { addedSlides, removedSlides, changedSlides, themeChanged, brandChanged, teamChanged },
      items
    });
    return;
  }

  if (action === 'restore') {
    const hash = typeof body.hash === 'string' ? body.hash.trim() : '';
    if (!HASH_RE.test(hash)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Commit-Hash' });
      return;
    }

    let rawSpec;
    try {
      rawSpec = runGit(ctx.gitRoot, ['show', hash + ':' + ctx.specRelPath]);
    } catch (_) {
      sendJson(res, 404, { ok: false, error: 'Commit oder Spec-Stand nicht gefunden: ' + hash });
      return;
    }

    let spec;
    try {
      spec = JSON.parse(rawSpec);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: 'Wiederhergestellte Spec ist kein gueltiges JSON: ' + err.message });
      return;
    }

    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || !Array.isArray(spec.topics)) {
      sendJson(res, 400, { ok: false, error: 'Wiederhergestellte Spec ohne gueltiges topics-Array' });
      return;
    }

    try {
      fs.writeFileSync(specFile, JSON.stringify(spec, null, 2), 'utf8');
      sendJson(res, 200, {
        ok: true,
        spec,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'branch-create') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isValidBranchName(name)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Branch-Name (nur Buchstaben, Zahlen, ., _, /, - erlaubt)' });
      return;
    }

    if (body.spec !== undefined && body.spec && typeof body.spec === 'object' && Array.isArray(body.spec.topics)) {
      try {
        fs.writeFileSync(specFile, JSON.stringify(body.spec, null, 2), 'utf8');
      } catch (_) {}
    }

    try {
      const checkout = body.checkout !== false;
      runGit(ctx.gitRoot, checkout ? ['checkout', '-b', name] : ['branch', name]);
      sendJson(res, 200, {
        ok: true,
        createdBranch: name,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'branch-switch') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isValidBranchName(name)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Branch-Name' });
      return;
    }

    try {
      runGit(ctx.gitRoot, ['show-ref', '--verify', '--quiet', 'refs/heads/' + name]);
    } catch (_) {
      sendJson(res, 404, { ok: false, error: 'Branch existiert nicht: ' + name });
      return;
    }

    try {
      try {
        runGit(ctx.gitRoot, ['checkout', name]);
      } catch (err) {
        sendJson(res, 409, { ok: false, error: 'Branch-Wechsel fehlgeschlagen (lokale Aenderungen?): ' + (err && err.message ? err.message : String(err)) });
        return;
      }

      let spec = null;
      try {
        spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
      } catch (_) {
        spec = null;
      }

      sendJson(res, 200, {
        ok: true,
        switchedBranch: name,
        spec,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  function smartMergeGitSpec(ctx, conflictStrategy = 'keep-both', conflictChoices = null) {
    const rel = ctx.specRelPath;
    if (!rel) return null;
    const readStageJson = (stage) => {
      try {
        const raw = runGit(ctx.gitRoot, ['show', `:${stage}:${rel}`]);
        return JSON.parse(raw);
      } catch (_) {
        return null;
      }
    };
    const base = readStageJson(1);
    const ours = readStageJson(2);
    const theirs = readStageJson(3);
    if (!ours || !theirs) return null;
    const merged = mergeDeckSpecs({ base, ours, theirs, conflictStrategy, conflictChoices });
    fs.writeFileSync(specFile, JSON.stringify(ensureSlideIds(merged.spec), null, 2), 'utf8');
    runGit(ctx.gitRoot, ['add', '--', rel]);
    return merged;
  }

  if (action === 'fetch') {
    try {
      runGit(ctx.gitRoot, ['fetch', '--all', '--prune']);
      sendJson(res, 200, { ok: true, fetched: true, ...getGitStatusAndLog(ctx) });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'branch-compare') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isValidBranchName(name)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Branch-Name zum Vergleichen' });
      return;
    }
    if (!ctx.specRelPath) {
      sendJson(res, 400, { ok: false, error: 'Keine deck-spec.json im Git-Kontext' });
      return;
    }
    try {
      const readAtRef = (ref) => {
        try {
          return JSON.parse(runGit(ctx.gitRoot, ['show', `${ref}:${ctx.specRelPath}`]));
        } catch (_) {
          return null;
        }
      };
      let baseRef = '';
      try {
        baseRef = runGit(ctx.gitRoot, ['merge-base', 'HEAD', name]).trim();
      } catch (_) {}
      const baseSpec = baseRef ? readAtRef(baseRef) : null;
      let oursSpec = null;
      try { oursSpec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (_) { oursSpec = readAtRef('HEAD'); }
      const theirsSpec = readAtRef(name);
      if (!oursSpec || !theirsSpec) {
        sendJson(res, 404, { ok: false, error: `deck-spec.json auf Branch "${name}" nicht gefunden` });
        return;
      }
      const diff = diffDeckSpecs({ base: baseSpec, ours: oursSpec, theirs: theirsSpec });
      sendJson(res, 200, { ok: true, branch: name, diff });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'branch-merge') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isValidBranchName(name)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Branch-Name zum Mergen' });
      return;
    }

    try {
      ensureGitIdentity(ctx.gitRoot);
      let smartMerged = false;
      let mergeReport = null;
      const hasCustomChoices = body.conflictChoices && typeof body.conflictChoices === 'object' && Object.keys(body.conflictChoices).length > 0;
      try {
        if (hasCustomChoices) {
          runGit(ctx.gitRoot, ['merge', '--no-commit', '--no-ff', name]);
          // If clean merge but user had explicit choices, commit directly
          try { runGit(ctx.gitRoot, ['commit', '--no-edit']); } catch (_) {}
        } else {
          runGit(ctx.gitRoot, ['merge', '--no-edit', name]);
        }
      } catch (mergeErr) {
        const unmerged = runGit(ctx.gitRoot, ['diff', '--name-only', '--diff-filter=U']).trim().split(/\r?\n/).filter(Boolean);
        if (ctx.specRelPath && unmerged.includes(ctx.specRelPath)) {
          const resMerge = smartMergeGitSpec(ctx, body.conflictStrategy || 'keep-both', body.conflictChoices || null);
          if (!resMerge) throw mergeErr;
          smartMerged = true;
          mergeReport = {
            addedFromTheirs: resMerge.addedFromTheirs,
            updatedFromTheirs: resMerge.updatedFromTheirs,
            conflicts: resMerge.conflicts
          };
          runGit(ctx.gitRoot, ['commit', '--no-edit']);
        } else {
          throw mergeErr;
        }
      }
      let spec = null;
      try {
        spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
      } catch (_) {
        spec = null;
      }

      sendJson(res, 200, {
        ok: true,
        mergedBranch: name,
        smartMerged,
        mergeReport,
        diskHash: getSpecDiskHash(),
        spec,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      try {
        runGit(ctx.gitRoot, ['merge', '--abort']);
      } catch (_) {}
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'pull') {
    try {
      ensureGitIdentity(ctx.gitRoot);
      runGit(ctx.gitRoot, ['fetch']);
      let smartMerged = false;
      let mergeReport = null;
      try {
        runGit(ctx.gitRoot, ['merge', '--no-edit', '@{u}']);
      } catch (mergeErr) {
        const unmerged = runGit(ctx.gitRoot, ['diff', '--name-only', '--diff-filter=U']).trim().split(/\r?\n/).filter(Boolean);
        if (ctx.specRelPath && unmerged.includes(ctx.specRelPath)) {
          const resMerge = smartMergeGitSpec(ctx, body.conflictStrategy || 'keep-both');
          if (!resMerge) throw mergeErr;
          smartMerged = true;
          mergeReport = {
            addedFromTheirs: resMerge.addedFromTheirs,
            updatedFromTheirs: resMerge.updatedFromTheirs,
            conflicts: resMerge.conflicts
          };
          runGit(ctx.gitRoot, ['commit', '--no-edit']);
        } else {
          throw mergeErr;
        }
      }
      let spec = null;
      try { spec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (_) { spec = null; }
      sendJson(res, 200, {
        ok: true,
        pulled: true,
        smartMerged,
        mergeReport,
        diskHash: getSpecDiskHash(),
        spec,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      try { runGit(ctx.gitRoot, ['merge', '--abort']); } catch (_) {}
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  if (action === 'push') {
    try {
      const curBranch = runGit(ctx.gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
      try {
        runGit(ctx.gitRoot, ['push']);
      } catch (_) {
        runGit(ctx.gitRoot, ['push', '-u', 'origin', curBranch]);
      }
      sendJson(res, 200, {
        ok: true,
        pushed: true,
        ...getGitStatusAndLog(ctx)
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
    return;
  }

  sendJson(res, 400, { ok: false, error: 'Unbekannte Git-Aktion (erlaubt: init, commit, restore, branch-create, branch-switch, branch-merge, pull, push)' });
}

/* ----------------------------------------------------- Multi-Deck & Start */

function slugifyDeckName(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 48);
  return s || 'praesentation';
}

function uniqueDeckDir(desiredName) {
  const baseSlug = slugifyDeckName(desiredName);
  fs.mkdirSync(DECKS_DIR, { recursive: true });
  let candidate = baseSlug;
  let counter = 2;
  while (fs.existsSync(path.join(DECKS_DIR, candidate))) {
    candidate = baseSlug + '-' + counter;
    counter += 1;
  }
  return path.join(DECKS_DIR, candidate);
}

function isInsideDir(targetPath, parentDir) {
  try {
    if (!fs.existsSync(targetPath) || !fs.existsSync(parentDir)) return false;
    const realTarget = normPath(fs.realpathSync(targetPath));
    const realParent = normPath(fs.realpathSync(parentDir));
    return realTarget !== realParent && realTarget.startsWith(realParent + path.sep);
  } catch (_) {
    return false;
  }
}

function resolveAllowedDeckDir(relOrPath) {
  if (typeof relOrPath !== 'string' || !relOrPath.trim()) return null;
  const trimmed = relOrPath.trim().replace(/\\/g, '/');
  let candidate = null;
  if (normPath(trimmed) === normPath(path.basename(initialDeckDir)) && !isInsideDir(initialDeckDir, ROOT)) {
    candidate = initialDeckDir;
  } else if (trimmed.startsWith('decks/')) {
    const sub = trimmed.slice('decks/'.length);
    if (!sub || sub.includes('..') || sub.includes('/')) return null;
    candidate = path.join(DECKS_DIR, sub);
    if (!isInsideDir(candidate, DECKS_DIR)) return null;
  } else {
    if (path.isAbsolute(trimmed)) {
      let realCand = '';
      try { realCand = fs.realpathSync(trimmed); } catch (_) { return null; }
      if (
        normPath(realCand) === normPath(fs.realpathSync(initialDeckDir)) ||
        isInsideDir(realCand, DECKS_DIR) ||
        isInsideDir(realCand, EXAMPLES_DIR) ||
        loadRecentDecks().some((e) => normPath(e.path) === normPath(realCand))
      ) {
        candidate = realCand;
      } else {
        return null;
      }
    } else {
      candidate = path.resolve(ROOT, trimmed);
      if (!isInsideDir(candidate, DECKS_DIR) && !isInsideDir(candidate, EXAMPLES_DIR)) {
        return null;
      }
    }
  }
  if (!candidate || !fs.existsSync(candidate) || !fs.statSync(candidate).isDirectory()) return null;
  return candidate;
}

function stripTags(html) {
  return String(html || '').replace(/<[^>]*>/g, '').trim();
}

function inspectDeckDir(dirPath, isExample = false) {
  const sf = path.join(dirPath, 'deck-spec.json');
  const hasSpecFile = fs.existsSync(sf);
  const hasJsFile = fs.existsSync(path.join(dirPath, 'deck.js'));
  if (!hasSpecFile && !hasJsFile) return null;

  let mtimeMs = 0;
  try {
    mtimeMs = fs.statSync(hasSpecFile ? sf : path.join(dirPath, 'deck.js')).mtimeMs;
  } catch (_) {}

  let title = path.basename(dirPath);
  let brand = title;
  let topicCount = 0;
  let slideCount = 0;
  let thumbSpec = null;

  if (hasSpecFile) {
    try {
      const parsed = JSON.parse(fs.readFileSync(sf, 'utf8'));
      const topics = Array.isArray(parsed?.topics) ? parsed.topics : [];
      topicCount = topics.length;
      slideCount = topics.reduce((sum, t) => sum + (Array.isArray(t?.slides) ? t.slides.length : 0), 0);
      const firstSlide = topics[0]?.slides?.[0] || null;
      brand = stripTags(parsed?.brand) || title;
      title = (firstSlide && firstSlide.title) || brand || path.basename(dirPath);
      if (firstSlide) {
        thumbSpec = {
          brand: parsed?.brand || brand,
          theme: parsed?.theme || null,
          topics: [{ name: topics[0]?.name || 'Überblick', slides: [firstSlide] }]
        };
      }
    } catch (_) {}
  }

  let realDir = dirPath;
  let realActive = deckDir;
  try { realDir = fs.realpathSync(dirPath); } catch (_) {}
  try { realActive = fs.realpathSync(deckDir); } catch (_) {}

  let relPath = path.basename(dirPath);
  if (isExternalDeckDir(dirPath)) {
    relPath = normPath(realDir);
  } else if (isInsideDir(dirPath, DECKS_DIR)) {
    relPath = 'decks/' + path.relative(DECKS_DIR, dirPath).split(path.sep).join('/');
  } else {
    const r = path.relative(ROOT, dirPath).split(path.sep).join('/');
    if (r && !r.startsWith('..') && !path.isAbsolute(r)) relPath = r;
  }

  const gitCtx = resolveGitContext(dirPath);
  let branch = '';
  if (gitCtx.isRepo) {
    try {
      branch = runGit(gitCtx.gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    } catch (_) {
      try { branch = runGit(gitCtx.gitRoot, ['symbolic-ref', '--short', 'HEAD']).trim(); } catch (_2) {}
    }
  }

  return {
    name: path.basename(dirPath),
    relPath,
    title,
    brand,
    hasSpec: hasSpecFile,
    hasDeckJs: hasJsFile,
    isExample: !!isExample,
    deletable: isInsideDir(dirPath, DECKS_DIR),
    isActive: normPath(realDir) === normPath(realActive),
    topicCount,
    slideCount,
    mtimeMs,
    thumbSpec,
    git: {
      isRepo: gitCtx.isRepo,
      isOwnRepo: gitCtx.isOwnRepo,
      branch
    }
  };
}

function listWorkspaceDecks() {
  const seen = new Set();
  const items = [];
  const pushDir = (d, isExample) => {
    let real = d;
    try { real = normPath(fs.realpathSync(d)); } catch (_) { return; }
    if (seen.has(real)) return;
    const info = inspectDeckDir(d, isExample);
    if (!info) return;
    seen.add(real);
    items.push(info);
  };

  pushDir(deckDir, isInsideDir(deckDir, EXAMPLES_DIR));
  if (initialDeckDir && fs.existsSync(initialDeckDir)) {
    pushDir(initialDeckDir, isInsideDir(initialDeckDir, EXAMPLES_DIR));
  }

  if (fs.existsSync(DECKS_DIR)) {
    try {
      const entries = fs.readdirSync(DECKS_DIR, { withFileTypes: true });
      entries.forEach((e) => {
        if (e.isDirectory() && !e.name.startsWith('.') && e.name !== '_shared') {
          pushDir(path.join(DECKS_DIR, e.name), false);
        }
      });
    } catch (_) {}
  }

  if (fs.existsSync(EXAMPLES_DIR)) {
    try {
      const entries = fs.readdirSync(EXAMPLES_DIR, { withFileTypes: true });
      entries.forEach((e) => {
        if (e.isDirectory() && !e.name.startsWith('.')) {
          pushDir(path.join(EXAMPLES_DIR, e.name), true);
        }
      });
    } catch (_) {}
  }

  const recentList = loadRecentDecks();
  const recentMap = new Map(recentList.map((e) => [normPath(e.path), e]));
  recentList.forEach((e) => {
    if (fs.existsSync(e.path) && fs.existsSync(path.join(e.path, 'deck-spec.json'))) {
      pushDir(e.path, false);
    }
  });

  items.forEach((it) => {
    const absNorm = normPath(path.isAbsolute(it.relPath) ? it.relPath : '');
    const extEntry = absNorm ? recentMap.get(absNorm) : null;
    if (extEntry) {
      it.isExternal = true;
      it.pinned = Boolean(extEntry.pinned);
    } else if (!it.isExample && !String(it.relPath).startsWith('decks/') && !String(it.relPath).startsWith('examples/')) {
      it.isExternal = true;
    }
  });

  items.sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    if (a.isExample !== b.isExample) return a.isExample ? 1 : -1;
    return (b.mtimeMs || 0) - (a.mtimeMs || 0);
  });

  return items;
}

async function handleDecks(req, res, pathname, urlObj) {
  if (pathname === '/__decks' && req.method === 'GET') {
    const decks = listWorkspaceDecks();
    sendJson(res, 200, {
      ok: true,
      activeDeck: buildActiveDeckMeta(),
      decks
    });
    return;
  }

  if (pathname === '/__decks/spec' && req.method === 'GET') {
    const relPath = urlObj ? (urlObj.searchParams.get('relPath') || urlObj.searchParams.get('path') || '') : '';
    const targetDir = resolveAllowedDeckDir(relPath);
    if (!targetDir) {
      sendJson(res, 404, { ok: false, error: 'Deck nicht gefunden oder nicht zulaessig' });
      return;
    }
    const targetSpec = path.join(targetDir, 'deck-spec.json');
    if (!fs.existsSync(targetSpec)) {
      sendJson(res, 400, { ok: false, error: 'Ausgewaehltes Deck hat keine deck-spec.json' });
      return;
    }
    try {
      let parsed = JSON.parse(fs.readFileSync(targetSpec, 'utf8'));
      if (hasSpecImports(parsed)) {
        parsed = resolveSpecImports(parsed, {
          baseDir: targetDir,
          sourceFile: targetSpec,
          allowRoots: [ROOT, DECKS_DIR, targetDir]
        }).spec;
      }
      const meta = inspectDeckDir(targetDir, isInsideDir(targetDir, EXAMPLES_DIR));
      sendJson(res, 200, {
        ok: true,
        deck: meta,
        spec: parsed
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Deck-Spec konnte nicht geladen werden: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: '405 Methode nicht erlaubt' });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
    return;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    sendJson(res, 400, { ok: false, error: 'JSON-Objekt erwartet' });
    return;
  }

  if (pathname === '/__decks/import-assets') {
    const sourceDir = resolveAllowedDeckDir(body.sourceRelPath || body.relPath || '');
    if (!sourceDir) {
      sendJson(res, 404, { ok: false, error: 'Quell-Deck nicht gefunden' });
      return;
    }
    const srcs = Array.isArray(body.assetSrcs) ? body.assetSrcs : [];
    const mapping = {};
    const srcAssetsRoot = path.resolve(sourceDir, 'assets');
    if (fs.existsSync(srcAssetsRoot) && srcs.length) {
      let realSrcAssets;
      try { realSrcAssets = fs.realpathSync(srcAssetsRoot); } catch (_) { realSrcAssets = null; }
      if (realSrcAssets) {
        for (const rawSrc of srcs) {
          if (typeof rawSrc !== 'string') continue;
          const trimmed = rawSrc.trim();
          if (!trimmed.startsWith('assets/') && !trimmed.startsWith('./assets/')) continue;
          const rel = trimmed.replace(/^\.\//, '');
          const candidate = path.resolve(sourceDir, rel);
          try {
            const realFile = fs.realpathSync(candidate);
            if (!realFile.startsWith(realSrcAssets + path.sep)) continue;
            const ext = path.extname(realFile).toLowerCase();
            const mimeKey = ext === '.jpg' || ext === '.jpeg' ? 'jpeg'
              : ext === '.png' ? 'png'
                : ext === '.webp' ? 'webp'
                  : ext === '.svg' ? 'svg+xml'
                    : ext === '.gif' ? 'gif' : '';
            if (!mimeKey) continue;
            const buf = fs.readFileSync(realFile);
            const savedSrc = saveAssetBufferToDeck(path.basename(realFile), 'image/' + mimeKey, buf);
            if (savedSrc) mapping[rawSrc] = savedSrc;
          } catch (_) {}
        }
      }
    }
    sendJson(res, 200, { ok: true, mapping });
    return;
  }

  if (pathname === '/__decks/create') {
    const spec = body.spec;
    if (!spec || typeof spec !== 'object' || Array.isArray(spec) || !Array.isArray(spec.topics) || !spec.topics.length) {
      sendJson(res, 400, { ok: false, error: 'Gueltige Deck-Spec mit mindestens einem Thema erforderlich' });
      return;
    }
    const desiredName = body.slug || body.name || body.title || 'praesentation';
    const targetDir = uniqueDeckDir(desiredName);
    try {
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, 'deck-spec.json'), JSON.stringify(spec, null, 2), 'utf8');
      const shouldInitGit = body.initGit !== false;
      if (shouldInitGit) {
        const tplName = typeof body.templateName === 'string' && body.templateName.trim()
          ? body.templateName.trim()
          : (typeof body.templateId === 'string' ? body.templateId : 'Vorlage');
        initDeckGitRepo(targetDir, 'Initiale Präsentation erstellt (' + tplName + ')');
      }
      setActiveDeck(targetDir);
      const deckMeta = buildActiveDeckMeta();
      sendJson(res, 200, {
        ok: true,
        deck: deckMeta,
        activeDeck: deckMeta,
        spec,
        git: getGitStatusAndLog(resolveGitContext())
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Dokument konnte nicht erstellt werden: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (pathname === '/__decks/open') {
    const targetDir = resolveAllowedDeckDir(body.relPath || body.path || '');
    if (!targetDir) {
      sendJson(res, 404, { ok: false, error: 'Dokument nicht gefunden oder ausserhalb des Arbeitsbereichs' });
      return;
    }
    const targetSpec = path.join(targetDir, 'deck-spec.json');
    if (!fs.existsSync(targetSpec)) {
      sendJson(res, 400, { ok: false, error: 'Ausgewaehltes Deck hat keine deck-spec.json (reines JS-Deck)' });
      return;
    }
    try {
      const spec = JSON.parse(fs.readFileSync(targetSpec, 'utf8'));
      setActiveDeck(targetDir);
      const deckMeta = buildActiveDeckMeta();
      sendJson(res, 200, {
        ok: true,
        deck: deckMeta,
        activeDeck: deckMeta,
        spec,
        git: getGitStatusAndLog(resolveGitContext())
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Dokument konnte nicht geoeffnet werden: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (pathname === '/__decks/duplicate') {
    const srcDir = resolveAllowedDeckDir(body.relPath || body.path || '');
    if (!srcDir || !fs.existsSync(path.join(srcDir, 'deck-spec.json'))) {
      sendJson(res, 404, { ok: false, error: 'Quell-Dokument mit deck-spec.json nicht gefunden' });
      return;
    }
    const desiredName = body.name || body.title || (path.basename(srcDir) + '-kopie');
    const targetDir = uniqueDeckDir(desiredName);
    try {
      fs.cpSync(srcDir, targetDir, {
        recursive: true,
        filter: (src) => path.basename(src) !== '.git' && path.basename(src) !== 'node_modules' && path.basename(src) !== '.DS_Store'
      });
      const targetSpecPath = path.join(targetDir, 'deck-spec.json');
      const spec = JSON.parse(fs.readFileSync(targetSpecPath, 'utf8'));
      if (typeof body.title === 'string' && body.title.trim()) {
        spec.brand = '<b>' + body.title.trim() + '</b>';
        if (spec.topics?.[0]?.slides?.[0]) {
          spec.topics[0].slides[0].title = body.title.trim();
        }
        fs.writeFileSync(targetSpecPath, JSON.stringify(spec, null, 2), 'utf8');
      }
      if (body.initGit !== false) {
        initDeckGitRepo(targetDir, 'Kopie erstellt von ' + path.basename(srcDir));
      }
      setActiveDeck(targetDir);
      const deckMeta = buildActiveDeckMeta();
      sendJson(res, 200, {
        ok: true,
        deck: deckMeta,
        activeDeck: deckMeta,
        spec,
        git: getGitStatusAndLog(resolveGitContext())
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Duplizieren fehlgeschlagen: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (pathname === '/__decks/delete') {
    const targetDir = resolveAllowedDeckDir(body.relPath || body.path || '');
    if (!targetDir || !isInsideDir(targetDir, DECKS_DIR)) {
      sendJson(res, 403, { ok: false, error: 'Nur eigene Decks unter decks/ koennen geloescht werden' });
      return;
    }
    try {
      const realTarget = fs.realpathSync(targetDir);
      const realActive = fs.realpathSync(deckDir);
      fs.rmSync(targetDir, { recursive: true, force: true });
      let nextSpec = null;
      if (realTarget === realActive) {
        const canRestoreInitial = initialDeckDir
          && fs.existsSync(path.join(initialDeckDir, 'deck-spec.json'))
          && fs.realpathSync(initialDeckDir) !== realTarget;
        const fallback = canRestoreInitial ? initialDeckDir : findDefaultDeckDir();
        if (fallback) {
          setActiveDeck(fallback);
          if (fs.existsSync(specFile)) {
            nextSpec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
          }
        }
      }
      sendJson(res, 200, {
        ok: true,
        deleted: body.relPath || '',
        deck: buildActiveDeckMeta(),
        spec: nextSpec
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Loeschen fehlgeschlagen: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (pathname === '/__decks/register') {
    let rawInput = String(body.dirPath || body.path || '').trim();
    if (!rawInput) {
      sendJson(res, 400, { ok: false, error: 'Pfad zum Deck-Ordner oder zur deck-spec.json erforderlich' });
      return;
    }
    let resolved = path.resolve(rawInput);
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        resolved = path.dirname(resolved);
      }
      resolved = fs.realpathSync(resolved);
    } catch (_) {
      sendJson(res, 404, { ok: false, error: 'Ordner oder Datei nicht gefunden: ' + rawInput });
      return;
    }
    const targetSpec = path.join(resolved, 'deck-spec.json');
    if (!fs.existsSync(targetSpec)) {
      sendJson(res, 400, { ok: false, error: 'Keine deck-spec.json in diesem Ordner gefunden' });
      return;
    }
    try {
      const spec = JSON.parse(fs.readFileSync(targetSpec, 'utf8'));
      recordRecentDeck(resolved);
      setActiveDeck(resolved);
      sendJson(res, 200, {
        ok: true,
        deck: buildActiveDeckMeta(),
        spec,
        git: getGitStatusAndLog(resolveGitContext())
      });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: 'Externes Deck konnte nicht geoeffnet werden: ' + (err && err.message ? err.message : String(err)) });
    }
    return;
  }

  if (pathname === '/__decks/pin') {
    const rawPath = String(body.path || body.relPath || '').trim();
    const list = loadRecentDecks();
    let targetNorm = '';
    try { targetNorm = normPath(fs.realpathSync(rawPath)); } catch (_) { targetNorm = normPath(rawPath); }
    const next = list.map((e) => (normPath(e.path) === targetNorm ? { ...e, pinned: body.pinned !== false } : e));
    saveRecentDecks(next);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (pathname === '/__decks/forget') {
    const rawPath = String(body.path || body.relPath || '').trim();
    const list = loadRecentDecks();
    let targetNorm = '';
    try { targetNorm = normPath(fs.realpathSync(rawPath)); } catch (_) { targetNorm = normPath(rawPath); }
    saveRecentDecks(list.filter((e) => normPath(e.path) !== targetNorm));
    sendJson(res, 200, { ok: true });
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Unbekannter Deck-Endpunkt' });
}

/* ------------------------------------------------------------ Live-Reload */

/** @type {Set<import('node:http').ServerResponse>} */
const sseClients = new Set();
let debounceTimer = null;
function notifyReload(_ev, filename) {
  if (filename && /(^|[\\/])(\.git|node_modules|dist)([\\/]|$)/.test(String(filename))) return;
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
  } catch (_) {
    [ROOT, deckDir].forEach((d) => {
      try { fs.watch(d, notifyReload); } catch (_2) {}
    });
  }
  if (!isInsideDir(DECKS_DIR, ROOT) && fs.existsSync(DECKS_DIR)) {
    try { fs.watch(DECKS_DIR, { recursive: true }, notifyReload); } catch (_) {}
  }
}

/* --------------------------------------------------------------- Server */

function isProtectedStudioRoute(u, p) {
  if (p === '/__save' || p === '/__spec-status' || p === '/__git' || p === '/__export' || p === '/__assets/delete' || p === '/__assets/promote') return true;
  if (p.startsWith('/__decks') || p.startsWith('/__favorites') || p.startsWith('/__assets/upload') || p.startsWith('/__import') || p.startsWith('/__sdk/')) return true;
  if (p === '/' || p === '/index.html') {
    if (u.searchParams.has('edit') || u.searchParams.has('home')) return true;
    const isPresent = ['present', 's', 'presenter', 'fs', 'fullscreen'].some((k) => u.searchParams.has(k));
    if (defaultHomeMode && !isPresent) return true;
  }
  return false;
}

const server = http.createServer((req, res) => {
  let u;
  let p;
  try {
    u = new URL(req.url, 'http://127.0.0.1');
    p = decodeURIComponent(u.pathname);
  } catch (_) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }
  if (remoteSession && !isLoopbackRequest(req) && isProtectedStudioRoute(u, p)) {
    sendJson(res, 403, { ok: false, error: 'Studio/FS/Git/Export-Routen sind ueber --remote gesperrt (nur Loopback)' });
    return;
  }

  if (p === '/__spec-status') {
    let diskSpec = null;
    if (u.searchParams.get('includeSpec') === '1') {
      try { diskSpec = JSON.parse(fs.readFileSync(specFile, 'utf8')); } catch (_) {}
    }
    sendJson(res, 200, { ok: true, hash: getSpecDiskHash(), pushState: lastPushState, ...(diskSpec ? { spec: diskSpec } : {}) });
    return;
  }

  if (p === '/__save') {
    if (req.method !== 'PUT') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('405 nur PUT');
      return;
    }
    handleSave(req, res, u);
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

  if (p === '/__sdk/prompt' && req.method === 'GET') {
    const fmt = u.searchParams.get('format') === 'sdk' ? 'sdk' : 'json';
    const compact = u.searchParams.get('compact') !== '0';
    const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'de';
    sendJson(res, 200, { ok: true, prompt: getSystemPrompt({ format: fmt, compact, language: lang }) });
    return;
  }

  if (p === '/__sdk/schema' && req.method === 'GET') {
    const strict = u.searchParams.get('strict') === '1';
    sendJson(res, 200, getJsonSchema({ strict }));
    return;
  }

  if (p === '/__git') {
    handleGit(req, res).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
      } else {
        res.end();
      }
    });
    return;
  }

  if (p === '/__imports/resolve') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '405 nur POST' });
      return;
    }
    readJsonBody(req)
      .then((body) => {
        const inputSpec = body && typeof body === 'object' && body.spec ? body.spec : body;
        if (!inputSpec || typeof inputSpec !== 'object') {
          sendJson(res, 400, { ok: false, error: 'JSON-Spec erwartet' });
          return;
        }
        const resolved = resolveSpecImports(inputSpec, {
          baseDir: deckDir,
          allowRoots: [ROOT, DECKS_DIR, deckDir]
        });
        sendJson(res, 200, {
          ok: true,
          spec: resolved.spec,
          resolvedImports: resolved.resolvedImports,
          warnings: resolved.warnings
        });
      })
      .catch((err) => {
        sendJson(res, err && err.statusCode ? err.statusCode : 400, {
          ok: false,
          error: err && err.message ? err.message : String(err)
        });
      });
    return;
  }

  if (p === '/__import/ooxml') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '405 nur POST' });
      return;
    }
    handleOoxmlImport(req, res);
    return;
  }

  if (p === '/__favorites' || p.startsWith('/__favorites/')) {
    handleFavorites(req, res, p, u).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
      } else {
        res.end();
      }
    });
    return;
  }

  if (p === '/__decks' || p.startsWith('/__decks/')) {
    handleDecks(req, res, p, u).catch((err) => {
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
      } else {
        res.end();
      }
    });
    return;
  }

  if (p === '/remote' || p.startsWith('/__remote-')) {
    handleRemoteRoute(req, res, u, p);
    return;
  }

  if (p === '/audience' || p.startsWith('/__audience-')) {
    handleAudienceRoute(req, res, u, p);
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
    const keepalive = setInterval(() => {
      if (res.destroyed || res.writableEnded) { cleanup(); return; }
      try { res.write(': ping\n\n'); } catch (_) { cleanup(); }
    }, 25000);
    if (keepalive.unref) keepalive.unref();
    const cleanup = () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    return;
  }

  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    const isPresent = ['present', 's', 'presenter', 'fs', 'fullscreen'].some((k) => u.searchParams.has(k));
    const wantHome = u.searchParams.has('home') || (defaultHomeMode && !u.searchParams.has('edit') && !isPresent);
    const isEdit = u.searchParams.has('edit') || wantHome;
    res.end(indexHtml(isEdit, wantHome));
    return;
  }

  if (p === '/__assets' && req.method === 'GET') {
    handleAssetsList(res, u);
    return;
  }

  if ((p === '/__assets' && req.method === 'DELETE') || p === '/__assets/delete') {
    if (req.method !== 'POST' && req.method !== 'DELETE') {
      sendJson(res, 405, { ok: false, error: '405 nur POST oder DELETE' });
      return;
    }
    handleAssetDelete(req, res, u).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    });
    return;
  }

  if (p === '/__assets/promote') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '405 nur POST' });
      return;
    }
    handleAssetPromote(req, res).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: err && err.message ? err.message : String(err) });
    });
    return;
  }

  if (p === '/__assets/upload-raw') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '405 nur POST' });
      return;
    }
    handleAssetUploadRaw(req, res, u);
    return;
  }

  if (p === '/__assets/upload') {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('405 nur POST');
      return;
    }
    handleAssetUpload(req, res);
    return;
  }

  if (p.startsWith('/assets/')) {
    handleAssetGet(req, res, p, 'deck');
    return;
  }

  if (p.startsWith('/shared-assets/')) {
    handleAssetGet(req, res, p, 'shared');
    return;
  }

  serveStatic(req, res, p);
});

const ASSET_EXT_BY_MIME = {
  png: '.png',
  jpeg: '.jpg',
  jpg: '.jpg',
  webp: '.webp',
  'svg+xml': '.svg',
  gif: '.gif',
  mp4: '.mp4',
  webm: '.webm',
  quicktime: '.mov'
};

function getAssetsTargetDir(scope) {
  return scope === 'shared' ? SHARED_ASSETS_DIR : path.join(deckDir, 'assets');
}

function getAssetsPrefix(scope) {
  return scope === 'shared' ? 'shared-assets/' : 'assets/';
}

function saveAssetBufferToDeck(origName, mime, buf, scope = 'deck') {
  const maxBytes = String(mime || '').toLowerCase().startsWith('video/')
    ? 100 * 1024 * 1024
    : 10 * 1024 * 1024;
  if (!buf || !buf.length || buf.length > maxBytes) return null;
  const sub = String(mime || '').toLowerCase().replace(/^(?:image|video)\//, '');
  let ext = ASSET_EXT_BY_MIME[sub];
  if (!ext) {
    const rawExt = path.extname(String(origName || '')).toLowerCase();
    if (MEDIA_IMAGE_EXTS.has(rawExt) || MEDIA_VIDEO_EXTS.has(rawExt)) ext = rawExt;
  }
  if (!ext) return null;
  const rawBase = path.basename(String(origName || 'media'), path.extname(String(origName || 'media')));
  const slug = slugifyDeckName(rawBase);
  const assetsDir = getAssetsTargetDir(scope);
  fs.mkdirSync(assetsDir, { recursive: true });
  let fileName = slug + ext;
  let counter = 2;
  while (fs.existsSync(path.join(assetsDir, fileName))) {
    fileName = slug + '-' + counter + ext;
    counter += 1;
  }
  const targetPath = path.join(assetsDir, fileName);
  if (path.dirname(targetPath) !== assetsDir) return null;
  fs.writeFileSync(targetPath, buf);
  return getAssetsPrefix(scope) + fileName;
}

function listAssetsInScope(scope) {
  const dir = getAssetsTargetDir(scope);
  const prefix = getAssetsPrefix(scope);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const e of entries) {
      if (!e.isFile() || e.name.startsWith('.')) continue;
      const ext = path.extname(e.name).toLowerCase();
      const isImg = MEDIA_IMAGE_EXTS.has(ext);
      const isVid = MEDIA_VIDEO_EXTS.has(ext);
      if (!isImg && !isVid) continue;
      const full = path.join(dir, e.name);
      let st;
      try { st = fs.statSync(full); } catch (_) { continue; }
      out.push({
        src: prefix + e.name,
        name: e.name,
        kind: isVid ? 'video' : 'image',
        scope,
        bytes: st.size,
        mime: MIME[ext] || 'application/octet-stream',
        mtimeMs: st.mtimeMs || 0
      });
    }
  } catch (_) {}
  out.sort((a, b) => (b.mtimeMs || 0) - (a.mtimeMs || 0));
  return out;
}

function handleAssetsList(res, urlObj) {
  const scopeParam = (urlObj.searchParams.get('scope') || 'all').toLowerCase();
  const deckItems = (scopeParam === 'deck' || scopeParam === 'all') ? listAssetsInScope('deck') : [];
  const sharedItems = (scopeParam === 'shared' || scopeParam === 'all') ? listAssetsInScope('shared') : [];
  const items = scopeParam === 'shared'
    ? sharedItems
    : (scopeParam === 'deck' ? deckItems : [...deckItems, ...sharedItems]);
  sendJson(res, 200, {
    ok: true,
    scope: scopeParam,
    deckCount: deckItems.length,
    sharedCount: sharedItems.length,
    items
  });
}

function resolveManagedAssetPath(rawSrc) {
  const trimmed = String(rawSrc || '').trim().replace(/^\.\//, '');
  let scope = null;
  let rel = '';
  if (trimmed.startsWith('assets/')) {
    scope = 'deck';
    rel = trimmed.slice('assets/'.length);
  } else if (trimmed.startsWith('shared-assets/')) {
    scope = 'shared';
    rel = trimmed.slice('shared-assets/'.length);
  }
  if (!scope || !rel || rel.includes('..') || rel.includes('\\') || rel.includes('/')) {
    return null;
  }
  const baseDir = getAssetsTargetDir(scope);
  const candidate = path.resolve(baseDir, rel);
  if (!isInsideDir(candidate, baseDir)) return null;
  return { scope, baseDir, rel, candidate };
}

async function handleAssetDelete(req, res, u) {
  let body = {};
  if (!(req.method === 'DELETE' && u && u.searchParams.has('src'))) {
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err.message });
      return;
    }
  }
  const srcParam = (body && body.src) || (u && u.searchParams.get('src')) || '';
  const resolved = resolveManagedAssetPath(srcParam);
  if (!resolved) {
    sendJson(res, 400, { ok: false, error: 'Ungueltiger Asset-Pfad (erlaubt: assets/... oder shared-assets/...)' });
    return;
  }
  if (!fs.existsSync(resolved.candidate)) {
    sendJson(res, 404, { ok: false, error: 'Asset nicht gefunden' });
    return;
  }
  const realBase = fs.realpathSync(resolved.baseDir);
  const realTarget = fs.realpathSync(resolved.candidate);
  if (!normPath(realTarget).startsWith(normPath(realBase) + path.sep)) {
    sendJson(res, 403, { ok: false, error: 'Pfad ausserhalb des Asset-Ordners' });
    return;
  }
  fs.unlinkSync(realTarget);
  sendJson(res, 200, { ok: true, deleted: body.src, scope: resolved.scope });
}

async function handleAssetPromote(req, res) {
  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, err && err.statusCode ? err.statusCode : 400, { ok: false, error: err.message });
    return;
  }
  const resolved = resolveManagedAssetPath(body && body.src);
  if (!resolved || !fs.existsSync(resolved.candidate)) {
    sendJson(res, 404, { ok: false, error: 'Quell-Asset nicht gefunden' });
    return;
  }
  const targetScope = body && body.targetScope
    ? (body.targetScope === 'shared' ? 'shared' : 'deck')
    : (resolved.scope === 'deck' ? 'shared' : 'deck');
  const ext = path.extname(resolved.candidate).toLowerCase();
  const mime = MIME[ext] || 'application/octet-stream';
  const buf = fs.readFileSync(resolved.candidate);
  const newSrc = saveAssetBufferToDeck(path.basename(resolved.candidate), mime, buf, targetScope);
  if (!newSrc) {
    sendJson(res, 400, { ok: false, error: 'Asset konnte nicht kopiert werden' });
    return;
  }
  sendJson(res, 200, {
    ok: true,
    src: newSrc,
    scope: targetScope,
    kind: MEDIA_VIDEO_EXTS.has(ext) ? 'video' : 'image',
    bytes: buf.length
  });
}

function handleAssetUploadRaw(req, res, urlObj) {
  const MAX_RAW_BYTES = 100 * 1024 * 1024;
  const origName = String(urlObj.searchParams.get('filename') || 'media.mp4').trim();
  const scope = urlObj.searchParams.get('scope') === 'shared' ? 'shared' : 'deck';
  const ext = path.extname(origName).toLowerCase();
  const isImg = MEDIA_IMAGE_EXTS.has(ext);
  const isVid = MEDIA_VIDEO_EXTS.has(ext);
  if (!isImg && !isVid) {
    sendJson(res, 400, { ok: false, error: 'Dateityp nicht erlaubt (Bilder: PNG/JPG/WebP/SVG/GIF, Videos: MP4/WebM/MOV)' });
    return;
  }
  const chunks = [];
  let total = 0;
  let tooBig = false;
  req.on('error', () => {
    if (!res.headersSent) sendJson(res, 400, { ok: false, error: 'Request-Fehler' });
  });
  req.on('data', (c) => {
    if (tooBig) return;
    total += Buffer.byteLength(c);
    if (total > MAX_RAW_BYTES) {
      tooBig = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Connection': 'close' });
      res.end(JSON.stringify({ ok: false, error: 'Datei zu gross (max. 100 MB)' }), () => req.destroy());
      return;
    }
    chunks.push(c);
  });
  req.on('end', () => {
    if (tooBig) return;
    const buf = Buffer.concat(chunks);
    if (!buf.length) {
      sendJson(res, 400, { ok: false, error: 'Leere Datei' });
      return;
    }
    const mime = MIME[ext] || (isVid ? 'video/mp4' : 'image/png');
    const savedSrc = saveAssetBufferToDeck(origName, mime, buf, scope);
    if (!savedSrc) {
      sendJson(res, 400, { ok: false, error: 'Asset konnte nicht gespeichert werden' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      src: savedSrc,
      name: path.basename(savedSrc),
      kind: isVid ? 'video' : 'image',
      scope,
      bytes: buf.length,
      mime
    });
  });
}

function handleOoxmlImport(req, res) {
  let raw = '';
  let bytes = 0;
  let tooBig = false;
  req.on('error', () => {
    if (!res.headersSent) sendJson(res, 400, { ok: false, error: 'Request-Fehler' });
  });
  req.on('data', (c) => {
    if (tooBig) return;
    bytes += Buffer.byteLength(c);
    if (bytes > 22 * 1024 * 1024) {
      tooBig = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Connection': 'close' });
      res.end(JSON.stringify({ ok: false, error: 'Datei zu gross (max. 15 MB)' }), () => req.destroy());
      return;
    }
    raw += c;
  });
  req.on('end', () => {
    if (tooBig) return;
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch (_) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiges JSON' });
      return;
    }
    const filename = typeof body.filename === 'string' ? body.filename.trim() : '';
    const ext = path.extname(filename).toLowerCase();
    const rawB64 = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';
    const cleanedB64 = rawB64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
    if (!cleanedB64) {
      sendJson(res, 400, { ok: false, error: 'Base64-Daten (dataBase64) fehlen' });
      return;
    }
    const buf = Buffer.from(cleanedB64, 'base64');
    if (!buf.length || buf.length > 15 * 1024 * 1024) {
      sendJson(res, 413, { ok: false, error: 'Datei leer oder groesser als 15 MB' });
      return;
    }
    try {
      if (ext === '.xlsx' || body.format === 'xlsx') {
        const result = parseXlsxBuffer(buf, { filename, title: body.title });
        sendJson(res, 200, result);
        return;
      }
      if (ext === '.pptx' || body.format === 'pptx') {
        const result = parsePptxBuffer(buf, {
          filename,
          title: body.title,
          onAsset: ({ filename: assetName, mime, buffer }) => {
            if (body.saveAssets === false) return null;
            return saveAssetBufferToDeck(assetName, mime, buffer);
          }
        });
        sendJson(res, 200, result);
        return;
      }
      sendJson(res, 400, { ok: false, error: 'Unterstuetzt werden nur .xlsx und .pptx Dateien' });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err && err.message ? err.message : String(err) });
    }
  });
}

function handleAssetUpload(req, res) {
  let raw = '';
  let bytes = 0;
  let tooBig = false;
  req.on('error', () => {
    if (!res.headersSent) sendJson(res, 400, { ok: false, error: 'Request-Fehler' });
  });
  req.on('data', (c) => {
    if (tooBig) return;
    bytes += Buffer.byteLength(c);
    if (bytes > 26 * 1024 * 1024) {
      tooBig = true;
      res.writeHead(413, { 'Content-Type': 'application/json; charset=utf-8', 'Connection': 'close' });
      res.end(JSON.stringify({ ok: false, error: 'Datei zu gross (fuer Videos > 18 MB bitte Binaer-Upload nutzen)' }), () => req.destroy());
      return;
    }
    raw += c;
  });
  req.on('end', () => {
    if (tooBig) return;
    let body;
    try {
      body = JSON.parse(raw || '{}');
    } catch (e) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiges JSON' });
      return;
    }
    const scope = body.scope === 'shared' ? 'shared' : 'deck';
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl.trim() : '';
    const m = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|svg\+xml|gif)|video\/(?:mp4|webm|quicktime));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!m) {
      sendJson(res, 400, { ok: false, error: 'Erlaubt sind Base64-Bilder (PNG, JPG, WebP, SVG, GIF) oder Videos (MP4, WebM, MOV)' });
      return;
    }
    const mimeFull = m[1].toLowerCase();
    const isVideo = mimeFull.startsWith('video/');
    const buf = Buffer.from(m[2].replace(/\s+/g, ''), 'base64');
    const maxBytes = isVideo ? 18 * 1024 * 1024 : 10 * 1024 * 1024;
    if (!buf.length || buf.length > maxBytes) {
      sendJson(res, 413, { ok: false, error: 'Datei leer oder groesser als erlaubt' });
      return;
    }
    const origName = typeof body.filename === 'string' ? body.filename : (isVideo ? 'video' : 'image');
    const savedSrc = saveAssetBufferToDeck(origName, mimeFull, buf, scope);
    if (!savedSrc) {
      sendJson(res, 400, { ok: false, error: 'Asset konnte nicht gespeichert werden' });
      return;
    }

    let posterSrc = null;
    if (typeof body.posterDataUrl === 'string' && body.posterDataUrl.trim()) {
      const pm = body.posterDataUrl.trim().match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
      if (pm) {
        const pBuf = Buffer.from(pm[2].replace(/\s+/g, ''), 'base64');
        const posterName = path.basename(savedSrc, path.extname(savedSrc)) + '-poster.jpg';
        posterSrc = saveAssetBufferToDeck(posterName, pm[1].toLowerCase(), pBuf, scope);
      }
    }

    sendJson(res, 200, {
      ok: true,
      src: savedSrc,
      name: path.basename(savedSrc),
      kind: isVideo ? 'video' : 'image',
      scope,
      bytes: buf.length,
      mime: mimeFull,
      ...(posterSrc ? { poster: posterSrc } : {})
    });
  });
}

function handleAssetGet(req, res, urlPath, scope = 'deck') {
  const prefix = scope === 'shared' ? '/shared-assets/' : '/assets/';
  const rel = urlPath.slice(prefix.length).replace(/^\/+/, '');
  if (!rel || rel.includes('..') || rel.includes('\\')) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }
  const assetsDir = getAssetsTargetDir(scope);
  const candidate = path.resolve(assetsDir, rel);
  if (!isInsideDir(candidate, assetsDir) || !fs.existsSync(candidate)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Asset nicht gefunden');
    return;
  }
  let st;
  try {
    st = fs.statSync(candidate);
  } catch (_) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Asset nicht gefunden');
    return;
  }
  if (!st.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not a file');
    return;
  }
  const ext = path.extname(candidate).toLowerCase();
  const contentType = MIME[ext] || 'application/octet-stream';
  const totalSize = st.size;
  const rangeHeader = req && req.headers ? req.headers.range : null;

  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=') && totalSize > 0) {
    const parts = rangeHeader.replace(/^bytes=/, '').split(',')[0].trim().split('-');
    let start = parts[0] ? parseInt(parts[0], 10) : 0;
    let end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;
    if (!Number.isFinite(start) || start < 0) start = 0;
    if (!Number.isFinite(end) || end >= totalSize) end = totalSize - 1;
    if (start > end || start >= totalSize) {
      res.writeHead(416, {
        'Content-Range': 'bytes */' + totalSize,
        'Accept-Ranges': 'bytes'
      });
      res.end();
      return;
    }
    const chunkSize = (end - start) + 1;
    res.writeHead(206, {
      'Content-Type': contentType,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + totalSize,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunkSize),
      'Cache-Control': 'public, max-age=3600'
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(candidate, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': String(totalSize),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600'
  });
  if (req && req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(candidate).pipe(res);
}

const MAX_PORT_ATTEMPTS = 15;
const listenHost = remoteSession ? '0.0.0.0' : '127.0.0.1';
let currentPort = port;
let listenAttempts = 0;
let isListening = false;

server.on('error', (err) => {
  if (!isListening && err && err.code === 'EADDRINUSE' && listenAttempts < MAX_PORT_ATTEMPTS && currentPort < 65535) {
    const occupied = currentPort;
    currentPort += 1;
    listenAttempts += 1;
    console.log('showkit dev: Port ' + occupied + ' belegt, weiche aus auf Port ' + currentPort);
    server.listen(currentPort, listenHost);

function gracefulShutdown() {
  for (const set of [sseClients, audienceClients, remoteDeckClients, remotePhoneClients]) {
    for (const c of set) {
      try { c.end(); } catch (_) {}
    }
    set.clear();
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
    return;
  }
  die('Serverfehler: ' + (err && err.message ? err.message : String(err)));
});

server.once('listening', () => {
  isListening = true;
  const addr = server.address();
  const boundPort = (addr && typeof addr === 'object' && addr.port) ? addr.port : currentPort;
  const url = 'http://127.0.0.1:' + boundPort;
  const startUrl = defaultHomeMode ? url + '/?home=1' : url;
  console.log('showkit dev: ' + url);
  console.log('showkit dev: Startbildschirm: ' + url + '/?home=1 | Editor: ' + url + '/?edit');
  console.log('showkit dev: Deck ' + (hasSpec ? 'deck-spec.json (' + deckDir + ')' : relDeck + ' (Repo-Root: ' + ROOT + ')'));
  if (remoteSession) {
    remoteSession.port = boundPort;
    const remoteInfo = remoteSession.getInfo(boundPort, remotePhoneClients.size);
    console.log('showkit remote: Smartphone-Fernbedienung aktiv (' + listenHost + ':' + boundPort + ')');
    console.log('showkit remote: LAN-URL: ' + remoteInfo.url);
    console.log('showkit remote: Session-PIN: ' + remoteInfo.pin);
    console.log(renderQrTerminal(remoteInfo.url));
  }
  if (listenAttempts > 0) {
    console.log('showkit dev: Hinweis: Port ' + port + ' war bereits belegt. Neue URL im Browser oeffnen: ' + startUrl + ' (alte Server ggf. mit "pkill -f showkit-dev.js" beenden).');
  }
  console.log('showkit dev: Strg+C beendet');

  if (flags.has('open')) {
    const cmd = process.platform === 'darwin' ? 'open'
      : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const openArgs = process.platform === 'win32' ? ['/c', 'start', '', startUrl] : [startUrl];
    try {
      const proc = spawn(cmd, openArgs, { stdio: 'ignore', detached: true });
      // PFLICHT-Guard: ohne Opener crasht der Server sonst asynchron (ENOENT)
      proc.on('error', () => {});
      proc.unref();
    } catch (_) { /* kein Opener: Server laeuft weiter */ }
  }

  startWatch();
});

server.listen(currentPort, listenHost);

function gracefulShutdown() {
  for (const set of [sseClients, audienceClients, remoteDeckClients, remotePhoneClients]) {
    for (const c of set) {
      try { c.end(); } catch (_) {}
    }
    set.clear();
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
