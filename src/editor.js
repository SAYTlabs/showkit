/**
 * @file editor.js: visueller Editor (WYSIWYG auf der echten Engine).
 *
 * Aktivierung: Dev-Server mit ?edit=1. Das Deck liegt als SHOWKIT_SPEC
 * (deck-spec.json) vor oder startet leer; Speichern via Strg+S oder Button
 * schreibt per PUT /__save zurueck in den Deck-Ordner (Live-Reload folgt).
 *
 * Aufbau: Gliederung (links) | echte Folie (mitte, Module klickbar/drag&drop)
 * | Inspector (rechts) | Palette (unten). Module lassen sich im jeweiligen
 * Eltern-Container per Drag & Drop umsortieren, Containers (panel, grid2)
 * enthalten Kinder.
 */

import { renderSpec } from './spec.js';
import { renderModule, moduleCategory, moduleKinds } from './modules.js';
import { chartKinds } from './charts.js';
import { el } from './dom.js';

window.__SHOWKIT_EDIT = true;   // SSE-Reload im Editiermodus unterdruecken

const ALL_MODULE_KINDS = moduleKinds();

/* ------------------------------------------------------------- Zustand */

const rootEl = document.getElementById('show');
let SPEC = (typeof SHOWKIT_SPEC !== 'undefined' && SHOWKIT_SPEC) || {
  brand: '', menuTitle: 'Inhalt',
  topics: [{ name: 'Thema 1', slides: [{ title: 'Neue Folie', modules: [] }] }]
};

let show = null;
let TI = 0, RI = 0;              // aktuell angezeigt/ausgewaehlt
let SEL = null;                   // ausgewaehltes Modul-Objekt (Spec-Referenz) oder null
let dirty = false;

/* --------------------------------------------------------- Spec util */

function slideSpec() { return SPEC.topics[TI].slides[RI]; }

/** Findet Liste + Index eines Modul-Objekts (auch in Containern). */
function locate(target) {
  const visit = (list, slide, where) => {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m === target) return { list, idx: i, ti: slide[0], ri: slide[1], where };
      if (m && m.type === 'panel' && m.modules) {
        const r = visit(m.modules, slide, where.concat(['panels']));
        if (r) return r;
      }
      if (m && m.type === 'grid2' && m.columns) {
        for (let c = 0; c < m.columns.length; c++) {
          const r = visit(m.columns[c] && m.columns[c].modules, slide, where.concat(['Spalte ' + (c + 1)]));
          if (r) return r;
        }
      }
    }
    return null;
  };
  for (let ti = 0; ti < SPEC.topics.length; ti++) {
    for (let ri = 0; ri < SPEC.topics[ti].slides.length; ri++) {
      const r = visit(SPEC.topics[ti].slides[ri].modules, [ti, ri], ['Folie']);
      if (r) return r;
    }
  }
  return null;
}

function isContainer(m) {
  return !!m && (m.type === 'panel' || m.type === 'grid2');
}

function defaultSpec(kind) {
  switch (kind) {
    case 'heading': return { type: 'heading', text: 'Ueberschrift', level: 3 };
    case 'paragraph': return { type: 'paragraph', html: 'Text ...' };
    case 'list': return { type: 'list', items: ['Punkt 1', 'Punkt 2'], ordered: false };
    case 'kpiCards': return { type: 'kpiCards', items: [{ label: 'KPI', value: 100, dec: 0, unit: '' }] };
    case 'chart': return { type: 'chart', kind: 'comboBarLine', cfg: { labels: ['A', 'B'], bars: { name: 'A', values: [1, 2], color: '#38bdf8' }, line: { name: 'L', values: [1, 2], color: '#fbbf24' }, maxBar: 10, maxLine: 10 } };
    case 'table': return { type: 'table', headers: ['Spalte A', 'Spalte B'], rows: [['1', '2']] };
    case 'panel': return { type: 'panel', title: 'Panel-Titel', modules: [] };
    case 'grid2': return { type: 'grid2', columns: [{ title: 'Links', modules: [] }, { title: 'Rechts', modules: [] }] };
    case 'foot': return { type: 'foot', html: 'Fusszeile' };
    default: return { type: kind };
  }
}

/* ---------------------------------------------------- Show-aufbau */

function fullRebuild() {
  const prev = document.getElementById('showkit-base-css');
  if (prev) prev.remove();
  rootEl.innerHTML = '';           // alte Show verwerfen (keine Dispose-API, siehe README)
  show = renderSpec(SPEC);
  show.mount(rootEl);
  TI = Math.min(TI, SPEC.topics.length - 1);
  RI = Math.min(RI, SPEC.topics[TI].slides.length - 1);
  show.go(TI, RI, 'R');
  refreshOverlay();
}

/** Baut nur den Folienkoerper neu (Module-Inhalte haben sich geaendert). */
function rerenderSlide() {
  const sl = show.topics[TI].slides[RI];
  const s = slideSpec();
  sl.body.innerHTML = '';
  (s.modules || []).forEach((m) => sl.body.appendChild(renderModule(m)));
  refreshOverlay();
  show.refitAll();
}

