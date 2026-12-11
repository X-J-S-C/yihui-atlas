import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';

const APP_URI = 'ui://yihui-atlas/app.html';
const RESOURCE_MIME_TYPE = 'text/html;profile=mcp-app';
const REMOTE_TERMS_URL = 'https://vibe.wlongai.com/terms.json';

function parseArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

const SCRIPT_DIR = typeof __dirname !== 'undefined' ? __dirname : path.dirname(process.argv[1]);
const PLUGIN_ROOT = path.resolve(SCRIPT_DIR, '..');
const DATA_DIR = parseArg('--data_dir=') || path.join(PLUGIN_ROOT, 'data');
const STATE_PATH = path.join(DATA_DIR, 'state.json');
const BUNDLED_TERMS_PATH = path.join(PLUGIN_ROOT, 'data', 'terms.json');
const EXTENDED_TERMS_PATH = path.join(PLUGIN_ROOT, 'data', 'extended_terms.json');
const APP_HTML_PATH = process.env.YIHUI_ATLAS_HTML || path.join(SCRIPT_DIR, 'app.html');

const CATEGORIES = [
  { id: 'motion', label: '01 动效节奏', en: 'Motion' },
  { id: 'camera', label: '02 镜头与剪辑', en: 'Camera & Editing' },
  { id: 'lighting', label: '03 光线', en: 'Lighting' },
  { id: 'composition', label: '04 构图与景深', en: 'Composition' },
  { id: 'typography', label: '05 排版与风格', en: 'Typography & Style' },
  { id: 'code', label: '06 写代码', en: 'Code' },
  { id: 'product', label: '07 做产品', en: 'Product' },
  { id: 'ai', label: '08 跟 AI 协作', en: 'Working with AI' },
  { id: 'audio', label: '09 声音与配乐', en: 'Sound & Music' },
  { id: 'architecture', label: '10 建筑与空间', en: 'Architecture & Space' },
  { id: 'custom', label: '11 我的私有词', en: 'Custom' },
];

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        customTerms: Array.isArray(parsed.customTerms) ? parsed.customTerms : [],
        syncedTerms: Array.isArray(parsed.syncedTerms) ? parsed.syncedTerms : null,
        lastSyncedAt: parsed.lastSyncedAt || null,
      };
    }
  } catch {
    // ignore corrupted state and fallback to defaults
  }
  return { favorites: [], customTerms: [], syncedTerms: null, lastSyncedAt: null };
}

function saveState(state) {
  ensureDir(DATA_DIR);
  const tmp = STATE_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STATE_PATH);
}

