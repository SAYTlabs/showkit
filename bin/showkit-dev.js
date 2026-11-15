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
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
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
    console.log('       Studio-Editor: http://127.0.0.1:<port>/?edit (auch ?edit=1, ?edit=2)');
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

/** Start-HTML.
 * isEdit: false (Praesentation), true (Unified Studio Editor via /src/editor-wysiwyg.js)
 */
function indexHtml(isEdit) {
  const title = path.basename(deckDir) + ' (showkit)';
  let boot;
  if (hasSpec) {
    // Spec-Deck: Spec inline, Erboot ohne Module-Loader-Abhaengigkeit vom Ordner
    const specJson = fs.readFileSync(specFile, 'utf8').replace(/<\//g, '<\\/');
    boot = '<script>window.SHOWKIT_SPEC = ' + specJson + ';</script>\n' +
      (isEdit
        ? '<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
        : '<script type="module">import { bootSpec } from \'/src/spec-deck.js\'; bootSpec();</script>\n');
  } else {
    boot = isEdit
      ? '<script>window.SHOWKIT_SPEC = null;</script>\n<script type="module" src="/src/editor-wysiwyg.js"></script>\n'
      : '<script type="module" src="' + deckUrl + '"></script>\n';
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

function runGit(cwd, gitArgs) {
  return execFileSync('git', gitArgs, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

function resolveGitContext() {
  const specExists = fs.existsSync(specFile);
  const fallbackRel = specExists
    ? path.relative(ROOT, specFile).split(path.sep).join('/')
    : '';
  const safeFallbackRel = fallbackRel && !fallbackRel.startsWith('..') && !path.isAbsolute(fallbackRel)
    ? fallbackRel
    : (specExists ? path.basename(specFile) : '');

  let realDeckDir;
  try {
    realDeckDir = fs.realpathSync(deckDir);
  } catch (_) {
    return { isRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }

  let gitRoot;
  try {
    gitRoot = runGit(realDeckDir, ['rev-parse', '--show-toplevel']).trim();
  } catch (_) {
    return { isRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }
  if (!gitRoot) {
    return { isRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
  }

  let specRelPath = '';
  if (specExists) {
    try {
      const realSpec = fs.realpathSync(specFile);
      specRelPath = path.relative(gitRoot, realSpec).split(path.sep).join('/');
    } catch (_) {
      specRelPath = safeFallbackRel;
    }
    if (!specRelPath || specRelPath.startsWith('..') || path.isAbsolute(specRelPath)) {
      return { isRepo: false, gitRoot: null, specExists, specRelPath: safeFallbackRel };
    }
  }

  return { isRepo: true, gitRoot, specExists, specRelPath };
}

function getGitStatusAndLog(ctx = resolveGitContext()) {
  if (!ctx.isRepo) {
    return {
      ok: true,
      isRepo: false,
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

  return {
    ok: true,
    isRepo: true,
    branch,
    branches,
    dirty,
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

  const ctx = resolveGitContext();
  if (!ctx.specExists) {
    sendJson(res, 400, { ok: false, error: 'Keine deck-spec.json im Deck-Ordner vorhanden' });
    return;
  }
  if (!ctx.isRepo) {
    sendJson(res, 400, { ok: false, error: 'Kein Git-Repository erkannt' });
    return;
  }

  const action = body.action;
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
      runGit(ctx.gitRoot, ['add', '--', ctx.specRelPath]);
      const statusOut = runGit(ctx.gitRoot, ['status', '--porcelain', '--', ctx.specRelPath]).trim();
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
      try {
        runGit(ctx.gitRoot, ['checkout', name]);
      } catch (_) {
        // Falls deck-spec.json lokale Auto-Save-Änderungen hat, beim Branch-Wechsel sauber auf Zielbranch wechseln
        if (ctx.specRelPath) {
          try {
            runGit(ctx.gitRoot, ['checkout', '--', ctx.specRelPath]);
          } catch (_2) {}
        }
        runGit(ctx.gitRoot, ['checkout', name]);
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

  if (action === 'branch-merge') {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!isValidBranchName(name)) {
      sendJson(res, 400, { ok: false, error: 'Ungueltiger Branch-Name zum Mergen' });
      return;
    }

    try {
      runGit(ctx.gitRoot, ['merge', '--no-edit', '-X', 'theirs', name]);
      let spec = null;
      try {
        spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
      } catch (_) {
        spec = null;
      }

      sendJson(res, 200, {
        ok: true,
        mergedBranch: name,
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

  sendJson(res, 400, { ok: false, error: 'Unbekannte Git-Aktion (erlaubt: commit, restore, branch-create, branch-switch, branch-merge)' });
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
    // Einheitlicher Studio-Editor fuer ?edit, ?edit=1 und ?edit=2
    const isEdit = u.searchParams.has('edit');
    res.end(indexHtml(isEdit));
    return;
  }

  serveStatic(req, res, p);
});

const MAX_PORT_ATTEMPTS = 15;
let currentPort = port;
let listenAttempts = 0;
let isListening = false;

server.on('error', (err) => {
  if (!isListening && err && err.code === 'EADDRINUSE' && listenAttempts < MAX_PORT_ATTEMPTS && currentPort < 65535) {
    const occupied = currentPort;
    currentPort += 1;
    listenAttempts += 1;
    console.log('showkit dev: Port ' + occupied + ' belegt, weiche aus auf Port ' + currentPort);
    server.listen(currentPort, '127.0.0.1');
    return;
  }
  die('Serverfehler: ' + (err && err.message ? err.message : String(err)));
});

server.once('listening', () => {
  isListening = true;
  const addr = server.address();
  const boundPort = (addr && typeof addr === 'object' && addr.port) ? addr.port : currentPort;
  const url = 'http://127.0.0.1:' + boundPort;
  console.log('showkit dev: ' + url);
  console.log('showkit dev: Deck ' + (hasSpec ? 'deck-spec.json (Editor: ' + url + '/?edit)' : relDeck + ' (Repo-Root: ' + ROOT + ')'));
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

server.listen(currentPort, '127.0.0.1');
