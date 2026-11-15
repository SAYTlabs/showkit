/**
 * @file editor-wysiwyg.js: PowerPoint-like WYSIWYG Editor (clean rewrite)
 *
 * One self-contained ES module that works in the browser.
 * Activation: ?edit=2  (SPEC available as window.SHOWKIT_SPEC)
 * Fabric.js loaded via CDN (zero-dependency principle).
 */

// ============================================================================
// Configuration
// ============================================================================
const CONFIG = {
  CANVAS_SIZES: {
    '1080p': { width: 1920, height: 1080, label: '1080p (1920×1080)' },
    '720p': { width: 1280, height: 720, label: '720p (1280×720)' },
    '4K': { width: 3840, height: 2160, label: '4K (3840×2160)' }
  },
  GRID_SIZE: 20,
  SNAP_DISTANCE: 10,
  MIN_ZOOM: 0.1,
  MAX_ZOOM: 3,
  ZOOM_STEP: 0.1,
  DEFAULT_MODULE_WIDTH: 240,
  DEFAULT_MODULE_HEIGHT: 120,
  COLORS: {
    light: { bg: '#f0f0f0', panel: '#ffffff', text: '#333333', border: '#d0d0d0', canvas: '#ffffff', accent: '#4a90d9' },
    dark:  { bg: '#1e1e1e', panel: '#2d2d2d', text: '#e0e0e0', border: '#444444', canvas: '#2a2a2a', accent: '#4a90d9' }
  }
};

const MODULE_TYPES = {
  heading:   { name: 'Überschrift', icon: '📝', color: '#4a90d9', defaults: { text: 'Neue Überschrift', level: 2 } },
  paragraph:{ name: 'Text',         icon: '📄', color: '#61afef', defaults: { html: 'Neuer Text' } },
  list:      { name: 'Liste',       icon: '📋', color: '#98c379', defaults: { items: ['Punkt 1', 'Punkt 2'], ordered: false } },
  foot:      { name: 'Fußnote',     icon: '👣', color: '#e5c07b', defaults: { html: 'Fußnote' } },
  kpiCards:  { name: 'KPI-Karten',  icon: '📊', color: '#e06c75', defaults: { items: [{ label: 'Wert', value: 100, dec: 0 }] } },
  chart:     { name: 'Diagramm',    icon: '📈', color: '#c678dd', defaults: { kind: 'bar', cfg: {}, legend: [] } },
  table:     { name: 'Tabelle',     icon: '▦', color: '#56b6c2', defaults: { headers: ['A', 'B'], rows: [['1', '2']] } },
  panel:     { name: 'Panel',       icon: '▢', color: '#d19a66', defaults: { title: 'Panel', modules: [] } },
  grid2:     { name: '2-Spalten',    icon: '⬗', color: '#7f7f7f', defaults: { columns: [{ title: 'Spalte 1', modules: [] }, { title: 'Spalte 2', modules: [] }] } }
};

// ============================================================================
// State
// ============================================================================
const state = {
  canvas: null,
  spec: null,
  theme: 'dark',
  canvasSize: '1080p',
  zoom: 1,
  pan: { x: 0, y: 0 },
  gridEnabled: true,
  snapEnabled: true,
  clipboard: null,
  history: [],
  historyIndex: -1,
  objects: [],  // { id, kind, fabricObj, cfg }
  selectedId: null,
  currentTopicIdx: 0,
  currentSlideIdx: 0
};

let nextId = 1;
const genId = () => 'm' + (nextId++);

// ============================================================================
// Helpers
// ============================================================================
function colors() { return CONFIG.COLORS[state.theme]; }

function el(tag, opts = {}) {
  const e = document.createElement(tag);
  if (opts.id) e.id = opts.id;
  if (opts.cls) e.className = opts.cls;
  if (opts.html) e.innerHTML = opts.html;
  else if (opts.text) e.textContent = opts.text;
  if (opts.style) Object.assign(e.style, opts.style);
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) e.setAttribute(k, v);
  if (opts.parent) opts.parent.appendChild(e);
  return e;
}

function btn(label, onClick, opts = {}) {
  const b = el('button', {
    text: label,
    parent: opts.parent,
    style: {
      padding: opts.pad || '6px 10px',
      border: 'none',
      borderRadius: '4px',
      cursor: 'pointer',
      background: opts.bg || 'transparent',
      color: opts.color || colors().text,
      fontSize: opts.size || '13px',
      whiteSpace: 'nowrap'
    }
  });
  b.addEventListener('click', onClick);
  return b;
}

function iconBtn(icon, onClick, title) {
  const b = el('button', {
    text: icon,
    title,
    style: {
      padding: '6px 8px', border: 'none', borderRadius: '4px', cursor: 'pointer',
      background: 'transparent', color: colors().text, fontSize: '16px'
    }
  });
  b.addEventListener('click', onClick);
  return b;
}

// ============================================================================
// Fabric.js Loader (CDN)
// ============================================================================
function loadFabric() {
  return new Promise((resolve, reject) => {
    if (typeof window.fabric !== 'undefined') return resolve(window.fabric);
    const s = document.createElement('script');
    s.src = '/vendor/fabric.min.js';
    s.onload = () => resolve(window.fabric);
    s.onerror = () => {
      // Fallback to CDN
      const s2 = document.createElement('script');
      s2.src = 'https://cdnjs.cloudflare.com/ajax/libs/fabric.js/5.3.1/fabric.min.js';
      s2.onload = () => resolve(window.fabric);
      s2.onerror = () => reject(new Error('Fabric.js load failed'));
      document.head.appendChild(s2);
    };
    document.head.appendChild(s);
  });
}

// ============================================================================
// UI: Main Container
// ============================================================================
function buildLayout() {
  const c = colors();
  // Clear body
  document.body.innerHTML = '';
  document.body.style.cssText = `margin:0;padding:0;overflow:hidden;background:${c.bg};font-family:system-ui,sans-serif;color:${c.text}`;

  state.root = el('div', { parent: document.body, style: { position: 'fixed', inset: '0', display: 'flex', flexDirection: 'column' } });
  // toolbar row
  state.toolbarEl = el('div', { parent: state.root, style: { height: '44px', display: 'flex', alignItems: 'center', gap: '4px', padding: '0 8px', background: c.panel, borderBottom: `1px solid ${c.border}`, flexShrink: '0', zIndex: 10 } });
  // main row: palette | canvas-area | properties
  state.mainEl = el('div', { parent: state.root, style: { flex: '1', display: 'flex', overflow: 'hidden' } });
  state.paletteEl = el('div', { parent: state.mainEl, style: { width: '200px', background: c.panel, borderRight: `1px solid ${c.border}`, overflow: 'auto', padding: '8px', flexShrink: 0 } });
  state.canvasAreaEl = el('div', { parent: state.mainEl, style: { flex: '1', position: 'relative', overflow: 'auto', background: c.bg } });
  state.propertiesEl = el('div', { parent: state.mainEl, style: { width: '280px', background: c.panel, borderLeft: `1px solid ${c.border}`, overflow: 'auto', padding: '8px', flexShrink: 0 } });
  // Slide navigator (between palette and canvas, bottom of canvas)
  state.slideNavEl = el('div', { parent: state.mainEl, style: { width: '160px', background: c.panel, borderLeft: `1px solid ${c.border}`, overflow: 'auto', padding: '8px', flexShrink: 0 } });
  // status bar
  state.statusEl = el('div', { parent: state.root, style: { height: '28px', display: 'flex', alignItems: 'center', padding: '0 12px', background: c.panel, borderTop: `1px solid ${c.border}`, fontSize: '12px', flexShrink: 0 } });
}