/* --------------------------------------------------- Overlay/Canvas */

function refreshOverlay() {
  const sl = show.topics[TI].slides[RI];
  if (!sl || !sl.sec) return;
  sl.sec.querySelectorAll('*').forEach((n) => {
    if (!n._edSpec) return;
    n.classList.add('ed-mod');
    n.draggable = !isContainer(n._edSpec) && !n._edNested;
    if (n._edSpec === SEL) n.classList.add('ed-mod-sel');
  });
  // Container-Kinder nicht selbst ziehbar lassen, wenn... (doch: jeder Modulknoten ziehbar)
  sl.sec.querySelectorAll('.ed-mod-sel').forEach((n) => n.classList.add('ed-mod-sel'));
}

/* Klick: Modul waehlen (delegation am Root) */
rootEl.addEventListener('click', (e) => {
  let n = e.target;
  while (n && n !== rootEl && !n._edSpec) n = n.parentElement;
  SEL = (n && n._edSpec) ? n._edSpec : null;
  refreshOverlay();
  renderInspector();
});

/* Drag & Drop im jeweiligen Eltern-Container */
let dragObj = null;
rootEl.addEventListener('dragstart', (e) => {
  let n = e.target;
  while (n && n !== rootEl && !n._edSpec) n = n.parentElement;
  if (!n || !n._edSpec || isContainer(n._edSpec)) { e.preventDefault(); return; }
  dragObj = n._edSpec;
  SEL = dragObj;
  if (e.dataTransfer) e.dataTransfer.setData('text/plain', 'showkit-module');
});
rootEl.addEventListener('dragover', (e) => {
  let n = e.target;
  while (n && n !== rootEl && !n._edSpec) n = n.parentElement;
  if (!dragObj || !n || !n._edSpec || n._edSpec === dragObj) return;
  const from = locate(dragObj);
  const to = locate(n._edSpec);
  if (!from || !to || from.list !== to.list) return;
  e.preventDefault();
  n.classList.add('ed-droptarget');
});
rootEl.addEventListener('dragleave', (e) => {
  e.target.classList && e.target.classList.remove('ed-droptarget');
});
rootEl.addEventListener('drop', (e) => {
  let n = e.target;
  while (n && n !== rootEl && !n._edSpec) n = n.parentElement;
  if (!dragObj || !n || !n._edSpec) return;
  const from = locate(dragObj);
  const to = locate(n._edSpec);
  if (!from || !to || from.list !== to.list) return;
  e.preventDefault();
  e.stopPropagation();
  const before = (e.clientY < n.getBoundingClientRect().top + n.getBoundingClientRect().height / 2);
  from.list.splice(from.idx, 1);
  let idx = to.list.indexOf(n._edSpec);
  if (idx < 0) idx = to.list.length;
  to.list.splice(before ? idx : idx + 1, 0, dragObj);
  const moved = dragObj;
  dragObj = null;
  markDirty();
  SEL = moved;
  rerenderSlide();
  renderInspector();
});

/* ------------------------------------------------------ Inspector */

const FIELD_HELP = {
  text: (label, get, set) => {
    const w = el('label', 'ed-field');
    w.appendChild(el('span', null, label));
    const i = el('input');
    i.type = 'text';
    i.value = get() == null ? '' : get();
    i.addEventListener('input', () => { set(i.value); });
    w.appendChild(i);
    return w;
  },
  number: (label, get, set) => {
    const w = el('label', 'ed-field');
    w.appendChild(el('span', null, label));
    const i = el('input');
    i.type = 'number';
    i.step = 'any';
    i.value = get() == null ? '' : get();
    i.addEventListener('input', () => { set(i.value === '' ? null : Number(i.value)); });
    w.appendChild(i);
    return w;
  },
  bool: (label, get, set) => {
    const w = el('label', 'ed-field ed-check');
    const i = el('input');
    i.type = 'checkbox';
    i.checked = !!get();
    i.addEventListener('change', () => { set(i.checked); });
    w.appendChild(i);
    w.appendChild(el('span', null, label));
    return w;
  },
  color: (label, get, set) => {
    const w = el('label', 'ed-field');
    w.appendChild(el('span', null, label));
    const row = el('div', 'ed-row');
    const c = el('input');
    c.type = 'color';
    try { c.value = get() || '#38bdf8'; } catch (_) { /* non-color string */ }
    const t = el('input');
    t.type = 'text';
    t.value = get() == null ? '' : get();
    c.addEventListener('input', () => { set(c.value); t.value = c.value; });
    t.addEventListener('input', () => { set(t.value); });
    row.appendChild(c);
    row.appendChild(t);
    w.appendChild(row);
    return w;
  },
  textarea: (label, get, set) => {
    const w = el('label', 'ed-field');
    w.appendChild(el('span', null, label));
    const i = el('textarea');
    i.rows = 4;
    i.value = get() == null ? '' : get();
    i.addEventListener('input', () => { set(i.value); });
    w.appendChild(i);
    return w;
  },
  select: (label, options, get, set) => {
    const w = el('label', 'ed-field');
    w.appendChild(el('span', null, label));
    const s = el('select');
    options.forEach((o) => {
      const op = el('option');
      op.value = String(o);
      op.textContent = String(o);
      if (String(get()) === String(o)) op.selected = true;
      s.appendChild(op);
    });
    s.addEventListener('change', () => { set(s.value); });
    w.appendChild(s);
    return w;
  }
};

