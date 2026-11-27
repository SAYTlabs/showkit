/**
 * @file spec.js: Deck-Spec (JSON) auf die Engine rendern und pruefen.
 *
 * Schema:
 * {
 *   brand?: string, menuTitle?: string, fitDelay?: number, theme?: {k: v},
 *   topics: [ { name: string, slides: [ {
 *     title: string, centered?: bool, menuTitle?: string, countUp?: bool,
 *     modules: [ {type: string, ...} ]   // Typen siehe modules.js
 *   } ] } ]
 * }
 */

import { createShow } from './engine.js';
import { countUp } from './components.js';
import { renderModule, moduleKinds, getModule } from './modules.js';
import { THEME_DESIGN_STYLES, THEME_HEADER_STYLES, MODULE_VARIANTS } from './style.js';
import { el } from './dom.js';

/**
 * Prueft eine Deck-Spec und sammelt alle Fehler (mit Pfadangabe).
 * @param {Object} spec
 * @returns {string[]} Liste der Fehlermeldungen (leer = ok)
 */
export function validateSpec(spec) {
  const errors = [];
  const kinds = new Set(moduleKinds());

  const add = (path, msg) => errors.push(path + ': ' + msg);
  const checkModules = (list, path) => {
    if (!Array.isArray(list)) { add(path, 'modules muss ein Array sein'); return false; }
    let ok = true;
    list.forEach((m, i) => {
      const mp = path + '[' + i + ']';
      if (!m || typeof m.type !== 'string') {
        add(mp, 'Modul ohne type-Feld');
        ok = false;
        return;
      }
      if (!kinds.has(m.type)) {
        add(mp, 'Unbekannter Modul-Typ "' + m.type + '"');
        ok = false;
        return;
      }
      const def = getModule(m.type);
      if (def && typeof def.validate === 'function') {
        const modErrs = def.validate(m, mp);
        if (Array.isArray(modErrs) && modErrs.length) {
          modErrs.forEach((e) => errors.push(e));
          ok = false;
        }
      }
      if (m.step !== undefined) {
        if (typeof m.step !== 'number' || !Number.isInteger(m.step) || m.step < 0) {
          add(mp + '.step', 'step muss eine nicht-negative Ganzzahl sein');
          ok = false;
        }
      }
      if (m.variant !== undefined) {
        const allowed = MODULE_VARIANTS && MODULE_VARIANTS[m.type];
        const validVariant = typeof m.variant === 'string' && (
          m.variant === 'auto' ||
          (Array.isArray(allowed) && allowed.some((v) => (typeof v === 'string' ? v : v && v.id) === m.variant))
        );
        if (!validVariant) {
          add(mp + '.variant', 'ungueltige Variante "' + m.variant + '"');
          ok = false;
        }
      }
      if (m.customStyle !== undefined) {
        if (!m.customStyle || typeof m.customStyle !== 'object' || Array.isArray(m.customStyle)) {
          add(mp + '.customStyle', 'customStyle muss ein Objekt sein');
          ok = false;
        } else {
          const cs = m.customStyle;
          if (cs.borderStyle != null && !['none', 'solid', 'dashed', 'dotted'].includes(cs.borderStyle)) {
            add(mp + '.customStyle.borderStyle', 'ungueltiger borderStyle "' + cs.borderStyle + '"');
            ok = false;
          }
          if (cs.accentEdge != null && !['left', 'top', 'bottom', 'right'].includes(cs.accentEdge)) {
            add(mp + '.customStyle.accentEdge', 'ungueltige accentEdge "' + cs.accentEdge + '"');
            ok = false;
          }
          if (cs.shadow != null && !['none', 'soft', 'medium', 'strong', 'glow'].includes(cs.shadow)) {
            add(mp + '.customStyle.shadow', 'ungueltiger shadow "' + cs.shadow + '"');
            ok = false;
          }
          if (cs.fontFamily != null && !['sans', 'serif', 'mono', 'display'].includes(cs.fontFamily)) {
            add(mp + '.customStyle.fontFamily', 'ungueltige fontFamily "' + cs.fontFamily + '"');
            ok = false;
          }
          if (cs.target != null && cs.target !== 'items' && cs.target !== 'container') {
            add(mp + '.customStyle.target', 'target muss "items" oder "container" sein');
            ok = false;
          }
        }
      }
      if (m.morphId !== undefined && typeof m.morphId !== 'string') {
        add(mp + '.morphId', 'morphId muss ein String sein');
        ok = false;
      }
      if (m.label !== undefined && typeof m.label !== 'string') {
        add(mp + '.label', 'label muss ein String sein');
        ok = false;
      }
      if (m.hidden !== undefined && typeof m.hidden !== 'boolean') {
        add(mp + '.hidden', 'hidden muss ein Boolean sein');
        ok = false;
      }
      if (m.type === 'panel' && Array.isArray(m.modules)) {
        if (!checkModules(m.modules, mp + '.modules')) ok = false;
      } else if (m.type === 'grid2' && Array.isArray(m.columns)) {
        m.columns.forEach((col, ci) => {
          if (col && col.modules !== undefined) {
            if (!checkModules(col.modules, mp + '.columns[' + ci + '].modules')) ok = false;
          }
        });
      } else if (m.type === 'tabs') {
        if (!Array.isArray(m.tabs)) {
          add(mp + '.tabs', 'tabs muss ein Array sein');
          ok = false;
        } else {
          m.tabs.forEach((tab, ti) => {
            if (!tab || typeof tab !== 'object') {
              add(mp + '.tabs[' + ti + ']', 'Tab muss ein Objekt sein');
              ok = false;
              return;
            }
            if (tab.modules !== undefined) {
              if (!checkModules(tab.modules, mp + '.tabs[' + ti + '].modules')) ok = false;
            }
          });
        }
      } else if (m.type === 'poll') {
        if (typeof m.question !== 'string') {
          add(mp + '.question', 'question muss ein String sein');
          ok = false;
        }
        if (!Array.isArray(m.options) || m.options.length < 2) {
          add(mp + '.options', 'options muss mindestens 2 Eintraege haben');
          ok = false;
        }
      }
    });
    return ok;
  };

  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    add('spec', 'Deck-Spec muss ein Objekt sein');
    return errors;
  }
  if (spec.master != null) {
    if (typeof spec.master !== 'object' || Array.isArray(spec.master)) {
      add('master', 'master muss ein Objekt sein');
    } else {
      const validPos = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right']);
      if (spec.master.logoPos != null && !validPos.has(spec.master.logoPos)) {
        add('master.logoPos', 'ungueltige Position "' + spec.master.logoPos + '"');
      }
      if (spec.master.slideNumberPos != null && !validPos.has(spec.master.slideNumberPos)) {
        add('master.slideNumberPos', 'ungueltige Position "' + spec.master.slideNumberPos + '"');
      }
      const validSpeakerPos = new Set(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'header']);
      if (spec.master.speakerBadgePos != null && !validSpeakerPos.has(spec.master.speakerBadgePos)) {
        add('master.speakerBadgePos', 'ungueltige Position "' + spec.master.speakerBadgePos + '"');
      }
      const validSpeakerStyles = new Set(['auto', 'pill', 'text', 'avatar', 'footer']);
      if (spec.master.speakerBadgeStyle != null && !validSpeakerStyles.has(spec.master.speakerBadgeStyle)) {
        add('master.speakerBadgeStyle', 'ungueltiger Stil "' + spec.master.speakerBadgeStyle + '"');
      }
      if (spec.master.targetDurationMin != null && (typeof spec.master.targetDurationMin !== 'number' || !Number.isFinite(spec.master.targetDurationMin) || spec.master.targetDurationMin < 0)) {
        add('master.targetDurationMin', 'targetDurationMin muss eine nicht-negative Zahl sein');
      }
      const validTopicTagModes = new Set(['subtle', 'titleOnly', 'hidden']);
      if (spec.master.topicTagMode != null && !validTopicTagModes.has(spec.master.topicTagMode)) {
        add('master.topicTagMode', 'ungueltiger Modus "' + spec.master.topicTagMode + '"');
      }
    }
  }
  if (spec.theme != null && typeof spec.theme === 'object') {
    const validDesign = new Set((THEME_DESIGN_STYLES || []).map((v) => (typeof v === 'string' ? v : v.id)));
    const validHeader = new Set((THEME_HEADER_STYLES || []).map((v) => (typeof v === 'string' ? v : v.id)));
    if (spec.theme.designStyle != null && !validDesign.has(spec.theme.designStyle)) {
      add('theme.designStyle', 'ungueltiger designStyle "' + spec.theme.designStyle + '"');
    }
    if (spec.theme.headerStyle != null && !validHeader.has(spec.theme.headerStyle)) {
      add('theme.headerStyle', 'ungueltiger headerStyle "' + spec.theme.headerStyle + '"');
    }
  }
  if (!Array.isArray(spec.topics) || !spec.topics.length) {
    add('topics', 'mindestens ein Thema erforderlich');
  }
  const topics = Array.isArray(spec.topics) ? spec.topics : [];
  topics.forEach((t, ti) => {
    const tp = 'topics[' + ti + ']';
    if (!t || typeof t.name !== 'string' || !t.name) { add(tp + '.name', 'Themenname fehlt'); }
    if (!Array.isArray(t && t.slides)) { add(tp + '.slides', 'muss ein Array sein'); return; }
    t.slides.forEach((s, ri) => {
      const sp = tp + '.slides[' + ri + ']';
      if (!s || typeof s.title !== 'string' || !s.title) { add(sp + '.title', 'Folientitel fehlt'); }
      const validLayouts = new Set(['flow', 'canvas', 'cover', 'split', 'center', 'two-col']);
      if (s && s.layout != null && !validLayouts.has(s.layout)) {
        add(sp + '.layout', 'ungueltiges layout "' + s.layout + '"');
      }
      if (s && s.hidden !== undefined && typeof s.hidden !== 'boolean') {
        add(sp + '.hidden', 'hidden muss ein Boolean sein');
      }
      if (s && s.status !== undefined && !['draft', 'review', 'approved', 'final'].includes(s.status)) {
        add(sp + '.status', 'ungueltiger status "' + s.status + '"');
      }
      if (s && s.comments !== undefined && !Array.isArray(s.comments)) {
        add(sp + '.comments', 'comments muss ein Array sein');
      }
      if (s && s.rehearsedSec !== undefined && (typeof s.rehearsedSec !== 'number' || !Number.isFinite(s.rehearsedSec) || s.rehearsedSec < 0)) {
        add(sp + '.rehearsedSec', 'rehearsedSec muss eine nicht-negative Zahl sein');
      }
      if (s && s.designStyle != null && s.designStyle !== 'auto') {
        const validSlideDesign = new Set((THEME_DESIGN_STYLES || []).map((v) => (typeof v === 'string' ? v : v.id)));
        if (!validSlideDesign.has(s.designStyle)) {
          add(sp + '.designStyle', 'ungueltiger designStyle "' + s.designStyle + '"');
        }
      }
      if (s && s.background !== undefined && s.background !== null && typeof s.background !== 'string') {
        if (typeof s.background === 'string') {
          if (!s.background.trim()) add(sp + '.background', 'background-String darf nicht leer sein');
        } else if (typeof s.background !== 'object' || Array.isArray(s.background)) {
          add(sp + '.background', 'background muss ein Objekt oder String sein');
        } else {
          if (s.background.themeMode !== undefined && !['inherit', 'dark', 'light'].includes(s.background.themeMode)) {
            add(sp + '.background.themeMode', 'ungueltiger themeMode "' + s.background.themeMode + '"');
          }
          if (s.background.overlayOpacity !== undefined && (typeof s.background.overlayOpacity !== 'number' || !Number.isFinite(s.background.overlayOpacity) || s.background.overlayOpacity < 0 || s.background.overlayOpacity > 1)) {
            add(sp + '.background.overlayOpacity', 'overlayOpacity muss eine Zahl zwischen 0 und 1 sein');
          }
        }
      }
      checkModules(s && s.modules, sp + '.modules');
    });
  });
  return errors;
}

