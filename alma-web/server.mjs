// src/alma-server.js
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// src/shared/categories.js
var CATEGORY_GROUPS = [
  { id: "visual", label: "\u89C6\u89C9\u9759\u6001", en: "Visual Stillness" },
  { id: "temporal", label: "\u65F6\u7A7A\u52A8\u6001", en: "Time & Motion" },
  { id: "audio", label: "\u542C\u89C9\u901A\u611F", en: "Sound & Synesthesia" },
  { id: "spatial", label: "\u5B9E\u4F53\u7A7A\u95F4\u4E0E\u9020\u7269", en: "Space & Craft" },
  { id: "digital", label: "\u6570\u5B57\u754C\u9762\u4E0E\u5DE5\u7A0B", en: "Digital & Engineering" }
];
var CATEGORIES = [
  { id: "motion", label: "01 \u52A8\u6548\u8282\u594F", en: "Motion & Kinetics", group: "temporal", badge: "MOTION" },
  { id: "camera", label: "02 \u955C\u5934\u4E0E\u526A\u8F91", en: "Camera & Editing", group: "temporal", badge: "CAMERA" },
  { id: "lighting", label: "03 \u5149\u7EBF\u4E0E\u5F71\u8C03", en: "Lighting & Shadow", group: "visual", badge: "LIGHT" },
  { id: "composition", label: "04 \u6784\u56FE\u4E0E\u666F\u6DF1", en: "Composition & Depth", group: "visual", badge: "FRAME" },
  { id: "color", label: "05 \u8272\u5F69\u4E0E\u8C03\u8272", en: "Color & Grading", group: "visual", badge: "COLOR" },
  { id: "material", label: "06 \u6750\u8D28\u4E0E\u808C\u7406", en: "Material & Texture", group: "visual", badge: "MAT" },
  { id: "artcraft", label: "07 \u7ED8\u753B\u4E0E\u827A\u672F\u6280\u6CD5", en: "Art & Illustration", group: "visual", badge: "ART" },
  { id: "animation", label: "08 \u52A8\u753B\u4E0E\u8868\u6F14\u6CD5\u5219", en: "Animation & Acting", group: "temporal", badge: "ANIM" },
  { id: "narrative", label: "09 \u53D9\u4E8B\u4E0E\u8282\u594F\u7ED3\u6784", en: "Narrative & Pacing", group: "temporal", badge: "STORY" },
  { id: "typography", label: "10 \u6392\u7248\u4E0E\u98CE\u683C", en: "Typography & Style", group: "visual", badge: "TYPE" },
  { id: "audio", label: "11 \u58F0\u97F3\u4E0E\u914D\u4E50", en: "Sound & Music", group: "audio", badge: "AUDIO" },
  { id: "architecture", label: "12 \u5EFA\u7B51\u4E0E\u7A7A\u95F4", en: "Architecture & Space", group: "spatial", badge: "ARCH" },
  { id: "industrial", label: "13 \u5DE5\u4E1A\u4E0E\u5668\u7269\u9020\u578B", en: "Industrial & Craft", group: "spatial", badge: "CRAFT" },
  { id: "product", label: "14 \u4EA7\u54C1\u4E0E\u4EA4\u4E92", en: "Product & Interaction", group: "digital", badge: "PRODUCT" },
  { id: "code", label: "15 \u4EE3\u7801\u4E0E\u7CFB\u7EDF\u7F8E\u5B66", en: "Code & Graphics", group: "digital", badge: "CODE" },
  { id: "ai", label: "16 AI \u4E0E\u667A\u80FD\u4F53\u534F\u4F5C", en: "AI & Agent Systems", group: "digital", badge: "AI / LLM" },
  { id: "custom", label: "17 \u6211\u7684\u79C1\u6709\u8BCD", en: "Custom", group: "custom", badge: "CUSTOM" }
];
var CATEGORY_BADGES = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.badge]));