// ============================================================================
// UI: Toolbar
// ============================================================================
function buildToolbar() {
  const c = colors();
  const t = state.toolbarEl;
  t.innerHTML = '';

  // Brand
  el('span', { parent: t, text: 'showkit', style: { fontWeight: 'bold', marginRight: '12px', color: c.accent } });

  // File group
  btn('New', newDeck, { parent: t });
  btn('Open', openDeck, { parent: t });
  btn('Save', saveDeck, { parent: t });
  btn('Export', exportDeck, { parent: t });

  el('span', { parent: t, text: '|', style: { margin: '0 6px', color: c.border } });

  // Edit group
  t.appendChild(iconBtn('↩', undo, 'Undo (Ctrl+Z)'));
  t.appendChild(iconBtn('↪', redo, 'Redo (Ctrl+Y)'));
  t.appendChild(iconBtn('📋', copySelected, 'Copy (Ctrl+C)'));
  t.appendChild(iconBtn('📌', pasteModule, 'Paste (Ctrl+V)'));
  t.appendChild(iconBtn('🗑', deleteSelected, 'Delete'));

  el('span', { parent: t, text: '|', style: { margin: '0 6px', color: c.border } });

  // View group
  t.appendChild(iconBtn('＋', zoomIn, 'Zoom In'));
  t.appendChild(iconBtn('－', zoomOut, 'Zoom Out'));
  t.appendChild(iconBtn('🔍', resetZoom, 'Reset Zoom (100%)'));
  t.appendChild(iconBtn('⛶', fitCanvasToView, 'Ganzes Canvas anzeigen (F)'));
  t.appendChild(iconBtn('▦', toggleGrid, 'Toggle Grid'));
  t.appendChild(iconBtn('🧲', toggleSnap, 'Toggle Snap'));

  el('span', { parent: t, text: '|', style: { margin: '0 6px', color: c.border } });

  // Canvas size selector
  const sel = el('select', { parent: t, style: { padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '4px', fontSize: '12px' } });
  for (const [k, v] of Object.entries(CONFIG.CANVAS_SIZES)) {
    el('option', { parent: sel, text: v.label, attrs: { value: k } });
  }
  sel.value = state.canvasSize;
  sel.addEventListener('change', e => setCanvasSize(e.target.value));

  el('span', { parent: t, text: '|', style: { margin: '0 6px', color: c.border } });

  // Preview buttons
  t.appendChild(iconBtn('👁', () => togglePreview('split'), 'Split-Screen Vorschau (P)'));
  t.appendChild(iconBtn('🖥', () => togglePreview('full'), 'Vollbild Vorschau'));
  t.appendChild(iconBtn('📝', () => togglePreview('markdown'), 'Markdown Vorschau'));

  // Theme toggle (right-aligned)
  const spacer = el('div', { parent: t, style: { flex: '1' } });
  const themeBtn = btn(state.theme === 'light' ? '🌙 Dark' : '☀️ Light', toggleTheme, { parent: t });
}

// ============================================================================
// UI: Palette (with Drag & Drop)
// ============================================================================
function buildPalette() {
  const c = colors();
  const p = state.paletteEl;
  p.innerHTML = '';

  el('div', { parent: p, text: 'Module', style: { fontWeight: 'bold', margin: '0 0 8px', fontSize: '14px' } });

  // Group by category
  const categories = {
    'Text': ['heading', 'paragraph', 'list', 'foot'],
    'Data': ['kpiCards', 'chart', 'table'],
    'Layout': ['panel', 'grid2']
  };

  for (const [cat, keys] of Object.entries(categories)) {
    el('div', { parent: p, text: cat, style: { fontSize: '11px', color: c.border, margin: '12px 0 4px', textTransform: 'uppercase', letterSpacing: '0.5px' } });
    for (const key of keys) {
      const mod = MODULE_TYPES[key];
      if (!mod) continue;
      const b = el('div', {
        parent: p,
        html: `${mod.icon} ${mod.name}`,
        attrs: { draggable: 'true', 'data-kind': key },
        style: {
          padding: '8px 10px', margin: '3px 0', borderRadius: '5px', cursor: 'grab',
          background: mod.color + '22', borderLeft: `3px solid ${mod.color}`,
          color: c.text, fontSize: '13px', userSelect: 'none'
        }
      });
      // Click to add at center
      b.addEventListener('click', () => addModule(key));
      // Drag & Drop
      b.addEventListener('dragstart', e => {
        e.dataTransfer.setData('text/plain', key);
        e.dataTransfer.effectAllowed = 'copy';
        b.style.opacity = '0.4';
      });
      b.addEventListener('dragend', () => { b.style.opacity = '1'; });
    }
  }
}

