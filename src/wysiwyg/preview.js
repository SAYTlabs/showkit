/**
 * @file preview.js: Real ShowKit Live Preview (Split-Screen & Fullscreen Modal)
 * using `renderModule()` from `../modules.js`, theme application from `../style.js`,
 * hybrid `_editor`/flow positioning, and toggleable Markdown view.
 */

import { renderModule, buildAgendaItemsFromTopics } from '../modules.js';
import { applyTheme } from '../style.js';
import { renderNotesMarkdown, renderMasterLayer, renderTopicTagContent, resolveTopicTagMode, resolveSlideSpeaker } from '../dom.js';
import { STAGE_WIDTH, STAGE_HEIGHT } from './defaults.js';

const PREVIEW_W = 1280;
const PREVIEW_H = 720;

function esc(str) {
  return String(str ?? '').replace(/[<>&"]/g, (ch) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;'
  }[ch]));
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Flattens all slides in `spec.topics` into a linear list with topic metadata.
 * @param {Object} spec
 * @returns {Array<{ ti: number, si: number, topic: Object, slide: Object }>}
 */
export function flattenSlides(spec) {
  const out = [];
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  topics.forEach((topic, ti) => {
    (Array.isArray(topic?.slides) ? topic.slides : []).forEach((slide, si) => {
      out.push({ ti, si, topic, slide });
    });
  });
  return out;
}

/**
 * Computes the 0-based global slide index for (topicIdx, slideIdx).
 * @param {Object} spec
 * @param {number} topicIdx
 * @param {number} slideIdx
 * @returns {number}
 */
export function getGlobalSlideIndex(spec, topicIdx, slideIdx) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  let idx = 0;
  for (let i = 0; i < topicIdx && i < topics.length; i++) {
    idx += (topics[i]?.slides?.length || 0);
  }
  return idx + Math.max(0, slideIdx | 0);
}

/**
 * Converts an entire Deck-Spec into clean Markdown.
 * @param {Object} spec
 * @returns {string}
 */