function loadBundledTerms() {
  try {
    return JSON.parse(fs.readFileSync(BUNDLED_TERMS_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function loadExtendedTerms() {
  try {
    if (fs.existsSync(EXTENDED_TERMS_PATH)) {
      return JSON.parse(fs.readFileSync(EXTENDED_TERMS_PATH, 'utf8'));
    }
  } catch {
    // ignore
  }
  return [];
}

function getAllTerms(state) {
  const base = loadBundledTerms();
  const cachedExtras = state.syncedTerms || [];
  const extended = loadExtendedTerms();
  const custom = (state.customTerms || []).map((t) => ({ ...t, isCustom: true }));
  const seen = new Set();
  const merged = [];
  for (const list of [custom, base, extended, cachedExtras]) {
    for (const item of list) {
      if (!item?.slug || seen.has(item.slug)) continue;
      seen.add(item.slug);
      merged.push(item);
    }
  }
  return merged;
}

function searchTerms(terms, query, category) {
  let list = terms;
  if (category && category !== 'all') {
    list = list.filter((t) => t.category === category);
  }
  if (!query || !query.trim()) return list;
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .map((t) => {
      const hay = [
        t.zh || '',
        t.en || '',
        t.slug || '',
        ...(t.aliases || []),
        ...(t.tags || []),
        t.plain || '',
        t.definition || '',
        t.scene || '',
        t.when || '',
      ]
        .join(' ')
        .toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if ((t.zh || '').toLowerCase().includes(tok) || (t.en || '').toLowerCase().includes(tok)) score += 5;
        else if ((t.aliases || []).some((a) => a.toLowerCase().includes(tok))) score += 4;
        else if (hay.includes(tok)) score += 2;
      }
      return { term: t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.term);
}

function buildPayload(initialFilter = {}) {
  const state = loadState();
  const terms = getAllTerms(state);
  return {
    categories: CATEGORIES,
    terms,
    favorites: state.favorites,
    lastSyncedAt: state.lastSyncedAt,
    initialFilter,
  };
}

const server = new McpServer({
  name: 'yihui-atlas',
  version: '3.0.0',
});

// UI Resource
server.registerResource(
  'yihui-atlas-app',
  APP_URI,
  {
    title: '意会图鉴',
    description: '交互式视觉、动效、镜头、光线与 AI 协作专业术语图鉴',
    mimeType: RESOURCE_MIME_TYPE,
    _meta: {
      ui: {
        prefersBorder: false,
        csp: {
          resourceDomains: ['https://vibe.wlongai.com'],
        },
      },
    },
  },
  async () => {
    const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: RESOURCE_MIME_TYPE,
          text: html,
        },
      ],
    };
  }
);

// 1. Primary UI Entrypoint Tool (Side Pane + Global Sidebar + Inline)
server.registerTool(
  'open_yihui_atlas',
  {
    title: '意会图鉴',
    description:
      'Open the interactive Yihui Atlas UI (visual motion/camera/lighting/composition/code/AI terminology picker with live demos, favorites, and prompt composer). All arguments are optional.',
    inputSchema: {
      query: z.string().optional().describe('Optional search query to pre-filter terms'),
      category: z.string().optional().describe('Optional category id: motion, camera, lighting, composition, typography, code, product, ai, custom'),
      slug: z.string().optional().describe('Optional term slug to open directly in detail drawer'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '意会图鉴' },
          { type: 'global', title: '意会图鉴' },
        ],
      },
    },
  },
  async (args = {}) => {
    const payload = buildPayload({
      query: args.query || '',
      category: args.category || 'all',
      slug: args.slug || '',
    });
    const matched = searchTerms(payload.terms, args.query, args.category);
    const summary = args.query
      ? `已打开 意会图鉴，匹配「${args.query}」共 ${matched.length} 个词条。`
      : `已打开 意会图鉴（共 ${payload.terms.length} 个专业词条，支持实时动效示意、多选挂入对话与自定义扩展）。`;
    return {
      content: [{ type: 'text', text: summary }],
      structuredContent: payload,
    };
  }
);

// 2. Model-callable lightweight term matcher
server.registerTool(
  'match_yihui_terms',
  {
    title: '匹配专业术语',
    description:
      'Search local Yihui Atlas terms (motion, camera, lighting, composition, typography, code, product, AI) by plain-language description or keyword, returning precise terminology and prompt templates.',
    inputSchema: {
      query: z.string().describe('Plain-language description or keyword to match'),
      category: z.string().optional().describe('Optional category filter'),
      limit: z.number().int().min(1).max(15).optional().describe('Max results (default 6)'),
    },
  },
  async ({ query, category, limit = 6 }) => {
    const state = loadState();
    const terms = getAllTerms(state);
    const hits = searchTerms(terms, query, category).slice(0, limit);
    if (hits.length === 0) {
      return {
        content: [{ type: 'text', text: `未在本地词库中匹配到「${query}」相关词条。` }],
      };
    }
    const text = hits
      .map(
        (t) =>
          `- **${t.zh} (${t.en})** [${t.category}]\n  大白话：${t.plain}\n  场景：${t.scene || t.when || ''}${t.definition ? `\n  专业定义：${t.definition}` : ''}${t.prompt ? `\n  参考 Prompt：${t.prompt}` : ''}`
      )
      .join('\n\n');
    return {
      content: [{ type: 'text', text: `匹配到 ${hits.length} 个专业词条：\n\n${text}` }],
      structuredContent: { query, count: hits.length, matches: hits },
    };
  }
);

