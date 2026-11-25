/**
 * @file startscreen.js: PowerPoint-style Start Screen for ShowKit Studio.
 * Lets users start new presentations from multi-slide templates (auto-creating
 * a dedicated deck directory + Git repository for Auto-Save) and open, duplicate,
 * or manage existing decks. Zero external dependencies.
 */

import { DECK_THEMES, getAllDeckThemes, DECK_TEMPLATES, createDeckFromTemplate } from './defaults.js';
import { renderSlideMiniPreview } from './preview.js';

export const START_SCREEN_CSS = `
  .ed-start-modal {
    background: var(--ui-panel-alt, #0b1324); border: 1px solid var(--ui-border-strong, #334155); border-radius: 12px;
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.78);
    width: min(1120px, 96vw); max-height: 90vh;
    display: flex; flex-direction: column; overflow: hidden; color: var(--ui-txt, #e2e8f0);
  }
  .ed-start-head {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 12px; padding: 14px 18px; background: var(--ui-panel, #0f172a); border-bottom: 1px solid var(--ui-border, #1e293b);
  }
  .ed-start-brand {
    display: flex; align-items: center; gap: 10px;
  }
  .ed-start-logo {
    display: inline-flex; align-items: center; justify-content: center;
    width: 30px; height: 30px; border-radius: 8px;
    background: linear-gradient(135deg, var(--ui-accent-strong, #0284c7), #6366f1); color: #fff;
    font-weight: 800; font-size: 15px;
  }
  .ed-start-title { font-size: 16px; font-weight: 700; color: var(--ui-txt-strong, #f8fafc); margin: 0; }
  .ed-start-sub { font-size: 11px; color: var(--ui-mut, #94a3b8); margin-top: 1px; }
  .ed-start-head-right {
    display: flex; align-items: center; gap: 8px; flex: 1; justify-content: flex-end; min-width: 240px;
  }
  .ed-start-search {
    width: min(280px, 100%); background: var(--ui-bg, #070d1a); color: var(--ui-txt-strong, #f8fafc);
    border: 1px solid var(--ui-border-strong, #334155); border-radius: 7px; padding: 6px 10px; font-size: 12px; outline: none;
  }
  .ed-start-search:focus { border-color: var(--ui-accent, #38bdf8); }
  .ed-start-body {
    flex: 1; min-height: 0; overflow-y: auto; padding: 16px 18px 20px;
    display: flex; flex-direction: column; gap: 18px;
  }
  .ed-start-create-bar {
    display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px;
    padding: 12px 14px; background: var(--ui-surface, #111c33); border: 1px solid var(--ui-border, #1e293b); border-radius: 10px;
  }
  .ed-start-field {
    display: flex; flex-direction: column; gap: 4px; flex: 1 1 240px; min-width: 200px;
  }
  .ed-start-label {
    font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--ui-mut, #94a3b8);
  }
  .ed-start-slug-hint {
    font-size: 11px; font-family: ui-monospace, monospace; color: var(--ui-accent, #38bdf8);
    background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b); border-radius: 5px;
    padding: 4px 8px; white-space: nowrap;
  }
  .ed-start-themes {
    display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  }
  .ed-start-theme-btn {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 9px;
    border-radius: 999px; font-size: 11px; font-weight: 600; cursor: pointer;
    background: var(--ui-panel, #0f172a); color: var(--ui-txt, #cbd5e1); border: 1px solid var(--ui-border-strong, #334155);
    transition: border-color 0.12s, background 0.12s;
  }
  .ed-start-theme-btn:hover { border-color: var(--ui-dim, #64748b); }
  .ed-start-theme-btn.active {
    border-color: var(--ui-accent, #38bdf8); background: var(--ui-accent-soft, rgba(56, 189, 248, 0.14)); color: var(--ui-txt-strong, #fff);
  }
  .ed-start-theme-dot {
    width: 12px; height: 12px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.28);
    display: inline-block; flex-shrink: 0;
  }
  .ed-start-git-opt {
    display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--ui-ok, #34d399);
    background: rgba(16, 185, 129, 0.1); border: 1px solid rgba(16, 185, 129, 0.35);
    border-radius: 7px; padding: 5px 10px; cursor: pointer; user-select: none;
  }
  .ed-start-sec-head {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    margin-bottom: 10px;
  }
  .ed-start-sec-title {
    font-size: 13px; font-weight: 700; color: var(--ui-txt-strong, #f8fafc); display: flex; align-items: center; gap: 7px;
  }
  .ed-start-sec-note { font-size: 11px; color: var(--ui-mut, #94a3b8); }
  .ed-start-grid {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px;
  }
  .ed-start-card {
    background: var(--ui-surface, #131d31); border: 1px solid var(--ui-border, #1e293b); border-radius: 10px; padding: 10px;
    display: flex; flex-direction: column; gap: 8px;
    transition: border-color 0.14s, background 0.14s, transform 0.12s;
  }
  .ed-start-card:hover { border-color: var(--ui-accent, #38bdf8); background: var(--ui-surface-hover, #17243d); }
  .ed-start-card.active { border-color: var(--ui-ok, #34d399); box-shadow: 0 0 0 1px rgba(52, 211, 153, 0.35); }
  .ed-start-thumb {
    position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden;
    border-radius: 6px; background: var(--ui-bg, #070d1a); border: 1px solid var(--ui-border, #1e293b);
  }
  .ed-start-thumb-fallback {
    width: 100%; height: 100%; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 4px; color: var(--ui-mut, #94a3b8); font-size: 12px;
  }
  .ed-start-card-top {
    display: flex; align-items: center; justify-content: space-between; gap: 6px;
  }
  .ed-start-card-name {
    font-size: 13px; font-weight: 700; color: var(--ui-txt-strong, #f8fafc);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ed-start-badge {
    display: inline-flex; align-items: center; gap: 3px;
    padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 600;
    background: var(--ui-border, #1e293b); color: var(--ui-txt, #cbd5e1); border: 1px solid var(--ui-border-strong, #334155); white-space: nowrap;
  }
  .ed-start-badge.git-ok {
    color: var(--ui-ok, #34d399); border-color: rgba(52, 211, 153, 0.45); background: rgba(16, 185, 129, 0.12);
  }
  .ed-start-badge.active {
    color: var(--ui-accent, #38bdf8); border-color: var(--ui-accent, #38bdf8); background: rgba(56, 189, 248, 0.14);
  }
  .ed-start-card-meta {
    font-size: 11px; color: var(--ui-mut, #94a3b8); line-height: 1.4; flex: 1;
    display: flex; flex-direction: column; gap: 4px;
  }
  .ed-start-path {
    font-family: ui-monospace, monospace; font-size: 10.5px; color: var(--ui-accent, #7dd3fc);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .ed-start-pills { display: flex; flex-wrap: wrap; gap: 4px; }
  .ed-start-card-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
  .ed-start-card-actions .ed-btn { flex: 1; text-align: center; }
  .ed-start-banner {
    padding: 10px 12px; border-radius: 8px; font-size: 12px; line-height: 1.45;
    background: rgba(245, 158, 11, 0.12); border: 1px solid rgba(245, 158, 11, 0.4); color: var(--ui-warn, #fde68a);
  }
`;

