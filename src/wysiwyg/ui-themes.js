/**
 * @file ui-themes.js: Isolated UI-theme tokens (`--ui-*`) for ShowKit Studio chrome.
 * Strictly separated from slide theme tokens (`--bg`, `--txt`, `--blue`, ...) so
 * changing the Studio appearance never alters the presentation canvas.
 */

export const STUDIO_UI_THEME_KEY = 'showkit:studio:ui-theme';
export const STUDIO_UI_ACCENT_KEY = 'showkit:studio:ui-accent';

export const STUDIO_UI_THEMES = [
  {
    id: 'midnight',
    name: 'Midnight Studio',
    description: 'Tiefes Navy-Blau (Standard)',
    isLight: false,
    preview: ['#070d1a', '#0f172a', '#38bdf8'],
    tokens: {
      '--ui-bg': '#070d1a',
      '--ui-panel': '#0f172a',
      '--ui-panel-alt': '#0b1324',
      '--ui-surface': '#131d31',
      '--ui-surface-hover': '#17243d',
      '--ui-surface-2': '#1e293b',
      '--ui-stage-well': '#060b16',
      '--ui-input-bg': '#0f172a',
      '--ui-border': '#1e293b',
      '--ui-border-strong': '#334155',
      '--ui-txt': '#e2e8f0',
      '--ui-txt-strong': '#f8fafc',
      '--ui-mut': '#94a3b8',
      '--ui-dim': '#64748b',
      '--ui-accent': '#38bdf8',
      '--ui-accent-strong': '#0284c7',
      '--ui-accent-soft': 'rgba(56, 189, 248, 0.14)',
      '--ui-accent-ink': '#ffffff',
      '--ui-ok': '#34d399',
      '--ui-warn': '#fbbf24',
      '--ui-danger': '#f87171',
      '--ui-shadow': 'rgba(0, 0, 0, 0.65)',
      '--ui-backdrop': 'rgba(2, 6, 23, 0.72)'
    }
  },
  {
    id: 'graphite',
    name: 'Graphite Pro',
    description: 'Neutrales Anthrazit (farbecht)',
    isLight: false,
    preview: ['#141416', '#1c1c1f', '#60a5fa'],
    tokens: {
      '--ui-bg': '#141416',
      '--ui-panel': '#1c1c1f',
      '--ui-panel-alt': '#18181b',
      '--ui-surface': '#232327',
      '--ui-surface-hover': '#2c2c31',
      '--ui-surface-2': '#2e2e34',
      '--ui-stage-well': '#111113',
      '--ui-input-bg': '#141416',
      '--ui-border': '#2e2e34',
      '--ui-border-strong': '#3f3f46',
      '--ui-txt': '#e4e4e7',
      '--ui-txt-strong': '#fafafa',
      '--ui-mut': '#a1a1aa',
      '--ui-dim': '#71717a',
      '--ui-accent': '#60a5fa',
      '--ui-accent-strong': '#2563eb',
      '--ui-accent-soft': 'rgba(96, 165, 250, 0.15)',
      '--ui-accent-ink': '#ffffff',
      '--ui-ok': '#34d399',
      '--ui-warn': '#fbbf24',
      '--ui-danger': '#f87171',
      '--ui-shadow': 'rgba(0, 0, 0, 0.68)',
      '--ui-backdrop': 'rgba(9, 9, 11, 0.74)'
    }
  },
  {
    id: 'paper',
    name: 'Daylight Paper',
    description: 'Helles Studio fuer Tageslicht',
    isLight: true,
    preview: ['#f1f5f9', '#ffffff', '#0284c7'],
    tokens: {
      '--ui-bg': '#f1f5f9',
      '--ui-panel': '#ffffff',
      '--ui-panel-alt': '#f8fafc',
      '--ui-surface': '#ffffff',
      '--ui-surface-hover': '#f1f5f9',
      '--ui-surface-2': '#e2e8f0',
      '--ui-stage-well': '#cbd5e1',
      '--ui-input-bg': '#ffffff',
      '--ui-border': '#e2e8f0',
      '--ui-border-strong': '#cbd5e1',
      '--ui-txt': '#1e293b',
      '--ui-txt-strong': '#0f172a',
      '--ui-mut': '#475569',
      '--ui-dim': '#64748b',
      '--ui-accent': '#0284c7',
      '--ui-accent-strong': '#0369a1',
      '--ui-accent-soft': 'rgba(2, 132, 199, 0.12)',
      '--ui-accent-ink': '#ffffff',
      '--ui-ok': '#059669',
      '--ui-warn': '#d97706',
      '--ui-danger': '#dc2626',
      '--ui-shadow': 'rgba(15, 23, 42, 0.16)',
      '--ui-backdrop': 'rgba(15, 23, 42, 0.45)'
    }
  },
  {
    id: 'sayt',
    name: 'SAYT Minimal',
    description: 'Klares Schwarz/Weiss-Monochrom',
    isLight: true,
    preview: ['#fafafa', '#ffffff', '#18181b'],
    tokens: {
      '--ui-bg': '#fafafa',
      '--ui-panel': '#ffffff',
      '--ui-panel-alt': '#f4f4f5',
      '--ui-surface': '#ffffff',
      '--ui-surface-hover': '#f4f4f5',
      '--ui-surface-2': '#e4e4e7',
      '--ui-stage-well': '#d4d4d8',
      '--ui-input-bg': '#ffffff',
      '--ui-border': '#e4e4e7',
      '--ui-border-strong': '#a1a1aa',
      '--ui-txt': '#18181b',
      '--ui-txt-strong': '#09090b',
      '--ui-mut': '#52525b',
      '--ui-dim': '#71717a',
      '--ui-accent': '#18181b',
      '--ui-accent-strong': '#09090b',
      '--ui-accent-soft': 'rgba(24, 24, 27, 0.1)',
      '--ui-accent-ink': '#ffffff',
      '--ui-ok': '#059669',
      '--ui-warn': '#d97706',
      '--ui-danger': '#dc2626',
      '--ui-shadow': 'rgba(9, 9, 11, 0.14)',
      '--ui-backdrop': 'rgba(9, 9, 11, 0.42)'
    }
  },
  {
    id: 'nord',
    name: 'Nord Frost',
    description: 'Kuehles nordisches Schieferblau',
    isLight: false,
    preview: ['#242933', '#2e3440', '#88c0d0'],
    tokens: {
      '--ui-bg': '#242933',
      '--ui-panel': '#2e3440',
      '--ui-panel-alt': '#292e39',
      '--ui-surface': '#3b4252',
      '--ui-surface-hover': '#434c5e',
      '--ui-surface-2': '#4c566a',
      '--ui-stage-well': '#1d212a',
      '--ui-input-bg': '#242933',
      '--ui-border': '#3b4252',
      '--ui-border-strong': '#4c566a',
      '--ui-txt': '#e5e9f0',
      '--ui-txt-strong': '#eceff4',
      '--ui-mut': '#d8dee9',
      '--ui-dim': '#9aa5b8',
      '--ui-accent': '#88c0d0',
      '--ui-accent-strong': '#5e81ac',
      '--ui-accent-soft': 'rgba(136, 192, 208, 0.16)',
      '--ui-accent-ink': '#0f172a',
      '--ui-ok': '#a3be8c',
      '--ui-warn': '#ebcb8b',
      '--ui-danger': '#bf616a',
      '--ui-shadow': 'rgba(0, 0, 0, 0.55)',
      '--ui-backdrop': 'rgba(15, 19, 26, 0.7)'
    }
  },
  {
    id: 'emerald',
    name: 'Forest Studio',
    description: 'Dunkles Smaragd-Schiefer-UI',
    isLight: false,
    preview: ['#071512', '#0c201b', '#34d399'],
    tokens: {
      '--ui-bg': '#071512',
      '--ui-panel': '#0c201b',
      '--ui-panel-alt': '#091a16',
      '--ui-surface': '#122c25',
      '--ui-surface-hover': '#18382f',
      '--ui-surface-2': '#1e4238',
      '--ui-stage-well': '#05100d',
      '--ui-input-bg': '#071512',
      '--ui-border': '#1a3a31',
      '--ui-border-strong': '#265347',
      '--ui-txt': '#e2f2ec',
      '--ui-txt-strong': '#f0fdf9',
      '--ui-mut': '#8fb8aa',
      '--ui-dim': '#5f8a7c',
      '--ui-accent': '#34d399',
      '--ui-accent-strong': '#059669',
      '--ui-accent-soft': 'rgba(52, 211, 153, 0.15)',
      '--ui-accent-ink': '#052e16',
      '--ui-ok': '#34d399',
      '--ui-warn': '#fbbf24',
      '--ui-danger': '#f87171',
      '--ui-shadow': 'rgba(0, 0, 0, 0.65)',
      '--ui-backdrop': 'rgba(3, 12, 10, 0.72)'
    }
  },
  {
    id: 'espresso',
    name: 'Warm Espresso',
    description: 'Warmes Sepia fuer abends',
    isLight: false,
    preview: ['#171210', '#211a16', '#f59e0b'],
    tokens: {
      '--ui-bg': '#171210',
      '--ui-panel': '#211a16',
      '--ui-panel-alt': '#1b1512',
      '--ui-surface': '#2b221d',
      '--ui-surface-hover': '#362b25',
      '--ui-surface-2': '#42352e',
      '--ui-stage-well': '#120e0c',
      '--ui-input-bg': '#171210',
      '--ui-border': '#382c25',
      '--ui-border-strong': '#4f3f35',
      '--ui-txt': '#f5ece6',
      '--ui-txt-strong': '#fffaf6',
      '--ui-mut': '#bfa89b',
      '--ui-dim': '#8c7669',
      '--ui-accent': '#f59e0b',
      '--ui-accent-strong': '#d97706',
      '--ui-accent-soft': 'rgba(245, 158, 11, 0.16)',
      '--ui-accent-ink': '#1c1917',
      '--ui-ok': '#34d399',
      '--ui-warn': '#fbbf24',
      '--ui-danger': '#f87171',
      '--ui-shadow': 'rgba(0, 0, 0, 0.68)',
      '--ui-backdrop': 'rgba(15, 10, 8, 0.74)'
    }
  }
];

