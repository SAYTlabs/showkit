/**
 * @file mock.js: DOM-Mock fuer Node. MUSS als allererstes importiert werden,
 * damit die Engine gegen den Mock laeuft (test/engine.test.js).
 *
 * Bekannte Fallstricke (bereits einmal Fehler verursacht):
 * - window.ResizeObserver muss explizit gesetzt werden: die Engine prueft
 *   window.ResizeObserver, in Node ist window !== globalThis.
 * - performance.now muss ueber __now steuerbar sein, sonst laesst sich das
 *   animUntil-Fenster nicht deterministisch testen (Fenster mit __now = 1e9
 *   ablaufen lassen).
 * - requestAnimationFrame synchron ausfuehren.
 */

function matchesSimpleSelector(el, part) {
  if (!el || typeof el !== 'object') return false;
  if (part === '*') return true;
  let rest = part;
  const idMatch = rest.match(/#([A-Za-z0-9_-]+)/);
  if (idMatch) {
    if ((el.id || el._attrs?.id) !== idMatch[1]) return false;
    rest = rest.replace(idMatch[0], '');
  }
  const classes = [];
  rest = rest.replace(/\.([A-Za-z0-9_-]+)/g, (_, cls) => {
    classes.push(cls);
    return '';
  });
  for (const cls of classes) {
    if (!el._class || !el._class.has(cls)) return false;
  }
  if (rest) {
    if (String(el.tag || '').toLowerCase() !== rest.toLowerCase()) return false;
  }
  return true;
}

function matchesSelectorChain(el, parts, idx, root) {
  if (!matchesSimpleSelector(el, parts[idx])) return false;
  if (idx === 0) return true;
  let cur = el.parentNode;
  while (cur && cur !== root) {
    if (matchesSelectorChain(cur, parts, idx - 1, root)) return true;
    cur = cur.parentNode;
  }
  return false;
}

function querySubtree(root, selector, firstOnly) {
  const out = [];
  const groups = String(selector || '').split(',').map((s) => s.trim()).filter(Boolean);
  const chains = groups.map((g) => g.split(/\s+/).filter(Boolean));
  function walk(node) {
    for (const c of (node.children || [])) {
      if (!c || typeof c !== 'object') continue;
      for (const parts of chains) {
        if (parts.length && matchesSelectorChain(c, parts, parts.length - 1, root)) {
          out.push(c);
          if (firstOnly) return true;
          break;
        }
      }
      if (walk(c) && firstOnly) return true;
    }
    return false;
  }
  walk(root);
  return firstOnly ? (out[0] || null) : out;
}

function mkEl(tag) {
  const el = {
    tag,
    _tagName: String(tag || '').toUpperCase(),
    get tagName() { return el._tagName; },
    set tagName(v) { el._tagName = String(v || '').toUpperCase(); },
    parentNode: null,
    children: [],
    _class: new Set(),
    _attrs: {},
    _listeners: {},
    _text: '',
    dataset: {},
    style: {
      setProperty(k, v) { this['_v_' + k] = v; },
      getPropertyValue(k) { return this['_v_' + k]; }
    },
    get textContent() {
      if (el.children.length) return el.children.map((c) => (c && typeof c === 'object' ? c.textContent : String(c || ''))).join('');
      return el._text || (el.innerHTML ? String(el.innerHTML).replace(/<[^>]*>/g, '') : '');
    },
    set textContent(v) {
      el._text = v == null ? '' : String(v);
      el.children = [];
    },
    innerHTML: '',
    title: '',
    get className() { return Array.from(el._class).join(' '); },
    set className(v) {
      el._class.clear();
      String(v || '').trim().split(/\s+/).filter(Boolean).forEach((c) => el._class.add(c));
    },
    classList: {
      add(...cs) {
        cs.forEach((c) => {
          // Wie der echte Browser: Tokens mit Leerzeichen werfen InvalidCharacterError,
          // damit Bugs wie der fruehere el('button', 'ed-btn ed-primary') in Tests auffallen.
          if (/\s/.test(c)) throw new Error('InvalidCharacterError: classList-Token mit Leerzeichen: "' + c + '"');
          if (c) el._class.add(c);
        });
      },
      remove(...cs) { cs.forEach((c) => el._class.delete(c)); },
      toggle(c, force) {
        const on = force === undefined ? !el._class.has(c) : !!force;
        if (on) el._class.add(c); else el._class.delete(c);
        return on;
      },
      contains(c) { return el._class.has(c); }
    },
    appendChild(c) {
      if (c && typeof c === 'object') {
        if (c.parentNode && Array.isArray(c.parentNode.children) && c.parentNode.children.includes(c) && typeof c.parentNode.removeChild === 'function') c.parentNode.removeChild(c);
        c.parentNode = el;
        el.children.push(c);
      }
      return c;
    },
    append(...cs) { cs.forEach((c) => { if (c && typeof c === 'object') el.appendChild(c); }); },
    remove() {
      if (el.parentNode && typeof el.parentNode.removeChild === 'function') el.parentNode.removeChild(el);
    },
    removeChild(c) {
      const i = el.children.indexOf(c);
      if (i !== -1) {
        el.children.splice(i, 1);
        if (c && typeof c === 'object') c.parentNode = null;
      }
      return c;
    },
    replaceChild(newChild, oldChild) {
      const i = el.children.indexOf(oldChild);
      if (i !== -1) {
        if (newChild && typeof newChild === 'object') {
          if (newChild.parentNode && Array.isArray(newChild.parentNode.children) && newChild.parentNode.children.includes(newChild) && typeof newChild.parentNode.removeChild === 'function') newChild.parentNode.removeChild(newChild);
          newChild.parentNode = el;
        }
        el.children[i] = newChild;
        if (oldChild && typeof oldChild === 'object') oldChild.parentNode = null;
      }
      return oldChild;
    },
    insertBefore(newChild, refChild) {
      if (!refChild) return el.appendChild(newChild);
      const i = el.children.indexOf(refChild);
      if (i === -1) return el.appendChild(newChild);
      if (newChild && typeof newChild === 'object') {
        if (newChild.parentNode && (newChild.parentNode !== el || el.children.includes(newChild)) && typeof newChild.parentNode.removeChild === 'function') newChild.parentNode.removeChild(newChild);
        newChild.parentNode = el;
      }
      el.children.splice(i, 0, newChild);
      return newChild;
    },
    addEventListener(type, fn) {
      if (!el._listeners[type]) el._listeners[type] = [];
      if (!el._listeners[type].includes(fn)) el._listeners[type].push(fn);
    },
    removeEventListener(type, fn) {
      if (!el._listeners[type]) return;
      el._listeners[type] = el._listeners[type].filter((f) => f !== fn);
    },
    click() {
      const ev = { type: 'click', target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} };
      (el._listeners.click || []).slice().forEach((fn) => fn.call(el, ev));
    },
    setAttribute(k, v) {
      const val = String(v);
      el._attrs[k] = val;
      if (k === 'id') el.id = val;
      else if (k === 'class') el.className = val;
      else if (k.startsWith('data-')) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        el.dataset[prop] = val;
      }
    },
    getAttribute(k) {
      if (k === 'id' && el.id !== undefined) return String(el.id);
      if (k === 'class') return el._class.size ? el.className : (k in el._attrs ? el._attrs[k] : null);
      if (k.startsWith('data-')) {
        const prop = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        if (prop in el.dataset) return String(el.dataset[prop]);
      }
      return k in el._attrs ? el._attrs[k] : null;
    },
    closest: () => null,
    contains(node) {
      if (!node) return false;
      if (node === el) return true;
      for (const c of el.children) {
        if (c && typeof c.contains === 'function' && c.contains(node)) return true;
      }
      return false;
    },
    querySelector: (sel) => querySubtree(el, sel, true),
    querySelectorAll: (sel) => querySubtree(el, sel, false),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 860, height: 400 })
  };
  return el;
}

