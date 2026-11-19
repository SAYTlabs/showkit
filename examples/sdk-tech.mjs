#!/usr/bin/env node
/**
 * @file examples/sdk-tech.mjs: Gold-Standard Beispiel 3 — Technischer Architektur-Vortrag.
 * Demonstriert: Graphite Theme + Tech/Mono Typografie, Code-Block mit Highlight,
 * xyPlot mit Formel + gepunkteter Referenzkurve, Roadmap-Timeline, Step-Animationen & QR-Code.
 */

import { pathToFileURL } from 'node:url';
import { createDeck } from '../src/sdk/index.js';

export function buildTechDeck() {
  return createDeck({ title: 'Edge Caching Architecture', brand: '<b>ENG</b> · Architecture' })
    .theme('graphite', { pattern: 'cross', patternOpacity: 0.14, fontPreset: 'tech' })
    .transition('zoom')
    .master({ showSlideNumbers: true, footer: 'Engineering Deep-Dive · 2026', topicTagMode: 'subtle' })
    .topic('Architektur', (t) => {
      t.heroSlide('Sub-15ms Edge Caching', {
        kicker: 'Engineering Deep-Dive',
        subtitle: 'Deterministisches Invalidieren ueber 32 PoPs ohne zentrale Datenbank-Sperre',
        tags: ['Node.js 22', 'Zero-Dep Core', 'P99 < 14 ms'],
        notes: 'Technischer Vortrag fuer Plattform-Teams.'
      });
      t.slide('Request-Pipeline & Cache-Key-Strategie', { layout: 'two-col', notes: 'Schrittweise einblenden: erst Code, dann Sicherheits-Hinweis.' }, (s) => {
        s.code(
`export async function resolveEdge(req, cache) {
  const key = buildDeterministicKey(req.url, req.headers.vary);
  const hit = await cache.get(key);
  if (hit && !hit.stale) return hit.response;
  return revalidateInBackground(key, req, cache);
}`,
          { lang: 'js', title: 'edge-router.js', highlightLines: '2,5', lineNumbers: true, step: 1, anim: 'slide-up' }
        );
        s.panel('Design-Prinzipien', (p) => p
          .paragraph('<b>Stale-While-Revalidate</b> entkoppelt Latenz vollstaendig vom Origin.')
          .list([
            'Kein Thundering Herd durch Singleflight-Locks',
            'Tag-basierte Invalidierung in < 120 ms global',
            'Zero-Dependency-Runtime fuer kalte Starts < 8 ms'
          ]),
          { step: 2, anim: 'pop' }
        );
      });
    })
    .topic('Benchmarks & Rollout', (t) => {
      t.slide('Latenz-Skalierung unter Last', { layout: 'chart-left', notes: 'Vergleich zwischen alter Monolith-Architektur (gestrichelt) und neuem Edge-Mesh.' }, (s) => {
        s.xyPlot({
          title: 'P99 Latenz (ms) ueber Requests/s',
          xAxis: { label: 'Req/s (k)', min: 0, max: 50 },
          yAxis: { label: 'P99 (ms)', min: 0, max: 140 },
          series: [
            { name: 'Alt (Origin)', mode: 'line', points: [{ x: 5, y: 24 }, { x: 15, y: 42 }, { x: 30, y: 78 }, { x: 45, y: 128 }], lineStyle: 'dashed', smooth: true, w: 3 },
            { name: 'Neu (Edge-Mesh)', mode: 'line', points: [{ x: 5, y: 9 }, { x: 15, y: 11 }, { x: 30, y: 13 }, { x: 45, y: 14.5 }], lineStyle: 'solid', smooth: true, w: 4 },
            { name: 'SLA-Limit (20 ms)', mode: 'formula', expr: '20', lineStyle: 'dotted', w: 2.5 }
          ]
        });
        s.callout('9x geringere P99-Latenz', 'Selbst bei 45.000 Req/s bleibt P99 stabil unter 15 ms — deutlich unter dem 20-ms-SLA.', { variant: 'tip' });
      });
      t.slide('Rollout-Roadmap & Demo-Repo', { layout: 'chart-left', notes: 'QR-Code fuehrt direkt zu den Benchmarks und der Doku.' }, (s) => {
        s.timeline([
          { date: 'Phase 1', title: 'Shadow Traffic', desc: '10 % EU-Traffic ohne Risiko gespiegelt' },
          { date: 'Phase 2', title: 'Canary PoPs', desc: 'Frankfurt, Amsterdam & London produktiv' },
          { date: 'Phase 3', title: 'Global Cutover', desc: 'Alle 32 PoPs aktiv + Legacy-Abschaltung' }
        ], { title: 'Produktions-Rollout', direction: 'vertical' });
        s.qr('https://showkit.dev/edge-demo', { label: 'Live-Benchmarks & Repo' });
      });
    })
    .build();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = buildTechDeck();
  console.log(JSON.stringify({ ok: res.ok, score: res.score, slides: res.spec.topics.reduce((a, t) => a + t.slides.length, 0), repairs: res.repairs.length, warnings: res.warnings.length }, null, 2));
}
