/**
 * @file editor.js: Kompatibilitaets-Bruecke auf den einheitlichen Studio-Editor.
 *
 * Alle Editor-Modi (?edit, ?edit=1, ?edit=2) und direkte Importe von /src/editor.js
 * leiten vollstaendig auf den vereinheitlichten Studio-Editor in ./editor-wysiwyg.js
 * weiter. Hinweis: reine Editor-Datei (kein Laufzeit-Deck fuer src/export.js).
 */

export * from './editor-wysiwyg.js';