// ============================================================================
// UI: Properties Panel
// ============================================================================
function buildProperties() {
  const c = colors();
  const p = state.propertiesEl;
  p.innerHTML = '';
  el('div', { parent: p, text: 'Eigenschaften', style: { fontWeight: 'bold', margin: '0 0 8px', fontSize: '14px' } });

  if (!state.selectedId) {
    el('div', { parent: p, text: 'Kein Modul ausgewählt.\n\nKlicke ein Modul auf dem Canvas an oder ziehe ein neues aus der Palette.', style: { color: c.border, fontSize: '12px', lineHeight: '1.5' } });
    return;
  }

  const obj = state.objects.find(o => o.id === state.selectedId);
  if (!obj) return;
  const mod = MODULE_TYPES[obj.kind];

  // Module header
  el('div', { parent: p, html: `${mod.icon} ${mod.name}`, style: { fontWeight: 'bold', marginBottom: '8px', color: mod.color } });

  // Position
  const posGroup = el('div', { parent: p, style: { marginBottom: '12px' } });
  el('div', { parent: posGroup, text: 'Position', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
  const posRow = el('div', { parent: posGroup, style: { display: 'flex', gap: '6px' } });
  const xIn = el('input', { parent: posRow, attrs: { type: 'number', value: Math.round(obj.fabricObj.left) }, style: { width: '70px', padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '3px' } });
  const yIn = el('input', { parent: posRow, attrs: { type: 'number', value: Math.round(obj.fabricObj.top) }, style: { width: '70px', padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '3px' } });
  xIn.addEventListener('change', () => { obj.fabricObj.set('left', +xIn.value); state.canvas.renderAll(); });
  yIn.addEventListener('change', () => { obj.fabricObj.set('top', +yIn.value); state.canvas.renderAll(); });

  // Size
  const sizeGroup = el('div', { parent: p, style: { marginBottom: '12px' } });
  el('div', { parent: sizeGroup, text: 'Größe', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
  const sizeRow = el('div', { parent: sizeGroup, style: { display: 'flex', gap: '6px' } });
  const wIn = el('input', { parent: sizeRow, attrs: { type: 'number', value: Math.round(obj.fabricObj.width * (obj.fabricObj.scaleX || 1)) }, style: { width: '70px', padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '3px' } });
  const hIn = el('input', { parent: sizeRow, attrs: { type: 'number', value: Math.round(obj.fabricObj.height * (obj.fabricObj.scaleY || 1)) }, style: { width: '70px', padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '3px' } });
  wIn.addEventListener('change', () => { const v = +wIn.value; obj.fabricObj.set('scaleX', v / obj.fabricObj.width); state.canvas.renderAll(); });
  hIn.addEventListener('change', () => { const v = +hIn.value; obj.fabricObj.set('scaleY', v / obj.fabricObj.height); state.canvas.renderAll(); });

  // ---- Type-specific editors ----
  if (obj.kind === 'heading') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'Text', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const ta = el('textarea', { parent: g, style: inputStyle(c) });
    ta.style.height = '40px';
    ta.style.resize = 'vertical';
    ta.style.width = '100%';
    ta.style.boxSizing = 'border-box';
    ta.value = obj.cfg.text || '';
    ta.addEventListener('input', () => { obj.cfg.text = ta.value; updateModuleContent(obj); });
    el('div', { parent: g, text: 'Level', style: { fontSize: '11px', color: c.border, margin: '8px 0 4px' } });
    const lvl = el('select', { parent: g, style: inputStyle(c) });
    [1, 2, 3, 4].forEach(l => el('option', { parent: lvl, text: 'H' + l, attrs: { value: l } }));
    lvl.value = obj.cfg.level || 2;
    lvl.addEventListener('change', () => { obj.cfg.level = +lvl.value; updateModuleContent(obj); });
  }

  if (obj.kind === 'paragraph' || obj.kind === 'foot') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'HTML-Inhalt', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const ta = el('textarea', { parent: g, style: inputStyle(c) });
    ta.style.height = '80px';
    ta.style.resize = 'vertical';
    ta.style.width = '100%';
    ta.style.boxSizing = 'border-box';
    ta.value = obj.cfg.html || '';
    ta.addEventListener('input', () => { obj.cfg.html = ta.value; updateModuleContent(obj); });
  }

  if (obj.kind === 'list') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'Listenelemente', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const list = el('div', { parent: g });
    const renderItems = () => {
      list.innerHTML = '';
      (obj.cfg.items || []).forEach((item, i) => {
        const row = el('div', { parent: list, style: { display: 'flex', gap: '4px', marginBottom: '4px' } });
        const inp = el('input', { parent: row, attrs: { value: item }, style: inputStyle(c) });
        inp.style.flex = '1';
        inp.addEventListener('change', () => { obj.cfg.items[i] = inp.value; updateModuleContent(obj); });
        const del = iconBtn('✕', () => { obj.cfg.items.splice(i, 1); renderItems(); updateModuleContent(obj); }, 'Entfernen');
        row.appendChild(del);
      });
    };
    renderItems();
    btn('+ Hinzufügen', () => { obj.cfg.items = obj.cfg.items || []; obj.cfg.items.push('Neu'); renderItems(); updateModuleContent(obj); }, { parent: g, size: '12px' });
  }

  if (obj.kind === 'kpiCards') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'KPI-Karten', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const list = el('div', { parent: g });
    const renderItems = () => {
      list.innerHTML = '';
      (obj.cfg.items || []).forEach((item, i) => {
        const card = el('div', { parent: list, style: { border: `1px solid ${c.border}`, borderRadius: '4px', padding: '6px', margin: '4px 0' } });
        const labelIn = el('input', { parent: card, attrs: { value: item.label || '', placeholder: 'Label' }, style: inputStyle(c) });
        labelIn.style.width = '100%';
        labelIn.style.marginBottom = '4px';
        labelIn.addEventListener('change', () => { obj.cfg.items[i].label = labelIn.value; });
        const valIn = el('input', { parent: card, attrs: { value: item.value || '', placeholder: 'Wert' }, style: inputStyle(c) });
        valIn.style.width = '100%';
        valIn.addEventListener('change', () => { obj.cfg.items[i].value = +valIn.value || valIn.value; });
        const del = btn('✕ Entfernen', () => { obj.cfg.items.splice(i, 1); renderItems(); }, { parent: card, bg: '#e04848', color: '#fff', size: '11px' });
      });
    };
    renderItems();
    btn('+ Karte hinzufügen', () => { obj.cfg.items = obj.cfg.items || []; obj.cfg.items.push({ label: 'Neu', value: 0 }); renderItems(); }, { parent: g, size: '12px' });
  }

  if (obj.kind === 'chart') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'Diagramm-Typ', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const sel = el('select', { parent: g, style: inputStyle(c) });
    sel.style.width = '100%';
    ['bar', 'line', 'pie', 'gauge', 'serie', 'donut', 'stackedBar', 'comboBarLine'].forEach(t => el('option', { parent: sel, text: t, attrs: { value: t } }));
    sel.value = obj.cfg.kind || 'bar';
    sel.addEventListener('change', () => { obj.cfg.kind = sel.value; updateModuleContent(obj); });
    el('div', { parent: g, text: 'Konfiguration (JSON)', style: { fontSize: '11px', color: c.border, margin: '8px 0 4px' } });
    const ta = el('textarea', { parent: g, style: inputStyle(c) });
    ta.style.height = '80px';
    ta.value = JSON.stringify(obj.cfg.cfg || {}, null, 2);
    ta.addEventListener('change', () => { try { obj.cfg.cfg = JSON.parse(ta.value || '{}'); } catch (e) { alert('Ungültiges JSON'); } });
  }

  if (obj.kind === 'table') {
    const g = el('div', { parent: p, style: { marginBottom: '12px' } });
    el('div', { parent: g, text: 'Tabellen-Editor', style: { fontSize: '11px', color: c.border, marginBottom: '4px' } });
    const table = el('table', { parent: g, style: { borderCollapse: 'collapse', width: '100%', fontSize: '12px' } });
    const renderTable = () => {
      table.innerHTML = '';
      // Header row
      const thead = el('tr', { parent: table });
      (obj.cfg.headers || []).forEach((h, i) => {
        const th = el('th', { parent: thead, style: { border: `1px solid ${c.border}`, padding: '4px' } });
        const inp = el('input', { parent: th, attrs: { value: h }, style: inputStyle(c) });
        inp.style.width = '50px';
        inp.addEventListener('change', () => { obj.cfg.headers[i] = inp.value; });
      });
      // Data rows
      (obj.cfg.rows || []).forEach((row, ri) => {
        const tr = el('tr', { parent: table });
        row.forEach((cell, ci) => {
          const td = el('td', { parent: tr, style: { border: `1px solid ${c.border}`, padding: '4px' } });
          const inp = el('input', { parent: td, attrs: { value: cell }, style: inputStyle(c) });
          inp.style.width = '50px';
          inp.addEventListener('change', () => { obj.cfg.rows[ri][ci] = inp.value; });
        });
      });
    };
    renderTable();
    const btnRow = el('div', { parent: g, style: { display: 'flex', gap: '4px', marginTop: '6px' } });
    btn('+ Zeile', () => { obj.cfg.rows = obj.cfg.rows || []; obj.cfg.rows.push(new Array(obj.cfg.headers.length).fill('')); renderTable(); }, { parent: btnRow, size: '11px' });
    btn('+ Spalte', () => { obj.cfg.headers = obj.cfg.headers || []; obj.cfg.headers.push('Neu'); obj.cfg.rows = obj.cfg.rows || []; obj.cfg.rows.forEach(r => r.push('')); renderTable(); }, { parent: btnRow, size: '11px' });
  }

  if (obj.kind === 'panel' || obj.kind === 'grid2') {
    el('div', { parent: p, text: `${obj.kind === 'panel' ? 'Panel' : '2-Spalten-Layout'} enthält ${obj.cfg.modules?.length || 0} Module.`, style: { fontSize: '12px', color: c.border, marginBottom: '8px' } });
    btn('Modul hinzufügen', () => {
      obj.cfg.modules = obj.cfg.modules || [];
      obj.cfg.modules.push({ type: 'paragraph', text: 'Neues Modul' });
      buildProperties();
    }, { parent: p, size: '12px' });
  }

  // Delete button
  btn('🗑 Löschen', () => deleteSelected(), { parent: p, bg: '#e04848', color: '#fff', size: '12px' });
}

// Shared input style string
function inputStyle(c) {
  return { padding: '4px', background: c.bg, color: c.text, border: `1px solid ${c.border}`, borderRadius: '3px', fontSize: '12px', boxSizing: 'border-box' };
}

// ============================================================================
// UI: Status Bar
// ============================================================================
function buildStatus() {
  const s = state.statusEl;
  s.innerHTML = '';
  el('span', { parent: s, id: 'status-info', text: 'Bereit', style: { marginRight: '12px' } });
  el('span', { parent: s, id: 'status-slide', text: '', style: { marginRight: '12px' } });
  el('span', { parent: s, id: 'status-zoom', text: `Zoom: ${Math.round(state.zoom * 100)}%`, style: { marginRight: '12px', marginLeft: 'auto' } });
  el('span', { parent: s, id: 'status-objects', text: `Module: ${state.objects.length}` });
  buildSlideNavigator();
}

// Slide navigator: list all slides, add/delete, switch
function buildSlideNavigator() {
  const c = colors();
  const nav = state.slideNavEl;
  if (!nav) return;
  nav.innerHTML = '';
  el('div', { parent: nav, text: 'Folien', style: { fontWeight: 'bold', marginBottom: '8px', fontSize: '14px' } });

  const topics = state.spec?.topics || [];
  topics.forEach((topic, ti) => {
    el('div', { parent: nav, text: topic.name || `Thema ${ti + 1}`, style: { fontSize: '11px', color: c.border, margin: '8px 0 4px', textTransform: 'uppercase', letterSpacing: '0.5px' } });
    (topic.slides || []).forEach((slide, si) => {
      const isCurrent = ti === state.currentTopicIdx && si === state.currentSlideIdx;
      const slideBtn = el('div', {
        parent: nav,
        html: `<div style="font-weight:${isCurrent ? 'bold' : 'normal'};color:${isCurrent ? c.accent : c.text};padding:6px 8px;cursor:pointer;border-radius:4px;background:${isCurrent ? c.bg : 'transparent'};margin:2px 0;font-size:12px">${si + 1}. ${slide.title || 'Folie ' + (si + 1)}</div>`,
        style: { cursor: 'pointer' }
      });
      slideBtn.addEventListener('click', () => switchSlide(ti, si));
      // Delete button on hover
      const del = el('span', { parent: slideBtn, text: ' ✕', style: { color: '#e04848', cursor: 'pointer', fontSize: '11px', display: 'none' } });
      slideBtn.addEventListener('mouseenter', () => del.style.display = 'inline');
      slideBtn.addEventListener('mouseleave', () => del.style.display = 'none');
      del.addEventListener('click', e => { e.stopPropagation(); deleteSlide(ti, si); });
    });
  });

  btn('+ Folie', () => addSlide(), { parent: nav, size: '12px' });
}

