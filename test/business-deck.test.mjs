/**
 * @file test/business-deck.test.mjs: Unit-Tests fuer das ShowKit Business-, Planspiel-
 * & Team-Praesentationspaket (Phasen 1-6):
 * - Team- & Speaker-System (Badges, Vererbung, Auto-Agenda, Referenten-Uebergabe & Pacing)
 * - 27. Modul `balanceSheet` (Bilanz-Waage, T-Konto, Auto-Kennzahlen, Differenz-Warnung)
 * - 28. Modul `pillars` (2-4 strategische Massnahmen-Karten)
 * - Wettbewerbs-Tabelle (`highlightRow`, `highlightCol`, `autoBadges`, `compact`)
 * - 2x2-Positionierungs-Quadranten & Highlight-Ring (`bubble`, `xyPlot`)
 * - Perioden-Chart `annotations` (Entscheidungs-Pins & Benchmark-Linien in `combo`, `line`, `lineMulti`, `area`, `bar`)
 * - Planspiel-Deckvorlage, 4 neue Folienvorlagen & Fluent SDK / Auto-Repair Sync (28 Module)
 */

import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><head></head><body><div id="app"></div></body></html>', {
  url: 'http://localhost/'
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.SVGElement = dom.window.SVGElement;
globalThis.Node = dom.window.Node;
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};

const { getSpeakerInitials, resolveSlideSpeaker, renderMasterLayer } = await import('../src/dom.js');
const { renderModule, moduleKinds } = await import('../src/modules.js');
const { chart } = await import('../src/charts.js');
const { validateSpec, renderSpec } = await import('../src/spec.js');
const { createDeckFromTemplate, createSlideFromTemplate } = await import('../src/wysiwyg/defaults.js');
const { createDeck, normalizeSpec, getCatalog, getJsonSchema } = await import('../src/sdk/index.js');

let pass = 0;
let fail = 0;
function A(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log('PASS ', name);
  } else {
    fail++;
    console.error('FAIL ', name, detail ? '-> ' + detail : '');
  }
}