globalThis.__now = 0;
globalThis.__roInst = [];

globalThis.document = {
  querySelector: () => mkEl('div'),
  getElementById: () => mkEl('div'),
  querySelectorAll: () => [],
  createElementNS: (ns, t) => mkEl(t),
  createElement: (t) => mkEl(t),
  createDocumentFragment: () => mkEl('fragment'),
  addEventListener() {},
  removeEventListener() {},
  fullscreenElement: null,
  exitFullscreen() {},
  hidden: false,
  documentElement: mkEl('html'),
  head: mkEl('head'),
  body: mkEl('body')
};

globalThis.window = { 
  addEventListener() {},
  fabric: undefined
};
globalThis.innerWidth = 1400;
globalThis.getComputedStyle = () => ({ paddingLeft: '0px', paddingRight: '0px', paddingTop: '0px', paddingBottom: '0px' });
globalThis.performance = { now: () => globalThis.__now };
globalThis.requestAnimationFrame = (f) => { f(0); };

globalThis.ResizeObserver = class {
  constructor(cb) { this.cb = cb; globalThis.__roInst.push(this); }
  observe() {}
  disconnect() {}
};
// FALLSTRICK: Browser exposen ResizeObserver am window!
globalThis.window.ResizeObserver = globalThis.ResizeObserver;

// Mock Fabric.js canvas
function mockCanvas() {
  return {
    width: 1200,
    height: 800,
    backgroundColor: '#ffffff',
    on: () => {},
    off: () => {},
    renderAll: () => {},
    add: () => {},
    remove: () => {},
    getActiveObject: () => null,
    setActiveObject: () => {},
    clear: () => {},
    dispose: () => {},
    setViewportTransform: () => {},
    getZoom: () => 1,
    setZoom: () => {},
    toJSON: () => ({}),
    getObjects: () => []
  };
}

// Mock Fabric.js
const mockFabric = {
  Canvas: class Canvas {
    constructor(el, options) {
      return mockCanvas();
    }
  },
  Pattern: class Pattern {},
  Object: class FabricObject {},
  Group: class Group {},
  Rect: class Rect {},
  Circle: class Circle {},
  Ellipse: class Ellipse {},
  Line: class Line {},
  Polyline: class Polyline {},
  Polygon: class Polygon {},
  Path: class Path {},
  Text: class Text {},
  IText: class IText {},
  Textbox: class Textbox {},
  Image: class Image {}
};

export { mkEl, mockCanvas, mockFabric };
