/**
 * @file engine.js: createShow() ist die Navigations-Engine von showkit.
 *
 * 2D-Navigation (Themen horizontal, Detail-Folien vertikal), Auto-Fit (v5),
 * Chrome (Progress, Topbar, Nav, Menue) und Entry-/Exit-Animationen.
 * Zeile fuer Zeile auf Consumer-Browser gehaertet, siehe README, Abschnitt
 * "Auto-Fit, Fehlergeschichte".
 */

import { BASE_CSS, THEME_DEFAULTS, applyTheme } from './style.js';
import { renderNotesMarkdown, renderMasterLayer, renderTopicTagContent, resolveTopicTagMode, resolveSlideSpeaker } from './dom.js';

/* =====================================================================
 * Auto-Fit (v5)
 *
 * Vertrag: Nach dem Einblenden einer Folie ist der tiefste sichtbare
 * Inhaltpunkt nie tiefer als der untere Rand des Folienrahmens, egal wie
 * gross/klein das Fenster ist, egal was vorher passiert ist.
 *
 * Regelwerk (aus der Fehlergeschichte, NICHT "verbessern"):
 * - NIE den Transform vor der Messung loeschen (Flackern, Timing-Fenster).
 * - NIE Klassen anfassen, um Animationen fuer die Messung zu "parken"
 *   (Entfernen startet CSS-Animationen neu: sichtbares Doppel-Abspielen).
 * - NIE ohne Herausrechnen der bereits anliegenden Skalierung rechnen
 *   (sonst falsche Folgeskalen).
 * - transform-origin: 50% 0 ist Pflicht: nur dann bleibt
 *   fit.getBoundingClientRect().top unter Skalierung konstant und
 *   nat = deepest / cur ist exakt.
 * ===================================================================== */

/**
 * Passt eine gebaute Folie per scale-Transform in den verfuegbaren Raum ein.
 * Top-Level exportiert, damit Tests sie direkt mit Fixtures aufrufen koennen.
 * @param {{ fit: HTMLElement, body: HTMLElement, animUntil: number }} sl
 */
export function fitSlide(sl) {
  const fit = sl.fit, body = sl.body;
  if (!fit || !body) return;
  // 1) Waehrend der Einblend-Animationen: nicht anfassen
  //    (kein Neustart der Animationen, keine Fehlmessung).
  if (sl.animUntil && performance.now() < sl.animUntil) return;
  const avail = fit.clientHeight;
  if (!avail) { fit.style.transform = ''; return; }  // noch nicht layoutet; Beobachter holt nach
  // 1b) Canvas-Folien (960x540 WYSIWYG): proportional auf Viewport skalieren (1:1 Paritaet mit Studio)
  const isCanvasStage = Boolean(body.classList?.contains('wysiwyg-stage-runtime') || fit.querySelector?.('.wysiwyg-stage-runtime'));
  if (isCanvasStage) {
    const pr = fit.parentElement;
    const pw = (pr && pr.clientWidth) ? pr.clientWidth : (typeof window !== 'undefined' ? window.innerWidth : 960);
    const ph = (pr && pr.clientHeight) ? pr.clientHeight : (typeof window !== 'undefined' ? window.innerHeight : 540);
    const padX = pr && pr.clientWidth > 120 ? 16 : 0;
    const padY = pr && pr.clientHeight > 120 ? 16 : 0;
    const s = Math.max(0.15, Math.min((pw - padX) / 960, (ph - padY) / 540));
    fit.style.transformOrigin = '50% 50%';
    fit.style.transform = (Math.abs(s - 1) > 0.001) ? ('scale(' + s.toFixed(4) + ')') : '';
    return;
  }
  // 2) Live-Messung: aktuell anliegende Skalierung herausrechnen,
  //    NICHT den Transform loeschen.
  const cur = fit.style.transform ? (parseFloat(fit.style.transform.replace('scale(', '')) || 1) : 1;
  const top = fit.getBoundingClientRect().top;   // Anker oben: Y-Skalierung ist linear ab hier
  let deepest = 0;
  const els = fit.querySelectorAll('*');
  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    if (el.ownerSVGElement) continue;             // SVG-Innerelemente bleiben in ihrer Box
    const b = el.getBoundingClientRect().bottom - top;
    if (b > deepest) deepest = b;
  }
  if (!deepest) { fit.style.transform = ''; return; }
  const nat = deepest / cur;                      // unscaled: natuerliche Inhaltshoehe
  let s = avail / Math.max(nat, 1);
  // 3) Breitenschutz: skalierte Breite darf das Fenster horizontal nicht ueberschreiten
  let availW = 0;
  try {
    const pr = fit.parentElement, cs = getComputedStyle(pr);
    availW = pr.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  } catch (_) {}
  const wcap = availW > 0 ? availW * cur / Math.max(fit.getBoundingClientRect().width, 1) : 1;
  if (s > wcap) s = wcap;
  if (s > 1.6) s = 1.6;   // Upscaling-Cap
  if (s < 0.3) s = 0.3;   // Lesbarkeits-Floor (bewusste Einschraenkung, siehe README)
  fit.style.transform = (Math.abs(s - 1) > 0.001) ? ('scale(' + s.toFixed(4) + ')') : '';
}

/** Entfernt eine Animationsklasse zuverlaessig am animationend (ohne Listener-Leak). */
function endAnim(el, cls) {
  if (el._ea) el.removeEventListener('animationend', el._ea);
  el._ea = function h(e) {
    if (e.target !== el) return;   // nur die eigene Folien-Animation
    el.classList.remove(cls, 'anim');
    el.removeEventListener('animationend', h);
    el._ea = null;
  };
  el.addEventListener('animationend', el._ea);
}

const FROM_CLASSES = ['fromL', 'fromR', 'fromD', 'fromU', 'exitL', 'exitR', 'exitU', 'exitD'];
const EXITS = { L: 'exitR', R: 'exitL', D: 'exitU', U: 'exitD' };
let engineActiveMounts = 0;

/**
 * Erzeugt eine Show.
 * @param {Object} [o]
 * @param {string} [o.brand] HTML im Topbar (optional)
 * @param {string} [o.menuTitle] Ueberschrift des Inhaltsverzeichnisses
 * @param {Object<string,string>} [o.theme] Theme-Overrides (CSS-Custom-Props)
 * @param {number} [o.fitDelay] ms: Nachmessung nach dem Einblenden (default 1800)
 * @param {(globalSlideIdx: number) => void} [o.onEdit] Optionaler Callback fuer Bearbeiten-Button/Taste E
 * @param {boolean} [o.detailHint] Optionales "im Detail"-Pill auf Themen-Startfolien (default false)
 */
