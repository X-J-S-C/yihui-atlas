import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const hanaRoot = 'C:/Users/xjs/Videos/12.0/yihui-atlas/hana-app';
const outDir = 'C:/Users/xjs/Videos/12.0/yihui-atlas/promo-capture';
fs.mkdirSync(outDir, { recursive: true });

const t1 = JSON.parse(fs.readFileSync(path.join(hanaRoot, 'data/terms.json'), 'utf8'));
const t2 = JSON.parse(fs.readFileSync(path.join(hanaRoot, 'data/extended_terms.json'), 'utf8'));
const allTerms = [...(t1.terms || t1), ...(t2.terms || t2)];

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

const mockSdkJs = `
export const hana = {
  ready: async () => ({ appearance: 'light', theme: 'light' }),
  theme: { onChange: () => {} },
  clipboard: { writeText: async () => {} },
  session: { startTurn: async () => {} },
  api: {
    fetch: async (p, opts) => {
      if (p === '/data') {
        const r = await fetch('/__mock_data.json');
        return r;
      }
      return new Response(JSON.stringify({ ok: true, favorites: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  },
};
`;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/__mock_data.json') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, categories: CATEGORIES, terms: allTerms, favorites: [], lastSyncedAt: null }));
    return;
  }
  if (url.pathname === '/assets/sdk.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    res.end(mockSdkJs);
    return;
  }
  const rel = url.pathname === '/' ? '/panel.html' : decodeURIComponent(url.pathname);
  const filePath = path.join(hanaRoot, 'ui', rel);
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const W = 1280, H = 800, FPS = 30;
const tmpProfile = path.join(outDir, 'chrome_cdp_profile');
fs.rmSync(tmpProfile, { recursive: true, force: true });
fs.mkdirSync(tmpProfile, { recursive: true });

const chromePath = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const chromeProc = spawn(chromePath, [
  '--headless=new',
  `--user-data-dir=${tmpProfile}`,
  '--remote-debugging-port=9231',
  `--window-size=${W},${H}`,
  '--force-device-scale-factor=1',
  '--hide-scrollbars',
  '--no-first-run',
  '--disable-extensions',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  `http://127.0.0.1:${port}/panel.html`,
], { stdio: 'ignore' });

// Wait for CDP endpoint
let wsUrl = null;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch('http://127.0.0.1:9231/json/list');
    const pages = await r.json();
    const target = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
    if (target) { wsUrl = target.webSocketDebuggerUrl; break; }
  } catch {}
  await new Promise((r) => setTimeout(r, 250));
}
if (!wsUrl) throw new Error('Chrome CDP did not start');

const ws = new WebSocket(wsUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let msgId = 1;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const data = JSON.parse(ev.data.toString());
  if (data.id && pending.has(data.id)) {
    const { res, rej } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) rej(new Error(data.error.message));
    else res(data.result);
  }
});

