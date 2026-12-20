import { hana } from './sdk.js';
import * as visuals from './yihui-visuals.js';
import { createAtlasApp } from '../ui/app-core.js';

function applyThemeFromSnapshot(snap) {
  const root = document.documentElement;
  if (snap?.theme && typeof snap.theme === 'string') {
    root.setAttribute('data-theme', snap.theme);
  }
  const isDark =
    snap?.appearance === 'dark' ||
    (typeof snap?.theme === 'string' && /dark|night|obsidian|noir|midnight/i.test(snap.theme)) ||
    (!snap?.appearance && !snap?.theme && window.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
  root.setAttribute('data-color-scheme', isDark ? 'dark' : 'light');
  root.style.colorScheme = isDark ? 'dark' : 'light';
}

function syncTitlebarInteractiveRegions() {
  if (typeof hana?.surface?.setInteractiveRegions !== 'function') return;
  const selectors = ['#brand-reset', '.search-wrap', '#ai-read-btn', '#feedback-btn', '#add-btn', '#fav-top-btn'];
  const regions = [];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      regions.push({
        x: Math.round(r.left),
        y: Math.round(r.top),
        width: Math.round(r.width),
        height: Math.round(r.height),
      });
    }
  }
  try {
    hana.surface.setInteractiveRegions(regions);
  } catch {
    // Ignore on surfaces without translucent titlebar support
  }
}

async function apiJson(path, options = {}) {
  const reqInit = {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  };
  let res;
  let useHanaApi = false;
  try {
    useHanaApi = typeof hana?.api?.fetch === 'function';
  } catch {
    useHanaApi = false;
  }
  if (useHanaApi) {
    res = await hana.api.fetch(path, reqInit);
  } else {
    res = await fetch(path.startsWith('/') ? `.${path}` : path, reqInit);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.ok === false) {
    throw new Error(data?.error || `HTTP ${res.status}`);
  }
  return data;
}

const atlas = createAtlasApp({
  visuals,
  getHostName() {
    return '小花 (Hana)';
  },
  getRefImgUrl(term) {
    if (!term?.ref?.src) return null;
    return `./assets/refs/${term.slug}.webp`;
  },
  onLayoutChanged() {
    syncTitlebarInteractiveRegions();
  },
  async init() {
    document.documentElement.classList.add('hana-host');
    if (hana.theme?.getSnapshot) applyThemeFromSnapshot(hana.theme.getSnapshot());
    if (hana.theme?.subscribe) hana.theme.subscribe(applyThemeFromSnapshot);
    await hana.ready();
    if (hana.theme?.getSnapshot) applyThemeFromSnapshot(hana.theme.getSnapshot());
    syncTitlebarInteractiveRegions();
    let resizeRaf = 0;
    window.addEventListener('resize', () => {
      if (resizeRaf) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0;
        syncTitlebarInteractiveRegions();
      });
    });
    return {
      attach: false,
      send: typeof hana?.session?.startTurn === 'function',
    };
  },
  async loadData() {
    return await apiJson('/data', { method: 'GET' });
  },
  async toggleFavorite(slug) {
    const data = await apiJson('/favorite', {
      method: 'POST',
      body: JSON.stringify({ slug }),
    });
    return data.favorites || null;
  },
  async addCustomTerm(input) {
    return await apiJson('/custom-term', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  async deleteCustomTerm(slug) {
    return await apiJson(`/custom-term/${encodeURIComponent(slug)}`, { method: 'DELETE' });
  },
  async copyText(text) {
    if (typeof hana?.clipboard?.writeText === 'function') {
      await hana.clipboard.writeText(text);
      return;
    }
    await navigator.clipboard.writeText(text);
  },
  async openExternal(url) {
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    return !!win;
  },
  async sendToChat(_items, prompt) {
    if (typeof hana?.session?.startTurn === 'function') {
      await hana.session.startTurn({ text: prompt });
      return;
    }
    throw new Error('当前页面不支持直发对话');
  },
});

atlas.boot();
