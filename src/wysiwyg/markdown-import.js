/**
 * @file markdown-import.js: Zero-dependency Markdown-to-ShowKit-Spec Parser.
 * Konvertiert durch `---` getrennte Markdown-Folien, Ueberschriften, Listen,
 * Code-Bloecke (inkl. Syntax-Highlighting im `code`-Modul), Zitate, Bilder und
 * `<!-- notes: ... -->` / `Notes:` Sprechernotizen in eine valide ShowKit deck-spec.json.
 */

import { DECK_THEMES } from './defaults.js';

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

  const themeEntry = DECK_THEMES.find((t) => t.id === (opts.themeId || 'midnight')) || DECK_THEMES[0];
  const deckTitle = opts.title || meta.title || topics[0].name || 'ShowKit Deck';

  return {
    brand: meta.brand || `<b>${escHtml(deckTitle)}</b>`,
    menuTitle: 'Inhalt',
    theme: JSON.parse(JSON.stringify(themeEntry.theme)),
    master: {
      showSlideNumbers: true,
      slideNumberPos: 'bottom-right',
      hideOnTitleSlides: true,
      logoPos: 'top-right'
    },
    topics
  };
}
