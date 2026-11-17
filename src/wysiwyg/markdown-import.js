/**
 * @file markdown-import.js: Zero-dependency Multi-Format-Importer fuer ShowKit
 * (Markdown .md, ShowKit/Daten JSON .json, CSV/TSV .csv und ShowKit HTML .html).
 */

import { DECK_THEMES } from './defaults.js';
import { validateSpec } from '../spec.js';
import { parseDelimitedChartData, parseChartNumber, applyTabularDataToChartCfg } from '../chart-data.js';

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInlineMd(raw) {
  let s = escHtml(raw);
  s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/\*([^*]+)\*/g, '<i>$1</i>');
  return s;
}

function extractLeadingFrontmatter(lines) {
  const meta = {};
  if (!lines.length || lines[0].trim() !== '---') return { meta, rest: lines };
  let end = -1;
  for (let i = 1; i < Math.min(lines.length, 30); i++) {
    if (lines[i].trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) return { meta, rest: lines };
  for (let i = 1; i < end; i++) {
    const m = lines[i].match(/^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/);
    if (m) {
      meta[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
  return { meta, rest: lines.slice(end + 1) };
}

function splitSlideChunks(lines) {
  const chunks = [];
  let cur = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      cur.push(line);
      continue;
    }
    if (!inFence && (trimmed === '---' || trimmed === '***')) {
      if (cur.some((l) => l.trim().length > 0)) {
        chunks.push(cur);
      }
      cur = [];
      continue;
    }
    cur.push(line);
  }
  if (cur.some((l) => l.trim().length > 0)) {
    chunks.push(cur);
  }
  return chunks;
}

function parseSingleSlideChunk(chunkLines, state) {
  const rawChunk = chunkLines.join('\n');
  const notes = [];

  // Extract <!-- ... --> HTML comment speaker notes
  const withoutComments = rawChunk.replace(/<!--([\s\S]*?)-->/g, (_, inner) => {
    const cleaned = String(inner || '').replace(/^\s*(?:notes?|notizen)\s*:\s*/i, '').trim();
    if (cleaned) notes.push(cleaned);
    return '';
  });

  const bodyLines = withoutComments.split('\n');
  const modules = [];
  let slideTitle = '';
  let explicitCentered = false;
  let topicBreakName = null;

  let i = 0;
  while (i < bodyLines.length) {
    const line = bodyLines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    // Speaker notes marker `Notes:` or `???` -> rest of slide goes into notes
    if (/^(?:Notes?|Sprechernotizen)\s*:\s*/i.test(trimmed) || trimmed === '???') {
      const firstPart = trimmed === '???' ? '' : trimmed.replace(/^(?:Notes?|Sprechernotizen)\s*:\s*/i, '').trim();
      const rest = bodyLines.slice(i + 1).map((l) => l.trimEnd()).join('\n').trim();
      const fullNote = [firstPart, rest].filter(Boolean).join('\n').trim();
      if (fullNote) notes.push(fullNote);
      break;
    }

    // Code fence ```lang
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim().toLowerCase() || 'js';
      const codeLines = [];
      i += 1;
      while (i < bodyLines.length && !bodyLines[i].trim().startsWith('```')) {
        codeLines.push(bodyLines[i]);
        i += 1;
      }
      if (i < bodyLines.length) i += 1;
      modules.push({
        type: 'code',
        lang,
        title: `Code (${lang})`,
        lineNumbers: true,
        code: codeLines.join('\n')
      });
      continue;
    }

    // Topic / Cover Heading (# ...)
    const h1Match = trimmed.match(/^#\s+(.+)$/);
    if (h1Match) {
      const text = h1Match[1].trim();
      if (!slideTitle) {
        slideTitle = text;
        explicitCentered = true;
        topicBreakName = text;
      } else {
        modules.push({ type: 'heading', text, level: 1 });
      }
      i += 1;
      continue;
    }

    // Slide Title Heading (## ...)
    const h2Match = trimmed.match(/^##\s+(.+)$/);
    if (h2Match) {
      const text = h2Match[1].trim();
      if (!slideTitle) {
        slideTitle = text;
        explicitCentered = false;
      } else {
        modules.push({ type: 'heading', text, level: 2 });
      }
      i += 1;
      continue;
    }

    // Subheading (### or ####)
    const hSubMatch = trimmed.match(/^(#{3,4})\s+(.+)$/);
    if (hSubMatch) {
      modules.push({
        type: 'heading',
        text: hSubMatch[2].trim(),
        level: hSubMatch[1].length
      });
      i += 1;
      continue;
    }

    // Image ![alt](src)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      modules.push({
        type: 'image',
        alt: imgMatch[1].trim() || 'Bild',
        src: imgMatch[2].trim(),
        caption: imgMatch[1].trim() || '',
        fit: 'contain',
        rounded: true
      });
      i += 1;
      continue;
    }

    // Blockquote > ...
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < bodyLines.length && bodyLines[i].trim().startsWith('>')) {
        quoteLines.push(bodyLines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      modules.push({
        type: 'panel',
        title: 'Zitat / Hinweis',
        modules: [{ type: 'paragraph', html: formatInlineMd(quoteLines.join('<br>')) }]
      });
      continue;
    }

    // Bullet list (- / * / +)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < bodyLines.length && /^[-*+]\s+/.test(bodyLines[i].trim())) {
        items.push(formatInlineMd(bodyLines[i].trim().replace(/^[-*+]\s+/, '')));
        i += 1;
      }
      modules.push({ type: 'list', ordered: false, items });
      continue;
    }

    // Ordered list (1. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < bodyLines.length && /^\d+\.\s+/.test(bodyLines[i].trim())) {
        items.push(formatInlineMd(bodyLines[i].trim().replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      modules.push({ type: 'list', ordered: true, items });
      continue;
    }

    // Plain paragraph (collect adjacent non-block lines)
    const pLines = [];
    while (i < bodyLines.length) {
      const curT = bodyLines[i].trim();
      if (
        !curT
        || curT.startsWith('```')
        || curT.startsWith('#')
        || curT.startsWith('>')
        || /^[-*+]\s+/.test(curT)
        || /^\d+\.\s+/.test(curT)
        || /^!\[[^\]]*\]\([^)]+\)$/.test(curT)
        || /^(?:Notes?|Sprechernotizen)\s*:/i.test(curT)
        || curT === '???'
      ) {
        break;
      }
      pLines.push(curT);
      i += 1;
    }
    if (pLines.length) {
      modules.push({
        type: 'paragraph',
        html: formatInlineMd(pLines.join(' '))
      });
    }
  }

  state.slideCounter += 1;
  const finalTitle = slideTitle || `Folie ${state.slideCounter}`;
  if (!modules.length) {
    modules.push({ type: 'heading', text: finalTitle, level: 2 });
  }

  const slide = {
    title: finalTitle,
    modules
  };
  if (explicitCentered && state.slideCounter === 1) slide.centered = true;
  if (notes.length) slide.notes = notes.join('\n\n');

  return { topicBreakName, slide };
}

