#!/usr/bin/env node
/**
 * @file bin/showkit-sdk.js: Maschinenfreundliche Agent-CLI fuer das ShowKit LLM-SDK.
 *
 * Usage:
 *   showkit-sdk validate <file|-> [--strict]
 *   showkit-sdk repair <file|-> [--write] [--out <file>]
 *   showkit-sdk lint <file|-> [--fix] [--write]
 *   showkit-sdk preview <file> [--out-dir <dir>] [--slides 0,1] [--width 1280] [--height 720] [--base64]
 *   showkit-sdk export <file> --out <out.html|out.pdf> [--handout notes|grid4] [--title "Text"]
 *   showkit-sdk catalog
 *   showkit-sdk schema [--strict]
 *   showkit-sdk prompt [--format sdk|json] [--compact] [--lang de|en]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getCatalog,
  getJsonSchema,
  getSystemPrompt,
  normalizeSpec,
  validateAndLint,
  renderSlidePreviews,
  loadSpecFromFile
} from '../src/sdk/index.js';
import { exportSpecHtml, exportSpecPdf, exportSpecPptx, inlineSpecAssets } from '../src/export.js';

function printHelp() {
  console.log('ShowKit LLM-SDK CLI (showkit-sdk)');
  console.log('');
  console.log('Befehle:');
  console.log('  validate <file|-> [--strict]               Validiert & lintet eine Deck-Spec (JSON-Output)');
  console.log('  repair <file|-> [--write] [--out <file>]   Repariert typische LLM-Fehler & loest Layout-Presets auf');
  console.log('  lint <file|-> [--fix] [--write]            Fuehrt Pre-Flight Deck-Check aus (optional mit Auto-Fix)');
  console.log('  preview <file> [--out-dir <dir>] [--slides 0,1] [--base64]  Rendert Folien als PNG (Playwright)');
  console.log('  export <file> --out <file.html|pdf> [--handout notes|grid4] Exportiert HTML, 16:9-PDF oder Handout');
  console.log('  catalog                                    Gibt kompletten Katalog (Module, Charts, Layouts, Themes) aus');
  console.log('  schema [--strict]                          Gibt JSON Schema (Draft 2020-12) aus');
  console.log('  prompt [--format sdk|json] [--compact] [--lang de|en]       Gibt fertigen LLM-System-Prompt aus');
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function readJsonSource(fileArg) {
  if (!fileArg || fileArg === '-') {
    const raw = await readStdin();
    return { data: JSON.parse(raw), filePath: null, resolvedImports: [] };
  }
  const loaded = loadSpecFromFile(fileArg);
  return { data: loaded.spec, filePath: loaded.filePath, resolvedImports: loaded.resolvedImports };
}

function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('-') || a === '-') {
      positional.push(a);
      continue;
    }
    const eq = a.indexOf('=');
    const key = (eq !== -1 ? a.slice(0, eq) : a).replace(/^--+/, '');
    if (eq !== -1) {
      flags[key] = a.slice(eq + 1);
    } else if (['strict', 'write', 'fix', 'compact', 'base64', 'include-hidden', 'editable', 'spec', 'step-slides', 'help', 'h'].includes(key)) {
      flags[key] = true;
    } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
      flags[key] = argv[i + 1];
      i += 1;
    } else {
      flags[key] = true;
    }
  }
  return { flags, positional };
}

function writeJson(obj, compact = false) {
  process.stdout.write(JSON.stringify(obj, null, compact ? 0 : 2) + '\n');
}

export async function runSdkCli(argv) {
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    printHelp();
    return 0;
  }

  const { flags, positional } = parseFlags(argv.slice(1));
  if (flags.help || flags.h) {
    printHelp();
    return 0;
  }

  if (cmd === 'catalog') {
    writeJson(getCatalog(), Boolean(flags.compact));
    return 0;
  }

  if (cmd === 'schema') {
    writeJson(getJsonSchema({ strict: Boolean(flags.strict) }), Boolean(flags.compact));
    return 0;
  }

  if (cmd === 'prompt') {
    const prompt = getSystemPrompt({
      format: flags.format === 'json' ? 'json' : 'sdk',
      compact: Boolean(flags.compact),
      language: flags.lang === 'en' ? 'en' : 'de'
    });
    process.stdout.write(prompt + '\n');
    return 0;
  }

  if (cmd === 'validate') {
    const { data } = await readJsonSource(positional[0] || '-');
    const res = validateAndLint(data, { mode: flags.strict ? 'strict' : 'repair', applyAutoFixes: false });
    writeJson({
      ok: res.ok,
      score: res.score,
      errors: res.errors,
      warnings: res.warnings,
      infos: res.infos,
      repairs: res.repairs
    }, Boolean(flags.compact));
    return res.ok ? 0 : 1;
  }

  if (cmd === 'repair') {
    const { data, filePath } = await readJsonSource(positional[0] || '-');
    const res = normalizeSpec(data, { mode: 'repair', applyAutoFixes: true });
    let outFile = null;
    if (flags.out || (flags.write && filePath)) {
      outFile = path.resolve(flags.out || filePath);
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
    }
    writeJson({
      ok: res.ok,
      score: res.score,
      repairsCount: res.repairs.length,
      repairs: res.repairs,
      errors: res.errors,
      warnings: res.warnings,
      ...(outFile ? { outFile } : { spec: res.spec })
    }, Boolean(flags.compact));
    return res.ok ? 0 : 1;
  }

  if (cmd === 'lint') {
    const { data, filePath } = await readJsonSource(positional[0] || '-');
    const res = normalizeSpec(data, {
      mode: flags.fix ? 'repair' : 'strict',
      applyAutoFixes: Boolean(flags.fix)
    });
    let outFile = null;
    if (flags.fix && (flags.out || (flags.write && filePath))) {
      outFile = path.resolve(flags.out || filePath);
      fs.writeFileSync(outFile, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
    }
    writeJson({
      ok: res.ok,
      score: res.score,
      summary: res.lint.summary,
      issues: res.lint.issues,
      errors: res.errors,
      repairs: res.repairs,
      ...(outFile ? { outFile } : {})
    }, Boolean(flags.compact));
    return res.ok && res.lint.summary.errors === 0 ? 0 : 1;
  }

  if (cmd === 'preview') {
    const { data } = await readJsonSource(positional[0] || '-');
    const slides = typeof flags.slides === 'string'
      ? flags.slides.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n))
      : undefined;
    const outDir = flags['out-dir'] || flags.outDir || undefined;
    const res = await renderSlidePreviews(data, {
      outDir,
      slides,
      width: flags.width ? Number(flags.width) : 1280,
      height: flags.height ? Number(flags.height) : 720,
      includeBase64: Boolean(flags.base64)
    });
    writeJson(res, Boolean(flags.compact));
    return 0;
  }

  if (cmd === 'export') {
    const outTarget = flags.out || flags.o;
    if (!outTarget) {
      writeJson({ ok: false, error: 'Option --out <datei.html|datei.pdf> erforderlich' });
      return 1;
    }
    const { data, filePath } = await readJsonSource(positional[0] || '-');
    const norm = normalizeSpec(data, { mode: 'repair', applyAutoFixes: true });
    if (!norm.ok) {
      writeJson({ ok: false, errors: norm.errors, repairs: norm.repairs });
      return 1;
    }
    fs.mkdirSync(path.dirname(path.resolve(outTarget)), { recursive: true });
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-sdk-cli-exp-'));
    try {
      const tmpSpec = path.join(tmpDir, 'deck-spec.json');
      const baseDir = filePath ? path.dirname(path.resolve(filePath)) : process.cwd();
      const specToExport = inlineSpecAssets(norm.spec, baseDir);
      fs.writeFileSync(tmpSpec, JSON.stringify(specToExport, null, 2), 'utf8');
      const ext = path.extname(outTarget).toLowerCase();
      if (ext === '.pdf') {
        const pdfRes = await exportSpecPdf(tmpSpec, {
          outFile: outTarget,
          title: flags.title,
          layout: flags.handout || flags.layout || 'slides'
        });
        writeJson({
          ok: true,
          format: 'pdf',
          layout: pdfRes.layout || flags.handout || 'slides',
          pages: pdfRes.pages,
          bytes: pdfRes.bytes,
          outFile: pdfRes.outFile,
          score: norm.score,
          repairs: norm.repairs
        }, Boolean(flags.compact));
      } else if (ext === '.pptx') {
        const pptxRes = await exportSpecPptx(tmpSpec, {
          outFile: outTarget,
          title: flags.title
        });
        writeJson({
          ok: true,
          format: 'pptx',
          slides: pptxRes.slides,
          bytes: pptxRes.bytes,
          outFile: pptxRes.outFile,
          score: norm.score,
          repairs: norm.repairs
        }, Boolean(flags.compact));
      } else {
        const htmlRes = exportSpecHtml(tmpSpec, { outFile: outTarget, title: flags.title });
        writeJson({
          ok: true,
          format: 'html',
          bytes: htmlRes.bytes,
          outFile: htmlRes.outFile,
          score: norm.score,
          repairs: norm.repairs
        }, Boolean(flags.compact));
      }
      return 0;
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
    }
  }

  writeJson({ ok: false, error: `Unbekannter Befehl "${cmd}". Siehe "showkit-sdk --help".` });
  return 1;
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch (_) {
    return false;
  }
})();

if (isMain) {
  runSdkCli(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((err) => {
      process.stdout.write(JSON.stringify({ ok: false, error: err?.message || String(err) }, null, 2) + '\n');
      process.exit(1);
    });
}