function switchSlide(topicIdx, slideIdx) {
  // Save current modules to current slide
  saveCurrentSlideToSpec();
  state.currentTopicIdx = topicIdx;
  state.currentSlideIdx = slideIdx;
  loadCurrentSlide();
}

function addSlide() {
  if (!state.spec) state.spec = { brand: 'Präsentation', topics: [{ name: 'Thema 1', slides: [] }] };
  if (!state.spec.topics?.length) state.spec.topics = [{ name: 'Thema 1', slides: [] }];
  const topic = state.spec.topics[state.currentTopicIdx] || state.spec.topics[0];
  if (!topic.slides) topic.slides = [];
  topic.slides.push({ title: 'Neue Folie', modules: [] });
  state.currentSlideIdx = topic.slides.length - 1;
  saveCurrentSlideToSpec();
  loadCurrentSlide();
}

function deleteSlide(topicIdx, slideIdx) {
  const topic = state.spec?.topics?.[topicIdx];
  if (!topic?.slides) return;
  if (topic.slides.length <= 1) { alert('Letzte Folie kann nicht gelöscht werden.'); return; }
  topic.slides.splice(slideIdx, 1);
  if (state.currentTopicIdx === topicIdx && state.currentSlideIdx >= slideIdx) {
    state.currentSlideIdx = Math.max(0, state.currentSlideIdx - 1);
  }
  loadCurrentSlide();
}

// Save current canvas modules to the current slide in spec
function saveCurrentSlideToSpec() {
  if (!state.spec) return;
  const topic = state.spec.topics?.[state.currentTopicIdx];
  if (!topic?.slides) return;
  const slide = topic.slides[state.currentSlideIdx];
  if (!slide) return;
  slide.modules = state.objects.map(o => ({
    type: o.kind,
    ...o.cfg,
    _editor: { x: o.fabricObj.left, y: o.fabricObj.top, w: o.fabricObj.width, h: o.fabricObj.height }
  }));
}

// Load current slide from spec onto canvas
function loadCurrentSlide() {
  const topic = state.spec?.topics?.[state.currentTopicIdx];
  const slide = topic?.slides?.[state.currentSlideIdx];
  const modules = slide?.modules || [];

  // Clear canvas
  state.objects.forEach(o => state.canvas.remove(o.fabricObj));
  state.objects = [];
  state.selectedId = null;

  modules.forEach((m, i) => {
    const kind = m.type in MODULE_TYPES ? m.type : null;
    if (!kind) return;
    const x = m._editor?.x || (100 + i * 30);
    const y = m._editor?.y || (100 + i * 30);
    addModule(kind, x, y);
    const obj = state.objects[state.objects.length - 1];
    if (obj) { obj.cfg = { ...obj.cfg, ...m }; delete obj.cfg._editor; delete obj.cfg.type; }
    updateModuleContent(obj);
  });

  state.history = []; state.historyIndex = -1;
  saveHistory();
  buildProperties();
  updateStatus();
  buildSlideNavigator();
}

function updateStatus() {
  const info = document.getElementById('status-info');
  const zoom = document.getElementById('status-zoom');
  const objs = document.getElementById('status-objects');
  const slide = document.getElementById('status-slide');
  if (info) info.textContent = state.selectedId ? 'Modul ausgewählt' : 'Bereit';
  if (zoom) zoom.textContent = `Zoom: ${Math.round(state.zoom * 100)}%`;
  if (slide) {
    const topic = state.spec?.topics?.[state.currentTopicIdx];
    const total = topic?.slides?.length || 0;
    slide.textContent = total ? `Folie ${state.currentSlideIdx + 1}/${total}` : '';
  }
  if (objs) objs.textContent = `Module: ${state.objects.length}`;
}

// ============================================================================
// Canvas
// ============================================================================
function buildCanvas() {
  const c = colors();
  const area = state.canvasAreaEl;
  area.innerHTML = '';
  area.style.padding = '0';
  area.style.overflow = 'hidden';
  area.style.display = 'block';
  area.style.position = 'relative';
  area.style.background = c.bg;

  // Canvas element — fixed size, positioned absolutely via viewportTransform
  const canvasEl = el('canvas', { id: 'showkit-wysiwyg-canvas', parent: area });

  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  window.__showkitCanvas = null;
  state.canvas = new fabric.Canvas('showkit-wysiwyg-canvas', {
    width: size.width,
    height: size.height,
    backgroundColor: c.canvas,
    selection: true,
    preserveObjectStacking: true
  });
  window.__showkitCanvas = state.canvas;

  // Fit canvas into viewport on init
  setTimeout(fitCanvasToView, 50);

  // Drop zone for drag & drop from palette
  // Fabric.js creates upper-canvas that intercepts events, register on all layers
  const dropTargets = [area];
  const fabricContainer = area.querySelector('.canvas-container');
  if (fabricContainer) dropTargets.push(fabricContainer);
  const upperCanvas = area.querySelector('.upper-canvas');
  if (upperCanvas) dropTargets.push(upperCanvas);

  dropTargets.forEach(target => {
    target.addEventListener('dragover', e => {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      area.style.outline = `2px dashed ${c.accent}`;
    });
    target.addEventListener('drop', e => {
      e.preventDefault();
      e.stopPropagation();
      area.style.outline = 'none';
      const kind = e.dataTransfer.getData('text/plain');
      if (!MODULE_TYPES[kind]) return;
      const pointer = state.canvas.getPointer(e);
      addModule(kind, pointer.x, pointer.y);
    });
  });
  area.addEventListener('dragleave', e => {
    if (e.target === area) area.style.outline = 'none';
  });

  // Canvas events
  state.canvas.on('selection:created', onSelection);
  state.canvas.on('selection:updated', onSelection);
  state.canvas.on('selection:cleared', () => { state.selectedId = null; buildProperties(); updateStatus(); });
  state.canvas.on('object:moving', onObjectMoving);
  state.canvas.on('object:scaling', () => { if (state.selectedId) buildProperties(); });
  state.canvas.on('mouse:up', () => { hideSnapLines(); });

  // Zoom with mouse wheel
  area.addEventListener('wheel', e => {
    if (!e.ctrlKey && !e.metaKey) return;  // only ctrl+wheel zooms
    e.preventDefault();
    const delta = e.deltaY < 0 ? CONFIG.ZOOM_STEP : -CONFIG.ZOOM_STEP;
    setZoom(state.zoom + delta);
  });

  // Touch support: pinch-to-zoom, one-finger pan, tap to select
  setupTouch(area);

  // Right-click context menu
  area.addEventListener('contextmenu', e => {
    e.preventDefault();
    const pointer = state.canvas.getPointer(e);
    const target = state.canvas.findTarget(e);
    if (target) {
      const found = state.objects.find(o => o.fabricObj === target);
      if (found) { state.selectedId = found.id; state.canvas.setActiveObject(target); buildProperties(); }
    }
    showContextMenu(e.clientX, e.clientY);
  });

  if (state.gridEnabled) enableGrid();
  // Fit on init (after layout settles); centerCanvas as fallback
  setTimeout(() => { fitCanvasToView(); }, 100);
}

