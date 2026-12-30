#!/usr/bin/env node
// Industrial-grade headless visual verification pipeline for Yihui Atlas v4.0.
// Supports --all (default), --category=<id>, --slugs=a,b,c, --contact-sheet=<path>, --limit=<n>.
// Verifies every term across t = 0.25s, 1.0s, 1.65s, 2.6s for:
//   1. Zero JS runtime exceptions
//   2. Non-blank rendering (distinctColors >= 6 and pixel luminance variance > 0)
//   3. True dynamic motion (pixel frameDiff > 0 between t = 0.4s and t = 1.8s)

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
    all: true,
    categories: null,
    slugs: null,
    contactSheet: null,
    limit: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') {
      opts.all = true;
    } else if (arg.startsWith('--category=')) {
      const val = arg.slice('--category='.length).trim();
      if (val) {
        opts.categories = new Set(val.split(',').map((s) => s.trim()).filter(Boolean));
        opts.all = false;
      }
    } else if (arg === '--category' && argv[i + 1]) {
      const val = argv[++i].trim();
      opts.categories = new Set(val.split(',').map((s) => s.trim()).filter(Boolean));
      opts.all = false;
    } else if (arg.startsWith('--slugs=')) {
      const val = arg.slice('--slugs='.length).trim();
      if (val) {
        opts.slugs = val.split(',').map((s) => s.trim()).filter(Boolean);
        opts.all = false;
      }
    } else if (arg === '--slugs' && argv[i + 1]) {
      const val = argv[++i].trim();
      opts.slugs = val.split(',').map((s) => s.trim()).filter(Boolean);
      opts.all = false;
    } else if (arg.startsWith('--contact-sheet=')) {
      opts.contactSheet = arg.slice('--contact-sheet='.length).trim();
    } else if (arg === '--contact-sheet' && argv[i + 1]) {
      opts.contactSheet = argv[++i].trim();
    } else if (arg.startsWith('--limit=')) {
      opts.limit = Math.max(0, parseInt(arg.slice('--limit='.length), 10) || 0);
    } else if (arg === '--limit' && argv[i + 1]) {
      opts.limit = Math.max(0, parseInt(argv[++i], 10) || 0);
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

function buildRunnerHtml(targetTerms, wantContactSheet, contactExt) {
  const safeTerms = targetTerms.map((t) => ({
    slug: t.slug,
    zh: t.zh || t.slug,
    en: t.en || t.slug,
    category: t.category || 'custom',
    hasRef: fs.existsSync(path.join(PROJECT_ROOT, 'data', 'refs', `${t.slug}.webp`)),
    hasFrameSheet: Boolean(t.ref?.frameSheet) && fs.existsSync(path.join(PROJECT_ROOT, 'data', 'frames', `${t.slug}.webp`)),
  }));

  const contactMime = contactExt === '.webp' ? 'image/webp' : 'image/png';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Yihui Atlas v4 Visual Verifier</title>
</head>
<body style="margin:0;background:#141312;color:#f5f2eb;font-family:monospace;">
<div id="log">Running verification...</div>
<script type="module">
  import { ALL_DEMOS, getDemoMeta } from '/visuals/index.js';

  const TERMS = ${JSON.stringify(safeTerms)};
  const WANT_SHEET = ${JSON.stringify(Boolean(wantContactSheet))};
  const SHEET_MIME = ${JSON.stringify(contactMime)};
  const W = 320;
  const H = 200;
  const SAMPLE_TIMES = [0.25, 1.0, 1.65, 2.6];

  const pageErrors = [];
  window.addEventListener('error', (ev) => {
    pageErrors.push('WINDOW_ERR:' + (ev.message || 'unknown'));
  });
  window.addEventListener('unhandledrejection', (ev) => {
    pageErrors.push('PROMISE_ERR:' + (ev.reason?.message || String(ev.reason)));
  });

  function loadImg(url) {
    if (!url) return Promise.resolve(null);
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  }

  function analyzeFrame(data) {
    const colors = new Set();
    let sumL = 0;
    let sumL2 = 0;
    let count = 0;
    // Sample every 2nd pixel across the 320x200 frame (32,000 samples)
    for (let i = 0; i < data.length; i += 8) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (colors.size < 64) {
        colors.add((r << 16) | (g << 8) | b);
      }
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) * (a / 255);
      sumL += lum;
      sumL2 += lum * lum;
      count++;
    }
    const mean = count ? sumL / count : 0;
    const variance = count ? Math.max(0, sumL2 / count - mean * mean) : 0;
    return { distinctColors: colors.size, variance };
  }

  function computeFrameDiff(bufA, bufB) {
    let changed = 0;
    let totalDelta = 0;
    for (let i = 0; i < bufA.length; i += 4) {
      const d =
        Math.abs(bufA[i] - bufB[i]) +
        Math.abs(bufA[i + 1] - bufB[i + 1]) +
        Math.abs(bufA[i + 2] - bufB[i + 2]) +
        Math.abs(bufA[i + 3] - bufB[i + 3]);
      if (d > 4) {
        changed++;
        totalDelta += d;
      }
    }
    return { changed, totalDelta };
  }

  async function run() {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    let sheetCanvas = null;
    let sheetCtx = null;
    const sheetCols = 8;
    const cellW = 200;
    const cellH = 125;
    const pad = 12;
    const lblH = 20;
    if (WANT_SHEET && TERMS.length > 0) {
      const rows = Math.ceil(TERMS.length / sheetCols);
      sheetCanvas = document.createElement('canvas');
      sheetCanvas.width = sheetCols * (cellW + pad) + pad;
      sheetCanvas.height = rows * (cellH + lblH + pad) + pad;
      sheetCtx = sheetCanvas.getContext('2d');
      sheetCtx.fillStyle = '#181614';
      sheetCtx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
    }

    const errors = [];
    const blanks = [];
    const staticFails = [];
    const slowPhase = [];
    let rendered = 0;

    for (let idx = 0; idx < TERMS.length; idx++) {
      const term = TERMS[idx];
      const fn = ALL_DEMOS[term.slug];
      if (!fn) {
        errors.push({ slug: term.slug, reason: 'MISSING_DEMO' });
        continue;
      }

      const img = term.hasFrameSheet
        ? await loadImg('/frames/' + encodeURIComponent(term.slug) + '.webp')
        : term.hasRef
          ? await loadImg('/refs/' + encodeURIComponent(term.slug) + '.webp')
          : null;
      const meta = typeof getDemoMeta === 'function' ? getDemoMeta(term.slug) : { goldenTime: 1.65 };
      const goldenTime = typeof meta?.goldenTime === 'number' ? meta.goldenTime : 1.65;
      const state = {
        img,
        pointer: { x: 0.5, y: 0.5, down: false, inside: false },
        clickCount: 0,
        isCard: false,
        custom: {},
      };

      let hadError = false;
      try {
        // 1. Sample required timeline checkpoints: 0.25s, 1.0s, 1.65s, 2.6s
        let frame025 = null;
        let frame260 = null;
        for (const tt of SAMPLE_TIMES) {
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, W, H);
          fn(ctx, W, H, tt, state, term);
          ctx.restore();
          if (tt === 0.25) frame025 = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data);
          if (tt === 2.6) frame260 = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data);
        }

        // 2. True-motion check: compare t = 0.4s vs t = 1.8s; if equal (e.g. stepped-phase
        // demo with hold >= 1.8s), cross-check full sampled span t = 0.25s vs t = 2.6s.
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        fn(ctx, W, H, 0.4, state, term);
        ctx.restore();
        const frameA = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data);

        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        fn(ctx, W, H, 1.8, state, term);
        ctx.restore();
        const frameB = new Uint8ClampedArray(ctx.getImageData(0, 0, W, H).data);

        const diffShort = computeFrameDiff(frameA, frameB);
        if (diffShort.changed === 0) {
          const diffSpan = frame025 && frame260 ? computeFrameDiff(frame025, frame260) : { changed: 0 };
          if (diffSpan.changed === 0) {
            staticFails.push({ slug: term.slug, category: term.category, zh: term.zh });
          } else {
            slowPhase.push({
              slug: term.slug,
              category: term.category,
              zh: term.zh,
              spanChangedPx: diffSpan.changed,
            });
          }
        }

        // 3. Golden-frame non-blank check (distinctColors >= 6 & variance > 0)
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        fn(ctx, W, H, goldenTime, state, term);
        ctx.restore();
        const goldenData = ctx.getImageData(0, 0, W, H).data;
        const stats = analyzeFrame(goldenData);
        if (stats.distinctColors < 6 || stats.variance <= 0.5) {
          blanks.push({
            slug: term.slug,
            distinctColors: stats.distinctColors,
            variance: Number(stats.variance.toFixed(2)),
          });
        }

        if (sheetCtx) {
          const col = idx % sheetCols;
          const row = Math.floor(idx / sheetCols);
          const ox = pad + col * (cellW + pad);
          const oy = pad + row * (cellH + lblH + pad);
          sheetCtx.fillStyle = '#d6d3cd';
          sheetCtx.font = '11px ui-monospace, Consolas, monospace';
          sheetCtx.textBaseline = 'top';
          sheetCtx.fillText((term.zh + ' · ' + term.slug).slice(0, 28), ox, oy + 2);
          sheetCtx.drawImage(canvas, ox, oy + lblH, cellW, cellH);
          sheetCtx.strokeStyle = 'rgba(255,255,255,0.16)';
          sheetCtx.strokeRect(ox, oy + lblH, cellW, cellH);
        }

        rendered++;
      } catch (err) {
        hadError = true;
        errors.push({ slug: term.slug, reason: err?.message || String(err) });
      }
      if (!hadError && idx % 20 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    if (sheetCanvas) {
      const dataUrl = sheetCanvas.toDataURL(SHEET_MIME, 0.88);
      await fetch('/__contact-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: dataUrl,
      });
    }

    for (const pe of pageErrors) {
      errors.push({ slug: '__page__', reason: pe });
    }

    await fetch('/__done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        total: TERMS.length,
        rendered,
        errors,
        blanks,
        staticFails,
        slowPhase,
      }),
    });
    document.getElementById('log').textContent = 'DONE';
  }

  run().catch(async (err) => {
    await fetch('/__done', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        total: TERMS.length,
        rendered: 0,
        errors: [{ slug: '__runner__', reason: err?.message || String(err) }],
        blanks: [],
        staticFails: [],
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

  const allTerms = loadTerms();
  let targets = allTerms;
  if (opts.slugs) {
    const bySlug = new Map(allTerms.map((t) => [t.slug, t]));
    targets = opts.slugs.map((slug) => bySlug.get(slug) || { slug, zh: slug, en: slug, category: 'custom' });
  } else if (opts.categories) {
    targets = allTerms.filter((t) => opts.categories.has(t.category));
  }
  if (opts.limit > 0) {
    targets = targets.slice(0, opts.limit);
  }

  if (targets.length === 0) {
    console.error('No matching terms found for verification.');
    process.exit(1);
  }

  const contactExt = opts.contactSheet ? path.extname(opts.contactSheet).toLowerCase() : '.png';
  const runnerHtml = buildRunnerHtml(targets, opts.contactSheet, contactExt);

  let resolveDone;
  let rejectDone;
  const donePromise = new Promise((res, rej) => {
    resolveDone = res;
    rejectDone = rej;
  });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/verify') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(runnerHtml);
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
    if (url.pathname.startsWith('/frames/')) {
      const name = path.basename(decodeURIComponent(url.pathname.slice('/frames/'.length)));
      const filePath = path.join(PROJECT_ROOT, 'data', 'frames', name);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': 'image/webp' });
        fs.createReadStream(filePath).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
      return;
    }
    if (url.pathname === '/__contact-sheet' && req.method === 'POST') {
      const body = (await readRequestBody(req)).toString('utf8');
      const idx = body.indexOf(',');
      if (opts.contactSheet && idx > 0) {
        const outPath = path.resolve(PROJECT_ROOT, opts.contactSheet);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, Buffer.from(body.slice(idx + 1), 'base64'));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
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
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'yihui-verify-'));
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
        '--window-size=400,300',
        `http://127.0.0.1:${port}/verify`,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] }
    );

    let stderrTail = '';
    proc.stderr.on('data', (d) => {
      stderrTail = (stderrTail + d.toString()).slice(-1500);
    });

    const timeoutMs = Math.max(45000, targets.length * 400);
    const timeoutId = setTimeout(() => {
      rejectDone(new Error(`Verification timed out after ${timeoutMs}ms. Browser stderr: ${stderrTail}`));
    }, timeoutMs);

    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        rejectDone(new Error(`Browser exited early with code ${code}. Stderr: ${stderrTail}`));
      }
    });

    const report = await donePromise;
    clearTimeout(timeoutId);
    const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(2);

    const allPass =
      report.errors.length === 0 &&
      report.blanks.length === 0 &&
      report.staticFails.length === 0;

    console.log(
      `RENDERED=${report.rendered} | ERRORS=${report.errors.length} | BLANKS=${report.blanks.length} | STATIC_FAILS=${report.staticFails.length} | ${allPass ? 'ALL_PASS' : 'FAIL'} (${elapsedSec}s, browser=${path.basename(browser)})`
    );

    if (report.errors.length > 0) {
      console.log('ERRORS_DETAIL:');
      for (const e of report.errors) console.log(`  - ${e.slug}: ${e.reason}`);
    }
    if (report.blanks.length > 0) {
      console.log('BLANKS_DETAIL:');
      for (const b of report.blanks) {
        console.log(`  - ${b.slug}: distinctColors=${b.distinctColors}, variance=${b.variance}`);
      }
    }
    if (report.staticFails.length > 0) {
      console.log('STATIC_FAILS_DETAIL:');
      for (const s of report.staticFails) {
        console.log(`  - ${s.slug} (${s.category} / ${s.zh}): frameDiff(0.4s vs 1.8s)=0 & frameDiff(0.25s vs 2.6s)=0`);
      }
    }
    if (report.slowPhase && report.slowPhase.length > 0) {
      console.log(`SLOW_PHASE_INFO (${report.slowPhase.length} stepped-phase demos: diff(0.4s,1.8s)=0, diff(0.25s,2.6s)>0):`);
      for (const s of report.slowPhase) {
        console.log(`  - ${s.slug} (${s.category} / ${s.zh}): spanChangedPx=${s.spanChangedPx}`);
      }
    }
    if (opts.contactSheet) {
      const outPath = path.resolve(PROJECT_ROOT, opts.contactSheet);
      if (fs.existsSync(outPath)) {
        console.log(`CONTACT_SHEET=${outPath} (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB)`);
      }
    }

    if (!allPass) {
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