export const STUDIO_UI_DYNAMIC_MODES = [
  { id: 'system', name: 'System folgen', description: 'Passt sich automatisch an macOS Hell/Dunkel an' },
  { id: 'match-deck', name: 'Folien-Theme folgen', description: 'Leitet Studio-Modus & Akzent vom aktiven Deck-Theme ab' }
];

export const STUDIO_UI_ACCENT_PRESETS = [
  { label: 'Standard', color: '' },
  { label: 'Sky', color: '#38bdf8' },
  { label: 'Indigo', color: '#818cf8' },
  { label: 'Emerald', color: '#34d399' },
  { label: 'Amber', color: '#f59e0b' },
  { label: 'Rose', color: '#fb7185' }
];

function hexLuminance(hex) {
  if (typeof hex !== 'string') return 0;
  const clean = hex.trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return 0;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '').trim().replace(/^#/, '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function resolveStudioUiTheme(modeId = 'midnight', opts = {}) {
  const rawMode = String(modeId || 'midnight').trim() || 'midnight';
  let base = STUDIO_UI_THEMES.find((t) => t.id === rawMode) || null;
  let derivedAccent = '';

  if (!base && rawMode === 'system') {
    let prefersLight = Boolean(opts.prefersLight);
    if (opts.prefersLight === undefined && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      } catch (_) {}
    }
    base = STUDIO_UI_THEMES.find((t) => t.id === (prefersLight ? 'paper' : 'midnight')) || STUDIO_UI_THEMES[0];
  } else if (!base && rawMode === 'match-deck') {
    const dt = opts.deckTheme && typeof opts.deckTheme === 'object' ? opts.deckTheme : null;
    const bgLum = dt?.bg ? hexLuminance(dt.bg) : 0.05;
    const isLightDeck = bgLum > 0.45;
    const deckAccent = dt?.blue || dt?.accent || '';
    const isMonoLight = isLightDeck && (!deckAccent || Math.abs(hexLuminance(deckAccent) - bgLum) > 0.5 && String(deckAccent).toLowerCase() === '#0f172a');
    const targetId = isLightDeck ? (isMonoLight ? 'sayt' : 'paper') : 'graphite';
    base = STUDIO_UI_THEMES.find((t) => t.id === targetId) || STUDIO_UI_THEMES[0];
    if (deckAccent && /^#[0-9a-fA-F]{3,6}$/.test(String(deckAccent).trim())) {
      derivedAccent = String(deckAccent).trim();
    }
  }

  if (!base) base = STUDIO_UI_THEMES[0];
  const tokens = { ...base.tokens };
  const customAccent = typeof opts.customAccent === 'string' && /^#[0-9a-fA-F]{3,6}$/.test(opts.customAccent.trim())
    ? opts.customAccent.trim()
    : derivedAccent;

  if (customAccent) {
    tokens['--ui-accent'] = customAccent;
    tokens['--ui-accent-strong'] = customAccent;
    tokens['--ui-accent-soft'] = hexToRgba(customAccent, base.isLight ? 0.12 : 0.16);
    tokens['--ui-accent-ink'] = hexLuminance(customAccent) > 0.48 ? '#0f172a' : '#ffffff';
  }

  return {
    id: base.id,
    modeId: rawMode,
    name: base.name,
    isLight: Boolean(base.isLight),
    tokens
  };
}