function cloneSafe(val) {
  return val == null ? val : JSON.parse(JSON.stringify(val));
}

function buildDeckShell(topics, opts = {}, meta = {}) {
  const themeEntry = DECK_THEMES.find((t) => t.id === (opts.themeId || 'midnight')) || DECK_THEMES[0];
  const fallbackName = topics[0]?.name || topics[0]?.slides?.[0]?.title || 'ShowKit Deck';
  const deckTitle = opts.title || meta.title || fallbackName;
  return {
    brand: meta.brand || `<b>${escHtml(deckTitle)}</b>`,
    menuTitle: meta.menuTitle || 'Inhalt',
    theme: cloneSafe(meta.theme && typeof meta.theme === 'object' ? meta.theme : themeEntry.theme),
    master: cloneSafe(meta.master && typeof meta.master === 'object' ? meta.master : {
      showSlideNumbers: true,
      slideNumberPos: 'bottom-right',
      hideOnTitleSlides: true,
      logoPos: 'top-right'
    }),
    topics
  };
}

function assertValidSpec(spec) {
  const errs = validateSpec(spec);
  if (errs.length) {
    const preview = errs.slice(0, 3).join('; ');
    const more = errs.length > 3 ? ` (+${errs.length - 3} weitere)` : '';
    throw new Error(`Ungueltige ShowKit-Spec: ${preview}${more}`);
  }
  return spec;
}

