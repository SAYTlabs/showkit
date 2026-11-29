/**
 * @file modules.js: Modul-Registry + alle eingebauten Basistypen in 3 Kategorien
 * (Text, Data, Layout). Erweiterung ausschliesslich per registerModule:
 *
 *   registerModule('custom', { category: 'Data', schema: {...},
 *     render(spec) { ... HTMLElement ... } });
 *
 * Jedes gerenderte Modulelement traegt _edSpec (Referenz auf das Spec-Objekt),
 * damit der visuelle Editor Klick/Select/Drag & Drop abbilden kann.
 */

import { panel as cmpPanel, cardsRow, table as cmpTable, foot as cmpFoot, legend as cmpLegend, stackRow, staircase, stackCol, stackLegend } from './components.js';
import { chart, chartKinds } from './charts.js';
import { el, nf, chip, S } from './dom.js';
import { validateMathExpr, formatAxisTick } from './math-expr.js';
import { resolveChartEffectiveConfig } from './chart-data.js';
import { qrSvgString } from './qr.js';
import { ICON_CATALOG, renderIconSvg } from './icons.js';

/** @type {Map<string, {category: string, schema: Object, render: Function, inspector?: Function}>} */
const MODULES = new Map();

/**
 * Registriert einen Modul-Typ fuer Spec-Renderer und Editor.
 * @param {string} kind
 * @param {{category: 'Text'|'Data'|'Layout', schema?: Object, render: (spec: Object) => HTMLElement, inspector?: Function}} def
 */
export function registerModule(kind, def) {
  MODULES.set(kind, def);
}

/**
 * Liefert die Definition eines Modul-Typs (laut bei unbekanntem Typ).
 * @param {string} kind
 */
export function getModule(kind) {
  const d = MODULES.get(kind);
  if (!d) throw new Error('Unbekannter Modul-Typ: ' + kind + ' (registriert mit registerModule)');
  return d;
}

/** @returns {Array<string>} alle registrierten Typen */
export function moduleKinds() {
  return Array.from(MODULES.keys());
}

/** @returns {string} Kategorie eines Typs */
export function moduleCategory(kind) {
  const d = MODULES.get(kind);
  return d ? d.category : '';
}

const MULTI_ITEM_CUSTOM_KINDS = new Set([
  'kpiCards', 'grid2', 'pillars', 'compare', 'timeline', 'agenda', 'matrix', 'pricing', 'tags'
]);

function setNodeAttr(node, dataKey, attrName, val) {
  if (node.dataset) node.dataset[dataKey] = val;
  else if (typeof node.setAttribute === 'function') node.setAttribute(attrName, val);
}

function setNodeCssVar(node, name, val) {
  if (!node || !node.style) return;
  if (typeof node.style.setProperty === 'function') node.style.setProperty(name, val);
  else node.style[name] = val;
}

export function applyModuleCustomStyle(node, mod) {
  if (!node || !mod || !mod.customStyle || typeof mod.customStyle !== 'object') return node;
  const cs = mod.customStyle;
  const target = (cs.target === 'container' || cs.target === 'items')
    ? cs.target
    : (MULTI_ITEM_CUSTOM_KINDS.has(mod.type) ? 'items' : 'container');
  setNodeAttr(node, 'customStyle', 'data-custom-style', '1');
  setNodeAttr(node, 'csTarget', 'data-cs-target', target);

  if (typeof cs.accentColor === 'string' && cs.accentColor.trim()) {
    const ac = cs.accentColor.trim();
    setNodeCssVar(node, '--mod-accent', ac);
    setNodeCssVar(node, '--blue', ac);
  }

  if (typeof cs.bg === 'string' && cs.bg.trim()) {
    const bg = cs.bg.trim();
    const op = typeof cs.bgOpacity === 'number' && isFinite(cs.bgOpacity)
      ? Math.max(0, Math.min(100, Math.round(cs.bgOpacity)))
      : 100;
    let resolved = bg;
    if (bg === 'transparent') {
      resolved = 'transparent';
    } else if (bg === 'panel') {
      resolved = op < 100 ? `color-mix(in srgb, var(--panel) ${op}%, transparent)` : 'var(--panel)';
    } else if (bg === 'panel2') {
      resolved = op < 100 ? `color-mix(in srgb, var(--panel2) ${op}%, transparent)` : 'var(--panel2)';
    } else if (bg === 'accent-tint') {
      const pctMix = Math.max(4, Math.round((op / 100) * 18));
      resolved = `color-mix(in srgb, var(--mod-accent, var(--blue)) ${pctMix}%, var(--panel))`;
    } else if (bg === 'glass') {
      resolved = `color-mix(in srgb, var(--panel) ${Math.min(op, 65)}%, transparent)`;
    } else if (bg === 'gradient') {
      const pctMix = Math.max(6, Math.round((op / 100) * 24));
      resolved = `linear-gradient(135deg, color-mix(in srgb, var(--mod-accent, var(--blue)) ${pctMix}%, var(--panel)), var(--panel))`;
    } else if (op < 100) {
      resolved = `color-mix(in srgb, ${bg} ${op}%, transparent)`;
    }
    setNodeCssVar(node, '--mod-bg', resolved);
    setNodeAttr(node, 'csBg', 'data-cs-bg', '1');
  }

  const hasBorderCfg = (typeof cs.borderStyle === 'string' && cs.borderStyle)
    || (typeof cs.borderWidth === 'number' && isFinite(cs.borderWidth))
    || (typeof cs.borderColor === 'string' && cs.borderColor.trim());
  if (cs.borderStyle === 'none' || cs.borderWidth === 0) {
    setNodeAttr(node, 'csBorder', 'data-cs-border', 'none');
  } else if (hasBorderCfg) {
    setNodeAttr(node, 'csBorder', 'data-cs-border', '1');
    setNodeCssVar(node, '--mod-border-style', cs.borderStyle || 'solid');
    const bw = typeof cs.borderWidth === 'number' && isFinite(cs.borderWidth)
      ? Math.max(1, Math.min(6, Math.round(cs.borderWidth)))
      : 1;
    setNodeCssVar(node, '--mod-border-w', `${bw}px`);
    const bcRaw = typeof cs.borderColor === 'string' ? cs.borderColor.trim() : '';
    const bc = bcRaw === 'accent' ? 'var(--mod-accent, var(--blue))' : (bcRaw || 'var(--line)');
    setNodeCssVar(node, '--mod-border-color', bc);
  }

  if (cs.accentEdge === 'left' || cs.accentEdge === 'top' || cs.accentEdge === 'bottom' || cs.accentEdge === 'right') {
    setNodeAttr(node, 'csAccentEdge', 'data-cs-accent-edge', cs.accentEdge);
    const aw = typeof cs.accentWidth === 'number' && isFinite(cs.accentWidth)
      ? Math.max(2, Math.min(8, Math.round(cs.accentWidth)))
      : 4;
    setNodeCssVar(node, '--mod-accent-w', `${aw}px`);
  }

  if (typeof cs.radius === 'number' && isFinite(cs.radius) && cs.radius >= 0) {
    setNodeCssVar(node, '--mod-radius', `${Math.max(0, Math.min(32, Math.round(cs.radius)))}px`);
    setNodeAttr(node, 'csRadius', 'data-cs-radius', '1');
  }

  if (typeof cs.padding === 'number' && isFinite(cs.padding) && cs.padding >= 0) {
    setNodeCssVar(node, '--mod-pad', `${Math.max(0, Math.min(40, Math.round(cs.padding)))}px`);
    setNodeAttr(node, 'csPad', 'data-cs-pad', '1');
  }

  if (typeof cs.shadow === 'string' && cs.shadow) {
    const shadowMap = {
      none: 'none',
      soft: '0 4px 14px rgba(0, 0, 0, 0.14)',
      medium: '0 10px 28px rgba(0, 0, 0, 0.26)',
      strong: '0 18px 44px rgba(0, 0, 0, 0.42)',
      glow: '0 0 0 1px color-mix(in srgb, var(--mod-accent, var(--blue)) 45%, transparent), 0 8px 28px color-mix(in srgb, var(--mod-accent, var(--blue)) 32%, transparent)'
    };
    if (shadowMap[cs.shadow]) {
      setNodeCssVar(node, '--mod-shadow', shadowMap[cs.shadow]);
      setNodeAttr(node, 'csShadow', 'data-cs-shadow', '1');
    }
  }

  if (typeof cs.blur === 'number' && isFinite(cs.blur) && cs.blur > 0) {
    setNodeCssVar(node, '--mod-blur', `${Math.max(0, Math.min(24, Math.round(cs.blur)))}px`);
    setNodeAttr(node, 'csBlur', 'data-cs-blur', '1');
  }

  if (typeof cs.textColor === 'string' && cs.textColor.trim()) {
    setNodeCssVar(node, '--mod-text', cs.textColor.trim());
    setNodeAttr(node, 'csText', 'data-cs-text', '1');
  }

  if (cs.fontFamily === 'sans' || cs.fontFamily === 'serif' || cs.fontFamily === 'mono' || cs.fontFamily === 'display') {
    setNodeAttr(node, 'csFont', 'data-cs-font', cs.fontFamily);
  }

  if (typeof cs.fontScale === 'number' && isFinite(cs.fontScale) && cs.fontScale !== 100) {
    setNodeCssVar(node, '--mod-font-scale', `${Math.max(75, Math.min(150, Math.round(cs.fontScale)))}%`);
    setNodeAttr(node, 'csScale', 'data-cs-scale', '1');
  }

  if (typeof cs.opacity === 'number' && isFinite(cs.opacity) && cs.opacity < 100) {
    const op = (Math.max(15, Math.min(100, cs.opacity)) / 100).toFixed(2);
    setNodeCssVar(node, '--mod-opacity', op);
    setNodeAttr(node, 'csOpacity', 'data-cs-opacity', '1');
  }

  if (typeof cs.rotate === 'number' && isFinite(cs.rotate) && cs.rotate !== 0) {
    setNodeCssVar(node, '--mod-rotate', `${Math.max(-45, Math.min(45, Math.round(cs.rotate)))}deg`);
    setNodeAttr(node, 'csRotate', 'data-cs-rotate', '1');
  }

  return node;
}

/**
 * Rendert ein Modul-Spec ({type, ...}) zu einem HTMLElement.
 * @param {{type: string}} mod
 * @returns {HTMLElement}
 */
export function renderModule(mod, ctx = null) {
  if (!mod || typeof mod.type !== 'string') {
    throw new Error('Modul ohne type-Feld: ' + JSON.stringify(mod));
  }
  const elx = getModule(mod.type).render(mod, ctx);
  if (elx) {
    if (elx.dataset) {
      elx.dataset.modType = mod.type;
      if (mod.variant && mod.variant !== 'auto') {
        elx.dataset.modVariant = mod.variant;
      }
      if (typeof mod.morphId === 'string' && mod.morphId.trim()) {
        elx.dataset.morphId = mod.morphId.trim();
      }
      if (mod.hidden === true) {
        elx.dataset.modHidden = '1';
      }
    } else if (typeof elx.setAttribute === 'function') {
      elx.setAttribute('data-mod-type', mod.type);
      if (mod.variant && mod.variant !== 'auto') {
        elx.setAttribute('data-mod-variant', mod.variant);
      }
      if (typeof mod.morphId === 'string' && mod.morphId.trim()) {
        elx.setAttribute('data-morph-id', mod.morphId.trim());
      }
      if (mod.hidden === true) {
        elx.setAttribute('data-mod-hidden', '1');
      }
    }
    applyModuleCustomStyle(elx, mod);
    elx._edSpec = mod;
  }
  return elx;
}

/**
 * Rendert eine Liste von Modulen in einen Ziel-Container.
 * @param {Array} list
 * @param {HTMLElement} target
 * @param {Object|null} [ctx]
 */
export function renderModules(list, target, ctx = null) {
  const arr = Array.isArray(list) ? list : [];
  let params = ctx && ctx.params ? ctx.params : (target && target._showkitParams ? target._showkitParams : null);
  if (!params) {
    params = {};
    arr.forEach((m) => {
      if (m && m.type === 'paramControls' && Array.isArray(m.params)) {
        m.params.forEach((p) => {
          if (p && typeof p.name === 'string' && p.name && typeof p.value === 'number' && isFinite(p.value)) {
            params[p.name] = p.value;
          }
        });
      }
    });
  }
  const bodyEl = (ctx && ctx.bodyEl) || target || null;
  if (bodyEl && !bodyEl._showkitParams) bodyEl._showkitParams = params;
  const nextCtx = Object.assign({}, ctx || {}, { modules: arr, bodyEl, params });
  arr.forEach((m) => target.appendChild(renderModule(m, nextCtx)));
}

/**
 * Wendet optionale Typografie- und Textformatierungsfelder eines Modul-Specs
 * auf das erzeugte DOM-Element an.
 * @param {HTMLElement} node
 * @param {Object} spec
 * @returns {HTMLElement}
 */
export function applyTextStyle(node, spec) {
  if (!node || !node.style || !spec || typeof spec !== 'object') return node;
  const fsRaw = (spec.fontSize != null && spec.fontSize !== '') ? String(spec.fontSize).trim() : '';
  const pxFontSize = fsRaw
    ? ((typeof spec.fontSize === 'number' || /^\d+(\.\d+)?$/.test(fsRaw)) ? fsRaw + 'px' : fsRaw)
    : '';
  const lsRaw = (spec.letterSpacing != null && spec.letterSpacing !== '') ? String(spec.letterSpacing).trim() : '';
  const pxLetterSpacing = lsRaw
    ? ((typeof spec.letterSpacing === 'number' || /^-?\d+(\.\d+)?$/.test(lsRaw)) ? lsRaw + 'px' : lsRaw)
    : '';

  if (spec.textAlign) {
    node.style.textAlign = String(spec.textAlign);
    if (spec.textAlign === 'justify') node.style.hyphens = 'auto';
    if ((spec.textAlign === 'center' || spec.textAlign === 'right')
      && (node.tagName === 'UL' || node.tagName === 'OL' || node._class?.has('ed-list') || node.classList?.contains?.('ed-list'))) {
      node.style.listStylePosition = 'inside';
    }
  }
  if (pxFontSize) node.style.fontSize = pxFontSize;
  if (spec.fontWeight) node.style.fontWeight = String(spec.fontWeight);
  if (spec.fontStyle) node.style.fontStyle = String(spec.fontStyle);
  if (spec.textDecoration) node.style.textDecoration = String(spec.textDecoration);
  if (spec.lineHeight != null && spec.lineHeight !== '') node.style.lineHeight = String(spec.lineHeight);
  if (pxLetterSpacing) node.style.letterSpacing = pxLetterSpacing;
  if (spec.textTransform) node.style.textTransform = String(spec.textTransform);
  if (spec.color) node.style.color = String(spec.color);

  if (typeof node.querySelectorAll === 'function') {
    const blockSel = '.p-title, .kicker, .big, .sub, th, td, li, p, .cl, .cv, .cx';
    const textChildren = node.querySelectorAll(blockSel);
    textChildren.forEach((child) => {
      if (!child || !child.style) return;
      if (spec.textAlign) {
        child.style.textAlign = String(spec.textAlign);
        if (spec.textAlign === 'justify') child.style.hyphens = 'auto';
      }
      if (pxFontSize) child.style.fontSize = pxFontSize;
      if (spec.fontWeight) child.style.fontWeight = String(spec.fontWeight);
      if (spec.fontStyle) child.style.fontStyle = String(spec.fontStyle);
      if (spec.textDecoration) child.style.textDecoration = String(spec.textDecoration);
      if (spec.lineHeight != null && spec.lineHeight !== '') child.style.lineHeight = String(spec.lineHeight);
      if (pxLetterSpacing) child.style.letterSpacing = pxLetterSpacing;
      if (spec.textTransform) child.style.textTransform = String(spec.textTransform);
    });
    if (spec.fontWeight === 'normal' || spec.fontWeight === '400') {
      node.querySelectorAll('b, strong').forEach((child) => {
        if (child && child.style) child.style.fontWeight = String(spec.fontWeight);
      });
    }
    if (spec.color) {
      node.querySelectorAll('.p-title, .kicker, .big, .sub, th, td, li, p, .cl, .cv').forEach((child) => {
        if (child && child.style && !child.style.color) child.style.color = String(spec.color);
      });
    }
  }
  return node;
}

const HEADING_INLINE_RE = /<\/?(b|strong|i|em|u|s|mark|span|br)(\s|>|\/)/i;

/* ============================================================
 * Eingebaute Typen
 * ============================================================ */

// ---- Kategorie: Text ----

registerModule('heading', {
  category: 'Text',
  schema: { text: 'string', level: 'select:1,2,3,4' },
  render(spec) {
    const lvl = Math.min(4, Math.max(1, spec.level | 0 || 2));
    const h = el('h' + lvl, 'mod-heading');
    if (typeof spec.html === 'string' && spec.html !== '') {
      h.innerHTML = spec.html;
    } else if (typeof spec.text === 'string' && HEADING_INLINE_RE.test(spec.text)) {
      h.innerHTML = spec.text;
    } else {
      h.textContent = spec.text || '';
    }
    return applyTextStyle(h, spec);
  },
  validate(spec, path = 'heading') {
    const errs = [];
    if (typeof spec.text !== 'string' && typeof spec.html !== 'string') {
      errs.push(path + ': heading erfordert Feld "text" (String)');
    }
    if (spec.level != null && (!isFinite(Number(spec.level)) || Number(spec.level) < 1 || Number(spec.level) > 6)) {
      errs.push(path + ': heading.level muss zwischen 1 und 6 liegen');
    }
    return errs;
  }
});

registerModule('paragraph', {
  category: 'Text',
  schema: { html: 'textarea' },
  render(spec) {
    return applyTextStyle(el('div', null, spec.html || ''), spec);
  },
  validate(spec, path = 'paragraph') {
    return typeof spec.html === 'string' ? [] : [path + ': paragraph erfordert Feld "html" (String)'];
  }
});

registerModule('list', {
  category: 'Text',
  schema: { items: 'stringlist', ordered: 'bool' },
  render(spec) {
    const l = el(spec.ordered ? 'ol' : 'ul');
    l.classList.add('ed-list');
    (spec.items || []).forEach((it) => {
      const li = el('li');
      li.innerHTML = it || '';
      l.appendChild(li);
    });
    return applyTextStyle(l, spec);
  },
  validate(spec, path = 'list') {
    return Array.isArray(spec.items) ? [] : [path + ': list erfordert Array "items"'];
  }
});

