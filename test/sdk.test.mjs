/**
 * @file test/sdk.test.mjs: Umfassende Testsuite fuer das ShowKit v2.1 LLM-First SDK:
 * Katalog & Schema, 9 semantische Layouts, Smart Auto-Repair, Fluent Builder,
 * 3 Gold-Standard-Beispiele, Agent-CLI, STDIO MCP-Server & Visual-Verify (Playwright PNG).
 *
 * Aufruf: node test/sdk.test.mjs
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  createDeck,
  deck,
  LAYOUT_PRESETS,
  applySemanticLayout,
  clampBoxToStage,
  normalizeSpec,
  validateAndLint,
  suggestClosest,
  getCatalog,
  getJsonSchema,
  getSystemPrompt,
  renderSlidePreviews
} from '../src/sdk/index.js';
import { moduleKinds } from '../src/modules.js';
import { chartKinds, CHART_LINE_STYLES } from '../src/charts.js';
import { lintDeckSpec } from '../src/wysiwyg/command-tools.js';
import { buildPitchDeck } from '../examples/sdk-pitch.mjs';
import { buildReportDeck } from '../examples/sdk-report.mjs';
import { buildTechDeck } from '../examples/sdk-tech.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0;
let fail = 0;

function A(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log('PASS  ' + name);
  } else {
    fail++;
    console.log('FAIL  ' + name + (detail ? ' :: ' + detail : ''));
    process.exitCode = 1;
  }
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-sdk-test-'));

try {
  console.log('\n=== 1. Katalog, JSON-Schema & System-Prompt ===');
  {
    const cat = getCatalog();
    const schema = getJsonSchema();
    const staticSchema = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/sdk/showkit.schema.json'), 'utf8'));
    const promptDe = getSystemPrompt({ format: 'sdk', language: 'de' });
    const promptEn = getSystemPrompt({ format: 'json', language: 'en', compact: true });

    A('getCatalog() deckt live alle 35 Module, 17 Charts, 6 Linienstile, 12 Themes & 9 Layouts ab',
      cat.modules.length === moduleKinds().length && cat.modules.length >= 28
      && cat.charts.length === chartKinds().length && cat.charts.length >= 17
      && cat.lineStyles.length === CHART_LINE_STYLES.length && cat.lineStyles.length === 6
      && cat.themes.length === 12 && cat.patterns.length === 7 && cat.fontPresets.length === 6
      && Array.isArray(cat.designStyles) && cat.designStyles.length === 4
      && Array.isArray(cat.headerStyles) && cat.headerStyles.length === 6
      && cat.layouts.length === 9 && cat.slideTemplates.length >= 21);

    A('statische showkit.schema.json ist 100% synchron mit getJsonSchema()',
      JSON.stringify(staticSchema) === JSON.stringify(schema)
      && schema.$schema.includes('2020-12')
      && schema.$defs.lineStyle.enum.includes('dotted'));

    A('getSystemPrompt() liefert kompakte DE/EN Prompts inkl. Layouts & Linienstile',
      promptDe.includes('chart-left') && promptDe.includes('dotted') && promptDe.includes('createDeck')
      && promptEn.includes('chart-left') && promptEn.includes('JSON'));
  }

  console.log('\n=== 2. Semantische Layout-Engine (9 Presets, 0 Ueberlappung, 0 Ueberlauf) ===');
  {
    let allPresetsClean = true;
    const presetDetails = [];
    for (const preset of LAYOUT_PRESETS) {
      const sampleSlide = {
        title: `Test ${preset.id}`,
        modules: preset.id === 'grid-2x2'
          ? [
              { type: 'callout', variant: 'info', title: 'A', text: 'Eins' },
              { type: 'callout', variant: 'tip', title: 'B', text: 'Zwei' },
              { type: 'callout', variant: 'success', title: 'C', text: 'Drei' },
              { type: 'callout', variant: 'warning', title: 'D', text: 'Vier' },
              { type: 'foot', html: 'Quelle: Intern' }
            ]
          : preset.id === 'three-col'
            ? [
                { type: 'callout', variant: 'info', title: 'S1', text: 'Links' },
                { type: 'callout', variant: 'tip', title: 'S2', text: 'Mitte' },
                { type: 'callout', variant: 'success', title: 'S3', text: 'Rechts' }
              ]
            : preset.id === 'kpi-top'
              ? [
                  { type: 'kpiCards', items: [{ label: 'ARR', value: 42, unit: 'M€' }] },
                  { type: 'chart', kind: 'bar', cfg: { data: [{ label: 'Q1', value: 10 }, { label: 'Q2', value: 20 }] } },
                  { type: 'panel', title: 'Fazit', modules: [{ type: 'paragraph', html: 'Starkes Wachstum' }] },
                  { type: 'foot', html: 'Stand Q4' }
                ]
              : [
                  { type: 'chart', kind: 'bar', cfg: { data: [{ label: 'A', value: 12 }, { label: 'B', value: 24 }] } },
                  { type: 'panel', title: 'Insights', modules: [{ type: 'list', items: ['Punkt 1', 'Punkt 2'] }] },
                  { type: 'foot', html: 'Quelle: Demo' }
                ]
      };
      const laidOut = applySemanticLayout(sampleSlide, preset.id);
      const lint = lintDeckSpec({ topics: [{ name: 'T', slides: [laidOut] }] });
      const bad = lint.issues.filter((i) => i.code === 'stage-overflow' || i.code === 'module-overlap');
      if (bad.length > 0) {
        allPresetsClean = false;
        presetDetails.push(`${preset.id}: ${bad.map((b) => b.message).join('; ')}`);
      }
    }
    const clamped = clampBoxToStage({ x: -50, y: 10, w: 1400, h: 800 });
    A('Alle 9 Layout-Presets produzieren 0 Ueberlappung & 0 Buehnen-Ueberlauf + clampBoxToStage klemmt sicher',
      allPresetsClean && clamped.x >= 20 && clamped.y >= 56 && clamped.x + clamped.w <= 940 && clamped.y + clamped.h <= 522,
      presetDetails.join(' | '));
  }

  console.log('\n=== 3. Smart Auto-Repair & Strukturiertes validateAndLint ===');
  {
    const messyLlmJson = {
      title: 'LLM Entwurf',
      theme: { preset: 'sayt', pattern: 'punkte', font: 'editorial' },
      transition: 'dissolve',
      master: { slideNumbers: true },
      slides: [
        {
          title: 'Zahlen & Highlights',
          layout: 'chart-insights',
          speakerNotes: '**Wichtig:** Fokus auf Q4',
          modules: [
            {
              type: 'comboChart',
              title: 'Umsatz vs. Plan',
              labels: ['Q1', 'Q2', 'Q3'],
              series: [
                { name: 'Ist', type: 'bar', values: ['100', '140', '190'] },
                { name: 'Plan', type: 'line', values: ['95', '130', '175'], lineDash: 'dot', strokeWidth: '4' }
              ]
            },
            { type: 'text', text: '<b>Wachstum</b> beschleunigt sich.', fontSize: 11, box: { x: 850, y: 100, w: 300, h: 120 } },
            { type: 'bulletList', bullets: ['Erster Punkt', 'Zweiter Punkt'] },
            { type: 'callout', variant: 'warn', title: 'Hinweis', body: 'Kapazitaet pruefen' },
            { type: 'funnel', stages: [{ label: 'Leads', value: '500' }, { label: 'Deals', value: '80' }] },
            { type: 'kpi', metrics: [{ title: 'ARR', value: '4.2', unit: 'M€' }] }
          ]
        }
      ]
    };

    const repaired = normalizeSpec(messyLlmJson, { mode: 'repair', applyAutoFixes: true });
    const s0 = repaired.spec.topics?.[0]?.slides?.[0];
    const mods = s0?.modules || [];

    A('normalizeSpec() repariert 10+ typische LLM-Fehler automatisch & protokolliert repairs[]',
      repaired.ok === true
      && repaired.repairs.length >= 12
      && repaired.spec.theme.bg === '#ffffff'
      && repaired.spec.theme.pattern === 'dots'
      && repaired.spec.theme.fontPreset === 'editorial'
      && repaired.spec.transition === 'fade'
      && repaired.spec.master.showSlideNumbers === true
      && s0.notes === '**Wichtig:** Fokus auf Q4'
      && mods[0].type === 'chart' && mods[0].kind === 'combo'
      && mods[0].cfg.series[0].values[2] === 190
      && mods[0].cfg.series[1].lineStyle === 'dotted' && mods[0].cfg.series[1].w === 4
      && mods[1].type === 'paragraph' && mods[1].html === '<b>Wachstum</b> beschleunigt sich.' && mods[1].fontSize === 14
      && mods[2].type === 'list' && mods[2].items.length === 2
      && mods[3].type === 'callout' && mods[3].variant === 'warning'
      && mods[4].type === 'funnel' && mods[4].steps[0].value === 500
      && mods[5].type === 'kpiCards' && mods[5].items[0].value === 4.2,
      JSON.stringify({ ok: repaired.ok, errors: repaired.errors, repairsCount: repaired.repairs.length }));

    const strictBad = validateAndLint({
      topics: [{ name: 'T', slides: [{ title: 'Bad', modules: [{ type: 'kpicardz' }, { type: 'chart', kind: 'comboBarLin', cfg: {} }] }] }]
    }, { mode: 'strict' });
    A('validateAndLint(strict) liefert strukturierte Fehler mit Levenshtein-Vorschlag & allowedValues',
      strictBad.ok === false
      && strictBad.errors.length === 2
      && strictBad.errors[0].suggestion?.includes('kpiCards')
      && Array.isArray(strictBad.errors[0].allowedValues)
      && strictBad.errors[1].suggestion?.includes('comboBarLine')
      && suggestClosest('comboBarLin', chartKinds()) === 'comboBarLine');
  }

  console.log('\n=== 4. Fluent Builder & 3 Gold-Standard-Beispiele ===');
  {
    const pitch = buildPitchDeck();
    const report = buildReportDeck();
    const tech = buildTechDeck();

    A('Alle 3 Gold-Standard-Beispiele (Pitch, Report, Tech) bauen fehlerfrei mit Score >= 95',
      pitch.ok && pitch.score >= 95
      && report.ok && report.score >= 95
      && tech.ok && tech.score >= 95,
      JSON.stringify({ pitch: { ok: pitch.ok, score: pitch.score, w: pitch.warnings }, report: { ok: report.ok, score: report.score, w: report.warnings }, tech: { ok: tech.ok, score: tech.score, w: tech.warnings } }));

    // Save + Export HTML via Fluent Builder
    const savedSpecPath = path.join(tmpDir, 'builder-deck.json');
    const savedHtmlPath = path.join(tmpDir, 'builder-deck.html');
    const b = deck({ title: 'SDK Builder Test' })
      .theme('nordic', { pattern: 'tiles', fontPreset: 'humanist' })
      .topic('Kapitel 1', (t) => {
        t.heroSlide('Hallo SDK', { subtitle: 'Fluent API Test' });
        t.templateSlide('pricing-tiers', { title: 'Unsere Pakete' });
        t.slide('Alle Charts & Module', { layout: 'two-col' }, (s) => {
          s.lineChart({ title: 'Trend', data: [{ label: 'Jan', value: 10 }, { label: 'Feb', value: 25 }], lineStyle: 'dotted', w: 5, smooth: true });
          s.tabs([{ label: 'A', content: 'Alpha' }, { label: 'B', content: 'Beta' }]);
          s.poll('Wahl?', ['Ja', 'Nein']);
          s.shape('pill', { label: 'NEU' });
          s.grid2(
            { title: 'Links', build: (c) => c.heading('H2', { level: 2 }).paragraph('Text') },
            { title: 'Rechts', build: (c) => c.tags(['A', 'B']).qr('https://showkit.dev') }
          );
        });
      });
    const saveRes = b.save(savedSpecPath);
    const htmlRes = b.exportHtml(savedHtmlPath);
    A('DeckBuilder .save() & .exportHtml() schreiben valide deck-spec.json & Offline-HTML',
      saveRes.ok && fs.existsSync(savedSpecPath)
      && htmlRes.bytes > 20000 && fs.existsSync(savedHtmlPath)
      && fs.readFileSync(savedHtmlPath, 'utf8').includes('window.SHOWKIT_SPEC'));
  }

  console.log('\n=== 5. Agent-CLI (bin/showkit-sdk.js) ===');
  {
    const cliBin = path.join(ROOT, 'bin/showkit-sdk.js');
    const catRun = spawnSync(process.execPath, [cliBin, 'catalog', '--compact'], { encoding: 'utf8' });
    const catJson = JSON.parse(catRun.stdout || '{}');

    const dirtySpecPath = path.join(tmpDir, 'cli-dirty.json');
    fs.writeFileSync(dirtySpecPath, JSON.stringify({
      title: 'CLI Test',
      theme: 'midnight',
      slides: [{ title: 'S1', layout: 'two-col', modules: [{ type: 'text', text: 'Hallo Welt' }, { type: 'bullets', bullets: ['Eins', 'Zwei'] }] }]
    }), 'utf8');

    const repRun = spawnSync(process.execPath, [cliBin, 'repair', dirtySpecPath, '--write'], { encoding: 'utf8' });
    const repJson = JSON.parse(repRun.stdout || '{}');

    const valRun = spawnSync(process.execPath, [cliBin, 'validate', dirtySpecPath, '--strict'], { encoding: 'utf8' });
    const valJson = JSON.parse(valRun.stdout || '{}');

    const cliHtmlOut = path.join(tmpDir, 'cli-out.html');
    const expRun = spawnSync(process.execPath, [cliBin, 'export', dirtySpecPath, '--out', cliHtmlOut], { encoding: 'utf8' });
    const expJson = JSON.parse(expRun.stdout || '{}');

    A('Agent-CLI (catalog, repair --write, validate --strict, export HTML) funktioniert sauber mit JSON-Output',
      catRun.status === 0 && catJson.modules?.length >= 25
      && repRun.status === 0 && repJson.ok === true && repJson.repairsCount >= 3
      && valRun.status === 0 && valJson.ok === true && valJson.score === 100
      && expRun.status === 0 && expJson.ok === true && fs.existsSync(cliHtmlOut));
  }

  console.log('\n=== 6. Zero-Dependency MCP-Server (bin/showkit-mcp.js ueber STDIO JSON-RPC) ===');
  {
    const mcpBin = path.join(ROOT, 'bin/showkit-mcp.js');
    const mcpProc = spawn(process.execPath, [mcpBin], { stdio: ['pipe', 'pipe', 'pipe'] });
    const responses = new Map();
    const waiters = new Map();
    let buf = '';
    mcpProc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let nl;
      while ((nl = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        responses.set(msg.id, msg);
        if (waiters.has(msg.id)) {
          waiters.get(msg.id)(msg);
          waiters.delete(msg.id);
        }
      }
    });

    const rpc = (id, method, params = {}) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`MCP timeout fuer ${method}`)), 8000);
      waiters.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
      mcpProc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });

    try {
      const rInit = await rpc(1, 'initialize', { protocolVersion: '2024-11-05', clientInfo: { name: 'test', version: '1.0' } });
      const rTools = await rpc(2, 'tools/list');
      const rRes = await rpc(3, 'resources/list');
      const rLlms = await rpc(4, 'resources/read', { uri: 'showkit://llms.txt' });

      const mcpDeckPath = path.join(tmpDir, 'mcp-deck.json');
      const rCreate = await rpc(5, 'tools/call', {
        name: 'showkit_create_deck',
        arguments: {
          filePath: mcpDeckPath,
          spec: {
            title: 'MCP Deck',
            theme: 'sayt',
            slides: [{ title: 'Start', layout: 'hero', modules: [{ type: 'text', text: 'Erstellt per MCP' }] }]
          }
        }
      });
      const createPayload = JSON.parse(rCreate.result.content[0].text);

      const rAdd = await rpc(6, 'tools/call', {
        name: 'showkit_add_slide',
        arguments: {
          filePath: mcpDeckPath,
          slide: {
            title: 'Wachstum',
            layout: 'chart-left',
            modules: [
              { type: 'chart', kind: 'line', cfg: { data: [{ label: 'Q1', value: 10 }, { label: 'Q2', value: 30 }], lineStyle: 'dotted' } },
              { type: 'callout', variant: 'tip', title: 'Fazit', text: '3x Wachstum' }
            ]
          }
        }
      });
      const addPayload = JSON.parse(rAdd.result.content[0].text);

      const rLint = await rpc(7, 'tools/call', {
        name: 'showkit_validate_and_lint',
        arguments: { filePath: mcpDeckPath, autoRepair: false }
      });
      const lintPayload = JSON.parse(rLint.result.content[0].text);

      const mcpHtmlOut = path.join(tmpDir, 'mcp-deck.html');
      const rExp = await rpc(8, 'tools/call', {
        name: 'showkit_export',
        arguments: { filePath: mcpDeckPath, outFile: mcpHtmlOut }
      });
      const expPayload = JSON.parse(rExp.result.content[0].text);

      const rGet = await rpc(9, 'tools/call', { name: 'showkit_get_deck', arguments: { filePath: mcpDeckPath } });
      const getPayload = JSON.parse(rGet.result.content[0].text);
      const rTheme = await rpc(10, 'tools/call', { name: 'showkit_set_theme', arguments: { filePath: mcpDeckPath, theme: 'sayt', transition: 'fade' } });
      const themePayload = JSON.parse(rTheme.result.content[0].text);
      const rTeam = await rpc(11, 'tools/call', { name: 'showkit_set_team', arguments: { filePath: mcpDeckPath, team: [{ name: 'Anna', role: 'CFO' }], assignments: [{ topicIndex: 0, speaker: 'Anna' }] } });
      const teamPayload = JSON.parse(rTeam.result.content[0].text);
      const rReorder = await rpc(12, 'tools/call', { name: 'showkit_reorder_slides', arguments: { filePath: mcpDeckPath, fromTopic: 0, fromSlide: 1, toTopic: 0, toSlide: 0 } });
      const reorderPayload = JSON.parse(rReorder.result.content[0].text);
      const rDel = await rpc(13, 'tools/call', { name: 'showkit_delete_slide', arguments: { filePath: mcpDeckPath, topicIndex: 0, slideIndex: 1 } });
      const delPayload = JSON.parse(rDel.result.content[0].text);

      A('MCP-Server Handshake, 14 Tools, 3 Resources & End-to-End Deck-Erstellung/Get/Theme/Team/Reorder/Delete/Lint/Export ueber STDIO',
        rInit.result?.serverInfo?.name === 'showkit-mcp'
        && rTools.result?.tools?.length === 14
        && rRes.result?.resources?.length === 3
        && rLlms.result?.contents?.[0]?.text?.includes('ShowKit v3.0')
        && createPayload.ok === true && fs.existsSync(mcpDeckPath)
        && addPayload.ok === true && addPayload.slideIndex === 1
        && lintPayload.ok === true && lintPayload.score >= 95
        && expPayload.ok === true && fs.existsSync(mcpHtmlOut)
        && getPayload.ok === true && getPayload.slideCount === 2
        && themePayload.ok === true
        && teamPayload.ok === true
        && reorderPayload.ok === true
        && delPayload.ok === true && delPayload.remainingSlides === 1);
    } finally {
      mcpProc.kill('SIGTERM');
    }
  }

  console.log('\n=== 7. Visual-Verify (Playwright PNG-Rendering + DOM-Check) ===');
  {
    const pitchRes = buildPitchDeck();
    const previewDir = path.join(tmpDir, 'previews');
    let visualRes = null;
    let visualSkipped = false;
    try {
      visualRes = await renderSlidePreviews(pitchRes.spec, {
        outDir: previewDir,
        slides: [0, 3],
        width: 1280,
        height: 720,
        includeBase64: true,
        waitMs: 400
      });
    } catch (err) {
      if (String(err.message || '').includes('Playwright ist erforderlich')) {
        visualSkipped = true;
      } else {
        throw err;
      }
    }
    if (visualSkipped) {
      A('Visual-Verify (Playwright nicht installiert -> sauberer Hinweis)', true);
    } else {
      const png0 = fs.readFileSync(visualRes.rendered[0].filePath);
      const isPngHeader = png0[0] === 0x89 && png0[1] === 0x50 && png0[2] === 0x4e && png0[3] === 0x47;
      A('renderSlidePreviews() rendert echte PNG-Vorschauen (Datei + Base64) mit 0 DOM-Warnings',
        visualRes.totalSlides === 7
        && visualRes.rendered.length === 2
        && isPngHeader
        && Boolean(visualRes.rendered[0].base64)
        && visualRes.rendered[0].domWarnings.length === 0
        && visualRes.rendered[1].domWarnings.length === 0,
        JSON.stringify(visualRes.rendered.map((r) => ({ i: r.index, bytes: r.bytes, w: r.domWarnings }))));
    }
  }

  console.log('\n=== 8. Begleit-Dateien (llms.txt, SKILL.md, index.d.ts) ===');
  {
    const hasLlms = fs.existsSync(path.join(ROOT, 'llms.txt')) && fs.readFileSync(path.join(ROOT, 'llms.txt'), 'utf8').includes('showkit/sdk');
    const hasSkill = fs.existsSync(path.join(ROOT, 'skills/showkit/SKILL.md')) && fs.readFileSync(path.join(ROOT, 'skills/showkit/SKILL.md'), 'utf8').includes('showkit-mcp');
    const hasDts = fs.existsSync(path.join(ROOT, 'src/sdk/index.d.ts')) && fs.readFileSync(path.join(ROOT, 'src/sdk/index.d.ts'), 'utf8').includes('export declare class DeckBuilder');
    A('llms.txt, skills/showkit/SKILL.md und src/sdk/index.d.ts vorhanden & vollstaendig',
      hasLlms && hasSkill && hasDts);
  }
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
}

console.log(`\n=== SDK Zusammenfassung ===\nErgebnis: ${pass} PASS, ${fail} FAIL`);
if (fail > 0) process.exit(1);