function buildTabularSlide(headers, rows, opts = {}) {
  const safeHeaders = headers.map((h) => String(h ?? '').trim() || 'Spalte');
  const safeRows = rows.map((r) => safeHeaders.map((_, ci) => String((r && r[ci]) ?? '').trim()));
  const hasNumericData = safeHeaders.length >= 2 && safeRows.some((r) =>
    r.slice(1).some((cell) => isFinite(parseChartNumber(cell)))
  );

  const slideTitle = opts.title || 'Daten-Import';
  const modules = [];
  if (hasNumericData) {
    const kind = safeRows.length >= 6 ? 'line' : 'bar';
    const chartCfg = applyTabularDataToChartCfg(kind, { title: slideTitle }, safeHeaders, safeRows);
    modules.push({
      type: 'table',
      title: 'Datentabelle',
      headers: safeHeaders,
      rows: safeRows,
      _editor: { x: 36, y: 92, w: 432, h: 380 }
    });
    modules.push({
      type: 'chart',
      kind,
      cfg: chartCfg,
      _editor: { x: 492, y: 92, w: 432, h: 380 }
    });
  } else {
    modules.push({
      type: 'table',
      title: slideTitle,
      headers: safeHeaders,
      rows: safeRows,
      _editor: { x: 36, y: 92, w: 888, h: 390 }
    });
  }

  return { title: slideTitle, modules };
}

/**
 * Konvertiert Markdown-Text in eine valide ShowKit deck-spec.json.
 * @param {string} rawMarkdown
 * @param {{ title?: string, themeId?: string }} [opts]
 * @returns {Object} Deck-Spec
 */