export function slugifyPreview(raw) {
  const s = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 48);
  return s || 'praesentation';
}

export function createStartScreenController({
  modalEl,
  onCloseOtherDialogs,
  onDeckActivated,
  onLocalFallbackSpec,
  onOpenMarkdownImport,
  onOpenUiTheme,
  showToast
}) {
  let activeThemeId = 'midnight';
  let initGitChecked = true;
  let searchQuery = '';
  let decksData = null;
  let apiUnavailable = false;
  let confirmDeletePath = '';
  const observers = [];

  function disconnectObservers() {
    while (observers.length) {
      const ro = observers.pop();
      try { ro?.disconnect?.(); } catch (_) {}
    }
  }

  function close() {
    disconnectObservers();
    if (!modalEl) return;
    modalEl.classList.remove('open');
    modalEl.setAttribute('aria-hidden', 'true');
    modalEl.innerHTML = '';
    confirmDeletePath = '';
    searchQuery = '';
  }

  function mountThumb(thumbEl, specObj) {
    if (!thumbEl || !specObj) return;
    try {
      const ro = renderSlideMiniPreview(thumbEl, specObj, 0, 0);
      if (ro) observers.push(ro);
    } catch (_) {
      thumbEl.innerHTML = '<div class="ed-start-thumb-fallback">Vorschau</div>';
    }
  }

  async function fetchDecks() {
    if (window.location?.protocol === 'file:' || typeof fetch !== 'function') {
      apiUnavailable = true;
      return;
    }
    try {
      const res = await fetch('/__decks');
      if (!res.ok) {
        apiUnavailable = true;
        return;
      }
      const json = await res.json();
      if (json && json.ok) {
        decksData = json;
        apiUnavailable = false;
      } else {
        apiUnavailable = true;
      }
    } catch (_) {
      apiUnavailable = true;
    }
  }

  async function createNewDeck(tpl, customTitle) {
    const cleanTitle = (customTitle || '').trim() || tpl.name;
    const spec = createDeckFromTemplate(tpl.id, {
      title: cleanTitle,
      themeId: activeThemeId || tpl.defaultThemeId
    });

    if (apiUnavailable) {
      onLocalFallbackSpec?.(spec, {
        name: slugifyPreview(cleanTitle),
        relPath: slugifyPreview(cleanTitle),
        isOwnRepo: false,
        isRepo: false
      });
      close();
      showToast?.('Vorlage lokal geladen (Dev-Server-Endpunkt nicht aktiv)');
      return;
    }

    try {
      const res = await fetch('/__decks/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: cleanTitle,
          slug: slugifyPreview(cleanTitle),
          templateId: tpl.id,
          templateName: tpl.name,
          spec,
          initGit: initGitChecked
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        showToast?.(`Erstellen fehlgeschlagen: ${json.error || res.status}`, 3500);
        return;
      }
      onDeckActivated?.(json.spec, json.deck, true);
      close();
      showToast?.(
        initGitChecked
          ? `Dokument "${json.deck?.relPath || cleanTitle}" & Git-Repo erstellt ✓`
          : `Dokument "${json.deck?.relPath || cleanTitle}" erstellt ✓`,
        3200
      );
    } catch (err) {
      showToast?.(`Fehler beim Erstellen: ${err.message || 'Unbekannt'}`, 3500);
    }
  }

  async function openExistingDeck(relPath) {
    try {
      const res = await fetch('/__decks/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relPath })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok || !json.spec) {
        showToast?.(`Öffnen fehlgeschlagen: ${json.error || res.status}`, 3500);
        return;
      }
      onDeckActivated?.(json.spec, json.deck, true);
      close();
      showToast?.(`Dokument "${json.deck?.relPath || relPath}" geöffnet ✓`);
    } catch (err) {
      showToast?.(`Fehler beim Öffnen: ${err.message || 'Unbekannt'}`, 3500);
    }
  }

  async function duplicateDeck(deckInfo, customTitle) {
    try {
      const targetName = (customTitle || '').trim()
        ? slugifyPreview(customTitle)
        : (deckInfo.name + '-kopie');
      const res = await fetch('/__decks/duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relPath: deckInfo.relPath,
          name: targetName,
          title: (customTitle || '').trim() || undefined,
          initGit: initGitChecked
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok || !json.spec) {
        showToast?.(`Kopieren fehlgeschlagen: ${json.error || res.status}`, 3500);
        return;
      }
      onDeckActivated?.(json.spec, json.deck, true);
      close();
      showToast?.(`Kopie "${json.deck?.relPath}" inkl. Git-Repo erstellt ✓`, 3200);
    } catch (err) {
      showToast?.(`Fehler beim Kopieren: ${err.message || 'Unbekannt'}`, 3500);
    }
  }

  async function deleteDeck(relPath) {
    try {
      const res = await fetch('/__decks/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ relPath })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        showToast?.(`Löschen fehlgeschlagen: ${json.error || res.status}`, 3500);
        return;
      }
      if (json.spec && json.deck) {
        onDeckActivated?.(json.spec, json.deck, true);
      }
      confirmDeletePath = '';
      showToast?.(`Dokument "${relPath}" gelöscht`);
      await fetchDecks();
      renderContent();
    } catch (err) {
      showToast?.(`Fehler beim Löschen: ${err.message || 'Unbekannt'}`, 3500);
    }
  }

  let bodyEl = null;
  let titleInputEl = null;
  let slugHintEl = null;

  function renderContent() {
    if (!bodyEl) return;
    disconnectObservers();
    bodyEl.innerHTML = '';

    const titleValue = titleInputEl ? titleInputEl.value : '';
    const q = searchQuery.trim().toLowerCase();

    if (apiUnavailable) {
      const warn = document.createElement('div');
      warn.className = 'ed-start-banner';
      warn.textContent = 'Hinweis: Der Server-Endpunkt /__decks antwortet nicht (ggf. älterer Dev-Server noch aktiv). Starte im Terminal "npm run studio" oder "npm run dev:spec" neu, um neue Dokumente inkl. Git-Repo anzulegen.';
      bodyEl.appendChild(warn);
    }

    // Creation Bar
    const createBar = document.createElement('div');
    createBar.className = 'ed-start-create-bar';

    const titleField = document.createElement('div');
    titleField.className = 'ed-start-field';
    const titleLabel = document.createElement('label');
    titleLabel.className = 'ed-start-label';
    titleLabel.htmlFor = 'start-new-title';
    titleLabel.textContent = 'Titel / Name der neuen Präsentation';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.id = 'start-new-title';
    inp.className = 'ed-input';
    inp.placeholder = 'z. B. Quartalsupdate Q1 oder Projekt-Kickoff';
    inp.value = titleValue;
    titleInputEl = inp;

    const slugHint = document.createElement('div');
    slugHint.id = 'start-slug-preview';
    slugHint.className = 'ed-start-slug-hint';
    slugHint.textContent = `Speicherort: decks/${slugifyPreview(titleValue)}/deck-spec.json`;
    slugHintEl = slugHint;

    inp.addEventListener('input', () => {
      slugHint.textContent = `Speicherort: decks/${slugifyPreview(inp.value)}/deck-spec.json`;
    });
    titleField.append(titleLabel, inp, slugHint);

    const themeField = document.createElement('div');
    themeField.className = 'ed-start-field';
    const themeLabel = document.createElement('span');
    themeLabel.className = 'ed-start-label';
    themeLabel.textContent = 'Farbdesign (Theme)';
    const themesWrap = document.createElement('div');
    themesWrap.className = 'ed-start-themes';
    getAllDeckThemes().forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ed-start-theme-btn' + (th.id === activeThemeId ? ' active' : '');
      btn.dataset.themeId = th.id;
      btn.title = th.description;
      const dot = document.createElement('span');
      dot.className = 'ed-start-theme-dot';
      dot.style.background = `linear-gradient(135deg, ${th.theme.bg} 45%, ${th.theme.blue} 55%)`;
      const txt = document.createElement('span');
      txt.textContent = (th.isCustom ? '\u2605 ' : '') + th.name;
      btn.append(dot, txt);
      btn.addEventListener('click', () => {
        activeThemeId = th.id;
        renderContent();
      });
      themesWrap.appendChild(btn);
    });
    themeField.append(themeLabel, themesWrap);

    const gitOpt = document.createElement('label');
    gitOpt.className = 'ed-start-git-opt';
    gitOpt.title = 'Initialisiert automatisch ein eigenes Git-Repository + ersten Snapshot und aktiviert Auto-Save';
    const gitChk = document.createElement('input');
    gitChk.type = 'checkbox';
    gitChk.id = 'start-init-git-chk';
    gitChk.checked = initGitChecked;
    gitChk.addEventListener('change', () => {
      initGitChecked = gitChk.checked;
    });
    const gitTxt = document.createElement('span');
    gitTxt.textContent = 'Git-Repo + Auto-Save automatisch einrichten';
    gitOpt.append(gitChk, gitTxt);

    createBar.append(titleField, themeField, gitOpt);
    bodyEl.appendChild(createBar);

    // Section 1: Deck Templates (PowerPoint-like Start Gallery)
    const tplSec = document.createElement('section');
    const tplHead = document.createElement('div');
    tplHead.className = 'ed-start-sec-head';
    tplHead.innerHTML = `
      <span class="ed-start-sec-title">✨ Neue Präsentation aus Vorlage</span>
      <span class="ed-start-sec-note">Klick auf „Erstellen“ legt Ordner, deck-spec.json &amp; Git-Repo automatisch an</span>
    `;
    tplSec.appendChild(tplHead);

    const filteredTpls = DECK_TEMPLATES.filter((t) => {
      if (!q) return true;
      return `${t.name} ${t.description} ${t.category}`.toLowerCase().includes(q);
    });

    const tplGrid = document.createElement('div');
    tplGrid.className = 'ed-start-grid ed-start-tpl-grid';

    filteredTpls.forEach((tpl) => {
      const card = document.createElement('div');
      card.className = 'ed-start-card';
      card.dataset.deckTemplateId = tpl.id;

      const thumb = document.createElement('div');
      thumb.className = 'ed-start-thumb';
      const previewTitle = (titleInputEl?.value || '').trim() || tpl.name;
      const previewSpec = createDeckFromTemplate(tpl.id, {
        title: previewTitle,
        themeId: activeThemeId
      });
      mountThumb(thumb, previewSpec);

      const top = document.createElement('div');
      top.className = 'ed-start-card-top';
      const nameEl = document.createElement('span');
      nameEl.className = 'ed-start-card-name';
      nameEl.textContent = `${tpl.icon} ${tpl.name}`;
      const badgeEl = document.createElement('span');
      badgeEl.className = 'ed-start-badge';
      badgeEl.textContent = tpl.badge;
      top.append(nameEl, badgeEl);

      const descEl = document.createElement('div');
      descEl.className = 'ed-start-card-meta';
      descEl.textContent = tpl.description;

      const actions = document.createElement('div');
      actions.className = 'ed-start-card-actions';
      const createBtn = document.createElement('button');
      createBtn.type = 'button';
      createBtn.className = 'ed-btn ed-primary ed-start-create-btn';
      createBtn.dataset.createDeckTpl = tpl.id;
      createBtn.textContent = 'Erstellen →';
      createBtn.addEventListener('click', async () => {
        createBtn.disabled = true;
        createBtn.textContent = 'Erstelle...';
        await createNewDeck(tpl, titleInputEl?.value || '');
        if (createBtn.isConnected) {
          createBtn.disabled = false;
          createBtn.textContent = 'Erstellen →';
        }
      });
      actions.appendChild(createBtn);

      card.append(thumb, top, descEl, actions);
      tplGrid.appendChild(card);
    });

    if (!filteredTpls.length) {
      const emptyTpl = document.createElement('div');
      emptyTpl.className = 'ed-git-empty';
      emptyTpl.textContent = 'Keine Vorlage passend zur Suche.';
      tplSec.appendChild(emptyTpl);
    } else {
      tplSec.appendChild(tplGrid);
    }
    bodyEl.appendChild(tplSec);

    // Section 2: Recent / Workspace Documents
    const decksSec = document.createElement('section');
    const decksHead = document.createElement('div');
    decksHead.className = 'ed-start-sec-head';
    decksHead.innerHTML = `
      <span class="ed-start-sec-title">📁 Vorhandene Präsentationen &amp; Beispiele</span>
      <span class="ed-start-sec-note">Direkt öffnen, externen Ordner laden oder als Kopie unter decks/ speichern</span>
    `;
    decksSec.appendChild(decksHead);

    const extBar = document.createElement('div');
    extBar.className = 'ed-start-create-bar';
    extBar.style.marginBottom = '10px';
    extBar.innerHTML = `
      <div class="ed-start-field" style="flex:1 1 360px">
        <label class="ed-start-label" for="start-ext-path">Externen Deck-Ordner oder deck-spec.json öffnen</label>
        <input id="start-ext-path" type="text" class="ed-input" placeholder="/Users/.../MeinProjekt/deck-spec.json" />
      </div>
      <button type="button" id="start-ext-open" class="ed-btn">Ordner öffnen</button>
    `;
    const extInp = extBar.querySelector('#start-ext-path');
    const extBtn = extBar.querySelector('#start-ext-open');
    const openExternalPath = async () => {
      const val = extInp?.value.trim();
      if (!val) { showToast('Bitte einen Ordner- oder Dateipfad eingeben'); return; }
      extBtn.disabled = true;
      try {
        const r = await fetch('/__decks/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dirPath: val })
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.ok === false || !j.spec) {
          showToast(`Öffnen fehlgeschlagen: ${j.error || r.status}`, 3500);
          extBtn.disabled = false;
          return;
        }
        if (typeof onDeckActivated === 'function') onDeckActivated(j.spec, j.deck, false);
        close();
        showToast(`Externes Deck "${j.deck?.name || 'Deck'}" geladen ✓`);
      } catch (err) {
        showToast(`Fehler: ${err.message || 'Unbekannt'}`, 3500);
        extBtn.disabled = false;
      }
    };
    extBtn?.addEventListener('click', openExternalPath);
    extInp?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') { ev.preventDefault(); openExternalPath(); }
    });
    decksSec.appendChild(extBar);

    const allDecks = Array.isArray(decksData?.decks) ? decksData.decks : [];
    const filteredDecks = allDecks.filter((d) => {
      if (!q) return true;
      return `${d.title} ${d.brand} ${d.name} ${d.relPath}`.toLowerCase().includes(q);
    });

    if (!filteredDecks.length) {
      const emptyDecks = document.createElement('div');
      emptyDecks.className = 'ed-git-empty';
      emptyDecks.textContent = apiUnavailable
        ? 'Dokumentenliste erst verfügbar, wenn der aktuelle ShowKit Dev-Server läuft.'
        : 'Keine passenden Dokumente gefunden.';
      decksSec.appendChild(emptyDecks);
    } else {
      const decksGrid = document.createElement('div');
      decksGrid.className = 'ed-start-grid ed-start-deck-grid';

      filteredDecks.forEach((d) => {
        const card = document.createElement('div');
        card.className = 'ed-start-card' + (d.isActive ? ' active' : '');
        card.dataset.deckRelPath = d.relPath;

        const thumb = document.createElement('div');
        thumb.className = 'ed-start-thumb';
        if (d.thumbSpec) {
          mountThumb(thumb, d.thumbSpec);
        } else {
          const fb = document.createElement('div');
          fb.className = 'ed-start-thumb-fallback';
          const bEl = document.createElement('b');
          bEl.textContent = 'JS-Deck';
          const spEl = document.createElement('span');
          spEl.textContent = d.relPath || '';
          fb.append(bEl, spEl);
          thumb.appendChild(fb);
        }

        const top = document.createElement('div');
        top.className = 'ed-start-card-top';
        const nameEl = document.createElement('span');
        nameEl.className = 'ed-start-card-name';
        nameEl.textContent = d.title || d.name;
        const statusBadge = document.createElement('span');
        statusBadge.className = 'ed-start-badge' + (d.isActive ? ' active' : '');
        statusBadge.textContent = d.isActive ? '● Aktiv' : (d.isExample ? 'Beispiel' : 'Eigenes Deck');
        top.append(nameEl, statusBadge);

        const meta = document.createElement('div');
        meta.className = 'ed-start-card-meta';
        const pathEl = document.createElement('div');
        pathEl.className = 'ed-start-path';
        pathEl.textContent = d.relPath;

        const pills = document.createElement('div');
        pills.className = 'ed-start-pills';
        const countPill = document.createElement('span');
        countPill.className = 'ed-start-badge';
        countPill.textContent = d.hasSpec ? `${d.slideCount} Folien · ${d.topicCount} Themen` : 'deck.js';
        pills.appendChild(countPill);

        const gitPill = document.createElement('span');
        gitPill.className = 'ed-start-badge' + (d.git?.isOwnRepo ? ' git-ok' : '');
        if (d.git?.isOwnRepo) {
          gitPill.textContent = `⎇ Git: ${d.git.branch || 'main'} ✓`;
        } else if (d.git?.isRepo) {
          gitPill.textContent = `⎇ Repo (${d.git.branch || 'git'})`;
        } else {
          gitPill.textContent = 'Kein Git';
        }
        pills.appendChild(gitPill);

        meta.append(pathEl, pills);

        const actions = document.createElement('div');
        actions.className = 'ed-start-card-actions';

        if (d.hasSpec) {
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'ed-btn' + (d.isActive ? ' ed-primary' : '');
          openBtn.textContent = d.isActive ? 'Weiter bearbeiten' : 'Öffnen';
          openBtn.addEventListener('click', () => {
            if (d.isActive) close();
            else openExistingDeck(d.relPath);
          });
          actions.appendChild(openBtn);

          const dupBtn = document.createElement('button');
          dupBtn.type = 'button';
          dupBtn.className = 'ed-btn';
          dupBtn.title = 'Legt eine bearbeitbare Kopie inkl. eigenem Git-Repo unter decks/ an';
          dupBtn.textContent = 'Kopie';
          dupBtn.addEventListener('click', () => duplicateDeck(d, titleInputEl?.value || ''));
          actions.appendChild(dupBtn);
        }

        if (d.isExternal) {
          const pinBtn = document.createElement('button');
          pinBtn.type = 'button';
          pinBtn.className = 'ed-btn';
          pinBtn.textContent = d.pinned ? '★' : '☆';
          pinBtn.title = d.pinned ? 'Lösen' : 'Anheften';
          pinBtn.addEventListener('click', async () => {
            await fetch('/__decks/pin', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: d.relPath, pinned: !d.pinned })
            }).catch((err) => { toast(`Anheften fehlgeschlagen: ${err?.message || 'Netzwerkfehler'}`, true); });
            await fetchDecks();
            renderContent();
          });

          const forgetBtn = document.createElement('button');
          forgetBtn.type = 'button';
          forgetBtn.className = 'ed-btn';
          forgetBtn.textContent = '×';
          forgetBtn.title = 'Aus Verlaufsliste entfernen (Dateien bleiben erhalten)';
          forgetBtn.addEventListener('click', async () => {
            await fetch('/__decks/forget', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path: d.relPath })
            }).catch((err) => { toast(`Anheften fehlgeschlagen: ${err?.message || 'Netzwerkfehler'}`, true); });
            await fetchDecks();
            renderContent();
          });
          actions.append(pinBtn, forgetBtn);
        }

        if (d.deletable) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'ed-btn danger';
          delBtn.textContent = confirmDeletePath === d.relPath ? 'Wirklich löschen?' : '🗑';
          delBtn.title = 'Eigenes Dokument unter decks/ löschen';
          delBtn.addEventListener('click', () => {
            if (confirmDeletePath !== d.relPath) {
              confirmDeletePath = d.relPath;
              renderContent();
            } else {
              deleteDeck(d.relPath);
            }
          });
          actions.appendChild(delBtn);
        }

        card.append(thumb, top, meta, actions);
        decksGrid.appendChild(card);
      });

      decksSec.appendChild(decksGrid);
    }
    bodyEl.appendChild(decksSec);
  }

  async function open() {
    onCloseOtherDialogs?.();
    if (!modalEl) return;

    const modal = document.createElement('div');
    modal.className = 'ed-start-modal';

    const head = document.createElement('div');
    head.className = 'ed-start-head';

    const brand = document.createElement('div');
    brand.className = 'ed-start-brand';
    brand.innerHTML = `
      <span class="ed-start-logo">S</span>
      <div>
        <div class="ed-start-title">ShowKit Studio - Startbildschirm</div>
        <div class="ed-start-sub">Neue Präsentation mit automatischem Git-Repo &amp; Auto-Save starten oder Dokument öffnen</div>
      </div>
    `;

    const headRight = document.createElement('div');
    headRight.className = 'ed-start-head-right';

    const searchInp = document.createElement('input');
    searchInp.type = 'search';
    searchInp.id = 'start-search-input';
    searchInp.className = 'ed-start-search';
    searchInp.placeholder = 'Vorlagen & Dokumente durchsuchen...';
    searchInp.value = searchQuery;
    searchInp.addEventListener('input', () => {
      searchQuery = searchInp.value;
      renderContent();
    });

    const mdBtn = document.createElement('button');
    mdBtn.type = 'button';
    mdBtn.id = 'btn-start-import-md';
    mdBtn.className = 'ed-btn';
    mdBtn.textContent = '📥 Import (JSON / MD / CSV / HTML)';
    mdBtn.title = 'Deck oder Folien aus JSON, Markdown, CSV/TSV oder ShowKit HTML importieren';
    mdBtn.addEventListener('click', () => {
      close();
      onOpenMarkdownImport?.();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'start-modal-close';
    closeBtn.className = 'ed-btn';
    closeBtn.textContent = '✕ Zurück zum Editor';
    closeBtn.addEventListener('click', close);

    if (typeof onOpenUiTheme === 'function') {
      const uiBtn = document.createElement('button');
      uiBtn.type = 'button';
      uiBtn.id = 'start-btn-ui-theme';
      uiBtn.className = 'ed-btn';
      uiBtn.textContent = '◐ UI';
      uiBtn.title = 'ShowKit Studio-Oberfläche (UI-Theme wechseln)';
      uiBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpenUiTheme(uiBtn);
      });
      headRight.append(searchInp, mdBtn, uiBtn, closeBtn);
    } else {
      headRight.append(searchInp, mdBtn, closeBtn);
    }
    head.append(brand, headRight);

    bodyEl = document.createElement('div');
    bodyEl.className = 'ed-start-body';
    bodyEl.innerHTML = '<div class="ed-git-empty">Lade Vorlagen &amp; Dokumente...</div>';

    modal.append(head, bodyEl);
    modal.addEventListener('click', (e) => e.stopPropagation());

    modalEl.innerHTML = '';
    modalEl.appendChild(modal);
    modalEl.onclick = (e) => {
      if (e.target === modalEl) close();
    };
    modalEl.classList.add('open');
    modalEl.setAttribute('aria-hidden', 'false');

    await fetchDecks();
    if (modalEl.classList.contains('open')) {
      renderContent();
      titleInputEl?.focus?.();
    }
  }

  return { open, close };
}
