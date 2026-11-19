#!/usr/bin/env node
/**
 * @file bin/showkit-mcp.js: Zero-Dependency MCP-Server (Model Context Protocol,
 * STDIO JSON-RPC 2.0) fuer ShowKit v2.1.
 *
 * ermoeglicht Coding-Agenten und multimodalen LLMs (Claude Desktop, Cursor,
 * Antigravity, Codex), Praesentationen per Tool-Calls zu erstellen, zu reparieren,
 * zu linten, visuell als PNG anzusehen und als HTML/PDF/Handout zu exportieren.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  getCatalog,
  getJsonSchema,
  getSystemPrompt,
  normalizeSpec,
  validateAndLint,
  applySemanticLayout,
  renderSlidePreviews
} from '../src/sdk/index.js';
import { createSlideFromTemplate } from '../src/wysiwyg/defaults.js';
import { exportSpecHtml, exportSpecPdf } from '../src/export.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_INFO = { name: 'showkit-mcp', version: '2.1.0' };
const PROTOCOL_VERSION = '2024-11-05';

export const MCP_TOOLS = [
  {
    name: 'showkit_get_catalog',
    description: 'Returns the live ShowKit v2.1 capability catalog (25 modules, 17 chart kinds, 6 line styles, 8 themes, 7 patterns, 6 font presets, 9 semantic layouts, 17 slide templates). Pass optional "section" to save tokens.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['all', 'modules', 'charts', 'lineStyles', 'themes', 'patterns', 'fontPresets', 'layouts', 'slideTemplates', 'deckTemplates', 'transitions'],
          description: 'Optional subset of the catalog to return.'
        }
      }
    }
  },
  {
    name: 'showkit_get_schema',
    description: 'Returns the JSON Schema (Draft 2020-12) and optional system prompt rules for ShowKit Deck-Specs.',
    inputSchema: {
      type: 'object',
      properties: {
        strict: { type: 'boolean', description: 'Set true for strict additionalProperties: false schema.' },
        includePrompt: { type: 'boolean', description: 'Include compact LLM rules text alongside the schema.' }
      }
    }
  },
  {
    name: 'showkit_create_deck',
    description: 'Creates, auto-repairs, auto-layouts (via semantic presets like hero, two-col, chart-left, kpi-top), validates, and lints a ShowKit deck spec. Optionally writes deck-spec.json to disk.',
    inputSchema: {
      type: 'object',
      required: ['spec'],
      properties: {
        spec: { type: 'object', description: 'Declarative ShowKit deck spec (supports semantic slide layouts, theme preset strings, and auto-repair).' },
        filePath: { type: 'string', description: 'Optional path to save deck-spec.json (only written if schema validation passes).' },
        mode: { type: 'string', enum: ['repair', 'strict'], description: 'Default: "repair".' }
      }
    }
  },
  {
    name: 'showkit_add_slide',
    description: 'Appends or inserts a slide (using semantic layout + modules, or a built-in templateId) into an existing deck-spec.json file, then validates and lints the deck.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to existing deck-spec.json.' },
        topicIndex: { type: 'integer', minimum: 0, description: 'Target topic index (default: last topic).' },
        topicName: { type: 'string', description: 'Optional: create or match a topic by name.' },
        insertAt: { type: 'integer', minimum: 0, description: 'Optional slide insertion index inside the topic.' },
        templateId: { type: 'string', description: 'Optional built-in slide template ID (e.g. "chart-insights", "agenda-auto", "pricing-tiers").' },
        slide: { type: 'object', description: 'Slide object with title, optional layout preset, notes, and modules[].' }
      }
    }
  },
  {
    name: 'showkit_update_slide',
    description: 'Updates or replaces an existing slide in a deck-spec.json file by topicIndex + slideIndex, applying semantic layout & auto-repair.',
    inputSchema: {
      type: 'object',
      required: ['filePath', 'topicIndex', 'slideIndex', 'slide'],
      properties: {
        filePath: { type: 'string' },
        topicIndex: { type: 'integer', minimum: 0 },
        slideIndex: { type: 'integer', minimum: 0 },
        slide: { type: 'object', description: 'Updated slide object (merged or replaced when replace=true).' },
        replace: { type: 'boolean', description: 'Replace full slide object instead of shallow merge (default: true).' }
      }
    }
  },
  {
    name: 'showkit_validate_and_lint',
    description: 'Validates a ShowKit deck spec (from filePath or inline spec) and runs the Pre-Flight Deck-Check (overflow, overlap, WCAG contrast, font size, placeholders). Can optionally auto-repair and write back.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Path to deck-spec.json.' },
        spec: { type: 'object', description: 'Inline deck spec object (alternative to filePath).' },
        autoRepair: { type: 'boolean', description: 'Auto-repair common LLM aliases, layouts, overflow, and small fonts (default: true).' },
        write: { type: 'boolean', description: 'Write repaired spec back to filePath (default: false).' }
      }
    }
  },
  {
    name: 'showkit_preview_slides',
    description: 'Renders selected or all slides via Playwright Chromium as PNG images and returns them directly as MCP image content blocks plus DOM overflow checks, so multimodal LLMs can visually verify layout quality.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Path to deck-spec.json.' },
        spec: { type: 'object', description: 'Inline deck spec object (alternative to filePath).' },
        slides: { type: 'array', items: { type: 'integer', minimum: 0 }, description: '0-based slide indices to render (default: first 4 slides or all if <= 4).' },
        outDir: { type: 'string', description: 'Optional directory to also save slide-XX.png files.' },
        width: { type: 'integer', description: 'Viewport width in px (default: 1280).' },
        height: { type: 'integer', description: 'Viewport height in px (default: 720).' }
      }
    }
  },
  {
    name: 'showkit_export',
    description: 'Exports a ShowKit deck-spec.json to standalone offline HTML, 16:9 PDF, A4 Handout PDF (2 slides + speaker notes), or A4 4-up Handout PDF.',
    inputSchema: {
      type: 'object',
      required: ['filePath', 'outFile'],
      properties: {
        filePath: { type: 'string', description: 'Path to deck-spec.json.' },
        outFile: { type: 'string', description: 'Output file path (.html or .pdf).' },
        format: { type: 'string', enum: ['html', 'pdf'], description: 'Auto-detected from outFile extension if omitted.' },
        handout: { type: 'string', enum: ['slides', 'notes', 'grid4'], description: 'PDF layout: "slides" (16:9), "notes" (A4 2-up + speaker notes), or "grid4" (A4 landscape 4-up).' },
        title: { type: 'string', description: 'Optional document title.' }
      }
    }
  }
];

export const MCP_RESOURCES = [
  {
    uri: 'showkit://llms.txt',
    name: 'ShowKit LLMs Guide (llms.txt)',
    description: 'Compact, token-optimized guide for generating zero-error ShowKit decks.',
    mimeType: 'text/plain'
  },
  {
    uri: 'showkit://schema.json',
    name: 'ShowKit Deck-Spec JSON Schema',
    description: 'JSON Schema (Draft 2020-12) for ShowKit deck-spec.json.',
    mimeType: 'application/json'
  },
  {
    uri: 'showkit://catalog.json',
    name: 'ShowKit Capability Catalog',
    description: 'Live machine-readable list of all 25 modules, 17 charts, 6 line styles, 8 themes, 9 layouts, and 17 slide templates.',
    mimeType: 'application/json'
  }
];

function textResult(obj) {
  return {
    content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }]
  };
}

function errorResult(message, details = null) {
  return {
    isError: true,
    content: [{ type: 'text', text: JSON.stringify({ ok: false, error: message, ...(details ? { details } : {}) }, null, 2) }]
  };
}

export async function handleToolCall(name, args = {}) {
  try {
    if (name === 'showkit_get_catalog') {
      const cat = getCatalog();
      const sec = args.section && args.section !== 'all' ? args.section : null;
      if (sec && Object.prototype.hasOwnProperty.call(cat, sec)) {
        return textResult({ version: cat.version, section: sec, items: cat[sec] });
      }
      return textResult(cat);
    }

    if (name === 'showkit_get_schema') {
      const schema = getJsonSchema({ strict: Boolean(args.strict) });
      if (args.includePrompt) {
        return textResult({ prompt: getSystemPrompt({ format: 'json', compact: true }), schema });
      }
      return textResult(schema);
    }

    if (name === 'showkit_create_deck') {
      const res = normalizeSpec(args.spec, { mode: args.mode === 'strict' ? 'strict' : 'repair', applyAutoFixes: true });
      let savedPath = null;
      if (args.filePath && res.ok) {
        savedPath = path.resolve(args.filePath);
        fs.mkdirSync(path.dirname(savedPath), { recursive: true });
        fs.writeFileSync(savedPath, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      }
      return textResult({
        ok: res.ok,
        score: res.score,
        savedPath,
        repairs: res.repairs,
        errors: res.errors,
        warnings: res.warnings,
        infos: res.infos,
        ...(savedPath ? {} : { spec: res.spec })
      });
    }

    if (name === 'showkit_add_slide') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      const base = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: false }).spec;
      if (!Array.isArray(base.topics) || !base.topics.length) {
        base.topics = [{ name: args.topicName || 'Kapitel 1', slides: [] }];
      }

      let ti = typeof args.topicIndex === 'number' ? args.topicIndex : base.topics.length - 1;
      if (args.topicName) {
        const existingIdx = base.topics.findIndex((t) => t.name === args.topicName);
        if (existingIdx !== -1) ti = existingIdx;
        else {
          base.topics.push({ name: args.topicName, slides: [] });
          ti = base.topics.length - 1;
        }
      }
      ti = Math.max(0, Math.min(base.topics.length - 1, ti));
      const topic = base.topics[ti];
      if (!Array.isArray(topic.slides)) topic.slides = [];

      let nextSlide;
      if (args.templateId) {
        nextSlide = createSlideFromTemplate(args.templateId);
        if (args.slide && typeof args.slide === 'object') {
          nextSlide = { ...nextSlide, ...args.slide };
        }
      } else if (args.slide && typeof args.slide === 'object') {
        nextSlide = structuredClone(args.slide);
      } else {
        return errorResult('Entweder "slide" oder "templateId" muss angegeben werden.');
      }

      const insertIdx = typeof args.insertAt === 'number'
        ? Math.max(0, Math.min(topic.slides.length, args.insertAt))
        : topic.slides.length;
      topic.slides.splice(insertIdx, 0, nextSlide);

      const res = normalizeSpec(base, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) {
        fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      }
      return textResult({
        ok: res.ok,
        filePath: abs,
        topicIndex: ti,
        slideIndex: insertIdx,
        score: res.score,
        repairs: res.repairs,
        errors: res.errors,
        warnings: res.warnings
      });
    }

    if (name === 'showkit_update_slide') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      const base = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: false }).spec;
      const topic = base.topics?.[args.topicIndex];
      if (!topic || !Array.isArray(topic.slides) || !topic.slides[args.slideIndex]) {
        return errorResult(`Folie topics[${args.topicIndex}].slides[${args.slideIndex}] existiert nicht.`);
      }
      const prev = topic.slides[args.slideIndex];
      const merged = args.replace === false ? { ...prev, ...args.slide } : structuredClone(args.slide);
      topic.slides[args.slideIndex] = merged.layoutPreset ? applySemanticLayout(merged, merged.layoutPreset) : merged;

      const res = normalizeSpec(base, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) {
        fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      }
      return textResult({
        ok: res.ok,
        filePath: abs,
        topicIndex: args.topicIndex,
        slideIndex: args.slideIndex,
        score: res.score,
        repairs: res.repairs,
        errors: res.errors,
        warnings: res.warnings
      });
    }

    if (name === 'showkit_validate_and_lint') {
      let input = args.spec;
      let abs = null;
      if (!input && args.filePath) {
        abs = path.resolve(args.filePath);
        input = JSON.parse(fs.readFileSync(abs, 'utf8'));
      }
      if (!input) return errorResult('Entweder "filePath" oder "spec" erforderlich.');
      const autoRepair = args.autoRepair !== false;
      const res = autoRepair
        ? normalizeSpec(input, { mode: 'repair', applyAutoFixes: true })
        : validateAndLint(input, { mode: 'strict' });
      if (args.write && abs && res.ok) {
        fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      }
      return textResult({
        ok: res.ok,
        score: res.score,
        summary: res.lint.summary,
        errors: res.errors,
        warnings: res.warnings,
        infos: res.infos,
        repairs: res.repairs,
        written: Boolean(args.write && abs && res.ok)
      });
    }

    if (name === 'showkit_preview_slides') {
      const source = args.spec || (args.filePath ? path.resolve(args.filePath) : null);
      if (!source) return errorResult('Entweder "filePath" oder "spec" erforderlich.');
      const preview = await renderSlidePreviews(source, {
        outDir: args.outDir,
        slides: Array.isArray(args.slides) && args.slides.length ? args.slides : undefined,
        width: args.width || 1280,
        height: args.height || 720,
        includeBase64: true
      });
      const content = [
        {
          type: 'text',
          text: JSON.stringify({
            ok: true,
            totalSlides: preview.totalSlides,
            renderedCount: preview.rendered.length,
            slides: preview.rendered.map((r) => ({
              index: r.index,
              topic: r.topic,
              title: r.title,
              filePath: r.filePath,
              domWarnings: r.domWarnings
            }))
          }, null, 2)
        }
      ];
      preview.rendered.forEach((r) => {
        if (r.base64) {
          content.push({ type: 'image', data: r.base64, mimeType: 'image/png' });
        }
      });
      return { content };
    }

    if (name === 'showkit_export') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      const norm = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: true });
      if (!norm.ok) return errorResult('Export abgebrochen wegen Schema-Fehlern.', { errors: norm.errors });
      const fmt = (args.format || (path.extname(args.outFile).toLowerCase() === '.pdf' ? 'pdf' : 'html')).toLowerCase();
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-mcp-exp-'));
      try {
        const tmpSpec = path.join(tmpDir, 'deck-spec.json');
        fs.writeFileSync(tmpSpec, JSON.stringify(norm.spec, null, 2), 'utf8');
        if (fmt === 'pdf') {
          const out = await exportSpecPdf(tmpSpec, {
            outFile: path.resolve(args.outFile),
            title: args.title,
            layout: args.handout || 'slides'
          });
          return textResult({ ok: true, format: 'pdf', layout: out.layout || args.handout || 'slides', pages: out.pages, bytes: out.bytes, outFile: out.outFile, score: norm.score });
        }
        const out = exportSpecHtml(tmpSpec, { outFile: path.resolve(args.outFile), title: args.title });
        return textResult({ ok: true, format: 'html', bytes: out.bytes, outFile: out.outFile, score: norm.score });
      } finally {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {}
      }
    }

    return errorResult(`Unbekanntes Tool: ${name}`);
  } catch (err) {
    return errorResult(err?.message || String(err));
  }
}

export function handleResourceRead(uri) {
  if (uri === 'showkit://llms.txt') {
    const llmsPath = path.join(ROOT_DIR, 'llms.txt');
    const text = fs.existsSync(llmsPath) ? fs.readFileSync(llmsPath, 'utf8') : getSystemPrompt({ format: 'sdk', compact: false });
    return { contents: [{ uri, mimeType: 'text/plain', text }] };
  }
  if (uri === 'showkit://schema.json') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(getJsonSchema(), null, 2) }] };
  }
  if (uri === 'showkit://catalog.json') {
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(getCatalog(), null, 2) }] };
  }
  throw new Error(`Unbekannte Resource-URI: ${uri}`);
}

export async function handleRpcMessage(msg) {
  if (!msg || typeof msg !== 'object') return null;
  const { id, method, params } = msg;
  const isNotification = id === undefined || id === null;

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {} },
          serverInfo: SERVER_INFO
        }
      };
    }
    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      return null;
    }
    if (method === 'ping') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (method === 'tools/call') {
      const result = await handleToolCall(params?.name, params?.arguments || {});
      return { jsonrpc: '2.0', id, result };
    }
    if (method === 'resources/list') {
      return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };
    }
    if (method === 'resources/read') {
      const result = handleResourceRead(params?.uri);
      return { jsonrpc: '2.0', id, result };
    }

    if (isNotification) return null;
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    };
  } catch (err) {
    if (isNotification) return null;
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err?.message || 'Internal error' }
    };
  }
}

function startStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch (err) {
      process.stdout.write(JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: ' + err.message }
      }) + '\n');
      return;
    }
    const resp = await handleRpcMessage(msg);
    if (resp) {
      process.stdout.write(JSON.stringify(resp) + '\n');
    }
  });
}

const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
  } catch (_) {
    return false;
  }
})();

if (isMain) {
  startStdioServer();
}