export function parseMarkdownToSpec(rawMarkdown, opts = {}) {
  const normalized = String(rawMarkdown ?? '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const { meta, rest } = extractLeadingFrontmatter(lines);
  const chunks = splitSlideChunks(rest);

  const topics = [];
  let currentTopic = null;
  const state = { slideCounter: 0 };

  chunks.forEach((chunk) => {
    const parsed = parseSingleSlideChunk(chunk, state);
    if (parsed.topicBreakName) {
      currentTopic = { name: parsed.topicBreakName, slides: [parsed.slide] };
      topics.push(currentTopic);
    } else {
      if (!currentTopic) {
        currentTopic = { name: opts.title || meta.title || 'Importiertes Deck', slides: [] };
        topics.push(currentTopic);
      }
      currentTopic.slides.push(parsed.slide);
    }
  });

  if (!topics.length) {
    topics.push({
      name: opts.title || meta.title || 'Import',
      slides: [{
        title: opts.title || meta.title || 'Startfolie',
        centered: true,
        modules: [{ type: 'paragraph', html: 'Importiertes Markdown-Deck' }]
      }]
    });
  }

  return buildDeckShell(topics, opts, meta);
}

/**
 * Parst ShowKit Deck-JSON, einzelnes Thema, Folien-Array, Einzelfolie oder flache Daten-Datensaetze.
 * @param {string|Object|Array} rawJson
 * @param {{ title?: string, themeId?: string }} [opts]
 * @returns {Object} Valide ShowKit Deck-Spec
 */
export function parseJsonToSpec(rawJson, opts = {}) {
  let data = rawJson;
  if (typeof rawJson === 'string') {
    const trimmed = rawJson.trim();
    if (!trimmed) throw new Error('JSON-Eingabe ist leer.');
    try {
      data = JSON.parse(trimmed);
    } catch (err) {
      throw new Error('Ungueltiges JSON: ' + (err && err.message ? err.message : String(err)));
    }
  }

  if (!data || typeof data !== 'object') {
    throw new Error('JSON muss ein Objekt (Deck/Thema/Folie) oder ein Array sein.');
  }

  // 1) Vollstaendige ShowKit Deck-Spec ({ topics: [...] })
  if (!Array.isArray(data) && Array.isArray(data.topics)) {
    const cloned = cloneSafe(data);
    const shell = buildDeckShell(cloned.topics, opts, {
      brand: cloned.brand,
      menuTitle: cloned.menuTitle,
      theme: cloned.theme,
      master: cloned.master
    });
    if (cloned.fitDelay != null) shell.fitDelay = cloned.fitDelay;
    return assertValidSpec(shell);
  }

  // 2) Einzelnes ShowKit Thema ({ name, slides: [...] })
  if (!Array.isArray(data) && Array.isArray(data.slides)) {
    const topicName = typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : (opts.title || 'Importiertes Thema');
    const topic = { name: topicName, slides: cloneSafe(data.slides) };
    return assertValidSpec(buildDeckShell([topic], opts));
  }

  // 3) Einzelne ShowKit Folie ({ title?, modules: [...] })
  if (!Array.isArray(data) && Array.isArray(data.modules)) {
    const slide = cloneSafe(data);
    if (!slide.title) slide.title = opts.title || 'Importierte Folie';
    const topic = { name: opts.title || slide.title || 'Importiertes Thema', slides: [slide] };
    return assertValidSpec(buildDeckShell([topic], opts));
  }

  // 4) Array von Folien oder flachen Datenobjekten
  if (Array.isArray(data)) {
    if (!data.length) throw new Error('JSON-Array ist leer.');
    const looksLikeSlides = data.every((item) => item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.modules));
    if (looksLikeSlides) {
      const slides = cloneSafe(data).map((s, idx) => ({
        ...s,
        title: s.title || `Importierte Folie ${idx + 1}`
      }));
      return assertValidSpec(buildDeckShell([{ name: opts.title || 'Importierte Folien', slides }], opts));
    }

    const looksLikeTopics = data.every((item) => item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.slides));
    if (looksLikeTopics) {
      const topics = cloneSafe(data).map((t, idx) => ({
        ...t,
        name: t.name || `Thema ${idx + 1}`
      }));
      return assertValidSpec(buildDeckShell(topics, opts));
    }

    const flatRecords = data.every((item) => item && typeof item === 'object' && !Array.isArray(item));
    if (flatRecords) {
      const headers = [];
      const seen = new Set();
      data.forEach((row) => {
        Object.keys(row).forEach((k) => {
          if (!seen.has(k)) { seen.add(k); headers.push(k); }
        });
      });
      if (!headers.length) throw new Error('JSON-Objekte enthalten keine Felder.');
      const rows = data.map((row) => headers.map((h) => (row[h] == null ? '' : String(row[h]))));
      const slide = buildTabularSlide(headers, rows, opts);
      return assertValidSpec(buildDeckShell([{ name: opts.title || 'JSON-Daten', slides: [slide] }], opts));
    }

    throw new Error('JSON-Array hat weder Folien (`modules`), Themen (`slides`) noch Datensaetze.');
  }

  // 5) Flaches Key-Value JSON-Objekt ({ "Umsatz": 120, ... }) -> KPI/Tabellen-Folie
  const keys = Object.keys(data);
  if (keys.length && keys.every((k) => data[k] == null || ['string', 'number', 'boolean'].includes(typeof data[k]))) {
    const rows = keys.map((k) => [k, data[k] == null ? '' : String(data[k])]);
    const slide = buildTabularSlide(['Feld', 'Wert'], rows, opts);
    return assertValidSpec(buildDeckShell([{ name: opts.title || 'JSON-Daten', slides: [slide] }], opts));
  }

  throw new Error('JSON hat kein gueltiges ShowKit-Schema (`topics`, `slides`, `modules` oder flache Daten).');
}

