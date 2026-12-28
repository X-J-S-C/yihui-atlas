#!/usr/bin/env node
// 2x HiDPI (640x400) offline golden-frame WebP renderer for Yihui Atlas v4.0.
// Uses headless Chrome/Edge + native canvas.toDataURL('image/webp', 0.88) with zero external codecs.
// Default mode is --missing-only to strictly protect existing real reference photography in data/refs/.
// CLI: --missing-only (default), --category=<id>, --slugs=a,b,c, --overwrite, --out-dir=<path>, --quality=<0..1>

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const VISUALS_ROOT = path.join(PROJECT_ROOT, 'src', 'visuals');
const SHARED_ROOT = path.join(PROJECT_ROOT, 'src', 'shared');

function parseArgs(argv) {
  const opts = {
    missingOnly: true,
    overwrite: false,
    categories: null,
    slugs: null,
    outDir: path.join(PROJECT_ROOT, 'data', 'refs'),
    quality: 0.88,
    limit: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--missing-only') {
      opts.missingOnly = true;
      opts.overwrite = false;
    } else if (arg === '--overwrite') {
      opts.overwrite = true;
      opts.missingOnly = false;
    } else if (arg.startsWith('--category=')) {
      const val = arg.slice('--category='.length).trim();
      if (val) opts.categories = new Set(val.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg === '--category' && argv[i + 1]) {
      const val = argv[++i].trim();
      opts.categories = new Set(val.split(',').map((s) => s.trim()).filter(Boolean));
    } else if (arg.startsWith('--slugs=')) {
      const val = arg.slice('--slugs='.length).trim();
      if (val) opts.slugs = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg === '--slugs' && argv[i + 1]) {
      const val = argv[++i].trim();
      opts.slugs = val.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (arg.startsWith('--out-dir=')) {
      opts.outDir = path.resolve(PROJECT_ROOT, arg.slice('--out-dir='.length).trim());
    } else if (arg === '--out-dir' && argv[i + 1]) {
      opts.outDir = path.resolve(PROJECT_ROOT, argv[++i].trim());
    } else if (arg.startsWith('--quality=')) {
      const q = parseFloat(arg.slice('--quality='.length));
      if (Number.isFinite(q) && q > 0 && q <= 1) opts.quality = q;
    } else if (arg.startsWith('--limit=')) {
      opts.limit = Math.max(0, parseInt(arg.slice('--limit='.length), 10) || 0);
    }
  }
  return opts;
}

function findBrowser() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.CHROME_PATH,
    process.env.BROWSER_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    localAppData ? path.join(localAppData, 'Google/Chrome/Application/chrome.exe') : '',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    localAppData ? path.join(localAppData, 'Microsoft/Edge/Application/msedge.exe') : '',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

function loadTerms() {
  const termsPath = path.join(PROJECT_ROOT, 'data', 'terms.json');
  const raw = JSON.parse(fs.readFileSync(termsPath, 'utf8'));
  return Array.isArray(raw) ? raw : (raw.terms || []);
}

function resolveUnder(rootDir, relPath) {
  const full = path.resolve(rootDir, relPath);
  const rel = path.relative(rootDir, full);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return full;
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function isValidWebP(buf) {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

function buildRenderHtml(targetTerms, quality) {
  const safeTerms = targetTerms.map((t) => ({
    slug: t.slug,
    zh: t.zh || t.slug,
    en: t.en || t.slug,
    category: t.category || 'custom',
    hasExistingRef: fs.existsSync(path.join(PROJECT_ROOT, 'data', 'refs', `${t.slug}.webp`)),
  }));

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Yihui Atlas v4 Golden-Frame Renderer</title>
</head>
<body style="margin:0;background:#141312;color:#f5f2eb;font-family:monospace;">
<div id="log">Rendering golden frames...</div>
<script type="module">
  import { ALL_DEMOS, getDemoMeta } from '/visuals/index.js';

  const TERMS = ${JSON.stringify(safeTerms)};
  const QUALITY = ${JSON.stringify(quality)};
  const LOGICAL_W = 320;
  const LOGICAL_H = 200;
  const DPR = 2; // 640x400 2x HiDPI anti-aliased supersampling

  function loadImg(url) {
    if (!url) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  async function run() {
    const canvas = document.createElement('canvas');
    canvas.width = LOGICAL_W * DPR;
    canvas.height = LOGICAL_H * DPR;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const errors = [];
    let rendered = 0;

    for (let idx = 0; idx < TERMS.length; idx++) {
      const term = TERMS[idx];
      const fn = ALL_DEMOS[term.slug];
      if (!fn) {
        errors.push({ slug: term.slug, reason: 'MISSING_DEMO' });
        continue;
      }

      try {
        const img = term.hasExistingRef
          ? await loadImg('/refs/' + encodeURIComponent(term.slug) + '.webp')
          : null;
        const meta = typeof getDemoMeta === 'function' ? getDemoMeta(term.slug) : { goldenTime: 1.65 };
        const goldenTime = typeof meta?.goldenTime === 'number' ? meta.goldenTime : 1.65;
        const state = {
          img,
          pointer: { x: 0.5, y: 0.5, down: false, inside: false },
          clickCount: 0,
          isCard: false,
          isCleanThumb: true,
          custom: {},
        };

        // Warm-up + golden-frame render at 2x DPR (640x400)
        ctx.save();
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        fn(ctx, LOGICAL_W, LOGICAL_H, goldenTime, state, term);
        ctx.restore();

        const dataUrl = canvas.toDataURL('image/webp', QUALITY);
        if (!dataUrl.startsWith('data:image/webp;base64,')) {
          throw new Error('Browser did not return image/webp data URL');
        }
        const resp = await fetch('/__frame?slug=' + encodeURIComponent(term.slug), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain' },
          body: dataUrl,
        });
        if (!resp.ok) {
          throw new Error('Server rejected frame HTTP ' + resp.status);
        }
        rendered++;
      } catch (err) {
        errors.push({ slug: term.slug, reason: err?.message || String(err) });
      }
      if (idx % 12 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    await fetch('/__done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rendered, errors }),
    });
    document.getElementById('log').textContent = 'DONE';
  }

  run().catch(async (err) => {
    await fetch('/__done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rendered: 0,
        errors: [{ slug: '__runner__', reason: err?.message || String(err) }],
      }),
    });
  });
</script>
</body>
</html>`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const browser = findBrowser();
  if (!browser) {
    console.error('Chrome/Edge executable not found. Set CHROME_PATH or BROWSER_PATH env var.');
    process.exit(1);
  }

  fs.mkdirSync(opts.outDir, { recursive: true });

  const allTerms = loadTerms();
  let candidates = allTerms;
  if (opts.slugs) {
    const bySlug = new Map(allTerms.map((t) => [t.slug, t]));
    candidates = opts.slugs.map((slug) => bySlug.get(slug) || { slug, zh: slug, en: slug, category: 'custom' });
  } else if (opts.categories) {
    candidates = allTerms.filter((t) => opts.categories.has(t.category));
  }
  if (opts.limit > 0) {
    candidates = candidates.slice(0, opts.limit);
  }

  let skipped = 0;
  const targets = [];
  for (const term of candidates) {
    const outPath = path.join(opts.outDir, `${term.slug}.webp`);
    if (term.ref?.status === 'withheld' || (opts.missingOnly && !opts.overwrite && fs.existsSync(outPath))) {
      skipped++;
      continue;
    }
    targets.push(term);
  }

  if (targets.length === 0) {
    console.log(
      `RENDERED=0 | SKIPPED=${skipped} | ERRORS=0 | TOTAL_BYTES=0 | AVG_BYTES=0 | OUT_DIR=${opts.outDir} (no eligible targets)`
    );
    return;
  }

  const renderHtml = buildRenderHtml(targets, opts.quality);

  const writtenFiles = [];
  const serverErrors = [];
  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/render') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml);
      return;
    }
    if (url.pathname.startsWith('/visuals/')) {
      const relPath = decodeURIComponent(url.pathname.slice('/visuals/'.length));
      const filePath = resolveUnder(VISUALS_ROOT, relPath);
      if (filePath && filePath.endsWith('.js') && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }
    if (url.pathname.startsWith('/shared/')) {
      const relPath = decodeURIComponent(url.pathname.slice('/shared/'.length));
      const filePath = resolveUnder(SHARED_ROOT, relPath);
      if (filePath && filePath.endsWith('.js') && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }
    if (url.pathname.startsWith('/refs/')) {
      const name = path.basename(decodeURIComponent(url.pathname.slice('/refs/'.length)));
      const filePath = path.join(PROJECT_ROOT, 'data', 'refs', name);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': 'image/webp' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }
    if (url.pathname === '/__frame' && req.method === 'POST') {
      const rawSlug = url.searchParams.get('slug') || '';
      const safeSlug = path.basename(rawSlug).replace(/[^a-z0-9_-]/gi, '');
      if (!safeSlug || safeSlug !== rawSlug) {
        res.writeHead(400);
        res.end('Invalid slug');
        return;
      }
      const outPath = path.join(opts.outDir, `${safeSlug}.webp`);
      if (opts.missingOnly && !opts.overwrite && fs.existsSync(outPath)) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"skipped":true}');
        return;
      }
      const body = (await readRequestBody(req)).toString('utf8');
      const idx = body.indexOf(',');
      const buf = idx > 0 ? Buffer.from(body.slice(idx + 1), 'base64') : Buffer.alloc(0);
      if (!isValidWebP(buf)) {
        serverErrors.push({ slug: safeSlug, reason: 'INVALID_WEBP_HEADER' });
        res.writeHead(422);
        res.end('Invalid WebP');
        return;
      }
      fs.writeFileSync(outPath, buf);
      writtenFiles.push({ slug: safeSlug, path: outPath, bytes: buf.length });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, bytes: buf.length }));
      return;
    }
    if (url.pathname === '/__done' && req.method === 'POST') {
      const raw = (await readRequestBody(req)).toString('utf8');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
      try {
        resolveDone(JSON.parse(raw));
      } catch (err) {
        rejectDone(err);
      }
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'yihui-render-'));
  let proc = null;

  try {
    const startMs = Date.now();
    proc = spawn(
      browser,
      [
        '--headless=new',
        `--user-data-dir=${tmpProfile}`,
        '--disable-gpu',
        '--no-sandbox',
        '--disable-extensions',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-sync',
        '--mute-audio',
        '--window-size=680,460',
        `http://127.0.0.1:${port}/render`,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    let stderrTail = '';
    proc.stderr.on('data', (d) => {
      stderrTail = (stderrTail + d.toString()).slice(-1500);
    });

    const timeoutMs = Math.max(45000, targets.length * 500);
    const timeoutId = setTimeout(() => {
      rejectDone(new Error(`Render timed out after ${timeoutMs}ms. Browser stderr: ${stderrTail}`));
    }, timeoutMs);

    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        rejectDone(new Error(`Browser exited early with code ${code}. Stderr: ${stderrTail}`));
      }
    });

    const report = await donePromise;
    clearTimeout(timeoutId);
    const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);
    const allErrors = [...(report.errors || []), ...serverErrors];

    const totalBytes = writtenFiles.reduce((acc, f) => acc + f.bytes, 0);
    const avgBytes = writtenFiles.length ? Math.round(totalBytes / writtenFiles.length) : 0;
    const minBytes = writtenFiles.length ? Math.min(...writtenFiles.map((f) => f.bytes)) : 0;
    const maxBytes = writtenFiles.length ? Math.max(...writtenFiles.map((f) => f.bytes)) : 0;

    console.log(
      `RENDERED=${writtenFiles.length} | SKIPPED=${skipped} | ERRORS=${allErrors.length} | TOTAL=${(totalBytes / 1024).toFixed(1)} KB (${totalBytes} B) | AVG=${(avgBytes / 1024).toFixed(1)} KB (${avgBytes} B) | MIN=${minBytes} B | MAX=${maxBytes} B | TIME=${elapsedSec}s | OUT_DIR=${opts.outDir}`
    );
    if (allErrors.length > 0) {
      console.log('ERRORS_DETAIL:');
      for (const e of allErrors) console.log(`  - ${e.slug}: ${e.reason}`);
      process.exitCode = 1;
    }
  } finally {
    if (proc && !proc.killed) {
      const closed = new Promise((res) => proc.once('close', res));
      proc.kill();
      await Promise.race([closed, new Promise((res) => setTimeout(res, 2000))]);
    }
    server.close();
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
    } catch {
      // Ignore transient Windows temp lock
    }
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
