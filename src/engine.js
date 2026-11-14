/**
 * @file engine.js: createShow() ist die Navigations-Engine von showkit.
 *
 * 2D-Navigation (Themen horizontal, Detail-Folien vertikal), Auto-Fit (v5),
 * Chrome (Progress, Topbar, Nav, Menue) und Entry-/Exit-Animationen.
 * Zeile fuer Zeile auf Consumer-Browser gehaertet, siehe README, Abschnitt
 * "Auto-Fit, Fehlergeschichte".
 */

import { BASE_CSS, applyTheme } from './style.js';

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

/**
 * Erzeugt eine Show.
 * @param {Object} [o]
 * @param {string} [o.brand] HTML im Topbar (optional)
 * @param {string} [o.menuTitle] Ueberschrift des Inhaltsverzeichnisses
 * @param {Object<string,string>} [o.theme] Theme-Overrides (CSS-Custom-Props)
 * @param {number} [o.fitDelay] ms: Nachmessung nach dem Einblenden (default 1800)
 */
export function createShow(o = {}) {
  const opts = {
    brand: o.brand || '',
    menuTitle: o.menuTitle || 'Inhalt',
    theme: o.theme || null,
    fitDelay: typeof o.fitDelay === 'number' ? o.fitDelay : 1800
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
  let roRef = null;
  let styleInjected = false;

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
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn());
    else setTimeout(fn, 30);
  }

  function pump() {
    if (!queue.length) return;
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
    topbar.appendChild(menuBtn);
    rootEl.appendChild(topbar);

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

    chrome = { progress, prev: bPrev, up: bUp, topics: bTopics, down: bDown, next: bNext, rowdots: bDots, cnt: bCnt, menu, menuList, menuBtn };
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
  function go(t, r, dir) {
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
    if (sl.onShow) sl.onShow(sl.sec);
    updateChrome();
    setTimeout(() => {
      if (TOPICS[curT].slides[curR] === sl) fitSlide(sl);
    }, opts.fitDelay);
  }

  const nextTopic = () => go(curT + 1, 0, 'R');
  const prevTopic = () => go(curT - 1, 0, 'L');
  const detailDown = () => go(curT, curR + 1, 'D');
  const detailUp = () => go(curT, curR - 1, 'U');

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      if (document.exitFullscreen) document.exitFullscreen();
    } else if (document.documentElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen();
    }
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
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      refitAll();
      setTimeout(refitAll, 650);
    });
  }

  function wireTriggers() {
    // Tastatur
    document.addEventListener('keydown', (e) => {
      switch (e.key) {
        case 'ArrowRight': nextTopic(); break;
        case 'ArrowLeft': prevTopic(); break;
        case 'ArrowDown': case ' ': case 'PageDown': e.preventDefault(); detailDown(); break;
        case 'ArrowUp': case 'PageUp': e.preventDefault(); detailUp(); break;
        case 'Home': e.preventDefault(); go(0, 0); break;
        case 'End': e.preventDefault(); go(TOPICS.length - 1, 0); break;
        case 'o': case 'O': toggleMenu(); break;
        case 'Escape': closeMenu(); break;
        case 'f': case 'F': toggleFullscreen(); break;
        default: break;
      }
    });

    // Touch (Swipe)
    let tx = 0, ty = 0;
    document.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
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
    window.addEventListener('resize', scheduleRefit);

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
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refitAll();
    });
    window.addEventListener('load', refitAll);

    // Chrome-Klicks (Delegation)
    chrome.prev.addEventListener('click', prevTopic);
    chrome.up.addEventListener('click', detailUp);
    chrome.down.addEventListener('click', detailDown);
    chrome.next.addEventListener('click', nextTopic);
    chrome.menuBtn.addEventListener('click', toggleMenu);
    chrome.topics.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || b.dataset.t == null) return;
      const t = +b.dataset.t;
      go(t, 0, t > curT ? 'R' : 'L');
    });
    chrome.rowdots.addEventListener('click', (e) => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!b || b.dataset.r == null) return;
      const r = +b.dataset.r;
      go(curT, r, r > curR ? 'D' : 'U');
    });
    chrome.menuList.addEventListener('click', (e) => {
      const li = e.target && e.target.closest ? e.target.closest('li') : null;
      if (!li || li.dataset.t == null) return;
      const t = +li.dataset.t;
      if (li.dataset.r != null) go(t, +li.dataset.r);
      else go(t, 0, t > curT ? 'R' : 'L');
      closeMenu();
    });
    chrome.menu.addEventListener('click', (e) => {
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
      const st = document.createElement('style');
      st.id = 'showkit-base-css';
      st.textContent = BASE_CSS;
      document.head.appendChild(st);
      styleInjected = true;
    }
    if (opts.theme) applyTheme(root, opts.theme);

    deckEl = document.createElement('div');
    deckEl.id = 'deck';
    root.appendChild(deckEl);

    buildChrome();
    buildSkeleton();
    wireTriggers();
    updateChrome();
    pump();
  }

  return {
    topic,
    mount,
    go,
    refitAll,
    get topics() { return TOPICS; }
  };
}