/**
 * Konvertiert CSV/TSV/Excel-Tabellendaten in eine ShowKit-Datenfolie (Tabelle + Auto-Diagramm).
 * @param {string} rawCsv
 * @param {{ title?: string, themeId?: string }} [opts]
 * @returns {Object} Valide ShowKit Deck-Spec
 */
export function parseCsvToSpec(rawCsv, opts = {}) {
  const parsed = parseDelimitedChartData(rawCsv);
  if (!parsed.rows.length || !parsed.headers.length) {
    throw new Error('CSV/TSV enthaelt keine verwertbaren Tabellenzeilen.');
  }
  const slide = buildTabularSlide(parsed.headers, parsed.rows, {
    title: opts.title || 'CSV-Daten'
  });
  return assertValidSpec(buildDeckShell([{ name: opts.title || 'CSV-Daten', slides: [slide] }], opts));
}

function extractBracketBalancedJson(text, markerRegex) {
  const m = text.match(markerRegex);
  if (!m || m.index == null) return null;
  let i = m.index + m[0].length;
  while (i < text.length && /\s/.test(text[i])) i += 1;
  const open = text[i];
  if (open !== '{' && open !== '[') return null;
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inStr = false;
  let escape = false;
  for (let pos = i; pos < text.length; pos++) {
    const ch = text[pos];
    if (inStr) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        return text.slice(i, pos + 1);
      }
    }
  }
  return null;
}

function decodeHtmlEntitiesBasic(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, '\'');
}