console.log('\n=== 1. Team- & Speaker-System (Badges, Auto-Agenda, Referenten-Pacing) ===\n');
{
  A('getSpeakerInitials extrahiert Initialen korrekt',
    getSpeakerInitials('Tobias Pfitzner') === 'TP'
    && getSpeakerInitials('Anna') === 'AN'
    && getSpeakerInitials('') === '');

  const inherited = resolveSlideSpeaker({ speaker: 'Tobias', speakerColor: '#38bdf8' }, { title: 'Folie 1' });
  const overridden = resolveSlideSpeaker({ speaker: 'Tobias', speakerColor: '#38bdf8' }, { title: 'Folie 2', speaker: 'Anna', speakerColor: '#34d399' });
  A('resolveSlideSpeaker erbt Kapitel-Sprecher und erlaubt Folien-Override',
    inherited.name === 'Tobias' && inherited.color === '#38bdf8' && inherited.initials === 'TO'
    && overridden.name === 'Anna' && overridden.color === '#34d399' && overridden.initials === 'AN');

  const layer = renderMasterLayer(
    { showSpeakerBadge: true, speakerBadgePos: 'top-right', logoSrc: 'logo.png', logoPos: 'top-right', hideOnTitleSlides: true },
    { slideNum: 2, totalSlides: 7, isTitleSlide: false, speaker: 'Tobias Pfitzner', speakerColor: '#38bdf8' }
  );
  const badge = layer?.querySelector('.slide-speaker-badge');
  const avatar = layer?.querySelector('.slide-speaker-avatar');
  A('renderMasterLayer rendert Speaker-Badge mit Initialen & Logo-Kollisions-Offset',
    !!badge && badge.classList.contains('has-logo-offset')
    && avatar?.textContent === 'TP'
    && badge.textContent.includes('Tobias Pfitzner'));

  const hiddenOnTitle = renderMasterLayer(
    { showSpeakerBadge: true, hideOnTitleSlides: true },
    { slideNum: 1, totalSlides: 7, isTitleSlide: true, speaker: 'Tobias' }
  );
  A('renderMasterLayer blendet Speaker-Badge auf Titelfolien aus wenn hideOnTitleSlides aktiv',
    !hiddenOnTitle || !hiddenOnTitle.querySelector('.slide-speaker-badge'));

  const agendaEl = renderModule(
    { type: 'agenda', mode: 'auto', title: 'Team-Agenda' },
    {
      topics: [
        { name: 'Geschaeftsverlauf', speaker: 'Tobias', speakerColor: '#38bdf8', durationMin: 2.5, slides: [{ title: 'KPIs' }] },
        { name: 'Wettbewerb', speaker: 'Anna', speakerColor: '#34d399', durationMin: 2, slides: [{ title: 'Matrix' }] }
      ],
      topicIdx: 0
    }
  );
  const spPills = [...agendaEl.querySelectorAll('.mod-agenda-speaker')].map((n) => n.textContent.trim());
  const metas = [...agendaEl.querySelectorAll('.mod-agenda-meta')].map((n) => n.textContent.trim());
  A('Auto-Agenda zeigt Sprecher-Namen und Abschnitts-Zielzeiten automatisch an',
    spPills.length === 2 && spPills[0] === 'Tobias' && spPills[1] === 'Anna'
    && metas[0].includes('2,5 Min') && metas[1].includes('2 Min'));

  // Engine Presenter Mode: Speaker-Handoff & Pacing-Anzeige
  const host = document.createElement('div');
  document.body.appendChild(host);
  const teamSpec = {
    brand: '<b>Team AG</b>',
    master: { targetDurationMin: 10, showSpeakerBadge: true, speakerBadgePos: 'top-right' },
    topics: [
      { name: 'Verlauf', speaker: 'Tobias', speakerColor: '#38bdf8', durationMin: 5, slides: [{ title: 'KPIs', modules: [{ type: 'paragraph', html: 'Hallo' }] }] },
      { name: 'Wettbewerb', speaker: 'Anna', speakerColor: '#34d399', durationMin: 5, slides: [{ title: 'Vergleich', modules: [{ type: 'paragraph', html: 'Markt' }] }] }
    ]
  };
  const show = renderSpec(teamSpec);
  show.mount(host);
  host.querySelector('#presBtn')?.click();
  const presBar = host.querySelector('#presSpeakerBar');
  const presPacing = host.querySelector('#presPacing');
  A('Referentenmodus zeigt aktuellen Sprecher, Uebergabe-Warnung (Anna) & Zielzeit-Pacing (Ziel: 10 Min)',
    !!presBar && presBar.textContent.includes('Tobias')
    && presBar.textContent.includes('Anna')
    && presBar.classList.contains('pm-handoff-soon')
    && !!presPacing && presPacing.textContent.includes('Ziel: 10 Min')
    && presPacing.classList.contains('ok'));
  show.dispose();
  host.remove();
}