// ---- Kategorie: Data ----

registerModule('kpiCards', {
  category: 'Data',
  schema: { items: 'kpiItems', columns: 'number' },
  render(spec) {
    const rows = (spec.items || []).map((it) => {
      it = it || {};
      const v = it.value || 0;
      const dec = it.dec | 0 || 0;
      let val;
      if (it.valueText != null) {
        val = String(it.valueText);
      } else if (typeof it.value === 'string' && (!it.value.trim() || !isFinite(Number(it.value)))) {
        val = it.value;
      } else {
        val = '<span data-v="' + v + '" data-d="' + dec + '">' + nf(v, dec) + '</span>' +
          (it.unit ? ' ' + it.unit : '');
      }
      let deltaHtml = '';
      if (it.delta != null && isFinite(Number(it.delta)) && isFinite(Number(it.value))) {
        deltaHtml = chip(Number(it.value), Number(it.delta), !!it.invert);
        if (it.tone === 'none') {
          deltaHtml = deltaHtml.replace(/class="chip[^"]*"/, 'style="font-weight:600"');
        } else if (it.tone === 'up' || it.tone === 'down' || it.tone === 'mut') {
          deltaHtml = deltaHtml.replace(/class="chip[^"]*"/, 'class="chip ' + it.tone + '"');
          if (it.tone === 'down') deltaHtml = deltaHtml.replace('\u25B2', '\u25BC');
          else if (it.tone === 'up') deltaHtml = deltaHtml.replace('\u25BC', '\u25B2');
        }
      }
      const rawSub = it.extra != null ? String(it.extra) : (it.sub != null ? String(it.sub) : '');
      let subHtml = '';
      if (rawSub) {
        const tone = it.tone === 'up' || it.tone === 'down' || it.tone === 'mut' ? it.tone : '';
        subHtml = (!deltaHtml && tone) ? '<span class="chip ' + tone + '">' + rawSub + '</span>' : rawSub;
      }
      const extraText = (deltaHtml && subHtml)
        ? deltaHtml + '<span class="kpi-sub">' + subHtml + '</span>'
        : (deltaHtml || (subHtml ? '<span class="kpi-sub">' + subHtml + '</span>' : ''));
      const sparkNums = Array.isArray(it.sparkline)
        ? it.sparkline.map(Number).filter(isFinite)
        : (typeof it.sparkline === 'string' && it.sparkline.trim()
            ? it.sparkline.split(/[,;\s]+/).map(Number).filter(isFinite)
            : []);
      let sparkHtml = '';
      if (sparkNums.length >= 2) {
        const sMin = Math.min(...sparkNums);
        const sMax = Math.max(...sparkNums);
        const sSpan = (sMax - sMin) || 1;
        const pts = sparkNums.map((sv, si) => {
          const sx = (si / (sparkNums.length - 1)) * 120;
          const sy = 22 - ((sv - sMin) / sSpan) * 18;
          return sx.toFixed(1) + ',' + sy.toFixed(1);
        });
        const lastPt = pts[pts.length - 1].split(',');
        sparkHtml = '<svg class="kpi-spark" viewBox="0 0 120 26" preserveAspectRatio="none" aria-hidden="true">' +
          '<polyline fill="none" stroke="var(--blue, #38bdf8)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" points="' + pts.join(' ') + '"/>' +
          '<circle cx="' + lastPt[0] + '" cy="' + lastPt[1] + '" r="2.6" fill="var(--blue, #38bdf8)"/>' +
          '</svg>';
      }
      const extra = sparkHtml + extraText;
      const labelHtml = (it.icon && ICON_CATALOG[it.icon])
        ? '<span class="sk-inline-icon">' + renderIconSvg(it.icon, { size: 18 }) + '</span>' + String(it.label || '')
        : (it.label || '');
      return [labelHtml, val, extra];
    });
    return applyTextStyle(cardsRow(rows, { columns: spec.columns }), spec);
  },
  validate(spec, path = 'kpiCards') {
    if (!Array.isArray(spec.items)) {
      return [path + ': kpiCards erfordert Array "items"'];
    }
    const errs = [];
    if (spec.columns != null && (!Number.isInteger(spec.columns) || spec.columns < 1 || spec.columns > 6)) {
      errs.push(path + ': Feld "columns" muss eine ganze Zahl zwischen 1 und 6 sein');
    }
    spec.items.forEach((it, i) => {
      if (!it || typeof it !== 'object') {
        errs.push(path + '.items[' + i + ']: Eintrag muss ein Objekt sein');
        return;
      }
      if (typeof it.label !== 'string') {
        errs.push(path + '.items[' + i + ']: Feld "label" (String) fehlt');
      }
      if (it.value == null && it.valueText == null) {
        errs.push(path + '.items[' + i + ']: "value" oder "valueText" erforderlich');
      }
    });
    return errs;
  }
});

function formatModParamVal(val, step) {
  const num = Number(val);
  if (!isFinite(num)) return String(val ?? '0');
  const st = Number(step);
  let dec = 0;
  if (isFinite(st) && st > 0 && st < 1) {
    const m = String(st).match(/\.(\d+)/);
    dec = m ? Math.min(4, m[1].length) : 2;
  } else if (Math.abs(num - Math.round(num)) > 1e-6) {
    dec = 2;
  }
  return dec > 0 ? num.toFixed(dec).replace('.', ',') : String(Math.round(num));
}

function emitSlideParamsUpdate(bodyEl, paramsMap) {
  if (!bodyEl) return;
  if (!bodyEl._showkitParams || typeof bodyEl._showkitParams !== 'object') {
    bodyEl._showkitParams = {};
  }
  Object.assign(bodyEl._showkitParams, paramsMap || {});
  if (Array.isArray(bodyEl._showkitParamListeners)) {
    bodyEl._showkitParamListeners.slice().forEach((fn) => {
      try { fn(bodyEl._showkitParams); } catch (_e) { /* keep other listeners alive */ }
    });
  }
  if (typeof CustomEvent === 'function' && typeof bodyEl.dispatchEvent === 'function') {
    try {
      bodyEl.dispatchEvent(new CustomEvent('showkit:params-change', {
        detail: { params: Object.assign({}, bodyEl._showkitParams) }
      }));
    } catch (_e) { /* safe fallback in mock DOM */ }
  }
}

function buildParamSlidersBox({ title, defs, valuesMap, className, onChange, onReset }) {
  const box = el('div', className || 'ed-param-controls');
  const head = el('div', 'ed-param-controls-title');
  const titleSpan = el('span', '', title || 'Parameter');
  const resetBtn = el('button', 'ed-param-reset', '\u21ba Reset');
  resetBtn.type = 'button';
  head.appendChild(titleSpan);
  head.appendChild(resetBtn);
  box.appendChild(head);

  const listEl = el('div', 'ed-param-list');
  const inputs = [];
  const defaults = {};

  (defs || []).forEach((raw) => {
    if (!raw || typeof raw.name !== 'string' || !raw.name) return;
    const name = raw.name;
    const min = raw.min !== null && raw.min !== '' && isFinite(Number(raw.min)) ? Number(raw.min) : 0;
    const max = raw.max !== null && raw.max !== '' && isFinite(Number(raw.max)) ? Number(raw.max) : 10;
    const step = raw.step !== null && raw.step !== '' && isFinite(Number(raw.step)) && Number(raw.step) > 0 ? Number(raw.step) : 0.1;
    const defVal = raw.value !== null && raw.value !== '' && isFinite(Number(raw.value)) ? Number(raw.value) : (min + max) / 2;
    const curVal = valuesMap[name] !== null && valuesMap[name] !== '' && isFinite(Number(valuesMap[name])) ? Number(valuesMap[name]) : defVal;
    defaults[name] = defVal;
    valuesMap[name] = curVal;

    const item = el('div', 'ed-param-item');
    const rowHead = el('div', 'ed-param-row-head');
    const lbl = el('span', 'ed-param-label', raw.label || name);
    const valSpan = el('span', 'ed-param-val', formatModParamVal(curVal, step));
    rowHead.appendChild(lbl);
    rowHead.appendChild(valSpan);

    const slider = el('input', 'ed-param-slider');
    slider.type = 'range';
    slider.min = String(min);
    slider.max = String(max);
    slider.step = String(step);
    slider.value = String(curVal);
    if (slider.dataset) slider.dataset.paramName = name;

    if (typeof slider.addEventListener === 'function') {
      slider.addEventListener('input', () => {
        const nv = Number(slider.value);
        if (!isFinite(nv)) return;
        valuesMap[name] = nv;
        valSpan.textContent = formatModParamVal(nv, step);
        if (typeof onChange === 'function') onChange(name, nv, valuesMap);
      });
    }

    inputs.push({ name, slider, valSpan, defVal, step });
    item.appendChild(rowHead);
    item.appendChild(slider);
    listEl.appendChild(item);
  });

  if (typeof resetBtn.addEventListener === 'function') {
    resetBtn.addEventListener('click', (e) => {
      if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      inputs.forEach((it) => {
        valuesMap[it.name] = it.defVal;
        it.slider.value = String(it.defVal);
        it.valSpan.textContent = formatModParamVal(it.defVal, it.step);
      });
      if (typeof onReset === 'function') onReset(defaults);
    });
  }

  if (typeof box.addEventListener === 'function') {
    ['pointerdown', 'mousedown', 'click'].forEach((evName) => {
      box.addEventListener(evName, (e) => {
        if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
      });
    });
  }

  box.appendChild(listEl);
  return box;
}

function attachChartHoverAndLegend({ wrap, getSvg, getCfg, seriesHiddenOverrides, onToggleSeries }) {
  if (!wrap || typeof wrap.addEventListener !== 'function') return;

  const tip = el('div', 'ed-chart-tooltip');
  tip.style.display = 'none';
  wrap.appendChild(tip);

  const hideTip = () => {
    tip.style.display = 'none';
    const svg = getSvg();
    const ch = svg && typeof svg.querySelector === 'function' ? svg.querySelector('.xy-crosshair') : null;
    if (ch) ch.style.display = 'none';
  };

  const placeTip = (clientX, clientY, htmlText) => {
    if (!htmlText) { hideTip(); return; }
    tip.textContent = htmlText;
    tip.style.display = 'block';
    const wr = typeof wrap.getBoundingClientRect === 'function' ? wrap.getBoundingClientRect() : null;
    if (!wr) return;
    const tw = tip.offsetWidth || 120;
    const th = tip.offsetHeight || 28;
    const rx = clientX - wr.left;
    const ry = clientY - wr.top;
    const left = Math.max(6, Math.min((wr.width || 300) - tw - 6, rx + 12));
    const top = Math.max(6, Math.min((wr.height || 200) - th - 6, ry - th - 10));
    tip.style.left = left + 'px';
    tip.style.top = top + 'px';
  };

  wrap.addEventListener('click', (e) => {
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('.show-focus')) return;
    const legBtn = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-series-toggle]')
      : null;
    if (!legBtn || !wrap.contains(legBtn)) return;
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    const sIdx = Number(legBtn.getAttribute('data-series-toggle'));
    if (!isFinite(sIdx)) return;
    const eff = getCfg();
    const curHidden = Object.prototype.hasOwnProperty.call(seriesHiddenOverrides, sIdx)
      ? Boolean(seriesHiddenOverrides[sIdx])
      : Boolean(eff && Array.isArray(eff.series) && eff.series[sIdx] && eff.series[sIdx].hidden);
    seriesHiddenOverrides[sIdx] = !curHidden;
    onToggleSeries();
  });

  wrap.addEventListener('mousemove', (e) => {
    const svg = getSvg();
    if (!svg || (e.target !== svg && !(typeof svg.contains === 'function' && svg.contains(e.target)))) {
      hideTip();
      return;
    }
    const eff = getCfg() || {};
    const mark = e.target && typeof e.target.closest === 'function'
      ? e.target.closest('[data-y], .donut-seg, .hrect, .cbar, .bar, .xy-pt')
      : null;

    if (mark && typeof mark.getAttribute === 'function') {
      const yStr = mark.getAttribute('data-y');
      if (yStr != null) {
        const sIdxAttr = mark.getAttribute('data-series-idx');
        const sIdx = sIdxAttr != null ? Number(sIdxAttr) : NaN;
        const sName = isFinite(sIdx) && Array.isArray(eff.series) && eff.series[sIdx]?.name
          ? eff.series[sIdx].name
          : '';
        const lbl = mark.getAttribute('data-label') || '';
        const xStr = mark.getAttribute('data-x');
        const pctStr = mark.getAttribute('data-pct');
        const yNum = Number(yStr);
        const xNum = xStr != null ? Number(xStr) : NaN;
        const yFmt = isFinite(yNum) ? formatAxisTick(yNum, isFinite(svg.__xyMeta?.yDec) ? Math.max(svg.__xyMeta.yDec, 1) : (Math.abs(yNum % 1) > 1e-6 ? 2 : 0)) : yStr;
        let msg = sName ? sName + ': ' : '';
        if (isFinite(xNum) && xStr !== null) {
          const xFmt = formatAxisTick(xNum, isFinite(svg.__xyMeta?.xDec) ? Math.max(svg.__xyMeta.xDec, 1) : (Math.abs(xNum % 1) > 1e-6 ? 2 : 0));
          msg += (lbl ? lbl + ' ' : '') + '(' + xFmt + ' | ' + yFmt + ')';
        } else {
          msg += (lbl ? lbl + ': ' : '') + yFmt + (pctStr ? ' (' + pctStr + '%)' : '');
        }
        placeTip(e.clientX, e.clientY, msg);
        return;
      }
    }

    const meta = svg.__xyMeta;
    const sampled = svg.__xySampledSeries;
    if (meta && Array.isArray(sampled) && sampled.length && typeof svg.getBoundingClientRect === 'function') {
      const rect = svg.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const vbH = 480;
        const svgX = ((e.clientX - rect.left) / rect.width) * 1240;
        const svgY = ((e.clientY - rect.top) / rect.height) * vbH;
        if (svgX >= meta.x0 - 8 && svgX <= meta.x1 + 8 && svgY >= meta.y0 - 8 && svgY <= meta.y1 + 8) {
          const mapPx = (xVal) => {
            const xLo = meta.xLog ? Math.log10(Math.max(meta.xMin, 1e-9)) : meta.xMin;
            const xHi = meta.xLog ? Math.log10(Math.max(meta.xMax, 1e-9)) : meta.xMax;
            const v = meta.xLog ? Math.log10(Math.max(xVal, 1e-9)) : xVal;
            return meta.x0 + ((v - xLo) / (xHi - xLo || 1)) * (meta.x1 - meta.x0);
          };
          const mapPy = (yVal) => {
            const yLo = meta.yLog ? Math.log10(Math.max(meta.yMin, 1e-9)) : meta.yMin;
            const yHi = meta.yLog ? Math.log10(Math.max(meta.yMax, 1e-9)) : meta.yMax;
            const v = meta.yLog ? Math.log10(Math.max(yVal, 1e-9)) : yVal;
            return meta.y1 - ((v - yLo) / (yHi - yLo || 1)) * (meta.y1 - meta.y0);
          };

          let best = null;
          let bestDist = Infinity;
          sampled.forEach((s) => {
            (s.pts || []).forEach((pt) => {
              if (!pt || !isFinite(pt.x) || !isFinite(pt.y)) return;
              if (meta.xLog && pt.x <= 0) return;
              if (meta.yLog && pt.y <= 0) return;
              const px = mapPx(pt.x);
              const py = mapPy(pt.y);
              const d = Math.hypot(px - svgX, py - svgY);
              if (d < bestDist) {
                bestDist = d;
                best = { pt, px, py, s };
              }
            });
          });

          if (best && bestDist <= 55) {
            let ch = typeof svg.querySelector === 'function' ? svg.querySelector('.xy-crosshair') : null;
            if (!ch) {
              ch = S('line', {
                class: 'xy-crosshair',
                x1: best.px.toFixed(1), x2: best.px.toFixed(1),
                y1: meta.y0, y2: meta.y1,
                stroke: best.s.color || '#38bdf8',
                'stroke-width': 1.2,
                'stroke-dasharray': '4 3',
                opacity: 0.75,
                'pointer-events': 'none'
              });
              svg.appendChild(ch);
            } else {
              ch.setAttribute('x1', best.px.toFixed(1));
              ch.setAttribute('x2', best.px.toFixed(1));
              ch.setAttribute('stroke', best.s.color || '#38bdf8');
              ch.style.display = 'block';
            }
            const xf = formatAxisTick(best.pt.x, Math.max(meta.xDec || 0, 2));
            const yf = formatAxisTick(best.pt.y, Math.max(meta.yDec || 0, 2));
            placeTip(e.clientX, e.clientY, `${best.s.name || 'Serie'}: (${xf} | ${yf})`);
            return;
          }
        }
      }
    }
    hideTip();
  });

  wrap.addEventListener('mouseleave', hideTip);
}

function extractChartLegendEntries(kind, spec, effCfg) {
  if (Array.isArray(spec?.legend) && spec.legend.length) {
    return spec.legend.map((item, idx) => {
      if (Array.isArray(item)) return { n: String(item[0] ?? ''), c: item[1] || '#38bdf8', seriesIdx: idx };
      if (item && typeof item === 'object') return { n: String(item.n ?? item.label ?? item.name ?? ''), c: item.c || item.color || '#38bdf8', seriesIdx: idx };
      return { n: String(item ?? ''), c: '#38bdf8', seriesIdx: idx };
    });
  }
  const cfg = effCfg || spec?.cfg || {};
  if ((kind === 'lineMulti' || kind === 'groupedBars' || kind === 'stackedBar' || kind === 'combo' || kind === 'area' || kind === 'radar') && Array.isArray(cfg.series) && cfg.series.length > 1) {
    return cfg.series.map((s, idx) => ({
      n: (s && s.name) || `Serie ${idx + 1}`,
      c: (s && s.color) || '#38bdf8',
      seriesIdx: idx
    }));
  }
  if (kind === 'comboBarLine' && (cfg.barLabel || cfg.lineLabel)) {
    const out = [];
    if (cfg.barLabel) out.push({ n: cfg.barLabel, c: cfg.barColor || '#38bdf8', seriesIdx: 0 });
    if (cfg.lineLabel) out.push({ n: cfg.lineLabel, c: cfg.lineColor || '#fbbf24', seriesIdx: 1 });
    return out;
  }
  if ((kind === 'donut' || kind === 'pie') && Array.isArray(cfg.data || cfg.segments)) {
    return (cfg.data || cfg.segments).map((d, idx) => ({
      n: String(d?.label ?? d?.name ?? `Segment ${idx + 1}`),
      c: d?.color || '#38bdf8',
      seriesIdx: idx
    }));
  }
  return [];
}

