/**
 * @file components.js: wiederverwendbare Folien-Bausteine.
 * Alle Funktionen erzeugen HTMLElemente (Ausnahme: chip() in dom.js, dokumentiert).
 */

import { nf, pct } from './dom.js';

function mk(tag, cls) {
  const d = document.createElement(tag);
  if (cls) d.classList.add(cls);
  return d;
}

/**
 * Panel mit Titelzeile und Inhalt.
 * @param {string} title
 * @param {HTMLElement|string} content Element oder HTML-String
 * @returns {HTMLElement}
 */
export function panel(title, content) {
  const d = mk('div', 'panel');
  const h = mk('div', 'p-title');
  h.textContent = title;
  d.appendChild(h);
  if (typeof content === 'string') {
    const c = mk('div', 'p-content');
    c.innerHTML = content;
    d.appendChild(c);
  } else if (content) {
    d.appendChild(content);
  }
  return d;
}

/**
 * Berechnet die dynamische Spaltenzahl fuer KPI-Karten-Reihen (1..6).
 * 1-5 Karten fuellen eine Zeile exakt aus; ab 6 Karten bricht das Raster symmetrisch um.
 * @param {number} count
 * @param {number} [explicitColumns]
 * @returns {number}
 */
export function resolveCardsColumns(count, explicitColumns = 0) {
  const req = Number(explicitColumns);
  if (Number.isFinite(req) && req >= 1) {
    return Math.max(1, Math.min(6, Math.floor(req)));
  }
  const n = Math.max(1, Number(count) || 0);
  if (n <= 5) return n;
  return n <= 6 ? 3 : 4;
}

/**
 * Reihe von KPI-Karten. items: [[labelHtml, wertHtml, extraHtml]].
 * data-v/data-d auf wertHtml ermoeglichen countUp().
 * @param {Array<[string, string, string]>} items
 * @param {{ columns?: number }} [opts]
 * @returns {HTMLElement}
 */
export function cardsRow(items, opts = {}) {
  const row = mk('div', 'cards');
  const list = items || [];
  const cols = resolveCardsColumns(list.length, opts && opts.columns);
  row.style.setProperty('--cards-cols', String(cols));
  row.dataset.cols = String(cols);
  list.forEach((c, i) => {
    c = c || [];
    const card = mk('div', 'card');
    card.style.setProperty('--i', String(i));
    const l = mk('div', 'cl');
    l.innerHTML = c[0] || '';
    const v = mk('div', 'cv');
    v.innerHTML = c[1] || '';
    const x = mk('div', 'cx');
    x.innerHTML = c[2] || '';
    card.appendChild(l);
    card.appendChild(v);
    card.appendChild(x);
    row.appendChild(card);
  });
  return row;
}