console.log('\n=== 2. 27. Modul balanceSheet (Waage, T-Konto, Auto-Kennzahlen) ===\n');
{
  const bsSpec = {
    type: 'balanceSheet',
    title: 'Bilanz Periode 6',
    unit: 'Mio. EUR',
    mode: 'bars',
    aktiva: [
      { label: 'Anlagevermoegen', value: 42.5, delta: '+18 %', highlight: true, note: 'Werk 2', color: '#38bdf8' },
      { label: 'Vorraete', value: 11.2, delta: '-12 %', highlight: true, note: 'Lagerabbau', color: '#60a5fa' },
      { label: 'Forderungen', value: 9.8, color: '#818cf8' },
      { label: 'Liquide Mittel', value: 14.5, delta: '+45 %', highlight: true, note: 'Cashflow', color: '#34d399' }
    ],
    passiva: [
      { label: 'Eigenkapital', value: 46.8, delta: '+24 %', highlight: true, note: 'Thesaurierung', color: '#34d399' },
      { label: 'Rueckstellungen', value: 7.2, color: '#fbbf24' },
      { label: 'Bankverbindlichkeiten', value: 18.0, delta: '-20 %', highlight: true, note: 'Tilgung P5', color: '#f87171' },
      { label: 'Sonstige Verb.', value: 6.0, color: '#94a3b8' }
    ]
  };
  const barsEl = renderModule(bsSpec);
  const hlItems = barsEl.querySelectorAll('.mod-bs-item.is-highlight');
  const ratiosTxt = barsEl.querySelector('.mod-bs-ratios')?.textContent || '';
  A('balanceSheet (mode=bars) rendert 2 Saeulen, 5 Highlights, Delta-Pills & automatische EK-Quote (60,0 %)',
    barsEl.classList.contains('mod-balance-bars')
    && barsEl.querySelectorAll('.mod-bs-stack').length === 2
    && hlItems.length === 5
    && barsEl.querySelectorAll('.mod-bs-delta-pos').length === 3
    && barsEl.querySelectorAll('.mod-bs-delta-neg').length === 2
    && ratiosTxt.includes('Bilanzsumme') && ratiosTxt.includes('60,0 %')
    && !barsEl.querySelector('.mod-bs-diff'));

  const tEl = renderModule({ ...bsSpec, mode: 'taccount' });
  A('balanceSheet (mode=taccount) rendert klassisches T-Konto mit Summenzeile & 5 Highlights',
    tEl.classList.contains('mod-balance-taccount')
    && tEl.querySelectorAll('.mod-bs-t-row.is-highlight').length === 5
    && tEl.querySelectorAll('.mod-bs-t-fcell').length === 2
    && tEl.textContent.includes('Bilanzsumme'));

  const unbalEl = renderModule({
    type: 'balanceSheet',
    unit: 'Mio.',
    aktiva: [{ label: 'Kasse', value: 50 }],
    passiva: [{ label: 'Eigenkapital', value: 42 }]
  });
  A('balanceSheet zeigt Differenz-Hinweis bei unausgeglichener Bilanz',
    !!unbalEl.querySelector('.mod-bs-diff') && unbalEl.querySelector('.mod-bs-diff').textContent.includes('8'));
}

console.log('\n=== 3. 28. Modul pillars (Strategische Massnahmen-Karten) ===\n');
{
  const pilEl = renderModule({
    type: 'pillars',
    title: '3 Massnahmen fuer den Aktienkurs',
    columns: 3,
    items: [
      { num: '01', title: 'F&E-Offensive', badge: 'Hoher Hebel', tone: 'blue', summary: 'Premium-Fokus', bullets: ['+4 % Tech-Index'], metric: '+10 % Kurs' },
      { num: '02', title: 'Automatisierung', badge: 'EBIT +2,5 pp', tone: 'green', summary: 'Stueckkosten senken', bullets: ['-9 % Kosten'], metric: '+3,2 Mio. EBIT' },
      { num: '03', title: 'Dividende', badge: 'Vertrauen', tone: 'purple', summary: 'Kontinuitaet', bullets: ['35 % Quote'], metric: 'Rating AAA' }
    ]
  });
  const grid = pilEl.querySelector('.mod-pillars-grid');
  A('pillars rendert 3 Spalten mit Nummer, Impact-Badge, Bullets & Wirkungs-Fusszeile',
    grid?.dataset.cols === '3'
    && pilEl.querySelectorAll('.mod-pillar-card').length === 3
    && pilEl.querySelectorAll('.mod-pillar-badge').length === 3
    && pilEl.querySelectorAll('.mod-pillar-metric').length === 3
    && pilEl.textContent.includes('+10 % Kurs'));
}

