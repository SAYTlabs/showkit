/**
 * @file test/media-video.test.mjs: Pure-Node Zero-Dependency Test-Suite fuer
 * das neue 26. Modul `video`, Embed-Parser (YouTube/Vimeo/Loom/HTML5),
 * Engine-Lifecycle (Autoplay/Auto-Pause/StartTime), Smart-Export (<15 MB) & shared-assets/.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/* ---------------------------------------------------------------- Minimal DOM */
class MockClassList {
  constructor(el) { this.el = el; this.set = new Set(); }
  add(...c) { c.forEach((x) => x && this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  toggle(x, f) {
    if (f === undefined) { if (this.set.has(x)) { this.set.delete(x); return false; } this.set.add(x); return true; }
    if (f) this.set.add(x); else this.set.delete(x);
    return f;
  }
  contains(x) { return this.set.has(x); }
}

class MockEl {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.attributes = {};
    this.dataset = {};
    this.style = {
      cssText: '',
      setProperty: (k, v) => { this.style[k] = v; },
      removeProperty: (k) => { delete this.style[k]; }
    };
    this.classList = new MockClassList(this);
    this._listeners = new Map();
    this.textContent = '';
    this.innerHTML = '';
    this.clientWidth = 960;
    this.clientHeight = 540;
    this.scrollHeight = 400;
    this.scrollWidth = 800;
    this.currentTime = 0;
    this.readyState = 4;
    this.playCalls = 0;
    this.pauseCalls = 0;
  }
  set className(v) {
    this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean));
  }
  get className() { return [...this.classList.set].join(' '); }
  setAttribute(k, v) {
    this.attributes[k] = String(v);
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      this.dataset[camel] = String(v);
    }
  }
  getAttribute(k) { return this.attributes[k] ?? null; }
  appendChild(c) {
    if (!c) return c;
    if (c.tagName === '#FRAGMENT') {
      c.children.slice().forEach((sub) => this.appendChild(sub));
      c.children.length = 0;
      return c;
    }
    c.parentNode = this;
    this.children.push(c);
    return c;
  }
  append(...list) { list.forEach((c) => this.appendChild(c)); }
  remove() {
    if (this.parentNode) {
      const i = this.parentNode.children.indexOf(this);
      if (i >= 0) this.parentNode.children.splice(i, 1);
      this.parentNode = null;
    }
  }
  addEventListener(ev, fn) {
    if (!this._listeners.has(ev)) this._listeners.set(ev, []);
    this._listeners.get(ev).push(fn);
  }
  removeEventListener(ev, fn) {
    const arr = this._listeners.get(ev);
    if (!arr) return;
    const i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }
  play() { this.playCalls += 1; return Promise.resolve(); }
  pause() { this.pauseCalls += 1; }
  querySelectorAll(sel) {
    const out = [];
    const match = (node) => {
      if (sel === 'video') return node.tagName === 'VIDEO';
      if (sel === 'iframe[data-video-provider]') return node.tagName === 'IFRAME' && Boolean(node.dataset.videoProvider);
      if (sel === 'iframe[data-autoplay="1"]') return node.tagName === 'IFRAME' && node.dataset.autoplay === '1';
      if (sel.startsWith('.')) return node.classList.contains(sel.slice(1));
      if (sel.startsWith('#')) return node.id === sel.slice(1);
      return node.tagName === sel.toUpperCase();
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (match(ch)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest() { return null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540, right: 960, bottom: 540 }; }
}

globalThis.document = {
  head: new MockEl('head'),
  body: new MockEl('body'),
  documentElement: new MockEl('html'),
  createElement: (tag) => new MockEl(tag),
  createElementNS: (_ns, tag) => new MockEl(tag),
  createDocumentFragment: () => new MockEl('#fragment'),
  createTextNode: (t) => ({ tagName: '#TEXT', textContent: String(t ?? ''), children: [], classList: new MockClassList(), dataset: {}, attributes: {} }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.window = {
  location: { search: '', hash: '', href: 'http://127.0.0.1/', protocol: 'http:' },
  innerWidth: 1280,
  innerHeight: 720,
  addEventListener: () => {},
  removeEventListener: () => {},
  history: { replaceState: () => {} }
};
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};

const { parseVideoSource, renderModule, moduleKinds } = await import('../src/modules.js');
const { validateSpec } = await import('../src/spec.js');
const { createShow } = await import('../src/engine.js');
const { inlineSpecAssets, exportSpecHtml } = await import('../src/export.js');
const { createDeck, normalizeSpec, getCatalog, getJsonSchema } = await import('../src/sdk/index.js');

let pass = 0;
let fail = 0;
function A(label, cond, detail = '') {
  if (cond) { pass += 1; console.log('PASS ', label); }
  else { fail += 1; console.error('FAIL ', label, detail ? '-> ' + detail : ''); }
}

console.log('\n=== 1. parseVideoSource (YouTube, Vimeo, Loom & HTML5) ===\n');

{
  const yt1 = parseVideoSource('https://youtu.be/dQw4w9WgXcQ?t=15', { startTime: 25, loop: true, muted: true });
  const yt2 = parseVideoSource('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  const yt3 = parseVideoSource('https://youtube.com/shorts/dQw4w9WgXcQ');
  A('parseVideoSource erkennt YouTube (youtu.be, watch, shorts) mit nocookie-Embed & Poster-Fallback',
    yt1.provider === 'youtube' && yt1.id === 'dQw4w9WgXcQ'
    && yt1.embedUrl.startsWith('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?')
    && yt1.embedUrl.includes('start=25') && yt1.embedUrl.includes('loop=1')
    && yt1.autoplayEmbedUrl.includes('autoplay=1')
    && yt1.posterFallback === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
    && yt2.id === 'dQw4w9WgXcQ' && yt3.id === 'dQw4w9WgXcQ');

  const vim = parseVideoSource('https://vimeo.com/123456789', { startTime: 10, loop: true });
  A('parseVideoSource erkennt Vimeo mit player.vimeo.com Embed & Startzeit-Hash',
    vim.provider === 'vimeo' && vim.id === '123456789'
    && vim.embedUrl.includes('player.vimeo.com/video/123456789') && vim.embedUrl.endsWith('#t=10s'));

  const loom = parseVideoSource('https://www.loom.com/share/abcdef1234567890abcd');
  A('parseVideoSource erkennt Loom Share-Links und wandelt zu Embed um',
    loom.provider === 'loom' && loom.embedUrl.startsWith('https://www.loom.com/embed/abcdef1234567890abcd'));

  const local = parseVideoSource('assets/demo.mp4');
  const shared = parseVideoSource('shared-assets/intro.webm');
  A('parseVideoSource erkennt lokale & globale HTML5-Videos (.mp4/.webm)',
    local.provider === 'html5' && local.label === 'MP4'
    && shared.provider === 'html5' && shared.label === 'WEBM');
}

console.log('\n=== 2. Video-Modul Rendering, Poster-Karte & Engine Slide-Lifecycle ===\n');

{
  A('video ist als 26. Modul in moduleKinds() & SDK Catalog/Schema registriert',
    moduleKinds().includes('video') && moduleKinds().length === 26
    && getCatalog().modules.some((m) => m.type === 'video')
    && getJsonSchema().$defs.module.properties.type.enum.includes('video'));

  const vidNode = renderModule({
    type: 'video',
    src: 'assets/clip.mp4',
    poster: 'assets/clip-poster.jpg',
    caption: 'Live Demo',
    autoplay: true,
    startTime: 12,
    endTime: 45
  });
  const html5El = vidNode.querySelector('video');
  const printCard = vidNode.querySelector('.mod-video-print-card');
  const printPoster = vidNode.querySelector('.mod-video-print-poster');

  A('renderModule(video) erzeugt <video> mit data-autoplay/startTime/endTime + Print-Poster-Karte',
    Boolean(html5El) && html5El.dataset.autoplay === '1'
    && html5El.dataset.startTime === '12' && html5El.dataset.endTime === '45'
    && Boolean(printCard) && printPoster?.src === 'assets/clip-poster.jpg');

  const ytNode = renderModule({
    type: 'video',
    src: 'https://youtu.be/dQw4w9WgXcQ',
    autoplay: true,
    caption: 'Keynote'
  });
  const ytIframe = ytNode.querySelector('iframe[data-video-provider]');
  A('renderModule(video) rendert YouTube-Iframe + automatisches Thumbnail in Print-Poster-Karte',
    ytIframe?.dataset.videoProvider === 'youtube'
    && ytIframe?.dataset.autoplay === '1'
    && ytNode.querySelector('.mod-video-print-poster')?.src === 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');

  // Engine Lifecycle: Autoplay + StartTime on enter, Auto-Pause on leave!
  const rootEl = new MockEl('div');
  let vidOnSlide1 = null;
  const show = createShow({});
  const tMedia = show.topic('Media');
  tMedia.slide('Intro', (sec) => { sec.appendChild(new MockEl('p')); });
  tMedia.slide('Video-Folie', (sec) => {
    const m = renderModule({
      type: 'video',
      src: 'assets/demo.mp4',
      autoplay: true,
      startTime: 8
    });
    vidOnSlide1 = m.querySelector('video');
    sec.appendChild(m);
  });
  show.mount(rootEl);
  show.go(0, 1);
  const afterEnter = {
    currentTime: vidOnSlide1?.currentTime,
    playCalls: vidOnSlide1?.playCalls,
    pauseCalls: vidOnSlide1?.pauseCalls
  };
  show.go(0, 0);
  const afterLeave = {
    pauseCalls: vidOnSlide1?.pauseCalls
  };
  show.dispose();

  A('Engine setzt startTime & ruft play() bei Betreten auf und pausiert Video beim Folienwechsel',
    afterEnter.currentTime === 8 && afterEnter.playCalls === 1 && afterLeave.pauseCalls >= 1,
    JSON.stringify({ afterEnter, afterLeave }));
}

console.log('\n=== 3. Smart-Export (<15 MB Inline vs >=15 MB Link) & shared-assets/ ===\n');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'showkit-media-test-'));
try {
  const deckDir = path.join(tmpDir, 'decks', 'my-deck');
  const deckAssets = path.join(deckDir, 'assets');
  const sharedAssets = path.join(tmpDir, 'decks', '_shared', 'assets');
  fs.mkdirSync(deckAssets, { recursive: true });
  fs.mkdirSync(sharedAssets, { recursive: true });

  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
    'base64'
  );
  const smallMp4 = Buffer.from('00000018667479706d703432000000006d70343269736f6d', 'hex');
  const bigFakeMp4 = Buffer.alloc(2048, 0x41); // test with custom maxInlineVideoBytes = 1024

  fs.writeFileSync(path.join(deckAssets, 'small.mp4'), smallMp4);
  fs.writeFileSync(path.join(deckAssets, 'big.mp4'), bigFakeMp4);
  fs.writeFileSync(path.join(deckAssets, 'poster.png'), tinyPng);
  fs.writeFileSync(path.join(sharedAssets, 'company-logo.png'), tinyPng);

  const built = createDeck({ title: 'Media Deck', theme: 'midnight' })
    .master({ logoSrc: 'shared-assets/company-logo.png' })
    .topic('Videos', (t) => {
      t.slide('Smart Export', { layout: 'flow' }, (s) => {
        s.image('shared-assets/company-logo.png', { alt: 'Logo' });
        s.video('assets/small.mp4', { poster: 'assets/poster.png', caption: 'Kleiner Clip' });
        s.video('assets/big.mp4', { poster: 'assets/poster.png', caption: 'Grosser Clip' });
      });
    })
    .build();

  A('SDK DeckBuilder .video() & Auto-Repair ("youtube" Alias -> "video") produzieren valide Specs',
    built.ok && validateSpec(built.spec).length === 0
    && normalizeSpec({
      topics: [{ name: 'T', slides: [{ title: 'YT', modules: [{ type: 'youtube', src: 'https://youtu.be/dQw4w9WgXcQ' }] }] }]
    }).spec.topics[0].slides[0].modules[0].type === 'video');

  const inlined = inlineSpecAssets(built.spec, deckDir, {
    sharedAssetsDir: sharedAssets,
    inlineVideos: true,
    maxInlineVideoBytes: 1024
  });
  const mods = inlined.topics[0].slides[0].modules;
  A('Smart-Export bettet shared-assets/, Poster & kleine Videos (<Limit) ein, laesst grosse Videos (>=Limit) verlinkt',
    inlined.master.logoSrc.startsWith('data:image/png;base64,')
    && mods[0].src.startsWith('data:image/png;base64,')
    && mods[1].src.startsWith('data:video/mp4;base64,')
    && mods[1].poster.startsWith('data:image/png;base64,')
    && mods[2].src === 'assets/big.mp4'
    && mods[2].poster.startsWith('data:image/png;base64,'),
    JSON.stringify({ logo: inlined.master.logoSrc.slice(0, 30), m1: mods[1].src.slice(0, 30), m2: mods[2].src }));

  const specPath = path.join(deckDir, 'deck-spec.json');
  fs.writeFileSync(specPath, JSON.stringify(built.spec, null, 2), 'utf8');
  const htmlOut = exportSpecHtml(specPath, { title: 'Video Export', sharedAssetsDir: sharedAssets, maxInlineVideoBytes: 1024 });
  A('exportSpecHtml bundelt shared-assets/ und kleine Videos sauber ins Offline-HTML',
    htmlOut.html.includes('data:video/mp4;base64,') && htmlOut.html.includes('data:image/png;base64,'));
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log(`\n=== Media/Video Zusammenfassung ===\nErgebnis: ${pass} PASS, ${fail} FAIL\n`);
if (fail > 0) process.exit(1);
