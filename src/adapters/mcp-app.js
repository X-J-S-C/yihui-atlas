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

const app = new App({ name: '意会图鉴', version: '3.2.0' }, {});
let connected = false;
let detectedHost = 'Antigravity / Claude Desktop';

const atlas = createAtlasApp({
  visuals,
  getHostName() {
    return detectedHost;
  },
  getRefImgUrl(term) {
    if (!term) return null;
    return window.__EMBEDDED_REFS__?.[term.slug] || null;
  },
  async init({ applyPayload, onToolInput }) {
    applyFallbackSystemTheme();
    window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
      if (!connected) applyFallbackSystemTheme();
    });
    app.ontoolinput = ({ arguments: args }) => onToolInput(args);
    app.ontoolresult = (result) => {
      if (result?.structuredContent) applyPayload(result.structuredContent);
    };
    app.onhostcontextchanged = (ctx) => {
      applyMcpHostContext(ctx);
    };

    try {
      await Promise.race([
        app.connect(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1800)),
      ]);
      connected = true;
      document.documentElement.classList.add('mcp-host');
      applyMcpHostContext(app.getHostContext());
      const hv = typeof app.getHostVersion === 'function' ? app.getHostVersion() : null;
      if (hv?.name) {
        if (/claude/i.test(hv.name)) {
          detectedHost = 'Claude 桌面端';
          document.documentElement.classList.add('claude-desktop-host');
        }
        else if (/antigravity/i.test(hv.name)) detectedHost = '反重力 (Antigravity)';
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