// Context menu
let contextMenuEl = null;
function showContextMenu(x, y) {
  hideContextMenu();
  const c = colors();
  contextMenuEl = el('div', { parent: document.body, style: {
    position: 'fixed', left: x + 'px', top: y + 'px', background: c.panel,
    border: `1px solid ${c.border}`, borderRadius: '6px', padding: '4px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.3)', zIndex: 1000, fontSize: '13px', minWidth: '160px'
  }});
  const hasSelection = !!state.selectedId;
  const items = [
    { label: '📋 Kopieren', shortcut: 'Ctrl+C', fn: copySelected, disabled: !hasSelection },
    { label: '📌 Einfügen', shortcut: 'Ctrl+V', fn: pasteModule, disabled: !state.clipboard },
    { label: '🗑 Löschen', shortcut: 'Del', fn: deleteSelected, disabled: !hasSelection, danger: true },
    { label: '─' },
    { label: '⬆ In den Vordergrund', fn: bringToFront, disabled: !hasSelection },
    { label: '⬇ In den Hintergrund', fn: sendToBack, disabled: !hasSelection },
    { label: '─' },
    { label: '🔍 Zoom zurück', fn: resetZoom }
  ];
  items.forEach(item => {
    if (item.label === '─') { el('div', { parent: contextMenuEl, style: { borderTop: `1px solid ${c.border}`, margin: '4px 0' } }); return; }
    const m = el('div', {
      parent: contextMenuEl, text: item.label,
      style: {
        padding: '6px 10px', cursor: item.disabled ? 'default' : 'pointer', borderRadius: '4px',
        color: item.disabled ? c.border : (item.danger ? '#e04848' : c.text), opacity: item.disabled ? 0.5 : 1
      }
    });
    if (!item.disabled) {
      m.addEventListener('mouseenter', () => m.style.background = c.bg);
      m.addEventListener('mouseleave', () => m.style.background = 'transparent');
      m.addEventListener('click', () => { hideContextMenu(); item.fn(); });
    }
  });
  // Close on outside click
  setTimeout(() => document.addEventListener('click', hideContextMenu, { once: true }), 0);
}

function hideContextMenu() {
  if (contextMenuEl) { contextMenuEl.remove(); contextMenuEl = null; }
}

function bringToFront() {
  if (!state.selectedId) return;
  const obj = state.objects.find(o => o.id === state.selectedId);
  if (!obj) return;
  state.canvas.bringToFront(obj.fabricObj);
  state.canvas.renderAll();
}

function sendToBack() {
  if (!state.selectedId) return;
  const obj = state.objects.find(o => o.id === state.selectedId);
  if (!obj) return;
  state.canvas.sendToBack(obj.fabricObj);
  state.canvas.renderAll();
}

// Touch / mobile support
let touchState = null;
function setupTouch(area) {
  area.addEventListener('touchstart', e => {
    if (e.touches.length === 1) {
      // Single touch: start pan or select
      touchState = { mode: 'pan', startX: e.touches[0].clientX, startY: e.touches[0].clientY, panX: state.pan.x, panY: state.pan.y, moved: false };
    } else if (e.touches.length === 2) {
      // Two fingers: pinch-to-zoom
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      touchState = { mode: 'pinch', startDist: Math.hypot(dx, dy), startZoom: state.zoom };
    }
  }, { passive: true });

  area.addEventListener('touchmove', e => {
    if (!touchState) return;
    if (touchState.mode === 'pan' && e.touches.length === 1) {
      const dx = e.touches[0].clientX - touchState.startX;
      const dy = e.touches[0].clientY - touchState.startY;
      if (Math.hypot(dx, dy) > 5) touchState.moved = true;
      state.pan = { x: touchState.panX + dx, y: touchState.panY + dy };
      applyPan();
    } else if (touchState.mode === 'pinch' && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (touchState.startDist > 0) {
        const ratio = dist / touchState.startDist;
        setZoom(touchState.startZoom * ratio);
      }
    }
  }, { passive: true });

  area.addEventListener('touchend', e => {
    if (touchState && touchState.mode === 'pan' && !touchState.moved) {
      // Tap: select object at point
      // Fabric.js handles selection on its own; nothing extra needed
    }
    if (e.touches.length === 0) touchState = null;
  }, { passive: true });
}

function centerCanvas() {
  if (!state.canvas) return;
  const area = state.canvasAreaEl;
  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  const cw = size.width * state.zoom;
  const ch = size.height * state.zoom;
  state.pan = { x: Math.max(20, (area.clientWidth - cw) / 2), y: Math.max(20, (area.clientHeight - ch) / 2) };
  applyPan();
}

// Fit entire canvas into view ("Weitwinkel"/Übersicht)
function fitCanvasToView() {
  if (!state.canvas) return;
  const area = state.canvasAreaEl;
  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  const margin = 40;
  const availW = area.clientWidth - margin * 2;
  const availH = area.clientHeight - margin * 2;
  const z = Math.max(CONFIG.MIN_ZOOM, Math.min(CONFIG.MAX_ZOOM, Math.min(availW / size.width, availH / size.height)));
  state.zoom = z;
  state.pan = { x: (area.clientWidth - size.width * z) / 2, y: (area.clientHeight - size.height * z) / 2 };
  applyPan();
  updateStatus();
}

function applyPan() {
  if (!state.canvas) return;
  // viewportTransform: [zoom, 0, 0, zoom, panX, panY]
  state.canvas.setViewportTransform([state.zoom, 0, 0, state.zoom, state.pan.x, state.pan.y]);
  // Fabric keeps the canvas element at full size; scale the wrapper via CSS so zoom is visible
  const wrap = state.canvas.wrapperEl;
  if (wrap) {
    wrap.style.width = (state.canvas.width * state.zoom) + 'px';
    wrap.style.height = (state.canvas.height * state.zoom) + 'px';
    wrap.style.transform = `translate(${state.pan.x}px, ${state.pan.y}px)`;
    wrap.style.transformOrigin = '0 0';
  }
}

function setZoom(z) {
  state.zoom = Math.max(CONFIG.MIN_ZOOM, Math.min(CONFIG.MAX_ZOOM, z));
  applyPan();
  updateStatus();
}

function zoomIn() { setZoom(state.zoom + CONFIG.ZOOM_STEP); }
function zoomOut() { setZoom(state.zoom - CONFIG.ZOOM_STEP); }
function resetZoom() { setZoom(1); centerCanvas(); }

// ============================================================================
// Grid
// ============================================================================
function enableGrid() {
  if (!state.canvas) return;
  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  const g = CONFIG.GRID_SIZE;
  for (let i = 0; i <= size.width; i += g) {
    state.canvas.add(new fabric.Line([i, 0, i, size.height], { stroke: state.theme === 'dark' ? '#333' : '#eee', selectable: false, evented: false, excludeFromExport: true, name: 'grid' }));
  }
  for (let i = 0; i <= size.height; i += g) {
    state.canvas.add(new fabric.Line([0, i, size.width, i], { stroke: state.theme === 'dark' ? '#333' : '#eee', selectable: false, evented: false, excludeFromExport: true, name: 'grid' }));
  }
  state.canvas.renderAll();
}

function disableGrid() {
  if (!state.canvas) return;
  const grids = state.canvas.getObjects('line').filter(o => o.name === 'grid');
  grids.forEach(g => state.canvas.remove(g));
  state.canvas.renderAll();
}

function toggleGrid() {
  state.gridEnabled = !state.gridEnabled;
  if (state.gridEnabled) enableGrid(); else disableGrid();
}

function toggleSnap() {
  state.snapEnabled = !state.snapEnabled;
}

// ============================================================================
// Canvas Events
// ============================================================================
function onSelection(e) {
  const obj = state.canvas.getActiveObject();
  if (!obj) { state.selectedId = null; buildProperties(); updateStatus(); return; }
  const found = state.objects.find(o => o.fabricObj === obj);
  state.selectedId = found ? found.id : null;
  buildProperties();
  updateStatus();
}