export function loadStudioUiThemePref() {
  let modeId = 'midnight';
  let customAccent = '';
  try {
    if (typeof localStorage !== 'undefined') {
      modeId = localStorage.getItem(STUDIO_UI_THEME_KEY) || 'midnight';
      customAccent = localStorage.getItem(STUDIO_UI_ACCENT_KEY) || '';
    }
  } catch (_) {}
  return { modeId, customAccent };
}

export function saveStudioUiThemePref(modeId, customAccent) {
  try {
    if (typeof localStorage !== 'undefined') {
      if (modeId) localStorage.setItem(STUDIO_UI_THEME_KEY, String(modeId));
      if (customAccent !== undefined) {
        if (customAccent) localStorage.setItem(STUDIO_UI_ACCENT_KEY, String(customAccent));
        else localStorage.removeItem(STUDIO_UI_ACCENT_KEY);
      }
    }
  } catch (_) {}
}

export function applyStudioUiTheme(modeId, targetEl, opts = {}) {
  const resolved = resolveStudioUiTheme(modeId, opts);
  const targets = [];
  if (typeof document !== 'undefined' && document.documentElement) {
    targets.push(document.documentElement);
  }
  if (targetEl && targetEl !== (typeof document !== 'undefined' ? document.documentElement : null)) {
    targets.push(targetEl);
  }
  targets.forEach((el) => {
    if (!el || !el.style) return;
    Object.entries(resolved.tokens).forEach(([k, v]) => {
      el.style.setProperty(k, v);
    });
    el.style.colorScheme = resolved.isLight ? 'light' : 'dark';
    if (el.dataset) {
      el.dataset.uiTheme = resolved.id;
      el.dataset.uiMode = resolved.modeId;
      el.dataset.uiScheme = resolved.isLight ? 'light' : 'dark';
    }
  });
  return resolved;
}
