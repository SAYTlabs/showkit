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
import { el, nf, chip } from './dom.js';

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

/**
 * Rendert ein Modul-Spec ({type, ...}) zu einem HTMLElement.
 * @param {{type: string}} mod
 * @returns {HTMLElement}
 */
export function renderModule(mod) {
  if (!mod || typeof mod.type !== 'string') {
    throw new Error('Modul ohne type-Feld: ' + JSON.stringify(mod));
  }
  const elx = getModule(mod.type).render(mod);
  elx._edSpec = mod;
  return elx;
}

/**
 * Rendert eine Liste von Modulen in einen Ziel-Container.
 * @param {Array} list
 * @param {HTMLElement} target
 */
export function renderModules(list, target) {
  (list || []).forEach((m) => target.appendChild(renderModule(m)));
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
    const h = el('h' + lvl);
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
      let extra;
      if (it.delta != null && isFinite(Number(it.delta)) && isFinite(Number(it.value))) {
        extra = chip(Number(it.value), Number(it.delta), !!it.invert);
      } else if (it.extra != null) {
        extra = String(it.extra);
      } else if (it.sub != null) {
        const tone = it.tone === 'up' || it.tone === 'down' || it.tone === 'mut' ? it.tone : '';
        extra = tone ? '<span class="chip ' + tone + '">' + String(it.sub) + '</span>' : String(it.sub);
      } else {
        extra = '';
      }
      return [it.label || '', val, extra];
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

registerModule('chart', {
  category: 'Data',
  schema: { kind: 'chartKind', cfg: 'chartCfg', legend: 'legendItems' },
  render(spec) {
    // JSON-Spec kann keine Funktionen: fmt als String-Shortcut erlaubt
    const cfg = Object.assign({}, spec.cfg || {});
    if (cfg.fmt === 'k') {
      cfg.fmt = (v) => (v == null || !isFinite(v)) ? '\u2013'
        : Math.round(v / 1000).toLocaleString('de-DE') + 'k';
    }
    const wrap = el('div', 'mod-col');
    wrap.appendChild(chart(spec.kind, cfg));
    if (spec.legend && spec.legend.length) wrap.appendChild(cmpLegend(spec.legend));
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
      default:
        break;
    }
    return errs;
  }
});

registerModule('table', {
  category: 'Data',
  schema: { headers: 'stringlist', rows: 'tableRows' },
  render(spec) {
    return applyTextStyle(cmpTable(spec.headers || [], spec.rows || []), spec);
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
  render(spec) {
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
    return stackLegend(segs);
  },
  validate(spec, path = 'stackLegend') {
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
    wrap.style.cssText = 'margin:0;position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:110px;border-radius:' + (spec.rounded === false ? '0' : '10px') + ';overflow:hidden;background:rgba(15,23,42,0.55);border:1px solid var(--line, #22304d);box-sizing:border-box;';
    const mediaBox = el('div', 'mod-image-media');
    mediaBox.style.cssText = 'position:relative;flex:1;min-height:80px;display:flex;align-items:center;justify-content:center;overflow:hidden;';

    const src = typeof spec.src === 'string' ? spec.src.trim() : '';
    if (src) {
      const img = el('img', 'mod-image-el');
      img.src = src;
      img.alt = spec.alt || spec.caption || 'Bild';
      img.style.cssText = 'width:100%;height:100%;display:block;object-fit:' + (spec.fit === 'cover' ? 'cover' : 'contain') + ';';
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

    if (spec.caption && String(spec.caption).trim()) {
      const cap = el('figcaption', 'mod-image-caption', String(spec.caption).trim());
      cap.style.cssText = 'padding:6px 10px;font-size:12px;color:var(--mut, #93a4bf);background:rgba(7,13,26,0.72);border-top:1px solid var(--line, #22304d);text-align:center;';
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
