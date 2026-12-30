import * as visuals from '../visuals/index.js';
import { createAtlasApp } from '../ui/app-core.js';

const THEME_STORAGE_KEY = 'yihui-atlas-alma-theme';

function resolveThemeMode() {
  try {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('theme') || '').trim().toLowerCase();
    if (q === 'dark' || q === 'light' || q === 'system') return q;
  } catch {
    // ignore URL parsing errors
  }
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light' || saved === 'system') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'system';
}

function applyTheme(mode) {
  const normalized = mode === 'dark' || mode === 'light' ? mode : 'system';
  const scheme =
    normalized === 'system'
      ? (window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light')
      : normalized;
  const root = document.documentElement;
  root.setAttribute('data-theme', scheme);
  root.setAttribute('data-color-scheme', scheme);
  root.style.colorScheme = scheme;
  return scheme;
}

let currentThemeMode = resolveThemeMode();

function setThemeMode(mode, persist = true) {
  currentThemeMode = mode === 'dark' || mode === 'light' ? mode : 'system';
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, currentThemeMode);
    } catch {
      // ignore storage errors
    }
  }
  return applyTheme(currentThemeMode);
}

async function apiJson(endpoint, options = {}) {
  const res = await fetch(endpoint, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

const atlas = createAtlasApp({
  visuals,
  getHostName() {
    return 'Alma (离线回环 Web)';
  },
  getRefImgUrl(term) {
    if (!term?.ref?.src) return null;
    return `./assets/refs/${term.slug}.webp`;
  },
  getFrameImgUrl(term) {
    if (!term?.ref?.frameSheet || !term?.slug) return null;
    return `./assets/frames/${term.slug}.webp`;
  },
  async init() {
    document.documentElement.classList.add('alma-host');
    applyTheme(currentThemeMode);
    window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
      if (currentThemeMode === 'system') applyTheme('system');
    });
    window.addEventListener('message', (event) => {
      if (event.origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(event.origin)) return;
      const msg = event.data;
      if (msg && msg.type === 'yihui-atlas:theme' && typeof msg.theme === 'string') {
        setThemeMode(msg.theme, false);
      }
    });
    window.__YIHUI_ATLAS_SET_THEME__ = (mode) => setThemeMode(mode, true);
    return { attach: false, send: false };
  },
  async loadData() {
    return await apiJson('./api/data', { method: 'GET' });
  },
  async toggleFavorite(slug) {
    const data = await apiJson('./api/favorite', {
      method: 'POST',
      body: JSON.stringify({ slug }),
    });
    return data.favorites || null;
  },
  async addCustomTerm(input) {
    return await apiJson('./api/custom-term', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  async deleteCustomTerm(slug) {
    return await apiJson(`./api/custom-term/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  },
  async copyText(text) {
    await navigator.clipboard.writeText(text);
  },
  async openExternal() {
    // Strict offline loopback route: never open outbound network URLs automatically;
    // app-core falls back to copying formatted feedback content.
    return false;
  },
});

atlas.boot();
