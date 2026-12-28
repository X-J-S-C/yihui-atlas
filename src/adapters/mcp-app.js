import { App, applyDocumentTheme, applyHostStyleVariables, applyHostFonts } from '@modelcontextprotocol/ext-apps';
import * as visuals from '../visuals/index.js';
import { createAtlasApp } from '../ui/app-core.js';

function applyFallbackSystemTheme() {
  const isDark = !!window.matchMedia?.('(prefers-color-scheme: dark)')?.matches;
  const scheme = isDark ? 'dark' : 'light';
  document.documentElement.setAttribute('data-color-scheme', scheme);
  document.documentElement.style.colorScheme = scheme;
}

function applyAtlasHostTheme(ctx) {
  if (!ctx) return;
  if (ctx.theme === 'dark' || ctx.theme === 'light') {
    applyDocumentTheme(ctx.theme);
    document.documentElement.setAttribute('data-color-scheme', ctx.theme);
    document.documentElement.style.colorScheme = ctx.theme;
  }
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
}

function applyMcpHostContext(ctx) {
  applyAtlasHostTheme(ctx);
}

const app = new App({ name: '意会图鉴', version: '3.1.1' }, {});
let connected = false;
let connectSettled = null;
let detectedHost = 'Antigravity / Claude Desktop';

const REF_BATCH_MAX = 24;
const REF_BATCH_WINDOW_MS = 16;
const refCache = new Map();
const refInFlight = new Map();
let pendingRefQueue = [];
let pendingRefTimer = null;

function flushRefQueue() {
  if (pendingRefTimer !== null) {
    clearTimeout(pendingRefTimer);
    pendingRefTimer = null;
  }
  while (pendingRefQueue.length > 0) {
    const batch = pendingRefQueue.splice(0, REF_BATCH_MAX);
    const slugs = batch.map((item) => item.slug);
    app
      .callServerTool({ name: 'glossary_get_ref_images', arguments: { slugs } })
      .then((res) => {
        const images = res?.structuredContent?.images || {};
        for (const item of batch) {
          const url =
            typeof images[item.slug] === 'string' && images[item.slug].startsWith('data:image/')
              ? images[item.slug]
              : null;
          refCache.set(item.slug, url);
          refInFlight.delete(item.slug);
          item.resolve(url);
        }
      })
      .catch(() => {
        for (const item of batch) {
          refInFlight.delete(item.slug);
          item.resolve(null);
        }
      });
  }
}

async function loadRefImages(slugs) {
  const list = Array.isArray(slugs) ? slugs : [slugs];
  const unique = [];
  const seen = new Set();
  for (const s of list) {
    if (typeof s !== 'string' || !s || seen.has(s)) continue;
    seen.add(s);
    unique.push(s);
  }
  if (unique.length === 0) return {};

  if (!connected && connectSettled) {
    await connectSettled;
  }

  const out = {};
  const tasks = [];
  const embedded = window.__EMBEDDED_REFS__ || {};

  for (const slug of unique) {
    if (refCache.has(slug)) {
      const cached = refCache.get(slug);
      if (cached) out[slug] = cached;
      continue;
    }
    if (embedded[slug]) {
      refCache.set(slug, embedded[slug]);
      out[slug] = embedded[slug];
      continue;
    }
    if (!connected) continue;

    let promise = refInFlight.get(slug);
    if (!promise) {
      let resolveFn;
      promise = new Promise((resolve) => {
        resolveFn = resolve;
      });
      refInFlight.set(slug, promise);
      pendingRefQueue.push({ slug, resolve: resolveFn });
    }
    tasks.push(
      promise.then((url) => {
        if (url) out[slug] = url;
      })
    );
  }

  if (pendingRefQueue.length >= REF_BATCH_MAX) {
    flushRefQueue();
  } else if (pendingRefQueue.length > 0 && pendingRefTimer === null) {
    pendingRefTimer = setTimeout(flushRefQueue, REF_BATCH_WINDOW_MS);
  }

  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
  return out;
}

