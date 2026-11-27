#!/usr/bin/env node
/**
 * @file showkit.js: Einheitliche Haupt-CLI fuer ShowKit
 * (showkit studio | dev | sync | export | sdk | mcp | update | --version).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFile, execFileSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REPO_URL = 'https://github.com/SAYTlabs/showkit.git';
const DATA_REPO_URL = process.env.SHOWKIT_DATA_REPO || 'https://github.com/SAYTlabs/showkit-data.git';
const DEFAULT_DATA_DIR = path.join(os.homedir(), '.showkit-data');
const [, , subcmdRaw, ...rest] = process.argv;
const subcmd = String(subcmdRaw || '').trim();

const HELP = `ShowKit CLI

Befehle:
  showkit studio [ordner]   Studio-Editor + Team-Decks (~/.showkit-data) oeffnen
  showkit sync              Team-Decks (~/.showkit-data) mit Git pullen & pushen
  showkit dev [ordner]      Deck-Server direkt fuer einen Ordner starten
  showkit export ...        Offline-HTML, PDF oder PPTX exportieren
  showkit sdk ...           Agent-/Automation-CLI (catalog, validate, repair, export)
  showkit mcp               MCP-Server ueber STDIO starten
  showkit update            ShowKit auf neuesten main-Stand aktualisieren
  showkit --version         Installierte Version & Commit anzeigen

Beispiele:
  showkit studio
  showkit sync
  showkit update
`;

function getLocalVersionInfo() {
  let version = '3.0.0';
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    if (pkg && pkg.version) version = pkg.version;
  } catch (_) {}
  let commit = '';
  try {
    if (fs.existsSync(path.join(ROOT, '.git'))) {
      commit = execFileSync('git', ['-C', ROOT, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    }
  } catch (_) {}
  return { version, commit };
}

function checkForUpdatesNonBlocking() {
  try {
    if (!fs.existsSync(path.join(ROOT, '.git'))) return;
    const localFull = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (!localFull) return;
    execFile('git', ['ls-remote', REPO_URL, 'refs/heads/main'], { timeout: 2200 }, (err, stdout) => {
      if (err || !stdout) return;
      const remoteHash = String(stdout).trim().split(/\s+/)[0] || '';
      if (remoteHash && remoteHash !== localFull) {
        console.log('\n🔔 Neue ShowKit-Version auf main verfuegbar – fuehre "showkit update" aus.\n');
      }
    });
  } catch (_) {}
}

function ensureTeamDataRepo({ pull = true } = {}) {
  if (process.env.SHOWKIT_DECKS_DIR) return path.resolve(process.env.SHOWKIT_DECKS_DIR);
  const dirExists = fs.existsSync(DEFAULT_DATA_DIR);
  const hasGit = dirExists && fs.existsSync(path.join(DEFAULT_DATA_DIR, '.git'));
  const isEmptyDir = dirExists && !hasGit && fs.readdirSync(DEFAULT_DATA_DIR).filter((n) => n !== '.DS_Store').length === 0;

  if (!dirExists || isEmptyDir) {
    if (isEmptyDir) {
      try { fs.rmSync(DEFAULT_DATA_DIR, { recursive: true, force: true }); } catch (_) {}
    }
    try {
      console.log(`Klone Team-Decks nach ${DEFAULT_DATA_DIR}...`);
      execFileSync('git', ['clone', DATA_REPO_URL, DEFAULT_DATA_DIR], { stdio: 'inherit', timeout: 60000 });
    } catch (err) {
      console.warn(`⚠️  Team-Decks konnten nicht geklont werden (${DATA_REPO_URL}): ${err?.message || err}`);
      fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    }
  } else if (pull && hasGit) {
    try {
      execFileSync('git', ['-C', DEFAULT_DATA_DIR, 'fetch', '--all', '--prune'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 15000
      });
      const curBr = execFileSync('git', ['-C', DEFAULT_DATA_DIR, 'rev-parse', '--abbrev-ref', 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore']
      }).trim();
      if (curBr === 'main') {
        try {
          execFileSync('git', ['-C', DEFAULT_DATA_DIR, 'pull', '--ff-only', 'origin', 'main'], {
            stdio: ['ignore', 'pipe', 'pipe'],
            timeout: 15000
          });
        } catch (_) {}
      }
      console.log(`✓ Team-Decks synchronisiert (${DEFAULT_DATA_DIR}, Branch: ${curBr || 'main'})`);
    } catch (err) {
      console.warn(`⚠️  Team-Decks Sync fehlgeschlagen: ${err?.stderr?.toString?.().trim() || err?.message || err}`);
    }
  }
  return DEFAULT_DATA_DIR;
}

if (subcmd === '--help' || subcmd === '-h' || subcmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

if (subcmd === '--version' || subcmd === '-v' || subcmd === 'version') {
  const info = getLocalVersionInfo();
  console.log(`showkit v${info.version}${info.commit ? ` (${info.commit})` : ''}`);
  process.exit(0);
}

if (subcmd === 'sync') {
  const dir = ensureTeamDataRepo({ pull: false });
  if (!fs.existsSync(path.join(dir, '.git'))) {
    console.error(`Kein Git-Repo in ${dir}.`);
    process.exit(1);
  }
  try {
    const st = execFileSync('git', ['-C', dir, 'status', '--porcelain'], { encoding: 'utf8' }).trim();
    if (st) {
      execFileSync('git', ['-C', dir, 'add', '-A'], { stdio: 'inherit' });
      execFileSync('git', ['-C', dir, 'commit', '-m', 'chore: sync decks'], { stdio: 'inherit' });
    }
    try {
      execFileSync('git', ['-C', dir, 'pull', '--rebase', '--autostash'], { stdio: 'inherit' });
    } catch (_) {}
    execFileSync('git', ['-C', dir, 'push', '-u', 'origin', 'main'], { stdio: 'inherit' });
    console.log('✓ Team-Decks erfolgreich synchronisiert.');
  } catch (err) {
    console.error('Sync fehlgeschlagen:', err.message || err);
    process.exit(1);
  }
} else if (subcmd === 'update') {
  const hasGit = fs.existsSync(path.join(ROOT, '.git'));
  if (hasGit) {
    console.log('Aktualisiere ShowKit per git pull...');
    const child = spawn('git', ['-C', ROOT, 'pull', '--ff-only', 'origin', 'main'], { stdio: 'inherit' });
    child.on('exit', (code) => {
      if (code === 0) {
        const info = getLocalVersionInfo();
        console.log(`✓ ShowKit ist aktuell: v${info.version}${info.commit ? ` (${info.commit})` : ''}`);
      }
      process.exit(code ?? 0);
    });
  } else {
    const appDir = path.join(os.homedir(), '.showkit-app');
    try {
      if (fs.existsSync(path.join(appDir, '.git'))) {
        console.log(`Aktualisiere ${appDir}...`);
        execFileSync('git', ['-C', appDir, 'pull', '--ff-only', 'origin', 'main'], { stdio: 'inherit' });
      } else {
        if (fs.existsSync(appDir)) fs.rmSync(appDir, { recursive: true, force: true });
        console.log(`Klone ShowKit nach ${appDir}...`);
        execFileSync('git', ['clone', REPO_URL, appDir], { stdio: 'inherit' });
      }
      const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const child = spawn(npmCmd, ['install', '-g', appDir], { stdio: 'inherit' });
      child.on('exit', (code) => {
        if (code === 0) console.log('✓ ShowKit global aktualisiert.');
        process.exit(code ?? 0);
      });
    } catch (err) {
      console.error('Update fehlgeschlagen:', err?.message || err);
      process.exit(1);
    }
  }
} else {
  let targetScript = 'showkit-dev.js';
  let args = [];
  const childEnv = { ...process.env };

  if (!subcmd || subcmd === 'studio') {
    targetScript = 'showkit-dev.js';
    const hasHome = rest.includes('--home') || rest.some((a) => !a.startsWith('-'));
    args = [...(hasHome ? [] : ['--home']), ...(rest.includes('--open') ? [] : ['--open']), ...rest];
    if (!process.env.SHOWKIT_DECKS_DIR) {
      childEnv.SHOWKIT_DECKS_DIR = ensureTeamDataRepo({ pull: true });
    }
    checkForUpdatesNonBlocking();
  } else if (subcmd === 'dev') {
    targetScript = 'showkit-dev.js';
    args = rest;
    checkForUpdatesNonBlocking();
  } else if (subcmd === 'export') {
    targetScript = 'showkit-export.js';
    args = rest;
  } else if (subcmd === 'sdk') {
    targetScript = 'showkit-sdk.js';
    args = rest;
  } else if (subcmd === 'mcp') {
    targetScript = 'showkit-mcp.js';
    args = rest;
  } else {
    targetScript = 'showkit-dev.js';
    args = [subcmd, ...rest];
    checkForUpdatesNonBlocking();
  }

  const child = spawn(process.execPath, [path.join(HERE, targetScript), ...args], {
    stdio: 'inherit',
    env: childEnv
  });
  child.on('exit', (code, signal) => {
    if (signal) process.kill(process.pid, signal);
    process.exit(code ?? 0);
  });
}