console.log('\n=== 4. Wettbewerbs-Tabelle, 2x2-Quadranten, Chart-Annotations & 5-KPI ===\n');
{
  const tblEl = renderModule({
    type: 'table',
    headers: ['Unternehmen', 'Umsatz', 'Kurs-Delta', 'Status'],
    rows: [
      ['Unser Unternehmen', '84,2 Mio.', '+42 %', '\u2713 Marktfuehrer'],
      ['Wettbewerber B', '68,0 Mio.', '-14 %', '\u2717 Preisdruck'],
      ['<b>HTML-Zelle</b>', '55,0 Mio.', '<span class="custom">+5 %</span>', 'Neutral']
    ],
    highlightRow: 0,
    highlightCol: 1,
    autoBadges: true,
    compact: true
  });
  A('table unterstuetzt highlightRow, highlightCol, compact & autoBadges (ohne bestehendes HTML zu brechen)',
    tblEl.classList.contains('tbl-compact')
    && tblEl.querySelectorAll('tbody tr.is-hl-row').length === 1
    && tblEl.querySelector('tbody tr.is-hl-row').textContent.includes('Unser Unternehmen')
    && tblEl.querySelectorAll('th.is-hl-col').length === 1
    && tblEl.querySelectorAll('td.is-hl-col').length === 3
    && tblEl.querySelectorAll('.tbl-badge-pos').length === 1
    && tblEl.querySelectorAll('.tbl-badge-neg').length === 1
    && tblEl.querySelectorAll('.tbl-badge-ok').length === 1
    && tblEl.querySelectorAll('.tbl-badge-no').length === 1
    && tblEl.querySelectorAll('span.custom').length === 1);

  const bubSvg = chart('bubble', {
    xLabel: 'Preis',
    yLabel: 'Tech',
    quadrants: { xMid: 100, yMid: 105, tl: 'Sieger', tr: 'Premium', bl: 'Preis', br: 'Schwach' },
    items: [
      { label: 'Wir', x: 112, y: 120, size: 30, color: '#38bdf8', highlight: true },
      { label: 'Konkurrenz', x: 90, y: 95, size: 20, color: '#f87171' }
    ]
  });
  A('bubble rendert 2x2-Quadranten-Fadenkreuz, 4 Ecken-Labels & Highlight-Halo-Ring',
    bubSvg.querySelectorAll('.chart-quadrant-line').length === 2
    && bubSvg.querySelectorAll('.chart-quadrant-label').length === 4
    && bubSvg.querySelectorAll('.bubble-highlight-halo').length === 1
    && bubSvg.textContent.includes('Premium') && bubSvg.textContent.includes('\u2605 Wir'));

  const xySvg = chart('xyPlot', {
    quadrants: { xMid: 5, yMid: 5, tr: 'Top-Rechts', bl: 'Unten-Links' },
    series: [{ name: 'P', mode: 'scatter', points: [{ x: 2, y: 3 }, { x: 8, y: 9 }] }]
  });
  A('xyPlot rendert ebenfalls 2x2-Quadranten-Linien & Labels',
    xySvg.querySelectorAll('.chart-quadrant-line').length === 2
    && xySvg.querySelectorAll('.chart-quadrant-label').length === 2);

  const annots = [
    { axis: 'x', at: 'P3', label: 'Werk 2', color: '#fbbf24' },
    { axis: 'y', value: 70, label: 'Ziel 70', color: '#34d399' }
  ];
  const comboSvg = chart('combo', {
    labels: ['P1', 'P2', 'P3', 'P4'],
    series: [{ name: 'Umsatz', type: 'bar', values: [50, 62, 74, 85] }],
    annotations: annots
  });
  const lineSvg = chart('line', {
    labels: ['P1', 'P2', 'P3', 'P4'],
    values: [50, 62, 74, 85],
    annotations: annots
  });
  const areaSvg = chart('area', {
    labels: ['P1', 'P2', 'P3', 'P4'],
    series: [{ name: 'Cash', values: [40, 55, 72, 90] }],
    annotations: annots
  });
  const barSvg = chart('bar', {
    categories: ['P1', 'P2', 'P3', 'P4'],
    values: [50, 62, 74, 85],
    annotations: annots
  });
  A('Perioden-Chart annotations (Entscheidungs-Pin X + Benchmark Y) funktionieren in combo, line, area & bar',
    [comboSvg, lineSvg, areaSvg, barSvg].every((svg) =>
      svg.querySelectorAll('.chart-annot-x').length === 1
      && svg.querySelectorAll('.chart-annot-y').length === 1
      && svg.textContent.includes('Werk 2')
      && svg.textContent.includes('Ziel 70')
    ));

  const kpi5 = renderModule({
    type: 'kpiCards',
    items: [1, 2, 3, 4, 5].map((n) => ({ label: `KPI ${n}`, value: n * 10 }))
  });
  A('5 KPI-Karten nutzen data-cols="5" fuer kompakte Einzeilen-Darstellung',
    kpi5.dataset.cols === '5' && kpi5.querySelectorAll('.card').length === 5);
}