// 3. App-only tools (invisible to model, zero context overhead)
server.registerTool(
  'glossary_get_data',
  {
    title: 'Get Glossary Data',
    description: 'Internal app tool to load all glossary terms and favorites.',
    inputSchema: {},
    _meta: { ui: { visibility: ['app'] } },
  },
  async () => {
    const payload = buildPayload({});
    return {
      content: [{ type: 'text', text: `Loaded ${payload.terms.length} terms.` }],
      structuredContent: payload,
    };
  }
);

server.registerTool(
  'glossary_toggle_favorite',
  {
    title: 'Toggle Favorite Term',
    description: 'Internal app tool to persist favorite state for a term slug.',
    inputSchema: {
      slug: z.string(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ slug }) => {
    const state = loadState();
    const set = new Set(state.favorites);
    if (set.has(slug)) set.delete(slug);
    else set.add(slug);
    state.favorites = [...set];
    saveState(state);
    return {
      content: [{ type: 'text', text: `Updated favorites (${state.favorites.length}).` }],
      structuredContent: { favorites: state.favorites },
    };
  }
);

server.registerTool(
  'glossary_add_custom_term',
  {
    title: 'Add Custom Term',
    description: 'Internal app tool to add a user-defined custom term to local glossary.',
    inputSchema: {
      zh: z.string().min(1),
      en: z.string().optional().default(''),
      category: z.string().optional().default('custom'),
      plain: z.string().min(1),
      when: z.string().optional().default(''),
      prompt: z.string().optional().default(''),
      aliases: z.array(z.string()).optional().default([]),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async (input) => {
    const state = loadState();
    const slug =
      'custom-' +
      (input.en || input.zh)
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now().toString(36).slice(-4);
    const term = {
      slug,
      zh: input.zh.trim(),
      en: (input.en || '').trim() || 'Custom Term',
      aliases: input.aliases || [],
      category: input.category || 'custom',
      tags: ['私有词库'],
      plain: input.plain.trim(),
      when: (input.when || '').trim(),
      scene: (input.when || '').trim(),
      prompt: (input.prompt || '').trim(),
      isCustom: true,
    };
    state.customTerms = [term, ...(state.customTerms || [])];
    saveState(state);
    const payload = buildPayload({});
    return {
      content: [{ type: 'text', text: `Added custom term ${term.zh}.` }],
      structuredContent: payload,
    };
  }
);

server.registerTool(
  'glossary_delete_custom_term',
  {
    title: 'Delete Custom Term',
    description: 'Internal app tool to delete a custom term by slug.',
    inputSchema: {
      slug: z.string(),
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  async ({ slug }) => {
    const state = loadState();
    state.customTerms = (state.customTerms || []).filter((t) => t.slug !== slug);
    state.favorites = (state.favorites || []).filter((s) => s !== slug);
    saveState(state);
    const payload = buildPayload({});
    return {
      content: [{ type: 'text', text: `Deleted custom term ${slug}.` }],
      structuredContent: payload,
    };
  }
);

server.registerTool(
  'glossary_sync_remote',
  {
    title: 'Sync Remote Terms',
    description: 'Internal app tool to refresh glossary terms from vibe.wlongai.com/terms.json.',
    inputSchema: {},
    _meta: { ui: { visibility: ['app'] } },
  },
  async () => {
    const res = await fetch(REMOTE_TERMS_URL, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${REMOTE_TERMS_URL}`);
    }
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      throw new Error('Unexpected terms.json format');
    }
    const state = loadState();
    state.syncedTerms = data;
    state.lastSyncedAt = new Date().toISOString();
    saveState(state);
    const payload = buildPayload({});
    return {
      content: [{ type: 'text', text: `Synced ${data.length} terms from vibe.wlongai.com.` }],
      structuredContent: payload,
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[yihui-atlas] fatal:', err);
  process.exit(1);
});