function field(label, kind, get, set, options) {
  if (kind === 'select') return FIELD_HELP.select(label, options, get, set);
  return FIELD_HELP[kind](label, get, set);
}

/** Editor fuer eine Liste von Zahlen. */
function numListEditor(list, label) {
  const box = el('div', 'ed-listbox');
  box.appendChild(el('span', 'ed-lbl', label || 'Werte'));
  list.forEach((_, i) => {
    const row = el('div', 'ed-row');
    const n = el('input');
    n.type = 'number'; n.step = 'any'; n.value = list[i];
    n.addEventListener('input', () => { list[i] = n.value === '' ? 0 : Number(n.value); markDirty(); });
    const del = el('button', 'ed-btn', 'x');
    del.addEventListener('click', () => { list.splice(i, 1); rerenderSlide(); renderInspector(); markDirty(); });
    row.appendChild(n);
    row.appendChild(del);
    box.appendChild(row);
  });
  const add = el('button', 'ed-btn ed-add', '+ Wert');
  add.addEventListener('click', () => { list.push(0); rerenderSlide(); renderInspector(); markDirty(); });
  box.appendChild(add);
  return box;
}

/** Editor fuer eine Liste von Texten (Labels/Headers). */
function strListEditor(list, label, placeholder) {
  const box = el('div', 'ed-listbox');
  box.appendChild(el('span', 'ed-lbl', label || 'Eintraege'));
  list.forEach((_, i) => {
    const row = el('div', 'ed-row');
    const t = el('input');
    t.type = 'text';
    t.placeholder = placeholder || '';
    t.value = list[i] == null ? '' : list[i];
    t.addEventListener('input', () => { list[i] = t.value; markDirty(); });
    const del = el('button', 'ed-btn', 'x');
    del.addEventListener('click', () => { list.splice(i, 1); rerenderSlide(); renderInspector(); markDirty(); });
    row.appendChild(t);
    row.appendChild(del);
    box.appendChild(row);
  });
  const add = el('button', 'ed-btn ed-add', '+ Eintrag');
  add.addEventListener('click', () => { list.push(''); rerenderSlide(); renderInspector(); markDirty(); });
  box.appendChild(add);
  return box;
}

/**
 * Editor fuer eine Liste von Objekten mit Feldschema.
 * fields: [{key, label, kind, options}]
 */
function objListEditor(list, label, fields, addItem) {
  const box = el('div', 'ed-listbox');
  box.appendChild(el('span', 'ed-lbl', label || 'Eintraege'));
  list.forEach((_, i) => {
    const card = el('div', 'ed-objcard');
    fields.forEach((f) => {
      card.appendChild(field(f.label, f.kind,
        () => list[i] ? list[i][f.key] : '',
        (v) => { list[i][f.key] = v; markDirty(); if (f.kind === 'color' || f.kind === 'select' || f.kind === 'number') rerenderSlide(); },
        f.options));
    });
    const del = el('button', 'ed-btn', 'x');
    del.addEventListener('click', () => { list.splice(i, 1); rerenderSlide(); renderInspector(); markDirty(); });
    card.appendChild(del);
    box.appendChild(card);
  });
  const add = el('button', 'ed-btn ed-add', '+ Hinzufuegen');
  add.addEventListener('click', () => { list.push(addItem()); rerenderSlide(); renderInspector(); markDirty(); });
  box.appendChild(add);
  return box;
}

/* Bessere Legenden-Editierung: eigene kleine Funktion statt String-Hack */
function legendEditor(spec, box) {
  if (!Array.isArray(spec.legend)) spec.legend = [];
  const boxLeg = el('div', 'ed-listbox');
  boxLeg.appendChild(el('span', 'ed-lbl', 'Legende'));
  spec.legend.forEach((p, i) => {
    const row = el('div', 'ed-row');
    const nm = el('input'); nm.type = 'text'; nm.value = (p && p[0]) || '';
    nm.addEventListener('input', () => { spec.legend[i][0] = nm.value; markDirty(); });
    const co = el('input'); co.type = 'text'; co.value = (p && p[1]) || '';
    co.addEventListener('input', () => { spec.legend[i][1] = co.value; rerenderSlide(); });
    const del = el('button', 'ed-btn', 'x');
    del.addEventListener('click', () => { spec.legend.splice(i, 1); rerenderSlide(); renderInspector(); markDirty(); });
    row.appendChild(nm); row.appendChild(co); row.appendChild(del);
    boxLeg.appendChild(row);
  });
  const add = el('button', 'ed-btn ed-add', '+ Eintrag');
  add.addEventListener('click', () => { spec.legend.push(['Name', '#38bdf8']); rerenderSlide(); renderInspector(); markDirty(); });
  boxLeg.appendChild(add);
  box.appendChild(boxLeg);
}