function onObjectMoving(e) {
  const obj = e.target;
  if (!state.snapEnabled) return;

  // 1) Grid snap
  const g = CONFIG.GRID_SIZE;
  let snapX = Math.round(obj.left / g) * g;
  let snapY = Math.round(obj.top / g) * g;

  // 2) Object edge snap
  const SNAP = CONFIG.SNAP_DISTANCE / state.zoom;
  let lineX = null, lineY = null;
  for (const other of state.objects) {
    if (other.fabricObj === obj) continue;
    const o = other.fabricObj;
    const oLeft = o.left, oRight = o.left + (o.width * (o.scaleX || 1));
    const oTop = o.top, oBottom = o.top + (o.height * (o.scaleY || 1));
    const mLeft = obj.left, mRight = obj.left + (obj.width * (obj.scaleX || 1));
    const mTop = obj.top, mBottom = obj.top + (obj.height * (obj.scaleY || 1));

    // Left/Right edges
    if (Math.abs(mLeft - oLeft) < SNAP) { snapX = oLeft + (obj.left - mLeft); lineX = oLeft; }
    else if (Math.abs(mLeft - oRight) < SNAP) { snapX = oRight + (obj.left - mLeft); lineX = oRight; }
    else if (Math.abs(mRight - oLeft) < SNAP) { snapX = oLeft - (mRight - obj.left); lineX = oLeft; }
    else if (Math.abs(mRight - oRight) < SNAP) { snapX = oRight - (mRight - obj.left); lineX = oRight; }

    // Top/Bottom edges
    if (Math.abs(mTop - oTop) < SNAP) { snapY = oTop + (obj.top - mTop); lineY = oTop; }
    else if (Math.abs(mTop - oBottom) < SNAP) { snapY = oBottom + (obj.top - mTop); lineY = oBottom; }
    else if (Math.abs(mBottom - oTop) < SNAP) { snapY = oTop - (mBottom - obj.top); lineY = oTop; }
    else if (Math.abs(mBottom - oBottom) < SNAP) { snapY = oBottom - (mBottom - obj.top); lineY = oBottom; }
  }

  obj.set({ left: snapX, top: snapY });
  showSnapLines(lineX, lineY);
}

// Visual snap indicators
let snapLineX = null, snapLineY = null;

function showSnapLines(x, y) {
  hideSnapLines();
  const size = CONFIG.CANVAS_SIZES[state.canvasSize];
  const stroke = colors().accent;
  if (x !== null) {
    snapLineX = new fabric.Line([x, 0, x, size.height], { stroke, strokeWidth: 1, selectable: false, evented: false, name: 'snapline' });
    state.canvas.add(snapLineX);
  }
  if (y !== null) {
    snapLineY = new fabric.Line([0, y, size.width, y], { stroke, strokeWidth: 1, selectable: false, evented: false, name: 'snapline' });
    state.canvas.add(snapLineY);
  }
  state.canvas.renderAll();
}

function hideSnapLines() {
  [snapLineX, snapLineY].forEach(l => { if (l) state.canvas.remove(l); });
  snapLineX = null; snapLineY = null;
}

// ============================================================================
// Module Functions
// ============================================================================
function addModule(kind, x, y) {
  if (!state.canvas || !MODULE_TYPES[kind]) return;
  const mod = MODULE_TYPES[kind];
  const cfg = { ...mod.defaults };
  const w = CONFIG.DEFAULT_MODULE_WIDTH;
  const h = CONFIG.DEFAULT_MODULE_HEIGHT;
  const px = x !== undefined ? x : 100;
  const py = y !== undefined ? y : 100;

  const group = createModuleVisual(kind, cfg, w, h, mod);
  group.set({ left: px, top: py, width: w, height: h });

  state.canvas.add(group);
  state.canvas.setActiveObject(group);
  state.canvas.renderAll();

  const id = genId();
  state.objects.push({ id, kind, fabricObj: group, cfg });
  saveHistory();
  updateStatus();
}

