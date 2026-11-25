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
      if (Array.isArray(m.tabs)) {
        m.tabs.forEach((tb) => {
          addRef(tb, 'label', `${prefix} Tab`);
          walkMods(tb && tb.modules);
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

/* =========================================================================
 * Pre-Flight Deck-Check / Linter (Layout, Kontrast, Lesbarkeit, Inhalte)
 * ========================================================================= */

const STAGE_W = 960;
const STAGE_H = 540;
const OVERLAP_IGNORE_KINDS = new Set(['divider', 'spacer', 'shape']);
const LARGE_TEXT_KINDS = new Set(['heading', 'kpiCards', 'quote']);
const PLACEHOLDER_RE = /\b(lorem\s+ipsum|todo|tbd|fixme|platzhalter|dummy|xxx)\b/i;

function parseHexToRgb(raw) {
  if (typeof raw !== 'string') return null;
  let hex = raw.trim();
  if (!hex.startsWith('#')) return null;
  hex = hex.slice(1);
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16)
  };
}

function relativeLuminance(rgb) {
  const ch = [rgb.r, rgb.g, rgb.b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/**
 * Berechnet die WCAG-2.1-Kontrastrate (1..21) zwischen zwei Hex-Farben.
 * Gibt null zurueck, wenn eine Farbe kein gueltiger Hex-Wert ist.
 * @param {string} fg
 * @param {string} bg
 * @returns {number|null}
 */
export function computeContrastRatio(fg, bg) {
  const c1 = parseHexToRgb(fg);
  const c2 = parseHexToRgb(bg);
  if (!c1 || !c2) return null;
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

function extractModulePlainText(m) {
  if (!m || typeof m !== 'object') return '';
  const parts = [];
  ['title', 'text', 'html', 'author', 'role', 'leftTitle', 'rightTitle', 'caption', 'alt'].forEach((k) => {
    if (typeof m[k] === 'string' && m[k]) parts.push(m[k]);
  });
  if (Array.isArray(m.items)) {
    m.items.forEach((it) => {
      if (typeof it === 'string') parts.push(it);
      else if (it && typeof it === 'object') {
        if (it.label) parts.push(String(it.label));
        if (it.title) parts.push(String(it.title));
        if (it.sub) parts.push(String(it.sub));
      }
    });
  }
  if (Array.isArray(m.leftItems)) parts.push(...m.leftItems.map(String));
  if (Array.isArray(m.rightItems)) parts.push(...m.rightItems.map(String));
  return parts.join(' ').replace(/<[^>]+>/g, ' ').trim();
}

/**
 * Fuehrt einen Pre-Flight Qualitaets-Check fuer das gesamte Deck aus.
 * @param {Object} spec
 * @param {{ defaultBg?: string, defaultTxt?: string }} [opts]
 * @returns {{ issues: Array<Object>, summary: { errors: number, warnings: number, infos: number, total: number, fixable: number, score: number } }}
 */
export function lintDeckSpec(spec, opts = {}) {
  const issues = [];
  let seq = 0;
  const pushIssue = (entry) => {
    seq += 1;
    issues.push({ id: `lint-${seq}`, ...entry });
  };

  const theme = spec?.theme || {};
  const bgHex = theme.bg || opts.defaultBg || '#070d1a';
  const txtHex = theme.txt || theme.ink || opts.defaultTxt || '#e6edf7';
  const themeRatio = computeContrastRatio(txtHex, bgHex);
  if (themeRatio !== null && themeRatio < 4.5) {
    pushIssue({
      severity: themeRatio < 3 ? 'error' : 'warn',
      code: 'theme-contrast',
      topicIdx: -1,
      slideIdx: -1,
      slideTitle: 'Deck-Theme',
      modIdx: -1,
      modType: 'theme',
      fixable: false,
      message: `Geringer Theme-Kontrast (${themeRatio}:1 zwischen Text ${txtHex} und Hintergrund ${bgHex}, empfohlen >= 4.5:1).`
    });
  }

  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  topics.forEach((t, ti) => {
    const slides = Array.isArray(t?.slides) ? t.slides : [];
    slides.forEach((sl, si) => {
      const slideTitle = sl?.title || `Folie ${si + 1}`;
      const mods = Array.isArray(sl?.modules) ? sl.modules : [];

      if (PLACEHOLDER_RE.test(String(sl?.title || ''))) {
        pushIssue({
          severity: 'warn',
          code: 'placeholder-text',
          topicIdx: ti,
          slideIdx: si,
          slideTitle,
          modIdx: -1,
          modType: 'slide',
          fixable: false,
          message: `Folientitel enthält Platzhalter-Begriff ("${slideTitle}").`
        });
      }

      if (mods.length === 0 && !sl?.centered) {
        pushIssue({
          severity: 'info',
          code: 'empty-slide',
          topicIdx: ti,
          slideIdx: si,
          slideTitle,
          modIdx: -1,
          modType: 'slide',
          fixable: false,
          message: 'Folie enthält noch keine Module.'
        });
      }

      const positioned = [];
      mods.forEach((m, mi) => {
        if (!m || typeof m !== 'object') return;
        const mType = m.type || 'modul';
        const ed = m._editor;
        if (ed && typeof ed.x === 'number' && typeof ed.y === 'number') {
          const w = typeof ed.w === 'number' && ed.w > 0 ? ed.w : 240;
          const h = typeof ed.h === 'number' && ed.h > 0 ? ed.h : 100;
          const overLeft = ed.x < 0;
          const overTop = ed.y < 0;
          const overRight = ed.x + w > STAGE_W + 4;
          const overBottom = ed.y + h > STAGE_H + 4;
          if (overLeft || overTop || overRight || overBottom) {
            pushIssue({
              severity: 'error',
              code: 'stage-overflow',
              topicIdx: ti,
              slideIdx: si,
              slideTitle,
              modIdx: mi,
              modType: mType,
              fixable: true,
              message: `Modul #${mi + 1} (${mType}) ragt über die 960×540-Bühne hinaus (x=${Math.round(ed.x)}, y=${Math.round(ed.y)}, ${Math.round(w)}×${Math.round(h)}).`
            });
          }
          if (!OVERLAP_IGNORE_KINDS.has(mType)) {
            positioned.push({ mi, mType, x: ed.x, y: ed.y, w, h });
          }
        }

        if (typeof m.color === 'string' && m.color.trim().startsWith('#')) {
          const ratio = computeContrastRatio(m.color, bgHex);
          const minReq = LARGE_TEXT_KINDS.has(mType) ? 3.0 : 4.5;
          if (ratio !== null && ratio < minReq) {
            pushIssue({
              severity: ratio < 2.2 ? 'error' : 'warn',
              code: 'low-contrast',
              topicIdx: ti,
              slideIdx: si,
              slideTitle,
              modIdx: mi,
              modType: mType,
              fixable: false,
              message: `Niedriger Kontrast bei Modul #${mi + 1} (${mType}): ${ratio}:1 gegen Hintergrund ${bgHex} (empfohlen >= ${minReq}:1).`
            });
          }
        }

        if (typeof m.fontSize === 'number' && isFinite(m.fontSize) && m.fontSize > 0 && m.fontSize < 14) {
          pushIssue({
            severity: 'warn',
            code: 'small-font',
            topicIdx: ti,
            slideIdx: si,
            slideTitle,
            modIdx: mi,
            modType: mType,
            fixable: true,
            message: `Kleine Schriftgröße (${m.fontSize} px) in Modul #${mi + 1} (${mType}) - für Beamer werden >= 14 px empfohlen.`
          });
        }

        if (mType === 'list' && Array.isArray(m.items) && m.items.length > 7) {
          pushIssue({
            severity: 'info',
            code: 'dense-list',
            topicIdx: ti,
            slideIdx: si,
            slideTitle,
            modIdx: mi,
            modType: mType,
            fixable: false,
            message: `Liste in Modul #${mi + 1} hat ${m.items.length} Punkte (empfohlen max. 7 für schnelle Lesbarkeit).`
          });
        }

        if (mType === 'image') {
          if (!m.src || !String(m.src).trim()) {
            pushIssue({
              severity: 'error',
              code: 'missing-media',
              topicIdx: ti,
              slideIdx: si,
              slideTitle,
              modIdx: mi,
              modType: mType,
              fixable: false,
              message: `Bild-Modul #${mi + 1} hat noch keine Bildquelle (src).`
            });
          } else if (!m.alt || !String(m.alt).trim()) {
            pushIssue({
              severity: 'info',
              code: 'missing-alt',
              topicIdx: ti,
              slideIdx: si,
              slideTitle,
              modIdx: mi,
              modType: mType,
              fixable: false,
              message: `Bild-Modul #${mi + 1} hat keinen Alternativtext (alt).`
            });
          }
        }

        const plain = extractModulePlainText(m);
        if (plain && PLACEHOLDER_RE.test(plain)) {
          const match = PLACEHOLDER_RE.exec(plain);
          pushIssue({
            severity: 'warn',
            code: 'placeholder-text',
            topicIdx: ti,
            slideIdx: si,
            slideTitle,
            modIdx: mi,
            modType: mType,
            fixable: false,
            message: `Möglicher Platzhalter ("${match ? match[0] : 'TODO'}") in Modul #${mi + 1} (${mType}).`
          });
        }
      });

      const contentMods = mods.filter((m) => m && m.type !== 'foot');
      if (contentMods.length > 5) {
        pushIssue({
          severity: 'warn',
          code: 'visual-density',
          topicIdx: ti,
          slideIdx: si,
          slideTitle,
          modIdx: -1,
          modType: 'slide',
          fixable: false,
          message: `Folie hat ${contentMods.length} Module (empfohlen 1-3 starke Module pro Folie).`
        });
      }

      let slideWords = 0;
      mods.forEach((m) => {
        if (!m || typeof m !== 'object') return;
        if (m.type === 'code' || m.type === 'table' || m.type === 'balanceSheet') return;
        const txt = extractModulePlainText(m);
        if (txt) slideWords += txt.trim().split(/\s+/).filter(Boolean).length;
      });
      if (slideWords > 115) {
        pushIssue({
          severity: 'warn',
          code: 'wall-of-text',
          topicIdx: ti,
          slideIdx: si,
          slideTitle,
          modIdx: -1,
          modType: 'slide',
          fixable: false,
          message: `Folie hat ${slideWords} Woerter (empfohlen <= 85 fuer klare Lesbarkeit - besser kuerzen oder auf 2 Folien teilen).`
        });
      } else if (slideWords > 85) {
        pushIssue({
          severity: 'info',
          code: 'wall-of-text',
          topicIdx: ti,
          slideIdx: si,
          slideTitle,
          modIdx: -1,
          modType: 'slide',
          fixable: false,
          message: `Folie hat ${slideWords} Woerter (Richtwert: <= 85 Woerter pro Folie).`
        });
      }

      // Ueberlappungs-Check zwischen positionierten Modulen derselben Folie
      for (let i = 0; i < positioned.length; i++) {
        for (let j = i + 1; j < positioned.length; j++) {
          const a = positioned[i];
          const b = positioned[j];
          const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
          const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
          const interArea = ox * oy;
          if (interArea <= 0) continue;
          const minArea = Math.min(a.w * a.h, b.w * b.h);
          const ratio = minArea > 0 ? interArea / minArea : 0;
          if (ratio > 0.18) {
            pushIssue({
              severity: 'warn',
              code: 'module-overlap',
              topicIdx: ti,
              slideIdx: si,
              slideTitle,
              modIdx: b.mi,
              modType: b.mType,
              fixable: false,
              message: `Modul #${a.mi + 1} (${a.mType}) und #${b.mi + 1} (${b.mType}) überlappen sich zu ${Math.round(ratio * 100)} %.`
            });
          }
        }
      }
    });
  });

  // Deck-weiter Rhythmus- & Notizen-Check
  const TEXT_ONLY_TYPES = new Set(['heading', 'paragraph', 'list', 'foot', 'quote', 'callout']);
  let totalSlidesCount = 0;
  let notesCount = 0;
  let lastSig = '';
  let streak = 0;
  topics.forEach((topic, ti) => {
    (Array.isArray(topic?.slides) ? topic.slides : []).forEach((slide, si) => {
      totalSlidesCount += 1;
      if (slide?.notes && String(slide.notes).trim()) notesCount += 1;
      const mods = Array.isArray(slide?.modules) ? slide.modules.filter(Boolean) : [];
      if (slide?.centered || mods.some((m) => m.type === 'agenda') || mods.length === 0) {
        streak = 0;
        lastSig = '';
        return;
      }
      const isPlainTextOnly = mods.every((m) => TEXT_ONLY_TYPES.has(m.type));
      const sig = isPlainTextOnly ? mods.map((m) => m.type).sort().join('+') : '';
      if (sig && sig === lastSig) {
        streak += 1;
        if (streak >= 3) {
          pushIssue({
            severity: 'warn',
            code: 'monotonous-layout',
            topicIdx: ti,
            slideIdx: si,
            slideTitle: slide?.title || `Folie ${si + 1}`,
            modIdx: -1,
            modType: 'slide',
            fixable: false,
            message: `${streak} reine Text-Folien mit gleichem Aufbau in Folge - fuer besseren Rhythmus z. B. Chart, Diagramm, Matrix oder KPI-Karten einstreuen.`
          });
        }
      } else {
        lastSig = sig;
        streak = sig ? 1 : 0;
      }
    });
  });
  if (totalSlidesCount >= 4 && notesCount === 0) {
    pushIssue({
      severity: 'info',
      code: 'missing-notes',
      topicIdx: 0,
      slideIdx: 0,
      slideTitle: topics[0]?.slides?.[0]?.title || 'Folie 1',
      modIdx: -1,
      modType: 'deck',
      fixable: false,
      message: 'Keine Folie enthaelt Sprechernotizen (notes) fuer Referentenansicht & Notizen-Handout.'
    });
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warn').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  const fixable = issues.filter((i) => i.fixable).length;
  const penalty = errors * 15 + warnings * 6 + infos * 2;
  const score = Math.max(0, 100 - penalty);
  return {
    issues,
    summary: { errors, warnings, infos, total: issues.length, fixable, score }
  };
}

/**
 * Wendet einen sicheren Auto-Fix fuer ein Linter-Problem direkt auf `spec` an.
 * @param {Object} spec
 * @param {Object} issue
 * @returns {boolean} true wenn eine Aenderung durchgefuehrt wurde
 */
export function applyLintAutoFix(spec, issue) {
  if (!spec || !issue || !issue.fixable) return false;
  const mod = spec.topics?.[issue.topicIdx]?.slides?.[issue.slideIdx]?.modules?.[issue.modIdx];
  if (!mod || typeof mod !== 'object') return false;

  if (issue.code === 'stage-overflow' && mod._editor) {
    const ed = mod._editor;
    const w = Math.min(STAGE_W - 40, Math.max(40, Math.round(ed.w ?? 240)));
    const h = Math.min(STAGE_H - 72, Math.max(28, Math.round(ed.h ?? 100)));
    ed.w = w;
    ed.h = h;
    ed.x = Math.max(20, Math.min(STAGE_W - w - 20, Math.round(ed.x ?? 20)));
    ed.y = Math.max(54, Math.min(STAGE_H - h - 18, Math.round(ed.y ?? 54)));
    return true;
  }

  if (issue.code === 'small-font') {
    mod.fontSize = 14;
    return true;
  }

  return false;
}