function renderInspector() {
  const box = document.getElementById('ed-inspector');
  box.innerHTML = '';

  if (SEL) {
    const loc = locate(SEL);
    const crumb = el('div', 'ed-crumb');
    crumb.textContent = loc ? loc.where.join(' > ') : '?';
    box.appendChild(crumb);
    box.appendChild(el('span', 'ed-lbl ed-type', 'Modul: ' + SEL.type));

    const s = SEL;
    if (s.type === 'heading') {
      box.appendChild(field('Text', 'text', () => s.text, (v) => { s.text = v; rerenderSlide(); }));
      box.appendChild(field('Ebene', 'select', () => s.level || 2, (v) => { s.level = Number(v); rerenderSlide(); }, ['1', '2', '3', '4']));
    } else if (s.type === 'paragraph') {
      box.appendChild(field('HTML/Text', 'textarea', () => s.html, (v) => { s.html = v; rerenderSlide(); }));
    } else if (s.type === 'list') {
      if (!Array.isArray(s.items)) s.items = [];
      box.appendChild(strListEditor(s.items, 'Eintraege'));
      box.appendChild(field('Nummeriert', 'bool', () => s.ordered, (v) => { s.ordered = v; rerenderSlide(); }));
    } else if (s.type === 'kpiCards') {
      if (!Array.isArray(s.items)) s.items = [];
      box.appendChild(objListEditor(s.items, 'Karten (items)', [
        { key: 'label', label: 'Label', kind: 'text' },
        { key: 'value', label: 'Wert', kind: 'number' },
        { key: 'dec', label: 'Dezimalstellen', kind: 'number' },
        { key: 'unit', label: 'Einheit', kind: 'text' },
        { key: 'delta', label: 'Delta-Vergleich (alt)', kind: 'number' },
        { key: 'invert', label: 'Steigen = rot', kind: 'bool' },
        { key: 'valueText', label: 'Statt Zahl: Text', kind: 'text' }
      ], () => ({ label: 'KPI', value: 0, dec: 0 })));
    } else if (s.type === 'chart') {
      chartInspectorModule(s, box);
    } else if (s.type === 'table') {
      if (!Array.isArray(s.headers)) s.headers = [];
      box.appendChild(strListEditor(s.headers, 'Kopfzeile (headers)'));
      box.appendChild(el('span', 'ed-lbl', 'Zeilen (eine pro Zeile, Zellen durch ; getrennt)'));
      const ta = el('textarea');
      ta.rows = 6;
      ta.value = (s.rows || []).map((r) => (r || []).join(';')).join('\n');
      ta.addEventListener('input', () => {
        s.rows = ta.value.split('\n').map((l) => l.split(';').map((c) => c.trim()));
        rerenderSlide(); markDirty();
      });
      box.appendChild(ta);
    } else if (s.type === 'panel') {
      box.appendChild(field('Titel', 'text', () => s.title, (v) => { s.title = v; rerenderSlide(); }));
      box.appendChild(el('div', 'ed-hint', 'Kinder in der Folie anklicken oder per Palette einfuegen (Klick auf Palette-Item fuegt hier ein).'));
    } else if (s.type === 'grid2') {
      if (!Array.isArray(s.columns)) s.columns = [{}, {}];
      s.columns.forEach((c, i) => {
        box.appendChild(field('Spalte ' + (i + 1) + ' Titel', 'text', () => c.title, (v) => { c.title = v; rerenderSlide(); }));
      });
      box.appendChild(el('div', 'ed-hint', 'Kinder in der Folie anklicken oder per Palette einfuegen.'));
    } else if (s.type === 'foot') {
      box.appendChild(field('Text (HTML)', 'textarea', () => s.html, (v) => { s.html = v; rerenderSlide(); }));
    } else {
      box.appendChild(el('div', 'ed-hint', 'Eigenes Modul (registerModule): keine Standard-Inspector-Felder.'));
    }

    const ops = el('div', 'ed-row ed-ops');
    const dup = el('button', 'ed-btn', 'Duplizieren');
    dup.addEventListener('click', () => duplicateSelected());
    const del = el('button', 'ed-btn ed-danger', 'Loeschen');
    del.addEventListener('click', () => deleteSelected());
    ops.appendChild(dup);
    ops.appendChild(del);
    box.appendChild(ops);
    return;
  }

  // sonst: Folieneigenschaften
  const s = slideSpec();
  box.appendChild(el('span', 'ed-lbl ed-type', 'Folie: ' + s.title));
  box.appendChild(field('Titel', 'text', () => s.title, (v) => { s.title = v; rerenderSlide(true); }));
  box.appendChild(field('Menue-Titel', 'text', () => s.menuTitle, (v) => { s.menuTitle = v; markDirty(); }));
  box.appendChild(field('Titelfolie (zentriert)', 'bool', () => s.centered, (v) => { s.centered = v; rerenderSlide(true); }));
  box.appendChild(field('Zaehler-Animation (countUp)', 'bool', () => s.countUp, (v) => { s.countUp = v; markDirty(); }));
  box.appendChild(el('div', 'ed-hint', 'Module auf der Folie anklicken, um sie zu bearbeiten.'));
}

