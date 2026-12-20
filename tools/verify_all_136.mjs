import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const hanaRoot = path.join(PROJECT_ROOT, 'hana-app');
const outDir = path.join(PROJECT_ROOT, '.tmp', 'verify');
fs.mkdirSync(outDir, { recursive: true });

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

const chrome = findChrome();
if (!chrome) {
  console.error('Chrome executable not found. Set CHROME_PATH env var.');
  process.exit(1);
}

const rawTerms = JSON.parse(fs.readFileSync(path.join(hanaRoot, 'data', 'terms.json'), 'utf8'));
const allTerms = Array.isArray(rawTerms) ? rawTerms : (rawTerms.terms || []);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

function makePageHtml(mode) {
  let list = [];
  let cols = 8;
  let cellW = 200;
  let cellH = 125;
  if (mode === 'motion') {
    list = allTerms.filter((t) => t.category === 'motion');
    cols = 3; cellW = 420; cellH = 248;
  } else if (mode === 'camera') {
    list = allTerms.filter((t) => t.category === 'camera');
    cols = 3; cellW = 420; cellH = 248;
  } else {
    list = allTerms;
  }

  const totalW = cols * (cellW + 14) + 28;
  const rows = Math.ceil(list.length / cols);
  const totalH = rows * (cellH + 34) + 60;

  return {
    w: totalW,
    h: totalH,
    html: `<!doctype html><html><head><meta charset="utf-8"><style>
      body { margin: 0; padding: 14px; background: #1c1a17; color: #f6f3ec; font-family: system-ui, sans-serif; }
      #status { font: 600 13px monospace; margin-bottom: 10px; color: #86efac; }
      .grid { display: grid; grid-template-columns: repeat(${cols}, ${cellW}px); gap: 14px; }
      .tile { display: flex; flex-direction: column; gap: 4px; }
      .lbl { font-size: 11px; color: #d6d3cd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .box { width: ${cellW}px; height: ${cellH}px; border-radius: 8px; overflow: hidden; border: 1px solid rgba(255,255,255,.15); background: #141312; }
      canvas { width: 100%; height: 100%; display: block; }
    </style></head><body>
    <div id="status">Loading...</div>
    <div class="grid" id="grid"></div>
    <script type="module">
      import { ALL_DEMOS } from './assets/yihui-visuals.js';
      const terms = ${JSON.stringify(list.map((t) => ({ slug: t.slug, zh: t.zh, en: t.en, category: t.category, hasRef: !!t.ref?.src })))};
      const grid = document.getElementById('grid');
      const errors = [];
      let blankCount = 0;

      function loadImg(url) {
        if (!url) return Promise.resolve(null);
        return new Promise((res) => {
          const i = new Image();
          i.onload = () => res(i);
          i.onerror = () => res(null);
          i.src = url;
        });
      }

      async function run() {
        for (const term of terms) {
          const tile = document.createElement('div');
          tile.className = 'tile';
          tile.innerHTML = '<div class="lbl">' + term.zh + ' · ' + term.slug + '</div><div class="box"><canvas></canvas></div>';
          grid.appendChild(tile);
          const canvas = tile.querySelector('canvas');
          canvas.width = ${cellW};
          canvas.height = ${cellH};
          const ctx = canvas.getContext('2d');
          const img = term.hasRef ? await loadImg('./assets/refs/' + term.slug + '.webp') : null;
          const fn = ALL_DEMOS[term.slug];
          if (!fn) { errors.push('MISSING:' + term.slug); continue; }
          try {
            const st = { img, pointer: { x: 0.5, y: 0.5, down: false, inside: false }, clickCount: 0, isCard: false, custom: {} };
            for (const tt of [0.3, 1.45, 2.7]) {
              ctx.save();
              ctx.clearRect(0, 0, ${cellW}, ${cellH});
              fn(ctx, ${cellW}, ${cellH}, tt, st, term);
              ctx.restore();
            }
            ctx.save();
            ctx.clearRect(0, 0, ${cellW}, ${cellH});
            fn(ctx, ${cellW}, ${cellH}, 1.65, st, term);
            ctx.restore();
            const px = ctx.getImageData(0, 0, ${cellW}, ${cellH}).data;
            let diff = 0;
            const r0 = px[0], g0 = px[1], b0 = px[2];
            for (let k = 0; k < px.length; k += 64) {
              if (Math.abs(px[k]-r0) + Math.abs(px[k+1]-g0) + Math.abs(px[k+2]-b0) > 12) { diff++; break; }
            }
            if (!diff) { blankCount++; errors.push('BLANK:' + term.slug); }
          } catch (e) {
            errors.push('ERR:' + term.slug + ':' + e.message);
          }
        }
        const summary = 'MODE=${mode} | RENDERED=' + terms.length + ' | ERRORS=' + errors.length + ' | BLANKS=' + blankCount + (errors.length ? ' | ' + errors.join(', ') : ' | ALL_PASS');
        document.getElementById('status').textContent = summary;
        document.title = errors.length ? 'FAIL:' + errors.length : 'PASS:' + terms.length;
        console.log(summary);
      }
      run();
    </script></body></html>`,
  };
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/test') {
    const mode = url.searchParams.get('mode') || 'audit';
    const page = makePageHtml(mode);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(page.html);
    return;
  }
  const filePath = path.join(hanaRoot, 'ui', decodeURIComponent(url.pathname));
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

try {
  const tmpProfile = path.join(outDir, 'chrome_tmp');
  fs.mkdirSync(tmpProfile, { recursive: true });
  const page = makePageHtml('audit');
  const shotPath = path.join(outDir, 'verify_audit.png');
  const { stdout } = await execFileAsync(
    chrome,
    [
      '--headless=new',
      `--user-data-dir=${tmpProfile}`,
      '--disable-gpu',
      '--no-sandbox',
      '--disable-extensions',
      '--no-first-run',
      '--dump-dom',
      `--window-size=${Math.min(page.w, 1800)},${Math.min(page.h, 2400)}`,
      '--virtual-time-budget=8000',
      `http://127.0.0.1:${port}/test?mode=audit`,
    ],
    { timeout: 30000, maxBuffer: 10 * 1024 * 1024 }
  );
  const m = stdout.match(/MODE=audit \| [^<]+/);
  const statusLine = m ? m[0].trim() : 'STATUS_NOT_FOUND';
  console.log(statusLine);

  await execFileAsync(
    chrome,
    [
      '--headless=new',
      `--user-data-dir=${tmpProfile}`,
      '--disable-gpu',
      '--no-sandbox',
      '--disable-extensions',
      '--no-first-run',
      `--window-size=${Math.min(page.w, 1800)},${Math.min(page.h, 2400)}`,
      '--virtual-time-budget=8000',
      `--screenshot=${shotPath}`,
      `http://127.0.0.1:${port}/test?mode=audit`,
    ],
    { timeout: 30000 }
  );
  console.log(`Captured ${shotPath} (${(fs.statSync(shotPath).size / 1024).toFixed(1)} KB)`);
  fs.rmSync(tmpProfile, { recursive: true, force: true });

  if (!statusLine.includes('ALL_PASS')) process.exit(1);
} finally {
  server.close();
}