// src/alma-server.js
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var WEB_ROOT = __dirname;
var INDEX_HTML_PATH = path.join(WEB_ROOT, "index.html");
var ASSETS_DIR = path.resolve(WEB_ROOT, "assets");
var TERMS_PATH = path.join(WEB_ROOT, "data", "terms.json");
function parseArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}
var HOST = "127.0.0.1";
var requestedHost = parseArg("--host=");
if (requestedHost && requestedHost !== "127.0.0.1") {
  console.error("[yihui-atlas-alma] Refusing non-loopback bind host:", requestedHost);
  process.exit(2);
}
var PORT = Number(parseArg("--port=") ?? process.env.YIHUI_ALMA_PORT ?? "3190");
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  console.error("[yihui-atlas-alma] Invalid port:", PORT);
  process.exit(2);
}
var DATA_DIR = parseArg("--data_dir=") || path.join(WEB_ROOT, "data");
var STATE_PATH = path.join(DATA_DIR, "alma-state.json");
var MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".png": "image/png"
};
var OFFLINE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self' http://127.0.0.1:* http://localhost:*"
].join("; ");
function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        customTerms: Array.isArray(parsed.customTerms) ? parsed.customTerms : []
      };
    }
  } catch {
  }
  return { favorites: [], customTerms: [] };
}
function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(tmp, STATE_PATH);
}
function loadBundledTerms() {
  try {
    return JSON.parse(fs.readFileSync(TERMS_PATH, "utf8"));
  } catch {
    return [];
  }
}
function getAllTerms(state) {
  const base = loadBundledTerms();
  const custom = (state.customTerms || []).map((t) => ({ ...t, isCustom: true }));
  const seen = /* @__PURE__ */ new Set();
  const merged = [];
  for (const list of [custom, base]) {
    for (const item of list) {
      if (!item?.slug || seen.has(item.slug)) continue;
      seen.add(item.slug);
      merged.push(item);
    }
  }
  return merged;
}
function buildPayload() {
  const state = loadState();
  return {
    ok: true,
    categories: CATEGORIES,
    categoryGroups: CATEGORY_GROUPS,
    terms: getAllTerms(state),
    favorites: state.favorites
  };
}
function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}
function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}
var server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${HOST}`);
    const pathname = decodeURIComponent(url.pathname);
    if (req.method === "GET" && pathname === "/api/health") {
      const terms = loadBundledTerms();
      const addr = server.address();
      return sendJson(res, 200, {
        ok: true,
        host: "alma-web",
        loopbackOnly: true,
        bind: HOST,
        port: typeof addr === "object" && addr ? addr.port : PORT,
        termsCount: terms.length,
        okRefsCount: terms.filter((t) => t.ref?.status === "ok").length
      });
    }
    if (req.method === "GET" && pathname === "/api/data") {
      return sendJson(res, 200, buildPayload());
    }
    if (req.method === "POST" && pathname === "/api/favorite") {
      const body = await readJsonBody(req);
      const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
      if (!slug) return sendJson(res, 400, { ok: false, error: "missing slug" });
      const state = loadState();
      const set = new Set(state.favorites);
      if (set.has(slug)) set.delete(slug);
      else set.add(slug);
      state.favorites = [...set];
      saveState(state);
      return sendJson(res, 200, { ok: true, favorites: state.favorites });
    }
    if (req.method === "POST" && pathname === "/api/custom-term") {
      const body = await readJsonBody(req);
      const zh = typeof body?.zh === "string" ? body.zh.trim() : "";
      const plain = typeof body?.plain === "string" ? body.plain.trim() : "";
      if (!zh || !plain) return sendJson(res, 400, { ok: false, error: "zh and plain are required" });
      const en = typeof body?.en === "string" ? body.en.trim() : "";
      const category = typeof body?.category === "string" ? body.category.trim() : "custom";
      const when = typeof body?.when === "string" ? body.when.trim() : "";
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
      const aliases = Array.isArray(body?.aliases) ? body.aliases.map((s) => String(s).trim()).filter(Boolean) : [];
      const slug = "custom-" + (en || zh).toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-|-$/g, "") + "-" + Date.now().toString(36).slice(-4);
      const state = loadState();
      state.customTerms = [
        {
          slug,
          zh,
          en: en || "Custom Term",
          aliases,
          category: category || "custom",
          tags: ["\u79C1\u6709\u8BCD\u5E93"],
          plain,
          when,
          scene: when,
          prompt,
          isCustom: true
        },
        ...state.customTerms || []
      ];
      saveState(state);
      return sendJson(res, 200, buildPayload());
    }
    if (req.method === "DELETE" && pathname.startsWith("/api/custom-term/")) {
      const slug = pathname.slice("/api/custom-term/".length).trim();
      const state = loadState();
      state.customTerms = (state.customTerms || []).filter((t) => t.slug !== slug);
      state.favorites = (state.favorites || []).filter((s) => s !== slug);
      saveState(state);
      return sendJson(res, 200, buildPayload());
    }
    if (req.method === "GET" && (pathname === "/" || pathname === "/atlas" || pathname === "/index.html")) {
      const html = fs.readFileSync(INDEX_HTML_PATH, "utf8");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": OFFLINE_CSP,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      res.end(html);
      return;
    }
    if (req.method === "GET" && pathname.startsWith("/assets/")) {
      const rel = pathname.slice("/assets/".length);
      const target = path.resolve(ASSETS_DIR, rel);
      const prefix = ASSETS_DIR.endsWith(path.sep) ? ASSETS_DIR : ASSETS_DIR + path.sep;
      if (!target.startsWith(prefix) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not found");
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": ext === ".webp" ? "public, max-age=3600" : "no-store",
        "X-Content-Type-Options": "nosniff"
      });
      fs.createReadStream(target).pipe(res);
      return;
    }
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || "Internal error" });
  }
});
server.listen(PORT, HOST, () => {
  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : PORT;
  console.log(`READY http://${HOST}:${actualPort}/`);
});
function shutdown() {
  server.close(() => process.exit(0));
  if (typeof server.closeAllConnections === "function") {
    server.closeAllConnections();
  }
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