/** Chart-Inspector (merget chartInspector + legendEditor). */
function chartInspectorModule(spec, box) {
  const cfg = (spec.cfg = spec.cfg || {});
  box.appendChild(field('Chart-Typ', 'select', () => spec.kind,
    (v) => { spec.kind = v; rerenderSlide(); renderInspector(); }, chartKinds()));

  if (!Array.isArray(cfg.labels)) cfg.labels = [];
  box.appendChild(strListEditor(cfg.labels, 'Beschriftungen (labels)'));

  const seriesField = [
    { key: 'name', label: 'Name', kind: 'text' },
    { key: 'color', label: 'Farbe', kind: 'color' },
    { key: 'w', label: 'Linienbreite', kind: 'number' },
    { key: 'showVals', label: 'Werte zeigen', kind: 'bool' }
  ];
  const K = spec.kind;
  if (K === 'comboBarLine') {
    [['bars', 'Balken (bars)'], ['line', 'Linie (line)']].forEach((g) => {
      const s = (cfg[g[0]] = cfg[g[0]] || {});
      if (!Array.isArray(s.values)) s.values = [];
      const card = el('div', 'ed-group');
      card.appendChild(el('span', 'ed-lbl', g[1]));
      card.appendChild(field('Name', 'text', () => s.name, (v) => { s.name = v; markDirty(); }));
      card.appendChild(field('Farbe', 'color', () => s.color, (v) => { s.color = v; rerenderSlide(); }));
      card.appendChild(numListEditor(s.values, 'Werte'));
      card.appendChild(field('Achsen-Max', 'number', () => cfg[g[0] === 'bars' ? 'maxBar' : 'maxLine'], (v) => { cfg[g[0] === 'bars' ? 'maxBar' : 'maxLine'] = v; rerenderSlide(); }));
      card.appendChild(field('Einheit', 'text', () => cfg[g[0] === 'bars' ? 'unitBar' : 'unitLine'], (v) => { cfg[g[0] === 'bars' ? 'unitBar' : 'unitLine'] = v; markDirty(); }));
      box.appendChild(card);
    });
  } else if (K === 'lineMulti' || K === 'groupedBars') {
    if (K === 'lineMulti') {
      box.appendChild(field('Achsen-Min', 'number', () => cfg.min, (v) => { cfg.min = v; rerenderSlide(); }));
      box.appendChild(field('Achsen-Max', 'number', () => cfg.max, (v) => { cfg.max = v; rerenderSlide(); }));
      box.appendChild(field('Suffix', 'text', () => cfg.suffix, (v) => { cfg.suffix = v; markDirty(); }));
    } else {
      box.appendChild(field('Achsen-Max', 'number', () => cfg.max, (v) => { cfg.max = v; rerenderSlide(); }));
      box.appendChild(field('Wertformat', 'select', () => cfg.fmt || 'standard',
        (v) => { cfg.fmt = v === 'standard' ? undefined : v; rerenderSlide(); }, ['standard', 'k']));
    }
    if (!Array.isArray(cfg.series)) cfg.series = [];
    cfg.series.forEach((x) => { if (!Array.isArray(x.values)) x.values = []; });
    box.appendChild(objListEditor(cfg.series, 'Serien (series)', seriesField, () => ({ name: 'Serie', values: [], color: '#818cf8' })));
  } else if (K === 'hbars') {
    box.appendChild(field('Achsen-Max', 'number', () => cfg.max, (v) => { cfg.max = v; rerenderSlide(); }));
    box.appendChild(field('Einheit', 'text', () => cfg.unit, (v) => { cfg.unit = v; markDirty(); }));
    if (!Array.isArray(cfg.rows)) cfg.rows = [];
    box.appendChild(objListEditor(cfg.rows, 'Zeilen (rows)', [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'sub', label: 'Unterzeile', kind: 'text' },
      { key: 'v', label: 'Wert', kind: 'number' },
      { key: 'color', label: 'Farbe', kind: 'color' }
    ], () => ({ label: 'Zeile', v: 0, color: '#38bdf8' })));
  } else if (K === 'gauge') {
    box.appendChild(field('Label', 'text', () => cfg.label, (v) => { cfg.label = v; markDirty(); }));
    box.appendChild(field('Wert', 'number', () => cfg.value, (v) => { cfg.value = v; rerenderSlide(); }));
    box.appendChild(field('Skalen-Max', 'number', () => cfg.max, (v) => { cfg.max = v; rerenderSlide(); }));
    box.appendChild(field('Farbe', 'color', () => cfg.color, (v) => { cfg.color = v; rerenderSlide(); }));
    box.appendChild(field('Dezimalstellen', 'number', () => cfg.dec, (v) => { cfg.dec = v; rerenderSlide(); }));
    box.appendChild(field('Einheit', 'text', () => cfg.unit, (v) => { cfg.unit = v; markDirty(); }));
  } else if (K === 'waterfall') {
    if (!Array.isArray(cfg.steps)) cfg.steps = [];
    box.appendChild(objListEditor(cfg.steps, 'Schritte (steps)', [
      { key: 'label', label: 'Label', kind: 'text' },
      { key: 'v', label: 'Wert', kind: 'number' },
      { key: 'type', label: 'Typ', kind: 'select', options: ['base', 'up', 'down', 'total'] }
    ], () => ({ label: 'Schritt', v: 0, type: 'up' })));
  }
  legendEditor(spec, box);
}

