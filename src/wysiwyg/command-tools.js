/**
 * @file command-tools.js: Pure helpers for Deck-wide Find & Replace and Command Palette fuzzy filtering.
 */

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSearchRegex(query, caseSensitive) {
  if (!query) return null;
  return new RegExp(escapeRegex(query), caseSensitive ? 'g' : 'gi');
}

function collectSlideStringRefs(slide, ti, si) {
  const refs = [];
  if (!slide || typeof slide !== 'object') return refs;
  const slideTitle = slide.title || `Folie ${si + 1}`;
  const addRef = (obj, key, label) => {
    if (obj && typeof obj[key] === 'string') {
      refs.push({
        ti,
        si,
        slideTitle,
        label,
        get: () => obj[key],
        set: (val) => { obj[key] = val; }
      });
    }
  };
  const addArrRef = (arr, idx, label) => {
    if (Array.isArray(arr) && typeof arr[idx] === 'string') {
      refs.push({
        ti,
        si,
        slideTitle,
        label,
        get: () => arr[idx],
        set: (val) => { arr[idx] = val; }
      });
    }
  };

  addRef(slide, 'title', 'Folientitel');
  addRef(slide, 'notes', 'Sprechernotizen');

  const walkMods = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach((m, mi) => {
      if (!m || typeof m !== 'object') return;
      const prefix = `#${mi + 1} ${m.type}`;
      addRef(m, 'title', `${prefix} Titel`);
      addRef(m, 'text', `${prefix} Text`);
      addRef(m, 'html', `${prefix} Inhalt`);
      addRef(m, 'code', `${prefix} Code`);
      addRef(m, 'label', `${prefix} Beschriftung`);
      addRef(m, 'caption', `${prefix} Bildunterschrift`);

      if (Array.isArray(m.items)) {
        m.items.forEach((it, ii) => {
          if (typeof it === 'string') {
            addArrRef(m.items, ii, `${prefix} Punkt ${ii + 1}`);
          } else if (it && typeof it === 'object') {
            addRef(it, 'label', `${prefix} Karte ${ii + 1}`);
            addRef(it, 'extra', `${prefix} Zusatz ${ii + 1}`);
            addRef(it, 'valueText', `${prefix} Wert ${ii + 1}`);
          }
        });
      }
      if (Array.isArray(m.headers)) {
        m.headers.forEach((_, hi) => addArrRef(m.headers, hi, `${prefix} Spalte ${hi + 1}`));
      }
      if (Array.isArray(m.rows)) {
        m.rows.forEach((r, ri) => {
          if (Array.isArray(r)) r.forEach((_, ci) => addArrRef(r, ci, `${prefix} Zeile ${ri + 1}`));
        });
      }
      if (Array.isArray(m.steps)) {
        m.steps.forEach((st, idx) => {
          if (st && typeof st === 'object') {
            addRef(st, 'date', `${prefix} Schritt ${idx + 1} Datum`);
            addRef(st, 'title', `${prefix} Schritt ${idx + 1} Titel`);
            addRef(st, 'desc', `${prefix} Schritt ${idx + 1} Beschreibung`);
          }
        });
      }
      if (Array.isArray(m.modules)) walkMods(m.modules);
      if (Array.isArray(m.columns)) {
        m.columns.forEach((c) => {
          addRef(c, 'title', `${prefix} Spalte`);
          walkMods(c && c.modules);
        });
      }
    });
  };
  walkMods(slide.modules);
  return refs;
}

/**
 * Searches across all slides, modules, and speaker notes in `spec`.
 * @param {Object} spec
 * @param {string} query
 * @param {{ caseSensitive?: boolean }} [opts]
 * @returns {Array<{ ti: number, si: number, topicName: string, slideTitle: string, label: string, snippet: string }>}
 */
export function findInDeckSpec(spec, query, opts = {}) {
  const q = String(query || '');
  if (!q) return [];
  const re = buildSearchRegex(q, Boolean(opts.caseSensitive));
  const results = [];
  (Array.isArray(spec?.topics) ? spec.topics : []).forEach((t, ti) => {
    const topicName = t?.name || `Thema ${ti + 1}`;
    (Array.isArray(t?.slides) ? t.slides : []).forEach((sl, si) => {
      const refs = collectSlideStringRefs(sl, ti, si);
      refs.forEach((r) => {
        const val = r.get();
        re.lastIndex = 0;
        const m = re.exec(val);
        if (!m) return;
        const start = Math.max(0, m.index - 18);
        const end = Math.min(val.length, m.index + m[0].length + 28);
        const snippet = (start > 0 ? '...' : '') + val.slice(start, end) + (end < val.length ? '...' : '');
        results.push({
          ti,
          si,
          topicName,
          slideTitle: r.slideTitle,
          label: r.label,
          snippet
        });
      });
    });
  });
  return results;
}

/**
 * Replaces matching occurrences in `spec` (either all fields or one match index).
 * Mutates `spec` in place cleanly and returns total occurrence count replaced.
 * @param {Object} spec
 * @param {string} query
 * @param {string} replacement
 * @param {{ caseSensitive?: boolean, targetIndex?: number }} [opts]
 * @returns {{ fieldsChanged: number, replacements: number }}
 */
export function replaceInDeckSpec(spec, query, replacement, opts = {}) {
  const q = String(query || '');
  if (!q) return { fieldsChanged: 0, replacements: 0 };
  const rep = String(replacement ?? '');
  const re = buildSearchRegex(q, Boolean(opts.caseSensitive));
  const targetIdx = typeof opts.targetIndex === 'number' ? opts.targetIndex : -1;

  let matchCounter = 0;
  let fieldsChanged = 0;
  let replacements = 0;

  (Array.isArray(spec?.topics) ? spec.topics : []).forEach((t, ti) => {
    (Array.isArray(t?.slides) ? t.slides : []).forEach((sl, si) => {
      const refs = collectSlideStringRefs(sl, ti, si);
      refs.forEach((r) => {
        const val = r.get();
        re.lastIndex = 0;
        if (!re.test(val)) return;
        const idxHere = matchCounter;
        matchCounter += 1;
        if (targetIdx !== -1 && idxHere !== targetIdx) return;

        re.lastIndex = 0;
        let hits = 0;
        const next = val.replace(re, () => {
          hits += 1;
          return rep;
        });
        if (hits > 0 && next !== val) {
          r.set(next);
          fieldsChanged += 1;
          replacements += hits;
        }
      });
    });
  });

  return { fieldsChanged, replacements };
}

/**
 * Scores command-palette actions against a search query (fuzzy subsequence + substring).
 * @param {Array<{ id: string, title: string, category?: string, keywords?: string }>} items
 * @param {string} query
 * @returns {Array}
 */
export function filterCommandActions(items, query) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return items.slice();
  const scored = [];
  items.forEach((it) => {
    const hay = `${it.category || ''} ${it.title || ''} ${it.keywords || ''}`.toLowerCase();
    const pos = hay.indexOf(q);
    if (pos !== -1) {
      scored.push({ item: it, score: 100 - Math.min(80, pos) });
      return;
    }
    let qi = 0;
    for (let i = 0; i < hay.length && qi < q.length; i++) {
      if (hay[i] === q[qi]) qi++;
    }
    if (qi === q.length) scored.push({ item: it, score: 10 });
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}
