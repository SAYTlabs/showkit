/**
 * @file dom.js: minimale DOM- und Format-Helfer (zero-dependency, Browser + Node-Mock).
 */

/**
 * Erzeugt ein HTML-Element, setzt optional Klasse(n) und innerHTML.
 * cls darf mehrere, durch Leerzeichen getrennte Klassen enthalten.
 * @param {string} tag
 * @param {string} [cls]
 * @param {string} [html]
 * @returns {HTMLElement}
 */
export function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) String(cls).split(/\s+/).filter(Boolean).forEach((c) => d.classList.add(c));
  if (html != null) d.innerHTML = html;
  return d;
}

/**
 * Erzeugt ein SVG-Element (korrekter Namespace) und setzt Attribute.
 * @param {string} tag
 * @param {Record<string, string|number>} [attrs]
 * @returns {SVGElement}
 */
export function S(tag, attrs) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) {
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  }
  return e;
}

/**
 * Formatiert eine Zahl deutsch Tausender-/Dezimal-getrennt.
 * Liefert bei fehlenden/unendlichen Werten einen Gedankenstrich zurueck.
 * @param {number|null|undefined} v
 * @param {number} [dec] Dezimalstellen (default 0)
 * @returns {string}
 */
export function nf(v, dec = 0) {
  if (v == null || !isFinite(v)) return '\u2013';
  const d = Math.max(0, dec | 0);
  return Number(v).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/**
 * Anteil a an b in Prozent.
 * @param {number} a
 * @param {number} b
 * @returns {number|null} null, wenn nicht berechenbar
 */
export function pct(a, b) {
  if (!isFinite(a) || !isFinite(b) || !b) return null;
  return (a / b) * 100;
}

/**
 * Delta-Chip (HTML-String): vergleicht a mit b, Prozent veraendert.
 * @param {number} a aktueller Wert
 * @param {number} b Vergleichswert (Vorperiode)
 * @param {boolean} [invert] true: Steigerung rot statt gruen (z. B. bei Kosten)
 * @returns {string} HTML
 */
export function chip(a, b, invert = false) {
  const ok = isFinite(a) && isFinite(b) && b !== 0;
  if (!ok) return '<span class="chip mut">\u2013</span>';
  const rel = ((a - b) / Math.abs(b)) * 100;
  const up = rel >= 0;
  const good = invert ? !up : up;
  const arrow = up ? '\u25B2' : '\u25BC';
  const sign = up ? '+' : '';
  const txt = rel.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return '<span class="chip ' + (good ? 'up' : 'down') + '">' + arrow + ' ' + sign + txt + ' %</span>';
}

function escMdHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInlineMarkdown(raw) {
  const codeTokens = [];
  let text = escMdHtml(raw).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeTokens.push('<code class="md-inline-code">' + code + '</code>') - 1;
    return '\u0000CODE' + idx + '\u0000';
  });

  // Allow safe <mark>...</mark> or ==highlight==
  text = text.replace(/&lt;mark&gt;([\s\S]*?)&lt;\/mark&gt;/gi, '<mark class="md-mark">$1</mark>');
  text = text.replace(/==([^=\n]+)==/g, '<mark class="md-mark">$1</mark>');

  // Links [label](https://...)
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="md-link" href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Stage cues like [⏱ Pause] or [👉 Klick]
  text = text.replace(/\[((?:⏱|👉|🎙|💡|⚠|Pause|Klick|Folie|Demo)[^\]]*)\]/gi, '<span class="md-cue">[$1]</span>');

  // Bold + Italic, Bold, Italic, Strikethrough
  text = text.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');

  return text.replace(/\u0000CODE(\d+)\u0000/g, (_, i) => codeTokens[Number(i)] || '');
}

/**
 * Rendert Sprechernotizen im Markdown-Format als sicheres, strukturiertes HTML
 * (fuer Editor-Vorschau, Referentenansicht und Praesentationsmodus).
 * @param {string} md
 * @returns {string} HTML-String
 */
