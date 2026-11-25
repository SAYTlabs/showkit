/**
 * @file chart-gallery.js: Visuelle Diagramm-Galerie mit Live-Mini-SVGs (chart()) fuer alle 12 Chart-Typen.
 */

import { chart } from '../charts.js';
import { deepClone } from './history.js';
import {
  CHART_KINDS,
  CHART_KIND_NAMES,
  CHART_CATEGORIES,
  CHART_KIND_META,
  getDefaultChartConfig,
  adaptChartConfig
} from './defaults.js';

const GALLERY_STYLE_ID = 'ed-chart-gallery-styles';

function ensureChartGalleryStyles() {
  if (typeof document === 'undefined' || !document.head) return;
  if (document.getElementById(GALLERY_STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = GALLERY_STYLE_ID;
  st.textContent = `
    .ed-chart-gallery-overlay {
      position: fixed;
      inset: 0;
      z-index: 970;
      background: var(--ui-backdrop, rgba(2, 6, 23, 0.72));
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .ed-chart-gallery-modal {
      width: min(1060px, 96vw);
      max-height: 90vh;
      background: var(--ui-panel, #0f172a);
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 14px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      color: var(--ui-txt, #e2e8f0);
    }
    .ed-cg-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 14px 18px;
      background: var(--ui-surface, #111827);
      border-bottom: 1px solid var(--ui-border, #1e293b);
    }
    .ed-cg-title-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .ed-cg-icon {
      width: 32px;
      height: 32px;
      border-radius: 8px;
      background: rgba(56, 189, 248, 0.14);
      border: 1px solid rgba(56, 189, 248, 0.35);
      color: var(--ui-accent, #38bdf8);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ed-cg-title {
      font-size: 15px;
      font-weight: 700;
      color: var(--ui-txt-strong, #f8fafc);
      line-height: 1.25;
    }
    .ed-cg-sub {
      font-size: 12px;
      color: var(--ui-mut, #94a3b8);
      margin-top: 2px;
    }
    .ed-cg-close {
      background: var(--ui-border, #1e293b);
      color: var(--ui-txt, #cbd5e1);
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 8px;
      width: 32px;
      height: 32px;
      font-size: 18px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .ed-cg-close:hover {
      background: var(--ui-border-strong, #334155);
      color: var(--ui-txt-strong, #f8fafc);
    }
    .ed-cg-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 18px;
      background: var(--ui-bg, #0b1120);
      border-bottom: 1px solid var(--ui-border, #1e293b);
    }
    .ed-cg-cats {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ed-cg-cat-btn {
      background: var(--ui-border, #1e293b);
      color: var(--ui-txt, #cbd5e1);
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .ed-cg-cat-btn:hover {
      border-color: var(--ui-dim, #64748b);
      color: var(--ui-txt-strong, #f8fafc);
    }
    .ed-cg-cat-btn.active {
      background: rgba(56, 189, 248, 0.18);
      border-color: var(--ui-accent, #38bdf8);
      color: var(--ui-accent, #38bdf8);
    }
    .ed-cg-controls {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .ed-cg-preview-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      color: var(--ui-txt, #cbd5e1);
      cursor: pointer;
      user-select: none;
      background: var(--ui-surface, #111827);
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 7px;
      padding: 5px 10px;
    }
    .ed-cg-search {
      background: var(--ui-surface, #111827);
      color: #f1f5f9;
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 7px;
      padding: 6px 10px;
      font-size: 12px;
      width: 220px;
      outline: none;
    }
    .ed-cg-search:focus {
      border-color: var(--ui-accent, #38bdf8);
    }
    .ed-cg-body {
      padding: 16px 18px;
      overflow-y: auto;
      flex: 1;
      min-height: 220px;
    }
    .ed-chart-gallery-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 14px;
    }
    .ed-chart-gallery-card {
      background: var(--ui-surface, #111827);
      border: 1.5px solid var(--ui-border-strong, #263244);
      border-radius: 10px;
      padding: 10px;
      text-align: left;
      color: inherit;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 9px;
      transition: border-color 0.15s ease, transform 0.12s ease, background 0.15s ease;
    }
    .ed-chart-gallery-card:hover {
      border-color: var(--ui-accent, #38bdf8);
      background: var(--ui-hover, #162033);
      transform: translateY(-1px);
    }
    .ed-chart-gallery-card.active {
      border-color: var(--ui-accent, #38bdf8);
      box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35);
      background: rgba(56, 189, 248, 0.08);
    }
    .ed-chart-gallery-thumb,
    .ed-chart-mini-thumb {
      --line: #22304d;
      --mut: #93a4bf;
      --txt: #e6edf7;
      --blue: var(--ui-accent, #38bdf8);
      --purple: #c084fc;
      --green: var(--ui-ok, #34d399);
      --amber: var(--ui-warn, #fbbf24);
      --red: var(--ui-danger, #f87171);
      --panel: #0b1120;
      --bd: var(--ui-border-strong, #334155);
      position: relative;
      width: 100%;
      background: var(--ui-bg, #080f1e);
      border: 1px solid var(--ui-border, #1e293b);
      border-radius: 7px;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .ed-chart-gallery-thumb {
      height: 132px;
      padding: 6px;
    }
    .ed-chart-mini-thumb {
      height: 76px;
      padding: 4px;
    }
    .ed-chart-gallery-thumb svg,
    .ed-chart-mini-thumb svg {
      width: 100%;
      height: 100%;
      display: block;
      pointer-events: none;
    }
    .ed-cg-badge {
      position: absolute;
      top: 6px;
      right: 6px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 6px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid var(--ui-border-strong, #334155);
      color: var(--ui-txt, #cbd5e1);
      pointer-events: none;
    }
    .ed-cg-active-pill {
      position: absolute;
      top: 6px;
      left: 6px;
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--ui-accent-strong, #0284c7);
      color: var(--ui-txt-strong, #f8fafc);
      pointer-events: none;
    }
    .ed-cg-card-body {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .ed-cg-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ed-cg-card-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--ui-txt-strong, #f8fafc);
    }
    .ed-cg-card-kind {
      font-size: 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      color: var(--ui-accent, #38bdf8);
      background: rgba(56, 189, 248, 0.1);
      border: 1px solid rgba(56, 189, 248, 0.25);
      border-radius: 4px;
      padding: 1px 5px;
    }
    .ed-cg-card-hint {
      font-size: 11px;
      line-height: 1.38;
      color: var(--ui-mut, #94a3b8);
    }
    .ed-cg-empty {
      padding: 36px 16px;
      text-align: center;
      color: var(--ui-mut, #94a3b8);
      font-size: 13px;
    }
    .ed-chart-type-preview-btn {
      width: 100%;
      margin-top: 6px;
      margin-bottom: 10px;
      padding: 8px;
      background: var(--ui-bg, #0b1220);
      border: 1px solid var(--ui-border-strong, #334155);
      border-radius: 8px;
      color: var(--ui-txt, #e2e8f0);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 6px;
      text-align: left;
      transition: border-color 0.14s ease, background 0.14s ease;
    }
    .ed-chart-type-preview-btn:hover {
      border-color: var(--ui-accent, #38bdf8);
      background: var(--ui-surface, #111c33);
    }
    .ed-chart-type-preview-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
    }
    .ed-chart-type-preview-title {
      font-weight: 600;
      color: #f1f5f9;
    }
    .ed-chart-type-preview-cta {
      color: var(--ui-accent, #38bdf8);
      font-weight: 600;
      white-space: nowrap;
    }
  `;
  document.head.appendChild(st);
}

/**
 * Erzeugt ein Mini-Vorschau-Container-Element mit echtem Inline-SVG aus chart(kind, cfg).
 * @param {string} kind
 * @param {Object} [cfg]
 * @param {{ className?: string }} [options]
 * @returns {HTMLElement|null}
 */
export function createChartMiniThumb(kind, cfg, options = {}) {
  if (typeof document === 'undefined') return null;
  ensureChartGalleryStyles();
  const box = document.createElement('div');
  box.className = options.className || 'ed-chart-mini-thumb';
  try {
    const resolvedCfg = deepClone(cfg && typeof cfg === 'object' ? cfg : getDefaultChartConfig(kind));
    const svgEl = chart(kind, resolvedCfg);
    if (svgEl) {
      if (svgEl.style) {
        svgEl.style.width = '100%';
        svgEl.style.height = '100%';
        svgEl.style.display = 'block';
        svgEl.style.pointerEvents = 'none';
      }
      box.appendChild(svgEl);
    }
  } catch {
    const fb = document.createElement('span');
    fb.style.fontSize = '11px';
    fb.style.color = '#94a3b8';
    fb.textContent = CHART_KIND_NAMES[kind] || kind;
    box.appendChild(fb);
  }
  return box;
}

function getAllGalleryMetaEntries() {
  const seen = new Set();
  const list = [];
  Object.values(CHART_KIND_META).forEach((m) => {
    seen.add(m.kind);
    list.push(m);
  });
  CHART_KINDS.forEach((k) => {
    if (seen.has(k)) return;
    list.push({
      kind: k,
      title: CHART_KIND_NAMES[k] || k,
      category: 'compare',
      badge: 'Diagramm',
      hint: CHART_KIND_NAMES[k] || k
    });
  });
  return list;
}

/**
 * Oeffnet die visuelle Diagramm-Galerie zum Einfuegen oder Wechseln eines Chart-Typs.
 * @param {{
 *   mode?: 'insert'|'switch',
 *   currentKind?: string,
 *   currentCfg?: Object,
 *   zIndex?: number,
 *   title?: string,
 *   onSelect?: (nextKind: string, nextCfg: Object, meta: Object) => void,
 *   onCancel?: () => void
 * }} [options]
 * @returns {HTMLElement|null}
 */
export function openChartGalleryModal(options = {}) {
  if (typeof document === 'undefined' || !document.body) return null;
  ensureChartGalleryStyles();

  const existing = typeof document.querySelector === 'function'
    ? document.querySelector('.ed-chart-gallery-overlay')
    : null;
  if (existing) {
    if (typeof existing._cleanup === 'function') existing._cleanup();
    if (typeof existing.remove === 'function') existing.remove();
  }

  const mode = options.mode === 'switch' ? 'switch' : 'insert';
  const currentKind = options.currentKind || 'bar';
  const currentCfg = options.currentCfg ? deepClone(options.currentCfg) : null;
  const allEntries = getAllGalleryMetaEntries();

  let activeCategory = 'all';
  let searchQuery = '';
  let previewWithCurrentData = false;

  const overlay = document.createElement('div');
  overlay.className = 'ed-chart-gallery-overlay';
  if (options.zIndex) {
    overlay.style.zIndex = String(options.zIndex);
  }

  const modal = document.createElement('div');
  modal.className = 'ed-chart-gallery-modal';

  // Header
  const head = document.createElement('div');
  head.className = 'ed-cg-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'ed-cg-title-wrap';
  const iconBox = document.createElement('div');
  iconBox.className = 'ed-cg-icon';
  iconBox.innerHTML =
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="3" width="8" height="8" rx="1.5"/>' +
    '<rect x="13" y="3" width="8" height="8" rx="1.5"/>' +
    '<rect x="3" y="13" width="8" height="8" rx="1.5"/>' +
    '<path d="M14 19l2-3 2 2 3-4"/>' +
    '</svg>';
  const titleTextBox = document.createElement('div');
  const titleEl = document.createElement('div');
  titleEl.className = 'ed-cg-title';
  titleEl.textContent =
    options.title ||
    (mode === 'switch'
      ? 'Diagrammtyp wechseln (alle 17 Typen)'
      : 'Diagrammtyp waehlen & einfuegen (17 Typen)');
  const subEl = document.createElement('div');
  subEl.className = 'ed-cg-sub';
  subEl.textContent =
    mode === 'switch'
      ? 'Klick auf eine Kachel uebernimmt vorhandene Daten bestmoeglich in den neuen Typ.'
      : 'Klick auf eine Vorschau-Kachel fuegt den gewaehlten Diagrammtyp direkt auf der Folie ein.';
  titleTextBox.appendChild(titleEl);
  titleTextBox.appendChild(subEl);
  titleWrap.appendChild(iconBox);
  titleWrap.appendChild(titleTextBox);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ed-cg-close';
  closeBtn.title = 'Schliessen (Esc)';
  closeBtn.textContent = '×';

  head.appendChild(titleWrap);
  head.appendChild(closeBtn);
  modal.appendChild(head);

  // Toolbar
  const toolbar = document.createElement('div');
  toolbar.className = 'ed-cg-toolbar';

  const catWrap = document.createElement('div');
  catWrap.className = 'ed-cg-cats';
  const catButtons = new Map();
  CHART_CATEGORIES.forEach((cat) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ed-cg-cat-btn' + (cat.id === activeCategory ? ' active' : '');
    btn.dataset.category = cat.id;
    btn.textContent = cat.label;
    btn.addEventListener('click', () => {
      activeCategory = cat.id;
      catButtons.forEach((b, id) => b.classList.toggle('active', id === activeCategory));
      renderCards();
    });
    catButtons.set(cat.id, btn);
    catWrap.appendChild(btn);
  });
  toolbar.appendChild(catWrap);

  const controls = document.createElement('div');
  controls.className = 'ed-cg-controls';

  if (mode === 'switch' && currentCfg) {
    const toggleLbl = document.createElement('label');
    toggleLbl.className = 'ed-cg-preview-toggle';
    const toggleChk = document.createElement('input');
    toggleChk.type = 'checkbox';
    toggleChk.checked = previewWithCurrentData;
    toggleChk.addEventListener('change', () => {
      previewWithCurrentData = toggleChk.checked;
      renderCards();
    });
    const toggleTxt = document.createElement('span');
    toggleTxt.textContent = 'Eigene Daten in Vorschau';
    toggleLbl.appendChild(toggleChk);
    toggleLbl.appendChild(toggleTxt);
    controls.appendChild(toggleLbl);
  }

  const searchInp = document.createElement('input');
  searchInp.type = 'search';
  searchInp.className = 'ed-cg-search';
  searchInp.placeholder = 'Typ suchen (z. B. Wasserfall, f(x))...';
  searchInp.addEventListener('input', () => {
    searchQuery = searchInp.value.trim().toLowerCase();
    renderCards();
  });
  controls.appendChild(searchInp);

  toolbar.appendChild(controls);
  modal.appendChild(toolbar);

  // Body + Grid
  const body = document.createElement('div');
  body.className = 'ed-cg-body';
  const grid = document.createElement('div');
  grid.className = 'ed-chart-gallery-grid';
  body.appendChild(grid);
  modal.appendChild(body);
  overlay.appendChild(modal);

  function cleanup() {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('keydown', onKeyDown, true);
    }
    if (typeof overlay.remove === 'function') overlay.remove();
  }
  overlay._cleanup = cleanup;

  function handleCancel() {
    cleanup();
    options.onCancel?.();
  }

  function handleSelect(meta) {
    const nextCfg =
      mode === 'switch' && currentCfg
        ? adaptChartConfig(currentKind, currentCfg, meta.kind)
        : getDefaultChartConfig(meta.kind);
    cleanup();
    options.onSelect?.(meta.kind, nextCfg, meta);
  }

  function renderCards() {
    grid.innerHTML = '';
    const filtered = allEntries.filter((meta) => {
      if (activeCategory !== 'all' && meta.category !== activeCategory) return false;
      if (!searchQuery) return true;
      const haystack = [
        meta.kind,
        meta.title,
        meta.badge,
        meta.hint,
        CHART_KIND_NAMES[meta.kind] || ''
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(searchQuery);
    });

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'ed-cg-empty';
      empty.textContent = 'Keine passenden Diagrammtypen fuer diesen Filter gefunden.';
      grid.appendChild(empty);
      return;
    }

    filtered.forEach((meta) => {
      const isCurrent = mode === 'switch' && meta.kind === currentKind;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ed-chart-gallery-card' + (isCurrent ? ' active' : '');
      card.dataset.chartKind = meta.kind;

      const previewCfg =
        previewWithCurrentData && currentCfg
          ? adaptChartConfig(currentKind, currentCfg, meta.kind)
          : getDefaultChartConfig(meta.kind);
      const thumb = createChartMiniThumb(meta.kind, previewCfg, {
        className: 'ed-chart-gallery-thumb'
      });

      if (thumb) {
        if (isCurrent) {
          const activePill = document.createElement('span');
          activePill.className = 'ed-cg-active-pill';
          activePill.textContent = 'Aktiv';
          thumb.appendChild(activePill);
        }
        if (meta.badge) {
          const badge = document.createElement('span');
          badge.className = 'ed-cg-badge';
          badge.textContent = meta.badge;
          thumb.appendChild(badge);
        }
        card.appendChild(thumb);
      }

      const cardBody = document.createElement('div');
      cardBody.className = 'ed-cg-card-body';

      const topRow = document.createElement('div');
      topRow.className = 'ed-cg-card-top';
      const cTitle = document.createElement('span');
      cTitle.className = 'ed-cg-card-title';
      cTitle.textContent = meta.title;
      const cKind = document.createElement('code');
      cKind.className = 'ed-cg-card-kind';
      cKind.textContent = meta.kind;
      topRow.appendChild(cTitle);
      topRow.appendChild(cKind);

      const hint = document.createElement('div');
      hint.className = 'ed-cg-card-hint';
      hint.textContent = meta.hint;

      cardBody.appendChild(topRow);
      cardBody.appendChild(hint);
      card.appendChild(cardBody);

      card.addEventListener('click', () => handleSelect(meta));
      grid.appendChild(card);
    });
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleCancel();
    }
  }

  window.addEventListener('keydown', onKeyDown, true);
  closeBtn.addEventListener('click', handleCancel);
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) handleCancel();
  });

  renderCards();
  document.body.appendChild(overlay);
  return overlay;
}
