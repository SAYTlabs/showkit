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
  renderSlidePreviews,
  loadSpecFromFile
} from '../src/sdk/index.js';
import { createSlideFromTemplate } from '../src/wysiwyg/defaults.js';
import { exportSpecHtml, exportSpecPdf, inlineSpecAssets } from '../src/export.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVER_INFO = { name: 'showkit-mcp', version: '3.0.0' };
const PROTOCOL_VERSION = '2024-11-05';

export const MCP_TOOLS = [
  {
    name: 'showkit_get_catalog',
    description: 'Returns the live ShowKit v3.0 capability catalog (35 modules including icon/shape/tabs/poll, 17 chart kinds, 6 line styles, 12 themes, 7 patterns, 6 font presets, 9 semantic layouts, 24 slide templates, morph transitions, slide background/hidden/status). Pass optional "section" to save tokens.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['all', 'modules', 'charts', 'lineStyles', 'themes', 'patterns', 'fontPresets', 'layouts', 'slideTemplates', 'deckTemplates', 'transitions', 'designStyles', 'headerStyles', 'stepAnimations'],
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
        slides: { type: 'array', items: { type: 'integer', minimum: 0 }, description: '0-based slide indices to render (default: all slides up to 12 for DOM checks; PNG images returned up to maxImages).' },
        maxImages: { type: 'integer', minimum: 1, maximum: 20, description: 'Max PNG image blocks returned to save tokens (default: 8). DOM checks still cover all requested slides.' },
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
  },
  {
    name: 'showkit_get_deck',
    description: 'Returns a compact outline of a deck-spec.json (topics, slides, layouts, module types, speakers, notes length) or full details for a single slide.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to deck-spec.json.' },
        topicIndex: { type: 'integer', minimum: 0, description: 'Optional topic index for single-slide inspection.' },
        slideIndex: { type: 'integer', minimum: 0, description: 'Optional slide index for single-slide inspection.' },
        includeNotes: { type: 'boolean', description: 'Include speaker notes text in outline (default: false).' }
      }
    }
  },
  {
    name: 'showkit_delete_slide',
    description: 'Deletes a slide from deck-spec.json by topicIndex + slideIndex (refuses to delete the last remaining slide) and re-validates.',
    inputSchema: {
      type: 'object',
      required: ['filePath', 'topicIndex', 'slideIndex'],
      properties: {
        filePath: { type: 'string' },
        topicIndex: { type: 'integer', minimum: 0 },
        slideIndex: { type: 'integer', minimum: 0 },
        removeEmptyTopic: { type: 'boolean', description: 'Remove topic if it becomes empty (default: true).' }
      }
    }
  },
  {
    name: 'showkit_reorder_slides',
    description: 'Moves a slide (when fromSlide/toSlide are given) or an entire topic within deck-spec.json, then normalizes and saves.',
    inputSchema: {
      type: 'object',
      required: ['filePath', 'fromTopic', 'toTopic'],
      properties: {
        filePath: { type: 'string' },
        fromTopic: { type: 'integer', minimum: 0 },
        fromSlide: { type: 'integer', minimum: 0 },
        toTopic: { type: 'integer', minimum: 0 },
        toSlide: { type: 'integer', minimum: 0 }
      }
    }
  },
  {
    name: 'showkit_add_media',
    description: 'Copies a local image or video file into the deck assets/ (or shared-assets/) folder and optionally inserts an image/video module onto a slide.',
    inputSchema: {
      type: 'object',
      required: ['filePath', 'sourcePath'],
      properties: {
        filePath: { type: 'string', description: 'Path to deck-spec.json.' },
        sourcePath: { type: 'string', description: 'Local path to image (.png/.jpg/.webp/.svg/.gif) or video (.mp4/.webm/.mov).' },
        scope: { type: 'string', enum: ['deck', 'shared'], description: 'Default: "deck".' },
        insertOnSlide: {
          type: 'object',
          properties: {
            topicIndex: { type: 'integer', minimum: 0 },
            slideIndex: { type: 'integer', minimum: 0 },
            kind: { type: 'string', enum: ['image', 'video'] },
            caption: { type: 'string' },
            alt: { type: 'string' },
            title: { type: 'string' }
          }
        }
      }
    }
  },
  {
    name: 'showkit_set_theme',
    description: 'Updates theme, background pattern, fontPreset, transition, or master options on an existing deck-spec.json.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string' },
        theme: { description: 'Theme preset id (e.g. "midnight", "sayt") or custom hex object.' },
        pattern: { type: 'string' },
        fontPreset: { type: 'string' },
        designStyle: { type: 'string', enum: ['consulting', 'corporate', 'editorial', 'dashboard'] },
        headerStyle: { type: 'string', enum: ['auto', 'clean', 'underline', 'accent-bar', 'band', 'editorial'] },
        transition: { type: 'string', description: 'Deck transition (slide|fade|zoom|morph|none).' },
        master: { type: 'object' }
      }
    }
  },
  {
    name: 'showkit_set_team',
    description: 'Sets the deck team[] roster and/or assigns speaker names to specific topics or slides.',
    inputSchema: {
      type: 'object',
      required: ['filePath'],
      properties: {
        filePath: { type: 'string' },
        team: { type: 'array', items: { type: 'object' } },
        assignments: {
          type: 'array',
          items: {
            type: 'object',
            required: ['topicIndex', 'speaker'],
            properties: {
              topicIndex: { type: 'integer', minimum: 0 },
              slideIndex: { type: 'integer', minimum: 0 },
              speaker: { type: 'string' }
            }
          }
        }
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
    description: 'Live machine-readable list of all 35 modules, 17 charts, 6 line styles, 12 themes, 9 layouts, and 24 slide templates.',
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
        const loaded = loadSpecFromFile(args.filePath);
        abs = loaded.filePath;
        input = loaded.spec;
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
      const maxImages = Math.max(1, Math.min(20, Number(args.maxImages) || 8));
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
              domWarnings: r.domWarnings,
              domIssues: r.domIssues || []
            }))
          }, null, 2)
        }
      ];
      const prioritized = [
        ...preview.rendered.filter((r) => r.base64 && r.domWarnings?.length > 0),
        ...preview.rendered.filter((r) => r.base64 && (!r.domWarnings || r.domWarnings.length === 0))
      ].slice(0, maxImages);
      prioritized.forEach((r) => {
        content.push({ type: 'image', data: r.base64, mimeType: 'image/png' });
      });
      return { content };
    }

    if (name === 'showkit_export') {
      const loaded = loadSpecFromFile(args.filePath);
      const norm = normalizeSpec(loaded.spec, { mode: 'repair', applyAutoFixes: true });
      if (!norm.ok) return errorResult('Export abgebrochen wegen Schema-Fehlern.', { errors: norm.errors });
      const fmt = (args.format || (path.extname(args.outFile).toLowerCase() === '.pdf' ? 'pdf' : 'html')).toLowerCase();
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-mcp-exp-'));
      try {
        const tmpSpec = path.join(tmpDir, 'deck-spec.json');
        const baseDir = path.dirname(loaded.filePath || path.resolve(args.filePath));
        const specToExport = inlineSpecAssets(norm.spec, baseDir);
        fs.writeFileSync(tmpSpec, JSON.stringify(specToExport, null, 2), 'utf8');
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

    if (name === 'showkit_get_deck') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      if (typeof args.topicIndex === 'number' && typeof args.slideIndex === 'number') {
        const sl = raw.topics?.[args.topicIndex]?.slides?.[args.slideIndex];
        if (!sl) return errorResult(`Folie topics[${args.topicIndex}].slides[${args.slideIndex}] existiert nicht.`);
        return textResult({ ok: true, filePath: abs, topicIndex: args.topicIndex, slideIndex: args.slideIndex, slide: sl });
      }
      const topics = (raw.topics || []).map((t, ti) => ({
        index: ti,
        name: t.name || `Kapitel ${ti + 1}`,
        speaker: t.speaker || null,
        slides: (t.slides || []).map((s, si) => ({
          index: si,
          title: s.title || `Folie ${si + 1}`,
          layout: s.layout || s.layoutPreset || 'flow',
          speaker: s.speaker || t.speaker || null,
          moduleCount: Array.isArray(s.modules) ? s.modules.length : 0,
          moduleTypes: Array.isArray(s.modules) ? s.modules.map((m) => m?.type).filter(Boolean) : [],
          hasNotes: Boolean(s.notes && String(s.notes).trim()),
          notesChars: s.notes ? String(s.notes).length : 0,
          ...(args.includeNotes ? { notes: s.notes || '' } : {})
        }))
      }));
      const slideCount = topics.reduce((a, t) => a + t.slides.length, 0);
      return textResult({
        ok: true,
        filePath: abs,
        brand: raw.brand || '',
        theme: raw.theme || 'midnight',
        transition: raw.transition || 'slide',
        team: raw.team || [],
        master: raw.master || null,
        topicCount: topics.length,
        slideCount,
        topics
      });
    }

    if (name === 'showkit_delete_slide') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      const total = (raw.topics || []).reduce((a, t) => a + (t.slides?.length || 0), 0);
      if (total <= 1) return errorResult('Letzte verbleibende Folie des Decks kann nicht geloescht werden.');
      const topic = raw.topics?.[args.topicIndex];
      if (!topic || !Array.isArray(topic.slides) || !topic.slides[args.slideIndex]) {
        return errorResult(`Folie topics[${args.topicIndex}].slides[${args.slideIndex}] existiert nicht.`);
      }
      topic.slides.splice(args.slideIndex, 1);
      if (topic.slides.length === 0 && args.removeEmptyTopic !== false && raw.topics.length > 1) {
        raw.topics.splice(args.topicIndex, 1);
      }
      const res = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      const remainingSlides = (res.spec.topics || []).reduce((a, t) => a + (t.slides?.length || 0), 0);
      return textResult({ ok: res.ok, filePath: abs, remainingSlides, score: res.score, errors: res.errors });
    }

    if (name === 'showkit_reorder_slides') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      if (!Array.isArray(raw.topics) || !raw.topics[args.fromTopic]) {
        return errorResult(`Quell-Thema ${args.fromTopic} existiert nicht.`);
      }
      if (typeof args.fromSlide === 'number') {
        const srcTopic = raw.topics[args.fromTopic];
        if (!srcTopic.slides?.[args.fromSlide]) return errorResult(`Quell-Folie ${args.fromTopic}:${args.fromSlide} existiert nicht.`);
        const [moved] = srcTopic.slides.splice(args.fromSlide, 1);
        const dstTi = Math.max(0, Math.min(raw.topics.length - 1, args.toTopic));
        const dstTopic = raw.topics[dstTi];
        if (!Array.isArray(dstTopic.slides)) dstTopic.slides = [];
        const dstSi = typeof args.toSlide === 'number'
          ? Math.max(0, Math.min(dstTopic.slides.length, args.toSlide))
          : dstTopic.slides.length;
        dstTopic.slides.splice(dstSi, 0, moved);
        if (srcTopic !== dstTopic && srcTopic.slides.length === 0) {
          const emptyIdx = raw.topics.indexOf(srcTopic);
          if (emptyIdx !== -1) raw.topics.splice(emptyIdx, 1);
        }
      } else {
        const [movedTopic] = raw.topics.splice(args.fromTopic, 1);
        const dstTi = Math.max(0, Math.min(raw.topics.length, args.toTopic));
        raw.topics.splice(dstTi, 0, movedTopic);
      }
      const res = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      return textResult({ ok: res.ok, filePath: abs, score: res.score, errors: res.errors });
    }

    if (name === 'showkit_add_media') {
      const abs = path.resolve(args.filePath);
      const srcAbs = path.resolve(args.sourcePath);
      if (!fs.existsSync(srcAbs) || !fs.statSync(srcAbs).isFile()) {
        return errorResult(`Mediendatei nicht gefunden: ${srcAbs}`);
      }
      const ext = path.extname(srcAbs).toLowerCase();
      const imgExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif']);
      const vidExts = new Set(['.mp4', '.m4v', '.webm', '.mov']);
      if (!imgExts.has(ext) && !vidExts.has(ext)) {
        return errorResult(`Nicht unterstuetztes Medienformat: ${ext}`);
      }
      const mediaKind = vidExts.has(ext) ? 'video' : 'image';
      let insertRaw = null;
      let insertSlide = null;
      if (args.insertOnSlide && typeof args.insertOnSlide === 'object') {
        insertRaw = JSON.parse(fs.readFileSync(abs, 'utf8'));
        const ti = Number(args.insertOnSlide.topicIndex) || 0;
        const si = Number(args.insertOnSlide.slideIndex) || 0;
        insertSlide = insertRaw.topics?.[ti]?.slides?.[si];
        if (!insertSlide) return errorResult(`Ziel-Folie ${ti}:${si} existiert nicht.`);
      }
      const deckDir = path.dirname(abs);
      const decksRoot = process.env.SHOWKIT_DECKS_DIR ? path.resolve(process.env.SHOWKIT_DECKS_DIR) : path.join(ROOT_DIR, 'decks');
      const targetDir = args.scope === 'shared'
        ? path.join(decksRoot, '_shared', 'assets')
        : path.join(deckDir, 'assets');
      fs.mkdirSync(targetDir, { recursive: true });
      const baseSlug = path.basename(srcAbs, ext).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'media';
      let destName = baseSlug + ext;
      let n = 2;
      while (fs.existsSync(path.join(targetDir, destName))) {
        destName = `${baseSlug}-${n}${ext}`;
        n += 1;
      }
      const destPath = path.join(targetDir, destName);
      fs.copyFileSync(srcAbs, destPath);
      const relSrc = (args.scope === 'shared' ? 'shared-assets/' : 'assets/') + destName;

      let inserted = false;
      let ok = true;
      let errors;
      if (insertSlide && insertRaw) {
        if (!Array.isArray(insertSlide.modules)) insertSlide.modules = [];
        const modKind = args.insertOnSlide.kind || mediaKind;
        const mod = modKind === 'video'
          ? { type: 'video', src: relSrc, title: args.insertOnSlide.title || baseSlug, caption: args.insertOnSlide.caption || '' }
          : { type: 'image', src: relSrc, alt: args.insertOnSlide.alt || baseSlug, caption: args.insertOnSlide.caption || '' };
        insertSlide.modules.push(mod);
        const res = normalizeSpec(insertRaw, { mode: 'repair', applyAutoFixes: true });
        ok = res.ok;
        errors = res.errors;
        if (res.ok) {
          fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
          inserted = true;
        }
      }
      return textResult({ ok, src: relSrc, destPath, kind: mediaKind, inserted, ...(errors ? { errors } : {}) });
    }

    if (name === 'showkit_set_theme') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      if (args.theme !== undefined) raw.theme = args.theme;
      if (args.pattern || args.fontPreset || args.designStyle || args.headerStyle) {
        if (!raw.theme || typeof raw.theme === 'string') {
          raw.theme = { preset: typeof raw.theme === 'string' ? raw.theme : 'midnight' };
        }
        if (args.pattern) raw.theme.pattern = args.pattern;
        if (args.fontPreset) raw.theme.fontPreset = args.fontPreset;
        if (args.designStyle) raw.theme.designStyle = args.designStyle;
        if (args.headerStyle) raw.theme.headerStyle = args.headerStyle;
      }
      if (args.transition) raw.transition = args.transition;
      if (args.master && typeof args.master === 'object') {
        raw.master = { ...(raw.master || {}), ...args.master };
      }
      const res = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      return textResult({ ok: res.ok, filePath: abs, score: res.score, errors: res.errors, warnings: res.warnings });
    }

    if (name === 'showkit_set_team') {
      const abs = path.resolve(args.filePath);
      const raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
      if (Array.isArray(args.team)) raw.team = args.team;
      if (Array.isArray(args.assignments)) {
        args.assignments.forEach((a) => {
          const t = raw.topics?.[a.topicIndex];
          if (!t) return;
          if (typeof a.slideIndex === 'number' && t.slides?.[a.slideIndex]) {
            t.slides[a.slideIndex].speaker = a.speaker;
          } else {
            t.speaker = a.speaker;
          }
        });
      }
      const res = normalizeSpec(raw, { mode: 'repair', applyAutoFixes: true });
      if (res.ok) fs.writeFileSync(abs, JSON.stringify(res.spec, null, 2) + '\n', 'utf8');
      return textResult({ ok: res.ok, filePath: abs, score: res.score, errors: res.errors });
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
  const err = new Error(`Unbekannte Resource-URI: ${uri}`);
  err.rpcCode = -32002;
  throw err;
}

