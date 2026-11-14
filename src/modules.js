/**
 * @file modules.js: Modul-Registry + die 9 Basistypen in 3 Kategorien
 * (Text, Data, Layout). Erweiterung ausschliesslich per registerModule:
 *
 *   registerModule('donut', { category: 'Data', schema: {...},
 *     render(spec) { ... HTMLElement ... } });
 *
 * Jedes gerenderte Modulelementtraegt _edSpec (Referenz auf das Spec-Objekt),
 * damit der visuelle Editor Klick/Select/Drag & Drop abbilden kann.
 */

import { panel as cmpPanel, cardsRow, table as cmpTable, foot as cmpFoot, legend as cmpLegend } from './components.js';
import { chart } from './charts.js';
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
    h.textContent = spec.text || '';
    return h;
  }
});

registerModule('paragraph', {
  category: 'Text',
  schema: { html: 'textarea' },
  render(spec) {
    return el('div', null, spec.html || '');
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
    return l;
  }
});

// ---- Kategorie: Data ----

registerModule('kpiCards', {
  category: 'Data',
  schema: { items: 'kpiItems' },
  render(spec) {
    const rows = (spec.items || []).map((it) => {
      it = it || {};
      const v = it.value || 0;
      const dec = it.dec | 0 || 0;
      const val = it.valueText != null
        ? String(it.valueText)
        : '<span data-v="' + v + '" data-d="' + dec + '">' + nf(v, dec) + '</span>' +
          (it.unit ? ' ' + it.unit : '');
      const extra = (it.delta != null && isFinite(it.delta))
        ? chip(Number(it.value), Number(it.delta), !!it.invert)
        : (it.extra || '');
      return [it.label || '', val, extra];
    });
    return cardsRow(rows);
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
  }
});

registerModule('table', {
  category: 'Data',
  schema: { headers: 'stringlist', rows: 'tableRows' },
  render(spec) {
    return cmpTable(spec.headers || [], spec.rows || []);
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
    return cmpPanel(spec.title || '', inner);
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
  }
});

registerModule('foot', {
  category: 'Layout',
  schema: { html: 'textarea' },
  render(spec) {
    return cmpFoot(spec.html || '');
  }
});
