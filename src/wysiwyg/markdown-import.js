/**
 * @file markdown-import.js: Zero-dependency Multi-Format-Importer fuer ShowKit
 * (Markdown .md inkl. Marp/Reveal.js/Obsidian, LLM-JSON & Code-Fences mit Auto-Repair,
 * CSV/TSV .csv, ShowKit HTML .html sowie Direct-to-Slide Modul- & Bildergalerie-Builder).
 */

import { DECK_THEMES } from './defaults.js';
import { validateSpec } from '../spec.js';
import { parseDelimitedChartData, parseChartNumber, applyTabularDataToChartCfg } from '../chart-data.js';
import { normalizeSpec as repairLlmSpec } from '../sdk/repair.js';
import { clampBoxToStage, STAGE_W, STAGE_H } from '../sdk/layouts.js';

const VALID_TRANSITIONS = new Set(['slide', 'fade', 'zoom', 'none']);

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
  for (let i = 1; i < Math.min(lines.length, 40); i++) {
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
    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextBlank = i === lines.length - 1 || !lines[i + 1].trim();
    const isRevealVertical = trimmed === '===' || (trimmed === '--' && prevBlank && nextBlank);
    if (!inFence && (trimmed === '---' || trimmed === '***' || isRevealVertical)) {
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

function splitPipeRow(line) {
  const stripped = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return stripped.split('|').map((c) => c.trim());
}

function isMarkdownTableSeparator(line) {
  const t = line.trim();
  if (!t.includes('|') || !t.includes('-')) return false;
  const cells = splitPipeRow(t);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseSingleSlideChunk(chunkLines, state) {
  const rawChunk = chunkLines.join('\n');
  const notes = [];
  let forceCentered = false;
  let slideTransition = '';
  let slideFooter = '';

  // Extract <!-- ... --> HTML comments: distinguish Marp/Reveal directives from speaker notes
  const withoutComments = rawChunk.replace(/<!--([\s\S]*?)-->/g, (_, inner) => {
    const rawInner = String(inner || '').trim();
    if (!rawInner) return '';

    // Explicit note prefix always wins as speaker note
    if (/^(?:notes?|notizen|sprecher(?:notizen)?)\s*:/i.test(rawInner)) {
      const cleaned = rawInner.replace(/^(?:notes?|notizen|sprecher(?:notizen)?)\s*:\s*/i, '').trim();
      if (cleaned) notes.push(cleaned);
      return '';
    }

    // Marp / Reveal directives (e.g. _class: lead, _transition: fade, _paginate: false, _footer: ...)
    const dirLines = rawInner.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const allDirectives = dirLines.length > 0 && dirLines.every((l) =>
      /^_?(?:class|theme|paginate|backgroundColor|backgroundImage|color|header|footer|transition|marp|style|size)\s*:/i.test(l)
    );
    if (allDirectives) {
      dirLines.forEach((l) => {
        const dm = l.match(/^_?([a-zA-Z]+)\s*:\s*(.+)$/);
        if (!dm) return;
        const key = dm[1].toLowerCase();
        const val = dm[2].trim().replace(/^["']|["']$/g, '');
        if (key === 'class' && /\b(?:lead|title|invert|hero|center)\b/i.test(val)) {
          forceCentered = true;
        } else if (key === 'transition' && VALID_TRANSITIONS.has(val.toLowerCase())) {
          slideTransition = val.toLowerCase();
        } else if (key === 'footer' && val) {
          slideFooter = val;
        }
      });
      return '';
    }

    notes.push(rawInner);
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

    // Speaker notes marker `Notes:` or `Note:` or `???` -> rest of slide goes into notes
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

    // Markdown Pipe Table (| A | B | \n |---|---| \n | 1 | 2 |)
    if (trimmed.includes('|') && i + 1 < bodyLines.length && isMarkdownTableSeparator(bodyLines[i + 1])) {
      const headers = splitPipeRow(trimmed);
      i += 2;
      const rows = [];
      while (i < bodyLines.length && bodyLines[i].trim().includes('|') && !bodyLines[i].trim().startsWith('#')) {
        const rowCells = splitPipeRow(bodyLines[i]);
        while (rowCells.length < headers.length) rowCells.push('');
        rows.push(rowCells.slice(0, headers.length));
        i += 1;
      }
      modules.push({
        type: 'table',
        headers,
        rows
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

    // Image ![alt](src) (supports Marp sizing like ![w:400 alt](url))
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
    if (imgMatch) {
      const rawAlt = imgMatch[1].replace(/\b(?:w|h|width|height|bg|left|right|fit)\s*:\s*\S+/gi, '').trim();
      modules.push({
        type: 'image',
        alt: rawAlt || 'Bild',
        src: imgMatch[2].trim(),
        caption: rawAlt || '',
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
        modules: [{ type: 'paragraph', html: quoteLines.map(formatInlineMd).join('<br>') }]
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
        || (curT.includes('|') && i + 1 < bodyLines.length && isMarkdownTableSeparator(bodyLines[i + 1]))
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

  if (slideFooter) {
    modules.push({ type: 'foot', html: formatInlineMd(slideFooter) });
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
  if (forceCentered || (explicitCentered && state.slideCounter === 1)) slide.centered = true;
  if (slideTransition) slide.transition = slideTransition;
  if (notes.length) slide.notes = notes.join('\n\n');

  return { topicBreakName, slide };
}

function cloneSafe(val) {
  return val == null ? val : JSON.parse(JSON.stringify(val));
}

function resolveFrontmatterTheme(meta, opts) {
  if (meta.theme && typeof meta.theme === 'object') return cloneSafe(meta.theme);
  const rawId = String(opts.themeId || meta.theme || 'midnight').trim().toLowerCase();
  const aliasMap = {
    default: 'arctic',
    gaia: 'nordic',
    paper: 'nordic',
    uncover: 'arctic',
    light: 'arctic',
    dark: 'midnight'
  };
  const lookup = aliasMap[rawId] || rawId;
  const found = DECK_THEMES.find((t) => t.id === lookup) || DECK_THEMES[0];
  return cloneSafe(found.theme);
}

function buildDeckShell(topics, opts = {}, meta = {}) {
  const fallbackName = topics[0]?.name || topics[0]?.slides?.[0]?.title || 'ShowKit Deck';
  const deckTitle = opts.title || meta.title || fallbackName;
  const master = cloneSafe(meta.master && typeof meta.master === 'object' ? meta.master : {
    showSlideNumbers: meta.paginate === 'false' ? false : true,
    slideNumberPos: 'bottom-right',
    hideOnTitleSlides: true,
    logoPos: 'top-right'
  });
  if (meta.footer && !master.footerText) master.footerText = String(meta.footer);
  if (meta.logo && !master.logoSrc) master.logoSrc = String(meta.logo);

  const shell = {
    brand: meta.brand || `<b>${escHtml(deckTitle)}</b>`,
    menuTitle: meta.menuTitle || 'Inhalt',
    theme: resolveFrontmatterTheme(meta, opts),
    master,
    topics
  };
  if (typeof meta.transition === 'string' && VALID_TRANSITIONS.has(meta.transition.toLowerCase())) {
    shell.transition = meta.transition.toLowerCase();
  }
  return shell;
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
 * Konvertiert Markdown-Text (inkl. Marp, Reveal.js & Obsidian Slides) in eine valide ShowKit deck-spec.json.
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
 * Extrahiert einen JSON-Block aus rohem LLM-Text (z. B. ```json ... ``` Codeblock)
 * und entfernt harmlose Trailing Commas.
 * @param {string} rawText
 * @returns {{ jsonText: string, fromFence: boolean }}
 */
export function extractJsonFromText(rawText) {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return { jsonText: '', fromFence: false };

  // Explicit ```json / ```jsonc fence
  const jsonFence = trimmed.match(/```(?:jsonc?|javascript|js)?\s*\r?\n([\s\S]*?)```/i);
  if (jsonFence) {
    const inner = jsonFence[1].trim();
    if (inner.startsWith('{') || inner.startsWith('[')) {
      return { jsonText: inner, fromFence: true };
    }
  }
  return { jsonText: trimmed, fromFence: false };
}

function parseJsonLenient(rawText) {
  const { jsonText, fromFence } = extractJsonFromText(rawText);
  if (!jsonText) throw new Error('JSON-Eingabe ist leer.');
  try {
    return { data: JSON.parse(jsonText), fromFence, strippedTrailingCommas: false };
  } catch (err) {
    // Attempt forgiving parse: strip trailing commas before } or ]
    const cleaned = jsonText.replace(/,\s*([}\]])/g, '$1');
    if (cleaned !== jsonText) {
      try {
        return { data: JSON.parse(cleaned), fromFence, strippedTrailingCommas: true };
      } catch (_) {}
    }
    throw new Error('Ungueltiges JSON: ' + (err && err.message ? err.message : String(err)));
  }
}

function looksLikeSingleModule(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  if (typeof obj.type === 'string' && obj.type.trim().length > 0) return true;
  if (typeof obj.kind === 'string' && obj.cfg && typeof obj.cfg === 'object') return true;
  return false;
}

function repairOrValidateSpec(candidate, opts = {}) {
  const repaired = repairLlmSpec(candidate, {
    mode: 'repair',
    applyAutoFixes: opts.applyAutoFixes !== false
  });
  if (repaired.ok) {
    return { spec: repaired.spec, repairs: repaired.repairs || [] };
  }
  assertValidSpec(repaired.spec);
  return { spec: repaired.spec, repairs: repaired.repairs || [] };
}

function parseJsonDetailed(rawJson, opts = {}) {
  let data = rawJson;
  const extraRepairs = [];

  if (typeof rawJson === 'string') {
    const parsed = parseJsonLenient(rawJson);
    data = parsed.data;
    if (parsed.fromFence) {
      extraRepairs.push({ path: '$', action: 'JSON aus Markdown-Codeblock extrahiert' });
    }
    if (parsed.strippedTrailingCommas) {
      extraRepairs.push({ path: '$', action: 'Trailing Commas aus JSON entfernt' });
    }
  }

  if (!data || typeof data !== 'object') {
    throw new Error('JSON muss ein Objekt (Deck/Thema/Folie/Modul) oder ein Array sein.');
  }

  // 1) Vollstaendige ShowKit Deck-Spec ({ topics: [...] })
  if (!Array.isArray(data) && Array.isArray(data.topics)) {
    const cloned = cloneSafe(data);
    const shell = buildDeckShell(cloned.topics, opts, {
      brand: cloned.brand,
      menuTitle: cloned.menuTitle,
      theme: cloned.theme,
      master: cloned.master,
      transition: cloned.transition
    });
    if (cloned.fitDelay != null) shell.fitDelay = cloned.fitDelay;
    const out = repairOrValidateSpec(shell, opts);
    return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
  }

  // 2) Einzelnes ShowKit Thema ({ name, slides: [...] })
  if (!Array.isArray(data) && Array.isArray(data.slides)) {
    const topicName = typeof data.name === 'string' && data.name.trim()
      ? data.name.trim()
      : (opts.title || 'Importiertes Thema');
    const topic = { name: topicName, slides: cloneSafe(data.slides) };
    const out = repairOrValidateSpec(buildDeckShell([topic], opts), opts);
    return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
  }

  // 3) Einzelne ShowKit Folie ({ title?, modules: [...] })
  if (!Array.isArray(data) && Array.isArray(data.modules)) {
    const slide = cloneSafe(data);
    if (!slide.title) slide.title = opts.title || 'Importierte Folie';
    const topic = { name: opts.title || slide.title || 'Importiertes Thema', slides: [slide] };
    const out = repairOrValidateSpec(buildDeckShell([topic], opts), opts);
    return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
  }

  // 3b) Einzelnes ShowKit- oder LLM-Modul ({ type: "barchart" | "kpis" | "bullets" | ... })
  if (!Array.isArray(data) && looksLikeSingleModule(data)) {
    const mod = cloneSafe(data);
    if (!mod.type && mod.kind) mod.type = 'chart';
    const slideTitle = opts.title || mod.title || 'Importiertes Modul';
    const topic = { name: slideTitle, slides: [{ title: slideTitle, modules: [mod] }] };
    const out = repairOrValidateSpec(buildDeckShell([topic], opts), opts);
    return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
  }

  // 4) Array von Folien, Themen, Modulen oder flachen Datenobjekten
  if (Array.isArray(data)) {
    if (!data.length) throw new Error('JSON-Array ist leer.');
    const looksLikeSlides = data.every((item) => item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.modules));
    if (looksLikeSlides) {
      const slides = cloneSafe(data).map((s, idx) => ({
        ...s,
        title: s.title || `Importierte Folie ${idx + 1}`
      }));
      const out = repairOrValidateSpec(buildDeckShell([{ name: opts.title || 'Importierte Folien', slides }], opts), opts);
      return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
    }

    const looksLikeTopics = data.every((item) => item && typeof item === 'object' && !Array.isArray(item) && Array.isArray(item.slides));
    if (looksLikeTopics) {
      const topics = cloneSafe(data).map((t, idx) => ({
        ...t,
        name: t.name || `Thema ${idx + 1}`
      }));
      const out = repairOrValidateSpec(buildDeckShell(topics, opts), opts);
      return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
    }

    const looksLikeModules = data.every((item) => looksLikeSingleModule(item));
    if (looksLikeModules) {
      const mods = cloneSafe(data).map((m) => (!m.type && m.kind ? { ...m, type: 'chart' } : m));
      const slideTitle = opts.title || 'Importierte Module';
      const out = repairOrValidateSpec(buildDeckShell([{ name: slideTitle, slides: [{ title: slideTitle, modules: mods }] }], opts), opts);
      return { spec: out.spec, repairs: [...extraRepairs, ...out.repairs] };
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
      return {
        spec: assertValidSpec(buildDeckShell([{ name: opts.title || 'JSON-Daten', slides: [slide] }], opts)),
        repairs: extraRepairs
      };
    }

    throw new Error('JSON-Array hat weder Folien (`modules`), Themen (`slides`), Module (`type`) noch Datensaetze.');
  }

  // 5) Flaches Key-Value JSON-Objekt ({ "Umsatz": 120, ... }) -> KPI/Tabellen-Folie
  const keys = Object.keys(data);
  if (keys.length && keys.every((k) => data[k] == null || ['string', 'number', 'boolean'].includes(typeof data[k]))) {
    const rows = keys.map((k) => [k, data[k] == null ? '' : String(data[k])]);
    const slide = buildTabularSlide(['Feld', 'Wert'], rows, opts);
    return {
      spec: assertValidSpec(buildDeckShell([{ name: opts.title || 'JSON-Daten', slides: [slide] }], opts)),
      repairs: extraRepairs
    };
  }

  throw new Error('JSON hat kein gueltiges ShowKit-Schema (`topics`, `slides`, `modules`, `type` oder flache Daten).');
}

/**
 * Parst ShowKit Deck-JSON, einzelnes Thema, Folien-Array, Einzelfolie, Einzel-Modul (inkl. LLM-Auto-Repair & ```json```-Codebloecke) oder flache Datensaetze.
 * @param {string|Object|Array} rawJson
 * @param {{ title?: string, themeId?: string }} [opts]
 * @returns {Object} Valide ShowKit Deck-Spec
 */
export function parseJsonToSpec(rawJson, opts = {}) {
  return parseJsonDetailed(rawJson, opts).spec;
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
 * Erkennt das Importformat anhand Dateiendung oder Inhalt (inkl. LLM-```json```-Codebloecke).
 * @param {string} rawText
 * @param {string} [filename]
 * @returns {'json'|'csv'|'html'|'markdown'|'xlsx'|'pptx'}
 */
export function detectImportFormat(rawText, filename = '') {
  const lower = String(filename || '').trim().toLowerCase();
  if (lower.endsWith('.xlsx')) return 'xlsx';
  if (lower.endsWith('.pptx')) return 'pptx';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) return 'csv';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.md') || lower.endsWith('.markdown') || lower.endsWith('.txt')) return 'markdown';

  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) return 'markdown';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return 'json';

  // LLM-Antwort mit ```json ... ``` Codeblock (ohne Multi-Slide-Markdown-Struktur)
  const hasMarkdownSlides = /(?:^|\n)(?:---|\*\*\*|===)\s*(?:\n|$)/.test(trimmed) || /(?:^|\n)#{1,2}\s+\S/.test(trimmed);
  if (!hasMarkdownSlides) {
    const fenced = extractJsonFromText(trimmed);
    if (fenced.fromFence) return 'json';
  }

  if (/window\.SHOWKIT_SPEC\s*=/.test(trimmed) || /^(?:<!doctype\s+html|<html\b|<section\b)/i.test(trimmed)) {
    return 'html';
  }

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2) {
    const first = lines[0];
    if (!/^(?:#|---|>|\*\*\*|===|```|[-*+]\s|\d+\.\s|\|)/.test(first)) {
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
  html: 'HTML',
  xlsx: 'Excel (.xlsx)',
  pptx: 'PowerPoint (.pptx)'
};

/**
 * Extrahiert platzierbare Module aus einer importierten Deck-Spec fuer den direkten
 * Einfuege-Modus "Auf aktuelle Folie (als Modul)" mit sauberer Positionierung.
 * @param {Object} spec
 * @param {{ maxModules?: number, allSlides?: boolean, offsetX?: number, offsetY?: number }} [opts]
 * @returns {Array<Object>}
 */
export function extractModulesFromImport(spec, opts = {}) {
  if (!spec || typeof spec !== 'object') return [];
  const maxModules = typeof opts.maxModules === 'number' && opts.maxModules > 0 ? opts.maxModules : 12;
  const collected = [];
  const topics = Array.isArray(spec.topics) ? spec.topics : [];

  for (const t of topics) {
    const slides = Array.isArray(t?.slides) ? t.slides : [];
    for (const s of slides) {
      const mods = Array.isArray(s?.modules) ? s.modules : [];
      for (const m of mods) {
        if (!m || typeof m !== 'object') continue;
        const copy = cloneSafe(m);
        if (copy._editor && typeof copy._editor === 'object') {
          delete copy._editor.groupId;
        }
        collected.push(copy);
        if (collected.length >= maxModules) break;
      }
      if (!opts.allSlides && collected.length > 0) break;
      if (collected.length >= maxModules) break;
    }
    if (!opts.allSlides && collected.length > 0) break;
    if (collected.length >= maxModules) break;
  }

  const allHaveBoxes = collected.length > 0 && collected.every(
    (m) => m._editor && typeof m._editor.x === 'number' && typeof m._editor.w === 'number'
  );
  const dx = Number(opts.offsetX) || 0;
  const dy = Number(opts.offsetY) || 0;

  if (allHaveBoxes) {
    return collected.map((m) => ({
      ...m,
      _editor: clampBoxToStage({
        x: m._editor.x + dx,
        y: m._editor.y + dy,
        w: m._editor.w,
        h: m._editor.h
      })
    }));
  }

  // Sauberes Auto-Raster / Stapel-Layout fuer Module ohne explizite Koordinaten
  const count = collected.length;
  if (count === 1) {
    const m = collected[0];
    const h = ['chart', 'table', 'image', 'code', 'pricing', 'funnel', 'compare', 'timeline'].includes(m.type) ? 340 : 180;
    return [{ ...m, _editor: clampBoxToStage({ x: 60 + dx, y: 100 + dy, w: 840, h }) }];
  }
  if (count === 2) {
    return collected.map((m, idx) => ({
      ...m,
      _editor: clampBoxToStage({
        x: (idx === 0 ? 40 : 492) + dx,
        y: 96 + dy,
        w: 428,
        h: 360
      })
    }));
  }
  const cols = 2;
  const rows = Math.ceil(count / cols);
  const cellW = 428;
  const gapX = 24;
  const gapY = 16;
  const availH = Math.max(160, STAGE_H - 130 - gapY * (rows - 1));
  const cellH = Math.max(96, Math.min(200, Math.floor(availH / rows)));
  return collected.map((m, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      ...m,
      _editor: clampBoxToStage({
        x: 40 + col * (cellW + gapX) + dx,
        y: 92 + row * (cellH + gapY) + dy,
        w: cellW,
        h: cellH
      })
    };
  });
}

/**
 * Erzeugt ein ueberlappungsfreies Bildergalerie-Layout fuer den Multi-Image-Import
 * auf die aktuelle Folie (1, 2, 3, 4 oder N Bilder im Raster auf 960x540).
 * @param {Array<{ src: string, alt?: string, caption?: string, filename?: string }>} images
 * @returns {Array<Object>}
 */
export function buildImageGalleryModules(images) {
  const list = (Array.isArray(images) ? images : []).filter((img) => img && typeof img.src === 'string' && img.src.trim());
  if (!list.length) return [];

  const toTitle = (img, idx) => {
    if (img.caption) return String(img.caption);
    if (img.alt) return String(img.alt);
    if (img.filename) return String(img.filename).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    return `Bild ${idx + 1}`;
  };

  const count = list.length;
  const cols = count === 1 ? 1 : count === 3 ? 3 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  const padX = 40;
  const padTop = 88;
  const padBottom = 36;
  const gapX = 18;
  const gapY = 16;
  const cellW = Math.floor((STAGE_W - padX * 2 - gapX * (cols - 1)) / cols);
  const cellH = Math.max(110, Math.floor((STAGE_H - padTop - padBottom - gapY * (rows - 1)) / rows));

  return list.map((img, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const label = toTitle(img, idx);
    return {
      type: 'image',
      src: img.src.trim(),
      alt: label,
      caption: count <= 6 ? label : '',
      fit: 'contain',
      rounded: true,
      _editor: clampBoxToStage({
        x: padX + col * (cellW + gapX),
        y: padTop + row * (cellH + gapY),
        w: cellW,
        h: cellH
      })
    };
  });
}

/**
 * Erzeugt pro Bild eine eigene ShowKit-Folie (Multi-Image-Import Modus "1 Bild pro Folie").
 * @param {Array<{ src: string, alt?: string, caption?: string, filename?: string }>} images
 * @returns {Array<Object>}
 */
export function buildImageSlides(images) {
  const list = (Array.isArray(images) ? images : []).filter((img) => img && typeof img.src === 'string' && img.src.trim());
  return list.map((img, idx) => {
    const label = img.caption || img.alt || (img.filename ? String(img.filename).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() : '') || `Bild ${idx + 1}`;
    return {
      title: label,
      modules: [
        {
          type: 'image',
          src: img.src.trim(),
          alt: label,
          caption: label,
          fit: 'contain',
          rounded: true,
          _editor: { x: 48, y: 84, w: 864, h: 410 }
        }
      ]
    };
  });
}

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
      error: 'Inhalt einfuegen oder Datei (.json, .md, .csv, .html, .xlsx, .pptx) auswaehlen.'
    };
  }
  try {
    let spec;
    let repairs = [];
    if (format === 'json') {
      const detailed = parseJsonDetailed(text, opts);
      spec = detailed.spec;
      repairs = detailed.repairs;
    } else if (format === 'csv') {
      spec = parseCsvToSpec(text, opts);
    } else if (format === 'html') {
      spec = parseHtmlToSpec(text, opts);
    } else if (format === 'xlsx' || format === 'pptx') {
      throw new Error(`Direkt-Import für .${format}-Dateien wird in parseImportSource nicht unterstützt; bitte den Datei-Import-Dialog verwenden.`);
    } else {
      spec = parseMarkdownToSpec(text, opts);
    }

    const topicCount = spec.topics.length;
    const slideCount = spec.topics.reduce((a, t) => a + (t.slides?.length || 0), 0);
    const moduleCount = extractModulesFromImport(spec).length;
    const label = FORMAT_LABELS[format] || format;
    const repairSuffix = repairs.length ? ` (${repairs.length} Auto-Repairs)` : '';
    return {
      ok: true,
      format,
      label,
      spec,
      repairs,
      topicCount,
      slideCount,
      moduleCount,
      summary: `Erkannt (${label}): ${topicCount} Themen, ${slideCount} Folien${repairSuffix}.`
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
