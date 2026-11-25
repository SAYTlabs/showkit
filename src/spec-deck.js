/**
 * @file spec-deck.js: Bootstrap fuer Deck-Specs ohne eigenen deck.js-Code.
 *
 * Erwartet window.SHOWKIT_SPEC (inline vom Dev-Server bzw. vom Export-CLI
 * gesetzt). bootSpec() ist exportiert, damit der Bundler ihn per benanntem
 * Import aufrufen kann.
 */

import { renderSpec } from './spec.js';

/**
 * Bildet einen globalen 0-basierten Folien-Index (?s=<idx>) auf [ti, ri] ab.
 * @param {Array<{slides: Array}>} topics
 * @param {string|number|null|undefined} raw
 * @returns {[number, number]}
 */
export function mapGlobalSlideIndex(topics, raw) {
  if (!Array.isArray(topics) || !topics.length || raw == null || raw === '') return [0, 0];
  const parsed = Number.parseInt(String(raw), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return [0, 0];
  let rem = parsed;
  let lastNonEmpty = [0, 0];
  for (let ti = 0; ti < topics.length; ti++) {
    const slides = topics[ti] && Array.isArray(topics[ti].slides) ? topics[ti].slides : [];
    if (slides.length > 0) lastNonEmpty = [ti, slides.length - 1];
    if (rem < slides.length) return [ti, rem];
    rem -= slides.length;
  }
  return lastNonEmpty;
}

/**
 * Rendert SHOWKIT_SPEC in #show und oeffnet die Startfolie (oder ?s=<idx>).
 * Ohne Spec/#show: kein-op (z. B. JS-Deck via deck.js).
 */
export function bootSpec() {
  if (typeof document === 'undefined') return null;
  const spec = (typeof SHOWKIT_SPEC !== 'undefined' && SHOWKIT_SPEC)
    || (typeof window !== 'undefined' && window && window.SHOWKIT_SPEC)
    || null;
  if (!spec) return null;
  const root = document.getElementById('show');
  if (!root) return null;

  const show = renderSpec(spec);
  const loc = typeof window !== 'undefined' && window ? window.location : null;
  const search = (loc && typeof loc.search === 'string') ? loc.search : '';
  const params = typeof URLSearchParams === 'function' ? new URLSearchParams(search) : null;
  const isEdit = Boolean(
    (typeof window !== 'undefined' && window && window.__SHOWKIT_EDIT)
    || (typeof globalThis !== 'undefined' && globalThis.__SHOWKIT_EDIT)
    || (params && params.has('edit'))
  );
  const isStaticOffline = Boolean(
    (typeof window !== 'undefined' && window.SHOWKIT_STATIC_EXPORT) ||
    (loc && (loc.protocol === 'file:' || loc.protocol === 'about:'))
  );

  if (!isEdit && !isStaticOffline && typeof show.setEditHandler === 'function') {
    show.setEditHandler((idx) => {
      if (typeof window !== 'undefined' && window && window.location) {
        window.location.href = '/?edit=1&s=' + idx;
      }
    });
  }

  show.mount(root);
  const startPos = mapGlobalSlideIndex(show.topics, params ? params.get('s') : null);
  show.go(startPos[0], startPos[1], 'R');
  if (params && (params.get('fs') === '1' || params.has('fullscreen'))) {
    if (typeof show.setFullscreen === 'function') show.setFullscreen(true, false);
  } else if (params && params.get('presenter') === '1') {
    if (typeof show.setPresenter === 'function') show.setPresenter(true);
  }
  return show;
}