function stripHtmlTags(html) {
  return decodeHtmlEntitiesBasic(String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

/**
 * Re-importiert exportierte ShowKit-HTML-Dateien (`window.SHOWKIT_SPEC`) oder einfache HTML-<section>-Decks.
 * @param {string} rawHtml
 * @param {{ title?: string, themeId?: string }} [opts]
 * @returns {Object} Valide ShowKit Deck-Spec
 */
export function parseHtmlToSpec(rawHtml, opts = {}) {
  const html = String(rawHtml ?? '');
  if (!html.trim()) throw new Error('HTML-Eingabe ist leer.');

  // 1) Lossless ShowKit HTML Re-Import (`window.SHOWKIT_SPEC = {...};`)
  const specSlice = extractBracketBalancedJson(html, /window\.SHOWKIT_SPEC\s*=\s*/);
  if (specSlice) {
    return parseJsonToSpec(specSlice, opts);
  }

  // 2) Generisches HTML (<section>-Folien oder Hauptinhalt)
  const sections = [];
  const secRe = /<section\b[^>]*>([\s\S]*?)<\/section>/gi;
  let sm;
  while ((sm = secRe.exec(html)) !== null) {
    if (sm[1] && sm[1].trim()) sections.push(sm[1]);
  }
  if (!sections.length) {
    const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    const cleanedBody = (bodyMatch ? bodyMatch[1] : html)
      .replace(/<(?:script|style)\b[\s\S]*?<\/(?:script|style)>/gi, '');
    if (stripHtmlTags(cleanedBody)) sections.push(cleanedBody);
  }

  const slides = [];
  sections.forEach((secHtml, idx) => {
    const modules = [];
    let slideTitle = '';
    const blockRe = /<(h[1-4]|p|li|pre)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let bm;
    while ((bm = blockRe.exec(secHtml)) !== null) {
      const tag = bm[1].toLowerCase();
      const text = stripHtmlTags(bm[2]);
      if (!text) continue;
      if (tag.startsWith('h')) {
        const level = Number(tag.slice(1)) || 2;
        if (!slideTitle && level <= 2) slideTitle = text;
        else modules.push({ type: 'heading', text, level });
      } else if (tag === 'pre') {
        const rawCode = decodeHtmlEntitiesBasic(bm[2].replace(/<[^>]+>/g, '')).trim();
        if (rawCode) modules.push({ type: 'code', lang: 'txt', title: 'Code', lineNumbers: true, code: rawCode });
      } else if (tag === 'li') {
        const prev = modules[modules.length - 1];
        if (prev && prev.type === 'list' && !prev.ordered) prev.items.push(escHtml(text));
        else modules.push({ type: 'list', ordered: false, items: [escHtml(text)] });
      } else {
        modules.push({ type: 'paragraph', html: escHtml(text) });
      }
    }
    if (!modules.length) {
      const fallbackText = stripHtmlTags(secHtml);
      if (fallbackText) modules.push({ type: 'paragraph', html: escHtml(fallbackText) });
    }
    if (modules.length || slideTitle) {
      slides.push({
        title: slideTitle || `Folie ${idx + 1}`,
        modules: modules.length ? modules : [{ type: 'heading', text: slideTitle, level: 2 }]
      });
    }
  });

  if (!slides.length) {
    throw new Error('Keine ShowKit-Spec oder HTML-Inhalte erkannt.');
  }

  return assertValidSpec(buildDeckShell([{ name: opts.title || 'HTML-Import', slides }], opts));
}

/**
 * Erkennt das Importformat anhand Dateiendung oder Inhalt.
 * @param {string} rawText
 * @param {string} [filename]
 * @returns {'json'|'csv'|'html'|'markdown'}
 */
export function detectImportFormat(rawText, filename = '') {
  const lower = String(filename || '').trim().toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'csv';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) return 'markdown';

  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return 'markdown';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';
  if (/window\.SHOWKIT_SPEC\s*=/.test(trimmed) || /^(?:<!doctype\s+html|<html\b|<section\b)/i.test(trimmed)) {
    return 'html';
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) {
    const first = lines[0];
    if (!/^(?:#|---|>|\*\*\*|```|[-*+]\s|\d+\.\s)/.test(first)) {
      for (const sep of ['\t', ';', ',']) {
        const c0 = first.split(sep).length;
        const c1 = lines[1].split(sep).length;
        if (c0 >= 2 && c0 === c1) return 'csv';
      }
    }
  }
  return 'markdown';
}

const FORMAT_LABELS = {
  json: 'JSON',
  markdown: 'Markdown',
  csv: 'CSV/TSV',
  html: 'HTML'
};

/**
 * Einheitlicher Multi-Format-Importer fuer ShowKit (.json, .md, .csv/.tsv, .html).
 * @param {string} rawText
 * @param {{ format?: 'auto'|'json'|'markdown'|'csv'|'html', filename?: string, title?: string, themeId?: string }} [opts]
 */
export function parseImportSource(rawText, opts = {}) {
  const requested = opts.format || 'auto';
  const format = requested === 'auto'
    ? detectImportFormat(rawText, opts.filename)
    : requested;
  const text = String(rawText ?? '');
  if (!text.trim()) {
    return {
      ok: false,
      format,
      error: 'Inhalt einfuegen oder Datei (.json, .md, .csv, .html) auswaehlen.'
    };
  }
  try {
    let spec;
    if (format === 'json') spec = parseJsonToSpec(text, opts);
    else if (format === 'csv') spec = parseCsvToSpec(text, opts);
    else if (format === 'html') spec = parseHtmlToSpec(text, opts);
    else spec = parseMarkdownToSpec(text, opts);

    const topicCount = spec.topics.length;
    const slideCount = spec.topics.reduce((a, t) => a + (t.slides?.length || 0), 0);
    const label = FORMAT_LABELS[format] || format;
    return {
      ok: true,
      format,
      label,
      spec,
      topicCount,
      slideCount,
      summary: `Erkannt (${label}): ${topicCount} Themen, ${slideCount} Folien.`
    };
  } catch (err) {
    return {
      ok: false,
      format,
      label: FORMAT_LABELS[format] || format,
      error: err && err.message ? err.message : String(err)
    };
  }
}