registerModule('chart', {
  category: 'Data',
  schema: { kind: 'chartKind', cfg: 'chartCfg', legend: 'legendItems' },
  render(spec, ctx = null) {
    const wrap = el('div', 'mod-col chart-wrap-interactive');
    const effAnim = spec.animate !== undefined ? spec.animate
      : (spec.cfg?.animate !== undefined ? spec.cfg.animate : ctx?.chartAnimate);
    if (effAnim === false || effAnim === 'none') {
      if (wrap.dataset) wrap.dataset.chartAnimate = 'none';
    } else if (effAnim === true) {
      if (wrap.dataset) wrap.dataset.chartAnimate = 'on';
    }
    const legPos = spec.legendPos || spec.cfg?.legendPos || (spec.showLegend === false || spec.cfg?.showLegend === false ? 'none' : 'bottom');
    if (legPos !== 'none' && wrap.dataset) wrap.dataset.legendPos = legPos;
    const seriesHiddenOverrides = {};
    const localParams = {};
    if (Array.isArray(spec.cfg?.controls)) {
      spec.cfg.controls.forEach((c) => {
        if (c && typeof c.name === 'string' && c.name && typeof c.value === 'number' && isFinite(c.value)) {
          localParams[c.name] = c.value;
        }
      });
    }

    let curSvg = null;
    let curEffCfg = null;
    let legEl = null;

    const computeCfg = () => {
      const slideParams = (ctx && ctx.bodyEl && ctx.bodyEl._showkitParams) || (ctx && ctx.params) || {};
      const mergedParams = Object.assign({}, slideParams, localParams);
      const eff = resolveChartEffectiveConfig(
        spec.kind,
        spec.cfg || {},
        Object.assign({}, ctx || {}, { params: mergedParams, seriesHiddenOverrides })
      );
      const cfg = Object.assign({}, eff);
      if (cfg.fmt === 'k') {
        cfg.fmt = (v) => (v == null || !isFinite(v)) ? '\u2013'
          : Math.round(v / 1000).toLocaleString('de-DE') + 'k';
      }
      return cfg;
    };

    const syncLegendAttrs = () => {
      if (!legEl || !curEffCfg || !Array.isArray(curEffCfg.series)) return;
      const items = typeof legEl.querySelectorAll === 'function' ? legEl.querySelectorAll('.sw') : [];
      items.forEach((sw, idx) => {
        if (idx >= curEffCfg.series.length) return;
        const s = curEffCfg.series[idx];
        sw.setAttribute('data-series-toggle', String(idx));
        sw.setAttribute('data-hidden', s && s.hidden ? 'true' : 'false');
      });
    };

    const externalLegendSubs = new Set();
    const notifyExternalLegends = () => {
      externalLegendSubs.forEach((fn) => {
        try { fn(); } catch (_) {}
      });
    };

    const rerenderChart = () => {
      curEffCfg = computeCfg();
      const nextSvg = chart(spec.kind, curEffCfg);
      if (!curSvg) {
        curSvg = nextSvg;
        wrap.appendChild(curSvg);
      } else {
        if (typeof wrap.replaceChild === 'function') {
          wrap.replaceChild(nextSvg, curSvg);
        } else if (Array.isArray(wrap.children)) {
          const i = wrap.children.indexOf(curSvg);
          if (i >= 0) wrap.children[i] = nextSvg;
          nextSvg.parentNode = wrap;
        }
        curSvg = nextSvg;
      }
      syncLegendAttrs();
      notifyExternalLegends();
    };

    rerenderChart();

    if (legPos !== 'none') {
      if (spec.legend && spec.legend.length) {
        legEl = cmpLegend(spec.legend);
        wrap.appendChild(legEl);
        syncLegendAttrs();
      } else {
        const autoEntries = extractChartLegendEntries(spec.kind, { kind: spec.kind, cfg: curEffCfg }, curEffCfg);
        if (autoEntries.length > 1 && (spec.kind === 'lineMulti' || spec.kind === 'groupedBars' || spec.kind === 'stackedBar' || spec.kind === 'combo' || spec.kind === 'area' || spec.kind === 'radar')) {
          legEl = cmpLegend(autoEntries.map((e) => [e.n, e.c]));
          if (legEl.classList) legEl.classList.add('chart-auto-legend');
          else legEl.className += ' chart-auto-legend';
          wrap.appendChild(legEl);
          syncLegendAttrs();
        }
      }
    }

    const chartRefId = spec.refId || spec.cfg?.refId;
    if (chartRefId && ctx && ctx.bodyEl) {
      if (!ctx.bodyEl._showkitChartControllers) ctx.bodyEl._showkitChartControllers = {};
      ctx.bodyEl._showkitChartControllers[chartRefId] = {
        refId: chartRefId,
        getEntries: () => extractChartLegendEntries(spec.kind, spec, curEffCfg),
        getHiddenMap: () => Object.assign({}, seriesHiddenOverrides),
        toggleSeries: (idx) => {
          if (!Number.isInteger(idx) || idx < 0) return;
          seriesHiddenOverrides[idx] = !seriesHiddenOverrides[idx];
          rerenderChart();
        },
        subscribe: (fn) => {
          externalLegendSubs.add(fn);
          return () => externalLegendSubs.delete(fn);
        }
      };
    }

    if (Array.isArray(spec.cfg?.controls) && spec.cfg.controls.length > 0 && spec.cfg.showControls !== false) {
      const ctrlBox = buildParamSlidersBox({
        title: 'Parameter',
        defs: spec.cfg.controls,
        valuesMap: localParams,
        className: 'ed-param-controls chart-direct-controls',
        onChange: () => rerenderChart(),
        onReset: () => rerenderChart()
      });
      wrap.appendChild(ctrlBox);
    }

    if (!ctx?.staticOnly) {
      attachChartHoverAndLegend({
        wrap,
        getSvg: () => curSvg,
        getCfg: () => curEffCfg,
        seriesHiddenOverrides,
        onToggleSeries: () => rerenderChart()
      });
      const bodyEl = ctx && ctx.bodyEl;
      if (bodyEl) {
        if (!Array.isArray(bodyEl._showkitParamListeners)) {
          bodyEl._showkitParamListeners = [];
        }
        bodyEl._showkitParamListeners.push(() => rerenderChart());
      }
    }

    return wrap;
  },
  validate(spec, path = 'chart') {
    const errs = [];
    if (typeof spec.kind !== 'string' || !spec.kind) {
      errs.push(path + ': chart erfordert Feld "kind"');
      return errs;
    }
    const known = new Set(chartKinds());
    if (!known.has(spec.kind)) {
      errs.push(path + ': Unbekannter Chart-Typ "' + spec.kind + '"');
      return errs;
    }
    const cfg = spec.cfg;
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) {
      errs.push(path + ': chart erfordert Objekt "cfg"');
      return errs;
    }
    const hasCats = Array.isArray(cfg.categories) || Array.isArray(cfg.labels);
    switch (spec.kind) {
      case 'bar':
        if (!Array.isArray(cfg.data) && !(hasCats && (Array.isArray(cfg.values) || Array.isArray(cfg.series)))) {
          errs.push(path + '.cfg: bar erfordert "data" oder "categories" mit "values"/"series"');
        }
        break;
      case 'donut':
      case 'pie':
        if (!Array.isArray(cfg.data) && !Array.isArray(cfg.segments) && !(hasCats && Array.isArray(cfg.values))) {
          errs.push(path + '.cfg: ' + spec.kind + ' erfordert "data", "segments" oder "categories" mit "values"');
        }
        break;
      case 'line':
        if (!Array.isArray(cfg.data) && !Array.isArray(cfg.series) && !(hasCats && Array.isArray(cfg.values))) {
          errs.push(path + '.cfg: line erfordert "data", "series" oder "categories" mit "values"');
        }
        break;
      case 'stackedBar':
        if (!Array.isArray(cfg.data) && !(hasCats && Array.isArray(cfg.series)) && !Array.isArray(cfg.series)) {
          errs.push(path + '.cfg: stackedBar erfordert "data" oder "categories" mit "series"');
        }
        break;
      case 'comboBarLine':
        if (!Array.isArray(cfg.labels) || (!cfg.bars && !cfg.line)) {
          errs.push(path + '.cfg: comboBarLine erfordert "labels" sowie "bars"/"line"');
        }
        break;
      case 'combo':
        if (!Array.isArray(cfg.series) && (!cfg.bars && !cfg.line)) {
          errs.push(path + '.cfg: combo erfordert Array "series" (Layer)');
        }
        break;
      case 'area':
        if (!Array.isArray(cfg.data) && !Array.isArray(cfg.series) && !(hasCats && Array.isArray(cfg.values))) {
          errs.push(path + '.cfg: area erfordert "data", "series" oder "categories" mit "values"');
        }
        break;
      case 'radar':
        if (!Array.isArray(cfg.series) && !Array.isArray(cfg.values)) {
          errs.push(path + '.cfg: radar erfordert "series" oder "values"');
        }
        break;
      case 'bubble':
        if (!Array.isArray(cfg.items) && !Array.isArray(cfg.points) && !Array.isArray(cfg.data)) {
          errs.push(path + '.cfg: bubble erfordert "items" oder "points"');
        }
        break;
      case 'bullet':
        if (!Array.isArray(cfg.rows)) {
          errs.push(path + '.cfg: bullet erfordert Array "rows"');
        }
        break;
      case 'lineMulti':
      case 'groupedBars':
        if (!Array.isArray(cfg.labels) || !Array.isArray(cfg.series)) {
          errs.push(path + '.cfg: ' + spec.kind + ' erfordert "labels" und "series"');
        }
        break;
      case 'hbars':
        if (!Array.isArray(cfg.rows)) {
          errs.push(path + '.cfg: hbars erfordert Array "rows"');
        }
        break;
      case 'gauge':
        if (cfg.value == null || !isFinite(Number(cfg.value))) {
          errs.push(path + '.cfg: gauge erfordert numerisches Feld "value"');
        }
        break;
      case 'waterfall':
        if (!Array.isArray(cfg.steps)) {
          errs.push(path + '.cfg: waterfall erfordert Array "steps"');
        }
        break;
      case 'xyPlot':
        if (!Array.isArray(cfg.series) && !Array.isArray(cfg.points) && !Array.isArray(cfg.data) && typeof cfg.formula !== 'string' && typeof cfg.expr !== 'string') {
          errs.push(path + '.cfg: xyPlot erfordert "series", "points"/"data" oder "formula"');
        } else if (Array.isArray(cfg.series)) {
          cfg.series.forEach((s, si) => {
            if (s && (s.mode === 'formula' || typeof s.expr === 'string' || typeof s.formula === 'string')) {
              const expr = s.expr ?? s.formula ?? '';
              const chk = validateMathExpr(expr);
              if (!chk.ok) errs.push(path + '.cfg.series[' + si + ']: ' + chk.error);
            }
          });
        }
        break;
      default:
        break;
    }
    if (typeof cfg.valueExpr === 'string' && cfg.valueExpr.trim()) {
      const chk = validateMathExpr(cfg.valueExpr);
      if (!chk.ok) errs.push(path + '.cfg.valueExpr: ' + chk.error);
    }
    return errs;
  }
});

registerModule('paramControls', {
  category: 'Data',
  schema: { title: 'string', params: 'paramList' },
  render(spec, ctx = null) {
    const defs = Array.isArray(spec.params) ? spec.params : [];
    const targetParams = (ctx && ctx.bodyEl && ctx.bodyEl._showkitParams) || (ctx && ctx.params) || {};
    defs.forEach((p) => {
      if (p && typeof p.name === 'string' && p.name && typeof p.value === 'number' && isFinite(p.value)) {
        if (targetParams[p.name] === undefined) targetParams[p.name] = p.value;
      }
    });
    const box = buildParamSlidersBox({
      title: spec.title || 'Parameter',
      defs,
      valuesMap: targetParams,
      className: 'mod-col ed-param-controls',
      onChange: (name, nv, allVals) => {
        if (ctx && ctx.params && ctx.params !== targetParams) ctx.params[name] = nv;
        emitSlideParamsUpdate(ctx && ctx.bodyEl, allVals);
      },
      onReset: (defaults) => {
        if (ctx && ctx.params && ctx.params !== targetParams) Object.assign(ctx.params, defaults);
        emitSlideParamsUpdate(ctx && ctx.bodyEl, defaults);
      }
    });
    return box;
  },
  validate(spec, path = 'paramControls') {
    const errs = [];
    if (!Array.isArray(spec.params) || !spec.params.length) {
      errs.push(path + ': paramControls erfordert nicht-leeres Array "params"');
      return errs;
    }
    spec.params.forEach((p, i) => {
      if (!p || typeof p !== 'object') {
        errs.push(path + '.params[' + i + ']: Eintrag muss ein Objekt sein');
        return;
      }
      if (typeof p.name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(p.name)) {
        errs.push(path + '.params[' + i + ']: gueltiger Parametername (z.B. "a") erforderlich');
      }
      if (p.value != null && !isFinite(Number(p.value))) {
        errs.push(path + '.params[' + i + ']: value muss numerisch sein');
      }
    });
    return errs;
  }
});

registerModule('table', {
  category: 'Data',
  schema: {
    headers: 'stringlist',
    rows: 'tableRows',
    highlightRow: 'number',
    highlightCol: 'number',
    autoBadges: 'boolean',
    compact: 'boolean'
  },
  render(spec) {
    return applyTextStyle(cmpTable(spec.headers || [], spec.rows || [], {
      highlightRow: spec.highlightRow,
      highlightCol: spec.highlightCol,
      autoBadges: Boolean(spec.autoBadges),
      compact: Boolean(spec.compact)
    }), spec);
  },
  validate(spec, path = 'table') {
    const errs = [];
    if (!Array.isArray(spec.headers)) errs.push(path + ': table erfordert Array "headers"');
    if (!Array.isArray(spec.rows)) errs.push(path + ': table erfordert Array "rows"');
    return errs;
  }
});

registerModule('stackRow', {
  category: 'Data',
  schema: { name: 'string', parts: 'stackParts', total: 'number' },
  render(spec) {
    const name = spec.name != null ? spec.name : (spec.label || '');
    const rawParts = Array.isArray(spec.parts) ? spec.parts
      : (Array.isArray(spec.items) ? spec.items : []);
    const parts = rawParts.map((p) => {
      p = p || {};
      return {
        nm: p.nm != null ? p.nm : (p.title != null ? p.title : (p.label || '')),
        v: Number(p.v != null ? p.v : p.value) || 0,
        color: p.color || p.accent || 'var(--blue, #38bdf8)'
      };
    });
    const sum = parts.reduce((acc, p) => acc + Math.max(0, p.v), 0);
    const total = (typeof spec.total === 'number' && spec.total > 0) ? spec.total : (sum || 1);
    const fmtV = spec.fmt === 'k'
      ? (v) => (v == null || !isFinite(v)) ? '\u2013' : Math.round(v / 1000).toLocaleString('de-DE') + 'k'
      : undefined;
    return stackRow(name, parts, total, fmtV);
  },
  validate(spec, path = 'stackRow') {
    const parts = Array.isArray(spec.parts) ? spec.parts : (Array.isArray(spec.items) ? spec.items : null);
    if (!parts || !parts.length) {
      return [path + ': stackRow erfordert nicht-leeres Array "parts"'];
    }
    const errs = [];
    if (spec.name != null && typeof spec.name !== 'string') {
      errs.push(path + '.name: muss ein String sein');
    }
    parts.forEach((p, i) => {
      const val = p && (p.v != null ? p.v : p.value);
      if (!p || typeof p !== 'object' || val == null || !isFinite(Number(val))) {
        errs.push(path + '.parts[' + i + ']: erfordert numerisches Feld "v"');
      }
    });
    return errs;
  }
});

registerModule('staircase', {
  category: 'Data',
  schema: { title: 'string', steps: 'staircaseSteps', color: 'color', total: 'number' },
  render(spec) {
    const rawSteps = Array.isArray(spec.steps) ? spec.steps : [];
    const steps = rawSteps.map((s) => {
      if (Array.isArray(s)) return [String(s[0] != null ? s[0] : ''), Number(s[1]) || 0];
      if (s && typeof s === 'object') {
        return [
          String(s.label != null ? s.label : (s.title != null ? s.title : '')),
          Number(s.value != null ? s.value : (s.v != null ? s.v : 0)) || 0
        ];
      }
      return ['', 0];
    });
    const maxVal = steps.reduce((mx, s) => Math.max(mx, s[1] || 0), 0);
    const total = (typeof spec.total === 'number' && spec.total > 0) ? spec.total : (maxVal || 1);
    return staircase(spec.title || '', steps, spec.color || 'var(--blue, #38bdf8)', total);
  },
  validate(spec, path = 'staircase') {
    if (!Array.isArray(spec.steps) || !spec.steps.length) {
      return [path + ': staircase erfordert nicht-leeres Array "steps"'];
    }
    const errs = [];
    spec.steps.forEach((s, i) => {
      if (Array.isArray(s)) {
        if (typeof s[0] !== 'string' || s[1] == null || !isFinite(Number(s[1]))) {
          errs.push(path + '.steps[' + i + ']: erwartet [label, wert]');
        }
      } else if (s && typeof s === 'object') {
        const lbl = s.label != null ? s.label : s.title;
        const val = s.value != null ? s.value : s.v;
        if (typeof lbl !== 'string' || val == null || !isFinite(Number(val))) {
          errs.push(path + '.steps[' + i + ']: erwartet { label, value }');
        }
      } else {
        errs.push(path + '.steps[' + i + ']: ungueltiger Stufen-Eintrag');
      }
    });
    return errs;
  }
});