// Build the fabric.Group for a module with content preview
function createModuleVisual(kind, cfg, w, h, mod) {
  const c = colors();
  const parts = [];
  // Background
  parts.push(new fabric.Rect({
    left: 0, top: 0, width: w, height: h,
    fill: mod.color + '22', stroke: mod.color, strokeWidth: 2, rx: 4, ry: 4
  }));
  // Type badge (top-left)
  parts.push(new fabric.Text(mod.icon + ' ' + mod.name, {
    left: 10, top: 8, fontSize: 13, fill: mod.color, fontFamily: 'system-ui', fontWeight: 'bold'
  }));
  const contentY = 32;
  const PAD = 8; // inner padding for content

  if (kind === 'heading') {
    const lvl = Math.min(4, Math.max(1, cfg.level | 0 || 2));
    const fs = Math.min(lvl === 1 ? 32 : lvl === 2 ? 24 : lvl === 3 ? 18 : 14, (h - contentY - PAD) * 0.7);
    parts.push(new fabric.Text(cfg.text || '', { left: PAD, top: contentY, fontSize: fs, fill: c.text, fontFamily: 'system-ui', fontWeight: 'bold', width: w - PAD * 2, splitChars: true }));
  } else if (kind === 'paragraph' || kind === 'foot') {
    // paragraph/foot use html field; strip tags for preview
    const plain = (cfg.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const maxChars = Math.floor((h - contentY - PAD) / 16) * Math.floor((w - PAD * 2) / 7);
    parts.push(new fabric.Text(plain.slice(0, Math.max(20, maxChars)), { left: PAD, top: contentY, fontSize: 12, fill: c.text, fontFamily: 'system-ui', width: w - PAD * 2, splitChars: true, lineHeight: 1.3 }));
  } else if (kind === 'list') {
    let y = contentY;
    const maxItems = Math.floor((h - contentY - PAD) / 20);
    (cfg.items || []).slice(0, Math.max(1, maxItems)).forEach(item => {
      parts.push(new fabric.Text('• ' + String(item).slice(0, Math.floor((w - PAD * 2) / 8)), { left: PAD, top: y, fontSize: 13, fill: c.text, fontFamily: 'system-ui' }));
      y += 20;
    });
  } else if (kind === 'kpiCards') {
    const items = cfg.items || [];
    const n = Math.max(1, Math.min(items.length, 4));
    const cardW = (w - PAD * 2) / n;
    const cardH = Math.min(50, h - contentY - PAD);
    items.slice(0, n).forEach((item, i) => {
      const cx = PAD + i * cardW;
      parts.push(new fabric.Rect({ left: cx, top: contentY, width: cardW - 6, height: cardH, fill: mod.color + '11', stroke: mod.color, strokeWidth: 1, rx: 3, ry: 3 }));
      const dec = item.dec | 0 || 0;
      const val = item.valueText != null ? String(item.valueText) : String(Number(item.value ?? 0).toFixed(dec));
      parts.push(new fabric.Text(val, { left: cx + 6, top: contentY + 4, fontSize: Math.min(16, cardH * 0.4), fill: c.text, fontFamily: 'system-ui', fontWeight: 'bold' }));
      parts.push(new fabric.Text(String(item.label || '').slice(0, 12), { left: cx + 6, top: contentY + cardH - 16, fontSize: 10, fill: c.border, fontFamily: 'system-ui' }));
    });
  } else if (kind === 'chart') {
    const chartType = cfg.kind || 'bar';
    parts.push(new fabric.Text('📊 ' + chartType, { left: PAD, top: contentY, fontSize: 13, fill: c.text, fontFamily: 'system-ui' }));
    const barY = contentY + 24;
    const chartH = h - barY - PAD;
    if (chartType === 'bar' || chartType === 'serie' || chartType === 'comboBarLine') {
      const bw = (w - PAD * 2) / 6;
      for (let i = 0; i < 5; i++) {
        const bh = Math.max(4, (10 + ((i * 7) % 40)) * (chartH / 60));
        parts.push(new fabric.Rect({ left: PAD + i * bw, top: barY + (chartH - bh), width: bw - 4, height: bh, fill: mod.color, opacity: 0.6 }));
      }
    } else if (chartType === 'pie' || chartType === 'donut') {
      const r = Math.min(25, chartH / 2 - 4);
      parts.push(new fabric.Circle({ left: w / 2 - r, top: barY + 4, radius: r, fill: mod.color, opacity: 0.6 }));
    } else if (chartType === 'gauge') {
      parts.push(new fabric.Text('75%', { left: w / 2 - 20, top: barY + 4, fontSize: Math.min(28, chartH * 0.5), fill: mod.color, fontFamily: 'system-ui', fontWeight: 'bold' }));
    }
  } else if (kind === 'table') {
    const cols = cfg.headers || [];
    const rows = cfg.rows || [];
    const colW = (w - PAD * 2) / Math.max(cols.length, 1);
    const maxRows = Math.floor((h - contentY - PAD) / 16) - 1;
    cols.forEach((header, ci) => parts.push(new fabric.Text(String(header).slice(0, 10), { left: PAD + ci * colW, top: contentY, fontSize: 11, fill: c.text, fontFamily: 'system-ui', fontWeight: 'bold' })));
    rows.slice(0, Math.max(1, maxRows)).forEach((row, ri) => {
      const ry = contentY + 18 + ri * 16;
      row.forEach((cell, ci) => parts.push(new fabric.Text(String(cell).slice(0, 10), { left: PAD + ci * colW, top: ry, fontSize: 10, fill: c.text, fontFamily: 'system-ui' })));
    });
  } else if (kind === 'panel') {
    parts.push(new fabric.Text(String(cfg.title || 'Panel').slice(0, Math.floor((w - PAD * 2) / 9)), { left: PAD, top: contentY, fontSize: 14, fill: c.text, fontFamily: 'system-ui', fontWeight: 'bold' }));
    parts.push(new fabric.Text(`${cfg.modules?.length || 0} Module`, { left: PAD, top: contentY + 20, fontSize: 12, fill: c.border, fontFamily: 'system-ui' }));
  } else if (kind === 'grid2') {
    const cols = cfg.columns || [];
    const colW = (w - PAD * 2) / Math.max(cols.length, 1);
    cols.forEach((col, i) => {
      const cx = PAD + i * colW;
      parts.push(new fabric.Text(String(col.title || `Spalte ${i + 1}`).slice(0, 12), { left: cx, top: contentY, fontSize: 12, fill: c.text, fontFamily: 'system-ui', fontWeight: 'bold' }));
      parts.push(new fabric.Text(`${col.modules?.length || 0} Module`, { left: cx, top: contentY + 16, fontSize: 10, fill: c.border, fontFamily: 'system-ui' }));
    });
  }

  return new fabric.Group(parts);
}

function deleteSelected() {
  if (!state.selectedId) return;
  const idx = state.objects.findIndex(o => o.id === state.selectedId);
  if (idx === -1) return;
  state.canvas.remove(state.objects[idx].fabricObj);
  state.objects.splice(idx, 1);
  state.selectedId = null;
  state.canvas.renderAll();
  buildProperties();
  saveHistory();
  updateStatus();
}

function copySelected() {
  if (!state.selectedId) return;
  const obj = state.objects.find(o => o.id === state.selectedId);
  if (!obj) return;
  state.clipboard = { kind: obj.kind, cfg: { ...obj.cfg }, left: obj.fabricObj.left, top: obj.fabricObj.top };
}

function pasteModule() {
  if (!state.clipboard) return;
  addModule(state.clipboard.kind, state.clipboard.left + 20, state.clipboard.top + 20);
}

function updateModuleContent(obj) {
  // Rebuild the whole module visual with new cfg
  const mod = MODULE_TYPES[obj.kind];
  if (!mod) return;
  const left = obj.fabricObj.left;
  const top = obj.fabricObj.top;
  const w = obj.fabricObj.width;
  const h = obj.fabricObj.height;
  const wasSelected = state.canvas.getActiveObject() === obj.fabricObj;
  state.canvas.remove(obj.fabricObj);
  const group = createModuleVisual(obj.kind, obj.cfg, w, h, mod);
  group.set({ left, top, width: w, height: h });
  state.canvas.add(group);
  if (wasSelected) state.canvas.setActiveObject(group);
  obj.fabricObj = group;
  state.canvas.renderAll();
}

// ============================================================================
// History (Undo/Redo)
// ============================================================================
function saveHistory() {
  const snap = state.objects.map(o => ({ id: o.id, kind: o.kind, cfg: { ...o.cfg }, left: o.fabricObj.left, top: o.fabricObj.top, w: o.fabricObj.width, h: o.fabricObj.height }));
  state.history = state.history.slice(0, state.historyIndex + 1);
  state.history.push(snap);
  if (state.history.length > 50) state.history.shift();
  state.historyIndex = state.history.length - 1;
}

function undo() {
  if (state.historyIndex <= 0) return;
  state.historyIndex--;
  restoreHistory();
}

function redo() {
  if (state.historyIndex >= state.history.length - 1) return;
  state.historyIndex++;
  restoreHistory();
}

function restoreHistory() {
  // Simple: reload from snapshot by clearing and re-adding
  const snap = state.history[state.historyIndex];
  if (!snap) return;
  state.objects.forEach(o => state.canvas.remove(o.fabricObj));
  state.objects = [];
  snap.forEach(s => {
    addModule(s.kind, s.left, s.top);
    const obj = state.objects[state.objects.length - 1];
    obj.id = s.id;
  });
  state.canvas.renderAll();
  buildProperties();
  updateStatus();
}

// ============================================================================
// Theme
// ============================================================================
function toggleTheme() {
  state.theme = state.theme === 'light' ? 'dark' : 'light';
  // Rebuild everything
  buildLayout();
  buildToolbar();
  buildPalette();
  buildCanvas();
  buildProperties();
  buildStatus();
  loadSpec(state.spec);
}

// ============================================================================
// Canvas Size
// ============================================================================
function setCanvasSize(key) {
  state.canvasSize = key;
  if (!state.canvas) return;
  const size = CONFIG.CANVAS_SIZES[key];
  state.canvas.setDimensions({ width: size.width, height: size.height });
  if (state.gridEnabled) { disableGrid(); enableGrid(); }
  centerCanvas();
  updateStatus();
}

// ============================================================================
// File Operations
// ============================================================================
function newDeck() {
  if (!confirm('Neues Deck erstellen? Ungespeicherte Änderungen gehen verloren.')) return;
  state.spec = { brand: 'Neue Präsentation', topics: [] };
  state.objects.forEach(o => state.canvas.remove(o.fabricObj));
  state.objects = [];
  state.selectedId = null;
  state.history = []; state.historyIndex = -1;
  state.canvas.renderAll();
  buildProperties();
  updateStatus();
}

function openDeck() {
  const input = el('input', { attrs: { type: 'file', accept: '.json' }, style: { display: 'none' }, parent: document.body });
  input.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state.spec = JSON.parse(reader.result);
        loadSpec(state.spec);
      } catch (err) { alert('Fehler beim Laden: ' + err.message); }
    };
    reader.readAsText(file);
    input.remove();
  });
  input.click();
}

function saveDeck() {
  const spec = canvasToSpec();
  const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = el('a', { attrs: { href: url, download: 'deck-spec.json' }, parent: document.body });
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportDeck() {
  if (!state.canvas) return;
  const dataUrl = state.canvas.toDataURL({ format: 'png', multiplier: 2 });
  const a = el('a', { attrs: { href: dataUrl, download: 'export.png' }, parent: document.body });
  a.click();
  a.remove();
}

function canvasToSpec() {
  // Save current slide first
  saveCurrentSlideToSpec();
  return state.spec || { brand: 'Präsentation', topics: [] };
}

// ============================================================================
// SPEC Loading
// ============================================================================
function loadSpec(spec) {
  if (!spec || !state.canvas) return;
  state.spec = spec;
  state.currentTopicIdx = 0;
  state.currentSlideIdx = 0;
  loadCurrentSlide();
}

// ============================================================================
// Keyboard Shortcuts
// ============================================================================
function setupKeyboard() {
  document.addEventListener('keydown', e => {
    // Ignore when typing in input
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;

    if (e.ctrlKey || e.metaKey) {
      if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); undo(); }
      else if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); redo(); }
      else if (e.key === 'c' || e.key === 'C') { if (state.selectedId) { e.preventDefault(); copySelected(); } }
      else if (e.key === 'v' || e.key === 'V') { if (state.clipboard) { e.preventDefault(); pasteModule(); } }
      else if (e.key === 's' || e.key === 'S') { e.preventDefault(); saveDeck(); }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.selectedId) { e.preventDefault(); deleteSelected(); }
    } else if (e.key === 'p' || e.key === 'P') {
      togglePreview(previewMode ? null : 'split');
    } else if (e.key === 'f' || e.key === 'F') {
      fitCanvasToView();
    }
  });
}