/* --------------------------------------------------------- Operationen */

function markDirty() {
  dirty = true;
  const b = document.getElementById('ed-save');
  if (b) b.textContent = 'Speichern (ungespeichert)';
}

function addModule(kind) {
  const node = defaultSpec(kind);
  let list, slide;
  if (SEL && SEL.type === 'panel') {
    list = (SEL.modules = SEL.modules || []);
    slide = [TI, RI];
  } else if (SEL && SEL.type === 'grid2') {
    const cols = (SEL.columns = SEL.columns || [{ modules: [] }, { modules: [] }]);
    let c = 0;
    for (let i = 1; i < cols.length; i++) {
      if ((cols[i].modules || []).length < (cols[c].modules || []).length) c = i;
    }
    list = (cols[c].modules = cols[c].modules || []);
    slide = [TI, RI];
  } else if (SEL) {
    const loc = locate(SEL);
    if (loc && loc.list === slideSpec().modules) {
      list = loc.list;
      list.splice(loc.idx + 1, 0, node);
      SEL = node;
      markDirty();
      rerenderSlide();
      renderInspector();
      return;
    }
    list = null;
  }
  if (!list) { list = slideSpec().modules = slideSpec().modules || []; }
  list.push(node);
  SEL = node;
  markDirty();
  rerenderSlide();
  renderInspector();
}

function deleteSelected() {
  if (!SEL) return;
  const loc = locate(SEL);
  if (!loc) return;
  loc.list.splice(loc.idx, 1);
  SEL = null;
  markDirty();
  rerenderSlide();
  renderInspector();
}

function duplicateSelected() {
  if (!SEL) return;
  const loc = locate(SEL);
  if (!loc) return;
  const copy = JSON.parse(JSON.stringify(SEL));
  loc.list.splice(loc.idx + 1, 0, copy);
  SEL = copy;
  markDirty();
  rerenderSlide();
  renderInspector();
}

/* ------------------------------------------------------- Gliederung */

function renderOutline() {
  const box = document.getElementById('ed-outline');
  box.innerHTML = '';
  box.appendChild(el('span', 'ed-lbl', 'Gliederung'));
  SPEC.topics.forEach((t, ti) => {
    const row = el('div', 'ed-row ed-topic');
    row.appendChild(el('span', 'ed-tname', t.name));
    const add = el('button', 'ed-btn', '+ Folie');
    add.addEventListener('click', () => {
      t.slides.push({ title: 'Neue Folie', modules: [] });
      markDirty();
      goSlideAfterRebuild(ti, t.slides.length - 1);
    });
    const left = el('button', 'ed-btn', '<');
    left.addEventListener('click', () => moveTopic(ti, -1));
    const right = el('button', 'ed-btn', '>');
    right.addEventListener('click', () => moveTopic(ti, +1));
    const del = el('button', 'ed-btn ed-danger', 'x');
    del.addEventListener('click', () => {
      if (SPEC.topics.length <= 1) return;   // mindestens ein Thema
      SPEC.topics.splice(ti, 1);
      markDirty();
      goSlideAfterRebuild(0, 0);
    });
    row.appendChild(add); row.appendChild(left); row.appendChild(right); row.appendChild(del);
    box.appendChild(row);

    t.slides.forEach((s, ri) => {
      const srow = el('div', 'ed-row ed-slide' + (ti === TI && ri === RI ? ' ed-active' : ''));
      const btn = el('button', 'ed-slidebtn', s.title || '(ohne Titel)');
      btn.addEventListener('click', () => {
        TI = ti; RI = ri; SEL = null;
        show.go(ti, ri, 'L');
        refreshOverlay();
        renderInspector();
      });
      srow.appendChild(btn);
      const up = el('button', 'ed-btn', '^');
      up.addEventListener('click', () => moveSlide(ti, ri, -1));
      const down = el('button', 'ed-btn', 'v');
      down.addEventListener('click', () => moveSlide(ti, ri, +1));
      const dup = el('button', 'ed-btn', 'dup');
      dup.addEventListener('click', () => {
        const copy = JSON.parse(JSON.stringify(s));
        t.slides.splice(ri + 1, 0, copy);
        markDirty();
        goSlideAfterRebuild(ti, ri + 1);
      });
      const del2 = el('button', 'ed-btn ed-danger', 'x');
      del2.addEventListener('click', () => { t.slides.splice(ri, 1); markDirty(); goSlideAfterRebuild(ti, Math.max(0, ri - 1)); });
      srow.appendChild(up); srow.appendChild(down); srow.appendChild(dup); srow.appendChild(del2);
      box.appendChild(srow);
    });
  });
  const addT = el('button', 'ed-btn ed-add', '+ Thema');
  addT.addEventListener('click', () => {
    SPEC.topics.push({ name: 'Neues Thema', slides: [{ title: 'Neue Folie', modules: [] }] });
    markDirty();
    goSlideAfterRebuild(SPEC.topics.length - 1, 0);
  });
  box.appendChild(addT);

  // Deck-Einstellungen
  const dset = el('div', 'ed-group');
  dset.appendChild(el('span', 'ed-lbl', 'Deck'));
  dset.appendChild(field('Brand (HTML im Topbar)', 'text', () => SPEC.brand, (v) => { SPEC.brand = v; }));   // wirkt nach Reload
  dset.appendChild(field('Menue-Titel', 'text', () => SPEC.menuTitle, (v) => { SPEC.menuTitle = v; }));
  box.appendChild(dset);
}

