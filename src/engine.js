/**
 * @file engine.js: createShow() ist die Navigations-Engine von showkit.
 *
 * 2D-Navigation (Themen horizontal, Detail-Folien vertikal), Auto-Fit (v5),
 * Chrome (Progress, Topbar, Nav, Menue) und Entry-/Exit-Animationen.
 * Zeile fuer Zeile auf Consumer-Browser gehaertet, siehe README, Abschnitt
 * "Auto-Fit, Fehlergeschichte".
 */

import { BASE_CSS, applyTheme } from './style.js';
import { renderNotesMarkdown } from './dom.js';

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
 */
export function createShow(o = {}) {
  const opts = {
    brand: o.brand || '',
    menuTitle: o.menuTitle || 'Inhalt',
    theme: o.theme || null,
    fitDelay: typeof o.fitDelay === 'number' ? o.fitDelay : 1800,
    onEdit: typeof o.onEdit === 'function' ? o.onEdit : null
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
  let presSeconds = 0;
  let presTimerRunning = false;
  let presTimerId = null;
  let presModeFontSize = 15;
  let bc = null;
  const syncId = 'sk-' + Math.random().toString(36).slice(2, 8);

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
  function topic(name) {
    const t = { name, slides: [] };
    TOPICS.push(t);
    return {
      /**
       * Haengt eine Folie ans Thema.
       * @param {string} title
       * @param {(body: HTMLElement) => void} builder
       * @param {{centered?: boolean, menuTitle?: string, onShow?: (sec: HTMLElement) => void}} [so]
       */
      slide(title, builder, so = {}) {
        const sl = {
          title, builder, menuTitle: so.menuTitle || title,
          centered: !!so.centered, onShow: so.onShow || null,
          notes: typeof so.notes === 'string' ? so.notes : '',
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

        const fit = document.createElement('div');
        fit.classList.add('slide-fit');

        const tag = document.createElement('div');
        tag.classList.add('topic-tag');
        tag.innerHTML = 'Thema <b>' + (ti + 1) + ' / ' + TOPICS.length + '</b> \u00B7 ' + t.name;

        const h1 = document.createElement('h1');
        h1.textContent = sl.title;

        const body = document.createElement('div');
        body.classList.add('slide-body');

        fit.appendChild(tag);
        fit.appendChild(h1);
        fit.appendChild(body);
        sec.appendChild(fit);

        if (ri === 0 && t.slides.length > 1) {
          const hint = document.createElement('div');
          hint.classList.add('detail-hint');
          hint.textContent = '\u2193 ' + t.name + ' im Detail (' + (t.slides.length - 1) + ' weitere Folien)';
          sec.appendChild(hint);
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
  function buildSlide(sl) {
    if (sl.built) return;
    if (sl.builder) sl.builder(sl.body);
    sl.built = true;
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
    topbar.appendChild(presBtn);
    topbar.appendChild(notesBtn);
    topbar.appendChild(fsBtn);
    topbar.appendChild(menuBtn);
    rootEl.appendChild(topbar);

    const presNotes = document.createElement('div');
    presNotes.id = 'presNotes';
    const presNotesHead = document.createElement('div');
    presNotesHead.classList.add('pres-notes-head');
    const presNotesTitle = document.createElement('span');
    presNotesTitle.id = 'presNotesTitle';
    presNotesTitle.innerHTML = '<b>\uD83D\uDCDD Sprechernotizen</b>';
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
    const bDown = mkNavBtn('down', '\u2193', 'Detail weiter (Pfeil runter / Leertaste)');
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
      li.innerHTML = '<b>' + (ti + 1) + '</b>' + t.name;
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
    menu.appendChild(menuList);
    rootEl.appendChild(menu);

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
    pmTitle.appendChild(presPos);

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
    pmClockCard.append(presTimer, presTimerToggle, presTimerReset, presClock);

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

    pmSide.append(pmClockCard, presNextCard, pmNotesCard);
    pmGrid.append(pmMain, pmSide);
    presMode.append(pmBar, pmGrid);
    rootEl.appendChild(presMode);

    chrome = { progress, topbar, prev: bPrev, up: bUp, topics: bTopics, down: bDown, next: bNext, rowdots: bDots, cnt: bCnt, menu, menuList, menuBtn, editBtn, presBtn, notesBtn, fsBtn, presNotes, presNotesTitle, presNotesBody, presNotesFontDown, presNotesFontUp, presNotesClose, presMode, presPos, presPrev, presNext, presAudienceBtn, presCloseBtn, presCurTitle, presCurStage, presTimer, presTimerToggle, presTimerReset, presClock, presNextCard, presNextLabel, presNextStage, presModeNotes, presModeFontDown, presModeFontUp };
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

  function updateChrome() {
    const total = totalSlides();
    chrome.progress.style.transform = 'scaleX(' + ((globalIdx() + 1) / Math.max(total, 1)).toFixed(4) + ')';
    if (TOPICS[curT]) {
      chrome.cnt.textContent = 'Thema ' + (curT + 1) + '/' + TOPICS.length +
        ' \u00B7 Detail ' + (curR + 1) + '/' + TOPICS[curT].slides.length;
    }
    chips.forEach((c, i) => c.classList.toggle('on', i === curT));
    renderDots();
    menuItems.forEach((m) => {
      if (m.r === undefined) m.el.classList.toggle('on', m.t === curT);
      else m.el.classList.toggle('on', m.t === curT && m.r === curR);
    });
    const curSlide = TOPICS[curT] && TOPICS[curT].slides ? TOPICS[curT].slides[curR] : null;
    const rawNotes = curSlide && typeof curSlide.notes === 'string' ? curSlide.notes.trim() : '';
    if (chrome.notesBtn) {
      chrome.notesBtn.classList.toggle('has-notes', Boolean(rawNotes));
    }
    if (chrome.presNotesTitle && curSlide) {
      chrome.presNotesTitle.innerHTML = '<b>\uD83D\uDCDD Sprechernotizen</b> \u00B7 ' + (curSlide.title || 'Folie');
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
  function go(t, r, dir, skipBroadcast = false) {
    const ti = Math.max(0, Math.min(TOPICS.length - 1, t | 0));
    const tp = TOPICS[ti];
    if (!tp) return;
    const ri = Math.max(0, Math.min(tp.slides.length - 1, r | 0));
    const sl = tp.slides[ri];
    if (!sl) return;
    if (ready && sl === TOPICS[curT].slides[curR]) return;   // keine Doppel-Show

    const d = dir || derive(ti, ri);

    // Auto-Fit einmal VOR dem Setzen der Klassen: Elemente im Ruhezustand
    // sind der Finalzustand, Animationen laufen noch nicht.
    if (!sl.built) buildSlide(sl);
    else fitSlide(sl);

    const prevTopicIdx = curT, prevRowIdx = curR;
    const old = ready ? TOPICS[prevTopicIdx].slides[prevRowIdx] : null;
    if (old && old !== sl) {
      if (typeof old._cleanup === 'function') {
        try { old._cleanup(); } catch (_) {}
        old._cleanup = null;
      }
      if (typeof old.onCleanup === 'function') {
        try { old.onCleanup(old.sec); } catch (_) {}
      }
      old.sec.classList.remove('active');
      const xc = EXITS[d];
      old.sec.classList.add('anim', xc);
      endAnim(old.sec, xc);
    }

    FROM_CLASSES.forEach((c) => sl.sec.classList.remove(c));
    sl.sec.classList.add('active', 'anim', 'from' + d);
    endAnim(sl.sec, 'from' + d);

    curT = ti; curR = ri;
    ready = true;
    sl.animUntil = performance.now() + 1600;
    if (sl.onShow) {
      const cleanup = sl.onShow(sl.sec);
      if (typeof cleanup === 'function') sl._cleanup = cleanup;
    }
    updateChrome();
    if (presModeOpen) renderPresenterMode();
    if (!skipBroadcast && bc) {
      try { bc.postMessage({ type: 'go', t: curT, r: curR, sender: syncId }); } catch (_) {}
    }
    setManagedTimeout(() => {
      if (TOPICS[curT] && TOPICS[curT].slides[curR] === sl) fitSlide(sl);
    }, opts.fitDelay);
  }

  const nextTopic = () => go(curT + 1, 0, 'R');
  const prevTopic = () => go(curT - 1, 0, 'L');
  const detailDown = () => go(curT, curR + 1, 'D');
  const detailUp = () => go(curT, curR - 1, 'U');

  function isTypingTarget(e) {
    const tgt = e && e.target;
    const tag = tgt && tgt.tagName ? String(tgt.tagName).toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(tgt && tgt.isContentEditable);
  }

  function applyFullscreenClass(on) {
    fullscreenMode = Boolean(on);
    if (rootEl && rootEl.classList) rootEl.classList.toggle('show-fullscreen', fullscreenMode);
    if (chrome.fsBtn && chrome.fsBtn.classList) chrome.fsBtn.classList.toggle('on', fullscreenMode);
    if (fullscreenMode) closeMenu();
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
    const flat = getFlatSlides();
    if (!flat.length) return;
    const idx = flat.findIndex((x) => x.ti === curT && x.ri === curR);
    const nextIdx = Math.max(0, Math.min(flat.length - 1, (idx === -1 ? 0 : idx) + delta));
    const item = flat[nextIdx];
    if (item) go(item.ti, item.ri, item.ti !== curT ? (item.ti > curT ? 'R' : 'L') : (item.ri > curR ? 'D' : 'U'));
  }

  function formatPresTimer(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function updatePresenterTimerDom() {
    if (chrome.presTimer) chrome.presTimer.textContent = formatPresTimer(presSeconds);
    if (chrome.presClock) {
      chrome.presClock.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    }
    if (chrome.presTimerToggle) {
      chrome.presTimerToggle.textContent = presTimerRunning ? '\u23F8 Pause' : '\u25B6 Start';
    }
  }

  function fitStagePreviewWrap(stageEl) {
    if (!stageEl || typeof stageEl.querySelector !== 'function') return;
    const wrap = stageEl.querySelector('.pm-scale-wrap');
    if (!wrap || !stageEl.clientWidth || !stageEl.clientHeight) return;
    const sc = Math.min(stageEl.clientWidth / 1280, stageEl.clientHeight / 720) * 0.96;
    wrap.style.transform = 'scale(' + Math.max(0.1, sc).toFixed(4) + ')';
  }

  function mountScaledClone(stageEl, sl) {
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
    const clone = sl.sec.cloneNode(true);
    FROM_CLASSES.forEach((c) => clone.classList.remove(c));
    clone.classList.remove('anim');
    clone.classList.add('active');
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
      chrome.presPos.textContent = 'Thema ' + (curT + 1) + '/' + TOPICS.length + ' \u00B7 Folie ' + (curPos + 1) + '/' + Math.max(total, 1);
    }
    if (chrome.presCurTitle) {
      chrome.presCurTitle.textContent = curItem
        ? 'Aktuelle Folie (' + (curPos + 1) + '/' + total + '): ' + (curItem.sl.title || 'Ohne Titel')
        : 'Keine Folie';
    }
    mountScaledClone(chrome.presCurStage, curItem ? curItem.sl : null);

    if (chrome.presNextLabel) {
      chrome.presNextLabel.textContent = nextItem
        ? 'N\u00E4chste Folie: ' + (nextItem.sl.title || 'Ohne Titel')
        : 'N\u00E4chste Folie: Ende der Pr\u00E4sentation';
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

  function openMenu() { chrome.menu.classList.add('open'); }
  function closeMenu() { chrome.menu.classList.remove('open'); }
  function toggleMenu() {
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

  function wireTriggers() {
    // Tastatur
    on(document, 'keydown', (e) => {
      switch (e.key) {
        case 'ArrowRight': nextTopic(); break;
        case 'ArrowLeft': prevTopic(); break;
        case 'ArrowDown': case ' ': case 'PageDown': e.preventDefault(); detailDown(); break;
        case 'ArrowUp': case 'PageUp': e.preventDefault(); detailUp(); break;
        case 'Home': e.preventDefault(); go(0, 0); break;
        case 'End': e.preventDefault(); go(TOPICS.length - 1, 0); break;
        case 'o': case 'O': toggleMenu(); break;
        case 'n': case 'N':
          if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            const tgt = e.target;
            const tag = tgt && tgt.tagName ? String(tgt.tagName).toUpperCase() : '';
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(tgt && tgt.isContentEditable)) {
              e.preventDefault();
              toggleNotes();
            }
          }
          break;
        case 'Escape':
          closeMenu();
          closeNotes();
          if (presModeOpen) setPresenter(false);
          if (fullscreenMode) setFullscreen(false, true);
          break;
        case 'f': case 'F':
          if (!e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e)) {
            e.preventDefault();
            toggleFullscreen();
          }
          break;
        case 'r': case 'R':
          if (!e.ctrlKey && !e.metaKey && !e.altKey && !isTypingTarget(e)) {
            e.preventDefault();
            togglePresenter();
          }
          break;
        case 'e': case 'E':
          if (!e.ctrlKey && !e.metaKey && !e.altKey && opts.onEdit && !isTypingTarget(e)) {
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
        if (curPos !== -1 && curPos + 1 < flat.length) stepGlobal(1);
      });
    }
    if (chrome.presTimerToggle) {
      on(chrome.presTimerToggle, 'click', () => {
        presTimerRunning = !presTimerRunning;
        updatePresenterTimerDom();
      });
    }
    if (chrome.presTimerReset) {
      on(chrome.presTimerReset, 'click', () => {
        presSeconds = 0;
        updatePresenterTimerDom();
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
    if (opts.theme) applyTheme(root, opts.theme);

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
            go(msg.t, msg.r, undefined, true);
          } else if (msg.type === 'ping') {
            try { bc.postMessage({ type: 'go', t: curT, r: curR, sender: syncId }); } catch (_) {}
          }
        };
        if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string' && window.location.search.includes('sync=1')) {
          try { bc.postMessage({ type: 'ping', sender: syncId }); } catch (_) {}
        }
      } catch (_) { bc = null; }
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

    if (presTimerId) {
      clearInterval(presTimerId);
      presTimerId = null;
    }
    if (bc && typeof bc.close === 'function') {
      try { bc.close(); } catch (_) {}
      bc = null;
    }
    fullscreenMode = false;
    fsRequestInFlight = false;
    fsCancelledWhilePending = false;
    presModeOpen = false;
    presSeconds = 0;
    presTimerRunning = false;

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

    if (rootEl) {
      if (rootEl.classList) rootEl.classList.remove('show-fullscreen');
      rootEl.innerHTML = '';
      if (Array.isArray(rootEl.children)) rootEl.children.length = 0;
      rootEl = null;
    }
    deckEl = null;
    chrome = {};
    chips = [];
    dots = [];
    menuItems = [];
    queue = [];
    curT = 0;
    curR = 0;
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
    globalIdx,
    get topics() { return TOPICS; }
  };
}