// ============================================================================
// Preview / Split-Screen
// ============================================================================
let previewMode = null; // null | 'split' | 'full' | 'markdown'

function togglePreview(mode) {
  if (previewMode === mode) { closePreview(); return; }
  previewMode = mode;
  showPreview();
}

function showPreview() {
  const c = colors();
  if (state.previewEl) { state.previewEl.remove(); state.previewEl = null; } // close old, keep previewMode
  if (!previewMode) return;
  saveCurrentSlideToSpec();
  const spec = state.spec;

  if (previewMode === 'split') {
    state.previewEl = el('div', {
      parent: state.mainEl,
      style: { width: '45%', background: c.panel, borderLeft: `1px solid ${c.border}`, overflow: 'auto', padding: '16px', flexShrink: 0 }
    });
  } else {
    state.previewEl = el('div', {
      parent: document.body,
      style: { position: 'fixed', inset: '0', background: c.bg, zIndex: '9999', overflow: 'auto', padding: '24px' }
    });
  }
  renderPreviewContent(state.previewEl, spec, previewMode);
  updateStatus();
}

function closePreview() {
  if (state.previewEl) { state.previewEl.remove(); state.previewEl = null; }
  previewMode = null;
}

function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }

function renderPreviewContent(container, spec, mode) {
  const c = colors();
  container.innerHTML = '';
  if (mode !== 'split') {
    btn('✕ Schließen (P)', closePreview, { parent: container, style: { position: 'sticky', top: '0', marginBottom: '16px' } });
    const modes = el('div', { parent: container, style: { display: 'flex', gap: '8px', marginBottom: '16px' } });
    [['full', '🖥 Vollbild'], ['markdown', '📝 Markdown'], ['split', '⬛ Split']].forEach(([m, label]) => {
      const b = btn(label, () => togglePreview(m), { parent: modes });
      if (m === mode) b.style.fontWeight = 'bold';
    });
  }
  if (mode === 'markdown') { renderMarkdownPreview(container, spec); return; }
  (spec?.topics || []).forEach((topic, ti) => {
    el('h2', { parent: container, text: topic.name || `Thema ${ti + 1}`, style: { color: c.accent, borderBottom: `2px solid ${c.accent}`, paddingBottom: '8px', marginTop: '24px' } });
    (topic.slides || []).forEach((slide, si) => {
      const slideEl = el('div', { parent: container, style: { margin: '16px 0', padding: '16px', background: c.panel, borderRadius: '8px', border: `1px solid ${c.border}` } });
      el('h3', { parent: slideEl, text: `${si + 1}. ${slide.title || 'Folie'}`, style: { marginTop: '0', color: c.text } });
      (slide.modules || []).forEach(m => renderModulePreview(slideEl, m, c));
    });
  });
}

function renderModulePreview(parent, m, c) {
  const type = m.type || 'unknown';
  const div = el('div', { parent, style: { margin: '8px 0', padding: '10px', background: c.bg, borderRadius: '6px', borderLeft: `3px solid ${MODULE_TYPES[type]?.color || c.border}` } });
  el('div', { parent: div, text: `${MODULE_TYPES[type]?.icon || '❓'} ${MODULE_TYPES[type]?.name || type}`, style: { fontSize: '11px', color: c.border, marginBottom: '4px', textTransform: 'uppercase' } });
  if (type === 'heading') el('div', { parent: div, text: m.text || '', style: { fontWeight: 'bold', fontSize: '18px', color: c.text } });
  else if (type === 'paragraph' || type === 'foot') el('div', { parent: div, html: m.html || '', style: { color: c.text, fontSize: '14px' } });
  else if (type === 'list') el('ul', { parent: div, html: (m.items || []).map(i => `<li style="color:${c.text}">${esc(String(i))}</li>`).join('') });
  else if (type === 'kpiCards') {
    const row = el('div', { parent: div, style: { display: 'flex', gap: '12px' } });
    (m.items || []).forEach(item => {
      const card = el('div', { parent: row, style: { padding: '8px 14px', background: c.panel, borderRadius: '6px', border: `1px solid ${c.border}` } });
      el('div', { parent: card, text: String(item.valueText ?? item.value ?? ''), style: { fontSize: '22px', fontWeight: 'bold', color: c.accent } });
      el('div', { parent: card, text: String(item.label || ''), style: { fontSize: '12px', color: c.border } });
    });
  }
  else if (type === 'chart') el('div', { parent: div, text: `📊 ${m.kind || 'bar'} (Daten-Preview)`, style: { color: c.text } });
  else if (type === 'table') {
    const t = el('table', { parent: div, style: { borderCollapse: 'collapse', fontSize: '13px' } });
    const hr = el('tr', { parent: t });
    (m.headers || []).forEach(h => el('th', { parent: hr, text: String(h), style: { border: `1px solid ${c.border}`, padding: '4px 10px', background: c.panel, color: c.text } }));
    (m.rows || []).forEach(row => {
      const tr = el('tr', { parent: t });
      row.forEach(cell => el('td', { parent: tr, text: String(cell), style: { border: `1px solid ${c.border}`, padding: '4px 10px', color: c.text } }));
    });
  }
  else el('div', { parent: div, text: `[${type}]`, style: { color: c.border, fontStyle: 'italic' } });
}

function renderMarkdownPreview(container, spec) {
  const c = colors();
  const md = specToMarkdown(spec);
  btn('📋 Markdown kopieren', () => {
    navigator.clipboard.writeText(md).then(() => alert('Markdown kopiert!'));
  }, { parent: container, style: { marginBottom: '16px' } });
  el('pre', {
    parent: container, text: md,
    style: { background: c.panel, padding: '16px', borderRadius: '8px', overflow: 'auto', fontSize: '13px', lineHeight: '1.5', color: c.text, whiteSpace: 'pre-wrap', fontFamily: 'monospace' }
  });
}

function specToMarkdown(spec) {
  const lines = [`# ${spec?.brand || 'Präsentation'}`, ''];
  (spec?.topics || []).forEach((topic, ti) => {
    lines.push(`## ${topic.name || `Thema ${ti + 1}`}`, '');
    (topic.slides || []).forEach((slide, si) => {
      lines.push(`### Folie ${si + 1}: ${slide.title || 'Unbenannt'}`, '');
      (slide.modules || []).forEach(m => {
        const t = m.type || 'unknown';
        if (t === 'heading') lines.push(`**${m.text || ''}** (H${m.level || 2})`, '');
        else if (t === 'paragraph' || t === 'foot') lines.push((m.html || '').replace(/<[^>]+>/g, ''), '');
        else if (t === 'list') { (m.items || []).forEach(i => lines.push(`- ${i}`)); lines.push(''); }
        else if (t === 'kpiCards') { (m.items || []).forEach(i => lines.push(`- **${i.valueText ?? i.value}**: ${i.label}`)); lines.push(''); }
        else if (t === 'chart') lines.push(`> 📊 Chart: ${m.kind || 'bar'}`, '');
        else if (t === 'table') lines.push(`> 📋 Tabelle: ${(m.headers || []).join(', ')}`, '');
        else lines.push(`> [${t}]`, '');
      });
    });
  });
  return lines.join('\n');
}

// ============================================================================
// Init
// ============================================================================
async function init() {
  try {
    console.log('[showkit] Loading Fabric.js...');
    await loadFabric();
    console.log('[showkit] Fabric.js loaded');
    state.spec = window.SHOWKIT_SPEC || { brand: 'Neue Präsentation', topics: [] };
    buildLayout();
    buildToolbar();
    buildPalette();
    buildCanvas();
    buildProperties();
    buildStatus();
    setupKeyboard();
    loadSpec(state.spec);
    fitCanvasToView();
    console.log('[showkit] WYSIWYG editor ready');
  } catch (err) {
    console.error('[showkit] Init failed:', err);
    document.body.innerHTML = `<div style="padding:40px;font-family:system-ui;color:#e04848"><h2>Editor konnte nicht geladen werden</h2><p>${err.message}</p></div>`;
  }
}

// Only run if edit=2
const params = new URLSearchParams(window.location.search);
if (params.get('edit') === '2') {
  init();
} else {
  console.log('[showkit] WYSIWYG editor not activated (use ?edit=2)');
}