const atlas = createAtlasApp({
  visuals,
  getHostName() {
    return detectedHost;
  },
  getRefImgUrl(term) {
    if (!term?.slug) return null;
    if (refCache.has(term.slug)) return refCache.get(term.slug);
    const embedded = window.__EMBEDDED_REFS__?.[term.slug];
    if (embedded) {
      refCache.set(term.slug, embedded);
      return embedded;
    }
    return null;
  },
  loadRefImages,
  async init({ applyPayload, onToolInput }) {
    applyFallbackSystemTheme();
    window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
      if (!connected) applyFallbackSystemTheme();
    });
    app.ontoolinput = ({ arguments: args }) => onToolInput(args);
    app.ontoolresult = (result) => {
      connected = true;
      if (result?.structuredContent) applyPayload(result.structuredContent);
    };
    app.onhostcontextchanged = (ctx) => {
      applyMcpHostContext(ctx);
    };

    const connectAttempt = Promise.race([
      app.connect(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1800)),
    ]);
    connectSettled = connectAttempt.then(
      () => {
        connected = true;
      },
      () => {
        connected = false;
      }
    );

    try {
      await connectAttempt;
      connected = true;
      document.documentElement.classList.add('mcp-host');
      applyMcpHostContext(app.getHostContext());
      const hv = typeof app.getHostVersion === 'function' ? app.getHostVersion() : null;
      if (hv?.name) {
        if (/claude/i.test(hv.name)) {
          detectedHost = 'Claude 桌面端';
          document.documentElement.classList.add('claude-desktop-host');
        } else if (/antigravity/i.test(hv.name)) detectedHost = '反重力 (Antigravity)';
        else detectedHost = hv.name;
      }
      const caps = app.getHostCapabilities() || {};
      return {
        attach: !!caps.updateModelContext,
        send: !!caps.message,
      };
    } catch {
      connected = false;
      detectedHost = '离线预览';
      return { attach: false, send: false };
    }
  },
  async loadData() {
    if (!connected) {
      if (window.__FALLBACK_PAYLOAD__) return window.__FALLBACK_PAYLOAD__;
      return { categories: [], terms: [], favorites: [] };
    }
    const res = await app.callServerTool({ name: 'glossary_get_data', arguments: {} });
    return res?.structuredContent || null;
  },
  async toggleFavorite(slug) {
    if (!connected) return null;
    const res = await app.callServerTool({ name: 'glossary_toggle_favorite', arguments: { slug } });
    return res?.structuredContent?.favorites || null;
  },
  async addCustomTerm(input) {
    if (!connected) throw new Error('离线预览模式无法写入词库');
    const res = await app.callServerTool({ name: 'glossary_add_custom_term', arguments: input });
    return res?.structuredContent || null;
  },
  async deleteCustomTerm(slug) {
    if (!connected) throw new Error('离线预览模式无法删除词条');
    const res = await app.callServerTool({ name: 'glossary_delete_custom_term', arguments: { slug } });
    return res?.structuredContent || null;
  },
  async copyText(text) {
    await navigator.clipboard.writeText(text);
  },
  async openExternal(url) {
    if (connected && typeof app.openLink === 'function') {
      try {
        const res = await app.openLink({ url });
        if (!res?.isError) return true;
      } catch {
        // fallback below
      }
    }
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    return !!win;
  },
  async attachContext(items) {
    const uiMeta = (t) => ({
      label: `术语: ${t.zh}`,
      description: t.plain,
      ...(items.length >= 2 ? { group: { label: `意会图鉴 (${items.length} 词)` } } : {}),
    });
    await app.updateModelContext({
      content: items.map((t) => ({
        type: 'text',
        text: `[意会] ${t.zh} (${t.en}): ${t.plain}${t.definition ? ` | 定义: ${t.definition}` : ''}${t.prompt ? ` | 参考: ${t.prompt}` : ''}`,
        _meta: { 'com.google.antigravity/ui': uiMeta(t) },
      })),
    });
  },
  async sendToChat(_items, prompt) {
    await app.sendMessage({
      role: 'user',
      content: [{ type: 'text', text: prompt }],
    });
  },
});

atlas.boot();