export function renderNotesMarkdown(md) {
  const src = String(md ?? '').replace(/\r\n/g, '\n').trim();
  if (!src) return '';

  const lines = src.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Code block ```
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(escMdHtml(lines[i]));
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push('<pre class="md-code-block"><code>' + codeLines.join('\n') + '</code></pre>');
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr class="md-hr">');
      i += 1;
      continue;
    }

    // Headings # .. ####
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      out.push('<h' + lvl + ' class="md-h' + lvl + '">' + formatInlineMarkdown(hMatch[2]) + '</h' + lvl + '>');
      i += 1;
      continue;
    }

    // Blockquote >
    if (trimmed.startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(formatInlineMarkdown(lines[i].trim().replace(/^>\s?/, '')));
        i += 1;
      }
      out.push('<blockquote class="md-quote">' + qLines.join('<br>') + '</blockquote>');
      continue;
    }

    // Unordered list or Checklist (- / * / +)
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        const itemBody = lines[i].trim().replace(/^[-*+]\s+/, '');
        const taskMatch = itemBody.match(/^\[([ xX])\]\s+(.+)$/);
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === 'x';
          items.push(
            '<li class="md-task' + (checked ? ' done' : '') + '">' +
            '<span class="md-checkbox">' + (checked ? '☑' : '☐') + '</span> ' +
            '<span>' + formatInlineMarkdown(taskMatch[2]) + '</span></li>'
          );
        } else {
          items.push('<li>' + formatInlineMarkdown(itemBody) + '</li>');
        }
        i += 1;
      }
      out.push('<ul class="md-list">' + items.join('') + '</ul>');
      continue;
    }

    // Ordered list (1. / 2.)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemBody = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push('<li>' + formatInlineMarkdown(itemBody) + '</li>');
        i += 1;
      }
      out.push('<ol class="md-list">' + items.join('') + '</ol>');
      continue;
    }

    // Paragraph (collect consecutive regular lines)
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(?:-{3,}|\*{3,}|_{3,})$/.test(lines[i].trim()) &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*+]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      pLines.push(formatInlineMarkdown(lines[i].trim()));
      i += 1;
    }
    if (pLines.length) {
      out.push('<p class="md-p">' + pLines.join('<br>') + '</p>');
    }
  }

  return out.join('\n');
}

const MASTER_CORNERS = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);

export function getSpeakerInitials(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return cleaned.slice(0, 2).toUpperCase();
}

export function resolveSlideSpeaker(topic, slide) {
  const sName = slide && typeof slide.speaker === 'string' && slide.speaker.trim()
    ? slide.speaker.trim()
    : (topic && typeof topic.speaker === 'string' && topic.speaker.trim() ? topic.speaker.trim() : '');
  const sColor = (slide && typeof slide.speakerColor === 'string' && slide.speakerColor.trim())
    || (topic && typeof topic.speakerColor === 'string' && topic.speakerColor.trim())
    || '';
  return { name: sName, color: sColor, initials: getSpeakerInitials(sName) };
}

/**
 * Rendert die Master-Layout-Ebene (.show-master-layer) fuer Logo, Footer, Foliennummern & Speaker-Badge.
 * @param {Object|null|undefined} master
 * @param {{ slideNum?: number, totalSlides?: number, isTitleSlide?: boolean, speaker?: string, speakerColor?: string }} [opts]
 * @returns {HTMLElement|null}
 */
export function renderMasterLayer(master, opts = {}) {
  const m = (master && typeof master === 'object' && !Array.isArray(master)) ? master : {};
  const hideOnTitle = m.hideOnTitleSlides !== false && Boolean(opts.isTitleSlide);

  const rawLogo = typeof m.logoSrc === 'string' && m.logoSrc.trim() ? m.logoSrc : (typeof m.logo === 'string' ? m.logo : '');
  const masterFooter = typeof m.footerText === 'string' && m.footerText.trim() ? m.footerText : (typeof m.footer === 'string' ? m.footer : '');
  const slideFooter = typeof opts.footerText === 'string' && opts.footerText.trim() ? opts.footerText : '';
  const rawFooter = opts.hideFooter === true ? '' : (slideFooter || masterFooter);
  const hasLogo = !hideOnTitle && rawLogo.trim().length > 0;
  const hasFooter = !hideOnTitle && rawFooter.trim().length > 0;
  const showNum = !hideOnTitle && m.showSlideNumbers === true;
  const speakerName = typeof opts.speaker === 'string' ? opts.speaker.trim() : '';
  const showSpeaker = Boolean(speakerName) && m.showSpeakerBadge !== false && (!hideOnTitle || m.showSpeakerOnTitle === true);

  if (!hasLogo && !hasFooter && !showNum && !showSpeaker) return null;

  const layer = el('div', 'show-master-layer');
  const lPos = MASTER_CORNERS.has(m.logoPos) ? m.logoPos : 'top-right';
  if (hasLogo) {
    const imgWrap = el('div', 'show-master-logo master-pos-' + lPos);
    const img = el('img');
    img.src = rawLogo.trim();
    img.alt = 'Logo';
    const lh = Number(m.logoHeight);
    if (Number.isFinite(lh) && lh >= 16 && lh <= 80) img.style.maxHeight = `${Math.round(lh)}px`;
    const lo = Number(m.logoOpacity);
    if (Number.isFinite(lo) && lo >= 0.1 && lo <= 1) img.style.opacity = String(lo);
    imgWrap.appendChild(img);
    layer.appendChild(imgWrap);
  }
  if (showSpeaker) {
    const sPos = MASTER_CORNERS.has(m.speakerBadgePos) ? m.speakerBadgePos : 'top-right';
    const nPos = MASTER_CORNERS.has(m.slideNumberPos) ? m.slideNumberPos : 'bottom-right';
    const spStyle = typeof m.speakerBadgeStyle === 'string' ? m.speakerBadgeStyle : 'auto';
    const initials = getSpeakerInitials(speakerName);
    const sameAsInitials = initials && initials === speakerName.toUpperCase();
    const isFooter = spStyle === 'footer';
    const isTextOnly = spStyle === 'text' || isFooter;
    const isAvatarOnly = spStyle === 'avatar' || ((spStyle === 'auto' || spStyle === 'pill') && sameAsInitials);
    const hasNumConflict = (showNum && sPos === nPos) || (hasFooter && sPos === 'bottom-left');
    const cls = [
      'slide-speaker-badge',
      'master-pos-' + sPos,
      hasLogo && sPos === lPos ? 'has-logo-offset' : '',
      hasNumConflict ? 'has-num-offset' : '',
      isFooter ? 'is-footer' : '',
      isTextOnly && !isFooter ? 'is-text-only' : '',
      isAvatarOnly && !isFooter ? 'is-avatar-only' : ''
    ].filter(Boolean).join(' ');
    const spEl = el('div', cls);
    if (!isTextOnly) {
      const av = el('span', 'slide-speaker-avatar'); av.textContent = initials;
      if (opts.speakerColor) {
        av.style.background = opts.speakerColor;
        const hx = String(opts.speakerColor).trim().replace(/^#/, '');
        if (/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hx)) {
          const full = hx.length === 3 ? hx.split('').map((c) => c + c).join('') : hx;
          const r = parseInt(full.slice(0, 2), 16) / 255;
          const g = parseInt(full.slice(2, 4), 16) / 255;
          const b = parseInt(full.slice(4, 6), 16) / 255;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          av.style.color = lum > 0.45 ? '#0f172a' : '#ffffff';
        }
      }
      spEl.appendChild(av);
    }
    if (!isAvatarOnly || isFooter) {
      const nm = el('span', 'slide-speaker-name'); nm.textContent = speakerName;
      spEl.appendChild(nm);
    }
    layer.appendChild(spEl);
  }
  if (hasFooter) {
    const f = el('div', 'show-master-footer');
    f.textContent = rawFooter.trim();
    layer.appendChild(f);
  }
  if (showNum) {
    const nPos = MASTER_CORNERS.has(m.slideNumberPos) ? m.slideNumberPos : 'bottom-right';
    const numEl = el('div', 'show-master-num master-pos-' + nPos);
    const cur = Math.max(1, Number(opts.slideNum) || 1);
    const tot = Math.max(cur, Number(opts.totalSlides) || cur);
    numEl.textContent = cur + ' / ' + tot;
    const ox = Number(m.slideNumberOffsetX);
    const oy = Number(m.slideNumberOffsetY);
    if ((Number.isFinite(ox) && ox !== 0) || (Number.isFinite(oy) && oy !== 0)) {
      numEl.style.transform = `translate(${Number.isFinite(ox) ? Math.round(ox) : 0}px, ${Number.isFinite(oy) ? Math.round(oy) : 0}px)`;
    }
    layer.appendChild(numEl);
  }
  return layer;
}

const TOPIC_TAG_MODES = new Set(['subtle', 'titleOnly', 'hidden']);

/**
 * Normalisiert den Anzeigemodus der Themen-Zeile (.topic-tag) aus den Master-Einstellungen.
 * @param {Object|null|undefined} master
 * @returns {'subtle'|'titleOnly'|'hidden'}
 */
export function resolveTopicTagMode(master) {
  const mode = master && typeof master === 'object' ? master.topicTagMode : '';
  return TOPIC_TAG_MODES.has(mode) ? mode : 'subtle';
}

/**
 * Befuellt die Kapitel-/Themen-Zeile (.topic-tag) konsistent ueber Laufzeit, Stage & Vorschau.
 * @param {HTMLElement} tagEl
 * @param {number} topicIdx
 * @param {number} topicCount
 * @param {string} topicName
 */
export function renderTopicTagContent(tagEl, topicIdx, topicCount, topicName) {
  if (!tagEl) return;
  const idx = Math.max(0, Number(topicIdx) || 0) + 1;
  const total = Math.max(1, Number(topicCount) || 1);
  tagEl.innerHTML = '<span class="topic-prefix">Thema <b>' + idx + ' / ' + total + '</b> \u00B7 </span>';
  const nameSpan = document.createElement('span');
  nameSpan.classList.add('topic-name');
  nameSpan.textContent = topicName || 'Thema';
  tagEl.appendChild(nameSpan);
}
