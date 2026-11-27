/**
 * @file merge-spec.js: Folien-basiertes 2-Wege- und 3-Wege-Merge fuer ShowKit deck-spec.json
 * (Zero-Dependency). Ermoeglicht konfliktfreies Zusammenfuehren, wenn mehrere Personen
 * an verschiedenen Folien oder Themen arbeiten.
 */

function clone(val) {
  return JSON.parse(JSON.stringify(val));
}

function slideKey(slide, topicName, idx) {
  if (slide && typeof slide.id === 'string' && slide.id.trim()) return `id:${slide.id.trim()}`;
  const t = String(topicName || '').trim().toLowerCase();
  const title = String(slide?.title || '').trim().toLowerCase();
  return `title:${t}::${title || idx}`;
}

function stableJson(val) {
  try {
    return JSON.stringify(val);
  } catch (_) {
    return '';
  }
}

/**
 * Vergibt stabile Folien-IDs (`id`), falls noch keine vorhanden sind, ohne bestehende IDs zu aendern.
 */
export function ensureSlideIds(spec) {
  if (!spec || typeof spec !== 'object' || !Array.isArray(spec.topics)) return spec;
  const seen = new Set();
  spec.topics.forEach((t, ti) => {
    if (!t || !Array.isArray(t.slides)) return;
    t.slides.forEach((s, si) => {
      if (!s || typeof s !== 'object') return;
      if (typeof s.id === 'string' && s.id.trim() && !seen.has(s.id.trim())) {
        seen.add(s.id.trim());
        return;
      }
      let cand = `sl-${ti + 1}-${si + 1}-${Math.random().toString(36).slice(2, 6)}`;
      while (seen.has(cand)) {
        cand = `sl-${ti + 1}-${si + 1}-${Math.random().toString(36).slice(2, 6)}`;
      }
      s.id = cand;
      seen.add(cand);
    });
  });
  return spec;
}

function indexSlidesByKey(spec) {
  const map = new Map();
  if (!spec || !Array.isArray(spec.topics)) return map;
  spec.topics.forEach((t, ti) => {
    if (!t || !Array.isArray(t.slides)) return;
    t.slides.forEach((s, si) => {
      const k = slideKey(s, t.name, si);
      map.set(k, { topicIdx: ti, slideIdx: si, topicName: t.name || `Thema ${ti + 1}`, slide: s });
    });
  });
  return map;
}

/**
 * Vergleicht `ours` und `theirs` (optional gegen `base`) auf Folien-Ebene fuer eine visuelle Merge-Vorschau.
 * @param {{ base?: object|null, ours: object, theirs: object }} opts
 * @returns {{ added: Array<{ key: string, title: string, topic: string, modulesCount: number }>, updated: Array<{ key: string, title: string, topic: string, ourModules: number, theirModules: number }>, conflicts: Array<{ key: string, title: string, topic: string, ourModules: number, theirModules: number }>, unchangedCount: number }}
 */
export function diffDeckSpecs({ base = null, ours, theirs }) {
  const ourSpec = ours && Array.isArray(ours.topics) ? ours : { topics: [] };
  const theirSpec = theirs && Array.isArray(theirs.topics) ? theirs : { topics: [] };
  const baseMap = indexSlidesByKey(base);
  const ourMap = indexSlidesByKey(ourSpec);

  const added = [];
  const updated = [];
  const conflicts = [];
  let unchangedCount = 0;

  theirSpec.topics.forEach((tTopic) => {
    if (!tTopic || !Array.isArray(tTopic.slides)) return;
    const tName = tTopic.name || 'Thema';
    tTopic.slides.forEach((tSlide, sIdx) => {
      if (!tSlide || typeof tSlide !== 'object') return;
      const key = slideKey(tSlide, tName, sIdx);
      const ourEntry = ourMap.get(key);
      const baseEntry = baseMap.get(key);
      const title = tSlide.title || ourEntry?.slide?.title || `Folie ${sIdx + 1}`;
      const theirModules = Array.isArray(tSlide.modules) ? tSlide.modules.length : 0;

      if (!ourEntry) {
        if (baseEntry && stableJson(baseEntry.slide) === stableJson(tSlide)) return;
        added.push({ key, title, topic: tName, modulesCount: theirModules });
        return;
      }

      const ourJson = stableJson(ourEntry.slide);
      const theirJson = stableJson(tSlide);
      if (ourJson === theirJson) {
        unchangedCount += 1;
        return;
      }

      const ourModules = Array.isArray(ourEntry.slide.modules) ? ourEntry.slide.modules.length : 0;
      const baseJson = baseEntry ? stableJson(baseEntry.slide) : null;
      const oursChanged = baseJson == null ? true : ourJson !== baseJson;
      const theirsChanged = baseJson == null ? true : theirJson !== baseJson;

      if (!oursChanged && theirsChanged) {
        updated.push({ key, title, topic: tName, ourModules, theirModules });
      } else if (oursChanged && theirsChanged) {
        conflicts.push({ key, title, topic: tName, ourModules, theirModules });
      } else {
        unchangedCount += 1;
      }
    });
  });

  return { added, updated, conflicts, unchangedCount };
}

