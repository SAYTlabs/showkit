/**
 * @file inspector.js: Outline tree (Topics & Slides), Module Property Editors
 * for all 13 ShowKit module types (including visual Table, Chart, and nested
 * Panel/Grid2 editors), Slide/Topic Inspector ("Flow-Layout wiederherstellen"),
 * and Deck & Theme Color Inspector.
 */

import { THEME_DEFAULTS, SLIDE_TRANSITIONS, STEP_ANIMATIONS, THEME_DESIGN_STYLES, THEME_HEADER_STYLES, MODULE_VARIANTS, MODULE_STYLE_PRESETS, applyTheme } from '../style.js';
import { ICON_CATEGORIES, ICON_NAMES, renderIconSvg } from '../icons.js';

let customStylePanelOpen = false;
import { renderNotesMarkdown } from '../dom.js';
import { buildAgendaItemsFromTopics } from '../modules.js';
import { validateMathExpr } from '../math-expr.js';
import { parseDelimitedChartData, applyTabularDataToChartCfg } from '../chart-data.js';
import { deepClone, alignModuleBounds, reorderModuleZ } from './history.js';
import {
  MODULE_KINDS,
  MODULE_ICONS,
  MODULE_NAMES,
  CHART_KINDS,
  CHART_KIND_NAMES,
  CHART_KIND_META,
  CHART_LINE_STYLES,
  resolveLineStyle,
  getDefaultChartConfig,
  adaptChartConfig,
  getDefaultConfig,
  getKpiCardsLayout,
  applyRichSelectionColor,
  sanitizeRichInlineHtml,
  DECK_THEMES,
  THEME_PATTERNS,
  THEME_FONT_PRESETS,
  getAllDeckThemes,
  loadBrandKits
} from './defaults.js';
import { renderSlideMiniPreview } from './preview.js';
import { createChartMiniThumb, openChartGalleryModal } from './chart-gallery.js';

const THEME_COLOR_FIELDS = [
  { key: 'bg', alias: null, label: 'Hintergrund (bg)' },
  { key: 'panel', alias: null, label: 'Panel (panel)' },
  { key: 'txt', alias: 'ink', label: 'Textfarbe (txt)' },
  { key: 'mut', alias: 'muted', label: 'Sekundärtext (mut)' },
  { key: 'blue', alias: 'accent', label: 'Akzentfarbe 1 (blue)' },
  { key: 'purple', alias: 'accent2', label: 'Akzentfarbe 2 (purple)' },
  { key: 'line', alias: null, label: 'Rahmen & Linien (line)' }
];

const NESTABLE_MODULE_KINDS = MODULE_KINDS.filter((k) => k !== 'panel' && k !== 'grid2');

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function mk(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function toHexColor(val, fallback = '#38bdf8') {
  const s = String(val || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return fallback;
}

async function uploadOrReadAssetFile(file) {
  if (!file || typeof FileReader === 'undefined') return '';
  const dataUrl = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
  if (!dataUrl) return '';
  if (typeof window !== 'undefined' && window.location?.protocol !== 'file:' && typeof fetch === 'function') {
    try {
      const res = await fetch('/__assets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: file.name || 'bild.png', dataUrl })
      });
      if (res.ok) {
        const json = await res.json();
        if (json && json.ok && json.src) return json.src;
      }
    } catch (_) {}
  }
  return dataUrl;
}

async function uploadRawMediaFile(file, scope = 'deck') {
  if (!file) return '';
  if (typeof window !== 'undefined' && window.location?.protocol !== 'file:' && typeof fetch === 'function') {
    try {
      const qs = `filename=${encodeURIComponent(file.name || 'video.mp4')}&scope=${encodeURIComponent(scope)}`;
      const res = await fetch(`/__assets/upload-raw?${qs}`, {
        method: 'POST',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file
      });
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        if (json && json.ok && json.src) return json.src;
      }
    } catch (_) {}
  }
  return '';
}

async function captureVideoPosterDataUrl(videoSrc, seekSec = 0.5) {
  if (!videoSrc || typeof document === 'undefined') return '';
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch (_) {}
      resolve(val);
    };
    const timer = setTimeout(() => finish(''), 6000);
    v.addEventListener('error', () => finish(''));
    v.addEventListener('loadeddata', () => {
      const targetTime = Math.min(Math.max(0.1, Number(seekSec) || 0.5), Math.max(0, (v.duration || 1) - 0.1));
      try { v.currentTime = targetTime; } catch (_) { finish(''); }
    });
    v.addEventListener('seeked', () => {
      try {
        const vw = v.videoWidth || 640;
        const vh = v.videoHeight || 360;
        const maxW = 960;
        const scale = vw > maxW ? maxW / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) { finish(''); return; }
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL('image/jpeg', 0.85));
      } catch (_) {
        finish('');
      }
    });
    v.src = videoSrc;
  });
}

/**
 * Renders the Topics & Slides filmstrip outline into `.ed-outline`.
 * Preserves E2E selectors `.ed-topic-header` and `.ed-slide-item` and supports
 * live 16:9 miniature thumbnails plus HTML5 drag-and-drop slide reordering.
 */
export function renderOutline(containerEl, state, callbacks) {
  if (!containerEl) return;
  const { spec, curTopic, curSlide, selectedSlideKeys = new Set() } = state;
  const topics = spec?.topics || [];
  const totalSlides = topics.reduce((acc, t) => acc + (t.slides?.length || 0), 0);

  if (typeof containerEl.querySelectorAll === 'function') {
    containerEl.querySelectorAll('.ed-slide-thumb').forEach((el) => {
      if (el._miniRo) {
        el._miniRo.disconnect();
        el._miniRo = null;
      }
    });
  }
  containerEl.innerHTML = '';

  const topActions = mk('div', 'ed-outline-top');
  const addTopicBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Neues Thema');
  addTopicBtn.type = 'button';
  addTopicBtn.id = 'btn-add-topic';
  addTopicBtn.addEventListener('click', () => callbacks.onAddTopic());
  topActions.appendChild(addTopicBtn);
  containerEl.appendChild(topActions);

  const selectedRefs = [];
  if (selectedSlideKeys && selectedSlideKeys.size > 0) {
    topics.forEach((t, ti) => {
      (t.slides || []).forEach((_, si) => {
        if (selectedSlideKeys.has(`${ti}:${si}`)) selectedRefs.push({ ti, si });
      });
    });
  }

  if (selectedRefs.length > 0) {
    const bulkBar = mk('div', 'ed-outline-bulk-bar');
    bulkBar.id = 'ed-outline-bulk-bar';
    const cntLbl = mk('div', 'ed-outline-bulk-count', `${selectedRefs.length} ${selectedRefs.length === 1 ? 'Folie' : 'Folien'} ausgewählt`);
    const targetRow = mk('div', 'ed-outline-bulk-row');
    const topicSel = document.createElement('select');
    topicSel.id = 'sel-bulk-target-topic';
    topicSel.className = 'ed-input';
    topics.forEach((t, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      opt.textContent = `${idx + 1}. ${t.name || `Thema ${idx + 1}`}`;
      topicSel.appendChild(opt);
    });
    const moveBtn = mk('button', 'ed-btn ed-btn-xs', '→ Verschieben');
    moveBtn.type = 'button';
    moveBtn.id = 'btn-bulk-move-topic';
    moveBtn.addEventListener('click', () => callbacks.onBulkMoveSlidesToTopic?.(selectedRefs, Number(topicSel.value)));
    targetRow.append(topicSel, moveBtn);

    const actRow = mk('div', 'ed-outline-bulk-row');
    const dupBulkBtn = mk('button', 'ed-btn ed-btn-xs', '⧉ Duplizieren');
    dupBulkBtn.type = 'button';
    dupBulkBtn.id = 'btn-bulk-dup';
    dupBulkBtn.addEventListener('click', () => callbacks.onBulkDuplicateSlides?.(selectedRefs));

    const delBulkBtn = mk('button', 'ed-btn ed-btn-xs danger', '🗑 Löschen');
    delBulkBtn.type = 'button';
    delBulkBtn.id = 'btn-bulk-del';
    delBulkBtn.disabled = selectedRefs.length >= totalSlides;
    delBulkBtn.addEventListener('click', () => callbacks.onBulkDeleteSlides?.(selectedRefs));

    const hideBulkBtn = mk('button', 'ed-btn ed-btn-xs', '👁 Ausblenden');
    hideBulkBtn.type = 'button';
    hideBulkBtn.id = 'btn-bulk-hide';
    hideBulkBtn.title = 'Ausgewählte Folien ein-/ausblenden';
    hideBulkBtn.addEventListener('click', () => callbacks.onBulkToggleSlideHidden?.(selectedRefs));

    const clrBulkBtn = mk('button', 'ed-btn ed-btn-xs', '✕');
    clrBulkBtn.type = 'button';
    clrBulkBtn.id = 'btn-bulk-clear';
    clrBulkBtn.title = 'Auswahl aufheben';
    clrBulkBtn.addEventListener('click', () => callbacks.onClearSlideSelection?.());

    actRow.append(dupBulkBtn, hideBulkBtn, delBulkBtn, clrBulkBtn);
    bulkBar.append(cntLbl, targetRow, actRow);
    containerEl.appendChild(bulkBar);
  }

  let dragSrc = null;
  const clearDropMarks = () => {
    if (typeof containerEl.querySelectorAll !== 'function') return;
    containerEl.querySelectorAll('.ed-drop-before, .ed-drop-after, .ed-drop-into').forEach((el) => {
      el.classList.remove('ed-drop-before', 'ed-drop-after', 'ed-drop-into');
    });
  };

  let globalCounter = 0;

  topics.forEach((topic, ti) => {
    const topicWrap = mk('div', 'ed-topic-group');

    const th = mk('div', 'ed-topic-header' + (ti === curTopic ? ' active' : ''));
    th.dataset.topic = String(ti);
    th.draggable = true;

    const thGrip = mk('span', 'ed-drag-handle', '⠿');
    thGrip.title = 'Thema ziehen zum Sortieren';

    const thLabel = mk('span', 'ed-topic-name', topic.name || `Thema ${ti + 1}`);
    thLabel.title = 'Doppelklick zum Umbenennen';
    thLabel.addEventListener('click', () => callbacks.onSelectSlide(ti, 0));
    thLabel.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startInlineRename(thLabel, topic.name || '', (nextName) => {
        if (nextName) callbacks.onRenameTopic(ti, nextName);
      });
    });

    const thTools = mk('span', 'ed-outline-tools');
    const addSl = iconBtn('+', 'Folie hinzufügen', () => callbacks.onAddSlideInTopic(ti));
    const upT = iconBtn('↑', 'Thema nach oben', () => callbacks.onMoveTopic(ti, -1), ti === 0);
    const dnT = iconBtn('↓', 'Thema nach unten', () => callbacks.onMoveTopic(ti, 1), ti >= topics.length - 1);
    const dupT = iconBtn('⧉', 'Thema duplizieren', () => callbacks.onDuplicateTopic(ti));
    const delT = iconBtn('×', 'Thema löschen', () => callbacks.onDeleteTopic(ti), topics.length <= 1);
    delT.classList.add('danger');

    thTools.append(addSl, upT, dnT, dupT, delT);
    th.append(thGrip, thLabel);
    if (topic.speaker && String(topic.speaker).trim()) {
      const spBadge = mk('span', 'ed-topic-speaker', String(topic.speaker).trim());
      spBadge.title = `Sprecher: ${topic.speaker}` + (Number(topic.durationMin) > 0 ? ` (${topic.durationMin} Min.)` : '');
      if (topic.speakerColor) {
        spBadge.style.borderColor = topic.speakerColor;
        spBadge.style.color = topic.speakerColor;
      }
      th.appendChild(spBadge);
    }
    th.appendChild(thTools);

    th.addEventListener('dragstart', (e) => {
      if (e.target.closest('button, input')) {
        e.preventDefault();
        return;
      }
      dragSrc = { kind: 'topic', ti };
      if (e.dataTransfer) {
        e.dataTransfer.setData('application/x-showkit-topic', JSON.stringify(dragSrc));
        e.dataTransfer.effectAllowed = 'move';
      }
      th.classList.add('ed-dragging');
    });
    th.addEventListener('dragend', () => {
      dragSrc = null;
      th.classList.remove('ed-dragging');
      clearDropMarks();
    });
    th.addEventListener('dragover', (e) => {
      if (!dragSrc) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      clearDropMarks();
      if (dragSrc.kind === 'topic') {
        const rect = th.getBoundingClientRect();
        const isAfter = rect.height ? (e.clientY >= rect.top + rect.height / 2) : false;
        th.classList.add(isAfter ? 'ed-drop-after' : 'ed-drop-before');
      } else {
        th.classList.add('ed-drop-into');
      }
    });
    th.addEventListener('dragleave', () => th.classList.remove('ed-drop-into', 'ed-drop-before', 'ed-drop-after'));
    th.addEventListener('drop', (e) => {
      if (!dragSrc) return;
      e.preventDefault();
      e.stopPropagation();
      const src = dragSrc;
      dragSrc = null;
      clearDropMarks();
      if (src.kind === 'topic') {
        const rect = th.getBoundingClientRect();
        const isAfter = rect.height ? (e.clientY >= rect.top + rect.height / 2) : false;
        callbacks.onReorderTopic?.(src.ti, isAfter ? ti + 1 : ti);
      } else if (src.kind === 'slides') {
        callbacks.onReorderSlides?.(src.slides, ti, (topic.slides || []).length);
      } else {
        callbacks.onReorderSlide?.(src.ti, src.si, ti, (topic.slides || []).length);
      }
    });

    topicWrap.addEventListener('dragover', (e) => {
      if (!dragSrc || dragSrc.kind === 'topic') return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      clearDropMarks();
      topicWrap.classList.add('ed-drop-into');
    });
    topicWrap.addEventListener('dragleave', (e) => {
      if (!topicWrap.contains(e.relatedTarget)) topicWrap.classList.remove('ed-drop-into');
    });
    topicWrap.addEventListener('drop', (e) => {
      if (!dragSrc || dragSrc.kind === 'topic') return;
      e.preventDefault();
      e.stopPropagation();
      const src = dragSrc;
      dragSrc = null;
      clearDropMarks();
      if (src.kind === 'slides') {
        callbacks.onReorderSlides?.(src.slides, ti, (topic.slides || []).length);
      } else {
        callbacks.onReorderSlide?.(src.ti, src.si, ti, (topic.slides || []).length);
      }
    });

    topicWrap.appendChild(th);

    const slides = topic.slides || [];
    slides.forEach((slide, si) => {
      globalCounter++;
      const isActive = ti === curTopic && si === curSlide;
      const isMultiSelected = selectedSlideKeys.has(`${ti}:${si}`);
      const item = mk(
        'div',
        'ed-slide-item'
          + (isActive ? ' active' : '')
          + (isMultiSelected ? ' selected' : '')
          + (slide.hidden ? ' is-hidden-slide' : '')
      );
      item.dataset.topic = String(ti);
      item.dataset.slide = String(si);
      item.draggable = true;

      const cardTop = mk('div', 'ed-slide-card-top');
      const thumbEl = mk('div', 'ed-slide-thumb');
      renderSlideMiniPreview(thumbEl, spec, ti, si);

      const selChk = document.createElement('input');
      selChk.type = 'checkbox';
      selChk.className = 'ed-slide-check';
      selChk.checked = isMultiSelected;
      selChk.title = 'Folie für Mehrfachauswahl markieren';
      selChk.addEventListener('click', (e) => {
        e.stopPropagation();
        callbacks.onToggleSlideSelect?.(ti, si, 'toggle');
      });

      const tools = mk('span', 'ed-outline-tools ed-slide-card-tools');
      const hideS = iconBtn(slide.hidden ? '🙈' : '👁', slide.hidden ? 'Folie einblenden' : 'Folie ausblenden', () => callbacks.onToggleSlideHidden?.(ti, si));
      hideS.dataset.slideHide = '1';
      if (slide.hidden) hideS.classList.add('active');
      const isFav = Boolean(callbacks.isSlideFavorite?.(slide));
      const favS = iconBtn(isFav ? '★' : '☆', isFav ? 'Aus Favoriten entfernen' : 'Folie als globalen Favoriten speichern', () => callbacks.onSaveSlideAsFavorite?.(ti, si));
      favS.classList.add('ed-slide-fav-btn');
      if (isFav) favS.classList.add('active');
      const upS = iconBtn('↑', 'Folie nach oben', () => callbacks.onMoveSlide(ti, si, -1), si === 0);
      const dnS = iconBtn('↓', 'Folie nach unten', () => callbacks.onMoveSlide(ti, si, 1), si >= slides.length - 1);
      const dupS = iconBtn('⧉', 'Folie duplizieren', () => callbacks.onDuplicateSlideAt(ti, si));
      const delS = iconBtn('×', 'Folie löschen', () => callbacks.onDeleteSlideAt(ti, si), slides.length <= 1 && topics.length <= 1);
      delS.classList.add('danger');
      tools.append(hideS, favS, dupS, upS, dnS, delS);
      cardTop.append(thumbEl, selChk, tools);

      const metaRow = mk('div', 'ed-slide-meta');
      const slGrip = mk('span', 'ed-drag-handle', '⠿');
      slGrip.title = 'Folie ziehen zum Sortieren';
      const numSpan = mk('span', 'ed-slide-num', String(globalCounter));
      const titleText = slide.menuTitle || slide.title || 'Ohne Titel';
      const titleSpan = mk('span', 'ed-slide-title', titleText);
      const countSpan = mk('span', 'ed-slide-count', String((slide.modules || []).length));
      metaRow.append(slGrip, numSpan, titleSpan);
      if (slide.status === 'draft' || slide.status === 'review' || slide.status === 'approved') {
        const dot = mk('span', `ed-slide-status-dot status-${slide.status}`);
        const statusLabels = { draft: 'Entwurf', review: 'Review', approved: 'Fertig' };
        dot.title = `Status: ${statusLabels[slide.status]}`;
        metaRow.appendChild(dot);
      }
      if (slide.notes && String(slide.notes).trim()) {
        const noteInd = mk('span', 'ed-slide-note-badge', '📝');
        noteInd.title = 'Sprechernotizen vorhanden';
        metaRow.appendChild(noteInd);
      }
      metaRow.appendChild(countSpan);

      item.append(cardTop, metaRow);
      item.addEventListener('click', (e) => {
        if (e.target.closest('button, input')) return;
        if (e.shiftKey) {
          callbacks.onToggleSlideSelect?.(ti, si, 'shift');
        } else if (e.metaKey || e.ctrlKey) {
          callbacks.onToggleSlideSelect?.(ti, si, 'cmd');
        } else {
          callbacks.onSelectSlide(ti, si);
        }
      });

      item.addEventListener('dragstart', (e) => {
        e.stopPropagation();
        if (selectedSlideKeys.has(`${ti}:${si}`) && selectedRefs.length > 1) {
          dragSrc = { kind: 'slides', slides: selectedRefs };
          if (e.dataTransfer) {
            e.dataTransfer.setData('application/x-showkit-slides', JSON.stringify(dragSrc));
            e.dataTransfer.effectAllowed = 'move';
          }
          containerEl.querySelectorAll('.ed-slide-item.selected').forEach((el) => el.classList.add('ed-dragging'));
        } else {
          dragSrc = { kind: 'slide', ti, si };
          if (e.dataTransfer) {
            e.dataTransfer.setData('application/x-showkit-slide', JSON.stringify(dragSrc));
            e.dataTransfer.effectAllowed = 'move';
          }
          item.classList.add('ed-dragging');
        }
      });
      item.addEventListener('dragend', () => {
        dragSrc = null;
        containerEl.querySelectorAll('.ed-slide-item.ed-dragging').forEach((el) => el.classList.remove('ed-dragging'));
        clearDropMarks();
      });
      item.addEventListener('dragover', (e) => {
        if (!dragSrc || dragSrc.kind === 'topic') return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const rect = item.getBoundingClientRect();
        const isAfter = rect.height ? (e.clientY >= rect.top + rect.height / 2) : false;
        clearDropMarks();
        item.classList.add(isAfter ? 'ed-drop-after' : 'ed-drop-before');
      });
      item.addEventListener('dragleave', () => {
        item.classList.remove('ed-drop-before', 'ed-drop-after');
      });
      item.addEventListener('drop', (e) => {
        if (!dragSrc || dragSrc.kind === 'topic') return;
        e.preventDefault();
        e.stopPropagation();
        const rect = item.getBoundingClientRect();
        const isAfter = rect.height ? (e.clientY >= rect.top + rect.height / 2) : false;
        const src = dragSrc;
        dragSrc = null;
        clearDropMarks();
        const targetIdx = isAfter ? si + 1 : si;
        if (src.kind === 'slides') {
          callbacks.onReorderSlides?.(src.slides, ti, targetIdx);
        } else {
          callbacks.onReorderSlide?.(src.ti, src.si, ti, targetIdx);
        }
      });

      topicWrap.appendChild(item);
    });

    containerEl.appendChild(topicWrap);
  });
}

/**
 * Aktualisiert gezielt nur die Mini-Vorschau und Metazähler der aktiven Folie im
 * linken Filmstreifen (statt bei jedem Modul-Move/Edit das gesamte Deck neu zu rendern).
 * @param {HTMLElement} containerEl
 * @param {{ spec: Object, curTopic: number, curSlide: number }} state
 * @returns {boolean}
 */
export function updateActiveOutlineSlide(containerEl, state) {
  if (!containerEl || typeof containerEl.querySelector !== 'function') return false;
  const { spec, curTopic, curSlide } = state || {};
  const slide = spec?.topics?.[curTopic]?.slides?.[curSlide];
  if (!slide) return false;
  const item = containerEl.querySelector(`.ed-slide-item[data-topic="${curTopic}"][data-slide="${curSlide}"]`);
  if (!item) return false;

  const thumbEl = item.querySelector('.ed-slide-thumb');
  if (thumbEl) {
    renderSlideMiniPreview(thumbEl, spec, curTopic, curSlide);
  }
  const countEl = item.querySelector('.ed-slide-count');
  if (countEl) {
    countEl.textContent = String((slide.modules || []).length);
  }
  const titleEl = item.querySelector('.ed-slide-title');
  if (titleEl) {
    titleEl.textContent = slide.menuTitle || slide.title || 'Ohne Titel';
  }
  return true;
}

/**
 * Aktualisiert nur die X/Y/Breite/Höhe-Eingabefelder eines bereits offenen
 * Modul-Inspektors, ohne das gesamte Inspector-DOM samt Mini-Chart neu aufzubauen.
 * @param {HTMLElement} containerEl
 * @param {{ x: number, y: number, w: number, h: number }} bounds
 * @returns {boolean}
 */
export function updateInspectorBounds(containerEl, bounds) {
  if (!containerEl || !bounds || typeof containerEl.querySelectorAll !== 'function') return false;
  const inputs = containerEl.querySelectorAll('.ed-pos-inp[data-bound-key]');
  if (!inputs || !inputs.length) return false;
  const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
  let updated = 0;
  inputs.forEach((inp) => {
    const key = inp.dataset?.boundKey;
    if (!key || bounds[key] === undefined) return;
    if (activeEl !== inp) {
      inp.value = String(Math.round(bounds[key]));
    }
    updated += 1;
  });
  return updated > 0;
}

function iconBtn(label, title, onClick, disabled = false) {
  const b = mk('button', 'ed-mini-btn', label);
  b.type = 'button';
  b.title = title;
  b.disabled = !!disabled;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!b.disabled) onClick();
  });
  return b;
}

function startInlineRename(targetEl, currentVal, onSave) {
  const input = mk('input', 'ed-inline-rename');
  input.type = 'text';
  input.value = currentVal;
  targetEl.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const finish = (commit) => {
    if (done) return;
    done = true;
    const val = input.value.trim();
    if (commit && val && val !== currentVal) {
      onSave(val);
    } else {
      targetEl.textContent = currentVal;
      input.replaceWith(targetEl);
    }
  };
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
    }
  });
}

/**
 * Renders the right-hand Inspector panel with tabs:
 * `module` (Module properties), `slide` (Slide & Topic), `deck` (Deck & Theme).
 */
export function renderInspector(containerEl, state, callbacks) {
  if (!containerEl) return;
  const {
    spec,
    curTopic,
    curSlide,
    selectedModule,
    inspectorTab = 'slide',
    slideCanvasModified = false
  } = state;

  const activeTab = inspectorTab === 'module' && !selectedModule ? 'slide' : inspectorTab;
  const prevBody = typeof containerEl.querySelector === 'function' ? containerEl.querySelector('.ed-insp-body') : null;
  const scrollPrev = prevBody ? prevBody.scrollTop : (containerEl.scrollTop || 0);

  containerEl.innerHTML = '';

  const tabBar = mk('div', 'ed-insp-tabs');
  const tabs = [
    { id: 'module', label: 'Modul', disabled: !selectedModule },
    { id: 'slide', label: 'Folie' },
    { id: 'deck', label: 'Deck & Theme' }
  ];
  tabs.forEach((t) => {
    const btn = mk('button', 'ed-insp-tab' + (activeTab === t.id ? ' active' : ''), t.label);
    btn.type = 'button';
    btn.dataset.inspTab = t.id;
    btn.disabled = !!t.disabled;
    btn.addEventListener('click', () => callbacks.onSwitchInspectorTab(t.id));
    tabBar.appendChild(btn);
  });
  containerEl.appendChild(tabBar);

  const body = mk('div', 'ed-insp-body');
  containerEl.appendChild(body);

  const slideModules = Array.isArray(state.slideModules)
    ? state.slideModules
    : (spec?.topics?.[curTopic]?.slides?.[curSlide]?.modules || []);

  if (activeTab === 'module' && selectedModule) {
    let prevSlide = null;
    if (curSlide > 0) {
      prevSlide = spec?.topics?.[curTopic]?.slides?.[curSlide - 1] || null;
    } else if (curTopic > 0) {
      const prevSlides = spec?.topics?.[curTopic - 1]?.slides || [];
      prevSlide = prevSlides[prevSlides.length - 1] || null;
    }
    const prevSlideMorphIds = Array.from(
      new Set(
        (prevSlide?.modules || [])
          .map((m) => (m && typeof m.morphId === 'string' ? m.morphId.trim() : ''))
          .filter(Boolean)
      )
    );
    renderModuleInspector(body, selectedModule, callbacks, {
      slideModules,
      topics: spec?.topics || [],
      curTopic,
      prevSlideMorphIds
    });
  } else if (activeTab === 'deck') {
    renderDeckThemeInspector(body, spec, callbacks);
  } else {
    renderSlideTopicInspector(body, spec, curTopic, curSlide, slideCanvasModified, callbacks);
  }

  body.scrollTop = scrollPrev;
}

/* ============================================================================
 * 1. SLIDE & TOPIC INSPECTOR
 * ============================================================================ */

function renderSlideTopicInspector(container, spec, ti, si, slideCanvasModified, callbacks) {
  const topic = spec?.topics?.[ti];
  const slide = topic?.slides?.[si];
  if (!topic || !slide) {
    container.appendChild(mk('div', 'ed-insp-empty', 'Keine Folie ausgewählt.'));
    return;
  }

  const hasEditorCoords = (slide.modules || []).some((m) => m && m._editor);

  const secSlide = section('Aktuelle Folie');
  secSlide.appendChild(
    fieldInput('Folientitel', slide.title || '', 'text', (v, commit) => {
      callbacks.onUpdateSlideProps({ title: v }, commit);
    })
  );
  secSlide.appendChild(
    fieldInput('Menü-Kurztitel (optional)', slide.menuTitle || '', 'text', (v, commit) => {
      callbacks.onUpdateSlideProps({ menuTitle: v || undefined }, commit);
    })
  );
  const slideSpeakerField = fieldInput('Sprecher-Override (Folie, optional)', slide.speaker || '', 'text', (v, commit) => {
    callbacks.onUpdateSlideProps({ speaker: v.trim() || undefined }, commit);
  });
  const slideSpInp = slideSpeakerField.querySelector('input');
  if (slideSpInp) {
    slideSpInp.id = 'inp-slide-speaker';
    slideSpInp.placeholder = topic.speaker ? `Erbt von Thema: ${topic.speaker}` : 'z.B. Anna';
  }
  secSlide.appendChild(slideSpeakerField);

  const slideFooterField = fieldInput('Footer-Override (Folie, optional)', slide.footerText || '', 'text', (v, commit) => {
    callbacks.onUpdateSlideProps({ footerText: v || undefined }, commit);
  });
  const slideFtInp = slideFooterField.querySelector('input');
  if (slideFtInp) {
    slideFtInp.id = 'inp-slide-footer';
    const mFt = (spec.master && (spec.master.footerText || spec.master.footer)) || '';
    slideFtInp.placeholder = mFt ? `Erbt von Master: ${mFt}` : 'z.B. Vertraulich · Abschnitt A';
  }
  secSlide.appendChild(slideFooterField);
  const hideFooterRow = fieldCheckbox('Footer auf dieser Folie ausblenden', !!slide.hideFooter, (checked) => {
    callbacks.onUpdateSlideProps({ hideFooter: checked }, true);
  });
  const hideFtChk = hideFooterRow.querySelector('input');
  if (hideFtChk) hideFtChk.id = 'inp-slide-hide-footer';
  secSlide.appendChild(hideFooterRow);
  secSlide.appendChild(
    fieldCheckbox('Zentriertes Layout (centered)', !!slide.centered, (checked) => {
      callbacks.onUpdateSlideProps({ centered: checked }, true);
    })
  );
  secSlide.appendChild(
    fieldCheckbox('Zahlen beim Öffnen animieren (countUp)', !!slide.countUp, (checked) => {
      callbacks.onUpdateSlideProps({ countUp: checked }, true);
    })
  );

  const slideDesignRow = mk('div', 'ed-field');
  slideDesignRow.appendChild(mk('label', 'ed-field-label', 'Folien-Design-Stil (Override)'));
  const slideDesignSel = document.createElement('select');
  slideDesignSel.className = 'ed-input';
  slideDesignSel.id = 'inp-slide-design-style';
  [
    ['auto', 'Automatisch (vom Deck-Theme)'],
    ['consulting', 'Consulting'],
    ['corporate', 'Corporate'],
    ['editorial', 'Editorial'],
    ['dashboard', 'Dashboard']
  ].forEach(([val, lbl]) => {
    const opt = document.createElement('option');
    opt.value = val;
    opt.textContent = lbl;
    slideDesignSel.appendChild(opt);
  });
  slideDesignSel.value = slide.designStyle || 'auto';
  slideDesignSel.addEventListener('change', () => {
    const v = slideDesignSel.value;
    callbacks.onUpdateSlideProps({ designStyle: v === 'auto' ? undefined : v }, true);
  });
  slideDesignRow.appendChild(slideDesignSel);
  secSlide.appendChild(slideDesignRow);
  container.appendChild(secSlide);

  const secBg = section('Folien-Hintergrund');
  secBg.id = 'ed-slide-bg-section';
  const curBg = slide.background ? { ...slide.background } : {};
  const emitBg = (patch, commit = true) => {
    const next = { ...curBg, ...patch };
    Object.keys(next).forEach((k) => {
      if (next[k] === '' || next[k] === undefined || next[k] === null) delete next[k];
    });
    const isEmpty = Object.keys(next).length === 0;
    Object.assign(curBg, patch);
    callbacks.onUpdateSlideProps({ background: isEmpty ? null : next }, commit);
  };

  // Theme-Flip (Standard | Dunkel | Hell)
  const themeFlipRow = mk('div', 'ed-field');
  themeFlipRow.appendChild(mk('label', 'ed-field-label', 'Folien-Theme'));
  const themeFlipBtns = mk('div', 'ed-seg-group');
  [
    ['', 'Standard'],
    ['dark', 'Dunkel'],
    ['light', 'Hell']
  ].forEach(([mode, lbl]) => {
    const b = mk('button', 'ed-btn ed-btn-xs' + ((curBg.themeMode || '') === mode ? ' active' : ''), lbl);
    b.type = 'button';
    b.addEventListener('click', () => {
      themeFlipBtns.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      emitBg({ themeMode: mode || undefined }, true);
    });
    themeFlipBtns.appendChild(b);
  });
  themeFlipRow.appendChild(themeFlipBtns);
  secBg.appendChild(themeFlipRow);

  // Farbe + Verlauf-Presets
  const bgColorRow = mk('div', 'ed-field');
  bgColorRow.appendChild(mk('label', 'ed-field-label', 'Hintergrund-Farbe / Verlauf'));
  const bgColorInpWrap = mk('div', 'ed-row-gap');
  const bgColorInp = document.createElement('input');
  bgColorInp.type = 'text';
  bgColorInp.className = 'ed-input';
  bgColorInp.placeholder = '#0f172a oder linear-gradient(...)';
  bgColorInp.value = curBg.gradient || curBg.color || '';
  bgColorInp.addEventListener('change', () => {
    const v = bgColorInp.value.trim();
    if (!v) emitBg({ color: undefined, gradient: undefined }, true);
    else if (v.includes('gradient')) emitBg({ gradient: v, color: undefined }, true);
    else emitBg({ color: v, gradient: undefined }, true);
  });
  bgColorInpWrap.appendChild(bgColorInp);
  bgColorRow.appendChild(bgColorInpWrap);

  const bgPresetGrid = mk('div', 'ed-bg-preset-grid');
  [
    ['#070d1a', 'Tiefblau'],
    ['#0f172a', 'Slate'],
    ['#f8fafc', 'Hellgrau'],
    ['#ffffff', 'Weiß'],
    ['linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', 'Navy-Verlauf'],
    ['linear-gradient(135deg, #090d16 0%, #3b0764 100%)', 'Violett-Verlauf'],
    ['linear-gradient(135deg, #042f2e 0%, #0f172a 100%)', 'Teal-Verlauf'],
    ['linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)', 'Silber-Verlauf']
  ].forEach(([val, title]) => {
    const sw = mk('button', 'ed-btn ed-btn-xs');
    sw.type = 'button';
    sw.title = title;
    sw.style.background = val;
    sw.style.height = '22px';
    sw.style.border = '1px solid rgba(148,163,184,0.35)';
    sw.addEventListener('click', () => {
      bgColorInp.value = val;
      if (val.includes('gradient')) emitBg({ gradient: val, color: undefined }, true);
      else emitBg({ color: val, gradient: undefined }, true);
    });
    bgPresetGrid.appendChild(sw);
  });
  bgColorRow.appendChild(bgPresetGrid);
  secBg.appendChild(bgColorRow);

  // Bild-URL + Medien-Picker-Button
  const bgImgRow = mk('div', 'ed-field');
  bgImgRow.appendChild(mk('label', 'ed-field-label', 'Hintergrund-Bild (URL)'));
  const bgImgWrap = mk('div', 'ed-row-gap');
  const bgImgInp = document.createElement('input');
  bgImgInp.type = 'text';
  bgImgInp.className = 'ed-input';
  bgImgInp.placeholder = 'https://... oder assets/...';
  bgImgInp.value = curBg.image || '';
  bgImgInp.addEventListener('change', () => {
    emitBg({ image: bgImgInp.value.trim() || undefined }, true);
  });
  bgImgWrap.appendChild(bgImgInp);
  if (typeof callbacks.onOpenMediaPicker === 'function') {
    const pickBtn = mk('button', 'ed-btn ed-btn-xs', 'Medien');
    pickBtn.type = 'button';
    pickBtn.addEventListener('click', () => {
      callbacks.onOpenMediaPicker({
        filterKind: 'image',
        title: 'Hintergrundbild wählen',
        onPick: (item) => {
          const url = typeof item === 'string' ? item : item?.url;
          if (url) {
            bgImgInp.value = url;
            emitBg({ image: url }, true);
          }
        }
      });
    });
    bgImgWrap.appendChild(pickBtn);
  }
  bgImgRow.appendChild(bgImgWrap);
  secBg.appendChild(bgImgRow);

  // imageFit & imagePos
  const bgFitRow = mk('div', 'ed-row-2');
  const fitField = mk('div', 'ed-field');
  fitField.appendChild(mk('label', 'ed-field-label', 'Einpassung'));
  const fitSel = document.createElement('select');
  fitSel.className = 'ed-select';
  [['cover', 'Cover'], ['contain', 'Contain'], ['fill', 'Fill']].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    fitSel.appendChild(o);
  });
  fitSel.value = curBg.imageFit || 'cover';
  fitSel.addEventListener('change', () => emitBg({ imageFit: fitSel.value }, true));
  fitField.appendChild(fitSel);

  const posField = mk('div', 'ed-field');
  posField.appendChild(mk('label', 'ed-field-label', 'Position'));
  const posSel = document.createElement('select');
  posSel.className = 'ed-select';
  [['center', 'Mitte'], ['top', 'Oben'], ['bottom', 'Unten'], ['left', 'Links'], ['right', 'Rechts']].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    posSel.appendChild(o);
  });
  posSel.value = curBg.imagePos || 'center';
  posSel.addEventListener('change', () => emitBg({ imagePos: posSel.value }, true));
  posField.appendChild(posSel);
  bgFitRow.append(fitField, posField);
  secBg.appendChild(bgFitRow);

  // Overlay-Farbe & Overlay-Deckkraft-Slider
  const bgOvRow = mk('div', 'ed-row-2');
  const ovColorField = mk('div', 'ed-field');
  ovColorField.appendChild(mk('label', 'ed-field-label', 'Overlay-Farbe'));
  const ovColorInp = document.createElement('input');
  ovColorInp.type = 'color';
  ovColorInp.className = 'ed-input';
  const ovColorRaw = curBg.overlayColor || curBg.overlay;
  ovColorInp.value = ovColorRaw && /^#[0-9a-f]{6}$/i.test(ovColorRaw) ? ovColorRaw : '#070d1a';
  ovColorInp.addEventListener('input', () => emitBg({ overlayColor: ovColorInp.value, overlay: undefined }, false));
  ovColorInp.addEventListener('change', () => emitBg({ overlayColor: ovColorInp.value, overlay: undefined }, true));
  ovColorField.appendChild(ovColorInp);

  const ovOpField = mk('div', 'ed-field');
  const ovOpVal = curBg.overlayOpacity !== undefined ? Number(curBg.overlayOpacity) : 0.45;
  const ovOpLbl = mk('label', 'ed-field-label', `Deckkraft (${Math.round(ovOpVal * 100)}%)`);
  const ovOpRange = document.createElement('input');
  ovOpRange.type = 'range';
  ovOpRange.min = '0';
  ovOpRange.max = '1';
  ovOpRange.step = '0.05';
  ovOpRange.value = String(ovOpVal);
  ovOpRange.addEventListener('input', () => {
    const v = Number(ovOpRange.value);
    ovOpLbl.textContent = `Deckkraft (${Math.round(v * 100)}%)`;
    emitBg({ overlayOpacity: v }, false);
  });
  ovOpRange.addEventListener('change', () => emitBg({ overlayOpacity: Number(ovOpRange.value) }, true));
  ovOpField.append(ovOpLbl, ovOpRange);
  bgOvRow.append(ovColorField, ovOpField);
  secBg.appendChild(bgOvRow);

  // Reset-Button
  const bgResetBtn = mk('button', 'ed-btn ed-btn-xs', 'Hintergrund zurücksetzen');
  bgResetBtn.type = 'button';
  bgResetBtn.addEventListener('click', () => {
    Object.keys(curBg).forEach((k) => delete curBg[k]);
    callbacks.onUpdateSlideProps({ background: null }, true);
    bgColorInp.value = '';
    bgImgInp.value = '';
    themeFlipBtns.querySelectorAll('button').forEach((x, idx) => x.classList.toggle('active', idx === 0));
  });
  secBg.appendChild(bgResetBtn);
  container.appendChild(secBg);

  const secNotes = section('Sprechernotizen (Markdown & Referent)');
  const notesWrap = mk('div', 'ed-field');
  const notesHeadRow = mk('div', 'ed-insp-notes-head');
  const notesLbl = mk('label', 'ed-field-label', 'Markdown-Notizen');
  const notesTabBar = mk('div', 'ed-insp-notes-tabs');
  const tabWrite = mk('button', 'ed-btn ed-btn-xs active', '✎ Markdown');
  tabWrite.type = 'button';
  tabWrite.dataset.inspNotesTab = 'write';
  const tabPrev = mk('button', 'ed-btn ed-btn-xs', '👁 Vorschau');
  tabPrev.type = 'button';
  tabPrev.dataset.inspNotesTab = 'preview';
  notesTabBar.append(tabWrite, tabPrev);
  notesHeadRow.append(notesLbl, notesTabBar);

  const notesTa = document.createElement('textarea');
  notesTa.id = 'ed-slide-notes';
  notesTa.className = 'ed-textarea';
  notesTa.rows = 4;
  notesTa.placeholder = 'Markdown unterstützt: **Fett**, *Kursiv*, ### Überschrift, - Aufzählung, > Hinweis, [⏱ Pause]...';
  notesTa.value = slide.notes || '';

  const notesPrev = mk('div', 'ed-insp-notes-preview md-notes-rendered');
  notesPrev.id = 'ed-insp-notes-preview';
  notesPrev.style.display = 'none';
  const syncInspNotesPreview = () => {
    const raw = notesTa.value.trim();
    if (raw) {
      notesPrev.classList.remove('empty');
      notesPrev.innerHTML = renderNotesMarkdown(raw);
    } else {
      notesPrev.classList.add('empty');
      notesPrev.textContent = 'Noch keine Sprechernotizen eingetragen.';
    }
  };
  syncInspNotesPreview();

  tabWrite.addEventListener('click', () => {
    tabWrite.classList.add('active');
    tabPrev.classList.remove('active');
    notesTa.style.display = '';
    notesPrev.style.display = 'none';
  });
  tabPrev.addEventListener('click', () => {
    tabPrev.classList.add('active');
    tabWrite.classList.remove('active');
    syncInspNotesPreview();
    notesTa.style.display = 'none';
    notesPrev.style.display = 'block';
  });

  notesTa.addEventListener('input', () => {
    syncInspNotesPreview();
    callbacks.onUpdateSlideProps({ notes: notesTa.value || undefined }, false);
  });
  notesTa.addEventListener('change', () => {
    syncInspNotesPreview();
    callbacks.onUpdateSlideProps({ notes: notesTa.value || undefined }, true);
  });
  notesWrap.append(notesHeadRow, notesTa, notesPrev);
  secNotes.appendChild(notesWrap);

  if (typeof callbacks.onOpenNotesDock === 'function') {
    const dockBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '⤢ Unten im großen Notiz-Editor öffnen (N)');
    dockBtn.type = 'button';
    dockBtn.id = 'btn-insp-notes-dock';
    dockBtn.style.marginBottom = '6px';
    dockBtn.addEventListener('click', () => callbacks.onOpenNotesDock());
    secNotes.appendChild(dockBtn);
  }
  if (typeof callbacks.onOpenPresenter === 'function') {
    const presBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '🎙 Referentenansicht öffnen (R)');
    presBtn.type = 'button';
    presBtn.id = 'btn-insp-presenter';
    presBtn.addEventListener('click', () => callbacks.onOpenPresenter());
    secNotes.appendChild(presBtn);
  }
  container.appendChild(secNotes);

  // Sichtbarkeit, Status & Kommentare
  const secMeta = section('Status & Kommentare');

  const hiddenWrap = mk('label', 'ed-check-row');
  const hiddenChk = document.createElement('input');
  hiddenChk.type = 'checkbox';
  hiddenChk.id = 'inp-slide-hidden';
  hiddenChk.checked = Boolean(slide.hidden);
  hiddenChk.addEventListener('change', () => {
    callbacks.onUpdateSlideProps({ hidden: hiddenChk.checked ? true : undefined }, true);
  });
  hiddenWrap.append(hiddenChk, mk('span', '', 'Folie im Export / Präsentation ausblenden'));
  secMeta.appendChild(hiddenWrap);

  const statusSel = document.createElement('select');
  statusSel.id = 'inp-slide-status';
  statusSel.className = 'ed-input';
  [
    { v: '', label: 'Kein Status' },
    { v: 'draft', label: 'Entwurf' },
    { v: 'review', label: 'Review' },
    { v: 'approved', label: 'Fertig' }
  ].forEach((opt) => {
    const o = document.createElement('option');
    o.value = opt.v;
    o.textContent = opt.label;
    statusSel.appendChild(o);
  });
  statusSel.value = slide.status || '';
  statusSel.addEventListener('change', () => {
    callbacks.onUpdateSlideProps({ status: statusSel.value || undefined }, true);
  });
  secMeta.appendChild(field('Folien-Status', statusSel));

  const commentsWrap = mk('div', 'ed-slide-comments');
  commentsWrap.id = 'ed-slide-comments';
  const comments = Array.isArray(slide.comments) ? slide.comments : [];
  const renderCommentsList = () => {
    commentsWrap.innerHTML = '';
    const hdr = mk('div', 'ed-subsection-title', `Kommentare (${comments.length})`);
    commentsWrap.appendChild(hdr);
    comments.forEach((c, cIdx) => {
      const cRow = mk('div', `ed-comment-item${c.resolved ? ' is-resolved' : ''}`);
      const cChk = document.createElement('input');
      cChk.type = 'checkbox';
      cChk.checked = Boolean(c.resolved);
      cChk.title = 'Als erledigt markieren';
      cChk.addEventListener('change', () => {
        const next = comments.map((it, idx) => (idx === cIdx ? { ...it, resolved: cChk.checked } : it));
        callbacks.onUpdateSlideProps({ comments: next }, true);
      });
      const cTxt = mk('span', 'ed-comment-text', c.text || '');
      const cDel = mk('button', 'ed-btn ed-btn-xs danger', '×');
      cDel.type = 'button';
      cDel.title = 'Kommentar löschen';
      cDel.addEventListener('click', () => {
        const next = comments.filter((_, idx) => idx !== cIdx);
        callbacks.onUpdateSlideProps({ comments: next.length ? next : undefined }, true);
      });
      cRow.append(cChk, cTxt, cDel);
      commentsWrap.appendChild(cRow);
    });
    const addRow = mk('div', 'ed-comment-add-row');
    const cInp = document.createElement('input');
    cInp.type = 'text';
    cInp.className = 'ed-input';
    cInp.placeholder = 'Neuer Kommentar...';
    const cAddBtn = mk('button', 'ed-btn ed-btn-xs', '+');
    cAddBtn.type = 'button';
    const submitComment = () => {
      const txt = cInp.value.trim();
      if (!txt) return;
      const next = [...comments, { id: `c_${Date.now()}`, text: txt, resolved: false }];
      callbacks.onUpdateSlideProps({ comments: next }, true);
    };
    cAddBtn.addEventListener('click', submitComment);
    cInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitComment(); }
    });
    addRow.append(cInp, cAddBtn);
    commentsWrap.appendChild(addRow);
  };
  renderCommentsList();
  secMeta.appendChild(commentsWrap);
  container.appendChild(secMeta);

  // Uebergang & Klick-Reihenfolge (Step-Timeline)
  const secAnim = section('Übergang & Klick-Reihenfolge');
  const transSel = document.createElement('select');
  transSel.id = 'inp-slide-transition';
  transSel.className = 'ed-input';
  const defTransOpt = document.createElement('option');
  defTransOpt.value = '';
  defTransOpt.textContent = 'Deck-Standard übernehmen';
  transSel.appendChild(defTransOpt);
  SLIDE_TRANSITIONS.forEach((tr) => {
    const o = document.createElement('option');
    o.value = tr.id;
    o.textContent = tr.name;
    transSel.appendChild(o);
  });
  transSel.value = slide.transition || '';
  transSel.addEventListener('change', () => {
    callbacks.onUpdateSlideProps({ transition: transSel.value || undefined }, true);
  });
  secAnim.appendChild(field('Folien-Übergang', transSel));

  const stepEntries = (slide.modules || [])
    .map((m, idx) => ({ m, idx, step: Number.isInteger(m?.step) && m.step > 0 ? m.step : 0 }))
    .filter((entry) => entry.step > 0)
    .sort((a, b) => (a.step - b.step) || (a.idx - b.idx));

  const stepListWrap = mk('div', 'ed-step-timeline');
  if (!stepEntries.length) {
    const emptyHint = mk(
      'div',
      'ed-field-hint',
      'Noch keine Klick-Schritte. Wähle ein Modul und setze "Erscheinen beim Klick".'
    );
    stepListWrap.appendChild(emptyHint);
  } else {
    stepEntries.forEach((entry, pos) => {
      const row = mk('div', 'ed-step-row');
      row.dataset.stepModIdx = String(entry.idx);
      const badge = mk('span', 'ed-step-badge', String(entry.step));
      const kindLabel = MODULE_NAMES[entry.m.type] || entry.m.type || 'Modul';
      const rawSnippet = entry.m.title || entry.m.text || (Array.isArray(entry.m.items) ? entry.m.items[0] : '') || '';
      const snippet = typeof rawSnippet === 'string' ? rawSnippet.replace(/<[^>]+>/g, '').trim().slice(0, 26) : '';
      const lblBtn = mk('button', 'ed-step-name', snippet ? `${kindLabel}: ${snippet}` : kindLabel);
      lblBtn.type = 'button';
      lblBtn.title = 'Modul auf der Bühne auswählen';
      lblBtn.addEventListener('click', () => callbacks.onSelectModuleByIndex?.(entry.idx));

      const animMini = document.createElement('select');
      animMini.className = 'ed-input ed-step-anim-sel';
      animMini.title = 'Einblend-Effekt';
      STEP_ANIMATIONS.forEach((an) => {
        const o = document.createElement('option');
        o.value = an.id;
        o.textContent = an.name.split(' ')[0];
        animMini.appendChild(o);
      });
      animMini.value = entry.m.anim || 'pop';
      animMini.addEventListener('change', () => {
        callbacks.onUpdateSlideStep?.(entry.idx, { anim: animMini.value });
      });

      const btnUp = mk('button', 'ed-btn ed-btn-xs', '▲');
      btnUp.type = 'button';
      btnUp.title = 'Einen Klick früher';
      btnUp.disabled = pos === 0;
      btnUp.addEventListener('click', () => callbacks.onReorderSlideStep?.(entry.idx, -1));

      const btnDown = mk('button', 'ed-btn ed-btn-xs', '▼');
      btnDown.type = 'button';
      btnDown.title = 'Einen Klick später';
      btnDown.disabled = pos === stepEntries.length - 1;
      btnDown.addEventListener('click', () => callbacks.onReorderSlideStep?.(entry.idx, 1));

      const btnClr = mk('button', 'ed-btn ed-btn-xs', '×');
      btnClr.type = 'button';
      btnClr.title = 'Klick-Schritt entfernen (sofort anzeigen)';
      btnClr.addEventListener('click', () => callbacks.onUpdateSlideStep?.(entry.idx, { step: 0 }));

      row.append(badge, lblBtn, animMini, btnUp, btnDown, btnClr);
      stepListWrap.appendChild(row);
    });
  }
  secAnim.appendChild(field('Klick-Reihenfolge (Steps)', stepListWrap));
  container.appendChild(secAnim);

  const secLayout = section('Layout-Modus');
  const statusBadge = mk(
    'div',
    'ed-layout-status',
    hasEditorCoords || slideCanvasModified
      ? 'Modus: Freies Canvas-Layout (_editor-Koordinaten aktiv)'
      : 'Modus: Automatisches Flow-Layout (responsiv)'
  );
  secLayout.appendChild(statusBadge);

  const restoreBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', 'Flow-Layout wiederherstellen');
  restoreBtn.type = 'button';
  restoreBtn.id = 'btn-restore-flow';
  restoreBtn.title = 'Entfernt gespeicherte _editor-Koordinaten auf dieser Folie';
  restoreBtn.disabled = !hasEditorCoords && !slideCanvasModified;
  restoreBtn.addEventListener('click', () => callbacks.onRestoreFlowLayout());
  secLayout.appendChild(restoreBtn);

  if (typeof callbacks.onOpenTemplates === 'function') {
    const tplBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block ed-insp-tpl-btn', '✨ Vorlage...');
    tplBtn.type = 'button';
    tplBtn.id = 'btn-insp-template';
    tplBtn.title = 'Folie aus einer von 7 Vorlagen erstellen oder anwenden';
    tplBtn.addEventListener('click', () => callbacks.onOpenTemplates());
    secLayout.appendChild(tplBtn);
  }
  container.appendChild(secLayout);

  const secTopic = section('Aktuelles Thema & Sprecher');
  secTopic.appendChild(
    fieldInput('Themenname', topic.name || '', 'text', (v, commit) => {
      callbacks.onRenameTopic(ti, v, commit);
    })
  );
  const topicSpField = fieldInput('Sprecher (Kapitel)', topic.speaker || '', 'text', (v, commit) => {
    callbacks.onUpdateTopicProps?.(ti, { speaker: v.trim() || undefined }, commit);
  });
  const topicSpInp = topicSpField.querySelector('input');
  if (topicSpInp) {
    topicSpInp.id = 'inp-topic-speaker';
    topicSpInp.placeholder = 'z.B. Tobias';
  }
  secTopic.appendChild(topicSpField);
  const topicMetaRow = mk('div', 'ed-two-col');
  topicMetaRow.appendChild(
    fieldColor('Sprecher-Farbe', topic.speakerColor || '#38bdf8', (v, commit) => {
      callbacks.onUpdateTopicProps?.(ti, { speakerColor: v }, commit);
    })
  );
  const durField = fieldInput('Zielzeit (Min.)', topic.durationMin != null ? String(topic.durationMin) : '', 'number', (v, commit) => {
    const n = Number(v);
    callbacks.onUpdateTopicProps?.(ti, { durationMin: (v !== '' && Number.isFinite(n) && n > 0) ? n : undefined }, commit);
  });
  const durInp = durField.querySelector('input');
  if (durInp) {
    durInp.id = 'inp-topic-duration';
    durInp.step = '0.5';
    durInp.min = '0';
    durInp.placeholder = '2.5';
  }
  topicMetaRow.appendChild(durField);
  secTopic.appendChild(topicMetaRow);
  container.appendChild(secTopic);

  const secMods = section(`Module auf dieser Folie (${(slide.modules || []).length})`);
  const mods = slide.modules || [];
  if (!mods.length) {
    secMods.appendChild(
      mk('div', 'ed-insp-hint', 'Noch keine Module. Ziehe ein Modul aus dem linken Bereich auf die Bühne.')
    );
  } else {
    const list = mk('div', 'ed-slide-mod-list');
    mods.forEach((m, idx) => {
      const kind = m.type || m.kind || 'heading';
      const row = mk('button', 'ed-slide-mod-row');
      row.type = 'button';
      row.innerHTML =
        `<span class="ed-slide-mod-ico">${esc(MODULE_ICONS[kind] || '?')}</span>` +
        `<span class="ed-slide-mod-name">${esc(MODULE_NAMES[kind] || kind)}</span>` +
        `<span class="ed-slide-mod-idx">#${idx + 1}</span>`;
      row.addEventListener('click', () => callbacks.onSelectModuleByIndex(idx, m.id));
      list.appendChild(row);
    });
    secMods.appendChild(list);
  }
  container.appendChild(secMods);
}

/* ============================================================================
 * 2. DECK & THEME INSPECTOR
 * ============================================================================ */

function renderDeckThemeInspector(container, spec, callbacks) {
  const secDeck = section('Deck-Metadaten');
  secDeck.appendChild(
    fieldInput('Marke / Titel (brand)', spec?.brand || '', 'text', (v, commit) => {
      callbacks.onUpdateDeckMeta({ brand: v }, commit);
    })
  );
  secDeck.appendChild(
    fieldInput('Menü-Überschrift (menuTitle)', spec?.menuTitle || '', 'text', (v, commit) => {
      callbacks.onUpdateDeckMeta({ menuTitle: v }, commit);
    })
  );
  container.appendChild(secDeck);

  const secMaster = section('Master & Branding');
  const master = spec?.master && typeof spec.master === 'object' ? spec.master : {};
  const emitMaster = (patch, commit = true) => {
    const next = Object.assign({}, master, patch);
    Object.assign(master, next);
    callbacks.onUpdateMaster?.(next, commit);
  };

  const numRow = mk('label', 'ed-checkbox-row');
  numRow.style.cssText = 'display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; cursor: pointer;';
  const numChk = document.createElement('input');
  numChk.type = 'checkbox';
  numChk.id = 'inp-master-numbers';
  numChk.checked = master.showSlideNumbers === true;
  numChk.addEventListener('change', () => emitMaster({ showSlideNumbers: numChk.checked }, true));
  numRow.append(numChk, mk('span', '', 'Foliennummern anzeigen (z.B. 2 / 6)'));
  secMaster.appendChild(numRow);

  const posRow = mk('div', 'ed-field');
  posRow.appendChild(mk('label', 'ed-field-label', 'Position Foliennummer'));
  const numPosSel = document.createElement('select');
  numPosSel.className = 'ed-input';
  numPosSel.id = 'inp-master-num-pos';
  [
    ['bottom-right', 'Unten rechts'],
    ['bottom-left', 'Unten links'],
    ['top-right', 'Oben rechts'],
    ['top-left', 'Oben links']
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    numPosSel.appendChild(o);
  });
  numPosSel.value = master.slideNumberPos || 'bottom-right';
  numPosSel.addEventListener('change', () => emitMaster({ slideNumberPos: numPosSel.value }, true));
  posRow.appendChild(numPosSel);
  secMaster.appendChild(posRow);

  const numOffRow = mk('div', 'ed-two-col');
  const numOxField = fieldInput('Seitenzahl X-Versatz (px)', master.slideNumberOffsetX != null ? String(master.slideNumberOffsetX) : '', 'number', (v, commit) => {
    const n = Number(v);
    emitMaster({ slideNumberOffsetX: (v !== '' && Number.isFinite(n)) ? Math.round(n) : undefined }, commit);
  });
  const numOxInp = numOxField.querySelector('input');
  if (numOxInp) { numOxInp.id = 'inp-master-num-ox'; numOxInp.placeholder = '0'; }
  const numOyField = fieldInput('Seitenzahl Y-Versatz (px)', master.slideNumberOffsetY != null ? String(master.slideNumberOffsetY) : '', 'number', (v, commit) => {
    const n = Number(v);
    emitMaster({ slideNumberOffsetY: (v !== '' && Number.isFinite(n)) ? Math.round(n) : undefined }, commit);
  });
  const numOyInp = numOyField.querySelector('input');
  if (numOyInp) { numOyInp.id = 'inp-master-num-oy'; numOyInp.placeholder = '0'; }
  numOffRow.append(numOxField, numOyField);
  secMaster.appendChild(numOffRow);

  const hideTitleRow = mk('label', 'ed-checkbox-row');
  hideTitleRow.style.cssText = 'display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 8px; cursor: pointer;';
  const hideTitleChk = document.createElement('input');
  hideTitleChk.type = 'checkbox';
  hideTitleChk.id = 'inp-master-hide-title';
  hideTitleChk.checked = master.hideOnTitleSlides !== false;
  hideTitleChk.addEventListener('change', () => emitMaster({ hideOnTitleSlides: hideTitleChk.checked }, true));
  hideTitleRow.append(hideTitleChk, mk('span', '', 'Auf Titelfolien ausblenden'));
  secMaster.appendChild(hideTitleRow);

  const spBadgeRow = mk('label', 'ed-checkbox-row');
  spBadgeRow.style.cssText = 'display: flex; align-items: center; gap: 6px; font-size: 12px; margin-bottom: 6px; cursor: pointer;';
  const spBadgeChk = document.createElement('input');
  spBadgeChk.type = 'checkbox';
  spBadgeChk.id = 'inp-master-speaker-badge';
  spBadgeChk.checked = master.showSpeakerBadge !== false;
  spBadgeChk.addEventListener('change', () => emitMaster({ showSpeakerBadge: spBadgeChk.checked }, true));
  spBadgeRow.append(spBadgeChk, mk('span', '', 'Sprecher-Badge auf Folien anzeigen'));
  secMaster.appendChild(spBadgeRow);

  const spPosRow = mk('div', 'ed-field');
  spPosRow.appendChild(mk('label', 'ed-field-label', 'Position Sprecher-Badge'));
  const spPosSel = document.createElement('select');
  spPosSel.className = 'ed-input';
  spPosSel.id = 'inp-master-speaker-pos';
  [
    ['top-right', 'Oben rechts'],
    ['top-left', 'Oben links'],
    ['bottom-left', 'Unten links'],
    ['bottom-right', 'Unten rechts'],
    ['header', 'Im Header (oben rechts)']
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    spPosSel.appendChild(o);
  });
  spPosSel.value = master.speakerBadgePos || 'top-right';
  spPosSel.addEventListener('change', () => emitMaster({ speakerBadgePos: spPosSel.value }, true));
  spPosRow.appendChild(spPosSel);
  secMaster.appendChild(spPosRow);

  const spStyleRow = mk('div', 'ed-field');
  spStyleRow.appendChild(mk('label', 'ed-field-label', 'Stil Sprecher-Anzeige'));
  const spStyleSel = document.createElement('select');
  spStyleSel.className = 'ed-input';
  spStyleSel.id = 'inp-master-speaker-style';
  [
    ['auto', 'Auto (Pill, ohne Doppelung)'],
    ['text', 'Nur Name (kompakt)'],
    ['avatar', 'Nur Initialen-Kreis'],
    ['footer', 'Schlicht unten (wie Seitenzahl / Word)']
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    spStyleSel.appendChild(o);
  });
  spStyleSel.value = master.speakerBadgeStyle || 'auto';
  spStyleSel.addEventListener('change', () => {
    const patch = { speakerBadgeStyle: spStyleSel.value === 'auto' ? undefined : spStyleSel.value };
    if (spStyleSel.value === 'footer' && (!master.speakerBadgePos || master.speakerBadgePos === 'top-right' || master.speakerBadgePos === 'top-left' || master.speakerBadgePos === 'header')) {
      patch.speakerBadgePos = 'bottom-left';
      spPosSel.value = 'bottom-left';
    }
    emitMaster(patch, true);
  });
  spStyleRow.appendChild(spStyleSel);
  secMaster.appendChild(spStyleRow);

  const targetDurField = fieldInput('Gesamtzielzeit (Min., Referenten-Pacing)', master.targetDurationMin != null ? String(master.targetDurationMin) : '', 'number', (v, commit) => {
    const n = Number(v);
    emitMaster({ targetDurationMin: (v !== '' && Number.isFinite(n) && n > 0) ? n : undefined }, commit);
  });
  const targetDurInp = targetDurField.querySelector('input');
  if (targetDurInp) {
    targetDurInp.id = 'inp-master-target-duration';
    targetDurInp.min = '0';
    targetDurInp.step = '0.5';
    targetDurInp.placeholder = 'z.B. 10';
  }
  secMaster.appendChild(targetDurField);

  secMaster.appendChild(
    fieldInput('Footer-Text (alle Folien)', master.footerText || '', 'text', (v, commit) => {
      emitMaster({ footerText: v }, commit);
    })
  );
  const logoField = fieldInput('Logo-URL / Pfad', master.logoSrc || '', 'text', (v, commit) => {
    emitMaster({ logoSrc: v }, commit);
  });
  const logoInput = logoField.querySelector('input');
  if (logoInput) logoInput.id = 'inp-master-logo';
  secMaster.appendChild(logoField);

  const logoUpRow = mk('div', 'ed-field');
  const logoFileInp = document.createElement('input');
  logoFileInp.type = 'file';
  logoFileInp.accept = 'image/*';
  logoFileInp.className = 'ed-input ed-master-logo-upload';
  logoFileInp.title = 'Logo lokal in Deck-Assets speichern';
  logoFileInp.addEventListener('change', async () => {
    const f = logoFileInp.files?.[0];
    if (!f) return;
    const src = await uploadOrReadAssetFile(f);
    if (src) {
      if (logoInput) logoInput.value = src;
      emitMaster({ logoSrc: src }, true);
    }
  });
  logoUpRow.appendChild(logoFileInp);
  if (typeof callbacks?.onOpenMediaPicker === 'function') {
    const logoGalBtn = mk('button', 'ed-btn ed-btn-sm', '🖼 Aus Medien-Galerie wählen');
    logoGalBtn.type = 'button';
    logoGalBtn.id = 'btn-master-logo-gallery';
    logoGalBtn.style.marginTop = '4px';
    logoGalBtn.addEventListener('click', () => {
      callbacks.onOpenMediaPicker({
        filterKind: 'image',
        title: 'Master-Logo aus Medien-Galerie wählen',
        onPick: (item) => {
          if (!item?.src) return;
          if (logoInput) logoInput.value = item.src;
          emitMaster({ logoSrc: item.src }, true);
        }
      });
    });
    logoUpRow.appendChild(logoGalBtn);
  }
  secMaster.appendChild(logoUpRow);

  const lPosRow = mk('div', 'ed-field');
  lPosRow.appendChild(mk('label', 'ed-field-label', 'Logo-Position'));
  const logoPosSel = document.createElement('select');
  logoPosSel.className = 'ed-input';
  logoPosSel.id = 'inp-master-logo-pos';
  [
    ['top-right', 'Oben rechts'],
    ['top-left', 'Oben links'],
    ['bottom-right', 'Unten rechts'],
    ['bottom-left', 'Unten links']
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    logoPosSel.appendChild(o);
  });
  logoPosSel.value = master.logoPos || 'top-right';
  logoPosSel.addEventListener('change', () => emitMaster({ logoPos: logoPosSel.value }, true));
  lPosRow.appendChild(logoPosSel);
  secMaster.appendChild(lPosRow);

  const logoHVal = Number.isFinite(Number(master.logoHeight))
    ? Math.max(16, Math.min(80, Math.round(Number(master.logoHeight))))
    : 32;
  const logoHRow = mk('div', 'ed-field');
  const logoHLblRow = mk('div');
  logoHLblRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
  logoHLblRow.appendChild(mk('label', 'ed-field-label', 'Logo-Höhe (px)'));
  const logoHValSpan = mk('span', '', `${logoHVal} px`);
  logoHValSpan.id = 'val-master-logo-height';
  logoHValSpan.style.cssText = 'font-size:11px;color:var(--ui-mut,#94a3b8);font-variant-numeric:tabular-nums;';
  logoHLblRow.appendChild(logoHValSpan);
  const logoHInp = document.createElement('input');
  logoHInp.type = 'range';
  logoHInp.id = 'inp-master-logo-height';
  logoHInp.min = '16';
  logoHInp.max = '80';
  logoHInp.step = '2';
  logoHInp.value = String(logoHVal);
  logoHInp.style.width = '100%';
  logoHInp.addEventListener('input', () => {
    logoHValSpan.textContent = `${logoHInp.value} px`;
    emitMaster({ logoHeight: Number(logoHInp.value) }, false);
  });
  logoHInp.addEventListener('change', () => {
    emitMaster({ logoHeight: Number(logoHInp.value) }, true);
  });
  logoHRow.append(logoHLblRow, logoHInp);
  secMaster.appendChild(logoHRow);

  const logoOVal = Number.isFinite(Number(master.logoOpacity))
    ? Math.max(10, Math.min(100, Math.round(Number(master.logoOpacity) * 100)))
    : 100;
  const logoORow = mk('div', 'ed-field');
  const logoOLblRow = mk('div');
  logoOLblRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;';
  logoOLblRow.appendChild(mk('label', 'ed-field-label', 'Logo-Deckkraft (%)'));
  const logoOValSpan = mk('span', '', `${logoOVal} %`);
  logoOValSpan.id = 'val-master-logo-opacity';
  logoOValSpan.style.cssText = 'font-size:11px;color:var(--ui-mut,#94a3b8);font-variant-numeric:tabular-nums;';
  logoOLblRow.appendChild(logoOValSpan);
  const logoOInp = document.createElement('input');
  logoOInp.type = 'range';
  logoOInp.id = 'inp-master-logo-opacity';
  logoOInp.min = '10';
  logoOInp.max = '100';
  logoOInp.step = '5';
  logoOInp.value = String(logoOVal);
  logoOInp.style.width = '100%';
  logoOInp.addEventListener('input', () => {
    logoOValSpan.textContent = `${logoOInp.value} %`;
    emitMaster({ logoOpacity: Number(logoOInp.value) / 100 }, false);
  });
  logoOInp.addEventListener('change', () => {
    emitMaster({ logoOpacity: Number(logoOInp.value) / 100 }, true);
  });
  logoORow.append(logoOLblRow, logoOInp);
  secMaster.appendChild(logoORow);

  const topicTagRow = mk('div', 'ed-field');
  topicTagRow.appendChild(mk('label', 'ed-field-label', 'Kapitel-Anzeige (Thema-Zeile)'));
  const topicModeSel = document.createElement('select');
  topicModeSel.className = 'ed-input';
  topicModeSel.id = 'inp-master-topic-mode';
  [
    ['subtle', 'Dezent & hierarchisch (Standard)'],
    ['titleOnly', 'Minimal (nur Themenname)'],
    ['hidden', 'Ausgeblendet']
  ].forEach(([v, l]) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = l;
    topicModeSel.appendChild(o);
  });
  topicModeSel.value = master.topicTagMode || 'subtle';
  topicModeSel.addEventListener('change', () => emitMaster({ topicTagMode: topicModeSel.value }, true));
  topicTagRow.appendChild(topicModeSel);
  secMaster.appendChild(topicTagRow);

  const deckTransRow = mk('div', 'ed-field');
  deckTransRow.appendChild(mk('label', 'ed-field-label', 'Folien-Übergang (Standard)'));
  const deckTransSel = document.createElement('select');
  deckTransSel.className = 'ed-input';
  deckTransSel.id = 'inp-deck-transition';
  SLIDE_TRANSITIONS.forEach((tr) => {
    const o = document.createElement('option');
    o.value = tr.id;
    o.textContent = tr.name;
    deckTransSel.appendChild(o);
  });
  deckTransSel.value = spec?.transition || 'slide';
  deckTransSel.addEventListener('change', () => {
    callbacks.onUpdateDeckMeta?.({ transition: deckTransSel.value }, true);
  });
  deckTransRow.appendChild(deckTransSel);
  secMaster.appendChild(deckTransRow);

  const deckChartAnimRow = mk('div', 'ed-field');
  const deckChartAnimLbl = document.createElement('label');
  deckChartAnimLbl.style.cssText = 'display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;';
  const deckChartAnimCb = document.createElement('input');
  deckChartAnimCb.type = 'checkbox';
  deckChartAnimCb.id = 'inp-deck-chart-animate';
  deckChartAnimCb.checked = spec?.chartAnimate !== false && spec?.theme?.chartAnimate !== false;
  deckChartAnimCb.addEventListener('change', () => {
    callbacks.onUpdateDeckMeta?.({ chartAnimate: deckChartAnimCb.checked }, true);
  });
  deckChartAnimLbl.append(deckChartAnimCb, document.createTextNode('Diagramm-Animationen (Standard)'));
  deckChartAnimRow.appendChild(deckChartAnimLbl);
  secMaster.appendChild(deckChartAnimRow);

  const bkWrap = mk('div', 'ed-field');
  bkWrap.id = 'ed-brand-kits-section';
  bkWrap.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px solid var(--ui-border,#1e293b);display:flex;flex-direction:column;gap:6px;';
  bkWrap.appendChild(mk('label', 'ed-field-label', 'Brand-Kits (Theme + Master)'));
  const bkSaveRow = mk('div', 'ed-custom-theme-row');
  const bkInp = document.createElement('input');
  bkInp.type = 'text';
  bkInp.id = 'inp-brand-kit-name';
  bkInp.className = 'ed-input';
  bkInp.placeholder = 'Brand-Kit-Name (z.B. Uni / Kunde)...';
  const bkBtn = mk('button', 'ed-btn ed-btn-sm', '+ Brand-Kit');
  bkBtn.type = 'button';
  bkBtn.id = 'btn-save-brand-kit';
  bkBtn.title = 'Aktuelles Theme, Logo, Footer & Master als wiederverwendbares Brand-Kit speichern';
  const submitBrandKit = () => {
    const nm = bkInp.value.trim();
    if (!nm) {
      bkInp.focus();
      return;
    }
    callbacks.onSaveBrandKit?.({
      name: nm,
      theme: deepClone(spec?.theme || {}),
      master: deepClone(master)
    });
  };
  bkBtn.addEventListener('click', submitBrandKit);
  bkInp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitBrandKit();
  });
  bkSaveRow.append(bkInp, bkBtn);
  bkWrap.appendChild(bkSaveRow);

  const kits = loadBrandKits();
  if (!kits.length) {
    const hint = mk('div', '', 'Speichert Theme, Logo, Footer & Master-Einstellungen fuer alle Decks.');
    hint.style.cssText = 'font-size:11px;color:var(--ui-mut,#94a3b8);';
    bkWrap.appendChild(hint);
  } else {
    const bkList = mk('div');
    bkList.style.cssText = 'display:flex;flex-direction:column;gap:4px;';
    kits.forEach((kit) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'ed-btn ed-btn-sm';
      row.dataset.brandKitId = kit.id;
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;text-align:left;';
      const left = mk('span');
      left.style.cssText = 'display:inline-flex;align-items:center;gap:6px;min-width:0;overflow:hidden;';
      const sw = mk('span');
      sw.style.cssText = `display:inline-block;width:14px;height:14px;border-radius:4px;flex-shrink:0;border:1px solid var(--ui-border-strong,#334155);background:linear-gradient(135deg, ${kit.theme?.bg || '#070d1a'} 50%, ${kit.theme?.blue || '#38bdf8'} 50%);`;
      const nm = mk('span', '', kit.name);
      nm.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
      left.append(sw, nm);
      const del = mk('span', '', '\u00d7');
      del.title = 'Brand-Kit entfernen';
      del.style.cssText = 'padding:0 4px;opacity:0.7;font-weight:700;flex-shrink:0;';
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        callbacks.onDeleteBrandKit?.(kit.id);
      });
      row.append(left, del);
      row.addEventListener('click', () => callbacks.onApplyBrandKit?.(kit));
      bkList.appendChild(row);
    });
    bkWrap.appendChild(bkList);
  }
  secMaster.appendChild(bkWrap);

  container.appendChild(secMaster);

  const secTheme = section('Design-Theme & Farbpalette');
  const theme = spec?.theme || {};
  const curDesignStyle = theme.designStyle || 'dashboard';

  const designStyleField = mk('div', 'ed-field');
  designStyleField.appendChild(mk('label', 'ed-field-label', 'Design-Stil (Anti-KI Architektur)'));
  const designGrid = mk('div', 'ed-design-style-grid');
  THEME_DESIGN_STYLES.forEach((meta) => {
    const key = meta.id;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'ed-design-style-card' + (curDesignStyle === key ? ' active' : '');
    card.dataset.designStyle = key;
    card.title = meta.description || meta.name || meta.label || key;
    const titleEl = mk('span', 'ed-design-style-name', meta.name || meta.label || key);
    const descEl = mk('span', 'ed-design-style-desc', meta.description || '');
    card.append(titleEl, descEl);
    card.addEventListener('click', () => {
      callbacks.onUpdateThemeMeta?.({ designStyle: key }, true);
    });
    designGrid.appendChild(card);
  });
  designStyleField.appendChild(designGrid);
  secTheme.appendChild(designStyleField);

  const headerStyleField = mk('div', 'ed-field');
  headerStyleField.appendChild(mk('label', 'ed-field-label', 'Folien-Header-Stil'));
  const headerStyleSel = document.createElement('select');
  headerStyleSel.className = 'ed-input';
  headerStyleSel.id = 'inp-theme-header-style';
  THEME_HEADER_STYLES.forEach((meta) => {
    const opt = document.createElement('option');
    opt.value = meta.id;
    opt.textContent = meta.name || meta.id;
    headerStyleSel.appendChild(opt);
  });
  headerStyleSel.value = theme.headerStyle || 'auto';
  headerStyleSel.addEventListener('change', () => {
    callbacks.onUpdateThemeMeta?.({ headerStyle: headerStyleSel.value }, true);
  });
  headerStyleField.appendChild(headerStyleSel);
  secTheme.appendChild(headerStyleField);

  const normHex = (val, fb) => toHexColor(val || '', fb).toLowerCase();
  const curBg = normHex(theme.bg, normHex(THEME_DEFAULTS.bg, '#070d1a'));
  const curPanel = normHex(theme.panel, normHex(THEME_DEFAULTS.panel, '#0f172a'));
  const curBlue = normHex(theme.blue || theme.accent, normHex(THEME_DEFAULTS.blue, '#38bdf8'));
  const curPattern = theme.pattern || 'none';

  const presetGrid = mk('div', 'ed-theme-preset-grid');
  getAllDeckThemes().forEach((th) => {
    const thPat = th.theme.pattern || 'none';
    const isMatch = normHex(th.theme.bg, '') === curBg
      && normHex(th.theme.panel, '') === curPanel
      && normHex(th.theme.blue, '') === curBlue
      && thPat === curPattern
      && (th.theme.designStyle || 'dashboard') === curDesignStyle;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'ed-theme-preset-card' + (isMatch ? ' active' : '');
    card.dataset.themePreset = th.id;
    card.title = th.description;

    const swatches = mk('div', 'ed-theme-swatches');
    [th.theme.bg, th.theme.panel, th.theme.blue, th.theme.mut].forEach((col) => {
      const s = mk('span', 'ed-theme-swatch');
      s.style.background = col;
      swatches.appendChild(s);
    });
    const headLine = mk('div', 'ed-theme-preset-head');
    const nameEl = mk('span', 'ed-theme-preset-name', (th.isCustom ? '\u2605 ' : '') + th.name);
    headLine.appendChild(nameEl);
    if (th.isCustom) {
      const delBtn = mk('span', 'ed-theme-preset-del', '\u2715');
      delBtn.title = 'Eigenes Theme entfernen';
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        callbacks.onDeleteCustomTheme?.(th.id);
      });
      headLine.appendChild(delBtn);
    }
    card.append(swatches, headLine);
    card.addEventListener('click', () => callbacks.onApplyThemePreset?.(th));
    presetGrid.appendChild(card);
  });
  secTheme.appendChild(presetGrid);

  const customThemeRow = mk('div', 'ed-custom-theme-row');
  const customThemeInput = document.createElement('input');
  customThemeInput.type = 'text';
  customThemeInput.id = 'inp-custom-theme-name';
  customThemeInput.className = 'ed-input';
  customThemeInput.placeholder = 'Name für eigenes Theme...';
  const customThemeBtn = mk('button', 'ed-btn ed-btn-sm', '+ Speichern');
  customThemeBtn.type = 'button';
  customThemeBtn.id = 'btn-save-custom-theme';
  customThemeBtn.title = 'Aktuelle Farben & Hintergrund-Struktur als eigenes Theme hinzufügen';
  const submitCustomTheme = () => {
    const nm = customThemeInput.value.trim();
    if (!nm) {
      customThemeInput.focus();
      return;
    }
    callbacks.onSaveCustomTheme?.(nm);
  };
  customThemeBtn.addEventListener('click', submitCustomTheme);
  customThemeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitCustomTheme();
  });
  customThemeRow.append(customThemeInput, customThemeBtn);
  secTheme.appendChild(customThemeRow);

  container.appendChild(secTheme);

  const secPattern = section('Hintergrund-Struktur (Muster)');
  const patternGrid = mk('div', 'ed-pattern-grid');
  const previewThemeObj = Object.assign({}, THEME_DEFAULTS, theme);
  THEME_PATTERNS.forEach((pat) => {
    const pCard = document.createElement('button');
    pCard.type = 'button';
    pCard.className = 'ed-pattern-card' + (curPattern === pat.id ? ' active' : '');
    pCard.dataset.themePattern = pat.id;
    pCard.title = pat.description;

    const thumb = document.createElement('span');
    thumb.className = 'ed-pattern-thumb';
    applyTheme(thumb, { ...previewThemeObj, pattern: pat.id, patternOpacity: 0.24, patternScale: 14 });
    thumb.style.background = previewThemeObj.bg;
    const miniSlide = document.createElement('span');
    miniSlide.className = 'slide active';
    thumb.appendChild(miniSlide);

    const lbl = mk('span', 'ed-pattern-name', pat.name);
    pCard.append(thumb, lbl);
    pCard.addEventListener('click', () => {
      callbacks.onUpdateThemeMeta?.({ pattern: pat.id }, true);
    });
    patternGrid.appendChild(pCard);
  });
  secPattern.appendChild(patternGrid);

  const patCtrlRow = mk('div', 'ed-two-col');
  const opacityWrap = mk('div', 'ed-field');
  const curAlpha = theme.patternOpacity != null && isFinite(Number(theme.patternOpacity))
    ? Number(theme.patternOpacity)
    : 0.16;
  const opLbl = mk('label', 'ed-field-label', `Sichtbarkeit: ${Math.round(curAlpha * 100)}%`);
  const opSlider = document.createElement('input');
  opSlider.type = 'range';
  opSlider.id = 'inp-theme-pattern-opacity';
  opSlider.min = '0.04';
  opSlider.max = '0.40';
  opSlider.step = '0.02';
  opSlider.value = String(curAlpha);
  opSlider.addEventListener('input', () => {
    const val = Number(opSlider.value);
    opLbl.textContent = `Sichtbarkeit: ${Math.round(val * 100)}%`;
    callbacks.onUpdateThemeMeta?.({ patternOpacity: val }, false);
  });
  opSlider.addEventListener('change', () => {
    callbacks.onUpdateThemeMeta?.({ patternOpacity: Number(opSlider.value) }, true);
  });
  opacityWrap.append(opLbl, opSlider);

  const scaleWrap = mk('div', 'ed-field');
  const curScale = theme.patternScale != null && isFinite(Number(theme.patternScale))
    ? Number(theme.patternScale)
    : 26;
  const scLbl = mk('label', 'ed-field-label', `Rastergröße: ${Math.round(curScale)} px`);
  const scSlider = document.createElement('input');
  scSlider.type = 'range';
  scSlider.id = 'inp-theme-pattern-scale';
  scSlider.min = '12';
  scSlider.max = '56';
  scSlider.step = '2';
  scSlider.value = String(curScale);
  scSlider.addEventListener('input', () => {
    const val = Number(scSlider.value);
    scLbl.textContent = `Rastergröße: ${Math.round(val)} px`;
    callbacks.onUpdateThemeMeta?.({ patternScale: val }, false);
  });
  scSlider.addEventListener('change', () => {
    callbacks.onUpdateThemeMeta?.({ patternScale: Number(scSlider.value) }, true);
  });
  scaleWrap.append(scLbl, scSlider);

  patCtrlRow.append(opacityWrap, scaleWrap);
  secPattern.appendChild(patCtrlRow);
  container.appendChild(secPattern);

  // Typografie (Schrift-Paare & eigene Fonts)
  const secFont = section('Typografie (Schriftart)');
  const curFontPreset = typeof theme.fontPreset === 'string' && THEME_FONT_PRESETS.some((f) => f.id === theme.fontPreset)
    ? theme.fontPreset
    : 'modern';
  const activeFontPresetObj = THEME_FONT_PRESETS.find((f) => f.id === curFontPreset) || THEME_FONT_PRESETS[0];

  const fontPresetSelect = document.createElement('select');
  fontPresetSelect.id = 'inp-theme-font-preset';
  fontPresetSelect.className = 'ed-select';
  THEME_FONT_PRESETS.forEach((fp) => {
    const opt = document.createElement('option');
    opt.value = fp.id;
    opt.textContent = fp.name;
    if (fp.id === curFontPreset) opt.selected = true;
    fontPresetSelect.appendChild(opt);
  });

  const fontPreview = mk('div', 'ed-font-preview');
  const updateFontPreview = (presetId, hCustom, bCustom) => {
    const p = THEME_FONT_PRESETS.find((f) => f.id === presetId) || THEME_FONT_PRESETS[0];
    const hStack = hCustom && hCustom.trim() ? `${hCustom.trim()}, ${p.heading}` : p.heading;
    const bStack = bCustom && bCustom.trim() ? `${bCustom.trim()}, ${p.body}` : p.body;
    fontPreview.innerHTML = '';
    const sampleH = mk('div', 'ed-font-preview-h', 'Aa - Überschrift & Zahlen 123');
    sampleH.style.fontFamily = hStack;
    const sampleB = mk('div', 'ed-font-preview-b', 'Fließtext und Kernaussagen im aktiven Schrift-Paar.');
    sampleB.style.fontFamily = bStack;
    fontPreview.append(sampleH, sampleB);
  };
  updateFontPreview(curFontPreset, theme.fontHeading || '', theme.fontBody || '');

  fontPresetSelect.addEventListener('change', () => {
    const nextPreset = fontPresetSelect.value;
    updateFontPreview(nextPreset, customHeadingInput.value, customBodyInput.value);
    callbacks.onUpdateThemeMeta?.({ fontPreset: nextPreset }, true);
  });
  secFont.appendChild(field('Schrift-Paar', fontPresetSelect));
  secFont.appendChild(fontPreview);

  const customFontRow = mk('div', 'ed-two-col');
  const customHeadingInput = document.createElement('input');
  customHeadingInput.type = 'text';
  customHeadingInput.id = 'inp-theme-font-heading';
  customHeadingInput.className = 'ed-input';
  customHeadingInput.placeholder = 'z.B. Inter, Futura';
  customHeadingInput.value = theme.fontHeading || '';
  customHeadingInput.addEventListener('change', () => {
    const val = customHeadingInput.value.trim();
    updateFontPreview(fontPresetSelect.value, val, customBodyInput.value);
    callbacks.onUpdateThemeMeta?.({ fontHeading: val || undefined }, true);
  });

  const customBodyInput = document.createElement('input');
  customBodyInput.type = 'text';
  customBodyInput.id = 'inp-theme-font-body';
  customBodyInput.className = 'ed-input';
  customBodyInput.placeholder = 'z.B. Helvetica Neue';
  customBodyInput.value = theme.fontBody || '';
  customBodyInput.addEventListener('change', () => {
    const val = customBodyInput.value.trim();
    updateFontPreview(fontPresetSelect.value, customHeadingInput.value, val);
    callbacks.onUpdateThemeMeta?.({ fontBody: val || undefined }, true);
  });

  customFontRow.append(
    field('Eigene Überschrift (optional)', customHeadingInput),
    field('Eigener Fließtext (optional)', customBodyInput)
  );
  secFont.appendChild(customFontRow);
  container.appendChild(secFont);

  const secColors = section('Farben im Detail');

  THEME_COLOR_FIELDS.forEach((f) => {
    const currentRaw = theme[f.key] || (f.alias ? theme[f.alias] : '') || THEME_DEFAULTS[f.key] || '#ffffff';
    const currentHex = toHexColor(currentRaw, toHexColor(THEME_DEFAULTS[f.key], '#38bdf8'));

    const row = mk('div', 'ed-color-row');
    const lbl = mk('label', 'ed-field-label', f.label);
    const controls = mk('div', 'ed-color-controls');

    const picker = document.createElement('input');
    picker.type = 'color';
    picker.className = 'ed-color-picker';
    picker.value = currentHex;
    picker.dataset.themeKey = f.key;

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.className = 'ed-input ed-color-hex';
    hexInput.value = currentRaw;

    picker.addEventListener('input', () => {
      hexInput.value = picker.value;
      callbacks.onUpdateThemeColor(f.key, picker.value, false);
    });
    picker.addEventListener('change', () => {
      hexInput.value = picker.value;
      callbacks.onUpdateThemeColor(f.key, picker.value, true);
    });

    hexInput.addEventListener('input', () => {
      const val = hexInput.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(val)) picker.value = val;
      callbacks.onUpdateThemeColor(f.key, val, false);
    });
    hexInput.addEventListener('change', () => {
      callbacks.onUpdateThemeColor(f.key, hexInput.value.trim(), true);
    });

    controls.append(picker, hexInput);
    row.append(lbl, controls);
    secColors.appendChild(row);
  });

  const resetThemeBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', 'Standardfarben wiederherstellen');
  resetThemeBtn.type = 'button';
  resetThemeBtn.style.marginTop = '8px';
  resetThemeBtn.addEventListener('click', () => callbacks.onResetTheme());
  secColors.appendChild(resetThemeBtn);

  container.appendChild(secColors);
}

/* ============================================================================
 * 3. MODULE INSPECTOR (ALL 13 MODULES)
 * ============================================================================ */

function renderModuleInspector(container, selected, callbacks, extraCtx = {}) {
  const { id, kind, cfg, bounds, locked } = selected;
  const isLocked = Boolean(locked);
  const modCfg = deepClone(cfg || getDefaultConfig(kind));

  const header = mk('div', 'ed-mod-head');
  const titleBadge = mk('div', 'ed-mod-badge');
  titleBadge.innerHTML =
    `<span class="ed-mod-badge-ico">${esc(MODULE_ICONS[kind] || '?')}</span>` +
    `<span>${esc(MODULE_NAMES[kind] || kind)}</span>`;

  const actionRow = mk('div', 'ed-mod-actions');
  const lockBtn = mk('button', 'ed-btn ed-btn-xs' + (isLocked ? ' active' : ''), isLocked ? '\uD83D\uDD12 Entsperren' : '\uD83D\uDD13 Sperren');
  lockBtn.type = 'button';
  lockBtn.id = 'btn-mod-lock';
  lockBtn.dataset.modLock = '1';
  lockBtn.title = isLocked ? 'Position & Größe entsperren' : 'Modul vor versehentlichem Verschieben sperren';
  lockBtn.addEventListener('click', () => callbacks.onToggleLockModule?.(id));

  const frontBtn = mk('button', 'ed-btn ed-btn-xs', 'Vorne');
  frontBtn.type = 'button';
  frontBtn.title = 'In den Vordergrund';
  frontBtn.addEventListener('click', () => callbacks.onBringToFront(id));

  const backBtn = mk('button', 'ed-btn ed-btn-xs', 'Hinten');
  backBtn.type = 'button';
  backBtn.title = 'In den Hintergrund';
  backBtn.addEventListener('click', () => callbacks.onSendToBack(id));

  const dupBtn = mk('button', 'ed-btn ed-btn-xs', 'Duplizieren');
  dupBtn.type = 'button';
  dupBtn.addEventListener('click', () => callbacks.onDuplicateModule(id));

  const delBtn = mk('button', 'ed-btn ed-btn-xs danger', 'Löschen');
  delBtn.type = 'button';
  delBtn.disabled = isLocked;
  delBtn.addEventListener('click', () => callbacks.onDeleteModule(id));

  actionRow.append(lockBtn, frontBtn, backBtn, dupBtn, delBtn);
  header.append(titleBadge, actionRow);
  container.appendChild(header);

  const VARIANT_LABELS = {
    auto: 'Auto',
    card: 'Karte',
    frameless: 'Rahmenlos',
    minimal: 'Minimal',
    'metric-strip': 'KPI-Leiste',
    'accent-top': 'Akzent oben',
    executive: 'Executive',
    striped: 'Gestreift',
    flat: 'Flach',
    inline: 'Inline',
    compact: 'Kompakt',
    'accent-left': 'Akzent links',
    tinted: 'Getönt',
    divided: 'Geteilt',
    numbered: 'Nummeriert',
    'clean-split': 'Trennlinie',
    'horizontal-line': 'Linien-Zeitstrahl',
    'clean-list': 'Klare Liste',
    'clean-grid': 'Linien-Raster',
    featured: 'Hervorgehoben',
    filled: 'Gefüllt',
    dashed: 'Gestrichelt',
    glow: 'Leuchtend',
    clean: 'Clean',
    underline: 'Unterstrichen',
    segmented: 'Segmentiert',
    bars: 'Balken',
    'accent-bar': 'Akzent-Balken',
    kicker: 'Kicker',
    lead: 'Lead-Text',
    muted: 'Dezent',
    spaced: 'Luftig',
    editorial: 'Editorial',
    pill: 'Pill',
    outline: 'Outline',
    'rule-top': 'Linie oben',
    shadow: 'Schatten'
  };
  const variants = MODULE_VARIANTS[kind];
  if (Array.isArray(variants) && variants.length > 0 && kind !== 'callout') {
    const uniqueVariants = [...new Set(['auto', ...variants])];
    const varWrap = mk('div', 'ed-field');
    const varLabel = mk('label', 'ed-field-label', 'Modul-Stil');
    varWrap.appendChild(varLabel);
    const varBar = mk('div', 'ed-mod-variant-bar');
    const curVariant = modCfg.variant || 'auto';
    uniqueVariants.forEach((v) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ed-variant-chip' + (curVariant === v ? ' active' : '');
      chip.dataset.pickVariant = v;
      chip.textContent = VARIANT_LABELS[v] || v;
      chip.addEventListener('click', () => {
        if (v === 'auto') delete modCfg.variant;
        else modCfg.variant = v;
        callbacks.onUpdateModuleCfg?.(id, deepClone(modCfg), true, true);
      });
      varBar.appendChild(chip);
    });
    varWrap.appendChild(varBar);
    container.appendChild(varWrap);
  }

  // ---- Individuelles Design (mod.customStyle) ----
  {
    const MULTI_ITEM_KINDS = new Set(['kpiCards', 'grid2', 'pillars', 'compare', 'timeline', 'agenda', 'matrix', 'pricing', 'tags']);
    const cs = (modCfg.customStyle && typeof modCfg.customStyle === 'object') ? { ...modCfg.customStyle } : {};
    const activeKeys = Object.keys(cs).filter((k) => cs[k] !== undefined && cs[k] !== '' && !(k === 'bgOpacity' && cs[k] === 100) && !(k === 'fontScale' && cs[k] === 100) && !(k === 'opacity' && cs[k] === 100) && !(k === 'rotate' && cs[k] === 0));
    const details = document.createElement('details');
    details.className = 'ed-cs-panel';
    if (customStylePanelOpen) details.open = true;
    details.addEventListener('toggle', () => { customStylePanelOpen = details.open; });

    const summary = document.createElement('summary');
    summary.className = 'ed-cs-summary';
    const sumLeft = mk('span', 'ed-cs-summary-left', 'Individuelles Design');
    if (activeKeys.length > 0) {
      sumLeft.appendChild(mk('span', 'ed-cs-badge', `${activeKeys.length} aktiv`));
    }
    const resetBtn = mk('button', 'ed-cs-reset-btn', '\u21ba Reset');
    resetBtn.type = 'button';
    resetBtn.dataset.csReset = '1';
    resetBtn.title = 'Individuelles Design & Variante zurücksetzen';
    resetBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      delete modCfg.customStyle;
      delete modCfg.variant;
      callbacks.onUpdateModuleCfg?.(id, deepClone(modCfg), true, true);
    });
    summary.append(sumLeft, resetBtn);
    details.appendChild(summary);

    const body = mk('div', 'ed-cs-body');
    const patchCs = (patch, commit = true, rebuild = false) => {
      const next = { ...(modCfg.customStyle || {}), ...patch };
      Object.keys(next).forEach((k) => {
        const val = next[k];
        if (val === undefined || val === '' || (k === 'bgOpacity' && val === 100) || (k === 'fontScale' && val === 100) || (k === 'opacity' && val === 100) || (k === 'rotate' && val === 0)) {
          delete next[k];
        }
      });
      if (Object.keys(next).length === 0) delete modCfg.customStyle;
      else modCfg.customStyle = next;
      callbacks.onUpdateModuleCfg?.(id, deepClone(modCfg), commit, rebuild);
    };
    const mkGroup = (title) => {
      const g = mk('div', 'ed-cs-group');
      g.appendChild(mk('div', 'ed-cs-group-title', title));
      return g;
    };
    const mkChip = (label, active, onClick, attrKey, attrVal) => {
      const b = mk('button', 'ed-cs-chip' + (active ? ' active' : ''), label);
      b.type = 'button';
      if (attrKey) b.dataset[attrKey] = attrVal;
      b.addEventListener('click', onClick);
      return b;
    };
    const mkSlider = (label, key, min, max, step, defVal, unit, dataAttr) => {
      const row = mk('div', 'ed-cs-slider-row');
      row.appendChild(mk('span', '', label));
      const inp = document.createElement('input');
      inp.type = 'range';
      inp.min = String(min);
      inp.max = String(max);
      inp.step = String(step);
      const curVal = typeof cs[key] === 'number' ? cs[key] : defVal;
      inp.value = String(curVal);
      if (dataAttr) inp.dataset[dataAttr] = '1';
      const valBtn = mk('button', 'ed-cs-val-btn', cs[key] == null ? 'Auto' : `${curVal}${unit}`);
      valBtn.type = 'button';
      valBtn.title = 'Klicken zum Zurücksetzen';
      valBtn.addEventListener('click', () => {
        inp.value = String(defVal);
        valBtn.textContent = 'Auto';
        patchCs({ [key]: undefined }, true, false);
      });
      inp.addEventListener('input', () => {
        const n = Number(inp.value);
        valBtn.textContent = `${n}${unit}`;
        patchCs({ [key]: n }, false, false);
      });
      inp.addEventListener('change', () => {
        const n = Number(inp.value);
        patchCs({ [key]: n }, true, false);
      });
      row.append(inp, valBtn);
      return row;
    };

    // 1. Schnell-Looks
    const gPresets = mkGroup('Schnell-Looks');
    const pChips = mk('div', 'ed-cs-chips');
    MODULE_STYLE_PRESETS.forEach((p) => {
      pChips.appendChild(mkChip(p.name, false, () => {
        const nextStyle = { ...p.style };
        if (cs.target) nextStyle.target = cs.target;
        modCfg.customStyle = nextStyle;
        callbacks.onUpdateModuleCfg?.(id, deepClone(modCfg), true, true);
      }, 'csPreset', p.id));
    });
    gPresets.appendChild(pChips);
    body.appendChild(gPresets);

    // 2. Ziel (fuer Multi-Item Module)
    if (MULTI_ITEM_KINDS.has(kind)) {
      const gTarget = mkGroup('Ziel');
      const tChips = mk('div', 'ed-cs-chips');
      const curT = cs.target || 'items';
      tChips.appendChild(mkChip('Einzelne Karten', curT === 'items', () => patchCs({ target: 'items' }, true, true), 'csTargetBtn', 'items'));
      tChips.appendChild(mkChip('Gesamt-Box', curT === 'container', () => patchCs({ target: 'container' }, true, true), 'csTargetBtn', 'container'));
      gTarget.appendChild(tChips);
      body.appendChild(gTarget);
    }

    // 3. Flaeche & Hintergrund
    const gBg = mkGroup('Fläche & Hintergrund');
    const bgChips = mk('div', 'ed-cs-chips');
    [
      ['', 'Auto'], ['transparent', 'Transp.'], ['panel', 'Panel'], ['panel2', 'Panel 2'], ['panel2', 'Panel 2'],
      ['accent-tint', 'Akzent'], ['glass', 'Glas'], ['gradient', 'Verlauf']
    ].forEach(([val, lbl]) => {
      bgChips.appendChild(mkChip(lbl, (cs.bg || '') === val, () => patchCs({ bg: val || undefined }, true, true), 'csBgOpt', val || 'auto'));
    });
    const bgPick = document.createElement('input');
    bgPick.type = 'color';
    bgPick.className = 'ed-cs-color-inp';
    bgPick.dataset.csBgPicker = '1';
    bgPick.title = 'Eigene Hintergrundfarbe';
    if (typeof cs.bg === 'string' && /^#[0-9a-f]{6}$/i.test(cs.bg)) bgPick.value = cs.bg;
    bgPick.addEventListener('input', () => patchCs({ bg: bgPick.value }, false, false));
    bgPick.addEventListener('change', () => patchCs({ bg: bgPick.value }, true, true));
    bgChips.appendChild(bgPick);
    gBg.appendChild(bgChips);
    gBg.appendChild(mkSlider('Deckkraft HG', 'bgOpacity', 0, 100, 5, 100, '%', 'csBgOpacity'));
    gBg.appendChild(mkSlider('Glas-Blur', 'blur', 0, 24, 1, 0, 'px', 'csBlur'));
    body.appendChild(gBg);

    // 4. Rahmen & Akzent-Kante
    const gBorder = mkGroup('Rahmen & Akzent-Kante');
    const bChips = mk('div', 'ed-cs-chips');
    [['', 'Auto'], ['none', 'Aus'], ['solid', 'Linie'], ['dashed', 'Strich'], ['dotted', 'Punkt']].forEach(([val, lbl]) => {
      bChips.appendChild(mkChip(lbl, (cs.borderStyle || '') === val, () => patchCs({ borderStyle: val || undefined }, true, true), 'csBorderStyle', val || 'auto'));
    });
    gBorder.appendChild(bChips);
    gBorder.appendChild(mkSlider('Rahmenstärke', 'borderWidth', 0, 6, 1, 1, 'px', 'csBorderWidth'));
    const bcChips = mk('div', 'ed-cs-chips');
    bcChips.appendChild(mkChip('Farbe: Auto', !cs.borderColor, () => patchCs({ borderColor: undefined }, true, true)));
    bcChips.appendChild(mkChip('Akzent', cs.borderColor === 'accent', () => patchCs({ borderColor: 'accent' }, true, true)));
    const bcPick = document.createElement('input');
    bcPick.type = 'color';
    bcPick.className = 'ed-cs-color-inp';
    bcPick.dataset.csBorderColor = '1';
    bcPick.title = 'Eigene Rahmenfarbe';
    if (typeof cs.borderColor === 'string' && /^#[0-9a-f]{6}$/i.test(cs.borderColor)) bcPick.value = cs.borderColor;
    bcPick.addEventListener('input', () => patchCs({ borderColor: bcPick.value }, false, false));
    bcPick.addEventListener('change', () => patchCs({ borderColor: bcPick.value }, true, true));
    bcChips.appendChild(bcPick);
    gBorder.appendChild(bcChips);

    const aChips = mk('div', 'ed-cs-chips');
    [['', 'Kante: Aus'], ['left', 'Links'], ['top', 'Oben'], ['bottom', 'Unten'], ['right', 'Rechts']].forEach(([val, lbl]) => {
      aChips.appendChild(mkChip(lbl, (cs.accentEdge || '') === val, () => patchCs({ accentEdge: val || undefined }, true, true), 'csAccentEdge', val || 'none'));
    });
    gBorder.appendChild(aChips);
    if (cs.accentEdge) {
      if (cs.accentEdge) {
      gBorder.appendChild(mkSlider('Akzentstärke', 'accentWidth', 2, 8, 1, 4, 'px', 'csAccentWidth'));
    }
    }
    const acSwatches = mk('div', 'ed-cs-swatches');
    acSwatches.appendChild(mkChip('Auto', !cs.accentColor, () => patchCs({ accentColor: undefined }, true, true)));
    ['#38bdf8', '#34d399', '#fbbf24', '#f87171', '#c084fc', '#e6edf7'].forEach((col) => {
      const sw = mk('button', 'ed-cs-swatch' + (cs.accentColor === col ? ' active' : ''), '');
      sw.type = 'button';
      sw.style.background = col;
      sw.title = col;
      sw.addEventListener('click', () => patchCs({ accentColor: col }, true, true));
      acSwatches.appendChild(sw);
    });
    const acPick = document.createElement('input');
    acPick.type = 'color';
    acPick.className = 'ed-cs-color-inp';
    acPick.dataset.csAccentColor = '1';
    if (typeof cs.accentColor === 'string' && /^#[0-9a-f]{6}$/i.test(cs.accentColor)) acPick.value = cs.accentColor;
    acPick.addEventListener('input', () => patchCs({ accentColor: acPick.value }, false, false));
    acPick.addEventListener('change', () => patchCs({ accentColor: acPick.value }, true, true));
    acSwatches.appendChild(acPick);
    gBorder.appendChild(acSwatches);
    body.appendChild(gBorder);

    // 5. Form, Abstand & Schatten
    const gForm = mkGroup('Form, Abstand & Schatten');
    gForm.appendChild(mkSlider('Eckenradius', 'radius', 0, 32, 1, 10, 'px', 'csRadius'));
    gForm.appendChild(mkSlider('Innenabstand', 'padding', 0, 40, 2, 14, 'px', 'csPadding'));
    const shChips = mk('div', 'ed-cs-chips');
    [['', 'Auto'], ['none', 'Aus'], ['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Stark'], ['glow', 'Glow']].forEach(([val, lbl]) => {
      shChips.appendChild(mkChip(lbl, (cs.shadow || '') === val, () => patchCs({ shadow: val || undefined }, true, true), 'csShadow', val || 'auto'));
    });
    gForm.appendChild(shChips);
    body.appendChild(gForm);

    // 6. Typografie & Effekte
    const gTypo = mkGroup('Typografie & Effekte');
    const fChips = mk('div', 'ed-cs-chips');
    [['', 'Auto'], ['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Mono'], ['display', 'Display']].forEach(([val, lbl]) => {
      fChips.appendChild(mkChip(lbl, (cs.fontFamily || '') === val, () => patchCs({ fontFamily: val || undefined }, true, true), 'csFont', val || 'auto'));
    });
    gTypo.appendChild(fChips);
    const tcSwatches = mk('div', 'ed-cs-swatches');
    tcSwatches.appendChild(mkChip('Text: Auto', !cs.textColor, () => patchCs({ textColor: undefined }, true, true)));
    ['#e6edf7', '#93a4bf', '#0f172a', '#38bdf8', '#34d399', '#fbbf24', '#f87171'].forEach((col) => {
      const sw = mk('button', 'ed-cs-swatch' + (cs.textColor === col ? ' active' : ''), '');
      sw.type = 'button';
      sw.style.background = col;
      sw.title = col;
      sw.addEventListener('click', () => patchCs({ textColor: col }, true, true));
      tcSwatches.appendChild(sw);
    });
    const tcPick = document.createElement('input');
    tcPick.type = 'color';
    tcPick.className = 'ed-cs-color-inp';
    tcPick.dataset.csTextColor = '1';
    if (typeof cs.textColor === 'string' && /^#[0-9a-f]{6}$/i.test(cs.textColor)) tcPick.value = cs.textColor;
    tcPick.addEventListener('input', () => patchCs({ textColor: tcPick.value }, false, false));
    tcPick.addEventListener('change', () => patchCs({ textColor: tcPick.value }, true, true));
    tcSwatches.appendChild(tcPick);
    gTypo.appendChild(tcSwatches);
    gTypo.appendChild(mkSlider('Textgröße', 'fontScale', 75, 150, 5, 100, '%', 'csFontScale'));
    gTypo.appendChild(mkSlider('Deckkraft', 'opacity', 15, 100, 5, 100, '%', 'csOpacity'));
    gTypo.appendChild(mkSlider('Rotation', 'rotate', -45, 45, 1, 0, '°', 'csRotate'));
    body.appendChild(gTypo);

    details.appendChild(body);
    container.appendChild(details);
  }

  const posSec = section('Position & Größe (960 × 540)');
  const grid = mk('div', 'ed-pos-grid');
  const geomFields = [
    { key: 'x', label: 'X', val: bounds?.x ?? 0 },
    { key: 'y', label: 'Y', val: bounds?.y ?? 0 },
    { key: 'w', label: 'Breite', val: bounds?.w ?? 200 },
    { key: 'h', label: 'Höhe', val: bounds?.h ?? 100 }
  ];
  const geomState = {
    x: Math.round(bounds?.x ?? 0),
    y: Math.round(bounds?.y ?? 0),
    w: Math.round(bounds?.w ?? 200),
    h: Math.round(bounds?.h ?? 100)
  };
  geomFields.forEach((gf) => {
    const cell = mk('div', 'ed-pos-cell');
    const lbl = mk('label', 'ed-pos-lbl', gf.label);
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.className = 'ed-input ed-pos-inp';
    inp.dataset.boundKey = gf.key;
    inp.value = String(Math.round(gf.val));
    inp.disabled = isLocked;
    if (gf.key === 'w' || gf.key === 'h') inp.min = '20';

    inp.addEventListener('input', () => {
      const n = Number(inp.value);
      if (!Number.isFinite(n)) return;
      geomState[gf.key] = gf.key === 'w' || gf.key === 'h' ? Math.max(20, Math.round(n)) : Math.round(n);
      callbacks.onUpdateModuleBounds(id, { ...geomState }, false);
    });
    inp.addEventListener('change', () => {
      const n = Number(inp.value);
      if (!Number.isFinite(n)) return;
      geomState[gf.key] = gf.key === 'w' || gf.key === 'h' ? Math.max(20, Math.round(n)) : Math.round(n);
      callbacks.onUpdateModuleBounds(id, { ...geomState }, true);
    });

    cell.append(lbl, inp);
    grid.appendChild(cell);
  });
  posSec.appendChild(grid);

  const stepWrap = mk('div', 'ed-pos-step-row');
  stepWrap.style.cssText = 'display: flex; flex-direction: column; gap: 6px; margin-top: 8px; padding-top: 8px; border-top: 1px solid #1e293b;';
  const stepTop = mk('div', '');
  stepTop.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 8px;';
  const stepLbl = mk('label', 'ed-pos-lbl', 'Erscheinen beim Klick');
  const stepSel = document.createElement('select');
  stepSel.className = 'ed-input';
  stepSel.dataset.modStep = '1';
  stepSel.style.cssText = 'width: auto; min-width: 130px; padding: 3px 6px; font-size: 12px;';
  const curStepNum = Number.isInteger(modCfg?.step) && modCfg.step > 0 ? modCfg.step : 0;
  const maxStepOpt = Math.max(8, curStepNum);
  const opt0 = document.createElement('option');
  opt0.value = '0';
  opt0.textContent = 'Sofort (0)';
  stepSel.appendChild(opt0);
  for (let sIdx = 1; sIdx <= maxStepOpt; sIdx++) {
    const o = document.createElement('option');
    o.value = String(sIdx);
    o.textContent = `Schritt ${sIdx}`;
    stepSel.appendChild(o);
  }
  stepSel.value = String(curStepNum);
  stepTop.append(stepLbl, stepSel);


  const dimRow = mk('label', 'ed-checkbox-row');
  dimRow.style.cssText = 'display: flex; align-items: center; gap: 6px; font-size: 11.5px; color: #94a3b8; cursor: pointer;';
  const dimChk = document.createElement('input');
  dimChk.type = 'checkbox';
  dimChk.dataset.modStepDimPast = '1';
  dimChk.checked = Boolean(modCfg?.stepDimPast);
  dimChk.disabled = curStepNum <= 0;
  const dimTxt = mk('span', '', 'Bei folgendem Klick sanft abblenden');
  dimRow.append(dimChk, dimTxt);

  const animRow = mk('div', '');
  animRow.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 8px;';
  const animLbl = mk('label', 'ed-pos-lbl', 'Einblend-Effekt');
  const animSel = document.createElement('select');
  animSel.className = 'ed-input';
  animSel.dataset.modStepAnim = '1';
  animSel.style.cssText = 'width: auto; min-width: 130px; padding: 3px 6px; font-size: 12px;';
  STEP_ANIMATIONS.forEach((an) => {
    const o = document.createElement('option');
    o.value = an.id;
    o.textContent = an.name;
    animSel.appendChild(o);
  });
  animSel.value = modCfg?.anim || 'pop';
  animSel.disabled = curStepNum <= 0;
  animRow.append(animLbl, animSel);

  stepSel.addEventListener('change', () => {
    const n = parseInt(stepSel.value, 10) || 0;
    if (n > 0) modCfg.step = n;
    else delete modCfg.step;
    dimChk.disabled = n <= 0;
    animSel.disabled = n <= 0;
    if (n <= 0) {
      dimChk.checked = false;
      delete modCfg.stepDimPast;
      delete modCfg.anim;
    }
    callbacks.onUpdateModuleCfg(id, deepClone(modCfg), true, false);
  });
  animSel.addEventListener('change', () => {
    modCfg.anim = animSel.value;
    callbacks.onUpdateModuleCfg(id, deepClone(modCfg), true, false);
  });
  dimChk.addEventListener('change', () => {
    if (dimChk.checked) modCfg.stepDimPast = true;
    else delete modCfg.stepDimPast;
    callbacks.onUpdateModuleCfg(id, deepClone(modCfg), true, false);
  });

  stepWrap.append(stepTop, animRow, dimRow);
  posSec.appendChild(stepWrap);
  container.appendChild(posSec);

  const alignSec = section('Ausrichten & Ebene');
  const alignGrid = mk('div', 'ed-align-grid');
  const alignButtons = [
    { label: 'Links', type: 'align', arg: 'left', title: 'Links ausrichten' },
    { label: 'Mitte', type: 'align', arg: 'center', title: 'Horizontal zentrieren' },
    { label: 'Rechts', type: 'align', arg: 'right', title: 'Rechts ausrichten' },
    { label: 'Oben', type: 'align', arg: 'top', title: 'Oben ausrichten' },
    { label: 'Vert. Mitte', type: 'align', arg: 'middle', title: 'Vertikal zentrieren' },
    { label: 'Unten', type: 'align', arg: 'bottom', title: 'Unten ausrichten' },
    { label: 'Volle Breite', type: 'align', arg: 'fullWidth', title: 'Volle Bühnenbreite (880 px)' },
    { label: 'Nach vorn', type: 'z', arg: 'forward', title: 'Eine Ebene nach vorn' },
    { label: 'Nach hinten', type: 'z', arg: 'backward', title: 'Eine Ebene nach hinten' }
  ];
  alignButtons.forEach((btnDef) => {
    const btn = mk('button', 'ed-btn ed-btn-xs ed-align-btn', btnDef.label);
    btn.type = 'button';
    btn.title = btnDef.title;
    if (btnDef.type === 'align') btn.disabled = isLocked;
    if (btnDef.type === 'align') btn.dataset.align = btnDef.arg;
    else btn.dataset.z = btnDef.arg;
    btn.addEventListener('click', () => {
      if (btnDef.type === 'align') {
        if (typeof callbacks.onAlignModule === 'function') {
          callbacks.onAlignModule(id, btnDef.arg);
        } else {
          const next = alignModuleBounds(geomState, btnDef.arg);
          callbacks.onUpdateModuleBounds(id, next, true);
        }
      } else if (typeof callbacks.onReorderZ === 'function') {
        callbacks.onReorderZ(id, btnDef.arg);
      } else if (btnDef.arg === 'forward') {
        callbacks.onBringToFront?.(id);
      } else {
        callbacks.onSendToBack?.(id);
      }
    });
    alignGrid.appendChild(btn);
  });
  alignSec.appendChild(alignGrid);

  const distRow = mk('div', 'ed-dist-row');
  distRow.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr; gap: 5px; margin-top: 6px;';
  const distHBtn = mk('button', 'ed-btn ed-btn-xs', '⇔ Horiz. verteilen');
  distHBtn.type = 'button';
  distHBtn.dataset.distribute = 'horizontal';
  distHBtn.title = 'Ausgewählte Module (Shift+Klick) oder alle Folienmodule horizontal verteilen';
  distHBtn.addEventListener('click', () => callbacks.onDistributeModules?.('horizontal'));

  const distVBtn = mk('button', 'ed-btn ed-btn-xs', '⇕ Vert. verteilen');
  distVBtn.type = 'button';
  distVBtn.dataset.distribute = 'vertical';
  distVBtn.title = 'Ausgewählte Module (Shift+Klick) oder alle Folienmodule vertikal verteilen';
  distVBtn.addEventListener('click', () => callbacks.onDistributeModules?.('vertical'));

  distRow.append(distHBtn, distVBtn);
  alignSec.appendChild(distRow);
  container.appendChild(alignSec);

  const contentSec = section('Inhalt & Konfiguration');
  const notifyCfg = (commit = false, rebuildInspector = false) => {
    callbacks.onUpdateModuleCfg(id, deepClone(modCfg), commit, rebuildInspector);
  };
  const chartCtx = {
    moduleId: id,
    slideModules: extraCtx.slideModules || [],
    topics: extraCtx.topics || [],
    curTopic: extraCtx.curTopic ?? 0,
    callbacks
  };
  buildModuleCfgEditor(contentSec, kind, modCfg, notifyCfg, chartCtx);
  container.appendChild(contentSec);
  const morphSec = section('Magic Move (Morph)');
  const morphRow = mk('div', '');
  morphRow.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px;';
  const morphLbl = mk('label', 'ed-pos-lbl', 'Morph-ID');
  const morphInp = document.createElement('input');
  morphInp.type = 'text';
  morphInp.className = 'ed-input';
  morphInp.dataset.modMorphId = '1';
  morphInp.placeholder = 'z.B. hero-box';
  morphInp.style.cssText = 'width: auto; min-width: 130px; padding: 3px 6px; font-size: 12px;';
  morphInp.value = modCfg?.morphId || '';
  const dlId = `ed-morph-dl-${selected.id || 'mod'}`;
  morphInp.setAttribute('list', dlId);
  const morphDl = document.createElement('datalist');
  morphDl.id = dlId;
  (extraCtx.prevSlideMorphIds || []).forEach((mid) => {
    const opt = document.createElement('option');
    opt.value = mid;
    morphDl.appendChild(opt);
  });
  const commitMorph = (commit) => {
    const val = morphInp.value.trim();
    if (val) modCfg.morphId = val;
    else delete modCfg.morphId;
    callbacks.onUpdateModuleCfg?.(id, deepClone(modCfg), commit, false);
  };
  morphInp.addEventListener('input', () => commitMorph(false));
  morphInp.addEventListener('change', () => commitMorph(true));
  morphRow.append(morphLbl, morphInp, morphDl);
  morphSec.appendChild(morphRow);
  container.appendChild(morphSec);
}

const TEXT_COLOR_SWATCHES = [
  { val: '', label: 'Auto (Theme)', bg: 'transparent' },
  { val: '#e6edf7', label: 'Weiß (#e6edf7)', bg: '#e6edf7' },
  { val: '#93a4bf', label: 'Silber (#93a4bf)', bg: '#93a4bf' },
  { val: '#38bdf8', label: 'Cyan (#38bdf8)', bg: '#38bdf8' },
  { val: '#c084fc', label: 'Lila (#c084fc)', bg: '#c084fc' },
  { val: '#34d399', label: 'Grün (#34d399)', bg: '#34d399' },
  { val: '#fbbf24', label: 'Gelb (#fbbf24)', bg: '#fbbf24' },
  { val: '#f87171', label: 'Rot (#f87171)', bg: '#f87171' }
];

const INSPECTOR_ICONS = {
  alignLeft: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M2 6.3h7M2 9.7h10M2 13h6"/></svg>',
  alignCenter: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M4 6.3h6M2 9.7h10M3.5 13h7"/></svg>',
  alignRight: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M5 6.3h7M2 9.7h10M6 13h6"/></svg>',
  alignJustify: '<svg viewBox="0 0 14 16" aria-hidden="true"><path d="M2 3h10M2 6.3h10M2 9.7h10M2 13h10"/></svg>',
  bold: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3h4.2a2.5 2.5 0 0 1 0 5H4.5zM4.5 8h4.8a2.6 2.6 0 0 1 0 5H4.5z" stroke-width="1.9"/></svg>',
  italic: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 3h5M4.5 13h5M9 3l-2 10"/></svg>',
  underline: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 3v4.5a3.5 3.5 0 0 0 7 0V3M3.5 13.5h9"/></svg>',
  strike: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h11M11 4.8c0-1.2-1.2-2-3-2s-3 .9-3 2c0 1 .7 1.6 2 2m-2 4.4c0 1.2 1.2 2 3 2s3-.9 3-2c0-.9-.5-1.5-1.5-1.9"/></svg>',
  fontDown: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13L6 3.5 9.5 13M3.6 10h4.8M11 8.5h3.5"/></svg>',
  fontUp: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13L5.5 3.5 9 13M3.1 10h4.8M12.5 6.2v4.6M10.2 8.5h4.6"/></svg>',
  highlight: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5l4 4-6.2 6.2H3.3v-4zM2.5 14h11"/></svg>',
  bulletList: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="3" cy="4.2" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="3" cy="11.8" r="1" fill="currentColor" stroke="none"/><path d="M6 4.2h7.5M6 8h7.5M6 11.8h7.5"/></svg>',
  lineBreak: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12.5 3.5v5.5H4M6.5 6.5L4 9l2.5 2.5"/></svg>',
  clearFormat: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4h7l-2.5 8M10.5 9.5l3 3M13.5 9.5l-3 3"/></svg>',
  csvTable: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.2" y="2.5" width="11.6" height="11" rx="1.8"/><path d="M2.2 6.2h11.6M2.2 9.8h11.6M6.4 6.2v7.3M10.2 6.2v7.3"/></svg>',
  plotChart: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5v11h11"/><path d="M4.5 11.2c2-3.5 3.6-5.2 5.4-4.2 1.4.8 2.4-1.2 3.6-3.5"/></svg>',
  sliders: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="5.5" cy="4.5" r="1.5" fill="currentColor"/><circle cx="10.5" cy="8" r="1.5" fill="currentColor"/><circle cx="7" cy="11.5" r="1.5" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.5l3.2 3.2 6.4-6.8"/></svg>',
  fileUpload: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 10V3M5.3 5.5L8 2.8l2.7 2.7M3 10.8v1.9c0 .7.6 1.3 1.3 1.3h7.4c.7 0 1.3-.6 1.3-1.3v-1.9"/></svg>',
  chevronDown: '<svg class="ed-csv-quick-chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>'
};

function isInspectorBold(kind, cfg = {}) {
  if (cfg.fontWeight === 'normal' || cfg.fontWeight === '400') return false;
  if (cfg.fontWeight === 'bold' || Number(cfg.fontWeight) >= 600) return true;
  return kind === 'heading' || kind === 'panel';
}

function hasInspectorDecoToken(cfg, tok) {
  return String(cfg?.textDecoration || '').split(/\s+/).includes(tok);
}

function toggleInspectorDecoToken(cfg, tok) {
  const parts = String(cfg.textDecoration || '').split(/\s+/).filter(Boolean);
  const idx = parts.indexOf(tok);
  if (idx >= 0) parts.splice(idx, 1);
  else parts.push(tok);
  if (parts.length) cfg.textDecoration = parts.join(' ');
  else delete cfg.textDecoration;
}

function defaultFontSizeForKind(kind) {
  if (kind === 'heading') return 26;
  if (kind === 'panel') return 15;
  if (kind === 'table') return 13;
  if (kind === 'foot') return 11;
  return 16;
}

function applyPreviewTextStyles(el, kind, cfg) {
  if (!el || !el.style) return;
  el.style.textAlign = cfg.textAlign || 'left';
  el.style.fontWeight = cfg.fontWeight || (kind === 'heading' || kind === 'panel' ? '700' : '');
  el.style.fontStyle = cfg.fontStyle || '';
  el.style.textDecoration = cfg.textDecoration || '';
  el.style.textTransform = cfg.textTransform || '';
  el.style.lineHeight = cfg.lineHeight != null && cfg.lineHeight !== '' ? String(cfg.lineHeight) : '';
  el.style.letterSpacing = cfg.letterSpacing != null && cfg.letterSpacing !== '' ? String(cfg.letterSpacing) : '';
  el.style.color = cfg.color || '';
  if (cfg.fontSize != null && cfg.fontSize !== '') {
    const raw = String(cfg.fontSize).trim();
    el.style.fontSize = /^\d+(\.\d+)?$/.test(raw) ? raw + 'px' : raw;
  } else {
    el.style.fontSize = '';
  }
}

function unwrapDomNode(el) {
  if (!el || !el.parentNode) return;
  const parent = el.parentNode;
  while (el.firstChild) parent.insertBefore(el.firstChild, el);
  el.remove();
}

function selectAllEditableContents(richEl) {
  const sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
  if (!sel) return null;
  const range = document.createRange();
  range.selectNodeContents(richEl);
  sel.removeAllRanges();
  sel.addRange(range);
  return sel;
}

function execRichCommand(richEl, cmd, arg = null) {
  richEl.focus();
  const sel = typeof window !== 'undefined' && window.getSelection ? window.getSelection() : null;
  const getRangeInRich = () => {
    if (!sel || sel.rangeCount === 0) return null;
    const r = sel.getRangeAt(0);
    return richEl.contains(r.commonAncestorContainer) ? r : null;
  };
  const findAncestorMark = (node) => {
    let cur = node && node.nodeType === 1 ? node : node?.parentElement;
    while (cur && cur !== richEl) {
      if (cur.tagName === 'MARK') return cur;
      cur = cur.parentElement;
    }
    return null;
  };

  if (cmd === 'mark') {
    const activeRange = getRangeInRich();
    if (activeRange) {
      const existingMark = findAncestorMark(activeRange.commonAncestorContainer);
      if (existingMark) {
        unwrapDomNode(existingMark);
        return;
      }
      if (!activeRange.collapsed) {
        const mark = document.createElement('mark');
        try {
          activeRange.surroundContents(mark);
        } catch (_) {
          mark.appendChild(activeRange.extractContents());
          activeRange.insertNode(mark);
        }
        return;
      }
    }
    const marks = Array.from(richEl.querySelectorAll('mark'));
    if (marks.length > 0 && richEl.firstElementChild?.tagName === 'MARK' && richEl.childNodes.length === 1) {
      unwrapDomNode(marks[0]);
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(richEl);
    const mark = document.createElement('mark');
    mark.appendChild(range.extractContents());
    richEl.appendChild(mark);
    if (sel) sel.removeAllRanges();
    return;
  }

  if (cmd === 'bulletList') {
    if (!getRangeInRich()) {
      selectAllEditableContents(richEl);
    }
    const hadList = Boolean(richEl.querySelector('ul, ol'));
    let ok = false;
    if (typeof document.execCommand === 'function') {
      try {
        ok = Boolean(document.execCommand('insertUnorderedList', false, null));
      } catch (_) {}
    }
    if (!hadList && !richEl.querySelector('ul, ol')) {
      const html = richEl.innerHTML.trim();
      const parts = html ? html.split(/<br\s*\/?>/i).map((p) => p.trim()).filter(Boolean) : ['Listenpunkt'];
      richEl.innerHTML = '<ul>' + (parts.length ? parts : ['Listenpunkt']).map((p) => '<li>' + p + '</li>').join('') + '</ul>';
    } else if (!ok && hadList) {
      const firstUl = richEl.querySelector('ul');
      if (firstUl) {
        const lines = Array.from(firstUl.querySelectorAll('li')).map((li) => li.innerHTML);
        firstUl.outerHTML = lines.join('<br>');
      }
    }
    return;
  }

  if (cmd === 'br') {
    const r = getRangeInRich();
    if (!r && sel) {
      const endRange = document.createRange();
      endRange.selectNodeContents(richEl);
      endRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(endRange);
    }
    const beforeHtml = richEl.innerHTML;
    if (typeof document.execCommand === 'function') {
      try {
        document.execCommand('insertHTML', false, '<br>');
      } catch (_) {}
    }
    if (richEl.innerHTML === beforeHtml) {
      const br = document.createElement('br');
      const curRange = getRangeInRich();
      if (curRange) {
        curRange.deleteContents();
        curRange.insertNode(br);
        curRange.setStartAfter(br);
        curRange.collapse(true);
        sel.removeAllRanges();
        sel.addRange(curRange);
      } else {
        richEl.appendChild(br);
      }
    }
    return;
  }

  if (cmd === 'removeFormat') {
    const curRange = getRangeInRich();
    const hadCustomSel = Boolean(curRange && !curRange.collapsed);
    if (!hadCustomSel) {
      selectAllEditableContents(richEl);
    }
    if (typeof document.execCommand === 'function') {
      try {
        document.execCommand('removeFormat', false, null);
      } catch (_) {}
    }
    const selAfter = getRangeInRich();
    const unwrapTags = ['mark', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'font'];
    if (!hadCustomSel) {
      Array.from(richEl.querySelectorAll(unwrapTags.join(','))).forEach(unwrapDomNode);
      Array.from(richEl.querySelectorAll('span')).forEach((sp) => {
        if (!sp.attributes.length || sp.getAttribute('style')) unwrapDomNode(sp);
      });
      Array.from(richEl.querySelectorAll('[style]')).forEach((n) => n.removeAttribute('style'));
    } else if (selAfter) {
      Array.from(richEl.querySelectorAll(unwrapTags.join(','))).forEach((m) => {
        try {
          if (selAfter.intersectsNode(m)) unwrapDomNode(m);
        } catch (_) {}
      });
    }
    return;
  }

  const activeRange = getRangeInRich();
  if (!activeRange || activeRange.collapsed) {
    selectAllEditableContents(richEl);
  }
  if (typeof document.execCommand === 'function') {
    document.execCommand(cmd, false, arg);
  }
}

function buildRichTextField(labelText, kind, cfg, rawValue, onUpdateHtml, onSyncMirror) {
  const wrap = mk('div', 'ed-field');
  wrap.appendChild(mk('label', 'ed-field-label', labelText));

  const bar = mk('div', 'ed-richtext-bar');
  const cmds = [
    { icon: 'bold', title: 'Auswahl fett (Ctrl+B)', cmd: 'bold', cls: 'ed-rt-bold' },
    { icon: 'italic', title: 'Auswahl kursiv (Ctrl+I)', cmd: 'italic', cls: 'ed-rt-italic' },
    { icon: 'underline', title: 'Auswahl unterstrichen (Ctrl+U)', cmd: 'underline', cls: 'ed-rt-under' },
    { icon: 'strike', title: 'Auswahl durchgestrichen', cmd: 'strikeThrough', cls: 'ed-rt-strike' },
    { icon: 'highlight', title: 'Text farbig markieren', cmd: 'mark' },
    { icon: 'bulletList', title: 'Aufzählung einfügen / umschalten', cmd: 'bulletList' },
    { icon: 'lineBreak', title: 'Zeilenumbruch einfügen', cmd: 'br' },
    { icon: 'clearFormat', title: 'Inline-Formatierung entfernen', cmd: 'removeFormat' }
  ];

  const rich = mk('div', 'ed-richtext-editor');
  rich.contentEditable = 'true';
  rich.innerHTML = String(rawValue ?? '');
  applyPreviewTextStyles(rich, kind, cfg);

  cmds.forEach((c) => {
    const b = mk('button', 'ed-btn ed-btn-xs ed-rt-btn' + (c.cls ? ' ' + c.cls : ''));
    b.type = 'button';
    b.dataset.rtCmd = c.cmd;
    b.innerHTML = INSPECTOR_ICONS[c.icon] || '';
    b.title = c.title;
    b.setAttribute('aria-label', c.title);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      execRichCommand(rich, c.cmd);
      onUpdateHtml(rich.innerHTML, true);
    });
    bar.appendChild(b);
  });

  rich.addEventListener('input', () => onUpdateHtml(rich.innerHTML, false));
  rich.addEventListener('blur', () => onUpdateHtml(rich.innerHTML, true));

  wrap.append(bar, rich);
  if (typeof onSyncMirror === 'function') {
    onSyncMirror(rich);
  }
  return wrap;
}

function buildTextFormattingControls(parentEl, kind, cfg, notifyCfg, richCtx = null) {
  const sec = mk('div', 'ed-text-format-sec');
  sec.appendChild(mk('div', 'ed-subsection-title', 'Textausrichtung & Typografie'));

  const alignGroup = mk('div', 'ed-text-align-group');
  const curAlign = cfg.textAlign || 'left';
  const aligns = [
    { val: 'left', icon: 'alignLeft', label: 'Links', title: 'Linksbündig ausrichten' },
    { val: 'center', icon: 'alignCenter', label: 'Mitte', title: 'Zentriert ausrichten' },
    { val: 'right', icon: 'alignRight', label: 'Rechts', title: 'Rechtsbündig ausrichten' },
    { val: 'justify', icon: 'alignJustify', label: 'Block', title: 'Blocksatz' }
  ];
  aligns.forEach((a) => {
    const btn = mk('button', 'ed-btn ed-btn-xs ed-text-align-btn' + (curAlign === a.val ? ' active' : ''));
    btn.type = 'button';
    btn.dataset.textAlign = a.val;
    btn.innerHTML = (INSPECTOR_ICONS[a.icon] || '') + '<span>' + a.label + '</span>';
    btn.title = a.title;
    btn.setAttribute('aria-label', a.title);
    btn.addEventListener('click', () => {
      cfg.textAlign = a.val;
      notifyCfg(true, true);
    });
    alignGroup.appendChild(btn);
  });
  sec.appendChild(alignGroup);

  const styleBar = mk('div', 'ed-text-style-bar');
  const isBold = isInspectorBold(kind, cfg);
  const isItalic = cfg.fontStyle === 'italic';
  const isUnderline = hasInspectorDecoToken(cfg, 'underline');
  const isStrike = hasInspectorDecoToken(cfg, 'line-through');
  const isUpper = cfg.textTransform === 'uppercase';

  const toggles = [
    { key: 'bold', icon: 'bold', title: 'Fett', active: isBold, onClick: () => { cfg.fontWeight = isBold ? 'normal' : '700'; } },
    { key: 'italic', icon: 'italic', title: 'Kursiv', active: isItalic, onClick: () => { if (isItalic) delete cfg.fontStyle; else cfg.fontStyle = 'italic'; } },
    { key: 'underline', icon: 'underline', title: 'Unterstrichen', active: isUnderline, onClick: () => toggleInspectorDecoToken(cfg, 'underline') },
    { key: 'strike', icon: 'strike', title: 'Durchgestrichen', active: isStrike, onClick: () => toggleInspectorDecoToken(cfg, 'line-through') },
    { key: 'uppercase', label: 'AA', title: 'Großbuchstaben', active: isUpper, onClick: () => { if (isUpper) delete cfg.textTransform; else cfg.textTransform = 'uppercase'; } }
  ];
  toggles.forEach((t) => {
    const btn = mk('button', 'ed-btn ed-btn-xs ed-text-style-btn' + (t.active ? ' active' : ''));
    btn.type = 'button';
    btn.dataset.styleToggle = t.key;
    if (t.icon && INSPECTOR_ICONS[t.icon]) btn.innerHTML = INSPECTOR_ICONS[t.icon];
    else btn.textContent = t.label || '';
    btn.title = t.title;
    btn.setAttribute('aria-label', t.title);
    btn.addEventListener('click', () => {
      t.onClick();
      notifyCfg(true, true);
    });
    styleBar.appendChild(btn);
  });

  const stepDown = mk('button', 'ed-btn ed-btn-xs ed-text-style-btn');
  stepDown.type = 'button';
  stepDown.innerHTML = INSPECTOR_ICONS.fontDown;
  stepDown.title = 'Schrift kleiner';
  stepDown.setAttribute('aria-label', 'Schrift kleiner');
  stepDown.dataset.fontStep = '-2';
  stepDown.addEventListener('click', () => {
    const cur = Number(cfg.fontSize) || defaultFontSizeForKind(kind);
    cfg.fontSize = Math.max(8, cur - 2);
    notifyCfg(true, true);
  });

  const stepUp = mk('button', 'ed-btn ed-btn-xs ed-text-style-btn');
  stepUp.type = 'button';
  stepUp.innerHTML = INSPECTOR_ICONS.fontUp;
  stepUp.title = 'Schrift größer';
  stepUp.setAttribute('aria-label', 'Schrift größer');
  stepUp.dataset.fontStep = '+2';
  stepUp.addEventListener('click', () => {
    const cur = Number(cfg.fontSize) || defaultFontSizeForKind(kind);
    cfg.fontSize = Math.min(120, cur + 2);
    notifyCfg(true, true);
  });
  styleBar.append(stepDown, stepUp);
  sec.appendChild(styleBar);

  const typoGrid1 = mk('div', 'ed-two-col');
  const fsWrap = mk('div', 'ed-field');
  fsWrap.appendChild(mk('label', 'ed-field-label', 'Schriftgröße (px)'));
  const fsInp = document.createElement('input');
  fsInp.type = 'number';
  fsInp.min = '8';
  fsInp.max = '120';
  fsInp.className = 'ed-input ed-font-size-inp';
  fsInp.placeholder = String(defaultFontSizeForKind(kind));
  fsInp.value = cfg.fontSize != null && cfg.fontSize !== '' ? String(parseFloat(cfg.fontSize) || '') : '';
  fsInp.addEventListener('input', () => {
    if (fsInp.value === '') delete cfg.fontSize;
    else {
      const n = Number(fsInp.value);
      if (Number.isFinite(n) && n >= 8) cfg.fontSize = Math.min(120, Math.round(n));
    }
    notifyCfg(false, false);
  });
  fsInp.addEventListener('change', () => {
    if (fsInp.value === '') delete cfg.fontSize;
    else {
      const n = Number(fsInp.value);
      if (Number.isFinite(n) && n >= 8) cfg.fontSize = Math.min(120, Math.round(n));
    }
    notifyCfg(true, true);
  });
  fsWrap.appendChild(fsInp);
  typoGrid1.appendChild(fsWrap);

  typoGrid1.appendChild(
    fieldSelect(
      'Zeilenabstand',
      cfg.lineHeight != null ? String(cfg.lineHeight) : '',
      [
        { value: '', label: 'Standard' },
        { value: '1.15', label: '1.15 (Kompakt)' },
        { value: '1.3', label: '1.3 (Straff)' },
        { value: '1.45', label: '1.45 (Normal)' },
        { value: '1.65', label: '1.65 (Luftig)' },
        { value: '1.9', label: '1.9 (Sehr weit)' }
      ],
      (v) => {
        if (!v) delete cfg.lineHeight;
        else cfg.lineHeight = Number(v);
        notifyCfg(true, false);
      }
    )
  );
  sec.appendChild(typoGrid1);

  const typoGrid2 = mk('div', 'ed-two-col');
  typoGrid2.appendChild(
    fieldSelect(
      'Schriftstärke',
      cfg.fontWeight ? String(cfg.fontWeight) : '',
      [
        { value: '', label: 'Standard' },
        { value: '400', label: '400 (Normal)' },
        { value: '500', label: '500 (Medium)' },
        { value: '600', label: '600 (Halbfett)' },
        { value: '700', label: '700 (Fett)' },
        { value: '800', label: '800 (Extrafett)' }
      ],
      (v) => {
        if (!v) delete cfg.fontWeight;
        else cfg.fontWeight = v;
        notifyCfg(true, true);
      }
    )
  );
  typoGrid2.appendChild(
    fieldSelect(
      'Zeichenabstand',
      cfg.letterSpacing ? String(cfg.letterSpacing) : '',
      [
        { value: '', label: 'Standard' },
        { value: '-0.02em', label: 'Eng (-0.02em)' },
        { value: '0.02em', label: 'Leicht (0.02em)' },
        { value: '0.06em', label: 'Weit (0.06em)' },
        { value: '0.14em', label: 'Sehr weit (0.14em)' }
      ],
      (v) => {
        if (!v) delete cfg.letterSpacing;
        else cfg.letterSpacing = v;
        notifyCfg(true, false);
      }
    )
  );
  sec.appendChild(typoGrid2);

  const colorWrap = mk('div', 'ed-field');
  colorWrap.appendChild(mk('label', 'ed-field-label', 'Textfarbe'));
  const swRow = mk('div', 'ed-color-swatches');
  TEXT_COLOR_SWATCHES.forEach((sw) => {
    const b = mk('button', 'ed-color-swatch' + ((cfg.color || '') === sw.val ? ' active' : '') + (!sw.val ? ' ed-swatch-auto' : ''), sw.val ? '' : 'Auto');
    b.type = 'button';
    b.dataset.colorVal = sw.val;
    b.title = sw.label;
    if (sw.val) b.style.background = sw.bg;
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => {
      if (richCtx && richCtx.richEl && applyRichSelectionColor(richCtx.richEl, sw.val)) {
        richCtx.onApplyHtml(sanitizeRichInlineHtml(richCtx.richEl.innerHTML));
        return;
      }
      if (!sw.val) delete cfg.color;
      else cfg.color = sw.val;
      notifyCfg(true, true);
    });
    swRow.appendChild(b);
  });
  const cp = document.createElement('input');
  cp.type = 'color';
  cp.className = 'ed-color-picker ed-cp-sm';
  cp.title = 'Eigene Textfarbe wählen';
  cp.value = toHexColor(cfg.color, '#e6edf7');
  cp.addEventListener('input', () => {
    cfg.color = cp.value;
    notifyCfg(false, false);
  });
  cp.addEventListener('change', () => {
    cfg.color = cp.value;
    notifyCfg(true, true);
  });
  swRow.appendChild(cp);
  colorWrap.appendChild(swRow);
  sec.appendChild(colorWrap);

  parentEl.appendChild(sec);
}

/**
 * Shared recursive module config editor used both for top-level modules
 * and nested child modules inside `panel` / `grid2`.
 */
function buildModuleCfgEditor(parentEl, kind, cfg, notifyCfg, chartCtx = null) {
  if (kind === 'heading') {
    parentEl.appendChild(
      fieldInput('Text', cfg.text ?? '', 'text', (v, commit) => {
        cfg.text = v;
        if (commit && !v && cfg.html) delete cfg.html;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldSelect(
        'Ebene (Level)',
        String(cfg.level || 2),
        [
          { value: '1', label: 'H1 (Haupttitel)' },
          { value: '2', label: 'H2 (Folientitel)' },
          { value: '3', label: 'H3 (Untertitel)' },
          { value: '4', label: 'H4 (Klein)' }
        ],
        (v) => {
          cfg.level = Number(v);
          notifyCfg(true, false);
        }
      )
    );
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg);
    return;
  }

  if (kind === 'paragraph') {
    let htmlTa = null;
    let richRef = null;
    const initialHtml = cfg.html ?? cfg.text ?? '';
    const applyParagraphHtml = (htmlVal, commit) => {
      cfg.html = htmlVal;
      delete cfg.text;
      if (htmlTa && htmlTa.value !== htmlVal) htmlTa.value = htmlVal;
      notifyCfg(commit, false);
    };
    parentEl.appendChild(
      buildRichTextField('Rich-Text Editor', kind, cfg, initialHtml, applyParagraphHtml, (richNode) => {
        richRef = richNode;
        const htmlDet = document.createElement('details');
        htmlDet.className = 'ed-details';
        const htmlSum = document.createElement('summary');
        htmlSum.textContent = 'HTML-Quelltext bearbeiten';
        htmlDet.appendChild(htmlSum);
        const taWrap = fieldTextarea('Inhalt (HTML erlaubt)', initialHtml, 4, (v, commit) => {
          cfg.html = v;
          delete cfg.text;
          if (richNode.innerHTML !== v) richNode.innerHTML = v;
          notifyCfg(commit, false);
        });
        htmlTa = taWrap.querySelector('textarea');
        htmlDet.appendChild(taWrap);
        parentEl._pendingHtmlDetails = htmlDet;
      })
    );
    if (parentEl._pendingHtmlDetails) {
      parentEl.appendChild(parentEl._pendingHtmlDetails);
      delete parentEl._pendingHtmlDetails;
    }
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg, richRef ? {
      richEl: richRef,
      onApplyHtml: (htmlVal) => applyParagraphHtml(htmlVal, true)
    } : null);
    return;
  }

  if (kind === 'foot') {
    let htmlTa = null;
    let richRef = null;
    const initialHtml = cfg.html ?? cfg.text ?? '';
    const applyFootHtml = (htmlVal, commit) => {
      cfg.html = htmlVal;
      delete cfg.text;
      if (htmlTa && htmlTa.value !== htmlVal) htmlTa.value = htmlVal;
      notifyCfg(commit, false);
    };
    parentEl.appendChild(
      buildRichTextField('Fußzeilen-Editor', kind, cfg, initialHtml, applyFootHtml, (richNode) => {
        richRef = richNode;
        const htmlDet = document.createElement('details');
        htmlDet.className = 'ed-details';
        const htmlSum = document.createElement('summary');
        htmlSum.textContent = 'HTML-Quelltext bearbeiten';
        htmlDet.appendChild(htmlSum);
        const taWrap = fieldTextarea('Fußzeilentext (HTML erlaubt)', initialHtml, 2, (v, commit) => {
          cfg.html = v;
          delete cfg.text;
          if (richNode.innerHTML !== v) richNode.innerHTML = v;
          notifyCfg(commit, false);
        });
        htmlTa = taWrap.querySelector('textarea');
        htmlDet.appendChild(taWrap);
        parentEl._pendingHtmlDetails = htmlDet;
      })
    );
    if (parentEl._pendingHtmlDetails) {
      parentEl.appendChild(parentEl._pendingHtmlDetails);
      delete parentEl._pendingHtmlDetails;
    }
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg, richRef ? {
      richEl: richRef,
      onApplyHtml: (htmlVal) => applyFootHtml(htmlVal, true)
    } : null);
    return;
  }

  if (kind === 'list') {
    if (!Array.isArray(cfg.items)) cfg.items = [];
    parentEl.appendChild(
      fieldCheckbox('Nummerierte Liste (<ol>)', !!cfg.ordered, (checked) => {
        cfg.ordered = checked;
        notifyCfg(true, false);
      })
    );

    const listWrap = mk('div', 'ed-rep-list');
    cfg.items.forEach((itemVal, idx) => {
      const row = mk('div', 'ed-rep-row');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-input';
      inp.value = typeof itemVal === 'string' ? itemVal : (itemVal?.text || '');
      inp.addEventListener('input', () => {
        cfg.items[idx] = inp.value;
        notifyCfg(false, false);
      });
      inp.addEventListener('change', () => {
        cfg.items[idx] = inp.value;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Punkt entfernen', () => {
        cfg.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(inp, del);
      listWrap.appendChild(row);
    });
    parentEl.appendChild(listWrap);

    const addBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Listenpunkt');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.items.push('Neuer Listenpunkt');
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg);
    return;
  }

  if (kind === 'kpiCards') {
    if (!Array.isArray(cfg.items)) cfg.items = [];
    const autoLayout = getKpiCardsLayout({ items: cfg.items });
    parentEl.appendChild(
      fieldSelect(
        'Spalten-Layout',
        cfg.columns != null ? String(cfg.columns) : '',
        [
          { value: '', label: `Dynamisch (${autoLayout.cols} bei ${Math.max(1, cfg.items.length)} KPIs)` },
          { value: '1', label: '1 Spalte' },
          { value: '2', label: '2 Spalten' },
          { value: '3', label: '3 Spalten' },
          { value: '4', label: '4 Spalten' },
          { value: '5', label: '5 Spalten' },
          { value: '6', label: '6 Spalten' }
        ],
        (v) => {
          if (v) cfg.columns = Number(v);
          else delete cfg.columns;
          notifyCfg(true, true);
        }
      )
    );
    cfg.items.forEach((item, idx) => {
      const card = mk('div', 'ed-subcard');
      const cardHead = mk('div', 'ed-subcard-head');
      cardHead.appendChild(mk('span', 'ed-subcard-title', `KPI #${idx + 1}`));
      const del = iconBtn('×', 'Karte löschen', () => {
        cfg.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      cardHead.appendChild(del);
      card.appendChild(cardHead);

      card.appendChild(
        fieldInput('Bezeichnung (label)', item.label ?? '', 'text', (v, c) => {
          item.label = v;
          notifyCfg(c, false);
        })
      );
      const row2 = mk('div', 'ed-two-col');
      row2.appendChild(
        fieldInput('Wert (value)', item.value ?? '', 'text', (v, c) => {
          const num = Number(v);
          item.value = v !== '' && Number.isFinite(num) ? num : v;
          notifyCfg(c, false);
        })
      );
      row2.appendChild(
        fieldInput('Einheit (unit)', item.unit ?? '', 'text', (v, c) => {
          item.unit = v;
          notifyCfg(c, false);
        })
      );
      card.appendChild(row2);

      const row3 = mk('div', 'ed-two-col');
      row3.appendChild(
        fieldInput('Dezimalstellen', item.dec ?? 0, 'number', (v, c) => {
          item.dec = Number(v) || 0;
          notifyCfg(c, false);
        })
      );
      row3.appendChild(
        fieldInput('Vergleich / Delta', item.delta ?? '', 'text', (v, c) => {
          if (v === '') delete item.delta;
          else {
            const num = Number(v);
            item.delta = Number.isFinite(num) ? num : v;
          }
          notifyCfg(c, false);
        })
      );
      card.appendChild(row3);

      card.appendChild(
        fieldInput('Untertitel / Zusatz (sub / extra)', item.sub ?? item.extra ?? '', 'text', (v, c) => {
          if (item.extra !== undefined && item.sub === undefined) {
            if (v) item.extra = v;
            else delete item.extra;
          } else {
            if (v) item.sub = v;
            else delete item.sub;
            delete item.extra;
          }
          notifyCfg(c, false);
        })
      );
      card.appendChild(
        fieldInput(
          'Trend / Sparkline (Komma-Werte)',
          Array.isArray(item.sparkline) ? item.sparkline.join(', ') : (item.sparkline ?? ''),
          'text',
          (v, c) => {
            const nums = String(v || '').split(/[,;\s]+/).map(Number).filter(Number.isFinite);
            if (nums.length >= 2) item.sparkline = nums;
            else delete item.sparkline;
            notifyCfg(c, false);
          }
        )
      );
      card.appendChild(
        fieldSelect(
          'Badge-Stil (tone)',
          item.tone || '',
          [
            { value: '', label: 'Auto (Standard)' },
            { value: 'none', label: 'Ohne (nur Text)' },
            { value: 'up', label: 'Positiv (up)' },
            { value: 'down', label: 'Negativ (down)' },
            { value: 'mut', label: 'Neutral (mut)' }
          ],
          (v) => {
            if (v) item.tone = v;
            else delete item.tone;
            notifyCfg(true, false);
          }
        )
      );
      parentEl.appendChild(card);
    });

    const addCard = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ KPI-Karte');
    addCard.type = 'button';
    addCard.addEventListener('click', () => {
      cfg.items.push({ label: 'Neue Kennzahl', value: 100, dec: 0, unit: '%', delta: 90 });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addCard);
    return;
  }

  if (kind === 'table') {
    buildVisualTableEditor(parentEl, cfg, notifyCfg);
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg);
    return;
  }

  if (kind === 'chart') {
    buildVisualChartEditor(parentEl, cfg, notifyCfg, chartCtx);
    return;
  }

  if (kind === 'panel') {
    parentEl.appendChild(
      fieldInput('Panel-Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    buildTextFormattingControls(parentEl, kind, cfg, notifyCfg);
    if (!Array.isArray(cfg.modules)) cfg.modules = [];
    parentEl.appendChild(mk('div', 'ed-subsection-title', `Verschachtelte Module (${cfg.modules.length})`));
    buildNestedModulesEditor(parentEl, cfg.modules, notifyCfg, chartCtx);
    return;
  }

  if (kind === 'grid2') {
    if (!Array.isArray(cfg.columns)) {
      cfg.columns = [
        { title: 'Linke Spalte', modules: [] },
        { title: 'Rechte Spalte', modules: [] }
      ];
    }
    while (cfg.columns.length < 2) {
      cfg.columns.push({ title: `Spalte ${cfg.columns.length + 1}`, modules: [] });
    }

    cfg.columns.slice(0, 2).forEach((col, colIdx) => {
      if (!Array.isArray(col.modules)) col.modules = [];
      const colBox = mk('div', 'ed-subcard');
      colBox.appendChild(
        mk('div', 'ed-subcard-head', colIdx === 0 ? 'Spalte 1 (Links)' : 'Spalte 2 (Rechts)')
      );
      colBox.appendChild(
        fieldInput('Spaltentitel', col.title ?? '', 'text', (v, c) => {
          col.title = v;
          notifyCfg(c, false);
        })
      );
      buildNestedModulesEditor(colBox, col.modules, notifyCfg, chartCtx);
      parentEl.appendChild(colBox);
    });
    return;
  }

  if (kind === 'stackRow') {
    const curName = cfg.name ?? cfg.label ?? '';
    const parts = Array.isArray(cfg.parts) ? cfg.parts : (Array.isArray(cfg.items) ? cfg.items.map((x) => ({
      nm: x.nm ?? x.title ?? x.label ?? '',
      v: Number(x.v ?? x.value ?? 0),
      color: x.color ?? x.c ?? '#38bdf8'
    })) : []);
    cfg.name = curName;
    cfg.parts = parts;
    delete cfg.label;
    delete cfg.items;

    parentEl.appendChild(
      fieldInput('Zeilenname (name)', cfg.name, 'text', (v, c) => {
        cfg.name = v;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Gesamtwert (total)', cfg.total ?? '', 'number', (v, c) => {
        if (v === '') delete cfg.total;
        else cfg.total = Number(v) || 0;
        notifyCfg(c, false);
      })
    );

    buildColorValueRows(parentEl, cfg.parts, {
      nameKey: 'nm',
      valKey: 'v',
      colorKey: 'color',
      addLabel: '+ Segment',
      defaultItem: () => ({ nm: 'Segment', v: 25, color: '#38bdf8' }),
      notifyCfg
    });
    return;
  }

  if (kind === 'staircase') {
    if (!Array.isArray(cfg.steps)) cfg.steps = [];
    cfg.steps = cfg.steps.map((st) =>
      Array.isArray(st) ? [st[0] ?? '', Number(st[1] ?? 0)] : [st?.label ?? st?.title ?? '', Number(st?.value ?? st?.v ?? 0)]
    );
    parentEl.appendChild(
      fieldInput('Titel (title)', cfg.title ?? '', 'text', (v, c) => {
        cfg.title = v;
        notifyCfg(c, false);
      })
    );
    const row2 = mk('div', 'ed-two-col');
    row2.appendChild(
      fieldInput('Gesamtwert (total)', cfg.total ?? '', 'number', (v, c) => {
        if (v === '') delete cfg.total;
        else cfg.total = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    row2.appendChild(
      fieldColor('Balkenfarbe', cfg.color || '#38bdf8', (v, c) => {
        cfg.color = v;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(row2);

    const listWrap = mk('div', 'ed-rep-list');
    cfg.steps.forEach((step, idx) => {
      const row = mk('div', 'ed-rep-row');
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.placeholder = 'Stufe';
      lInp.value = String(step[0] ?? '');
      lInp.addEventListener('input', () => {
        step[0] = lInp.value;
        notifyCfg(false, false);
      });
      lInp.addEventListener('change', () => {
        step[0] = lInp.value;
        notifyCfg(true, false);
      });

      const vInp = document.createElement('input');
      vInp.type = 'number';
      vInp.className = 'ed-input ed-num-sm';
      vInp.value = String(step[1] ?? 0);
      vInp.addEventListener('input', () => {
        step[1] = Number(vInp.value) || 0;
        notifyCfg(false, false);
      });
      vInp.addEventListener('change', () => {
        step[1] = Number(vInp.value) || 0;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Stufe entfernen', () => {
        cfg.steps.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(lInp, vInp, del);
      listWrap.appendChild(row);
    });
    parentEl.appendChild(listWrap);

    const addBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Stufe');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.steps.push([`Stufe ${cfg.steps.length + 1}`, 50]);
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);
    return;
  }

  if (kind === 'stackCol') {
    const segs = Array.isArray(cfg.segs) ? cfg.segs : (Array.isArray(cfg.items) ? cfg.items.map((x) => ({
      n: x.n ?? x.title ?? x.label ?? '',
      v: Number(x.v ?? x.value ?? 0),
      c: x.c ?? x.color ?? '#38bdf8'
    })) : []);
    cfg.segs = segs;
    delete cfg.items;

    const row2 = mk('div', 'ed-two-col');
    row2.appendChild(
      fieldInput('Gesamtwert (total)', cfg.total ?? '', 'number', (v, c) => {
        if (v === '') delete cfg.total;
        else cfg.total = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    row2.appendChild(
      fieldInput('Höhe px (height)', cfg.height ?? 240, 'number', (v, c) => {
        cfg.height = Number(v) || 240;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(row2);

    buildColorValueRows(parentEl, cfg.segs, {
      nameKey: 'n',
      valKey: 'v',
      colorKey: 'c',
      addLabel: '+ Säulensegment',
      defaultItem: () => ({ n: 'Segment', v: 20, c: '#38bdf8' }),
      notifyCfg
    });
    return;
  }

  if (kind === 'stackLegend') {
    parentEl.appendChild(
      fieldSelect(
        'Ausrichtung',
        cfg.layout || 'horizontal',
        [
          { value: 'horizontal', label: 'Horizontal (Zeile)' },
          { value: 'vertical', label: 'Vertikal (Liste)' }
        ],
        (v) => {
          if (v === 'vertical') cfg.layout = 'vertical';
          else delete cfg.layout;
          notifyCfg(true, false);
        }
      )
    );

    if (cfg.chartRefId) {
      const linkBox = mk('div', 'ed-field');
      const linkInfo = mk('div', 'ed-insp-hint', `Live verknüpft mit Diagramm (${cfg.chartRefId}) - Farben & Serien bleiben synchron.`);
      linkInfo.style.marginBottom = '6px';
      const unlinkBtn = mk('button', 'ed-btn ed-btn-sm', 'Entkoppeln (statisch bearbeiten)');
      unlinkBtn.type = 'button';
      unlinkBtn.id = 'btn-unlink-chart-legend';
      unlinkBtn.addEventListener('click', () => {
        delete cfg.chartRefId;
        notifyCfg(true, true);
      });
      linkBox.append(linkInfo, unlinkBtn);
      parentEl.appendChild(linkBox);
      return;
    }

    const segs = Array.isArray(cfg.segs) ? cfg.segs : (Array.isArray(cfg.items) ? cfg.items.map((x) => ({
      n: x.n ?? x.label ?? '',
      v: x.v ?? x.value ?? '',
      c: x.c ?? x.color ?? '#38bdf8'
    })) : []);
    cfg.segs = segs;
    delete cfg.items;

    buildColorValueRows(parentEl, cfg.segs, {
      nameKey: 'n',
      valKey: 'v',
      colorKey: 'c',
      optionalVal: true,
      addLabel: '+ Legendeneintrag',
      defaultItem: () => ({ n: 'Eintrag', v: 20, c: '#38bdf8' }),
      notifyCfg
    });
    return;
  }

  if (kind === 'image') {
    parentEl.appendChild(
      fieldInput('Bild-URL oder Data-URI (src)', cfg.src ?? '', 'text', (v, commit) => {
        cfg.src = v;
        notifyCfg(commit, false);
      })
    );

    const upWrap = mk('div', 'ed-field');
    const upLbl = mk('label', 'ed-field-label', 'Lokale Bilddatei hochladen (PNG / SVG / JPG)');
    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = 'image/*';
    fileInp.className = 'ed-input ed-image-upload';
    fileInp.addEventListener('change', async () => {
      const file = fileInp.files?.[0];
      if (!file) return;
      const src = await uploadOrReadAssetFile(file);
      if (src) {
        cfg.src = src;
        if (!cfg.alt) cfg.alt = file.name.replace(/\.[^.]+$/, '');
        notifyCfg(true, true);
      }
    });
    upWrap.append(upLbl, fileInp);
    if (typeof chartCtx?.callbacks?.onOpenMediaPicker === 'function') {
      const pickBtn = mk('button', 'ed-btn ed-btn-sm', '🖼 Aus Medien-Galerie wählen');
      pickBtn.type = 'button';
      pickBtn.id = 'btn-image-pick-gallery';
      pickBtn.style.marginTop = '4px';
      pickBtn.addEventListener('click', () => {
        chartCtx.callbacks.onOpenMediaPicker({
          filterKind: 'image',
          title: 'Bild aus Medien-Galerie wählen',
          onPick: (item) => {
            if (!item?.src) return;
            cfg.src = item.src;
            if (!cfg.alt && item.name) cfg.alt = item.name.replace(/\.[^.]+$/, '');
            notifyCfg(true, true);
          }
        });
      });
      upWrap.appendChild(pickBtn);
    }
    parentEl.appendChild(upWrap);

    parentEl.appendChild(
      fieldInput('Platzhalter / Alt-Text (alt)', cfg.alt ?? '', 'text', (v, commit) => {
        cfg.alt = v;
        notifyCfg(commit, false);
      })
    );

    parentEl.appendChild(
      fieldInput('Bildunterschrift (caption)', cfg.caption ?? '', 'text', (v, commit) => {
        cfg.caption = v;
        notifyCfg(commit, false);
      })
    );

    const badgeRow = mk('div', 'ed-two-col');
    badgeRow.appendChild(
      fieldInput('Callout-Badge (badge)', cfg.badge ?? '', 'text', (v, commit) => {
        cfg.badge = v;
        notifyCfg(commit, false);
      })
    );
    badgeRow.appendChild(
      fieldInput('Badge-Farbe (badgeColor)', cfg.badgeColor ?? '', 'text', (v, commit) => {
        cfg.badgeColor = v || undefined;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(badgeRow);
    parentEl.appendChild(
      fieldSelect(
        'Einpassung (fit)',
        cfg.fit || 'contain',
        [
          { value: 'contain', label: 'Einpassen (contain)' },
          { value: 'cover', label: 'Füllen (cover)' }
        ],
        (v) => {
          cfg.fit = v;
          notifyCfg(true, false);
        }
      )
    );

    parentEl.appendChild(
      fieldCheckbox('Abgerundete Ecken (rounded)', cfg.rounded !== false, (checked) => {
        cfg.rounded = checked;
        notifyCfg(true, false);
      })
    );

    // Frame / Mockup selector
    parentEl.appendChild(
      fieldSelect('Rahmen / Mockup (frame)', cfg.frame || 'none', [
        ['none', 'Keiner'],
        ['circle', 'Kreis'],
        ['rounded-xl', 'Stark abgerundet'],
        ['browser', 'Browser-Fenster'],
        ['phone', 'Smartphone'],
        ['laptop', 'Laptop'],
        ['polaroid', 'Polaroid']
      ], (v) => {
        cfg.frame = v === 'none' ? undefined : v;
        notifyCfg(true, false);
      })
    );

    // 3x3 Fokus-Raster + Zoom
    const focusZoomRow = mk('div', 'ed-row-2');
    const focusField = mk('div', 'ed-field');
    focusField.appendChild(mk('label', 'ed-field-label', 'Bild-Fokus (3x3)'));
    const focusGrid = mk('div', 'ed-focus-grid-3x3');
    const curFx = cfg.focusX ?? 50;
    const curFy = cfg.focusY ?? 50;
    [0, 50, 100].forEach((fy) => {
      [0, 50, 100].forEach((fx) => {
        const cell = mk('button', 'ed-focus-cell' + (curFx === fx && curFy === fy ? ' active' : ''));
        cell.type = 'button';
        cell.title = `Fokus ${fx}% / ${fy}%`;
        cell.addEventListener('click', () => {
          cfg.focusX = fx;
          cfg.focusY = fy;
          focusGrid.querySelectorAll('.ed-focus-cell').forEach((c) => c.classList.remove('active'));
          cell.classList.add('active');
          notifyCfg(true, false);
        });
        focusGrid.appendChild(cell);
      });
    });
    focusField.appendChild(focusGrid);

    const zoomField = mk('div', 'ed-field');
    const curZoom = Number(cfg.zoom ?? 1);
    const zoomLbl = mk('label', 'ed-field-label', `Zoom (${curZoom.toFixed(2)}x)`);
    const zoomRange = document.createElement('input');
    zoomRange.type = 'range';
    zoomRange.min = '1';
    zoomRange.max = '2.5';
    zoomRange.step = '0.05';
    zoomRange.value = String(curZoom);
    zoomRange.addEventListener('input', () => {
      const v = Number(zoomRange.value);
      zoomLbl.textContent = `Zoom (${v.toFixed(2)}x)`;
      cfg.zoom = v === 1 ? undefined : v;
      notifyCfg(false, false);
    });
    zoomRange.addEventListener('change', () => {
      const v = Number(zoomRange.value);
      cfg.zoom = v === 1 ? undefined : v;
      notifyCfg(true, false);
    });
    zoomField.append(zoomLbl, zoomRange);
    focusZoomRow.append(focusField, zoomField);
    parentEl.appendChild(focusZoomRow);

    // Filter-Slider
    const filtersWrap = mk('div', 'ed-field');
    filtersWrap.appendChild(mk('label', 'ed-field-label', 'Bild-Filter'));
    const curF = cfg.filters || {};
    [
      ['brightness', 'Helligkeit', 50, 150, 5, 100, '%'],
      ['contrast', 'Kontrast', 50, 150, 5, 100, '%'],
      ['saturate', 'Sättigung', 0, 200, 5, 100, '%'],
      ['grayscale', 'Graustufen', 0, 100, 5, 0, '%'],
      ['blur', 'Weichzeichner', 0, 12, 1, 0, 'px']
    ].forEach(([key, label, min, max, step, defVal, unit]) => {
      const val = Number(curF[key] ?? defVal);
      const row = mk('div', 'ed-field');
      const lbl = mk('label', 'ed-field-label', `${label}: ${val}${unit}`);
      const rng = document.createElement('input');
      rng.type = 'range';
      rng.min = String(min);
      rng.max = String(max);
      rng.step = String(step);
      rng.value = String(val);
      const applyFilter = (commit) => {
        const v = Number(rng.value);
        lbl.textContent = `${label}: ${v}${unit}`;
        cfg.filters = { ...(cfg.filters || {}), [key]: v };
        if (v === defVal) delete cfg.filters[key];
        if (Object.keys(cfg.filters).length === 0) delete cfg.filters;
        notifyCfg(commit, false);
      };
      rng.addEventListener('input', () => applyFilter(false));
      rng.addEventListener('change', () => applyFilter(true));
      row.append(lbl, rng);
      filtersWrap.appendChild(row);
    });
    parentEl.appendChild(filtersWrap);
    return;
  }

  if (kind === 'icon') {
    const searchField = mk('div', 'ed-field');
    searchField.appendChild(mk('label', 'ed-field-label', 'Icon suchen & wählen'));
    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.className = 'ed-input';
    searchInp.placeholder = 'Icon-Name filtern (z.B. rocket, chart, shield)...';
    searchField.appendChild(searchInp);

    const grid = mk('div', 'ed-icon-picker-grid');
    const renderGrid = (q = '') => {
      grid.innerHTML = '';
      const needle = q.trim().toLowerCase();
      const list = needle ? ICON_NAMES.filter((n) => n.toLowerCase().includes(needle)) : ICON_NAMES;
      list.forEach((name) => {
        const btn = mk('button', 'ed-icon-picker-btn' + (cfg.name === name ? ' active' : ''));
        btn.type = 'button';
        btn.title = name;
        btn.innerHTML = renderIconSvg(name, { size: 18, color: 'currentColor' });
        btn.addEventListener('click', () => {
          cfg.name = name;
          grid.querySelectorAll('.ed-icon-picker-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          notifyCfg(true, false);
        });
        grid.appendChild(btn);
      });
    };
    renderGrid('');
    searchInp.addEventListener('input', () => renderGrid(searchInp.value));
    searchField.appendChild(grid);
    parentEl.appendChild(searchField);

    parentEl.appendChild(
      fieldSelect('Form (shape)', cfg.shape || 'none', [
        ['none', 'Ohne Rahmen'],
        ['circle', 'Kreis'],
        ['rounded', 'Abgerundet'],
        ['square', 'Quadrat']
      ], (v) => {
        cfg.shape = v;
        notifyCfg(true, false);
      })
    );

    const sizeRow = mk('div', 'ed-two-col');
    sizeRow.appendChild(
      fieldInput('Größe (px)', cfg.size ?? 48, 'number', (v, commit) => {
        cfg.size = Math.max(12, Math.min(240, Number(v) || 48));
        notifyCfg(commit, false);
      })
    );
    sizeRow.appendChild(
      fieldInput('Strichstärke', cfg.strokeWidth ?? 2, 'number', (v, commit) => {
        cfg.strokeWidth = Math.max(1, Math.min(6, Number(v) || 2));
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(sizeRow);

    const colorRow = mk('div', 'ed-two-col');
    colorRow.appendChild(
      fieldInput('Icon-Farbe', cfg.color ?? '', 'text', (v, commit) => {
        cfg.color = v || undefined;
        notifyCfg(commit, false);
      })
    );
    colorRow.appendChild(
      fieldInput('Hintergrund', cfg.bg ?? '', 'text', (v, commit) => {
        cfg.bg = v || undefined;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(colorRow);

    parentEl.appendChild(
      fieldInput('Label', cfg.label ?? '', 'text', (v, commit) => {
        cfg.label = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Untertitel (sub)', cfg.sub ?? '', 'text', (v, commit) => {
        cfg.sub = v;
        notifyCfg(commit, false);
      })
    );
    return;
  }

  if (kind === 'shape') {
    parentEl.appendChild(
      fieldSelect('Form-Typ (kind)', cfg.kind || 'arrow', [
        ['rect', 'Rechteck'],
        ['circle', 'Kreis / Ellipse'],
        ['pill', 'Pille'],
        ['diamond', 'Raute'],
        ['line', 'Linie'],
        ['arrow', 'Pfeil'],
        ['arrow-curved', 'Gebogener Pfeil'],
        ['bracket', 'Klammer'],
        ['callout-bubble', 'Sprechblase']
      ], (v) => {
        cfg.kind = v;
        notifyCfg(true, false);
      })
    );

    const styleRow = mk('div', 'ed-two-col');
    styleRow.appendChild(
      fieldInput('Füllung (fill)', cfg.fill ?? '', 'text', (v, commit) => {
        cfg.fill = v || undefined;
        notifyCfg(commit, false);
      })
    );
    styleRow.appendChild(
      fieldInput('Kontur (stroke)', cfg.stroke ?? '#38bdf8', 'text', (v, commit) => {
        cfg.stroke = v || '#38bdf8';
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(styleRow);
    parentEl.appendChild(
      fieldInput('Label-Farbe (labelColor)', cfg.labelColor ?? '', 'text', (v, commit) => {
        cfg.labelColor = v || undefined;
        notifyCfg(commit, false);
      })
    );

    const strokeRow = mk('div', 'ed-two-col');
    strokeRow.appendChild(
      fieldInput('Strichstärke', cfg.strokeWidth ?? 3, 'number', (v, commit) => {
        cfg.strokeWidth = Math.max(1, Math.min(20, Number(v) || 3));
        notifyCfg(commit, false);
      })
    );
    strokeRow.appendChild(
      fieldSelect('Linienstil', cfg.strokeStyle || 'solid', [
        ['solid', 'Durchgezogen'],
        ['dashed', 'Gestrichelt'],
        ['dotted', 'Gepunktet']
      ], (v) => {
        cfg.strokeStyle = v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(strokeRow);

    const arrowRow = mk('div', 'ed-two-col');
    arrowRow.appendChild(
      fieldSelect('Pfeilspitzen', cfg.arrowHead || 'end', [
        ['none', 'Keine'],
        ['end', 'Ende'],
        ['start', 'Anfang'],
        ['both', 'Beide']
      ], (v) => {
        cfg.arrowHead = v;
        notifyCfg(true, false);
      })
    );
    arrowRow.appendChild(
      fieldInput('Winkel (deg)', cfg.angle ?? 0, 'number', (v, commit) => {
        cfg.angle = Number(v) || 0;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(arrowRow);

    parentEl.appendChild(
      fieldInput('Beschriftung (label)', cfg.label ?? '', 'text', (v, commit) => {
        cfg.label = v;
        notifyCfg(commit, false);
      })
    );
    return;
  }

  if (kind === 'tabs') {
    if (!Array.isArray(cfg.tabs)) cfg.tabs = [];
    parentEl.appendChild(
      fieldSelect('Stil (style)', cfg.style || 'pills', [
        ['pills', 'Pills'],
        ['underline', 'Unterstrichen'],
        ['segmented', 'Segmentiert']
      ], (v) => {
        cfg.style = v;
        notifyCfg(true, false);
      })
    );

    const optRow = mk('div', 'ed-two-col');
    optRow.appendChild(
      fieldInput('Standard-Tab (Index)', cfg.defaultTab ?? 0, 'number', (v, commit) => {
        cfg.defaultTab = Math.max(0, Math.min(Math.max(0, cfg.tabs.length - 1), parseInt(v, 10) || 0));
        notifyCfg(commit, false);
      })
    );
    optRow.appendChild(
      fieldCheckbox('Alle Tabs drucken (printAll)', !!cfg.printAll, (v) => {
        cfg.printAll = !!v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(optRow);

    const listTitle = mk('div', 'ed-sec-label', 'Tabs (' + cfg.tabs.length + ')');
    parentEl.appendChild(listTitle);

    cfg.tabs.forEach((tab, idx) => {
      const row = mk('div', 'ed-list-row');
      row.appendChild(
        fieldInput('Tab ' + (idx + 1) + ' Titel', tab && tab.label ? tab.label : '', 'text', (v, commit) => {
          if (!cfg.tabs[idx]) cfg.tabs[idx] = { label: '', modules: [] };
          cfg.tabs[idx].label = v;
          notifyCfg(commit, false);
        })
      );
      const rmBtn = mk('button', 'ed-btn ed-btn-danger', '✕');
      rmBtn.type = 'button';
      rmBtn.title = 'Tab entfernen';
      rmBtn.disabled = cfg.tabs.length <= 1;
      rmBtn.addEventListener('click', () => {
        cfg.tabs.splice(idx, 1);
        if ((cfg.defaultTab || 0) >= cfg.tabs.length) {
          cfg.defaultTab = Math.max(0, cfg.tabs.length - 1);
        }
        notifyCfg(true, true);
      });
      row.appendChild(rmBtn);
      parentEl.appendChild(row);
      if (tab && typeof tab === 'object') {
        if (!Array.isArray(tab.modules)) tab.modules = [];
        buildNestedModulesEditor(parentEl, tab.modules, () => notifyCfg(true, true), chartCtx);
      }
    });

    const addBtn = mk('button', 'ed-btn ed-btn-add', '+ Tab hinzufügen');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.tabs.push({
        label: 'Tab ' + (cfg.tabs.length + 1),
        modules: [{ type: 'paragraph', html: 'Inhalt für Tab ' + (cfg.tabs.length + 1) + '.' }]
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);
    return;
  }

  if (kind === 'poll') {
    if (!Array.isArray(cfg.options)) cfg.options = ['Option A', 'Option B'];
    parentEl.appendChild(
      fieldInput('Poll-ID (pollId)', cfg.pollId || 'poll-1', 'text', (v, commit) => {
        cfg.pollId = v || 'poll-1';
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Frage (question)', cfg.question || '', 'text', (v, commit) => {
        cfg.question = v;
        notifyCfg(commit, false);
      })
    );

    const optRow = mk('div', 'ed-two-col');
    optRow.appendChild(
      fieldCheckbox('QR-Code anzeigen (showQr)', cfg.showQr !== false, (v) => {
        cfg.showQr = !!v;
        notifyCfg(true, false);
      })
    );
    optRow.appendChild(
      fieldCheckbox('Mehrfachauswahl (multi)', !!cfg.multi, (v) => {
        cfg.multi = !!v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(optRow);

    const optTitle = mk('div', 'ed-sec-label', 'Antwortoptionen (' + cfg.options.length + ')');
    parentEl.appendChild(optTitle);

    cfg.options.forEach((opt, idx) => {
      const row = mk('div', 'ed-list-row');
      row.appendChild(
        fieldInput('Option ' + (idx + 1), typeof opt === 'string' ? opt : '', 'text', (v, commit) => {
          cfg.options[idx] = v;
          notifyCfg(commit, false);
        })
      );
      const rmBtn = mk('button', 'ed-btn ed-btn-danger', '✕');
      rmBtn.type = 'button';
      rmBtn.title = 'Option entfernen';
      rmBtn.disabled = cfg.options.length <= 2;
      rmBtn.addEventListener('click', () => {
        cfg.options.splice(idx, 1);
        if (Array.isArray(cfg.results)) cfg.results.splice(idx, 1);
        notifyCfg(true, true);
      });
      row.appendChild(rmBtn);
      parentEl.appendChild(row);
    });

    const addBtn = mk('button', 'ed-btn ed-btn-add', '+ Option hinzufügen');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.options.push('Option ' + (cfg.options.length + 1));
      if (Array.isArray(cfg.results)) cfg.results.push(0);
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);

    parentEl.appendChild(
      fieldInput(
        'Demo-Ergebnisse (Komma-getrennt, optional)',
        Array.isArray(cfg.results) ? cfg.results.join(', ') : '',
        'text',
        (v, commit) => {
          const trimmed = String(v || '').trim();
          if (!trimmed) {
            delete cfg.results;
          } else {
            cfg.results = trimmed.split(',').map((s) => Math.max(0, parseInt(s.trim(), 10) || 0));
          }
          notifyCfg(commit, false);
        }
      )
    );
    return;
  }

  if (kind === 'video') {
    parentEl.appendChild(
      fieldInput('Video-Quelle (MP4 / WebM / YouTube / Vimeo / Loom)', cfg.src ?? '', 'text', (v, commit) => {
        cfg.src = v;
        notifyCfg(commit, false);
      })
    );

    const upWrap = mk('div', 'ed-field');
    const upLbl = mk('label', 'ed-field-label', 'Lokale Videodatei hochladen (MP4 / WebM / MOV)');
    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = 'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v';
    fileInp.className = 'ed-input ed-video-upload';
    fileInp.addEventListener('change', async () => {
      const file = fileInp.files?.[0];
      if (!file) return;
      const src = await uploadRawMediaFile(file, 'deck');
      if (src) {
        cfg.src = src;
        if (!cfg.caption) cfg.caption = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        // Versucht direkt ein Vorschaubild fuer PDF/PPTX aus dem ersten Frame zu speichern
        const posterData = await captureVideoPosterDataUrl(src, cfg.startTime || 0.5);
        if (posterData && typeof fetch === 'function') {
          try {
            const pRes = await fetch('/__assets/upload', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ filename: file.name.replace(/\.[^.]+$/, '') + '-poster.jpg', dataUrl: posterData })
            });
            const pJson = await pRes.json().catch(() => ({}));
            if (pRes.ok && pJson?.ok && pJson.src) cfg.poster = pJson.src;
          } catch (_) {}
        }
        notifyCfg(true, true);
        chartCtx?.callbacks?.onRefreshMediaLibrary?.();
      }
    });
    upWrap.append(upLbl, fileInp);
    if (typeof chartCtx?.callbacks?.onOpenMediaPicker === 'function') {
      const pickVidBtn = mk('button', 'ed-btn ed-btn-sm', '🎬 Video aus Medien-Galerie wählen');
      pickVidBtn.type = 'button';
      pickVidBtn.id = 'btn-video-pick-gallery';
      pickVidBtn.style.marginTop = '4px';
      pickVidBtn.addEventListener('click', () => {
        chartCtx.callbacks.onOpenMediaPicker({
          filterKind: 'video',
          title: 'Video aus Medien-Galerie wählen',
          onPick: (item) => {
            if (!item?.src) return;
            cfg.src = item.src;
            if (!cfg.caption && item.name) cfg.caption = item.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
            notifyCfg(true, true);
          }
        });
      });
      upWrap.appendChild(pickVidBtn);
    }
    parentEl.appendChild(upWrap);

    parentEl.appendChild(
      fieldInput('Poster / Vorschaubild (fuer PDF & Print)', cfg.poster ?? '', 'text', (v, commit) => {
        cfg.poster = v;
        notifyCfg(commit, false);
      })
    );

    const posterActRow = mk('div', 'ed-two-col');
    const capBtn = mk('button', 'ed-btn ed-btn-sm', '📸 Frame als Poster');
    capBtn.type = 'button';
    capBtn.id = 'btn-video-capture-poster';
    capBtn.title = 'Extrahiert das aktuelle Video-Vorschaubild als JPG in assets/';
    capBtn.addEventListener('click', async () => {
      if (!cfg.src) return;
      capBtn.disabled = true;
      const posterData = await captureVideoPosterDataUrl(cfg.src, cfg.startTime || 0.5);
      capBtn.disabled = false;
      if (!posterData) return;
      let savedPoster = posterData;
      if (window.location?.protocol !== 'file:' && typeof fetch === 'function') {
        try {
          const pRes = await fetch('/__assets/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: 'video-poster.jpg', dataUrl: posterData })
          });
          const pJson = await pRes.json().catch(() => ({}));
          if (pRes.ok && pJson?.ok && pJson.src) savedPoster = pJson.src;
        } catch (_) {}
      }
      cfg.poster = savedPoster;
      notifyCfg(true, true);
      chartCtx?.callbacks?.onRefreshMediaLibrary?.();
    });
    posterActRow.appendChild(capBtn);

    if (typeof chartCtx?.callbacks?.onOpenMediaPicker === 'function') {
      const pickPosterBtn = mk('button', 'ed-btn ed-btn-sm', '🖼 Poster aus Galerie');
      pickPosterBtn.type = 'button';
      pickPosterBtn.id = 'btn-video-pick-poster';
      pickPosterBtn.addEventListener('click', () => {
        chartCtx.callbacks.onOpenMediaPicker({
          filterKind: 'image',
          title: 'Poster-Bild aus Medien-Galerie wählen',
          onPick: (item) => {
            if (!item?.src) return;
            cfg.poster = item.src;
            notifyCfg(true, true);
          }
        });
      });
      posterActRow.appendChild(pickPosterBtn);
    }
    parentEl.appendChild(posterActRow);

    parentEl.appendChild(
      fieldInput('Bildunterschrift / Titel (caption)', cfg.caption ?? '', 'text', (v, commit) => {
        cfg.caption = v;
        notifyCfg(commit, false);
      })
    );

    const timeRow = mk('div', 'ed-two-col');
    timeRow.appendChild(
      fieldInput('Startzeit (Sek.)', cfg.startTime ?? 0, 'number', (v, commit) => {
        cfg.startTime = Math.max(0, Number(v) || 0);
        notifyCfg(commit, false);
      })
    );
    timeRow.appendChild(
      fieldInput('Endzeit (Sek., 0 = Ende)', cfg.endTime ?? 0, 'number', (v, commit) => {
        cfg.endTime = Math.max(0, Number(v) || 0);
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(timeRow);

    parentEl.appendChild(
      fieldSelect(
        'Einpassung (fit)',
        cfg.fit || 'contain',
        [
          { value: 'contain', label: 'Einpassen (contain)' },
          { value: 'cover', label: 'Füllen (cover)' }
        ],
        (v) => {
          cfg.fit = v;
          notifyCfg(true, false);
        }
      )
    );

    parentEl.appendChild(
      fieldCheckbox('Autoplay bei Folienwechsel', Boolean(cfg.autoplay), (checked) => {
        cfg.autoplay = checked;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Endlosschleife (Loop)', Boolean(cfg.loop), (checked) => {
        cfg.loop = checked;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Stumm starten (Muted)', Boolean(cfg.muted), (checked) => {
        cfg.muted = checked;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Steuerung anzeigen (Controls)', cfg.controls !== false, (checked) => {
        cfg.controls = checked;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Abgerundete Ecken (rounded)', cfg.rounded !== false, (checked) => {
        cfg.rounded = checked;
        notifyCfg(true, false);
      })
    );

    // Frame / Mockup selector
    parentEl.appendChild(
      fieldSelect('Rahmen / Mockup (frame)', cfg.frame || 'none', [
        ['none', 'Keiner'],
        ['circle', 'Kreis'],
        ['rounded-xl', 'Stark abgerundet'],
        ['browser', 'Browser-Fenster'],
        ['phone', 'Smartphone'],
        ['laptop', 'Laptop'],
        ['polaroid', 'Polaroid']
      ], (v) => {
        cfg.frame = v === 'none' ? undefined : v;
        notifyCfg(true, false);
      })
    );

    // 3x3 Fokus-Raster + Zoom
    const focusZoomRow = mk('div', 'ed-row-2');
    const focusField = mk('div', 'ed-field');
    focusField.appendChild(mk('label', 'ed-field-label', 'Bild-Fokus (3x3)'));
    const focusGrid = mk('div', 'ed-focus-grid-3x3');
    const curFx = cfg.focusX ?? 50;
    const curFy = cfg.focusY ?? 50;
    [0, 50, 100].forEach((fy) => {
      [0, 50, 100].forEach((fx) => {
        const cell = mk('button', 'ed-focus-cell' + (curFx === fx && curFy === fy ? ' active' : ''));
        cell.type = 'button';
        cell.title = `Fokus ${fx}% / ${fy}%`;
        cell.addEventListener('click', () => {
          cfg.focusX = fx;
          cfg.focusY = fy;
          focusGrid.querySelectorAll('.ed-focus-cell').forEach((c) => c.classList.remove('active'));
          cell.classList.add('active');
          notifyCfg(true, false);
        });
        focusGrid.appendChild(cell);
      });
    });
    focusField.appendChild(focusGrid);

    const zoomField = mk('div', 'ed-field');
    const curZoom = Number(cfg.zoom ?? 1);
    const zoomLbl = mk('label', 'ed-field-label', `Zoom (${curZoom.toFixed(2)}x)`);
    const zoomRange = document.createElement('input');
    zoomRange.type = 'range';
    zoomRange.min = '1';
    zoomRange.max = '2.5';
    zoomRange.step = '0.05';
    zoomRange.value = String(curZoom);
    zoomRange.addEventListener('input', () => {
      const v = Number(zoomRange.value);
      zoomLbl.textContent = `Zoom (${v.toFixed(2)}x)`;
      cfg.zoom = v === 1 ? undefined : v;
      notifyCfg(false, false);
    });
    zoomRange.addEventListener('change', () => {
      const v = Number(zoomRange.value);
      cfg.zoom = v === 1 ? undefined : v;
      notifyCfg(true, false);
    });
    zoomField.append(zoomLbl, zoomRange);
    focusZoomRow.append(focusField, zoomField);
    parentEl.appendChild(focusZoomRow);

    // Filter-Slider
    const filtersWrap = mk('div', 'ed-field');
    filtersWrap.appendChild(mk('label', 'ed-field-label', 'Bild-Filter'));
    const curF = cfg.filters || {};
    [
      ['brightness', 'Helligkeit', 50, 150, 5, 100, '%'],
      ['contrast', 'Kontrast', 50, 150, 5, 100, '%'],
      ['saturate', 'Sättigung', 0, 200, 5, 100, '%'],
      ['grayscale', 'Graustufen', 0, 100, 5, 0, '%'],
      ['blur', 'Weichzeichner', 0, 12, 1, 0, 'px']
    ].forEach(([key, label, min, max, step, defVal, unit]) => {
      const val = Number(curF[key] ?? defVal);
      const row = mk('div', 'ed-field');
      const lbl = mk('label', 'ed-field-label', `${label}: ${val}${unit}`);
      const rng = document.createElement('input');
      rng.type = 'range';
      rng.min = String(min);
      rng.max = String(max);
      rng.step = String(step);
      rng.value = String(val);
      const applyFilter = (commit) => {
        const v = Number(rng.value);
        lbl.textContent = `${label}: ${v}${unit}`;
        cfg.filters = { ...(cfg.filters || {}), [key]: v };
        if (v === defVal) delete cfg.filters[key];
        if (Object.keys(cfg.filters).length === 0) delete cfg.filters;
        notifyCfg(commit, false);
      };
      rng.addEventListener('input', () => applyFilter(false));
      rng.addEventListener('change', () => applyFilter(true));
      row.append(lbl, rng);
      filtersWrap.appendChild(row);
    });
    parentEl.appendChild(filtersWrap);
    return;
  }


  if (kind === 'shape') {
    parentEl.appendChild(
      fieldSelect('Form-Typ (kind)', cfg.kind || 'arrow', [
        ['rect', 'Rechteck'],
        ['circle', 'Kreis / Ellipse'],
        ['pill', 'Pille'],
        ['diamond', 'Raute'],
        ['line', 'Linie'],
        ['arrow', 'Pfeil'],
        ['arrow-curved', 'Gebogener Pfeil'],
        ['bracket', 'Klammer'],
        ['callout-bubble', 'Sprechblase']
      ], (v) => {
        cfg.kind = v;
        notifyCfg(true, false);
      })
    );

    const styleRow = mk('div', 'ed-two-col');
    styleRow.appendChild(
      fieldInput('Füllung (fill)', cfg.fill ?? '', 'text', (v, commit) => {
        cfg.fill = v || undefined;
        notifyCfg(commit, false);
      })
    );
    styleRow.appendChild(
      fieldInput('Kontur (stroke)', cfg.stroke ?? '#38bdf8', 'text', (v, commit) => {
        cfg.stroke = v || '#38bdf8';
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(styleRow);
    parentEl.appendChild(
      fieldInput('Label-Farbe (labelColor)', cfg.labelColor ?? '', 'text', (v, commit) => {
        cfg.labelColor = v || undefined;
        notifyCfg(commit, false);
      })
    );

    const strokeRow = mk('div', 'ed-two-col');
    strokeRow.appendChild(
      fieldInput('Strichstärke', cfg.strokeWidth ?? 3, 'number', (v, commit) => {
        cfg.strokeWidth = Math.max(1, Math.min(20, Number(v) || 3));
        notifyCfg(commit, false);
      })
    );
    strokeRow.appendChild(
      fieldSelect('Linienstil', cfg.strokeStyle || 'solid', [
        ['solid', 'Durchgezogen'],
        ['dashed', 'Gestrichelt'],
        ['dotted', 'Gepunktet']
      ], (v) => {
        cfg.strokeStyle = v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(strokeRow);

    const arrowRow = mk('div', 'ed-two-col');
    arrowRow.appendChild(
      fieldSelect('Pfeilspitzen', cfg.arrowHead || 'end', [
        ['none', 'Keine'],
        ['end', 'Ende'],
        ['start', 'Anfang'],
        ['both', 'Beide']
      ], (v) => {
        cfg.arrowHead = v;
        notifyCfg(true, false);
      })
    );
    arrowRow.appendChild(
      fieldInput('Winkel (deg)', cfg.angle ?? 0, 'number', (v, commit) => {
        cfg.angle = Number(v) || 0;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(arrowRow);

    parentEl.appendChild(
      fieldInput('Beschriftung (label)', cfg.label ?? '', 'text', (v, commit) => {
        cfg.label = v;
        notifyCfg(commit, false);
      })
    );
    return;
  }

  if (kind === 'tabs') {
    if (!Array.isArray(cfg.tabs)) cfg.tabs = [];
    parentEl.appendChild(
      fieldSelect('Stil (style)', cfg.style || 'pills', [
        ['pills', 'Pills'],
        ['underline', 'Unterstrichen'],
        ['segmented', 'Segmentiert']
      ], (v) => {
        cfg.style = v;
        notifyCfg(true, false);
      })
    );

    const optRow = mk('div', 'ed-two-col');
    optRow.appendChild(
      fieldInput('Standard-Tab (Index)', cfg.defaultTab ?? 0, 'number', (v, commit) => {
        cfg.defaultTab = Math.max(0, Math.min(Math.max(0, cfg.tabs.length - 1), parseInt(v, 10) || 0));
        notifyCfg(commit, false);
      })
    );
    optRow.appendChild(
      fieldCheckbox('Alle Tabs drucken (printAll)', !!cfg.printAll, (v) => {
        cfg.printAll = !!v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(optRow);

    const listTitle = mk('div', 'ed-sec-label', 'Tabs (' + cfg.tabs.length + ')');
    parentEl.appendChild(listTitle);

    cfg.tabs.forEach((tab, idx) => {
      const row = mk('div', 'ed-list-row');
      row.appendChild(
        fieldInput('Tab ' + (idx + 1) + ' Titel', tab && tab.label ? tab.label : '', 'text', (v, commit) => {
          if (!cfg.tabs[idx]) cfg.tabs[idx] = { label: '', modules: [] };
          cfg.tabs[idx].label = v;
          notifyCfg(commit, false);
        })
      );
      const rmBtn = mk('button', 'ed-btn ed-btn-danger', '✕');
      rmBtn.type = 'button';
      rmBtn.title = 'Tab entfernen';
      rmBtn.disabled = cfg.tabs.length <= 1;
      rmBtn.addEventListener('click', () => {
        cfg.tabs.splice(idx, 1);
        if ((cfg.defaultTab || 0) >= cfg.tabs.length) {
          cfg.defaultTab = Math.max(0, cfg.tabs.length - 1);
        }
        notifyCfg(true, true);
      });
      row.appendChild(rmBtn);
      parentEl.appendChild(row);
      if (tab && typeof tab === 'object') {
        if (!Array.isArray(tab.modules)) tab.modules = [];
        buildNestedModulesEditor(parentEl, tab.modules, () => notifyCfg(true, true), chartCtx);
      }
    });

    const addBtn = mk('button', 'ed-btn ed-btn-add', '+ Tab hinzufügen');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.tabs.push({
        label: 'Tab ' + (cfg.tabs.length + 1),
        modules: [{ type: 'paragraph', html: 'Inhalt für Tab ' + (cfg.tabs.length + 1) + '.' }]
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);
    return;
  }

  if (kind === 'poll') {
    if (!Array.isArray(cfg.options)) cfg.options = ['Option A', 'Option B'];
    parentEl.appendChild(
      fieldInput('Poll-ID (pollId)', cfg.pollId || 'poll-1', 'text', (v, commit) => {
        cfg.pollId = v || 'poll-1';
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Frage (question)', cfg.question || '', 'text', (v, commit) => {
        cfg.question = v;
        notifyCfg(commit, false);
      })
    );

    const optRow = mk('div', 'ed-two-col');
    optRow.appendChild(
      fieldCheckbox('QR-Code anzeigen (showQr)', cfg.showQr !== false, (v) => {
        cfg.showQr = !!v;
        notifyCfg(true, false);
      })
    );
    optRow.appendChild(
      fieldCheckbox('Mehrfachauswahl (multi)', !!cfg.multi, (v) => {
        cfg.multi = !!v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(optRow);

    const optTitle = mk('div', 'ed-sec-label', 'Antwortoptionen (' + cfg.options.length + ')');
    parentEl.appendChild(optTitle);

    cfg.options.forEach((opt, idx) => {
      const row = mk('div', 'ed-list-row');
      row.appendChild(
        fieldInput('Option ' + (idx + 1), typeof opt === 'string' ? opt : '', 'text', (v, commit) => {
          cfg.options[idx] = v;
          notifyCfg(commit, false);
        })
      );
      const rmBtn = mk('button', 'ed-btn ed-btn-danger', '✕');
      rmBtn.type = 'button';
      rmBtn.title = 'Option entfernen';
      rmBtn.disabled = cfg.options.length <= 2;
      rmBtn.addEventListener('click', () => {
        cfg.options.splice(idx, 1);
        if (Array.isArray(cfg.results)) cfg.results.splice(idx, 1);
        notifyCfg(true, true);
      });
      row.appendChild(rmBtn);
      parentEl.appendChild(row);
      if (tab && typeof tab === 'object') {
        if (!Array.isArray(tab.modules)) tab.modules = [];
        buildNestedModulesEditor(parentEl, tab.modules, () => notifyCfg(true, true), chartCtx);
      }
    });

    const addBtn = mk('button', 'ed-btn ed-btn-add', '+ Option hinzufügen');
    addBtn.type = 'button';
    addBtn.addEventListener('click', () => {
      cfg.options.push('Option ' + (cfg.options.length + 1));
      if (Array.isArray(cfg.results)) cfg.results.push(0);
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBtn);

    parentEl.appendChild(
      fieldInput(
        'Demo-Ergebnisse (Komma-getrennt, optional)',
        Array.isArray(cfg.results) ? cfg.results.join(', ') : '',
        'text',
        (v, commit) => {
          const trimmed = String(v || '').trim();
          if (!trimmed) {
            delete cfg.results;
          } else {
            cfg.results = trimmed.split(',').map((s) => Math.max(0, parseInt(s.trim(), 10) || 0));
          }
          notifyCfg(commit, false);
        }
      )
    );
    return;
  }

  if (kind === 'paramControls') {
    if (!Array.isArray(cfg.params)) cfg.params = [];
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? 'Parameter', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    renderParamListEditor(parentEl, cfg.params, notifyCfg);
    return;
  }

  if (kind === 'code') {
    const row1 = mk('div', 'ed-two-col');
    row1.appendChild(
      fieldInput('Titel / Datei', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    row1.appendChild(
      fieldSelect(
        'Sprache',
        cfg.lang || 'js',
        [
          { value: 'js', label: 'JavaScript' },
          { value: 'ts', label: 'TypeScript' },
          { value: 'py', label: 'Python' },
          { value: 'json', label: 'JSON' },
          { value: 'bash', label: 'Bash' },
          { value: 'html', label: 'HTML' },
          { value: 'css', label: 'CSS' }
        ],
        (v) => {
          cfg.lang = v;
          notifyCfg(true, false);
        }
      )
    );
    parentEl.appendChild(row1);
    parentEl.appendChild(
      fieldTextarea('Quellcode', cfg.code ?? '', 7, (v, commit) => {
        cfg.code = v;
        notifyCfg(commit, false);
      })
    );
    const hlVal = Array.isArray(cfg.highlightLines) ? cfg.highlightLines.join(',') : String(cfg.highlightLines ?? '');
    parentEl.appendChild(
      fieldInput('Hervorgehobene Zeilen (z.B. 2,4-5)', hlVal, 'text', (v, commit) => {
        cfg.highlightLines = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Zeilennummern anzeigen', cfg.lineNumbers !== false, (checked) => {
        cfg.lineNumbers = checked;
        notifyCfg(true, false);
      })
    );
    return;
  }

  if (kind === 'timeline') {
    if (!Array.isArray(cfg.steps)) cfg.steps = [];
    const topRow = mk('div', 'ed-two-col');
    topRow.appendChild(
      fieldInput('Titel', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    topRow.appendChild(
      fieldSelect(
        'Ausrichtung',
        cfg.direction || 'horizontal',
        [
          { value: 'horizontal', label: 'Horizontal' },
          { value: 'vertical', label: 'Vertikal' }
        ],
        (v) => {
          cfg.direction = v;
          notifyCfg(true, false);
        }
      )
    );
    parentEl.appendChild(topRow);
    parentEl.appendChild(mk('div', 'ed-subsection-title', `Meilensteine (${cfg.steps.length})`));
    cfg.steps.forEach((st, idx) => {
      const box = mk('div', 'ed-subcard');
      const hdr = mk('div', 'ed-subcard-head');
      hdr.appendChild(mk('span', 'ed-subcard-title', `#${idx + 1} ${st.title || 'Schritt'}`));
      const rmBtn = iconBtn('×', 'Entfernen', () => {
        cfg.steps.splice(idx, 1);
        notifyCfg(true, true);
      });
      rmBtn.classList.add('danger');
      hdr.appendChild(rmBtn);
      box.appendChild(hdr);
      const r = mk('div', 'ed-two-col');
      r.appendChild(
        fieldInput('Datum / Phase', st.date ?? '', 'text', (v, c) => {
          st.date = v;
          notifyCfg(c, false);
        })
      );
      r.appendChild(
        fieldSelect(
          'Status',
          st.status || 'open',
          [
            { value: 'done', label: 'Erledigt' },
            { value: 'active', label: 'Aktiv' },
            { value: 'open', label: 'Geplant' }
          ],
          (v) => {
            st.status = v;
            notifyCfg(true, false);
          }
        )
      );
      box.appendChild(r);
      box.appendChild(
        fieldInput('Titel', st.title ?? '', 'text', (v, c) => {
          st.title = v;
          notifyCfg(c, false);
        })
      );
      box.appendChild(
        fieldInput('Beschreibung', st.desc ?? '', 'text', (v, c) => {
          st.desc = v;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(box);
    });
    const addStepBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Meilenstein hinzufügen');
    addStepBtn.type = 'button';
    addStepBtn.addEventListener('click', () => {
      cfg.steps.push({ date: 'Neu', title: `Meilenstein ${cfg.steps.length + 1}`, desc: '', status: 'open' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addStepBtn);
    return;
  }

  if (kind === 'qr') {
    parentEl.appendChild(
      fieldInput('Ziel-URL oder Text', cfg.url ?? '', 'text', (v, commit) => {
        cfg.url = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Beschriftung darunter', cfg.label ?? '', 'text', (v, commit) => {
        cfg.label = v;
        notifyCfg(commit, false);
      })
    );
    const cRow = mk('div', 'ed-two-col');
    cRow.appendChild(
      fieldInput('Vordergrund', cfg.color || '#0f172a', 'text', (v, commit) => {
        cfg.color = v;
        notifyCfg(commit, false);
      })
    );
    cRow.appendChild(
      fieldInput('Hintergrund', cfg.bg || '#ffffff', 'text', (v, commit) => {
        cfg.bg = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(cRow);
    return;
  }

  if (kind === 'quote') {
    parentEl.appendChild(
      fieldSelect('Stil', cfg.style || 'accent', [
        { value: 'accent', label: 'Akzent-Linie links' },
        { value: 'card', label: 'Karte mit Rahmen' },
        { value: 'centered', label: 'Zentriertes Statement' }
      ], (v) => {
        cfg.style = v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldTextarea('Zitat-Text', cfg.text ?? '', 3, (v, commit) => {
        cfg.text = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Autor / Person', cfg.author ?? '', 'text', (v, commit) => {
        cfg.author = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Rolle / Unternehmen', cfg.role ?? '', 'text', (v, commit) => {
        cfg.role = v;
        notifyCfg(commit, false);
      })
    );
    return;
  }

  if (kind === 'callout') {
    parentEl.appendChild(
      fieldSelect('Variante', cfg.variant || 'info', [
        { value: 'info', label: 'Info (Blau)' },
        { value: 'success', label: 'Erfolg / Plus (Grün)' },
        { value: 'warning', label: 'Warnung / Risiko (Amber)' },
        { value: 'tip', label: 'Tipp / Highlight (Violett)' }
      ], (v) => {
        cfg.variant = v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Titel', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldTextarea('Inhalt / Text', cfg.text ?? '', 3, (v, commit) => {
        cfg.text = v;
        notifyCfg(commit, false);
      })
    );
    return;
  }

  if (kind === 'compare') {
    parentEl.appendChild(
      fieldSelect('Hervorhebung', cfg.highlightSide || 'right', [
        { value: 'right', label: 'Rechte Spalte' },
        { value: 'left', label: 'Linke Spalte' },
        { value: 'none', label: 'Keine' }
      ], (v) => {
        cfg.highlightSide = v;
        notifyCfg(true, false);
      })
    );
    const toneOpts = [
      { value: 'negative', label: 'Negativ / Problem' },
      { value: 'positive', label: 'Positiv / Lösung' },
      { value: 'accent', label: 'Akzent / Fokus' },
      { value: 'neutral', label: 'Neutral' }
    ];
    [
      { label: 'Linke Spalte', titleKey: 'leftTitle', toneKey: 'leftTone', itemsKey: 'leftItems', defTitle: 'Vorher', defTone: 'negative' },
      { label: 'Rechte Spalte', titleKey: 'rightTitle', toneKey: 'rightTone', itemsKey: 'rightItems', defTitle: 'Nachher', defTone: 'positive' }
    ].forEach((side) => {
      const box = mk('div', 'ed-subcard');
      box.appendChild(mk('div', 'ed-subcard-head', side.label));
      box.appendChild(
        fieldInput('Spaltentitel', cfg[side.titleKey] ?? side.defTitle, 'text', (v, commit) => {
          cfg[side.titleKey] = v;
          notifyCfg(commit, false);
        })
      );
      box.appendChild(
        fieldSelect('Farbton', cfg[side.toneKey] || side.defTone, toneOpts, (v) => {
          cfg[side.toneKey] = v;
          notifyCfg(true, false);
        })
      );
      const items = Array.isArray(cfg[side.itemsKey]) ? cfg[side.itemsKey] : [];
      box.appendChild(
        fieldTextarea('Punkte (eine Zeile pro Punkt)', items.join('\n'), 3, (v, commit) => {
          cfg[side.itemsKey] = v.split('\n').map((s) => s.trimEnd()).filter(Boolean);
          notifyCfg(commit, false);
        })
      );
      parentEl.appendChild(box);
    });
    return;
  }

  if (kind === 'agenda') {
    const mode = (cfg.mode === 'semi' || cfg.mode === 'manual') ? cfg.mode : 'auto';
    const deckTopics = Array.isArray(chartCtx?.topics) ? chartCtx.topics : [];
    if (!Array.isArray(cfg.items)) cfg.items = [];

    parentEl.appendChild(
      fieldSelect('Modus', mode, [
        { value: 'auto', label: 'Auto (live aus Deck-Kapiteln)' },
        { value: 'semi', label: 'Semi-Auto (Sync + editierbar)' },
        { value: 'manual', label: 'Manuell (frei pflegen)' }
      ], (v) => {
        cfg.mode = v;
        if (v === 'semi' && deckTopics.length && (!cfg.items.length || mode === 'auto')) {
          cfg.items = buildAgendaItemsFromTopics(deckTopics, cfg.includeSlides !== false, cfg.items);
        }
        notifyCfg(true, true);
      })
    );
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldSelect('Spalten', String(Number(cfg.columns) === 2 ? 2 : 1), [
        { value: '1', label: '1 Spalte' },
        { value: '2', label: '2 Spalten' }
      ], (v) => {
        cfg.columns = Number(v);
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldSelect('Karten-Größe (Vertikal)', cfg.size || '', [
        { value: '', label: 'Standard (füllt Rahmen)' },
        { value: 'compact', label: 'Kompakt' },
        { value: 'large', label: 'Groß' }
      ], (v) => {
        if (v) cfg.size = v;
        else delete cfg.size;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Aktuelles Kapitel hervorheben', cfg.showActive !== false, (checked) => {
        cfg.showActive = checked;
        notifyCfg(true, false);
      })
    );

    if (mode === 'auto') {
      parentEl.appendChild(
        fieldCheckbox('Folien-Untertitel automatisch anzeigen', cfg.includeSlides !== false, (checked) => {
          cfg.includeSlides = checked;
          notifyCfg(true, false);
        })
      );
      parentEl.appendChild(
        mk('div', 'ed-hint', `Live-Synchronisation aktiv: ${deckTopics.length} Deck-${deckTopics.length === 1 ? 'Kapitel' : 'Kapitel'} werden automatisch übernommen und beim Präsentieren fortlaufend markiert.`)
      );
      return;
    }

    if (mode === 'semi') {
      parentEl.appendChild(
        fieldCheckbox('Folientitel bei Sync übernehmen', cfg.includeSlides !== false, (checked) => {
          cfg.includeSlides = checked;
          notifyCfg(true, false);
        })
      );
      const syncBtn = mk('button', 'ed-btn ed-btn-primary ed-btn-sm ed-btn-block', `↻ Aus Deck synchronisieren (${deckTopics.length} Kapitel)`);
      syncBtn.type = 'button';
      syncBtn.id = 'btn-agenda-sync';
      syncBtn.addEventListener('click', () => {
        cfg.items = buildAgendaItemsFromTopics(deckTopics, cfg.includeSlides !== false, cfg.items);
        notifyCfg(true, true);
      });
      parentEl.appendChild(syncBtn);
    } else {
      const curIdx = Number.isInteger(cfg.activeIndex) && cfg.activeIndex >= 0 ? cfg.activeIndex + 1 : 0;
      parentEl.appendChild(
        fieldInput('Aktiver Punkt (1..N, 0 = keiner)', curIdx, 'number', (v, commit) => {
          const n = parseInt(v, 10);
          cfg.activeIndex = (isFinite(n) && n >= 1) ? n - 1 : -1;
          notifyCfg(commit, false);
        })
      );
    }

    cfg.items.forEach((it, idx) => {
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `#${idx + 1}: ${it.title || 'Punkt'}`));
      const btns = mk('span', 'ed-outline-tools');
      const up = iconBtn('↑', 'Nach oben', () => {
        if (idx === 0) return;
        const [x] = cfg.items.splice(idx, 1);
        cfg.items.splice(idx - 1, 0, x);
        notifyCfg(true, true);
      }, idx === 0);
      const dn = iconBtn('↓', 'Nach unten', () => {
        if (idx >= cfg.items.length - 1) return;
        const [x] = cfg.items.splice(idx, 1);
        cfg.items.splice(idx + 1, 0, x);
        notifyCfg(true, true);
      }, idx >= cfg.items.length - 1);
      const del = iconBtn('×', 'Entfernen', () => {
        cfg.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      btns.append(up, dn, del);
      head.appendChild(btns);
      box.appendChild(head);

      const topRow = mk('div', 'ed-two-col');
      topRow.appendChild(
        fieldInput('Titel', it.title ?? '', 'text', (v, c) => {
          it.title = v;
          notifyCfg(c, false);
        })
      );
      topRow.appendChild(
        fieldInput('Meta / Zeit', it.meta ?? '', 'text', (v, c) => {
          it.meta = v;
          notifyCfg(c, false);
        })
      );
      box.appendChild(topRow);
      box.appendChild(
        fieldInput('Untertitel / Detail', it.detail ?? '', 'text', (v, c) => {
          it.detail = v;
          notifyCfg(c, false);
        })
      );
      box.appendChild(
        fieldCheckbox('In dieser Agenda ausblenden', !!it.hidden, (checked) => {
          if (checked) it.hidden = true;
          else delete it.hidden;
          notifyCfg(true, false);
        })
      );
      parentEl.appendChild(box);
    });

    const addItemBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Agenda-Punkt hinzufügen');
    addItemBtn.type = 'button';
    addItemBtn.addEventListener('click', () => {
      cfg.items.push({
        title: `Abschnitt ${cfg.items.length + 1}`,
        meta: String(cfg.items.length + 1).padStart(2, '0'),
        detail: ''
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addItemBtn);
    return;
  }

  if (kind === 'pricing') {
    if (!Array.isArray(cfg.tiers)) cfg.tiers = [];
    cfg.tiers.forEach((tier, idx) => {
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Paket #${idx + 1}: ${tier.name || ''}`));
      const btns = mk('span', 'ed-outline-tools');
      const up = iconBtn('↑', 'Nach links/oben', () => {
        if (idx === 0) return;
        const [x] = cfg.tiers.splice(idx, 1);
        cfg.tiers.splice(idx - 1, 0, x);
        notifyCfg(true, true);
      }, idx === 0);
      const del = iconBtn('×', 'Entfernen', () => {
        cfg.tiers.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      btns.append(up, del);
      head.appendChild(btns);
      box.appendChild(head);

      const r1 = mk('div', 'ed-two-col');
      r1.appendChild(fieldInput('Paketname', tier.name ?? '', 'text', (v, c) => { tier.name = v; notifyCfg(c, false); }));
      r1.appendChild(fieldInput('Badge', tier.badge ?? '', 'text', (v, c) => { tier.badge = v; notifyCfg(c, false); }));
      box.appendChild(r1);

      const r2 = mk('div', 'ed-two-col');
      r2.appendChild(fieldInput('Preis', tier.price ?? '', 'text', (v, c) => { tier.price = v; notifyCfg(c, false); }));
      r2.appendChild(fieldInput('Zeitraum', tier.period ?? '', 'text', (v, c) => { tier.period = v; notifyCfg(c, false); }));
      box.appendChild(r2);

      box.appendChild(fieldInput('CTA-Label', tier.cta ?? '', 'text', (v, c) => { tier.cta = v; notifyCfg(c, false); }));
      box.appendChild(fieldCheckbox('Als Empfehlung hervorheben', !!tier.featured, (checked) => {
        tier.featured = checked;
        notifyCfg(true, false);
      }));
      box.appendChild(
        fieldTextarea('Features (eine Zeile pro Punkt)', (Array.isArray(tier.features) ? tier.features : []).join('\n'), 3, (v, c) => {
          tier.features = v.split('\n').map((s) => s.trimEnd()).filter(Boolean);
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(box);
    });
    const addTierBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Paket hinzufügen');
    addTierBtn.type = 'button';
    addTierBtn.addEventListener('click', () => {
      cfg.tiers.push({
        name: `Paket ${cfg.tiers.length + 1}`,
        price: '€ 49',
        period: 'pro Monat',
        badge: '',
        featured: false,
        cta: 'Auswählen',
        features: ['Punkt A', 'Punkt B']
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addTierBtn);
    return;
  }

  if (kind === 'funnel') {
    if (!Array.isArray(cfg.steps)) cfg.steps = [];
    parentEl.appendChild(
      fieldInput('Titel', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldCheckbox('Conversion-Quoten (%) anzeigen', cfg.showRates !== false, (checked) => {
        cfg.showRates = checked;
        notifyCfg(true, false);
      })
    );
    cfg.steps.forEach((st, idx) => {
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Stufe #${idx + 1}: ${st.label || ''}`));
      const del = iconBtn('×', 'Entfernen', () => {
        cfg.steps.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      head.appendChild(del);
      box.appendChild(head);

      box.appendChild(fieldInput('Bezeichnung', st.label ?? '', 'text', (v, c) => { st.label = v; notifyCfg(c, false); }));
      const row = mk('div', 'ed-two-col');
      row.appendChild(fieldInput('Wert', st.value ?? 0, 'number', (v, c) => { st.value = Number(v) || 0; notifyCfg(c, false); }));
      row.appendChild(fieldInput('Einheit', st.unit ?? '', 'text', (v, c) => { st.unit = v; notifyCfg(c, false); }));
      box.appendChild(row);
      box.appendChild(fieldColor('Balkenfarbe', st.color || '#38bdf8', (v, c) => { st.color = v; notifyCfg(c, false); }));
      parentEl.appendChild(box);
    });
    const addFunnelBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Funnel-Stufe hinzufügen');
    addFunnelBtn.type = 'button';
    addFunnelBtn.addEventListener('click', () => {
      const prev = cfg.steps[cfg.steps.length - 1]?.value || 1000;
      cfg.steps.push({ label: `Stufe ${cfg.steps.length + 1}`, value: Math.round(prev * 0.4), unit: '', color: '#34d399' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addFunnelBtn);
    return;
  }

  if (kind === 'tags') {
    if (!Array.isArray(cfg.items)) cfg.items = [];
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldSelect('Stil', cfg.style || 'pill', [
        { value: 'pill', label: 'Pills (Abgerundet)' },
        { value: 'card', label: 'Karten (2-zeilig)' },
        { value: 'outline', label: 'Outline (Transparent)' }
      ], (v) => {
        cfg.style = v;
        notifyCfg(true, false);
      })
    );
    const toneOpts = [
      { value: 'blue', label: 'Blau' },
      { value: 'green', label: 'Grün' },
      { value: 'purple', label: 'Violett' },
      { value: 'amber', label: 'Amber' },
      { value: 'red', label: 'Rot' },
      { value: 'neutral', label: 'Neutral' }
    ];
    cfg.items.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') cfg.items[idx] = { label: String(raw ?? ''), sub: '', tone: 'blue' };
      const it = cfg.items[idx];
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Tag #${idx + 1}: ${it.label || ''}`));
      const del = iconBtn('×', 'Entfernen', () => {
        cfg.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      head.appendChild(del);
      box.appendChild(head);

      const r1 = mk('div', 'ed-two-col');
      r1.appendChild(fieldInput('Label', it.label ?? '', 'text', (v, c) => { it.label = v; notifyCfg(c, false); }));
      r1.appendChild(fieldInput('Sub / Zusatz', it.sub ?? '', 'text', (v, c) => { it.sub = v; notifyCfg(c, false); }));
      box.appendChild(r1);
      box.appendChild(fieldSelect('Farbton', it.tone || 'blue', toneOpts, (v) => { it.tone = v; notifyCfg(true, false); }));
      parentEl.appendChild(box);
    });
    const addTagBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Tag / Badge hinzufügen');
    addTagBtn.type = 'button';
    addTagBtn.addEventListener('click', () => {
      cfg.items.push({ label: `Tag ${cfg.items.length + 1}`, sub: '', tone: 'blue' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addTagBtn);
    return;
  }

  if (kind === 'diagram') {
    if (!Array.isArray(cfg.nodes)) cfg.nodes = [];
    if (!Array.isArray(cfg.edges)) cfg.edges = [];
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldSelect('Richtung', String(cfg.direction || 'LR').toUpperCase() === 'TD' ? 'TD' : 'LR', [
        { value: 'LR', label: 'Links nach Rechts (LR)' },
        { value: 'TD', label: 'Oben nach Unten (TD)' }
      ], (v) => {
        cfg.direction = v;
        notifyCfg(true, false);
      })
    );
    parentEl.appendChild(
      fieldTextarea('Kurz-Syntax (DSL, z. B. A[Start] -> B{Prüfung} -> C(Ziel))', cfg.dsl ?? '', 4, (v, commit) => {
        cfg.dsl = v;
        if (v.trim()) {
          cfg.nodes = [];
          cfg.edges = [];
        }
        notifyCfg(commit, false);
      })
    );
    if (cfg.nodes.length > 0) {
      cfg.nodes.forEach((nd, ni) => {
        const box = mk('div', 'ed-subcard');
        const head = mk('div', 'ed-subcard-head');
        head.appendChild(mk('span', '', `Knoten #${ni + 1} (${nd.id || 'n' + ni})`));
        head.appendChild(iconBtn('×', 'Knoten entfernen', () => {
          const rmId = nd.id;
          cfg.nodes.splice(ni, 1);
          cfg.edges = cfg.edges.filter((e) => e.from !== rmId && e.to !== rmId);
          notifyCfg(true, true);
        }));
        box.appendChild(head);
        box.appendChild(fieldInput('Beschriftung', nd.label ?? '', 'text', (v, commit) => {
          nd.label = v;
          notifyCfg(commit, false);
        }));
        box.appendChild(fieldInput('Untertitel', nd.sub ?? '', 'text', (v, commit) => {
          nd.sub = v;
          notifyCfg(commit, false);
        }));
        const row = mk('div', 'ed-two-col');
        row.appendChild(fieldSelect('Form', nd.shape || 'rect', [
          { value: 'rect', label: 'Rechteck' },
          { value: 'pill', label: 'Pille' },
          { value: 'diamond', label: 'Raute' }
        ], (v) => { nd.shape = v; notifyCfg(true, false); }));
        row.appendChild(fieldSelect('Farbe', nd.tone || 'blue', [
          { value: 'blue', label: 'Blau' },
          { value: 'green', label: 'Grün' },
          { value: 'amber', label: 'Amber' },
          { value: 'red', label: 'Rot' },
          { value: 'purple', label: 'Violett' },
          { value: 'neutral', label: 'Neutral' }
        ], (v) => { nd.tone = v; notifyCfg(true, false); }));
        box.appendChild(row);
        parentEl.appendChild(box);
      });
    }
    const addNodeBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Knoten hinzufügen');
    addNodeBtn.type = 'button';
    addNodeBtn.addEventListener('click', () => {
      const id = 'n' + (cfg.nodes.length + 1);
      const prev = cfg.nodes[cfg.nodes.length - 1];
      cfg.dsl = '';
      cfg.nodes.push({ id, label: `Schritt ${cfg.nodes.length + 1}`, shape: 'rect', tone: 'blue' });
      if (prev?.id) cfg.edges.push({ from: prev.id, to: id });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addNodeBtn);
    return;
  }

  if (kind === 'formula') {
    if (!Array.isArray(cfg.legend)) cfg.legend = [];
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Linke Seite (z. B. ROE)', cfg.lhs ?? '', 'text', (v, commit) => {
        cfg.lhs = v;
        notifyCfg(commit, false);
      })
    );
    const fracRow = mk('div', 'ed-two-col');
    fracRow.appendChild(fieldInput('Zähler', cfg.numerator ?? '', 'text', (v, commit) => { cfg.numerator = v; notifyCfg(commit, false); }));
    fracRow.appendChild(fieldInput('Nenner', cfg.denominator ?? '', 'text', (v, commit) => { cfg.denominator = v; notifyCfg(commit, false); }));
    parentEl.appendChild(fracRow);
    const resRow = mk('div', 'ed-two-col');
    resRow.appendChild(fieldInput('Suffix (z. B. × 100 %)', cfg.suffix ?? '', 'text', (v, commit) => { cfg.suffix = v; notifyCfg(commit, false); }));
    resRow.appendChild(fieldInput('Ergebnis-Badge', cfg.result ?? '', 'text', (v, commit) => { cfg.result = v; notifyCfg(commit, false); }));
    parentEl.appendChild(resRow);
    parentEl.appendChild(
      fieldInput('Freier Ausdruck (alternativ zu Bruch)', cfg.expr ?? '', 'text', (v, commit) => {
        cfg.expr = v;
        notifyCfg(commit, false);
      })
    );
    cfg.legend.forEach((lg, li) => {
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Variable #${li + 1}`));
      head.appendChild(iconBtn('×', 'Variable entfernen', () => {
        cfg.legend.splice(li, 1);
        notifyCfg(true, true);
      }));
      box.appendChild(head);
      box.appendChild(fieldInput('Symbol', lg.symbol ?? '', 'text', (v, commit) => { lg.symbol = v; notifyCfg(commit, false); }));
      box.appendChild(fieldInput('Bedeutung', lg.meaning ?? '', 'text', (v, commit) => { lg.meaning = v; notifyCfg(commit, false); }));
      parentEl.appendChild(box);
    });
    const addLgBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Variable hinzufügen');
    addLgBtn.type = 'button';
    addLgBtn.addEventListener('click', () => {
      cfg.legend.push({ symbol: 'x', meaning: 'Bedeutung' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addLgBtn);
    return;
  }

  if (kind === 'matrix') {
    if (!Array.isArray(cfg.quadrants)) cfg.quadrants = [];
    while (cfg.quadrants.length < 4) {
      cfg.quadrants.push({ title: `Quadrant ${cfg.quadrants.length + 1}`, badge: String(cfg.quadrants.length + 1), tone: 'blue', items: [] });
    }
    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldInput('Achsen-Label', cfg.xAxis ?? '', 'text', (v, commit) => {
        cfg.xAxis = v;
        notifyCfg(commit, false);
      })
    );
    const presetRow = mk('div', 'ed-field');
    presetRow.appendChild(mk('label', 'ed-field-label', 'Vorlagen (1-Klick)'));
    const presetBtns = mk('div', 'ed-btn-row');
    presetBtns.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
    const MATRIX_PRESETS = {
      swot: {
        title: 'SWOT-Analyse', xAxis: 'Intern <-> Extern',
        quadrants: [
          { title: 'Stärken (S)', badge: 'S', tone: 'green', items: ['Hohe F&E-Kompetenz', 'Starke Eigenkapitalquote'] },
          { title: 'Schwächen (W)', badge: 'W', tone: 'amber', items: ['Hohe Fixkosten', 'Begrenzte Kapazität'] },
          { title: 'Chancen (O)', badge: 'O', tone: 'blue', items: ['Wachsendes Premium-Segment', 'Automatisierung'] },
          { title: 'Risiken (T)', badge: 'T', tone: 'red', items: ['Preiskampf', 'Rohstoffpreise'] }
        ]
      },
      bcg: {
        title: 'BCG-Portfolio', xAxis: 'Relativer Marktanteil (hoch <-> niedrig)',
        quadrants: [
          { title: 'Stars', badge: '★', tone: 'green', items: ['Hohes Wachstum, hoher Anteil'] },
          { title: 'Question Marks', badge: '?', tone: 'amber', items: ['Hohes Wachstum, geringer Anteil'] },
          { title: 'Cash Cows', badge: '€', tone: 'blue', items: ['Geringes Wachstum, hoher Anteil'] },
          { title: 'Poor Dogs', badge: '×', tone: 'red', items: ['Geringes Wachstum, geringer Anteil'] }
        ]
      },
      eisenhower: {
        title: 'Eisenhower-Matrix', xAxis: 'Dringend <-> Nicht dringend',
        quadrants: [
          { title: 'Sofort erledigen', badge: '1', tone: 'red', items: ['Wichtig & dringend'] },
          { title: 'Terminieren', badge: '2', tone: 'blue', items: ['Wichtig, nicht dringend'] },
          { title: 'Delegieren', badge: '3', tone: 'amber', items: ['Dringend, weniger wichtig'] },
          { title: 'Eliminieren', badge: '4', tone: 'neutral', items: ['Weder wichtig noch dringend'] }
        ]
      },
      risk: {
        title: 'Risiko-Matrix', xAxis: 'Eintrittswahrscheinlichkeit',
        quadrants: [
          { title: 'Kritisch', badge: '!', tone: 'red', items: ['Hoher Schaden, hohe Wahrscheinlichkeit'] },
          { title: 'Beobachten', badge: 'B', tone: 'amber', items: ['Hoher Schaden, geringe Wahrscheinlichkeit'] },
          { title: 'Abfedern', badge: 'A', tone: 'blue', items: ['Geringer Schaden, hohe Wahrscheinlichkeit'] },
          { title: 'Akzeptieren', badge: 'OK', tone: 'green', items: ['Geringer Schaden, geringe Wahrscheinlichkeit'] }
        ]
      }
    };
    Object.entries({ swot: 'SWOT', bcg: 'BCG', eisenhower: 'Eisenhower', risk: 'Risiko' }).forEach(([pid, lbl]) => {
      const b = mk('button', 'ed-btn ed-btn-xs', lbl);
      b.type = 'button';
      b.addEventListener('click', () => {
        const p = MATRIX_PRESETS[pid];
        cfg.preset = pid;
        cfg.title = p.title;
        cfg.xAxis = p.xAxis;
        cfg.quadrants = JSON.parse(JSON.stringify(p.quadrants));
        notifyCfg(true, true);
      });
      presetBtns.appendChild(b);
    });
    presetRow.appendChild(presetBtns);
    parentEl.appendChild(presetRow);

    cfg.quadrants.slice(0, 4).forEach((q, qi) => {
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Quadrant #${qi + 1}`));
      box.appendChild(head);
      box.appendChild(fieldInput('Titel', q.title ?? '', 'text', (v, commit) => { q.title = v; notifyCfg(commit, false); }));
      const row = mk('div', 'ed-two-col');
      row.appendChild(fieldInput('Badge', q.badge ?? '', 'text', (v, commit) => { q.badge = v; notifyCfg(commit, false); }));
      row.appendChild(fieldSelect('Farbe', q.tone || 'blue', [
        { value: 'green', label: 'Grün' },
        { value: 'amber', label: 'Amber' },
        { value: 'blue', label: 'Blau' },
        { value: 'red', label: 'Rot' },
        { value: 'purple', label: 'Violett' },
        { value: 'neutral', label: 'Neutral' }
      ], (v) => { q.tone = v; notifyCfg(true, false); }));
      box.appendChild(row);
      box.appendChild(fieldTextarea('Stichpunkte (1 pro Zeile)', (Array.isArray(q.items) ? q.items : []).join('\n'), 3, (v, commit) => {
        q.items = String(v || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        notifyCfg(commit, false);
      }));
      parentEl.appendChild(box);
    });
    return;
  }

  if (kind === 'balanceSheet') {
    if (!Array.isArray(cfg.aktiva)) cfg.aktiva = [];
    if (!Array.isArray(cfg.passiva)) cfg.passiva = [];
    if (!Array.isArray(cfg.ratios)) cfg.ratios = [];

    parentEl.appendChild(
      fieldInput('Überschrift', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    const metaRow = mk('div', 'ed-two-col');
    const modeSelWrap = fieldSelect('Darstellung', cfg.mode === 'taccount' ? 'taccount' : 'bars', [
      { value: 'bars', label: 'Bilanz-Waage (Säulen)' },
      { value: 'taccount', label: 'Klassisches T-Konto' }
    ], (v) => {
      cfg.mode = v;
      notifyCfg(true, false);
    });
    const modeSel = modeSelWrap.querySelector('select');
    if (modeSel) modeSel.id = 'inp-bs-mode';
    metaRow.appendChild(modeSelWrap);
    metaRow.appendChild(
      fieldInput('Einheit', cfg.unit ?? 'Mio. EUR', 'text', (v, commit) => {
        cfg.unit = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(metaRow);


    const sideTitleRow = mk('div', 'ed-two-col');
    sideTitleRow.appendChild(
      fieldInput('Titel links', cfg.aktivaTitle ?? 'Aktiva', 'text', (v, commit) => {
        cfg.aktivaTitle = v;
        notifyCfg(commit, false);
      })
    );
    sideTitleRow.appendChild(
      fieldInput('Titel rechts', cfg.passivaTitle ?? 'Passiva', 'text', (v, commit) => {
        cfg.passivaTitle = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(sideTitleRow);

    const renderBsSide = (sideKey, sideLabel, defaultColor) => {
      parentEl.appendChild(mk('div', 'ed-subsection-title', `${sideLabel} (${cfg[sideKey].length})`));
      cfg[sideKey].forEach((it, idx) => {
        if (!it || typeof it !== 'object') cfg[sideKey][idx] = { label: `Position ${idx + 1}`, value: 10, color: defaultColor };
        const rowItem = cfg[sideKey][idx];
        const box = mk('div', 'ed-subcard');
        const r1 = mk('div', 'ed-rep-row');
        const cp = document.createElement('input');
        cp.type = 'color';
        cp.className = 'ed-color-picker ed-cp-sm';
        cp.value = toHexColor(rowItem.color, defaultColor);
        cp.addEventListener('input', () => { rowItem.color = cp.value; notifyCfg(false, false); });
        cp.addEventListener('change', () => { rowItem.color = cp.value; notifyCfg(true, false); });
        const lInp = document.createElement('input');
        lInp.type = 'text';
        lInp.className = 'ed-input';
        lInp.placeholder = 'Position';
        lInp.value = String(rowItem.label ?? '');
        lInp.addEventListener('input', () => { rowItem.label = lInp.value; notifyCfg(false, false); });
        lInp.addEventListener('change', () => { rowItem.label = lInp.value; notifyCfg(true, false); });
        const del = iconBtn('×', 'Position löschen', () => {
          cfg[sideKey].splice(idx, 1);
          notifyCfg(true, true);
        });
        del.classList.add('danger');
        r1.append(cp, lInp, del);
        box.appendChild(r1);

        const r2 = mk('div', 'ed-two-col');
        r2.appendChild(fieldInput('Wert', rowItem.value ?? 0, 'number', (v, c) => { rowItem.value = Math.max(0, Number(v) || 0); notifyCfg(c, false); }));
        r2.appendChild(fieldInput('Delta (z.B. +18 %)', rowItem.delta ?? '', 'text', (v, c) => { rowItem.delta = v; notifyCfg(c, false); }));
        box.appendChild(r2);

        box.appendChild(
          fieldCheckbox('★ Als Analyse-Position hervorheben', !!rowItem.highlight, (checked) => {
            rowItem.highlight = checked;
            notifyCfg(true, false);
          })
        );
        box.appendChild(
          fieldInput('Begründung / Kurznotiz', rowItem.note ?? '', 'text', (v, c) => {
            rowItem.note = v;
            notifyCfg(c, false);
          })
        );
        parentEl.appendChild(box);
      });
      const addSideBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', `+ ${sideLabel}-Position`);
      addSideBtn.type = 'button';
      addSideBtn.addEventListener('click', () => {
        cfg[sideKey].push({ label: `Neue ${sideLabel}-Position`, value: 10, delta: '', highlight: false, note: '', color: defaultColor });
        notifyCfg(true, true);
      });
      parentEl.appendChild(addSideBtn);
    };

    renderBsSide('aktiva', 'Aktiva', '#38bdf8');
    renderBsSide('passiva', 'Passiva', '#34d399');

    parentEl.appendChild(mk('div', 'ed-subsection-title', `Kennzahlen-Streifen (${cfg.ratios.length}, leer = Auto)`));
    const ratioToneOpts = [
      { value: 'neutral', label: 'Neutral' },
      { value: 'blue', label: 'Blau' },
      { value: 'green', label: 'Grün' },
      { value: 'amber', label: 'Amber' },
      { value: 'red', label: 'Rot' },
      { value: 'purple', label: 'Violett' }
    ];
    cfg.ratios.forEach((rt, idx) => {
      if (!rt || typeof rt !== 'object') cfg.ratios[idx] = { label: 'Kennzahl', value: '', tone: 'neutral' };
      const rObj = cfg.ratios[idx];
      const box = mk('div', 'ed-subcard');
      const r1 = mk('div', 'ed-rep-row');
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.placeholder = 'Kennzahl';
      lInp.value = String(rObj.label ?? '');
      lInp.addEventListener('input', () => { rObj.label = lInp.value; notifyCfg(false, false); });
      lInp.addEventListener('change', () => { rObj.label = lInp.value; notifyCfg(true, false); });
      const vInp = document.createElement('input');
      vInp.type = 'text';
      vInp.className = 'ed-input';
      vInp.placeholder = 'Wert';
      vInp.value = String(rObj.value ?? '');
      vInp.addEventListener('input', () => { rObj.value = vInp.value; notifyCfg(false, false); });
      vInp.addEventListener('change', () => { rObj.value = vInp.value; notifyCfg(true, false); });
      const del = iconBtn('×', 'Kennzahl löschen', () => {
        cfg.ratios.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      r1.append(lInp, vInp, del);
      box.appendChild(r1);
      box.appendChild(fieldSelect('Farbe', rObj.tone || 'neutral', ratioToneOpts, (v) => { rObj.tone = v; notifyCfg(true, false); }));
      parentEl.appendChild(box);
    });
    const addRatioBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Kennzahl hinzufügen');
    addRatioBtn.type = 'button';
    addRatioBtn.addEventListener('click', () => {
      cfg.ratios.push({ label: 'EK-Quote', value: '60 %', tone: 'green' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addRatioBtn);
    return;
  }

  if (kind === 'pillars') {
    if (!Array.isArray(cfg.items)) cfg.items = [];
    parentEl.appendChild(
      fieldInput('Überschrift (optional)', cfg.title ?? '', 'text', (v, commit) => {
        cfg.title = v;
        notifyCfg(commit, false);
      })
    );
    parentEl.appendChild(
      fieldSelect('Spalten', String(cfg.columns || 3), [
        { value: '2', label: '2 Spalten' },
        { value: '3', label: '3 Spalten' },
        { value: '4', label: '4 Spalten' }
      ], (v) => {
        cfg.columns = Number(v) || 3;
        notifyCfg(true, false);
      })
    );
    const toneOpts = [
      { value: 'blue', label: 'Blau' },
      { value: 'green', label: 'Grün' },
      { value: 'purple', label: 'Violett' },
      { value: 'amber', label: 'Amber' },
      { value: 'red', label: 'Rot' },
      { value: 'neutral', label: 'Neutral' }
    ];
    cfg.items.forEach((raw, idx) => {
      if (!raw || typeof raw !== 'object') cfg.items[idx] = { num: String(idx + 1).padStart(2, '0'), title: `Maßnahme ${idx + 1}` };
      const it = cfg.items[idx];
      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-subcard-head');
      head.appendChild(mk('span', '', `Karte #${idx + 1}: ${it.title || ''}`));
      const del = iconBtn('×', 'Maßnahme löschen', () => {
        cfg.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      head.appendChild(del);
      box.appendChild(head);

      const r1 = mk('div', 'ed-two-col');
      r1.appendChild(fieldInput('Nummer', it.num ?? String(idx + 1).padStart(2, '0'), 'text', (v, c) => { it.num = v; notifyCfg(c, false); }));
      r1.appendChild(fieldSelect('Farbton', it.tone || 'blue', toneOpts, (v) => { it.tone = v; notifyCfg(true, false); }));
      box.appendChild(r1);

      box.appendChild(fieldInput('Titel', it.title ?? '', 'text', (v, c) => { it.title = v; notifyCfg(c, false); }));
      box.appendChild(fieldInput('Impact-Badge', it.badge ?? '', 'text', (v, c) => { it.badge = v; notifyCfg(c, false); }));
      box.appendChild(fieldTextarea('Begründung (summary)', it.summary ?? '', 2, (v, c) => { it.summary = v; notifyCfg(c, false); }));
      box.appendChild(
        fieldTextarea('Argumente (1 je Zeile)', Array.isArray(it.bullets) ? it.bullets.join('\n') : '', 2, (v, c) => {
          it.bullets = v.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
          notifyCfg(c, false);
        })
      );
      box.appendChild(fieldInput('Erwartete Wirkung (metric)', it.metric ?? '', 'text', (v, c) => { it.metric = v; notifyCfg(c, false); }));
      parentEl.appendChild(box);
    });
    const addPillarBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Maßnahme hinzufügen');
    addPillarBtn.type = 'button';
    addPillarBtn.addEventListener('click', () => {
      const n = cfg.items.length + 1;
      cfg.items.push({
        num: String(n).padStart(2, '0'),
        title: `Maßnahme ${n}`,
        badge: 'Hebel',
        tone: ['blue', 'green', 'purple', 'amber'][(n - 1) % 4],
        summary: 'Kurzbegründung der strategischen Maßnahme.',
        bullets: ['Umsetzungsschritt 1'],
        metric: 'Erwarteter Effekt'
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addPillarBtn);
    return;
  }

  const jsonErr = mk('div', 'ed-hint', '');
  jsonErr.style.color = 'var(--ui-danger, #f87171)';
  jsonErr.style.display = 'none';
  parentEl.appendChild(
    fieldTextarea('Konfiguration (JSON)', JSON.stringify(cfg, null, 2), 6, (v, commit) => {
      if (!commit) return;
      try {
        const parsed = JSON.parse(v);
        jsonErr.style.display = 'none';
        jsonErr.textContent = '';
        Object.keys(cfg).forEach((k) => delete cfg[k]);
        Object.assign(cfg, parsed);
        notifyCfg(true, false);
      } catch (err) {
        jsonErr.textContent = `Ungültiges JSON: ${err?.message || 'Syntaxfehler'}`;
        jsonErr.style.display = 'block';
      }
    })
  );
  parentEl.appendChild(jsonErr);
}

function buildColorValueRows(parentEl, arr, opts) {
  const { nameKey, valKey, colorKey, optionalVal = false, addLabel, defaultItem, notifyCfg } = opts;
  const listWrap = mk('div', 'ed-rep-list');

  arr.forEach((item, idx) => {
    const row = mk('div', 'ed-rep-row');

    const cp = document.createElement('input');
    cp.type = 'color';
    cp.className = 'ed-color-picker ed-cp-sm';
    cp.value = toHexColor(item[colorKey], '#38bdf8');
    cp.addEventListener('input', () => {
      item[colorKey] = cp.value;
      notifyCfg(false, false);
    });
    cp.addEventListener('change', () => {
      item[colorKey] = cp.value;
      notifyCfg(true, false);
    });

    const nInp = document.createElement('input');
    nInp.type = 'text';
    nInp.className = 'ed-input';
    nInp.placeholder = 'Name';
    nInp.value = String(item[nameKey] ?? '');
    nInp.addEventListener('input', () => {
      item[nameKey] = nInp.value;
      notifyCfg(false, false);
    });
    nInp.addEventListener('change', () => {
      item[nameKey] = nInp.value;
      notifyCfg(true, false);
    });

    const vInp = document.createElement('input');
    vInp.type = 'number';
    vInp.className = 'ed-input ed-num-sm';
    vInp.placeholder = 'Wert';
    vInp.value = item[valKey] ?? '';
    vInp.addEventListener('input', () => {
      if (optionalVal && vInp.value === '') delete item[valKey];
      else item[valKey] = Number(vInp.value) || 0;
      notifyCfg(false, false);
    });
    vInp.addEventListener('change', () => {
      if (optionalVal && vInp.value === '') delete item[valKey];
      else item[valKey] = Number(vInp.value) || 0;
      notifyCfg(true, false);
    });

    const del = iconBtn('×', 'Entfernen', () => {
      arr.splice(idx, 1);
      notifyCfg(true, true);
    });
    del.classList.add('danger');

    row.append(cp, nInp, vInp, del);
    listWrap.appendChild(row);
  });

  parentEl.appendChild(listWrap);
  const addBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block', addLabel);
  addBtn.type = 'button';
  addBtn.addEventListener('click', () => {
    arr.push(defaultItem());
    notifyCfg(true, true);
  });
  parentEl.appendChild(addBtn);
}

/* ============================================================================
 * 4. VISUAL TABLE EDITOR
 * ============================================================================ */

function buildVisualTableEditor(parentEl, cfg, notifyCfg) {
  if (!Array.isArray(cfg.headers) || !cfg.headers.length) cfg.headers = ['Spalte 1', 'Spalte 2'];
  if (!Array.isArray(cfg.rows)) cfg.rows = [];

  const colsCount = cfg.headers.length;
  cfg.rows.forEach((r) => {
    while (r.length < colsCount) r.push('');
  });

  const btnBar = mk('div', 'ed-table-toolbar');
  const addColBtn = mk('button', 'ed-btn ed-btn-xs', '+ Spalte');
  addColBtn.type = 'button';
  addColBtn.addEventListener('click', () => {
    cfg.headers.push(`Spalte ${cfg.headers.length + 1}`);
    cfg.rows.forEach((r) => r.push(''));
    notifyCfg(true, true);
  });
  const addRowBtn = mk('button', 'ed-btn ed-btn-xs', '+ Zeile');
  addRowBtn.type = 'button';
  addRowBtn.addEventListener('click', () => {
    cfg.rows.push(cfg.headers.map(() => ''));
    notifyCfg(true, true);
  });
  btnBar.append(addColBtn, addRowBtn);
  parentEl.appendChild(btnBar);

  const tableScroll = mk('div', 'ed-table-scroll');
  const tbl = mk('table', 'ed-vis-table');
  const thead = document.createElement('thead');
  const hRow = document.createElement('tr');

  cfg.headers.forEach((h, ci) => {
    const th = document.createElement('th');
    const wrap = mk('div', 'ed-th-wrap');
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.className = 'ed-input ed-cell-inp';
    inp.value = String(h ?? '');
    inp.addEventListener('input', () => {
      cfg.headers[ci] = inp.value;
      notifyCfg(false, false);
    });
    inp.addEventListener('change', () => {
      cfg.headers[ci] = inp.value;
      notifyCfg(true, false);
    });
    wrap.appendChild(inp);

    if (cfg.headers.length > 1) {
      const rmCol = iconBtn('×', 'Spalte entfernen', () => {
        cfg.headers.splice(ci, 1);
        cfg.rows.forEach((r) => r.splice(ci, 1));
        notifyCfg(true, true);
      });
      rmCol.classList.add('danger');
      wrap.appendChild(rmCol);
    }
    th.appendChild(wrap);
    hRow.appendChild(th);
  });
  const actTh = document.createElement('th');
  actTh.style.width = '28px';
  hRow.appendChild(actTh);
  thead.appendChild(hRow);
  tbl.appendChild(thead);

  const tbody = document.createElement('tbody');
  cfg.rows.forEach((row, ri) => {
    const tr = document.createElement('tr');
    cfg.headers.forEach((_, ci) => {
      const td = document.createElement('td');
      const cell = row[ci];
      const cellText = cell && typeof cell === 'object' ? (cell.html ?? '') : String(cell ?? '');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-input ed-cell-inp';
      inp.value = cellText;
      inp.addEventListener('input', () => {
        if (row[ci] && typeof row[ci] === 'object') row[ci].html = inp.value;
        else row[ci] = inp.value;
        notifyCfg(false, false);
      });
      inp.addEventListener('change', () => {
        if (row[ci] && typeof row[ci] === 'object') row[ci].html = inp.value;
        else row[ci] = inp.value;
        notifyCfg(true, false);
      });
      td.appendChild(inp);
      tr.appendChild(td);
    });

    const actTd = document.createElement('td');
    const rmRow = iconBtn('×', 'Zeile entfernen', () => {
      cfg.rows.splice(ri, 1);
      notifyCfg(true, true);
    });
    rmRow.classList.add('danger');
    actTd.appendChild(rmRow);
    tr.appendChild(actTd);
    tbody.appendChild(tr);
  });
  tbl.appendChild(tbody);
  tableScroll.appendChild(tbl);
  parentEl.appendChild(tableScroll);

  const hlBox = mk('div', 'ed-subcard');
  hlBox.appendChild(mk('div', 'ed-subsection-title', 'Hervorhebung & Status-Badges'));
  const hlRow = mk('div', 'ed-two-col');
  const hlRowField = fieldInput('Zeile hervorheben (0 = 1.)', cfg.highlightRow != null ? String(cfg.highlightRow) : '', 'number', (v, c) => {
    if (v === '') delete cfg.highlightRow;
    else cfg.highlightRow = Math.max(0, Math.floor(Number(v) || 0));
    notifyCfg(c, false);
  });
  const hlRowInp = hlRowField.querySelector('input');
  if (hlRowInp) { hlRowInp.id = 'inp-tbl-hl-row'; hlRowInp.min = '0'; hlRowInp.placeholder = 'aus'; }
  const hlColField = fieldInput('Spalte hervorheben (0 = 1.)', cfg.highlightCol != null ? String(cfg.highlightCol) : '', 'number', (v, c) => {
    if (v === '') delete cfg.highlightCol;
    else cfg.highlightCol = Math.max(0, Math.floor(Number(v) || 0));
    notifyCfg(c, false);
  });
  const hlColInp = hlColField.querySelector('input');
  if (hlColInp) { hlColInp.id = 'inp-tbl-hl-col'; hlColInp.min = '0'; hlColInp.placeholder = 'aus'; }
  hlRow.append(hlRowField, hlColField);
  hlBox.appendChild(hlRow);
  hlBox.appendChild(
    fieldCheckbox('Auto-Delta- & Status-Badges (+12 %, -5 %, ✓, ✗)', !!cfg.autoBadges, (checked) => {
      cfg.autoBadges = checked;
      notifyCfg(true, false);
    })
  );
  hlBox.appendChild(
    fieldCheckbox('Kompaktes Tabellen-Layout', !!cfg.compact, (checked) => {
      cfg.compact = checked;
      notifyCfg(true, false);
    })
  );
  parentEl.appendChild(hlBox);
}

/* ============================================================================
 * 5. VISUAL CHART EDITOR (ALL 11 CHART KINDS)
 * ============================================================================ */

function collectChartParamNames(curKind, cc) {
  const names = new Set(Object.keys(cc?.params || {}));
  if (curKind === 'xyPlot' && Array.isArray(cc?.series)) {
    cc.series.forEach((s) => {
      if (s && (s.mode === 'formula' || typeof s.expr === 'string' || typeof s.formula === 'string')) {
        const chk = validateMathExpr(s.expr ?? s.formula ?? '');
        if (chk.ok) chk.params.forEach((p) => names.add(p));
      }
    });
  }
  if (typeof cc?.paramScale === 'string' && cc.paramScale.trim()) {
    names.add(cc.paramScale.trim());
  }
  if (typeof cc?.valueExpr === 'string' && cc.valueExpr.trim()) {
    const chk = validateMathExpr(cc.valueExpr);
    if (chk.ok) chk.params.filter((p) => p !== 'v' && p !== 'i').forEach((p) => names.add(p));
  }
  return Array.from(names);
}

function buildSuggestedParamDefs(curKind, cc) {
  const names = collectChartParamNames(curKind, cc);
  if (!names.length) {
    return [{ name: curKind === 'xyPlot' ? 'a' : 'faktor', label: curKind === 'xyPlot' ? 'Parameter a' : 'Skalierung', min: 0.2, max: 3, step: 0.1, value: 1 }];
  }
  return names.map((n) => {
    const curVal = Number(cc?.params?.[n]);
    const val = isFinite(curVal) ? curVal : 1;
    return {
      name: n,
      label: n,
      min: val < 0 ? Math.floor(val * 2) - 2 : 0,
      max: Math.max(5, Math.ceil(Math.abs(val) * 3)),
      step: 0.1,
      value: val
    };
  });
}

function renderParamListEditor(parentEl, listRef, notifyCfg) {
  parentEl.appendChild(mk('div', 'ed-subsection-title', `Parameter (${listRef.length})`));
  listRef.forEach((p, idx) => {
    const box = mk('div', 'ed-subcard');
    const hdr = mk('div', 'ed-subcard-head');
    hdr.appendChild(mk('span', 'ed-subcard-title', `${p.label || p.name || 'Param'} (${p.name || 'a'})`));
    const rmBtn = iconBtn('×', 'Parameter löschen', () => {
      listRef.splice(idx, 1);
      notifyCfg(true, true);
    });
    rmBtn.classList.add('danger');
    hdr.appendChild(rmBtn);
    box.appendChild(hdr);

    const row1 = mk('div', 'ed-two-col');
    row1.appendChild(
      fieldInput('Variable', p.name ?? 'a', 'text', (v, c) => {
        p.name = v.trim() || 'a';
        notifyCfg(c, false);
      })
    );
    row1.appendChild(
      fieldInput('Label', p.label ?? p.name ?? 'Parameter', 'text', (v, c) => {
        p.label = v;
        notifyCfg(c, false);
      })
    );
    box.appendChild(row1);

    const row2 = mk('div', 'ed-two-col');
    row2.appendChild(
      fieldInput('Startwert', p.value ?? 1, 'number', (v, c) => {
        p.value = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    row2.appendChild(
      fieldInput('Schritt (step)', p.step ?? 0.1, 'number', (v, c) => {
        const st = Number(v);
        p.step = isFinite(st) && st > 0 ? st : 0.1;
        notifyCfg(c, false);
      })
    );
    box.appendChild(row2);

    const row3 = mk('div', 'ed-two-col');
    row3.appendChild(
      fieldInput('Min', p.min ?? 0, 'number', (v, c) => {
        p.min = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    row3.appendChild(
      fieldInput('Max', p.max ?? 10, 'number', (v, c) => {
        p.max = Number(v) || 10;
        notifyCfg(c, false);
      })
    );
    box.appendChild(row3);
    parentEl.appendChild(box);
  });

  const addBtn = mk('button', 'ed-btn ed-btn-xs', '+ Parameter hinzufügen');
  addBtn.type = 'button';
  addBtn.addEventListener('click', () => {
    const used = new Set(listRef.map((x) => x.name));
    const letters = ['a', 'b', 'c', 'd', 'k', 'm', 'n', 'p', 'q'];
    const nextName = letters.find((l) => !used.has(l)) || `p${listRef.length + 1}`;
    listRef.push({ name: nextName, label: `Parameter ${nextName}`, min: 0, max: 5, step: 0.1, value: 1 });
    notifyCfg(true, true);
  });
  parentEl.appendChild(addBtn);
}

const LINE_WIDTH_OPTIONS = [
  { value: '2', label: 'Fein (2 px)' },
  { value: '3.2', label: 'Standard (3,2 px)' },
  { value: '5', label: 'Kräftig (5 px)' },
  { value: '7', label: 'Extra (7 px)' }
];

function appendLineStyleControls(parentEl, targetObj, notifyCfg, opts = {}) {
  if (!targetObj || typeof targetObj !== 'object') return;
  const curStyle = resolveLineStyle(targetObj);
  const curWNum = Number(targetObj.w ?? targetObj.strokeWidth);
  const curWStr = Number.isFinite(curWNum) && curWNum > 0
    ? (LINE_WIDTH_OPTIONS.find((o) => Math.abs(Number(o.value) - curWNum) < 0.45)?.value || String(curWNum))
    : '3.2';

  const row = mk('div', 'ed-two-col');
  const styleField = fieldSelect(
    opts.styleLabel || 'Linienstil',
    curStyle,
    CHART_LINE_STYLES.map((st) => ({ value: st.id, label: `${st.short} ${st.name}` })),
    (val) => {
      if (val === 'solid') {
        delete targetObj.lineStyle;
        delete targetObj.dashed;
      } else {
        targetObj.lineStyle = val;
        if (val === 'dashed') targetObj.dashed = true;
        else delete targetObj.dashed;
      }
      notifyCfg(true, false);
    }
  );
  styleField.querySelector('select')?.setAttribute('data-line-style', '1');

  const wOpts = LINE_WIDTH_OPTIONS.some((o) => o.value === curWStr)
    ? LINE_WIDTH_OPTIONS
    : [...LINE_WIDTH_OPTIONS, { value: curWStr, label: `${curWStr} px` }];
  const widthField = fieldSelect(
    'Linienstärke',
    curWStr,
    wOpts,
    (val) => {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0) targetObj.w = n;
      notifyCfg(true, false);
    }
  );
  widthField.querySelector('select')?.setAttribute('data-line-width', '1');

  row.append(styleField, widthField);
  parentEl.appendChild(row);

  if (opts.showSmooth) {
    parentEl.appendChild(
      fieldCheckbox('Kurve glätten (smooth)', !!targetObj.smooth, (checked) => {
        targetObj.smooth = checked;
        notifyCfg(true, false);
      })
    );
  }
}

function buildVisualChartEditor(parentEl, cfg, notifyCfg, chartCtx = null) {
  const curKind = cfg.kind || 'bar';
  if (!cfg.cfg || typeof cfg.cfg !== 'object') cfg.cfg = getDefaultChartConfig(curKind);

  const cc = cfg.cfg;

  if (chartCtx?.moduleId && chartCtx?.callbacks?.onOpenChartEditor) {
    const studioBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block ed-btn-accent ed-btn-ico-row ed-chart-open-studio-btn');
    studioBtn.type = 'button';
    studioBtn.style.marginBottom = '8px';
    studioBtn.innerHTML = `${INSPECTOR_ICONS.plotChart}<span>Daten-, CSV- & Plot-Editor öffnen</span>`;
    studioBtn.addEventListener('click', () => {
      chartCtx.callbacks.onOpenChartEditor(chartCtx.moduleId);
    });
    parentEl.appendChild(studioBtn);
  }

  const peerCharts = (chartCtx?.slideModules || []).filter(
    (m) => m && m.kind === 'chart' && m.id && m.id !== chartCtx?.moduleId
  );
  if (peerCharts.length > 0 && typeof chartCtx?.callbacks?.onMergeCharts === 'function') {
    const mergeBox = mk('div', 'ed-chart-merge-box');
    mergeBox.style.cssText = 'display:flex; flex-direction:column; gap:5px; padding:7px 8px; margin-bottom:8px; border-radius:7px; background:#0b1222; border:1px solid #22304d;';
    const mergeLbl = mk('div', 'ed-field-label', '2 Diagramme kombinieren');
    mergeBox.appendChild(mergeLbl);
    let peerSel = null;
    if (peerCharts.length > 1) {
      peerSel = document.createElement('select');
      peerSel.className = 'ed-input';
      peerSel.id = 'sel-merge-peer-chart';
      peerCharts.forEach((pc, pi) => {
        const o = document.createElement('option');
        o.value = pc.id;
        const pKind = CHART_KIND_NAMES[pc.cfg?.kind] || pc.cfg?.kind || 'Diagramm';
        const pTitle = pc.cfg?.cfg?.title ? ` "${pc.cfg.cfg.title}"` : '';
        o.textContent = `Chart #${pi + 1}: ${pKind}${pTitle}`;
        peerSel.appendChild(o);
      });
      mergeBox.appendChild(peerSel);
    }
    const mergeBtn = mk('button', 'ed-btn ed-btn-xs ed-btn-block', '⊕ Zu 1 Kombi-Chart zusammenführen');
    mergeBtn.type = 'button';
    mergeBtn.id = 'btn-merge-chart-combo';
    mergeBtn.addEventListener('click', () => {
      const targetPeerId = peerSel ? peerSel.value : peerCharts[0].id;
      chartCtx.callbacks.onMergeCharts(chartCtx.moduleId, targetPeerId);
    });
    mergeBox.appendChild(mergeBtn);
    parentEl.appendChild(mergeBox);
  }

  parentEl.appendChild(
    fieldSelect(
      'Diagrammtyp',
      curKind,
      CHART_KINDS.map((k) => ({ value: k, label: CHART_KIND_NAMES[k] || k })),
      (nextKind) => {
        cfg.cfg = adaptChartConfig(curKind, cfg.cfg, nextKind);
        cfg.kind = nextKind;
        notifyCfg(true, true);
      }
    )
  );

  const typeMeta = CHART_KIND_META[curKind] || { title: CHART_KIND_NAMES[curKind] || curKind, badge: '' };
  const previewBtn = document.createElement('button');
  previewBtn.type = 'button';
  previewBtn.className = 'ed-chart-type-preview-btn';
  previewBtn.title = 'Visuelle Übersicht aller 17 Diagrammtypen öffnen';
  const miniThumb = createChartMiniThumb(curKind, cfg.cfg || getDefaultChartConfig(curKind));
  if (miniThumb) previewBtn.appendChild(miniThumb);
  const foot = document.createElement('div');
  foot.className = 'ed-chart-type-preview-foot';
  const footTitle = document.createElement('span');
  footTitle.className = 'ed-chart-type-preview-title';
  footTitle.textContent = typeMeta.title + (typeMeta.badge ? ` · ${typeMeta.badge}` : '');
  const footCta = document.createElement('span');
  footCta.className = 'ed-chart-type-preview-cta';
  footCta.textContent = 'Alle 17 Typen...';
  foot.appendChild(footTitle);
  foot.appendChild(footCta);
  previewBtn.appendChild(foot);
  previewBtn.addEventListener('click', () => {
    openChartGalleryModal({
      mode: 'switch',
      currentKind: curKind,
      currentCfg: cfg.cfg || getDefaultChartConfig(curKind),
      onSelect: (nextKind, nextCfg) => {
        cfg.cfg = nextCfg;
        cfg.kind = nextKind;
        notifyCfg(true, true);
      }
    });
  });
  parentEl.appendChild(previewBtn);

  // Datenquelle (Folien-Tabelle live verknuepfen) + CSV-Schnellimport
  const slideTables = (chartCtx?.slideModules || [])
    .map((m, idx) => ({ mod: m, idx }))
    .filter(({ mod }) => mod && (mod.kind || mod.type) === 'table');
  const linkedRef = cc.source && cc.source.type === 'table' ? (cc.source.tableId || '__first__') : '';
  if (slideTables.length > 0 || linkedRef) {
    const tblOpts = [{ value: '', label: 'Manuell / Inline (keine Tabelle)' }];
    slideTables.forEach(({ mod }, ti) => {
      const tCfg = mod.cfg || mod;
      const refVal = tCfg.refId || mod.refId || `__idx_${ti}`;
      const h0 = Array.isArray(tCfg.headers) && tCfg.headers.length ? ` (${tCfg.headers.slice(0, 2).join(', ')})` : '';
      tblOpts.push({ value: refVal, label: `Tabelle ${ti + 1}${h0}` });
    });
    const matchedVal = slideTables.some(({ mod }, ti) => {
      const tCfg = mod.cfg || mod;
      const rv = tCfg.refId || mod.refId || `__idx_${ti}`;
      return rv === linkedRef;
    }) ? linkedRef : '';
    parentEl.appendChild(
      fieldSelect('Datenquelle (Tabelle)', matchedVal, tblOpts, (val) => {
        if (!val) {
          delete cc.source;
          notifyCfg(true, true);
          return;
        }
        let tableId = val;
        if (val.startsWith('__idx_')) {
          const ti = Number(val.slice(6));
          const targetTbl = slideTables[ti]?.mod;
          if (chartCtx?.callbacks?.onEnsureTableRefId && targetTbl) {
            tableId = chartCtx.callbacks.onEnsureTableRefId(targetTbl.id || null, ti) || val;
          } else if (targetTbl) {
            const tCfg = targetTbl.cfg || targetTbl;
            if (!tCfg.refId) tCfg.refId = `tbl-${ti + 1}-${Date.now().toString(36).slice(-4)}`;
            tableId = tCfg.refId;
          }
        }
        cc.source = {
          type: 'table',
          tableId,
          xCol: typeof cc.source?.xCol === 'number' ? cc.source.xCol : 0,
          yCols: Array.isArray(cc.source?.yCols) ? cc.source.yCols : []
        };
        notifyCfg(true, true);
      })
    );
  }

  const csvQuickWrap = mk('div', 'ed-chart-csv-quick');
  const csvToggleBtn = mk('button', 'ed-btn ed-csv-quick-btn');
  csvToggleBtn.type = 'button';
  csvToggleBtn.setAttribute('aria-expanded', 'false');
  csvToggleBtn.title = 'Daten per Copy-Paste aus CSV / Excel oder aus Datei importieren';
  csvToggleBtn.innerHTML =
    `<span class="ed-csv-quick-left"><span class="ed-csv-quick-ico">${INSPECTOR_ICONS.csvTable}</span><span>CSV / Excel schnell einfügen</span></span>`
    + `<span class="ed-csv-quick-right"><span class="ed-csv-quick-badge">CSV · TSV</span>${INSPECTOR_ICONS.chevronDown}</span>`;
  const csvBody = mk('div', 'ed-chart-csv-quick-body');
  csvBody.style.display = 'none';
  const csvTa = document.createElement('textarea');
  csvTa.className = 'ed-input ed-textarea ed-csv-quick-ta';
  csvTa.rows = 4;
  csvTa.placeholder = 'x;y\n0;1,2\n1;3,4\n(Excel-Zellen per Copy-Paste einfügen)';
  const csvActionsRow = mk('div', 'ed-chart-csv-quick-actions');
  const csvApplyBtn = mk('button', 'ed-btn ed-btn-sm ed-primary ed-btn-ico-row');
  csvApplyBtn.type = 'button';
  csvApplyBtn.innerHTML = `${INSPECTOR_ICONS.check}<span>Daten übernehmen</span>`;
  const csvFileBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-ico-row');
  csvFileBtn.type = 'button';
  csvFileBtn.title = 'CSV- oder TSV-Datei von Festplatte laden';
  csvFileBtn.innerHTML = `${INSPECTOR_ICONS.fileUpload}<span>.csv/.tsv</span>`;
  const csvFileInp = document.createElement('input');
  csvFileInp.type = 'file';
  csvFileInp.accept = '.csv,.tsv,.txt,text/csv,text/tab-separated-values';
  csvFileInp.style.display = 'none';
  const csvMsg = mk('div', 'ed-hint');
  csvMsg.style.marginTop = '4px';

  const applyRawCsvQuick = (rawText) => {
    const parsed = parseDelimitedChartData(rawText);
    if (!parsed.rows.length) {
      csvMsg.textContent = 'Keine gültigen Datenzeilen erkannt.';
      return;
    }
    const nextCc = applyTabularDataToChartCfg(curKind, cc, parsed.headers, parsed.rows, {
      preserveFormulas: true,
      setAxisLabels: true
    });
    delete nextCc.source;
    cfg.cfg = nextCc;
    csvMsg.textContent = `${parsed.rows.length} Zeilen übernommen.`;
    notifyCfg(true, true);
  };

  csvToggleBtn.addEventListener('click', () => {
    const isOpen = csvBody.style.display !== 'none';
    const nextOpen = !isOpen;
    csvBody.style.display = nextOpen ? 'block' : 'none';
    if (nextOpen) csvToggleBtn.classList.add('active');
    else csvToggleBtn.classList.remove('active');
    csvToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen) csvTa.focus();
  });
  csvApplyBtn.addEventListener('click', () => applyRawCsvQuick(csvTa.value));
  csvFileBtn.addEventListener('click', () => csvFileInp.click());
  csvFileInp.addEventListener('change', () => {
    const f = csvFileInp.files && csvFileInp.files[0];
    if (!f || typeof FileReader === 'undefined') return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result || '');
      csvTa.value = txt;
      applyRawCsvQuick(txt);
    };
    reader.readAsText(f);
  });

  csvActionsRow.append(csvApplyBtn, csvFileBtn, csvFileInp);
  csvBody.append(csvTa, csvActionsRow, csvMsg);
  csvQuickWrap.append(csvToggleBtn, csvBody);
  parentEl.appendChild(csvQuickWrap);

  const metaRow = mk('div', 'ed-two-col');
  metaRow.appendChild(
    fieldInput('Titel (optional)', cc.title ?? '', 'text', (v, c) => {
      if (v) cc.title = v;
      else delete cc.title;
      notifyCfg(c, false);
    })
  );
  metaRow.appendChild(
    fieldSelect(
      'Zahlenformat',
      cfg.fmt || '',
      [
        { value: '', label: 'Standard' },
        { value: 'k', label: 'Tausender (k)' }
      ],
      (v) => {
        if (v) cfg.fmt = v;
        else delete cfg.fmt;
        notifyCfg(true, false);
      }
    )
  );
  parentEl.appendChild(metaRow);

  const legAnimRow = mk('div', 'ed-two-col');
  const curLegPos = cfg.legendPos || cc.legendPos || (cfg.showLegend === false || cc.showLegend === false ? 'none' : 'bottom');
  const legPosSel = fieldSelect(
    'Legende',
    curLegPos,
    [
      { value: 'bottom', label: 'Unten (Standard)' },
      { value: 'top', label: 'Oben' },
      { value: 'left', label: 'Links' },
      { value: 'right', label: 'Rechts' },
      { value: 'none', label: 'Ausgeblendet' }
    ],
    (v) => {
      if (v === 'bottom') delete cfg.legendPos;
      else cfg.legendPos = v;
      notifyCfg(true, false);
    }
  );
  const legSelEl = legPosSel.querySelector('select');
  if (legSelEl) legSelEl.id = 'inp-chart-legend-pos';
  legAnimRow.appendChild(legPosSel);

  const curAnimVal = cfg.animate === true ? 'on' : (cfg.animate === false ? 'off' : '');
  const animSel = fieldSelect(
    'Animation',
    curAnimVal,
    [
      { value: '', label: 'Standard (Deck)' },
      { value: 'on', label: 'Ein (Sanft)' },
      { value: 'off', label: 'Aus (Sofort)' }
    ],
    (v) => {
      if (v === 'on') cfg.animate = true;
      else if (v === 'off') cfg.animate = false;
      else delete cfg.animate;
      notifyCfg(true, false);
    }
  );
  const animSelEl = animSel.querySelector('select');
  if (animSelEl) animSelEl.id = 'inp-chart-animate';
  legAnimRow.appendChild(animSel);
  parentEl.appendChild(legAnimRow);

  if (typeof chartCtx?.callbacks?.onDetachChartLegend === 'function') {
    const detachBtn = mk('button', 'ed-btn ed-btn-sm', 'Legende frei auf Folie lösen');
    detachBtn.type = 'button';
    detachBtn.id = 'btn-detach-chart-legend';
    detachBtn.style.cssText = 'width:100%;margin:4px 0 8px;';
    detachBtn.addEventListener('click', () => {
      chartCtx.callbacks.onDetachChartLegend(chartCtx.moduleId || chartCtx.itemId || null);
    });
    parentEl.appendChild(detachBtn);
  }

  const curShowVals = cc.showVals === true ? 'on' : (cc.showVals === false ? 'off' : '');
  const showValsRow = mk('div', 'ed-two-col');
  const showValsSel = fieldSelect(
    'Werte-Labels',
    curShowVals,
    [
      { value: '', label: 'Auto (pro Serie)' },
      { value: 'on', label: 'Alle anzeigen' },
      { value: 'off', label: 'Alle ausblenden' }
    ],
    (v) => {
      if (v === 'on') cc.showVals = true;
      else if (v === 'off') cc.showVals = false;
      else delete cc.showVals;
      notifyCfg(true, false);
    }
  );
  const svSelEl = showValsSel.querySelector('select');
  if (svSelEl) svSelEl.id = 'inp-chart-show-vals';
  showValsRow.appendChild(showValsSel);

  const labelPosSel = fieldSelect(
    'Label-Position',
    cc.labelPos || '',
    [
      { value: '', label: 'Auto (kollisionsfrei)' },
      { value: 'above', label: 'Darüber' },
      { value: 'below', label: 'Darunter' },
      { value: 'left', label: 'Links' },
      { value: 'right', label: 'Rechts' },
      { value: 'center', label: 'Auf Punkt' }
    ],
    (v) => {
      if (v) cc.labelPos = v;
      else delete cc.labelPos;
      notifyCfg(true, false);
    }
  );
  const lpSelEl = labelPosSel.querySelector('select');
  if (lpSelEl) lpSelEl.id = 'inp-chart-label-pos';
  showValsRow.appendChild(labelPosSel);
  parentEl.appendChild(showValsRow);

  const hasCustomLabels = (cc.labelOffsets && Object.keys(cc.labelOffsets).length > 0)
    || (cc.hiddenLabels && Object.keys(cc.hiddenLabels).length > 0)
    || (cc.labelPositions && Object.keys(cc.labelPositions).length > 0);
  if (hasCustomLabels) {
    const resetOffBtn = mk('button', 'ed-btn ed-btn-sm', 'Label-Positionen & ausgeblendete zurücksetzen');
    resetOffBtn.type = 'button';
    resetOffBtn.id = 'btn-reset-chart-label-offsets';
    resetOffBtn.style.cssText = 'width:100%;margin:4px 0 6px;';
    resetOffBtn.addEventListener('click', () => {
      delete cc.labelOffsets;
      delete cc.hiddenLabels;
      delete cc.labelPositions;
      notifyCfg(true, true);
    });
    parentEl.appendChild(resetOffBtn);
  }

  const inspPerLabelSeries = Array.isArray(cc.series) && cc.series.length > 0
    ? cc.series
    : (curKind === 'comboBarLine' && (cc.bars || cc.line)
        ? [
            ...(cc.bars ? [{ name: cc.bars.name || 'Balken', values: cc.bars.values || [] }] : []),
            ...(cc.line ? [{ name: cc.line.name || 'Linie', values: cc.line.values || [] }] : [])
          ]
        : (Array.isArray(cc.data) && cc.data.length > 0
            ? [{ name: cc.title || 'Werte', values: cc.data.map((d) => d?.value ?? d?.v ?? 0) }]
            : []));

  if (inspPerLabelSeries.length > 0) {
    const detPerLabel = mk('details', 'ed-details');
    detPerLabel.id = 'det-chart-per-label';
    const sumPerLabel = mk('summary', '', 'Einzelne Zahlen-Labels (Sichtbar / Position)');
    detPerLabel.appendChild(sumPerLabel);
    const cats = Array.isArray(cc.categories) ? cc.categories
      : (Array.isArray(cc.labels) ? cc.labels
        : (Array.isArray(cc.data) ? cc.data.map((d) => d?.label ?? '') : []));
    const posOpts = [
      { value: '', label: 'Standard' },
      { value: 'above', label: 'Darüber' },
      { value: 'below', label: 'Darunter' },
      { value: 'left', label: 'Links' },
      { value: 'right', label: 'Rechts' },
      { value: 'center', label: 'Auf Punkt' }
    ];
    inspPerLabelSeries.forEach((s, si) => {
      const sTitle = mk('div', 'ed-field-lbl', s.name || `Serie ${si + 1}`);
      sTitle.style.cssText = 'margin:6px 0 2px;font-weight:600;';
      detPerLabel.appendChild(sTitle);
      const vals = Array.isArray(s.values) ? s.values : [];
      vals.forEach((v, ci) => {
        const key = `${si}:${ci}`;
        const row = mk('div', 'ed-row');
        row.style.cssText = 'align-items:center;gap:6px;margin-bottom:3px;';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !(cc.hiddenLabels && cc.hiddenLabels[key]);
        cb.title = 'Label anzeigen';
        cb.addEventListener('change', () => {
          if (!cc.hiddenLabels || typeof cc.hiddenLabels !== 'object') cc.hiddenLabels = {};
          if (cb.checked) delete cc.hiddenLabels[key];
          else cc.hiddenLabels[key] = true;
          if (Object.keys(cc.hiddenLabels).length === 0) delete cc.hiddenLabels;
          notifyCfg(true, false);
        });
        const lblText = mk('span', '', `${cats[ci] ?? `#${ci + 1}`}: ${v ?? ''}`);
        lblText.style.cssText = 'flex:1;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        const sel = document.createElement('select');
        sel.className = 'ed-inp';
        sel.style.cssText = 'width:100px;padding:2px 4px;font-size:11px;';
        const curPos = (cc.labelPositions && cc.labelPositions[key]) || '';
        posOpts.forEach((o) => {
          const opt = document.createElement('option');
          opt.value = o.value;
          opt.textContent = o.label;
          if (o.value === curPos) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.addEventListener('change', () => {
          if (!cc.labelPositions || typeof cc.labelPositions !== 'object') cc.labelPositions = {};
          if (sel.value) cc.labelPositions[key] = sel.value;
          else delete cc.labelPositions[key];
          if (Object.keys(cc.labelPositions).length === 0) delete cc.labelPositions;
          notifyCfg(true, false);
        });
        row.appendChild(cb);
        row.appendChild(lblText);
        row.appendChild(sel);
        detPerLabel.appendChild(row);
      });
    });
    parentEl.appendChild(detPerLabel);
  }

  const openPlotDetailsBtn = mk('button', 'ed-btn ed-btn-sm', 'Labels & Details im Plot-Studio...');
  openPlotDetailsBtn.type = 'button';
  openPlotDetailsBtn.id = 'btn-chart-open-details';
  openPlotDetailsBtn.style.cssText = 'width:100%;margin:4px 0 6px;';
  openPlotDetailsBtn.addEventListener('click', () => {
    const cid = chartCtx?.moduleId || chartCtx?.itemId || null;
    if (cid) callbacks.onOpenChartEditor?.(cid, 'details');
  });
  parentEl.appendChild(openPlotDetailsBtn);

  if (curKind === 'bar' || curKind === 'donut' || curKind === 'pie' || curKind === 'line') {
    if (!Array.isArray(cc.data)) cc.data = getDefaultChartConfig(curKind).data;
    if (curKind === 'donut') {
      const cRow = mk('div', 'ed-two-col');
      cRow.appendChild(
        fieldInput('Zentrum-Wert', cc.centerLabel ?? '', 'text', (v, c) => {
          cc.centerLabel = v;
          notifyCfg(c, false);
        })
      );
      cRow.appendChild(
        fieldInput('Zentrum-Label', cc.centerSub ?? '', 'text', (v, c) => {
          cc.centerSub = v;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(cRow);
    }

    if (curKind === 'line') {
      appendLineStyleControls(parentEl, cc, notifyCfg, { showSmooth: true });
    }

    const useColor = curKind === 'donut' || curKind === 'pie' || cc.data.some((d) => d.color);
    const listWrap = mk('div', 'ed-rep-list');
    cc.data.forEach((pt, idx) => {
      const row = mk('div', 'ed-rep-row');
      if (useColor) {
        const cp = document.createElement('input');
        cp.type = 'color';
        cp.className = 'ed-color-picker ed-cp-sm';
        cp.value = toHexColor(pt.color, '#38bdf8');
        cp.addEventListener('input', () => {
          pt.color = cp.value;
          notifyCfg(false, false);
        });
        cp.addEventListener('change', () => {
          pt.color = cp.value;
          notifyCfg(true, false);
        });
        row.appendChild(cp);
      }
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.value = String(pt.label ?? '');
      lInp.addEventListener('input', () => {
        pt.label = lInp.value;
        notifyCfg(false, false);
      });
      lInp.addEventListener('change', () => {
        pt.label = lInp.value;
        notifyCfg(true, false);
      });

      const vInp = document.createElement('input');
      vInp.type = 'number';
      vInp.className = 'ed-input ed-num-sm';
      vInp.value = String(pt.value ?? 0);
      vInp.addEventListener('input', () => {
        pt.value = Number(vInp.value) || 0;
        notifyCfg(false, false);
      });
      vInp.addEventListener('change', () => {
        pt.value = Number(vInp.value) || 0;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Datenpunkt löschen', () => {
        cc.data.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(lInp, vInp, del);
      listWrap.appendChild(row);
    });
    parentEl.appendChild(listWrap);

    const addPt = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Datenpunkt');
    addPt.type = 'button';
    addPt.addEventListener('click', () => {
      cc.data.push({
        label: `Punkt ${cc.data.length + 1}`,
        value: 50,
        ...(useColor ? { color: '#38bdf8' } : {})
      });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addPt);
  } else if (curKind === 'stackedBar' || curKind === 'lineMulti' || curKind === 'groupedBars' || curKind === 'combo' || curKind === 'area' || curKind === 'radar') {
    const catKey = curKind === 'stackedBar' ? 'categories' : (curKind === 'radar' ? 'axes' : 'labels');
    if (!Array.isArray(cc[catKey])) {
      cc[catKey] = cc.axes || cc.categories || cc.labels || ['Q1', 'Q2', 'Q3', 'Q4'];
    }
    if (!Array.isArray(cc.series)) cc.series = [];

    if (curKind === 'lineMulti') {
      const mm = mk('div', 'ed-two-col');
      mm.appendChild(
        fieldInput('Min Y', cc.min ?? 0, 'number', (v, c) => {
          cc.min = Number(v) || 0;
          notifyCfg(c, false);
        })
      );
      mm.appendChild(
        fieldInput('Max Y', cc.max ?? 100, 'number', (v, c) => {
          cc.max = Number(v) || 100;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(mm);
    } else if (curKind === 'groupedBars') {
      parentEl.appendChild(
        fieldInput('Max Y (optional)', cc.max ?? '', 'number', (v, c) => {
          if (v === '') delete cc.max;
          else cc.max = Number(v) || 100;
          notifyCfg(c, false);
        })
      );
    } else if (curKind === 'combo') {
      const uRow = mk('div', 'ed-two-col');
      uRow.appendChild(
        fieldInput('Einheit Links', cc.unitLeft ?? '', 'text', (v, c) => {
          cc.unitLeft = v;
          notifyCfg(c, false);
        })
      );
      uRow.appendChild(
        fieldInput('Einheit Rechts', cc.unitRight ?? '', 'text', (v, c) => {
          cc.unitRight = v;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(uRow);
      const mRow = mk('div', 'ed-two-col');
      mRow.appendChild(
        fieldInput('Max Links (Auto = leer)', cc.maxLeft ?? '', 'number', (v, c) => {
          if (v === '') delete cc.maxLeft;
          else cc.maxLeft = Number(v) || 0;
          notifyCfg(c, false);
        })
      );
      mRow.appendChild(
        fieldInput('Max Rechts (Auto = leer)', cc.maxRight ?? '', 'number', (v, c) => {
          if (v === '') delete cc.maxRight;
          else cc.maxRight = Number(v) || 0;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(mRow);
    } else if (curKind === 'area') {
      parentEl.appendChild(
        fieldInput('Einheit', cc.unit ?? '', 'text', (v, c) => {
          cc.unit = v;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(
        fieldCheckbox('Flächen gestapelt (stacked)', !!cc.stacked, (checked) => {
          cc.stacked = checked;
          notifyCfg(true, false);
        })
      );
      parentEl.appendChild(
        fieldCheckbox('Kurven glätten (smooth)', cc.smooth !== false, (checked) => {
          cc.smooth = checked;
          notifyCfg(true, false);
        })
      );
    } else if (curKind === 'radar') {
      parentEl.appendChild(
        fieldInput('Maximalwert (max)', cc.max ?? 100, 'number', (v, c) => {
          cc.max = Number(v) || 100;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(
        fieldCheckbox('Werte an Eckpunkten anzeigen', !!cc.showVals, (checked) => {
          cc.showVals = checked;
          notifyCfg(true, false);
        })
      );
    }

    const cats = cc[catKey];
    parentEl.appendChild(mk('div', 'ed-subsection-title', 'Kategorien (X-Achse)'));
    const catWrap = mk('div', 'ed-chip-inputs');
    cats.forEach((cat, ci) => {
      const chip = mk('div', 'ed-chip-inp-wrap');
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-input ed-chip-inp';
      inp.value = String(cat);
      inp.addEventListener('input', () => {
        cats[ci] = inp.value;
        notifyCfg(false, false);
      });
      inp.addEventListener('change', () => {
        cats[ci] = inp.value;
        notifyCfg(true, false);
      });
      chip.appendChild(inp);
      if (cats.length > 1) {
        const rm = iconBtn('×', 'Kategorie entfernen', () => {
          cats.splice(ci, 1);
          cc.series.forEach((s) => Array.isArray(s.values) && s.values.splice(ci, 1));
          notifyCfg(true, true);
        });
        rm.classList.add('danger');
        chip.appendChild(rm);
      }
      catWrap.appendChild(chip);
    });
    const addCat = mk('button', 'ed-btn ed-btn-xs', '+ Kat.');
    addCat.type = 'button';
    addCat.addEventListener('click', () => {
      cats.push(`K${cats.length + 1}`);
      cc.series.forEach((s) => {
        if (!Array.isArray(s.values)) s.values = [];
        s.values.push(0);
      });
      notifyCfg(true, true);
    });
    catWrap.appendChild(addCat);
    parentEl.appendChild(catWrap);

    parentEl.appendChild(mk('div', 'ed-subsection-title', 'Datenreihen'));
    cc.series.forEach((s, si) => {
      if (!Array.isArray(s.values)) s.values = [];
      while (s.values.length < cats.length) s.values.push(0);

      const box = mk('div', 'ed-subcard');
      const head = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(s.color, '#38bdf8');
      cp.addEventListener('input', () => {
        s.color = cp.value;
        notifyCfg(false, false);
      });
      cp.addEventListener('change', () => {
        s.color = cp.value;
        notifyCfg(true, false);
      });

      const nameInp = document.createElement('input');
      nameInp.type = 'text';
      nameInp.className = 'ed-input';
      nameInp.value = String(s.name ?? '');
      nameInp.addEventListener('input', () => {
        s.name = nameInp.value;
        notifyCfg(false, false);
      });
      nameInp.addEventListener('change', () => {
        s.name = nameInp.value;
        notifyCfg(true, false);
      });

      const delS = iconBtn('×', 'Serie entfernen', () => {
        cc.series.splice(si, 1);
        notifyCfg(true, true);
      });
      delS.classList.add('danger');
      head.append(cp, nameInp, delS);
      box.appendChild(head);

      if (curKind === 'combo') {
        const layerCfgRow = mk('div', 'ed-two-col');
        layerCfgRow.appendChild(
          fieldSelect('Darstellung', s.type || 'line', [
            { value: 'bar', label: 'Balken' },
            { value: 'stackedBar', label: 'Gestapelte Säule' },
            { value: 'line', label: 'Linie' },
            { value: 'area', label: 'Fläche' },
            { value: 'step', label: 'Stufenlinie' },
            { value: 'scatter', label: 'Punkte' }
          ], (v) => {
            s.type = v;
            notifyCfg(true, true);
          })
        );
        layerCfgRow.appendChild(
          fieldSelect('Y-Achse', s.axis || 'left', [
            { value: 'left', label: 'Links (Haupt)' },
            { value: 'right', label: 'Rechts (Zweit)' }
          ], (v) => {
            s.axis = v;
            notifyCfg(true, false);
          })
        );
        box.appendChild(layerCfgRow);

        const flagsRow = mk('div', 'ed-two-col');
        flagsRow.appendChild(
          fieldCheckbox('Werte anzeigen', s.showVals !== false, (checked) => {
            s.showVals = checked;
            notifyCfg(true, false);
          })
        );
        box.appendChild(flagsRow);
        if (s.type === 'line' || s.type === 'area' || s.type === 'step') {
          appendLineStyleControls(box, s, notifyCfg, {
            showSmooth: s.type === 'line' || s.type === 'area'
          });
        }
      } else if (curKind === 'lineMulti' || curKind === 'area' || curKind === 'radar') {
        appendLineStyleControls(box, s, notifyCfg, {
          showSmooth: curKind === 'lineMulti' || curKind === 'area'
        });
      }

      const valsGrid = mk('div', 'ed-series-vals');
      cats.forEach((cName, ci) => {
        const cell = mk('div', 'ed-series-cell');
        cell.appendChild(mk('span', 'ed-series-clbl', String(cName)));
        const vInp = document.createElement('input');
        vInp.type = 'number';
        vInp.className = 'ed-input ed-pos-inp';
        vInp.value = String(s.values[ci] ?? 0);
        vInp.addEventListener('input', () => {
          s.values[ci] = Number(vInp.value) || 0;
          notifyCfg(false, false);
        });
        vInp.addEventListener('change', () => {
          s.values[ci] = Number(vInp.value) || 0;
          notifyCfg(true, false);
        });
        cell.appendChild(vInp);
        valsGrid.appendChild(cell);
      });
      box.appendChild(valsGrid);
      parentEl.appendChild(box);
    });

    if (curKind === 'combo') {
      const layerBtns = mk('div', 'ed-dist-row');
      layerBtns.style.cssText = 'display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px; margin-top: 4px;';
      [
        { label: '+ Balken', type: 'bar', axis: 'left', color: '#38bdf8' },
        { label: '+ Linie', type: 'line', axis: 'right', color: '#fbbf24' },
        { label: '+ Fläche', type: 'area', axis: 'left', color: '#34d399' }
      ].forEach((preset) => {
        const b = mk('button', 'ed-btn ed-btn-xs ed-combo-add-layer', preset.label);
        b.type = 'button';
        b.dataset.layerType = preset.type;
        b.addEventListener('click', () => {
          cc.series.push({
            name: `Layer ${cc.series.length + 1}`,
            type: preset.type,
            axis: preset.axis,
            color: preset.color,
            showVals: true,
            values: cats.map((_, ci) => 15 + ci * 4)
          });
          notifyCfg(true, true);
        });
        layerBtns.appendChild(b);
      });
      parentEl.appendChild(layerBtns);
    } else {
      const addSeries = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Datenreihe');
      addSeries.type = 'button';
      addSeries.addEventListener('click', () => {
        cc.series.push({
          name: `Serie ${cc.series.length + 1}`,
          values: cats.map(() => 25),
          color: '#c084fc'
        });
        notifyCfg(true, true);
      });
      parentEl.appendChild(addSeries);
    }
  } else if (curKind === 'bubble') {
    if (!Array.isArray(cc.items)) cc.items = cc.points || [];
    const axRow = mk('div', 'ed-two-col');
    axRow.appendChild(fieldInput('X-Achse', cc.xLabel ?? '', 'text', (v, c) => { cc.xLabel = v; notifyCfg(c, false); }));
    axRow.appendChild(fieldInput('Y-Achse', cc.yLabel ?? '', 'text', (v, c) => { cc.yLabel = v; notifyCfg(c, false); }));
    parentEl.appendChild(axRow);
    parentEl.appendChild(
      fieldCheckbox('2x2-Positionierungs-Quadranten anzeigen', !!cc.quadrants, (checked) => {
        if (checked) {
          cc.quadrants = (cc.quadrants && typeof cc.quadrants === 'object')
            ? cc.quadrants
            : { tl: 'Links oben', tr: 'Premium-Führer', bl: 'Preisführer', br: 'Rechts unten' };
        } else {
          cc.quadrants = false;
        }
        notifyCfg(true, true);
      })
    );
    if (cc.quadrants) {
      if (typeof cc.quadrants !== 'object') cc.quadrants = {};
      const qBox = mk('div', 'ed-subcard');
      qBox.appendChild(mk('div', 'ed-subsection-title', 'Quadranten-Labels & Fadenkreuz'));
      const qTop = mk('div', 'ed-two-col');
      qTop.appendChild(fieldInput('Oben links (tl)', cc.quadrants.tl ?? '', 'text', (v, c) => { cc.quadrants.tl = v; notifyCfg(c, false); }));
      qTop.appendChild(fieldInput('Oben rechts (tr)', cc.quadrants.tr ?? '', 'text', (v, c) => { cc.quadrants.tr = v; notifyCfg(c, false); }));
      const qBot = mk('div', 'ed-two-col');
      qBot.appendChild(fieldInput('Unten links (bl)', cc.quadrants.bl ?? '', 'text', (v, c) => { cc.quadrants.bl = v; notifyCfg(c, false); }));
      qBot.appendChild(fieldInput('Unten rechts (br)', cc.quadrants.br ?? '', 'text', (v, c) => { cc.quadrants.br = v; notifyCfg(c, false); }));
      const qMid = mk('div', 'ed-two-col');
      qMid.appendChild(fieldInput('X-Mitte (leer=Auto)', cc.quadrants.xMid ?? '', 'number', (v, c) => {
        if (v === '') delete cc.quadrants.xMid;
        else cc.quadrants.xMid = Number(v);
        notifyCfg(c, false);
      }));
      qMid.appendChild(fieldInput('Y-Mitte (leer=Auto)', cc.quadrants.yMid ?? '', 'number', (v, c) => {
        if (v === '') delete cc.quadrants.yMid;
        else cc.quadrants.yMid = Number(v);
        notifyCfg(c, false);
      }));
      qBox.append(qTop, qBot, qMid);
      parentEl.appendChild(qBox);
    }
    cc.items.forEach((it, idx) => {
      const box = mk('div', 'ed-subcard');
      const r1 = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(it.color, '#38bdf8');
      cp.addEventListener('input', () => { it.color = cp.value; notifyCfg(false, false); });
      cp.addEventListener('change', () => { it.color = cp.value; notifyCfg(true, false); });
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.value = String(it.label ?? '');
      lInp.addEventListener('input', () => { it.label = lInp.value; notifyCfg(false, false); });
      lInp.addEventListener('change', () => { it.label = lInp.value; notifyCfg(true, false); });
      const del = iconBtn('×', 'Blase löschen', () => {
        cc.items.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      r1.append(cp, lInp, del);
      box.appendChild(r1);
      const r2 = mk('div', 'ed-two-col');
      r2.appendChild(fieldInput('X', it.x ?? 0, 'number', (v, c) => { it.x = Number(v) || 0; notifyCfg(c, false); }));
      r2.appendChild(fieldInput('Y', it.y ?? 0, 'number', (v, c) => { it.y = Number(v) || 0; notifyCfg(c, false); }));
      box.appendChild(r2);
      box.appendChild(fieldInput('Größe (size)', it.size ?? 40, 'number', (v, c) => { it.size = Math.max(1, Number(v) || 1); notifyCfg(c, false); }));
      box.appendChild(
        fieldCheckbox('★ Hervorheben (Halo-Ring)', !!it.highlight, (checked) => {
          it.highlight = checked;
          notifyCfg(true, false);
        })
      );
      parentEl.appendChild(box);
    });
    const addBubble = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Blase hinzufügen');
    addBubble.type = 'button';
    addBubble.addEventListener('click', () => {
      cc.items.push({ label: `Punkt ${cc.items.length + 1}`, x: 50, y: 50, size: 50, color: '#38bdf8' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBubble);
  } else if (curKind === 'bullet') {
    if (!Array.isArray(cc.rows)) cc.rows = [];
    parentEl.appendChild(fieldInput('Einheit (unit)', cc.unit ?? '%', 'text', (v, c) => { cc.unit = v; notifyCfg(c, false); }));
    cc.rows.forEach((r, idx) => {
      const box = mk('div', 'ed-subcard');
      const r1 = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(r.color, '#38bdf8');
      cp.addEventListener('input', () => { r.color = cp.value; notifyCfg(false, false); });
      cp.addEventListener('change', () => { r.color = cp.value; notifyCfg(true, false); });
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.value = String(r.label ?? '');
      lInp.addEventListener('input', () => { r.label = lInp.value; notifyCfg(false, false); });
      lInp.addEventListener('change', () => { r.label = lInp.value; notifyCfg(true, false); });
      const del = iconBtn('×', 'KPI löschen', () => {
        cc.rows.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      r1.append(cp, lInp, del);
      box.appendChild(r1);
      const r2 = mk('div', 'ed-two-col');
      r2.appendChild(fieldInput('Ist-Wert', r.value ?? 0, 'number', (v, c) => { r.value = Number(v) || 0; notifyCfg(c, false); }));
      r2.appendChild(fieldInput('Zielwert', r.target ?? 80, 'number', (v, c) => { r.target = Number(v) || 0; notifyCfg(c, false); }));
      box.appendChild(r2);
      const r3 = mk('div', 'ed-two-col');
      r3.appendChild(fieldInput('Maximum', r.max ?? 100, 'number', (v, c) => { r.max = Math.max(1, Number(v) || 100); notifyCfg(c, false); }));
      r3.appendChild(fieldInput('Untertitel', r.sub ?? '', 'text', (v, c) => { r.sub = v; notifyCfg(c, false); }));
      box.appendChild(r3);
      parentEl.appendChild(box);
    });
    const addBullet = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Zielwert-Zeile');
    addBullet.type = 'button';
    addBullet.addEventListener('click', () => {
      cc.rows.push({ label: `KPI ${cc.rows.length + 1}`, sub: '', value: 70, target: 85, max: 100, color: '#38bdf8' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addBullet);
  } else if (curKind === 'comboBarLine') {
    if (!Array.isArray(cc.labels)) cc.labels = ['Q1', 'Q2', 'Q3', 'Q4'];
    if (!cc.bars) cc.bars = { name: 'Balken', values: [100, 120, 110, 140], color: '#38bdf8' };
    if (!cc.line) cc.line = { name: 'Linie', values: [10, 12, 11, 15], color: '#fbbf24' };

    const meta1 = mk('div', 'ed-two-col');
    meta1.appendChild(
      fieldInput('Max Balken', cc.maxBar ?? 200, 'number', (v, c) => {
        cc.maxBar = Number(v) || 200;
        notifyCfg(c, false);
      })
    );
    meta1.appendChild(
      fieldInput('Max Linie', cc.maxLine ?? 30, 'number', (v, c) => {
        cc.maxLine = Number(v) || 30;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(meta1);

    const meta2 = mk('div', 'ed-two-col');
    meta2.appendChild(
      fieldInput('Einheit Balken', cc.unitBar ?? '', 'text', (v, c) => {
        cc.unitBar = v;
        notifyCfg(c, false);
      })
    );
    meta2.appendChild(
      fieldInput('Einheit Linie', cc.unitLine ?? '', 'text', (v, c) => {
        cc.unitLine = v;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(meta2);

    appendLineStyleControls(parentEl, cc.line, notifyCfg, { styleLabel: 'Linienstil (Linie)', showSmooth: true });

    const listWrap = mk('div', 'ed-rep-list');
    cc.labels.forEach((lbl, idx) => {
      const row = mk('div', 'ed-rep-row');
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.value = String(lbl ?? '');
      lInp.addEventListener('input', () => {
        cc.labels[idx] = lInp.value;
        notifyCfg(false, false);
      });
      lInp.addEventListener('change', () => {
        cc.labels[idx] = lInp.value;
        notifyCfg(true, false);
      });

      const bInp = document.createElement('input');
      bInp.type = 'number';
      bInp.className = 'ed-input ed-num-sm';
      bInp.title = 'Balkenwert';
      bInp.value = String(cc.bars.values?.[idx] ?? 0);
      bInp.addEventListener('input', () => {
        cc.bars.values[idx] = Number(bInp.value) || 0;
        notifyCfg(false, false);
      });
      bInp.addEventListener('change', () => {
        cc.bars.values[idx] = Number(bInp.value) || 0;
        notifyCfg(true, false);
      });

      const lnInp = document.createElement('input');
      lnInp.type = 'number';
      lnInp.className = 'ed-input ed-num-sm';
      lnInp.title = 'Linienwert';
      lnInp.value = String(cc.line.values?.[idx] ?? 0);
      lnInp.addEventListener('input', () => {
        cc.line.values[idx] = Number(lnInp.value) || 0;
        notifyCfg(false, false);
      });
      lnInp.addEventListener('change', () => {
        cc.line.values[idx] = Number(lnInp.value) || 0;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Punkt löschen', () => {
        cc.labels.splice(idx, 1);
        cc.bars.values?.splice(idx, 1);
        cc.line.values?.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(lInp, bInp, lnInp, del);
      listWrap.appendChild(row);
    });
    parentEl.appendChild(listWrap);

    const addComboPt = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Periode');
    addComboPt.type = 'button';
    addComboPt.addEventListener('click', () => {
      cc.labels.push(`Q${cc.labels.length + 1}`);
      cc.bars.values.push(100);
      cc.line.values.push(15);
      notifyCfg(true, true);
    });
    parentEl.appendChild(addComboPt);
  } else if (curKind === 'hbars') {
    if (!Array.isArray(cc.rows)) cc.rows = [];
    const mu = mk('div', 'ed-two-col');
    mu.appendChild(
      fieldInput('Maximalwert (max)', cc.max ?? 100, 'number', (v, c) => {
        cc.max = Number(v) || 100;
        notifyCfg(c, false);
      })
    );
    mu.appendChild(
      fieldInput('Einheit (unit)', cc.unit ?? '', 'text', (v, c) => {
        cc.unit = v;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(mu);

    cc.rows.forEach((r, idx) => {
      const box = mk('div', 'ed-subcard');
      const row = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(r.color, '#38bdf8');
      cp.addEventListener('input', () => {
        r.color = cp.value;
        notifyCfg(false, false);
      });
      cp.addEventListener('change', () => {
        r.color = cp.value;
        notifyCfg(true, false);
      });

      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.placeholder = 'Label';
      lInp.value = String(r.label ?? '');
      lInp.addEventListener('input', () => {
        r.label = lInp.value;
        notifyCfg(false, false);
      });
      lInp.addEventListener('change', () => {
        r.label = lInp.value;
        notifyCfg(true, false);
      });

      const vInp = document.createElement('input');
      vInp.type = 'number';
      vInp.className = 'ed-input ed-num-sm';
      vInp.value = String(r.v ?? 0);
      vInp.addEventListener('input', () => {
        r.v = Number(vInp.value) || 0;
        notifyCfg(false, false);
      });
      vInp.addEventListener('change', () => {
        r.v = Number(vInp.value) || 0;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Balken löschen', () => {
        cc.rows.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(cp, lInp, vInp, del);
      box.appendChild(row);

      box.appendChild(
        fieldInput('Untertitel (sub)', r.sub ?? '', 'text', (v, c) => {
          r.sub = v;
          notifyCfg(c, false);
        })
      );
      parentEl.appendChild(box);
    });

    const addRow = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Balken');
    addRow.type = 'button';
    addRow.addEventListener('click', () => {
      cc.rows.push({ label: 'Neuer Balken', sub: '', v: 50, color: '#38bdf8' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addRow);
  } else if (curKind === 'gauge') {
    parentEl.appendChild(
      fieldInput('Bezeichnung (label)', cc.label ?? '', 'text', (v, c) => {
        cc.label = v;
        notifyCfg(c, false);
      })
    );
    const r1 = mk('div', 'ed-two-col');
    r1.appendChild(
      fieldInput('Wert (value)', cc.value ?? 0, 'number', (v, c) => {
        cc.value = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    r1.appendChild(
      fieldInput('Maximum (max)', cc.max ?? 100, 'number', (v, c) => {
        cc.max = Number(v) || 100;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(r1);

    const r2 = mk('div', 'ed-two-col');
    r2.appendChild(
      fieldInput('Einheit (unit)', cc.unit ?? '%', 'text', (v, c) => {
        cc.unit = v;
        notifyCfg(c, false);
      })
    );
    r2.appendChild(
      fieldInput('Dezimalstellen', cc.dec ?? 0, 'number', (v, c) => {
        cc.dec = Number(v) || 0;
        notifyCfg(c, false);
      })
    );
    parentEl.appendChild(r2);
    parentEl.appendChild(
      fieldColor('Farbe', cc.color || '#38bdf8', (v, c) => {
        cc.color = v;
        notifyCfg(c, false);
      })
    );
  } else if (curKind === 'waterfall') {
    if (!Array.isArray(cc.steps)) cc.steps = [];
    cc.steps.forEach((st, idx) => {
      const box = mk('div', 'ed-subcard');
      const row = mk('div', 'ed-rep-row');
      const lInp = document.createElement('input');
      lInp.type = 'text';
      lInp.className = 'ed-input';
      lInp.value = String(st.label ?? '');
      lInp.addEventListener('input', () => {
        st.label = lInp.value;
        notifyCfg(false, false);
      });
      lInp.addEventListener('change', () => {
        st.label = lInp.value;
        notifyCfg(true, false);
      });

      const vInp = document.createElement('input');
      vInp.type = 'number';
      vInp.className = 'ed-input ed-num-sm';
      vInp.value = String(st.v ?? 0);
      vInp.addEventListener('input', () => {
        st.v = Number(vInp.value) || 0;
        notifyCfg(false, false);
      });
      vInp.addEventListener('change', () => {
        st.v = Number(vInp.value) || 0;
        notifyCfg(true, false);
      });

      const sel = document.createElement('select');
      sel.className = 'ed-input ed-sel-sm';
      ['base', 'up', 'down', 'total'].forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = t;
        if ((st.type || 'up') === t) opt.selected = true;
        sel.appendChild(opt);
      });
      sel.addEventListener('change', () => {
        st.type = sel.value;
        notifyCfg(true, false);
      });

      const del = iconBtn('×', 'Schritt löschen', () => {
        cc.steps.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      row.append(lInp, vInp, sel, del);
      box.appendChild(row);
      parentEl.appendChild(box);
    });

    const addStep = mk('button', 'ed-btn ed-btn-sm ed-btn-block', '+ Wasserfall-Schritt');
    addStep.type = 'button';
    addStep.addEventListener('click', () => {
      cc.steps.push({ label: 'Schritt', v: 20, type: 'up' });
      notifyCfg(true, true);
    });
    parentEl.appendChild(addStep);
  } else if (curKind === 'xyPlot') {
    if (!cc.xAxis || typeof cc.xAxis !== 'object') cc.xAxis = { label: 'x', scale: 'linear' };
    if (!cc.yAxis || typeof cc.yAxis !== 'object') cc.yAxis = { label: 'y', scale: 'linear' };
    if (!Array.isArray(cc.series)) cc.series = getDefaultChartConfig('xyPlot').series;
    if (!cc.params || typeof cc.params !== 'object') cc.params = {};

    const axBox = mk('div', 'ed-subcard');
    axBox.appendChild(mk('div', 'ed-subsection-title', 'X- & Y-Achsen'));
    const xRow1 = mk('div', 'ed-two-col');
    xRow1.appendChild(
      fieldInput('X-Achse Titel', cc.xAxis.label ?? '', 'text', (v, c) => {
        cc.xAxis.label = v;
        notifyCfg(c, false);
      })
    );
    xRow1.appendChild(
      fieldInput('Y-Achse Titel', cc.yAxis.label ?? '', 'text', (v, c) => {
        cc.yAxis.label = v;
        notifyCfg(c, false);
      })
    );
    axBox.appendChild(xRow1);

    const xRow2 = mk('div', 'ed-two-col');
    xRow2.appendChild(
      fieldInput('X Min (leer=Auto)', cc.xAxis.min ?? '', 'number', (v, c) => {
        if (v === '') delete cc.xAxis.min;
        else cc.xAxis.min = Number(v);
        notifyCfg(c, false);
      })
    );
    xRow2.appendChild(
      fieldInput('X Max (leer=Auto)', cc.xAxis.max ?? '', 'number', (v, c) => {
        if (v === '') delete cc.xAxis.max;
        else cc.xAxis.max = Number(v);
        notifyCfg(c, false);
      })
    );
    axBox.appendChild(xRow2);

    const yRow2 = mk('div', 'ed-two-col');
    yRow2.appendChild(
      fieldInput('Y Min (leer=Auto)', cc.yAxis.min ?? '', 'number', (v, c) => {
        if (v === '') delete cc.yAxis.min;
        else cc.yAxis.min = Number(v);
        notifyCfg(c, false);
      })
    );
    yRow2.appendChild(
      fieldInput('Y Max (leer=Auto)', cc.yAxis.max ?? '', 'number', (v, c) => {
        if (v === '') delete cc.yAxis.max;
        else cc.yAxis.max = Number(v);
        notifyCfg(c, false);
      })
    );
    axBox.appendChild(yRow2);

    const scaleRow = mk('div', 'ed-two-col');
    scaleRow.appendChild(
      fieldSelect('X-Skala', cc.xAxis.scale || 'linear', [
        { value: 'linear', label: 'Linear' },
        { value: 'log', label: 'Logarithmisch (log10)' }
      ], (v) => {
        cc.xAxis.scale = v;
        notifyCfg(true, false);
      })
    );
    scaleRow.appendChild(
      fieldSelect('Y-Skala', cc.yAxis.scale || 'linear', [
        { value: 'linear', label: 'Linear' },
        { value: 'log', label: 'Logarithmisch (log10)' }
      ], (v) => {
        cc.yAxis.scale = v;
        notifyCfg(true, false);
      })
    );
    axBox.appendChild(scaleRow);
    parentEl.appendChild(axBox);

    const detectedParams = new Set(Object.keys(cc.params));
    parentEl.appendChild(mk('div', 'ed-subsection-title', `Kurven & Datenreihen (${cc.series.length})`));

    cc.series.forEach((s, si) => {
      if (!s || typeof s !== 'object') return;
      const mode = s.mode || (s.expr ? 'formula' : 'scatter');
      const box = mk('div', 'ed-subcard');

      const head = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(s.color, '#38bdf8');
      cp.addEventListener('input', () => {
        s.color = cp.value;
        notifyCfg(false, false);
      });
      cp.addEventListener('change', () => {
        s.color = cp.value;
        notifyCfg(true, false);
      });

      const nameInp = document.createElement('input');
      nameInp.type = 'text';
      nameInp.className = 'ed-input';
      nameInp.value = String(s.name ?? '');
      nameInp.placeholder = 'Serienname';
      nameInp.addEventListener('input', () => {
        s.name = nameInp.value;
        notifyCfg(false, false);
      });
      nameInp.addEventListener('change', () => {
        s.name = nameInp.value;
        notifyCfg(true, false);
      });

      const delS = iconBtn('×', 'Serie entfernen', () => {
        cc.series.splice(si, 1);
        notifyCfg(true, true);
      });
      delS.classList.add('danger');
      head.append(cp, nameInp, delS);
      box.appendChild(head);

      if (curKind === 'combo') {
        const layerCfgRow = mk('div', 'ed-two-col');
        layerCfgRow.appendChild(
          fieldSelect('Darstellung', s.type || 'line', [
            { value: 'bar', label: 'Balken' },
            { value: 'stackedBar', label: 'Gestapelte Säule' },
            { value: 'line', label: 'Linie' },
            { value: 'area', label: 'Fläche' },
            { value: 'step', label: 'Stufenlinie' },
            { value: 'scatter', label: 'Punkte' }
          ], (v) => {
            s.type = v;
            notifyCfg(true, true);
          })
        );
        layerCfgRow.appendChild(
          fieldSelect('Y-Achse', s.axis || 'left', [
            { value: 'left', label: 'Links (Haupt)' },
            { value: 'right', label: 'Rechts (Zweit)' }
          ], (v) => {
            s.axis = v;
            notifyCfg(true, false);
          })
        );
        box.appendChild(layerCfgRow);

        const flagsRow = mk('div', 'ed-two-col');
        flagsRow.appendChild(
          fieldCheckbox('Werte anzeigen', s.showVals !== false, (checked) => {
            s.showVals = checked;
            notifyCfg(true, false);
          })
        );
        box.appendChild(flagsRow);
        if (s.type === 'line' || s.type === 'area' || s.type === 'step') {
          appendLineStyleControls(box, s, notifyCfg, {
            showSmooth: s.type === 'line' || s.type === 'area'
          });
        }
      } else if (curKind === 'lineMulti' || curKind === 'area' || curKind === 'radar') {
        appendLineStyleControls(box, s, notifyCfg, {
          showSmooth: curKind === 'lineMulti' || curKind === 'area'
        });
      }

      box.appendChild(
        fieldSelect('Darstellung', mode, [
          { value: 'formula', label: 'Formel f(x)' },
          { value: 'scatter', label: 'Punktwolke (Scatter)' },
          { value: 'line', label: 'XY-Linie' },
          { value: 'area', label: 'XY-Fläche (Area)' }
        ], (nextMode) => {
          s.mode = nextMode;
          if (nextMode === 'formula' && !s.expr) s.expr = 'sin(x)';
          if (nextMode !== 'formula' && !Array.isArray(s.points)) {
            s.points = [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 3.5 }];
          }
          s.area = nextMode === 'area';
          notifyCfg(true, true);
        })
      );

      if (mode === 'formula') {
        const exprField = mk('div', 'ed-field');
        exprField.appendChild(mk('label', 'ed-label', 'Formel f(x) ='));
        const fInp = document.createElement('input');
        fInp.type = 'text';
        fInp.className = 'ed-input ed-code-ta';
        fInp.value = String(s.expr ?? s.formula ?? '');
        fInp.placeholder = 'z. B. a * sin(b * x) + c';
        const fErr = mk('div', 'ed-json-err');

        const syncExprCheck = (val) => {
          const res = validateMathExpr(val);
          fErr.textContent = res.ok ? '' : res.error;
          if (res.ok) {
            res.params.forEach((pName) => {
              detectedParams.add(pName);
              if (cc.params[pName] == null) cc.params[pName] = 1;
            });
          }
        };
        syncExprCheck(fInp.value);

        fInp.addEventListener('input', () => {
          s.expr = fInp.value;
          delete s.formula;
          syncExprCheck(fInp.value);
          notifyCfg(false, false);
        });
        fInp.addEventListener('change', () => {
          s.expr = fInp.value;
          delete s.formula;
          syncExprCheck(fInp.value);
          notifyCfg(true, true);
        });
        exprField.append(fInp, fErr);
        box.appendChild(exprField);

        box.appendChild(
          fieldCheckbox('Fläche unter Kurve füllen', Boolean(s.area), (checked) => {
            s.area = checked;
            notifyCfg(true, false);
          })
        );
        appendLineStyleControls(box, s, notifyCfg, { showSmooth: false });
      } else {
        if (!Array.isArray(s.points)) s.points = [];
        const optRow = mk('div', 'ed-two-col');
        optRow.appendChild(
          fieldCheckbox('Trendlinie (R²)', Boolean(s.regression), (checked) => {
            s.regression = checked;
            notifyCfg(true, false);
          })
        );
        optRow.appendChild(
          fieldCheckbox('Glätten (Spline)', Boolean(s.smooth), (checked) => {
            s.smooth = checked;
            notifyCfg(true, false);
          })
        );
        box.appendChild(optRow);
        if (mode === 'line' || mode === 'area') {
          appendLineStyleControls(box, s, notifyCfg, { showSmooth: false });
        }

        const ptList = mk('div', 'ed-rep-list');
        s.points.forEach((pt, pi) => {
          const ptRow = mk('div', 'ed-rep-row');
          const xInp = document.createElement('input');
          xInp.type = 'number';
          xInp.step = 'any';
          xInp.className = 'ed-input ed-num-sm';
          xInp.title = 'X-Wert';
          xInp.value = String(pt.x ?? 0);
          xInp.addEventListener('input', () => {
            pt.x = Number(xInp.value) || 0;
            notifyCfg(false, false);
          });
          xInp.addEventListener('change', () => {
            pt.x = Number(xInp.value) || 0;
            notifyCfg(true, false);
          });

          const yInp = document.createElement('input');
          yInp.type = 'number';
          yInp.step = 'any';
          yInp.className = 'ed-input ed-num-sm';
          yInp.title = 'Y-Wert';
          yInp.value = String(pt.y ?? 0);
          yInp.addEventListener('input', () => {
            pt.y = Number(yInp.value) || 0;
            notifyCfg(false, false);
          });
          yInp.addEventListener('change', () => {
            pt.y = Number(yInp.value) || 0;
            notifyCfg(true, false);
          });

          const rmPt = iconBtn('×', 'Punkt löschen', () => {
            s.points.splice(pi, 1);
            notifyCfg(true, true);
          });
          rmPt.classList.add('danger');
          ptRow.append(xInp, yInp, rmPt);
          ptList.appendChild(ptRow);
        });
        box.appendChild(ptList);

        const addPtBtn = mk('button', 'ed-btn ed-btn-xs', '+ Punkt (x, y)');
        addPtBtn.type = 'button';
        addPtBtn.addEventListener('click', () => {
          const lastX = s.points.length ? Number(s.points[s.points.length - 1].x) || 0 : 0;
          s.points.push({ x: lastX + 1, y: Math.round((lastX + 1) * 10) / 10 });
          notifyCfg(true, true);
        });
        box.appendChild(addPtBtn);
      }

      parentEl.appendChild(box);
    });

    const addSeriesRow = mk('div', 'ed-two-col');
    const addFormulaBtn = mk('button', 'ed-btn ed-btn-sm', '+ Formel f(x)');
    addFormulaBtn.type = 'button';
    addFormulaBtn.addEventListener('click', () => {
      cc.series.push({
        name: `f${cc.series.length + 1}(x)`,
        mode: 'formula',
        expr: '0.5 * x',
        color: '#34d399'
      });
      notifyCfg(true, true);
    });
    const addPtsSeriesBtn = mk('button', 'ed-btn ed-btn-sm', '+ Messreihe');
    addPtsSeriesBtn.type = 'button';
    addPtsSeriesBtn.addEventListener('click', () => {
      cc.series.push({
        name: `Reihe ${cc.series.length + 1}`,
        mode: 'scatter',
        color: '#c084fc',
        points: [{ x: 1, y: 1 }, { x: 2, y: 2.5 }, { x: 4, y: 3.1 }]
      });
      notifyCfg(true, true);
    });
    addSeriesRow.append(addFormulaBtn, addPtsSeriesBtn);
    parentEl.appendChild(addSeriesRow);

    const paramNames = Array.from(detectedParams);
    if (paramNames.length) {
      const pBox = mk('div', 'ed-subcard');
      pBox.appendChild(mk('div', 'ed-subsection-title', 'Formel-Parameter'));
      paramNames.forEach((pName) => {
        pBox.appendChild(
          fieldInput(pName, cc.params[pName] ?? 1, 'number', (v, c) => {
            cc.params[pName] = Number(v) || 0;
            notifyCfg(c, false);
          })
        );
      });
      parentEl.appendChild(pBox);
    }
  }

  // Interaktive Slider & Skalierung (Direkt-Slider + Folien-Modul ParamControls)
  const ctrlSec = mk('div', 'ed-subcard');
  ctrlSec.appendChild(mk('div', 'ed-subsection-title', 'Interaktive Regler (Slider)'));
  if (curKind !== 'xyPlot') {
    const exprRow = mk('div', 'ed-two-col');
    exprRow.appendChild(
      fieldInput('Multiplikator-Param', cc.paramScale ?? '', 'text', (v, c) => {
        const s = v.trim();
        if (s) cc.paramScale = s;
        else delete cc.paramScale;
        notifyCfg(c, false);
      }, { placeholder: 'z.B. faktor' })
    );
    exprRow.appendChild(
      fieldInput('Wert-Formel f(v)', cc.valueExpr ?? '', 'text', (v, c) => {
        const s = v.trim();
        if (s) cc.valueExpr = s;
        else delete cc.valueExpr;
        notifyCfg(c, false);
      }, { placeholder: 'z.B. v * faktor' })
    );
    ctrlSec.appendChild(exprRow);
  }

  const hasDirectSliders = Array.isArray(cc.controls) && cc.controls.length > 0 && cc.showControls !== false;
  ctrlSec.appendChild(
    fieldCheckbox('Direkt-Slider unter diesem Chart', hasDirectSliders, (checked) => {
      if (checked) {
        if (!Array.isArray(cc.controls) || !cc.controls.length) {
          cc.controls = buildSuggestedParamDefs(curKind, cc);
          if (curKind !== 'xyPlot' && !cc.paramScale && !cc.valueExpr) {
            cc.paramScale = cc.controls[0].name;
          }
        }
        cc.showControls = true;
      } else {
        cc.showControls = false;
      }
      notifyCfg(true, true);
    })
  );
  if (hasDirectSliders) {
    renderParamListEditor(ctrlSec, cc.controls, notifyCfg);
  }
  if (chartCtx?.callbacks?.onAddParamControlsModule) {
    const addParamModBtn = mk('button', 'ed-btn ed-btn-sm ed-btn-block ed-btn-ico-row ed-chart-add-param-btn');
    addParamModBtn.type = 'button';
    addParamModBtn.style.marginTop = '6px';
    addParamModBtn.innerHTML = `${INSPECTOR_ICONS.sliders}<span>+ Parameter-Regler auf Folie</span>`;
    addParamModBtn.addEventListener('click', () => {
      const defs = buildSuggestedParamDefs(curKind, cc);
      if (curKind !== 'xyPlot' && !cc.paramScale && !cc.valueExpr && defs[0]) {
        cc.paramScale = defs[0].name;
        notifyCfg(true, false);
      }
      chartCtx.callbacks.onAddParamControlsModule(defs, chartCtx.moduleId);
    });
    ctrlSec.appendChild(addParamModBtn);
  }
  parentEl.appendChild(ctrlSec);

  if (!Array.isArray(cfg.legend)) cfg.legend = [];
  parentEl.appendChild(mk('div', 'ed-subsection-title', `Legende (${cfg.legend.length})`));
  const legWrap = mk('div', 'ed-rep-list');
  cfg.legend.forEach((entry, idx) => {
    const colorVal = Array.isArray(entry) ? entry[0] : (entry?.color || '#38bdf8');
    const textVal = Array.isArray(entry) ? entry[1] : (entry?.label || '');
    const row = mk('div', 'ed-rep-row');

    const cp = document.createElement('input');
    cp.type = 'color';
    cp.className = 'ed-color-picker ed-cp-sm';
    cp.value = toHexColor(colorVal, '#38bdf8');
    cp.addEventListener('input', () => {
      cfg.legend[idx] = [cp.value, tInp.value];
      notifyCfg(false, false);
    });
    cp.addEventListener('change', () => {
      cfg.legend[idx] = [cp.value, tInp.value];
      notifyCfg(true, false);
    });

    const tInp = document.createElement('input');
    tInp.type = 'text';
    tInp.className = 'ed-input';
    tInp.value = String(textVal ?? '');
    tInp.placeholder = 'Legendeneintrag';
    tInp.addEventListener('input', () => {
      cfg.legend[idx] = [cp.value, tInp.value];
      notifyCfg(false, false);
    });
    tInp.addEventListener('change', () => {
      cfg.legend[idx] = [cp.value, tInp.value];
      notifyCfg(true, false);
    });

    const del = iconBtn('×', 'Legendeneintrag entfernen', () => {
      cfg.legend.splice(idx, 1);
      notifyCfg(true, true);
    });
    del.classList.add('danger');
    row.append(cp, tInp, del);
    legWrap.appendChild(row);
  });
  parentEl.appendChild(legWrap);
  const addLegBtn = mk('button', 'ed-btn ed-btn-xs', '+ Legendeneintrag');
  addLegBtn.type = 'button';
  addLegBtn.addEventListener('click', () => {
    cfg.legend.push(['#38bdf8', `Reihe ${cfg.legend.length + 1}`]);
    notifyCfg(true, true);
  });
  parentEl.appendChild(addLegBtn);

  const annotChartKinds = new Set(['line', 'lineMulti', 'combo', 'comboBarLine', 'area', 'bar']);
  if (annotChartKinds.has(curKind)) {
    if (!Array.isArray(cc.annotations)) cc.annotations = [];
    parentEl.appendChild(mk('div', 'ed-subsection-title', `Entscheidungs-Pins & Benchmarks (${cc.annotations.length})`));
    cc.annotations.forEach((ann, idx) => {
      if (!ann || typeof ann !== 'object') cc.annotations[idx] = { axis: 'x', at: 'P1', label: 'Meilenstein', color: '#fbbf24' };
      const aObj = cc.annotations[idx];
      const box = mk('div', 'ed-subcard');
      const r1 = mk('div', 'ed-rep-row');
      const cp = document.createElement('input');
      cp.type = 'color';
      cp.className = 'ed-color-picker ed-cp-sm';
      cp.value = toHexColor(aObj.color, '#fbbf24');
      cp.addEventListener('input', () => { aObj.color = cp.value; notifyCfg(false, false); });
      cp.addEventListener('change', () => { aObj.color = cp.value; notifyCfg(true, false); });

      const axSel = document.createElement('select');
      axSel.className = 'ed-input ed-sel-sm';
      [
        ['x', 'Pin (X)'],
        ['y', 'Linie (Y)']
      ].forEach(([val, txt]) => {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = txt;
        if ((aObj.axis || 'x') === val) o.selected = true;
        axSel.appendChild(o);
      });
      axSel.addEventListener('change', () => {
        aObj.axis = axSel.value;
        notifyCfg(true, true);
      });

      const del = iconBtn('×', 'Markierung löschen', () => {
        cc.annotations.splice(idx, 1);
        notifyCfg(true, true);
      });
      del.classList.add('danger');
      r1.append(cp, axSel, del);
      box.appendChild(r1);

      const r2 = mk('div', 'ed-two-col');
      if ((aObj.axis || 'x') === 'x') {
        r2.appendChild(fieldInput('Periode / Index', aObj.at ?? '', 'text', (v, c) => { aObj.at = v; notifyCfg(c, false); }));
      } else {
        r2.appendChild(fieldInput('Y-Wert', aObj.value ?? 0, 'number', (v, c) => { aObj.value = Number(v) || 0; notifyCfg(c, false); }));
      }
      r2.appendChild(fieldInput('Beschriftung', aObj.label ?? '', 'text', (v, c) => { aObj.label = v; notifyCfg(c, false); }));
      box.appendChild(r2);
      parentEl.appendChild(box);
    });
    const annBtns = mk('div', 'ed-btn-row');
    const addXPin = mk('button', 'ed-btn ed-btn-xs', '+ Entscheidungs-Pin (X)');
    addXPin.type = 'button';
    addXPin.addEventListener('click', () => {
      const firstLbl = (cc.labels && cc.labels[Math.min(1, Math.max(0, cc.labels.length - 1))])
        || (cc.categories && cc.categories[0])
        || (cc.data && cc.data[0]?.label)
        || 'P2';
      cc.annotations.push({ axis: 'x', at: String(firstLbl), label: 'Entscheidung', color: '#fbbf24' });
      notifyCfg(true, true);
    });
    const addYLine = mk('button', 'ed-btn ed-btn-xs', '+ Benchmark (Y)');
    addYLine.type = 'button';
    addYLine.addEventListener('click', () => {
      cc.annotations.push({ axis: 'y', value: 50, label: 'Ziel / Schnitt', color: '#34d399' });
      notifyCfg(true, true);
    });
    annBtns.append(addXPin, addYLine);
    parentEl.appendChild(annBtns);
  }

  const advDetails = document.createElement('details');
  advDetails.className = 'ed-details';
  const sum = document.createElement('summary');
  sum.textContent = 'Erweitert: Chart-JSON bearbeiten';
  advDetails.appendChild(sum);
  const rawErr = mk('div', 'ed-json-err');
  const rawTa = document.createElement('textarea');
  rawTa.className = 'ed-textarea ed-code-ta';
  rawTa.rows = 6;
  rawTa.value = JSON.stringify(cfg.cfg, null, 2);
  rawTa.addEventListener('change', () => {
    try {
      const parsed = JSON.parse(rawTa.value);
      cfg.cfg = parsed;
      rawErr.textContent = '';
      notifyCfg(true, true);
    } catch (err) {
      rawErr.textContent = 'Ungültiges JSON: ' + err.message;
    }
  });
  advDetails.append(rawTa, rawErr);
  parentEl.appendChild(advDetails);
}

/* ============================================================================
 * 6. NESTED MODULE EDITOR (panel.modules / grid2.columns[].modules)
 * ============================================================================ */

function buildNestedModulesEditor(parentEl, modulesArr, notifyCfg, chartCtx = null) {
  const listWrap = mk('div', 'ed-nested-list');

  modulesArr.forEach((child, idx) => {
    if (!child || typeof child !== 'object') return;
    if (!child.type && child.kind) {
      const migrated = { type: child.kind, ...deepClone(child.cfg || getDefaultConfig(child.kind)) };
      modulesArr[idx] = migrated;
      child = migrated;
    }
    const childKind = child.type || 'paragraph';

    const det = document.createElement('details');
    det.className = 'ed-nested-item';

    const sum = document.createElement('summary');
    sum.className = 'ed-nested-sum';
    sum.innerHTML =
      `<span class="ed-nested-lbl">${esc(MODULE_ICONS[childKind] || '?')} ${esc(MODULE_NAMES[childKind] || childKind)}</span>`;

    const tools = mk('span', 'ed-outline-tools');
    const up = iconBtn('↑', 'Nach oben', () => {
      if (idx <= 0) return;
      modulesArr.splice(0, modulesArr.length, ...reorderModuleZ(modulesArr, idx, 'backward'));
      notifyCfg(true, true);
    }, idx === 0);
    const dn = iconBtn('↓', 'Nach unten', () => {
      if (idx >= modulesArr.length - 1) return;
      modulesArr.splice(0, modulesArr.length, ...reorderModuleZ(modulesArr, idx, 'forward'));
      notifyCfg(true, true);
    }, idx >= modulesArr.length - 1);
    const rm = iconBtn('×', 'Kindmodul löschen', () => {
      modulesArr.splice(idx, 1);
      notifyCfg(true, true);
    });
    rm.classList.add('danger');
    tools.append(up, dn, rm);
    sum.appendChild(tools);
    det.appendChild(sum);

    const body = mk('div', 'ed-nested-body');
    const notifyChild = (commit = false, rebuild = false) => notifyCfg(commit, rebuild);
    buildModuleCfgEditor(body, childKind, child, notifyChild, chartCtx);
    det.appendChild(body);
    listWrap.appendChild(det);
  });

  parentEl.appendChild(listWrap);

  const addBar = mk('div', 'ed-nested-add');
  const sel = document.createElement('select');
  sel.className = 'ed-input';
  NESTABLE_MODULE_KINDS.forEach((k) => {
    const opt = document.createElement('option');
    opt.value = k;
    opt.textContent = MODULE_NAMES[k] || k;
    sel.appendChild(opt);
  });
  const addBtn = mk('button', 'ed-btn ed-btn-sm', '+ Hinzufügen');
  addBtn.type = 'button';
  addBtn.addEventListener('click', () => {
    const k = sel.value || 'paragraph';
    modulesArr.push({ type: k, ...getDefaultConfig(k) });
    notifyCfg(true, true);
  });
  addBar.append(sel, addBtn);
  parentEl.appendChild(addBar);
}

/* ============================================================================
 * 7. SHARED FORM FIELD HELPERS
 * ============================================================================ */

function section(titleText) {
  const sec = mk('div', 'ed-insp-sec');
  sec.appendChild(mk('div', 'ed-insp-sec-title', titleText));
  return sec;
}

function field(labelText, controlEl) {
  const wrap = mk('div', 'ed-field');
  wrap.appendChild(mk('label', 'ed-field-label', labelText));
  if (controlEl) wrap.appendChild(controlEl);
  return wrap;
}

function fieldInput(labelText, value, type, onChange, opts = null) {
  const wrap = mk('div', 'ed-field');
  wrap.appendChild(mk('label', 'ed-field-label', labelText));
  const inp = document.createElement('input');
  inp.type = type || 'text';
  inp.className = 'ed-input';
  inp.value = String(value ?? '');
  if (opts && opts.placeholder) inp.placeholder = opts.placeholder;
  inp.addEventListener('input', () => onChange(inp.value, false));
  inp.addEventListener('change', () => onChange(inp.value, true));
  wrap.appendChild(inp);
  return wrap;
}

function fieldTextarea(labelText, value, rows, onChange) {
  if (typeof rows === 'function') {
    onChange = rows;
    rows = 3;
  }
  const wrap = mk('div', 'ed-field');
  wrap.appendChild(mk('label', 'ed-field-label', labelText));
  const ta = document.createElement('textarea');
  ta.className = 'ed-textarea';
  ta.rows = rows || 3;
  ta.value = String(value ?? '');
  ta.addEventListener('input', () => onChange(ta.value, false));
  ta.addEventListener('change', () => onChange(ta.value, true));
  wrap.appendChild(ta);
  return wrap;
}

function fieldSelect(labelText, value, options, onChange) {
  const wrap = mk('div', 'ed-field');
  wrap.appendChild(mk('label', 'ed-field-label', labelText));
  const sel = document.createElement('select');
  sel.className = 'ed-input';
  options.forEach((o) => {
    const opt = document.createElement('option');
    const val = Array.isArray(o) ? o[0] : o.value;
    const lbl = Array.isArray(o) ? o[1] : o.label;
    opt.value = val;
    opt.textContent = lbl;
    if (String(value) === String(val)) opt.selected = true;
    sel.appendChild(opt);
  });
  sel.addEventListener('change', () => onChange(sel.value));
  wrap.appendChild(sel);
  return wrap;
}

function fieldCheckbox(labelText, checked, onChange) {
  const wrap = mk('label', 'ed-checkbox-row');
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = !!checked;
  cb.addEventListener('change', () => onChange(cb.checked));
  wrap.append(cb, mk('span', '', labelText));
  return wrap;
}

function fieldColor(labelText, value, onChange) {
  const row = mk('div', 'ed-color-row');
  row.appendChild(mk('label', 'ed-field-label', labelText));
  const controls = mk('div', 'ed-color-controls');
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.className = 'ed-color-picker';
  picker.value = toHexColor(value, '#38bdf8');
  const hex = document.createElement('input');
  hex.type = 'text';
  hex.className = 'ed-input ed-color-hex';
  hex.value = String(value || '#38bdf8');

  picker.addEventListener('input', () => {
    hex.value = picker.value;
    onChange(picker.value, false);
  });
  picker.addEventListener('change', () => {
    hex.value = picker.value;
    onChange(picker.value, true);
  });
  hex.addEventListener('input', () => {
    const val = hex.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) picker.value = val;
    onChange(val, false);
  });
  hex.addEventListener('change', () => onChange(hex.value.trim(), true));

  controls.append(picker, hex);
  row.appendChild(controls);
  return row;
}

/**
 * Rendert das Ebenen-Panel (Layers) in umgekehrter Z-Reihenfolge (vorderste Ebene oben).
 * @param {HTMLElement} container
 * @param {Array<Object>} objects
 * @param {string|null} selectedId
 * @param {Object} callbacks
 */
export function renderLayersPanel(container, objects = [], selectedId = null, callbacks = {}) {
  if (!container) return;
  container.innerHTML = '';
  const list = Array.isArray(objects) ? objects : [];
  if (!list.length) {
    const empty = mk('div', 'ed-empty-hint', 'Keine Module auf dieser Folie.');
    container.appendChild(empty);
    return;
  }

  let draggedId = null;
  const wrap = mk('div', 'ed-layers-list');
  // Top-to-bottom Z-order (frontmost first)
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const o = list[i];
    const origIdx = i;
    const isHidden = Boolean(o.cfg?.hidden);
    const isLocked = Boolean(o.locked);
    const isSelected = o.id === selectedId;
    const row = mk(
      'div',
      `ed-layer-row${isSelected ? ' is-selected' : ''}${isHidden ? ' is-hidden' : ''}${isLocked ? ' is-locked' : ''}`
    );
    row.draggable = true;
    row.dataset.layerId = o.id;
    row.dataset.origIdx = String(origIdx);

    const handle = mk('span', 'ed-layer-handle', '⋮⋮');
    handle.title = 'Ziehen zum Neuordnen';

    const labelText = (o.cfg?.label && String(o.cfg.label).trim())
      || (typeof MODULE_NAMES !== 'undefined' && MODULE_NAMES[o.kind])
      || o.kind
      || 'Modul';
    const labelEl = mk('span', 'ed-layer-label', labelText);
    labelEl.title = 'Doppelklick zum Umbenennen';
    labelEl.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'ed-input ed-layer-rename-inp';
      inp.value = o.cfg?.label || labelText;
      let done = false;
      const finish = (commit) => {
        if (done) return;
        done = true;
        if (commit) {
          callbacks.onRenameLayer?.(o.id, inp.value.trim());
        } else {
          renderLayersPanel(container, objects, selectedId, callbacks);
        }
      };
      inp.addEventListener('keydown', (ke) => {
        if (ke.key === 'Enter') { ke.preventDefault(); finish(true); }
        if (ke.key === 'Escape') { ke.preventDefault(); finish(false); }
      });
      inp.addEventListener('blur', () => finish(true));
      labelEl.replaceWith(inp);
      inp.focus();
      inp.select();
    });

    row.append(handle, labelEl);

    if (o.groupId) {
      const grp = mk('span', 'ed-layer-group-pill', 'Grp');
      grp.title = `Gruppe: ${o.groupId}`;
      row.appendChild(grp);
    }

    const eyeBtn = mk('button', `ed-layer-btn ed-layer-eye${isHidden ? ' active' : ''}`, isHidden ? '🙈' : '👁');
    eyeBtn.type = 'button';
    eyeBtn.title = isHidden ? 'Ebene einblenden' : 'Ebene ausblenden';
    eyeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleHidden?.(o.id, !isHidden);
    });

    const lockBtn = mk('button', `ed-layer-btn${isLocked ? ' active' : ''}`, isLocked ? '🔒' : '🔓');
    lockBtn.type = 'button';
    lockBtn.title = isLocked ? 'Entsperren' : 'Sperren';
    lockBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      callbacks.onToggleLock?.(o.id, !isLocked);
    });

    row.append(eyeBtn, lockBtn);

    row.addEventListener('click', () => {
      callbacks.onSelectLayer?.(o.id);
    });

    row.addEventListener('dragstart', (e) => {
      draggedId = o.id;
      row.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', o.id);
      }
    });
    row.addEventListener('dragend', () => {
      draggedId = null;
      row.classList.remove('is-dragging');
      wrap.querySelectorAll('.is-drag-over').forEach((el) => el.classList.remove('is-drag-over'));
    });
    row.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (draggedId && draggedId !== o.id) row.classList.add('is-drag-over');
    });
    row.addEventListener('dragleave', () => {
      row.classList.remove('is-drag-over');
    });
    row.addEventListener('drop', (e) => {
      e.preventDefault();
      row.classList.remove('is-drag-over');
      const srcId = draggedId || e.dataTransfer?.getData('text/plain');
      if (srcId && srcId !== o.id) {
        callbacks.onReorderLayer?.(srcId, origIdx);
      }
    });

    wrap.appendChild(row);
  }
  container.appendChild(wrap);
}
