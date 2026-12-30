import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, CATEGORY_GROUPS } from './shared/categories.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = __dirname;
const INDEX_HTML_PATH = path.join(WEB_ROOT, 'index.html');
const ASSETS_DIR = path.resolve(WEB_ROOT, 'assets');
const TERMS_PATH = path.join(WEB_ROOT, 'data', 'terms.json');

function parseArg(prefix) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}

const HOST = '127.0.0.1';
const requestedHost = parseArg('--host=');
if (requestedHost && requestedHost !== '127.0.0.1') {
  console.error('[yihui-atlas-alma] Refusing non-loopback bind host:', requestedHost);
  process.exit(2);
}

const PORT = Number(parseArg('--port=') ?? process.env.YIHUI_ALMA_PORT ?? '3190');
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  console.error('[yihui-atlas-alma] Invalid port:', PORT);
  process.exit(2);
}

const DATA_DIR = parseArg('--data_dir=') || path.join(WEB_ROOT, 'data');
const STATE_PATH = path.join(DATA_DIR, 'alma-state.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const OFFLINE_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self' http://127.0.0.1:* http://localhost:*",
].join('; ');

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
      return {
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        customTerms: Array.isArray(parsed.customTerms) ? parsed.customTerms : [],
      };
    }
  } catch {
    // ignore corrupt state
  }
  return { favorites: [], customTerms: [] };
}

function saveState(state) {
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  const tmp = `${STATE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STATE_PATH);
}

function loadBundledTerms() {
  try {
    return JSON.parse(fs.readFileSync(TERMS_PATH, 'utf8'));
  } catch {
    return [];
  }
}

function getAllTerms(state) {
  const base = loadBundledTerms();
  const custom = (state.customTerms || []).map((t) => ({ ...t, isCustom: true }));
  const seen = new Set();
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
    favorites: state.favorites,
  };
}

function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${HOST}`);
    const pathname = decodeURIComponent(url.pathname);

    if (req.method === 'GET' && pathname === '/api/health') {
      const terms = loadBundledTerms();
      const addr = server.address();
      return sendJson(res, 200, {
        ok: true,
        host: 'alma-web',
        loopbackOnly: true,
        bind: HOST,
        port: typeof addr === 'object' && addr ? addr.port : PORT,
        termsCount: terms.length,
        okRefsCount: terms.filter((t) => t.ref?.status === 'ok').length,
      });
    }

    if (req.method === 'GET' && pathname === '/api/data') {
      return sendJson(res, 200, buildPayload());
    }

    if (req.method === 'POST' && pathname === '/api/favorite') {
      const body = await readJsonBody(req);
      const slug = typeof body?.slug === 'string' ? body.slug.trim() : '';
      if (!slug) return sendJson(res, 400, { ok: false, error: 'missing slug' });
      const state = loadState();
      const set = new Set(state.favorites);
      if (set.has(slug)) set.delete(slug);
      else set.add(slug);
      state.favorites = [...set];
      saveState(state);
      return sendJson(res, 200, { ok: true, favorites: state.favorites });
    }

    if (req.method === 'POST' && pathname === '/api/custom-term') {
      const body = await readJsonBody(req);
      const zh = typeof body?.zh === 'string' ? body.zh.trim() : '';
      const plain = typeof body?.plain === 'string' ? body.plain.trim() : '';
      if (!zh || !plain) return sendJson(res, 400, { ok: false, error: 'zh and plain are required' });
      const en = typeof body?.en === 'string' ? body.en.trim() : '';
      const category = typeof body?.category === 'string' ? body.category.trim() : 'custom';
      const when = typeof body?.when === 'string' ? body.when.trim() : '';
      const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
      const aliases = Array.isArray(body?.aliases)
        ? body.aliases.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const slug =
        'custom-' +
        (en || zh)
          .toLowerCase()
          .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
          .replace(/^-|-$/g, '') +
        '-' +
        Date.now().toString(36).slice(-4);
      const state = loadState();
      state.customTerms = [
        {
          slug,
          zh,
          en: en || 'Custom Term',
          aliases,
          category: category || 'custom',
          tags: ['私有词库'],
          plain,
          when,
          scene: when,
          prompt,
          isCustom: true,
        },
        ...(state.customTerms || []),
      ];
      saveState(state);
      return sendJson(res, 200, buildPayload());
    }

    if (req.method === 'DELETE' && pathname.startsWith('/api/custom-term/')) {
      const slug = pathname.slice('/api/custom-term/'.length).trim();
      const state = loadState();
      state.customTerms = (state.customTerms || []).filter((t) => t.slug !== slug);
      state.favorites = (state.favorites || []).filter((s) => s !== slug);
      saveState(state);
      return sendJson(res, 200, buildPayload());
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/atlas' || pathname === '/index.html')) {
      const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': OFFLINE_CSP,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(html);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/assets/')) {
      const rel = pathname.slice('/assets/'.length);
      const target = path.resolve(ASSETS_DIR, rel);
      const prefix = ASSETS_DIR.endsWith(path.sep) ? ASSETS_DIR : ASSETS_DIR + path.sep;
      if (!target.startsWith(prefix) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': ext === '.webp' ? 'public, max-age=3600' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      fs.createReadStream(target).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || 'Internal error' });
  }
});

server.listen(PORT, HOST, () => {
  const addr = server.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : PORT;
  console.log(`READY http://${HOST}:${actualPort}/`);
});

function shutdown() {
  server.close(() => process.exit(0));
  if (typeof server.closeAllConnections === 'function') {
    server.closeAllConnections();
  }
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
