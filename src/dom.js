/**
 * @file dom.js: minimale DOM- und Format-Helfer (zero-dependency, Browser + Node-Mock).
 */

/**
 * Erzeugt ein HTML-Element, setzt optional Klasse(n) und innerHTML.
 * cls darf mehrere, durch Leerzeichen getrennte Klassen enthalten.
 * @param {string} tag
 * @param {string} [cls]
 * @param {string} [html]
 * @returns {HTMLElement}
 */
export function el(tag, cls, html) {
  const d = document.createElement(tag);
  if (cls) String(cls).split(/\s+/).filter(Boolean).forEach((c) => d.classList.add(c));
  if (html != null) d.innerHTML = html;
  return d;
}

/**
 * Erzeugt ein SVG-Element (korrekter Namespace) und setzt Attribute.
 * @param {string} tag
 * @param {Record<string, string|number>} [attrs]
 * @returns {SVGElement}
 */
export function S(tag, attrs) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) {
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  }
  return e;
}

/**
 * Formatiert eine Zahl deutsch Tausender-/Dezimal-getrennt.
 * Liefert bei fehlenden/unendlichen Werten einen Gedankenstrich zurueck.
 * @param {number|null|undefined} v
 * @param {number} [dec] Dezimalstellen (default 0)
 * @returns {string}
 */
export function nf(v, dec = 0) {
  if (v == null || !isFinite(v)) return '\u2013';
  const d = Math.max(0, dec | 0);
  return Number(v).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
}

/**
 * Anteil a an b in Prozent.
 * @param {number} a
 * @param {number} b
 * @returns {number|null} null, wenn nicht berechenbar
 */
export function pct(a, b) {
  if (!isFinite(a) || !isFinite(b) || !b) return null;
  return (a / b) * 100;
}

/**
 * Delta-Chip (HTML-String): vergleicht a mit b, Prozent veraendert.
 * @param {number} a aktueller Wert
 * @param {number} b Vergleichswert (Vorperiode)
 * @param {boolean} [invert] true: Steigerung rot statt gruen (z. B. bei Kosten)
 * @returns {string} HTML
 */
export function chip(a, b, invert = false) {
  const ok = isFinite(a) && isFinite(b) && b !== 0;
  if (!ok) return '<span class="chip mut">\u2013</span>';
  const rel = ((a - b) / Math.abs(b)) * 100;
  const up = rel >= 0;
  const good = invert ? !up : up;
  const arrow = up ? '\u25B2' : '\u25BC';
  const sign = up ? '+' : '';
  const txt = rel.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  return '<span class="chip ' + (good ? 'up' : 'down') + '">' + arrow + ' ' + sign + txt + ' %</span>';
}