function moveTopic(ti, d) {
  const j = ti + d;
  if (j < 0 || j >= SPEC.topics.length) return;
  const [t] = SPEC.topics.splice(ti, 1);
  SPEC.topics.splice(j, 0, t);
  markDirty();
  goSlideAfterRebuild(j, 0);
}

function moveSlide(ti, ri, d) {
  const j = ri + d;
  if (j < 0 || j >= SPEC.topics[ti].slides.length) return;
  const [s] = SPEC.topics[ti].slides.splice(ri, 1);
  SPEC.topics[ti].slides.splice(j, 0, s);
  markDirty();
  goSlideAfterRebuild(ti, j);
}

function goSlideAfterRebuild(ti, ri) {
  TI = Math.min(ti, SPEC.topics.length - 1);
  RI = Math.min(ri, SPEC.topics[TI].slides.length - 1);
  SEL = null;
  fullRebuild();
  renderOutline();
  renderInspector();
}

/* --------------------------------------------------------- Palette */

function renderPalette() {
  const box = document.getElementById('ed-palette');
  box.innerHTML = '';
  const groups = { Text: [], Data: [], Layout: [] };
  (typeof ALL_MODULE_KINDS !== 'undefined' ? ALL_MODULE_KINDS : []).forEach((k) => {
    const c = moduleCategory(k) || 'Layout';
    (groups[c] = groups[c] || []).push(k);
  });
  Object.keys(groups).forEach((cat) => {
    const g = el('div', 'ed-group');
    g.appendChild(el('span', 'ed-lbl', cat));
    const row = el('div', 'ed-row');
    groups[cat].forEach((k) => {
      const b = el('button', 'ed-btn ed-pal', k);
      b.addEventListener('click', () => addModule(k));
      row.appendChild(b);
    });
    g.appendChild(row);
    box.appendChild(g);
  });
  box.appendChild(el('span', 'ed-hint', 'Palette-Click fuegt das Modul ein (in ein gewaehltes Panel/eine Grid-Spalte oder hinter das gewaehlte Modul). Drag & Drop sortiert Module innerhalb ihres Containers.'));
}

/* ----------------------------------------------------------- UI-Geruest */

function buildUI() {
  const css = el('style');
  css.textContent = EDITOR_CSS;
  document.head.appendChild(css);

  const left = el('div', 'ed-panel');
  left.id = 'ed-left';
  const inner = el('div');
  inner.id = 'ed-outline';
  left.appendChild(inner);
  document.body.appendChild(left);

  const right = el('div', 'ed-panel');
  right.id = 'ed-right';
  const ins = el('div');
  ins.id = 'ed-inspector';
  right.appendChild(ins);
  document.body.appendChild(right);

  const pal = el('div', 'ed-panel');
  pal.id = 'ed-palette';
  const pin = el('div');
  pin.id = 'ed-palette-inner';
  pal.appendChild(pin);
  document.body.appendChild(pal);

  const top = el('div', 'ed-panel');
  top.id = 'ed-top';
  const save = el('button', 'ed-btn ed-primary', 'Speichern');
  save.id = 'ed-save';
  save.addEventListener('click', saveSpec);
  const status = el('span', 'ed-status');
  status.id = 'ed-status';
  const pres = el('button', 'ed-btn', 'Praesentieren');
  pres.title = 'Editor aus, normale Ansicht';
  pres.addEventListener('click', () => { location.href = '/'; });
  top.appendChild(save);
  top.appendChild(status);
  top.appendChild(pres);
  document.body.appendChild(top);
}

/* ----------------------------------------------------------- Speichern */