function tagStepElement(node, m) {
  if (!node || !m || m.hidden === true || typeof m.step !== 'number' || m.step <= 0) return node;
  if (!node.dataset) node.dataset = {};
  node.dataset.step = String(m.step);
  if (m.stepDimPast) node.dataset.stepDimPast = '1';
  if (typeof m.anim === 'string' && ['fade', 'slide-up', 'pop', 'zoom'].includes(m.anim)) {
    node.dataset.stepAnim = m.anim;
  }
  return node;
}

/**
 * Rendert die Module einer Folie in den Slide-Body (Flow oder 16:9 Canvas Stage).
 * @param {Object} s Folien-Spec
 * @param {HTMLElement} body .slide-body Element
 * @returns {HTMLElement}
 */
export function renderSlideBody(s, body, ctxMeta = null) {
  const mods = Array.isArray(s && s.modules) ? s.modules : [];
  const slideParams = {};
  mods.forEach((m) => {
    if (m && m.type === 'paramControls' && Array.isArray(m.params)) {
      m.params.forEach((p) => {
        if (p && typeof p.name === 'string' && p.name && typeof p.value === 'number' && isFinite(p.value)) {
          slideParams[p.name] = p.value;
        }
      });
    }
  });
  if (body) {
    body._showkitParams = slideParams;
    if (s && s.designStyle && s.designStyle !== 'auto') {
      if (!body.dataset) body.dataset = {};
      body.dataset.designStyle = s.designStyle;
      const slideSec = typeof body.closest === 'function' ? body.closest('.slide') : null;
      if (slideSec && slideSec.dataset) slideSec.dataset.designStyle = s.designStyle;
    }
  }
  const slideCtx = {
    slideSpec: s,
    modules: mods,
    bodyEl: body,
    params: slideParams,
    chartAnimate: ctxMeta?.chartAnimate,
    topics: ctxMeta?.topics || null,
    topicIdx: typeof ctxMeta?.topicIdx === 'number' ? ctxMeta.topicIdx : -1,
    slideIdx: typeof ctxMeta?.slideIdx === 'number' ? ctxMeta.slideIdx : -1
  };
  const isCanvas = !!(s && (s.layout === 'canvas' || (
    s.layout !== 'flow' &&
    mods.some((m) => m && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number')
  )));

  if (!isCanvas) {
    mods.forEach((m) => body.appendChild(tagStepElement(renderModule(m, slideCtx), m)));
    return body;
  }

  const minSafeY = s && s.centered ? 120 : 54;
  let minEdY = Infinity;
  mods.forEach((m) => {
    if (m && m._editor && typeof m._editor.y === 'number') {
      if (m._editor.y < minEdY) minEdY = m._editor.y;
    }
  });
  const shiftY = Number.isFinite(minEdY) && minEdY < minSafeY ? (minSafeY - minEdY) : 0;

  const stage = el('div', 'wysiwyg-stage-runtime');
  const flowFallback = [];
  mods.forEach((m) => {
    const modEl = renderModule(m, slideCtx);
    if (m && m._editor && typeof m._editor.x === 'number' && typeof m._editor.y === 'number') {
      const ed = m._editor;
      const effY = Math.min(540 - 28, Math.round(ed.y + shiftY));
      const w = typeof ed.w === 'number' && ed.w > 0 ? ed.w : 400;
      const h = typeof ed.h === 'number' && ed.h > 0 ? ed.h : 100;
      const wrap = el('div', 'wysiwyg-module-runtime');
      wrap.style.left = ((ed.x / 960) * 100).toFixed(4) + '%';
      wrap.style.top = ((effY / 540) * 100).toFixed(4) + '%';
      wrap.style.width = ((w / 960) * 100).toFixed(4) + '%';
      wrap.style.minHeight = ((h / 540) * 100).toFixed(4) + '%';
      wrap.appendChild(modEl);
      tagStepElement(wrap, m);
      stage.appendChild(wrap);
    } else {
      tagStepElement(modEl, m);
      flowFallback.push(modEl);
    }
  });
  body.appendChild(stage);
  flowFallback.forEach((modEl) => body.appendChild(modEl));
  return body;
}

/**
 * Rendert eine (validierte) Deck-Spec zu einer Show.
 * Mount + Startfolie sind Aufgabe des Aufrufers:
 *   show.mount(root); show.go(0, 0, 'R');
 * @param {Object} spec
 * @returns {import('./engine.js').Show} show-Instanz
 */
export function renderSpec(spec) {
  const errors = validateSpec(spec);
  if (errors.length) {
    throw new Error('showkit: ungueltige Deck-Spec (' + errors[0] + (errors.length > 1 ? '; +' + (errors.length - 1) + ' weitere' : '') + ')');
  }
  const show = createShow({
    brand: spec.brand || '',
    menuTitle: spec.menuTitle || 'Inhalt',
    theme: spec.theme || null,
    master: spec.master || null,
    fitDelay: spec.fitDelay,
    detailHint: Boolean(spec.detailHint),
    transition: typeof spec.transition === 'string' && spec.transition ? spec.transition : 'slide'
  });
  spec.topics.forEach((td, ti) => {
    const t = show.topic(td.name, {
      speaker: typeof td.speaker === 'string' ? td.speaker : '',
      speakerColor: typeof td.speakerColor === 'string' ? td.speakerColor : '',
      durationMin: typeof td.durationMin === 'number' && Number.isFinite(td.durationMin) ? td.durationMin : 0
    });
    td.slides.forEach((sd, ri) => {
      t.slide(sd.title, (body) => {
        renderSlideBody(sd, body, { topics: spec.topics, topicIdx: ti, slideIdx: ri });
      }, {
        centered: !!sd.centered,
        menuTitle: sd.menuTitle || sd.title,
        notes: typeof sd.notes === 'string' ? sd.notes : '',
        transition: typeof sd.transition === 'string' && sd.transition ? sd.transition : '',
        speaker: typeof sd.speaker === 'string' ? sd.speaker : '',
        speakerColor: typeof sd.speakerColor === 'string' ? sd.speakerColor : '',
        background: sd.background || null,
        hidden: Boolean(sd.hidden),
        rehearsedSec: sd.rehearsedSec,
        onShow: sd.countUp ? countUp : null
      });
    });
  });
  return show;
}
