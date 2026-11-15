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

function mkEl(tag) {
  const el = {
    tag,
    children: [],
    _class: new Set(),
    dataset: {},
    style: {
      setProperty(k, v) { this['_v_' + k] = v; },
      getPropertyValue(k) { return this['_v_' + k]; }
    },
    textContent: '',
    innerHTML: '',
    title: '',
    className: '',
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
    appendChild(c) { (c && el.children.push(c), c); return c; },
    append(...cs) { cs.forEach((c) => el.children.push(c)); },
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    closest: () => null,
    contains: () => false,
    querySelector: () => mkEl('div'),
    querySelectorAll: () => [],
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