registerModule('stackCol', {
  category: 'Data',
  schema: { segs: 'stackSegs', total: 'number', height: 'number' },
  render(spec) {
    const rawSegs = Array.isArray(spec.segs) ? spec.segs
      : (Array.isArray(spec.items) ? spec.items : []);
    const segs = rawSegs.map((sg) => {
      sg = sg || {};
      return {
        n: sg.n != null ? sg.n : (sg.label != null ? sg.label : (sg.title || '')),
        v: Number(sg.v != null ? sg.v : sg.value) || 0,
        c: sg.c || sg.color || sg.accent || 'var(--blue, #38bdf8)'
      };
    });
    const sum = segs.reduce((acc, sg) => acc + Math.max(0, sg.v), 0);
    const total = (typeof spec.total === 'number' && spec.total > 0) ? spec.total : (sum || 1);
    const height = (typeof spec.height === 'number' && spec.height > 0) ? spec.height : 260;
    return stackCol(segs, total, height);
  },
  validate(spec, path = 'stackCol') {
    const segs = Array.isArray(spec.segs) ? spec.segs : (Array.isArray(spec.items) ? spec.items : null);
    if (!segs || !segs.length) {
      return [path + ': stackCol erfordert nicht-leeres Array "segs"'];
    }
    const errs = [];
    segs.forEach((sg, i) => {
      const val = sg && (sg.v != null ? sg.v : sg.value);
      if (!sg || typeof sg !== 'object' || val == null || !isFinite(Number(val))) {
        errs.push(path + '.segs[' + i + ']: erfordert numerisches Feld "v"');
      }
    });
    return errs;
  }
});

registerModule('stackLegend', {
  category: 'Data',
  schema: { segs: 'stackSegs' },
  render(spec, ctx = null) {
    if (spec.chartRefId) {
      const slideMods = (ctx && (ctx.slideModules || ctx.modules)) || [];
      const linked = slideMods.find((m) => m && m.type === 'chart' && (m.refId === spec.chartRefId || m.cfg?.refId === spec.chartRefId));
      let entries = [];
      if (linked) {
        const eff = resolveChartEffectiveConfig(linked.kind, linked.cfg || {}, ctx || {});
        entries = extractChartLegendEntries(linked.kind, linked, eff);
      }
      if (!entries.length && Array.isArray(spec.segs)) {
        entries = spec.segs.map((sg, idx) => ({
          n: sg?.n ?? sg?.label ?? sg?.title ?? '',
          c: sg?.c || sg?.color || sg?.accent || 'var(--blue, #38bdf8)',
          seriesIdx: idx
        }));
      }
      const leg = cmpLegend(entries.map((e) => [e.n, e.c]));
      if (leg.classList) leg.classList.add('detached-chart-legend');
      else leg.className += ' detached-chart-legend';
      if (leg.dataset) {
        leg.dataset.chartRef = spec.chartRefId;
        leg.dataset.legendLayout = spec.layout || 'horizontal';
      }
      const syncSwatches = (hiddenMap = {}) => {
        const items = typeof leg.querySelectorAll === 'function' ? leg.querySelectorAll('.sw') : (leg.children || []);
        items.forEach((sw, idx) => {
          sw.setAttribute('data-series-toggle', String(idx));
          sw.setAttribute('data-hidden', hiddenMap[idx] ? 'true' : 'false');
        });
      };
      syncSwatches({});
      if (!ctx?.staticOnly && ctx?.bodyEl) {
        leg.addEventListener('click', (e) => {
          const sw = e.target && typeof e.target.closest === 'function' ? e.target.closest('.sw[data-series-toggle]') : null;
          if (!sw) return;
          const idx = Number(sw.getAttribute('data-series-toggle'));
          const ctrl = ctx.bodyEl._showkitChartControllers?.[spec.chartRefId];
          if (ctrl && typeof ctrl.toggleSeries === 'function') {
            ctrl.toggleSeries(idx);
            syncSwatches(ctrl.getHiddenMap());
          }
        });
        Promise.resolve().then(() => {
          const ctrl = ctx.bodyEl?._showkitChartControllers?.[spec.chartRefId];
          if (ctrl && typeof ctrl.subscribe === 'function') {
            syncSwatches(ctrl.getHiddenMap());
            ctrl.subscribe(() => syncSwatches(ctrl.getHiddenMap()));
          }
        });
      }
      return leg;
    }
    const rawSegs = Array.isArray(spec.segs) ? spec.segs
      : (Array.isArray(spec.items) ? spec.items : []);
    const segs = rawSegs.map((sg) => {
      sg = sg || {};
      return {
        n: sg.n != null ? sg.n : (sg.label != null ? sg.label : (sg.title || '')),
        v: sg.v != null ? sg.v : sg.value,
        c: sg.c || sg.color || sg.accent || 'var(--blue, #38bdf8)'
      };
    });
    const out = stackLegend(segs);
    if (spec.layout && out.dataset) out.dataset.legendLayout = spec.layout;
    return out;
  },
  validate(spec, path = 'stackLegend') {
    if (typeof spec.chartRefId === 'string' && spec.chartRefId.trim()) return [];
    const segs = Array.isArray(spec.segs) ? spec.segs : (Array.isArray(spec.items) ? spec.items : null);
    if (!segs || !segs.length) {
      return [path + ': stackLegend erfordert nicht-leeres Array "segs"'];
    }
    const errs = [];
    segs.forEach((sg, i) => {
      const name = sg && (sg.n != null ? sg.n : (sg.label != null ? sg.label : sg.title));
      if (!sg || typeof sg !== 'object' || typeof name !== 'string') {
        errs.push(path + '.segs[' + i + ']: erfordert Feld "n" (String)');
      }
    });
    return errs;
  }
});

// ---- Kategorie: Layout ----

registerModule('panel', {
  category: 'Layout',
  schema: { title: 'string' },
  container: true,
  render(spec) {
    const inner = el('div', 'mod-col');
    renderModules(spec.modules, inner);
    if (spec.grow) inner.style.flex = String(spec.grow);
    return applyTextStyle(cmpPanel(spec.title || '', inner), spec);
  },
  validate(spec, path = 'panel') {
    return (spec.modules == null || Array.isArray(spec.modules))
      ? []
      : [path + ': panel.modules muss ein Array sein'];
  }
});

registerModule('grid2', {
  category: 'Layout',
  schema: {},
  container: true,
  render(spec) {
    const g = el('div', 'grid2');
    (spec.columns || [{}, {}]).forEach((col, i) => {
      col = col || {};
      const p = el('div', 'panel');
      if (col.title) {
        const h = el('div', 'p-title');
        h.textContent = col.title;
        p.appendChild(h);
      }
      const inner = el('div', 'mod-col');
      renderModules(col.modules, inner);
      p.appendChild(inner);
      g.appendChild(p);
    });
    return g;
  },
  validate(spec, path = 'grid2') {
    return (spec.columns == null || Array.isArray(spec.columns))
      ? []
      : [path + ': grid2.columns muss ein Array sein'];
  }
});

registerModule('foot', {
  category: 'Layout',
  schema: { html: 'textarea' },
  render(spec) {
    return applyTextStyle(cmpFoot(spec.html || ''), spec);
  },
  validate(spec, path = 'foot') {
    return typeof spec.html === 'string' ? [] : [path + ': foot erfordert Feld "html" (String)'];
  }
});

registerModule('image', {
  category: 'Layout',
  schema: { src: 'string', alt: 'string', caption: 'string', badge: 'string', badgeColor: 'color', fit: 'string' },
  render(spec) {
    const wrap = el('figure', 'mod-image');
    const frame = typeof spec.frame === 'string' && spec.frame !== 'none' ? spec.frame.trim() : '';
    if (frame) wrap.classList.add('mod-image-frame-' + frame);
    const src = typeof spec.src === 'string' ? spec.src.trim() : '';
    const hasBox = !src || Boolean(frame) || spec.bordered === true;
    wrap.style.cssText = 'margin:0;position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:110px;border-radius:'
      + (spec.rounded === false ? '0' : '10px')
      + ';overflow:hidden;background:' + (hasBox ? 'rgba(15,23,42,0.55)' : 'transparent')
      + ';border:' + (hasBox ? '1px solid var(--line, #22304d)' : 'none') + ';box-sizing:border-box;';
    if (frame === 'browser') {
      const chrome = el('div', 'mod-image-chrome');
      chrome.innerHTML = '<span></span><span></span><span></span>';
      wrap.appendChild(chrome);
    } else if (frame === 'phone') {
      wrap.appendChild(el('div', 'mod-image-notch'));
    }
    const mediaBox = el('div', 'mod-image-media');
    mediaBox.style.cssText = 'position:relative;flex:1;min-height:80px;display:flex;align-items:center;justify-content:center;overflow:hidden;';

    if (src) {
      const img = el('img', 'mod-image-el');
      img.src = src;
      img.alt = spec.alt || spec.caption || 'Bild';
      img.style.cssText = 'width:100%;height:100%;display:block;object-fit:' + (spec.fit === 'cover' ? 'cover' : 'contain') + ';';
      const objPos = spec.objectPosition || (spec.focusX != null || spec.focusY != null ? `${spec.focusX ?? 50}% ${spec.focusY ?? 50}%` : '');
      if (typeof objPos === 'string' && objPos.trim()) {
        img.style.objectPosition = objPos.trim();
      }
      const zoom = Number(spec.zoom);
      if (Number.isFinite(zoom) && zoom > 1) {
        const z = Math.min(2.5, Math.max(1, zoom));
        img.style.transform = 'scale(' + z + ')';
      }
      if ((spec.filter || spec.filters) && typeof (spec.filter || spec.filters) === 'object') {
        const f = spec.filter || spec.filters;
        const parts = [];
        if (f.brightness != null && isFinite(Number(f.brightness))) parts.push('brightness(' + Number(f.brightness) + ')');
        if (f.contrast != null && isFinite(Number(f.contrast))) parts.push('contrast(' + Number(f.contrast) + ')');
        if (f.saturate != null && isFinite(Number(f.saturate))) parts.push('saturate(' + Number(f.saturate) + ')');
        if (f.grayscale != null && isFinite(Number(f.grayscale))) parts.push('grayscale(' + Number(f.grayscale) + ')');
        if (f.blur != null && isFinite(Number(f.blur))) parts.push('blur(' + Number(f.blur) + 'px)');
        if (parts.length) img.style.filter = parts.join(' ');
      }
      mediaBox.appendChild(img);
    } else {
      const placeholder = el('div', 'mod-image-placeholder');
      placeholder.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:14px;color:var(--mut, #93a4bf);text-align:center;font-size:13px;';
      placeholder.innerHTML =
        '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:var(--blue, #38bdf8);opacity:0.85"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>' +
        '<span>' + (spec.alt || 'Bild / Logo / Grafik') + '</span>';
      mediaBox.appendChild(placeholder);
    }

    if (spec.badge && String(spec.badge).trim()) {
      const badgeEl = el('span', 'mod-image-badge');
      const bc = spec.badgeColor || 'var(--blue, #38bdf8)';
      badgeEl.textContent = String(spec.badge).trim();
      badgeEl.style.cssText = 'position:absolute;top:10px;right:10px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:0.02em;background:' + bc + ';color:#070d1a;box-shadow:0 4px 12px rgba(0,0,0,0.45);';
      mediaBox.appendChild(badgeEl);
    }

    wrap.appendChild(mediaBox);
    if (frame === 'laptop') {
      wrap.appendChild(el('div', 'mod-image-base'));
    }

    if (spec.caption && String(spec.caption).trim()) {
      const cap = el('figcaption', 'mod-image-caption', String(spec.caption).trim());
      cap.style.cssText = 'padding:6px 10px;font-size:12px;color:var(--mut, #93a4bf);background:var(--panel2, rgba(7,13,26,0.72));border-top:1px solid var(--line, #22304d);text-align:center;';
      wrap.appendChild(cap);
    }

    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'image') {
    if (spec.src != null && typeof spec.src !== 'string') {
      return [path + ': image.src muss ein String sein'];
    }
    return [];
  }
});

/**
 * Parst eine Video-Quelle (lokale MP4/WebM/MOV, direkte URL oder YouTube/Vimeo/Loom-Link)
 * in normalisierte Provider-, Embed- und Poster-Metadaten (zero-dependency, browser-safe).
 */
export function parseVideoSource(rawSrc, opts = {}) {
  const src = typeof rawSrc === 'string' ? rawSrc.trim() : '';
  if (!src) {
    return { provider: 'empty', id: '', src: '', embedUrl: '', autoplayEmbedUrl: '', posterFallback: '', label: 'Video' };
  }

  const startSec = Math.max(0, Math.floor(Number(opts.startTime) || 0));
  const muted = Boolean(opts.muted);
  const loop = Boolean(opts.loop);
  const controls = opts.controls !== false;

  // 1) YouTube (watch?v=, youtu.be/, embed/, shorts/)
  const ytMatch = src.match(/(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtube-nocookie\.com\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (ytMatch) {
    const id = ytMatch[1];
    const buildYt = (auto) => {
      const q = ['rel=0', 'modestbranding=1', 'enablejsapi=1'];
      if (startSec > 0) q.push('start=' + startSec);
      if (!controls) q.push('controls=0');
      if (muted || auto) q.push('mute=1');
      if (loop) q.push('loop=1', 'playlist=' + id);
      if (auto) q.push('autoplay=1');
      return 'https://www.youtube-nocookie.com/embed/' + id + '?' + q.join('&');
    };
    return {
      provider: 'youtube',
      id,
      src,
      embedUrl: buildYt(false),
      autoplayEmbedUrl: buildYt(true),
      posterFallback: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      label: 'YouTube'
    };
  }

  // 2) Vimeo (vimeo.com/<id>, player.vimeo.com/video/<id>)
  const vimMatch = src.match(/(?:player\.vimeo\.com\/video\/|vimeo\.com\/(?:channels\/[^/]+\/|groups\/[^/]+\/videos\/|video\/)?)(\d{6,12})/i);
  if (vimMatch) {
    const id = vimMatch[1];
    const hash = startSec > 0 ? '#t=' + startSec + 's' : '';
    const buildVim = (auto) => {
      const q = ['dnt=1'];
      if (muted || auto) q.push('muted=1');
      if (loop) q.push('loop=1');
      if (!controls) q.push('controls=0');
      if (auto) q.push('autoplay=1');
      return 'https://player.vimeo.com/video/' + id + '?' + q.join('&') + hash;
    };
    return {
      provider: 'vimeo',
      id,
      src,
      embedUrl: buildVim(false),
      autoplayEmbedUrl: buildVim(true),
      posterFallback: '',
      label: 'Vimeo'
    };
  }

  // 3) Loom (loom.com/share/<id>, loom.com/embed/<id>)
  const loomMatch = src.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]{16,40})/i);
  if (loomMatch) {
    const id = loomMatch[1];
    const qBase = 'hide_owner=true&hide_share=true' + (startSec > 0 ? '&t=' + startSec : '');
    return {
      provider: 'loom',
      id,
      src,
      embedUrl: 'https://www.loom.com/embed/' + id + '?' + qBase,
      autoplayEmbedUrl: 'https://www.loom.com/embed/' + id + '?' + qBase + '&autoplay=1',
      posterFallback: '',
      label: 'Loom'
    };
  }

  // 4) Lokale Datei (assets/..., shared-assets/...), data:video/* oder direkte Video-URL
  const extMatch = src.split('?')[0].split('#')[0].match(/\.([a-z0-9]+)$/i);
  const label = extMatch ? extMatch[1].toUpperCase() : (src.startsWith('data:video/') ? 'VIDEO' : 'MP4');
  return {
    provider: 'html5',
    id: '',
    src,
    embedUrl: '',
    autoplayEmbedUrl: '',
    posterFallback: '',
    label
  };
}