function cdp(method, params = {}) {
  const id = msgId++;
  return new Promise((res, rej) => {
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

await cdp('Emulation.setDeviceMetricsOverride', {
  width: W, height: H, deviceScaleFactor: Number(process.env.SCALE||1), mobile: false,
});
await new Promise((r) => setTimeout(r, 1200));

// Hide OS cursor cleanly so open-capture synthetic cursor shines
await cdp('Runtime.evaluate', {
  expression: `(() => {
    const s = document.createElement('style');
    s.textContent = '* { cursor: none !important; }';
    document.head.appendChild(s);
    return document.querySelectorAll('.term-card').length;
  })()`,
  returnByValue: true,
});

// Start ffmpeg pipe to encode exact 30fps raw_recording.mp4
const rawMp4 = path.join(outDir, 'raw_recording.mp4');
const ff = spawn('ffmpeg', [
  '-y',
  '-f', 'image2pipe',
  '-vcodec', 'png',
  '-r', String(FPS),
  '-i', '-',
  '-c:v', 'libx264',
  '-pix_fmt', 'yuv420p',
  '-crf', '16',
  '-preset', 'fast',
  rawMp4,
], { stdio: ['pipe', 'ignore', 'pipe'] });

let ffErr = '';
ff.stderr.on('data', (d) => { ffErr += d.toString(); });

const events = [];
const cues = {};
let frameIdx = 0;
let curX = 640, curY = 380;

function nowMs() {
  return Math.round((frameIdx * 1000) / FPS);
}

async function captureFrame() {
  const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(data, 'base64');
  if (!ff.stdin.write(buf)) {
    await new Promise((r) => ff.stdin.once('drain', r));
  }
  frameIdx++;
}

async function waitFrames(n) {
  for (let i = 0; i < n; i++) {
    await captureFrame();
    await new Promise((r) => setTimeout(r, 22));
  }
}

async function getRect(selector) {
  const res = await cdp('Runtime.evaluate', {
    expression: `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
    })()`,
    returnByValue: true,
  });
  return res.result?.value || null;
}

async function moveTo(tx, ty, frames = 14) {
  const sx = curX, sy = curY;
  for (let i = 1; i <= frames; i++) {
    const u = i / frames;
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    curX = sx + (tx - sx) * e;
    curY = sy + (ty - sy) * e;
    events.push({ type: 'move', source_ms: nowMs(), position: { x: Math.round(curX), y: Math.round(curY) } });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: curX, y: curY });
    await captureFrame();
    await new Promise((r) => setTimeout(r, 18));
  }
}

async function clickAt(tx, ty, moveFrames = 14) {
  await moveTo(tx, ty, moveFrames);
  events.push({ type: 'click', source_ms: nowMs(), position: { x: Math.round(tx), y: Math.round(ty) }, button: 'left' });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: tx, y: ty, button: 'left', clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: tx, y: ty, button: 'left', clickCount: 1 });
  await captureFrame();
}

