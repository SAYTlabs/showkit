#!/usr/bin/env node
/**
 * @file examples/sdk-pitch.mjs: Gold-Standard Beispiel 1 — Startup Series-A Pitch Deck.
 * Demonstriert: SAYT Monochrome Theme + Punktraster + Editorial-Typografie,
 * Auto-Agenda, KPI-Top-Layout, Combo-Chart mit 3 Linienstilen, Funnel, Pricing & Quote.
 */

import { pathToFileURL } from 'node:url';
import { createDeck } from '../src/sdk/index.js';

export function buildPitchDeck() {
  return createDeck({ title: 'NovaCloud Series A', brand: '<b>NovaCloud</b> · Series A' })
    .theme('sayt', { pattern: 'dots', patternOpacity: 0.14, fontPreset: 'editorial' })
    .transition('fade')
    .master({ showSlideNumbers: true, footer: 'NovaCloud GmbH · Vertraulich', topicTagMode: 'subtle' })
    .topic('Vision & Problem', (t) => {
      t.heroSlide('NovaCloud — KI-Infrastruktur fuer den Mittelstand', {
        kicker: 'Series A Pitch · 2026',
        subtitle: 'Souveraene europaeische Cloud-Orchestrierung in unter 10 Minuten',
        tags: ['B2B SaaS', '3,9 Mio. € ARR', '128 % NRR'],
        notes: '### Begruessung\n- Kurzer Einstieg: Warum klassische Hyperscaler fuer den Mittelstand zu komplex sind.\n- [⏱ 45s]'
      });
      t.agendaSlide('Ueberblick', {
        mode: 'auto',
        notes: 'Kurze Orientierung ueber die drei Kapitel.'
      });
      t.slide('Problem vs. NovaCloud-Ansatz', { layout: 'single', notes: 'Kontrast klar herausarbeiten.' }, (s) => {
        s.compare({
          leftTitle: 'Heute: Fragmentierter Betrieb',
          leftItems: [
            '6+ Wochen Setup pro Kubernetes-Cluster',
            'Unvorhersehbare Egress- & Cloud-Kosten',
            'DSGVO-Risiken durch US-Cloud-Abhaengigkeit'
          ],
          rightTitle: 'Mit NovaCloud',
          rightItems: [
            'Produktionsbereit in unter 10 Minuten',
            'Fixe, planbare Kapazitaetspakete (-38 % TCO)',
            '100 % EU-Rechenzentren mit ISO-27001-Audit'
          ]
        });
      });
    })
    .topic('Traktion & Finanzen', (t) => {
      t.slide('Wachstum & Unit Economics', { layout: 'kpi-top', countUp: true, notes: '**Zahlen hervorheben:** NRR 128 %, CAC Payback 6,4 Monate.' }, (s) => {
        s.kpiCards([
          { label: 'ARR (Q4)', value: 3.9, unit: 'Mio. €', delta: '+185 % YoY' },
          { label: 'Net Revenue Retention', value: 128, unit: '%', delta: '+9 pp' },
          { label: 'Bruttomarge', value: 78, unit: '%', delta: '+6 pp' },
          { label: 'CAC Payback', value: 6.4, unit: 'Monate', delta: '-2,1 Mon.' }
        ]);
        s.comboChart({
          title: 'ARR-Entwicklung vs. Plan & Marge',
          labels: ['Q1', 'Q2', 'Q3', 'Q4'],
          unitLeft: 'k€',
          unitRight: '%',
          series: [
            { name: 'ARR Ist', type: 'bar', axis: 'left', values: [1450, 2100, 2950, 3900] },
            { name: 'Plan', type: 'line', axis: 'left', values: [1300, 1900, 2600, 3400], lineStyle: 'dotted', w: 3.2 },
            { name: 'Bruttomarge', type: 'line', axis: 'right', values: [71, 73, 76, 78], lineStyle: 'dashDot', smooth: true, w: 3.2 }
          ]
        });
      });
      t.slide('Enterprise-Vertriebstrichter', { layout: 'chart-left', notes: 'Starke Konversion vom POC zum Jahresvertrag.' }, (s) => {
        s.funnel([
          { label: 'Qualifizierte Leads', value: 1200, sub: 'Inbound + Partner' },
          { label: 'Produkt-Demos', value: 410, sub: '34 % Conversion' },
          { label: 'Pilot / POC', value: 145, sub: '14 Tage Test' },
          { label: 'Enterprise-Kunden', value: 68, sub: 'Ø 57k € ACV' }
        ], { title: 'Sales-Funnel (12 Monate)', showRates: true });
        s.quote('NovaCloud hat unsere Infrastrukturkosten um 41 % gesenkt und unsere Release-Zyklen halbiert.', {
          author: 'Dr. Katrin Weber',
          role: 'CTO, Werkstoff Digital AG',
          style: 'card'
        });
      });
    })
    .topic('Geschaeftsmodell & Ask', (t) => {
      t.slide('Transparente Paketstruktur', { layout: 'single', notes: 'Pro-Paket ist mit 64 % Umsatzanteil der Wachstumstreiber.' }, (s) => {
        s.pricing([
          { name: 'Starter', price: '490 €', period: '/Monat', features: ['Bis 3 Cluster', 'EU-Region Frankfurt', 'Standard-Support'] },
          { name: 'Growth', price: '1.890 €', period: '/Monat', badge: 'Beliebt', featured: true, features: ['Unbegrenzte Cluster', 'Multi-Region HA', 'SOC2 + ISO-27001 Reports', '24/7 SLA'] },
          { name: 'Enterprise', price: 'Individuell', period: '/Jahr', features: ['Dedizierte Bare-Metal-Nodes', 'Eigener Solutions Architect', 'Custom Compliance'] }
        ]);
      });
      t.slide('Series-A Finanzierungsrunde', { layout: 'two-col', notes: 'Abschluss-Call-to-Action fuer Investorengespraeche.' }, (s) => {
        s.panel('Mittelverwendung (8 Mio. €)', (p) => p
          .paragraph('Fokus auf <b>europaeische Expansion</b> und <b>KI-GPU-Orchestrierung</b>.')
          .list([
            '45 % Produkt & Engineering (GPU-Auto-Scaling)',
            '35 % Go-to-Market DACH & Benelux',
            '20 % Security-Zertifizierungen & Partner-Oekosystem'
          ])
        );
        s.callout('Kontakt & Datenraum', 'Live-Demo und vollstaendiger Finanzplan stehen unmittelbar im Datenraum bereit.', { variant: 'success' });
        s.foot('NovaCloud GmbH · investor@novacloud.example');
      });
    })
    .build();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = buildPitchDeck();
  console.log(JSON.stringify({ ok: res.ok, score: res.score, slides: res.spec.topics.reduce((a, t) => a + t.slides.length, 0), repairs: res.repairs.length, warnings: res.warnings.length }, null, 2));
}
