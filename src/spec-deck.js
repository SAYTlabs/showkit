/**
 * @file spec-deck.js: Bootstrap fuer Deck-Specs ohne eigenen deck.js-Code.
 *
 * Erwartet window.SHOWKIT_SPEC (inline vom Dev-Server bzw. vom Export-CLI
 * gesetzt). bootSpec() ist exportiert, damit der Bundler ihn per benanntem
 * Import aufrufen kann.
 */

import { renderSpec } from './spec.js';

/**
 * Rendert SHOWKIT_SPEC in #show und oeffnet die Startfolie.
 * Ohne Spec/#show: kein-op (z. B. JS-Deck via deck.js).
 */
export function bootSpec() {
  if (typeof document === 'undefined') return;
  const spec = (typeof SHOWKIT_SPEC !== 'undefined' && SHOWKIT_SPEC) || null;
  if (!spec) return;
  const root = document.getElementById('show');
  if (!root) return;
  const show = renderSpec(spec);
  show.mount(root);
  show.go(0, 0, 'R');
}