registerModule('video', {
  category: 'Layout',
  schema: {
    src: 'string',
    poster: 'string',
    caption: 'string',
    autoplay: 'boolean',
    loop: 'boolean',
    muted: 'boolean',
    controls: 'boolean',
    startTime: 'number',
    endTime: 'number',
    fit: 'string',
    rounded: 'boolean'
  },
  render(spec) {
    const wrap = el('figure', 'mod-video');
    wrap.style.cssText = 'margin:0;position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:140px;border-radius:' + (spec.rounded === false ? '0' : '10px') + ';overflow:hidden;background:rgba(7,13,26,0.88);border:1px solid var(--line, #22304d);box-sizing:border-box;';

    const mediaBox = el('div', 'mod-video-media');
    mediaBox.style.cssText = 'position:relative;flex:1;min-height:110px;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#020617;';

    const parsed = parseVideoSource(spec.src, spec);
    const posterUrl = (typeof spec.poster === 'string' && spec.poster.trim())
      ? spec.poster.trim()
      : parsed.posterFallback;
    const startSec = Math.max(0, Number(spec.startTime) || 0);
    const endSec = Math.max(0, Number(spec.endTime) || 0);

    const playerHost = el('div', 'mod-video-player');
    playerHost.style.cssText = 'width:100%;height:100%;display:flex;align-items:center;justify-content:center;';

    if (parsed.provider === 'html5') {
      const vid = el('video', 'mod-video-el');
      vid.src = parsed.src;
      vid.controls = spec.controls !== false;
      vid.loop = Boolean(spec.loop);
      vid.muted = Boolean(spec.muted || spec.autoplay);
      vid.playsInline = true;
      vid.setAttribute('playsinline', '');
      vid.preload = 'metadata';
      if (posterUrl) vid.poster = posterUrl;
      if (spec.autoplay) vid.dataset.autoplay = '1';
      if (startSec > 0) vid.dataset.startTime = String(startSec);
      if (endSec > startSec) vid.dataset.endTime = String(endSec);
      vid.style.cssText = 'width:100%;height:100%;display:block;object-fit:' + (spec.fit === 'cover' ? 'cover' : 'contain') + ';background:#020617;';
      if (endSec > startSec && typeof vid.addEventListener === 'function') {
        vid.addEventListener('timeupdate', () => {
          if (vid.currentTime >= endSec) {
            if (spec.loop) {
              vid.currentTime = startSec;
            } else {
              vid.pause();
            }
          }
        });
      }
      playerHost.appendChild(vid);
    } else if (parsed.provider === 'youtube' || parsed.provider === 'vimeo' || parsed.provider === 'loom') {
      const iframe = el('iframe', 'mod-video-iframe');
      iframe.src = parsed.embedUrl;
      iframe.title = spec.caption || (parsed.label + ' Video');
      iframe.setAttribute('frameborder', '0');
      iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen');
      iframe.setAttribute('allowfullscreen', '');
      iframe.setAttribute('loading', 'lazy');
      iframe.dataset.videoProvider = parsed.provider;
      iframe.dataset.embedBase = parsed.embedUrl;
      iframe.dataset.embedAutoplay = parsed.autoplayEmbedUrl;
      if (spec.autoplay) iframe.dataset.autoplay = '1';
      iframe.style.cssText = 'width:100%;height:100%;border:0;display:block;background:#020617;';
      playerHost.appendChild(iframe);
    } else {
      const placeholder = el('div', 'mod-video-placeholder');
      placeholder.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;color:var(--mut, #93a4bf);text-align:center;font-size:13px;';
      placeholder.innerHTML =
        '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:var(--blue, #38bdf8);opacity:0.9"><rect x="2" y="4" width="20" height="16" rx="2.5"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg>' +
        '<span>Video (MP4 / WebM / YouTube / Vimeo / Loom)</span>';
      playerHost.appendChild(placeholder);
    }
    mediaBox.appendChild(playerHost);

    // Print / PDF / PPTX statische Poster-Karte (nur bei @media print oder .showkit-static-export sichtbar)
    const printCard = el('div', 'mod-video-print-card');
    if (posterUrl) {
      const pImg = el('img', 'mod-video-print-poster');
      pImg.src = posterUrl;
      pImg.alt = spec.caption || 'Video-Vorschau';
      printCard.appendChild(pImg);
    }
    const overlay = el('div', 'mod-video-print-overlay');
    const playPill = el('span', 'mod-video-play-pill', '▶ ' + (parsed.label || 'Video'));
    overlay.appendChild(playPill);
    const metaLabel = (spec.caption && String(spec.caption).trim())
      ? String(spec.caption).trim()
      : (parsed.src ? parsed.src.replace(/^https?:\/\//i, '').slice(0, 56) : 'Video');
    const metaEl = el('span', 'mod-video-print-title', metaLabel);
    overlay.appendChild(metaEl);
    printCard.appendChild(overlay);
    mediaBox.appendChild(printCard);

    wrap.appendChild(mediaBox);

    if (spec.caption && String(spec.caption).trim()) {
      const cap = el('figcaption', 'mod-video-caption', String(spec.caption).trim());
      cap.style.cssText = 'padding:6px 10px;font-size:12px;color:var(--mut, #93a4bf);background:var(--panel2, rgba(7,13,26,0.78));border-top:1px solid var(--line, #22304d);text-align:center;';
      wrap.appendChild(cap);
    }

    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'video') {
    const errs = [];
    if (spec.src != null && typeof spec.src !== 'string') errs.push(path + ': video.src muss ein String sein');
    if (spec.poster != null && typeof spec.poster !== 'string') errs.push(path + ': video.poster muss ein String sein');
    if (spec.startTime != null && (typeof spec.startTime !== 'number' || !Number.isFinite(spec.startTime) || spec.startTime < 0)) {
      errs.push(path + ': video.startTime muss eine nicht-negative Zahl sein');
    }
    if (spec.endTime != null && (typeof spec.endTime !== 'number' || !Number.isFinite(spec.endTime) || spec.endTime < 0)) {
      errs.push(path + ': video.endTime muss eine nicht-negative Zahl sein');
    }
    return errs;
  }
});

function escCodeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const CODE_KEYWORDS = new Set([
  'const', 'let', 'var', 'function', 'return', 'if', 'else', 'for', 'while', 'switch',
  'case', 'break', 'continue', 'import', 'from', 'export', 'default', 'async', 'await',
  'try', 'catch', 'finally', 'throw', 'new', 'class', 'extends', 'typeof', 'true',
  'false', 'null', 'undefined', 'def', 'elif', 'in', 'not', 'and', 'or', 'None',
  'True', 'False', 'with', 'as', 'interface', 'type', 'enum', 'echo', 'fi', 'then'
]);

function highlightCodeLine(rawLine, lang) {
  const line = String(rawLine ?? '');
  if (!line) return '&nbsp;';
  const out = [];
  const tokenRe = /(\/\/.*$|#.*$|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let last = 0;
  let m;
  while ((m = tokenRe.exec(line)) !== null) {
    if (m.index > last) out.push(escCodeHtml(line.slice(last, m.index)));
    const tok = m[0];
    if (tok.startsWith('//') || tok.startsWith('/*') || (tok.startsWith('#') && lang !== 'html' && lang !== 'css')) {
      out.push('<span class="tok-cmt">' + escCodeHtml(tok) + '</span>');
    } else if (tok.startsWith('"') || tok.startsWith('\'') || tok.startsWith('`')) {
      out.push('<span class="tok-str">' + escCodeHtml(tok) + '</span>');
    } else if (/^\d/.test(tok)) {
      out.push('<span class="tok-num">' + escCodeHtml(tok) + '</span>');
    } else if (CODE_KEYWORDS.has(tok)) {
      out.push('<span class="tok-kw">' + escCodeHtml(tok) + '</span>');
    } else {
      out.push(escCodeHtml(tok));
    }
    last = m.index + tok.length;
  }
  if (last < line.length) out.push(escCodeHtml(line.slice(last)));
  return out.join('');
}

function parseHighlightLines(raw) {
  const set = new Set();
  if (Array.isArray(raw)) {
    raw.forEach((n) => {
      const num = Number(n);
      if (Number.isInteger(num) && num > 0) set.add(num);
    });
  } else if (typeof raw === 'string') {
    raw.split(',').forEach((part) => {
      const p = part.trim();
      const range = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (range) {
        const a = parseInt(range[1], 10);
        const b = parseInt(range[2], 10);
        for (let k = Math.min(a, b); k <= Math.max(a, b); k++) set.add(k);
      } else {
        const n = parseInt(p, 10);
        if (Number.isInteger(n) && n > 0) set.add(n);
      }
    });
  }
  return set;
}

registerModule('code', {
  category: 'Text',
  schema: { code: 'textarea', lang: 'string', title: 'string', highlightLines: 'string', lineNumbers: 'bool' },
  render(spec) {
    const wrap = el('div', 'mod-code');
    const lang = String(spec.lang || 'js').toLowerCase();
    if ((spec.title && String(spec.title).trim()) || lang) {
      const head = el('div', 'mod-code-head');
      const titleEl = el('span', 'mod-code-title');
      titleEl.textContent = spec.title || 'Code';
      const langEl = el('span', 'mod-code-lang');
      langEl.textContent = lang.toUpperCase();
      head.append(titleEl, langEl);
      wrap.appendChild(head);
    }
    const pre = el('pre', 'mod-code-pre');
    const lines = String(spec.code ?? '').split('\n');
    const hl = parseHighlightLines(spec.highlightLines);
    const showNums = spec.lineNumbers !== false;
    lines.forEach((ln, idx) => {
      const row = el('div', 'mod-code-line' + (hl.has(idx + 1) ? ' hl' : ''));
      if (showNums) {
        const num = el('span', 'mod-code-ln');
        num.textContent = String(idx + 1);
        row.appendChild(num);
      }
      const codeEl = el('span', 'mod-code-src', highlightCodeLine(ln, lang));
      row.appendChild(codeEl);
      pre.appendChild(row);
    });
    wrap.appendChild(pre);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'code') {
    return typeof spec.code === 'string' ? [] : [path + ': code erfordert Feld "code" (String)'];
  }
});

registerModule('timeline', {
  category: 'Data',
  schema: { title: 'string', direction: 'select:horizontal,vertical', steps: 'json' },
  render(spec) {
    const dir = spec.direction === 'vertical' ? 'vertical' : 'horizontal';
    const wrap = el('div', 'mod-timeline dir-' + dir);
    if (spec.title) {
      const h = el('div', 'mod-timeline-title');
      h.textContent = String(spec.title);
      wrap.appendChild(h);
    }
    const track = el('div', 'mod-timeline-track');
    const steps = Array.isArray(spec.steps) ? spec.steps : [];
    steps.forEach((st, idx) => {
      const item = st && typeof st === 'object' ? st : { title: String(st ?? '') };
      const status = item.status === 'done' || item.status === 'active' ? item.status : 'open';
      const card = el('div', 'mod-tl-step status-' + status);
      const dot = el('div', 'mod-tl-dot');
      dot.textContent = status === 'done' ? '\u2713' : String(idx + 1);
      const body = el('div', 'mod-tl-body');
      if (item.date) {
        const d = el('div', 'mod-tl-date');
        d.textContent = String(item.date);
        body.appendChild(d);
      }
      const t = el('div', 'mod-tl-head');
      if (item.icon && ICON_CATALOG[item.icon]) {
        const icSpan = el('span', 'sk-inline-icon');
        icSpan.innerHTML = renderIconSvg(item.icon, { size: 18 });
        t.appendChild(icSpan);
      }
      const tSpan = el('span');
      tSpan.textContent = String(item.title || ('Schritt ' + (idx + 1)));
      t.appendChild(tSpan);
      body.appendChild(t);
      if (item.desc) {
        const desc = el('div', 'mod-tl-desc');
        desc.textContent = String(item.desc);
        body.appendChild(desc);
      }
      card.append(dot, body);
      track.appendChild(card);
    });
    wrap.appendChild(track);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'timeline') {
    if (!Array.isArray(spec.steps)) return [path + ': timeline erfordert Array "steps"'];
    if (spec.direction != null && spec.direction !== 'horizontal' && spec.direction !== 'vertical') {
      return [path + ': timeline.direction muss "horizontal" oder "vertical" sein'];
    }
    return [];
  }
});

registerModule('qr', {
  category: 'Layout',
  schema: { url: 'string', label: 'string', color: 'color', bg: 'color' },
  render(spec) {
    const wrap = el('div', 'mod-qr');
    const url = typeof spec.url === 'string' && spec.url.trim() ? spec.url.trim() : 'https://showkit.dev';
    const box = el('div', 'mod-qr-box', qrSvgString(url, {
      color: spec.color || '#0f172a',
      bg: spec.bg || '#ffffff'
    }));
    wrap.appendChild(box);
    const lblText = spec.label != null ? String(spec.label).trim() : url;
    if (lblText) {
      const lbl = el('div', 'mod-qr-label');
      lbl.textContent = lblText;
      wrap.appendChild(lbl);
    }
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'qr') {
    return typeof spec.url === 'string' && spec.url.trim().length > 0
      ? []
      : [path + ': qr erfordert nicht-leeres Feld "url"'];
  }
});

// ---- Pitch- & Praesentations-Module ----

function quoteInitials(name) {
  const skip = new Set(['dr', 'dr.', 'prof', 'prof.', 'dipl.-ing.', 'ing.']);
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !skip.has(w.toLowerCase()));
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/**
 * Erzeugt normierte Agenda-Eintraege aus den Deck-Kapiteln (topics).
 * Dient sowohl der Live-Auto-Agenda als auch dem Semi-Auto-Sync im Editor.
 * @param {Array} topics
 * @param {boolean} [includeSlides=true]
 * @param {Array} [existingItems=[]]
 * @returns {Array<{title: string, meta: string, detail: string, hidden?: boolean}>}
 */
export function buildAgendaItemsFromTopics(topics, includeSlides = true, existingItems = []) {
  const list = Array.isArray(topics) ? topics : [];
  const prevByTitle = new Map();
  if (Array.isArray(existingItems)) {
    existingItems.forEach((it) => {
      if (it && it.title) prevByTitle.set(String(it.title).trim().toLowerCase(), it);
    });
  }
  return list.map((t, idx) => {
    const title = String(t?.name || `Thema ${idx + 1}`);
    const slides = Array.isArray(t?.slides) ? t.slides : [];
    const autoMeta = `${slides.length} ${slides.length === 1 ? 'Folie' : 'Folien'}`;
    const slideTitles = slides.map((s, si) => String(s?.menuTitle || s?.title || `Folie ${si + 1}`));
    const autoDetail = includeSlides
      ? (slideTitles.slice(0, 4).join(' \u00B7 ') + (slideTitles.length > 4 ? ` +${slideTitles.length - 4}` : ''))
      : '';
    const prev = prevByTitle.get(title.trim().toLowerCase());
    const speaker = typeof t?.speaker === 'string' && t.speaker.trim() ? t.speaker.trim() : '';
    const speakerColor = typeof t?.speakerColor === 'string' && t.speakerColor.trim() ? t.speakerColor.trim() : '';
    const durationMin = typeof t?.durationMin === 'number' && Number.isFinite(t.durationMin) && t.durationMin > 0 ? t.durationMin : 0;
    const durStr = durationMin > 0 ? `${String(durationMin).replace('.', ',')} Min` : '';
    const enrichedAutoMeta = durStr ? `${durStr} \u00B7 ${autoMeta}` : autoMeta;
    const out = {
      title,
      meta: (prev && typeof prev.meta === 'string' && prev.meta.trim()) ? prev.meta : enrichedAutoMeta,
      detail: (prev && typeof prev.detail === 'string' && prev.detail.trim()) ? prev.detail : autoDetail
    };
    if (speaker || (prev && prev.speaker)) out.speaker = (prev && prev.speaker) || speaker;
    if (speakerColor || (prev && prev.speakerColor)) out.speakerColor = (prev && prev.speakerColor) || speakerColor;
    if (prev && prev.hidden) out.hidden = true;
    return out;
  });
}

registerModule('quote', {
  category: 'Text',
  schema: { text: 'string', author: 'string', role: 'string', style: 'select:accent,centered,card' },
  render(spec) {
    const allowed = new Set(['accent', 'centered', 'card']);
    const style = allowed.has(spec.style) ? spec.style : 'accent';
    const wrap = el('div', `mod-quote mod-quote-${style}`);

    const mark = el('div', 'mod-quote-mark');
    mark.textContent = '\u201C';
    wrap.appendChild(mark);

    const textEl = el('div', 'mod-quote-text');
    textEl.textContent = String(spec.text || '');
    wrap.appendChild(textEl);

    if (spec.author || spec.role) {
      const meta = el('div', 'mod-quote-meta');
      if (spec.author) {
        const av = el('div', 'mod-quote-avatar');
        av.textContent = quoteInitials(spec.author);
        meta.appendChild(av);
      }
      const who = el('div', 'mod-quote-who');
      if (spec.author) {
        const aEl = el('div', 'mod-quote-author');
        aEl.textContent = String(spec.author);
        who.appendChild(aEl);
      }
      if (spec.role) {
        const rEl = el('div', 'mod-quote-role');
        rEl.textContent = String(spec.role);
        who.appendChild(rEl);
      }
      meta.appendChild(who);
      wrap.appendChild(meta);
    }
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'quote') {
    return typeof spec.text === 'string' && spec.text.trim().length > 0
      ? []
      : [path + ': quote erfordert nicht-leeres Feld "text"'];
  }
});

registerModule('callout', {
  category: 'Text',
  schema: { variant: 'select:info,success,warning,tip', title: 'string', text: 'string' },
  render(spec) {
    const icons = {
      info: '\u2139',
      success: '\u2713',
      warning: '\u26A0',
      tip: '\u2605'
    };
    const variant = Object.prototype.hasOwnProperty.call(icons, spec.variant) ? spec.variant : 'info';
    const wrap = el('div', `mod-callout mod-callout-${variant}`);

    const ic = el('div', 'mod-callout-icon');
    if (spec.icon && ICON_CATALOG[spec.icon]) {
      ic.innerHTML = '<span class="sk-inline-icon">' + renderIconSvg(spec.icon, { size: 18 }) + '</span>';
    } else {
      ic.textContent = icons[variant];
    }
    wrap.appendChild(ic);

    const body = el('div', 'mod-callout-body');
    if (spec.title) {
      const tEl = el('div', 'mod-callout-title');
      tEl.textContent = String(spec.title);
      body.appendChild(tEl);
    }
    if (spec.text) {
      const pEl = el('div', 'mod-callout-text');
      pEl.textContent = String(spec.text);
      body.appendChild(pEl);
    }
    wrap.appendChild(body);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'callout') {
    const hasTitle = typeof spec.title === 'string' && spec.title.trim().length > 0;
    const hasText = typeof spec.text === 'string' && spec.text.trim().length > 0;
    return (hasTitle || hasText)
      ? []
      : [path + ': callout erfordert "title" oder "text"'];
  }
});

registerModule('compare', {
  category: 'Layout',
  schema: {
    leftTitle: 'string',
    leftTone: 'select:neutral,negative,positive,accent',
    leftItems: 'array',
    rightTitle: 'string',
    rightTone: 'select:neutral,negative,positive,accent',
    rightItems: 'array',
    highlightSide: 'select:none,left,right'
  },
  render(spec) {
    const wrap = el('div', 'mod-compare');
    const tones = new Set(['neutral', 'negative', 'positive', 'accent']);
    const glyphs = { positive: '\u2713', negative: '\u2715', accent: '\u2605', neutral: '\u2022' };
    const sides = [
      {
        title: spec.leftTitle || 'Vorher',
        tone: tones.has(spec.leftTone) ? spec.leftTone : 'negative',
        items: Array.isArray(spec.leftItems) ? spec.leftItems : [],
        highlighted: spec.highlightSide === 'left'
      },
      {
        title: spec.rightTitle || 'Nachher',
        tone: tones.has(spec.rightTone) ? spec.rightTone : 'positive',
        items: Array.isArray(spec.rightItems) ? spec.rightItems : [],
        highlighted: spec.highlightSide === 'right'
      }
    ];
    sides.forEach((side) => {
      const col = el('div', `mod-compare-col mod-compare-tone-${side.tone}${side.highlighted ? ' is-highlighted' : ''}`);
      const head = el('div', 'mod-compare-head');
      const badge = el('span', 'mod-compare-badge');
      badge.textContent = glyphs[side.tone] || '\u2022';
      const titleSpan = el('span');
      titleSpan.textContent = String(side.title);
      head.append(badge, titleSpan);
      col.appendChild(head);

      const ul = el('ul', 'mod-compare-list');
      side.items.forEach((item) => {
        const li = el('li');
        const g = el('span', 'mod-compare-item-glyph');
        g.textContent = glyphs[side.tone] || '\u2022';
        const txt = el('span');
        txt.textContent = String(item ?? '');
        li.append(g, txt);
        ul.appendChild(li);
      });
      col.appendChild(ul);
      wrap.appendChild(col);
    });
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'compare') {
    const l = Array.isArray(spec.leftItems) ? spec.leftItems : [];
    const r = Array.isArray(spec.rightItems) ? spec.rightItems : [];
    return (l.length > 0 || r.length > 0)
      ? []
      : [path + ': compare erfordert nicht-leere Listen "leftItems" oder "rightItems"'];
  }
});

registerModule('agenda', {
  category: 'Text',
  schema: {
    mode: 'select:auto,semi,manual',
    title: 'string',
    columns: 'select:1,2',
    includeSlides: 'boolean',
    showActive: 'boolean',
    activeIndex: 'number',
    items: 'array'
  },
  render(spec, ctx = null) {
    const mode = (spec.mode === 'semi' || spec.mode === 'manual') ? spec.mode : 'auto';
    const includeSlides = spec.includeSlides !== false;
    const showActive = spec.showActive !== false;
    const hasCtxTopics = !!(ctx && Array.isArray(ctx.topics) && ctx.topics.length);
    const cols = Number(spec.columns) === 2 ? 2 : 1;

    let rows;
    if (mode === 'auto') {
      if (hasCtxTopics) {
        rows = buildAgendaItemsFromTopics(ctx.topics, includeSlides);
      } else if (Array.isArray(spec.items) && spec.items.length) {
        rows = spec.items.filter((it) => it && !it.hidden);
      } else {
        rows = [
          { title: 'Ausgangslage & Ziel', meta: '01', detail: 'Automatisch aus Themen' },
          { title: 'Lösung & Aufbau', meta: '02', detail: 'Aktuelles Kapitel markiert' },
          { title: 'Roadmap & Ausblick', meta: '03', detail: 'Live aktualisiert' }
        ];
      }
    } else {
      const src = Array.isArray(spec.items) && spec.items.length
        ? spec.items
        : (hasCtxTopics ? buildAgendaItemsFromTopics(ctx.topics, includeSlides) : []);
      rows = src.filter((it) => it && !it.hidden);
    }

    let activeIdx = -1;
    if (showActive) {
      if (mode === 'auto') {
        if (hasCtxTopics && typeof ctx.topicIdx === 'number' && ctx.topicIdx >= 0) {
          activeIdx = ctx.topicIdx;
        } else if (Number.isInteger(spec.activeIndex)) {
          activeIdx = spec.activeIndex;
        }
      } else if (mode === 'semi' && hasCtxTopics && typeof ctx.topicIdx === 'number' && ctx.topicIdx >= 0) {
        const curName = String(ctx.topics[ctx.topicIdx]?.name || '').trim().toLowerCase();
        const match = curName ? rows.findIndex((r) => String(r.title || '').trim().toLowerCase() === curName) : -1;
        if (match >= 0) activeIdx = match;
        else if (ctx.topicIdx < rows.length) activeIdx = ctx.topicIdx;
      } else if (Number.isInteger(spec.activeIndex)) {
        activeIdx = spec.activeIndex;
      }
    }

    const sizeCls = spec.size === 'compact' ? ' mod-agenda-compact' : (spec.size === 'large' ? ' mod-agenda-large' : '');
    const wrap = el('div', 'mod-agenda' + (cols === 2 ? ' mod-agenda-2col' : '') + sizeCls);
    if (spec.title) {
      const head = el('div', 'mod-agenda-head');
      const tEl = el('div', 'mod-agenda-title');
      tEl.textContent = String(spec.title);
      const subEl = el('div', 'mod-agenda-sub');
      subEl.textContent = `${rows.length} ${rows.length === 1 ? 'Punkt' : 'Punkte'}`;
      head.append(tEl, subEl);
      wrap.appendChild(head);
    }

    const list = el('ol', 'mod-agenda-list');
    rows.forEach((item, idx) => {
      const cls = 'mod-agenda-item'
        + (idx === activeIdx ? ' is-active' : '')
        + (activeIdx >= 0 && idx < activeIdx ? ' is-past' : '');
      const li = el('li', cls);

      const num = el('div', 'mod-agenda-num');
      num.textContent = String(idx + 1).padStart(2, '0');
      li.appendChild(num);

      const body = el('div', 'mod-agenda-body');
      const itemTitle = el('div', 'mod-agenda-item-title');
      itemTitle.textContent = String(item?.title || `Abschnitt ${idx + 1}`);
      body.appendChild(itemTitle);
      if (item?.detail) {
        const detailEl = el('div', 'mod-agenda-detail');
        detailEl.textContent = String(item.detail);
        body.appendChild(detailEl);
      }
      li.appendChild(body);

      if (item?.speaker || item?.meta) {
        const rightWrap = el('div', 'mod-agenda-right');
        if (item?.speaker) {
          const spPill = el('span', 'mod-agenda-speaker');
          spPill.textContent = String(item.speaker);
          if (item.speakerColor) {
            spPill.style.borderColor = item.speakerColor;
            spPill.style.color = item.speakerColor;
          }
          rightWrap.appendChild(spPill);
        }
        if (item?.meta) {
          const metaEl = el('div', 'mod-agenda-meta');
          metaEl.textContent = String(item.meta);
          rightWrap.appendChild(metaEl);
        }
        li.appendChild(rightWrap);
      }
      list.appendChild(li);
    });
    wrap.appendChild(list);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'agenda') {
    if (spec.mode === 'semi' || spec.mode === 'manual') {
      return Array.isArray(spec.items) && spec.items.length > 0
        ? []
        : [path + ': agenda im Modus "' + spec.mode + '" erfordert mindestens einen Eintrag in "items"'];
    }
    return [];
  }
});

registerModule('pricing', {
  category: 'Layout',
  schema: { tiers: 'array' },
  render(spec) {
    const tiers = Array.isArray(spec.tiers) ? spec.tiers : [];
    const cols = Math.min(4, Math.max(1, tiers.length || 3));
    const wrap = el('div', `mod-pricing mod-pricing-cols-${cols}`);

    tiers.forEach((tier, idx) => {
      const card = el('div', 'mod-pricing-tier' + (tier?.featured ? ' is-featured' : ''));
      if (tier?.badge) {
        const badge = el('span', 'mod-pricing-badge');
        badge.textContent = String(tier.badge);
        card.appendChild(badge);
      }
      const name = el('div', 'mod-pricing-name');
      name.textContent = String(tier?.name || `Paket ${idx + 1}`);
      card.appendChild(name);

      const pRow = el('div', 'mod-pricing-price-row');
      const price = el('div', 'mod-pricing-price');
      price.textContent = String(tier?.price ?? '');
      pRow.appendChild(price);
      if (tier?.period) {
        const per = el('div', 'mod-pricing-period');
        per.textContent = String(tier.period);
        pRow.appendChild(per);
      }
      card.appendChild(pRow);

      const feats = Array.isArray(tier?.features) ? tier.features : [];
      const ul = el('ul', 'mod-pricing-features');
      feats.forEach((f) => {
        const li = el('li');
        const ck = el('span', 'mod-pricing-check');
        ck.textContent = '\u2713';
        const tx = el('span');
        tx.textContent = String(f ?? '');
        li.append(ck, tx);
        ul.appendChild(li);
      });
      card.appendChild(ul);

      if (tier?.cta) {
        const cta = el('div', 'mod-pricing-cta');
        cta.textContent = String(tier.cta);
        card.appendChild(cta);
      }
      wrap.appendChild(card);
    });
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'pricing') {
    return Array.isArray(spec.tiers) && spec.tiers.length > 0
      ? []
      : [path + ': pricing erfordert mindestens einen Eintrag in "tiers"'];
  }
});

registerModule('funnel', {
  category: 'Data',
  schema: { title: 'string', showRates: 'boolean', steps: 'array' },
  render(spec) {
    const wrap = el('div', 'mod-funnel');
    if (spec.title) {
      const t = el('div', 'mod-funnel-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    const steps = Array.isArray(spec.steps) ? spec.steps : [];
    const palette = ['#38bdf8', '#818cf8', '#c084fc', '#34d399', '#fbbf24'];
    const maxVal = Math.max(...steps.map((s) => Math.abs(Number(s?.value) || 0)), 1);
    const firstVal = Math.max(1, Math.abs(Number(steps[0]?.value) || maxVal));
    const showRates = spec.showRates !== false;

    const rows = el('div', 'mod-funnel-rows');
    steps.forEach((st, idx) => {
      const val = Number(st?.value) || 0;
      const pctWidth = Math.max(14, Math.min(100, Math.round((Math.abs(val) / maxVal) * 100)));
      const rateRaw = (Math.abs(val) / firstVal) * 100;
      const rateStr = idx === 0
        ? '100%'
        : (rateRaw >= 10 ? Math.round(rateRaw) + '%' : rateRaw.toFixed(1) + '%');

      const row = el('div', 'mod-funnel-row');
      const lbl = el('div', 'mod-funnel-label');
      lbl.textContent = String(st?.label || `Stufe ${idx + 1}`);

      const track = el('div', 'mod-funnel-track');
      const bar = el('div', 'mod-funnel-bar');
      bar.style.width = pctWidth + '%';
      bar.style.background = st?.color || palette[idx % palette.length];
      track.appendChild(bar);

      const valWrap = el('div', 'mod-funnel-val');
      const numEl = el('span', 'mod-funnel-num');
      numEl.textContent = nf(val) + (st?.unit ? ' ' + st.unit : '');
      valWrap.appendChild(numEl);
      if (showRates) {
        const rateEl = el('span', 'mod-funnel-rate');
        rateEl.textContent = rateStr;
        valWrap.appendChild(rateEl);
      }
      row.append(lbl, track, valWrap);
      rows.appendChild(row);
    });
    wrap.appendChild(rows);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'funnel') {
    return Array.isArray(spec.steps) && spec.steps.length > 0
      ? []
      : [path + ': funnel erfordert mindestens eine Stufe in "steps"'];
  }
});

registerModule('tags', {
  category: 'Layout',
  schema: { title: 'string', style: 'select:pill,card,outline', items: 'array' },
  render(spec) {
    const allowedStyles = new Set(['pill', 'card', 'outline']);
    const allowedTones = new Set(['blue', 'green', 'purple', 'amber', 'red', 'neutral']);
    const style = allowedStyles.has(spec.style) ? spec.style : 'pill';
    const wrap = el('div', `mod-tags mod-tags-style-${style}`);

    if (spec.title) {
      const t = el('div', 'mod-tags-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    const list = el('div', 'mod-tags-list');
    const items = Array.isArray(spec.items) ? spec.items : [];
    items.forEach((raw) => {
      const item = (raw && typeof raw === 'object') ? raw : { label: String(raw ?? '') };
      const tone = allowedTones.has(item.tone) ? item.tone : 'blue';
      const chipEl = el('div', `mod-tag-chip mod-tag-tone-${tone}`);
      const lbl = el('span', 'mod-tag-label');
      lbl.textContent = String(item.label ?? '');
      chipEl.appendChild(lbl);
      if (item.sub) {
        const sub = el('span', 'mod-tag-sub');
        sub.textContent = String(item.sub);
        chipEl.appendChild(sub);
      }
      list.appendChild(chipEl);
    });
    wrap.appendChild(list);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'tags') {
    return Array.isArray(spec.items) && spec.items.length > 0
      ? []
      : [path + ': tags erfordert mindestens einen Eintrag in "items"'];
  }
});

function bsDeltaTone(delta) {
  const s = String(delta || '').trim();
  if (!s) return 'neu';
  if (/^[+\u25b2]/.test(s)) return 'pos';
  if (/^[\-\u2212\u25bc]/.test(s)) return 'neg';
  return 'neu';
}

function bsNormalizeSide(list, palette) {
  return (Array.isArray(list) ? list : []).map((raw, idx) => {
    const it = raw && typeof raw === 'object' ? raw : { label: String(raw ?? ''), value: 0 };
    const val = Math.max(0, Number(it.value != null ? it.value : (it.v != null ? it.v : it.amount)) || 0);
    return {
      label: String(it.label != null ? it.label : (it.name || `Position ${idx + 1}`)),
      value: val,
      delta: it.delta != null ? String(it.delta).trim() : '',
      highlight: !!it.highlight,
      note: it.note != null ? String(it.note).trim() : '',
      color: it.color || palette[idx % palette.length]
    };
  });
}

function bsFmtVal(v, unit) {
  const dec = Number.isInteger(Math.round(v * 100) / 100) ? 0 : 1;
  const numStr = nf(v, dec);
  return unit ? `${numStr} ${unit}` : numStr;
}

function bsFmtPct(v, sum) {
  if (!(sum > 0)) return '0 %';
  const raw = (v / sum) * 100;
  return `${raw.toFixed(1).replace('.', ',')} %`;
}

function bsAutoRatios(aktiva, passiva, aktivaSum, passivaSum, unit) {
  const out = [];
  const total = Math.max(aktivaSum, passivaSum);
  out.push({ label: 'Bilanzsumme', value: bsFmtVal(total, unit), tone: 'blue' });
  const ekItem = passiva.find((it) => /eigenkapital|\bek\b|equity/i.test(it.label));
  if (ekItem && passivaSum > 0) {
    const eqPct = (ekItem.value / passivaSum) * 100;
    const tone = eqPct >= 40 ? 'green' : (eqPct >= 20 ? 'amber' : 'red');
    out.push({ label: 'EK-Quote', value: eqPct.toFixed(1).replace('.', ',') + ' %', tone });
    const avItem = aktiva.find((it) => /anlageverm|fixed/i.test(it.label));
    if (avItem && avItem.value > 0) {
      const cov = Math.round((ekItem.value / avItem.value) * 100);
      out.push({ label: 'Anlagendeckung I', value: cov + ' %', tone: cov >= 100 ? 'green' : 'amber' });
    }
  }
  return out;
}

registerModule('balanceSheet', {
  category: 'Data',
  schema: {
    title: 'string',
    unit: 'string',
    mode: 'select:bars,taccount',
    aktivaTitle: 'string',
    passivaTitle: 'string',
    aktiva: 'array',
    passiva: 'array',
    ratios: 'array'
  },
  render(spec) {
    const aktPalette = ['#38bdf8', '#60a5fa', '#818cf8', '#34d399', '#2dd4bf', '#94a3b8'];
    const pasPalette = ['#34d399', '#fbbf24', '#f87171', '#c084fc', '#94a3b8', '#64748b'];
    const mode = spec.mode === 'taccount' ? 'taccount' : 'bars';
    const unit = spec.unit != null ? String(spec.unit).trim() : '';
    const aktivaTitle = String(spec.aktivaTitle || 'Aktiva');
    const passivaTitle = String(spec.passivaTitle || 'Passiva');

    const aktiva = bsNormalizeSide(spec.aktiva, aktPalette);
    const passiva = bsNormalizeSide(spec.passiva, pasPalette);
    const aktivaSum = aktiva.reduce((s, it) => s + it.value, 0);
    const passivaSum = passiva.reduce((s, it) => s + it.value, 0);
    const maxSum = Math.max(aktivaSum, passivaSum, 1);
    const diff = aktivaSum - passivaSum;
    const isBalanced = Math.abs(diff) <= Math.max(0.01, maxSum * 0.002);

    const wrap = el('div', `mod-balance mod-balance-${mode}`);
    wrap.dataset.mode = mode;

    if (spec.title || !isBalanced) {
      const head = el('div', 'mod-bs-head');
      const titleEl = el('div', 'mod-bs-title');
      titleEl.textContent = String(spec.title || '');
      head.appendChild(titleEl);
      if (unit && isBalanced) {
        const uEl = el('span', 'mod-bs-unit');
        uEl.textContent = `in ${unit}`;
        head.appendChild(uEl);
      }
      if (!isBalanced) {
        const warn = el('span', 'mod-bs-diff');
        const sign = diff > 0 ? '+' : '\u2212';
        warn.textContent = `\u0394 Aktiva/Passiva: ${sign}${bsFmtVal(Math.abs(diff), unit)}`;
        head.appendChild(warn);
      }
      wrap.appendChild(head);
    }

    const buildDeltaPill = (delta) => {
      if (!delta) return null;
      const p = el('span', `mod-bs-delta mod-bs-delta-${bsDeltaTone(delta)}`);
      p.textContent = delta;
      return p;
    };

    if (mode === 'bars') {
      const stage = el('div', 'mod-bs-bars-grid');

      const buildItemList = (items, sum, side) => {
        const list = el('div', `mod-bs-list mod-bs-list-${side}`);
        items.forEach((it) => {
          const card = el('div', 'mod-bs-item' + (it.highlight ? ' is-highlight' : ''));
          card.style.setProperty('--bs-accent', it.color);
          const top = el('div', 'mod-bs-item-top');
          const sw = el('span', 'mod-bs-dot');
          sw.style.background = it.color;
          const lbl = el('span', 'mod-bs-item-lbl');
          lbl.textContent = (it.highlight ? '\u2605 ' : '') + it.label;
          const val = el('span', 'mod-bs-item-val');
          val.textContent = bsFmtVal(it.value, unit);
          top.append(sw, lbl, val);
          const dPill = buildDeltaPill(it.delta);
          if (dPill) top.appendChild(dPill);
          card.appendChild(top);

          const meta = el('div', 'mod-bs-item-sub');
          const pctEl = el('span', 'mod-bs-item-pct');
          pctEl.textContent = bsFmtPct(it.value, sum);
          meta.appendChild(pctEl);
          if (it.note) {
            const noteEl = el('span', 'mod-bs-item-note');
            noteEl.textContent = it.note;
            meta.appendChild(noteEl);
          }
          card.appendChild(meta);
          list.appendChild(card);
        });
        return list;
      };

      const buildBarCol = (title, items, sum, side) => {
        const col = el('div', `mod-bs-col mod-bs-col-${side}`);
        const colHead = el('div', 'mod-bs-col-head');
        const colTitle = el('span', 'mod-bs-col-title');
        colTitle.textContent = title;
        const colSum = el('span', 'mod-bs-col-sum');
        colSum.textContent = bsFmtVal(sum, unit);
        colHead.append(colTitle, colSum);
        col.appendChild(colHead);

        const track = el('div', 'mod-bs-stack-track');
        const fillHeightPct = maxSum > 0 ? Math.max(8, (sum / maxSum) * 100) : 100;
        const bar = el('div', 'mod-bs-stack');
        bar.style.height = fillHeightPct.toFixed(2) + '%';

        items.forEach((it) => {
          const share = sum > 0 ? (it.value / sum) * 100 : 0;
          if (share <= 0) return;
          const seg = el('div', 'mod-bs-seg' + (it.highlight ? ' is-highlight' : ''));
          seg.style.height = share.toFixed(2) + '%';
          seg.style.background = it.color;
          seg.title = `${it.label}: ${bsFmtVal(it.value, unit)} (${bsFmtPct(it.value, sum)})`;
          if (share >= 13) {
            const segLbl = el('span', 'mod-bs-seg-lbl');
            segLbl.textContent = share >= 22
              ? `${it.label} (${Math.round(share)}%)`
              : `${Math.round(share)}%`;
            seg.appendChild(segLbl);
          }
          bar.appendChild(seg);
        });
        track.appendChild(bar);
        col.appendChild(track);
        return col;
      };

      stage.append(
        buildItemList(aktiva, aktivaSum, 'left'),
        buildBarCol(aktivaTitle, aktiva, aktivaSum, 'aktiva'),
        buildBarCol(passivaTitle, passiva, passivaSum, 'passiva'),
        buildItemList(passiva, passivaSum, 'right')
      );
      wrap.appendChild(stage);
    } else {
      const tWrap = el('div', 'mod-bs-taccount');
      const tHeader = el('div', 'mod-bs-t-head');
      const thL = el('div', 'mod-bs-t-hcell');
      thL.textContent = aktivaTitle + (unit ? ` (${unit})` : '');
      const thR = el('div', 'mod-bs-t-hcell');
      thR.textContent = passivaTitle + (unit ? ` (${unit})` : '');
      tHeader.append(thL, thR);
      tWrap.appendChild(tHeader);

      const tBody = el('div', 'mod-bs-t-body');
      const renderSideRows = (items, sum, cls) => {
        const col = el('div', `mod-bs-t-col ${cls}`);
        items.forEach((it) => {
          const row = el('div', 'mod-bs-t-row' + (it.highlight ? ' is-highlight' : ''));
          row.style.setProperty('--bs-accent', it.color);
          const main = el('div', 'mod-bs-t-main');
          const sw = el('span', 'mod-bs-dot');
          sw.style.background = it.color;
          const lbl = el('span', 'mod-bs-t-lbl');
          lbl.textContent = (it.highlight ? '\u2605 ' : '') + it.label;
          const pctEl = el('span', 'mod-bs-t-pct');
          pctEl.textContent = bsFmtPct(it.value, sum);
          const valEl = el('span', 'mod-bs-t-val');
          valEl.textContent = bsFmtVal(it.value, unit);
          main.append(sw, lbl, pctEl, valEl);
          const dPill = buildDeltaPill(it.delta);
          if (dPill) main.appendChild(dPill);
          row.appendChild(main);
          if (it.note) {
            const note = el('div', 'mod-bs-t-note');
            note.textContent = it.note;
            row.appendChild(note);
          }
          col.appendChild(row);
        });
        return col;
      };
      tBody.append(
        renderSideRows(aktiva, aktivaSum, 'mod-bs-t-left'),
        renderSideRows(passiva, passivaSum, 'mod-bs-t-right')
      );
      tWrap.appendChild(tBody);

      const tFoot = el('div', 'mod-bs-t-foot');
      const tfL = el('div', 'mod-bs-t-fcell');
      tfL.append(
        Object.assign(el('span'), { textContent: 'Bilanzsumme' }),
        Object.assign(el('strong'), { textContent: bsFmtVal(aktivaSum, unit) })
      );
      const tfR = el('div', 'mod-bs-t-fcell');
      tfR.append(
        Object.assign(el('span'), { textContent: 'Bilanzsumme' }),
        Object.assign(el('strong'), { textContent: bsFmtVal(passivaSum, unit) })
      );
      tFoot.append(tfL, tfR);
      tWrap.appendChild(tFoot);
      wrap.appendChild(tWrap);
    }

    const ratios = (Array.isArray(spec.ratios) && spec.ratios.length > 0)
      ? spec.ratios
      : bsAutoRatios(aktiva, passiva, aktivaSum, passivaSum, unit);
    if (ratios.length > 0) {
      const strip = el('div', 'mod-bs-ratios');
      const allowedTones = new Set(['blue', 'green', 'amber', 'red', 'purple', 'neutral']);
      ratios.forEach((r) => {
        if (!r || typeof r !== 'object') return;
        const tone = allowedTones.has(r.tone) ? r.tone : 'neutral';
        const pill = el('div', `mod-bs-ratio mod-bs-ratio-${tone}`);
        const rl = el('span', 'mod-bs-ratio-lbl');
        rl.textContent = String(r.label ?? '');
        const rv = el('span', 'mod-bs-ratio-val');
        rv.textContent = String(r.value ?? '');
        pill.append(rl, rv);
        strip.appendChild(pill);
      });
      wrap.appendChild(strip);
    }

    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'balanceSheet') {
    const hasA = Array.isArray(spec.aktiva) && spec.aktiva.length > 0;
    const hasP = Array.isArray(spec.passiva) && spec.passiva.length > 0;
    return (hasA || hasP)
      ? []
      : [path + ': balanceSheet erfordert mindestens einen Eintrag in "aktiva" oder "passiva"'];
  }
});

registerModule('pillars', {
  category: 'Layout',
  schema: {
    title: 'string',
    columns: 'number',
    items: 'array'
  },
  render(spec) {
    const wrap = el('div', 'mod-pillars');
    if (spec.title) {
      const t = el('div', 'mod-pillars-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    const items = Array.isArray(spec.items) ? spec.items : [];
    const reqCols = Number(spec.columns);
    const cols = Number.isFinite(reqCols) && reqCols >= 2
      ? Math.max(2, Math.min(4, Math.floor(reqCols)))
      : Math.max(2, Math.min(4, items.length || 3));

    const grid = el('div', 'mod-pillars-grid');
    grid.style.setProperty('--pillars-cols', String(cols));
    grid.dataset.cols = String(cols);

    const allowedTones = new Set(['blue', 'green', 'purple', 'amber', 'red', 'neutral']);
    const defaultTones = ['blue', 'green', 'purple', 'amber'];

    items.forEach((raw, idx) => {
      const it = raw && typeof raw === 'object' ? raw : { title: String(raw ?? '') };
      const tone = allowedTones.has(it.tone) ? it.tone : defaultTones[idx % defaultTones.length];
      const card = el('div', `mod-pillar-card mod-pillar-tone-${tone}`);
      card.dataset.pillarIdx = String(idx);

      const head = el('div', 'mod-pillar-head');
      const numText = it.num != null && String(it.num).trim() !== ''
        ? String(it.num).trim()
        : String(idx + 1).padStart(2, '0');
      const numEl = el('span', 'mod-pillar-num');
      numEl.textContent = numText;
      head.appendChild(numEl);

      if (it.badge) {
        const badgeEl = el('span', 'mod-pillar-badge');
        badgeEl.textContent = String(it.badge);
        head.appendChild(badgeEl);
      }
      card.appendChild(head);

      const titleEl = el('div', 'mod-pillar-title');
      if (it.icon && ICON_CATALOG[it.icon]) {
        const icSpan = el('span', 'sk-inline-icon');
        icSpan.innerHTML = renderIconSvg(it.icon, { size: 18 });
        titleEl.appendChild(icSpan);
      }
      const titleTxt = el('span');
      titleTxt.textContent = String(it.title || `Ma\u00dfnahme ${idx + 1}`);
      titleEl.appendChild(titleTxt);
      card.appendChild(titleEl);

      if (it.summary) {
        const sumEl = el('div', 'mod-pillar-summary');
        sumEl.textContent = String(it.summary);
        card.appendChild(sumEl);
      }

      const bullets = Array.isArray(it.bullets) ? it.bullets.filter((b) => b != null && String(b).trim() !== '') : [];
      if (bullets.length > 0) {
        const ul = el('ul', 'mod-pillar-bullets');
        bullets.forEach((b) => {
          const li = el('li');
          li.textContent = String(b);
          ul.appendChild(li);
        });
        card.appendChild(ul);
      }

      if (it.metric) {
        const mEl = el('div', 'mod-pillar-metric');
        mEl.textContent = String(it.metric);
        card.appendChild(mEl);
      }

      grid.appendChild(card);
    });

    wrap.appendChild(grid);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'pillars') {
    return Array.isArray(spec.items) && spec.items.length > 0
      ? []
      : [path + ': pillars erfordert mindestens einen Eintrag in "items"'];
  }
});

/* ── Diagram (Prozess- & Ablaufdiagramm) ── */
function parseDiagramDsl(dsl) {
  const nodes = [];
  const edges = [];
  const seen = new Map();
  const addNode = (rawToken) => {
    const t = String(rawToken || '').trim();
    if (!t) return null;
    let id = t, label = t, shape = 'rect';
    const mRect = t.match(/^([A-Za-z0-9_-]+)\[([^\]]+)\]$/);
    const mDiam = t.match(/^([A-Za-z0-9_-]+)\{([^}]+)\}$/);
    const mPill = t.match(/^([A-Za-z0-9_-]+)\(([^)]+)\)$/);
    if (mRect) { id = mRect[1]; label = mRect[2]; shape = 'rect'; }
    else if (mDiam) { id = mDiam[1]; label = mDiam[2]; shape = 'diamond'; }
    else if (mPill) { id = mPill[1]; label = mPill[2]; shape = 'pill'; }
    if (!seen.has(id)) {
      const node = { id, label: label.trim(), shape, tone: shape === 'diamond' ? 'amber' : 'blue' };
      seen.set(id, node);
      nodes.push(node);
    }
    return id;
  };
  String(dsl || '').split(/\r?\n|;/).forEach((line) => {
    const clean = line.trim();
    if (!clean) return;
    const colonIdx = clean.indexOf(':');
    const edgeLabel = colonIdx !== -1 ? clean.slice(colonIdx + 1).trim() : '';
    const chain = (colonIdx !== -1 ? clean.slice(0, colonIdx) : clean).split(/\s*->\s*/);
    for (let i = 0; i < chain.length; i++) {
      const curId = addNode(chain[i]);
      if (i > 0 && curId) {
        const prevId = addNode(chain[i - 1]);
        if (prevId) edges.push({ from: prevId, to: curId, ...(edgeLabel && i === chain.length - 1 ? { label: edgeLabel } : {}) });
      }
    }
  });
  return { nodes, edges };
}

let diagramUidSeq = 0;

registerModule('diagram', {
  category: 'Data',
  schema: {
    title: 'string',
    direction: 'string',
    dsl: 'string',
    nodes: 'array',
    edges: 'array'
  },
  render(spec) {
    const wrap = el('div', 'mod-diagram');
    if (spec.title) {
      const t = el('div', 'mod-diagram-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    const parsed = (!Array.isArray(spec.nodes) || !spec.nodes.length) && spec.dsl
      ? parseDiagramDsl(spec.dsl)
      : { nodes: Array.isArray(spec.nodes) ? spec.nodes : [], edges: Array.isArray(spec.edges) ? spec.edges : [] };
    const nodes = parsed.nodes.map((n, i) => ({
      id: String(n?.id || `n${i}`),
      label: String(n?.label || n?.id || `Schritt ${i + 1}`),
      sub: n?.sub ? String(n.sub) : '',
      shape: ['rect', 'pill', 'diamond', 'cylinder'].includes(n?.shape) ? n.shape : 'rect',
      tone: ['blue', 'green', 'amber', 'red', 'purple', 'neutral'].includes(n?.tone) ? n.tone : 'blue'
    }));
    const edges = parsed.edges.filter((e) => e && e.from && e.to);
    const dir = String(spec.direction || 'LR').toUpperCase() === 'TD' ? 'TD' : 'LR';

    // Topological rank assignment with cycle guard
    const rank = new Map();
    nodes.forEach((n) => rank.set(n.id, 0));
    for (let pass = 0; pass < nodes.length; pass++) {
      let changed = false;
      edges.forEach((e) => {
        const rFrom = rank.get(String(e.from));
        const rTo = rank.get(String(e.to));
        if (rFrom != null && rTo != null && rTo <= rFrom) {
          rank.set(String(e.to), rFrom + 1);
          changed = true;
        }
      });
      if (!changed) break;
    }

    const layers = [];
    nodes.forEach((n) => {
      const r = rank.get(n.id) || 0;
      if (!layers[r]) layers[r] = [];
      layers[r].push(n);
    });
    const compactLayers = layers.filter(Boolean);
    const maxPerLayer = Math.max(1, ...compactLayers.map((l) => l.length));
    const nodeW = 154, nodeH = 62, gapX = 56, gapY = 38, pad = 24;
    const svgW = dir === 'LR'
      ? pad * 2 + compactLayers.length * nodeW + Math.max(0, compactLayers.length - 1) * gapX
      : pad * 2 + maxPerLayer * nodeW + Math.max(0, maxPerLayer - 1) * gapX;
    const svgH = dir === 'LR'
      ? pad * 2 + maxPerLayer * nodeH + Math.max(0, maxPerLayer - 1) * gapY
      : pad * 2 + compactLayers.length * nodeH + Math.max(0, compactLayers.length - 1) * gapY;

    const pos = new Map();
    compactLayers.forEach((layer, li) => {
      layer.forEach((n, ni) => {
        if (dir === 'LR') {
          const totalH = layer.length * nodeH + (layer.length - 1) * gapY;
          const startY = (svgH - totalH) / 2;
          pos.set(n.id, { x: pad + li * (nodeW + gapX), y: startY + ni * (nodeH + gapY), w: nodeW, h: nodeH, node: n });
        } else {
          const totalW = layer.length * nodeW + (layer.length - 1) * gapX;
          const startX = (svgW - totalW) / 2;
          pos.set(n.id, { x: startX + ni * (nodeW + gapX), y: pad + li * (nodeH + gapY), w: nodeW, h: nodeH, node: n });
        }
      });
    });

    const toneColor = {
      blue: 'var(--blue, #38bdf8)',
      green: 'var(--green, #34d399)',
      amber: 'var(--amber, #fbbf24)',
      red: 'var(--red, #f87171)',
      purple: 'var(--purple, #c084fc)',
      neutral: 'var(--mut, #94a3b8)'
    };
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'mod-diagram-svg');
    svg.setAttribute('viewBox', `0 0 ${Math.max(240, svgW)} ${Math.max(120, svgH)}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

    diagramUidSeq += 1;
    const markerId = 'diag-arr-' + diagramUidSeq;
    const defs = document.createElementNS(ns, 'defs');
    const marker = document.createElementNS(ns, 'marker');
    marker.setAttribute('id', markerId);
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '9');
    marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '7');
    marker.setAttribute('markerHeight', '7');
    marker.setAttribute('orient', 'auto-start-reverse');
    const arrPath = document.createElementNS(ns, 'path');
    arrPath.setAttribute('d', 'M 0 1 L 10 5 L 0 9 z');
    arrPath.setAttribute('fill', 'var(--mut, #94a3b8)');
    marker.appendChild(arrPath);
    defs.appendChild(marker);
    svg.appendChild(defs);

    edges.forEach((e) => {
      const a = pos.get(String(e.from));
      const b = pos.get(String(e.to));
      if (!a || !b) return;
      const x1 = dir === 'LR' ? a.x + a.w : a.x + a.w / 2;
      const y1 = dir === 'LR' ? a.y + a.h / 2 : a.y + a.h;
      const x2 = dir === 'LR' ? b.x : b.x + b.w / 2;
      const y2 = dir === 'LR' ? b.y + b.h / 2 : b.y;
      const line = document.createElementNS(ns, 'path');
      const cx1 = dir === 'LR' ? (x1 + x2) / 2 : x1;
      const cy1 = dir === 'LR' ? y1 : (y1 + y2) / 2;
      const cx2 = dir === 'LR' ? (x1 + x2) / 2 : x2;
      const cy2 = dir === 'LR' ? y2 : (y1 + y2) / 2;
      line.setAttribute('d', `M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}`);
      line.setAttribute('fill', 'none');
      line.setAttribute('stroke', 'var(--mut, #94a3b8)');
      line.setAttribute('stroke-width', '2');
      if (e.dashed) line.setAttribute('stroke-dasharray', '5 4');
      line.setAttribute('marker-end', `url(#${markerId})`);
      svg.appendChild(line);

      if (e.label) {
        const lx = (x1 + x2) / 2;
        const ly = (y1 + y2) / 2 - 8;
        const lbl = document.createElementNS(ns, 'text');
        lbl.setAttribute('x', String(lx));
        lbl.setAttribute('y', String(ly));
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('fill', 'var(--mut, #94a3b8)');
        lbl.setAttribute('font-size', '11');
        lbl.setAttribute('font-weight', '600');
        lbl.textContent = String(e.label);
        svg.appendChild(lbl);
      }
    });

    pos.forEach(({ x, y, w, h, node }) => {
      const stroke = toneColor[node.tone] || toneColor.blue;
      const g = document.createElementNS(ns, 'g');
      if (node.shape === 'diamond') {
        const poly = document.createElementNS(ns, 'polygon');
        const mx = x + w / 2, my = y + h / 2;
        poly.setAttribute('points', `${mx},${y} ${x + w},${my} ${mx},${y + h} ${x},${my}`);
        poly.setAttribute('fill', 'var(--panel, #0f172a)');
        poly.setAttribute('stroke', stroke);
        poly.setAttribute('stroke-width', '2');
        g.appendChild(poly);
      } else {
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(w));
        rect.setAttribute('height', String(h));
        rect.setAttribute('rx', node.shape === 'pill' ? String(h / 2) : '10');
        rect.setAttribute('fill', 'var(--panel, #0f172a)');
        rect.setAttribute('stroke', stroke);
        rect.setAttribute('stroke-width', '2');
        g.appendChild(rect);
      }
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', String(x + w / 2));
      txt.setAttribute('y', String(node.sub ? y + h / 2 - 4 : y + h / 2 + 4));
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('fill', 'var(--txt, #e6edf7)');
      txt.setAttribute('font-size', '13');
      txt.setAttribute('font-weight', '700');
      txt.textContent = node.label;
      g.appendChild(txt);
      if (node.sub) {
        const sub = document.createElementNS(ns, 'text');
        sub.setAttribute('x', String(x + w / 2));
        sub.setAttribute('y', String(y + h / 2 + 14));
        sub.setAttribute('text-anchor', 'middle');
        sub.setAttribute('fill', 'var(--mut, #94a3b8)');
        sub.setAttribute('font-size', '10.5');
        sub.textContent = node.sub;
        g.appendChild(sub);
      }
      svg.appendChild(g);
    });

    wrap.appendChild(svg);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'diagram') {
    const hasNodes = Array.isArray(spec.nodes) && spec.nodes.length > 0;
    const hasDsl = typeof spec.dsl === 'string' && spec.dsl.trim().length > 0;
    return (hasNodes || hasDsl)
      ? []
      : [path + ': diagram erfordert "nodes" oder "dsl"'];
  }
});

/* ── Formula (Formel- & Kennzahlen-Modul) ── */
function formatFormulaExpr(raw) {
  let s = String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  s = s
    .replace(/\\alpha/g, '\u03b1')
    .replace(/\\beta/g, '\u03b2')
    .replace(/\\gamma/g, '\u03b3')
    .replace(/\\Delta/g, '\u0394')
    .replace(/\\Sigma|\\sum/g, '\u2211')
    .replace(/\\pi/g, '\u03c0')
    .replace(/\\times/g, '\u00d7')
    .replace(/\\cdot/g, '\u00b7')
    .replace(/&lt;=/g, '\u2264')
    .replace(/&gt;=/g, '\u2265')
    .replace(/!=/g, '\u2260')
    .replace(/->/g, '\u2192')
    .replace(/\^\{([^}]+)\}/g, '<sup>$1</sup>')
    .replace(/\^([A-Za-z0-9+-]+)/g, '<sup>$1</sup>')
    .replace(/_\{([^}]+)\}/g, '<sub>$1</sub>')
    .replace(/_([A-Za-z0-9]+)/g, '<sub>$1</sub>');
  return s;
}

registerModule('formula', {
  category: 'Data',
  schema: {
    title: 'string',
    lhs: 'string',
    numerator: 'string',
    denominator: 'string',
    expr: 'string',
    suffix: 'string',
    result: 'string',
    legend: 'array'
  },
  render(spec) {
    const wrap = el('div', 'mod-formula');
    if (spec.title) {
      const t = el('div', 'mod-formula-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    const eq = el('div', 'mod-formula-eq');
    if (spec.numerator && spec.denominator) {
      if (spec.lhs) {
        const lhs = el('span', 'mod-formula-lhs');
        lhs.innerHTML = formatFormulaExpr(spec.lhs) + ' =';
        eq.appendChild(lhs);
      }
      const frac = el('span', 'mod-formula-frac');
      const num = el('span', 'mod-formula-num');
      num.innerHTML = formatFormulaExpr(spec.numerator);
      const den = el('span', 'mod-formula-den');
      den.innerHTML = formatFormulaExpr(spec.denominator);
      frac.append(num, den);
      eq.appendChild(frac);
      if (spec.suffix) {
        const suf = el('span', 'mod-formula-suffix');
        suf.innerHTML = formatFormulaExpr(spec.suffix);
        eq.appendChild(suf);
      }
    } else {
      const ex = el('span', 'mod-formula-expr');
      ex.innerHTML = formatFormulaExpr(spec.expr || '');
      eq.appendChild(ex);
    }
    if (spec.result) {
      const res = el('span', 'mod-formula-result');
      res.textContent = String(spec.result);
      eq.appendChild(res);
    }
    wrap.appendChild(eq);

    const legend = Array.isArray(spec.legend) ? spec.legend.filter((l) => l && (l.symbol || l.meaning)) : [];
    if (legend.length > 0) {
      const leg = el('div', 'mod-formula-legend');
      legend.forEach((it) => {
        const row = el('div', 'mod-formula-leg-item');
        const sym = el('span', 'mod-formula-leg-sym');
        sym.innerHTML = formatFormulaExpr(it.symbol || '');
        const mean = el('span', 'mod-formula-leg-mean');
        mean.textContent = String(it.meaning || '');
        row.append(sym, mean);
        leg.appendChild(row);
      });
      wrap.appendChild(leg);
    }
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'formula') {
    const hasExpr = typeof spec.expr === 'string' && spec.expr.trim().length > 0;
    const hasFrac = Boolean(spec.numerator && spec.denominator);
    return (hasExpr || hasFrac)
      ? []
      : [path + ': formula erfordert "expr" oder "numerator" + "denominator"'];
  }
});

/* ── Matrix (2x2 Analyse-Matrix: SWOT, BCG, Eisenhower, Risiko) ── */
registerModule('matrix', {
  category: 'Layout',
  schema: {
    title: 'string',
    preset: 'string',
    xAxis: 'string',
    yAxis: 'string',
    quadrants: 'array'
  },
  render(spec) {
    const wrap = el('div', 'mod-matrix');
    if (spec.title) {
      const t = el('div', 'mod-matrix-title');
      t.textContent = String(spec.title);
      wrap.appendChild(t);
    }
    if (spec.xAxis) {
      const xa = el('div', 'mod-matrix-xaxis');
      xa.textContent = String(spec.xAxis);
      wrap.appendChild(xa);
    }
    const grid = el('div', 'mod-matrix-grid');
    const quads = Array.isArray(spec.quadrants) ? spec.quadrants.slice(0, 4) : [];
    const defaultTones = ['green', 'amber', 'blue', 'red'];
    quads.forEach((q, idx) => {
      const tone = ['blue', 'green', 'amber', 'red', 'purple', 'neutral'].includes(q?.tone)
        ? q.tone
        : defaultTones[idx % defaultTones.length];
      const cell = el('div', `mod-matrix-cell mod-matrix-tone-${tone}`);
      const head = el('div', 'mod-matrix-cell-head');
      if (q?.badge) {
        const b = el('span', 'mod-matrix-badge');
        b.textContent = String(q.badge);
        head.appendChild(b);
      }
      const qt = el('span', 'mod-matrix-cell-title');
      qt.textContent = String(q?.title || `Quadrant ${idx + 1}`);
      head.appendChild(qt);
      cell.appendChild(head);

      const items = Array.isArray(q?.items) ? q.items.filter((x) => x != null && String(x).trim() !== '') : [];
      if (items.length > 0) {
        const ul = el('ul', 'mod-matrix-list');
        items.forEach((it) => {
          const li = el('li');
          li.textContent = String(it);
          ul.appendChild(li);
        });
        cell.appendChild(ul);
      }
      grid.appendChild(cell);
    });
    wrap.appendChild(grid);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'matrix') {
    return Array.isArray(spec.quadrants) && spec.quadrants.length >= 2
      ? []
      : [path + ': matrix erfordert mindestens 2 Eintraege in "quadrants"'];
  }
});

/* ── 32. Icon ── */
registerModule('icon', {
  category: 'Layout',
  schema: {
    name: 'string',
    size: 'number',
    color: 'color',
    bg: 'color',
    shape: 'select:none,circle,rounded,square',
    strokeWidth: 'number',
    label: 'string',
    sub: 'string'
  },
  render(spec) {
    const wrap = el('div', 'mod-icon');
    const name = typeof spec.name === 'string' && ICON_CATALOG[spec.name] ? spec.name : 'rocket';
    const size = Number(spec.size) > 0 ? Math.min(240, Math.max(12, Number(spec.size))) : 48;
    const sw = Number(spec.strokeWidth) > 0 ? Number(spec.strokeWidth) : 1.8;
    const shape = ['none', 'circle', 'rounded', 'square'].includes(spec.shape) ? spec.shape : 'none';
    const color = spec.color ? String(spec.color) : 'var(--blue, #38bdf8)';

    const badge = el('div', 'mod-icon-badge mod-icon-shape-' + shape);
    if (spec.bg) badge.style.background = String(spec.bg);
    badge.style.color = color;
    if (shape !== 'none') {
      const pad = Math.round(size * 0.35);
      badge.style.padding = pad + 'px';
    }
    badge.innerHTML = renderIconSvg(name, { size, strokeWidth: sw, color: 'currentColor' });
    wrap.appendChild(badge);

    if (spec.label && String(spec.label).trim()) {
      const lbl = el('div', 'mod-icon-label');
      lbl.textContent = String(spec.label).trim();
      wrap.appendChild(lbl);
    }
    if (spec.sub && String(spec.sub).trim()) {
      const sub = el('div', 'mod-icon-sub');
      sub.textContent = String(spec.sub).trim();
      wrap.appendChild(sub);
    }
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'icon') {
    if (spec.name != null && typeof spec.name !== 'string') {
      return [path + ': icon.name muss ein String sein'];
    }
    return [];
  }
});

/* ── 33. Shape ── */
let _shapeUid = 0;
registerModule('shape', {
  category: 'Layout',
  schema: {
    kind: 'select:rect,circle,pill,diamond,line,arrow,arrow-curved,bracket,callout-bubble',
    fill: 'color',
    stroke: 'color',
    strokeWidth: 'number',
    strokeStyle: 'select:solid,dashed,dotted',
    arrowHead: 'select:end,both,none',
    label: 'string',
    labelColor: 'color',
    angle: 'number'
  },
  render(spec) {
    const wrap = el('div', 'mod-shape');
    const kind = typeof spec.kind === 'string' ? spec.kind : 'rect';
    const fill = spec.fill ? String(spec.fill) : 'rgba(56, 189, 248, 0.14)';
    const stroke = spec.stroke ? String(spec.stroke) : 'var(--blue, #38bdf8)';
    const sw = Number(spec.strokeWidth) >= 0 ? Number(spec.strokeWidth) : 2;
    const dash = spec.strokeStyle === 'dashed' ? '8 6' : (spec.strokeStyle === 'dotted' ? '2 5' : '');
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
    const arrowHead = spec.arrowHead === 'both' || spec.arrowHead === 'none' ? spec.arrowHead : 'end';
    const angle = Number(spec.angle) || 0;
    if (angle !== 0) {
      wrap.style.transform = `rotate(${angle}deg)`;
    }

    const uid = 'sk-sh-' + (++_shapeUid);
    const defs = (kind === 'arrow' || kind === 'arrow-curved')
      ? `<defs><marker id="${uid}-end" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 1 1 L 9 5 L 1 9 z" fill="${stroke}"/></marker></defs>`
      : '';

    let geom = '';
    const mEnd = arrowHead === 'end' || arrowHead === 'both' ? ` marker-end="url(#${uid}-end)"` : '';
    const mStart = arrowHead === 'both' ? ` marker-start="url(#${uid}-end)"` : '';

    if (kind === 'circle') {
      geom = `<ellipse cx="100" cy="50" rx="94" ry="44" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashAttr}/>`;
    } else if (kind === 'pill') {
      geom = `<rect x="4" y="4" width="192" height="92" rx="46" ry="46" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashAttr}/>`;
    } else if (kind === 'diamond') {
      geom = `<polygon points="100,4 196,50 100,96 4,50" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dashAttr}/>`;
    } else if (kind === 'line') {
      geom = `<line x1="6" y1="50" x2="194" y2="50" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}/>`;
    } else if (kind === 'arrow') {
      geom = `<line x1="8" y1="50" x2="188" y2="50" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}${mStart}${mEnd}/>`;
    } else if (kind === 'arrow-curved') {
      geom = `<path d="M 10 78 Q 100 10 188 78" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"${dashAttr}${mStart}${mEnd}/>`;
    } else if (kind === 'bracket') {
      geom = `<path d="M 28 6 H 12 V 94 H 28 M 172 6 H 188 V 94 H 172" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}/>`;
    } else if (kind === 'callout-bubble') {
      geom = `<path d="M 14 6 H 186 A 10 10 0 0 1 196 16 V 68 A 10 10 0 0 1 186 78 H 58 L 32 95 L 38 78 H 14 A 10 10 0 0 1 4 68 V 16 A 10 10 0 0 1 14 6 Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"${dashAttr}/>`;
    } else {
      geom = `<rect x="4" y="4" width="192" height="92" rx="8" ry="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dashAttr}/>`;
    }

    wrap.innerHTML = `<svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">${defs}${geom}</svg>`;

    if (spec.label && String(spec.label).trim()) {
      const lbl = el('div', 'mod-shape-label');
      lbl.textContent = String(spec.label).trim();
      if (spec.labelColor) lbl.style.color = String(spec.labelColor);
      wrap.appendChild(lbl);
    }
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'shape') {
    const valid = ['rect', 'circle', 'pill', 'diamond', 'line', 'arrow', 'arrow-curved', 'bracket', 'callout-bubble'];
    if (spec.kind != null && !valid.includes(spec.kind)) {
      return [path + ': shape.kind ungueltig'];
    }
    return [];
  }
});

// ---- 34. Tabs ----
registerModule('tabs', {
  label: 'Tabs',
  defaultSpec: () => ({
    type: 'tabs',
    style: 'pills',
    defaultTab: 0,
    printAll: false,
    tabs: [
      { label: 'Tab 1', modules: [{ type: 'text', text: 'Inhalt von Tab 1' }] },
      { label: 'Tab 2', modules: [{ type: 'text', text: 'Inhalt von Tab 2' }] }
    ]
  }),
  render(spec, ctx) {
    const style = ['pills', 'underline', 'segmented'].includes(spec.style) ? spec.style : 'pills';
    const wrap = el('div', `mod-tabs mod-tabs--${style}`);
    if (spec.printAll && wrap.dataset) wrap.dataset.printAll = '1';

    const tabs = Array.isArray(spec.tabs) ? spec.tabs : [];
    const defaultIdx = Math.max(0, Math.min(tabs.length - 1, Number(spec.defaultTab) || 0));

    const nav = el('div', 'mod-tabs-nav');
    nav.setAttribute('role', 'tablist');

    const panelsWrap = el('div', 'mod-tabs-panels');
    const btns = [];
    const panels = [];

    const activate = (idx) => {
      btns.forEach((b, i) => {
        const isAct = i === idx;
        b.classList.toggle('active', isAct);
        b.setAttribute('aria-selected', isAct ? 'true' : 'false');
      });
      panels.forEach((p, i) => {
        p.classList.toggle('active', i === idx);
      });
    };

    tabs.forEach((tab, idx) => {
      const btn = el('button', 'mod-tabs-btn' + (idx === defaultIdx ? ' active' : ''));
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', idx === defaultIdx ? 'true' : 'false');
      if (tab && tab.icon) {
        const ic = el('span', 'mod-tabs-icon');
        ic.textContent = String(tab.icon);
        btn.appendChild(ic);
      }
      const lbl = el('span', 'mod-tabs-label');
      lbl.textContent = String((tab && tab.label) || `Tab ${idx + 1}`);
      btn.appendChild(lbl);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        activate(idx);
      });
      nav.appendChild(btn);
      btns.push(btn);

      const panel = el('div', 'mod-tabs-panel' + (idx === defaultIdx ? ' active' : ''));
      panel.setAttribute('role', 'tabpanel');
      const mods = Array.isArray(tab && tab.modules) ? tab.modules : [];
      renderModules(mods, panel, ctx);
      panelsWrap.appendChild(panel);
      panels.push(panel);
    });

    wrap.appendChild(nav);
    wrap.appendChild(panelsWrap);
    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'tabs') {
    if (!Array.isArray(spec.tabs) || spec.tabs.length === 0) {
      return [path + ': tabs erfordert ein nicht-leeres Array "tabs"'];
    }
    return [];
  }
});

// ---- 35. Live Poll ----
registerModule('poll', {
  label: 'Live-Umfrage',
  defaultSpec: () => ({
    type: 'poll',
    pollId: 'poll-' + Math.random().toString(36).slice(2, 7),
    question: 'Wie bewerten Sie diesen Vorschlag?',
    options: ['Sehr gut', 'Gut', 'Neutral'],
    multi: false,
    showQr: true,
    results: [0, 0, 0]
  }),
  render(spec) {
    const pollId = String(spec.pollId || 'poll-default');
    const options = Array.isArray(spec.options) ? spec.options : [];
    const wrap = el('div', 'mod-poll');
    if (wrap.dataset) wrap.dataset.pollId = pollId;

    const main = el('div', 'mod-poll-main');
    const qEl = el('div', 'mod-poll-question');
    qEl.textContent = String(spec.question || '');
    main.appendChild(qEl);

    const listEl = el('div', 'mod-poll-options');
    const barEls = [];
    const countEls = [];
    const pctEls = [];

    options.forEach((opt) => {
      const row = el('div', 'mod-poll-option');
      const head = el('div', 'mod-poll-option-head');
      const lbl = el('span', 'mod-poll-option-label');
      lbl.textContent = String(opt);
      const stats = el('span', 'mod-poll-option-stats');
      const cnt = el('span', 'mod-poll-count');
      const pct = el('span', 'mod-poll-pct');
      stats.appendChild(cnt);
      stats.appendChild(pct);
      head.appendChild(lbl);
      head.appendChild(stats);

      const track = el('div', 'mod-poll-track');
      const bar = el('div', 'mod-poll-bar');
      track.appendChild(bar);

      row.appendChild(head);
      row.appendChild(track);
      listEl.appendChild(row);

      barEls.push(bar);
      countEls.push(cnt);
      pctEls.push(pct);
    });

    const totalEl = el('div', 'mod-poll-total');
    main.appendChild(listEl);
    main.appendChild(totalEl);
    wrap.appendChild(main);

    const applyCounts = (counts) => {
      const arr = options.map((_, i) => Math.max(0, Number(counts && counts[i]) || 0));
      const total = arr.reduce((a, b) => a + b, 0);
      arr.forEach((c, i) => {
        const p = total > 0 ? Math.round((c / total) * 100) : 0;
        if (barEls[i]) barEls[i].style.width = p + '%';
        if (countEls[i]) countEls[i].textContent = String(c);
        if (pctEls[i]) pctEls[i].textContent = ` (${p}%)`;
      });
      totalEl.textContent = `${total} ${total === 1 ? 'Stimme' : 'Stimmen'}`;
    };

    applyCounts(Array.isArray(spec.results) ? spec.results : []);

    if (spec.showQr) {
      const origin = (typeof window !== 'undefined' && window.location && window.location.origin && window.location.origin !== 'null')
        ? window.location.origin
        : '';
      const url = `${origin}/audience?poll=${encodeURIComponent(pollId)}`;
      const qrWrap = el('div', 'mod-poll-qr');
      const qrBox = el('div', 'mod-poll-qr-box', qrSvgString(url, { size: 120, fg: '#0f172a', bg: '#ffffff', margin: 2 }));
      const qrLbl = el('div', 'mod-poll-qr-label');
      qrLbl.textContent = 'Live abstimmen';
      qrWrap.appendChild(qrBox);
      qrWrap.appendChild(qrLbl);
      wrap.appendChild(qrWrap);
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onPollUpdate = (ev) => {
        if (typeof wrap.isConnected === 'boolean' && !wrap.isConnected) {
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('showkit:poll-update', onPollUpdate);
          }
          return;
        }
        const d = ev && ev.detail;
        if (d && String(d.pollId) === pollId && Array.isArray(d.counts)) {
          applyCounts(d.counts);
        }
      };
      window.addEventListener('showkit:poll-update', onPollUpdate);
    }

    return applyTextStyle(wrap, spec);
  },
  validate(spec, path = 'poll') {
    const errs = [];
    if (!spec.pollId || !String(spec.pollId).trim()) errs.push(path + ': poll erfordert "pollId"');
    if (!spec.question || !String(spec.question).trim()) errs.push(path + ': poll erfordert "question"');
    if (!Array.isArray(spec.options) || spec.options.length < 2) errs.push(path + ': poll erfordert mindestens 2 Optionen');
    return errs;
  }
});
