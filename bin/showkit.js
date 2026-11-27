#!/usr/bin/env node
/**
 * @file showkit.js: Einheitliche Haupt-CLI fuer ShowKit
 * (showkit studio | dev | export | sdk | mcp).
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const [, , subcmdRaw, ...rest] = process.argv;
const subcmd = String(subcmdRaw || '').trim();

const HELP = `ShowKit CLI

Befehle:
  showkit studio [ordner]   Studio-Editor + Startscreen im Browser oeffnen
  showkit dev [ordner]      Deck-Server direkt fuer einen Ordner starten
  showkit export ...        Offline-HTML, PDF oder PPTX exportieren
  showkit sdk ...           Agent-/Automation-CLI (catalog, validate, repair, export)
  showkit mcp               MCP-Server ueber STDIO starten

Beispiele:
  showkit studio
  showkit dev ./mein-deck --open
  showkit export ./mein-deck --out dist/deck.html
`;

if (subcmd === '--help' || subcmd === '-h' || subcmd === 'help') {
  console.log(HELP);
  process.exit(0);
}

let targetScript = 'showkit-dev.js';
let args = [];

if (!subcmd || subcmd === 'studio') {
  targetScript = 'showkit-dev.js';
  const hasHome = rest.includes('--home') || rest.some((a) => !a.startsWith('-'));
  args = [...(hasHome ? [] : ['--home']), ...(rest.includes('--open') ? [] : ['--open']), ...rest];
} else if (subcmd === 'dev') {
  targetScript = 'showkit-dev.js';
  args = rest;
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
  // Direkt ein Deck-Pfad oder Flag an showkit-dev.js weiterreichen
  targetScript = 'showkit-dev.js';
  args = [subcmd, ...rest];
}

const child = spawn(process.execPath, [path.join(HERE, targetScript), ...args], {
  stdio: 'inherit'
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