export function specToMarkdown(spec) {
  const lines = [`# ${stripHtml(spec?.brand) || 'Präsentation'}`, ''];
  const moduleToMd = (m, indent = '') => {
    if (!m || !m.type) return;
    if (m.type === 'heading') {
      lines.push(`${indent}${'#'.repeat(Math.min(4, Math.max(1, m.level || 2)))} ${m.text || ''}`, '');
    } else if (m.type === 'paragraph' || m.type === 'foot') {
      lines.push(`${indent}${m.type === 'foot' ? '*Hinweis:* ' : ''}${stripHtml(m.html)}`, '');
    } else if (m.type === 'list') {
      (m.items || []).forEach((it, idx) => {
        lines.push(`${indent}${m.ordered ? (idx + 1) + '.' : '-'} ${stripHtml(it)}`);
      });
      lines.push('');
    } else if (m.type === 'kpiCards') {
      (m.items || []).forEach((it) => {
        const val = it.valueText ?? `${it.value ?? 0}${it.unit ? ' ' + it.unit : ''}`;
        lines.push(`${indent}- **${it.label || 'KPI'}**: ${val}`);
      });
      lines.push('');
    } else if (m.type === 'chart') {
      lines.push(`${indent}> Diagramm (${m.kind || 'bar'}): ${m.cfg?.title || m.cfg?.label || ''}`.trim(), '');
    } else if (m.type === 'table') {
      const hdrs = m.headers || [];
      if (hdrs.length) {
        lines.push(`${indent}| ${hdrs.join(' | ')} |`);
        lines.push(`${indent}| ${hdrs.map(() => '---').join(' | ')} |`);
        (m.rows || []).forEach((r) => lines.push(`${indent}| ${(r || []).join(' | ')} |`));
        lines.push('');
      }
    } else if (m.type === 'panel') {
      lines.push(`${indent}**${m.title || 'Panel'}**`, '');
      (m.modules || []).forEach((c) => moduleToMd(c, indent + '  '));
    } else if (m.type === 'grid2') {
      (m.columns || []).forEach((col, ci) => {
        lines.push(`${indent}**${col.title || `Spalte ${ci + 1}`}**`, '');
        (col.modules || []).forEach((c) => moduleToMd(c, indent + '  '));
      });
    } else if (m.type === 'stackRow') {
      const parts = (m.parts || m.items || []).map((p) => `${p.nm || ''}: ${p.v ?? 0}`).join(', ');
      lines.push(`${indent}- **${m.name || m.label || 'Stapelzeile'}**: ${parts}`, '');
    } else if (m.type === 'staircase') {
      lines.push(`${indent}**${m.title || 'Treppe'}**`);
      (m.steps || []).forEach((s) => {
        const lbl = Array.isArray(s) ? s[0] : (s?.title || s?.label || '');
        const val = Array.isArray(s) ? s[1] : (s?.value ?? 0);
        lines.push(`${indent}- ${lbl}: ${val}`);
      });
      lines.push('');
    } else if (m.type === 'stackCol' || m.type === 'stackLegend') {
      const segs = (m.segs || m.items || []).map((s) => `${s.n || s.label || ''}${s.v != null ? ' (' + s.v + ')' : ''}`).join(', ');
      lines.push(`${indent}- ${m.type}: ${segs}`, '');
    } else if (m.type === 'image') {
      const alt = m.alt || 'Bild';
      const cap = m.caption ? ` *(${m.caption})*` : '';
      lines.push(`${indent}![${alt}](${m.src || ''})${cap}`, '');
    } else if (m.type === 'paramControls') {
      const pTxt = (m.params || []).map((p) => `${p.name}=${p.value}`).join(', ');
      lines.push(`${indent}- **${m.title || 'Parameter'}:** ${pTxt}`, '');
    } else if (m.type === 'code') {
      const lang = m.lang || 'js';
      if (m.title) lines.push(`${indent}**${m.title}**`);
      lines.push(`${indent}\`\`\`${lang}`, ...(String(m.code || '').split('\n').map((l) => `${indent}${l}`)), `${indent}\`\`\``, '');
    } else if (m.type === 'timeline') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      (m.steps || []).forEach((s) => {
        lines.push(`${indent}- ${s?.date ? '[' + s.date + '] ' : ''}**${s?.title || ''}**${s?.desc ? ' - ' + s.desc : ''}`);
      });
      lines.push('');
    } else if (m.type === 'qr') {
      lines.push(`${indent}QR-Code: [${m.label || m.url}](${m.url || ''})`, '');
    } else if (m.type === 'quote') {
      lines.push(`${indent}> "${m.text || ''}"`);
      if (m.author || m.role) lines.push(`${indent}> - ${[m.author, m.role].filter(Boolean).join(', ')}`);
      lines.push('');
    } else if (m.type === 'callout') {
      lines.push(`${indent}> **${m.title || (m.variant || 'info').toUpperCase()}**: ${m.text || ''}`, '');
    } else if (m.type === 'compare') {
      lines.push(`${indent}**${m.leftTitle || 'Links'}**`);
      (m.leftItems || []).forEach((it) => lines.push(`${indent}- ${it}`));
      lines.push(`${indent}**${m.rightTitle || 'Rechts'}**`);
      (m.rightItems || []).forEach((it) => lines.push(`${indent}- ${it}`));
      lines.push('');
    } else if (m.type === 'agenda') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      const agRows = m.mode === 'auto' && Array.isArray(spec?.topics) && spec.topics.length
        ? buildAgendaItemsFromTopics(spec.topics, m.includeSlides !== false)
        : (m.items || []).filter((it) => it && !it.hidden);
      agRows.forEach((it, idx) => {
        lines.push(`${indent}${idx + 1}. **${it.title || ''}**${it.meta ? ' (' + it.meta + ')' : ''}${it.detail ? ' - ' + it.detail : ''}`);
      });
      lines.push('');
    } else if (m.type === 'pricing') {
      (m.tiers || []).forEach((t) => {
        lines.push(`${indent}**${t.name || 'Paket'}** (${t.price || ''} ${t.period || ''})`);
        (t.features || []).forEach((f) => lines.push(`${indent}- ${f}`));
      });
      lines.push('');
    } else if (m.type === 'funnel') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      (m.steps || []).forEach((s) => {
        lines.push(`${indent}- **${s.label || ''}**: ${s.value ?? 0}${s.unit ? ' ' + s.unit : ''}`);
      });
      lines.push('');
    } else if (m.type === 'tags') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      const tTxt = (m.items || []).map((it) => (it && typeof it === 'object' ? (it.label + (it.sub ? ` (${it.sub})` : '')) : String(it))).join(', ');
      lines.push(`${indent}${tTxt}`, '');
    } else if (m.type === 'diagram') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      if (m.dsl) lines.push(`${indent}\`\`\`\n${indent}${m.dsl}\n${indent}\`\`\``, '');
      else lines.push(`${indent}[Diagramm: ${(m.nodes || []).map((n) => n.label || n.id).join(' -> ')}]`, '');
    } else if (m.type === 'formula') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      const eqTxt = m.numerator && m.denominator
        ? `${m.lhs ? m.lhs + ' = ' : ''}(${m.numerator}) / (${m.denominator})${m.suffix ? ' ' + m.suffix : ''}${m.result ? ' ' + m.result : ''}`
        : String(m.expr || '');
      lines.push(`${indent}\`${eqTxt}\``, '');
    } else if (m.type === 'matrix') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      (m.quadrants || []).forEach((q) => lines.push(`${indent}- **${q.title || ''}**: ${(q.items || []).join(', ')}`));
      lines.push('');
    } else if (m.type === 'balanceSheet') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      lines.push(`${indent}- Aktiva: ${(m.aktiva || []).map((a) => `${a.label} (${a.value})`).join(', ')}`);
      lines.push(`${indent}- Passiva: ${(m.passiva || []).map((p) => `${p.label} (${p.value})`).join(', ')}`, '');
    } else if (m.type === 'pillars') {
      if (m.title) lines.push(`${indent}**${m.title}**`);
      (m.items || []).forEach((p, idx) => lines.push(`${indent}${idx + 1}. **${p.title || ''}**${p.metric ? ' (' + p.metric + ')' : ''}`));
      lines.push('');
    } else {
      const label = m.title || m.label || m.text || m.code || m.url || m.type;
      lines.push(`${indent}[${m.type}: ${stripHtml(String(label || ''))}]`, '');
    }
  };

  (spec?.topics || []).forEach((topic, ti) => {
    lines.push(`## ${topic.name || `Thema ${ti + 1}`}`, '');
    (topic.slides || []).forEach((slide, si) => {
      lines.push(`### Folie ${si + 1}: ${slide.title || 'Ohne Titel'}`, '');
      (slide.modules || []).forEach((m) => moduleToMd(m));
      if (slide.notes && String(slide.notes).trim()) {
        lines.push(`> **Sprechernotizen:** ${String(slide.notes).trim()}`, '');
      }
    });
  });
  return lines.join('\n');
}

