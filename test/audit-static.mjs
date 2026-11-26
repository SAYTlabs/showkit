/**
 * @file test/audit-static.mjs: Zero-dependency static audit gate for ShowKit.
 * Verifies invariants across package.json, src/, bin/, and repo files.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0;
let fail = 0;
function A(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log('PASS ', name);
  } else {
    fail++;
    console.error('FAIL ', name, detail ? '-> ' + detail : '');
  }
}

function walkFiles(dir, extFilter = null) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, extFilter));
    else if (!extFilter || extFilter.some((ext) => entry.name.endsWith(ext))) out.push(full);
  }
  return out;
}

// 1. Zero runtime dependencies in package.json & package-lock.json
{
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const pkgDeps = Object.keys(pkg.dependencies || {});
  let lockDeps = [];
  const lockPath = path.join(ROOT, 'package-lock.json');
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    lockDeps = Object.keys(lock.packages?.['']?.dependencies || lock.dependencies || {});
  }
  A('Zero runtime dependencies in package.json & package-lock.json',
    pkgDeps.length === 0 && lockDeps.length === 0,
    `pkg=${pkgDeps.join(',')} lock=${lockDeps.join(',')}`);
}

// 2. Zero undefined var(--...) without fallback across src/
{
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.js', '.css']);
  const definedVars = new Set();
  for (const f of srcFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    for (const m of txt.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) definedVars.add(m[1]);
    for (const m of txt.matchAll(/setProperty\(\s*['"](--[a-zA-Z0-9_-]+)['"]/g)) definedVars.add(m[1]);
  }
  const whitelist = [/^--len$/, /^--mod-/, /^--w$/, /^--off$/, /^--c$/];
  const undefinedVars = [];
  for (const f of srcFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    for (const m of txt.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)\s*\)/g)) {
      const v = m[1];
      if (!definedVars.has(v) && !whitelist.some((re) => re.test(v))) {
        undefinedVars.push(`${path.relative(ROOT, f)}: ${v}`);
      }
    }
  }
  A('Zero undefined var(--...) without fallback across src/',
    undefinedVars.length === 0,
    undefinedVars.slice(0, 5).join('; '));
}

// 3. Zero dead callbacks.xxx() calls between src/wysiwyg/*.js and src/editor-wysiwyg.js
{
  const wysiwygFiles = walkFiles(path.join(ROOT, 'src/wysiwyg'), ['.js']);
  const editorTxt = fs.readFileSync(path.join(ROOT, 'src/editor-wysiwyg.js'), 'utf8');
  const allowedOptional = new Set(['onCancel']);
  const deadCallbacks = [];
  for (const f of wysiwygFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    for (const m of txt.matchAll(/\bcallbacks\.([a-zA-Z0-9_]+)\s*\(/g)) {
      const cb = m[1];
      if (allowedOptional.has(cb)) continue;
      if (!new RegExp(`\\b${cb}\\b`).test(editorTxt)) {
        deadCallbacks.push(`${path.relative(ROOT, f)}: callbacks.${cb}()`);
      }
    }
  }
  A('Zero dead callbacks.xxx() calls between src/wysiwyg/*.js and src/editor-wysiwyg.js',
    deadCallbacks.length === 0,
    deadCallbacks.join('; '));
}

// 4. Zero U+2014 em-dashes in src/editor-wysiwyg.js & src/wysiwyg/*.js
{
  const files = [
    path.join(ROOT, 'src/editor-wysiwyg.js'),
    ...walkFiles(path.join(ROOT, 'src/wysiwyg'), ['.js'])
  ];
  const hits = [];
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    if (txt.includes('\u2014')) hits.push(path.relative(ROOT, f));
  }
  A('Zero U+2014 em-dashes in src/editor-wysiwyg.js & src/wysiwyg/*.js',
    hits.length === 0,
    hits.join(', '));
}

// 5. Zero bundler syntax violations in bundled src/*.js (single-line named imports, export const/function only)
{
  const bundledFiles = [
    'engine.js', 'charts.js', 'modules.js', 'dom.js', 'icons.js', 'spec.js',
    'spec-deck.js', 'style.js', 'components.js', 'chart-data.js', 'math-expr.js', 'qr.js'
  ]
    .map((n) => path.join(ROOT, 'src', n))
    .filter((f) => fs.existsSync(f));
  const violations = [];
  for (const f of bundledFiles) {
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const t = line.trim();
      if (/^import\s+/.test(t) && !/^import\s+\{[^}]+\}\s+from\s+['"][^'"]+['"];?$/.test(t)) {
        violations.push(`${path.relative(ROOT, f)}:${idx + 1} invalid import: ${t}`);
      }
      if (/^export\s+/.test(t) && !/^export\s+(const|function|\{)\b/.test(t)) {
        violations.push(`${path.relative(ROOT, f)}:${idx + 1} invalid export: ${t}`);
      }
    });
  }
  A('Zero bundler syntax violations in bundled src/*.js',
    violations.length === 0,
    violations.slice(0, 5).join('; '));
}

// 6. Exact 35-module parity across src/modules.js, src/wysiwyg/defaults.js, src/sdk/catalog.js, src/sdk/showkit.schema.json, src/sdk/index.d.ts
{
  const { moduleKinds } = await import('../src/modules.js');
  const { MODULE_KINDS } = await import('../src/wysiwyg/defaults.js');
  const { getCatalog } = await import('../src/sdk/catalog.js');
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/sdk/showkit.schema.json'), 'utf8'));
  const dts = fs.readFileSync(path.join(ROOT, 'src/sdk/index.d.ts'), 'utf8');

  const mKinds = moduleKinds();
  const catKinds = getCatalog().modules.map((m) => m.type || m.kind);
  const schemaKinds = schema.$defs?.module?.properties?.type?.enum
    || schema.definitions?.module?.properties?.type?.enum
    || (schema.$defs?.module?.oneOf || schema.definitions?.module?.oneOf || []).map((x) => x?.properties?.type?.const).filter(Boolean);

  const all35 = mKinds.length === 35
    && MODULE_KINDS.length === 35
    && catKinds.length === 35
    && schemaKinds.length === 35
    && mKinds.every((k) => MODULE_KINDS.includes(k) && catKinds.includes(k) && schemaKinds.includes(k) && dts.includes(`'${k}'`));

  A('Exact 35-module parity across modules.js, defaults.js, catalog.js, showkit.schema.json, index.d.ts',
    all35,
    `modules=${mKinds.length} defaults=${MODULE_KINDS.length} catalog=${catKinds.length} schema=${schemaKinds.length}`);
}

// 7. Zero .DS_Store files in repo & clean ESM parse across src/ and bin/
{
  const dsStores = walkFiles(ROOT).filter((f) => path.basename(f) === '.DS_Store');
  const esmFiles = [
    ...walkFiles(path.join(ROOT, 'src'), ['.js', '.mjs']),
    ...walkFiles(path.join(ROOT, 'bin'), ['.js', '.mjs'])
  ];
  const parseErrors = [];
  for (const f of esmFiles) {
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (e) {
      parseErrors.push(`${path.relative(ROOT, f)}: ${e.stderr?.toString('utf8').split('\n')[0] || e.message}`);
    }
  }
  A('Zero .DS_Store files in repo & clean ESM parse across src/ and bin/',
    dsStores.length === 0 && parseErrors.length === 0,
    [...dsStores.map((f) => path.relative(ROOT, f)), ...parseErrors].slice(0, 5).join('; '));
}

console.log(`\n=== Audit Summary: ${pass} PASS, ${fail} FAIL ===`);
if (fail > 0) process.exit(1);