function saveSpec() {
  const status = document.getElementById('ed-status');
  fetch('/__save', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(SPEC)
  }).then((r) => r.json()).then((r) => {
    if (r.ok) {
      dirty = false;
      document.getElementById('ed-save').textContent = 'Speichern';
      if (status) status.textContent = 'Gespeichert (' + r.bytes + ' B)';
    } else if (status) {
      status.textContent = 'Fehler: ' + r.error;
    }
  }).catch((e) => {
    if (status) status.textContent = 'Fehler: ' + e.message;
  });
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    e.stopPropagation();
    saveSpec();
  }
});

/* ---------------------------------------------------------- Bootstrap */

/* -------------------------------------------------- Editor-Styles */

const EDITOR_CSS = `
.ed-panel {
  position: fixed;
  background: #0f172a;
  border: 1px solid #22304d;
  border-radius: 10px;
  z-index: 100;
  overflow: auto;
  font: 13px/1.4 system-ui, -apple-system, sans-serif;
  color: #e6edf7;
  box-shadow: 0 10px 40px rgba(0,0,0,.45);
}
#ed-left { left: 8px; top: 8px; bottom: 130px; width: 250px; padding: 10px }
#ed-right { right: 8px; top: 8px; bottom: 130px; width: 340px; padding: 12px }
#ed-palette { left: 8px; right: 8px; bottom: 8px; padding: 8px 12px; display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap }
#ed-top { right: 8px; top: 8px; padding: 6px 8px; display: flex; gap: 8px; align-items: center; z-index: 120 }

.ed-lbl { display: block; font-weight: 600; font-size: 11.5px; text-transform: uppercase; letter-spacing: .06em; color: #93a4bf; margin: 8px 0 4px }
.ed-type { color: #38bdf8; font-size: 13px; margin-bottom: 4px }
.ed-crumb { color: #64748b; font-size: 11px; margin-bottom: 6px }
.ed-hint { color: #93a4bf; font-size: 12px; margin-top: 10px; line-height: 1.45 }
.ed-status { color: #a3e635; font-size: 12px }

.ed-field { display: block; margin: 6px 0 }
.ed-field > span { display: block; font-size: 11.5px; color: #93a4bf; margin-bottom: 2px }
.ed-panel input[type=text], .ed-panel input[type=number], .ed-panel select, .ed-panel textarea {
  width: 100%; box-sizing: border-box;
  background: #141f36; color: #e6edf7;
  border: 1px solid #22304d; border-radius: 6px;
  padding: 5px 8px; font: inherit;
}
.ed-panel textarea { resize: vertical }
.ed-panel input[type=color] { width: 34px; height: 28px; padding: 1px; border: 1px solid #22304d; border-radius: 6px; background: #141f36 }
.ed-row { display: flex; gap: 6px; align-items: center }
.ed-check { display: flex; align-items: center; gap: 8px; margin: 6px 0 }
.ed-check input { width: auto }

.ed-btn {
  background: #141f36; color: #e6edf7;
  border: 1px solid #22304d; border-radius: 6px;
  padding: 4px 9px; font: inherit; font-size: 12px; cursor: pointer;
  white-space: nowrap;
}
.ed-btn:hover { border-color: #38bdf8 }
.ed-btn.ed-primary { background: #38bdf8; color: #04121f; border-color: #38bdf8; font-weight: 600 }
.ed-btn.ed-danger { color: #f87171 }
.ed-btn.ed-add { color: #a3e635 }
.ed-btn.ed-pal { font-size: 12.5px }

.ed-row.ed-topic, .ed-row.ed-slide { flex-wrap: wrap; margin: 2px 0 }
.ed-topic .ed-tname { font-weight: 650; flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ed-slide { padding-left: 14px }
.ed-slidebtn {
  flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  background: none; color: #e6edf7; border: none; font: inherit; font-size: 12.5px;
  cursor: pointer; text-align: left; padding: 3px 4px; border-radius: 5px;
}
.ed-slidebtn:hover { background: #141f36 }
.ed-row.ed-active .ed-slidebtn { background: #1d3a5f }

.ed-listbox { border: 1px solid #22304d; border-radius: 8px; padding: 6px 8px; margin: 6px 0 }
.ed-listbox > .ed-lbl { margin-top: 2px }
.ed-objcard { border: 1px solid #22304d; border-radius: 8px; padding: 6px 8px; margin: 6px 0; position: relative }
.ed-objcard > .ed-btn { position: absolute; top: 4px; right: 4px }
.ed-group { border: 1px solid #22304d; border-radius: 8px; padding: 4px 10px 10px; margin: 8px 0 }
#ed-palette .ed-group { margin: 0; padding: 2px 8px 8px }

/* Canvas-Markierungen */
.ed-mod { position: relative }
.ed-mod:hover { outline: 1px dashed rgba(56,189,248,.55); outline-offset: 3px; cursor: grab }
.ed-mod.ed-mod-sel { outline: 2px solid #38bdf8; outline-offset: 3px; cursor: grab }
.ed-droptarget { outline: 2px solid #a3e635 !important; outline-offset: 3px }
`;

show = renderSpec(SPEC);
show.mount(rootEl);
show.go(0, 0, 'R');
buildUI();
renderOutline();
renderInspector();
refreshOverlay();