export async function handleRpcMessage(msg) {
  if (Array.isArray(msg)) {
    if (msg.length === 0) {
      return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const responses = (await Promise.all(msg.map((m) => handleRpcMessage(m)))).filter(Boolean);
    return responses.length ? responses : null;
  }
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    const errId = msg && typeof msg === 'object' && msg.id !== undefined ? msg.id : null;
    return { jsonrpc: '2.0', id: errId, error: { code: -32600, message: 'Invalid Request' } };
  }
  const { id, method, params } = msg;
  const isNotification = !Object.prototype.hasOwnProperty.call(msg, 'id') || id === undefined || id === null;

  try {
    if (method === 'initialize') {
      if (isNotification) return null;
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
      return isNotification ? null : { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (method === 'tools/call') {
      if (!params || typeof params.name !== 'string' || !params.name) {
        if (isNotification) return null;
        return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Invalid params: missing tool name' } };
      }
      const result = await handleToolCall(params.name, params.arguments || {});
      return isNotification ? null : { jsonrpc: '2.0', id, result };
    }
    if (method === 'resources/list') {
      return isNotification ? null : { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };
    }
    if (method === 'resources/read') {
      if (!params || typeof params.uri !== 'string' || !params.uri) {
        if (isNotification) return null;
        return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Invalid params: missing resource uri' } };
      }
      const result = handleResourceRead(params.uri);
      return isNotification ? null : { jsonrpc: '2.0', id, result };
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
      error: { code: err?.rpcCode || -32603, message: err?.message || 'Internal error' }
    };
  }
}

function startStdioServer() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  let lineQueue = Promise.resolve();
  rl.on('line', (line) => {
    lineQueue = lineQueue.then(async () => {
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
    }).catch((err) => {
      process.stderr.write('[showkit-mcp] line error: ' + (err?.message || String(err)) + '\n');
    });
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