function escapeCellText(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatTableCell(raw, autoBadges) {
  const str = raw == null ? '' : String(raw);
  if (!autoBadges) return str;
  const trimmed = str.trim();
  if (!trimmed || /<[a-z!/]/i.test(trimmed)) return str;
  if (/^(\+\d[\d.,]*\s*(?:%|€|\$|Mio\.?|Mrd\.?|Tsd\.?|pp|Pkt\.?)?|\u25b2.*)$/i.test(trimmed)) {
    return `<span class="tbl-badge tbl-badge-pos">${escapeCellText(trimmed)}</span>`;
  }
  if (/^([\-\u2212]\d[\d.,]*\s*(?:%|€|\$|Mio\.?|Mrd\.?|Tsd\.?|pp|Pkt\.?)?|\u25bc.*)$/i.test(trimmed)) {
    return `<span class="tbl-badge tbl-badge-neg">${escapeCellText(trimmed)}</span>`;
  }
  if (/^([\u2713\u2714])(\s.*)?$/.test(trimmed)) {
    return `<span class="tbl-badge tbl-badge-ok">${escapeCellText(trimmed)}</span>`;
  }
  if (/^([\u2717\u2718\u2715])(\s.*)?$/.test(trimmed)) {
    return `<span class="tbl-badge tbl-badge-no">${escapeCellText(trimmed)}</span>`;
  }
  return str;
}

/**
 * Reine HTML-Tabelle. Zellen als HTML-Strings.
 * @param {string[]} headers
 * @param {string[][]} rows
 * @param {{ highlightRow?: number, highlightCol?: number, autoBadges?: boolean, compact?: boolean }} [opts]
 * @returns {HTMLTableElement}
 */
export function table(headers, rows, opts = {}) {
  opts = opts || {};
  const hlRow = (opts.highlightRow != null && opts.highlightRow !== '' && Number.isInteger(Number(opts.highlightRow)) && Number(opts.highlightRow) >= 0)
    ? Number(opts.highlightRow) : -1;
  const hlCol = (opts.highlightCol != null && opts.highlightCol !== '' && Number.isInteger(Number(opts.highlightCol)) && Number(opts.highlightCol) >= 0)
    ? Number(opts.highlightCol) : -1;
  const autoBadges = Boolean(opts.autoBadges);

  const tbl = document.createElement('table');
  tbl.classList.add('tbl');
  if (opts.compact) tbl.classList.add('tbl-compact');
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  (headers || []).forEach((h, ci) => {
    const th = document.createElement('th');
    if (ci === hlCol) th.classList.add('is-hl-col');
    th.innerHTML = h || '';
    hr.appendChild(th);
  });
  thead.appendChild(hr);
  tbl.appendChild(thead);
  const tbody = document.createElement('tbody');
  (rows || []).forEach((r, i) => {
    const tr = document.createElement('tr');
    tr.style.setProperty('--i', String(i));
    if (i === hlRow) tr.classList.add('is-hl-row');
    (r || []).forEach((c, ci) => {
      const td = document.createElement('td');
      if (ci === hlCol) td.classList.add('is-hl-col');
      td.innerHTML = formatTableCell(c, autoBadges);
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  return tbl;
}

/**
 * Folien-Fusszeile (sitzt via margin-top:auto unten; bewusster Ausweichraum
 * rechts fuer Overlay-Chips, siehe README "Bewusste Einschraenkungen").
 * @param {string} html
 * @returns {HTMLElement}
 */
export function foot(html) {
  const d = mk('div', 'foot');
  d.innerHTML = html || '';
  return d;
}

/**
 * Legende. items: [[name, farbe]].
 * @param {Array<[string, string]>} items
 * @returns {HTMLElement}
 */
export function legend(items) {
  const d = mk('div', 'legend');
  (items || []).forEach((c) => {
    const s = mk('span', 'sw');
    const i = mk('i');
    i.style.background = (c && c[1]) || 'var(--blue)';
    s.appendChild(i);
    const t = mk('span');
    t.textContent = (c && c[0]) || '';
    s.appendChild(t);
    d.appendChild(s);
  });
  return d;
}

/**
 * Horizontale Anteils-Zeile: Name, segmentierter Balken (.hbar mit --w), Summe.
 * parts: [{nm?, v, color}]
 * @param {string} name
 * @param {Array<{nm?: string, v: number, color: string}>} parts
 * @param {number} total
 * @param {(v: number) => string} [fmtV]
 * @returns {HTMLElement}
 */
export function stackRow(name, parts, total, fmtV) {
  const row = mk('div', 'srow');
  const nm = mk('div', 'sname');
  nm.textContent = name || '';
  row.appendChild(nm);
  const track = mk('div', 'hbar-track');
  let sum = 0;
  const t = total || 1;
  (parts || []).forEach((p) => {
    const v = p && p.v || 0;
    sum += v;
    const b = mk('div', 'hbar');
    b.style.setProperty('--w', ((v / t) * 100).toFixed(3) + '%');
    b.style.background = (p && p.color) || 'var(--blue)';
    if (p && p.nm) b.title = p.nm;
    track.appendChild(b);
  });
  row.appendChild(track);
  const val = mk('div', 'sval');
  val.textContent = fmtV ? fmtV(sum) : nf(sum, 0);
  row.appendChild(val);
  return row;
}

/**
 * Treppen-Darstellung: Anteile in % von total. Liefert ein panel(title, ...).
 * steps: [[label, wert]]
 * @param {string} title
 * @param {Array<[string, number]>} steps
 * @param {string} color
 * @param {number} total
 * @returns {HTMLElement}
 */
export function staircase(title, steps, color, total) {
  const wrap = mk('div', 'stair');
  const t = total || 1;
  (steps || []).forEach((s) => {
    const label = (s && s[0]) || '';
    const wert = (s && s[1]) || 0;
    const p = pct(wert, t) || 0;
    const row = mk('div', 'srow');
    const nm = mk('div', 'sname');
    nm.textContent = label;
    row.appendChild(nm);
    const track = mk('div', 'hbar-track');
    const b = mk('div', 'hbar');
    b.style.setProperty('--w', p.toFixed(3) + '%');
    b.style.background = color || 'var(--blue)';
    track.appendChild(b);
    row.appendChild(track);
    const val = mk('div', 'sval');
    val.textContent = nf(wert, 0) + ' (' + p.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %)';
    row.appendChild(val);
    wrap.appendChild(row);
  });
  return panel(title, wrap);
}

/**
 * Vertikale 100%-Spalte. segs: [{n, v, c}], Animation ueber --si gestaffelt.
 * @param {Array<{n?: string, v: number, c: string}>} segs
 * @param {number} total
 * @param {number} [height] px (default 260)
 * @returns {HTMLElement}
 */
export function stackCol(segs, total, height) {
  const col = mk('div', 'stackcol');
  col.style.height = (height || 260) + 'px';
  const t = total || 1;
  (segs || []).forEach((sg, i) => {
    const d = mk('div');
    d.style.setProperty('--si', String(i));
    d.style.setProperty('flex-grow', String((sg && sg.v) || 0));
    d.style.flexBasis = '0';
    d.style.background = (sg && sg.c) || 'var(--blue)';
    if (sg && sg.n) d.title = sg.n;
    col.appendChild(d);
  });
  return col;
}

/**
 * Legende zur Spalte mit --si-Staffelung (animiert als .hints).
 * @param {Array<{n?: string, v?: number, c: string}>} segs
 * @returns {HTMLElement}
 */
export function stackLegend(segs) {
  const d = mk('div', 'hints');
  (segs || []).forEach((sg, si) => {
    const s = mk('span');
    s.style.setProperty('--si', String(si));
    const dot = mk('i');
    dot.style.background = (sg && sg.c) || 'var(--blue)';
    s.appendChild(dot);
    const t = mk('span');
    t.textContent = (sg && sg.n) || '';
    s.appendChild(t);
    d.appendChild(s);
  });
  return d;
}

/**
 * Zaehlt alle [data-v] im Root von 0 hoch (750 ms, Ease-Out kubisch).
 * data-d: Dezimalstellen. Abbruch bei erneutem Aufruf bzw. Folienwechsel
 * (Token pro root: root._cuRun).
 * @param {HTMLElement|HTMLElement[]|null} root Root-Element (oder Array davon)
 */
export function countUp(root) {
  if (!root) return;
  const roots = Array.isArray(root) ? root : [root];
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  roots.forEach((rt) => {
    if (!rt) return;
    const run = (rt._cuRun || 0) + 1;
    rt._cuRun = run;
    const els = rt.querySelectorAll('[data-v]');
    for (let i = 0; i < els.length; i++) {
      const node = els[i];
      const target = parseFloat(node.dataset && node.dataset.v) || 0;
      const dec = (node.dataset && parseInt(node.dataset.d, 10)) || 0;
      const t0 = now();
      let frames = 0;
      const step = () => {
        if (rt._cuRun !== run) return;   // Folienwechsel: abbrechen
        const elapsed = now() - t0;
        if (typeof requestAnimationFrame !== 'function' || (frames > 0 && elapsed <= 0) || frames > 120) {
          node.textContent = nf(target, dec);
          return;
        }
        frames++;
        const t = Math.min(elapsed / 750, 1);
        const e = 1 - Math.pow(1 - t, 3);
        node.textContent = nf(target * e, dec);
        if (t < 1) requestAnimationFrame(step);
      };
      step();
    }
  });
}