console.log('\n=== 5. Planspiel-Vorlagen, SDK Fluent API & Auto-Repair (28 Module) ===\n');
{
  const psDeck = createDeckFromTemplate('planspiel', { title: 'NordTech AG' });
  const psErrs = validateSpec(psDeck);
  const totalSlides = psDeck.topics.reduce((a, t) => a + t.slides.length, 0);
  const speakers = [...new Set(psDeck.topics.map((t) => t.speaker).filter(Boolean))];
  A('Deck-Vorlage "planspiel" liefert 7 valide Folien mit 4 Team-Sprechern & Zielzeit 10 Min',
    psErrs.length === 0 && totalSlides === 7
    && speakers.length === 4 && psDeck.master?.targetDurationMin === 10);

  const built = createDeck({ title: 'Planspiel SDK', master: { targetDurationMin: 10, showSpeakerBadge: true } })
    .topic('Bilanz', { speaker: 'Max', speakerColor: '#fbbf24', durationMin: 3 }, (t) => {
      t.slide('Bilanzanalyse', { layout: 'single' }, (s) => {
        s.speaker('Max', '#fbbf24')
          .balanceSheet({
            title: 'Bilanz P6',
            unit: 'Mio. EUR',
            mode: 'bars',
            aktiva: [{ label: 'Anlagevermoegen', value: 40, highlight: true, note: 'Werk 2' }],
            passiva: [{ label: 'Eigenkapital', value: 40, highlight: true, note: 'Stark' }]
          });
      });
    })
    .topic('Ausblick', { speaker: 'Lisa', durationMin: 3 }, (t) => {
      t.slide('3 Massnahmen', { layout: 'single' }, (s) => {
        s.pillars([
          { num: '01', title: 'F&E', badge: 'Hebel', summary: 'Innovation', metric: '+10 %' },
          { num: '02', title: 'Automatisierung', badge: 'Marge', summary: 'Kosten -9 %', metric: '+3 Mio.' },
          { num: '03', title: 'Dividende', badge: 'Vertrauen', summary: '35 % Quote', metric: 'AAA' }
        ], { columns: 3 });
      });
    })
    .build();
  A('Fluent SDK unterstuetzt topic(opts), slide.speaker(), .balanceSheet() & .pillars() fehlerfrei',
    built.ok === true && built.errors.length === 0
    && built.spec.topics[0].speaker === 'Max'
    && built.spec.topics[0].durationMin === 3
    && built.spec.topics[0].slides[0].modules[0].type === 'balanceSheet'
    && built.spec.topics[1].slides[0].modules[0].type === 'pillars',
    JSON.stringify(built.errors));

  const repaired = normalizeSpec({
    topics: [{
      name: 'Reparatur',
      slides: [{
        title: 'Aliase',
        modules: [
          { type: 'bilanz', aktiva: [{ label: 'Kasse', value: 10 }], passiva: [{ label: 'EK', value: 10 }] },
          { type: 'massnahmen', items: [{ title: 'M1', summary: 'S1' }] }
        ]
      }]
    }]
  });
  A('Auto-Repair mappt Aliase ("bilanz" -> balanceSheet, "massnahmen" -> pillars)',
    repaired.ok === true
    && repaired.spec.topics[0].slides[0].modules[0].type === 'balanceSheet'
    && repaired.spec.topics[0].slides[0].modules[1].type === 'pillars');

  const cat = getCatalog();
  const schema = getJsonSchema();
  A('Katalog & JSON-Schema sind vollstaendig auf 35 Module synchronisiert',
    moduleKinds().length === 35
    && cat.modules.length === 35
    && schema.$defs.module.properties.type.enum.length === 35
    && schema.$defs.module.properties.type.enum.includes('balanceSheet')
    && schema.$defs.module.properties.type.enum.includes('pillars')
    && createSlideFromTemplate('bilanz-analyse').modules[0].type === 'balanceSheet'
    && createSlideFromTemplate('massnahmen-3').modules[0].type === 'pillars');
}

console.log(`\nErgebnis: ${pass} PASS, ${fail} FAIL`);
process.exit(fail > 0 ? 1 : 0);
