#!/usr/bin/env node
/**
 * @file examples/sdk-report.mjs: Gold-Standard Beispiel 2 — Quartalsbericht & Management-Review.
 * Demonstriert: Midnight Theme + Raster, Tabellen, Combo-Charts mit gestrichelten/gepunkteten Linien,
 * Bullet-Chart fuer OKRs, Radar-Vergleich und strukturierte Sprechernotizen.
 */

import { pathToFileURL } from 'node:url';
import { createDeck } from '../src/sdk/index.js';

export function buildReportDeck() {
  return createDeck({ title: 'Q4 Management Review', brand: '<b>ALPHACORP</b> · Q4 Review' })
    .theme('midnight', { pattern: 'grid', patternOpacity: 0.12, fontPreset: 'geometric' })
    .transition('slide')
    .master({ showSlideNumbers: true, footer: 'Internes Management-Briefing · Q4', topicTagMode: 'titleOnly' })
    .topic('Executive Summary', (t) => {
      t.heroSlide('Quartalsbericht Q4', {
        kicker: 'Management Review',
        subtitle: 'Umsatzrekord, stabile Margen und starke OKR-Zielerreichung',
        tags: ['Umsatz 24,8 Mio. €', 'EBIT 19,2 %', 'NPS 64'],
        notes: 'Kurzer Gesamtblick vor den Detailzahlen.'
      });
      t.slide('Wichtigste Kennzahlen nach Geschaeftsbereich', { layout: 'chart-left', notes: 'Cloud traegt erstmals fast die Haelfte des Gesamtvolumens.' }, (s) => {
        s.table(
          ['Bereich', 'Umsatz Q4', 'YoY', 'Marge'],
          [
            ['Cloud & SaaS', '11,8 Mio. €', '+31 %', '26,4 %'],
            ['Enterprise Services', '8,2 Mio. €', '+9 %', '15,1 %'],
            ['Hardware & Edge', '4,8 Mio. €', '-4 %', '11,8 %']
          ]
        );
        s.panel('Wichtigste Verschiebungen', (p) => p
          .paragraph('Der Bereich <b>Cloud & SaaS</b> waechst ueberproportional und traegt fast die Haelfte des Volumens.')
          .list([
            'Hoehere Skaleneffekte im Betrieb',
            'Ausbau des Partner-Oekosystems',
            'Rueckgang einmaliger Projektkosten'
          ])
        );
      });
    })
    .topic('Operative Steuerung', (t) => {
      t.slide('Monatsverlauf vs. Budget & Prognose', { layout: 'single', notes: 'Gestrichelte Linien zeigen Budget und Forecast im direkten Vergleich.' }, (s) => {
        s.comboChart({
          title: 'Umsatz (Mio. €) vs. Budget & EBIT-Quote (%)',
          labels: ['Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
          unitLeft: 'M€',
          unitRight: '%',
          series: [
            { name: 'Umsatz Ist', type: 'bar', axis: 'left', values: [3.6, 3.8, 4.1, 4.3, 4.5, 4.9] },
            { name: 'Budget', type: 'line', axis: 'left', values: [3.5, 3.7, 3.9, 4.0, 4.2, 4.5], lineStyle: 'dashed', w: 3.2 },
            { name: 'EBIT %', type: 'line', axis: 'right', values: [16.5, 17.1, 18.0, 18.6, 19.0, 19.8], lineStyle: 'dotted', smooth: true, w: 5 }
          ]
        });
      });
      t.slide('OKR-Zielerreichung & Kompetenzprofil', { layout: 'two-col', notes: 'Alle Kern-OKRs ueber 85 %, einzig Hiring liegt leicht hinter Plan.' }, (s) => {
        s.bulletChart({
          title: 'Q4 OKRs (Ist vs. Ziel)',
          unit: '%',
          rows: [
            { label: 'Cloud ARR', sub: 'Neugeschaeft', value: 108, target: 100, max: 120 },
            { label: 'Verfuegbarkeit', sub: 'SLA 99,95 %', value: 99, target: 98, max: 100 },
            { label: 'Enterprise Churn', sub: 'Ziel <= 2 %', value: 94, target: 90, max: 100 },
            { label: 'Tech Hiring', sub: '14 / 16 Rollen', value: 87, target: 100, max: 120 }
          ]
        });
        s.radarChart({
          title: 'Reifegrad: Ist vs. Zielbild 2026',
          axes: ['Produkt', 'Vertrieb', 'Cloud-Ops', 'Security', 'Partner'],
          max: 100,
          series: [
            { name: 'Ist Q4', values: [86, 78, 91, 88, 69], lineStyle: 'solid', w: 3.2 },
            { name: 'Ziel 2026', values: [94, 90, 95, 95, 86], lineStyle: 'shortDash', w: 2 }
          ]
        });
      });
    })
    .build();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = buildReportDeck();
  console.log(JSON.stringify({ ok: res.ok, score: res.score, slides: res.spec.topics.reduce((a, t) => a + t.slides.length, 0), repairs: res.repairs.length, warnings: res.warnings.length }, null, 2));
}