export function createShow(o = {}) {
  const opts = {
    brand: o.brand || '',
    menuTitle: o.menuTitle || 'Inhalt',
    theme: o.theme || null,
    master: o.master || null,
    fitDelay: typeof o.fitDelay === 'number' ? o.fitDelay : 1800,
    onEdit: typeof o.onEdit === 'function' ? o.onEdit : null,
    remote: Boolean(o.remote),
    detailHint: Boolean(o.detailHint),
    transition: typeof o.transition === 'string' && o.transition ? o.transition : 'slide'
  };

  /** @type {Array<{name: string, slides: Array}>} */
  const TOPICS = [];
  let curT = 0, curR = 0;
  let ready = false;
  let mounted = false;
  let rootEl = null, deckEl = null;
  /** @type {Record<string, HTMLElement>} */
  let chrome = {};
  let chips = [], dots = [], menuItems = [];
  let queue = [];
  let rafPending = false;
  let rafId = null;
  let roRef = null;
  let styleInjected = false;
  let styleEl = null;
  let listeners = [];
  const timers = new Set();
  const idleIds = new Set();
  let fullscreenMode = false;
  let fsRequestInFlight = false;
  let fsCancelledWhilePending = false;
  let presModeOpen = false;
  let audEs = null;
  let rehearseActive = false;
  let rehearseSlideStartMs = 0;
  const rehearseTimings = new Map();

  function recordRehearseSlide(oldSl) {
    if (!rehearseActive || !oldSl || !rehearseSlideStartMs) return;
    const elapsedSec = Math.max(0, Math.round((Date.now() - rehearseSlideStartMs) / 1000));
    const prev = rehearseTimings.get(oldSl.idx) || 0;
    rehearseTimings.set(oldSl.idx, prev + elapsedSec);
    rehearseSlideStartMs = Date.now();
  }

  function renderRehearseSummary() {
    const sumEl = chrome && chrome.pmRehearseSummary;
    if (!sumEl) return;
    const entries = [];
    let totalSec = 0;
    const flat = getFlatSlides();
    rehearseTimings.forEach((sec, gi) => {
      totalSec += sec;
      const found = flat.find((x) => x.sl && x.sl.idx === gi);
      entries.push({ gi, sec, title: found && found.sl ? found.sl.title : ('Folie #' + gi) });
    });
    entries.sort((a, b) => b.sec - a.sec);
    const top3 = entries.slice(0, 3);
    const targetMin = Number(opts.master && opts.master.targetDurationMin) || 0;
    const targetStr = targetMin > 0 ? (' / Ziel: ' + formatPresTimer(targetMin * 60)) : '';
    sumEl.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'pm-reh-head';
    head.textContent = 'Probe beendet: ' + formatPresTimer(totalSec) + targetStr;
    sumEl.appendChild(head);
    if (top3.length) {
      const list = document.createElement('ol');
      list.className = 'pm-reh-list';
      top3.forEach((item) => {
        const li = document.createElement('li');
        li.textContent = '#' + (item.gi + 1) + ' ' + item.title + ' (' + formatPresTimer(item.sec) + ')';
        list.appendChild(li);
      });
      sumEl.appendChild(list);
    }
    if (sumEl.classList) sumEl.classList.add('open');
  }

  function toggleRehearsal() {
    rehearseActive = !rehearseActive;
    const btn = chrome && chrome.pmRehearseBtn;
    const sumEl = chrome && chrome.pmRehearseSummary;
    if (btn && btn.classList) btn.classList.toggle('on', rehearseActive);
    if (rehearseActive) {
      rehearseTimings.clear();
      rehearseSlideStartMs = Date.now();
      if (sumEl && sumEl.classList) sumEl.classList.remove('open');
    } else {
      const curSl = ready && TOPICS[curT] ? TOPICS[curT].slides[curR] : null;
      if (curSl) recordRehearseSlide(curSl);
      rehearseSlideStartMs = 0;
      renderRehearseSummary();
    }
    return rehearseActive;
  }

  function getRehearsalTimings() {
    const out = {};
    rehearseTimings.forEach((sec, gi) => { out[gi] = sec; });
    return out;
  }
  let presSeconds = 0;
  let presTimerRunning = false;
  let presTimerId = null;
  let presModeFontSize = 15;
  let laserMode = false;
  let drawMode = false;
  let focusMode = false;
  let activeFocusState = null;
  let drawColor = '#ef4444';
  let activeStroke = null;
  const slideStrokes = new Map();
  let blackoutMode = false;
  let menuView = 'grid';
  let menuSearchQuery = '';
  let menuCards = [];
  let cursorIdleTimer = null;
  let jumpTimer = null;
  let curStep = 0;
  let maxStep = 0;
  let bc = null;
  let remoteEs = null;
  let remoteModalOpen = false;
  let remoteConnectedPhones = 0;
  let remoteTimerTickId = null;
  const syncId = 'sk-' + Math.random().toString(36).slice(2, 8);

  function isRemoteEnabled() {
    if (opts && opts.remote) return true;
    return typeof window !== 'undefined' && Boolean(window.__SHOWKIT_REMOTE && window.__SHOWKIT_REMOTE.enabled);
  }

  function isSyncAudienceWindow() {
    return typeof window !== 'undefined' && Boolean(
      window.location && typeof window.location.search === 'string' && window.location.search.includes('sync=1')
    );
  }

  function on(target, type, fn, options) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, fn, options);
    listeners.push([target, type, fn, options]);
  }

  function setManagedTimeout(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      if (mounted) fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function removeNodeSafe(node) {
    if (!node) return;
    if (typeof node.remove === 'function') {
      node.remove();
    } else if (node.parentNode && typeof node.parentNode.removeChild === 'function') {
      node.parentNode.removeChild(node);
    }
  }

  const totalSlides = () => TOPICS.reduce((a, t) => a + t.slides.length, 0);
  const globalIdx = () => {
    let n = 0;
    for (let i = 0; i < curT; i++) n += TOPICS[i].slides.length;
    return n + curR;
  };

  /* ------------------------------------------------------------- API */

  /**
   * Legt ein Thema an und liefert das Themen-API.
   * @param {string} name
   */
  function topic(name, to = {}) {
    const t = {
      name,
      speaker: typeof to.speaker === 'string' ? to.speaker.trim() : '',
      speakerColor: typeof to.speakerColor === 'string' ? to.speakerColor.trim() : '',
      durationMin: typeof to.durationMin === 'number' && Number.isFinite(to.durationMin) && to.durationMin > 0 ? to.durationMin : 0,
      slides: []
    };
    TOPICS.push(t);
    return {
      /**
       * Haengt eine Folie ans Thema.
       * @param {string} title
       * @param {(body: HTMLElement) => void} builder
       * @param {{centered?: boolean, menuTitle?: string, speaker?: string, speakerColor?: string, onShow?: (sec: HTMLElement) => void}} [so]
       */
      slide(title, builder, so = {}) {
        const sl = {
          title, builder, menuTitle: so.menuTitle || title,
          centered: !!so.centered, onShow: so.onShow || null,
          notes: typeof so.notes === 'string' ? so.notes : '',
          transition: typeof so.transition === 'string' && so.transition ? so.transition : '',
          speaker: typeof so.speaker === 'string' ? so.speaker.trim() : '',
          speakerColor: typeof so.speakerColor === 'string' ? so.speakerColor.trim() : '',
          background: so.background || null,
          hidden: Boolean(so.hidden),
          rehearsedSec: so.rehearsedSec,
          onCleanup: typeof so.onCleanup === 'function' ? so.onCleanup : null,
          _cleanup: null,
          built: false, sec: null, fit: null, body: null,
          idx: 0, animUntil: 0
        };
        t.slides.push(sl);
        return sl;
      }
    };
  }

  /* ------------------------------------------------------ Skeleton */

  function buildSkeleton() {
    const frag = document.createDocumentFragment();
    let gi = 0;
    TOPICS.forEach((t, ti) => {
      t.slides.forEach((sl, ri) => {
        const sec = document.createElement('section');
        sec.classList.add('slide');
        if (sl.centered) sec.classList.add('title-slide');
        if (sec.dataset) sec.dataset.topicTagMode = resolveTopicTagMode(opts.master);

        const fit = document.createElement('div');
        fit.classList.add('slide-fit');

        const tag = document.createElement('div');
        tag.classList.add('topic-tag');
        renderTopicTagContent(tag, ti, TOPICS.length, t.name);

        const h1 = document.createElement('h1');
        h1.textContent = sl.title;

        const body = document.createElement('div');
        body.classList.add('slide-body');

        fit.appendChild(tag);
        fit.appendChild(h1);
        fit.appendChild(body);
        sec.appendChild(fit);

        if (opts.detailHint && ri === 0 && t.slides.length > 1) {
          const rem = t.slides.length - 1;
          const hint = document.createElement('div');
          hint.classList.add('detail-hint');
          hint.textContent = '\u2193 ' + t.name + ' im Detail (' + rem + ' weitere ' + (rem === 1 ? 'Folie' : 'Folien') + ')';
          sec.appendChild(hint);
        }

        const spInfo = resolveSlideSpeaker(t, sl);
        if (opts.master || spInfo.name || sl.footerText || sl.footer) {
          const masterEl = renderMasterLayer(opts.master || {}, {
            slideNum: gi + 1,
            totalSlides: totalSlides(),
            isTitleSlide: Boolean(sl.centered),
            speaker: spInfo.name,
            speakerColor: spInfo.color,
            footerText: sl.footerText ?? sl.footer,
            hideFooter: Boolean(sl.hideFooter)
          });
          if (masterEl) sec.appendChild(masterEl);
        }

        sl.sec = sec; sl.fit = fit; sl.body = body; sl.idx = gi++;
        frag.appendChild(sec);
        queue.push(sl);
      });
    });
    deckEl.appendChild(frag);
  }

  /* --------------------------------------------------- Lazy-Build */

  function idle(fn) {
    if (typeof requestIdleCallback === 'function') {
      const entry = { type: 'ric', id: 0 };
      entry.id = requestIdleCallback(() => {
        idleIds.delete(entry);
        if (mounted) fn();
      });
      idleIds.add(entry);
    } else {
      const entry = { type: 'to', id: 0 };
      entry.id = setTimeout(() => {
        idleIds.delete(entry);
        if (mounted) fn();
      }, 30);
      idleIds.add(entry);
    }
  }

  function pump() {
    if (!mounted || !queue.length) return;
    const batch = queue.splice(0, 2);   // max. 2 Folien pro Tick
    batch.forEach((sl) => buildSlide(sl));
    if (queue.length) idle(pump);
  }

  /** Baut eine Folie synchron (falls noetig) und passt sie einmal ein. */
  function applySlideBackground(sec, bg) {
    if (!sec || !bg) return;
    if (typeof bg === 'string') { if (sec.style) sec.style.background = bg; return; }
    if (typeof bg !== 'object') return;
    if ((bg.themeMode === 'dark' || bg.themeMode === 'light') && sec.dataset) {
      sec.dataset.slideTheme = bg.themeMode;
    }
    if (bg.color || bg.gradient || bg.image) {
      const layer = document.createElement('div');
      layer.classList.add('slide-bg-layer');
      if (layer.style) layer.style.background = bg.gradient || bg.color || '';
      if (bg.image) {
        const img = document.createElement('img');
        img.classList.add('slide-bg-img');
        img.src = bg.image;
        if (img.style) {
          img.style.objectFit = bg.imageFit || 'cover';
          img.style.objectPosition = bg.imagePos || '50% 50%';
        }
        layer.appendChild(img);
      }
      if (bg.overlayColor || bg.overlay || bg.overlayOpacity != null) {
        const overlay = document.createElement('div');
        overlay.classList.add('slide-bg-overlay');
        if (overlay.style) {
          overlay.style.background = bg.overlayColor || bg.overlay || '#000000';
          overlay.style.opacity = String(bg.overlayOpacity ?? 0.45);
        }
        layer.appendChild(overlay);
      }
      if (typeof sec.insertBefore === 'function') {
        sec.insertBefore(layer, sec.firstChild || null);
      } else {
        sec.appendChild(layer);
      }
    }
  }

  function buildSlide(sl) {
    if (sl.built) return;
    if (sl.background) applySlideBackground(sl.sec, sl.background);
    if (sl.builder) sl.builder(sl.body);
    sl.built = true;
    // Schritte bereits vor fitSlide()/Folienwechsel als aktiv markieren, damit beim ersten Frame kein 1->0 Flash entsteht
    const stepEls = collectStepElements(sl.sec);
    if (stepEls.some((node) => (parseInt(node.dataset?.step, 10) || 0) > 0) && sl.sec?.dataset) {
      sl.sec.dataset.stepsActive = '1';
    }
    fitSlide(sl);
  }

  /* ------------------------------------------------------- Chrome */

  function buildChrome() {
    const progress = document.createElement('div');
    progress.id = 'progress';
    rootEl.appendChild(progress);

    const topbar = document.createElement('div');
    topbar.id = 'topbar';
    const brand = document.createElement('div');
    brand.classList.add('brand');
    brand.innerHTML = opts.brand;
    const menuBtn = document.createElement('button');
    menuBtn.id = 'menuBtn';
    menuBtn.type = 'button';
    menuBtn.textContent = 'Men\u00FC';
    topbar.appendChild(brand);
    let editBtn = null;
    if (opts.onEdit) {
      editBtn = createEditButton();
      topbar.appendChild(editBtn);
    }
    const presBtn = document.createElement('button');
    presBtn.id = 'presBtn';
    presBtn.type = 'button';
    presBtn.textContent = '\uD83C\uDF99 Referent';
    presBtn.title = 'Referentenansicht / Presenter Mode (Taste R)';
    const notesBtn = document.createElement('button');
    notesBtn.id = 'notesBtn';
    notesBtn.type = 'button';
    notesBtn.textContent = '\uD83D\uDCDD Notizen';
    notesBtn.title = 'Sprechernotizen ein-/ausblenden (Taste N)';
    const fsBtn = document.createElement('button');
    fsBtn.id = 'fsBtn';
    fsBtn.type = 'button';
    fsBtn.textContent = '\u26F6 Vollbild';
    fsBtn.title = 'Vollbildmodus ohne Leisten / Fullscreen Mode (Taste F)';
    const drawBtn = document.createElement('button');
    drawBtn.id = 'drawBtn';
    drawBtn.type = 'button';
    drawBtn.textContent = '\u270F Stift';
    drawBtn.title = 'Freihand-Stift (Taste D) \u00B7 Laserpointer (Taste L) \u00B7 Blackout (Taste B)';
    const focusBtn = document.createElement('button');
    focusBtn.id = 'focusBtn';
    focusBtn.type = 'button';
    focusBtn.textContent = '\uD83C\uDFAF Fokus';
    focusBtn.title = 'Live-Fokus / Dim-Mode (Taste H)';
    menuBtn.textContent = '\u2637 \u00DCbersicht';
    menuBtn.title = 'Folien\u00FCbersicht & Suche (Taste O)';
    topbar.appendChild(presBtn);
    topbar.appendChild(notesBtn);
    topbar.appendChild(fsBtn);
    topbar.appendChild(drawBtn);
    topbar.appendChild(focusBtn);
    let remoteBtn = null;
    if (isRemoteEnabled()) {
      remoteBtn = document.createElement('button');
      remoteBtn.id = 'remoteBtn';
      remoteBtn.type = 'button';
      remoteBtn.textContent = '\uD83D\uDCF1 Remote';
      remoteBtn.title = 'Smartphone-Fernbedienung (QR-Code & Session-PIN)';
      topbar.appendChild(remoteBtn);
    }
    topbar.appendChild(menuBtn);
    rootEl.appendChild(topbar);

    const presNotes = document.createElement('div');
    presNotes.id = 'presNotes';
    const presNotesHead = document.createElement('div');
    presNotesHead.classList.add('pres-notes-head');
    const presNotesTitle = document.createElement('span');
    presNotesTitle.id = 'presNotesTitle';
    presNotesTitle.textContent = '\uD83D\uDCDD Sprechernotizen';
    const presNotesCtrls = document.createElement('div');
    presNotesCtrls.classList.add('pres-notes-ctrls');
    const presNotesFontDown = document.createElement('button');
    presNotesFontDown.id = 'presNotesFontDown';
    presNotesFontDown.type = 'button';
    presNotesFontDown.textContent = 'A\u2212';
    presNotesFontDown.title = 'Schrift kleiner';
    const presNotesFontUp = document.createElement('button');
    presNotesFontUp.id = 'presNotesFontUp';
    presNotesFontUp.type = 'button';
    presNotesFontUp.textContent = 'A+';
    presNotesFontUp.title = 'Schrift gr\u00F6\u00DFer';
    const presNotesClose = document.createElement('button');
    presNotesClose.id = 'presNotesClose';
    presNotesClose.type = 'button';
    presNotesClose.textContent = '\u2715';
    presNotesClose.title = 'Sprechernotizen schlie\u00DFen (Taste N / Esc)';
    presNotesCtrls.appendChild(presNotesFontDown);
    presNotesCtrls.appendChild(presNotesFontUp);
    presNotesCtrls.appendChild(presNotesClose);
    presNotesHead.appendChild(presNotesTitle);
    presNotesHead.appendChild(presNotesCtrls);
    const presNotesBody = document.createElement('div');
    presNotesBody.id = 'presNotesBody';
    presNotesBody.classList.add('pres-notes-body', 'md-notes-rendered');
    presNotes.appendChild(presNotesHead);
    presNotes.appendChild(presNotesBody);
    rootEl.appendChild(presNotes);

    const nav = document.createElement('div');
    nav.id = 'nav';
    const mkNavBtn = (id, label, title) => {
      const b = document.createElement('button');
      b.id = id; b.type = 'button'; b.textContent = label; b.title = title;
      return b;
    };
    const bPrev = mkNavBtn('prev', '\u2190', 'Vorheriges Thema (Pfeil links)');
    const bUp = mkNavBtn('up', '\u2191', 'Detail zur\u00FCck (Pfeil hoch)');
    const bTopics = document.createElement('div');
    bTopics.id = 'topics';
    chips = TOPICS.map((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t.name;
      b.dataset.t = i;
      bTopics.appendChild(b);
      return b;
    });
    const bDown = mkNavBtn('down', '\u2193', 'Detail weiter (Pfeil runter) \u00B7 Leertaste: chronologisch weiter');
    const bNext = mkNavBtn('next', '\u2192', 'N\u00E4chstes Thema (Pfeil rechts)');
    const bDots = document.createElement('div');
    bDots.id = 'rowdots';
    const bCnt = document.createElement('div');
    bCnt.id = 'cnt';
    nav.appendChild(bPrev); nav.appendChild(bUp);
    nav.appendChild(bTopics);
    nav.appendChild(bDown); nav.appendChild(bNext);
    nav.appendChild(bDots); nav.appendChild(bCnt);
    rootEl.appendChild(nav);

    const menu = document.createElement('div');
    menu.id = 'menu';
    menu.dataset.view = menuView;
    const menuPanel = document.createElement('div');
    menuPanel.classList.add('pres-ov-panel');
    const menuHead = document.createElement('div');
    menuHead.classList.add('pres-ov-head');
    const menuTitle = document.createElement('div');
    menuTitle.classList.add('pres-ov-title');
    menuTitle.textContent = opts.menuTitle + ' \u00B7 ' + totalSlides() + ' Folien';
    const menuSearch = document.createElement('input');
    menuSearch.id = 'menuSearch';
    menuSearch.type = 'search';
    menuSearch.classList.add('pres-ov-search');
    menuSearch.placeholder = 'Folie oder Thema suchen...';
    menuSearch.setAttribute('aria-label', 'Folien durchsuchen');
    const menuToggle = document.createElement('div');
    menuToggle.classList.add('pres-ov-toggle');
    const menuViewGrid = document.createElement('button');
    menuViewGrid.id = 'menuViewGrid';
    menuViewGrid.type = 'button';
    menuViewGrid.classList.add('pres-ov-mode-btn', 'on');
    menuViewGrid.textContent = 'Grid';
    const menuViewList = document.createElement('button');
    menuViewList.id = 'menuViewList';
    menuViewList.type = 'button';
    menuViewList.classList.add('pres-ov-mode-btn');
    menuViewList.textContent = 'Liste';
    menuToggle.append(menuViewGrid, menuViewList);
    const menuCloseBtn = document.createElement('button');
    menuCloseBtn.id = 'menuCloseBtn';
    menuCloseBtn.type = 'button';
    menuCloseBtn.classList.add('pres-ov-close');
    menuCloseBtn.textContent = '\u2715';
    menuCloseBtn.title = '\u00DCbersicht schlie\u00DFen (Esc / O)';
    menuHead.append(menuTitle, menuSearch, menuToggle, menuCloseBtn);

    const menuBody = document.createElement('div');
    menuBody.classList.add('pres-ov-body');
    const menuGrid = document.createElement('div');
    menuGrid.id = 'menuGrid';
    menuGrid.classList.add('pres-ov-grid');
    const menuEmpty = document.createElement('div');
    menuEmpty.id = 'menuEmpty';
    menuEmpty.classList.add('pres-ov-empty');
    menuEmpty.style.display = 'none';
    menuEmpty.textContent = 'Keine passenden Folien gefunden.';

    const menuList = document.createElement('ol');
    menuList.id = 'menuList';
    const mt = document.createElement('li');
    mt.classList.add('topic', 'menu-head');
    mt.textContent = opts.menuTitle;
    menuList.appendChild(mt);
    TOPICS.forEach((t, ti) => {
      const li = document.createElement('li');
      li.classList.add('topic');
      li.dataset.t = ti;
      const b = document.createElement('b');
      b.textContent = String(ti + 1);
      const tn = document.createElement('span'); tn.textContent = t.name || ''; li.append(b, tn);
      menuList.appendChild(li);
      menuItems.push({ el: li, t: ti, r: undefined });
      t.slides.forEach((sl, ri) => {
        const d = document.createElement('li');
        d.classList.add('detail');
        d.dataset.t = ti;
        d.dataset.r = ri;
        d.textContent = sl.menuTitle;
        menuList.appendChild(d);
        menuItems.push({ el: d, t: ti, r: ri });
      });
    });
    menuBody.append(menuGrid, menuList, menuEmpty);
    menuPanel.append(menuHead, menuBody);
    menu.appendChild(menuPanel);
    rootEl.appendChild(menu);

    const helpOverlay = document.createElement('div');
    helpOverlay.id = 'helpOverlay';
    helpOverlay.innerHTML =
      '<div class="pres-help-card">' +
      '<div class="pres-help-head"><span class="pres-help-title">Tastenk\u00FCrzel im Pr\u00E4sentationsmodus</span>' +
      '<button type="button" id="helpOverlayClose" class="pres-ov-close">\u2715</button></div>' +
      '<div class="pres-help-grid">' +
      [
        ['Leertaste', 'Chronologisch weiter'],
        ['Shift + Leertaste', 'Chronologisch zur\u00FCck'],
        ['\u2192 / \u2190', 'N\u00E4chstes / vorheriges Thema'],
        ['\u2193 / \u2191', 'Detailfolie weiter / zur\u00FCck'],
        ['O / G', '\u00DCbersicht (Liste / Grid)'],
        ['0-9 + Enter', 'Direkt zu Folie springen'],
        ['Alt + Klick', 'Diagramm / Tabelle zoomen'],
        ['F', 'Vollbild umschalten'],
        ['R', 'Referentenansicht'],
        ['N', 'Sprechernotizen'],
        ['L / D / C', 'Laser / Stift / L\u00F6schen'],
        ['H', 'Live-Fokus / Dim-Mode'],
        ['B / .', 'Blackout (Schwarzbild)'],
        ['E', 'Im Studio bearbeiten'],
        ['? / Esc', 'Hilfe / Schlie\u00DFen']
      ].map(([k, v]) => '<div class="pres-help-row"><span class="pres-help-key">' + k + '</span><span>' + v + '</span></div>').join('') +
      '</div></div>';
    rootEl.appendChild(helpOverlay);

    const jumpPill = document.createElement('div');
    jumpPill.id = 'jumpPill';
    rootEl.appendChild(jumpPill);

    const spotlightOverlay = document.createElement('div');
    spotlightOverlay.id = 'spotlightOverlay';
    rootEl.appendChild(spotlightOverlay);

    // Presenter Mode Overlay (#presMode)
    const presMode = document.createElement('div');
    presMode.id = 'presMode';

    const pmBar = document.createElement('div');
    pmBar.classList.add('pm-topbar');
    const pmTitle = document.createElement('div');
    pmTitle.classList.add('pm-title');
    pmTitle.innerHTML = '<span>\uD83C\uDF99 <b>Referentenansicht</b></span>';
    const presPos = document.createElement('span');
    presPos.id = 'presPos';
    presPos.classList.add('pm-pos');
    const presSpeakerBar = document.createElement('span');
    presSpeakerBar.id = 'presSpeakerBar';
    presSpeakerBar.classList.add('pm-speaker-bar');
    pmTitle.append(presPos, presSpeakerBar);

    const pmActs = document.createElement('div');
    pmActs.classList.add('pm-actions');
    const presPrev = mkNavBtn('presPrev', '\u2190 Vorherige', 'Vorherige Folie');
    presPrev.classList.add('pm-btn');
    const presNext = mkNavBtn('presNext', 'N\u00E4chste \u2192', 'N\u00E4chste Folie');
    presNext.classList.add('pm-btn');
    const presAudienceBtn = mkNavBtn('presAudienceBtn', '\uD83D\uDDA5 Beamer-Vollbild', 'Zweites Vollbildfenster f\u00FCr Publikum \u00F6ffnen & synchronisieren');
    presAudienceBtn.classList.add('pm-btn', 'primary');
    const presCloseBtn = mkNavBtn('presCloseBtn', '\u2715 Beenden (R / Esc)', 'Referentenansicht schlie\u00DFen');
    presCloseBtn.classList.add('pm-btn');
    pmActs.append(presPrev, presNext, presAudienceBtn, presCloseBtn);
    pmBar.append(pmTitle, pmActs);

    const pmGrid = document.createElement('div');
    pmGrid.classList.add('pm-grid');

    const pmMain = document.createElement('div');
    pmMain.classList.add('pm-main');
    const presCurTitle = document.createElement('div');
    presCurTitle.id = 'presCurTitle';
    presCurTitle.classList.add('pm-label');
    const presCurStage = document.createElement('div');
    presCurStage.id = 'presCurStage';
    presCurStage.classList.add('pm-slide-stage');
    pmMain.append(presCurTitle, presCurStage);

    const pmSide = document.createElement('div');
    pmSide.classList.add('pm-side');

    const pmClockCard = document.createElement('div');
    pmClockCard.classList.add('pm-clock-card');
    const presTimer = document.createElement('span');
    presTimer.id = 'presTimer';
    presTimer.classList.add('pm-timer');
    presTimer.textContent = '00:00';
    const presTimerToggle = mkNavBtn('presTimerToggle', '\u25B6 Start', 'Timer starten/pausieren');
    presTimerToggle.classList.add('pm-btn');
    const presTimerReset = mkNavBtn('presTimerReset', '\u21BA Reset', 'Timer zur\u00FCcksetzen');
    presTimerReset.classList.add('pm-btn');
    const presClock = document.createElement('span');
    presClock.id = 'presClock';
    presClock.classList.add('pm-clock');
    const presPacing = document.createElement('span');
    presPacing.id = 'presPacing';
    presPacing.classList.add('pm-pacing');
    const pmRehearseBtn = mkNavBtn('pmRehearseBtn', '\u23F1 Proben', 'Proben-Modus starten/stoppen');
    pmRehearseBtn.classList.add('pm-btn');
    on(pmRehearseBtn, 'click', toggleRehearsal);
    const pmRehearseSummary = document.createElement('div');
    pmRehearseSummary.id = 'pmRehearseSummary';
    chrome.pmRehearseBtn = pmRehearseBtn;
    chrome.pmRehearseSummary = pmRehearseSummary;
    pmClockCard.append(presTimer, presTimerToggle, presTimerReset, pmRehearseBtn, presPacing, presClock);

    const presNextCard = document.createElement('div');
    presNextCard.id = 'presNextCard';
    presNextCard.classList.add('pm-next-card');
    const presNextLabel = document.createElement('div');
    presNextLabel.id = 'presNextLabel';
    presNextLabel.classList.add('pm-label');
    const presNextStage = document.createElement('div');
    presNextStage.id = 'presNextStage';
    presNextStage.classList.add('pm-next-stage');
    presNextCard.append(presNextLabel, presNextStage);

    const pmNotesCard = document.createElement('div');
    pmNotesCard.classList.add('pm-notes-card');
    const pmNotesHead = document.createElement('div');
    pmNotesHead.classList.add('pm-notes-head');
    const pmNotesLbl = document.createElement('span');
    pmNotesLbl.classList.add('pm-label');
    pmNotesLbl.textContent = '\uD83D\uDCDD Sprechernotizen';
    const pmFontCtrls = document.createElement('div');
    pmFontCtrls.style.display = 'flex';
    pmFontCtrls.style.gap = '6px';
    const presModeFontDown = mkNavBtn('presModeFontDown', 'A\u2212', 'Schrift kleiner');
    presModeFontDown.classList.add('pm-btn');
    const presModeFontUp = mkNavBtn('presModeFontUp', 'A+', 'Schrift gr\u00F6\u00DFer');
    presModeFontUp.classList.add('pm-btn');
    pmFontCtrls.append(presModeFontDown, presModeFontUp);
    pmNotesHead.append(pmNotesLbl, pmFontCtrls);
    const presModeNotes = document.createElement('div');
    presModeNotes.id = 'presModeNotes';
    presModeNotes.classList.add('pm-notes-body', 'md-notes-rendered');
    pmNotesCard.append(pmNotesHead, presModeNotes);

    const pmQaCard = document.createElement('div');
    pmQaCard.classList.add('pm-notes-card');
    const pmQaHead = document.createElement('div');
    pmQaHead.classList.add('pm-notes-head');
    const pmQaLbl = document.createElement('span');
    pmQaLbl.classList.add('pm-label');
    pmQaLbl.textContent = 'Q&A';
    pmQaHead.append(pmQaLbl);
    const pmQaList = document.createElement('div');
    pmQaList.id = 'pmQaList';
    pmQaList.classList.add('pm-notes-body');
    pmQaList.textContent = 'Keine Publikumsfragen.';
    pmQaCard.append(pmQaHead, pmQaList);

    pmSide.append(pmClockCard, pmRehearseSummary, presNextCard, pmNotesCard, pmQaCard);
    pmGrid.append(pmMain, pmSide);
    presMode.append(pmBar, pmGrid);
    rootEl.appendChild(presMode);

    // Audience Live Poll & Q&A SSE integration (lazy, dev-server only)
    if (
      typeof EventSource !== 'undefined' &&
      typeof window !== 'undefined' &&
      window.location &&
      typeof window.location.protocol === 'string' &&
      window.location.protocol.startsWith('http')
    ) {
      let qaBanner = null;
      const renderQaStageBanner = (q) => {
        if (q && q.onStage) {
          if (!qaBanner) {
            qaBanner = document.createElement('div');
            qaBanner.className = 'sk-qa-stage-banner';
            rootEl.appendChild(qaBanner);
          }
          qaBanner.innerHTML = '';
          const auth = document.createElement('div');
          auth.className = 'sk-qa-author';
          auth.textContent = (q.author || 'Anonym') + ' fragt:';
          const txt = document.createElement('div');
          txt.textContent = q.text || '';
          qaBanner.append(auth, txt);
        } else if (qaBanner && qaBanner.parentNode) {
          qaBanner.parentNode.removeChild(qaBanner);
          qaBanner = null;
        }
      };

      const renderPmQaList = (questions) => {
        const list = Array.isArray(questions) ? questions : [];
        pmQaList.innerHTML = '';
        if (!list.length) {
          pmQaList.textContent = 'Keine Publikumsfragen.';
          return;
        }
        list.forEach((q) => {
          const row = document.createElement('div');
          row.style.display = 'flex';
          row.style.justifyContent = 'space-between';
          row.style.alignItems = 'center';
          row.style.gap = '8px';
          row.style.marginBottom = '6px';
          const span = document.createElement('span');
          span.textContent = `${q.author || 'Anonym'}: ${q.text || ''}`;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pm-btn';
          btn.textContent = q.onStage ? 'Von B\u00FChne' : 'Auf B\u00FChne';
          btn.addEventListener('click', () => {
            if (typeof fetch === 'function') {
              fetch('/__audience-qa-stage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: q.id })
              }).catch(() => {});
            }
          });
          row.append(span, btn);
          pmQaList.appendChild(row);
        });
        const onStageQ = list.find((q) => q.onStage) || null;
        renderQaStageBanner(onStageQ);
      };

      try {
        audEs = new EventSource('/__audience-stream');
        audEs.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (!msg) return;
            if (msg.type === 'poll' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
              window.dispatchEvent(new CustomEvent('showkit:poll-update', { detail: msg }));
            } else if ((msg.type === 'qa' || msg.type === 'qa-stage') && msg.state) {
              renderPmQaList(msg.state.questions);
            }
          } catch {}
        };
      } catch {}
    }

    const makeSvgOverlay = (id, cls) => {
      const svg = (typeof document.createElementNS === 'function')
        ? document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        : document.createElement('svg');
      if (id) svg.id = id;
      if (cls && svg.classList) svg.classList.add(cls);
      if (typeof svg.setAttribute === 'function') {
        svg.setAttribute('viewBox', '0 0 1280 720');
        svg.setAttribute('preserveAspectRatio', 'none');
      }
      return svg;
    };

    const presAnnotLayer = makeSvgOverlay('presAnnotLayer');
    const presPmAnnotLayer = makeSvgOverlay('presPmAnnotLayer', 'pres-pm-annot');

    const presLaserDot = document.createElement('div');
    presLaserDot.id = 'presLaserDot';
    const presPmLaserDot = document.createElement('div');
    presPmLaserDot.id = 'presPmLaserDot';
    presPmLaserDot.classList.add('pres-pm-laser');

    const presAnnotBar = document.createElement('div');
    presAnnotBar.id = 'presAnnotBar';
    const penColors = [
      { color: '#ef4444', title: 'Rot' },
      { color: '#38bdf8', title: 'Blau' },
      { color: '#34d399', title: 'Gr\u00FCn' },
      { color: '#fbbf24', title: 'Gelb' }
    ];
    penColors.forEach((p, idx) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.classList.add('pres-pen-swatch');
      if (idx === 0) sw.classList.add('on');
      sw.dataset.penColor = p.color;
      sw.style.background = p.color;
      sw.title = 'Stiftfarbe: ' + p.title;
      presAnnotBar.appendChild(sw);
    });
    const annotClearBtn = mkNavBtn('annotClearBtn', 'L\u00F6schen (C)', 'Zeichnung auf dieser Folie l\u00F6schen (Taste C)');
    annotClearBtn.classList.add('pres-annot-btn');
    const annotCloseBtn = mkNavBtn('annotCloseBtn', 'Fertig (D)', 'Zeichenmodus beenden (Taste D / Esc)');
    annotCloseBtn.classList.add('pres-annot-btn');
    presAnnotBar.append(annotClearBtn, annotCloseBtn);

    const presBlackout = document.createElement('div');
    presBlackout.id = 'presBlackout';
    const blackoutHint = document.createElement('span');
    blackoutHint.textContent = 'Pause / Blackout \u2014 Taste B, . oder Klick zum Fortfahren';
    presBlackout.appendChild(blackoutHint);

    rootEl.append(presAnnotLayer, presLaserDot, presAnnotBar, presBlackout);

    const presFocusBar = document.createElement('div');
    presFocusBar.id = 'presFocusBar';
    const focusBarLbl = document.createElement('span');
    focusBarLbl.textContent = '\uD83C\uDFAF Live-Fokus: Klick auf Zeile, Stichpunkt, Karte oder Chart-Serie';
    const focusClearBtn = mkNavBtn('focusClearBtn', 'Alle zeigen (C)', 'Fokus-Auswahl zur\u00FCcksetzen (Taste C)');
    focusClearBtn.classList.add('pres-annot-btn');
    const focusCloseBtn = mkNavBtn('focusCloseBtn', 'Fertig (H)', 'Live-Fokus beenden (Taste H / Esc)');
    focusCloseBtn.classList.add('pres-annot-btn');
    presFocusBar.append(focusBarLbl, focusClearBtn, focusCloseBtn);
    rootEl.appendChild(presFocusBar);

    const pmLaserBtn = mkNavBtn('pmLaserBtn', '\uD83D\uDD34 Laser', 'Laserpointer umschalten (Taste L)');
    pmLaserBtn.classList.add('pm-btn');
    const pmDrawBtn = mkNavBtn('pmDrawBtn', '\u270F Stift', 'Freihand-Stift umschalten (Taste D)');
    pmDrawBtn.classList.add('pm-btn');
    const pmFocusBtn = mkNavBtn('pmFocusBtn', '\uD83C\uDFAF Fokus', 'Live-Fokus / Dim-Mode umschalten (Taste H)');
    pmFocusBtn.classList.add('pm-btn');
    const pmBlackoutBtn = mkNavBtn('pmBlackoutBtn', '\u2B1B Pause', 'Blackout-Overlay umschalten (Taste B / .)');
    pmBlackoutBtn.classList.add('pm-btn');
    if (presAudienceBtn && presAudienceBtn.parentNode && typeof presAudienceBtn.parentNode.insertBefore === 'function') {
      presAudienceBtn.parentNode.insertBefore(pmLaserBtn, presAudienceBtn);
      presAudienceBtn.parentNode.insertBefore(pmDrawBtn, presAudienceBtn);
      presAudienceBtn.parentNode.insertBefore(pmFocusBtn, presAudienceBtn);
      presAudienceBtn.parentNode.insertBefore(pmBlackoutBtn, presAudienceBtn);
    }

    let pmRemoteBtn = null;
    let remoteModal = null;
    let remoteQrWrap = null;
    let remotePinVal = null;
    let remoteUrlVal = null;
    let remotePhonesVal = null;
    let remoteCloseBtn = null;
    if (isRemoteEnabled()) {
      pmRemoteBtn = mkNavBtn('pmRemoteBtn', '\uD83D\uDCF1 Remote', 'QR-Code & PIN f\u00FCr Smartphone-Fernbedienung');
      pmRemoteBtn.classList.add('pm-btn');
      if (presAudienceBtn && presAudienceBtn.parentNode) {
        presAudienceBtn.parentNode.insertBefore(pmRemoteBtn, presAudienceBtn);
      }
      remoteModal = document.createElement('div');
      remoteModal.id = 'remoteModal';
      remoteModal.innerHTML =
        '<div class="remote-card">' +
          '<div class="remote-head">' +
            '<h3>\uD83D\uDCF1 Smartphone-Fernbedienung</h3>' +
            '<button id="remoteCloseBtn" class="remote-close" type="button">Schlie\u00DFen</button>' +
          '</div>' +
          '<div id="remoteQrWrap" class="remote-qr-wrap">Lade QR...</div>' +
          '<div class="remote-pin-box">' +
            '<span>Session-PIN</span>' +
            '<span id="remotePinVal" class="remote-pin-val">------</span>' +
          '</div>' +
          '<div id="remoteUrlVal" class="remote-url"></div>' +
          '<div class="remote-meta">' +
            '<span>QR scannen oder URL im Browser \u00F6ffnen</span>' +
            '<span id="remotePhonesVal">0 Ger\u00E4te</span>' +
          '</div>' +
        '</div>';
      rootEl.appendChild(remoteModal);
      remoteQrWrap = remoteModal.querySelector ? remoteModal.querySelector('#remoteQrWrap') : null;
      remotePinVal = remoteModal.querySelector ? remoteModal.querySelector('#remotePinVal') : null;
      remoteUrlVal = remoteModal.querySelector ? remoteModal.querySelector('#remoteUrlVal') : null;
      remotePhonesVal = remoteModal.querySelector ? remoteModal.querySelector('#remotePhonesVal') : null;
      remoteCloseBtn = remoteModal.querySelector ? remoteModal.querySelector('#remoteCloseBtn') : null;
    }

    chrome = { progress, topbar, prev: bPrev, up: bUp, topics: bTopics, down: bDown, next: bNext, rowdots: bDots, cnt: bCnt, menu, menuList, menuSearch, menuGrid, menuEmpty, menuViewGrid, menuViewList, menuCloseBtn, menuBtn, drawBtn, focusBtn, editBtn, presBtn, notesBtn, fsBtn, presNotes, presNotesTitle, presNotesBody, presNotesFontDown, presNotesFontUp, presNotesClose, presMode, presPos, presSpeakerBar, presPacing, presPrev, presNext, presAudienceBtn, presCloseBtn, presCurTitle, presCurStage, presTimer, presTimerToggle, presTimerReset, presClock, presNextCard, presNextLabel, presNextStage, presModeNotes, presModeFontDown, presModeFontUp, presAnnotLayer, presPmAnnotLayer, presLaserDot, presPmLaserDot, presAnnotBar, annotClearBtn, annotCloseBtn, presFocusBar, focusClearBtn, focusCloseBtn, presBlackout, pmLaserBtn, pmDrawBtn, pmFocusBtn, pmBlackoutBtn, remoteBtn, pmRemoteBtn, remoteModal, remoteQrWrap, remotePinVal, remoteUrlVal, remotePhonesVal, remoteCloseBtn, helpOverlay, jumpPill, spotlightOverlay };
  }

  function createEditButton() {
    const b = document.createElement('button');
    b.id = 'editBtn';
    b.type = 'button';
    b.textContent = '\u270E Bearbeiten';
    b.title = 'Folie im Studio-Editor bearbeiten (Taste E)';
    b.style.pointerEvents = 'auto';
    b.style.marginLeft = 'auto';
    b.style.marginRight = '8px';
    b.style.background = 'var(--panel)';
    b.style.color = 'var(--txt)';
    b.style.border = '1px solid var(--line)';
    b.style.borderRadius = '8px';
    b.style.padding = '6px 12px';
    b.style.font = 'inherit';
    b.style.fontSize = '13px';
    b.style.cursor = 'pointer';
    b.style.opacity = '0.88';
    return b;
  }

  function renderDots() {
    const rs = TOPICS[curT] ? TOPICS[curT].slides : [];
    chrome.rowdots.innerHTML = '';
    dots = rs.map((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = (i + 1) + ' / ' + rs.length;
      b.dataset.r = i;
      b.classList.toggle('on', i === curR);
      chrome.rowdots.appendChild(b);
      return b;
    });
  }

  function collectStepElements(node, out = []) {
    if (!node) return out;
    if (node.dataset && node.dataset.step != null) out.push(node);
    const kids = node.children;
    if (kids && kids.length) {
      for (let i = 0; i < kids.length; i++) collectStepElements(kids[i], out);
    }
    return out;
  }

  function getSlideMaxStep(sl) {
    if (!sl || !sl.sec) return 0;
    let max = 0;
    collectStepElements(sl.sec).forEach((node) => {
      const n = parseInt(node.dataset.step, 10);
      if (Number.isFinite(n) && n > max) max = n;
    });
    return max;
  }

  function getNextStepHint(sl, nextNum) {
    if (!sl || !sl.sec || nextNum <= 0) return '';
    const els = collectStepElements(sl.sec);
    const match = els.find((node) => parseInt(node.dataset && node.dataset.step, 10) === nextNum);
    if (!match) return '';
    const raw = String(match.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    return raw.length > 34 ? raw.slice(0, 31) + '...' : raw;
  }

  function applySlideSteps(sl) {
    if (!sl || !sl.sec) { maxStep = 0; return; }
    const stepEls = collectStepElements(sl.sec);
    let max = 0;
    stepEls.forEach((node) => {
      const n = parseInt(node.dataset.step, 10);
      if (Number.isFinite(n) && n > max) max = n;
    });
    maxStep = max;
    if (curStep > maxStep) curStep = maxStep;
    if (curStep < 0) curStep = 0;
    if (sl.sec.dataset) {
      if (maxStep > 0) sl.sec.dataset.stepsActive = '1';
      else delete sl.sec.dataset.stepsActive;
    }
    stepEls.forEach((node) => {
      const n = parseInt(node.dataset.step, 10) || 0;
      if (node.classList) {
        node.classList.toggle('step-visible', n <= curStep);
        node.classList.toggle('step-past', n > 0 && n < curStep);
      }
    });
  }

  function setStep(stepIdx, skipBroadcast = false) {
    if (!mounted || !TOPICS[curT] || !TOPICS[curT].slides[curR]) return curStep;
    const sl = TOPICS[curT].slides[curR];
    maxStep = getSlideMaxStep(sl);
    const clamped = Math.max(0, Math.min(maxStep, stepIdx | 0));
    if (clamped === curStep) return curStep;
    curStep = clamped;
    if (sl.sec && sl.sec.classList) sl.sec.classList.remove('step-snap');
    applySlideSteps(sl);
    updateChrome();
    if (presModeOpen) renderPresenterMode();
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'step', t: curT, r: curR, step: curStep, sender: syncId }); } catch (_) {}
    }
    pushRemoteState();
    return curStep;
  }

  function updateChrome() {
    const total = totalSlides();
    chrome.progress.style.transform = 'scaleX(' + ((globalIdx() + 1) / Math.max(total, 1)).toFixed(4) + ')';
    if (TOPICS[curT]) {
      let cntText = 'Thema ' + (curT + 1) + '/' + TOPICS.length +
        ' \u00B7 Detail ' + (curR + 1) + '/' + TOPICS[curT].slides.length;
      if (maxStep > 0) cntText += ' \u00B7 Schritt ' + curStep + '/' + maxStep;
      chrome.cnt.textContent = cntText;
    }
    chips.forEach((c, i) => c.classList.toggle('on', i === curT));
    renderDots();
    menuItems.forEach((m) => {
      if (m.r === undefined) m.el.classList.toggle('on', m.t === curT);
      else m.el.classList.toggle('on', m.t === curT && m.r === curR);
    });
    menuCards.forEach((c) => {
      c.el.classList.toggle('on', c.t === curT && c.r === curR);
    });
    const curSlide = TOPICS[curT] && TOPICS[curT].slides ? TOPICS[curT].slides[curR] : null;
    const rawNotes = curSlide && typeof curSlide.notes === 'string' ? curSlide.notes.trim() : '';
    if (chrome.notesBtn) {
      chrome.notesBtn.classList.toggle('has-notes', Boolean(rawNotes));
    }
    if (chrome.presNotesTitle && curSlide) {
      chrome.presNotesTitle.textContent = '\uD83D\uDCDD Sprechernotizen \u00B7 ' + (curSlide.title || 'Folie');
    }
    if (chrome.presNotesBody) {
      if (rawNotes) {
        chrome.presNotesBody.classList.remove('empty');
        chrome.presNotesBody.innerHTML = renderNotesMarkdown(rawNotes);
      } else {
        chrome.presNotesBody.classList.add('empty');
        chrome.presNotesBody.textContent = 'Keine Sprechernotizen f\u00FCr diese Folie hinterlegt.';
      }
    }
  }

  /* ---------------------------------------------------- Navigation */

  function derive(ti, ri) {
    if (ti !== curT) return ti > curT ? 'R' : 'L';
    return ri > curR ? 'D' : 'U';
  }

  /**
   * Zeigt die Folie (t, r) an. dir: 'L'|'R'|'D'|'U' erzwungene Einstiegsrichtung,
   * sonst ableitet aus dem Indexvergleich.
   * @param {number} t Themen-Index
   * @param {number} r Detail-Index
   * @param {string} [dir]
   */
  const pauseSlideMedia = (container) => {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('video').forEach((v) => {
      try { if (typeof v.pause === 'function') v.pause(); } catch (_) {}
    });
    container.querySelectorAll('iframe[data-video-provider]').forEach((fr) => {
      try {
        const prov = fr.dataset?.videoProvider || '';
        if (prov === 'youtube' && fr.contentWindow?.postMessage) {
          fr.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":[]}', '*');
        } else if (prov === 'vimeo' && fr.contentWindow?.postMessage) {
          fr.contentWindow.postMessage('{"method":"pause"}', '*');
        }
        if (fr.dataset?.autoplay === '1' && fr.dataset?.embedBase && fr.src !== fr.dataset.embedBase) {
          fr.src = fr.dataset.embedBase;
        }
      } catch (_) {}
    });
  };

  const activateSlideMedia = (container) => {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('video').forEach((v) => {
      const startSec = Number(v.dataset?.startTime || 0);
      const applyStart = () => {
        if (startSec > 0) {
          try { v.currentTime = startSec; } catch (_) {}
        }
        if (v.dataset?.autoplay === '1' && typeof v.play === 'function') {
          try {
            const pr = v.play();
            if (pr && typeof pr.catch === 'function') pr.catch(() => {});
          } catch (_) {}
        }
      };
      if (startSec > 0 && typeof v.readyState === 'number' && v.readyState < 1 && typeof v.addEventListener === 'function') {
        v.addEventListener('loadedmetadata', applyStart, { once: true });
      } else {
        applyStart();
      }
    });
    container.querySelectorAll('iframe[data-autoplay="1"]').forEach((fr) => {
      try {
        if (fr.dataset?.embedAutoplay && fr.src !== fr.dataset.embedAutoplay) {
          fr.src = fr.dataset.embedAutoplay;
        }
      } catch (_) {}
    });
  };

  function hasSharedMorphIds(a, b) {
    if (!a || !b || typeof a.querySelectorAll !== 'function' || typeof b.querySelectorAll !== 'function') return false;
    const oldIds = new Set();
    a.querySelectorAll('[data-morph-id]').forEach((el) => {
      const id = el.dataset ? el.dataset.morphId : (typeof el.getAttribute === 'function' ? el.getAttribute('data-morph-id') : '');
      if (id) oldIds.add(id);
    });
    if (!oldIds.size) return false;
    let shared = false;
    b.querySelectorAll('[data-morph-id]').forEach((el) => {
      if (shared) return;
      const id = el.dataset ? el.dataset.morphId : (typeof el.getAttribute === 'function' ? el.getAttribute('data-morph-id') : '');
      if (id && oldIds.has(id)) shared = true;
    });
    return shared;
  }

  function go(t, r, dir, skipBroadcast = false, initialStep = 0) {
    if (!mounted) return;
    const ti = Math.max(0, Math.min(TOPICS.length - 1, t | 0));
    const tp = TOPICS[ti];
    if (!tp) return;
    const ri = Math.max(0, Math.min(tp.slides.length - 1, r | 0));
    const sl = tp.slides[ri];
    if (!sl) return;
    if (ready && sl === TOPICS[curT].slides[curR]) {
      if (typeof initialStep === 'number' && initialStep !== curStep) {
        setStep(initialStep, skipBroadcast);
      }
      return;   // keine Doppel-Show
    }

    activeFocusState = null;
        const d = dir || derive(ti, ri);

    // Auto-Fit einmal VOR dem Setzen der Klassen: Elemente im Ruhezustand
    // sind der Finalzustand, Animationen laufen noch nicht.
    if (!sl.built) buildSlide(sl);
    else fitSlide(sl);

    const targetMax = getSlideMaxStep(sl);
    curStep = initialStep === 'end'
      ? targetMax
      : Math.max(0, Math.min(targetMax, (typeof initialStep === 'number' ? initialStep : 0) | 0));
    maxStep = targetMax;
    if (sl.sec && sl.sec.classList) sl.sec.classList.add('step-snap');
    applySlideSteps(sl);
    if (sl.sec) void sl.sec.offsetWidth;

    const effTransition = sl.transition || opts.transition || 'slide';
    const prevTopicIdx = curT, prevRowIdx = curR;
    const old = ready ? TOPICS[prevTopicIdx].slides[prevRowIdx] : null;
    const doMorph = Boolean(old && old !== sl && (effTransition === 'morph' || hasSharedMorphIds(old.sec, sl.sec)));
    const morphOldRects = new Map();
    if (doMorph && old.sec && typeof old.sec.querySelectorAll === 'function') {
      old.sec.querySelectorAll('[data-morph-id]').forEach((el) => {
        const id = el.dataset ? el.dataset.morphId : (typeof el.getAttribute === 'function' ? el.getAttribute('data-morph-id') : '');
        if (id && typeof el.getBoundingClientRect === 'function') {
          const rect = el.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) morphOldRects.set(id, rect);
        }
      });
    }
    if (old && old !== sl) {
      recordRehearseSlide(old);
      if (typeof old._cleanup === 'function') {
        try { old._cleanup(); } catch (_) {}
        old._cleanup = null;
      }
      if (typeof old.onCleanup === 'function') {
        try { old.onCleanup(old.sec); } catch (_) {}
      }
      pauseSlideMedia(old.sec);
      old.sec.classList.remove('active');
      if (old.sec.dataset) old.sec.dataset.transition = effTransition;
      if (effTransition !== 'none') {
        const xc = EXITS[d];
        old.sec.classList.add('anim', xc);
        endAnim(old.sec, xc);
      }
    }

    FROM_CLASSES.forEach((c) => sl.sec.classList.remove(c));
    if (sl.sec.dataset) sl.sec.dataset.transition = effTransition;
    if (effTransition === 'none') {
      sl.sec.classList.remove('anim');
      sl.sec.classList.add('active');
    } else {
      sl.sec.classList.add('active', 'anim', 'from' + d);
      endAnim(sl.sec, 'from' + d);
    }
    if (doMorph && morphOldRects.size && sl.sec && typeof sl.sec.querySelectorAll === 'function') {
      const morphEls = [];
      sl.sec.querySelectorAll('[data-morph-id]').forEach((el) => {
        if (el.dataset && el.dataset.step && el.classList && !el.classList.contains('step-visible')) return;
        const id = el.dataset ? el.dataset.morphId : (typeof el.getAttribute === 'function' ? el.getAttribute('data-morph-id') : '');
        const oldRect = id ? morphOldRects.get(id) : null;
        if (!oldRect || typeof el.getBoundingClientRect !== 'function' || !el.style) return;
        const newRect = el.getBoundingClientRect();
        if (!newRect || newRect.width <= 0 || newRect.height <= 0) return;
        const dx = oldRect.left - newRect.left;
        const dy = oldRect.top - newRect.top;
        const sx = oldRect.width / newRect.width;
        const sy = oldRect.height / newRect.height;
        const baseTransform = el.dataset && el.dataset.baseTransform !== undefined ? el.dataset.baseTransform : (el.style.transform || '');
        if (el.dataset) el.dataset.baseTransform = baseTransform;
        el.style.transformOrigin = 'top left';
        el.style.transition = 'none';
        el.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})${baseTransform ? ' ' + baseTransform : ''}`;
        morphEls.push(el);
      });
      if (morphEls.length) {
        if (sl.sec) void sl.sec.offsetWidth;
        morphEls.forEach((el) => {
          el.style.transition = 'transform 550ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease';
          el.style.transform = (el.dataset && el.dataset.baseTransform) ? el.dataset.baseTransform : '';
        });
        setManagedTimeout(() => {
          morphEls.forEach((el) => {
            if (!el || !el.style) return;
            el.style.transition = '';
            el.style.transformOrigin = '';
            el.style.transform = (el.dataset && el.dataset.baseTransform) ? el.dataset.baseTransform : '';
          });
        }, 580);
      }
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        if (sl.sec && sl.sec.classList) sl.sec.classList.remove('step-snap');
      });
    } else if (sl.sec && sl.sec.classList) {
      sl.sec.classList.remove('step-snap');
    }

    curT = ti; curR = ri;
    ready = true;
    sl.animUntil = performance.now() + 1600;
    if (sl.onShow) {
      const cleanup = sl.onShow(sl.sec);
      if (typeof cleanup === 'function') sl._cleanup = cleanup;
    }
    activateSlideMedia(sl.sec);
    updateChrome();
    renderAnnotations();
    if (presModeOpen) renderPresenterMode();
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'go', t: curT, r: curR, step: curStep, sender: syncId }); } catch (_) {}
    }
    pushRemoteState();
    setManagedTimeout(() => {
      if (TOPICS[curT] && TOPICS[curT].slides[curR] === sl) fitSlide(sl);
    }, opts.fitDelay);
  }

  const findVisibleRow = (ti, fromRi = 0, dir = 1) => {
    const tp = TOPICS[ti];
    if (!tp || !tp.slides.length) return -1;
    for (let r = fromRi; r >= 0 && r < tp.slides.length; r += dir) {
      if (!tp.slides[r].hidden) return r;
    }
    return -1;
  };

  const nextTopic = () => {
    if (curStep < maxStep) { setStep(curStep + 1); return; }
    for (let ti = curT + 1; ti < TOPICS.length; ti++) {
      const ri = findVisibleRow(ti, 0, 1);
      if (ri !== -1) { go(ti, ri, 'R'); return; }
    }
    if (curT + 1 < TOPICS.length) go(curT + 1, 0, 'R');
  };
  const prevTopic = () => {
    if (curStep > 0) { setStep(curStep - 1); return; }
    for (let ti = curT - 1; ti >= 0; ti--) {
      const ri = findVisibleRow(ti, 0, 1);
      if (ri !== -1) { go(ti, ri, 'L', false, 'end'); return; }
    }
    if (curT > 0) go(curT - 1, 0, 'L', false, 'end');
  };
  const detailDown = () => {
    if (curStep < maxStep) { setStep(curStep + 1); return; }
    const ri = findVisibleRow(curT, curR + 1, 1);
    if (ri !== -1) go(curT, ri, 'D');
  };
  const detailUp = () => {
    if (curStep > 0) { setStep(curStep - 1); return; }
    const ri = findVisibleRow(curT, curR - 1, -1);
    if (ri !== -1) go(curT, ri, 'U', false, 'end');
  };

  function isTypingTarget(e) {
    const tgt = e && e.target;
    const tag = tgt && tgt.tagName ? String(tgt.tagName).toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(tgt && tgt.isContentEditable);
  }

  function clearCursorIdle() {
    if (cursorIdleTimer != null) {
      clearTimeout(cursorIdleTimer);
      timers.delete(cursorIdleTimer);
      cursorIdleTimer = null;
    }
    if (rootEl && rootEl.classList) rootEl.classList.remove('show-cursor-hidden');
  }

  function resetCursorIdle() {
    clearCursorIdle();
    jumpTimer = null;
    const menuIsOpen = Boolean(chrome.menu && chrome.menu.classList && chrome.menu.classList.contains('open'));
    if (!mounted || !fullscreenMode || drawMode || blackoutMode || menuIsOpen) return;
    cursorIdleTimer = setManagedTimeout(() => {
      cursorIdleTimer = null;
      if (mounted && fullscreenMode && !drawMode && !blackoutMode && rootEl && rootEl.classList) {
        rootEl.classList.add('show-cursor-hidden');
      }
    }, 2500);
  }

  function applyFullscreenClass(on) {
    fullscreenMode = Boolean(on);
    if (rootEl && rootEl.classList) rootEl.classList.toggle('show-fullscreen', fullscreenMode);
    if (chrome.fsBtn && chrome.fsBtn.classList) chrome.fsBtn.classList.toggle('on', fullscreenMode);
    if (fullscreenMode) {
      closeMenu();
      resetCursorIdle();
    } else {
      clearCursorIdle();
    jumpTimer = null;
    }
    if (mounted) {
      refitAll();
      scheduleRefit();
    }
  }

  function setFullscreen(enable, useBrowserFs = true) {
    const targetOn = Boolean(enable);
    applyFullscreenClass(targetOn);
    if (!useBrowserFs || typeof document === 'undefined') return fullscreenMode;
    if (targetOn) {
      fsCancelledWhilePending = false;
      if (!document.fullscreenElement) {
        try {
          const fsTarget = (rootEl && typeof rootEl.requestFullscreen === 'function')
            ? rootEl
            : document.documentElement;
          if (fsTarget && typeof fsTarget.requestFullscreen === 'function') {
            fsRequestInFlight = true;
            const p = fsTarget.requestFullscreen();
            if (p && typeof p.then === 'function') {
              p.then(() => {
                fsRequestInFlight = false;
                if (!fullscreenMode && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
                  try { document.exitFullscreen().catch?.(() => {}); } catch (_) {}
                }
              }).catch(() => {
                fsRequestInFlight = false;
              });
            } else {
              fsRequestInFlight = false;
            }
          }
        } catch (_) {
          fsRequestInFlight = false;
        }
      }
    } else if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      fsCancelledWhilePending = false;
      fsRequestInFlight = false;
      try {
        const p = document.exitFullscreen();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    } else if (fsRequestInFlight) {
      fsCancelledWhilePending = true;
    }
    return fullscreenMode;
  }

  function toggleFullscreen() {
    const currentlyFs = fullscreenMode || (typeof document !== 'undefined' && Boolean(document.fullscreenElement));
    return setFullscreen(!currentlyFs, true);
  }

  function getFlatSlides() {
    const list = [];
    TOPICS.forEach((t, ti) => {
      (t.slides || []).forEach((sl, ri) => list.push({ ti, ri, sl }));
    });
    return list;
  }

  function stepGlobal(delta) {
    if (delta > 0 && curStep < maxStep) { setStep(curStep + 1); return; }
    if (delta < 0 && curStep > 0) { setStep(curStep - 1); return; }
    const flat = getFlatSlides();
    if (!flat.length) return;
    const idx = flat.findIndex((x) => x.ti === curT && x.ri === curR);
    const stepDir = delta < 0 ? -1 : 1;
    let nextIdx = (idx === -1 ? 0 : idx) + stepDir;
    while (nextIdx >= 0 && nextIdx < flat.length && flat[nextIdx].sl && flat[nextIdx].sl.hidden) {
      nextIdx += stepDir;
    }
    if (nextIdx < 0 || nextIdx >= flat.length) {
      const anyVisible = flat.some((x) => x.sl && !x.sl.hidden);
      if (anyVisible) return;
      nextIdx = Math.max(0, Math.min(flat.length - 1, (idx === -1 ? 0 : idx) + delta));
    }
    if (nextIdx === idx) return;
    const item = flat[nextIdx];
    if (item) {
      const d = item.ti !== curT ? (item.ti > curT ? 'R' : 'L') : (item.ri > curR ? 'D' : 'U');
      go(item.ti, item.ri, d, false, delta < 0 ? 'end' : 0);
    }
  }

  function formatPresTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function getTargetDurationSec() {
    const masterMin = Number(opts.master && opts.master.targetDurationMin) || 0;
    if (masterMin > 0) return Math.round(masterMin * 60);
    const topicSumMin = TOPICS.reduce((a, t) => a + (Number(t.durationMin) || 0), 0);
    return topicSumMin > 0 ? Math.round(topicSumMin * 60) : 0;
  }

  function updatePresenterTimerDom() {
    if (chrome.presTimer) chrome.presTimer.textContent = formatPresTimer(presSeconds);
    if (chrome.presClock) {
      chrome.presClock.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    }
    if (chrome.presTimerToggle) {
      chrome.presTimerToggle.textContent = presTimerRunning ? '\u23F8 Pause' : '\u25B6 Start';
    }
    if (chrome.presPacing) {
      const targetSec = getTargetDurationSec();
      if (targetSec > 0) {
        const ratio = presSeconds / targetSec;
        const targetMinTxt = (targetSec / 60).toFixed(targetSec % 60 === 0 ? 0 : 1).replace('.', ',');
        const stateCls = ratio > 1 ? 'over' : (ratio >= 0.85 ? 'warn' : 'ok');
        chrome.presPacing.style.display = 'inline-flex';
        chrome.presPacing.classList.remove('ok', 'warn', 'over');
        chrome.presPacing.classList.add(stateCls);
        chrome.presPacing.textContent = stateCls === 'over'
          ? ('\u26A0 Ziel ' + targetMinTxt + ' Min \u00FCberschritten')
          : ('Ziel: ' + targetMinTxt + ' Min');
      } else {
        chrome.presPacing.style.display = 'none';
      }
    }
  }

  function fitStagePreviewWrap(stageEl) {
    if (!stageEl || typeof stageEl.querySelector !== 'function') return;
    const wrap = stageEl.querySelector('.pm-scale-wrap');
    if (!wrap || !stageEl.clientWidth || !stageEl.clientHeight) return;
    const sc = Math.min(stageEl.clientWidth / 1280, stageEl.clientHeight / 720) * 0.96;
    wrap.style.transform = 'scale(' + Math.max(0.1, sc).toFixed(4) + ')';
  }

  function mountScaledClone(stageEl, sl, fallbackScale) {
    if (!stageEl) return;
    stageEl.innerHTML = '';
    if (!sl) return;
    if (!sl.built) buildSlide(sl);
    if (!sl.sec || typeof sl.sec.cloneNode !== 'function') {
      stageEl.textContent = sl.title || '';
      return;
    }
    const wrap = document.createElement('div');
    wrap.classList.add('pm-scale-wrap');
    if (fallbackScale) wrap.style.transform = 'scale(' + fallbackScale + ')';
    const clone = sl.sec.cloneNode(true);
    FROM_CLASSES.forEach((c) => clone.classList.remove(c));
    clone.classList.remove('anim');
    clone.classList.add('active');
    if (typeof clone.querySelectorAll === 'function') {
      clone.querySelectorAll('.detail-hint').forEach((n) => n.remove?.());
    }
    wrap.appendChild(clone);
    stageEl.appendChild(wrap);
    fitStagePreviewWrap(stageEl);
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => fitStagePreviewWrap(stageEl));
    }
  }

  function renderPresenterMode() {
    if (!presModeOpen || !chrome.presMode) return;
    const flat = getFlatSlides();
    const total = flat.length;
    const curPos = Math.max(0, flat.findIndex((x) => x.ti === curT && x.ri === curR));
    const curItem = flat[curPos] || null;
    const nextItem = flat[curPos + 1] || null;

    if (chrome.presPos && TOPICS[curT]) {
      let posTxt = 'Thema ' + (curT + 1) + '/' + TOPICS.length + ' \u00B7 Folie ' + (curPos + 1) + '/' + Math.max(total, 1);
      if (maxStep > 0) posTxt += ' \u00B7 Schritt ' + curStep + '/' + maxStep;
      chrome.presPos.textContent = posTxt;
    }
    if (chrome.presSpeakerBar) {
      const curSp = curItem ? resolveSlideSpeaker(TOPICS[curItem.ti], curItem.sl) : { name: '', color: '' };
      let nextSwitch = null;
      for (let k = curPos + 1; k < flat.length; k++) {
        const spK = resolveSlideSpeaker(TOPICS[flat[k].ti], flat[k].sl);
        if (spK.name && spK.name !== curSp.name) {
          nextSwitch = { name: spK.name, slidesAhead: k - curPos };
          break;
        }
      }
      if (curSp.name || nextSwitch) {
        chrome.presSpeakerBar.style.display = 'inline-flex';
        chrome.presSpeakerBar.classList.toggle('pm-handoff-soon', Boolean(nextSwitch && nextSwitch.slidesAhead === 1));
        const parts = [];
        if (curSp.name) parts.push('\uD83D\uDC64 ' + curSp.name);
        if (nextSwitch) {
          parts.push(nextSwitch.slidesAhead === 1
            ? ('\u26A1 \u00DCbergabe an ' + nextSwitch.name + ' auf n\u00E4chster Folie')
            : ('\u2192 ' + nextSwitch.name + ' in ' + nextSwitch.slidesAhead + ' Folien'));
        }
        chrome.presSpeakerBar.textContent = parts.join(' \u00B7 ');
      } else {
        chrome.presSpeakerBar.style.display = 'none';
        chrome.presSpeakerBar.textContent = '';
      }
    }
    if (chrome.presCurTitle) {
      chrome.presCurTitle.textContent = curItem
        ? 'Aktuelle Folie (' + (curPos + 1) + '/' + total + '): ' + (curItem.sl.title || 'Ohne Titel')
        : 'Keine Folie';
    }
    mountScaledClone(chrome.presCurStage, curItem ? curItem.sl : null);
    if (chrome.presCurStage && chrome.presPmAnnotLayer) {
      chrome.presCurStage.appendChild(chrome.presPmAnnotLayer);
    }
    if (chrome.presCurStage && chrome.presPmLaserDot) {
      chrome.presCurStage.appendChild(chrome.presPmLaserDot);
    }
    renderAnnotations();

    if (chrome.presNextLabel) {
      if (maxStep > 0 && curStep < maxStep) {
        const hint = curItem ? getNextStepHint(curItem.sl, curStep + 1) : '';
        chrome.presNextLabel.textContent = 'N\u00E4chster Klick: Schritt ' + (curStep + 1) + '/' + maxStep + (hint ? ' \u00B7 ' + hint : '');
      } else {
        chrome.presNextLabel.textContent = nextItem
          ? 'N\u00E4chste Folie: ' + (nextItem.sl.title || 'Ohne Titel')
          : 'N\u00E4chste Folie: Ende der Pr\u00E4sentation';
      }
    }
    if (nextItem) {
      mountScaledClone(chrome.presNextStage, nextItem.sl);
      if (chrome.presNextCard) chrome.presNextCard.style.cursor = 'pointer';
    } else if (chrome.presNextStage) {
      chrome.presNextStage.innerHTML = '<div style="padding:16px;color:#64748b;font-size:12px;text-align:center">Letzte Folie erreicht</div>';
      if (chrome.presNextCard) chrome.presNextCard.style.cursor = 'default';
    }

    if (chrome.presModeNotes) {
      chrome.presModeNotes.style.fontSize = presModeFontSize + 'px';
      const rawNotes = curItem && curItem.sl && typeof curItem.sl.notes === 'string'
        ? curItem.sl.notes.trim()
        : '';
      if (rawNotes) {
        chrome.presModeNotes.classList.remove('empty');
        chrome.presModeNotes.innerHTML = renderNotesMarkdown(rawNotes);
      } else {
        chrome.presModeNotes.classList.add('empty');
        chrome.presModeNotes.textContent = 'Keine Sprechernotizen f\u00FCr diese Folie hinterlegt.';
      }
    }
    updatePresenterTimerDom();
  }

  function setPresenter(open) {
    if (!mounted || !chrome.presMode) return false;
    presModeOpen = Boolean(open);
    chrome.presMode.classList.toggle('open', presModeOpen);
    if (chrome.presBtn && chrome.presBtn.classList) chrome.presBtn.classList.toggle('on', presModeOpen);
    if (presModeOpen) {
      closeMenu();
      closeNotes();
      if (!presTimerRunning && presSeconds === 0) presTimerRunning = true;
      if (!presTimerId) {
        presTimerId = setInterval(() => {
          if (presTimerRunning) presSeconds += 1;
          if (presModeOpen) updatePresenterTimerDom();
          if (presTimerRunning) pushRemoteState();
        }, 1000);
      }
      renderPresenterMode();
    } else if (presTimerId) {
      clearInterval(presTimerId);
      presTimerId = null;
    }
    return presModeOpen;
  }

  function togglePresenter() {
    return setPresenter(!presModeOpen);
  }

  function openAudienceWindow() {
    if (typeof window === 'undefined' || typeof window.open !== 'function') return;
    try {
      const idx = globalIdx();
      const base = (window.location && window.location.origin && window.location.origin !== 'null')
        ? (window.location.origin + (window.location.pathname || '/'))
        : (window.location ? window.location.href.split('?')[0] : '/');
      window.open(base + '?s=' + idx + '&fs=1&sync=1', 'showkit_audience', 'noopener');
    } catch (_) {}
  }

  let presNotesFontSize = 15;
  function closeNotes() {
    if (chrome.presNotes) chrome.presNotes.classList.remove('open');
    if (chrome.notesBtn) chrome.notesBtn.classList.remove('on');
  }
  function toggleNotes() {
    if (!chrome.presNotes) return;
    const next = !chrome.presNotes.classList.contains('open');
    chrome.presNotes.classList.toggle('open', next);
    if (chrome.notesBtn) chrome.notesBtn.classList.toggle('on', next);
  }

  const slideKey = (ti = curT, ri = curR) => ti + ':' + ri;

  function pointsToPathD(pts) {
    if (!pts || !pts.length) return '';
    if (pts.length === 1) return 'M ' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1) + ' l 0.1 0.1';
    return 'M ' + pts.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join(' L ');
  }

  function renderAnnotationsToLayer(layer, strokes) {
    if (!layer) return;
    layer.innerHTML = '';
    if (Array.isArray(layer.children)) layer.children.length = 0;
    if (!strokes || !strokes.length) return;
    strokes.forEach((st) => {
      const p = (typeof document.createElementNS === 'function')
        ? document.createElementNS('http://www.w3.org/2000/svg', 'path')
        : document.createElement('path');
      if (typeof p.setAttribute === 'function') {
        p.setAttribute('d', pointsToPathD(st.pts));
        p.setAttribute('stroke', st.color || '#ef4444');
        p.setAttribute('stroke-width', String(st.width || 5));
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
      }
      layer.appendChild(p);
    });
  }

  function renderAnnotations() {
    const saved = slideStrokes.get(slideKey()) || [];
    const list = activeStroke ? saved.concat([activeStroke]) : saved;
    renderAnnotationsToLayer(chrome.presAnnotLayer, list);
    if (presModeOpen && chrome.presPmAnnotLayer) {
      renderAnnotationsToLayer(chrome.presPmAnnotLayer, list);
    }
  }

  function updateLaserPosition(xPct, yPct, active, skipBroadcast = false) {
    const x = Math.max(0, Math.min(100, Number(xPct) || 0));
    const y = Math.max(0, Math.min(100, Number(yPct) || 0));
    const on = Boolean(active);
    [chrome.presLaserDot, chrome.presPmLaserDot].forEach((dot) => {
      if (!dot) return;
      dot.style.left = x.toFixed(2) + '%';
      dot.style.top = y.toFixed(2) + '%';
      if (dot.classList) dot.classList.toggle('active', on);
    });
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'laser', active: on, xPct: x, yPct: y, sender: syncId }); } catch (_) {}
    }
  }

  function setLaserMode(on, skipBroadcast = false) {
    laserMode = Boolean(on);
    if (laserMode && drawMode) setDrawMode(false);
    if (rootEl && rootEl.classList) rootEl.classList.toggle('show-laser', laserMode);
    if (chrome.pmLaserBtn && chrome.pmLaserBtn.classList) chrome.pmLaserBtn.classList.toggle('on', laserMode);
    if (!laserMode) updateLaserPosition(0, 0, false, skipBroadcast);
    return laserMode;
  }

  function setDrawColor(color) {
    if (!color) return;
    drawColor = String(color);
    if (chrome.presAnnotBar && chrome.presAnnotBar.children) {
      Array.from(chrome.presAnnotBar.children).forEach((el) => {
        if (el.dataset && el.dataset.penColor && el.classList) {
          el.classList.toggle('on', el.dataset.penColor === drawColor);
        }
      });
    }
  }

  function setDrawMode(on) {
    drawMode = Boolean(on);
    if (drawMode && laserMode) setLaserMode(false);
    if (!drawMode) activeStroke = null;
    if (rootEl && rootEl.classList) rootEl.classList.toggle('show-draw', drawMode);
    if (chrome.drawBtn && chrome.drawBtn.classList) chrome.drawBtn.classList.toggle('on', drawMode);
    if (chrome.pmDrawBtn && chrome.pmDrawBtn.classList) chrome.pmDrawBtn.classList.toggle('on', drawMode);
    if (chrome.presAnnotBar && chrome.presAnnotBar.classList) chrome.presAnnotBar.classList.toggle('open', drawMode);
    if (drawMode) clearCursorIdle(); else resetCursorIdle();
    return drawMode;
  }

  function clearFocusDomIn(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return;
    container.querySelectorAll('.focus-container-active, .focus-hit, .focus-dim').forEach((el) => {
      if (el.classList) el.classList.remove('focus-container-active', 'focus-hit', 'focus-dim');
    });
  }

  function resolveFocusTarget(clickedEl, slideRoot) {
    if (!clickedEl || !slideRoot || typeof clickedEl.closest !== 'function') return null;
    if (clickedEl.closest('#topbar, #nav, #presAnnotBar, #presFocusBar, button:not([data-series-toggle]), input, textarea, select')) return null;

    const chartMark = clickedEl.closest('[data-series-toggle], [data-series-idx], .donut-seg, .hrect, .bar, .cbar, .xy-pt');
    if (chartMark && slideRoot.contains(chartMark)) {
      const chartBox = chartMark.closest('.chart-wrap-interactive') || chartMark.closest('.mod-chart') || chartMark.closest('svg.chart');
      if (chartBox && slideRoot.contains(chartBox)) {
        const allCharts = [...slideRoot.querySelectorAll('.mod-chart, .chart-wrap-interactive')];
        const fallbackCharts = allCharts.length ? allCharts : [...slideRoot.querySelectorAll('svg.chart')];
        const groupIdx = Math.max(0, fallbackCharts.indexOf(chartBox));
        const seriesNodes = [...chartBox.querySelectorAll('[data-series-idx]')];
        const distinctSeries = new Set(seriesNodes.map((n) => n.getAttribute('data-series-idx')));
        const legIdx = chartMark.getAttribute('data-series-toggle');
        const serIdx = chartMark.getAttribute('data-series-idx');
        if (legIdx != null || (distinctSeries.size > 1 && serIdx != null)) {
          return { groupKind: 'chart-series', groupIdx, itemKey: String(legIdx ?? serIdx) };
        }
        const ptIdx = chartMark.getAttribute('data-pt-idx');
        if (ptIdx != null) {
          return { groupKind: 'chart-pt', groupIdx, itemKey: String(ptIdx) };
        }
        const marks = [...chartBox.querySelectorAll('.donut-seg, .hrect, .bar, .cbar, .xy-pt')];
        const mIdx = marks.indexOf(chartMark);
        if (mIdx >= 0) return { groupKind: 'chart-pt', groupIdx, itemKey: String(mIdx) };
      }
    }

    const tr = clickedEl.closest('tbody tr') || (clickedEl.closest('tr') && !clickedEl.closest('thead') ? clickedEl.closest('tr') : null);
    if (tr && slideRoot.contains(tr)) {
      const table = tr.closest('table');
      if (table && slideRoot.contains(table)) {
        const tables = [...slideRoot.querySelectorAll('table')];
        const groupIdx = Math.max(0, tables.indexOf(table));
        const rows = [...table.querySelectorAll('tbody tr')];
        const fallbackRows = rows.length ? rows : [...table.querySelectorAll('tr')].filter((r) => !r.closest('thead'));
        const rowIdx = fallbackRows.indexOf(tr);
        if (rowIdx >= 0) return { groupKind: 'table-row', groupIdx, itemKey: String(rowIdx) };
      }
    }

    const li = clickedEl.closest('ul > li, ol > li');
    if (li && slideRoot.contains(li)) {
      const list = li.parentElement;
      if (list && slideRoot.contains(list)) {
        const lists = [...slideRoot.querySelectorAll('ul, ol')];
        const groupIdx = Math.max(0, lists.indexOf(list));
        const items = [...list.children].filter((c) => c.tagName === 'LI');
        const liIdx = items.indexOf(li);
        if (liIdx >= 0) return { groupKind: 'list-item', groupIdx, itemKey: String(liIdx) };
      }
    }

    const FOCUS_CARD_SEL = '.card, .mod-pillar-card, .mod-pillars-col, .mod-tl-step, .mod-tl-item, .mod-matrix-cell, .mod-matrix-quad, .mod-pricing-tier, .mod-pricing-card, .mod-compare-col, .mod-tag-chip, .mod-agenda-item';
    const isFocusCardEl = (c) => Boolean(c && c.classList && (
      c.classList.contains('card') || c.classList.contains('mod-pillar-card') || c.classList.contains('mod-pillars-col')
      || c.classList.contains('mod-tl-step') || c.classList.contains('mod-tl-item')
      || c.classList.contains('mod-matrix-cell') || c.classList.contains('mod-matrix-quad')
      || c.classList.contains('mod-pricing-tier') || c.classList.contains('mod-pricing-card')
      || c.classList.contains('mod-compare-col') || c.classList.contains('mod-tag-chip')
      || c.classList.contains('mod-agenda-item')
    ));
    const card = clickedEl.closest(FOCUS_CARD_SEL);
    if (card && slideRoot.contains(card) && card.parentElement) {
      const parent = card.parentElement;
      const siblings = [...parent.children].filter(isFocusCardEl);
      if (siblings.length >= 2) {
        const allParents = [...new Set([...slideRoot.querySelectorAll(FOCUS_CARD_SEL)].map((c) => c.parentElement).filter(Boolean))];
        const groupIdx = Math.max(0, allParents.indexOf(parent));
        const cardIdx = siblings.indexOf(card);
        if (cardIdx >= 0) return { groupKind: 'card-item', groupIdx, itemKey: String(cardIdx) };
      }
    }

    const modBlock = clickedEl.closest('.wysiwyg-module-runtime') || clickedEl.closest('.slide-body > *');
    if (modBlock && slideRoot.contains(modBlock) && modBlock.parentElement) {
      const siblings = [...modBlock.parentElement.children];
      if (siblings.length >= 2) {
        const idx = siblings.indexOf(modBlock);
        if (idx >= 0) return { groupKind: 'module-block', groupIdx: 0, itemKey: String(idx) };
      }
    }
    return null;
  }

  function applyFocusStateToContainer(slideRoot, state) {
    clearFocusDomIn(slideRoot);
    if (!slideRoot || !state || !Array.isArray(state.keys) || !state.keys.length) return;
    const keySet = new Set(state.keys.map(String));

    if (state.groupKind === 'chart-series' || state.groupKind === 'chart-pt') {
      const allCharts = [...slideRoot.querySelectorAll('.mod-chart, .chart-wrap-interactive')];
      const charts = allCharts.length ? allCharts : [...slideRoot.querySelectorAll('svg.chart')];
      const box = charts[state.groupIdx];
      if (!box) return;
      box.classList.add('focus-container-active');
      if (state.groupKind === 'chart-series') {
        box.querySelectorAll('[data-series-idx]').forEach((el) => {
          const k = String(el.getAttribute('data-series-idx'));
          el.classList.add(keySet.has(k) ? 'focus-hit' : 'focus-dim');
        });
        box.querySelectorAll('[data-series-toggle]').forEach((el) => {
          const k = String(el.getAttribute('data-series-toggle'));
          el.classList.add(keySet.has(k) ? 'focus-hit' : 'focus-dim');
        });
      } else {
        const ptNodes = [...box.querySelectorAll('[data-pt-idx]')];
        if (ptNodes.length) {
          ptNodes.forEach((el) => {
            const k = String(el.getAttribute('data-pt-idx'));
            el.classList.add(keySet.has(k) ? 'focus-hit' : 'focus-dim');
          });
        } else {
          box.querySelectorAll('.donut-seg, .hrect, .bar, .cbar, .xy-pt').forEach((el, idx) => {
            el.classList.add(keySet.has(String(idx)) ? 'focus-hit' : 'focus-dim');
          });
        }
      }
      return;
    }

    if (state.groupKind === 'table-row') {
      const table = slideRoot.querySelectorAll('table')[state.groupIdx];
      if (!table) return;
      table.classList.add('focus-container-active');
      const rows = [...table.querySelectorAll('tbody tr')];
      const fallbackRows = rows.length ? rows : [...table.querySelectorAll('tr')].filter((r) => !r.closest('thead'));
      fallbackRows.forEach((tr, idx) => tr.classList.add(keySet.has(String(idx)) ? 'focus-hit' : 'focus-dim'));
      return;
    }

    if (state.groupKind === 'list-item') {
      const list = slideRoot.querySelectorAll('ul, ol')[state.groupIdx];
      if (!list) return;
      list.classList.add('focus-container-active');
      const items = [...list.children].filter((c) => c.tagName === 'LI');
      items.forEach((li, idx) => li.classList.add(keySet.has(String(idx)) ? 'focus-hit' : 'focus-dim'));
      return;
    }

    if (state.groupKind === 'card-item') {
      const FOCUS_CARD_SEL = '.card, .mod-pillar-card, .mod-pillars-col, .mod-tl-step, .mod-tl-item, .mod-matrix-cell, .mod-matrix-quad, .mod-pricing-tier, .mod-pricing-card, .mod-compare-col, .mod-tag-chip, .mod-agenda-item';
      const isFocusCardEl = (c) => Boolean(c && c.classList && (
        c.classList.contains('card') || c.classList.contains('mod-pillar-card') || c.classList.contains('mod-pillars-col')
        || c.classList.contains('mod-tl-step') || c.classList.contains('mod-tl-item')
        || c.classList.contains('mod-matrix-cell') || c.classList.contains('mod-matrix-quad')
        || c.classList.contains('mod-pricing-tier') || c.classList.contains('mod-pricing-card')
        || c.classList.contains('mod-compare-col') || c.classList.contains('mod-tag-chip')
        || c.classList.contains('mod-agenda-item')
      ));
      const allParents = [...new Set([...slideRoot.querySelectorAll(FOCUS_CARD_SEL)].map((c) => c.parentElement).filter(Boolean))];
      const parent = allParents[state.groupIdx];
      if (!parent) return;
      parent.classList.add('focus-container-active');
      const siblings = [...parent.children].filter(isFocusCardEl);
      siblings.forEach((c, idx) => c.classList.add(keySet.has(String(idx)) ? 'focus-hit' : 'focus-dim'));
      return;
    }

    if (state.groupKind === 'module-block') {
      const container = slideRoot.querySelector('.wysiwyg-stage-runtime') || slideRoot.querySelector('.slide-body');
      if (!container) return;
      container.classList.add('focus-container-active');
      [...container.children].forEach((c, idx) => c.classList.add(keySet.has(String(idx)) ? 'focus-hit' : 'focus-dim'));
    }
  }

  function applyActiveFocus(skipBroadcast = false) {
    const activeSlide = deckEl && typeof deckEl.querySelector === 'function'
      ? deckEl.querySelector('.slide.active')
      : null;
    if (activeSlide) applyFocusStateToContainer(activeSlide, activeFocusState);
    if (presModeOpen && chrome.presCurStage && typeof chrome.presCurStage.querySelector === 'function') {
      const pmSlide = chrome.presCurStage.querySelector('.slide') || chrome.presCurStage;
      applyFocusStateToContainer(pmSlide, activeFocusState);
    }
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'focus', active: focusMode, state: activeFocusState, sender: syncId }); } catch (_) {}
    }
  }

  function clearFocus(skipBroadcast = false) {
    activeFocusState = null;
    applyActiveFocus(skipBroadcast);
  }

  function setFocusMode(on, skipBroadcast = false) {
    focusMode = Boolean(on);
    if (focusMode && drawMode) setDrawMode(false);
    if (focusMode && laserMode) setLaserMode(false, skipBroadcast);
    if (rootEl && rootEl.classList) rootEl.classList.toggle('show-focus', focusMode);
    if (chrome.focusBtn && chrome.focusBtn.classList) chrome.focusBtn.classList.toggle('on', focusMode);
    if (chrome.pmFocusBtn && chrome.pmFocusBtn.classList) chrome.pmFocusBtn.classList.toggle('on', focusMode);
    if (chrome.presFocusBar && chrome.presFocusBar.classList) chrome.presFocusBar.classList.toggle('open', focusMode);
    if (!focusMode) {
      activeFocusState = null;
      applyActiveFocus(skipBroadcast);
      resetCursorIdle();
    } else {
      clearCursorIdle();
      if (!skipBroadcast && bc) {
        try { bc.postMessage({ type: 'focus', active: true, state: activeFocusState, sender: syncId }); } catch (_) {}
      }
    }
    return focusMode;
  }

  function clearAnnotations(skipBroadcast = false) {
    const key = slideKey();
    slideStrokes.delete(key);
    activeStroke = null;
    renderAnnotations();
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'draw-clear', key, sender: syncId }); } catch (_) {}
    }
  }

  function buildRemoteStatePayload() {
    const flat = getFlatSlides();
    const curTopic = TOPICS[curT] || null;
    const curSlide = curTopic && curTopic.slides ? curTopic.slides[curR] : null;
    const rawNotes = curSlide && typeof curSlide.notes === 'string' ? curSlide.notes.trim() : '';
    return {
      t: curT,
      r: curR,
      step: curStep,
      maxStep,
      slideNumber: globalIdx() + 1,
      totalSlides: Math.max(1, flat.length),
      slideTitle: curSlide && curSlide.title ? curSlide.title : '',
      topicTitle: curTopic && (curTopic.name || curTopic.title) ? (curTopic.name || curTopic.title) : '',
      notes: rawNotes,
      blackout: blackoutMode,
      timerSeconds: presSeconds,
      timerRunning: presTimerRunning
    };
  }

  function pushRemoteState() {
    if (!mounted || !isRemoteEnabled() || isSyncAudienceWindow() || typeof fetch !== 'function') return;
    try {
      fetch('/__remote-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildRemoteStatePayload())
      }).catch(() => {});
    } catch (_) {}
  }

  function updateRemotePhonesBadge() {
    if (!chrome.remotePhonesVal) return;
    chrome.remotePhonesVal.textContent = remoteConnectedPhones === 1
      ? '1 Ger\u00E4t verbunden'
      : remoteConnectedPhones + ' Ger\u00E4te verbunden';
  }

  function openRemoteModal() {
    if (!chrome.remoteModal) return false;
    remoteModalOpen = true;
    chrome.remoteModal.classList.add('open');
    if (chrome.remoteBtn && chrome.remoteBtn.classList) chrome.remoteBtn.classList.add('on');
    if (chrome.pmRemoteBtn && chrome.pmRemoteBtn.classList) chrome.pmRemoteBtn.classList.add('on');
    if (typeof fetch === 'function') {
      fetch('/__remote-info')
        .then((r) => (r.ok ? r.json() : null))
        .then((info) => {
          if (!info || !mounted) return;
          if (chrome.remoteQrWrap && info.qrSvg) chrome.remoteQrWrap.innerHTML = info.qrSvg;
          if (chrome.remotePinVal && info.pin) chrome.remotePinVal.textContent = info.pin;
          if (chrome.remoteUrlVal && info.url) chrome.remoteUrlVal.textContent = info.url;
          if (typeof info.connectedPhones === 'number') {
            remoteConnectedPhones = info.connectedPhones;
            updateRemotePhonesBadge();
          }
        })
        .catch(() => {});
    }
    return true;
  }

  function closeRemoteModal() {
    if (!chrome.remoteModal) return;
    remoteModalOpen = false;
    chrome.remoteModal.classList.remove('open');
    if (chrome.remoteBtn && chrome.remoteBtn.classList) chrome.remoteBtn.classList.remove('on');
    if (chrome.pmRemoteBtn && chrome.pmRemoteBtn.classList) chrome.pmRemoteBtn.classList.remove('on');
  }

  function toggleRemoteModal() {
    if (!chrome.remoteModal) return false;
    if (remoteModalOpen) closeRemoteModal(); else openRemoteModal();
    return remoteModalOpen;
  }

  function syncRemoteTimerLoop() {
    if (presTimerRunning && !presTimerId && !remoteTimerTickId) {
      remoteTimerTickId = setInterval(() => {
        if (!presTimerRunning || !mounted) return;
        if (!presTimerId) {
          presSeconds += 1;
          updatePresenterTimerDom();
          pushRemoteState();
        }
      }, 1000);
    } else if (!presTimerRunning && remoteTimerTickId) {
      clearInterval(remoteTimerTickId);
      remoteTimerTickId = null;
    }
  }

  function handleRemoteCommand(cmd) {
    if (!mounted || !cmd || typeof cmd !== 'object') return false;
    switch (cmd.type) {
      case 'next':
        stepGlobal(1);
        return true;
      case 'prev':
        stepGlobal(-1);
        return true;
      case 'stepNext':
        detailDown();
        return true;
      case 'stepPrev':
        detailUp();
        return true;
      case 'blackout':
        setBlackout(!blackoutMode);
        return true;
      case 'blackout-on':
        setBlackout(true);
        return true;
      case 'blackout-off':
        setBlackout(false);
        return true;
      case 'laser':
        updateLaserPosition(Number(cmd.xPct) || 0, Number(cmd.yPct) || 0, cmd.active !== false);
        return true;
      case 'laser-off':
        updateLaserPosition(0, 0, false);
        return true;
      case 'timer-toggle':
        presTimerRunning = !presTimerRunning;
        updatePresenterTimerDom();
        syncRemoteTimerLoop();
        pushRemoteState();
        return true;
      case 'timer-reset':
        presSeconds = 0;
        presTimerRunning = false;
        updatePresenterTimerDom();
        syncRemoteTimerLoop();
        pushRemoteState();
        return true;
      case 'go':
        go(Number(cmd.t) || 0, Number(cmd.r) || 0, undefined, false, Number(cmd.step) || 0);
        return true;
      case 'ping':
        pushRemoteState();
        return true;
      default:
        return false;
    }
  }

  function setBlackout(on, skipBroadcast = false) {
    blackoutMode = Boolean(on);
    if (chrome.presBlackout && chrome.presBlackout.classList) chrome.presBlackout.classList.toggle('active', blackoutMode);
    if (chrome.pmBlackoutBtn && chrome.pmBlackoutBtn.classList) chrome.pmBlackoutBtn.classList.toggle('on', blackoutMode);
    if (blackoutMode) clearCursorIdle(); else resetCursorIdle();
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'blackout', active: blackoutMode, sender: syncId }); } catch (_) {}
    }
    pushRemoteState();
    return blackoutMode;
  }

  function setMenuView(view) {
    menuView = view === 'list' ? 'list' : 'grid';
    if (chrome.menu) chrome.menu.dataset.view = menuView;
    if (chrome.menuViewGrid && chrome.menuViewGrid.classList) chrome.menuViewGrid.classList.toggle('on', menuView === 'grid');
    if (chrome.menuViewList && chrome.menuViewList.classList) chrome.menuViewList.classList.toggle('on', menuView === 'list');
    return menuView;
  }

  function renderOverviewGrid() {
    if (!chrome.menuGrid) return;
    chrome.menuGrid.innerHTML = '';
    if (Array.isArray(chrome.menuGrid.children)) chrome.menuGrid.children.length = 0;
    menuCards = [];
    let gi = 0;
    TOPICS.forEach((t, ti) => {
      (t.slides || []).forEach((sl, ri) => {
        gi += 1;
        const card = document.createElement('button');
        card.type = 'button';
        card.classList.add('pres-ov-card');
        if (ti === curT && ri === curR) card.classList.add('on');
        card.dataset.t = ti;
        card.dataset.r = ri;
        card.dataset.search = ((t.name || '') + ' ' + (sl.title || '') + ' ' + (sl.menuTitle || '')).toLowerCase();

        const thumb = document.createElement('div');
        thumb.classList.add('pres-ov-thumb');
        mountScaledClone(thumb, sl, 0.175);

        const meta = document.createElement('div');
        meta.classList.add('pres-ov-meta');
        const num = document.createElement('span');
        num.classList.add('pres-ov-num');
        num.textContent = '#' + gi;
        const topicEl = document.createElement('span');
        topicEl.classList.add('pres-ov-topic');
        topicEl.textContent = t.name;
        meta.append(num, topicEl);
        if (sl.hidden) {
          const skipBadge = document.createElement('span');
          skipBadge.classList.add('pres-ov-skip');
          skipBadge.textContent = '\u00dcbersprungen';
          skipBadge.style.cssText = 'margin-left:auto;font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(148,163,184,0.18);color:#94a3b8;';
          meta.appendChild(skipBadge);
        }

        const nameEl = document.createElement('div');
        nameEl.classList.add('pres-ov-name');
        nameEl.textContent = sl.title || sl.menuTitle || ('Folie ' + gi);

        card.append(thumb, meta, nameEl);
        chrome.menuGrid.appendChild(card);
        menuCards.push({ el: card, t: ti, r: ri, search: card.dataset.search });
      });
    });
  }

  function filterMenu(q) {
    menuSearchQuery = String(q || '').trim().toLowerCase();
    let visibleCards = 0;
    menuCards.forEach((c) => {
      const hit = !menuSearchQuery || c.search.includes(menuSearchQuery);
      c.el.style.display = hit ? '' : 'none';
      if (hit) visibleCards += 1;
    });
    const matchedTopics = new Set();
    menuItems.forEach((m) => {
      if (m.r === undefined) return;
      const tName = TOPICS[m.t] ? TOPICS[m.t].name : '';
      const txt = ((m.el.textContent || '') + ' ' + tName).toLowerCase();
      const hit = !menuSearchQuery || txt.includes(menuSearchQuery);
      m.el.style.display = hit ? '' : 'none';
      if (hit) matchedTopics.add(m.t);
    });
    menuItems.forEach((m) => {
      if (m.r !== undefined) return;
      const tHit = !menuSearchQuery || matchedTopics.has(m.t) || (m.el.textContent || '').toLowerCase().includes(menuSearchQuery);
      m.el.style.display = tHit ? '' : 'none';
    });
    if (chrome.menuEmpty) {
      chrome.menuEmpty.style.display = visibleCards === 0 ? 'block' : 'none';
    }
  }

  function openMenu() {
    if (!chrome.menu) return;
    chrome.menu.classList.add('open');
    clearCursorIdle();
    jumpTimer = null;
    renderOverviewGrid();
    setMenuView(menuView);
    filterMenu(chrome.menuSearch ? chrome.menuSearch.value : '');
    if (chrome.menuSearch && typeof chrome.menuSearch.focus === 'function') {
      chrome.menuSearch.focus();
    }
  }
  function closeMenu() {
    if (!chrome.menu) return;
    chrome.menu.classList.remove('open');
    resetCursorIdle();
  }
  function toggleMenu() {
    if (!chrome.menu) return;
    if (chrome.menu.classList.contains('open')) closeMenu(); else openMenu();
  }

  /* ------------------------------------------------------ Auto-Fit-Trigger */

  /**
   * Refittet alle gebauten Folien (ungebaute haben noch keine messbaren Elemente).
   */
  function refitAll() {
    TOPICS.forEach((t) => t.slides.forEach((sl) => { if (sl.built) fitSlide(sl); }));
  }

  /**
   * rAF-gedrosselt: sofort ein Durchlauf, ein zweiter nach 650 ms
   * (Layout braucht nach.getWindow-Resize oft zwei Anlaeufe).
   */
  function scheduleRefit() {
    if (!mounted || rafPending) return;
    rafPending = true;
    const run = () => {
      rafId = null;
      rafPending = false;
      if (!mounted) return;
      refitAll();
      setManagedTimeout(refitAll, 650);
    };
    if (typeof requestAnimationFrame === 'function') {
      rafId = requestAnimationFrame(run);
    } else {
      setManagedTimeout(run, 16);
    }
  }

  function getPointerStageRect(target) {
    if (presModeOpen && chrome.presCurStage && typeof chrome.presCurStage.getBoundingClientRect === 'function') {
      const inPm = target === chrome.presCurStage
        || target === chrome.presPmAnnotLayer
        || (typeof chrome.presCurStage.contains === 'function' && chrome.presCurStage.contains(target));
      if (inPm) return chrome.presCurStage.getBoundingClientRect();
    }
    return rootEl && typeof rootEl.getBoundingClientRect === 'function'
      ? rootEl.getBoundingClientRect()
      : { left: 0, top: 0, width: 1280, height: 720 };
  }

  function pointerToStage(e) {
    const rect = getPointerStageRect(e && e.target);
    const w = rect && rect.width > 0 ? rect.width : 1280;
    const h = rect && rect.height > 0 ? rect.height : 720;
    const xPct = Math.max(0, Math.min(100, (((Number(e.clientX) || 0) - (rect.left || 0)) / w) * 100));
    const yPct = Math.max(0, Math.min(100, (((Number(e.clientY) || 0) - (rect.top || 0)) / h) * 100));
    return { xPct, yPct, xSvg: xPct * 12.8, ySvg: yPct * 7.2 };
  }

  function finishActiveStroke() {
    if (!activeStroke) return;
    const key = slideKey();
    const arr = slideStrokes.get(key) || [];
    arr.push(activeStroke);
    slideStrokes.set(key, arr);
    const committed = activeStroke;
    activeStroke = null;
    renderAnnotations();
    if (bc) {
      try { bc.postMessage({ type: 'draw-add', key, stroke: committed, sender: syncId }); } catch (_) {}
    }
  }

  function wireTriggers() {
    let jumpBuf = '';
    const clearJump = () => {
      jumpBuf = '';
      if (jumpTimer) { clearTimeout(jumpTimer); timers.delete(jumpTimer); jumpTimer = null; }
      chrome.jumpPill.classList.remove('open');
      chrome.jumpPill.textContent = '';
    };
    const noModCheckDigit = (e) => {
      if (isTypingTarget(e) || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        jumpBuf = (jumpBuf + e.key).slice(0, 3);
        chrome.jumpPill.textContent = 'Gehe zu Folie ' + jumpBuf + ' (Enter)';
        chrome.jumpPill.classList.add('open');
        if (jumpTimer) { clearTimeout(jumpTimer); timers.delete(jumpTimer); }
        jumpTimer = setManagedTimeout(clearJump, 2500);
        return true;
      }
      return false;
    };
    on(chrome.helpOverlay, 'click', (e) => {
      if (e.target === chrome.helpOverlay || e.target.id === 'helpOverlayClose') chrome.helpOverlay.classList.remove('open');
    });
    on(chrome.spotlightOverlay, 'click', (e) => {
      if (e.target === chrome.spotlightOverlay || e.target.classList?.contains('pres-spotlight-close')) {
        chrome.spotlightOverlay.classList.remove('open');
        chrome.spotlightOverlay.innerHTML = '';
      }
    });
    on(deckEl, 'click', (e) => {
      if (!e.altKey) return;
      const target = e.target && typeof e.target.closest === 'function'
        ? e.target.closest('.chart, table, .mod-bs, .mod-diagram, .mod-matrix, .mod-formula, figure')
        : null;
      if (!target) return;
      e.preventDefault();
      e.stopPropagation();
      chrome.spotlightOverlay.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'pres-spotlight-card';
      const closeB = document.createElement('button');
      closeB.type = 'button';
      closeB.className = 'pres-spotlight-close';
      closeB.textContent = '\u2715';
      card.appendChild(closeB);
      card.appendChild(target.cloneNode(true));
      chrome.spotlightOverlay.appendChild(card);
      chrome.spotlightOverlay.classList.add('open');
    });

    // Tastatur
    on(document, 'keydown', (e) => {
      if (noModCheckDigit(e)) return;
      if (e.key === 'Escape') {
        if (remoteModalOpen) { closeRemoteModal(); return; }
        if (blackoutMode) { setBlackout(false); return; }
        if (drawMode) { setDrawMode(false); return; }
        if (laserMode) { setLaserMode(false); return; }
        if (chrome.menu && chrome.menu.classList && chrome.menu.classList.contains('open')) { closeMenu(); return; }
        if (chrome.helpOverlay.classList.contains('open')) { chrome.helpOverlay.classList.remove('open'); return; }
        if (chrome.spotlightOverlay.classList.contains('open')) { chrome.spotlightOverlay.classList.remove('open'); chrome.spotlightOverlay.innerHTML = ''; return; }
        if (focusMode) {
          if (activeFocusState) { clearFocus(); return; }
          setFocusMode(false);
          return;
        }
        if (jumpBuf) { clearJump(); return; }
        closeMenu();
        closeNotes();
        if (presModeOpen) setPresenter(false);
        if (fullscreenMode) setFullscreen(false, true);
        return;
      }
      if (isTypingTarget(e)) return;
      if (fullscreenMode) resetCursorIdle();
      const noMod = !e.ctrlKey && !e.metaKey && !e.altKey;
      switch (e.key) {
        case 'ArrowRight': nextTopic(); break;
        case 'ArrowLeft': prevTopic(); break;
        case ' ':
          e.preventDefault();
          stepGlobal(e.shiftKey ? -1 : 1);
          break;
        case 'ArrowDown': case 'PageDown': e.preventDefault(); detailDown(); break;
        case 'ArrowUp': case 'PageUp': e.preventDefault(); detailUp(); break;
        case 'Home': e.preventDefault(); go(0, 0); break;
        case 'End': e.preventDefault(); go(TOPICS.length - 1, 0); break;
        case 'o': case 'O': if (noMod) { e.preventDefault(); toggleMenu(); } break;
        case 'g': case 'G':
          if (noMod) {
            e.preventDefault();
            if (chrome.menu.classList.contains('open') && menuView === 'grid') closeMenu();
            else { setMenuView('grid'); openMenu(); }
          }
          break;
        case '?':
          if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            chrome.helpOverlay.classList.toggle('open');
          }
          break;
        case 'Enter':
          if (jumpBuf) {
            e.preventDefault();
            const n = parseInt(jumpBuf, 10);
            clearJump();
            const flat = getFlatSlides();
            if (n >= 1 && n <= flat.length) {
              const target = flat[n - 1];
              go(target.ti, target.ri, 'R');
            }
          }
          break;
        case 'Backspace':
          if (jumpBuf) {
            e.preventDefault();
            jumpBuf = jumpBuf.slice(0, -1);
            if (!jumpBuf) clearJump();
            else chrome.jumpPill.textContent = 'Gehe zu Folie ' + jumpBuf + ' (Enter)';
          }
          break;
        case 'l': case 'L': if (noMod) { e.preventDefault(); setLaserMode(!laserMode); } break;
        case 'd': case 'D': if (noMod) { e.preventDefault(); setDrawMode(!drawMode); } break;
        case 'h': case 'H': if (noMod) { e.preventDefault(); setFocusMode(!focusMode); } break;
        case 'c': case 'C':
          if (noMod) {
            e.preventDefault();
            if (focusMode && activeFocusState) clearFocus();
            else clearAnnotations();
          }
          break;
        case 'b': case 'B': case '.': if (noMod) { e.preventDefault(); setBlackout(!blackoutMode); } break;
        case 'n': case 'N':
          if (noMod) {
            e.preventDefault();
            toggleNotes();
          }
          break;
        case 'f': case 'F':
          if (noMod) {
            e.preventDefault();
            toggleFullscreen();
          }
          break;
        case 'r': case 'R':
          if (noMod) {
            e.preventDefault();
            togglePresenter();
          }
          break;
        case 'e': case 'E':
          if (noMod && opts.onEdit) {
            e.preventDefault();
            opts.onEdit(globalIdx());
          }
          break;
        default: break;
      }
    });

    // Touch (Swipe) auf Stage
    let tx = 0, ty = 0;
    on(deckEl, 'touchstart', (e) => {
      if (e.touches && e.touches[0]) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }
    }, { passive: true });
    on(deckEl, 'touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) nextTopic(); else prevTopic();
      } else if (Math.abs(dy) > 60) {
        if (dy < 0) detailDown(); else detailUp();
      }
    });

    // Fenster-Resize (rAF-gedrosselt + 650 ms Zweitanlauf)
    if (typeof window !== 'undefined') {
      on(window, 'resize', () => {
        scheduleRefit();
        if (presModeOpen) {
          fitStagePreviewWrap(chrome.presCurStage);
          fitStagePreviewWrap(chrome.presNextStage);
        }
      });
    }

    on(document, 'fullscreenchange', () => {
      const hasFs = Boolean(document.fullscreenElement);
      if (hasFs && fsCancelledWhilePending) {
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
      fsCancelledWhilePending = false;
      applyFullscreenClass(hasFs);
    });

    // ResizeObserver auf JEDEM .slide-fit: wichtigster Fix der Geschichte.
    // Feuert auch dann, wenn die Folie erst spaeter eine Hoehe bekommt
    // (unsichtbar gemountetes Panel: kein Resize-Event folgt!).
    const win = typeof window !== 'undefined' ? window : globalThis;
    const RO = (win && win.ResizeObserver) || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (RO) {
      roRef = new RO(scheduleRefit);
      TOPICS.forEach((t) => t.slides.forEach((sl) => roRef.observe(sl.fit)));
    }

    // Tab Rueckkehr: Layout kann sich veraendert haben
    on(document, 'visibilitychange', () => {
      if (!document.hidden) refitAll();
    });
    if (typeof window !== 'undefined') on(window, 'load', refitAll);

    // Chrome-Klicks (Delegation)
    if (chrome.editBtn) {
      on(chrome.editBtn, 'click', () => {
        if (opts.onEdit) opts.onEdit(globalIdx());
      });
    }
    if (chrome.presBtn) on(chrome.presBtn, 'click', togglePresenter);
    if (chrome.notesBtn) on(chrome.notesBtn, 'click', toggleNotes);
    if (chrome.fsBtn) on(chrome.fsBtn, 'click', toggleFullscreen);
    if (chrome.presCloseBtn) on(chrome.presCloseBtn, 'click', () => setPresenter(false));
    if (chrome.presPrev) on(chrome.presPrev, 'click', () => stepGlobal(-1));
    if (chrome.presNext) on(chrome.presNext, 'click', () => stepGlobal(1));
    if (chrome.presNextCard) {
      on(chrome.presNextCard, 'click', () => {
        const flat = getFlatSlides();
        const curPos = flat.findIndex((x) => x.ti === curT && x.ri === curR);
        if (curStep < maxStep || (curPos !== -1 && curPos + 1 < flat.length)) stepGlobal(1);
      });
    }
    if (chrome.presTimerToggle) {
      on(chrome.presTimerToggle, 'click', () => {
        presTimerRunning = !presTimerRunning;
        updatePresenterTimerDom();
        pushRemoteState();
      });
    }
    if (chrome.presTimerReset) {
      on(chrome.presTimerReset, 'click', () => {
        presSeconds = 0;
        updatePresenterTimerDom();
        pushRemoteState();
      });
    }
    if (chrome.presModeFontDown) {
      on(chrome.presModeFontDown, 'click', () => {
        presModeFontSize = Math.max(12, presModeFontSize - 2);
        if (chrome.presModeNotes) chrome.presModeNotes.style.fontSize = presModeFontSize + 'px';
      });
    }
    if (chrome.presModeFontUp) {
      on(chrome.presModeFontUp, 'click', () => {
        presModeFontSize = Math.min(28, presModeFontSize + 2);
        if (chrome.presModeNotes) chrome.presModeNotes.style.fontSize = presModeFontSize + 'px';
      });
    }
    if (chrome.presAudienceBtn) on(chrome.presAudienceBtn, 'click', openAudienceWindow);
    if (chrome.notesBtn) on(chrome.notesBtn, 'click', toggleNotes);
    if (chrome.presNotesClose) on(chrome.presNotesClose, 'click', closeNotes);
    if (chrome.presNotesFontDown) {
      on(chrome.presNotesFontDown, 'click', () => {
        presNotesFontSize = Math.max(12, presNotesFontSize - 2);
        if (chrome.presNotesBody) chrome.presNotesBody.style.fontSize = presNotesFontSize + 'px';
      });
    }
    if (chrome.presNotesFontUp) {
      on(chrome.presNotesFontUp, 'click', () => {
        presNotesFontSize = Math.min(28, presNotesFontSize + 2);
        if (chrome.presNotesBody) chrome.presNotesBody.style.fontSize = presNotesFontSize + 'px';
      });
    }
    on(chrome.prev, 'click', prevTopic);
    on(chrome.up, 'click', detailUp);
    on(chrome.down, 'click', detailDown);
    on(chrome.next, 'click', nextTopic);
    on(chrome.menuBtn, 'click', toggleMenu);
    if (chrome.drawBtn) on(chrome.drawBtn, 'click', () => setDrawMode(!drawMode));
    if (chrome.focusBtn) on(chrome.focusBtn, 'click', () => setFocusMode(!focusMode));
    if (chrome.focusClearBtn) on(chrome.focusClearBtn, 'click', () => clearFocus());
    if (chrome.focusCloseBtn) on(chrome.focusCloseBtn, 'click', () => setFocusMode(false));
    if (chrome.remoteBtn) on(chrome.remoteBtn, 'click', toggleRemoteModal);
    if (chrome.pmRemoteBtn) on(chrome.pmRemoteBtn, 'click', toggleRemoteModal);
    if (chrome.remoteCloseBtn) on(chrome.remoteCloseBtn, 'click', closeRemoteModal);
    if (chrome.remoteModal) {
      on(chrome.remoteModal, 'click', (e) => {
        if (e.target === chrome.remoteModal) closeRemoteModal();
      });
    }
    if (chrome.pmLaserBtn) on(chrome.pmLaserBtn, 'click', () => setLaserMode(!laserMode));
    if (chrome.pmDrawBtn) on(chrome.pmDrawBtn, 'click', () => setDrawMode(!drawMode));
    if (chrome.pmFocusBtn) on(chrome.pmFocusBtn, 'click', () => setFocusMode(!focusMode));
    if (chrome.pmBlackoutBtn) on(chrome.pmBlackoutBtn, 'click', () => setBlackout(!blackoutMode));
    if (chrome.presBlackout) on(chrome.presBlackout, 'click', () => setBlackout(false));

    const handleFocusClick = (e, stageRoot) => {
      if (!focusMode || e.altKey) return;
      const slideRoot = stageRoot && typeof stageRoot.querySelector === 'function'
        ? (stageRoot.querySelector('.slide.active') || stageRoot.querySelector('.slide') || stageRoot)
        : stageRoot;
      if (!slideRoot) return;
      const hit = resolveFocusTarget(e.target, slideRoot);
      if (!hit) {
        if (activeFocusState) clearFocus(false);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const sameGroup = activeFocusState
        && activeFocusState.groupKind === hit.groupKind
        && activeFocusState.groupIdx === hit.groupIdx;
      let nextKeys;
      if (e.shiftKey && sameGroup) {
        const set = new Set(activeFocusState.keys);
        if (set.has(hit.itemKey)) set.delete(hit.itemKey);
        else set.add(hit.itemKey);
        nextKeys = [...set];
      } else if (sameGroup && activeFocusState.keys.length === 1 && activeFocusState.keys[0] === hit.itemKey) {
        nextKeys = [];
      } else {
        nextKeys = [hit.itemKey];
      }
      activeFocusState = nextKeys.length ? { slideKey: slideKey(), groupKind: hit.groupKind, groupIdx: hit.groupIdx, keys: nextKeys } : null;
      applyActiveFocus(false);
    };
    on(deckEl, 'click', (e) => handleFocusClick(e, deckEl));
    if (chrome.presCurStage) on(chrome.presCurStage, 'click', (e) => handleFocusClick(e, chrome.presCurStage));
    if (chrome.annotClearBtn) on(chrome.annotClearBtn, 'click', () => clearAnnotations());
    if (chrome.annotCloseBtn) on(chrome.annotCloseBtn, 'click', () => setDrawMode(false));
    if (chrome.presAnnotBar) {
      on(chrome.presAnnotBar, 'click', (e) => {
        const sw = e.target && e.target.closest ? e.target.closest('[data-pen-color]') : null;
        if (sw && sw.dataset && sw.dataset.penColor) setDrawColor(sw.dataset.penColor);
      });
    }
    if (chrome.menuSearch) {
      on(chrome.menuSearch, 'input', () => filterMenu(chrome.menuSearch.value));
    }
    if (chrome.menuViewGrid) on(chrome.menuViewGrid, 'click', () => setMenuView('grid'));
    if (chrome.menuViewList) on(chrome.menuViewList, 'click', () => setMenuView('list'));
    if (chrome.menuCloseBtn) on(chrome.menuCloseBtn, 'click', closeMenu);
    if (chrome.menuGrid) {
      on(chrome.menuGrid, 'click', (e) => {
        const card = e.target && e.target.closest ? e.target.closest('.pres-ov-card') : null;
        if (!card || card.dataset.t == null) return;
        go(+card.dataset.t, +(card.dataset.r || 0));
        closeMenu();
      });
    }
    on(rootEl, 'pointerdown', (e) => {
      if (!drawMode) return;
      const t = e && e.target;
      if (t && typeof t.closest === 'function') {
        if (t.closest('#presAnnotBar, #topbar, #nav, .pm-topbar, #menu, #presBlackout, #remoteModal')) return;
      }
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const pt = pointerToStage(e);
      activeStroke = { color: drawColor, width: 5, pts: [[pt.xSvg, pt.ySvg]] };
      renderAnnotations();
    });
    on(rootEl, 'pointermove', (e) => {
      if (fullscreenMode) resetCursorIdle();
      if (laserMode) {
        const pt = pointerToStage(e);
        updateLaserPosition(pt.xPct, pt.yPct, true);
      }
      if (drawMode && activeStroke) {
        const pt = pointerToStage(e);
        const last = activeStroke.pts[activeStroke.pts.length - 1];
        const dx = pt.xSvg - last[0];
        const dy = pt.ySvg - last[1];
        if ((dx * dx + dy * dy) >= 2) {
          activeStroke.pts.push([pt.xSvg, pt.ySvg]);
          renderAnnotations();
        }
      }
    });
    on(rootEl, 'pointerup', finishActiveStroke);
    on(rootEl, 'pointerleave', () => {
      finishActiveStroke();
      if (laserMode) updateLaserPosition(0, 0, false);
    });
    on(chrome.topics, 'click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || b.dataset.t == null) return;
      const t = +b.dataset.t;
      go(t, 0, t > curT ? 'R' : 'L');
    });
    on(chrome.rowdots, 'click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || b.dataset.r == null) return;
      const r = +b.dataset.r;
      go(curT, r, r > curR ? 'D' : 'U');
    });
    on(chrome.menuList, 'click', (e) => {
      const li = e.target && e.target.closest ? e.target.closest('li') : null;
      if (!li || li.dataset.t == null) return;
      const t = +li.dataset.t;
      if (li.dataset.r != null) go(t, +li.dataset.r);
      else go(t, 0, t > curT ? 'R' : 'L');
      closeMenu();
    });
    on(chrome.menu, 'click', (e) => {
      if (e.target === chrome.menu) closeMenu();
    });
  }

  /* -------------------------------------------------------- Mount */

  /**
   * Mountet die Show in einen Root-Container.
   * Idempotenz: ein zweiter Aufruf wirft. Nach dem Mount zeigt die Engine
   * noch nichts an: die gewuenschte Startfolie per go(0, 0, 'R') aufrufen.
   * @param {HTMLElement} root Wird zu position:relative; height:100%
   */
  function mount(root) {
    if (mounted) throw new Error('showkit: mount() wurde bereits aufgerufen (nur eine Show pro Seite, feste Chrome-IDs)');
    if (!root) throw new Error('showkit: mount(root) ben\u00F6tigt ein HTMLElement');
    if (!TOPICS.length) throw new Error('showkit: keine Themen definiert (show.topic() vor mount() verwenden)');
    mounted = true;
    rootEl = root;
    root.style.position = 'relative';
    root.style.height = '100%';

    if (!styleInjected) {
      const existing = typeof document !== 'undefined' && typeof document.getElementById === 'function'
        ? document.getElementById('showkit-base-css')
        : null;
      if (!existing || existing.tagName !== 'STYLE') {
        const st = document.createElement('style');
        st.id = 'showkit-base-css';
        st.textContent = BASE_CSS;
        if (document.head) document.head.appendChild(st);
        styleEl = st;
      }
      styleInjected = true;
    }
    engineActiveMounts++;
    const resolvedTheme = opts.theme ? Object.assign({}, THEME_DEFAULTS, opts.theme) : null;
    if (resolvedTheme && !opts.theme.chart1 && (opts.theme.blue || opts.theme.accent)) {
      delete resolvedTheme.chart1;
      delete resolvedTheme.chart2;
      delete resolvedTheme.chart3;
      delete resolvedTheme.chart4;
      delete resolvedTheme.chart5;
      delete resolvedTheme.chart6;
    }
    if (resolvedTheme) {
      applyTheme(root, resolvedTheme);
      if (typeof document !== 'undefined' && document.documentElement && (root.id === 'show' || root === document.body)) {
        applyTheme(document.documentElement, resolvedTheme);
        root._appliedDocTheme = true;
      }
    }

    deckEl = document.createElement('div');
    deckEl.id = 'deck';
    root.appendChild(deckEl);

    buildChrome();
    buildSkeleton();
    wireTriggers();
    updateChrome();
    pump();

    if (typeof BroadcastChannel === 'function') {
      try {
        bc = new BroadcastChannel('showkit-presenter-sync');
        bc.onmessage = (ev) => {
          const msg = ev && ev.data;
          if (!msg || msg.sender === syncId || !mounted) return;
          if (msg.type === 'go' && typeof msg.t === 'number' && typeof msg.r === 'number') {
            go(msg.t, msg.r, undefined, true, typeof msg.step === 'number' ? msg.step : 0);
          } else if (msg.type === 'step' && typeof msg.step === 'number') {
            if (msg.t === curT && msg.r === curR) setStep(msg.step, true);
            else if (typeof msg.t === 'number' && typeof msg.r === 'number') go(msg.t, msg.r, undefined, true, msg.step);
          } else if (msg.type === 'laser') {
            updateLaserPosition(msg.xPct || 0, msg.yPct || 0, msg.active, true);
          } else if (msg.type === 'draw-add' && msg.key && msg.stroke) {
            const arr = slideStrokes.get(msg.key) || [];
            arr.push(msg.stroke);
            slideStrokes.set(msg.key, arr);
            if (msg.key === slideKey()) renderAnnotations();
          } else if (msg.type === 'draw-clear' && msg.key) {
            slideStrokes.delete(msg.key);
            if (msg.key === slideKey()) renderAnnotations();
          } else if (msg.type === 'blackout') {
            setBlackout(msg.active, true);
          } else if (msg.type === 'focus') {
            activeFocusState = msg.state || null;
            applyActiveFocus(true);
          } else if (msg.type === 'ping') {
            try {
              bc.postMessage({ type: 'go', t: curT, r: curR, step: curStep, sender: syncId });
              if (blackoutMode) bc.postMessage({ type: 'blackout', active: true, sender: syncId });
              if (activeFocusState) bc.postMessage({ type: 'focus', active: focusMode, state: activeFocusState, sender: syncId });
            } catch (_) {}
          }
        };
        if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string' && window.location.search.includes('sync=1')) {
          try { bc.postMessage({ type: 'ping', sender: syncId }); } catch (_) {}
        }
      } catch (_) { bc = null; }
    }

    if (isRemoteEnabled() && !isSyncAudienceWindow()) {
      pushRemoteState();
      if (typeof EventSource === 'function') {
        try {
          remoteEs = new EventSource('/__remote-stream?role=deck');
          remoteEs.addEventListener('remote', (ev) => {
            try { handleRemoteCommand(JSON.parse(ev.data)); } catch (_) {}
          });
          remoteEs.addEventListener('phones', (ev) => {
            try {
              const d = JSON.parse(ev.data);
              remoteConnectedPhones = Number(d && d.count) || 0;
              updateRemotePhonesBadge();
            } catch (_) {}
          });
        } catch (_) { remoteEs = null; }
      }
    }
  }

  /**
   * Baut die gemountete Show sauber ab, entfernt alle Listener/Observer/Styles
   * und setzt den Zustand so zurueck, dass mount() erneut aufgerufen werden kann.
   */
  function dispose() {
    if (!mounted) return;
    mounted = false;
    engineActiveMounts = Math.max(0, engineActiveMounts - 1);
    pauseSlideMedia(rootEl);

    if (presTimerId) {
      clearInterval(presTimerId);
      presTimerId = null;
    }
    if (remoteTimerTickId) {
      clearInterval(remoteTimerTickId);
      remoteTimerTickId = null;
    }
    if (remoteEs && typeof remoteEs.close === 'function') {
      try { remoteEs.close(); } catch (_) {}
      remoteEs = null;
    }
    remoteModalOpen = false;
    remoteConnectedPhones = 0;
    if (bc && typeof bc.close === 'function') {
      try { bc.close(); } catch (_) {}
      bc = null;
    }
    clearCursorIdle();
    jumpTimer = null;
    fullscreenMode = false;
    fsRequestInFlight = false;
    fsCancelledWhilePending = false;
    presModeOpen = false;
    presSeconds = 0;
    presTimerRunning = false;
    laserMode = false;
    drawMode = false;
    focusMode = false;
    activeFocusState = null;
    activeStroke = null;
    slideStrokes.clear();
    blackoutMode = false;
    menuView = 'grid';
    menuSearchQuery = '';
    menuCards = [];
    curStep = 0;
    maxStep = 0;

    listeners.forEach(([target, type, fn, options]) => {
      if (target && typeof target.removeEventListener === 'function') {
        target.removeEventListener(type, fn, options);
      }
    });
    listeners = [];

    timers.forEach((id) => clearTimeout(id));
    timers.clear();

    idleIds.forEach((entry) => {
      if (entry.type === 'ric' && typeof cancelIdleCallback === 'function') {
        cancelIdleCallback(entry.id);
      } else {
        clearTimeout(entry.id);
      }
    });
    idleIds.clear();

    if (rafId != null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    rafPending = false;

    if (roRef) {
      if (typeof roRef.disconnect === 'function') roRef.disconnect();
      roRef = null;
    }

    TOPICS.forEach((t) => t.slides.forEach((sl) => {
      if (typeof sl._cleanup === 'function') {
        try { sl._cleanup(); } catch (_) {}
        sl._cleanup = null;
      }
      if (typeof sl.onCleanup === 'function') {
        try { sl.onCleanup(sl.sec); } catch (_) {}
      }
      if (sl.sec) {
        if (sl.sec._ea && typeof sl.sec.removeEventListener === 'function') {
          sl.sec.removeEventListener('animationend', sl.sec._ea);
          sl.sec._ea = null;
        }
        if (sl.sec._cuRun != null) sl.sec._cuRun++;
      }
      sl.built = false;
      sl.sec = null;
      sl.fit = null;
      sl.body = null;
      sl.idx = 0;
      sl.animUntil = 0;
    }));

    const clearDocTheme = Boolean(rootEl && rootEl._appliedDocTheme);
    if (rootEl) {
      delete rootEl._appliedDocTheme;
      if (rootEl.dataset) delete rootEl.dataset.chartAnimate;
      if (rootEl.classList) rootEl.classList.remove('show-fullscreen', 'show-laser', 'show-draw', 'show-focus', 'show-cursor-hidden');
      rootEl.innerHTML = '';
      if (Array.isArray(rootEl.children)) rootEl.children.length = 0;
      rootEl = null;
    }
    if (clearDocTheme && engineActiveMounts === 0 && typeof document !== 'undefined' && document.documentElement) {
      const docEl = document.documentElement;
      if (docEl.style && typeof docEl.style.removeProperty === 'function') {
        Object.keys(THEME_DEFAULTS).forEach((k) => docEl.style.removeProperty('--' + k));
        ['--pattern-alpha', '--pattern-size', '--font-heading', '--font-body', '--font-mono'].forEach((p) => docEl.style.removeProperty(p));
      }
      if (docEl.dataset) {
        delete docEl.dataset.bgPattern;
        delete docEl.dataset.fontPreset;
        delete docEl.dataset.designStyle;
        delete docEl.dataset.headerStyle;
        delete docEl.dataset.headerMode;
      }
    }
    deckEl = null;
    chrome = {};
    chips = [];
    dots = [];
    menuItems = [];
    queue = [];
    curT = 0;
    curR = 0;
    if (audEs) {
      try { audEs.close(); } catch (_) {}
      audEs = null;
    }
    rehearseActive = false;
    rehearseSlideStartMs = 0;
    rehearseTimings.clear();
    ready = false;

    if (engineActiveMounts === 0) {
      removeNodeSafe(styleEl);
      if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
        const baseCss = document.getElementById('showkit-base-css');
        if (baseCss && (baseCss === styleEl || baseCss.id === 'showkit-base-css')) {
          removeNodeSafe(baseCss);
        }
        const deckCss = document.getElementById('showkit-deck-css');
        if (deckCss && deckCss.id === 'showkit-deck-css') {
          removeNodeSafe(deckCss);
        }
      }
    }
    styleEl = null;
    styleInjected = false;
  }

  function setEditHandler(fn) {
    opts.onEdit = typeof fn === 'function' ? fn : null;
    if (!mounted || !chrome.topbar) return;
    if (opts.onEdit && !chrome.editBtn) {
      const b = createEditButton();
      chrome.editBtn = b;
      const refBtn = chrome.presBtn || chrome.notesBtn || chrome.fsBtn || chrome.menuBtn;
      if (refBtn && typeof chrome.topbar.insertBefore === 'function') {
        chrome.topbar.insertBefore(b, refBtn);
      } else {
        chrome.topbar.appendChild(b);
      }
      on(b, 'click', () => {
        if (opts.onEdit) opts.onEdit(globalIdx());
      });
    } else if (!opts.onEdit && chrome.editBtn) {
      removeNodeSafe(chrome.editBtn);
      chrome.editBtn = null;
    }
  }

  return {
    topic,
    mount,
    go,
    refitAll,
    dispose,
    setEditHandler,
    setFullscreen,
    isFullscreen: () => fullscreenMode,
    setPresenter,
    isPresenter: () => presModeOpen,
    getRehearsalTimings,
    setBlackout,
    isBlackout: () => blackoutMode,
    setLaserMode,
    isLaserMode: () => laserMode,
    setDrawMode,
    isDrawMode: () => drawMode,
    setFocusMode,
    isFocusMode: () => focusMode,
    clearFocus,
    clearAnnotations,
    openMenu,
    closeMenu,
    setMenuView,
    setStep,
    getStep: () => curStep,
    getMaxStep: () => maxStep,
    remoteCommand: handleRemoteCommand,
    globalIdx,
    get topics() { return TOPICS; }
  };
}