/**
 * Fuehrt `ours` und `theirs` (optional gegen gemeinsamen Vorfahren `base`) auf Folien-Ebene zusammen.
 * @param {{ base?: object|null, ours: object, theirs: object, conflictStrategy?: 'keep-both'|'ours'|'theirs', conflictChoices?: Record<string, 'keep-both'|'ours'|'theirs'>|null }} opts
 * @returns {{ spec: object, addedFromTheirs: number, updatedFromTheirs: number, conflicts: Array<{ key: string, title: string, topic: string }> }}
 */
export function mergeDeckSpecs({ base = null, ours, theirs, conflictStrategy = 'keep-both', conflictChoices = null }) {
  const out = clone(ours && Array.isArray(ours.topics) ? ours : { title: 'Deck', topics: [] });
  const theirSpec = theirs && Array.isArray(theirs.topics) ? theirs : { topics: [] };

  const baseMap = indexSlidesByKey(base);
  const ourMap = indexSlidesByKey(out);

  let addedFromTheirs = 0;
  let updatedFromTheirs = 0;
  const conflicts = [];

  // Master/Theme uebernehmen, falls nur theirs sie neu gesetzt/geaendert hat
  if (base && stableJson(out.master) === stableJson(base.master) && stableJson(theirSpec.master) !== stableJson(base.master)) {
    if (theirSpec.master !== undefined) out.master = clone(theirSpec.master);
  }
  if (base && stableJson(out.theme) === stableJson(base.theme) && stableJson(theirSpec.theme) !== stableJson(base.theme)) {
    if (theirSpec.theme !== undefined) out.theme = clone(theirSpec.theme);
  }

  theirSpec.topics.forEach((tTopic) => {
    if (!tTopic || !Array.isArray(tTopic.slides)) return;
    const tName = tTopic.name || 'Thema';
    let targetTopic = out.topics.find((ot) => ot && ot.name === tName);

    tTopic.slides.forEach((tSlide, sIdx) => {
      if (!tSlide || typeof tSlide !== 'object') return;
      const key = slideKey(tSlide, tName, sIdx);
      const ourEntry = ourMap.get(key);
      const baseEntry = baseMap.get(key);

      if (!ourEntry) {
        // Wurde die Folie bei uns bewusst geloescht (war in base, fehlt in ours)?
        if (baseEntry && stableJson(baseEntry.slide) === stableJson(tSlide)) {
          return;
        }
        if (!targetTopic) {
          targetTopic = clone({ ...tTopic, slides: [] });
          out.topics.push(targetTopic);
        }
        targetTopic.slides.push(clone(tSlide));
        ourMap.set(key, { topicIdx: out.topics.indexOf(targetTopic), slideIdx: targetTopic.slides.length - 1, topicName: tName, slide: tSlide });
        addedFromTheirs += 1;
        return;
      }

      const ourJson = stableJson(ourEntry.slide);
      const theirJson = stableJson(tSlide);
      if (ourJson === theirJson) return;

      const baseJson = baseEntry ? stableJson(baseEntry.slide) : null;
      const oursChanged = baseJson == null ? true : ourJson !== baseJson;
      const theirsChanged = baseJson == null ? true : theirJson !== baseJson;

      if (!oursChanged && theirsChanged) {
        // Nur theirs hat diese Folie bearbeitet -> sauber uebernehmen
        out.topics[ourEntry.topicIdx].slides[ourEntry.slideIdx] = clone(tSlide);
        updatedFromTheirs += 1;
      } else if (oursChanged && theirsChanged) {
        // Beide haben dieselbe Folie veraendert -> Konflikt sauber loesen
        conflicts.push({ key, title: tSlide.title || ourEntry.slide.title || 'Folie', topic: tName });
        const choice = (conflictChoices && typeof conflictChoices === 'object' && conflictChoices[key]) || conflictStrategy;
        if (choice === 'theirs') {
          out.topics[ourEntry.topicIdx].slides[ourEntry.slideIdx] = clone(tSlide);
          updatedFromTheirs += 1;
        } else if (choice === 'keep-both') {
          const copy = clone(tSlide);
          copy.title = `${copy.title || 'Folie'} (Team-Version)`;
          if (copy.id) copy.id = `${copy.id}-team-${Date.now().toString(36).slice(-3)}`;
          out.topics[ourEntry.topicIdx].slides.splice(ourEntry.slideIdx + 1, 0, copy);
          addedFromTheirs += 1;
        }
      }
    });
  });

  return { spec: out, addedFromTheirs, updatedFromTheirs, conflicts };
}
