/**
 * @file data.js: fiktives Demo-Dataset. Alle Zahlen sind erfunden:
 * "Demo AG", sechs Quartale. Dient ausschliesslich als API-Demonstration.
 * @type {string[]} P: Periodenlabels
 */
export const P = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'];

/** @type {Record<string, any>} D */
export const D = {
  umsatz: [11000.00, 12320.00, 14599.45, 15637.21, 17914.68, 21362.23],
  gewinn: [420.97, 603.87, 1005.83, 829.95, 1505.85, 1252.64],
  kasse: [20.00, 2087.30, 20.00, 20.00, 20.00, 3441.67],
  ek: [2797.61, 2982.55, 3456.64, 3804.92, 4559.26, 5399.48],
  marge: [3.8, 4.9, 6.9, 5.3, 8.4, 5.9],
  zufrieden: [58.48, 61.63, 54.98, 53.79, 57.57, 52.78],
  auslMA: [92.93, 90.31, 95.51, 97.6, 95.72, 101.35],
  auslAnl: [96.15, 104.0, 98.48, 92.9, 89.1, 98.93],
  rating: ['BB', 'BB', 'BB', 'BB', 'BBB', 'BBB'],
  region: {
    labels: ['Nord', 'Süd', 'Ost', 'West'],
    y1: [11922.4, 16204.1, 15100.5, 15637.21],
    y2: [14230.9, 17764.5, 16754.2, 17914.68],
    y3: [16904.5, 20112.9, 19105.3, 21362.23]
  },
  markt: [
    { label: 'Produkt Basic', v: 26.26, color: '#38bdf8' },
    { label: 'Produkt Plus', v: 22.78, color: '#818cf8' },
    { label: 'Produkt Pro', v: 23.46, color: '#34d399' },
    { label: 'Produkt Enterprise', v: 21.31, color: '#a3e635' },
    { label: 'Zusatzmodul', v: 12.0, color: '#fbbf24' }
  ],
  guv: [
    { label: 'Umsatz', v: 21362.23, type: 'base' },
    { label: 'Material', v: -9535.84, type: 'down' },
    { label: 'Personal', v: -7971.58, type: 'down' },
    { label: 'AfA', v: -464.58, type: 'down' },
    { label: 'Sonstiges', v: -2137.59, type: 'down' },
    { label: 'Jahresergebnis', v: 1252.64, type: 'total' }
  ]
};
