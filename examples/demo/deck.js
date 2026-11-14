/**
 * @file deck.js: generisches Demo-Deck. Zeigt die komplette showkit-API in
 * Aktion. Alle Zahlen sind fiktiv ("Demo AG", sechs Quartale).
 */

import { createShow } from '../../src/engine.js';
import { chart } from '../../src/charts.js';
import { panel, cardsRow, foot, legend, countUp } from '../../src/components.js';
import { chip, el } from '../../src/dom.js';
import { P, D } from './data.js';

const show = createShow({
  brand: '<b>Demo AG</b> \u00B7 Quartals-Reporting',
  menuTitle: 'Inhaltsverzeichnis',
  fitDelay: 1800
});

/* ---------------------------------------------- Thema 1: Ueberblick */

const t1 = show.topic('Überblick');

t1.slide('Demo AG', (body) => {
  body.innerHTML =
    '<div class="kicker">Quartals-Reporting</div>' +
    '<div class="big">Sechs Quartale im Blick</div>' +
    '<p class="sub">Fiktive Zahlen, ausschliesslich zur Demonstration der showkit-API.</p>';
}, {
  centered: true,
  menuTitle: 'Titel'
});

t1.slide('Kennzahlen im Überblick', (body) => {
  body.appendChild(cardsRow([
    ['Umsatz (EUR)', '<span data-v="' + D.umsatz[5] + '" data-d="0">0</span>', chip(D.umsatz[5], D.umsatz[4])],
    ['Gewinn (EUR)', '<span data-v="' + D.gewinn[5] + '" data-d="0">0</span>', chip(D.gewinn[5], D.gewinn[4])],
    ['Kasse (EUR)', '<span data-v="' + D.kasse[5] + '" data-d="0">0</span>', chip(D.kasse[5], D.kasse[4])],
    ['Eigenkapital (EUR)', '<span data-v="' + D.ek[5] + '" data-d="0">0</span>', chip(D.ek[5], D.ek[4])]
  ]));
  body.appendChild(cardsRow([
    ['Marge (%)', '<span data-v="' + D.marge[5] + '" data-d="1">0</span>', chip(D.marge[5], D.marge[4])],
    ['Zufriedenheit (Index)', '<span data-v="' + D.zufrieden[5] + '" data-d="1">0</span>', chip(D.zufrieden[5], D.zufrieden[4])],
    ['Auslastung Mitarbeiter (%)', '<span data-v="' + D.auslMA[5] + '" data-d="1">0</span>', chip(D.auslMA[5], D.auslMA[4], true)],
    ['Rating', 'BBB', 'seit Q5: BBB (vorher BB)']
  ]));
  body.appendChild(foot('Fiktive Demo-Zahlen. Kasse mit Warnschwelle 500 EUR: In Q1, Q3 und Q4 jeweils nur 20 EUR.'));
}, {
  onShow: countUp,
  menuTitle: 'Kennzahlen'
});

/* --------------------------------- Thema 2: Umsatz & Ergebnis */

const t2 = show.topic('Umsatz & Ergebnis');

t2.slide('Umsatz und Gewinn je Quartal', (body) => {
  body.appendChild(panel('Umsatz (Balken, linke Achse) vs. Gewinn (Linie, rechte Achse)', chart('comboBarLine', {
    labels: P,
    bars: { name: 'Umsatz', values: D.umsatz, color: '#38bdf8' },
    line: { name: 'Gewinn', values: D.gewinn, color: '#fbbf24' },
    maxBar: 24000,
    maxLine: 1800,
    unitBar: 'EUR',
    unitLine: 'EUR'
  })));
  body.appendChild(legend([
    ['Umsatz (EUR)', '#38bdf8'],
    ['Gewinn (EUR)', '#fbbf24']
  ]));
  body.appendChild(foot('Fiktive Zahlen: Umsatz wächst in allen Quartalen, Gewinn macht in Q6 einen Rücklauf (1252.64 EUR).'));
}, {
  menuTitle: 'Umsatz vs. Gewinn'
});

t2.slide('Von Umsatz zum Jahresergebnis', (body) => {
  body.appendChild(panel('GuV-Wasserfall (fiktiv, EUR)', chart('waterfall', { steps: D.guv })));
  body.appendChild(foot('Material und Personal sind die groessten Posten; AfA und Sonstiges bleiben klein (fiktive Demo-Zahlen).'));
}, {
  menuTitle: 'GuV-Wasserfall'
});

/* --------------------------- Thema 3: Maerkte & Auslastung */

const t3 = show.topic('Märkte & Auslastung');

t3.slide('Umsatz je Region, Marktanteile', (body) => {
  const g = el('div', 'grid2');
  g.appendChild(panel('Umsatz je Region (EUR, 3 Jahre)', chart('groupedBars', {
    labels: D.region.labels,
    series: [
      { name: 'Vorjahr 2', values: D.region.y1, color: '#64748b' },
      { name: 'Vorjahr 1', values: D.region.y2, color: '#818cf8' },
      { name: 'Aktuell', values: D.region.y3, color: '#38bdf8' }
    ],
    max: 24000,
    fmt: (v) => nfK(v)
  })));
  g.appendChild(panel('Marktanteile (%)', chart('hbars', {
    rows: D.markt,
    max: 30,
    unit: '%'
  })));
  body.appendChild(g);
  body.appendChild(foot('Fiktive Demo-Zahlen: Ab 3 Serien werden keine Einzelwerte mehr beschriftet, der Chart bleibt lesbar.'));
}, {
  menuTitle: 'Regionen & Marktanteile'
});

t3.slide('Auslastung Anlagen und Mitarbeiter', (body) => {
  const g = el('div', 'grid2');
  g.appendChild(panel('Auslastung Anlagen (%)', chart('gauge', {
    label: 'Zielbereich 90 bis 100 %',
    value: D.auslAnl[5],
    max: 120,
    color: D.auslAnl[5] > 100 ? '#f87171' : '#38bdf8',
    dec: 1,
    unit: '%'
  })));
  g.appendChild(panel('Auslastung Mitarbeiter (%)', chart('gauge', {
    label: 'Zielbereich 90 bis 100 %',
    value: D.auslMA[5],
    max: 120,
    color: D.auslMA[5] > 100 ? '#f87171' : '#38bdf8',
    dec: 1,
    unit: '%'
  })));
  body.appendChild(g);
  body.appendChild(legend([
    ['unter 100 % (im Zielkorridor)', '#38bdf8'],
    ['ueber 100 % (rot)', '#f87171']
  ]));
  body.appendChild(foot('Fiktive Demo-Zahlen: Mitarbeiter-Auslastung in Q6 mit 101.35 % ueber der Schwelle, daher rot.'));
}, {
  menuTitle: 'Auslastung'
});

/* ---------------------------------------------- Auto-Mount + Start */

if (typeof document !== 'undefined' && document.getElementById('show')) {
  show.mount(document.getElementById('show'));
  show.go(0, 0, 'R');
}
export { show };

/** Kleiner lokaler Formatierer fuer die Regions-Values (Tausender). */
function nfK(v) {
  if (v == null || !isFinite(v)) return '\u2013';
  return Math.round(v / 1000).toLocaleString('de-DE') + 'k';
}