function safeRenderModule(mod, ctx = null) {
  try {
    return renderModule(mod, ctx);
  } catch (err) {
    const fallback = document.createElement('div');
    fallback.className = 'panel';
    fallback.style.borderColor = '#f87171';
    fallback.style.color = '#f87171';
    fallback.style.padding = '10px';
    fallback.style.fontSize = '13px';
    fallback.textContent = `Modul-Vorschau (${mod?.type || '?'}): ${err.message}`;
    return fallback;
  }
}

function buildSlideSectionDom(spec, topicIdx, slideIdx, compact = false) {
  const topics = Array.isArray(spec?.topics) ? spec.topics : [];
  const topic = topics[topicIdx] || topics[0];
  const slide = topic?.slides?.[slideIdx] || topic?.slides?.[0];
  if (!slide) return null;

  const modules = Array.isArray(slide.modules) ? slide.modules : [];
  const isCanvas = slide.layout === 'canvas' || (
    slide.layout !== 'flow' &&
    modules.some((m) => m && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number')
  );

  const sec = document.createElement('section');
  sec.className = 'slide active' + (slide.centered ? ' title-slide' : '') + (isCanvas ? ' canvas-slide' : '');
  sec.dataset.topicTagMode = resolveTopicTagMode(spec?.master);
  if (compact && !isCanvas) sec.style.padding = '24px 32px';

  const fit = document.createElement('div');
  fit.className = 'slide-fit';

  const tag = document.createElement('div');
  tag.className = 'topic-tag';
  renderTopicTagContent(tag, topicIdx, Math.max(1, topics.length), topic?.name || 'Thema');
  if (compact && isCanvas) {
    tag.style.fontSize = slide.centered ? '9px' : '8.5px';
  }

  const h1 = document.createElement('h1');
  h1.textContent = slide.title || 'Ohne Titel';
  if (compact) {
    if (isCanvas) {
      h1.style.fontSize = slide.centered ? '38px' : '22px';
    } else if (!slide.centered) {
      h1.style.fontSize = '22px';
      h1.style.marginBottom = '10px';
    }
  }

  const body = document.createElement('div');
  body.className = 'slide-body';

  if (isCanvas) {
    const minSafeY = slide.centered ? 120 : 54;
    let minEdY = Infinity;
    modules.forEach((m) => {
      if (m && m._editor && typeof m._editor.y === 'number') {
        if (m._editor.y < minEdY) minEdY = m._editor.y;
      }
    });
    const shiftY = Number.isFinite(minEdY) && minEdY < minSafeY ? (minSafeY - minEdY) : 0;

    const stage = document.createElement('div');
    stage.className = 'wysiwyg-stage-runtime';
    const previewCtx = { slideSpec: slide, modules, bodyEl: stage, topics, topicIdx, slideIdx };
    modules.forEach((m) => {
      const node = safeRenderModule(m, previewCtx);
      if (m && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number') {
        const effY = Math.min(STAGE_HEIGHT - 28, Math.round(m._editor.y + shiftY));
        const wrap = document.createElement('div');
        wrap.className = 'wysiwyg-module-runtime';
        wrap.style.left = ((m._editor.x / STAGE_WIDTH) * 100).toFixed(4) + '%';
        wrap.style.top = ((effY / STAGE_HEIGHT) * 100).toFixed(4) + '%';
        wrap.style.width = (((m._editor.w || 400) / STAGE_WIDTH) * 100).toFixed(4) + '%';
        wrap.style.minHeight = (((m._editor.h || 100) / STAGE_HEIGHT) * 100).toFixed(4) + '%';
        wrap.appendChild(node);
        stage.appendChild(wrap);
      } else {
        stage.appendChild(node);
      }
    });
    body.appendChild(stage);
  } else {
    const previewCtx = { slideSpec: slide, modules, bodyEl: body, topics, topicIdx, slideIdx };
    modules.forEach((m) => {
      body.appendChild(safeRenderModule(m, previewCtx));
    });
  }

  fit.appendChild(tag);
  fit.appendChild(h1);
  fit.appendChild(body);
  sec.appendChild(fit);
  const sp = resolveSlideSpeaker(topic, slide);
  if (spec?.master || sp.name) {
    let totalSlides = 0;
    let slideNum = 1;
    let pos = 0;
    topics.forEach((t, tIdx) => {
      (t?.slides || []).forEach((_, sIdx) => {
        pos += 1;
        totalSlides += 1;
        if (tIdx === topicIdx && sIdx === slideIdx) slideNum = pos;
      });
    });
    const mLayer = renderMasterLayer(spec?.master || {}, {
      slideNum,
      totalSlides: Math.max(1, totalSlides),
      isTitleSlide: Boolean(slide.centered),
      speaker: sp.name,
      speakerColor: sp.color,
      footerText: slide.footerText ?? slide.footer,
      hideFooter: Boolean(slide.hideFooter)
    });
    if (mLayer) sec.appendChild(mLayer);
  }
  return sec;
}

/**
 * Renders a real ShowKit DOM+SVG slide scaled cleanly into `hostEl`.
 * @param {HTMLElement} hostEl
 * @param {Object} spec
 * @param {number} topicIdx
 * @param {number} slideIdx
 */
function applySlidePreviewMeta(el, slide) {
  if (!el || !slide) return;
  if (slide.designStyle) el.dataset.designStyle = slide.designStyle;
  const bg = slide.background;
  if (!bg || typeof bg !== 'object') return;
  if (bg.color) el.style.backgroundColor = bg.color;
  const img = bg.image || bg.src || bg.url;
  if (img) {
    el.style.backgroundImage = `url("${String(img).replace(/"/g, '\\"')}")`;
    el.style.backgroundSize = bg.size || bg.fit || 'cover';
    el.style.backgroundPosition = bg.position || 'center';
    el.style.backgroundRepeat = 'no-repeat';
  }
  const overlay = bg.overlayColor || bg.overlay;
  if (overlay) {
    const ov = document.createElement('div');
    ov.className = 'wysiwyg-bg-overlay';
    ov.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:0;';
    ov.style.background = overlay;
    if (Number.isFinite(Number(bg.overlayOpacity))) ov.style.opacity = String(bg.overlayOpacity);
    el.insertBefore(ov, el.firstChild);
  }
}

export function renderSlideIntoContainer(hostEl, spec, topicIdx, slideIdx) {
  try { hostEl._ro?.disconnect?.(); } catch (_) {}
  hostEl._ro = null;
  hostEl.innerHTML = '';
  const sec = buildSlideSectionDom(spec, topicIdx, slideIdx, false);
  if (!sec) {
    const empty = document.createElement('div');
    empty.style.padding = '24px';
    empty.style.color = 'var(--mut, #93a4bf)';
    empty.textContent = 'Keine Folie vorhanden.';
    hostEl.appendChild(empty);
    return;
  }

  const scaler = document.createElement('div');
  scaler.className = 'wysiwyg-preview-scaler';

  const stageWrap = document.createElement('div');
  stageWrap.className = 'wysiwyg-preview-host';
  stageWrap.style.width = PREVIEW_W + 'px';
  stageWrap.style.height = PREVIEW_H + 'px';
  if (spec?.theme) applyTheme(stageWrap, spec.theme);
  const slideObj = spec?.topics?.[topicIdx]?.slides?.[slideIdx];
  applySlidePreviewMeta(stageWrap, slideObj);

  stageWrap.appendChild(sec);
  scaler.appendChild(stageWrap);
  hostEl.appendChild(scaler);

  const applyScale = () => {
    const cleanFs = typeof hostEl.closest === 'function' && Boolean(hostEl.closest('.ed-modal-fs-clean'));
    const pad = cleanFs ? 0 : 24;
    const cap = cleanFs ? 3.0 : 1.2;
    const cw = Number.isFinite(hostEl.clientWidth) ? hostEl.clientWidth : PREVIEW_W;
    const ch = Number.isFinite(hostEl.clientHeight) ? hostEl.clientHeight : PREVIEW_H;
    const availW = Math.max(240, cw - pad);
    const availH = Math.max(160, ch - pad);
    const s = Math.min(availW / PREVIEW_W, availH / PREVIEW_H, cap);
    scaler.style.width = Math.round(PREVIEW_W * s) + 'px';
    scaler.style.height = Math.round(PREVIEW_H * s) + 'px';
    stageWrap.style.transform = `scale(${s.toFixed(4)})`;
    stageWrap.style.transformOrigin = '0 0';
  };

  requestAnimationFrame(applyScale);
  if (typeof ResizeObserver !== 'undefined') {
    if (hostEl._ro && typeof hostEl._ro.disconnect === 'function') hostEl._ro.disconnect();
    const ro = new ResizeObserver(applyScale);
    ro.observe(hostEl);
    scaler._ro = ro;
    hostEl._ro = ro;
  }
}

/**
 * Renders a compact 16:9 ShowKit live miniature thumbnail (960x540 scaled via CSS transform)
 * into a slide filmstrip container.
 * @param {HTMLElement} container
 * @param {Object} spec
 * @param {number} topicIdx
 * @param {number} slideIdx
 */
export function renderSlideMiniPreview(container, spec, topicIdx, slideIdx) {
  if (!container) return;
  if (container._miniRo) {
    container._miniRo.disconnect();
    container._miniRo = null;
  }
  container.innerHTML = '';

  const sec = buildSlideSectionDom(spec, topicIdx, slideIdx, true);
  if (!sec) return;

  if (!container.style.position) container.style.position = 'relative';
  container.style.overflow = 'hidden';

  const host = document.createElement('div');
  host.className = 'wysiwyg-preview-host wysiwyg-mini-host';
  host.style.width = STAGE_WIDTH + 'px';
  host.style.height = STAGE_HEIGHT + 'px';
  host.style.position = 'absolute';
  host.style.left = '0';
  host.style.top = '0';
  host.style.transformOrigin = 'top left';
  host.style.pointerEvents = 'none';
  if (spec?.theme) applyTheme(host, spec.theme);
  const miniSlide = spec?.topics?.[topicIdx]?.slides?.[slideIdx];
  applySlidePreviewMeta(host, miniSlide);

  host.appendChild(sec);
  container.appendChild(host);

  const applyMiniScale = () => {
    const cw = Number.isFinite(container.clientWidth) && container.clientWidth > 0 ? container.clientWidth : 196;
    const s = Math.max(0.05, cw / STAGE_WIDTH);
    host.style.transform = `scale(${s.toFixed(4)})`;
  };

  applyMiniScale();
  requestAnimationFrame(applyMiniScale);
  if (typeof ResizeObserver !== 'undefined') {
    if (container._miniRo && typeof container._miniRo.disconnect === 'function') container._miniRo.disconnect();
    const ro = new ResizeObserver(applyMiniScale);
    ro.observe(container);
    container._miniRo = ro;
  }
}

/**
 * Creates the preview controller managing `#split-preview-panel` and `#preview-modal`.
 */
export function createPreviewController(opts = {}) {
  const getSpec = opts.getSpec;
  const getCurrentIndices = opts.getCurrentIndices;
  const onPresent = opts.onPresent || ((globalIdx) => { window.location.href = `/?s=${globalIdx}`; });
  const onToast = opts.onToast || (() => {});

  let splitPanelEl = null;
  let splitOpen = false;
  let splitTab = 'live'; // 'live' | 'markdown'

  let modalEl = null;
  let modalOpen = false;
  let modalTab = 'live'; // 'live' | 'presenter' | 'markdown'
  let modalGlobalIdx = 0;
  let presenterNotesFontSize = 15;
  let timerSeconds = 0;
  let timerRunning = false;
  let timerIntervalId = null;
  let modalCleanFs = false;
  let fsDirect = false;
  let fsRequestInFlight = false;
  let fsCancelledWhilePending = false;
  let presBc = null;
  let fsListenerAttached = false;

  function ensurePresBc() {
    if (presBc || typeof BroadcastChannel !== 'function') return presBc;
    try {
      presBc = new BroadcastChannel('showkit-presenter-sync');
    } catch (_) { presBc = null; }
    return presBc;
  }

  function broadcastModalSlide() {
    if (!presBc) return;
    const flat = flattenSlides(getSpec());
    const item = flat[modalGlobalIdx];
    if (!item) return;
    try { presBc.postMessage({ type: 'go', t: item.ti, r: item.si, sender: 'studio-preview' }); } catch (_) {}
  }

  function formatTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updatePresenterTimerDom() {
    if (!modalEl) return;
    const tEl = modalEl.querySelector('#presenter-timer');
    if (tEl) tEl.textContent = formatTimer(timerSeconds);
    const clkEl = modalEl.querySelector('#presenter-wall-clock');
    if (clkEl) {
      const now = new Date();
      clkEl.textContent = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    }
    const btnToggle = modalEl.querySelector('#presenter-timer-toggle');
    if (btnToggle) btnToggle.textContent = timerRunning ? '⏸ Pause' : '▶ Start';
  }

  function ensureTimerInterval() {
    if (timerIntervalId) return;
    timerIntervalId = setInterval(() => {
      if (timerRunning) timerSeconds += 1;
      if (modalOpen && modalTab === 'presenter') updatePresenterTimerDom();
    }, 1000);
  }

  function stopTimerInterval() {
    if (timerIntervalId) {
      clearInterval(timerIntervalId);
      timerIntervalId = null;
    }
  }

  function renderSplitBody() {
    if (!splitPanelEl) return;
    const body = splitPanelEl.querySelector('.ed-split-body');
    if (!body) return;
    const prevScaler = body.querySelector('.wysiwyg-preview-scaler');
    if (prevScaler && prevScaler._ro) prevScaler._ro.disconnect();

    splitPanelEl.querySelectorAll('.ed-split-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === splitTab);
    });

    const spec = getSpec();
    if (splitTab === 'markdown') {
      body.innerHTML = '';
      const bar = document.createElement('div');
      bar.className = 'ed-md-actions';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ed-btn';
      copyBtn.textContent = 'Markdown kopieren';
      copyBtn.addEventListener('click', () => {
        const md = specToMarkdown(spec);
        navigator.clipboard?.writeText(md).then(() => onToast('Markdown kopiert ✓')).catch(() => onToast('Zwischenablage nicht verfügbar', true));
      });
      bar.appendChild(copyBtn);
      const pre = document.createElement('pre');
      pre.className = 'ed-md-pre';
      pre.textContent = specToMarkdown(spec);
      body.appendChild(bar);
      body.appendChild(pre);
    } else {
      const { ti, si } = getCurrentIndices();
      renderSlideIntoContainer(body, spec, ti, si);
    }
  }

  function renderModalBody() {
    if (!modalEl) return;
    const spec = getSpec();
    const flat = flattenSlides(spec);
    const total = flat.length;
    if (modalGlobalIdx >= total) modalGlobalIdx = Math.max(0, total - 1);
    if (modalGlobalIdx < 0) modalGlobalIdx = 0;

    const counter = modalEl.querySelector('#preview-counter');
    if (counter) counter.textContent = total ? `${modalGlobalIdx + 1} / ${total}` : '0 / 0';

    modalEl.querySelectorAll('.ed-modal-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === modalTab);
    });

    const stageArea = modalEl.querySelector('.ed-modal-stage');
    if (!stageArea) return;
    const prevScaler = stageArea.querySelector('.wysiwyg-preview-scaler');
    if (prevScaler && prevScaler._ro) prevScaler._ro.disconnect();

    if (modalTab === 'markdown') {
      stageArea.innerHTML = '';
      const wrap = document.createElement('div');
      wrap.className = 'ed-md-modal-wrap';
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'ed-btn';
      copyBtn.textContent = 'Markdown kopieren';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(specToMarkdown(spec)).then(() => onToast('Markdown kopiert ✓')).catch(() => onToast('Zwischenablage nicht verfügbar', true));
      });
      const pre = document.createElement('pre');
      pre.className = 'ed-md-pre';
      pre.textContent = specToMarkdown(spec);
      wrap.appendChild(copyBtn);
      wrap.appendChild(pre);
      stageArea.appendChild(wrap);
    } else if (modalTab === 'presenter') {
      ensureTimerInterval();
      stageArea.innerHTML = '';
      const curItem = flat[modalGlobalIdx];
      const nextItem = flat[modalGlobalIdx + 1] || null;

      const presWrap = document.createElement('div');
      presWrap.className = 'ed-presenter-view';

      const mainCol = document.createElement('div');
      mainCol.className = 'ed-presenter-main';
      const curHeader = document.createElement('div');
      curHeader.className = 'ed-presenter-label';
      curHeader.textContent = curItem
        ? `Aktuelle Folie (${modalGlobalIdx + 1}/${total}): ${curItem.slide?.title || 'Ohne Titel'}`
        : 'Keine Folie';
      const curHost = document.createElement('div');
      curHost.className = 'ed-presenter-current-host';
      if (curItem) renderSlideIntoContainer(curHost, spec, curItem.ti, curItem.si);
      mainCol.append(curHeader, curHost);

      const sideCol = document.createElement('div');
      sideCol.className = 'ed-presenter-sidebar';

      // Timer & Clock Bar
      const clockBar = document.createElement('div');
      clockBar.className = 'ed-presenter-clock-bar';
      const timerDisplay = document.createElement('span');
      timerDisplay.id = 'presenter-timer';
      timerDisplay.className = 'ed-presenter-timer';
      timerDisplay.textContent = formatTimer(timerSeconds);

      const btnToggle = document.createElement('button');
      btnToggle.type = 'button';
      btnToggle.id = 'presenter-timer-toggle';
      btnToggle.className = 'ed-btn ed-btn-xs';
      btnToggle.textContent = timerRunning ? '⏸ Pause' : '▶ Start';
      btnToggle.addEventListener('click', () => {
        timerRunning = !timerRunning;
        updatePresenterTimerDom();
      });

      const btnReset = document.createElement('button');
      btnReset.type = 'button';
      btnReset.id = 'presenter-timer-reset';
      btnReset.className = 'ed-btn ed-btn-xs';
      btnReset.textContent = '↺ Reset';
      btnReset.addEventListener('click', () => {
        timerSeconds = 0;
        updatePresenterTimerDom();
      });

      const wallClock = document.createElement('span');
      wallClock.id = 'presenter-wall-clock';
      wallClock.className = 'ed-presenter-wall-clock';
      wallClock.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

      const audienceBtn = document.createElement('button');
      audienceBtn.type = 'button';
      audienceBtn.id = 'btn-presenter-audience';
      audienceBtn.className = 'ed-btn ed-btn-xs';
      audienceBtn.title = 'Synchronisiertes Vollbildfenster für Beamer/Zweitbildschirm öffnen';
      audienceBtn.textContent = '🖥 Beamer';
      audienceBtn.addEventListener('click', () => {
        try {
          ensurePresBc();
          window.open(`/?s=${modalGlobalIdx}&fs=1&sync=1`, 'showkit_audience', 'noopener');
        } catch (_) {}
      });

      clockBar.append(timerDisplay, btnToggle, btnReset, audienceBtn, wallClock);
      sideCol.appendChild(clockBar);

      // Next Slide Preview Card
      const nextCard = document.createElement('div');
      nextCard.className = 'ed-presenter-next-card';
      const nextLbl = document.createElement('div');
      nextLbl.className = 'ed-presenter-label';
      nextLbl.textContent = nextItem
        ? `Nächste Folie: ${nextItem.slide?.title || 'Ohne Titel'}`
        : 'Nächste Folie: Ende der Präsentation';
      const nextThumb = document.createElement('div');
      nextThumb.className = 'ed-presenter-next-thumb';
      if (nextItem) {
        renderSlideMiniPreview(nextThumb, spec, nextItem.ti, nextItem.si);
        nextCard.style.cursor = 'pointer';
        nextCard.title = 'Klicken für nächste Folie';
        nextCard.addEventListener('click', () => stepModal(1));
      } else {
        nextThumb.innerHTML = '<div style="padding:18px;color:#64748b;font-size:12px;text-align:center">Letzte Folie erreicht</div>';
      }
      nextCard.append(nextLbl, nextThumb);
      sideCol.appendChild(nextCard);

      // Speaker Notes Teleprompter Card
      const notesCard = document.createElement('div');
      notesCard.className = 'ed-presenter-notes-card';
      const notesHead = document.createElement('div');
      notesHead.className = 'ed-presenter-notes-head';
      const notesTitle = document.createElement('span');
      notesTitle.className = 'ed-presenter-label';
      notesTitle.textContent = '📝 Sprechernotizen';

      const fontCtrls = document.createElement('div');
      fontCtrls.style.cssText = 'display:flex;gap:4px;';
      const fontDownBtn = document.createElement('button');
      fontDownBtn.type = 'button';
      fontDownBtn.className = 'ed-btn ed-btn-xs';
      fontDownBtn.textContent = 'A−';
      const fontUpBtn = document.createElement('button');
      fontUpBtn.type = 'button';
      fontUpBtn.className = 'ed-btn ed-btn-xs';
      fontUpBtn.textContent = 'A+';
      fontCtrls.append(fontDownBtn, fontUpBtn);
      notesHead.append(notesTitle, fontCtrls);

      const notesBody = document.createElement('div');
      notesBody.id = 'presenter-notes-body';
      notesBody.className = 'ed-presenter-notes-body md-notes-rendered';
      notesBody.style.fontSize = presenterNotesFontSize + 'px';
      const rawNotes = curItem?.slide?.notes ? String(curItem.slide.notes).trim() : '';
      if (rawNotes) {
        notesBody.innerHTML = renderNotesMarkdown(rawNotes);
      } else {
        notesBody.classList.add('empty');
        notesBody.textContent = 'Keine Sprechernotizen für diese Folie hinterlegt. (Unten im Notiz-Dock unter der Folie oder rechts im Inspektor im Markdown-Format bearbeitbar)';
      }

      fontDownBtn.addEventListener('click', () => {
        presenterNotesFontSize = Math.max(12, presenterNotesFontSize - 2);
        notesBody.style.fontSize = presenterNotesFontSize + 'px';
      });
      fontUpBtn.addEventListener('click', () => {
        presenterNotesFontSize = Math.min(28, presenterNotesFontSize + 2);
        notesBody.style.fontSize = presenterNotesFontSize + 'px';
      });

      notesCard.append(notesHead, notesBody);
      sideCol.appendChild(notesCard);

      presWrap.append(mainCol, sideCol);
      stageArea.appendChild(presWrap);
    } else if (flat[modalGlobalIdx]) {
      const item = flat[modalGlobalIdx];
      renderSlideIntoContainer(stageArea, spec, item.ti, item.si);
    } else {
      stageArea.innerHTML = '<div style="padding:24px;color:#93a4bf">Keine Folien im Deck.</div>';
    }
  }

  function mount(splitContainerEl, modalHostEl) {
    splitPanelEl = splitContainerEl;
    splitPanelEl.id = 'split-preview-panel';
    splitPanelEl.style.display = 'none';
    splitPanelEl.innerHTML = `
      <div class="ed-split-header">
        <span class="ed-split-title">Live-Vorschau</span>
        <div class="ed-split-tabs">
          <button type="button" class="ed-btn ed-split-tab active" data-mode="live">Live-Folie</button>
          <button type="button" class="ed-btn ed-split-tab" data-mode="markdown">Markdown</button>
        </div>
        <button type="button" class="ed-btn ed-split-close" title="Split-Vorschau schließen (P)">✕</button>
      </div>
      <div class="ed-split-body"></div>
    `;
    splitPanelEl.querySelectorAll('.ed-split-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        splitTab = btn.dataset.mode;
        renderSplitBody();
      });
    });
    splitPanelEl.querySelector('.ed-split-close').addEventListener('click', () => setSplitOpen(false));

    modalEl = modalHostEl;
    modalEl.id = 'preview-modal';
    modalEl.style.display = 'none';
    modalEl.innerHTML = `
      <div class="ed-modal-topbar">
        <div class="ed-modal-nav">
          <button type="button" id="preview-prev" class="ed-btn">← Zurück</button>
          <span id="preview-counter">1 / 1</span>
          <button type="button" id="preview-next" class="ed-btn">Weiter →</button>
        </div>
        <div class="ed-modal-modes">
          <button type="button" class="ed-btn ed-modal-tab active" data-mode="live">Live-Folie</button>
          <button type="button" class="ed-btn ed-modal-tab" data-mode="presenter">🎙 Referentenansicht</button>
          <button type="button" class="ed-btn ed-modal-tab" data-mode="markdown">Markdown</button>
          <button type="button" id="preview-fs-btn" class="ed-btn" title="Vollbildmodus ohne Leisten (Taste F)">⛶ Vollbild</button>
          <button type="button" id="btn-modal-present" class="ed-btn ed-primary">Präsentieren</button>
        </div>
        <button type="button" id="preview-close" class="ed-btn">✕ Schließen</button>
      </div>
      <div class="ed-modal-stage"></div>
    `;
    modalEl.querySelector('#preview-close').addEventListener('click', closeModal);
    modalEl.querySelector('#preview-prev').addEventListener('click', () => stepModal(-1));
    modalEl.querySelector('#preview-next').addEventListener('click', () => stepModal(1));
    modalEl.querySelector('#preview-fs-btn').addEventListener('click', () => toggleFullscreen());
    modalEl.querySelector('#btn-modal-present').addEventListener('click', () => onPresent(modalGlobalIdx));
    modalEl.querySelectorAll('.ed-modal-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        modalTab = btn.dataset.mode;
        renderModalBody();
      });
    });

    if (!fsListenerAttached && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      fsListenerAttached = true;
      document.addEventListener('fullscreenchange', () => {
        if (!modalEl) return;
        const isBrowserFs = document.fullscreenElement === modalEl;
        if (isBrowserFs) {
          if (fsCancelledWhilePending) {
            fsCancelledWhilePending = false;
            fsRequestInFlight = false;
            if (typeof document.exitFullscreen === 'function') {
              try {
                const p = document.exitFullscreen();
                if (p && typeof p.catch === 'function') p.catch(() => {});
              } catch (_) {}
            }
            return;
          }
          fsRequestInFlight = false;
          modalCleanFs = true;
          modalEl.classList.add('ed-modal-fs-clean');
          if (modalOpen) renderModalBody();
        } else {
          fsRequestInFlight = false;
          fsCancelledWhilePending = false;
          if (modalCleanFs) {
            modalCleanFs = false;
            modalEl.classList.remove('ed-modal-fs-clean');
            if (fsDirect) {
              fsDirect = false;
              closeModal();
            } else if (modalOpen) {
              renderModalBody();
            }
          }
        }
      });
    }
  }

  function setSplitOpen(open) {
    splitOpen = !!open;
    if (splitPanelEl) splitPanelEl.style.display = splitOpen ? 'flex' : 'none';
    if (splitOpen) renderSplitBody();
  }

  function toggleSplit() {
    setSplitOpen(!splitOpen);
    return splitOpen;
  }

  function setFullscreen(on, fromDirect = false) {
    if (!modalEl) return false;
    const next = Boolean(on);
    modalCleanFs = next;
    modalEl.classList.toggle('ed-modal-fs-clean', next);
    const fsBtn = modalEl.querySelector('#preview-fs-btn');
    if (fsBtn) fsBtn.classList.toggle('active', next);

    if (next) {
      fsCancelledWhilePending = false;
      if (modalTab !== 'live') modalTab = 'live';
      if (typeof document !== 'undefined' && document.fullscreenElement !== modalEl && typeof modalEl.requestFullscreen === 'function') {
        try {
          fsRequestInFlight = true;
          const p = modalEl.requestFullscreen();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              fsRequestInFlight = false;
              if (!modalCleanFs && document.fullscreenElement === modalEl && typeof document.exitFullscreen === 'function') {
                try {
                  const ep = document.exitFullscreen();
                  if (ep && typeof ep.catch === 'function') ep.catch(() => {});
                } catch (_) {}
              }
            }).catch(() => { fsRequestInFlight = false; });
          } else {
            fsRequestInFlight = false;
          }
        } catch (_) { fsRequestInFlight = false; }
      }
      if (modalOpen) renderModalBody();
    } else {
      const wasInFlight = fsRequestInFlight;
      fsRequestInFlight = false;
      if (typeof document !== 'undefined' && document.fullscreenElement === modalEl && typeof document.exitFullscreen === 'function') {
        fsCancelledWhilePending = false;
        try {
          const p = document.exitFullscreen();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (_) {}
      } else if (wasInFlight) {
        fsCancelledWhilePending = true;
      }
      if (fromDirect || fsDirect) {
        fsDirect = false;
        closeModal();
      } else if (modalOpen) {
        renderModalBody();
      }
    }
    return modalCleanFs;
  }

  function toggleFullscreen() {
    if (!modalOpen) return false;
    return setFullscreen(!modalCleanFs, false);
  }

  function openFullscreen() {
    fsDirect = true;
    openModal('live');
    setFullscreen(true, true);
  }

  function openModal(initialMode = 'live') {
    const spec = getSpec();
    const { ti, si } = getCurrentIndices();
    modalGlobalIdx = getGlobalSlideIndex(spec, ti, si);
    modalTab = initialMode;
    if (initialMode === 'presenter') {
      ensurePresBc();
      if (!timerRunning && timerSeconds === 0) timerRunning = true;
    }
    modalOpen = true;
    if (modalEl) modalEl.style.display = 'flex';
    renderModalBody();
    broadcastModalSlide();
  }

  function closeModal() {
    modalOpen = false;
    modalCleanFs = false;
    fsDirect = false;
    stopTimerInterval();
    if (modalEl) {
      modalEl.classList.remove('ed-modal-fs-clean');
      modalEl.style.display = 'none';
    }
    if (typeof document !== 'undefined' && modalEl && document.fullscreenElement === modalEl && typeof document.exitFullscreen === 'function') {
      try {
        const p = document.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }
    if (presBc && typeof presBc.close === 'function') {
      try { presBc.close(); } catch (_) {}
      presBc = null;
    }
  }

  function stepModal(delta) {
    const total = flattenSlides(getSpec()).length;
    if (!total) return;
    modalGlobalIdx = Math.max(0, Math.min(total - 1, modalGlobalIdx + delta));
    renderModalBody();
    broadcastModalSlide();
  }

  function refresh() {
    if (splitOpen) renderSplitBody();
    if (modalOpen) renderModalBody();
  }

  return {
    mount,
    setSplitOpen,
    toggleSplit,
    isSplitOpen: () => splitOpen,
    openModal,
    openFullscreen,
    setFullscreen,
    toggleFullscreen,
    isFullscreen: () => modalCleanFs,
    setModalTab: (mode) => {
      modalTab = mode;
      if (modalOpen) renderModalBody();
    },
    closeModal,
    stepModal,
    isModalOpen: () => modalOpen,
    refresh
  };
}
