import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineApp } from "./sdk/app-contract/server-client.js";

export const name = "yihui-atlas";

const APP_DIR = dirname(fileURLToPath(import.meta.url));
const BASE_TERMS_PATH = join(APP_DIR, "data", "terms.json");
const EXTENDED_TERMS_PATH = join(APP_DIR, "data", "extended_terms.json");

const CATEGORIES = [
  { id: "motion", label: "01 动效节奏", en: "Motion" },
  { id: "camera", label: "02 镜头与剪辑", en: "Camera & Editing" },
  { id: "lighting", label: "03 光线", en: "Lighting" },
  { id: "composition", label: "04 构图与景深", en: "Composition" },
  { id: "typography", label: "05 排版与风格", en: "Typography & Style" },
  { id: "code", label: "06 写代码", en: "Code" },
  { id: "product", label: "07 做产品", en: "Product" },
  { id: "ai", label: "08 跟 AI 协作", en: "Working with AI" },
  { id: "audio", label: "09 声音与配乐", en: "Sound & Music" },
  { id: "architecture", label: "10 建筑与空间", en: "Architecture & Space" },
  { id: "custom", label: "11 我的私有词", en: "Custom" },
];

function readJsonFile(filePath, fallback = []) {
  try {
    if (existsSync(filePath)) {
      return JSON.parse(readFileSync(filePath, "utf8"));
    }
  } catch {
    // ignore
  }
  return fallback;
}

async function readState(sdk) {
  try {
    const raw = await sdk.storage.global.get("glossary_state_v1", null);
    if (raw && typeof raw === "object") {
      return {
        favorites: Array.isArray(raw.favorites) ? raw.favorites : [],
        customTerms: Array.isArray(raw.customTerms) ? raw.customTerms : [],
        syncedTerms: Array.isArray(raw.syncedTerms) ? raw.syncedTerms : null,
        lastSyncedAt: raw.lastSyncedAt || null,
      };
    }
  } catch {
    // ignore
  }
  return { favorites: [], customTerms: [], syncedTerms: null, lastSyncedAt: null };
}

async function writeState(sdk, state) {
  await sdk.storage.global.set("glossary_state_v1", state);
}

function getAllTerms(state) {
  const base = readJsonFile(BASE_TERMS_PATH, []);
  const cachedExtras = state.syncedTerms || [];
  const extended = readJsonFile(EXTENDED_TERMS_PATH, []);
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
  if (category && category !== "all") {
    list = list.filter((t) => t.category === category);
  }
  if (!query || !String(query).trim()) return list;
  const tokens = String(query).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .map((t) => {
      const hay = [
        t.zh || "",
        t.en || "",
        t.slug || "",
        ...(t.aliases || []),
        ...(t.tags || []),
        t.plain || "",
        t.definition || "",
        t.scene || "",
        t.when || "",
      ]
        .join(" ")
        .toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if ((t.zh || "").toLowerCase().includes(tok) || (t.en || "").toLowerCase().includes(tok)) score += 5;
        else if ((t.aliases || []).some((a) => a.toLowerCase().includes(tok))) score += 4;
        else if (hay.includes(tok)) score += 2;
      }
      return { term: t, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.term);
}

async function buildPayload(sdk) {
  const state = await readState(sdk);
  return {
    categories: CATEGORIES,
    terms: getAllTerms(state),
    favorites: state.favorites,
    lastSyncedAt: state.lastSyncedAt,
  };
}

export default defineApp(async (sdk) => {
  await sdk.logger.info("yihui-atlas v2 App loaded");

  // 1. Model-callable lightweight term matcher
  await sdk.tools.register({
    name: "match_yihui_terms",
    description:
      "Search the local Yihui Atlas (136 curated terms across motion, camera, lighting, composition, typography, code, product, ai, audio, and architecture) by plain-language description or keyword, returning precise terminology and prompt templates.",
    sessionPermission: { readOnly: true },
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Plain-language description or keyword to match" },
        category: {
          type: "string",
          description: "Optional category: motion, camera, lighting, composition, typography, code, product, ai, audio, architecture, custom",
        },
        limit: { type: "integer", minimum: 1, maximum: 15, description: "Max results (default 6)" },
      },
      required: ["query"],
    },
    execute: async (args) => {
      const state = await readState(sdk);
      const terms = getAllTerms(state);
      const limit = Math.min(Math.max(Number(args?.limit) || 6, 1), 15);
      const hits = searchTerms(terms, args?.query || "", args?.category).slice(0, limit);
      if (hits.length === 0) {
        return {
          content: [{ type: "text", text: `未在本地 意会图鉴中匹配到「${args?.query || ""}」相关词条。` }],
        };
      }
      const text = hits
        .map(
          (t) =>
            `- **${t.zh} (${t.en})** [${t.category}]\n  大白话：${t.plain}\n  场景：${t.scene || t.when || ""}${t.definition ? `\n  专业定义：${t.definition}` : ""}${t.prompt ? `\n  参考 Prompt：${t.prompt}` : ""}`
        )
        .join("\n\n");
      return {
        content: [{ type: "text", text: `匹配到 ${hits.length} 个专业词条：\n\n${text}` }],
      };
    },
  });

  // 2. Authenticated App routes for the UI panel
  await sdk.routes.register((app) => {
    app.get("/data", async (c) => {
      const payload = await buildPayload(sdk);
      return c.json({ ok: true, ...payload });
    });

    app.post("/favorite", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
      if (!slug) return c.json({ ok: false, error: "missing slug" }, 400);
      const state = await readState(sdk);
      const set = new Set(state.favorites);
      if (set.has(slug)) set.delete(slug);
      else set.add(slug);
      state.favorites = [...set];
      await writeState(sdk, state);
      return c.json({ ok: true, favorites: state.favorites });
    });

    app.post("/custom-term", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      const zh = typeof body?.zh === "string" ? body.zh.trim() : "";
      const plain = typeof body?.plain === "string" ? body.plain.trim() : "";
      if (!zh || !plain) return c.json({ ok: false, error: "zh and plain are required" }, 400);
      const en = typeof body?.en === "string" ? body.en.trim() : "";
      const category = typeof body?.category === "string" ? body.category.trim() : "custom";
      const when = typeof body?.when === "string" ? body.when.trim() : "";
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
      const aliases = Array.isArray(body?.aliases)
        ? body.aliases.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const slug =
        "custom-" +
        (en || zh)
          .toLowerCase()
          .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
          .replace(/^-|-$/g, "") +
        "-" +
        Date.now().toString(36).slice(-4);
      const term = {
        slug,
        zh,
        en: en || "Custom Term",
        aliases,
        category: category || "custom",
        tags: ["私有词库"],
        plain,
        when,
        scene: when,
        prompt,
        isCustom: true,
      };
      const state = await readState(sdk);
      state.customTerms = [term, ...(state.customTerms || [])];
      await writeState(sdk, state);
      const payload = await buildPayload(sdk);
      return c.json({ ok: true, ...payload });
    });

    app.delete("/custom-term/:slug", async (c) => {
      const slug = c.req.param("slug");
      const state = await readState(sdk);
      state.customTerms = (state.customTerms || []).filter((t) => t.slug !== slug);
      state.favorites = (state.favorites || []).filter((s) => s !== slug);
      await writeState(sdk, state);
      const payload = await buildPayload(sdk);
      return c.json({ ok: true, ...payload });
    });
  });
});