try {
  if (process.env.SHOT) {
    const shoot = async (name) => { const { data } = await cdp('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(data, 'base64')); };
    await new Promise(r => setTimeout(r, 1500));
    await shoot('s1-overview');
    const nm = await getRect('.nav-item[data-cat="camera"]'); if (nm) await clickAt(nm.cx, nm.cy, 3);
    await new Promise(r => setTimeout(r, 1200)); await shoot('s2-camera');
    const c = await getRect('.term-card[data-slug="rack-focus"]'); if (c) await clickAt(c.cx, c.cy, 3);
    await new Promise(r => setTimeout(r, 1200)); await shoot('s3-drawer');
    const lv = await getRect('.visual-tab[data-vmode="live"]'); if (lv) await clickAt(lv.cx, lv.cy, 3);
    await new Promise(r => setTimeout(r, 1800)); await shoot('s3b-live');
    const cl = await getRect('[data-drawer="close"]'); if (cl) await clickAt(cl.cx, cl.cy, 3);
    await new Promise(r => setTimeout(r, 600));
    const ai = await getRect('#ai-read-btn'); if (ai) await clickAt(ai.cx, ai.cy, 3);
    await new Promise(r => setTimeout(r, 1200)); await shoot('s5-ai');
    await cdp('Runtime.evaluate', { expression: `document.documentElement.setAttribute('data-theme','dark')` });
    await new Promise(r => setTimeout(r, 600)); await shoot('s4-dark');
    ff.stdin.end(); throw new Error('SHOT_DONE');
  }  // Beat 1: Hero Overview (0.0s -> 2.0s)
  events.push({ type: 'move', source_ms: 0, position: { x: curX, y: curY } });
  await waitFrames(45);

  // Click sidebar "动效节奏" (motion)
  const navMotion = await getRect('.nav-item[data-cat="motion"]');
  if (navMotion) await clickAt(navMotion.cx, navMotion.cy, 12);
  await waitFrames(18);

  // Beat 2: Open "共享元素转场" (shared-element-transition)
  const cardShared = await getRect('.term-card[data-slug="shared-element-transition"]');
  if (cardShared) await clickAt(cardShared.cx, cardShared.cy, 14);
  await waitFrames(28);
  cues.sharedRefMs = nowMs();
  cues.drawerVisualRect = await getRect('.drawer-visual-wrap');

  // Click "实时动效" tab
  const liveTab1 = await getRect('.visual-tab[data-vmode="live"]');
  if (liveTab1) {
    cues.sharedLiveClickMs = nowMs();
    await clickAt(liveTab1.cx, liveTab1.cy, 12);
  }
  cues.sharedLiveStartMs = nowMs();
  await waitFrames(95); // ~3.2s of live Cupcake shared element transition!
  cues.sharedLiveEndMs = nowMs();

  // Close drawer
  const closeBtn1 = await getRect('[data-drawer="close"]');
  if (closeBtn1) await clickAt(closeBtn1.cx, closeBtn1.cy, 10);
  await waitFrames(10);

  // Beat 3: Switch to "镜头与剪辑" (camera) -> open "移焦" (rack-focus)
  const navCamera = await getRect('.nav-item[data-cat="camera"]');
  if (navCamera) await clickAt(navCamera.cx, navCamera.cy, 12);
  await waitFrames(18);

  const cardRack = await getRect('.term-card[data-slug="rack-focus"]');
  if (cardRack) await clickAt(cardRack.cx, cardRack.cy, 14);
  await waitFrames(24);

  const liveTab2 = await getRect('.visual-tab[data-vmode="live"]');
  if (liveTab2) await clickAt(liveTab2.cx, liveTab2.cy, 12);
  cues.rackLiveStartMs = nowMs();
  await waitFrames(90); // ~3.0s of live Nikon beetle rack focus!
  cues.rackLiveEndMs = nowMs();

  // Close drawer
  const closeBtn2 = await getRect('[data-drawer="close"]');
  if (closeBtn2) await clickAt(closeBtn2.cx, closeBtn2.cy, 10);
  await waitFrames(10);

  // Beat 4: Switch to "写代码" (code) -> scroll down to live 60fps engineering cards
  const navCode = await getRect('.nav-item[data-cat="code"]');
  if (navCode) await clickAt(navCode.cx, navCode.cy, 12);
  await waitFrames(15);

  cues.codeScrollStartMs = nowMs();
  for (let s = 0; s < 14; s++) {
    await cdp('Runtime.evaluate', { expression: `window.scrollBy(0, 56)` });
    await captureFrame();
    await new Promise((r) => setTimeout(r, 20));
  }
  await waitFrames(24);

  // Hover + select 2 live engineering cards into Basket!
  const cardIdemp = await getRect('.term-card[data-slug="idempotency"] .float-btn.sel');
  if (cardIdemp) await clickAt(cardIdemp.cx, cardIdemp.cy, 12);
  await waitFrames(16);

  const cardDebounce = await getRect('.term-card[data-slug="debounce-throttle"] .float-btn.sel');
  if (cardDebounce) await clickAt(cardDebounce.cx, cardDebounce.cy, 12);
  await waitFrames(16);

  const cardFsm = await getRect('.term-card[data-slug="finite-state-machine"] .float-btn.sel');
  if (cardFsm) await clickAt(cardFsm.cx, cardFsm.cy, 12);

  cues.basketRect = await getRect('#basket-bar');
  cues.finaleStartMs = nowMs();
  await waitFrames(45); // Hold crisp final state with live cards + basket bar!

  ff.stdin.end();
  await new Promise((res, rej) => {
    ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${ffErr}`))));
  });

  const durationMs = Math.round((frameIdx * 1000) / FPS);
  fs.writeFileSync(
    path.join(outDir, 'capture_meta.json'),
    JSON.stringify({ width: W, height: H, fps: FPS, frames: frameIdx, duration_ms: durationMs, cues, events }, null, 2),
    'utf8'
  );
  console.log(`Recorded ${rawMp4}: ${frameIdx} frames (${durationMs} ms), ${events.length} events`);
} finally {
  ws.close();
  chromeProc.kill();
  server.close();
  fs.rmSync(tmpProfile, { recursive: true, force: true });
}
