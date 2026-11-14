/**
 * @file spec.js: Deck-Spec (JSON) auf die Engine rendern und pruefen.
 *
 * Schema:
 * {
 *   brand?: string, menuTitle?: string, fitDelay?: number, theme?: {k: v},
 *   topics: [ { name: string, slides: [ {
 *     title: string, centered?: bool, menuTitle?: string, countUp?: bool,
 *     modules: [ {type: string, ...} ]   // Typen siehe modules.js
 *   } ] } ]
 * }
 */

import { createShow } from './engine.js';
import { countUp } from './components.js';
import { renderModule, moduleKinds } from './modules.js';

/**
 * Prueft eine Deck-Spec und sammelt alle Fehler (mit Pfadangabe).
 * @param {Object} spec
 * @returns {string[]} Liste der Fehlermeldungen (leer = ok)
 */
export function validateSpec(spec) {
  const errors = [];
  const kinds = new Set(moduleKinds());

  const add = (path, msg) => errors.push(path + ': ' + msg);
  const checkModules = (list, path) => {
    if (!Array.isArray(list)) { add(path, 'modules muss ein Array sein'); return false; }
    let ok = true;
    list.forEach((m, i) => {
      if (!m || typeof m.type !== 'string') {
        add(path + '[' + i + ']', 'Modul ohne type-Feld');
        ok = false;
      } else if (!kinds.has(m.type)) {
        add(path + '[' + i + ']', 'Unbekannter Modul-Typ "' + m.type + '"');
        ok = false;
      }
    });
    return ok;
  };

  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) {
    add('spec', 'Deck-Spec muss ein Objekt sein');
    return errors;
  }
  if (!Array.isArray(spec.topics) || !spec.topics.length) {
    add('topics', 'mindestens ein Thema erforderlich');
    spec.topics = spec.topics || [];
  }
  spec.topics.forEach((t, ti) => {
    const tp = 'topics[' + ti + ']';
    if (!t || typeof t.name !== 'string' || !t.name) { add(tp + '.name', 'Themenname fehlt'); }
    if (!Array.isArray(t.slides)) { add(tp + '.slides', 'muss ein Array sein'); return; }
    t.slides.forEach((s, ri) => {
      const sp = tp + '.slides[' + ri + ']';
      if (!s || typeof s.title !== 'string' || !s.title) { add(sp + '.title', 'Folientitel fehlt'); }
      checkModules(s && s.modules, sp + '.modules');
    });
  });
  return errors;
}

/**
 * Rendert eine (validierte) Deck-Spec zu einer Show.
 * Mount + Startfolie sind Aufgabe des Aufrufers:
 *   show.mount(root); show.go(0, 0, 'R');
 * @param {Object} spec
 * @returns {import('./engine.js').Show} show-Instanz
 */
export function renderSpec(spec) {
  const errors = validateSpec(spec);
  if (errors.length) {
    throw new Error('showkit: ungueltige Deck-Spec (' + errors[0] + (errors.length > 1 ? '; +' + (errors.length - 1) + ' weitere' : '') + ')');
  }
  const show = createShow({
    brand: spec.brand || '',
    menuTitle: spec.menuTitle || 'Inhalt',
    theme: spec.theme || null,
    fitDelay: spec.fitDelay
  });
  spec.topics.forEach((td) => {
    const t = show.topic(td.name);
    td.slides.forEach((sd) => {
      t.slide(sd.title, (body) => {
        (sd.modules || []).forEach((m) => body.appendChild(renderModule(m)));
      }, {
        centered: !!sd.centered,
        menuTitle: sd.menuTitle || sd.title,
        onShow: sd.countUp ? countUp : null
      });
    });
  });
  return show;
}
